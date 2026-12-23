"""Behavior tests use isolated file stores; they never change the real library."""
from __future__ import annotations
import asyncio
import io
import json
import os
import sys
import threading
import unittest
import uuid
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / "tests" / "runtime"
RUNTIME.mkdir(parents=True, exist_ok=True)
os.environ["KNOWLEDGE_DATA_DIR"] = str(RUNTIME / ("bootstrap-" + uuid.uuid4().hex))
sys.path.insert(0, str(ROOT / "backend"))
from fastapi.testclient import TestClient
from store import Store
import server


class KnowledgeTests(unittest.TestCase):
    def setUp(self):
        self.store = Store(RUNTIME / uuid.uuid4().hex, seed=False)
        server.store = self.store
        self.client = TestClient(server.app)

    def create(self, title="索引与查询优化", body="索引是数据库查询性能的重要工具。EXPLAIN 用于查看执行计划。", **kwargs):
        response = self.client.post("/api/documents", json={"title": title, "body": body, **kwargs})
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_chinese_two_character_and_english_search(self):
        item = self.create()
        for query in ("索引", "EXPLAIN", "查询性能"):
            results = self.client.get("/api/documents", params={"q": query}).json()
            self.assertIn(item["id"], [i["id"] for i in results])
        self.assertEqual(self.client.get("/api/documents", params={"q": "无关的银河星系"}).json(), [])

    def test_update_and_rebuild_keep_files_and_search_consistent(self):
        item = self.create(body="旧正文obsolete_identifier")
        updated = self.client.patch("/api/documents/" + item["id"], json={"body": "新正文replacement_identifier"}).json()
        self.assertEqual(updated["revision"], 2)
        self.assertEqual(self.client.get("/api/documents", params={"q": "obsolete_identifier"}).json(), [])
        self.assertEqual(len(self.client.get("/api/documents", params={"q": "replacement_identifier"}).json()), 1)
        path = self.store.root / "documents" / (item["id"] + ".md")
        self.assertEqual(path.read_text(encoding="utf-8"), updated["body"])
        path.write_text("从本地编辑的external_identifier", encoding="utf-8")
        self.client.post("/api/rebuild")
        self.assertEqual(len(self.client.get("/api/documents", params={"q": "external_identifier"}).json()), 1)

    def test_ai_permission_export_and_trashed_documents(self):
        visible = self.create(title="可分享资料", body="索引可以提高性能。")
        private = self.create(title="私有资料", body="索引私有内容secret_fixture", ai_allowed=False)
        refs = self.client.get("/api/search", params={"q": "索引"}).json()["sources"]
        self.assertEqual([r["id"] for r in refs], [visible["id"]])
        z = zipfile.ZipFile(io.BytesIO(self.client.get("/api/export").content))
        self.assertIn(visible["id"] + ".md", z.namelist())
        self.assertNotIn(private["id"] + ".md", z.namelist())
        self.client.delete("/api/documents/" + visible["id"])
        self.assertEqual(self.client.get("/api/search", params={"q": "索引"}).json()["sources"], [])
        self.assertEqual(self.client.get("/api/documents/" + visible["id"]).status_code, 404)
        self.assertEqual(len(self.client.get("/api/documents", params={"scope": "trash"}).json()), 1)
        self.client.post("/api/documents/" + visible["id"] + "/restore")
        self.assertEqual(len(self.client.get("/api/search", params={"q": "索引"}).json()["sources"]), 1)

    def test_exact_export_selection_does_not_export_all(self):
        first = self.create()
        second = self.create(title="另一条", body="另一条知识")
        z = zipfile.ZipFile(io.BytesIO(self.client.get("/api/export", params={"ids": first["id"]}).content))
        self.assertIn(first["id"] + ".md", z.namelist())
        self.assertNotIn(second["id"] + ".md", z.namelist())
        empty = zipfile.ZipFile(io.BytesIO(self.client.get("/api/export", params={"ids": ""}).content))
        self.assertEqual(empty.namelist(), ["README.md"])

    def test_uploaded_text_preserves_original_and_extracts_body(self):
        text = "# 测试知识\n\n中文文档与Python代码。".encode()
        response = self.client.post("/api/upload?collection=tech", files={"file": ("测试.txt", text, "text/plain")})
        self.assertEqual(response.status_code, 201, response.text)
        item = self.client.get("/api/documents/" + response.json()["id"]).json()
        self.assertEqual(item["status"], "inbox")
        self.assertIn("中文文档", item["body"])
        self.assertEqual(self.client.get(f"/api/documents/{item['id']}/original").content, text)
        self.assertEqual(self.client.post("/api/upload", files={"file": ("malware.exe", b"no", "application/octet-stream")}).status_code, 400)

    def test_pdf_docx_and_scan_fallback(self):
        from pypdf import PdfWriter
        from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject, NumberObject
        writer = PdfWriter()
        page = writer.add_blank_page(width=300, height=300)
        font = DictionaryObject({NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"), NameObject("/BaseFont"): NameObject("/Helvetica")})
        page[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/F1"): writer._add_object(font)})})
        stream = DecodedStreamObject(); stream.set_data(b"BT /F1 12 Tf 10 150 Td (Knowledge PDF searchable text with original page references.) Tj ET")
        page[NameObject("/Contents")] = writer._add_object(stream)
        buf = io.BytesIO(); writer.write(buf)
        response = self.client.post("/api/upload", files={"file": ("test.pdf", buf.getvalue(), "application/pdf")})
        pdf = self.client.get("/api/documents/" + response.json()["id"]).json()
        self.assertIn("第 1 页", pdf["body"])
        self.assertIn("Knowledge PDF", pdf["body"])
        blank = PdfWriter(); blank.add_blank_page(width=300, height=300); scan = io.BytesIO(); blank.write(scan)
        response = self.client.post("/api/upload", files={"file": ("scan.pdf", scan.getvalue(), "application/pdf")})
        item = self.client.get("/api/documents/" + response.json()["id"]).json()
        self.assertEqual(item["status"], "failed")
        self.assertIn("OCR", item["error"])
        self.assertTrue((self.store.root / "sources" / item["original_file"]).exists())
        doc = io.BytesIO()
        with zipfile.ZipFile(doc, "w") as z:
            z.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>中文Word知识正文</w:t></w:r></w:p></w:body></w:document>')
        response = self.client.post("/api/upload", files={"file": ("知识.docx", doc.getvalue(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")})
        self.assertIn("中文Word知识正文", self.client.get("/api/documents/" + response.json()["id"]).json()["body"])

    def test_web_capture_and_failed_capture_can_be_repaired(self):
        import trafilatura
        html = b"<html><head><title>Example knowledge</title></head><body><article><h1>Example knowledge</h1><p>Personal knowledge management preserves useful information and its sources for future reference. A good archive keeps the original document and the reader's own explanation.</p><p>Search tools should return relevant excerpts along with original source references. Notes and tags help organize the archive.</p></article></body></html>"
        body = trafilatura.extract(html, output_format="markdown")
        self.assertIn("Personal knowledge", body)
        with patch("ingest.extract_url", return_value=("Example knowledge", body, html)):
            response = self.client.post("/api/documents", json={"title": "https://example.com/article", "kind": "link", "source_url": "https://example.com/article"})
        item = self.client.get("/api/documents/" + response.json()["id"]).json()
        self.assertEqual(item["title"], "Example knowledge")
        self.assertEqual(item["status"], "inbox")
        self.assertEqual(self.client.get(f"/api/documents/{item['id']}/original").content, html)
        response = self.client.post("/api/documents", json={"title": "内网测试", "kind": "link", "source_url": "http://127.0.0.1/private"})
        failed = self.client.get("/api/documents/" + response.json()["id"]).json()
        self.assertEqual(failed["status"], "failed")
        self.assertIn("内网", failed["error"])
        self.client.patch("/api/documents/" + failed["id"], json={"body": "手动补充正文"})
        self.assertEqual(self.client.get("/api/documents/" + failed["id"]).json()["status"], "ready")

    def test_no_model_returns_real_sources_without_fabricated_ai_answer(self):
        item = self.create()
        response = self.client.post("/api/ask", json={"question": "索引"}).json()
        self.assertEqual(response["mode"], "search")
        self.assertIn(item["id"], [r["id"] for r in response["sources"]])
        self.assertIn("EXPLAIN", response["sources"][0]["excerpt"])
        self.assertEqual(self.client.post("/api/ask", json={"question": "行星风暴"}).json()["sources"], [])

    def test_model_request_citations_and_key_not_leaked_in_backup(self):
        captured = []
        class Provider(BaseHTTPRequestHandler):
            def do_POST(self):
                captured.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
                raw = json.dumps({"choices": [{"message": {"content": "索引可以辅助查询 [1]。"}}]}).encode()
                self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(raw)
            def log_message(self, *args):
                pass
        provider = ThreadingHTTPServer(("127.0.0.1", 0), Provider)
        thread = threading.Thread(target=provider.serve_forever, daemon=True); thread.start()
        try:
            self.create()
            self.create(title="私密资料", body="索引private_sentinel", ai_allowed=False)
            self.client.put("/api/settings", json={"base_url": f"http://127.0.0.1:{provider.server_port}/v1", "model": "fixture-model", "api_key": "test-only-dummy-key"})
            response = self.client.post("/api/ask", json={"question": "索引"}).json()
            self.assertEqual(response["mode"], "ai")
            self.assertIn("[1]", response["answer"])
            sent = json.dumps(captured, ensure_ascii=False)
            self.assertNotIn("private_sentinel", sent)
            self.assertIn("EXPLAIN", sent)
            self.assertNotIn("api_key", self.client.get("/api/settings").json())
            backup = zipfile.ZipFile(io.BytesIO(self.client.get("/api/export?backup=true").content))
            self.assertNotIn("settings.json", backup.namelist())
            self.assertFalse(any(b"test-only-dummy-key" in backup.read(name) for name in backup.namelist()))
        finally:
            provider.shutdown(); provider.server_close()

    def test_collections_duplicate_star_and_input_validation(self):
        c = self.client.post("/api/collections", json={"name": "测试专题"}).json()
        item = self.create(collection=c["id"], tags=["代码"])
        duplicate = self.create(collection=c["id"])
        self.assertTrue(duplicate["duplicate"])
        self.client.patch("/api/documents/" + item["id"], json={"favorite": True})
        self.assertEqual(len(self.client.get("/api/documents?scope=favorites").json()), 1)
        self.assertEqual(len(self.client.get("/api/documents", params={"tag": "代码"}).json()), 1)
        self.assertEqual(self.client.patch("/api/documents/" + item["id"], json={"tags": "invalid"}).status_code, 400)
        self.assertEqual(self.client.patch("/api/documents/" + item["id"], json={"favorite": "false"}).status_code, 400)
        self.assertEqual(self.client.post("/api/collections", json={"name": "测试专题"}).status_code, 400)
        self.assertEqual(self.client.get("/api/stats", headers={"Origin": "https://other-site.example"}).status_code, 403)

    def test_backup_roundtrip_and_sample_clear_preserve_user_documents(self):
        self.store.seed()
        user = self.create(title="真实收藏", body="来自用户的knowledge_sentinel")
        self.client.post("/api/clear-samples")
        self.assertEqual(self.store.stats()["samples"], 0)
        self.assertEqual(self.store.get(user["id"])["title"], "真实收藏")
        archive = zipfile.ZipFile(io.BytesIO(self.client.get("/api/export?backup=true").content))
        restore_path = RUNTIME / ("restore-" + uuid.uuid4().hex)
        # Only our own generated backup fixture is extracted, never arbitrary user ZIPs.
        archive.extractall(restore_path)
        restored = Store(restore_path)
        self.assertEqual(len(restored.list()), 1)
        self.assertEqual(restored.get(user["id"])["body"], "来自用户的knowledge_sentinel")

    def test_stdio_mcp_tools_enforce_ai_permissions(self):
        allowed = self.create()
        private = self.create(title="私人索引", body="索引不可分享的资料", ai_allowed=False)
        async def run():
            from mcp import ClientSession, StdioServerParameters
            from mcp.client.stdio import stdio_client
            params = StdioServerParameters(command=sys.executable, args=[str(ROOT / "backend" / "mcp_server.py")], env={**os.environ, "KNOWLEDGE_DATA_DIR": str(self.store.root), "PYTHONUTF8": "1"})
            async with stdio_client(params) as (read, write):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    tools = await session.list_tools()
                    self.assertEqual({t.name for t in tools.tools}, {"search_knowledge", "read_document", "list_collections"})
                    result = await session.call_tool("search_knowledge", {"query": "索引"})
                    data = json.loads(result.content[0].text)
                    self.assertEqual([r["id"] for r in data["sources"]], [allowed["id"]])
                    result = await session.call_tool("read_document", {"id": private["id"]})
                    self.assertIn("error", json.loads(result.content[0].text))
                    result = await session.call_tool("read_document", {"id": allowed["id"], "length": 5})
                    self.assertEqual(json.loads(result.content[0].text)["body"], self.store.get(allowed["id"])["body"][:5])
        asyncio.run(run())


if __name__ == "__main__":
    unittest.main(verbosity=2)
