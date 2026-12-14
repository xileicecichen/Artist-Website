import { useState } from 'react';
import { getStatement, saveStatement, getContact, saveContact } from './api.js';
import { useLoad, useNotice } from './helpers.js';

export function StatementPanel() {
  const statement = useLoad(getStatement);
  if (statement.loading) return <p>加载中…</p>;
  if (statement.error) return <p className="admin-error">读取失败：{statement.error.message}</p>;
  return <StatementForm row={statement.data} onSaved={statement.reload} />;
}

function StatementForm({ row, onSaved }) {
  const notice = useNotice();
  const [text, setText] = useState(row?.content || '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await saveStatement(row, text);
      notice.ok('Statement 已保存');
      onSaved();
    } catch (e) {
      notice.fail(e);
    }
    setBusy(false);
  };

  return (
    <section className="admin-card">
      {notice.view}
      <h3>Artist Statement</h3>
      <p className="hint">换行和空行会原样显示在网站上。</p>
      <textarea className="big" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="primary" disabled={busy || text === (row?.content || '')} onClick={save}>保存</button>
    </section>
  );
}

export function ContactPanel() {
  const contact = useLoad(getContact);
  if (contact.loading) return <p>加载中…</p>;
  if (contact.error) {
    return (
      <p className="admin-error">
        读取失败：{contact.error.message}。如果提示找不到 site_contact，请先在 Supabase 运行 admin-setup.sql。
      </p>
    );
  }
  return <ContactForm row={contact.data} onSaved={contact.reload} />;
}

function ContactForm({ row, onSaved }) {
  const notice = useNotice();
  const [values, setValues] = useState({
    intro: row?.intro ?? 'For inquiries about artwork, commissions, or exhibitions:',
    email: row?.email ?? 'xileicecichen@gmail.com',
    instagram: row?.instagram ?? 'xilei_ceci_chen',
  });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setValues({ ...values, [k]: e.target.value });

  const save = async () => {
    setBusy(true);
    try {
      await saveContact(values);
      notice.ok('Contact 已保存');
      onSaved();
    } catch (e) {
      notice.fail(e);
    }
    setBusy(false);
  };

  return (
    <section className="admin-card">
      {notice.view}
      <h3>Contact</h3>
      <label className="block">
        开头一句
        <textarea value={values.intro} onChange={set('intro')} rows={3} />
      </label>
      <label className="block">
        Email
        <input value={values.email} onChange={set('email')} />
      </label>
      <label className="block">
        Instagram 用户名（不要带 @）
        <input value={values.instagram} onChange={set('instagram')} />
      </label>
      <button className="primary" disabled={busy} onClick={save}>保存</button>
    </section>
  );
}
