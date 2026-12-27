import { useCallback, useEffect, useRef, useState } from 'react';
import { parseError } from '../api/client';

/**
 * Custom hook: runs an async API call and exposes { data, loading, error, reload }.
 * Handles loading + error states and ignores responses that arrive after unmount / param change.
 *
 *   const { data, loading, error, reload } = useApi(() => usersApi.list(params), [params]);
 */
export function useApi(fn, deps = [], { immediate = true } = {}) {
  const [state, setState] = useState({ data: null, loading: immediate, error: null });
  const callId = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const run = useCallback(async () => {
    const id = ++callId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fnRef.current();
      if (id === callId.current) setState({ data, loading: false, error: null });
      return data;
    } catch (err) {
      if (id === callId.current) setState((s) => ({ data: s.data, loading: false, error: parseError(err) }));
      return null;
    }
  }, []);

  useEffect(() => {
    if (immediate) run();
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      callId.current++; // invalidate in-flight calls on unmount / dep change
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { ...state, reload: run };
}
