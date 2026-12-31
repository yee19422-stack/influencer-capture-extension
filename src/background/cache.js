export function createTtlCache({
  ttlMs = 10 * 60 * 1000,
  now = () => Date.now(),
} = {}) {
  const entries = new Map();

  function get(key) {
    const entry = entries.get(key);
    if (!entry) return undefined;
    if (now() - entry.savedAt >= ttlMs) {
      entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  function set(key, value) {
    entries.set(key, { value, savedAt: now() });
    return value;
  }

  function remove(key) {
    return entries.delete(key);
  }

  function clear() {
    entries.clear();
  }

  function size() {
    for (const key of entries.keys()) get(key);
    return entries.size;
  }

  return Object.freeze({
    get,
    set,
    delete: remove,
    clear,
    size,
  });
}
