import { loadWorkspaceFn, saveWorkspaceFn } from "@/lib/admin/workspace.functions";
import { deviceName } from "@/lib/admin/use-shared-workspace";

import { emptyEditorState, type LiveEditorState } from "./board";

/** Browser backup key of the /live editor (the real copy is shared on the server for every admin). */
export const LIVE_EDITOR_STORE = "live-standings-editor-v1";

/**
 * A time slot cleared from the teams tab also clears the scoreboard when the board shows that slot,
 * for every admin (the /live page picks the change up within a few seconds).
 */
export async function clearEditorForSlot(slot: string) {
  const cur = await loadWorkspaceFn({ data: { key: "live-editor" } });
  const s = cur.data ? ({ ...emptyEditorState(), ...(cur.data as Partial<LiveEditorState>) } as LiveEditorState) : null;
  if (!s || s.timeSlot !== slot) return false;
  const next: LiveEditorState = { ...emptyEditorState(), date: s.date, timeSlot: s.timeSlot };
  await saveWorkspaceFn({ data: { key: "live-editor", json: JSON.stringify(next), baseJson: JSON.stringify(cur.data), by: deviceName() } });
  try {
    localStorage.setItem(LIVE_EDITOR_STORE, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return true;
}
