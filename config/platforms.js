export const INSTAGRAM_API_CONFIG_KEY = "influencerCaptureInstagramApiV1";
export const TIKTOK_API_CONFIG_KEY = "influencerCaptureTikTokApiV1";

export function sanitizePlatformConfig(platform, value = {}) {
  if (platform === "IG") {
    return {
      appId: String(value.appId || "").trim(),
      accessToken: String(value.accessToken || "").trim(),
    };
  }
  if (platform === "TK") {
    return {
      clientKey: String(value.clientKey || "").trim(),
      clientSecret: String(value.clientSecret || "").trim(),
      accessToken: String(value.accessToken || "").trim(),
    };
  }
  return {};
}

export function maskCredential(value = "") {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.length <= 8) return "••••••••";
  return `${text.slice(0, 4)}••••${text.slice(-4)}`;
}
