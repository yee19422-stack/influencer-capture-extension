import {
  YOUTUBE_API_KEY_STORAGE_KEY,
  isUsableYouTubeApiKey,
} from "./youtube.js";
import {
  INSTAGRAM_API_CONFIG_KEY,
  TIKTOK_API_CONFIG_KEY,
  sanitizePlatformConfig,
  maskCredential,
} from "./platforms.js";

const storage = globalThis.InfluencerCapture?.storage;
const exportColumns = globalThis.InfluencerCapture?.exportColumns;
const status = document.getElementById("status");
const apiStatus = document.getElementById("api-status");
const videoCacheStatus = document.getElementById("video-cache-status");
const apiInput = document.getElementById("api-key");
const instagramApiStatus = document.getElementById("instagram-api-status");
const tiktokApiStatus = document.getElementById("tiktok-api-status");
const themeStatus = document.getElementById("theme-contrast-status");
const exportColumnsStatus = document.getElementById("export-columns-status");
const columnEditorState = {
  creator: exportColumns.defaultConfig("creator"),
  video: exportColumns.defaultConfig("video"),
};
let exportColumnsSaveQueue = Promise.resolve();
const settingInputs = [...document.querySelectorAll(
  "#theme, #ball-enabled, #hide-fullscreen, #auto-snap, #remember-position, "
  + "#ball-opacity, #capture-youtube-api, #capture-youtube-recent, "
  + "#capture-local-analysis, #capture-youtube-shorts, "
  + "#capture-instagram-reels, #capture-instagram-multi-source, #video-batch-size, #video-concurrency, "
  + "#video-cache-hours, #video-views-per-day, #video-export-format, "
  + "#video-show-details, #debug-enabled, #verbose-logs",
)];

function setStatus(message, error = false) {
  status.textContent = message || "";
  status.classList.toggle("error", error);
}

function setApiStatus(message, error = false) {
  apiStatus.textContent = message || "";
  apiStatus.classList.toggle("error", error);
}

function setVideoCacheStatus(message, error = false) {
  videoCacheStatus.textContent = message || "";
  videoCacheStatus.classList.toggle("error", error);
}

function setExportColumnsStatus(message, error = false) {
  exportColumnsStatus.textContent = message || "";
  exportColumnsStatus.classList.toggle("error", error);
}

function columnCatalog(kind) {
  return kind === "video"
    ? exportColumns.VIDEO_COLUMNS
    : exportColumns.CREATOR_COLUMNS;
}

function renderColumnEditor(kind) {
  const container = document.getElementById(`${kind}-export-columns`);
  if (!container) return;
  const labels = new Map(columnCatalog(kind).map(({ key, label }) => [key, label]));
  container.innerHTML = columnEditorState[kind].map((item, index, items) => {
    const label = labels.get(item.key) || item.key;
    const escapedLabel = String(label).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `
      <div class="export-column-row" data-column-kind="${kind}" data-column-key="${item.key}">
        <label>
          <input type="checkbox" data-column-enabled="${item.key}" ${item.enabled ? "checked" : ""}>
          <span>${escapedLabel}</span>
        </label>
        <div class="export-column-controls">
          <button class="secondary export-column-move" data-column-move="up" type="button" aria-label="上移${escapedLabel}" title="上移" ${index === 0 ? "disabled" : ""}>↑</button>
          <button class="secondary export-column-move" data-column-move="down" type="button" aria-label="下移${escapedLabel}" title="下移" ${index === items.length - 1 ? "disabled" : ""}>↓</button>
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll("[data-column-enabled]").forEach((input) => {
    input.addEventListener("change", () => {
      toggleExportColumn(kind, input.dataset.columnEnabled, input.checked);
    });
  });
  container.querySelectorAll("[data-column-move]").forEach((button) => {
    button.addEventListener("click", () => {
      const row = button.closest("[data-column-key]");
      moveExportColumn(kind, row?.dataset.columnKey, button.dataset.columnMove);
    });
  });
}

function renderColumnEditors() {
  renderColumnEditor("creator");
  renderColumnEditor("video");
}

function exportColumnsSnapshot() {
  return {
    creator: columnEditorState.creator.map((item) => ({ ...item })),
    video: columnEditorState.video.map((item) => ({ ...item })),
  };
}

function saveExportColumns(successMessage) {
  const snapshot = exportColumnsSnapshot();
  const operation = exportColumnsSaveQueue.catch(() => {}).then(async () => {
    const saved = await storage.updateSettings({ exportColumns: snapshot });
    columnEditorState.creator = exportColumns.validateConfig(
      "creator",
      saved.exportColumns.creator,
    );
    columnEditorState.video = exportColumns.validateConfig(
      "video",
      saved.exportColumns.video,
    );
    renderColumnEditors();
    setExportColumnsStatus(successMessage);
    return saved;
  }).catch(async (error) => {
    try {
      const stored = await storage.getSettings();
      columnEditorState.creator = exportColumns.validateConfig(
        "creator",
        stored.exportColumns.creator,
      );
      columnEditorState.video = exportColumns.validateConfig(
        "video",
        stored.exportColumns.video,
      );
      renderColumnEditors();
    } catch {
      // Keep the unsaved state visible when storage itself is unavailable.
    }
    setExportColumnsStatus(
      `保存列设置失败：${error?.message || "未知错误"}`,
      true,
    );
    throw error;
  });
  exportColumnsSaveQueue = operation;
  return operation;
}

function toggleExportColumn(kind, key, enabled) {
  const current = columnEditorState[kind];
  if (!enabled && current.filter((item) => item.enabled).length <= 1) {
    setExportColumnsStatus("每组至少保留一个输出字段。", true);
    renderColumnEditor(kind);
    return;
  }
  columnEditorState[kind] = current.map((item) => (
    item.key === key ? { ...item, enabled } : item
  ));
  renderColumnEditor(kind);
  saveExportColumns("列显示设置已保存。").catch(() => {});
}

function moveExportColumn(kind, key, direction) {
  const current = [...columnEditorState[kind]];
  const index = current.findIndex((item) => item.key === key);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= current.length) return;
  [current[index], current[target]] = [current[target], current[index]];
  columnEditorState[kind] = current;
  renderColumnEditor(kind);
  saveExportColumns("列顺序已保存。").catch(() => {});
}

function setBusy(busy) {
  document.querySelectorAll("button").forEach((button) => {
    button.disabled = busy;
  });
  if (!busy) renderColumnEditors();
}

function customThemeFromInputs() {
  return Object.fromEntries(
    [...document.querySelectorAll("[data-theme-hex]")].map((input) => [
      input.dataset.themeHex,
      input.value,
    ]),
  );
}

function auditAndPreviewTheme() {
  const theme = customThemeFromInputs();
  const audit = globalThis.InfluencerCapture.theme.auditTheme(theme);
  globalThis.InfluencerCapture.theme.applyTheme(
    document.documentElement,
    document.getElementById("theme").value,
    audit.theme,
  );
  themeStatus.textContent = audit.ok
    ? "配色对比度通过，可安全使用。"
    : `请调整后再保存：${audit.issues.join("；")}`;
  themeStatus.classList.toggle("error", !audit.ok);
  document.getElementById("theme-config").value = JSON.stringify(audit.theme, null, 2);
  return audit;
}

function renderCustomTheme(theme) {
  const validated = globalThis.InfluencerCapture.theme.validateCustomTheme(theme);
  for (const [key, value] of Object.entries(validated)) {
    const color = document.querySelector(`[data-theme-color="${key}"]`);
    const hex = document.querySelector(`[data-theme-hex="${key}"]`);
    if (color) color.value = value;
    if (hex) hex.value = value;
  }
  auditAndPreviewTheme();
}

function applyTheme(theme, customTheme) {
  globalThis.InfluencerCapture.theme.applyTheme(
    document.documentElement,
    theme || "system",
    customTheme,
  );
  document.getElementById("custom-theme-settings").hidden = theme !== "custom";
}

function renderSettings(settings) {
  document.getElementById("theme").value = settings.theme;
  renderCustomTheme(settings.customTheme);
  document.getElementById("ball-enabled").checked = settings.floatingBall.enabled;
  document.getElementById("hide-fullscreen").checked = settings.floatingBall.hideInFullscreen;
  document.getElementById("auto-snap").checked = settings.floatingBall.autoSnap;
  document.getElementById("remember-position").checked = settings.floatingBall.rememberPosition;
  const opacity = Math.round(settings.floatingBall.opacity * 100);
  document.getElementById("ball-opacity").value = String(opacity);
  document.getElementById("ball-opacity-value").textContent = `${opacity}%`;
  document.getElementById("capture-youtube-api").checked = settings.capture.youtubeApiChannel;
  document.getElementById("capture-youtube-recent").checked = settings.capture.youtubeRecentVideos;
  document.getElementById("capture-youtube-comments").checked = settings.capture.youtubeComments;
  document.getElementById("capture-local-analysis").checked = settings.capture.youtubeLocalAnalysis;
  document.getElementById("capture-youtube-shorts").checked = settings.capture.youtubeShortsDom;
  document.getElementById("capture-instagram-reels").checked = settings.capture.instagramReels;
  document.getElementById("capture-instagram-multi-source").checked = settings.capture.instagramMultiSource;
  document.getElementById("video-batch-size").value = String(settings.videoAnalysis.batchSize);
  document.getElementById("video-concurrency").value = String(settings.videoAnalysis.concurrency);
  document.getElementById("video-cache-hours").value = String(settings.videoAnalysis.cacheHours);
  document.getElementById("video-views-per-day").checked = settings.videoAnalysis.calculateViewsPerDay;
  document.getElementById("video-export-format").value = settings.videoAnalysis.defaultExportFormat;
  document.getElementById("video-show-details").checked = settings.videoAnalysis.showDetails;
  document.getElementById("video-max-inputs").value = String(settings.videoAnalysis.maxInputs);
  document.getElementById("debug-enabled").checked = settings.advanced.debug;
  document.getElementById("verbose-logs").checked = settings.advanced.verboseLogs;
  columnEditorState.creator = exportColumns.validateConfig(
    "creator",
    settings.exportColumns.creator,
  );
  columnEditorState.video = exportColumns.validateConfig(
    "video",
    settings.exportColumns.video,
  );
  renderColumnEditors();
  applyTheme(settings.theme, settings.customTheme);
}

function settingsPatch() {
  return {
    theme: document.getElementById("theme").value,
    customTheme: customThemeFromInputs(),
    floatingBall: {
      enabled: document.getElementById("ball-enabled").checked,
      hideInFullscreen: document.getElementById("hide-fullscreen").checked,
      autoSnap: document.getElementById("auto-snap").checked,
      rememberPosition: document.getElementById("remember-position").checked,
      opacity: Number(document.getElementById("ball-opacity").value) / 100,
    },
    capture: {
      youtubeApiChannel: document.getElementById("capture-youtube-api").checked,
      youtubeRecentVideos: document.getElementById("capture-youtube-recent").checked,
      youtubeComments: document.getElementById("capture-youtube-comments").checked,
      youtubeLocalAnalysis: document.getElementById("capture-local-analysis").checked,
      youtubeShortsDom: document.getElementById("capture-youtube-shorts").checked,
      instagramReels: document.getElementById("capture-instagram-reels").checked,
      instagramMultiSource: document.getElementById("capture-instagram-multi-source").checked,
    },
    videoAnalysis: {
      batchSize: Number(document.getElementById("video-batch-size").value),
      concurrency: Number(document.getElementById("video-concurrency").value),
      cacheHours: Number(document.getElementById("video-cache-hours").value),
      calculateViewsPerDay: document.getElementById("video-views-per-day").checked,
      defaultExportFormat: document.getElementById("video-export-format").value,
      showDetails: document.getElementById("video-show-details").checked,
      maxInputs: 500,
    },
    exportColumns: {
      creator: columnEditorState.creator,
      video: columnEditorState.video,
    },
    advanced: {
      debug: document.getElementById("debug-enabled").checked,
      verboseLogs: document.getElementById("verbose-logs").checked,
    },
  };
}

async function saveSettings() {
  if (!storage) {
    setStatus("设置模块未加载，请重新打开此页面。", true);
    return;
  }
  const patch = settingsPatch();
  if (patch.theme === "custom") {
    const audit = globalThis.InfluencerCapture.theme.auditTheme(patch.customTheme);
    if (!audit.ok) {
      setStatus(`自定义主题未保存：${audit.issues.join("；")}`, true);
      return;
    }
  }
  const saved = await storage.updateSettings(patch);
  renderSettings(saved);
  setStatus("设置已保存。");
}

async function testKey(key) {
  if (!isUsableYouTubeApiKey(key)) {
    setApiStatus("请输入有效的 YouTube API Key。", true);
    return false;
  }
  setBusy(true);
  setApiStatus("正在测试 API 连接…");
  try {
    const response = await chrome.runtime.sendMessage({
      type: "youtubeApi.testKey",
      apiKey: key,
    });
    if (!response?.ok) {
      setApiStatus(response?.message || "API 测试失败。", true);
      return false;
    }
    setApiStatus(`连接成功：${response.channel?.title || "YouTube"}`);
    return true;
  } catch (error) {
    setApiStatus(`API 测试失败：${error?.message || "未知错误"}`, true);
    return false;
  } finally {
    setBusy(false);
  }
}

async function load() {
  const [settings, stored] = await Promise.all([
    storage.getSettings(),
    chrome.storage.local.get([
      YOUTUBE_API_KEY_STORAGE_KEY,
      INSTAGRAM_API_CONFIG_KEY,
      TIKTOK_API_CONFIG_KEY,
    ]),
  ]);
  renderSettings(settings);
  apiInput.value = stored[YOUTUBE_API_KEY_STORAGE_KEY] || "";
  const instagram = sanitizePlatformConfig("IG", stored[INSTAGRAM_API_CONFIG_KEY]);
  const tiktok = sanitizePlatformConfig("TK", stored[TIKTOK_API_CONFIG_KEY]);
  document.getElementById("instagram-app-id").value = instagram.appId;
  document.getElementById("instagram-access-token").value = instagram.accessToken;
  document.getElementById("tiktok-client-key").value = tiktok.clientKey;
  document.getElementById("tiktok-client-secret").value = tiktok.clientSecret;
  document.getElementById("tiktok-access-token").value = tiktok.accessToken;
  instagramApiStatus.textContent = instagram.accessToken
    ? `已保存 Token：${maskCredential(instagram.accessToken)}`
    : "尚未配置，当前打开的公开Reels页面仍可使用DOM补充。";
  tiktokApiStatus.textContent = tiktok.accessToken
    ? `已保存 Token：${maskCredential(tiktok.accessToken)}`
    : "未配置Token，将使用TikTok官方oEmbed返回公开基础信息。";
  setApiStatus(apiInput.value ? "已读取本机保存的 API Key。" : "尚未保存 API Key。");
  setStatus("设置已载入。");
}

settingInputs.forEach((input) => {
  input.addEventListener("change", () => {
    if (input.id === "ball-opacity") {
      document.getElementById("ball-opacity-value").textContent = `${input.value}%`;
    }
    saveSettings().catch((error) => setStatus(
      `保存设置失败：${error?.message || "未知错误"}`,
      true,
    ));
  });
});

document.querySelectorAll("[data-theme-color]").forEach((input) => {
  input.addEventListener("input", () => {
    const hex = document.querySelector(`[data-theme-hex="${input.dataset.themeColor}"]`);
    if (hex) hex.value = input.value.toUpperCase();
    auditAndPreviewTheme();
  });
  input.addEventListener("change", () => saveSettings().catch((error) => setStatus(
    `保存主题失败：${error?.message || "未知错误"}`,
    true,
  )));
});

document.querySelectorAll("[data-theme-hex]").forEach((input) => {
  input.addEventListener("input", () => {
    const normalized = globalThis.InfluencerCapture.theme.normalizeHex(input.value);
    const color = document.querySelector(`[data-theme-color="${input.dataset.themeHex}"]`);
    if (normalized && color) color.value = normalized;
    auditAndPreviewTheme();
  });
  input.addEventListener("change", () => {
    const normalized = globalThis.InfluencerCapture.theme.normalizeHex(input.value);
    if (!normalized) {
      setStatus("请输入有效的 HEX 颜色，例如 #0C675B。", true);
      return;
    }
    input.value = normalized;
    saveSettings().catch((error) => setStatus(
      `保存主题失败：${error?.message || "未知错误"}`,
      true,
    ));
  });
});

document.getElementById("ball-opacity").addEventListener("input", (event) => {
  document.getElementById("ball-opacity-value").textContent = `${event.target.value}%`;
});

document.getElementById("save-api-key").addEventListener("click", async () => {
  const key = apiInput.value.trim();
  if (!isUsableYouTubeApiKey(key)) {
    setApiStatus("请输入有效的 YouTube API Key。", true);
    return;
  }
  await chrome.storage.local.set({ [YOUTUBE_API_KEY_STORAGE_KEY]: key });
  const ok = await testKey(key);
  if (!ok) setApiStatus("Key 已保存，但测试未通过，请检查 API 权限与 Key 限制。", true);
});

document.getElementById("test-api-key").addEventListener(
  "click",
  () => testKey(apiInput.value.trim()),
);

document.getElementById("clear-api-key").addEventListener("click", async () => {
  await chrome.storage.local.remove(YOUTUBE_API_KEY_STORAGE_KEY);
  apiInput.value = "";
  setApiStatus("已清除本机保存的 API Key。");
});

document.getElementById("clear-cache").addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage({ type: "youtubeApi.clearCache" });
  setApiStatus(response?.ok ? "YouTube API 缓存已清除。" : "清除缓存失败。", !response?.ok);
});

document.getElementById("clear-video-cache").addEventListener("click", async () => {
  setVideoCacheStatus("正在清除视频缓存…");
  try {
    const response = await chrome.runtime.sendMessage({
      type: "youtubeVideoApi.clearCache",
    });
    setVideoCacheStatus(
      response?.ok ? "视频缓存已清除。" : response?.message || "清除视频缓存失败。",
      !response?.ok,
    );
  } catch (error) {
    setVideoCacheStatus(
      `清除视频缓存失败：${error?.message || "未知错误"}`,
      true,
    );
  }
});

async function savePlatformConfig(platform) {
  const key = platform === "IG" ? INSTAGRAM_API_CONFIG_KEY : TIKTOK_API_CONFIG_KEY;
  const value = platform === "IG"
    ? sanitizePlatformConfig("IG", {
      appId: document.getElementById("instagram-app-id").value,
      accessToken: document.getElementById("instagram-access-token").value,
    })
    : sanitizePlatformConfig("TK", {
      clientKey: document.getElementById("tiktok-client-key").value,
      clientSecret: document.getElementById("tiktok-client-secret").value,
      accessToken: document.getElementById("tiktok-access-token").value,
    });
  await chrome.storage.local.set({ [key]: value });
  const target = platform === "IG" ? instagramApiStatus : tiktokApiStatus;
  target.textContent = value.accessToken
    ? `配置已保存，Token：${maskCredential(value.accessToken)}`
    : platform === "IG"
      ? "配置已保存；没有Token时仅使用当前页面DOM。"
      : "配置已保存；没有Token时使用TikTok官方oEmbed。";
  target.classList.remove("error");
  return value;
}

async function testPlatform(platform) {
  await savePlatformConfig(platform);
  const target = platform === "IG" ? instagramApiStatus : tiktokApiStatus;
  target.textContent = "正在测试官方接口…";
  try {
    const response = await chrome.runtime.sendMessage({
      type: "platformVideoApi.test",
      platform,
    });
    const first = response?.rows?.[0];
    const usable = response?.ok && first && first.status !== "failed";
    target.textContent = usable
      ? `连接可用：${first.source || "官方API"}，当前状态${first.status === "partial" ? "为部分可用" : "正常"}。`
      : first?.error || response?.message || "接口测试未通过。";
    target.classList.toggle("error", !usable);
  } catch (error) {
    target.textContent = `接口测试失败：${error?.message || "未知错误"}`;
    target.classList.add("error");
  }
}

async function clearPlatformCache(platform) {
  const target = platform === "IG" ? instagramApiStatus : tiktokApiStatus;
  const response = await chrome.runtime.sendMessage({
    type: "platformVideoApi.clearCache",
    platform,
  });
  target.textContent = response?.ok
    ? `${platform === "IG" ? "Instagram" : "TikTok"}缓存已清除。`
    : response?.message || "清除缓存失败。";
  target.classList.toggle("error", !response?.ok);
}

document.getElementById("save-instagram-api").addEventListener("click", () => savePlatformConfig("IG"));
document.getElementById("test-instagram-api").addEventListener("click", () => testPlatform("IG"));
document.getElementById("clear-instagram-cache").addEventListener("click", () => clearPlatformCache("IG"));
document.getElementById("save-tiktok-api").addEventListener("click", () => savePlatformConfig("TK"));
document.getElementById("test-tiktok-api").addEventListener("click", () => testPlatform("TK"));
document.getElementById("clear-tiktok-cache").addEventListener("click", () => clearPlatformCache("TK"));

document.getElementById("copy-theme").addEventListener("click", async () => {
  const audit = auditAndPreviewTheme();
  await navigator.clipboard.writeText(JSON.stringify(audit.theme, null, 2));
  setStatus("主题配置已复制。");
});

document.getElementById("import-theme").addEventListener("click", async () => {
  try {
    const parsed = JSON.parse(document.getElementById("theme-config").value || "{}");
    renderCustomTheme(parsed);
    const audit = auditAndPreviewTheme();
    if (!audit.ok) {
      setStatus(`导入的主题对比度不足：${audit.issues.join("；")}`, true);
      return;
    }
    document.getElementById("theme").value = "custom";
    document.getElementById("custom-theme-settings").hidden = false;
    await saveSettings();
    setStatus("主题配置已导入并保存。");
  } catch {
    setStatus("主题配置不是有效的 JSON。", true);
  }
});

document.getElementById("reset-theme").addEventListener("click", async () => {
  renderCustomTheme(globalThis.InfluencerCapture.theme.DEFAULT_CUSTOM_THEME);
  await saveSettings();
  setStatus("已恢复默认自定义配色。");
});

document.getElementById("reset-creator-columns").addEventListener("click", async () => {
  columnEditorState.creator = exportColumns.defaultConfig("creator");
  renderColumnEditor("creator");
  await saveExportColumns("红人分析 TSV 已恢复默认列。").catch(() => {});
});

document.getElementById("reset-video-columns").addEventListener("click", async () => {
  columnEditorState.video = exportColumns.defaultConfig("video");
  renderColumnEditor("video");
  await saveExportColumns("视频分析表格已恢复默认列。").catch(() => {});
});

document.getElementById("toggle-key").addEventListener("click", (event) => {
  const show = apiInput.type === "password";
  apiInput.type = show ? "text" : "password";
  event.currentTarget.textContent = show ? "隐藏" : "显示";
});

document.getElementById("reset-settings").addEventListener("click", async () => {
  const defaults = await storage.resetSettings();
  renderSettings(defaults);
  setStatus("已恢复默认设置。");
});

load().catch((error) => setStatus(
  `读取设置失败：${error?.message || "未知错误"}`,
  true,
));
