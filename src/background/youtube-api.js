import {
  normalizeYouTubeChannelResource,
  toSafeCount,
  youtubeChannelLookupParams,
} from "../../config/youtube-api.js";

export function parseIsoDurationSeconds(value) {
  const match = String(value || "").match(
    /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/,
  );
  if (!match) return 0;
  return (
    Number(match[1] || 0) * 86400 +
    Number(match[2] || 0) * 3600 +
    Number(match[3] || 0) * 60 +
    Number(match[4] || 0)
  );
}

export function normalizeYouTubeVideoResource(resource) {
  if (!resource?.id) return null;
  const snippet = resource.snippet || {};
  const status = resource.status || {};
  const title = String(snippet.title || "");
  const liveState = String(snippet.liveBroadcastContent || "none");
  if (status.privacyStatus && status.privacyStatus !== "public") return null;
  if (liveState === "live" || liveState === "upcoming") return null;
  if (/^(?:deleted|private) video$/i.test(title)) return null;
  const duration = String(resource.contentDetails?.duration || "");
  return {
    id: String(resource.id),
    title,
    description: String(snippet.description || ""),
    publishedAt: String(snippet.publishedAt || ""),
    viewCount: toSafeCount(resource.statistics?.viewCount),
    likeCount: toSafeCount(resource.statistics?.likeCount),
    commentCount: toSafeCount(resource.statistics?.commentCount),
    tags: Array.isArray(snippet.tags)
      ? snippet.tags.map((tag) => String(tag || "").trim()).filter(Boolean).slice(0, 30)
      : [],
    comments: [],
    duration,
    durationSeconds: parseIsoDurationSeconds(duration),
    privacyStatus: String(status.privacyStatus || "public"),
    liveBroadcastContent: liveState,
  };
}

function normalizeCommentText(value) {
  return String(value || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
}

function normalizeCommentThreads(payload) {
  return (payload?.items || []).map((item) => {
    const snippet = item?.snippet?.topLevelComment?.snippet || {};
    const text = normalizeCommentText(snippet.textDisplay || snippet.textOriginal);
    if (!text) return null;
    return {
      text,
      likeCount: toSafeCount(snippet.likeCount),
      publishedAt: String(snippet.publishedAt || ""),
    };
  }).filter(Boolean).slice(0, 10);
}

function apiError(code, message, detail = "") {
  return {
    ok: false,
    code,
    message,
    detail,
    channel: null,
    videos: [],
  };
}

function classifyApiError(status, payload) {
  const reason = payload?.error?.errors?.[0]?.reason || "";
  const detail = payload?.error?.message || `HTTP ${status}`;
  if (reason === "quotaExceeded" || reason === "dailyLimitExceeded") {
    return apiError(
      "QUOTA_EXCEEDED",
      "YouTube API 配额已用完，已改用页面数据。",
      detail,
    );
  }
  if (
    reason === "keyInvalid" ||
    reason === "accessNotConfigured" ||
    status === 401
  ) {
    return apiError(
      "API_KEY_INVALID",
      "YouTube API Key 无效或尚未启用 Data API v3。",
      detail,
    );
  }
  if (status === 403) {
    return apiError(
      "API_FORBIDDEN",
      "YouTube API 请求被拒绝，请检查 Key 限制和 API 权限。",
      detail,
    );
  }
  return apiError(
    "API_REQUEST_FAILED",
    "YouTube API 请求失败，已改用页面数据。",
    detail,
  );
}

export function createYouTubeApiService({
  fetchImpl = fetch,
  baseUrl,
  getApiKey,
  cache,
} = {}) {
  const apiBase = String(baseUrl || "").replace(/\/?$/, "/");

  async function request(endpoint, params, apiKey) {
    const query = new URLSearchParams({ ...params, key: apiKey });
    let response;
    try {
      response = await fetchImpl(`${apiBase}${endpoint}?${query.toString()}`);
    } catch (error) {
      throw apiError(
        "NETWORK_ERROR",
        "无法连接 YouTube API，已改用页面数据。",
        error?.message || "",
      );
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw classifyApiError(response.status, payload);
    return payload;
  }

  async function resolveKey(override = "") {
    let configured = "";
    try {
      configured = override || await getApiKey?.() || "";
    } catch (error) {
      throw apiError(
        "CONFIG_READ_FAILED",
        "无法读取 YouTube API 配置，已改用页面数据。",
        error?.message || "",
      );
    }
    const key = String(configured).trim();
    if (!key) {
      throw apiError(
        "API_KEY_MISSING",
        "尚未配置 YouTube API Key，当前使用页面数据。",
      );
    }
    return key;
  }

  async function fetchChannelResource(input, apiKey) {
    const lookup = youtubeChannelLookupParams(input);
    if (!lookup) {
      throw apiError(
        "CHANNEL_IDENTIFIER_MISSING",
        "未识别到 YouTube Channel ID、@Handle 或旧版用户名。",
      );
    }
    const payload = await request("channels", {
      part: "snippet,statistics,contentDetails",
      maxResults: "1",
      ...lookup,
    }, apiKey);
    const channel = normalizeYouTubeChannelResource(payload.items?.[0]);
    if (!channel) {
      throw apiError(
        "CHANNEL_NOT_FOUND",
        "YouTube API 未找到当前频道，已改用页面数据。",
      );
    }
    return channel;
  }

  async function fetchChannel(input = {}) {
    try {
      const apiKey = await resolveKey(input.apiKey);
      const channel = await fetchChannelResource(input, apiKey);
      return {
        ok: true,
        channel,
        cached: false,
        apiStatus: "已连接（API 核心数据）",
      };
    } catch (error) {
      return error?.ok === false
        ? error
        : apiError(
          "BACKGROUND_ERROR",
          "YouTube API 后台处理失败，已使用页面数据。",
          error?.message || "",
        );
    }
  }

  async function fetchChannelAnalysis(input = {}) {
    const lookup = youtubeChannelLookupParams(input);
    if (!lookup) {
      return apiError(
        "CHANNEL_IDENTIFIER_MISSING",
        "未识别到 YouTube Channel ID、@Handle 或旧版用户名。",
      );
    }
    let apiKey;
    try {
      apiKey = await resolveKey(input.apiKey);
    } catch (error) {
      return error;
    }

    const includeComments = input.includeComments === true;
    const cacheKey = `analysis:${JSON.stringify(lookup)}:comments=${includeComments}`;
    if (!input.bypassCache) {
      const cached = cache?.get(cacheKey);
      if (cached) return { ...cached, cached: true };
    }

    let channel;
    try {
      channel = await fetchChannelResource(input, apiKey);
    } catch (error) {
      return error?.ok === false
        ? error
        : apiError(
          "API_REQUEST_FAILED",
          "YouTube API 频道请求失败，已改用页面数据。",
          error?.message || "",
        );
    }

    if (!channel.uploadsPlaylistId) {
      return {
        ok: true,
        channel,
        videos: [],
        cached: false,
        partial: true,
        warning: "频道未返回上传列表，最近视频数据不可用。",
        apiStatus: "频道数据可用，最近视频不可用",
      };
    }

    let playlistPayload;
    try {
      playlistPayload = await request("playlistItems", {
        part: "snippet,contentDetails",
        playlistId: channel.uploadsPlaylistId,
        maxResults: "50",
      }, apiKey);
    } catch (error) {
      return {
        ok: true,
        channel,
        videos: [],
        cached: false,
        partial: true,
        warning: `频道数据已获取，但最近视频列表获取失败：${error.message}`,
        apiStatus: "频道数据可用，最近视频请求失败",
      };
    }

    const orderedIds = [...new Set(
      (playlistPayload.items || [])
        .map((item) => String(item.contentDetails?.videoId || ""))
        .filter(Boolean),
    )].slice(0, 50);

    if (!orderedIds.length) {
      const emptyResult = {
        ok: true,
        channel,
        videos: [],
        cached: false,
        partial: false,
        warning: "",
        apiStatus: "已连接（频道暂无公开视频）",
      };
      cache?.set(cacheKey, emptyResult);
      return emptyResult;
    }

    let videosPayload;
    try {
      videosPayload = await request("videos", {
        part: "snippet,statistics,contentDetails,status",
        id: orderedIds.join(","),
        maxResults: "50",
      }, apiKey);
    } catch (error) {
      return {
        ok: true,
        channel,
        videos: [],
        cached: false,
        partial: true,
        warning: `频道数据已获取，但最近视频详情获取失败：${error.message}`,
        apiStatus: "频道数据可用，视频详情请求失败",
      };
    }

    const byId = new Map(
      (videosPayload.items || [])
        .map(normalizeYouTubeVideoResource)
        .filter(Boolean)
        .map((video) => [video.id, video]),
    );
    const videos = orderedIds.map((id) => byId.get(id)).filter(Boolean);
    const warnings = [];
    if (includeComments) {
      const representatives = videos
        .filter((video) => video.commentCount !== 0)
        .slice(0, 3);
      await Promise.all(representatives.map(async (video) => {
        try {
          const payload = await request("commentThreads", {
            part: "snippet",
            videoId: video.id,
            maxResults: "10",
            order: "relevance",
            textFormat: "plainText",
          }, apiKey);
          video.comments = normalizeCommentThreads(payload);
        } catch (error) {
          warnings.push(`${video.title || video.id}：公开评论不可用`);
          video.comments = [];
        }
      }));
    }
    const commentSampleCount = videos.reduce(
      (sum, video) => sum + (Array.isArray(video.comments) ? video.comments.length : 0),
      0,
    );
    const result = {
      ok: true,
      channel,
      videos,
      commentSampleCount,
      cached: false,
      partial: false,
      warning: warnings.length ? `部分公开评论未读取：${warnings.join("；")}` : "",
      apiStatus: "已连接（频道及最近视频）",
    };
    cache?.set(cacheKey, result);
    return result;
  }

  function clearCache() {
    cache?.clear();
    return { ok: true };
  }

  function cacheStatus() {
    return {
      ok: true,
      cacheEntries: cache?.size?.() || 0,
    };
  }

  return Object.freeze({
    fetchChannel,
    fetchChannelAnalysis,
    clearCache,
    cacheStatus,
  });
}
