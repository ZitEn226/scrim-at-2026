// Shared, browser-safe helpers; the VPS supplies Zalo I/O and persistent delivery state.
export function approvedUids(requested, result) {
  return [...new Set(requested)].filter((uid) => result?.[uid] === 0);
}

export function welcomeText(kind, link) {
  const title = kind === "giai"
    ? "✦ ĐĂNG KÝ LOGO TEAM - CODE TÊN - ẢNH TUYỂN THỦ - CHỌN KHUNG GIỜ"
    : "✦ ĐĂNG KÝ LOGO TEAM - TÊN TEAM - ID GAME - CHỌN KHUNG GIỜ & BẢNG";
  return `${title}\n\n\n🔗 : ${link}`;
}

export function mentionWelcome(text, members) {
  let prefix = "";
  const mentions = [];
  for (const member of members) {
    if (mentions.some((m) => m.uid === member.uid)) continue;
    const tag = `@${String(member.name || "bạn").replace(/[\r\n]/g, " ")}`;
    mentions.push({ pos: prefix.length, uid: member.uid, len: tag.length });
    prefix += `${tag} `;
  }
  return { text: `${prefix.trimEnd()}\n\n${text}`, mentions };
}

/** Send each batch once, resuming only the failed step after a restart. */
export async function deliverWelcomes(messages, progress, io) {
  const batches = new Map();
  for (const m of messages) {
    const key = `${m.groupId}|${m.deliveryKey}`;
    if (!batches.has(key)) batches.set(key, []);
    const batch = batches.get(key);
    if (batch && !batch.some((x) => x.uid === m.uid)) batch.push(m);
  }
  for (const batch of batches.values()) {
    const first = batch[0];
    if (!first) continue;
    const keyOf = (m) => `${m.groupId}|${m.deliveryKey}|${m.uid}`;
    const needText = batch.filter((m) => !progress[keyOf(m)]?.text);
    if (needText.length) {
      const tagged = mentionWelcome(first.text, needText);
      await io.sendText(first.groupId, tagged.text, tagged.mentions);
      for (const m of needText) progress[keyOf(m)] = { text: true, video: false };
      io.save();
    }
    const needVideo = batch.filter((m) => !progress[keyOf(m)]?.video);
    if (needVideo.length) {
      await io.sendVideo(first.groupId, first.video);
      for (const m of needVideo) progress[keyOf(m)] = { text: true, video: true };
      io.save();
    }
    for (const m of batch) if (m.entryId) await io.ack(m.entryId);
  }
}