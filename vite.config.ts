// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

/** Lightning CSS browser version: major << 16. */
const v = (major: number) => major << 16;

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // OBS Browser Source on Windows/macOS embeds an older Chromium (OBS 28–30 ship Chromium 103),
    // so CSS gets plain-RGB fallbacks for the oklch colours used across the live board.
    css: { lightningcss: { targets: { chrome: v(95), edge: v(95), safari: v(15), firefox: v(100) } } },
    build: { cssTarget: ["chrome95", "edge95", "safari15", "firefox100"] },
  },
});
