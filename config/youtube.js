export const YOUTUBE_API_KEY = "YOUR_API_KEY";

export const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3/";

export const YOUTUBE_API_KEY_STORAGE_KEY = "influencerCaptureYoutubeApiKey";

export function isUsableYouTubeApiKey(value) {
  const key = String(value || "").trim();
  return Boolean(key && key !== "YOUR_API_KEY" && key.length >= 20);
}
