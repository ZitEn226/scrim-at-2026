import { describe, expect, it } from "vitest";

import { dueReminder, hasForbiddenLink, isTagAll, judge } from "../../zalo-bot/guard.mjs";

const g = {};
describe("chống phá box", () => {
  it("kicks a member who sends a link", () => {
    expect(judge({ text: "vào nhóm này nè https://zalo.me/g/abc123", settings: g }).action).toBe("kick");
    expect(judge({ text: "xem shopee.vn/abc", settings: g }).action).toBe("kick");
  });
  it("never kicks an admin", () => {
    expect(judge({ text: "https://zalo.me/g/abc123", isAdmin: true, settings: g }).action).toBe("none");
  });
  it("lets allowed domains through", () => {
    expect(hasForbiddenLink("https://customat.lovable.app/team/1", ["customat.lovable.app"])).toBe(false);
  });
  it("does not see links in normal chat", () => {
    expect(judge({ text: "AT 13H B1 25K ok nha 4.5 điểm", settings: g }).action).toBe("none");
  });
  it("kicks tag all", () => {
    expect(isTagAll("@All vào đây", [])).toBe(true);
    expect(judge({ text: "hi", mentions: [{ uid: "-1", type: 1 }], settings: g }).action).toBe("kick");
  });
  it("kicks tagging 5 people at once", () => {
    const mentions = ["1", "2", "3", "4", "5"].map((uid) => ({ uid, type: 0 }));
    expect(judge({ text: "x", mentions, settings: g }).action).toBe("kick");
  });
  it("kicks 6 messages within 10 seconds", () => {
    const now = 100_000;
    expect(judge({ text: "a", recent: [now - 9000, now - 7000, now - 5000, now - 3000, now - 1000, now], now, settings: g }).action).toBe("kick");
    expect(judge({ text: "a", recent: [now - 30000, now], now, settings: g }).action).toBe("none");
  });
  it("reminds 1 hour before the slot", () => {
    expect(dueReminder("20H", 19 * 60, 60)).toBe(true);
    expect(dueReminder("20H", 18 * 60 + 59, 60)).toBe(false);
    expect(dueReminder("20H", 20 * 60, 60)).toBe(false);
  });
});
