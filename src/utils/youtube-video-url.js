(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
  const YOUTUBE_HOSTS = new Set([
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtu.be",
  ]);

  function clean(value) {
    return String(value || "").trim();
  }

  function normalizeYouTubeVideoUrl(videoId, contentType = "long") {
    if (!VIDEO_ID_PATTERN.test(String(videoId || ""))) return "";
    return contentType === "shorts"
      ? `https://www.youtube.com/shorts/${videoId}`
      : `https://www.youtube.com/watch?v=${videoId}`;
  }

  function invalidResult(originalUrl) {
    return {
      originalUrl,
      normalizedUrl: "",
      videoId: "",
      platform: "YT",
      contentType: "unknown",
      contentTypeSource: "unknown",
      isValid: false,
      isDuplicate: false,
      error: "无法识别YouTube视频ID",
    };
  }

  function parseYouTubeVideoId(input) {
    const originalUrl = clean(input);
    if (!originalUrl) return invalidResult(originalUrl);

    let parsed;
    try {
      parsed = new URL(originalUrl);
    } catch {
      return invalidResult(originalUrl);
    }

    const hostname = parsed.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(hostname)) return invalidResult(originalUrl);

    let videoId = "";
    let contentType = "long";
    let contentTypeSource = "inferred";
    if (hostname === "youtu.be" || hostname === "www.youtu.be") {
      videoId = parsed.pathname.split("/").filter(Boolean)[0] || "";
    } else if (parsed.pathname === "/watch") {
      videoId = parsed.searchParams.get("v") || "";
    } else {
      const shortsMatch = parsed.pathname.match(/^\/shorts\/([^/?#]+)/i);
      if (shortsMatch) {
        videoId = shortsMatch[1];
        contentType = "shorts";
        contentTypeSource = "url";
      }
    }

    if (!VIDEO_ID_PATTERN.test(videoId)) return invalidResult(originalUrl);
    return {
      originalUrl,
      normalizedUrl: normalizeYouTubeVideoUrl(videoId, contentType),
      videoId,
      platform: "YT",
      contentType,
      contentTypeSource,
      isValid: true,
      isDuplicate: false,
      error: "",
    };
  }

  function parseYouTubeVideoInput(text, { maxInputs = 500 } = {}) {
    const safeMaximum = Number.isFinite(Number(maxInputs))
      ? Math.min(500, Math.max(1, Math.floor(Number(maxInputs))))
      : 500;
    const tokens = String(text || "")
      .split(/[\s,\t，]+/)
      .map(clean)
      .filter(Boolean);
    const limitExceeded = tokens.length > safeMaximum;
    const selected = tokens.slice(0, safeMaximum);
    const seen = new Set();
    const items = selected.map((token, inputIndex) => {
      const parsed = parseYouTubeVideoId(token);
      const isDuplicate = parsed.isValid && seen.has(parsed.videoId);
      if (parsed.isValid && !isDuplicate) seen.add(parsed.videoId);
      return {
        ...parsed,
        inputIndex,
        isDuplicate,
      };
    });
    const validItems = items.filter((item) => item.isValid);
    return {
      items,
      inputCount: tokens.length,
      validCount: validItems.length,
      invalidCount: items.length - validItems.length,
      uniqueCount: seen.size,
      uniqueVideoIds: [...seen],
      limitExceeded,
      error: limitExceeded
        ? `一次最多输入${safeMaximum}条链接`
        : "",
    };
  }

  IC.youtubeVideoUrl = Object.freeze({
    VIDEO_ID_PATTERN,
    normalizeYouTubeVideoUrl,
    parseYouTubeVideoId,
    parseYouTubeVideoInput,
  });
})();
