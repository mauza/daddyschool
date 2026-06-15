import { useEffect, useState } from "react";

interface AsyncState<T> {
  data?: T;
  loading: boolean;
  error?: string;
}

function messageFor(e: unknown): string {
  const err = e as { message?: string; status?: number };
  if (err?.status === 0) return "Can't reach the server. Check your connection and try again.";
  return err?.message || "Something went wrong. Please try again.";
}

// Runs an async loader, exposing { data, loading, error, reload }. Guards against
// state updates after unmount, and turns failures into a visible error (instead of
// an empty page).
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<AsyncState<T>>({ loading: true });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ loading: true });
    fn()
      .then((data) => alive && setState({ data, loading: false }))
      .catch((e) => alive && setState({ loading: false, error: messageFor(e) }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  return { ...state, reload: () => setNonce((n) => n + 1) };
}
