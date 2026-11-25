/** Waiting-screen video: uploaded files, the stable link OBS plays them from, and music levels. */

export const WAIT_VIDEO_BUCKET = "wait-videos";
export const WAIT_VIDEO_MAX_MB = 500;
export const WAIT_VIDEO_EXTS = ["mp4", "webm", "mov", "m4v"] as const;
export type WaitVideoExt = (typeof WAIT_VIDEO_EXTS)[number];

/** `<board id>/<random>.<ext>` — the only storage paths the video link serves */
export const WAIT_VIDEO_PATH_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{16,64}\.(mp4|webm|mov|m4v)$/;
const LINK_PREFIX = "/wait-video/";

/** Same-origin link for an uploaded file, so the editor preview and the OBS page each play it from their own site. */
export const waitVideoLink = (path: string) => `${LINK_PREFIX}${path}`;

/** Storage path of an uploaded video link, or null for YouTube / outside links. */
export function uploadedVideoPath(video: string): string | null {
  if (!video.startsWith(LINK_PREFIX)) return null;
  const path = video.slice(LINK_PREFIX.length);
  return WAIT_VIDEO_PATH_RE.test(path) ? path : null;
}

export function waitVideoExt(fileName: string): WaitVideoExt | null {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return (WAIT_VIDEO_EXTS as readonly string[]).includes(ext) ? (ext as WaitVideoExt) : null;
}

/** Waiting music on its own. */
export const WAIT_MUSIC_SOLO = 0.85;
/** Waiting music under a video with sound: a quiet bed (about -12 dB below solo) so the video's sound is clear. */
export const WAIT_MUSIC_UNDER_VIDEO = 0.2;

/** Music level for the waiting screen: ducked whenever a video plays in the box. */
export const waitMusicLevel = (video: string) => (parseWaitVideos(video).length ? WAIT_MUSIC_UNDER_VIDEO : WAIT_MUSIC_SOLO);

/** YouTube id from a watch/short/embed/live link, or null. */
export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1]! : null;
}

/**
 * The waiting screen plays a playlist: uploads and YouTube / video links one after another, then
 * from the top again (a single video loops). The board keeps it in its one text field, one video
 * per line as `link` or `link<TAB>name`, so a board saved with one plain link still reads as a list of one.
 */
export const WAIT_VIDEO_MAX_ITEMS = 20;
const NAME_MAX = 80;
export interface WaitVideoItem {
  url: string;
  /** shown in the editor (file name of an upload); empty for pasted links */
  name: string;
}

const clean = (s: string) => s.replace(/[\t\r\n]+/g, " ").trim();

export function parseWaitVideos(value: string): WaitVideoItem[] {
  return value
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return { url: clean(tab < 0 ? line : line.slice(0, tab)), name: tab < 0 ? "" : clean(line.slice(tab + 1)).slice(0, NAME_MAX) };
    })
    .filter((v) => v.url)
    .slice(0, WAIT_VIDEO_MAX_ITEMS);
}

export function serializeWaitVideos(items: WaitVideoItem[]): string {
  return items
    .map((v) => ({ url: clean(v.url), name: clean(v.name).slice(0, NAME_MAX) }))
    .filter((v) => v.url)
    .slice(0, WAIT_VIDEO_MAX_ITEMS)
    .map((v) => (v.name ? `${v.url}\t${v.name}` : v.url))
    .join("\n");
}

/** Links pasted into the editor (one or many, separated by spaces or new lines): YouTube or http(s) video links only. */
export function pastedVideoLinks(text: string): string[] {
  return text
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => youtubeId(t) !== null || /^https?:\/\/\S+$/i.test(t));
}

/** Which video plays after `current` (wraps to the first; a link no longer listed restarts from the first). */
export function nextWaitVideo(urls: string[], current: string): string {
  if (!urls.length) return "";
  const at = urls.indexOf(current);
  return urls[at < 0 ? 0 : (at + 1) % urls.length]!;
}
