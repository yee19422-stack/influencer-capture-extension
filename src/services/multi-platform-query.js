(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  function sendPlatformBatch(payload, timeoutMs = 30000) {
    if (!globalThis.chrome?.runtime?.sendMessage) {
      return Promise.resolve({
        ok: false,
        code: "EXTENSION_CONTEXT_INVALID",
        message: "当前页面无法连接插件后台，请刷新网页后重试。",
        rows: [],
      });
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => finish({
        ok: false,
        code: "NETWORK_TIMEOUT",
        message: "平台查询超时，请稍后重试。",
        rows: [],
      }), timeoutMs);
      try {
        chrome.runtime.sendMessage({
          type: "platformVideoApi.queryBatch",
          ...payload,
        }, (response) => {
          const runtimeMessage = chrome.runtime.lastError?.message || "";
          if (runtimeMessage) {
            finish({
              ok: false,
              code: "BACKGROUND_UNAVAILABLE",
              message: /context invalidated/i.test(runtimeMessage)
                ? "插件刚刚更新，请刷新当前网页后重试。"
                : "插件后台暂时不可用。",
              rows: [],
            });
            return;
          }
          finish(response || {
            ok: false,
            code: "EMPTY_BACKGROUND_RESPONSE",
            message: "平台服务没有返回数据。",
            rows: [],
          });
        });
      } catch (error) {
        finish({
          ok: false,
          code: "BACKGROUND_UNAVAILABLE",
          message: error?.message || "插件后台暂时不可用。",
          rows: [],
        });
      }
    });
  }

  function nullable(value) {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function finalizeRow(row, item, now = Date.now()) {
    const publishedAt = String(row?.publishedAt || "");
    const ageDays = IC.videoMetrics.daysSincePublished(publishedAt, now);
    const views = nullable(row?.views ?? row?.viewCount);
    const likes = nullable(row?.likes ?? row?.likeCount);
    const comments = nullable(row?.comments ?? row?.commentCount);
    const shares = nullable(row?.shares);
    const engagement = IC.videoMetrics.engagementRate(views, likes, comments);
    const contentType = row?.contentType || item.contentType || "unknown";
    const type = IC.platformVideoUrl.contentTypeLabel(contentType);
    const status = ["success", "partial"].includes(row?.status)
      ? row.status
      : "failed";
    const originalUrl = item.originalUrl || row?.originalUrl || "";
    const normalizedUrl = row?.normalizedUrl || item.normalizedUrl || "";
    const creatorName = row?.creatorName || row?.channelTitle || item.creatorName || "";
    const creatorUrl = row?.creatorUrl || row?.channelUrl || item.creatorUrl || "";
    const normalized = {
      ...row,
      index: item.inputIndex + 1,
      inputIndex: item.inputIndex,
      platform: item.platform || row?.platform || "",
      contentType,
      type,
      contentTypeLabel: type,
      originalUrl,
      normalizedUrl,
      videoUrl: normalizedUrl || originalUrl,
      videoId: row?.videoId || item.videoId || "",
      title: row?.title || "",
      creatorName,
      channelTitle: creatorName,
      creatorUrl,
      channelUrl: creatorUrl,
      publishedAt,
      publishedDate: IC.videoMetrics.publishedDate(publishedAt),
      ageDays,
      daysSincePublished: ageDays,
      views,
      viewCount: views,
      viewsPerDay: views === null ? null : Math.round(
        IC.videoMetrics.viewsPerDay(views, ageDays),
      ),
      likes,
      likeCount: likes,
      comments,
      commentCount: comments,
      shares,
      engagementRate: engagement,
      thumbnail: row?.thumbnail || row?.thumbnailUrl || "",
      thumbnailUrl: row?.thumbnail || row?.thumbnailUrl || "",
      source: row?.source || row?.apiSource || "",
      status,
      statusLabel: status === "success"
        ? "成功"
        : status === "partial"
          ? "部分可用"
          : "失败",
      errorCode: row?.errorCode || "",
      error: row?.error || "",
      queriedAt: new Date(now).toISOString(),
    };
    normalized.rawSummary = row?.rawSummary || {
      platform: normalized.platform,
      videoId: normalized.videoId,
      status: normalized.status,
      source: normalized.source,
      availableMetrics: ["views", "likes", "comments", "shares"]
        .filter((key) => normalized[key] !== null && normalized[key] !== undefined),
    };
    return normalized;
  }

  function dedupeResolvedRows(rows = []) {
    const seen = new Set();
    return rows.filter((row) => {
      if (!row?.platform || !row?.videoId) return true;
      const key = `${row.platform}:${row.videoId}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function invalidRow(item, now) {
    return finalizeRow({
      status: "failed",
      errorCode: "INVALID_VIDEO_URL",
      error: item.error || "无法识别支持的视频链接",
      source: "输入校验",
    }, item, now);
  }

  function mergeRows(apiRow, domRow) {
    if (!domRow) return apiRow;
    if (!apiRow || apiRow.status === "failed") return domRow;
    const preferDomWhenMissing = [
      "title",
      "creatorName",
      "creatorUrl",
      "publishedAt",
      "views",
      "likes",
      "comments",
      "shares",
      "thumbnail",
      "description",
    ];
    const merged = { ...apiRow };
    for (const key of preferDomWhenMissing) {
      if (
        (merged[key] === null || merged[key] === undefined || merged[key] === "")
        && domRow[key] !== null
        && domRow[key] !== undefined
        && domRow[key] !== ""
      ) {
        merged[key] = domRow[key];
      }
    }
    merged.source = [...new Set([apiRow.source, domRow.source].filter(Boolean))].join(" + ");
    const hasMetrics = ["views", "likes", "comments", "shares"]
      .some((key) => merged[key] !== null && merged[key] !== undefined);
    merged.status = apiRow.status === "success"
      ? "success"
      : hasMetrics
        ? "partial"
        : apiRow.status;
    if (hasMetrics && merged.views !== null && merged.views !== undefined) {
      merged.error = "";
      merged.errorCode = "";
    }
    return merged;
  }

  function createQueryController({
    youtubeFactory = IC.videoQueryClient?.createQueryController,
    sendPlatform = sendPlatformBatch,
    domService = IC.platformDomVideo,
    now = () => Date.now(),
  } = {}) {
    let active = null;

    function cancel() {
      if (!active) return;
      active.cancelled = true;
      active.youtube?.cancel?.();
    }

    async function queryYouTube(items, settings, runState, callbacks, groupIndex, totalGroups) {
      if (!items.length) return [];
      const youtube = youtubeFactory();
      runState.youtube = youtube;
      const parsed = {
        items,
        validCount: items.length,
        invalidCount: 0,
        uniqueVideoIds: items.map((item) => item.videoId),
        limitExceeded: false,
      };
      const result = await youtube.run(parsed, settings, {
        onProgress(progress) {
          callbacks.onProgress?.({
            ...progress,
            platform: "YT",
            groupIndex,
            totalGroups,
            message: `YouTube：${progress.message || "正在查询"}`,
          });
        },
      });
      return result.rows.map((row) => finalizeRow(row, items.find(
        (item) => item.inputIndex === row.inputIndex,
      ) || items[0], now()));
    }

    async function queryPlatform(platform, items, settings) {
      if (!items.length) return [];
      const response = await sendPlatform({
        platform,
        items,
        cacheHours: settings.cacheHours ?? 6,
        forceRefresh: Boolean(settings.forceRefresh),
      });
      const apiRows = response?.ok ? response.rows || [] : [];
      return items.map((item) => {
        const domRow = domService?.extractCurrentVideo?.(item) || null;
        const apiRow = apiRows.find((row) => (
          (item.videoId && row.videoId === item.videoId)
          || row.originalUrl === item.originalUrl
          || row.normalizedUrl === item.normalizedUrl
        )) || (!response?.ok ? {
          status: "failed",
          errorCode: response?.code || "PLATFORM_QUERY_FAILED",
          error: response?.message || "平台查询失败",
          source: "不可用",
        } : null);
        return finalizeRow(
          mergeRows(apiRow, domRow) || {
            status: "failed",
            errorCode: "VIDEO_UNAVAILABLE",
            error: "平台未返回可用数据。",
            source: "不可用",
          },
          item,
          now(),
        );
      });
    }

    async function run(parsedInput, settings = {}, callbacks = {}) {
      cancel();
      const runState = { cancelled: false, youtube: null };
      active = runState;
      const sourceItems = (parsedInput?.items || []).filter((item) => !item.isDuplicate);
      const invalid = sourceItems.filter((item) => !item.isValid);
      const groups = ["YT", "IG", "TK"]
        .map((platform) => ({
          platform,
          items: sourceItems.filter((item) => item.isValid && item.platform === platform),
        }))
        .filter((group) => group.items.length);
      let rows = invalid.map((item) => invalidRow(item, now()));
      let completedGroups = 0;

      callbacks.onProgress?.({
        stage: "recognized",
        message: `已识别${parsedInput?.uniqueCount || 0}条有效链接`,
        completedBatches: 0,
        totalBatches: groups.length,
      });

      for (const group of groups) {
        if (runState.cancelled) break;
        callbacks.onProgress?.({
          stage: "querying",
          platform: group.platform,
          message: `正在查询${group.platform}，第${completedGroups + 1}组/共${groups.length}组`,
          completedBatches: completedGroups,
          totalBatches: groups.length,
        });
        const groupRows = group.platform === "YT"
          ? await queryYouTube(
            group.items,
            settings,
            runState,
            callbacks,
            completedGroups,
            groups.length,
          )
          : await queryPlatform(group.platform, group.items, settings);
        rows = dedupeResolvedRows([...rows, ...groupRows])
          .sort((a, b) => a.inputIndex - b.inputIndex);
        completedGroups += 1;
        callbacks.onBatch?.({
          platform: group.platform,
          rows,
          summary: IC.videoMetrics.summarizeVideoResults(rows, {
            totalInput: sourceItems.length,
          }),
          completedBatches: completedGroups,
          totalBatches: groups.length,
        });
      }

      if (runState.cancelled) {
        const resolved = new Set(rows.map((row) => row.inputIndex));
        rows.push(...sourceItems
          .filter((item) => !resolved.has(item.inputIndex))
          .map((item) => finalizeRow({
            status: "failed",
            errorCode: "QUERY_CANCELLED",
            error: "查询已取消",
            source: "未查询",
          }, item, now())));
      }
      rows = dedupeResolvedRows(rows).sort((a, b) => a.inputIndex - b.inputIndex);
      const result = {
        ok: true,
        rows,
        summary: IC.videoMetrics.summarizeVideoResults(rows, {
          totalInput: sourceItems.length,
        }),
        cancelled: runState.cancelled,
        completedBatches: completedGroups,
        totalBatches: groups.length,
      };
      callbacks.onProgress?.({
        stage: runState.cancelled ? "cancelled" : "complete",
        message: runState.cancelled ? "查询已取消" : "查询完成",
        completedBatches: completedGroups,
        totalBatches: groups.length,
      });
      if (active === runState) active = null;
      return result;
    }

    return Object.freeze({ run, cancel });
  }

  IC.multiPlatformQuery = Object.freeze({
    createQueryController,
    sendPlatformBatch,
    finalizeRow,
  });
})();
