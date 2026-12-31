const PLATFORM_DEFAULT_TIMEOUT_MS = 20000;

function nullableInteger(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : null;
}

function clean(value) {
  return String(value || "").trim();
}

function redactedDetail(value = "", credentials = {}) {
  let detail = String(value || "");
  for (const secret of Object.values(credentials || {})) {
    if (secret && String(secret).length >= 6) {
      detail = detail.split(String(secret)).join("[redacted]");
    }
  }
  return detail.replace(/(access_token=)[^&\s]+/gi, "$1[redacted]");
}

function failure(item, code, message, source = "不可用") {
  return {
    platform: item.platform,
    contentType: item.contentType,
    originalUrl: item.originalUrl,
    normalizedUrl: item.normalizedUrl,
    videoId: item.videoId || "",
    title: "",
    creatorName: item.creatorName || "",
    creatorUrl: item.creatorUrl || "",
    publishedAt: "",
    views: null,
    likes: null,
    comments: null,
    shares: null,
    thumbnail: "",
    description: "",
    source,
    status: "failed",
    errorCode: code,
    error: message,
  };
}

function withTimeout(fetchImpl, url, options = {}, timeoutMs = PLATFORM_DEFAULT_TIMEOUT_MS) {
  const Controller = globalThis.AbortController;
  if (typeof Controller !== "function") return fetchImpl(url, options);
  const controller = new Controller();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetchImpl(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}

async function jsonRequest(fetchImpl, url, options, credentials, timeoutMs) {
  try {
    const response = await withTimeout(fetchImpl, url, options, timeoutMs);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        detail: redactedDetail(
          payload?.error?.message || payload?.error?.code || `HTTP ${response.status}`,
          credentials,
        ),
      };
    }
    return { ok: true, payload, response };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      detail: redactedDetail(
        error?.name === "AbortError" ? "请求超时" : error?.message || "网络错误",
        credentials,
      ),
    };
  }
}

function tiktokIdFromOembed(payload = {}, fallback = "") {
  const match = clean(payload.html).match(/data-video-id=["'](\d{8,24})/i);
  return match?.[1] || fallback;
}

function normalizeTikTokOembed(item, payload, fetchedAt) {
  const videoId = tiktokIdFromOembed(payload, item.videoId);
  return {
    platform: "TK",
    contentType: "tiktok",
    originalUrl: item.originalUrl,
    normalizedUrl: videoId && payload.author_url
      ? `${clean(payload.author_url).replace(/\/+$/, "")}/video/${videoId}`
      : item.normalizedUrl,
    videoId,
    title: clean(payload.title),
    creatorName: clean(payload.author_name || item.creatorName),
    creatorUrl: clean(payload.author_url || item.creatorUrl),
    publishedAt: "",
    views: null,
    likes: null,
    comments: null,
    shares: null,
    thumbnail: clean(payload.thumbnail_url),
    description: clean(payload.title),
    source: "TikTok官方oEmbed",
    status: "partial",
    errorCode: "",
    error: "官方oEmbed不提供播放量、点赞量、评论量和分享量；打开该视频页面可补充公开数据。",
    fetchedAt,
  };
}

function normalizeInstagramOembed(item, payload, fetchedAt) {
  return {
    platform: "IG",
    contentType: "reels",
    originalUrl: item.originalUrl,
    normalizedUrl: item.normalizedUrl,
    videoId: item.videoId,
    title: clean(payload.title || payload.caption),
    creatorName: clean(payload.author_name || payload.username),
    creatorUrl: clean(payload.author_url),
    publishedAt: "",
    views: null,
    likes: null,
    comments: null,
    shares: null,
    thumbnail: clean(payload.thumbnail_url),
    description: clean(payload.title || payload.caption),
    source: "Meta官方oEmbed",
    status: "partial",
    errorCode: "",
    error: "Meta官方oEmbed不提供任意未授权Reels的播放量统计；打开该Reels页面可补充公开数据。",
    fetchedAt,
  };
}

function normalizeTikTokDisplay(item, video, fetchedAt) {
  const publishedSeconds = nullableInteger(video.create_time);
  return {
    platform: "TK",
    contentType: "tiktok",
    originalUrl: item.originalUrl,
    normalizedUrl: clean(video.share_url || item.normalizedUrl),
    videoId: clean(video.id || item.videoId),
    title: clean(video.title || video.video_description),
    creatorName: item.creatorName || "",
    creatorUrl: item.creatorUrl || "",
    publishedAt: publishedSeconds
      ? new Date(publishedSeconds * 1000).toISOString()
      : "",
    views: nullableInteger(video.view_count),
    likes: nullableInteger(video.like_count),
    comments: nullableInteger(video.comment_count),
    shares: nullableInteger(video.share_count),
    thumbnail: clean(video.cover_image_url),
    description: clean(video.video_description || video.title),
    source: "TikTok Display API",
    status: "success",
    errorCode: "",
    error: "",
    fetchedAt,
  };
}

export function createPlatformVideoApiService({
  fetchImpl = fetch,
  getCredentials = async () => ({}),
  instagramCache,
  tiktokCache,
  now = () => Date.now(),
  timeoutMs = PLATFORM_DEFAULT_TIMEOUT_MS,
} = {}) {
  async function cacheLookup(cache, items, cacheHours, forceRefresh) {
    if (!cache || forceRefresh) return { hits: [], misses: items };
    const keyed = items.filter((item) => item.videoId);
    const unkeyed = items.filter((item) => !item.videoId);
    const result = await cache.getMany(
      keyed.map((item) => item.videoId),
      cacheHours,
    );
    const itemById = new Map(keyed.map((item) => [item.videoId, item]));
    return {
      hits: result.hits.map((row) => ({
        ...row,
        originalUrl: itemById.get(row.videoId)?.originalUrl || row.originalUrl,
        cached: true,
      })),
      misses: [
        ...result.misses.map((id) => itemById.get(id)).filter(Boolean),
        ...unkeyed,
      ],
    };
  }

  async function saveRows(cache, rows) {
    if (!cache) return;
    await cache.setMany(rows.filter((row) => (
      row.videoId && ["success", "partial"].includes(row.status)
    )));
  }

  async function queryInstagram(items, options) {
    const credentials = await getCredentials("IG");
    const cached = await cacheLookup(
      instagramCache,
      items,
      options.cacheHours,
      options.forceRefresh,
    );
    const rows = [...cached.hits];
    if (!credentials.accessToken) {
      rows.push(...cached.misses.map((item) => failure(
        item,
        "INSTAGRAM_AUTH_REQUIRED",
        "Instagram官方接口需要Access Token；也可以先在浏览器打开该Reels页面，再使用当前页面DOM补充公开数据。",
      )));
      return rows;
    }
    const fetchedAt = new Date(now()).toISOString();
    for (const item of cached.misses) {
      const query = new URLSearchParams({
        url: item.normalizedUrl,
        access_token: credentials.accessToken,
        omitscript: "true",
      });
      const result = await jsonRequest(
        fetchImpl,
        `https://graph.facebook.com/v22.0/instagram_oembed?${query}`,
        {},
        credentials,
        timeoutMs,
      );
      rows.push(result.ok
        ? normalizeInstagramOembed(item, result.payload, fetchedAt)
        : failure(
          item,
          result.status === 401 || result.status === 403
            ? "INSTAGRAM_AUTH_INVALID"
            : "INSTAGRAM_API_FAILED",
          `Meta官方接口查询失败：${result.detail}`,
          "Meta官方API",
        ));
    }
    await saveRows(instagramCache, rows);
    return rows;
  }

  async function queryTikTokDisplay(items, credentials, fetchedAt) {
    const eligible = items.filter((item) => item.videoId);
    if (!credentials.accessToken || !eligible.length) return new Map();
    const fields = [
      "id",
      "title",
      "video_description",
      "create_time",
      "cover_image_url",
      "share_url",
      "view_count",
      "like_count",
      "comment_count",
      "share_count",
    ].join(",");
    const itemById = new Map(eligible.map((item) => [item.videoId, item]));
    const rows = new Map();
    for (let index = 0; index < eligible.length; index += 20) {
      const batch = eligible.slice(index, index + 20);
      const result = await jsonRequest(
        fetchImpl,
        `https://open.tiktokapis.com/v2/video/query/?fields=${encodeURIComponent(fields)}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${credentials.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            filters: { video_ids: batch.map((item) => item.videoId) },
          }),
        },
        credentials,
        timeoutMs,
      );
      if (!result.ok || result.payload?.error?.code !== "ok") continue;
      for (const video of result.payload?.data?.videos || []) {
        const id = String(video.id);
        rows.set(
          id,
          normalizeTikTokDisplay(itemById.get(id) || batch[0], video, fetchedAt),
        );
      }
    }
    return rows;
  }

  async function queryTikTok(items, options) {
    const credentials = await getCredentials("TK");
    const cached = await cacheLookup(
      tiktokCache,
      items,
      options.cacheHours,
      options.forceRefresh,
    );
    const rows = [...cached.hits];
    const fetchedAt = new Date(now()).toISOString();
    const displayRows = await queryTikTokDisplay(
      cached.misses,
      credentials,
      fetchedAt,
    );
    for (const item of cached.misses) {
      if (item.videoId && displayRows.has(item.videoId)) {
        rows.push(displayRows.get(item.videoId));
        continue;
      }
      const queryUrl = new URL("https://www.tiktok.com/oembed");
      queryUrl.searchParams.set("url", item.normalizedUrl || item.originalUrl);
      const result = await jsonRequest(
        fetchImpl,
        queryUrl.toString(),
        {},
        credentials,
        timeoutMs,
      );
      rows.push(result.ok
        ? normalizeTikTokOembed(item, result.payload, fetchedAt)
        : failure(
          item,
          "TIKTOK_UNAVAILABLE",
          `TikTok官方接口未返回可用数据：${result.detail}`,
          "TikTok官方API",
        ));
    }
    await saveRows(tiktokCache, rows);
    return rows;
  }

  async function queryBatch({
    platform,
    items = [],
    cacheHours = 6,
    forceRefresh = false,
  } = {}) {
    const selected = (Array.isArray(items) ? items : [])
      .filter((item) => item?.platform === platform);
    if (!["IG", "TK"].includes(platform)) {
      return { ok: false, code: "UNSUPPORTED_PLATFORM", message: "不支持的平台", rows: [] };
    }
    const options = { cacheHours, forceRefresh };
    const rows = platform === "IG"
      ? await queryInstagram(selected, options)
      : await queryTikTok(selected, options);
    return {
      ok: true,
      rows,
      source: platform === "IG" ? "Meta官方API" : "TikTok官方API",
    };
  }

  return Object.freeze({
    queryBatch,
    clearInstagramCache: () => instagramCache?.clear?.() || { ok: true, removed: 0 },
    clearTikTokCache: () => tiktokCache?.clear?.() || { ok: true, removed: 0 },
  });
}
