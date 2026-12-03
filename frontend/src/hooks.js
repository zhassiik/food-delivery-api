// Reusable React hooks

import { useCallback, useEffect, useRef, useState } from "react";

import { request } from "./api";

// Loads data from the API and keeps the three UI states: loading, error, data.
//   const { data, loading, error, reload } = useApi("/restaurants");
// path = null means "do not load yet".
export function useApi(path, { poll = 0 } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState("");

  const reload = useCallback(
    async ({ silent = false } = {}) => {
      if (!path) return;
      if (!silent) setLoading(true);
      try {
        setData(await request(path));
        setError("");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [path],
  );

  useEffect(() => {
    reload();
  }, [reload]);

  // Auto-refresh every `poll` milliseconds (used for orders that are still moving)
  useInterval(() => reload({ silent: true }), poll);

  return { data, setData, loading, error, reload };
}

// Calls callback every `delay` ms; delay 0 = stopped. Also pauses while the browser tab is hidden.
export function useInterval(callback, delay) {
  const saved = useRef(callback);
  useEffect(() => {
    saved.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!delay) return undefined;
    const id = setInterval(() => {
      if (!document.hidden) saved.current();
    }, delay);
    return () => clearInterval(id);
  }, [delay]);
}

// Waits until the user stops typing, so we do not send a request for every letter
export function useDebounce(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

// Runs an async action once at a time: `busy` disables the button, so a double click
// cannot send the same request twice.
//   const [save, saving] = useAction(async () => {...});
export function useAction(action) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false); // a ref changes at once, state only on the next render
  async function run(...args) {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    try {
      return await action(...args);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return [run, busy];
}
