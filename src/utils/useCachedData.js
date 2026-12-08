import { useEffect, useState } from 'react';

// Remembers Supabase answers in the browser (localStorage).
//
// The first visit loads as before. After that, every page shows the saved
// answer instantly and quietly asks Supabase for fresh data in the background,
// so a new project or a changed title still shows up a moment later.

const PREFIX = 'ceci-cache-v1:';
const memory = new Map();

function readCache(key) {
  if (memory.has(key)) return memory.get(key);
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw) {
      const value = JSON.parse(raw);
      memory.set(key, value);
      return value;
    }
  } catch {
    // localStorage can be unavailable (private mode); just skip caching
  }
  return undefined;
}

function writeCache(key, value) {
  memory.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore (storage full or unavailable)
  }
}

// fetcher: async () => data   (throw on error)
export function useCachedData(key, fetcher) {
  const [state, setState] = useState(() => {
    const cached = key ? readCache(key) : undefined;
    return { key, data: cached, loading: cached === undefined, error: null };
  });

  // When the key changes (e.g. another project), show that key's cache at once.
  if (state.key !== key) {
    const cached = key ? readCache(key) : undefined;
    setState({ key, data: cached, loading: cached === undefined, error: null });
  }

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetcher()
      .then((fresh) => {
        if (cancelled) return;
        const before = JSON.stringify(readCache(key));
        writeCache(key, fresh);
        if (JSON.stringify(fresh) !== before) {
          setState({ key, data: fresh, loading: false, error: null });
        } else {
          setState((s) => (s.loading ? { ...s, loading: false } : s));
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.error(`Error loading ${key}:`, error);
        setState((s) => ({ ...s, loading: false, error }));
      });
    return () => {
      cancelled = true;
    };
    // fetcher is recreated every render; the key fully describes the request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { data: state.data, loading: state.loading, error: state.error };
}
