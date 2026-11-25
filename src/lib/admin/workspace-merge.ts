type Value = null | boolean | number | string | Value[] | { [key: string]: Value | undefined };
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const object = (v: unknown): v is Record<string, Value> => v !== null && typeof v === "object" && !Array.isArray(v);

/** Apply only the fields this machine edited, preserving unrelated remote edits. */
export function mergeWorkspace(base: Value, local: Value, remote: Value): Value {
  if (equal(base, local)) return remote;
  if (Array.isArray(base) && Array.isArray(local) && Array.isArray(remote) && base.length === local.length && local.length === remote.length) {
    return local.map((v, i) => mergeWorkspace(base[i] ?? null, v, remote[i] ?? null));
  }
  if (object(base) && object(local) && object(remote)) {
    const out = { ...remote };
    for (const k of new Set([...Object.keys(base), ...Object.keys(local)])) {
      if (equal(base[k], local[k])) continue;
      if (!(k in local)) delete out[k];
      else out[k] = mergeWorkspace(base[k] ?? null, local[k] ?? null, remote[k] ?? null);
    }
    return out;
  }
  return local;
}