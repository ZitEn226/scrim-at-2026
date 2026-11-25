import { describe, expect, it } from "vitest";

import { TODAY_MAPS, mapName, nextMatchNo, waitSeconds } from "@/lib/live/today-maps";
import { countdownEnd } from "@/lib/live/use-live-feed";
import {
  WAIT_MUSIC_SOLO,
  WAIT_MUSIC_UNDER_VIDEO,
  WAIT_VIDEO_MAX_ITEMS,
  nextWaitVideo,
  parseWaitVideos,
  pastedVideoLinks,
  serializeWaitVideos,
  uploadedVideoPath,
  waitMusicLevel,
  waitVideoExt,
  waitVideoLink,
} from "@/lib/live/wait-video";
import { buildBoardView, emptyEditorState } from "@/lib/live-match/board";
import { LIVE_ROWS, topPlayers } from "@/lib/live-match/standings";
import { WAIT_PAGE_SECONDS, waitPageAt, waitPages } from "@/lib/live/wait-pages";

describe("pre-match team capacity", () => {
  it("keeps all 15 registered teams available before the first match", () => {
    const roster = Array.from({ length: 15 }, (_, i) => `TEAM ${String(i + 1).padStart(2, "0")}`);
    const view = buildBoardView({ ...emptyEditorState(), roster });
    expect(LIVE_ROWS).toBe(15);
    expect(view.teams.slice(0, LIVE_ROWS).map((team) => team.name)).toEqual(roster);
  });
});

describe("waiting screen countdown", () => {
  it("counts 5 minutes before match 1", () => {
    expect(waitSeconds(0)).toBe(300);
  });
  it("counts 3 minutes between matches", () => {
    expect(waitSeconds(1)).toBe(180);
    expect(waitSeconds(3)).toBe(180);
  });
  it("uses the editor's running countdown over the default", () => {
    const now = 1_000_000;
    expect(countdownEnd(now + 90_000, now, 300, now)).toBe(now + 90_000);
  });
  it("falls back to the default once the editor's countdown is long over", () => {
    const now = 1_000_000;
    expect(countdownEnd(now - 120_000, now, 180, now)).toBe(now + 180_000);
  });
});

describe("today's maps", () => {
  it("plays the 4 maps in the agreed order", () => {
    expect(TODAY_MAPS.map(mapName)).toEqual(["ĐẢO QUÂN SỰ", "ĐẢO THIÊN ĐƯỜNG", "ĐẢO SA MẠC", "ĐẢO THẾ KỶ"]);
  });
  it("announces the next match until all 4 are played", () => {
    expect(nextMatchNo(0)).toBe(1);
    expect(nextMatchNo(1)).toBe(2);
    expect(nextMatchNo(4)).toBeNull();
  });
});

describe("waiting screen music under a video", () => {
  it("plays the music at its normal level when the box has no video", () => {
    expect(waitMusicLevel("")).toBe(WAIT_MUSIC_SOLO);
    expect(WAIT_MUSIC_SOLO).toBe(0.85);
  });
  it("drops the music to a quiet bed while a video plays", () => {
    expect(waitMusicLevel("/wait-video/x.mp4")).toBe(WAIT_MUSIC_UNDER_VIDEO);
    expect(waitMusicLevel("https://youtu.be/dQw4w9WgXcQ")).toBe(WAIT_MUSIC_UNDER_VIDEO);
    expect(WAIT_MUSIC_UNDER_VIDEO).toBe(0.2);
  });
});

describe("uploaded waiting videos", () => {
  const path = "fb6fdd4c-549f-4b12-afda-16255c7b19eb/0123456789abcdef0123456789abcdef.mp4";
  it("links an uploaded file and reads its path back", () => {
    expect(uploadedVideoPath(waitVideoLink(path))).toBe(path);
  });
  it("does not treat YouTube or outside links as uploads", () => {
    expect(uploadedVideoPath("https://youtu.be/dQw4w9WgXcQ")).toBeNull();
    expect(uploadedVideoPath("/wait-video/../team-logos/x.png")).toBeNull();
  });
  it("accepts MP4, WEBM, MOV and M4V files only", () => {
    expect(waitVideoExt("Intro.MP4")).toBe("mp4");
    expect(waitVideoExt("clip.mov")).toBe("mov");
    expect(waitVideoExt("photo.png")).toBeNull();
  });
});

describe("waiting screen right-hand box pages", () => {
  it("shows only the team table before match 1 when there are no posters", () => {
    expect(waitPages({ played: 0, topPlayers: 0, posters: 0 })).toEqual([{ kind: "table" }]);
  });
  it("adds the top 5 MVP after a match with data, then each poster", () => {
    expect(waitPages({ played: 1, topPlayers: 5, posters: 2 })).toEqual([
      { kind: "table" },
      { kind: "mvp" },
      { kind: "poster", index: 0 },
      { kind: "poster", index: 1 },
    ]);
  });
  it("skips the MVP page while the match has no player data", () => {
    expect(waitPages({ played: 1, topPlayers: 0, posters: 0 })).toEqual([{ kind: "table" }]);
  });
  it("slides table → MVP → poster and starts over", () => {
    const pages = waitPages({ played: 1, topPlayers: 5, posters: 1 });
    expect(waitPageAt(pages, 0).page).toEqual({ kind: "table" });
    expect(waitPageAt(pages, WAIT_PAGE_SECONDS.table + 1).page).toEqual({ kind: "mvp" });
    expect(waitPageAt(pages, WAIT_PAGE_SECONDS.table + WAIT_PAGE_SECONDS.mvp + 1).page).toEqual({ kind: "poster", index: 0 });
    expect(waitPageAt(pages, WAIT_PAGE_SECONDS.table + WAIT_PAGE_SECONDS.mvp + WAIT_PAGE_SECONDS.poster + 1).page).toEqual({ kind: "table" });
  });
});

describe("match top 5 players", () => {
  it("ranks the whole lobby by kills, damage breaking ties, and keeps 5", () => {
    const players = [
      { name: "A", team: "T1", kills: 3, damage: 900, assists: 1 },
      { name: "B", team: "T2", kills: 7, damage: 1500, assists: 0 },
      { name: "C", team: "T3", kills: 7, damage: 2100, assists: 2 },
      { name: "D", team: "T1", kills: 1, damage: 100, assists: 0 },
      { name: "E", team: "T4", kills: 5, damage: 800, assists: 4 },
      { name: "F", team: "T2", kills: 0, damage: 50, assists: 0 },
    ];
    const top = topPlayers({ matchId: "1", startTime: null, teams: [], players });
    expect(top.map((p) => p.player)).toEqual(["C", "B", "E", "A", "D"]);
  });
});

describe("waiting screen playlist (many uploads and YouTube links)", () => {
  const up = "/wait-video/fb6fdd4c-549f-4b12-afda-16255c7b19eb/0123456789abcdef0123456789abcdef.mp4";
  const yt1 = "https://youtu.be/dQw4w9WgXcQ";
  const yt2 = "https://www.youtube.com/watch?v=9bZkp7q19f0";
  it("keeps uploads and YouTube links together in their order", () => {
    const saved = serializeWaitVideos([{ url: up, name: "Trailer.mp4" }, { url: yt1, name: "" }, { url: yt2, name: "" }]);
    expect(parseWaitVideos(saved)).toEqual([{ url: up, name: "Trailer.mp4" }, { url: yt1, name: "" }, { url: yt2, name: "" }]);
  });
  it("still reads a board saved with one plain link as a list of one", () => {
    expect(parseWaitVideos(yt1)).toEqual([{ url: yt1, name: "" }]);
    expect(parseWaitVideos("")).toEqual([]);
  });
  it("holds at most 20 videos", () => {
    expect(WAIT_VIDEO_MAX_ITEMS).toBe(20);
    const many = Array.from({ length: 25 }, (_, i) => ({ url: `https://example.com/${i}.mp4`, name: "" }));
    expect(parseWaitVideos(serializeWaitVideos(many))).toHaveLength(20);
  });
  it("plays the next video after one ends and starts over after the last", () => {
    const urls = [up, yt1, yt2];
    expect(nextWaitVideo(urls, up)).toBe(yt1);
    expect(nextWaitVideo(urls, yt2)).toBe(up);
  });
  it("adds every link pasted at once and ignores text that is not a link", () => {
    expect(pastedVideoLinks(`${yt1}\n${yt2}  xin chao`)).toEqual([yt1, yt2]);
  });
  it("keeps the music quiet whenever the playlist has a video", () => {
    expect(waitMusicLevel(`${up}\tTrailer.mp4\n${yt1}`)).toBe(WAIT_MUSIC_UNDER_VIDEO);
  });
});
