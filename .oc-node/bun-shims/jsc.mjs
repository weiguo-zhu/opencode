export function heapSize() { return 0; }
export function heapStats() {
  return {
    heapSize: 0, heapCapacity: 0, extraMemorySize: 0,
    objectCount: 0, protectedObjectCount: 0,
    globalObjectCount: 0, protectedGlobalObjectCount: 0,
    objectTypeCounts: {},
  };
}
export function drainMicrotasks() {}
export function setRandomSeed() {}
export function getRandomSeed() { return 0; }
export function serialize(value) {
  try { return JSON.stringify(value); } catch { return "null"; }
}
export function deserialize(value) {
  try { return JSON.parse(value); } catch { return null; }
}
export default { heapSize, heapStats, drainMicrotasks, setRandomSeed, getRandomSeed, serialize, deserialize };
