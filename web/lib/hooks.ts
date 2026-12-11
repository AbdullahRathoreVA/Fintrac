"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";

export interface ApiState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** True when the request has been pending long enough to suggest a cold start. */
  slow: boolean;
  reload: () => void;
  setData: (d: T) => void;
}

/**
 * GET a JSON resource from the API. Pass null to skip.
 * With keepPrevious, the last result stays visible while a new path loads (used for filtered lists).
 */
export function useApi<T>(path: string | null, opts: { keepPrevious?: boolean } = {}): ApiState<T> {
  const keep = !!opts.keepPrevious;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(!!path);
  const [slow, setSlow] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    if (!keep) setData(null);
    setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), 3500);
    let retryTimer = 0;
    // Free hosts sleep when idle: retry network failures a couple of times before showing an error.
    const attempt = (left: number) => {
      api<T>(path, { signal: ctrl.signal })
        .then((d) => {
          setData(d);
          setLoading(false);
          window.clearTimeout(timer);
        })
        .catch((e: unknown) => {
          if ((e as Error)?.name === "AbortError") return;
          if (e instanceof ApiError && e.network && left > 0) {
            setSlow(true);
            retryTimer = window.setTimeout(() => attempt(left - 1), 4000);
            return;
          }
          setError(e instanceof ApiError ? e : new ApiError(String(e)));
          setLoading(false);
          window.clearTimeout(timer);
        });
    };
    attempt(2);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
      window.clearTimeout(retryTimer);
    };
  }, [path, nonce, keep]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data, error, loading, slow, reload, setData };
}

export function useDebounced<T>(value: T, delay = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), delay);
    return () => window.clearTimeout(t);
  }, [value, delay]);
  return v;
}

/** Tracks whether an element is on screen (used to pause the 3D scene). */
export function useInView<T extends Element>(rootMargin = "0px") {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);
  return { ref, inView };
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}
