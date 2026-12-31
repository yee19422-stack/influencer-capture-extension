const DEFAULT_PREFIX = "youtube_video_";

function uniqueStrings(values) {
  return [...new Set(
    (Array.isArray(values) ? values : [])
      .map((value) => String(value || ""))
      .filter(Boolean),
  )];
}

export function createVideoCache({
  storage,
  now = () => Date.now(),
  prefix = DEFAULT_PREFIX,
} = {}) {
  if (!storage?.get || !storage?.set || !storage?.remove) {
    throw new Error("A chrome.storage.local-compatible storage is required");
  }

  const keyFor = (videoId) => `${prefix}${videoId}`;

  async function getMany(videoIds, cacheHours = 6) {
    const ids = uniqueStrings(videoIds);
    const requestedHours = Number(cacheHours);
    const hours = [0, 1, 6, 24].includes(requestedHours)
      ? requestedHours
      : 6;
    if (hours === 0 || !ids.length) {
      return { hits: [], misses: ids };
    }

    const keys = ids.map(keyFor);
    const stored = await storage.get(keys);
    const hits = [];
    const misses = [];
    const expiredKeys = [];
    const maximumAge = hours * 60 * 60 * 1000;

    for (const videoId of ids) {
      const key = keyFor(videoId);
      const entry = stored?.[key];
      const fetchedAtMs = Date.parse(entry?.fetchedAt || "");
      const fresh = entry?.data
        && Number.isFinite(fetchedAtMs)
        && now() - fetchedAtMs < maximumAge;
      if (fresh) {
        hits.push({
          ...entry.data,
          videoId,
          fetchedAt: entry.fetchedAt,
          cached: true,
        });
      } else {
        misses.push(videoId);
        if (entry) expiredKeys.push(key);
      }
    }

    if (expiredKeys.length) await storage.remove(expiredKeys);
    return { hits, misses };
  }

  async function setMany(videos) {
    const patch = {};
    const savedAt = new Date(now()).toISOString();
    for (const video of Array.isArray(videos) ? videos : []) {
      const videoId = String(video?.videoId || "");
      if (!videoId) continue;
      const fetchedAt = String(video.fetchedAt || savedAt);
      patch[keyFor(videoId)] = {
        data: {
          ...video,
          videoId,
          fetchedAt,
          cached: false,
        },
        fetchedAt,
      };
    }
    if (Object.keys(patch).length) await storage.set(patch);
    return { saved: Object.keys(patch).length };
  }

  async function prefixedKeys() {
    const stored = await storage.get(null);
    return Object.keys(stored || {}).filter((key) => key.startsWith(prefix));
  }

  async function clear() {
    const keys = await prefixedKeys();
    if (keys.length) await storage.remove(keys);
    return { ok: true, removed: keys.length };
  }

  async function status() {
    const keys = await prefixedKeys();
    return { ok: true, entries: keys.length };
  }

  return Object.freeze({
    getMany,
    setMany,
    clear,
    status,
  });
}
