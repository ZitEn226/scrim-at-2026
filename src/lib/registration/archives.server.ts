import { registrationClosed } from "./deadline";
import { ensureDailyBoards } from "./daily-boards.server";
import { matchingRoom } from "./room-target";
import { loadTimeSlots } from "@/lib/time-slots/time-slots.functions";
import { buildNameCodeFile, nameCodeJson, fileSlug } from "@/lib/name-code/name-code";
import { ROOM_AVATARS } from "@/lib/live-match/room-table";
import type { db } from "@/lib/zalo/bot.server";
import type { Json } from "@/integrations/supabase/types";

type Client = Awaited<ReturnType<typeof db>>;
const base64 = (bytes: Uint8Array) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
};

export async function boardRoster(client: Client, b: { id: string; kind: string }) {
  const roster: {
    name: string;
    logo: string | null;
    color: string;
    nation: string;
    members: { gameId: string; name: string; codeName?: string }[];
  }[] = [];
  if (b.kind === "giai") {
    const { data: joins } = await client
      .from("registration_teams")
      .select("team_id,created_at")
      .eq("board_id", b.id)
      .order("created_at")
      .order("team_id");
    const ids = (joins ?? []).map((j) => j.team_id);
    const { data: teams } = ids.length
      ? await client
          .from("team_submissions")
          .select("id,display_name,game_name,logo_url,logo_hd_path,name_color,code_nation,members")
          .in("id", ids)
      : { data: [] };
    for (const j of joins ?? []) {
      const t = teams?.find((t) => t.id === j.team_id);
      if (!t) continue;
      const members = Array.isArray(t.members)
        ? t.members.flatMap((m) => {
            if (!m || typeof m !== "object" || Array.isArray(m)) return [];
            return typeof m["gameId"] === "string" && typeof m["name"] === "string"
              ? [
                  {
                    gameId: m["gameId"],
                    name: m["name"],
                    ...(typeof m["codeName"] === "string" ? { codeName: m["codeName"] } : {}),
                  },
                ]
              : [];
          })
        : [];
      roster.push({
        name: t.display_name || t.game_name,
        logo: t.logo_hd_path || t.logo_url,
        color: t.name_color,
        nation: t.code_nation || t.display_name || t.game_name,
        members,
      });
    }
  } else {
    const { data: entries } = await client
      .from("logo_entries")
      .select("team_name,logo_path,game_ids,code_names")
      .eq("board_id", b.id)
      .order("created_at")
      .order("id");
    for (const e of entries ?? [])
      roster.push({
        name: e.team_name,
        logo: e.logo_path,
        color: "#FFFFFF",
        nation: e.team_name,
        members: e.game_ids.map((gameId, i) => ({
          gameId,
          name: e.team_name,
          codeName:
            Array.isArray(e.code_names) && typeof e.code_names[i] === "string"
              ? String(e.code_names[i])
              : e.team_name,
        })),
      });
  }
  return roster;
}

/** Freeze a board's roster only after its authoritative deadline, even if no browser is open. */
export async function archiveWork(client: Client) {
  await ensureDailyBoards(client);
  const slots = await loadTimeSlots();
  const now = Date.now();
  const since = new Date(now + 7 * 3600_000 - 86400_000).toISOString().slice(0, 10);
  const until = new Date(now + 7 * 3600_000 + 86400_000).toISOString().slice(0, 10);
  const { data: boards, error } = await client
    .from("logo_boards")
    .select("*")
    .gte("play_date", since)
    .lte("play_date", until)
    .order("play_date")
    .limit(200);
  if (error) throw new Error("Không đọc được bảng để xuất ZIP.");
  const { data: rooms } = await client
    .from("zalo_boxes")
    .select("kind,time_slot,board_no,group_id")
    .eq("role", "room")
    .eq("enabled", true);
  for (const b of boards ?? []) {
    if (b.kind !== "giai") continue; // phòng thường khóa đăng ký nhưng không gửi ZIP
    if (!registrationClosed(b.play_date, b.time_slot, slots, now)) continue;
    const box = matchingRoom(b, rooms ?? []);
    if (!box?.group_id) continue; // Missing box never redirects files into another board's group.
    const { data: old } = await client
      .from("registration_archives")
      .select("board_id")
      .eq("board_id", b.id)
      .maybeSingle();
    if (old) continue;
    const roster = await boardRoster(client, b);
    const logos: { name: string; data: string; mime: string }[] = [];
    for (const [i, t] of roster.entries()) {
      if (!t.logo) continue;
      const { data, error } = await client.storage.from("team-logos").download(t.logo);
      if (error || !data)
        throw new Error(`Không tải được logo ${t.name}; sẽ thử lại, chưa gửi ZIP thiếu.`);
      logos.push({
        name: `${ROOM_AVATARS[i]?.code ?? fileSlug(t.name)}.png`,
        data: base64(new Uint8Array(await data.arrayBuffer())),
        mime: data.type,
      });
    }
    const codeJson = nameCodeJson(
      buildNameCodeFile(roster, { region: "SCRIM AT", regionColor: "#FFFFFF", seats: b.seats }),
    );
    const payload = {
      label: `${b.play_date}-${b.kind}-${b.time_slot}-B${b.board_no}`,
      logos,
      codeJson,
      roster: roster.map((t, i) => `${i + 1}. ${t.name}`).join("\n"),
    };
    const { error: saveError } = await client
      .from("registration_archives")
      .upsert(
        { board_id: b.id, group_id: box.group_id, payload: payload as Json },
        { onConflict: "board_id", ignoreDuplicates: true },
      );
    if (saveError) throw new Error("Không lưu được bản ZIP đã chốt.");
  }
  const { data: work } = await client
    .from("registration_archives")
    .select("*")
    .or("logo_sent_at.is.null,code_sent_at.is.null")
    .order("created_at")
    .limit(3);
  return (work ?? []).map((r) => ({
    id: r.board_id,
    groupId: r.group_id,
    payload: r.payload,
    logoDone: !!r.logo_sent_at,
    codeDone: !!r.code_sent_at,
  }));
}

export async function ackArchive(client: Client, boardId: string, kind: "logo_zip" | "code_zip") {
  const { error } = await client
    .from("registration_archives")
    .update(
      kind === "logo_zip"
        ? { logo_sent_at: new Date().toISOString() }
        : { code_sent_at: new Date().toISOString() },
    )
    .eq("board_id", boardId);
  if (error) throw new Error("Không ghi nhận được ZIP đã gửi.");
}
