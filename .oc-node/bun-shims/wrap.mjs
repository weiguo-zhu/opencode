export function createUnsafeCallback() {
  throw new Error("bun:wrap unavailable on node runtime");
}
export default { createUnsafeCallback };
