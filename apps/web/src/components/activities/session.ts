'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Tracks a Smart Center play session for the parent's log (§5.11). It starts on the child's
 * first real action (opening a page is not playing) and counts only the time the page is visible.
 * The server caps whatever the browser claims by its own clock.
 */
export function useActivitySession(activity: string) {
  const id = useRef<string | null>(null);
  const starting = useRef<Promise<void> | null>(null);
  const active = useRef(0);
  const since = useRef<number | null>(null);

  const seconds = () =>
    Math.round(active.current + (since.current ? (Date.now() - since.current) / 1000 : 0));

  const report = useCallback((completed: boolean) => {
    if (!id.current) return;
    void fetch(`/api/play/sessions/${id.current}/finish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ durationSec: Math.min(seconds(), 4 * 3600), completed }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);

  /** Call on every action: the first one starts the session. */
  const touch = useCallback(() => {
    if (id.current || starting.current) return;
    since.current = Date.now();
    starting.current = fetch('/api/play/sessions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ activity }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ id: string }>) : null))
      .then((r) => {
        id.current = r?.id ?? null;
      })
      .catch(() => undefined);
  }, [activity]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (since.current) active.current += (Date.now() - since.current) / 1000;
        since.current = null;
        report(false);
      } else if (id.current || starting.current) {
        since.current = Date.now();
      }
    };
    const onHide = () => report(false);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
      report(false);
    };
  }, [report]);

  return { touch, report };
}
