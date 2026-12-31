(() => {
  const root = globalThis.InfluencerCapture ||= {};
  const resolver = root.instagramResolver || {};
  const parseCompactCount = resolver.parseCompactCount || (() => null);
  const sanitizeEvidence = resolver.sanitizeEvidence || ((item) => item);

  const PROFILE_FIELDS = Object.freeze(["posts", "followers", "following"]);
  const PANEL_IDS = new Set(["influencer-tsv-panel", "influencer-tsv-ball"]);
  const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  const DURATION_PATTERN = /^\s*\d{1,2}:\d{2}(?::\d{2})?\s*$/;
  const MULTIPLIER_PATTERN = /^\s*(?:[x×]\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*[x×])\s*$/i;

  function contextWithDefaults(context = {}) {
    return {
      document: context.document || globalThis.document,
      location: context.location || globalThis.location || { href: "", origin: "", pathname: "" },
      panelRoot: context.panelRoot || null,
    };
  }

  function toText(value) {
    return value == null ? "" : String(value);
  }

  function cleanText(value) {
    return toText(value).replace(/\s+/g, " ").trim();
  }

  function lower(value) {
    return cleanText(value).toLowerCase();
  }

  function getAttribute(element, name) {
    return element && typeof element.getAttribute === "function" ? element.getAttribute(name) : null;
  }

  function hasAttribute(element, name) {
    return element && typeof element.hasAttribute === "function" ? element.hasAttribute(name) : getAttribute(element, name) != null;
  }

  function elementText(element) {
    return cleanText(element && (element.innerText || element.textContent));
  }

  function semanticText(element) {
    return cleanText([
      elementText(element),
      getAttribute(element, "aria-label"),
      getAttribute(element, "title"),
      getAttribute(element, "alt"),
      getAttribute(element, "href"),
    ].filter(Boolean).join(" "));
  }

  function directTexts(element) {
    const values = [
      { text: cleanText(element && element.innerText), source: "dom" },
      { text: cleanText(element && element.textContent), source: "dom" },
      { text: cleanText(getAttribute(element, "aria-label")), source: "accessibility" },
      { text: cleanText(getAttribute(element, "title")), source: "accessibility" },
      { text: cleanText(getAttribute(element, "content")), source: "meta" },
      { text: cleanText(getAttribute(element, "href")), source: "dom" },
    ];
    const seen = new Set();
    return values.filter((item) => {
      if (!item.text || seen.has(item.text)) {
        return false;
      }
      seen.add(item.text);
      return true;
    });
  }

  function allElements(context) {
    const doc = context.document;
    if (!doc || typeof doc.querySelectorAll !== "function") {
      return [];
    }
    return Array.from(doc.querySelectorAll("*")).filter((element) => !isPanelOwned(element, context));
  }

  function rectOf(element) {
    if (!element || typeof element.getBoundingClientRect !== "function") {
      return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
    }
    const rect = element.getBoundingClientRect();
    return {
      top: Number(rect.top) || 0,
      left: Number(rect.left) || 0,
      right: Number(rect.right) || ((Number(rect.left) || 0) + (Number(rect.width) || 0)),
      bottom: Number(rect.bottom) || ((Number(rect.top) || 0) + (Number(rect.height) || 0)),
      width: Number(rect.width) || 0,
      height: Number(rect.height) || 0,
    };
  }

  function isVisible(element) {
    for (let node = element; node; node = node.parentElement) {
      if (node.hidden || hasAttribute(node, "hidden") || getAttribute(node, "aria-hidden") === "true") {
        return false;
      }
      if (typeof globalThis.getComputedStyle === "function") {
        const style = globalThis.getComputedStyle(node);
        if (style && (style.display === "none" || style.visibility === "hidden")) {
          return false;
        }
      }
    }
    const rect = rectOf(element);
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }
    const viewportWidth = Number(globalThis.innerWidth) || 10000;
    const viewportHeight = Number(globalThis.innerHeight) || 10000;
    return rect.bottom >= 0 && rect.right >= 0 && rect.top <= viewportHeight && rect.left <= viewportWidth;
  }

  function isPanelOwned(element, context) {
    for (let node = element; node; node = node.parentElement) {
      if (node === context.panelRoot || PANEL_IDS.has(node.id || "")) {
        return true;
      }
    }
    return false;
  }

  function childrenOf(element) {
    return element && element.children ? Array.from(element.children) : [];
  }

  function descendantsOf(element) {
    const result = [];
    const stack = childrenOf(element);
    while (stack.length) {
      const next = stack.shift();
      result.push(next);
      stack.unshift(...childrenOf(next));
    }
    return result;
  }

  function usernameFromLocation(location) {
    const pathname = toText(location && location.pathname) || (() => {
      try {
        return new URL(toText(location && location.href)).pathname;
      } catch (_error) {
        return "";
      }
    })();
    const first = pathname.split("/").filter(Boolean)[0] || "";
    return /^(reel|reels|p|explore|accounts)$/i.test(first) ? "" : first;
  }

  function pageUrl(context) {
    return normalizeAbsoluteUrl(context.location && context.location.href, context);
  }

  function normalizeAbsoluteUrl(value, context) {
    const raw = cleanText(value);
    if (!raw) {
      return "";
    }
    try {
      return new URL(raw, context.location && context.location.href || "https://www.instagram.com/").toString();
    } catch (_error) {
      return raw;
    }
  }

  function normalizeReelUrl(value, context) {
    const absolute = normalizeAbsoluteUrl(value, context);
    try {
      const url = new URL(absolute);
      const parts = url.pathname.split("/").filter(Boolean);
      const reelIndex = parts.findIndex((part) => part === "reel" || part === "reels");
      if (reelIndex < 0 || !parts[reelIndex + 1]) {
        return "";
      }
      url.pathname = `/reel/${parts[reelIndex + 1]}/`;
      url.search = "";
      url.hash = "";
      return url.toString();
    } catch (_error) {
      return absolute.split(/[?#]/)[0];
    }
  }

  function mediaIdFromUrl(value) {
    try {
      const url = new URL(value, "https://www.instagram.com/");
      const parts = url.pathname.split("/").filter(Boolean);
      const reelIndex = parts.findIndex((part) => part === "reel" || part === "reels");
      return reelIndex >= 0 ? parts[reelIndex + 1] || "" : "";
    } catch (_error) {
      const match = toText(value).match(/\/reels?\/([^/?#]+)/i);
      return match ? match[1] : "";
    }
  }

  function hasLabel(text, field) {
    const input = lower(text);
    if (field === "posts") {
      return /(^|\W)posts?(\W|$)|帖子|貼文/.test(input);
    }
    if (field === "followers") {
      return /(^|\W)followers?(\W|$)|粉丝|粉絲/.test(input);
    }
    if (field === "following") {
      return /(^|\W)following(\W|$)|关注|追蹤中/.test(input);
    }
    return false;
  }

  function hasAllProfileStats(text) {
    return PROFILE_FIELDS.every((field) => hasLabel(text, field));
  }

  function hasAvatarSemantics(element) {
    const nodes = [element, ...descendantsOf(element)];
    return nodes.some((node) => {
      if (node.tagName !== "IMG") {
        return false;
      }
      return /(avatar|profile picture|profile photo|头像|頭像)/i.test(semanticText(node));
    });
  }

  function scoreProfileCandidate(element, context) {
    if (!isVisible(element)) {
      return 0;
    }
    const text = semanticText(element);
    let score = 0;
    if (hasAllProfileStats(text)) {
      score += 8;
    }
    const username = usernameFromLocation(context.location);
    if (username && lower(text).includes(username.toLowerCase())) {
      score += 3;
    }
    if (hasAvatarSemantics(element)) {
      score += 4;
    }
    if (/^(HEADER|SECTION|ASIDE|MAIN)$/i.test(element.tagName || "")) {
      score += 1;
    }
    return score;
  }

  function findProfileRegion(contextInput = {}) {
    const context = contextWithDefaults(contextInput);
    const candidates = allElements(context)
      .map((element) => ({ element, score: scoreProfileCandidate(element, context), rect: rectOf(element) }))
      .filter((candidate) => candidate.score > 0);
    candidates.sort((left, right) => (
      right.score - left.score ||
      depth(right.element) - depth(left.element) ||
      area(left.rect) - area(right.rect)
    ));
    return candidates.length ? candidates[0].element : null;
  }

  function area(rect) {
    return rect.width * rect.height;
  }

  function depth(element) {
    let count = 0;
    for (let node = element; node; node = node.parentElement) {
      count += 1;
    }
    return count;
  }

  function evidence(item, context) {
    return sanitizeEvidence({
      field: item.field,
      value: item.value,
      raw: item.raw,
      source: item.source,
      confidence: item.confidence,
      mediaId: item.mediaId || "",
      url: item.url || pageUrl(context),
      labels: item.labels || [],
      order: item.order || 0,
      username: item.username || usernameFromLocation(context.location),
    });
  }

  function addEvidence(target, item, context) {
    const sanitized = evidence(item, context);
    if (sanitized) {
      target.push(sanitized);
    }
  }

  function extractProfileStatEvidence(text, source, order, context) {
    const result = [];
    const patterns = [
      ["posts", /(?:帖子|貼文)\s*((?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?|\.\d+)\s*(?:[kmbKMB]|万|亿)?)/gi],
      ["followers", /(?:粉丝|粉絲)\s*((?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?|\.\d+)\s*(?:[kmbKMB]|万|亿)?)/gi],
      ["following", /(?:关注|追蹤中)\s*((?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?|\.\d+)\s*(?:[kmbKMB]|万|亿)?)/gi],
      ["posts", /((?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?|\.\d+)\s*(?:[kmbKMB]|万|亿)?)\s*(?:posts?|帖子|貼文)/gi],
      ["followers", /((?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?|\.\d+)\s*(?:[kmbKMB]|万|亿)?)\s*(?:followers?|粉丝|粉絲)/gi],
      ["following", /((?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?|\.\d+)\s*(?:[kmbKMB]|万|亿)?)\s*(?:following|关注|追蹤中)/gi],
    ];
    for (const [field, pattern] of patterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const value = parseCompactCount(match[1]);
        if (Number.isFinite(value)) {
          result.push({
            field,
            value,
            raw: cleanText(match[0]),
            source,
            confidence: source === "accessibility" ? 0.82 : 0.84,
            labels: [field],
            order,
            username: usernameFromLocation(context.location),
          });
        }
      }
    }
    return result;
  }

  function collectProfileEvidence(contextInput = {}) {
    const context = contextWithDefaults(contextInput);
    const region = findProfileRegion(context);
    const target = [];
    const username = usernameFromLocation(context.location);
    if (username) {
      addEvidence(target, {
        field: "username",
        value: username,
        raw: username,
        source: "dom",
        confidence: 0.84,
        labels: ["username"],
        order: 0,
        username,
      }, context);
    }
    if (!region) {
      return target;
    }

    const regionNodes = [region, ...descendantsOf(region)].filter((node) => !isPanelOwned(node, context) && isVisible(node));
    regionNodes.forEach((node, order) => {
      for (const sourceText of directTexts(node)) {
        for (const item of extractProfileStatEvidence(sourceText.text, sourceText.source, order, context)) {
          addEvidence(target, item, context);
        }
      }
    });
    addProfileIdentityEvidence(target, regionNodes, context);
    addEmailEvidence(target, regionNodes, context);
    addMetaProfileEvidence(target, context);
    addGeometryProfileStats(target, regionNodes, region, context);
    return dedupeEvidence(target);
  }

  function addProfileIdentityEvidence(target, nodes, context) {
    const username = lower(usernameFromLocation(context.location));
    const heading = nodes.find((node) => {
      const text = elementText(node);
      return /^H[1-6]$/i.test(node.tagName || "") && text && lower(text) !== username;
    });
    const displayNameNode = heading || nodes.find((node) => {
      const text = elementText(node);
      return childrenOf(node).length === 0 && text && lower(text) !== username && !hasAllProfileStats(text) && !EMAIL_PATTERN.test(text);
    });
    if (displayNameNode) {
      addEvidence(target, {
        field: "displayName",
        value: elementText(displayNameNode),
        raw: elementText(displayNameNode),
        source: "dom",
        confidence: 0.84,
        labels: ["displayName"],
        order: 0,
      }, context);
    }

    const bioNode = nodes.find((node) => {
      const text = elementText(node);
      return text && !hasAllProfileStats(text) && !/^H[1-6]$/i.test(node.tagName || "") && EMAIL_PATTERN.test(text);
    }) || nodes.find((node) => {
      const text = elementText(node);
      return text && !hasAllProfileStats(text) && !/^H[1-6]$/i.test(node.tagName || "") && text.length > 12;
    });
    if (bioNode) {
      const bio = elementText(bioNode);
      addEvidence(target, {
        field: "bio",
        value: bio,
        raw: bio,
        source: "dom",
        confidence: 0.84,
        labels: ["bio"],
        order: 0,
      }, context);
      const email = bio.match(EMAIL_PATTERN);
      if (email) {
        addEvidence(target, {
          field: "email",
          value: email[0],
          raw: email[0],
          source: "dom",
          confidence: 0.84,
          labels: ["email"],
          order: 0,
        }, context);
      }
    }
  }

  function addEmailEvidence(target, nodes, context) {
    nodes.forEach((node, order) => {
      for (const sourceText of directTexts(node)) {
        const email = sourceText.text.match(EMAIL_PATTERN);
        if (email) {
          addEvidence(target, {
            field: "email",
            value: email[0],
            raw: email[0],
            source: sourceText.source,
            confidence: sourceText.source === "meta" ? 0.86 : 0.84,
            labels: /^mailto:/i.test(sourceText.text) ? ["email", "mailto"] : ["email"],
            order,
          }, context);
        }
      }
    });
  }

  function addMetaProfileEvidence(target, context) {
    const doc = context.document;
    if (!doc || typeof doc.querySelectorAll !== "function") {
      return;
    }
    const metas = Array.from(doc.querySelectorAll("meta"));
    metas.forEach((meta, index) => {
      const content = cleanText(getAttribute(meta, "content"));
      if (!content) {
        return;
      }
      for (const item of extractProfileStatEvidence(content, "meta", index, context)) {
        item.confidence = 0.86;
        addEvidence(target, item, context);
      }
      if (content.length > 12 && !hasAllProfileStats(content)) {
        addEvidence(target, {
          field: "bio",
          value: content,
          raw: content,
          source: "meta",
          confidence: 0.86,
          labels: ["bio"],
          order: index,
        }, context);
      }
      const email = content.match(EMAIL_PATTERN);
      if (email) {
        addEvidence(target, {
          field: "email",
          value: email[0],
          raw: email[0],
          source: "meta",
          confidence: 0.86,
          labels: ["email"],
          order: index,
        }, context);
      }
    });
  }

  function addGeometryProfileStats(target, nodes, region, context) {
    const regionRect = rectOf(region);
    const numericNodes = nodes.filter((node) => node !== region && parseCompactCount(elementText(node)) != null);
    const labelNodes = nodes.filter((node) => PROFILE_FIELDS.some((field) => hasLabel(semanticText(node), field)));
    for (const numberNode of numericNodes) {
      const value = parseCompactCount(elementText(numberNode));
      const numberRect = rectOf(numberNode);
      if (!within(numberRect, regionRect)) {
        continue;
      }
      const label = nearestProfileLabel(numberRect, labelNodes);
      if (label) {
        addEvidence(target, {
          field: label.field,
          value,
          raw: `${elementText(numberNode)} ${label.field}`,
          source: "geometry",
          confidence: 0.68,
          labels: [label.field],
          order: nodes.indexOf(numberNode),
        }, context);
      }
    }
  }

  function nearestProfileLabel(numberRect, labelNodes) {
    let best = null;
    for (const node of labelNodes) {
      const text = semanticText(node);
      const field = PROFILE_FIELDS.find((candidate) => hasLabel(text, candidate));
      if (!field || parseCompactCount(elementText(node)) != null) {
        continue;
      }
      const labelRect = rectOf(node);
      const distance = Math.abs(centerX(numberRect) - centerX(labelRect)) + Math.abs(centerY(numberRect) - centerY(labelRect));
      if (distance <= 90 && (!best || distance < best.distance)) {
        best = { field, distance };
      }
    }
    return best;
  }

  function centerX(rect) {
    return rect.left + rect.width / 2;
  }

  function centerY(rect) {
    return rect.top + rect.height / 2;
  }

  function within(inner, outer) {
    return inner.top >= outer.top && inner.left >= outer.left && inner.bottom <= outer.bottom && inner.right <= outer.right;
  }

  function dedupeEvidence(items) {
    const seen = new Set();
    const result = [];
    for (const item of items) {
      const key = [item.field, item.value, item.raw, item.source, item.mediaId, item.url].join("\u0001");
      if (!seen.has(key)) {
        seen.add(key);
        result.push(item);
      }
    }
    return result;
  }

  function isReelHref(value) {
    return /\/reels?\/[^/?#]+/i.test(toText(value));
  }

  function findReelCards(contextInput = {}) {
    const context = contextWithDefaults(contextInput);
    const links = allElements(context)
      .filter((element) => element.tagName === "A" && isReelHref(getAttribute(element, "href")));
    const cards = [];
    links.forEach((link) => {
      const card = structuralCardFor(link, context);
      const url = normalizeReelUrl(getAttribute(link, "href"), context);
      if (!card || !url || cards.some((item) => item.url === url)) {
        return;
      }
      cards.push({
        element: card,
        url,
        mediaId: mediaIdFromUrl(url),
        order: cards.length,
      });
    });
    return cards;
  }

  function structuralCardFor(link, context) {
    for (let node = link; node && !isPanelOwned(node, context); node = node.parentElement) {
      const urls = new Set([node, ...descendantsOf(node)]
        .filter(child => child.tagName === "A" && isReelHref(getAttribute(child, "href")))
        .map(child => normalizeReelUrl(getAttribute(child, "href"), context)));
      if (urls.size > 1) break;
      const rect = rectOf(node);
      const hasContent = descendantsOf(node).some(child => child !== node &&
        (elementText(child) || /^(IMG|VIDEO|SVG)$/i.test(child.tagName)));
      if (node.tagName === "ARTICLE" || node.tagName === "LI" || (hasContent && rect.width >= 120 && rect.height >= 120)) {
        return node;
      }
    }
    return link;
  }

  function collectReelEvidence(contextInput = {}) {
    const context = contextWithDefaults(contextInput);
    const result = [];
    for (const card of findReelCards(context)) {
      const item = viewEvidenceForCard(card, context);
      if (item) {
        addEvidence(result, item, context);
      }
    }
    return dedupeEvidence(result);
  }

  function viewEvidenceForCard(card, context) {
    const nodes = [card.element, ...descendantsOf(card.element)]
      .filter((node) => !isPanelOwned(node, context) && isVisible(node));
    const cardRect = rectOf(card.element);
    const screenCount = renderedCardCount(nodes, cardRect);
    if (screenCount) {
      return {
        field: "views", value: screenCount.value, raw: screenCount.raw,
        source: "dom", confidence: 0.96, mediaId: card.mediaId, url: card.url,
        labels: ["views", "visible-card"], order: card.order,
      };
    }
    for (const node of nodes) {
      // Never parse aggregate ancestor text (including hidden hover counters).
      if (descendantsOf(node).some(child => child !== node && elementText(child))) continue;
      for (const sourceText of directTexts(node)) {
        if (!hasViewSemantics(sourceText.text) || hasOnlyNonViewSemantics(sourceText.text)) {
          continue;
        }
        const value = parseCompactCount(sourceText.text);
        if (Number.isFinite(value)) {
          return {
            field: "views",
            value,
            raw: sourceText.text,
            source: sourceText.source,
            confidence: sourceText.source === "accessibility" ? 0.82 : 0.84,
            mediaId: card.mediaId,
            url: card.url,
            labels: ["views"],
            order: card.order,
          };
        }
      }
    }

    const semanticNodes = nodes.filter((node) => hasViewSemantics(semanticText(node)) && !hasOnlyNonViewSemantics(semanticText(node)));
    const numericNodes = nodes.filter((node) => {
      const text = elementText(node);
      return parseCompactCount(text) != null && !rejectMetricText(text);
    });
    for (const numberNode of numericNodes) {
      const numberRect = rectOf(numberNode);
      if (!inLowerHalf(numberRect, cardRect)) {
        continue;
      }
      const nearView = semanticNodes.some((semanticNode) => {
        const semanticRect = rectOf(semanticNode);
        return inLowerHalf(semanticRect, cardRect) && distance(numberRect, semanticRect) <= 110;
      });
      if (!nearView) {
        continue;
      }
      return {
        field: "views",
        value: parseCompactCount(elementText(numberNode)),
        raw: `${elementText(numberNode)} views`,
        source: "geometry",
        confidence: 0.68,
        mediaId: card.mediaId,
        url: card.url,
        labels: ["views"],
        order: card.order,
      };
    }
    return null;
  }

  function renderedCardCount(nodes, cardRect) {
    const numbers = nodes.filter(node => {
      const text = cleanText(node.innerText);
      const rect = rectOf(node);
      return /^\d[\d,.]*\s*(?:[KMB]|万|亿)?$/i.test(text)
        && !descendantsOf(node).some(child => child !== node && cleanText(child.innerText))
        && inLowerHalf(rect, cardRect) && rect.left < cardRect.left + cardRect.width * 0.55
        && rect.width < cardRect.width * 0.7 && within(rect, cardRect);
    });
    for (const node of numbers) {
      const rect = rectOf(node);
      const nearby = nodes.filter(other => other !== node &&
        rectOf(other).width < cardRect.width * 0.7 &&
        Math.abs(centerY(rectOf(other)) - centerY(rect)) < 25 && distance(rect, rectOf(other)) <= 100);
      if (nearby.some(other => hasOnlyNonViewSemantics(semanticText(other)))) continue;
      // Instagram's native bottom-left counter has a view-count icon. Do not use
      // bare image text or hover likes when the icon cannot corroborate the metric.
      if (!nearby.some(other => hasViewSemantics(semanticText(other)))) continue;
      const raw = cleanText(node.innerText);
      const value = parseCompactCount(raw);
      if (Number.isFinite(value)) return {raw, value};
    }
    return null;
  }

  function hasViewSemantics(text) {
    return /(^|\W)(views?|plays?)(\W|$)|播放|观看|觀看|再生/.test(lower(text));
  }

  function hasOnlyNonViewSemantics(text) {
    const input = lower(text);
    return /(^|\W)(likes?|comments?|date|duration)(\W|$)|赞|讚|评论|評論/.test(input);
  }

  function rejectMetricText(text) {
    const input = cleanText(text);
    return DURATION_PATTERN.test(input) || MULTIPLIER_PATTERN.test(input) || /(^|\W)(likes?|comments?|date|duration)(\W|$)|赞|讚|评论|評論/.test(lower(input));
  }

  function inLowerHalf(inner, outer) {
    return centerY(inner) >= outer.top + outer.height / 2 && within(inner, outer);
  }

  function distance(left, right) {
    return Math.abs(centerX(left) - centerX(right)) + Math.abs(centerY(left) - centerY(right));
  }

  root.instagramEvidence = Object.freeze({
    collectProfileEvidence,
    collectReelEvidence,
    findProfileRegion,
    findReelCards,
  });
})();
