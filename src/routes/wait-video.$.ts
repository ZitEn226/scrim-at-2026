import { createFileRoute } from "@tanstack/react-router";

import { WAIT_VIDEO_BUCKET, WAIT_VIDEO_PATH_RE } from "@/lib/live/wait-video";

/**
 * Stable link for an uploaded waiting-screen video: redirects to a fresh signed link of the private
 * file, so the OBS page keeps one unchanging address while the browser streams (and seeks) straight
 * from storage. File names are random and the video is shown on the public broadcast anyway.
 */
export const Route = createFileRoute("/wait-video/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat ?? "";
        if (!WAIT_VIDEO_PATH_RE.test(path)) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from(WAIT_VIDEO_BUCKET).createSignedUrl(path, 60 * 60 * 24 * 7);
        if (error || !data?.signedUrl) return new Response("Not found", { status: 404 });
        return new Response(null, {
          status: 302,
          headers: { location: data.signedUrl, "cache-control": "private, max-age=3600" },
        });
      },
    },
  },
});
