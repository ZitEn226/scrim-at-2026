/**
 * Team login helpers: login names (AT, AT1, AT2…) and optional team passwords.
 * Pure WebCrypto so they run on the server (workerd) and in tests.
 */
import { z } from "zod";

/** Optional team password: 6–64 characters. */
export const teamPasswordSchema = z.string().min(6, "Mật khẩu cần ít nhất 6 ký tự.").max(64, "Mật khẩu tối đa 64 ký tự.");
/** Login name as typed: case and spaces do not matter. */
export const loginNameSchema = z.string().trim().min(1).max(30);

/** Login name stem from a team name: no accents, letters/digits only, upper case ("Đội AT" → "DOIAT"). */
export function loginBase(teamName: string): string {
  const base = teamName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "D").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
  return base || "TEAM";
}
/** Normalises what a member types on the login page so "at 1" finds "AT1". */
export function normalizeLoginName(typed: string): string {
  return typed.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "D").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
/** First free login name: the stem itself, then stem1, stem2, stem3… */
export function nextLoginName(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let i = 1; ; i++) if (!used.has(`${base}${i}`)) return `${base}${i}`;
}

// workerd caps PBKDF2 at 100 000 iterations.
const ITERATIONS = 100_000;
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((h) => parseInt(h, 16)));
async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}
/** Salted PBKDF2 hash stored as "pbkdf2$iterations$salt$hash". */
export async function hashTeamPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${hex(salt)}$${hex(await derive(password, salt, ITERATIONS))}`;
}
export async function verifyTeamPassword(password: string, stored: string | null): Promise<boolean> {
  const [kind, iter, salt, hash] = (stored ?? "").split("$");
  const iterations = Number(iter);
  if (kind !== "pbkdf2" || !salt || !hash || !Number.isInteger(iterations) || iterations < 1 || iterations > ITERATIONS) return false;
  const got = hex(await derive(password, unhex(salt), iterations));
  let diff = got.length ^ hash.length;
  for (let i = 0; i < got.length && i < hash.length; i++) diff |= got.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

/** After this many wrong passwords the team's sign-in pauses for LOCK_MINUTES. */
export const MAX_LOGIN_FAILURES = 5;
export const LOCK_MINUTES = 15;
