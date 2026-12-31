export function toSafeCount(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

export function normalizeYouTubeChannelResource(resource) {
  if (!resource || typeof resource !== "object" || !resource.id) return null;
  const snippet = resource.snippet || {};
  const statistics = resource.statistics || {};
  const contentDetails = resource.contentDetails || {};
  return {
    channelId: String(resource.id || ""),
    title: String(snippet.title || ""),
    customUrl: String(snippet.customUrl || ""),
    description: String(snippet.description || ""),
    country: String(snippet.country || ""),
    publishedAt: String(snippet.publishedAt || ""),
    subscriberCount: toSafeCount(statistics.subscriberCount),
    hiddenSubscriberCount: Boolean(statistics.hiddenSubscriberCount),
    videoCount: toSafeCount(statistics.videoCount),
    viewCount: toSafeCount(statistics.viewCount),
    uploadsPlaylistId: String(contentDetails.relatedPlaylists?.uploads || ""),
  };
}

export function youtubeChannelLookupParams({ channelId = "", handle = "", username = "" } = {}) {
  const cleanChannelId = String(channelId || "").trim();
  const cleanHandle = String(handle || "").trim().replace(/^@/, "");
  const cleanUsername = String(username || "").trim();
  if (/^UC[A-Za-z0-9_-]{20,}$/.test(cleanChannelId)) {
    return { id: cleanChannelId };
  }
  if (cleanHandle && /^[^/?#\s@]{3,100}$/u.test(cleanHandle)) {
    return { forHandle: `@${cleanHandle}` };
  }
  if (cleanUsername && /^[^/?#\s]{1,100}$/u.test(cleanUsername)) {
    return { forUsername: cleanUsername };
  }
  return null;
}
