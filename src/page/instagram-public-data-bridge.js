(() => {
  const SOURCE = "influencer-capture-instagram-bridge";
  const VERSION = 1;
  const MAX_DEPTH = 12;
  const MAX_NODES = 5000;
  const MAX_JSON_BYTES = 2 * 1024 * 1024;
  const MAX_MEDIA = 12;
  const SECRET_PATTERN = /(token|cookie|authorization|password|session|csrf|bearer|viewer|account|auth)/i;
  const PUBLIC_KEY_PATTERN = /edge_followed_by|follower_count|biography|video_view_count|play_count|shortcode|full_name|username/i;
  const FETCH_MARKER = "__influencerCaptureInstagramFetchBridge";
  const XHR_MARKER = "__influencerCaptureInstagramXhrBridge";

  function text(value) {
    return value == null ? "" : String(value).trim();
  }

  function isInstagramHost(location) {
    const host = text(location && location.hostname).toLowerCase();
    return host === "instagram.com" || host.endsWith(".instagram.com");
  }

  function hasSecret(value) {
    return SECRET_PATTERN.test(text(value));
  }

  function compact(value, limit = 500) {
    const result = text(value).replace(/\s+/g, " ").slice(0, limit);
    return hasSecret(result) ? "" : result;
  }

  function pageUrl(value) {
    const raw = text(value);
    try {
      const url = new URL(raw);
      url.search = "";
      url.hash = "";
      return url.toString();
    } catch (_error) {
      return raw.split(/[?#]/)[0];
    }
  }

  function usernameFromUrl(value) {
    try {
      const part = new URL(value).pathname.split("/").filter(Boolean)[0] || "";
      return /^(reel|reels|p|explore|accounts)$/i.test(part) ? "" : part;
    } catch (_error) {
      return "";
    }
  }

  function reelUrl(shortcode, base) {
    const code = compact(shortcode, 120);
    if (!code) {
      return "";
    }
    try {
      return new URL(`/reel/${encodeURIComponent(code)}/`, base || "https://www.instagram.com/").toString();
    } catch (_error) {
      return `https://www.instagram.com/reel/${encodeURIComponent(code)}/`;
    }
  }

  function numberValue(value) {
    if (value == null || text(value) === "") {
      return null;
    }
    const number = typeof value === "number" ? value : Number(text(value).replace(/,/g, ""));
    return Number.isFinite(number) && number >= 0 ? Math.round(number) : null;
  }

  function evidence(field, value, options = {}) {
    const raw = compact(options.raw == null ? value : options.raw);
    if (!raw || hasSecret(field) || hasSecret(value)) {
      return null;
    }
    const numeric = /^(followers|following|posts|views)$/.test(field);
    const normalized = numeric ? numberValue(value) : compact(value);
    if (normalized == null || normalized === "") {
      return null;
    }
    return {
      field,
      value: normalized,
      raw,
      source: options.source === "bootstrap" ? "bootstrap" : "response",
      confidence: options.source === "bootstrap" ? 0.92 : 1,
      mediaId: compact(options.mediaId, 160),
      url: pageUrl(options.url || options.pageUrl || ""),
      labels: [field],
      order: Number.isFinite(options.order) && options.order >= 0 ? Math.floor(options.order) : 0,
      username: compact(options.username, 120),
    };
  }

  function firstNumber(object, keys) {
    for (const key of keys) {
      const value = object && object[key];
      if (value && typeof value === "object" && Object.hasOwn(value, "count")) {
        const count = numberValue(value.count);
        if (count != null) return count;
      }
      const count = numberValue(value);
      if (count != null) return count;
    }
    return null;
  }

  function extractEvidence(payload, options = {}) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return [];
    }
    const source = options.source === "bootstrap" ? "bootstrap" : "response";
    const baseUrl = pageUrl(options.pageUrl || globalThis.location && globalThis.location.href || "");
    const fallbackUsername = compact(options.profileIdentity, 120) || usernameFromUrl(baseUrl);
    const output = [];
    const seen = new Set();
    const queue = [{ value: payload, depth: 0 }];
    let visited = 0;
    let mediaCount = 0;

    function add(item) {
      if (!item) return;
      const key = [item.field, item.value, item.mediaId, item.url].join("\u0001");
      if (!seen.has(key)) {
        seen.add(key);
        output.push(item);
      }
    }

    while (queue.length && visited < MAX_NODES) {
      const current = queue.shift();
      const value = current.value;
      visited += 1;
      if (!value || typeof value !== "object") continue;
      if (!Array.isArray(value)) {
        const username = compact(value.username, 120) || fallbackUsername;
        add(evidence("username", value.username, { source, pageUrl: baseUrl, username }));
        add(evidence("displayName", value.full_name || value.display_name, { source, pageUrl: baseUrl, username }));
        add(evidence("bio", value.biography, { source, pageUrl: baseUrl, username }));
        add(evidence("email", value.business_email || value.public_email || value.email, { source, pageUrl: baseUrl, username }));
        add(evidence("followers", firstNumber(value, ["edge_followed_by", "follower_count"]), { source, pageUrl: baseUrl, username }));
        add(evidence("following", firstNumber(value, ["edge_follow", "following_count"]), { source, pageUrl: baseUrl, username }));
        add(evidence("posts", firstNumber(value, ["edge_owner_to_timeline_media", "media_count", "posts_count"]), { source, pageUrl: baseUrl, username }));

        const mediaId = compact(value.id || value.pk, 160);
        const shortcode = compact(value.shortcode || value.code, 120);
        const views = firstNumber(value, ["video_view_count", "play_count", "view_count"]);
        if (mediaCount < MAX_MEDIA && mediaId && shortcode && views != null) {
          const item = evidence("views", views, {
            source,
            pageUrl: baseUrl,
            username,
            mediaId,
            url: reelUrl(shortcode, baseUrl),
            order: mediaCount,
          });
          const before = output.length;
          add(item);
          if (output.length > before) mediaCount += 1;
        }
      }
      if (current.depth >= MAX_DEPTH) continue;
      for (const key in value) {
        if (!Object.hasOwn(value, key) || hasSecret(key) || visited + queue.length >= MAX_NODES) {
          if (visited + queue.length >= MAX_NODES) break;
          continue;
        }
        const child = value[key];
        if (child && typeof child === "object") {
          queue.push({ value: child, depth: current.depth + 1 });
        }
      }
    }
    return output;
  }

  function parseJsonText(value) {
    const input = typeof value === "string" ? value : "";
    if (!input || input.length > MAX_JSON_BYTES) return null;
    try {
      return JSON.parse(input);
    } catch (_error) {
      return null;
    }
  }

  function createMessage(evidenceItems, currentPageUrl) {
    return {
      source: SOURCE,
      version: VERSION,
      type: "evidence",
      pageUrl: pageUrl(currentPageUrl || globalThis.location && globalThis.location.href || ""),
      evidence: Array.isArray(evidenceItems) ? evidenceItems : [],
    };
  }

  function snapshotContext(context = {}) {
    const capturedPageUrl = pageUrl(context.location && context.location.href);
    return {
      pageUrl: capturedPageUrl,
      profileIdentity: usernameFromUrl(capturedPageUrl),
      postMessage: context.postMessage,
      targetOrigin: text(context.location && context.location.origin),
    };
  }

  function emit(payload, context = {}) {
    const capturedPageUrl = pageUrl(context.pageUrl || context.location && context.location.href);
    const items = extractEvidence(payload, {
      source: context.source,
      pageUrl: capturedPageUrl,
      profileIdentity: context.profileIdentity,
    });
    if (!items.length || typeof context.postMessage !== "function") return;
    context.postMessage(
      createMessage(items, capturedPageUrl),
      context.targetOrigin || context.location && context.location.origin,
    );
  }

  function isRelevantInstagramRequest(value, baseUrl) {
    try {
      const url = new URL(typeof value === "string" ? value : value && value.url, baseUrl || globalThis.location && globalThis.location.href);
      const host = url.hostname.toLowerCase();
      return (host === "instagram.com" || host.endsWith(".instagram.com")) && /\/(?:api\/v\d+\/)?(?:users?\/.*(?:profile|info)|media\/|reels?\/|clips\/)/i.test(url.pathname);
    } catch (_error) {
      return false;
    }
  }

  function installFetchObserver(target, context = {}) {
    if (!target || typeof target.fetch !== "function" || target.fetch[FETCH_MARKER]) return;
    const original = target.fetch;
    function observedFetch(...args) {
      const result = original.apply(this, args);
      const request = args[0];
      if (isRelevantInstagramRequest(request, context.location && context.location.href)) {
        const requestContext = snapshotContext(context);
        Promise.resolve(result).then((response) => observeFetchResponse(response, requestContext)).catch(() => {});
      }
      return result;
    }
    Object.defineProperty(observedFetch, FETCH_MARKER, { value: true });
    target.fetch = observedFetch;
  }

  function observeFetchResponse(response, context) {
    if (!response || typeof response.clone !== "function") return;
    const contentType = text(response.headers && response.headers.get && response.headers.get("content-type"));
    if (!/json/i.test(contentType)) return;
    const clone = response.clone();
    if (!clone || typeof clone.text !== "function") return;
    clone.text().then((body) => {
      const parsed = parseJsonText(body);
      if (parsed) emit(parsed, context);
    }).catch(() => {});
  }

  function installXhrObserver(Xhr, context = {}) {
    if (!Xhr || !Xhr.prototype || Xhr.prototype[XHR_MARKER]) return;
    const originalOpen = Xhr.prototype.open;
    const originalSend = Xhr.prototype.send;
    if (typeof originalOpen !== "function" || typeof originalSend !== "function") return;
    Xhr.prototype.open = function observedOpen(...args) {
      this.__influencerCaptureInstagramUrl = args[1];
      return originalOpen.apply(this, args);
    };
    Xhr.prototype.send = function observedSend(...args) {
      if (isRelevantInstagramRequest(this.__influencerCaptureInstagramUrl, context.location && context.location.href) && typeof this.addEventListener === "function") {
        const requestContext = snapshotContext(context);
        this.addEventListener("loadend", () => observeXhrResponse(this, requestContext), { once: true });
      }
      return originalSend.apply(this, args);
    };
    Object.defineProperty(Xhr.prototype, XHR_MARKER, { value: true });
  }

  function observeXhrResponse(xhr, context) {
    if (!xhr || xhr.status < 200 || xhr.status >= 300) return;
    const responseType = xhr.responseType;
    const response = responseType === "json"
      ? xhr.response
      : (responseType === "" || responseType === "text" ? parseJsonText(xhr.responseText) : null);
    if (response && typeof response === "object") emit(response, context);
  }

  function scanBootstrapScripts(document, options = {}) {
    if (!document || typeof document.querySelectorAll !== "function") return [];
    const result = [];
    const seen = new Set();
    let mediaCount = 0;
    for (const script of Array.from(document.querySelectorAll("script"))) {
      const body = typeof script.textContent === "string" ? script.textContent : "";
      if (!PUBLIC_KEY_PATTERN.test(body)) continue;
      const parsed = parseJsonText(body);
      if (!parsed) continue;
      for (const item of extractEvidence(parsed, { source: "bootstrap", pageUrl: options.pageUrl })) {
        const key = [item.field, item.value, item.mediaId, item.url].join("\u0001");
        if (seen.has(key) || (item.field === "views" && mediaCount >= MAX_MEDIA)) continue;
        seen.add(key);
        result.push(item);
        if (item.field === "views") mediaCount += 1;
      }
    }
    return result;
  }

  function bootstrap(context) {
    const items = scanBootstrapScripts(context.document, { pageUrl: context.location && context.location.href });
    if (items.length && typeof context.postMessage === "function") {
      context.postMessage(createMessage(items, context.location && context.location.href), context.location && context.location.origin);
    }
  }

  const api = Object.freeze({
    createMessage,
    extractEvidence,
    installFetchObserver,
    installXhrObserver,
    isRelevantInstagramRequest,
    parseJsonText,
    scanBootstrapScripts,
  });
  if (globalThis.__INFLUENCER_CAPTURE_TEST_MODE__ === true) {
    const root = globalThis.InfluencerCapture ||= {};
    root.instagramBridge = api;
  }

  if (!isInstagramHost(globalThis.location)) return;
  const context = { document: globalThis.document, location: globalThis.location, postMessage: globalThis.postMessage };
  installFetchObserver(globalThis, context);
  installXhrObserver(globalThis.XMLHttpRequest, context);
  if (globalThis.document && globalThis.document.readyState === "loading") {
    globalThis.document.addEventListener("DOMContentLoaded", () => bootstrap(context), { once: true });
  } else {
    bootstrap(context);
  }
})();
