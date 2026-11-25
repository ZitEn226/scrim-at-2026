import { describe, expect, it, vi } from "vitest";
import { approvedUids, deliverWelcomes, mentionWelcome, type WelcomeMessage, type WelcomeVideo } from "../../zalo-bot/welcome.mjs";
import { registrationGuidance } from "@/lib/zalo/registration-guidance";

const origin = "https://scrim-at-2026.lovable.app";
const message = (uid: string, kind = "giai"): WelcomeMessage => ({
  uid, name: `Người ${uid}`, groupId: "999", entryId: `entry-${uid}`,
  deliveryKey: `2026-11-25|${kind}|20H|1`, ...registrationGuidance(origin, kind),
});
const io = () => ({
  sendText: vi.fn(async (_groupId: string, _text: string, _mentions: { uid: string; pos: number; len: number }[]) => undefined),
  sendVideo: vi.fn(async (_groupId: string, _video: WelcomeVideo) => undefined),
  save: vi.fn(), ack: vi.fn(async (_entryId: string) => undefined),
});

describe("room approval onboarding", () => {
  it("only welcomes successfully approved members, not rejected or unconfirmed ones", () => {
    expect(approvedUids(["111", "222", "333", "444", "555"], { "111": 0, "222": 166, "333": 170, "444": 178 })).toEqual(["111"]);
  });
  it("sends tournament signup and tournament video", () => {
    const g = registrationGuidance(origin, "giai");
    expect(new URL(g.text.split("🔗 : ")[1] ?? "").pathname).toBe("/dang-ky-team");
    expect(new URL(g.video.videoUrl).pathname).toContain("zian-dang-ky-phong-giai.mp4");
    expect(g.video.duration).toBe(57700);
    expect(g.text.includes("#")).toBe(false);
  });
  it("sends regular-room logo signup and regular-room video", () => {
    const g = registrationGuidance(origin, "thuong");
    expect(new URL(g.text.split("🔗 : ")[1] ?? "").pathname).toBe("/dang-ky-logo");
    expect(new URL(g.video.videoUrl).pathname).toContain("zian-dang-ky-logo-phong-thuong.mp4");
    expect(g.video.duration).toBe(43033);
  });
  it("tags one actual new member with the exact Zalo UID", async () => {
    const calls = io();
    await deliverWelcomes([message("111")], {}, calls);
    expect(calls.sendText.mock.calls[0]?.[2]).toEqual([{ uid: "111", pos: 0, len: "@Người 111".length }]);
    expect(calls.sendVideo).toHaveBeenCalledTimes(1);
    expect(calls.ack).toHaveBeenCalledWith("entry-111");
  });
  it("tags all and only the newly approved batch, sharing one link and one video", async () => {
    const calls = io();
    await deliverWelcomes([message("111"), message("222"), message("111")], {}, calls);
    expect(calls.sendText).toHaveBeenCalledTimes(1);
    expect(calls.sendText.mock.calls[0]?.[2].map((m) => m.uid)).toEqual(["111", "222"]);
    expect(calls.sendVideo).toHaveBeenCalledTimes(1);
  });
  it("mention offsets remain correct with Vietnamese accents and emoji", () => {
    const tagged = mentionWelcome("link", [{ uid: "111", name: "Zian 🐾" }, { uid: "222", name: "Hải" }]);
    for (const m of tagged.mentions) expect(tagged.text.slice(m.pos, m.pos + m.len)).toBe(m.uid === "111" ? "@Zian 🐾" : "@Hải");
  });
  it("does not resend for a duplicate JOIN event or a restarted bot", async () => {
    const calls = io();
    const progress = {};
    await deliverWelcomes([message("111")], progress, calls);
    await deliverWelcomes([message("111")], JSON.parse(JSON.stringify(progress)), calls);
    expect(calls.sendText).toHaveBeenCalledTimes(1);
    expect(calls.sendVideo).toHaveBeenCalledTimes(1);
  });
  it("retries failed video without repeating tags or acknowledging early", async () => {
    const calls = io();
    const progress = {};
    calls.sendVideo.mockRejectedValueOnce(new Error("Zalo unavailable"));
    await expect(deliverWelcomes([message("111")], progress, calls)).rejects.toThrow("Zalo unavailable");
    expect(calls.ack).not.toHaveBeenCalled();
    await deliverWelcomes([message("111")], progress, calls);
    expect(calls.sendText).toHaveBeenCalledTimes(1);
    expect(calls.sendVideo).toHaveBeenCalledTimes(2);
    expect(calls.ack).toHaveBeenCalledWith("entry-111");
  });
  it("does not send video or mark delivery when the group message fails", async () => {
    const calls = io();
    const progress = {};
    calls.sendText.mockRejectedValueOnce(new Error("no permission"));
    await expect(deliverWelcomes([message("111")], progress, calls)).rejects.toThrow("no permission");
    expect(progress).toEqual({});
    expect(calls.sendVideo).not.toHaveBeenCalled();
    expect(calls.ack).not.toHaveBeenCalled();
  });
  it("keeps different rooms separate and sends again for the next day's admission", async () => {
    const calls = io();
    const progress = {};
    await deliverWelcomes([message("111"), { ...message("222", "thuong"), groupId: "888" }], progress, calls);
    expect(calls.sendText).toHaveBeenCalledTimes(2);
    expect(calls.sendVideo).toHaveBeenCalledTimes(2);
    await deliverWelcomes([{ ...message("111"), deliveryKey: "2026-11-26|giai|20H|1" }], progress, calls);
    expect(calls.sendText).toHaveBeenCalledTimes(3);
  });
});