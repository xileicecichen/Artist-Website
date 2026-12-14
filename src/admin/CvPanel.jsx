import { useState } from 'react';
import { listCv, cvLinkColumn, createRow, updateRow, deleteRow, saveOrder, uploadResume } from './api.js';
import { useLoad, useNotice, moved } from './helpers.js';
import UpDown from './UpDown.jsx';

export default function CvPanel() {
  const cv = useLoad(listCv);
  const notice = useNotice();
  const [busy, setBusy] = useState(false);

  const cats = cv.data || [];
  const link = cvLinkColumn(cats);

  const run = async (fn, okText) => {
    setBusy(true);
    try {
      await fn();
      if (okText) notice.ok(okText);
    } catch (e) {
      notice.fail(e);
    }
    await cv.reload();
    setBusy(false);
  };

  const addCategory = () => {
    const title = window.prompt('新分类的标题（例如 EXHIBITIONS）');
    if (!title) return;
    run(() => createRow('cv_categories', { title, display_order: cats.length + 1 }), '分类已添加（在最下面）');
  };

  const onResume = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf') return notice.fail(new Error('请选择 PDF 文件'));
    run(() => uploadResume(file), '简历 PDF 已更换');
  };

  if (cv.loading) return <p>加载中…</p>;
  if (cv.error) return <p className="admin-error">读取失败：{cv.error.message}</p>;

  return (
    <div>
      {notice.view}
      <section className="admin-card">
        <h3>简历 PDF（DOWNLOAD RESUME）</h3>
        <p className="hint">上传新的 PDF 会替换网站上可下载的那份。</p>
        <input type="file" accept="application/pdf" disabled={busy} onChange={onResume} />
      </section>

      <p className="hint">
        内容里可以用简单的 HTML，例如 &lt;i&gt;斜体&lt;/i&gt;、&lt;a href="链接"&gt;文字&lt;/a&gt;（BIO 分类除外，按纯文字显示）。
      </p>

      {cats.map((cat, i) => (
        <CategoryCard
          key={cat.id}
          cat={cat}
          index={i}
          length={cats.length}
          busy={busy}
          link={link}
          run={run}
          onMove={(idx, d) => run(() => saveOrder('cv_categories', moved(cats, idx, d)), '顺序已保存')}
        />
      ))}

      <button className="primary" disabled={busy} onClick={addCategory}>＋ 新建分类</button>
    </div>
  );
}

function CategoryCard({ cat, index, length, busy, link, run, onMove }) {
  const [title, setTitle] = useState(cat.title || '');
  const items = cat.cv_items;

  const addItem = () =>
    run(
      () => createRow('cv_items', { [link]: cat.id, year_range: '', content: '新条目', display_order: items.length + 1 }),
      '已添加新条目（在本分类最下面），改好后点保存'
    );

  const removeCategory = () => {
    if (items.length) return run(() => Promise.reject(new Error('请先删除这个分类里的所有条目')));
    if (!window.confirm(`删除分类「${cat.title}」？`)) return;
    run(() => deleteRow('cv_categories', cat.id), '已删除');
  };

  return (
    <section className="admin-card">
      <div className="row">
        <UpDown index={index} length={length} disabled={busy} onMove={onMove} />
        <input className="cat-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <button className="primary" disabled={busy || title === cat.title} onClick={() => run(() => updateRow('cv_categories', cat.id, { title }), '已保存')}>
          保存标题
        </button>
        <button className="danger" disabled={busy} onClick={removeCategory}>删除分类</button>
      </div>

      {items.map((item, i) => (
        <CvItemRow
          key={item.id}
          item={item}
          index={i}
          length={items.length}
          busy={busy}
          run={run}
          onMove={(idx, d) => run(() => saveOrder('cv_items', moved(items, idx, d)), '顺序已保存')}
        />
      ))}
      <button disabled={busy} onClick={addItem}>＋ 添加条目</button>
    </section>
  );
}

function CvItemRow({ item, index, length, busy, run, onMove }) {
  const [year, setYear] = useState(item.year_range || '');
  const [content, setContent] = useState(item.content || '');
  const dirty = year !== (item.year_range || '') || content !== (item.content || '');

  return (
    <div className="cv-item">
      <UpDown index={index} length={length} disabled={busy} onMove={onMove} />
      <input className="cv-year" placeholder="年份" value={year} onChange={(e) => setYear(e.target.value)} />
      <textarea className="cv-content" rows={2} value={content} onChange={(e) => setContent(e.target.value)} />
      <button className="primary" disabled={busy || !dirty} onClick={() => run(() => updateRow('cv_items', item.id, { year_range: year, content }), '已保存')}>
        {dirty ? '保存' : '已保存'}
      </button>
      <button
        className="danger"
        disabled={busy}
        onClick={() => window.confirm('删除这一条？') && run(() => deleteRow('cv_items', item.id), '已删除')}
      >
        删除
      </button>
    </div>
  );
}
