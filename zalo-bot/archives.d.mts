export interface ArchiveJob { id: string; groupId: string; payload: unknown; logoDone: boolean; codeDone: boolean }
export function deliverArchives(jobs: ArchiveJob[], progress: Record<string, Record<string, boolean>>, io: {
  send(job: ArchiveJob, kind: "logo_zip" | "code_zip"): Promise<unknown>;
  persist(): unknown;
  ack(id: string, kind: "logo_zip" | "code_zip"): Promise<unknown>;
}): Promise<void>;