(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const DAY_MS = 24 * 60 * 60 * 1000;

  function numeric(value) {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function publishedDate(publishedAt) {
    const date = new Date(publishedAt);
    if (!publishedAt || Number.isNaN(date.getTime())) return "";
    return date.toISOString().slice(0, 10);
  }

  function daysSincePublished(publishedAt, now = Date.now()) {
    const published = new Date(publishedAt).getTime();
    const current = now instanceof Date ? now.getTime() : new Date(now).getTime();
    if (!Number.isFinite(published) || !Number.isFinite(current)) return null;
    return Math.max(0, Math.floor((current - published) / DAY_MS));
  }

  function viewsPerDay(viewCount, days) {
    const views = numeric(viewCount);
    const age = numeric(days);
    if (views === null) return null;
    if (age === null || age <= 0) return views;
    return views / age;
  }

  function engagementRate(viewCount, likeCount, commentCount) {
    const views = numeric(viewCount);
    const likes = numeric(likeCount);
    const comments = numeric(commentCount);
    if (views === null || views <= 0) return null;
    if (likes === null && comments === null) return null;
    return (((likes || 0) + (comments || 0)) / views) * 100;
  }

  function median(values) {
    const numbers = values.map(numeric).filter((value) => value !== null).sort((a, b) => a - b);
    if (!numbers.length) return null;
    const middle = Math.floor(numbers.length / 2);
    return numbers.length % 2 ? numbers[middle] : (numbers[middle - 1] + numbers[middle]) / 2;
  }

  function isSuccessful(row) {
    return row && ["success", "ok", "partial"].includes(row.status);
  }

  function summarizeGroup(groupRows) {
    const views = groupRows.map((row) => numeric(row.views ?? row.viewCount)).filter((value) => value !== null);
    const daily = groupRows.map((row) => numeric(row.viewsPerDay)).filter((value) => value !== null);
    const publishedDays = groupRows.map((row) => numeric(row.ageDays ?? row.daysSincePublished)).filter((value) => value !== null);
    const likes = groupRows.map((row) => numeric(row.likes ?? row.likeCount)).filter((value) => value !== null);
    const comments = groupRows.map((row) => numeric(row.comments ?? row.commentCount)).filter((value) => value !== null);
    const engagement = groupRows.map((row) => {
      const explicit = numeric(row.engagementRate);
      return explicit === null
        ? engagementRate(
          row.views ?? row.viewCount,
          row.likes ?? row.likeCount,
          row.comments ?? row.commentCount,
        )
        : explicit;
    }).filter((value) => value !== null);
    const totalViews = views.reduce((total, value) => total + value, 0);
    return {
      total: groupRows.length,
      count: groupRows.length,
      totalViews,
      averageViews: views.length ? totalViews / views.length : null,
      medianViews: median(views),
      highestViews: views.length ? Math.max(...views) : null,
      lowestViews: views.length ? Math.min(...views) : null,
      averageViewsPerDay: daily.length ? daily.reduce((total, value) => total + value, 0) / daily.length : null,
      medianViewsPerDay: median(daily),
      averagePublishedDays: publishedDays.length
        ? publishedDays.reduce((total, value) => total + value, 0) / publishedDays.length
        : null,
      totalLikes: likes.length ? likes.reduce((total, value) => total + value, 0) : null,
      totalComments: comments.length ? comments.reduce((total, value) => total + value, 0) : null,
      averageLikes: likes.length ? likes.reduce((total, value) => total + value, 0) / likes.length : null,
      averageComments: comments.length ? comments.reduce((total, value) => total + value, 0) / comments.length : null,
      averageEngagementRate: engagement.length
        ? engagement.reduce((total, value) => total + value, 0) / engagement.length
        : null,
    };
  }

  function summarizeVideoResults(rows = [], options = {}) {
    const seen = new Set();
    const successful = rows.filter((row) => {
      if (!isSuccessful(row)) return false;
      const key = `${row.platform || "YT"}:${row.videoId || row.normalizedUrl || row.originalUrl || `input-${row.inputIndex ?? row.index}`}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const longRows = successful.filter((row) => row.contentType === "long");
    const shortsRows = successful.filter((row) => row.contentType === "shorts");
    const reelsRows = successful.filter((row) => row.contentType === "reels");
    const tiktokRows = successful.filter((row) => row.contentType === "tiktok");
    const summary = summarizeGroup(successful);
    const publishedDates = successful
      .map((row) => row.publishedDate || publishedDate(row.publishedAt))
      .filter(Boolean)
      .sort();
    const inputTotal = Number.isFinite(Number(options.totalInput))
      ? Number(options.totalInput)
      : rows.length;
    const failed = rows.filter((row) => !isSuccessful(row)).length;
    const contentTypes = {
      long: summarizeGroup(longRows),
      shorts: summarizeGroup(shortsRows),
      reels: summarizeGroup(reelsRows),
      tiktok: summarizeGroup(tiktokRows),
    };
    const platforms = Object.fromEntries(
      ["YT", "IG", "TK"].map((platform) => [
        platform,
        summarizeGroup(successful.filter((row) => (row.platform || "YT") === platform)),
      ]),
    );
    return {
      total: successful.length,
      count: successful.length,
      totalViews: summary.totalViews,
      averageViews: summary.averageViews,
      medianViews: summary.medianViews,
      highestViews: summary.highestViews,
      lowestViews: summary.lowestViews,
      averageViewsPerDay: summary.averageViewsPerDay,
      medianViewsPerDay: summary.medianViewsPerDay,
      averagePublishedDays: summary.averagePublishedDays,
      highestViewCount: summary.highestViews,
      lowestViewCount: summary.lowestViews,
      averageDaysSincePublished: summary.averagePublishedDays,
      totalLikes: summary.totalLikes,
      totalComments: summary.totalComments,
      averageLikes: summary.averageLikes,
      averageComments: summary.averageComments,
      averageEngagementRate: summary.averageEngagementRate,
      long: contentTypes.long,
      shorts: contentTypes.shorts,
      reels: contentTypes.reels,
      tiktok: contentTypes.tiktok,
      query: {
        totalInput: inputTotal,
        success: successful.length,
        failed,
      },
      playback: {
        totalViews: summary.totalViews,
        averageViews: summary.averageViews,
        medianViews: summary.medianViews,
        highestViews: summary.highestViews,
        lowestViews: summary.lowestViews,
      },
      time: {
        averagePublishedDays: summary.averagePublishedDays,
        averageViewsPerDay: summary.averageViewsPerDay,
        latestPublishedDate: publishedDates.at(-1) || "",
        earliestPublishedDate: publishedDates[0] || "",
      },
      interaction: {
        totalLikes: summary.totalLikes,
        totalComments: summary.totalComments,
        averageLikes: summary.averageLikes,
        averageComments: summary.averageComments,
        averageEngagementRate: summary.averageEngagementRate,
      },
      contentTypes,
      platforms,
    };
  }

  function sortVideoResults(rows = [], sortKey = "inputOrder", direction = "asc") {
    const multiplier = direction === "desc" ? -1 : 1;
    return rows.map((row, index) => ({ row, index })).sort((a, b) => {
      const key = sortKey === "inputOrder" ? (value) => value.inputIndex ?? value.index : (value) => value[sortKey];
      let left = key(a.row);
      let right = key(b.row);
      if (sortKey === "publishedDate") {
        left = left || "";
        right = right || "";
      } else {
        left = numeric(left) ?? String(left ?? "").toLowerCase();
        right = numeric(right) ?? String(right ?? "").toLowerCase();
      }
      const result = left < right ? -1 : left > right ? 1 : a.index - b.index;
      return result * multiplier;
    }).map((entry) => entry.row);
  }

  function filterVideoResults(rows = [], filters = {}) {
    const search = String(filters.search || "").trim().toLowerCase();
    const contentType = filters.contentType || filters.filter;
    return rows.filter((row) => {
      if (search && ![row.title, row.videoId, row.creatorName, row.channelTitle].some((value) => String(value || "").toLowerCase().includes(search))) return false;
      if (contentType && contentType !== "all" && row.contentType !== contentType) return false;
      if (filters.platform && filters.platform !== "all" && row.platform !== filters.platform) return false;
      if (filters.status && filters.status !== "all") {
        const normalizedStatus = ["error", "failed"].includes(row.status)
          ? "failed"
          : row.status;
        if (normalizedStatus !== filters.status) return false;
      }
      if (filters.failuresOnly && isSuccessful(row)) return false;
      return true;
    });
  }

  IC.videoMetrics = Object.freeze({
    publishedDate,
    daysSincePublished,
    viewsPerDay,
    engagementRate,
    median,
    summarizeVideoResults,
    sortVideoResults,
    filterVideoResults,
  });
})();
