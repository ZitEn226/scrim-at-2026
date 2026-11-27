/** Step-resumable ZIP delivery; a confirmed send is persisted before its web acknowledgement. */
export async function deliverArchives(jobs, progress, io) {
  for (const job of jobs) {
    const done = progress[job.id] ||= {};
    for (const kind of ["logo_zip", "code_zip"]) {
      if (kind === "logo_zip" ? job.logoDone : job.codeDone) continue;
      if (!done[kind]) {
        await io.send(job, kind);
        done[kind] = true;
        await io.persist();
      }
      await io.ack(job.id, kind);
    }
  }
}