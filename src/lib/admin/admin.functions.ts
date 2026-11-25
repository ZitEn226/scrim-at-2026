import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const getAdminStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const { isAdmin } = await import("./admin-session.server");
  return { admin: await isAdmin() };
});

export const adminLoginFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ username: z.string().trim().min(1).max(100), password: z.string().min(1).max(200) }))
  .handler(async ({ data }) => {
    const { adminSession, secretMatches } = await import("./admin-session.server");
    const user = process.env["ADMIN_USERNAME"];
    const pass = process.env["ADMIN_PASSWORD"];
    if (!user || !pass) throw new Error("Chưa cấu hình tài khoản admin.");
    const [okUser, okPass] = await Promise.all([secretMatches(data.username, user), secretMatches(data.password, pass)]);
    if (!okUser || !okPass) return { ok: false as const };
    const session = await adminSession();
    await session.update({ admin: true });
    return { ok: true as const };
  });

export const adminLogoutFn = createServerFn({ method: "POST" }).handler(async () => {
  const { adminSession } = await import("./admin-session.server");
  const session = await adminSession();
  await session.clear();
  return { ok: true as const };
});
