import { expect, it } from "vitest";
import { deliverArchives } from "../../zalo-bot/archives.mjs";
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
