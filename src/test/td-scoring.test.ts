import { describe, expect, it } from "vitest";

import { aggregateTd, evaluateChampionRush, inTdWindow, markChampionRush, parseTdGameId, parseTdReply, parseTurnsCommand, parseBuyPacks, buyQuote, tdAccess, tdBoxWindow, tdMenu, tdWindowRange, TD_BUY, TD_TURNS, type GarenaMatch } from "@/lib/scoring/td";
import { DEFAULT_TIME_SLOTS } from "@/lib/time-slots/time-slots";

/** unix seconds of a Vietnam (UTC+7) clock time */
const vn = (y: number, mo: number, d: number, h: number, mi: number) => Date.UTC(y, mo - 1, d, h - 7, mi) / 1000;

describe("/td scoring command", () => {
  it("reads the game ID typed after /td (not MATCH IDs)", () => {
    expect(parseTdGameId("/td 1234567890")).toBe("1234567890");
    expect(parseTdGameId("/td   987654321 hôm nay")).toBe("987654321");
    expect(parseTdGameId("/td")).toBeNull();
    expect(parseTdGameId("/td abc")).toBeNull();
  });
  it("lists the admin's time slots in the organiser's menu wording", () => {
    const menu = tdMenu([{ code: "13H", start: "13:00", end: "15:00" }, { code: "10H", start: "10:00", end: "12:00" }], "1234567890");
    expect(menu).toContain("⌛ Các Khung Giờ Tính Điểm ⌛");
    expect(menu).toContain("1. 13:00-15:00");
    expect(menu).toContain("2. 10:00-12:00");
    expect(menu).toContain("1234567890");
  });
  it("default slots include the 8 windows of the menu", () => {
    expect(DEFAULT_TIME_SLOTS.map((s) => `${s.start}-${s.end}`)).toEqual(["10:00-12:00", "13:00-15:00", "15:00-17:00", "17:00-19:40", "20:00-21:30", "21:40-23:30", "23:40-01:30", "01:40-03:30"]);
  });
  it("accepts a number from the menu or a custom window", () => {
    const slots = [{ code: "13H", start: "13:00", end: "15:00" }];
    expect(parseTdReply("1", slots)).toEqual({ start: "13:00", end: "15:00", label: "13:00-15:00" });
    expect(parseTdReply("12h30 14h50", slots)).toEqual({ start: "12:30", end: "14:50", label: "12:30-14:50" });
    expect(parseTdReply("9", slots)).toBeNull();
    expect(parseTdReply("ok", slots)).toBeNull();
  });
  it("searches the window of the day the request was made", () => {
    const r = tdWindowRange(vn(2026, 11, 21, 15, 10), { start: "13:00", end: "15:00" });
    expect(r).toEqual({ start: vn(2026, 11, 21, 13, 0), end: vn(2026, 11, 21, 15, 0) });
    expect(inTdWindow(vn(2026, 11, 21, 13, 20), vn(2026, 11, 21, 15, 10), { start: "13:00", end: "15:00" })).toBe(true);
    expect(inTdWindow(vn(2026, 11, 20, 13, 20), vn(2026, 11, 21, 15, 10), { start: "13:00", end: "15:00" })).toBe(false);
  });
  it("ID-MK box scores its own slot: 13H box → 13:00-15:00", () => {
    expect(tdBoxWindow("13H", DEFAULT_TIME_SLOTS)).toEqual({ start: "13:00", end: "15:00", label: "13:00-15:00" });
    expect(tdBoxWindow("23h40", DEFAULT_TIME_SLOTS)).toEqual({ start: "23:40", end: "01:30", label: "23:40-01:30" });
    expect(tdBoxWindow("13H", [{ code: "13H", start: "13:10", end: "15:20" }])?.label).toBe("13:10-15:20");
    expect(tdBoxWindow(null, DEFAULT_TIME_SLOTS)).toBeNull();
    expect(tdBoxWindow("9H", DEFAULT_TIME_SLOTS)).toBeNull();
  });
  it("handles a window past midnight", () => {
    const r = tdWindowRange(vn(2026, 11, 22, 1, 5), { start: "23:30", end: "01:00" });
    expect(r).toEqual({ start: vn(2026, 11, 21, 23, 30), end: vn(2026, 11, 22, 1, 0) });
  });
});

describe("who may score where", () => {
  it("ID-MK box: only admins / group owner / deputies", () => {
    expect(tdAccess("room", true)).toEqual({ ok: true, paid: false });
    expect(tdAccess("room", false).ok).toBe(false);
  });
  it("score box: everyone; members use free turns, admins don't", () => {
    expect(tdAccess("score", false)).toEqual({ ok: true, paid: true });
    expect(tdAccess("score", true)).toEqual({ ok: true, paid: false });
  });
  it("other boxes: nobody", () => {
    expect(tdAccess("main", true).ok).toBe(false);
    expect(tdAccess(null, true).ok).toBe(false);
  });
  it("free turns: check-in 3, normal room 4, tournament room 8", () => {
    expect(TD_TURNS.checkin).toBe(3);
    expect(TD_TURNS.thuong).toBe(4);
    expect(TD_TURNS.giai).toBe(8);
  });
});

describe("adding Garena matches up by team", () => {
  it("sums points, kills and booyah per team across matches and sorts by points", () => {
    const rows = aggregateTd([
      { id: "1", startTime: null, ranks: [
        { rank: 1, teamName: "EVLT", booyah: 1, kill: 10, score: 22, playerAccountIds: ["11", "12"] },
        { rank: 2, teamName: "ZOD", booyah: 0, kill: 5, score: 14, playerAccountIds: ["21"] },
      ] },
      { id: "2", startTime: null, ranks: [
        { rank: 1, teamName: "zod", booyah: 1, kill: 8, score: 20, playerAccountIds: ["21"] },
        { rank: 2, teamName: "EVLT", booyah: 0, kill: 2, score: 8, playerAccountIds: ["11"] },
      ] },
    ]);
    expect(rows.map((r) => [r.name, r.points, r.kills, r.booyah, r.matches])).toEqual([
      ["ZOD", 34, 13, 1, 2],
      ["EVLT", 30, 12, 1, 2],
    ]);
  });
  it("keeps a team without an in-game name together by its players", () => {
    const rows = aggregateTd([
      { id: "1", startTime: null, ranks: [{ rank: 3, teamName: null, kill: 1, score: 5, playerAccountIds: ["7", "8"], accountNames: ["Ken"] }] },
      { id: "2", startTime: null, ranks: [{ rank: 1, teamName: null, kill: 3, score: 15, playerAccountIds: ["8"] }] },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.points).toBe(20);
  });
  it("keeps a squad together when it renames between games (2+ same players)", () => {
    const rows = aggregateTd([
      { id: "1", startTime: null, ranks: [{ rank: 9, teamName: "ARB", kill: 6, score: 10, playerAccountIds: ["18232600**", "89942273**", "88212558**", "33384405**"] }] },
      { id: "2", startTime: null, ranks: [{ rank: 1, teamName: "ARI RESA BAD", booyah: 1, kill: 20, score: 37, playerAccountIds: ["11674298**", "88212558**", "20512965**", "89942273**"] }] },
    ]);
    expect(rows.map((r) => [r.name, r.points, r.matches])).toEqual([["ARI RESA BAD", 47, 2]]);
  });
});

describe("Champion Rush (CPR)", () => {
  const rank = (teamName: string, score: number, booyah = 0, id = teamName) => ({ rank: booyah ? 1 : 2, teamName, score, booyah, kill: 0, playerAccountIds: [id] });
  const match = (id: string, ranks: ReturnType<typeof rank>[]): GarenaMatch => ({ id, startTime: Number(id), ranks });

  it("reads a custom CPR target together with the existing /td options", async () => {
    const { parseTdOptions } = await import("@/lib/scoring/td");
    expect(parseTdOptions("/td 1234567890 cpr55").cpr).toBe(55);
    expect(parseTdOptions("/td 1234567890 cpr60").cpr).toBe(60);
    expect(parseTdOptions("/td 1234567890 cpr70").cpr).toBe(70);
    expect(parseTdOptions("/td 1234567890 cpr120").cpr).toBe(120);
    expect(parseTdOptions("/td 1234567890 CPR 80 hqua xoa1,2")).toMatchObject({ cpr: 80, daysBack: 1, drop: [1, 2] });
    expect(parseTdOptions("/td 1234567890").cpr).toBeNull();
  });

  it("reaching the exact target activates CPR, but Booyah in that same match is not the championship", () => {
    const cpr = evaluateChampionRush([match("1", [rank("AT", 55, 1)])], 55);
    expect(cpr.activated).toEqual({ AT: 1 });
    expect(cpr.championKey).toBeNull();
    expect(cpr.championMatch).toBeNull();
  });

  it("an activated team becomes champion only by Booyah in a later match", () => {
    const cpr = evaluateChampionRush([
      match("1", [rank("AT", 55, 1)]),
      match("2", [rank("AT", 10, 1)]),
    ], 55);
    expect(cpr).toMatchObject({ championKey: "AT", championMatch: 2 });
  });

  it("Booyah below the target continues the tournament instead of winning", () => {
    const cpr = evaluateChampionRush([
      match("1", [rank("AT", 55, 0)]),
      match("2", [rank("VCA", 12, 1), rank("AT", 0, 0)]),
    ], 55);
    expect(cpr.championKey).toBeNull();
    expect(cpr.activated).toEqual({ AT: 1 });
  });

  it("another team can activate later and win after its own activation match", () => {
    const cpr = evaluateChampionRush([
      match("1", [rank("AT", 55, 0), rank("VCA", 20, 1)]),
      match("2", [rank("VCA", 40, 1), rank("AT", 0, 0)]),
      match("3", [rank("VCA", 8, 1), rank("AT", 0, 0)]),
    ], 55);
    expect(cpr.activated).toEqual({ AT: 1, VCA: 2 });
    expect(cpr).toMatchObject({ championKey: "VCA", championMatch: 3 });
  });

  it("only the champion gets the gold crown and is placed first", () => {
    const teams = aggregateTd([match("1", [rank("AT", 60, 1), rank("VCA", 100, 0)])]);
    const rows = markChampionRush(teams, { target: 55, activated: { AT: 1, VCA: 1 }, championKey: "AT", championMatch: 2 });
    expect(rows.map((r) => [r.name, r.cpr])).toEqual([["AT", "champion"], ["VCA", "active"]]);
    expect(markChampionRush(teams, null)).toBe(teams);
  });

  it("draws small activation crowns and a gold champion crown on the current board", async () => {
    const { tdBoardSvg } = await import("@/lib/scoring/td-board");
    const svg = tdBoardSvg({
      rows: [{ name: "AT", booyah: 2, kills: 12, points: 65, cpr: "champion" }, { name: "VCA", booyah: 0, kills: 8, points: 56, cpr: "active" }],
      label: "13H", day: "29/11/2026", matches: 3, origin: "https://a.test", cpr: { target: 55, championMatch: 3 },
    });
    expect(svg).toContain('data-cpr="champion"');
    expect(svg).toContain('data-cpr="active"');
    expect(svg).toContain("#ffc62e");
    expect(svg).toContain("CPR 55 · VÔ ĐỊCH TRẬN 3");
  });
});

describe("buying and admin turns", () => {
  it("sells 100 turns for 10K", () => {
    expect(TD_BUY).toEqual({ price: "10K", amountK: 10, turns: 100 });
    expect(buyQuote(1)).toEqual({ packs: 1, amountK: 10, turns: 100 });
    expect(buyQuote(3)).toEqual({ packs: 3, amountK: 30, turns: 300 });
  });
  it("/mualuot buys one pack, /mualuot 3 buys three, at most 10", () => {
    expect(parseBuyPacks("/mualuot")).toBe(1);
    expect(parseBuyPacks("/mualuot 3")).toBe(3);
    expect(parseBuyPacks("/mualuot 11")).toBeNull();
    expect(parseBuyPacks("mualuot")).toBeNull();
  });
  it("/congluot alone confirms one bought pack of 100", () => {
    expect(parseTurnsCommand("/congluot")).toBe(100);
  });
  it("/congluot N adds N, /truluot N takes N away", () => {
    expect(parseTurnsCommand("/congluot 10")).toBe(10);
    expect(parseTurnsCommand("/truluot 3")).toBe(-3);
    expect(parseTurnsCommand("/truluot")).toBeNull();
    expect(parseTurnsCommand("/congluot 9999")).toBeNull();
  });
});

describe("score picture", () => {
  it("is 1408×1920 like the organiser's sample", async () => {
    const { TDB_W, TDB_H } = await import("@/lib/scoring/td-board");
    expect([TDB_W, TDB_H]).toEqual([1408, 1920]);
  });
  it("like the live board, a team without a logo shows its first 3 letters in the disc", async () => {
    const { tdBoardSvg, initials } = await import("@/lib/scoring/td-board");
    expect(initials("Eva Esp")).toBe("EVA");
    expect(initials("AT Vô Danh")).toBe("AT");
    const svg = tdBoardSvg({ rows: [{ name: "Has", booyah: 0, kills: 0, points: 3, logo: "https://x.test/l.png" }, { name: "No Logo", booyah: 0, kills: 1, points: 2 }], label: "13H", day: "22/11/2026", matches: 1, origin: "https://a.test" });
    expect(svg).toContain(">NO<");
    expect(svg).toContain('href="https://x.test/l.png"');
  });
  it("rings the scored slot in the admin's KHUNG GIỜ row", async () => {
    const { tdBoardLayers } = await import("@/lib/scoring/td-board");
    const { slotLabel } = await import("@/lib/scoring/td.server");
    const slots = [{ code: "13H", start: "13:00", end: "15:00", sort: 1 }, { code: "15H", start: "15:00", end: "17:00", sort: 2 }] as never;
    expect(slotLabel("13:00-15:00", slots)).toBe("13H");
    expect(slotLabel("12:30-14:50", slots)).toBe("12:30-14:50");
    const l = tdBoardLayers({ rows: [{ name: "A", booyah: 0, kills: 1, points: 2 }], label: "15H", day: "22/11/2026", matches: 1, origin: "https://a.test", slots: ["13H", "15H"] });
    expect(l.base).toContain(">13H<");
    expect(l.base).toContain(">15H<");
    expect(l.top).toMatch(/fill="#ffffff">15H</);
  });
  it("shows only the simple Custom AT TikTok contact advert, without fees or room-time lists", async () => {
    const { tdBoardSvg } = await import("@/lib/scoring/td-board");
    const svg = tdBoardSvg({ rows: [], label: "13H", day: "22/11/2026", matches: 0, origin: "https://a.test" });
    expect(svg).toContain("MUỐN CÓ TƯƠNG LAI");
    expect(svg).toContain("ĐĂNG KÝ CUSTOM AT");
    expect(svg).toContain("@GRAYY0205");
    expect(svg).toContain("@CUSTOM.AT");
    expect(svg).toContain("0374477155");
    expect(svg).toContain(">Zalo<");
    expect(svg).toContain("MUỐN CÓ TƯƠNG LAI - ĐĂNG KÝ CUSTOM AT");
    expect(svg).not.toContain("25K/TEAM");
    expect(svg).not.toContain("8K/TEAM");
    expect(svg).not.toContain("PHÒNG GIẢI");
    expect(svg).not.toContain("PHÒNG THƯỜNG");
    expect(svg).not.toContain("flame-bottom");
    expect(svg).not.toContain("flame-top");
  });
  it("shows the 4 map cards with each map's BOOYAH team; unplayed maps say so", async () => {
    const { tdBoardLayers } = await import("@/lib/scoring/td-board");
    const l = tdBoardLayers({ rows: [], maps: [{ booyah: { name: "Eva Esp", logo: "https://x.test/eva.png" } }, { booyah: { name: "Sói Đêm" } }], label: "13H", day: "22/11/2026", matches: 2, origin: "https://a.test" });
    expect(l.base.match(/href="#bym"/g)?.length).toBe(4);
    expect(l.top).toContain(">EVA ESP<");
    expect(l.top).toContain(">SÓI ĐÊM<");
    expect(l.top).toContain('href="https://x.test/eva.png"');
    expect(l.top.match(/CHƯA THI ĐẤU/g)?.length).toBe(2);
  });
  it("a dropped (faulty) match is not a card: 5 matches with xoa2 still fill all 4 cards with BOOYAH teams", async () => {
    const { dropMatches, aggregateTd, matchWinner } = await import("@/lib/scoring/td");
    const win = (n: number) => ({ id: String(n), startTime: n, ranks: [{ rank: 1, teamName: `T${n}`, playerAccountIds: [String(100 + n)], score: 10 }] });
    const { kept } = dropMatches([1, 2, 3, 4, 5].map(win), [2]);
    const teams = aggregateTd(kept);
    expect(kept.slice(0, 4).map((m) => matchWinner(m, teams)?.name)).toEqual(["T1", "T3", "T4", "T5"]);
  });
  it("finds a match's BOOYAH team by a shared game ID, else by name", async () => {
    const { matchWinner } = await import("@/lib/scoring/td");
    const teams = [{ name: "EVA ESP", ids: ["111"] }, { name: "SÓI ĐÊM", ids: ["222"] }];
    expect(matchWinner({ id: "1", startTime: 1, ranks: [{ rank: 2, teamName: "X", playerAccountIds: ["111"] }, { rank: 1, teamName: "renamed", playerAccountIds: ["222"] }] }, teams)?.name).toBe("SÓI ĐÊM");
    expect(matchWinner({ id: "2", startTime: 2, ranks: [{ rank: 1, teamName: "eva esp", playerAccountIds: [] }] }, teams)?.name).toBe("EVA ESP");
    expect(matchWinner({ id: "3", startTime: 3, ranks: [] }, teams)).toBeNull();
  });
  it("drops characters the fonts cannot draw", async () => {
    const { fitName } = await import("@/lib/scoring/td-board");
    expect(fitName("EVA丶ESP")).toBe("EVA ESP");
    expect(fitName("Vỹ mồ côi")).toBe("VỸ MỒ CÔI");
    // decorative in-game letters become plain ones instead of gaps or boxes
    expect(fitName("AFK_Kɪɴɢ")).toBe("AFK_KING");
    expect(fitName("ᴀᴛ ᴠᴏ̂ ᴅᴀɴʜ")).toBe("AT VÔ DANH");
    expect(fitName("𝐍𝐓𝐑𝐈𝐄𝐔 ＣＴＥ")).toBe("NTRIEU CTE");
    expect(fitName("QNV ×ꪜ×")).toBe("QNV × ×");
  });
});

describe("/td extra words: past days and dropped matches", () => {
  it("xoa2 drops only match 2; xoa1,2 drops matches 1 and 2", async () => {
    const { parseTdOptions } = await import("@/lib/scoring/td");
    expect(parseTdOptions("/td 1234567890 xoa1").drop).toEqual([1]);
    expect(parseTdOptions("/td 1234567890 xoa2").drop).toEqual([2]);
    expect(parseTdOptions("/td 1234567890 xoa1,2").drop).toEqual([1, 2]);
    expect(parseTdOptions("/td 1234567890 xoá 3,4").drop).toEqual([3, 4]);
    expect(parseTdOptions("/td 1234567890").drop).toEqual([]);
  });
  it("hqua = yesterday, hkia = 2 days ago, 3ngay = 3 days ago, 20/11 = that day", async () => {
    const { parseTdOptions, tdOptionDay } = await import("@/lib/scoring/td");
    const today = "2026-11-22";
    expect(tdOptionDay(parseTdOptions("/td 1234567890 hqua"), today)).toBe("2026-11-21");
    expect(tdOptionDay(parseTdOptions("/td 1234567890 hôm qua xoa1"), today)).toBe("2026-11-21");
    expect(tdOptionDay(parseTdOptions("/td 1234567890 hkia"), today)).toBe("2026-11-20");
    expect(tdOptionDay(parseTdOptions("/td 1234567890 3ngay"), today)).toBe("2026-11-19");
    expect(tdOptionDay(parseTdOptions("/td 1234567890 20/11"), today)).toBe("2026-11-20");
    expect(tdOptionDay(parseTdOptions("/td 1234567890"), today)).toBe("2026-11-22");
  });
  it("refuses a future day", async () => {
    const { parseTdOptions, tdOptionDay } = await import("@/lib/scoring/td");
    expect(tdOptionDay(parseTdOptions("/td 1234567890 23/11/2026"), "2026-11-22")).toBeNull();
  });
  it("a past day scores that day's window", async () => {
    const { tdDayRange } = await import("@/lib/scoring/td");
    expect(tdDayRange("2026-11-21", { start: "13:00", end: "15:00" })).toEqual({ start: vn(2026, 11, 21, 13, 0), end: vn(2026, 11, 21, 15, 0) });
    expect(tdDayRange("2026-11-21", { start: "23:30", end: "01:00" })).toEqual({ start: vn(2026, 11, 21, 23, 30), end: vn(2026, 11, 22, 1, 0) });
  });
  it("drops matches by their order in time, not by the order Garena lists them", async () => {
    const { dropMatches } = await import("@/lib/scoring/td");
    const found = [{ id: "c", startTime: 300 }, { id: "a", startTime: 100 }, { id: "b", startTime: 200 }];
    expect(dropMatches(found, [1, 2]).kept.map((m) => m.id)).toEqual(["c"]);
    expect(dropMatches(found, [1]).kept.map((m) => m.id)).toEqual(["b", "c"]);
  });
});

describe("/td picture advert", () => {
  it("the two-layer picture puts the drawn base under the table", async () => {
    const { tdBoardLayers, TDB_BASE_HREF } = await import("@/lib/scoring/td-board");
    const l = tdBoardLayers({ rows: [{ name: "Team A", booyah: 0, kills: 1, points: 2 }], label: "13:00-15:00", day: "22/11/2026", matches: 1, origin: "https://a.test" });
    expect(l.top).toContain(`href="${TDB_BASE_HREF}"`);
    expect(l.top).toContain("TEAM A");
    expect(l.base).not.toContain("TEAM A");
  });
  it("advertised slots per room type are kept from the admin's board templates", async () => {
    const { parseTemplates } = await import("@/lib/zalo/boards");
    expect(parseTemplates({ thuong: { slots: "10H-1H-1H CPR-3H" } }).thuong.slots).toBe("10H-1H-1H CPR-3H");
    expect(parseTemplates({}).giai.slots).toBe("");
  });
});

describe("highlight Short: player photo", () => {
  it("stays clear of the AT logo and next to the ĐÔI LỜI panel", async () => {
    const { photoX, PHOTO_MIN_X } = await import("@/lib/shorts/render");
    expect(photoX(258, 470)).toBe(198);
    expect(photoX(258, 470) + 258).toBeLessThan(470);
    expect(photoX(300, 470)).toBeGreaterThanOrEqual(PHOTO_MIN_X);
  });
  it("the team logo sits in the marked spot: under the AT logo, left of the player photo", async () => {
    const { TEAM_LOGO, photoX } = await import("@/lib/shorts/render");
    expect(TEAM_LOGO.y - TEAM_LOGO.r - 7).toBeGreaterThan(130); // AT logo ends at y≈130
    expect(TEAM_LOGO.x - TEAM_LOGO.r - 7).toBeGreaterThan(0);
    expect(TEAM_LOGO.x + TEAM_LOGO.r + 7).toBeLessThan(photoX(258, 470));
  });
});

describe("/td reply uses the matches fetched while the member picked a slot", () => {
  it("keeps only the prefetched matches inside the chosen window", async () => {
    const { prefetchedIn } = await import("@/lib/scoring/td.server");
    const pre = { found: [{ id: "1", startTime: 100 }, { id: "2", startTime: 200 }, { id: "3", startTime: 300 }], matches: [] };
    expect(prefetchedIn(pre, { start: 150, end: 300 })?.map((m) => m.id)).toEqual(["2", "3"]);
  });
  it("does not use a prefetch with a match it cannot place in time", async () => {
    const { prefetchedIn } = await import("@/lib/scoring/td.server");
    expect(prefetchedIn({ found: [{ id: "1", startTime: null }], matches: [] }, { start: 0, end: 999 })).toBeNull();
  });
});

describe("two payment QR codes", () => {
  it("the scoring box sends the scoring QR, every other box the Custom QR", async () => {
    const { payKindOf } = await import("../../zalo-bot/guard.mjs");
    expect(payKindOf("score")).toBe("td");
    expect(payKindOf("main")).toBe("custom");
    expect(payKindOf("room")).toBe("custom");
    expect(payKindOf(undefined)).toBe("custom");
  });
  it("the scoring QR keeps its own text and picture next to the Custom one", async () => {
    const { payInfoSettings, payTdSettings } = await import("../../zalo-bot/guard.mjs");
    const raw = { text: "STK custom", image: "pay/qr-1.png", td: { text: "STK tính điểm", image: "pay/qr-td-2.png", enabled: false } };
    expect(payInfoSettings(raw).text).toBe("STK custom");
    expect(payInfoSettings(raw).image).toBe("pay/qr-1.png");
    expect(payTdSettings(raw)).toEqual({ enabled: false, text: "STK tính điểm", image: "pay/qr-td-2.png" });
    expect(payTdSettings({}).image).toBe("default");
  });
});
