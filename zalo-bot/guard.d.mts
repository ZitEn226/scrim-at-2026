export interface GuardSettings {
  enabled: boolean;
  kickLinks: boolean;
  kickTagAll: boolean;
  massMention: number;
  floodCount: number;
  floodSeconds: number;
  maxLength: number;
  blockKicked: boolean;
  deleteSpam: boolean;
  allowDomains: string[];
  remindBeforeMin: number;
}
export declare const DEFAULT_GUARD: GuardSettings;
export declare function guardSettings(raw: unknown): GuardSettings;
export declare function linkDomains(text: string): string[];
export declare function hasForbiddenLink(text: string, allowDomains?: string[]): boolean;
export declare function isTagAll(text: string, mentions?: { uid: string; type?: number }[]): boolean;
export declare function judge(m: { text?: string; mentions?: { uid: string; type?: number }[]; isAdmin?: boolean; recent?: number[]; now?: number; settings: unknown }): { action: "kick" | "none"; reason: string };
export declare function slotMinutes(slot: string): number | null;
export declare function dueReminder(slot: string, nowMinutes: number, before: number): boolean;
export interface PayInfo {
  enabled: boolean;
  keywords: string[];
  text: string;
  image: string;
  cooldownSec: number;
}
export declare const DEFAULT_PAY_TEXT: string;
export declare const DEFAULT_PAY: PayInfo;
export declare function payInfoSettings(raw: unknown): PayInfo;
export interface PayTdInfo { enabled: boolean; text: string; image: string }
export declare const DEFAULT_PAY_TD_TEXT: string;
export declare function payTdSettings(raw: unknown): PayTdInfo;
export declare function payKindOf(role: string | null | undefined): "td" | "custom";
export declare function wantsPayInfo(text: string, keywords?: string[]): boolean;
