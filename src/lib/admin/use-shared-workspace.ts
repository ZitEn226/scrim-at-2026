import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { loadWorkspaceFn, saveWorkspaceFn, workspaceRevFn, type WorkspaceKey } from "./workspace.functions";
import { mergeWorkspace } from "./workspace-merge";

const DEVICE_KEY = "custom-at-device-name";
const POLL_MS = 2500;
const SAVE_DELAY_MS = 700;

/** Short name of this machine shown to the other admins ("Máy A1B2" until renamed). */
export function deviceName(): string {
  try {
    let n = localStorage.getItem(DEVICE_KEY);
    if (!n) {
      n = `Máy ${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      localStorage.setItem(DEVICE_KEY, n);
    }
    return n;
  } catch {
    return "Máy admin";
  }
}
export function setDeviceName(name: string) {
  try {
    localStorage.setItem(DEVICE_KEY, name.trim().slice(0, 40) || deviceName());
  } catch {
    /* ignore */
  }
}

export interface SyncStatus {
  /** loaded the shared copy at least once */
  ready: boolean;
  state: "idle" | "saving" | "saved" | "error" | "offline";
  /** who saved the copy now shown, and when */
  by: string;
  at: string | null;
}

/**
 * Keeps one piece of admin state the same on every admin's machine: loads the shared copy,
 * saves local edits (debounced), and picks up other admins' saves every few seconds.
 * `fromShared` turns the stored JSON back into state; `seed` is this machine's old local copy,
 * uploaded once when nobody has saved anything yet.
 */
export function useSharedWorkspace<T>(
  key: WorkspaceKey,
  state: T,
  setState: (next: T) => void,
  opts: { fromShared: (raw: unknown) => T; seed?: () => T | null; enabled?: boolean },
): SyncStatus {
  const enabled = opts.enabled ?? true;
  const [status, setStatus] = useState<SyncStatus>({ ready: false, state: "idle", by: "", at: null });
  const rev = useRef(0);
  const lastJson = useRef<string | null>(null);
  const pending = useRef(false);
  const saving = useRef(false);
  const currentState = useRef(state);
  currentState.current = state;
  const [retry, setRetry] = useState(0);
  const [loadRetry, setLoadRetry] = useState(0);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const apply = (raw: unknown, r: number, by: string, at: string | null) => {
    const next = optsRef.current.fromShared(raw);
    lastJson.current = JSON.stringify(next);
    rev.current = r;
    setState(next);
    setStatus((s) => ({ ...s, ready: true, by, at }));
  };

  // first load
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await loadWorkspaceFn({ data: { key } });
        if (cancelled) return;
        if (res.rev > 0 && res.data != null) apply(res.data, res.rev, res.by, res.at);
        else {
          const seed = optsRef.current.seed?.() ?? null;
          if (seed) {
            lastJson.current = null; // force first save of the local copy
            setState(seed);
          } else lastJson.current = JSON.stringify(state);
          setStatus((s) => ({ ...s, ready: true }));
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) setStatus((s) => ({ ...s, ready: false, state: "offline" }));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, loadRetry]);

  useEffect(() => {
    if (status.ready || status.state !== "offline") return;
    const t = setTimeout(() => setLoadRetry((n) => n + 1), POLL_MS);
    return () => clearTimeout(t);
  }, [status.ready, status.state]);

  // save local edits
  useEffect(() => {
    if (!enabled || !status.ready) return;
    const json = JSON.stringify(state);
    if (json === lastJson.current) return;
    pending.current = true;
    const t = setTimeout(async () => {
      if (saving.current) { setRetry((n) => n + 1); return; }
      saving.current = true;
      setStatus((s) => ({ ...s, state: "saving" }));
      try {
        const res = await saveWorkspaceFn({ data: { key, json, baseJson: lastJson.current ?? undefined, by: deviceName() } });
        const remote = optsRef.current.fromShared(res.data);
        lastJson.current = JSON.stringify(remote);
        rev.current = res.rev;
        const latestJson = JSON.stringify(currentState.current);
        if (latestJson === json) setState(remote);
        else setState(optsRef.current.fromShared(mergeWorkspace(JSON.parse(json), JSON.parse(latestJson), JSON.parse(lastJson.current))));
        setStatus((s) => ({ ...s, state: "saved", by: deviceName(), at: new Date().toISOString() }));
      } catch (e) {
        console.error(e);
        setStatus((s) => ({ ...s, state: "error" }));
        toast.error(e instanceof Error ? e.message : "Chưa lưu được lên máy chủ, web sẽ thử lại.");
        setTimeout(() => setRetry((n) => n + 1), POLL_MS);
      } finally {
        saving.current = false;
        pending.current = false;
      }
    }, SAVE_DELAY_MS);
    return () => {
      clearTimeout(t);
      pending.current = false;
    };
  }, [state, key, enabled, status.ready, retry]);

  // pick up other admins' saves
  useEffect(() => {
    if (!enabled || !status.ready) return;
    let busy = false;
    const tick = async () => {
      if (busy || pending.current || saving.current || document.hidden) return;
      busy = true;
      try {
        const head = await workspaceRevFn({ data: { key } });
        if (head.rev > rev.current && !pending.current && !saving.current) {
          const res = await loadWorkspaceFn({ data: { key } });
          if (res.rev > rev.current && !pending.current && !saving.current && res.data != null) {
            apply(res.data, res.rev, res.by, res.at);
            if (res.by && res.by !== deviceName()) toast.info(`${res.by} vừa cập nhật dữ liệu — đã đồng bộ về máy này.`, { id: `sync-${key}` });
          }
        }
        setStatus((s) => (s.state === "offline" ? { ...s, state: "idle" } : s));
      } catch {
        setStatus((s) => ({ ...s, state: "offline" }));
      } finally {
        busy = false;
      }
    };
    const t = setInterval(tick, POLL_MS);
    const onVis = () => !document.hidden && void tick();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, status.ready]);

  return status;
}
