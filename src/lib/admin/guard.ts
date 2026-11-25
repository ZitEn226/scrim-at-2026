import { redirect } from "@tanstack/react-router";
import { getAdminStatusFn } from "./admin.functions";

/** Route beforeLoad: send visitors without an admin session to /login. */
export async function requireAdminRoute({ location }: { location: { href: string } }) {
  const { admin } = await getAdminStatusFn();
  if (!admin) throw redirect({ to: "/login", search: { next: location.href } });
}
