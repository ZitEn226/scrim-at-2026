export interface ArchiveJob { id: string; groupId: string; payload: unknown; logoDone: boolean; codeDone: boolean; sheetDone?: boolean; kind?: "giai" | "thuong" }
export function deliverArchives(jobs: ArchiveJob[], progress: Record<string, Record<string, boolean>>, io: {
  send(job: ArchiveJob, kind: "logo_zip" | "code_zip" | "room_sheet"): Promise<unknown>;
  persist(): unknown;
  ack(id: string, kind: "logo_zip" | "code_zip" | "room_sheet"): Promise<unknown>;
}): Promise<void>;
export function normalizeArchiveLogo(logo: { data: string }, frame?: Uint8Array): Promise<Uint8Array>;