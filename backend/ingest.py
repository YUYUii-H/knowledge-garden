from __future__ import annotations
import hashlib
import ipaddress
import re
import socket
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from xml.etree import ElementTree

MAX_FILE = 25 * 1024 * 1024


def validate_url(url, public_only=True):
    parts = urllib.parse.urlsplit(url)
    if parts.scheme not in {"https", "http"} or not parts.hostname or parts.username or parts.password:
        raise ValueError("请输入有效的 http 或 https 链接")
    if public_only:
        if parts.port not in {None, 80, 443}:
            raise ValueError("网页采集只支持公开网页的标准端口")
        for address in socket.getaddrinfo(parts.hostname, parts.port or 443, type=socket.SOCK_STREAM):
            if not ipaddress.ip_address(address[4][0]).is_global:
                raise ValueError("网页采集不支持本机或内网地址")
    return url


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        validate_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def extract_url(url):
    import trafilatura
    validate_url(url)
    opener = urllib.request.build_opener(SafeRedirect())
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; KnowledgeGarden/1.0; personal-archive)"})
    with opener.open(req, timeout=25) as response:
        if "html" not in response.headers.get("Content-Type", ""):
            raise ValueError("这个链接不是网页，请下载文件后导入")
        raw = response.read(5_000_001)
        if len(raw) > 5_000_000:
            raise ValueError("网页过大，请手动粘贴正文")
    body = trafilatura.extract(raw, output_format="markdown", include_tables=True, include_links=True)
    if not body or len(body.strip()) < 30:
        raise ValueError("未能提取正文，网页可能需要登录或使用脚本加载。请编辑这条资料并粘贴正文。")
    metadata = trafilatura.extract_metadata(raw)
    return (metadata.title if metadata and metadata.title else "") or urllib.parse.urlsplit(url).hostname, body, raw


def decode_text(raw):
    for encoding in ("utf-8-sig", "utf-16", "gb18030"):
        try:
            result = raw.decode(encoding)
            if "\x00" not in result:
                return result
        except UnicodeError:
            pass
    raise ValueError("无法识别文本编码，请转换为 UTF-8 后导入")


def extract_file(path: Path):
    suffix = path.suffix.lower()
    if suffix in {".md", ".txt", ".csv", ".json", ".py", ".js", ".ts", ".html"}:
        text = decode_text(path.read_bytes())
        if suffix == ".html":
            import trafilatura
            text = trafilatura.extract(text, output_format="markdown") or ""
        elif suffix in {".py", ".js", ".ts", ".json"}:
            text = "```" + suffix[1:] + "\n" + text + "\n```"
        return text
    if suffix == ".pdf":
        from pypdf import PdfReader
        reader = PdfReader(path)
        if reader.is_encrypted and not reader.decrypt(""):
            raise ValueError("PDF 已加密，请先解密后导入")
        parts = [f"## 第 {i+1} 页\n\n" + (p.extract_text() or "") for i, p in enumerate(reader.pages)]
        if sum(len(p.extract_text() or "") for p in reader.pages) < 30:
            raise ValueError("这是扫描版 PDF，当前版本未配置 OCR。原文件已保留，可手动补充正文。")
        return "\n\n".join(parts)
    if suffix == ".docx":
        with zipfile.ZipFile(path) as doc:
            info = doc.getinfo("word/document.xml")
            if info.file_size > 30_000_000:
                raise ValueError("Word 文档解压后过大")
            root = ElementTree.fromstring(doc.read("word/document.xml"))
        ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        return "\n\n".join("".join(p.itertext()) for p in root.findall(".//w:p", ns))
    raise ValueError("暂不支持这个格式。请导入 PDF、DOCX、TXT、Markdown、HTML 或代码文件。")


def process_url(store, doc_id):
    try:
        item = store.get(doc_id)
        title, body, raw = extract_url(item["source_url"])
        original = doc_id + ".html"
        (store.root / "sources" / original).write_bytes(raw)
        from store import summary
        patch = {"body": body, "summary": summary(body), "status": "inbox", "error": "", "original_file": original}
        if item["title"] == item["source_url"]:
            patch["title"] = title
        store.update(doc_id, patch)
    except Exception as e:
        try:
            store.update(doc_id, {"status": "failed", "error": str(e)[:400]})
        except KeyError:
            pass


def process_file(store, doc_id):
    try:
        item = store.get(doc_id)
        body = extract_file(store.root / "sources" / item["original_file"])
        if not body.strip():
            raise ValueError("没有提取到正文。原文件已保存，请手动补充内容。")
        from store import summary
        store.update(doc_id, {"body": body, "summary": summary(body), "status": "inbox", "error": ""})
    except Exception as e:
        try:
            store.update(doc_id, {"status": "failed", "error": str(e)[:400]})
        except KeyError:
            pass
