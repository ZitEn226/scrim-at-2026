import { describe, expect, it } from "vitest";

import { boardMessage, DEFAULT_TEMPLATES, freeSeat, memberCode, normalizeSlot, parseRegisterCommand } from "@/lib/zalo/boards";

describe("admin reply 'TEAM GIỜ BẢNG GIÁ'", () => {
  it('"AT 13H B1 25K" = team AT, 13H, board 1, phòng giải', () => {
    expect(parseRegisterCommand("AT 13H B1 25K")).toEqual({ team: "AT", slot: "13H", boardNo: 1, kind: "giai", price: 25 });
  });
  it("8K picks phòng thường", () => {
    expect(parseRegisterCommand("KID LÕ 20h b2 8k")).toMatchObject({ team: "KID LÕ", slot: "20H", boardNo: 2, kind: "thuong" });
  });
  it("23:40 and 23H40 are the same slot; board defaults to 1", () => {
    expect(parseRegisterCommand("AT PHANTOM 23:40 25K")).toMatchObject({ team: "AT PHANTOM", slot: "23H40", boardNo: 1 });
    expect(normalizeSlot("23h40")).toBe("23H40");
  });
  it("team names with digits stay names", () => {
    expect(parseRegisterCommand("4TCC 18H B1 25K")?.team).toBe("4TCC");
  });
  it("ordinary chat and unknown prices are ignored", () => {
    expect(parseRegisterCommand("ok để mình check bill")).toBeNull();
    expect(parseRegisterCommand("AT 13H B1 30K")).toBeNull();
    expect(parseRegisterCommand("13H B1 25K")).toBeNull();
  });
});

describe("board message", () => {
  it("shows the header, 15 numbered seats with ✅ and the box link in one message", () => {
    const text = boardMessage({ ...DEFAULT_TEMPLATES.giai, time_slot: "20H", board_no: 2, group_link: "https://zalo.me/g/abc" }, [{ seat: 1, team_name: "KID LÕ" }, { seat: 2, team_name: "QDN ESP" }]);
    expect(text).toContain("👑 PHÒNG GIẢI AT 👑");
    expect(text).toContain("🕙 20:00 B2 | 💵 25K/TEAM");
    expect(DEFAULT_TEMPLATES.giai.prizes).toEqual(["130K", "50K", "25K"]);
    expect(text).toContain("0️⃣1️⃣ KID LÕ✅");
    expect(text).toContain("0️⃣2️⃣ QDN ESP✅");
    expect(text.split("\n")).toContain("1️⃣5️⃣");
    expect(text).toContain("https://zalo.me/g/abc");
    expect(text.indexOf("👉 Link vào box ID & mật khẩu:")).toBeGreaterThan(text.indexOf("1️⃣5️⃣"));
    expect(text.indexOf("👉 Link vào box ID & mật khẩu:")).toBeGreaterThan(text.lastIndexOf("━━━━━━━━━━━━━━"));
    expect(text.trim().endsWith("(Bấm link → Xin vào nhóm, bot tự duyệt đúng người đã đăng ký)")).toBe(true);
  });
});

describe("seats and IDs", () => {
  it("defaults tournament rooms to 15 teams and regular rooms to 12 teams", () => {
    expect(DEFAULT_TEMPLATES.giai.seats).toBe(15);
    expect(DEFAULT_TEMPLATES.thuong.seats).toBe(12);
    const regular = boardMessage({ ...DEFAULT_TEMPLATES.thuong, time_slot: "20H", board_no: 1, group_link: "" }, []);
    expect(regular.split("\n")).toContain("1️⃣2️⃣");
    expect(regular.split("\n")).not.toContain("1️⃣3️⃣");
  });
  it("takes the lowest free seat, null when full", () => {
    expect(freeSeat(15, [1, 2, 4])).toBe(3);
    expect(freeSeat(2, [1, 2])).toBeNull();
  });
  it("one short ID per Zalo account", () => {
    expect(memberCode(7)).toBe("AT0007");
  });
});

import { describe as d8, expect as e8, it as i8 } from "vitest";
import * as B8 from "@/lib/zalo/boards";
d8("8K room prizes", () => {
  i8("defaults to 50K / 16K / 8K", () => {
    e8(B8.DEFAULT_TEMPLATES.thuong.prizes).toEqual(["50K", "16K", "8K"]);
  });
});

import { acceptsRegistration, isBotAdmin, parseBoxCommand, reminderDue, reminderMessage } from "@/lib/zalo/boards";

d8("box chính và box ID-MK", () => {
  const boxes = [
    { role: "main" as const, group_id: "100", enabled: true },
    { role: "room" as const, group_id: "200", enabled: true },
  ];
  i8("registers teams only from a main box", () => {
    e8(acceptsRegistration("100", boxes)).toBe(true);
    e8(acceptsRegistration("200", boxes)).toBe(false);
    e8(acceptsRegistration("300", boxes)).toBe(false);
  });
  i8("accepts any non ID-MK box while no main box exists", () => {
    e8(acceptsRegistration("300", [{ role: "room", group_id: "200", enabled: true }])).toBe(true);
    e8(acceptsRegistration("200", [{ role: "room", group_id: "200", enabled: true }])).toBe(false);
  });
  i8("/boxidmk 20H B2 8K points the box at 20:00 board 2 phòng thường", () => {
    e8(parseBoxCommand("20H B2 8K")).toEqual({ slot: "20H", boardNo: 2, kind: "thuong" });
    e8(parseBoxCommand("13H B1 25K")).toEqual({ slot: "13H", boardNo: 1, kind: "giai" });
  });
  i8("box owner/deputies count as admins", () => {
    e8(isBotAdmin("9", { adminIds: [], groupAdmins: ["9"] })).toBe(true);
    e8(isBotAdmin("8", { adminIds: [], groupAdmins: ["9"] })).toBe(false);
  });
});

d8("nhắc trước giờ bắn 1 tiếng", () => {
  i8("is due from 19:00 for the 20H slot", () => {
    e8(reminderDue("20H", 19 * 60, 60)).toBe(true);
    e8(reminderDue("20H", 18 * 60 + 30, 60)).toBe(false);
    e8(reminderDue("23H40", 22 * 60 + 40, 60)).toBe(true);
  });
  i8("reminds logo, team name and name code, marking what is missing", () => {
    const t = reminderMessage({ slot: "20H", boardNo: 1, kind: "giai", minutes: 60, teams: [{ seat: 1, name: "AT", check: { logo: true, name: true, code: false } }] });
    e8(t).toContain("CÒN 1 TIẾNG");
    e8(t).toContain("LOGO TEAM | 📝 TÊN TEAM | 🔑 CODE TÊN");
    e8(t).toContain("AT — ✅ logo ✅ tên ❌ code tên");
  });
});

import { cancelMatches, parseCancelCommand } from "@/lib/zalo/boards";

describe("admin reply /huy", () => {
  it("plain /huy cancels the player's only slot (no filter)", () => {
    expect(parseCancelCommand("/huy")).toEqual({});
    expect(parseCancelCommand("/Huỷ")).toEqual({});
    expect(parseCancelCommand("/hủy")).toEqual({});
  });

  it("narrows by time, board, price and team name", () => {
    expect(parseCancelCommand("/huy 13h B1")).toEqual({ slot: "13H", boardNo: 1 });
    expect(parseCancelCommand("/huy AT 20H 8K")).toEqual({ team: "AT", slot: "20H", kind: "thuong" });
    expect(parseCancelCommand("/huy 23:40 b2 25k")).toEqual({ slot: "23H40", boardNo: 2, kind: "giai" });
  });

  it("is not /huy for other text", () => {
    expect(parseCancelCommand("huy")).toBeNull();
    expect(parseCancelCommand("/huyen")).toBeNull();
    expect(parseCancelCommand("AT 13H B1 25K")).toBeNull();
  });

  it("only the slot matching every given part is cancelled", () => {
    const e = { slot: "13H", boardNo: 1, kind: "giai" as const, team: "AT" };
    expect(cancelMatches({}, e)).toBe(true);
    expect(cancelMatches({ slot: "13H", boardNo: 1 }, e)).toBe(true);
    expect(cancelMatches({ slot: "13H", boardNo: 2 }, e)).toBe(false);
    expect(cancelMatches({ kind: "thuong" }, e)).toBe(false);
    expect(cancelMatches({ team: "at" }, e)).toBe(true);
  });
});
