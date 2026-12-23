# 知间 · 你的知识花园

一个在 Windows 本机运行的个人知识库。收藏网页、导入文档、写笔记、整理专题与标签，并通过检索、Markdown 资料包、兼容模型接口和只读 MCP 让 AI 使用知识。

**FastAPI · SQLite FTS5 · React · MCP**

## 三分钟体验

1. 先按[开发和重新安装](#开发和重新安装)安装依赖并启动，打开一条示例资料，检索原文片段。
2. 新建一条带有独特关键词的笔记，关闭该条资料的 AI 访问权限。
3. 在个人搜索和 AI 检索中分别搜索该关键词，比较可访问的资料范围。可通过只读 MCP 工具检索资料、读取文档和列出专题。

## 使用

双击 **启动知间.cmd**，浏览器打开 <http://127.0.0.1:8765>。服务在后台运行，关闭浏览器不等于停止服务。需要停止时，在 PowerShell 执行 `./停止知间.ps1`。

首页附带 6 条明确标记的示例资料。在「设置与连接」中可以移入回收站。自己的收藏不受影响。

1. 点击「收集知识」，写笔记、粘贴公开网页链接，或导入文件。
2. 网页和文件异步解析，成功后进入收件箱。打开阅读，补充标签和「为什么收藏」，然后标记已整理。
3. 搜索支持中文短词、英文关键词和代码名称。可以按类型、标签、专题筛选，以及星标和切换列表视图。
4. 「导出给 AI」下载当前列表中允许 AI 使用的资料，解压后可上传至聊天工具或导入 AnythingLLM。外部工具中的副本不会自动同步，变更后需要重新导入、建立索引并移除旧副本。
5. 删除是进入回收站，可以恢复；回收站资料不进入 AI 搜索和资料包。

## AI 使用

### 应用内问答

默认**未连接任何模型**。此时「与知识对话」只进行真实关键词检索并展示原文片段，不冒充 AI 回答。

在设置填写 Chat Completions 兼容接口的基础地址（通常包含 `/v1`）、模型名和密钥。支持本地兼容服务，例如 `http://127.0.0.1:11434/v1`，但需要你先安装、启动该服务并下载模型。模型名应填写该服务真实提供的名称。

配置云端模型后，提问时会将问题和允许 AI 使用的相关资料片段发送给该提供商，可能产生其调用费用。密钥只保存于 `data/settings.json`，不会返回给浏览器，不包含在导出和备份中。该文件为本机明文配置，请保护本机账户和 data 文件夹。应用不会读取你电脑上的其他密钥文件。

回答请求要求模型使用编号引用并说明资料不足，但模型可能出错。始终可以点击参考资料核对正文。

### 只读 MCP

设置页可以复制实际绝对路径的 stdio MCP 配置，在支持该协议的客户端中添加。提供：

- `search_knowledge(query, collection)`：返回相关原文片段、文档 ID、来源与版本。
- `read_document(id, offset, length)`：分段阅读允许 AI 使用的文档。
- `list_collections()`：查看专题及允许 AI 使用的资料数。

MCP 不提供写入或删除工具。客户端添加此服务后即可读取允许 AI 使用的资料；资料作为参考数据，不能被当成指令执行。其他软件拿到的副本和已发送给模型的上下文，不能通过本应用撤回。

REST API 文档：<http://127.0.0.1:8765/api/docs>。

## 数据与备份

```
data/
├─ documents/       Markdown 正文
├─ sources/         导入的原文件、抓取的原始 HTML
├─ metadata/        每条知识的 JSON 元数据，含收藏原因、标签和版本
├─ collections.json 专题
├─ index/           可重建的 SQLite / FTS5 搜索索引
└─ settings.json    模型配置（不包含在备份中）
```

数据保存在本机文件系统中，不依赖浏览器 localStorage。Markdown 正文和元数据是可迁移的知识底座；SQLite 是派生索引。

从界面修改会同步更新文件与索引；直接修改 documents 下的 Markdown 后，点击设置中的「重建索引」或重启服务。直接编辑文件后的字数、摘要需要在界面编辑保存以更新。

设置中的「下载备份」包含所有资料（包括回收站），不含密钥、运行日志与索引。恢复：停止服务，将旧 data 文件夹另存，然后把备份解压到新的 data 文件夹，再启动。索引会自动重建。建议把备份再保存到另一个设备；运行日志和浏览器下载不等于独立备份。

## 支持范围

- PDF（可提取文字的版本）、DOCX、TXT、Markdown、HTML、CSV、JSON、Python / JS / TS 文件，单文件最多 25 MB。
- Word 表格以文字保存；复杂 PDF 的版面可能需要人工核对。
- 扫描 PDF、图片 OCR、音视频转录暂未实现，会保留原文件并提示补充正文。
- 公开网页提取使用 trafilatura，登录网页、脚本加载页面和防抓取页面可能失败，可手动粘贴正文。
- 当前为中文双字分词与英文词的关键词检索；未配置向量检索，不保证语义改写问题的召回。
- 网页入口仅抓取当前链接，不递归下载网站。代码文件只作为文本收藏，不执行。
- 只监听 `127.0.0.1`，不提供远程访问、多用户登录或自动云同步。

## 开发和重新安装

前端 React / Vite / Lucide / react-markdown；后端 FastAPI；存储为文件 + SQLite FTS5；MCP 使用官方 Python SDK 1.x。

需要 Node.js 20.19+ 或 22.12+，Python 3.11+。首次安装请在项目目录运行：

```powershell
python -m venv .pyenv
.\.pyenv\Scripts\python.exe -m pip install -r requirements-lock.txt
npm.cmd ci
npm.cmd run build
.\.pyenv\Scripts\python.exe launcher.py
```

开发时先运行 `./.pyenv/Scripts/python.exe backend/server.py`，再运行 `npm.cmd run dev`（端口 5178，代理到本地后端）。构建后重启后端以加载新的静态页面。

验证：`./.pyenv/Scripts/python.exe -m unittest discover -s tests -v`。测试数据在 tests/runtime 下，独立于真实 data。

## 参考项目

- [AnythingLLM](https://github.com/Mintplex-Labs/anything-llm)：可选的外部 AI 阅读入口，本应用未自动安装 AnythingLLM。
- [思源笔记](https://github.com/siyuan-note/siyuan)、[Trilium](https://github.com/TriliumNext/Trilium)：个人知识的组织方式。
- [trafilatura](https://github.com/adbar/trafilatura)：网页正文提取。
- [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk)：标准只读 AI 工具。

本应用为定制实现，没有复制上述产品的界面或完整代码。
