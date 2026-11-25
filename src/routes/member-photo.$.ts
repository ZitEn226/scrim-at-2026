import { createFileRoute } from "@tanstack/react-router";

import { MEMBER_PATH_RE } from "@/lib/live-match/members";

/**
 * Streams a team member photo from the private bucket. Photo names are random and immutable, and
 * the photos are shown on the public broadcast anyway, so they are served without sign-in.
 * Only member photo paths are accepted (never logos or other files).
 */
export const Route = createFileRoute("/member-photo/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat ?? "";
        if (!MEMBER_PATH_RE.test(path)) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from("team-logos").download(path);
        if (error || !data) return new Response("Not found", { status: 404 });
        return new Response(data, {
          headers: {
            "content-type": data.type || "image/png",
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
