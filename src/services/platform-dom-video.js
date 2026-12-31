(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  function clean(value) {
    return IC.parser?.clean?.(value) || String(value || "").replace(/\s+/g, " ").trim();
  }

  function meta(property) {
    return clean(
      document.querySelector(`meta[property="${property}"]`)?.content
      || document.querySelector(`meta[name="${property}"]`)?.content,
    );
  }

  function nullableCount(text) {
    const value = IC.parser?.parseViewCount?.(text);
    return Number.isFinite(value) ? value : null;
  }

  function explicitMetric(text, labels) {
    const safe = clean(text);
    for (const label of labels) {
      const after = safe.match(new RegExp(
        `([\\d,.]+\\s*(?:K|M|B|万|亿)?)\\s*${label}`,
        "i",
      ));
      if (after) return nullableCount(after[1]);
      const before = safe.match(new RegExp(
        `${label}\\s*[:：]?\\s*([\\d,.]+\\s*(?:K|M|B|万|亿)?)`,
        "i",
      ));
      if (before) return nullableCount(before[1]);
    }
    return null;
  }

  function visiblePageText() {
    return clean(document.querySelector("main")?.innerText || document.body?.innerText || "");
  }

  function matchesCurrent(item) {
    let current;
    try {
      current = IC.platformVideoUrl.parseVideoUrl(location.href);
    } catch {
      return false;
    }
    if (!current?.isValid || current.platform !== item.platform) return false;
    if (current.videoId && item.videoId) return current.videoId === item.videoId;
    return current.normalizedUrl === item.normalizedUrl;
  }

  function publishedAt() {
    return clean(
      document.querySelector("time[datetime]")?.getAttribute("datetime")
      || meta("article:published_time"),
    );
  }

  function instagram(item) {
    const pageText = visiblePageText();
    const description = meta("og:description") || meta("description");
    const title = meta("og:title")
      || clean(document.querySelector("article h1")?.textContent)
      || description;
    const creatorMatch = description.match(/(?:from|来自)\s+@?([A-Za-z0-9._]+)/i)
      || title.match(/^([^•|]+)\s+(?:on Instagram|Instagram)/i);
    const creatorName = clean(creatorMatch?.[1]);
    const views = explicitMetric(pageText, [
      "views?",
      "plays?",
      "次播放",
      "次观看",
      "次觀看",
      "播放",
      "观看",
      "觀看",
    ]);
    const likes = explicitMetric(pageText, ["likes?", "次赞", "赞"]);
    const comments = explicitMetric(pageText, ["comments?", "条评论", "則留言", "评论"]);
    const creatorUrl = creatorName
      ? `https://www.instagram.com/${creatorName.replace(/^@/, "")}/`
      : "";
    return {
      platform: "IG",
      contentType: "reels",
      originalUrl: item.originalUrl,
      normalizedUrl: item.normalizedUrl,
      videoId: item.videoId,
      title,
      creatorName,
      creatorUrl,
      publishedAt: publishedAt(),
      views,
      likes,
      comments,
      shares: null,
      thumbnail: meta("og:image"),
      description,
      source: "当前页面DOM",
      status: views !== null || likes !== null || comments !== null
        ? "partial"
        : "failed",
      errorCode: views === null ? "INSTAGRAM_VIEWS_NOT_VISIBLE" : "",
      error: views === null
        ? "当前Reels页面未公开显示播放量；未使用点赞量代替。"
        : "",
    };
  }

  function tiktok(item) {
    const pageText = visiblePageText();
    const title = clean(
      document.querySelector('[data-e2e="browse-video-desc"]')?.textContent
      || meta("og:title")
      || meta("description"),
    );
    const creatorName = clean(
      document.querySelector('[data-e2e="browser-nickname"]')?.textContent
      || document.querySelector('[data-e2e="browse-username"]')?.textContent
      || item.creatorName,
    ).replace(/^@/, "");
    const selectorCount = (selector) => nullableCount(
      document.querySelector(selector)?.textContent,
    );
    const views = selectorCount('[data-e2e="video-views"]')
      ?? explicitMetric(pageText, ["views?", "plays?", "次播放", "次观看", "播放量"]);
    const likes = selectorCount('[data-e2e="like-count"]')
      ?? explicitMetric(pageText, ["likes?", "次赞", "点赞"]);
    const comments = selectorCount('[data-e2e="comment-count"]')
      ?? explicitMetric(pageText, ["comments?", "条评论", "评论"]);
    const shares = selectorCount('[data-e2e="share-count"]')
      ?? explicitMetric(pageText, ["shares?", "次分享", "分享"]);
    return {
      platform: "TK",
      contentType: "tiktok",
      originalUrl: item.originalUrl,
      normalizedUrl: item.normalizedUrl,
      videoId: item.videoId,
      title,
      creatorName,
      creatorUrl: creatorName
        ? `https://www.tiktok.com/@${creatorName}`
        : item.creatorUrl,
      publishedAt: publishedAt(),
      views,
      likes,
      comments,
      shares,
      thumbnail: meta("og:image"),
      description: meta("description") || title,
      source: "当前页面DOM",
      status: [views, likes, comments, shares].some((value) => value !== null)
        ? "partial"
        : "failed",
      errorCode: views === null ? "TIKTOK_VIEWS_NOT_VISIBLE" : "",
      error: views === null
        ? "当前TikTok页面未公开显示播放量；未使用其他互动量代替。"
        : "",
    };
  }

  function extractCurrentVideo(item) {
    if (!item?.isValid || !matchesCurrent(item)) return null;
    if (item.platform === "IG") return instagram(item);
    if (item.platform === "TK") return tiktok(item);
    return null;
  }

  IC.platformDomVideo = Object.freeze({
    extractCurrentVideo,
  });
})();
