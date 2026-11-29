/** Step-resumable ZIP delivery; a confirmed send is persisted before its web acknowledgement. */
export async function deliverArchives(jobs, progress, io) {
  const failures = [];
  for (const job of jobs) {
    if (job.kind === "thuong") continue;
    try {
    const done = progress[job.id] ||= {};
    const kinds = job.payload?.sheet ? ["logo_zip", "code_zip", "room_sheet"] : ["logo_zip", "code_zip"];
    for (const kind of kinds) {
      if (kind === "logo_zip" ? job.logoDone : kind === "code_zip" ? job.codeDone : job.sheetDone) continue;
      if (!done[kind]) {
        await io.send(job, kind);
        done[kind] = true;
        await io.persist();
      }
      await io.ack(job.id, kind);
    }
    } catch (error) { failures.push(error); }
  }
  if (failures.length) throw failures[0];
}

/** resvg cannot decode WebP image hrefs; sharp decodes the real bytes before PNG export. */
export async function normalizeArchiveLogo(logo, frame) {
  const { default: sharp } = await import("sharp");
  const bytes = Buffer.from(logo.data, "base64");
  const size = frame ? 840 : 1000;
  const png = await sharp(bytes).rotate().resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  if (!frame) return png;
  const mask = Buffer.from('<svg width="840" height="840"><circle cx="420" cy="420" r="420" fill="white"/></svg>');
  const clipped = await sharp(png).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  return sharp({ create: { width: 1000, height: 1000, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: clipped, left: 80, top: 80 }, { input: frame, left: 0, top: 0 }]).png().toBuffer();
}