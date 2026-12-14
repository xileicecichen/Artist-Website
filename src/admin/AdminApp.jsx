import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import WorksPanel from './WorksPanel.jsx';
import CvPanel from './CvPanel.jsx';
import { StatementPanel, ContactPanel } from './TextPanels.jsx';
import './admin.css';

const TABS = [
  ['works', '作品'],
  ['statement', 'Statement'],
  ['cv', 'CV'],
  ['contact', 'Contact'],
];

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError('登录失败：邮箱或密码不对');
    setBusy(false);
  };

  return (
    <form className="admin-login" onSubmit={submit}>
      <h1>网站管理</h1>
      <label>
        邮箱
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
      </label>
      <label>
        密码
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      </label>
      <button className="primary" disabled={busy}>{busy ? '登录中…' : '登录'}</button>
      {error && <p className="admin-error">{error}</p>}
    </form>
  );
}

export default function AdminApp() {
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [isAdmin, setIsAdmin] = useState(null);
  const [tab, setTab] = useState('works');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    supabase.rpc('is_admin').then(({ data, error }) => {
      if (!cancelled) setIsAdmin(!error && data === true);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    document.title = '管理后台 · Xilei Ceci Chen';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  if (session === undefined) return <div className="admin">…</div>;
  if (!session) return <div className="admin"><Login /></div>;

  const signOut = () => {
    setIsAdmin(null);
    supabase.auth.signOut();
  };

  return (
    <div className="admin">
      <header className="admin-header">
        <strong>网站管理</strong>
        <nav>
          {TABS.map(([key, label]) => (
            <button key={key} className={tab === key ? 'tab active' : 'tab'} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </nav>
        <span className="admin-user">
          <Link to="/" target="_blank">查看网站 ↗</Link>
          <button onClick={signOut}>退出</button>
        </span>
      </header>

      {isAdmin === false && (
        <p className="admin-error admin-banner">
          这个账号还没有管理员权限，修改会被拒绝。请按说明在 Supabase 的 SQL Editor 里运行 admin-setup.sql。
        </p>
      )}

      <main className="admin-main">
        {tab === 'works' && <WorksPanel />}
        {tab === 'statement' && <StatementPanel />}
        {tab === 'cv' && <CvPanel />}
        {tab === 'contact' && <ContactPanel />}
      </main>
    </div>
  );
}
