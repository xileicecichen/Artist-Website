import { createElement, useCallback, useEffect, useState } from 'react';

// Loads data once (and again when reload() is called).
export function useLoad(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(loader, deps);
  const reload = useCallback(() => {
    return run().then(
      (data) => setState({ data, loading: false, error: null }),
      (error) => setState({ data: null, loading: false, error })
    );
  }, [run]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { ...state, reload, setData: (data) => setState((s) => ({ ...s, data })) };
}

// Short "saved" / "error" message that fades after a few seconds.
export function useNotice() {
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    if (!notice || notice.sticky) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);
  const ok = (text) => setNotice({ text, kind: 'ok' });
  const fail = (e) => {
    console.error(e);
    setNotice({ text: '出错了：' + explain(e), kind: 'error', sticky: true });
  };
  const view =
    notice &&
    createElement(
      'div',
      { className: `admin-notice ${notice.kind}`, onClick: () => setNotice(null) },
      notice.text
    );
  return { ok, fail, view };
}

export function explain(e) {
  const msg = e?.message || String(e);
  if (/row-level security|violates row-level|permission denied|Unauthorized|403/i.test(msg)) {
    return '没有权限（这个账号还不是管理员，或者登录已过期，请重新登录）';
  }
  if (/duplicate key/i.test(msg)) return '有重复的值（例如网址名已经被别的作品集用了）';
  if (/Failed to fetch|NetworkError/i.test(msg)) return '网络连接失败，请再试一次';
  return msg;
}

// Move item at index i by delta (-1 up, +1 down); returns a new array.
export function moved(list, i, delta) {
  const j = i + delta;
  if (j < 0 || j >= list.length) return list;
  const copy = [...list];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
}

