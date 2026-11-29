import { expect, it } from "vitest";
import { deliverArchives } from "../../zalo-bot/archives.mjs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
it("sends separate archives only to the exact board group", async () => {
  const sent: string[] = [];
  await deliverArchives(
    [{ id: "giai-13H-B2", groupId: "box-B2", payload: {}, logoDone: false, codeDone: false }],
    {},
    {
      send: async (job, kind) => {
        sent.push(`${job.groupId}:${kind}`);
      },
      persist: () => {},
      ack: async () => {},
    },
  );
  expect(sent).toEqual(["box-B2:logo_zip", "box-B2:code_zip"]);
});
it("retries failed code ZIP without duplicating confirmed logo ZIP", async () => {
  const progress: Record<string, Record<string, boolean>> = {};
  const job = { id: "board", groupId: "box", payload: {}, logoDone: false, codeDone: false };
  const sent: string[] = [];
  await expect(
    deliverArchives([job], progress, {
      send: async (_, kind) => {
        if (kind === "code_zip") throw new Error("offline");
        sent.push(kind);
      },
      persist: () => {},
      ack: async () => {},
    }),
  ).rejects.toThrow("offline");
  await deliverArchives([job], progress, {
    send: async (_, kind) => {
      sent.push(kind);
    },
    persist: () => {},
    ack: async () => {},
  });
  expect(sent).toEqual(["logo_zip", "code_zip"]);
});
it("ack failure after send does not resend after restart", async () => {
  const progress: Record<string, Record<string, boolean>> = {};
  const job = { id: "b", groupId: "box", payload: {}, logoDone: false, codeDone: true };
  let sends = 0;
  await expect(
    deliverArchives([job], progress, {
      send: async () => {
        sends++;
      },
      persist: () => {},
      ack: async () => {
        throw new Error("ack");
      },
    }),
  ).rejects.toThrow("ack");
  await deliverArchives([job], JSON.parse(JSON.stringify(progress)), {
    send: async () => {
      sends++;
    },
    persist: () => {},
    ack: async () => {},
  });
  expect(sends).toBe(1);
});
it("never sends a regular-room archive even if a stale job is received", async () => {
  let sends = 0;
  await deliverArchives([{ id: "regular", kind: "thuong", groupId: "regular-box", payload: {}, logoDone: false, codeDone: false }], {}, {
    send: async () => { sends++; }, persist: () => {}, ack: async () => {},
  });
  expect(sends).toBe(0);
});
it("delivers the board-specific picture separately after both tournament ZIPs", async () => {
  const sent: string[] = [];
  await deliverArchives([{ id: "13H-B2", kind: "giai", groupId: "B2", payload: { sheet: "svg" }, logoDone: false, codeDone: false, sheetDone: false }], {}, {
    send: async (job, kind) => { sent.push(`${job.groupId}:${kind}`); }, persist: () => {}, ack: async () => {},
  });
  expect(sent).toEqual(["B2:logo_zip", "B2:code_zip", "B2:room_sheet"]);
});
it("decodes a coloured WebP logo into a real non-black 1000px PNG", async () => {
  const sharp = require("../../zalo-bot/node_modules/sharp");
  const webp = await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 240, g: 30, b: 60, alpha: 1 } } }).webp({ lossless: true }).toBuffer();
  const { normalizeArchiveLogo } = await import("../../zalo-bot/archives.mjs");
  const png = await normalizeArchiveLogo({ data: webp.toString("base64") });
  expect([...png.slice(0, 4)]).toEqual([137, 80, 78, 71]);
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  expect(info.width).toBe(1000); expect(info.height).toBe(1000);
  const pixel = (500 * 1000 + 500) * info.channels;
  expect([...data.slice(pixel, pixel + 3)]).toEqual([240, 30, 60]);
});
it("one broken archive does not block another board's deliveries", async () => {
  const sent: string[] = [];
  await expect(deliverArchives([
    { id: "broken", groupId: "B1", payload: {}, logoDone: false, codeDone: false },
    { id: "good", groupId: "B2", payload: {}, logoDone: false, codeDone: false },
  ], {}, { send: async (job, kind) => { if (job.id === "broken") throw new Error("bad image"); sent.push(`${job.groupId}:${kind}`); }, persist: () => {}, ack: async () => {} })).rejects.toThrow("bad image");
  expect(sent).toEqual(["B2:logo_zip", "B2:code_zip"]);
});
