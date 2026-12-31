(() => {
  const root = globalThis.InfluencerCapture ||= {};

  const SECRET_PATTERN = /(token|cookie|authorization|password|session|csrf|bearer)/i;
  const ALLOWED_KEYS = new Set([
    "field",
    "value",
    "raw",
    "source",
    "confidence",
    "mediaId",
    "url",
    "labels",
    "order",
    "username",
  ]);
  const SOURCE_CONFIDENCE = Object.freeze({
    response: 1,
    bootstrap: 0.92,
    meta: 0.86,
    dom: 0.84,
    accessibility: 0.82,
    geometry: 0.68,
  });
  const NUMERIC_FIELDS = new Set([
    "followers",
    "following",
    "posts",
    "views",
    "likes",
    "comments",
  ]);
  const PROFILE_FIELDS = ["followers", "following", "posts", "displayName", "bio", "email"];

  function toText(value) {
    return value == null ? "" : String(value);
  }

  function normalizeTerm(value) {
    return toText(value).trim().toLowerCase();
  }

  function hasSecretSemantics(value) {
    return SECRET_PATTERN.test(toText(value));
  }

  function parseCompactCount(text) {
    const input = toText(text).trim();
    if (!input || /[-+]/.test(input)) {
      return null;
    }

    const pattern = /(^|[^\d.,])((?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?|\.\d+)\s*(?:[kmbKMB]|万|亿)?)(?=$|[^\d.,])/g;
    const matches = [];
    let match;
    while ((match = pattern.exec(input)) !== null) {
      matches.push(match[2].replace(/\s+/g, ""));
    }

    if (matches.length !== 1) {
      return null;
    }

    const count = matches[0];
    const suffixMatch = count.match(/([kmbKMB]|万|亿)$/);
    const suffix = suffixMatch ? suffixMatch[1] : "";
    const numericText = suffix ? count.slice(0, -suffix.length) : count;

    if (numericText.includes(",") && !/^\d{1,3}(?:,\d{3})+$/.test(numericText)) {
      return null;
    }

    const numeric = Number(numericText.replace(/,/g, ""));
    if (!Number.isFinite(numeric) || numeric < 0) {
      return null;
    }

    const multipliers = {
      K: 1000,
      M: 1000000,
      B: 1000000000,
      万: 10000,
      亿: 100000000,
    };
    const multiplier = suffix ? multipliers[suffix.toUpperCase()] || multipliers[suffix] : 1;
    const result = Math.round(numeric * multiplier);

    return Number.isSafeInteger(result) ? result : null;
  }

  function normalizeUrl(value) {
    const rawUrl = toText(value).trim();
    if (!rawUrl) {
      return "";
    }

    try {
      const url = new URL(rawUrl);
      url.search = "";
      url.hash = "";
      return url.toString();
    } catch (_error) {
      return rawUrl.split(/[?#]/)[0];
    }
  }

  function sanitizeLabels(labels) {
    if (labels == null) {
      return [];
    }
    if (!Array.isArray(labels)) {
      return null;
    }

    const sanitized = [];
    for (const label of labels) {
      if (hasSecretSemantics(label)) {
        return null;
      }
      sanitized.push(toText(label).slice(0, 120));
      if (sanitized.length === 20) {
        break;
      }
    }
    return sanitized;
  }

  function sanitizeEvidence(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }

    const keys = Object.keys(value);
    for (const key of keys) {
      if (hasSecretSemantics(key) || !ALLOWED_KEYS.has(key)) {
        return null;
      }
    }

    if (hasSecretSemantics(value.raw)) {
      return null;
    }

    const labels = sanitizeLabels(value.labels);
    if (!labels) {
      return null;
    }

    const field = toText(value.field).trim();
    const source = normalizeTerm(value.source);
    if (!field || !Object.hasOwn(SOURCE_CONFIDENCE, source)) {
      return null;
    }

    let sanitizedValue = value.value ?? null;
    if (NUMERIC_FIELDS.has(field)) {
      if (sanitizedValue == null || sanitizedValue === "") {
        sanitizedValue = parseCompactCount(value.raw);
      } else if (typeof sanitizedValue === "string") {
        sanitizedValue = parseCompactCount(sanitizedValue);
      }
      if (!Number.isFinite(sanitizedValue) || sanitizedValue < 0) {
        return null;
      }
    } else if (sanitizedValue != null) {
      sanitizedValue = toText(sanitizedValue);
    }

    if (field === "email") {
      const match = toText(sanitizedValue).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      if (!match) return null;
      // A public bio often joins a prose contact label to the address with a dash.
      // Explicit mailto addresses remain authoritative, including legitimate hyphens.
      sanitizedValue = labels.includes("mailto") ? match[0] : match[0].replace(/^(?:collabs?|collaborations?|business-inquiries|inquiries|contact|email)-+(?=[A-Z0-9])/i, "");
    }

    const confidence = value.confidence ?? SOURCE_CONFIDENCE[source];
    const order = value.order ?? 0;
    if (!Number.isFinite(confidence) || confidence < 0 || !Number.isFinite(order) || order < 0) {
      return null;
    }

    return {
      field,
      value: sanitizedValue,
      raw: toText(value.raw).slice(0, 500),
      source,
      confidence,
      mediaId: toText(value.mediaId).trim(),
      url: normalizeUrl(value.url),
      labels,
      order,
      username: toText(value.username).trim(),
    };
  }

  function evidenceText(item) {
    return normalizeTerm([item.raw, ...item.labels].join(" "));
  }

  function hasFollowerSemantics(item) {
    return /(^|\W)followers?(\W|$)|粉丝|seguidores?/.test(evidenceText(item));
  }

  function hasFollowingOrPostSemantics(item) {
    return /(^|\W)(following|posts?)(\W|$)|关注|帖子/.test(evidenceText(item));
  }

  function hasViewSemantics(item) {
    return /(^|\W)(views?|plays?)(\W|$)|播放|观看|再生/.test(evidenceText(item));
  }

  function hasNonViewSemantics(item) {
    return /(^|\W)(likes?|comments?|date|duration)(\W|$)|\d+\s*(s|sec|seconds?|m|min|minutes?)\b|赞|评论/.test(evidenceText(item));
  }

  function confidenceFor(item, context) {
    let confidence = SOURCE_CONFIDENCE[item.source] || 0;
    if (context && context.username && item.username && normalizeTerm(context.username) === normalizeTerm(item.username)) {
      confidence += 0.04;
    }
    if (context && context.mediaId && item.mediaId && toText(context.mediaId) === item.mediaId) {
      confidence += 0.04;
    }
    return Math.min(1, Number(confidence.toFixed(4)));
  }

  function isMaterialConflict(left, right) {
    if (!Number.isFinite(left) || !Number.isFinite(right)) {
      return false;
    }
    const difference = Math.abs(left - right);
    const threshold = Math.max(1, Math.max(left, right) * 0.05);
    return difference > threshold;
  }

  function emptyResolvedField(field) {
    return {
      field,
      value: null,
      raw: "",
      source: "",
      confidence: 0,
      warning: "",
    };
  }

  function candidateFor(field, item, context) {
    if (!item || item.field !== field) {
      return null;
    }

    if (NUMERIC_FIELDS.has(field) && !Number.isFinite(item.value)) {
      return null;
    }

    let semanticScore = 0;
    if (field === "followers") {
      const follower = hasFollowerSemantics(item);
      if (hasFollowingOrPostSemantics(item) && !follower) {
        return null;
      }
      semanticScore = follower ? 0.2 : 0;
    }

    if (field === "views") {
      const view = hasViewSemantics(item);
      if (hasNonViewSemantics(item) && !view) {
        return null;
      }
      semanticScore = view ? 0.2 : 0;
    }

    const confidence = confidenceFor(item, context);
    return {
      item,
      confidence,
      score: confidence + semanticScore,
    };
  }

  function warningFor(field, candidates) {
    const values = candidates
      .map((candidate) => candidate.item.value)
      .filter((value) => Number.isFinite(value));

    for (let index = 0; index < values.length; index += 1) {
      for (let nextIndex = index + 1; nextIndex < values.length; nextIndex += 1) {
        if (isMaterialConflict(values[index], values[nextIndex])) {
          return `conflict for ${field}: plausible candidates differ materially`;
        }
      }
    }
    return "";
  }

  function resolveField(field, evidence, context = {}) {
    const items = (Array.isArray(evidence) ? evidence : [evidence])
      .map(sanitizeEvidence)
      .filter(Boolean);
    const candidates = items
      .map((item) => candidateFor(field, item, context))
      .filter(Boolean);

    if (candidates.length === 0) {
      return emptyResolvedField(field);
    }

    candidates.sort((left, right) => (
      Number(field === "views" && right.item.labels.includes("visible-card") && right.item.source === "dom") -
      Number(field === "views" && left.item.labels.includes("visible-card") && left.item.source === "dom") ||
      right.score - left.score ||
      left.item.order - right.item.order
    ));

    const best = candidates[0];
    return {
      field,
      value: best.item.value,
      raw: best.item.raw,
      source: best.item.source,
      confidence: best.confidence,
      warning: warningFor(field, candidates),
      mediaId: best.item.mediaId,
      url: best.item.url,
      labels: best.item.labels.slice(),
      order: best.item.order,
      username: best.item.username,
    };
  }

  function resolveProfile(evidence, context = {}) {
    const fields = {};
    const warnings = [];
    for (const field of PROFILE_FIELDS) {
      const resolved = resolveField(field, evidence, context);
      fields[field] = resolved;
      if (resolved.warning) {
        warnings.push(resolved.warning);
      }
    }

    const usernameField = resolveField("username", evidence, context);
    const username = context.username || usernameField.value || null;

    return {
      username,
      displayName: fields.displayName.value,
      bio: fields.bio.value,
      email: fields.email.value,
      followers: fields.followers.value,
      following: fields.following.value,
      posts: fields.posts.value,
      fields,
      warnings,
    };
  }

  function reelKey(item) {
    if (item.mediaId) {
      return `media:${item.mediaId}`;
    }
    if (item.url) {
      return `url:${item.url}`;
    }
    return `order:${item.order}`;
  }

  function resolveReels(evidence, options = {}) {
    const limit = Number.isFinite(options.limit) && options.limit > 0 ? Math.floor(options.limit) : 12;
    const groups = new Map();
    const items = (Array.isArray(evidence) ? evidence : [evidence])
      .map(sanitizeEvidence)
      .filter((item) => item && item.field === "views");

    const aliases = new Map();
    for (const item of items) {
      const keys = [item.mediaId && `media:${item.mediaId}`, item.url && `url:${item.url}`].filter(Boolean);
      const matches = [...new Set(keys.map(key => aliases.get(key)).filter(Boolean))];
      const key = matches[0] || reelKey(item);
      if (!groups.has(key)) groups.set(key, []);
      // DOM shortcodes and public-response numeric IDs can describe the same URL.
      for (const other of matches.slice(1)) {
        groups.get(key).push(...groups.get(other));
        groups.delete(other);
        for (const [alias, group] of aliases) if (group === other) aliases.set(alias, key);
      }
      for (const alias of keys) aliases.set(alias, key);
      groups.get(key).push(item);
    }

    const warnings = [];
    const reels = [];
    for (const groupItems of groups.values()) {
      const orderedItems = groupItems.slice().sort((left, right) => left.order - right.order);
      const first = orderedItems[0];
      const identity = orderedItems.find((item) => item.mediaId) || first;
      const resolved = resolveField("views", groupItems, {
        username: options.username,
        mediaId: identity.mediaId,
      });
      if (resolved.warning) {
        warnings.push(resolved.warning);
      }
      if (!Number.isFinite(resolved.value) || resolved.value < 0) {
        continue;
      }
      reels.push({
        mediaId: identity.mediaId,
        url: identity.url || first.url,
        views: resolved.value,
        raw: resolved.raw,
        source: resolved.source,
        confidence: resolved.confidence,
        order: first.order,
        warning: resolved.warning,
      });
    }

    reels.sort((left, right) => left.order - right.order);
    return {
      reels: reels.slice(0, limit),
      warnings,
    };
  }

  root.instagramResolver = Object.freeze({
    parseCompactCount,
    sanitizeEvidence,
    resolveField,
    resolveProfile,
    resolveReels,
  });
})();
