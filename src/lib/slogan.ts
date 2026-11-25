/** Custom AT slogan + time slots, used by the running banners on the public pages and the BOOYAH frame. */
export const MARQUEE_TOP = ["MUỐN CÓ TƯƠNG LAI — ĐĂNG KÝ NGAY CUSTOM AT", "KHUNG GIỜ CUSTOM AT: 13H - 15H - 20H - 22H - 23H40"];

/** Running-banner lines with the admin's current time slots. */
export const marqueeWith = (codes: string[]) => [MARQUEE_TOP[0]!, `KHUNG GIỜ CUSTOM AT: ${codes.join(" - ")}`];
