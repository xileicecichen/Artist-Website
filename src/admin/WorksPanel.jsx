import { useEffect, useState } from 'react';
import ArtImage from '../components/ArtImage.jsx';
import {
  listProjects, createProject, updateRow, deleteRow,
  listArtworks, createArtwork, saveOrder,
} from './api.js';
import { uploadArtworkImage } from './upload.js';
import { useLoad, useNotice, moved } from './helpers.js';
import UpDown from './UpDown.jsx';

const SEPARATE_MENU = ['event-photos', 'graduation-photos'];

const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');

export default function WorksPanel() {
  const projects = useLoad(listProjects);
  const notice = useNotice();
  const [selectedId, setSelectedId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(0);

  const select = (id) => {
    if (id === selectedId) return;
    if (unsaved && !window.confirm('当前作品集还有没保存的修改，确定离开吗？（修改会丢失）')) return;
    setUnsaved(0);
    setSelectedId(id);
  };

  const all = projects.data || [];
  const home = all.filter((p) => p.is_active);
  const archive = all.filter((p) => !p.is_active);
  const selected = all.find((p) => p.id === selectedId);

  const run = async (fn, okText) => {
    setBusy(true);
    try {
      await fn();
      if (okText) notice.ok(okText);
    } catch (e) {
      notice.fail(e);
    }
    await projects.reload();
    setBusy(false);
  };

  // Home and Archive each keep their own order; we save both as one list.
  const reorder = (group, i, delta) => {
    const newHome = group === 'home' ? moved(home, i, delta) : home;
    const newArchive = group === 'archive' ? moved(archive, i, delta) : archive;
    run(() => saveOrder('projects', [...newHome, ...newArchive]), '顺序已保存');
  };

  const toggleHome = (p) =>
    run(async () => {
      const lastOrder = Math.max(0, ...all.map((x) => x.display_order || 0));
      await updateRow('projects', p.id, { is_active: !p.is_active, display_order: lastOrder + 1 });
    }, p.is_active ? `「${p.name}」已移到 Archive` : `「${p.name}」已放到主页菜单`);

  const addProject = () => {
    const name = window.prompt('新作品集的名字（会显示在网站上）');
    if (!name) return;
    const path = window.prompt('网址里用的英文名（只用小写字母、数字和 - ）', slugify(name));
    if (!path) return;
    run(async () => {
      const lastOrder = Math.max(0, ...all.map((x) => x.display_order || 0));
      const p = await createProject({ name, path: slugify(path), is_active: false, display_order: lastOrder + 1 });
      setSelectedId(p.id);
    }, '新作品集已建好（先放在 Archive，准备好后可以放到主页）');
  };

  const renderGroup = (group, list, title, hint) => (
    <section className="admin-card">
      <h3>{title}</h3>
      <p className="hint">{hint}</p>
      {list.length === 0 && <p className="hint">（空）</p>}
      <ul className="project-list">
        {list.map((p, i) => (
          <li key={p.id} className={p.id === selectedId ? 'selected' : ''}>
            <UpDown index={i} length={list.length} disabled={busy} onMove={(idx, d) => reorder(group, idx, d)} />
            <button className="linklike project-name" onClick={() => select(p.id)}>
              {p.name}
              <span className="count">{p.artworks?.length || 0} 张</span>
              {SEPARATE_MENU.includes(p.path) && <span className="count">（单独菜单）</span>}
            </button>
            <button disabled={busy} onClick={() => toggleHome(p)}>
              {p.is_active ? '移到 Archive' : '放到主页'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  if (projects.loading) return <p>加载中…</p>;
  if (projects.error) return <p className="admin-error">读取失败：{projects.error.message}</p>;

  return (
    <div className="works">
      {notice.view}
      <div className="works-left">
        {renderGroup('home', home, '主页菜单', '显示在首页左侧菜单里，按这个顺序。')}
        {renderGroup('archive', archive, 'Archive', '显示在 ARCHIVE WORK 页面，按这个顺序（每个作品集的第一张图是封面）。')}
        <button className="primary" disabled={busy} onClick={addProject}>＋ 新建作品集</button>
      </div>
      <div className="works-right">
        {selected ? (
          <ProjectEditor key={selected.id} project={selected} onUnsavedChange={setUnsaved} onChanged={projects.reload} onDeleted={() => { setSelectedId(null); projects.reload(); }} />
        ) : (
          <p className="hint">← 点左边的作品集名字来编辑里面的作品</p>
        )}
      </div>
    </div>
  );
}

function ProjectEditor({ project, onChanged, onDeleted, onUnsavedChange }) {
  const artworks = useLoad(() => listArtworks(project.id), [project.id]);
  const notice = useNotice();
  const [name, setName] = useState(project.name || '');
  const [path, setPath] = useState(project.path || '');
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState([]); // [{ name, step, done, error }]
  // Unsaved text changes per artwork: { [artworkId]: { title, material, size, year } }
  const [edits, setEdits] = useState({});

  const list = artworks.data || [];
  const changedArtworks = list.filter((art) => edits[art.id] && isChanged(art, edits[art.id]));
  const projectChanged = name !== (project.name || '') || path !== (project.path || '');
  const changeCount = changedArtworks.length + (projectChanged ? 1 : 0);

  useEffect(() => {
    onUnsavedChange(changeCount);
  }, [changeCount, onUnsavedChange]);

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!changeCount) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changeCount]);

  const setArtValues = (id, values) => setEdits((prev) => ({ ...prev, [id]: values }));
  const clearEdits = (ids) =>
    setEdits((prev) => {
      const next = { ...prev };
      ids.forEach((id) => delete next[id]);
      return next;
    });

  const saveArtwork = (art) =>
    run(async () => {
      await updateRow('artworks', art.id, toFields(art, edits[art.id]));
      clearEdits([art.id]);
    }, '已保存');

  const saveAll = () =>
    run(async () => {
      for (const art of changedArtworks) {
        await updateRow('artworks', art.id, toFields(art, edits[art.id]));
        clearEdits([art.id]);
      }
      if (projectChanged) {
        await updateRow('projects', project.id, { name, path: slugify(path) });
        setPath(slugify(path));
        onChanged();
      }
    }, `已保存全部 ${changeCount} 处修改`);

  const run = async (fn, okText) => {
    setBusy(true);
    try {
      await fn();
      if (okText) notice.ok(okText);
    } catch (e) {
      notice.fail(e);
    }
    await artworks.reload();
    setBusy(false);
  };

  const saveProject = () =>
    run(async () => {
      await updateRow('projects', project.id, { name, path: slugify(path) });
      setPath(slugify(path));
      onChanged();
    }, '已保存');

  const removeProject = () => {
    if (list.length) return notice.fail(new Error('请先删除里面的所有作品，再删除作品集'));
    if (!window.confirm(`确定删除作品集「${project.name}」吗？`)) return;
    run(async () => {
      await deleteRow('projects', project.id);
      onDeleted();
    });
  };

  const onFiles = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    const status = files.map((f) => ({ name: f.name, step: '等待中' }));
    setUploads([...status]);
    const update = (i, patch) => {
      status[i] = { ...status[i], ...patch };
      setUploads([...status]);
    };
    let order = Math.max(0, ...list.map((a) => a.display_order || 0));
    for (const [i, file] of files.entries()) {
      try {
        const url = await uploadArtworkImage(file, project, (step) => update(i, { step }));
        order += 1;
        await createArtwork({ project_id: project.id, image_url: url, display_order: order, title: '' });
        update(i, { step: '完成 ✓', done: true });
      } catch (err) {
        console.error(err);
        update(i, { step: '失败：' + (err.message || err), error: true });
      }
    }
    await artworks.reload();
    onChanged();
    setBusy(false);
  };

  const reorder = (i, delta) => run(() => saveOrder('artworks', moved(list, i, delta)), '顺序已保存');

  return (
    <div>
      {notice.view}
      <div className={`save-bar${changeCount ? ' has-changes' : ''}`}>
        <span>{changeCount ? `有 ${changeCount} 处修改还没保存` : '所有修改都已保存'}</span>
        <button className="primary" disabled={busy || !changeCount} onClick={saveAll}>
          全部保存
        </button>
      </div>
      <section className="admin-card">
        <h3>作品集信息</h3>
        <div className="row project-info">
          <label>名字 <input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label>网址名 <input value={path} onChange={(e) => setPath(e.target.value)} /></label>
          <button className="primary" disabled={busy} onClick={saveProject}>保存</button>
          <button className="danger" disabled={busy} onClick={removeProject}>删除作品集</button>
        </div>
        <p className="hint">网址：xileicecichen.com/#/{path}/thumbnail （改网址名会让旧链接失效）</p>
      </section>

      <section className="admin-card">
        <h3>上传新作品</h3>
        <p className="hint">
          可以一次选多张。原图原样保存（不压缩），同时自动生成缩略图（800px）和详情图（2400px）。新作品会排在最后。
        </p>
        <input type="file" accept="image/*" multiple disabled={busy} onChange={onFiles} />
        {uploads.length > 0 && (
          <ul className="upload-list">
            {uploads.map((u, i) => (
              <li key={i} className={u.error ? 'admin-error' : u.done ? 'ok' : ''}>
                {u.name}：{u.step}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="admin-card">
        <h3>作品（{list.length}）</h3>
        {artworks.loading && <p>加载中…</p>}
        {list.map((art, i) => (
          <ArtworkRow
            key={art.id}
            art={art}
            index={i}
            length={list.length}
            busy={busy}
            project={project}
            values={edits[art.id] || valuesOf(art)}
            onChange={(v) => setArtValues(art.id, v)}
            onSave={() => saveArtwork(art)}
            onMove={reorder}
            run={run}
          />
        ))}
      </section>
    </div>
  );
}

const FIELDS = [
  ['title', '标题'],
  ['material', '材料'],
  ['size', '尺寸'],
  ['year', '年份'],
];

const valuesOf = (art) => Object.fromEntries(FIELDS.map(([k]) => [k, art[k] ?? '']));

const isChanged = (art, values) => FIELDS.some(([k]) => String(values[k]) !== String(art[k] ?? ''));

// number columns (e.g. year) must get a number, not text
const toFields = (art, values) =>
  Object.fromEntries(
    FIELDS.map(([k]) => {
      const v = values[k];
      if (typeof art[k] === 'number') return [k, v === '' ? null : Number(v)];
      return [k, v];
    })
  );

function ArtworkRow({ art, index, length, busy, project, values, onChange, onSave, onMove, run }) {
  const dirty = isChanged(art, values);

  const replaceImage = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    run(async () => {
      const url = await uploadArtworkImage(file, project);
      await updateRow('artworks', art.id, { image_url: url });
    }, '图片已更换');
  };

  const remove = () => {
    if (!window.confirm('确定从网站上删除这件作品吗？（原图文件会留在 Supabase 存储里，不会丢）')) return;
    run(() => deleteRow('artworks', art.id), '已删除');
  };

  return (
    <div className={`artwork-row${dirty ? ' is-dirty' : ''}`}>
      <UpDown index={index} length={length} disabled={busy} onMove={onMove} />
      <a href={art.image_url} target="_blank" rel="noreferrer" title="打开原图">
        <ArtImage key={art.image_url} src={art.image_url} variant="thumb" className="artwork-thumb" alt="" loading="lazy" />
      </a>
      <div className="artwork-fields">
        {FIELDS.map(([k, label]) => (
          <label key={k}>
            {label}
            <input value={values[k]} onChange={(e) => onChange({ ...values, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="artwork-actions">
        <button className="primary" disabled={busy || !dirty} onClick={onSave}>{dirty ? '保存' : '已保存'}</button>
        <label className="button-like">
          换图
          <input type="file" accept="image/*" hidden disabled={busy} onChange={replaceImage} />
        </label>
        <button className="danger" disabled={busy} onClick={remove}>删除</button>
      </div>
    </div>
  );
}
