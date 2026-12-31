import {
  YOUTUBE_API_BASE,
  YOUTUBE_API_KEY,
  YOUTUBE_API_KEY_STORAGE_KEY,
  isUsableYouTubeApiKey,
} from "./config/youtube.js";
import { createTtlCache } from "./src/background/cache.js";
import { createYouTubeApiService } from "./src/background/youtube-api.js";
import { createVideoCache } from "./src/background/video-cache.js";
import {
  createYouTubeVideoApiService,
} from "./src/background/youtube-video-api.js";
import {
  INSTAGRAM_API_CONFIG_KEY,
  TIKTOK_API_CONFIG_KEY,
  sanitizePlatformConfig,
} from "./config/platforms.js";
import {
  createPlatformVideoApiService,
} from "./src/background/platform-video-api.js";
import { createCrmDiscovery, isCrmOrigin } from "./src/background/crm-discovery.js";

const crmDiscovery = createCrmDiscovery(chrome);
chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
  if(message?.type !== 'crmDiscovery') return false;
  if(!isCrmOrigin(sender.url || '') || sender.tab?.id == null) {
    sendResponse({ok:false,error:'仅允许本机 CRM 发起内容巡检。'});
    return false;
  }
  if(message.action==='hello') {
    sendResponse({ok:true,version:chrome.runtime.getManifest().version});
    return false;
  }
  if(!['scan','analyze'].includes(message.action)) return false;
  crmDiscovery[message.action](message.job,progress=>{
    chrome.tabs.sendMessage(sender.tab.id,{type:'crmDiscoveryProgress',id:message.id,progress}).catch(()=>{});
  }).then(result=>sendResponse({ok:true,...result}),error=>sendResponse({ok:false,error:error.message || '浏览器巡检失败，请检查 Instagram 页面。'}));
  return true;
});

const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = createTtlCache({ ttlMs: CACHE_TTL_MS });
const videoCache = createVideoCache({ storage: chrome.storage.local });
const instagramVideoCache = createVideoCache({
  storage: chrome.storage.local,
  prefix: "instagram_reel_",
});
const tiktokVideoCache = createVideoCache({
  storage: chrome.storage.local,
  prefix: "tiktok_video_",
});

async function configuredApiKey(override = "") {
  if (isUsableYouTubeApiKey(override)) return String(override).trim();

  const stored = await chrome.storage.local.get(YOUTUBE_API_KEY_STORAGE_KEY);
  const storedKey = stored[YOUTUBE_API_KEY_STORAGE_KEY];
  if (isUsableYouTubeApiKey(storedKey)) return String(storedKey).trim();

  return isUsableYouTubeApiKey(YOUTUBE_API_KEY)
    ? String(YOUTUBE_API_KEY).trim()
    : "";
}

function apiError(code, message, detail = "") {
  return { ok: false, code, message, detail };
}

const youtubeApi = createYouTubeApiService({
  fetchImpl: fetch,
  baseUrl: YOUTUBE_API_BASE,
  getApiKey: configuredApiKey,
  cache,
});
const youtubeVideoApi = createYouTubeVideoApiService({
  fetchImpl: fetch,
  baseUrl: YOUTUBE_API_BASE,
  getApiKey: configuredApiKey,
  videoCache,
});
const platformVideoApi = createPlatformVideoApiService({
  fetchImpl: fetch,
  instagramCache: instagramVideoCache,
  tiktokCache: tiktokVideoCache,
  async getCredentials(platform) {
    const key = platform === "IG"
      ? INSTAGRAM_API_CONFIG_KEY
      : TIKTOK_API_CONFIG_KEY;
    const stored = await chrome.storage.local.get(key);
    return sanitizePlatformConfig(platform, stored[key] || {});
  },
});

function deliver(promise, sendResponse) {
  Promise.resolve(promise).then(
    sendResponse,
    (error) => sendResponse(apiError(
      "BACKGROUND_ERROR",
      "YouTube API 后台处理失败，已改用页面数据。",
      error?.message || "",
    )),
  );
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "youtubeApi.getChannel") {
    deliver(youtubeApi.fetchChannel(message), sendResponse);
    return true;
  }

  if (message?.type === "youtubeApi.getChannelAnalysis") {
    deliver(youtubeApi.fetchChannelAnalysis(message), sendResponse);
    return true;
  }

  if (message?.type === "youtubeApi.testKey") {
    deliver(youtubeApi.fetchChannel({
      handle: "@YouTube",
      apiKey: message.apiKey,
      bypassCache: true,
    }), sendResponse);
    return true;
  }

  if (message?.type === "youtubeApi.clearCache") {
    deliver(youtubeApi.clearCache(), sendResponse);
    return true;
  }

  if (message?.type === "youtubeApi.status") {
    deliver(
      configuredApiKey().then((key) => ({
        ...youtubeApi.cacheStatus(),
        configured: isUsableYouTubeApiKey(key),
      })),
      sendResponse,
    );
    return true;
  }

  if (message?.type === "youtubeApi.openOptions") {
    deliver(
      chrome.runtime.openOptionsPage()
        .then(() => ({ ok: true }))
        .catch((error) => apiError(
          "OPTIONS_OPEN_FAILED",
          "无法打开插件设置页。",
          error?.message || "",
        )),
      sendResponse,
    );
    return true;
  }

  if (message?.type === "youtubeVideoApi.queryBatch") {
    deliver(youtubeVideoApi.queryBatch(message), sendResponse);
    return true;
  }

  if (message?.type === "youtubeVideoApi.clearCache") {
    deliver(youtubeVideoApi.clearCache(), sendResponse);
    return true;
  }

  if (message?.type === "youtubeVideoApi.cacheStatus") {
    deliver(youtubeVideoApi.cacheStatus(), sendResponse);
    return true;
  }

  if (message?.type === "platformVideoApi.queryBatch") {
    deliver(platformVideoApi.queryBatch(message), sendResponse);
    return true;
  }

  if (message?.type === "platformVideoApi.clearCache") {
    deliver(
      message.platform === "IG"
        ? platformVideoApi.clearInstagramCache()
        : platformVideoApi.clearTikTokCache(),
      sendResponse,
    );
    return true;
  }

  if (message?.type === "platformVideoApi.test") {
    const sampleItems = message.platform === "IG"
      ? [{
        platform: "IG",
        contentType: "reels",
        originalUrl: "https://www.instagram.com/reel/C8kZQvMOwC3/",
        normalizedUrl: "https://www.instagram.com/reel/C8kZQvMOwC3/",
        videoId: "C8kZQvMOwC3",
      }]
      : [{
        platform: "TK",
        contentType: "tiktok",
        originalUrl: "https://www.tiktok.com/@scout2015/video/6718335390845095173",
        normalizedUrl: "https://www.tiktok.com/@scout2015/video/6718335390845095173",
        videoId: "6718335390845095173",
        creatorName: "scout2015",
        creatorUrl: "https://www.tiktok.com/@scout2015",
      }];
    deliver(platformVideoApi.queryBatch({
      platform: message.platform,
      items: sampleItems,
      forceRefresh: true,
      cacheHours: 0,
    }), sendResponse);
    return true;
  }

  return false;
});

chrome.action?.onClicked?.addListener(() => chrome.runtime.openOptionsPage());
