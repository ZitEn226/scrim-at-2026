import { describe, expect, it } from "vitest";
import {
  acceptsBoardControl,
  acceptsRegistration,
  boardIsFull,
  boardMessage,
  DEFAULT_TEMPLATES,
  parseDeleteSlotCommand,
  parseManualTeamsCommand,
  parseReplacementCommand,
  parseVirtualCommand,
  planRealRegistration,
  type SeatLike,
} from "@/lib/zalo/boards";

const boxes = [
  { role: "main" as const, group_id: "main-1", enabled: true },
  { role: "command" as const, group_id: "command-1", enabled: true },
  { role: "room" as const, group_id: "room-1", enabled: true },
];

describe("admin command box", () => {
  it("accepts registrations in main and command boxes, never room boxes", () => {
    expect(acceptsRegistration("main-1", boxes)).toBe(true);
    expect(acceptsRegistration("command-1", boxes)).toBe(true);
    expect(acceptsRegistration("room-1", boxes)).toBe(false);
  });
  it("restricts board-control commands to the enabled command box", () => {
    expect(acceptsBoardControl("command-1", boxes)).toBe(true);
    expect(acceptsBoardControl("main-1", boxes)).toBe(false);
    expect(acceptsBoardControl("command-1", [{ ...boxes[1]!, enabled: false }])).toBe(false);
  });
});

describe("replace, delete and virtual-slot command parsing", () => {
  it("parses /thay AT,VCA 10H B1 25K", () => {
    expect(parseReplacementCommand("/thay AT,VCA 10H B1 25K")).toEqual({ oldTeam: "AT", newTeam: "VCA", slot: "10H", boardNo: 1, kind: "giai", price: 25 });
  });
  it("parses /xoa AT 13H B2 8K", () => {
    expect(parseDeleteSlotCommand("/xoa AT 13H B2 8K")).toEqual({ team: "AT", slot: "13H", boardNo: 2, kind: "thuong", price: 8 });
  });
  it("parses five virtual teams on the selected tournament board", () => {
    expect(parseVirtualCommand("/SLOTAO AT,VCA,BCE,NME,GTE 13H B1 25K")).toEqual({ teams: ["AT", "VCA", "BCE", "NME", "GTE"], slot: "13H", boardNo: 1, kind: "giai", price: 25 });
  });
  it("rejects an unknown room price", () => {
    expect(parseVirtualCommand("/slotao AT,VCA 13H B1 30K")).toBeNull();
  });
});

describe("admin adds several real teams with /them", () => {
  it("inherits slot, board and room kind from the configured ID-password box", () => {
    expect(parseManualTeamsCommand("/them AT,VCA,BCE", DEFAULT_TEMPLATES, { slot: "18H", boardNo: 2, kind: "thuong" })).toEqual({ teams: ["AT", "VCA", "BCE"], slot: "18H", boardNo: 2, kind: "thuong" });
  });
  it("accepts an explicit target and comma-separated team names containing spaces", () => {
    expect(parseManualTeamsCommand("/thêm AT, KID LÕ, QDN ESP 20H B2 8K")).toEqual({ teams: ["AT", "KID LÕ", "QDN ESP"], slot: "20H", boardNo: 2, kind: "thuong" });
  });
  it("requires a target outside a room box and rejects duplicate names", () => {
    expect(parseManualTeamsCommand("/them AT,VCA")).toBeNull();
    expect(parseManualTeamsCommand("/them AT,at 20H B2 8K")).toBeNull();
    expect(parseManualTeamsCommand("/them AT,VCA 20H B2 30K")).toBeNull();
  });
});

const row = (id: string, seat: number, team_name: string, is_virtual = false): SeatLike => ({ id, seat, team_name, is_virtual });

describe("real registration replaces virtual slots", () => {
  it("replaces the lowest virtual seat before taking an empty seat", () => {
    const plan = planRealRegistration([row("real", 1, "AT"), row("virtual", 2, "VCA", true)], 15, "NME", (s) => s.toUpperCase());
    expect(plan).toMatchObject({ type: "replaceVirtual", entry: { id: "virtual", seat: 2 } });
  });
  it("converts the matching virtual team instead of duplicating it", () => {
    expect(planRealRegistration([row("v", 4, "VCA", true)], 15, "vca", (s) => s.toUpperCase())).toMatchObject({ type: "same", entry: { id: "v" } });
  });
  it("uses the lowest empty seat when no virtual slots remain", () => {
    expect(planRealRegistration([row("a", 1, "AT"), row("b", 3, "VCA")], 15, "NME", (s) => s.toUpperCase())).toEqual({ type: "insert", seat: 2 });
  });
  it("rejects only a board full of real registrations", () => {
    expect(planRealRegistration([row("a", 1, "AT")], 1, "VCA", (s) => s.toUpperCase())).toEqual({ type: "full" });
  });
  it("is full at 15 real teams, not 14 real plus one virtual", () => {
    const real = Array.from({ length: 15 }, (_, i) => row(`r${i}`, i + 1, `T${i}`));
    expect(boardIsFull(real, 15)).toBe(true);
    expect(boardIsFull([...real.slice(0, 14), row("v", 15, "VCA", true)], 15)).toBe(false);
  });
  it("renders a virtual team exactly like a real team on the public board", () => {
    const text = boardMessage({ ...DEFAULT_TEMPLATES.giai, time_slot: "13H", board_no: 1, group_link: "" }, [{ seat: 1, team_name: "VCA" }]);
    expect(text).toContain("0️⃣1️⃣ VCA✅");
    expect(text).not.toContain("slot ảo");
  });
});
