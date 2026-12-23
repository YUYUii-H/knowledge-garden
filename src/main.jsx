import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Sprout, Search, Plus, Library, Inbox, Star, Sparkles, Settings, ChevronRight, ArrowUpRight, ArrowRight, FileText, Link2, StickyNote, Folder, Download, Upload, X, Check, LayoutGrid, List, ChevronDown, MoreHorizontal, BookOpen, ShieldCheck, Trash2, RotateCcw, Copy, ExternalLink, Leaf, Send, Menu, LoaderCircle, Pencil, Hash, CircleHelp, CheckCircle2, AlertCircle, Compass, Cable, HardDrive, Layers, PanelLeftClose } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './style.css';
import './monochrome.css';
import './library-scale.css';

const iconSize = 18;
const typeMap = { note: { name: '笔记', Icon: StickyNote }, link: { name: '网页', Icon: Link2 }, file: { name: '文件', Icon: FileText } };
const statusMap = { ready: '已整理', inbox: '待整理', processing: '解析中', failed: '需补充正文' };
const blankStats = { total: 0, inbox: 0, favorites: 0, ai_ready: 0, words: 0, samples: 0, tags: [], collections: [] };
const formatDate = value => new Date(value).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
const isHttp = value => /^https?:\/\//i.test(value || '');

async function api(path, options = {}) {
  const response = await fetch('/api' + path, {
    ...options,
    headers: { ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = json.error || json.detail;
    throw new Error(typeof detail === 'string' ? detail : '操作未完成，请检查填写内容后重试');
  }
  return json;
}
const jsonOptions = (method, data) => ({ method, body: JSON.stringify(data) });

function Botanical({ small = false }) {
  return <svg className={small ? 'botanical small' : 'botanical'} viewBox="0 0 300 230" fill="none" aria-hidden="true">
    <ellipse cx="163" cy="211" rx="93" ry="9" fill="#ced6bb" opacity=".38" />
    <circle cx="195" cy="94" r="72" fill="#e4e8d8" />
    <circle cx="218" cy="46" r="11" fill="#d2b673" opacity=".65" />
    <path d="M150 198C139 165 152 128 159 85" stroke="#34594b" strokeWidth="3" strokeLinecap="round" />
    <path d="M153 145C102 154 102 109 108 106C148 105 158 132 153 145Z" fill="#8caa81" />
    <path d="M154 120C179 122 207 94 198 75C165 77 151 94 154 120Z" fill="#436d56" />
    <path d="M159 92C131 93 123 73 134 51C160 55 171 73 159 92Z" fill="#b0bd8e" />
    <path d="M145 174C166 180 197 163 194 143C164 135 144 156 145 174Z" fill="#7d9a70" />
    <path d="M109 112L152 142M194 81L155 115M137 57L159 88M190 149L147 171" stroke="#eef0db" strokeWidth="1.3" opacity=".7" />
    <path d="M87 201L80 166M80 181C58 177 51 164 56 151C76 151 87 169 80 181Z" fill="#b6c4a6" />
    <path d="M82 182C98 178 106 161 98 153C82 157 77 168 82 182Z" fill="#94ab8a" />
    <rect x="69" y="195" width="28" height="12" rx="3" fill="#d6c3a3" />
    <path d="M126 185H173L170 207H132L126 185Z" fill="#f2f0e5" stroke="#bcc7ae" />
    <path d="M207 184L242 173L252 199L216 211L207 184Z" fill="#efe5cf" stroke="#d0bd91" />
    <path d="M208 182L222 178L230 203L216 208Z" fill="#d4bd87" />
    <path d="M227 182L240 178M230 187L243 183M231 193L242 189" stroke="#c2ae85" strokeLinecap="round" />
    <path d="M51 103h10M56 98v10M231 130h8M235 126v8" stroke="#b0b895" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="85" cy="74" r="3" fill="#b7c6a7" />
  </svg>;
}

function IconButton({ children, label, className = '', ...props }) {
  return <button type="button" className={'icon-button ' + className} aria-label={label} title={label} {...props}>{children}</button>;
}

function Modal({ children, onClose, title, wide = false, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const prior = document.activeElement;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector('input,textarea,button,select')?.focus();
    const keydown = event => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const focusable = [...(ref.current?.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select,a[href]') || [])];
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = old; document.removeEventListener('keydown', keydown); prior?.focus(); };
  }, []);
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section ref={ref} role="dialog" aria-modal="true" aria-label={title} className={`modal ${wide ? 'wide' : ''} ${className}`}>
      <header className="modal-header"><div><span className="eyebrow">PERSONAL KNOWLEDGE</span><h2>{title}</h2></div><IconButton label="关闭" onClick={onClose}><X size={20} /></IconButton></header>
      {children}
    </section>
  </div>;
}

function CollectModal({ collections, initialCollection, initialType = 'note', onClose, onDone, notify }) {
  const [type, setType] = useState(initialType);
  const [form, setForm] = useState({ title: '', body: '', source_url: '', collection: initialCollection || collections[0]?.id || 'learning', tags: '', why: '', ai_allowed: true, status: 'ready' });
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      if (type === 'file') {
        if (!files.length) throw new Error('先选择一个或多个文件');
        for (const file of files) {
          const data = new FormData(); data.append('file', file);
          await api(`/upload?collection=${encodeURIComponent(form.collection)}&ai_allowed=${form.ai_allowed}`, { method: 'POST', body: data });
        }
        notify(`已保存 ${files.length} 个原文件，正在解析正文`);
      } else {
        const data = { ...form, kind: type, title: form.title.trim() || (type === 'link' ? form.source_url.trim() : ''), tags: form.tags.split(/[,，]/).map(t => t.trim()).filter(Boolean) };
        if (!data.title) throw new Error('给这条知识起一个标题吧');
        if (type === 'note' && !data.body.trim()) throw new Error('请写下要保存的内容');
        const result = await api('/documents', jsonOptions('POST', data));
        notify(result.duplicate ? '这份正文已经收藏，已为你保留原有资料' : type === 'link' && !form.body ? '链接已收藏，正在提取正文' : '知识已收藏，留给未来的自己');
      }
      onDone(); onClose();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <Modal title="收集一条好知识" onClose={onClose} className="collect-modal">
    <div className="modal-body"><p className="muted modal-intro">一篇文章、一份资料，或一个值得留下的想法。</p>
      <div className="segmented collect-tabs">{Object.entries(typeMap).map(([key, { name, Icon }]) => <button type="button" key={key} className={type === key ? 'selected' : ''} onClick={() => { setType(key); setError(''); }}><Icon size={17} />{key === 'note' ? '写笔记' : key === 'link' ? '收藏链接' : '导入文件'}</button>)}</div>
      <form onSubmit={submit}>
        {type === 'link' && <label>网页链接<input autoFocus type="url" required placeholder="https://…" value={form.source_url} onChange={e => set('source_url', e.target.value)} /><small>公开网页会自动提取正文。需要登录的网页可以在下方粘贴正文。</small></label>}
        {type !== 'file' && <><label>标题{type === 'link' && <span className="optional">可选，留空自动提取</span>}<input required={type === 'note'} maxLength={240} placeholder="这条知识讲了什么？" value={form.title} onChange={e => set('title', e.target.value)} /></label>
          <label>{type === 'link' ? '正文' : '内容'}{type === 'link' && <span className="optional">可选</span>}<textarea className="note-input" required={type === 'note'} placeholder={type === 'link' ? '自动提取遇到困难时，也可以直接粘贴原文…' : '写下你的知识。支持 Markdown 标题、列表和代码。'} value={form.body} onChange={e => set('body', e.target.value)} /></label></>}
        {type === 'file' && <div className="drop-zone" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); setFiles([...e.dataTransfer.files]); }}>
          <div className="upload-icon"><Upload size={26} /></div><h3>{files.length ? `已选择 ${files.length} 个文件` : '把有用的资料，放进这里'}</h3>
          <p>{files.length ? files.map(f => f.name).join('、') : '拖入文件，或点击下方按钮选择'}</p><button type="button" className="button secondary" onClick={() => input.current.click()}>选择文件</button>
          <input ref={input} type="file" multiple accept=".pdf,.docx,.txt,.md,.html,.csv,.json,.py,.js,.ts" hidden onChange={e => setFiles([...e.target.files])} /><small>PDF · DOCX · Markdown · TXT · HTML · 代码 / 单个文件最多 25 MB</small>
        </div>}
        <div className="form-row"><label>放入专题<select value={form.collection} onChange={e => set('collection', e.target.value)}>{collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{type !== 'file' && <label>标签<span className="optional">用逗号分隔</span><input placeholder="例如：AI，阅读，方法" value={form.tags} onChange={e => set('tags', e.target.value)} /></label>}</div>
        {type !== 'file' && <label>为什么收藏<span className="optional">留一句给未来的自己</span><input placeholder="以后在什么场景下会用到？" value={form.why} onChange={e => set('why', e.target.value)} /></label>}
        <label className="checkbox-row"><input type="checkbox" checked={form.ai_allowed} onChange={e => set('ai_allowed', e.target.checked)} /><div>允许 AI 使用这条资料<small>进入 AI 检索和资料包；连接外部模型后，相关片段会发送给该模型。</small></div></label>
        {error && <div className="inline-error" role="alert"><AlertCircle size={16} />{error}</div>}
        <footer className="modal-footer"><span><ShieldCheck size={14} />原始资料保存在本机</span><button className="button primary" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}{busy ? '保存中…' : '收藏知识'}</button></footer>
      </form>
    </div>
  </Modal>;
}

function Reader({ id, onClose, onChange, notify, collections, onAsk }) {
  const [doc, setDoc] = useState(null);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { api('/documents/' + id).then(d => { setDoc(d); setDraft({ ...d, tags: d.tags.join('，') }); }).catch(e => setError(e.message)); }, [id]);
  async function save() {
    setBusy(true); setError('');
    try {
      const d = await api('/documents/' + id, jsonOptions('PATCH', { title: draft.title, body: draft.body, summary: draft.summary, tags: draft.tags.split(/[,，]/).map(t => t.trim()).filter(Boolean), collection: draft.collection, why: draft.why, ai_allowed: draft.ai_allowed, status: 'ready' }));
      setDoc(d); setEdit(false); onChange(); notify('已保存，搜索索引同步更新');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function toggleFavorite() {
    try { const d = await api('/documents/' + id, jsonOptions('PATCH', { favorite: !doc.favorite })); setDoc(d); onChange(); }
    catch (e) { setError(e.message); }
  }
  async function remove() {
    try { await api('/documents/' + id, { method: 'DELETE' }); onChange(); onClose(); notify('已放入回收站，可随时恢复'); }
    catch (e) { setError(e.message); }
  }
  const set = (key, value) => setDraft(old => ({ ...old, [key]: value }));
  return <Modal title={edit ? '编辑知识' : '在知识里，停留一会儿'} wide onClose={onClose} className="reader-modal">
    {error && <div className="inline-error reader-error">{error}</div>}
    {!doc ? <div className="loading-state"><LoaderCircle className="spin" />正在打开资料…</div> : <>
      <div className="reader-toolbar"><div className="reader-breadcrumb"><Folder size={15} />{collections.find(c => c.id === doc.collection)?.name}<ChevronRight size={14} />{typeMap[doc.kind]?.name}{doc.sample && <span className="sample-badge">示例</span>}</div>
        <div className="row-actions"><IconButton label={doc.favorite ? '取消星标' : '添加星标'} onClick={toggleFavorite}><Star size={18} fill={doc.favorite ? '#52525b' : 'none'} color={doc.favorite ? '#52525b' : 'currentColor'} /></IconButton><a className="icon-button" title="下载 Markdown" aria-label="下载 Markdown" href={`/api/documents/${id}/markdown`}><Download size={18} /></a><IconButton label="移入回收站" onClick={remove}><Trash2 size={17} /></IconButton><button className="button secondary compact" onClick={() => { setEdit(!edit); setDraft({ ...doc, tags: doc.tags.join('，') }); }}><Pencil size={14} />{edit ? '取消编辑' : '编辑'}</button></div>
      </div>
      {edit ? <div className="reader-editor"><label>标题<input value={draft.title} maxLength={240} onChange={e => set('title', e.target.value)} /></label><div className="form-row"><label>专题<select value={draft.collection} onChange={e => set('collection', e.target.value)}>{collections.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label><label>标签<input value={draft.tags} onChange={e => set('tags', e.target.value)} /></label></div><label>摘要<textarea rows={2} value={draft.summary} onChange={e => set('summary', e.target.value)} /></label><label>为什么收藏<input value={draft.why} onChange={e => set('why', e.target.value)} /></label><label>正文 · Markdown<textarea className="markdown-editor" value={draft.body} onChange={e => set('body', e.target.value)} /></label><label className="checkbox-row"><input type="checkbox" checked={draft.ai_allowed} onChange={e => set('ai_allowed', e.target.checked)} />允许 AI 使用</label><div className="editor-footer"><button className="button primary" disabled={busy} onClick={save}>{busy ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}保存修改</button></div></div> : <div className="reader-scroll">
        <div className="reader-title"><h1>{doc.title}</h1><div className="reader-meta"><span>收藏于 {new Date(doc.created_at).toLocaleDateString('zh-CN')}</span><span>·</span><span>{doc.word_count.toLocaleString()} 字</span><span>·</span><span>版本 {doc.revision}</span>{doc.ai_allowed && <span className="ai-badge"><Sparkles size={12} />AI 可用</span>}</div><div className="tag-row">{doc.tags.map(t => <span className="tag" key={t}># {t}</span>)}</div></div>
        {doc.why && <aside className="why-note"><Leaf size={18} /><div><b>留给未来的自己</b><p>{doc.why}</p></div></aside>}
        {doc.error && <aside className="processing-error"><AlertCircle size={18} /><div><b>原资料已保留，正文还需要补充</b><p>{doc.error}</p><button className="text-button" onClick={() => setEdit(true)}>手动补充正文 <ArrowRight size={14} /></button></div></aside>}
        {doc.status === 'processing' && <div className="notice"><LoaderCircle size={15} className="spin" />正在解析。完成后重新打开即可阅读。</div>}
        <article className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{doc.body || '这条资料还没有正文。可以点击「编辑」补充。'}</ReactMarkdown></article>
        <footer className="source-footer"><div><Link2 size={16} /><div><span>原始来源</span>{isHttp(doc.source_url) ? <a href={doc.source_url} target="_blank" rel="noreferrer">{doc.source_url}<ExternalLink size={12} /></a> : <p>{doc.original_name || '个人笔记 · 本机保存'}</p>}</div></div>{doc.original_file && <a href={`/api/documents/${id}/original`} className="button secondary compact"><Download size={14} />原文件</a>}</footer>
        {doc.ai_allowed && doc.body && <button className="reader-ask" onClick={() => { onAsk(doc); onClose(); }}><Sparkles size={18} /><span>让 AI 帮我理解这条知识</span><ArrowUpRight size={18} /></button>}
      </div>}
    </>}
  </Modal>;
}

function KnowledgeCard({ item, collections, onOpen, onStar, view, onRestore }) {
  const { Icon, name } = typeMap[item.kind] || typeMap.note;
  const c = collections.find(c => c.id === item.collection);
  return <article className={`knowledge-card ${c?.color || 'sage'} ${view === 'list' ? 'list-card' : ''}`}>
    <div className="card-top"><span className={'type-icon ' + item.kind}><Icon size={18} /></span><span className="type-label">{name}</span>{item.sample && <span className="sample-badge">示例</span>}<div className="card-top-spacer" /><IconButton className={item.favorite ? 'is-starred' : ''} label={item.favorite ? '取消星标' : '添加星标'} onClick={() => onStar(item)}><Star size={17} fill={item.favorite ? 'currentColor' : 'none'} /></IconButton></div>
    <button className="card-content" onClick={() => !item.deleted_at && onOpen(item.id)} disabled={Boolean(item.deleted_at)}><h3>{item.title}</h3><p>{item.snippet || item.summary || '一点新知识，等待慢慢整理。'}</p></button>
    <div className="card-tags">{item.tags.slice(0, 3).map(t => <span key={t}>{t}</span>)}</div>
    <footer className="card-footer"><span className="collection-dot"><i />{c?.name || '未分类'}</span><span>{item.status === 'processing' ? <><LoaderCircle size={12} className="spin" />解析中</> : item.status === 'failed' ? <span className="failed-label">需补充</span> : item.status === 'inbox' ? <span className="inbox-label">待整理</span> : formatDate(item.created_at)}</span>{item.deleted_at ? <button className="text-button" onClick={() => onRestore(item.id)}><RotateCcw size={13} />恢复</button> : item.ai_allowed && <span className="card-ai" title="允许 AI 使用"><Sparkles size={13} /></span>}</footer>
  </article>;
}

function EmptyState({ search, scope, onCollect }) {
  return <div className="empty-state"><div className="empty-icon">{search ? <Search size={30} /> : <Sprout size={32} />}</div><h3>{search ? '还没有找到这条知识' : scope === 'favorites' ? '把重要的知识，点亮一颗星' : scope === 'inbox' ? '收件箱已经整理好了' : scope === 'trash' ? '回收站是空的' : '知识花园，从一条收藏开始'}</h3><p>{search ? '试试更短的关键词，或调整专题和类型筛选。' : scope === 'inbox' ? '下一次遇见好知识，先放进来，再慢慢整理。' : '收藏文章、导入资料，或写下自己的想法。'}</p>{scope !== 'trash' && <button className="button secondary" onClick={onCollect}><Plus size={16} />收集知识</button>}</div>;
}

function ChatView({ stats, settings, notify, onOpen, onSettings, selectedDoc, clearSelected }) {
  const [question, setQuestion] = useState('');
  const [collection, setCollection] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const bottom = useRef(null);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages, busy]);
  async function ask(value = question) {
    if (!value.trim() || busy) return;
    setQuestion(''); setBusy(true);
    setMessages(old => [...old, { role: 'user', content: value }]);
    try {
      const result = await api('/ask', jsonOptions('POST', { question: value, collection, ids: selectedDoc ? [selectedDoc.id] : null }));
      setMessages(old => [...old, { role: 'assistant', ...result }]);
    } catch (e) { setMessages(old => [...old, { role: 'error', content: e.message }]); }
    finally { setBusy(false); }
  }
  const examples = ['怎样让 AI 使用我的知识？', '帮我找到阅读笔记的整理方法', '有哪些可以复用的项目经验？'];
  return <div className="chat-page">
    <div className="page-heading"><div><span className="eyebrow">THINK WITH YOUR KNOWLEDGE</span><h1>与知识对话<span className="title-period">.</span></h1><p>让收藏过的知识，参与下一次思考。</p></div><button className="button secondary compact" onClick={() => setMessages([])}><Plus size={15} />新对话</button></div>
    <div className="chat-shell">
      <div className="chat-shell-top"><span><span className="green-dot" />{stats.ai_ready} 条知识可供检索</span><button className="text-button" onClick={onSettings}>{settings?.configured ? settings.model : '连接 AI 模型'}<ChevronRight size={14} /></button></div>
      <div className="chat-conversation">
        {!messages.length ? <div className="chat-welcome"><div className="chat-mark"><Sparkles size={30} /></div><span className="eyebrow">YOUR IDEAS, CONNECTED</span><h2>你已经知道的，<br />比你想象的更多。</h2><p>{settings?.configured ? '从你的资料中寻找线索，生成可以追溯的回答。' : '先从资料中寻找线索。连接模型后，还能生成带引用的回答。'}</p><div className="question-suggestions">{examples.map((q, i) => <button onClick={() => ask(q)} key={q}><span>0{i+1}</span>{q}<ArrowUpRight size={16} /></button>)}</div></div> : messages.map((m, i) => <div className={`chat-message ${m.role}`} key={i}>{m.role === 'user' ? <><div className="user-avatar">我</div><p>{m.content}</p></> : m.role === 'error' ? <><AlertCircle size={18} /><p>{m.content}</p></> : <><div className="assistant-avatar"><Sprout size={19} /></div><div className="assistant-content"><div className="message-meta">知间<span>{m.mode === 'ai' ? '基于资料生成' : '资料检索'}</span></div><article className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.answer}</ReactMarkdown></article>{m.sources?.length > 0 && <div className="answer-sources"><span className="source-caption">参考资料 · 点击核对原文</span>{m.sources.map((s, j) => <button key={s.id} onClick={() => onOpen(s.id)}><span className="reference-number">{j+1}</span><div><b>{s.title}</b>{m.mode === 'search' && <p>{s.excerpt.slice(0, 350)}</p>}<small>版本 {s.revision}{s.sample ? ' · 示例资料' : ''}</small></div><ArrowUpRight size={15} /></button>)}</div>}</div></>}</div>)}
        {busy && <div className="chat-message assistant"><div className="assistant-avatar"><Sprout size={19} /></div><div className="thinking"><span /><span /><span />{settings?.configured ? '正在检索资料并生成回答…' : '正在寻找相关资料…'}</div></div>}<div ref={bottom} />
      </div>
      <form className="chat-composer" onSubmit={e => { e.preventDefault(); ask(); }}>{selectedDoc && <div className="selected-context"><FileText size={14} />仅使用：{selectedDoc.title}<IconButton label="取消限定资料" onClick={clearSelected}><X size={14} /></IconButton></div>}<textarea aria-label="向知识库提问" placeholder="问问你的知识库…" value={question} onChange={e => setQuestion(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(); } }} rows={2} maxLength={1000} /><div className="composer-footer"><div><Folder size={14} /><select aria-label="检索专题" value={collection} onChange={e => setCollection(e.target.value)}><option value="">全部专题</option>{stats.collections.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select><span className="composer-hint">Enter 发送 · Shift + Enter 换行</span></div><button className="send-button" disabled={busy || !question.trim()} aria-label="发送问题">{busy ? <LoaderCircle className="spin" size={19} /> : <ArrowRight size={20} />}</button></div></form>
      <p className="chat-footnote"><ShieldCheck size={12} />仅检索允许 AI 使用的资料。生成的回答仍需要结合原文核对。</p>
    </div>
  </div>;
}

function SettingsView({ settings, stats, refreshSettings, refresh, notify, confirm }) {
  const [form, setForm] = useState({ base_url: '', model: '', api_key: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (settings) setForm({ base_url: settings.base_url, model: settings.model, api_key: '' }); }, [settings]);
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));
  async function save(e) {
    e.preventDefault(); setBusy(true);
    try { await api('/settings', jsonOptions('PUT', form)); await refreshSettings(); notify('模型配置已保存在本机'); }
    catch (e) { notify(e.message, 'error'); } finally { setBusy(false); }
  }
  async function copyMcp() {
    try { await navigator.clipboard.writeText(JSON.stringify({ mcpServers: { 'knowledge-garden': settings.mcp } }, null, 2)); notify('MCP 配置已复制'); }
    catch { notify('复制失败，请手动选择配置文本', 'error'); }
  }
  return <div className="settings-page"><div className="page-heading"><div><span className="eyebrow">MAKE IT YOURS</span><h1>你的知识，你做主<span className="title-period">.</span></h1><p>连接 AI，也照顾好属于自己的积累。</p></div></div>
    <div className="settings-grid"><section className="settings-card"><div className="settings-card-title"><div className="setting-icon"><Sparkles size={21} /></div><div><h2>连接 AI 模型</h2><p>支持兼容 Chat Completions 的本地或云端接口</p></div><span className={'connection-badge ' + (settings?.configured ? 'connected' : '')}>{settings?.configured ? '已配置' : '未连接'}</span></div>
      <form onSubmit={save}><label>接口基础地址<input type="url" placeholder="例如：http://127.0.0.1:11434/v1" value={form.base_url} onChange={e => set('base_url', e.target.value)} /><small>填写包含 /v1 的基础地址，或完整的 /chat/completions 地址。</small></label><div className="form-row"><label>模型名称<input placeholder="填写服务提供的模型名" value={form.model} onChange={e => set('model', e.target.value)} /></label><label>API 密钥<input type="password" autoComplete="new-password" placeholder={settings?.has_key ? '已保存，留空保留原密钥' : '本地服务可留空'} value={form.api_key} onChange={e => set('api_key', e.target.value)} /></label></div><div className="privacy-note"><ShieldCheck size={16} /><p>使用云端模型时，问题和检索到的资料片段会发送给该服务。密钥仅保存在本机，不进入导出和备份。</p></div><div className="settings-actions">{settings?.has_key && <button type="button" className="text-button" onClick={() => confirm({ title: '移除保存的密钥？', text: '本机保存的模型密钥会被清除，知识资料不会受到影响。', action: async () => { await api('/settings', jsonOptions('PUT', { clear_key: true })); refreshSettings(); notify('密钥已移除'); } })}>移除密钥</button>}<button className="button primary compact" disabled={busy}>{busy ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}保存配置</button></div></form>
    </section>
    <section className="settings-card mcp-card"><div className="settings-card-title"><div className="setting-icon blue"><Cable size={21} /></div><div><h2>让其他 AI 读取知识</h2><p>只读 MCP 接口 · 搜索、阅读和专题列表</p></div></div><p className="setting-description">将配置添加到支持本地 stdio MCP 的 AI 客户端。工具只开放允许 AI 使用的资料，回收站内容不会被检索。</p><div className="code-block"><button className="copy-code" onClick={copyMcp} aria-label="复制 MCP 配置"><Copy size={15} /></button><pre>{settings ? JSON.stringify({ mcpServers: { 'knowledge-garden': settings.mcp } }, null, 2) : '加载配置中…'}</pre></div><div className="tool-chips"><span>search_knowledge</span><span>read_document</span><span>list_collections</span></div><a className="text-button" href="/api/docs" target="_blank" rel="noreferrer">查看本地 API 文档 <ArrowUpRight size={14} /></a></section>
    <section className="settings-card"><div className="settings-card-title"><div className="setting-icon amber"><HardDrive size={21} /></div><div><h2>保存与备份</h2><p>正文是文件，索引可以重建</p></div></div><div className="data-location"><span>知识保存位置</span><code>{settings?.data_path || '加载中…'}</code></div><div className="settings-action-row"><div><b>完整资料备份</b><p>包含原文件、Markdown、元数据和专题，不含密钥。</p></div><a href="/api/export?backup=true" className="button secondary compact"><Download size={15} />下载备份</a></div><div className="settings-action-row"><div><b>重建搜索索引</b><p>直接修改本地 Markdown 后，用它更新检索内容。</p></div><button className="button secondary compact" onClick={async () => { try { const r = await api('/rebuild', { method: 'POST' }); refresh(); notify(`已重新索引 ${r.count} 条资料`); } catch (e) { notify(e.message, 'error'); } }}><RotateCcw size={15} />重建索引</button></div></section>
    <section className="settings-card"><div className="settings-card-title"><div className="setting-icon rose"><Compass size={21} /></div><div><h2>从示例到自己的积累</h2><p>示例只是起点，你的知识才是主角</p></div></div><p className="setting-description">当前有 {stats.samples} 条示例资料。移除后会进入回收站，自己收藏的资料会保留。</p><button className="button secondary compact" disabled={!stats.samples} onClick={() => confirm({ title: '移除示例资料？', text: '示例会进入回收站，可以恢复。你自己收藏的资料会保留。', action: async () => { const r = await api('/clear-samples', { method: 'POST' }); refresh(); notify(`已移除 ${r.count} 条示例资料`); } })}><Trash2 size={15} />移除示例资料</button><div className="setting-tip"><Leaf size={18} /><p>收集不用很多，先留下你真的会用到的知识。</p></div></section></div>
  </div>;
}

function CollectionModal({ onClose, onDone, notify }) {
  const [name, setName] = useState(''); const [desc, setDesc] = useState(''); const [color, setColor] = useState('sage'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  return <Modal title="种下一个新专题" onClose={onClose}><form className="modal-body" onSubmit={async e => { e.preventDefault(); setBusy(true); try { await api('/collections', jsonOptions('POST', { name, description: desc, color })); onDone(); onClose(); notify('新专题已创建'); } catch (e) { setError(e.message); } finally { setBusy(false); } }}><label>专题名称<input required autoFocus maxLength={60} placeholder="例如：设计与审美" value={name} onChange={e => setName(e.target.value)} /></label><label>一句话介绍<input maxLength={200} placeholder="你想在这里积累什么？" value={desc} onChange={e => setDesc(e.target.value)} /></label><label>专题颜色</label><div className="color-choices">{['sage', 'blue', 'amber', 'rose'].map(c => <button type="button" aria-label={`选择${{ sage: '绿色', blue: '蓝色', amber: '黄色', rose: '粉色' }[c]}`} key={c} className={`${c} ${color === c ? 'active' : ''}`} onClick={() => setColor(c)}>{color === c && <Check size={17} />}</button>)}</div>{error && <div className="inline-error">{error}</div>}<div className="editor-footer"><button className="button primary" disabled={busy}><Plus size={16} />创建专题</button></div></form></Modal>;
}

function App() {
  const [stats, setStats] = useState(blankStats);
  const [items, setItems] = useState([]);
  const [settings, setSettings] = useState(null);
  const [scope, setScope] = useState('all');
  const [collection, setCollection] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [tag, setTag] = useState('');
  const [view, setView] = useState('grid');
  const [sort, setSort] = useState('recent');
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [collect, setCollect] = useState(null);
  const [reader, setReader] = useState(null);
  const [newCollection, setNewCollection] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [toast, setToast] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const searchRef = useRef(null);
  const timer = useRef(null);
  const notify = (text, type = 'success') => { clearTimeout(timer.current); setToast({ text, type }); timer.current = setTimeout(() => setToast(null), 4500); };
  const refresh = () => setRefreshKey(k => k + 1);
  const refreshSettings = () => api('/settings').then(setSettings);
  useEffect(() => { refreshSettings().catch(e => notify(e.message, 'error')); }, []);
  useEffect(() => { api('/stats').then(setStats).catch(e => setLoadError(e.message)); }, [refreshKey]);
  useEffect(() => {
    let cancelled = false;
    const timeout = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams({ q: query, collection, scope: ['all', 'favorites', 'inbox', 'trash'].includes(scope) ? scope : 'all', kind, tag });
      api('/documents?' + params).then(d => { if (!cancelled) { setItems(d); setLoadError(''); } }).catch(e => { if (!cancelled) setLoadError(e.message); }).finally(() => { if (!cancelled) setLoading(false); });
    }, query ? 180 : 0);
    return () => { cancelled = true; clearTimeout(timeout); };
  }, [query, collection, scope, kind, tag, refreshKey]);
  useEffect(() => {
    const polling = setInterval(() => { if (items.some(i => i.status === 'processing')) refresh(); }, 2500);
    return () => clearInterval(polling);
  }, [items]);
  useEffect(() => {
    const keyboard = e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setScope('all'); searchRef.current?.focus(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); setCollect('note'); }
    };
    window.addEventListener('keydown', keyboard); return () => window.removeEventListener('keydown', keyboard);
  }, []);
  const navigate = (s, c = '') => { setScope(s); setCollection(c); setQuery(''); setTag(''); setKind(''); setSidebarOpen(false); };
  async function star(item) {
    try { await api('/documents/' + item.id, jsonOptions('PATCH', { favorite: !item.favorite })); refresh(); }
    catch (e) { notify(e.message, 'error'); }
  }
  async function restore(id) { try { await api(`/documents/${id}/restore`, { method: 'POST' }); refresh(); notify('知识已恢复'); } catch (e) { notify(e.message, 'error'); } }
  const activeCollection = stats.collections.find(c => c.id === collection);
  const label = activeCollection?.name || ({ all: '全部知识', inbox: '收件箱', favorites: '星标知识', collections: '我的专题', ai: '与知识对话', settings: '设置与连接', trash: '回收站' }[scope]);
  const libraryView = ['all', 'favorites', 'inbox', 'trash'].includes(scope);
  const sorted = [...items].sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title, 'zh-CN') : sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : query ? b.score - a.score || b.updated_at.localeCompare(a.updated_at) : b.created_at.localeCompare(a.created_at));
  const today = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });

  return <div className="app-layout">
    {sidebarOpen && <div className="sidebar-shade" onClick={() => setSidebarOpen(false)} />}
    <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}><button className="brand" onClick={() => navigate('all')}><span className="brand-symbol"><Layers size={23} strokeWidth={1.7} /></span><div><b>知间<span>ZHĪ JIĀN</span></b><small>个人知识库</small></div></button>
      <button className="collect-button" onClick={() => setCollect('note')}><Plus size={18} />收集知识<span>Ctrl J</span></button>
      <div className="nav-caption">我的空间</div><nav className="main-nav">{[{ id: 'all', name: '全部知识', Icon: Library, count: stats.total }, { id: 'inbox', name: '收件箱', Icon: Inbox, count: stats.inbox }, { id: 'favorites', name: '星标知识', Icon: Star, count: stats.favorites }, { id: 'ai', name: '与知识对话', Icon: Sparkles }].map(({ id, name, Icon, count }) => <button key={id} className={scope === id && !collection ? 'active' : ''} onClick={() => navigate(id)}><Icon size={18} strokeWidth={1.7} /><span>{name}</span>{count !== undefined && <small>{count}</small>}{id === 'ai' && <span className="nav-ai">AI</span>}</button>)}</nav>
      <div className="nav-caption collection-caption"><button onClick={() => navigate('collections')}>知识专题</button><IconButton label="新建专题" onClick={() => setNewCollection(true)}><Plus size={15} /></IconButton></div><nav className="collection-nav">{stats.collections.map(c => <button className={collection === c.id ? 'active' : ''} key={c.id} onClick={() => navigate('all', c.id)}><span className={`folder-mark ${c.color}`}><Folder size={16} strokeWidth={1.8} /></span><span>{c.name}</span><small>{c.count}</small></button>)}</nav>
      <div className="sidebar-bottom"><nav className="main-nav footer-nav"><button className={scope === 'trash' ? 'active' : ''} onClick={() => navigate('trash')}><Trash2 size={17} /><span>回收站</span></button><button className={scope === 'settings' ? 'active' : ''} onClick={() => navigate('settings')}><Settings size={17} /><span>设置与连接</span></button></nav><div className="local-profile"><div className="profile-avatar">我</div><div><b>我的私人空间</b><small><span className="green-dot" />本机保存</small></div><ShieldCheck size={17} /></div></div>
    </aside>
    <div className="workspace"><header className="topbar"><div className="breadcrumb"><IconButton label="打开侧边栏" className="mobile-menu" onClick={() => setSidebarOpen(!sidebarOpen)}><Menu size={20} /></IconButton><span>我的知识库</span><ChevronRight size={14} /><b>{label}</b></div><div className="topbar-right"><div className="top-search"><Search size={16} /><input ref={searchRef} aria-label="搜索知识" placeholder="搜索你的知识…" value={query} onChange={e => { if (!libraryView) setScope('all'); setQuery(e.target.value); }} /><kbd>Ctrl K</kbd>{query && <IconButton label="清空搜索" onClick={() => setQuery('')}><X size={14} /></IconButton>}</div><span className="local-status"><span className="green-dot" />本地空间</span><div className="top-avatar">我</div></div></header>
      <main>
        {libraryView && <>
          <div className="page-heading library-heading"><div><span className="eyebrow">{scope === 'all' && !collection ? 'A HOME FOR YOUR KNOWLEDGE' : 'YOUR KNOWLEDGE, ORGANIZED'}</span><h1>{label}<span className="title-period">.</span></h1><p>{activeCollection?.description || ({ all: '把有用的知识留下，让每一个想法都有来处。', inbox: '先收集，再整理。给新知识一点生长的时间。', favorites: '那些值得反复阅读、随时想起的知识。', trash: '暂时放下的知识，也可以重新找回。' }[scope])}</p></div>{scope !== 'trash' && <button className="button primary" onClick={() => setCollect('note')}><Plus size={17} />收集知识</button>}</div>
          {scope === 'all' && !collection && !query && !tag && <section className="library-overview" aria-label="知识库概览"><div><span>收藏知识</span><strong>{stats.total.toString().padStart(2, '0')}</strong><small>条资料</small></div><div><span>知识专题</span><strong>{stats.collections.length.toString().padStart(2, '0')}</strong><small>个专题</small></div><div><span>AI 可用</span><strong>{stats.ai_ready.toString().padStart(2, '0')}</strong><small>条资料</small></div><button className="overview-link" onClick={() => navigate('ai')}><span className="overview-link-icon"><Sparkles size={21} strokeWidth={1.5} /></span><span><b>把知识用起来</b><small>检索资料，与知识对话</small></span><ArrowUpRight size={19} /></button></section>}
          {scope === 'inbox' && <div className="inbox-notice"><Inbox size={20} /><div><b>整理，不必一次完成</b><p>打开资料补充标签或想法，确认后点击「标记已整理」。解析失败的资料可以手动补充正文。</p></div></div>}
          <section className="library-section"><div className="section-top"><div className="section-title"><h2>{query ? '搜索结果' : scope === 'all' && !collection ? '知识书架' : '知识列表'}</h2><span>{items.length}</span>{stats.samples > 0 && scope === 'all' && !collection && !query && <small>含 {stats.samples} 条上手示例</small>}</div><div className="section-actions">{scope !== 'trash' && <a className="export-button" href={'/api/export?' + new URLSearchParams({ ids: items.map(i => i.id).join(',') })}><Download size={15} />导出给 AI</a>}<div className="segmented view-switch"><button className={view === 'grid' ? 'selected' : ''} aria-label="网格视图" onClick={() => setView('grid')}><LayoutGrid size={16} /></button><button className={view === 'list' ? 'selected' : ''} aria-label="列表视图" onClick={() => setView('list')}><List size={17} /></button></div></div></div>
            <div className="library-filters"><div className="filter-tabs">{[['', '全部'], ['link', '网页'], ['file', '文件'], ['note', '笔记']].map(([k, n]) => <button className={kind === k ? 'active' : ''} key={k} onClick={() => setKind(k)}>{n}</button>)}</div><div className="filter-selects"><select aria-label="标签筛选" value={tag} onChange={e => setTag(e.target.value)}><option value="">所有标签</option>{stats.tags.map(t => <option value={t} key={t}>{t}</option>)}</select><select aria-label="排序方式" value={sort} onChange={e => setSort(e.target.value)}><option value="recent">{query ? '相关度优先' : '最近收藏'}</option><option value="oldest">最早收藏</option><option value="title">标题排序</option></select></div></div>
            {query && <p className="search-caption">包含「{query}」的知识{collection ? ` · ${activeCollection?.name}` : ''}</p>}
            {loadError ? <div className="error-state"><AlertCircle size={22} /><h3>暂时无法连接知识库</h3><p>{loadError}</p><button className="button secondary" onClick={refresh}><RotateCcw size={16} />重试</button></div> : loading && !items.length ? <div className="loading-state"><LoaderCircle className="spin" size={23} />正在打开你的知识书架…</div> : !items.length ? <EmptyState scope={scope} search={query} onCollect={() => setCollect('note')} /> : <div className={`knowledge-grid ${view === 'list' ? 'list-view' : ''}`}>{sorted.map(item => <div className="card-wrapper" key={item.id}><KnowledgeCard item={item} collections={stats.collections} onOpen={setReader} onStar={star} view={view} onRestore={restore} />{scope === 'inbox' && item.status === 'inbox' && <button className="organize-button" onClick={async () => { try { await api('/documents/' + item.id, jsonOptions('PATCH', { status: 'ready' })); refresh(); notify('这条知识已经整理好了'); } catch (e) { notify(e.message, 'error'); } }}><Check size={13} />标记已整理</button>}{scope === 'inbox' && item.status === 'failed' && <button className="organize-button" onClick={async () => { try { await api('/documents/' + item.id + '/retry', { method: 'POST' }); refresh(); } catch (e) { notify(e.message, 'error'); } }}><RotateCcw size={13} />重新解析</button>}</div>)}</div>}
          </section>
          <footer className="page-footer"><span><Leaf size={13} />慢慢积累，常常想起。</span><span>知间 · 属于你的知识花园</span></footer>
        </>}
        {scope === 'collections' && <><div className="page-heading"><div><span className="eyebrow">LITTLE WORLDS OF KNOWLEDGE</span><h1>我的专题<span className="title-period">.</span></h1><p>用几个熟悉的主题，把知识连在一起。</p></div><button className="button primary" onClick={() => setNewCollection(true)}><Plus size={17} />新建专题</button></div><div className="collections-grid">{stats.collections.map((c, i) => <button className={'collection-card ' + c.color} key={c.id} onClick={() => navigate('all', c.id)}><div className="collection-cover"><Folder size={40} strokeWidth={1.2} /><span>0{i+1}</span><div className="collection-orbit" /></div><div className="collection-card-text"><h2>{c.name}</h2><p>{c.description || '给知识一个可以生长的地方。'}</p><footer>{c.count} 条知识<ArrowUpRight size={18} /></footer></div></button>)}</div></>}
        {scope === 'ai' && <ChatView stats={stats} settings={settings} notify={notify} onOpen={setReader} onSettings={() => navigate('settings')} selectedDoc={selectedDoc} clearSelected={() => setSelectedDoc(null)} />}
        {scope === 'settings' && <SettingsView settings={settings} stats={stats} refreshSettings={refreshSettings} refresh={refresh} notify={notify} confirm={setConfirmation} />}
      </main>
    </div>
    {collect && <CollectModal collections={stats.collections} initialCollection={collection} initialType={collect} onClose={() => setCollect(null)} onDone={refresh} notify={notify} />}
    {reader && <Reader id={reader} onClose={() => setReader(null)} onChange={refresh} notify={notify} collections={stats.collections} onAsk={doc => { setSelectedDoc(doc); navigate('ai'); }} />}
    {newCollection && <CollectionModal onClose={() => setNewCollection(false)} onDone={refresh} notify={notify} />}
    {confirmation && <Modal title={confirmation.title} onClose={() => setConfirmation(null)} className="confirmation-modal"><div className="modal-body"><p>{confirmation.text}</p><div className="confirmation-actions"><button className="button secondary" onClick={() => setConfirmation(null)}>取消</button><button className="button primary" onClick={async () => { const current = confirmation; setConfirmation(null); try { await current.action(); } catch (e) { notify(e.message, 'error'); } }}>确认</button></div></div></Modal>}
    {toast && <div className={`toast ${toast.type}`} role="status">{toast.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}{toast.text}<IconButton label="关闭提示" onClick={() => setToast(null)}><X size={15} /></IconButton></div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
