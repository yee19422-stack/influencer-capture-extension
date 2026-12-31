(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const INSTAGRAM_HOSTS = new Set([
    "instagram.com",
    "www.instagram.com",
  ]);
  const TIKTOK_HOSTS = new Set([
    "tiktok.com",
    "www.tiktok.com",
    "m.tiktok.com",
    "vm.tiktok.com",
    "vt.tiktok.com",
  ]);

  function clean(value) {
    return String(value || "").trim();
  }

  function invalid(originalUrl, error = "无法识别支持的视频链接") {
    return {
      originalUrl,
      normalizedUrl: "",
      platform: "",
      contentType: "unknown",
      contentTypeSource: "unknown",
      videoId: "",
      creatorName: "",
      creatorUrl: "",
      requiresResolution: false,
      isValid: false,
      isDuplicate: false,
      error,
    };
  }

  function parseInstagram(url, originalUrl) {
    if (!INSTAGRAM_HOSTS.has(url.hostname.toLowerCase())) return null;
    const match = url.pathname.match(/^\/reels?\/([^/?#]+)/i);
    if (!match) return invalid(originalUrl, "无法识别Instagram Reels链接");
    const shortcode = clean(match[1]);
    if (!/^[A-Za-z0-9_-]{5,32}$/.test(shortcode)) {
      return invalid(originalUrl, "无法识别Instagram Reels短码");
    }
    return {
      originalUrl,
      normalizedUrl: `https://www.instagram.com/reel/${shortcode}/`,
      platform: "IG",
      contentType: "reels",
      contentTypeSource: "url",
      videoId: shortcode,
      creatorName: "",
      creatorUrl: "",
      requiresResolution: false,
      isValid: true,
      isDuplicate: false,
      error: "",
    };
  }

  function parseTikTok(url, originalUrl) {
    const host = url.hostname.toLowerCase();
    if (!TIKTOK_HOSTS.has(host)) return null;
    const shortHost = host === "vm.tiktok.com" || host === "vt.tiktok.com";
    if (shortHost) {
      const path = url.pathname.replace(/\/+$/, "");
      if (!path || path === "/") {
        return invalid(originalUrl, "无法识别TikTok短链接");
      }
      return {
        originalUrl,
        normalizedUrl: `${url.origin}${path}/`,
        platform: "TK",
        contentType: "tiktok",
        contentTypeSource: "url",
        videoId: "",
        creatorName: "",
        creatorUrl: "",
        requiresResolution: true,
        isValid: true,
        isDuplicate: false,
        error: "",
      };
    }
    const match = url.pathname.match(/^\/(@[^/]+)\/video\/(\d{8,24})/i);
    if (!match) return invalid(originalUrl, "无法识别TikTok视频链接");
    const creator = match[1];
    const videoId = match[2];
    return {
      originalUrl,
      normalizedUrl: `https://www.tiktok.com/${creator}/video/${videoId}`,
      platform: "TK",
      contentType: "tiktok",
      contentTypeSource: "url",
      videoId,
      creatorName: creator.slice(1),
      creatorUrl: `https://www.tiktok.com/${creator}`,
      requiresResolution: false,
      isValid: true,
      isDuplicate: false,
      error: "",
    };
  }

  function parseVideoUrl(input) {
    const originalUrl = clean(input);
    if (!originalUrl) return invalid(originalUrl);

    const youtube = IC.youtubeVideoUrl?.parseYouTubeVideoId?.(originalUrl);
    if (youtube?.isValid) {
      return {
        ...youtube,
        creatorName: "",
        creatorUrl: "",
        requiresResolution: false,
      };
    }

    let url;
    try {
      url = new URL(originalUrl);
    } catch {
      return invalid(originalUrl);
    }
    return parseInstagram(url, originalUrl)
      || parseTikTok(url, originalUrl)
      || invalid(originalUrl);
  }

  function uniqueKey(item) {
    if (!item?.isValid) return "";
    return `${item.platform}:${item.videoId || item.normalizedUrl}`.toLowerCase();
  }

  function parseVideoInput(text, { maxInputs = 500 } = {}) {
    const safeMaximum = Number.isFinite(Number(maxInputs))
      ? Math.min(500, Math.max(1, Math.floor(Number(maxInputs))))
      : 500;
    const tokens = String(text || "")
      .split(/[\s,，;；\t]+/)
      .map(clean)
      .filter(Boolean);
    const limitExceeded = tokens.length > safeMaximum;
    const selected = tokens.slice(0, safeMaximum);
    const seen = new Set();
    const items = selected.map((token, inputIndex) => {
      const parsed = parseVideoUrl(token);
      const key = uniqueKey(parsed);
      const isDuplicate = Boolean(key && seen.has(key));
      if (key && !isDuplicate) seen.add(key);
      return {
        ...parsed,
        inputIndex,
        isDuplicate,
      };
    });
    const validItems = items.filter((item) => item.isValid);
    const uniqueItems = validItems.filter((item) => !item.isDuplicate);
    return {
      items,
      uniqueItems,
      inputCount: tokens.length,
      validCount: validItems.length,
      invalidCount: items.length - validItems.length,
      duplicateCount: validItems.length - uniqueItems.length,
      uniqueCount: uniqueItems.length,
      limitExceeded,
      error: limitExceeded ? `一次最多输入${safeMaximum}条链接` : "",
    };
  }

  function contentTypeLabel(contentType) {
    return {
      long: "横版",
      shorts: "Short",
      reels: "Reels",
      tiktok: "TikTok",
    }[contentType] || "未知";
  }

  IC.platformVideoUrl = Object.freeze({
    parseVideoUrl,
    parseVideoInput,
    contentTypeLabel,
  });
})();
