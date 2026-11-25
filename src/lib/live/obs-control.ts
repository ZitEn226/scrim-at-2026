import { STAGE, easeInOutCubic, lerpRect, pickGameItem, windowOnCanvas, writableTransform, type ObsItem, type Rect } from "./booyah-frame";

/**
 * Lets the OBS page itself (Browser Source, same PC as OBS) shrink the game source into the BOOYAH
 * frame through OBS's built-in WebSocket server (Tools → WebSocket Server Settings), then put it back.
 * Everything is best-effort: without the server the overlay still works and the game shows through
 * the frame's see-through window uncut.
 */

interface Options {
  port: number;
  password?: string | undefined;
  game?: string | undefined;
  /** OBS scene that holds the overlay (board, waiting screen, intro); switched to by itself */
  showScene?: string | undefined;
  /** OBS scene with only the game; switched back to when the overlay hides */
  gameScene?: string | undefined;
}
interface Framed { scene: string; id: number; orig: Record<string, number | string>; to: Rect; canvas: Rect }

const SAVE_KEY = "at-obs-game-framed";
const RETRY_MS = 15000;

async function sha256b64(s: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  let bin = "";
  for (const b of new Uint8Array(h)) bin += String.fromCharCode(b);
  return btoa(bin);
}

class ObsGameControl {
  private opts: Options | null = null;
  private ws: WebSocket | null = null;
  private ready = false;
  private seq = 0;
  private waiting = new Map<string, (data: Record<string, unknown> | null) => void>();
  private retry: ReturnType<typeof setTimeout> | undefined;
  private releaseTimer: ReturnType<typeof setTimeout> | undefined;
  private framed: Framed | null = null;
  private raf = 0;
  private run = 0;

  /** Connect from the OBS page (no-op in a normal browser tab if nothing listens). */
  start(opts: Options) {
    if (typeof window === "undefined" || typeof WebSocket === "undefined") return;
    this.opts = opts;
    this.connect();
  }

  stop() {
    clearTimeout(this.retry);
    this.opts = null;
    void this.restore();
    this.ws?.close();
    this.ws = null;
  }

  get connected() {
    return this.ready;
  }

  private wanted: "show" | "game" | null = null;
  /**
   * Put OBS on the show scene or the game scene (names from the link). Without names the link
   * lives in one scene and nothing switches. Remembered, so a late connect still lands right.
   */
  async switchTo(kind: "show" | "game") {
    this.wanted = kind;
    const name = kind === "show" ? this.opts?.showScene : this.opts?.gameScene;
    if (!name || !this.ready) return false;
    const cur = await this.call("GetCurrentProgramScene");
    const now = (cur?.["currentProgramSceneName"] as string | undefined) ?? (cur?.["sceneName"] as string | undefined);
    if (now === name) return true;
    return !!(await this.call("SetCurrentProgramScene", { sceneName: name }));
  }

  private connect() {
    const opts = this.opts;
    if (!opts) return;
    clearTimeout(this.retry);
    let ws: WebSocket;
    try {
      ws = new WebSocket(`ws://127.0.0.1:${opts.port}`);
    } catch {
      this.retry = setTimeout(() => this.connect(), RETRY_MS);
      return;
    }
    this.ws = ws;
    ws.onmessage = (ev) => void this.onMessage(ws, ev.data);
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ready = false;
      this.ws = null;
      this.waiting.forEach((r) => r(null));
      this.waiting.clear();
      if (this.opts) this.retry = setTimeout(() => this.connect(), RETRY_MS);
    };
    ws.onerror = () => {};
  }

  private async onMessage(ws: WebSocket, raw: unknown) {
    let msg: { op: number; d: Record<string, unknown> };
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg.op === 0) {
      const auth = msg.d["authentication"] as { challenge: string; salt: string } | undefined;
      const d: Record<string, unknown> = { rpcVersion: 1, eventSubscriptions: 0 };
      if (auth) d["authentication"] = await sha256b64((await sha256b64((this.opts?.password ?? "") + auth.salt)) + auth.challenge);
      ws.send(JSON.stringify({ op: 1, d }));
    } else if (msg.op === 2) {
      this.ready = true;
      void this.restoreSaved();
      if (this.wanted) void this.switchTo(this.wanted);
    } else if (msg.op === 7) {
      const id = String(msg.d["requestId"]);
      const done = this.waiting.get(id);
      if (!done) return;
      this.waiting.delete(id);
      const ok = (msg.d["requestStatus"] as { result?: boolean } | undefined)?.result;
      done(ok ? ((msg.d["responseData"] as Record<string, unknown> | undefined) ?? {}) : null);
    }
  }

  private call(requestType: string, requestData?: Record<string, unknown>): Promise<Record<string, unknown> | null> {
    const ws = this.ws;
    if (!ws || !this.ready) return Promise.resolve(null);
    const requestId = `at${++this.seq}`;
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        this.waiting.delete(requestId);
        resolve(null);
      }, 3000);
      this.waiting.set(requestId, (d) => {
        clearTimeout(t);
        resolve(d);
      });
      ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
    });
  }

  /** fire-and-forget transform write (animation frames) */
  private push(f: Framed, t: Record<string, number | string>) {
    if (!this.ws || !this.ready) return;
    this.ws.send(JSON.stringify({ op: 6, d: { requestType: "SetSceneItemTransform", requestId: `atf${++this.seq}`, requestData: { sceneName: f.scene, sceneItemId: f.id, sceneItemTransform: t } } }));
  }

  private rectT(r: Rect, first: boolean): Record<string, number | string> {
    const t: Record<string, number | string> = { positionX: r.x, positionY: r.y, boundsWidth: Math.max(1, r.w), boundsHeight: Math.max(1, r.h) };
    if (first) Object.assign(t, { boundsType: "OBS_BOUNDS_SCALE_INNER", boundsAlignment: 0, alignment: 5, rotation: 0, scaleX: 1, scaleY: 1 });
    return t;
  }

  /**
   * Shrink the game into `win` (stage px): waits `delayMs`, then animates over `durMs` (0 = jump).
   * Called again while already framed (a refresh), it only keeps the game in place.
   */
  async frame(win: Rect, delayMs: number, durMs: number) {
    clearTimeout(this.releaseTimer);
    if (!this.ready) return;
    const startAt = performance.now() + delayMs;
    const run = ++this.run;
    if (this.framed) {
      this.push(this.framed, this.rectT(this.framed.to, true));
      return;
    }
    // BOOYAH plays in the show scene: switch there first so one web button does everything
    if (this.opts?.showScene) await this.switchTo("show");
    const [scene, video] = await Promise.all([this.call("GetCurrentProgramScene"), this.call("GetVideoSettings")]);
    const sceneName = (scene?.["currentProgramSceneName"] as string | undefined) ?? (scene?.["sceneName"] as string | undefined);
    if (!sceneName || !video || run !== this.run) return;
    const list = await this.call("GetSceneItemList", { sceneName });
    const item = pickGameItem(((list?.["sceneItems"] as ObsItem[] | undefined) ?? []), this.opts?.game);
    if (!item || run !== this.run) return;
    const bw = Number(video["baseWidth"]) || STAGE.w;
    const bh = Number(video["baseHeight"]) || STAGE.h;
    const f: Framed = { scene: sceneName, id: item.sceneItemId, orig: writableTransform(item.sceneItemTransform ?? {}), to: windowOnCanvas(win, bw, bh), canvas: { x: 0, y: 0, w: bw, h: bh } };
    this.framed = f;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ scene: f.scene, id: f.id, orig: f.orig }));
    } catch {
      /* private storage off: restore still runs on unmount */
    }
    cancelAnimationFrame(this.raf);
    if (durMs <= 0) {
      this.push(f, this.rectT(f.to, true));
      return;
    }
    let first = true;
    const tick = (now: number) => {
      if (run !== this.run || this.framed !== f) return;
      if (now < startAt) {
        this.raf = requestAnimationFrame(tick);
        return;
      }
      const k = Math.min(1, (now - startAt) / durMs);
      this.push(f, this.rectT(lerpRect(f.canvas, f.to, easeInOutCubic(k)), first));
      first = false;
      if (k < 1) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** Put the game back shortly (a frame that remounts right away keeps it in place). */
  release() {
    clearTimeout(this.releaseTimer);
    this.releaseTimer = setTimeout(() => void this.restore(), 150);
  }

  async restore() {
    this.run++;
    cancelAnimationFrame(this.raf);
    const f = this.framed;
    this.framed = null;
    if (!f) return;
    this.push(f, f.orig);
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  }

  /** The page was reloaded while the game was still small: put it back. */
  private async restoreSaved() {
    if (this.framed) return;
    let saved: { scene: string; id: number; orig: Record<string, number | string> } | null = null;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      saved = raw ? JSON.parse(raw) : null;
    } catch {
      saved = null;
    }
    if (!saved) return;
    await this.call("SetSceneItemTransform", { sceneName: saved.scene, sceneItemId: saved.id, sceneItemTransform: saved.orig });
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  }
}

export const obsGame = new ObsGameControl();

/**
 * Start the OBS control from the page's own link: ?obspw= (server password), ?obsport=,
 * ?obsgame= (game source name), ?obsshow= / ?obsgamescene= (scenes to switch between), ?obs=0 off.
 */
export function startObsGameFromUrl(): () => void {
  const q = new URLSearchParams(window.location.search);
  if (q.get("obs") === "0") return () => {};
  obsGame.start({
    port: Number(q.get("obsport")) || 4455,
    password: q.get("obspw") ?? undefined,
    game: q.get("obsgame") ?? undefined,
    showScene: q.get("obsshow") || undefined,
    gameScene: q.get("obsgamescene") || undefined,
  });
  return () => obsGame.stop();
}

/**
 * Admin check from the web page (same PC as OBS): connects once to OBS's WebSocket server and
 * returns its scenes and the sources of the current scene, so the admin picks names instead of typing.
 */
export async function probeObs(port: number, password: string): Promise<{ ok: true; scenes: string[]; current: string; sources: string[] } | { ok: false; reason: string }> {
  if (typeof WebSocket === "undefined") return { ok: false, reason: "Trình duyệt không hỗ trợ." };
  return new Promise((resolve) => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(`ws://127.0.0.1:${port}`);
    } catch {
      resolve({ ok: false, reason: "Không mở được kết nối tới OBS." });
      return;
    }
    const done = (r: Awaited<ReturnType<typeof probeObs>>) => {
      clearTimeout(timer);
      try { ws.close(); } catch { /* ignore */ }
      resolve(r);
    };
    const timer = setTimeout(() => done({ ok: false, reason: "OBS không trả lời. Mở OBS trên máy này và bật Tools → WebSocket Server Settings." }), 5000);
    let seq = 0;
    const req = (requestType: string, requestData?: Record<string, unknown>) => ws.send(JSON.stringify({ op: 6, d: { requestType, requestId: `p${++seq}:${requestType}`, requestData } }));
    let scenes: string[] = [];
    let current = "";
    ws.onerror = () => done({ ok: false, reason: "Không kết nối được OBS (sai cổng, hoặc chưa bật WebSocket server)." });
    ws.onclose = (ev) => { if (ev.code === 4009) done({ ok: false, reason: "Sai mật khẩu WebSocket của OBS." }); };
    ws.onmessage = async (ev) => {
      let msg: { op: number; d: Record<string, unknown> };
      try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if (msg.op === 0) {
        const auth = msg.d["authentication"] as { challenge: string; salt: string } | undefined;
        const d: Record<string, unknown> = { rpcVersion: 1, eventSubscriptions: 0 };
        if (auth) d["authentication"] = await sha256b64((await sha256b64(password + auth.salt)) + auth.challenge);
        ws.send(JSON.stringify({ op: 1, d }));
      } else if (msg.op === 2) {
        req("GetSceneList");
      } else if (msg.op === 7) {
        const type = String(msg.d["requestType"]);
        const data = (msg.d["responseData"] ?? {}) as Record<string, unknown>;
        if (type === "GetSceneList") {
          scenes = ((data["scenes"] as { sceneName: string }[] | undefined) ?? []).map((s) => s.sceneName).reverse();
          current = String(data["currentProgramSceneName"] ?? "");
          req("GetSceneItemList", { sceneName: current });
        } else if (type === "GetSceneItemList") {
          const items = ((data["sceneItems"] as ObsItem[] | undefined) ?? []).filter((i) => i.inputKind !== "browser_source").map((i) => i.sourceName);
          done({ ok: true, scenes, current, sources: items });
        }
      }
    };
  });
}
