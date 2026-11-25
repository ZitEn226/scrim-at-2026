import { useEffect, useState } from "react";

/** No old-project fallback: published pages always use their own origin. */
export const PUBLISHED_ORIGIN = "";

export function useSiteOrigin() {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return origin;
}

export function overlayOrigin() {
  return window.location.origin;
}
