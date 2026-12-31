const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const MAX_BATCH_SIZE = 50;
const DEFAULT_TIMEOUT_MS = 20000;

function nullableInteger(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0
    ? Math.floor(number)
    : null;
}

function sanitizeDetail(detail, apiKey = "") {
  let safe = String(detail || "");
  if (apiKey) safe = safe.split(apiKey).join("[redacted]");
  return safe.replace(/([?&])key=[^&\s]+/gi, "$1");
}

function apiError(code, message, detail = "", apiKey = "") {
  return {
    ok: false,
    code,
    message,
    detail: sanitizeDetail(detail, apiKey),
    videos: [],
    missingVideoIds: [],
  };
}

function classifyApiError(status, payload, apiKey = "") {
  const reason = String(payload?.error?.errors?.[0]?.reason || "");
  const detail = payload?.error?.message || `HTTP ${status}`;
  if (/quotaExceeded|dailyLimitExceeded/i.test(reason)) {
    return apiError(
      "QUOTA_EXCEEDED",
      "YouTube API 配额已用尽。",
      detail,
      apiKey,
    );
  }
  if (/accessNotConfigured/i.test(reason)) {
    return apiError(
      "API_NOT_ENABLED",
      "尚未启用 YouTube Data API v3。",
      detail,
      apiKey,
    );
  }
  if (/keyInvalid|badRequest/i.test(reason) || status === 401) {
    return apiError(
      "API_KEY_INVALID",
      "YouTube API Key 无效。",
      detail,
      apiKey,
    );
  }
  if (status === 403) {
    return apiError(
      "API_FORBIDDEN",
      "YouTube API 请求被拒绝，请检查 Key 限制和 API 权限。",
      detail,
      apiKey,
    );
  }
  return apiError(
    "API_REQUEST_FAILED",
    "YouTube API 视频查询失败。",
    detail,
    apiKey,
  );
}

function selectThumbnail(thumbnails = {}) {
  for (const key of ["maxres", "standard", "high", "medium", "default"]) {
    if (thumbnails?.[key]?.url) return String(thumbnails[key].url);
  }
  return "";
}

function normalizeVideoResource(resource, fetchedAt) {
  if (!resource?.id) return null;
  const snippet = resource.snippet || {};
  const channelId = String(snippet.channelId || "");
  return {
    videoId: String(resource.id),
    title: String(snippet.title || ""),
    channelTitle: String(snippet.channelTitle || ""),
    channelId,
    channelUrl: channelId
      ? `https://www.youtube.com/channel/${channelId}`
      : "",
    publishedAt: String(snippet.publishedAt || ""),
    viewCount: nullableInteger(resource.statistics?.viewCount),
    likeCount: nullableInteger(resource.statistics?.likeCount),
    commentCount: nullableInteger(resource.statistics?.commentCount),
    duration: String(resource.contentDetails?.duration || ""),
    categoryId: String(snippet.categoryId || ""),
    thumbnailUrl: selectThumbnail(snippet.thumbnails),
    description: String(snippet.description || ""),
    embeddable: typeof resource.status?.embeddable === "boolean"
      ? resource.status.embeddable
      : null,
    privacyStatus: String(resource.status?.privacyStatus || ""),
    apiSource: "YouTube Data API v3",
    fetchedAt,
    cached: false,
  };
}

export function createYouTubeVideoApiService({
  fetchImpl = fetch,
  baseUrl,
  getApiKey,
  videoCache,
  sleep = (delay) => new Promise((resolve) => setTimeout(resolve, delay)),
  now = () => Date.now(),
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxRetries = 2,
} = {}) {
  const apiBase = String(baseUrl || "").replace(/\/?$/, "/");
  const retryLimit = Math.min(
    2,
    Math.max(0, Math.floor(Number(maxRetries) || 0)),
  );
  const cache = videoCache || {
    async getMany(videoIds) {
      return { hits: [], misses: [...videoIds] };
    },
    async setMany() {},
    async clear() {
      return { ok: true, removed: 0 };
    },
    async status() {
      return { ok: true, entries: 0 };
    },
  };

  async function resolveKey() {
    let key = "";
    try {
      key = String(await getApiKey?.() || "").trim();
    } catch (error) {
      throw apiError(
        "CONFIG_READ_FAILED",
        "无法读取 YouTube API 配置。",
        error?.message || "",
      );
    }
    if (!key) {
      throw apiError(
        "API_KEY_MISSING",
        "尚未配置 YouTube API Key。",
      );
    }
    return key;
  }

  async function fetchOnce(url) {
    const Controller = globalThis.AbortController;
    const controller = typeof Controller === "function"
      ? new Controller()
      : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;
    try {
      return await fetchImpl(url, controller ? { signal: controller.signal } : {});
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function requestVideos(videoIds, apiKey) {
    const query = new URLSearchParams({
      part: "snippet,statistics,contentDetails,status",
      id: videoIds.join(","),
      maxResults: "50",
      key: apiKey,
    });
    const url = `${apiBase}videos?${query.toString()}`;

    for (let attempt = 0; attempt <= retryLimit; attempt += 1) {
      try {
        const response = await fetchOnce(url);
        const payload = await response.json().catch(() => ({}));
        if (response.ok) return payload;
        const classified = classifyApiError(response.status, payload, apiKey);
        const retryable = response.status === 429 || response.status >= 500;
        if (!retryable || attempt >= retryLimit) throw classified;
      } catch (error) {
        if (error?.ok === false) throw error;
        const timedOut = error?.name === "AbortError";
        if (attempt >= retryLimit) {
          throw apiError(
            timedOut ? "NETWORK_TIMEOUT" : "NETWORK_ERROR",
            timedOut
              ? "网络请求超时，请稍后重试。"
              : "无法连接 YouTube API。",
            error?.message || "",
            apiKey,
          );
        }
      }
      await sleep(250 * (2 ** attempt));
    }
    throw apiError(
      "API_REQUEST_FAILED",
      "YouTube API 视频查询失败。",
      "",
      apiKey,
    );
  }

  async function queryBatch({
    videoIds = [],
    cacheHours = 6,
    forceRefresh = false,
  } = {}) {
    const ids = [...new Set(
      (Array.isArray(videoIds) ? videoIds : [])
        .map((value) => String(value || ""))
        .filter(Boolean),
    )];
    if (ids.length > MAX_BATCH_SIZE) {
      return apiError(
        "BATCH_LIMIT_EXCEEDED",
        "单批最多查询50个YouTube视频。",
      );
    }
    if (ids.some((id) => !VIDEO_ID_PATTERN.test(id))) {
      return apiError(
        "INVALID_VIDEO_ID",
        "批次中包含无法识别的YouTube视频ID。",
      );
    }
    if (!ids.length) {
      return {
        ok: true,
        videos: [],
        missingVideoIds: [],
        cachedCount: 0,
        fetchedCount: 0,
      };
    }

    try {
      const cachedResult = forceRefresh
        ? { hits: [], misses: ids }
        : await cache.getMany(ids, cacheHours);
      const fetchedAt = new Date(now()).toISOString();
      let fetchedVideos = [];
      if (cachedResult.misses.length) {
        const apiKey = await resolveKey();
        const payload = await requestVideos(cachedResult.misses, apiKey);
        fetchedVideos = (payload.items || [])
          .map((resource) => normalizeVideoResource(resource, fetchedAt))
          .filter(Boolean);
        await cache.setMany(fetchedVideos);
      }

      const byId = new Map(
        [...cachedResult.hits, ...fetchedVideos]
          .map((video) => [video.videoId, video]),
      );
      const missingVideoIds = ids.filter((id) => !byId.has(id));
      return {
        ok: true,
        videos: ids.map((id) => byId.get(id)).filter(Boolean),
        missingVideoIds,
        cachedCount: cachedResult.hits.length,
        fetchedCount: fetchedVideos.length,
      };
    } catch (error) {
      return error?.ok === false
        ? error
        : apiError(
          "API_REQUEST_FAILED",
          "YouTube API 视频查询失败。",
          error?.message || "",
        );
    }
  }

  return Object.freeze({
    queryBatch,
    clearCache: () => cache.clear(),
    cacheStatus: () => cache.status(),
  });
}
