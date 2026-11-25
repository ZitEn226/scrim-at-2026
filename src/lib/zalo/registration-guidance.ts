import giaiVideo from "@/assets/registration/giai-video.mp4.asset.json";
import thuongVideo from "@/assets/registration/thuong-video.mp4.asset.json";
import giaiThumb from "@/assets/registration/giai-thumb.jpg.asset.json";
import thuongThumb from "@/assets/registration/thuong-thumb.jpg.asset.json";
import { welcomeText } from "../../../zalo-bot/welcome.mjs";

export function registrationGuidance(origin: string, kind: string) {
  const tournament = kind === "giai";
  const link = new URL(tournament ? "/dang-ky-team" : "/dang-ky-logo", origin).href;
  return {
    text: welcomeText(kind, link),
    video: {
      videoUrl: new URL((tournament ? giaiVideo : thuongVideo).url, origin).href,
      thumbnailUrl: new URL((tournament ? giaiThumb : thuongThumb).url, origin).href,
      duration: tournament ? 57700 : 43033,
      width: 1080,
      height: 1920,
      msg: tournament ? "Zian hướng dẫn đăng ký phòng giải" : "Zian hướng dẫn đăng ký logo phòng thường",
    },
  };
}