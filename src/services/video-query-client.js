(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const DEFAULT_TIMEOUT_MS = 30000;

  function clientError(code, message, detail = "") {
    return {
      ok: false,
      code,
      message,
      detail,
      videos: [],
      missingVideoIds: [],
    };
  }

  function sendRuntimeBatch(payload, timeoutMs = DEFAULT_TIMEOUT_MS) {
    if (!globalThis.chrome?.runtime?.sendMessage) {
      return Promise.resolve(clientError(
        "EXTENSION_CONTEXT_INVALID",
        "当前页面无法连接插件后台，请刷新网页后重试。",
      ));
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => finish(clientError(
        "NETWORK_TIMEOUT",
        "网络请求超时，请稍后重试。",
      )), timeoutMs);
      try {
        chrome.runtime.sendMessage({
          type: "youtubeVideoApi.queryBatch",
          ...payload,
        }, (response) => {
          const runtimeMessage = chrome.runtime.lastError?.message || "";
          if (runtimeMessage) {
            finish(clientError(
              /context invalidated/i.test(runtimeMessage)
                ? "EXTENSION_CONTEXT_INVALID"
                : "BACKGROUND_UNAVAILABLE",
              /context invalidated/i.test(runtimeMessage)
                ? "插件刚刚更新，请刷新当前网页后重试。"
                : "插件后台暂时不可用，请稍后重试。",
            ));
            return;
          }
          finish(response || clientError(
            "EMPTY_BACKGROUND_RESPONSE",
            "插件后台没有返回视频数据。",
          ));
        });
      } catch (error) {
        finish(clientError(
          "BACKGROUND_UNAVAILABLE",
          "插件后台暂时不可用，请稍后重试。",
          error?.message || "",
        ));
      }
    });
  }

  function clampInteger(value, minimum, maximum, fallback) {
    const number = Number(value);
    return Number.isFinite(number)
      ? Math.min(maximum, Math.max(minimum, Math.floor(number)))
      : fallback;
  }

  function chunks(values, size) {
    const result = [];
    for (let index = 0; index < values.length; index += size) {
      result.push(values.slice(index, index + size));
    }
    return result;
  }

  function createQueryController({
    sendBatch = sendRuntimeBatch,
    now = () => Date.now(),
  } = {}) {
    let serial = 0;
    let activeRun = null;

    function cancel() {
      if (activeRun) activeRun.cancelled = true;
    }

    function failureRow(item, code, message) {
      return {
        index: item.inputIndex + 1,
        inputIndex: item.inputIndex,
        originalUrl: item.originalUrl,
        videoId: item.videoId || "",
        videoUrl: item.normalizedUrl || "",
        contentType: item.contentType || "unknown",
        contentTypeSource: item.contentTypeSource || "unknown",
        contentTypeLabel: item.contentType === "shorts"
          ? "Shorts"
          : item.contentType === "long"
            ? "横版视频"
            : "未知",
        isDuplicate: Boolean(item.isDuplicate),
        title: "",
        channelTitle: "",
        channelId: "",
        channelUrl: "",
        publishedAt: "",
        publishedDate: "",
        daysSincePublished: null,
        viewCount: null,
        viewsPerDay: null,
        likeCount: null,
        commentCount: null,
        duration: "",
        categoryId: "",
        thumbnailUrl: "",
        apiSource: "",
        fetchedAt: "",
        status: "error",
        statusLabel: "失败",
        errorCode: code,
        error: message,
      };
    }

    function successRow(item, video, settings) {
      const age = IC.videoMetrics.daysSincePublished(video.publishedAt, now());
      const daily = settings.calculateViewsPerDay === false
        ? null
        : IC.videoMetrics.viewsPerDay(video.viewCount, age);
      return {
        ...video,
        index: item.inputIndex + 1,
        inputIndex: item.inputIndex,
        originalUrl: item.originalUrl,
        videoUrl: item.normalizedUrl,
        contentType: item.contentType,
        contentTypeSource: item.contentTypeSource,
        contentTypeLabel: item.contentType === "shorts"
          ? "Shorts"
          : item.contentType === "long"
            ? "横版视频"
            : "未知",
        isDuplicate: Boolean(item.isDuplicate),
        publishedDate: IC.videoMetrics.publishedDate(video.publishedAt),
        daysSincePublished: age,
        viewsPerDay: Number.isFinite(daily) ? Math.round(daily) : null,
        status: "success",
        statusLabel: video.cached ? "缓存" : "成功",
        errorCode: "",
        error: "",
      };
    }

    async function run(parsedInput, settings = {}, callbacks = {}) {
      if (activeRun) activeRun.cancelled = true;
      const runState = {
        id: ++serial,
        cancelled: false,
      };
      activeRun = runState;
      const isCurrentRun = () => activeRun === runState;
      const report = (value) => {
        if (isCurrentRun()) callbacks.onProgress?.(value);
      };
      report({
        stage: "parsing",
        message: "正在解析链接",
        completedBatches: 0,
        totalBatches: 0,
      });

      if (parsedInput?.limitExceeded) {
        const result = {
          ok: false,
          code: "INPUT_LIMIT_EXCEEDED",
          message: parsedInput.error || "一次最多输入500条链接",
          rows: [],
          summary: IC.videoMetrics.summarizeVideoResults([]),
          cancelled: false,
          completedBatches: 0,
          totalBatches: 0,
        };
        report({ stage: "error", message: result.message });
        if (isCurrentRun()) {
          callbacks.onComplete?.(result);
          activeRun = null;
        }
        return result;
      }

      const items = Array.isArray(parsedInput?.items)
        ? parsedInput.items
        : [];
      const uniqueVideoIds = Array.isArray(parsedInput?.uniqueVideoIds)
        ? parsedInput.uniqueVideoIds
        : [];
      const batchSize = clampInteger(settings.batchSize, 1, 50, 50);
      const concurrency = clampInteger(settings.concurrency, 1, 3, 1);
      const batches = chunks(uniqueVideoIds, batchSize);
      const videosById = new Map();
      const errorsById = new Map();
      let nextBatch = 0;
      let completedBatches = 0;

      function resolvedRows() {
        return items.flatMap((item) => {
          if (!item.isValid) {
            return [failureRow(
              item,
              "INVALID_VIDEO_URL",
              item.error || "无法识别YouTube视频ID",
            )];
          }
          const video = videosById.get(item.videoId);
          if (video) return [successRow(item, video, settings)];
          const issue = errorsById.get(item.videoId);
          return issue
            ? [failureRow(item, issue.code, issue.message)]
            : [];
        });
      }

      report({
        stage: "recognized",
        message: `已识别${parsedInput?.validCount || 0}个有效视频`,
        completedBatches,
        totalBatches: batches.length,
      });

      async function consume() {
        while (
          !runState.cancelled
          && nextBatch < batches.length
        ) {
          const batchIndex = nextBatch;
          nextBatch += 1;
          const videoIds = batches[batchIndex];
          report({
            stage: "querying",
            message: `正在查询第${batchIndex + 1}批，共${batches.length}批`,
            batchIndex,
            completedBatches,
            totalBatches: batches.length,
          });
          const response = await sendBatch({
            videoIds,
            cacheHours: settings.cacheHours ?? 6,
            forceRefresh: Boolean(settings.forceRefresh),
          });

          if (response?.ok) {
            for (const video of response.videos || []) {
              if (video?.videoId) videosById.set(video.videoId, video);
            }
            for (const videoId of response.missingVideoIds || []) {
              errorsById.set(videoId, {
                code: "VIDEO_UNAVAILABLE",
                message: "视频不存在、已删除或不可公开访问",
              });
            }
          } else {
            for (const videoId of videoIds) {
              errorsById.set(videoId, {
                code: response?.code || "API_REQUEST_FAILED",
                message: response?.message || "YouTube API 视频查询失败",
              });
            }
          }
          completedBatches += 1;
          if (isCurrentRun()) {
            const rows = resolvedRows();
            callbacks.onBatch?.({
              batchIndex,
              videoIds,
              response,
              rows,
              summary: IC.videoMetrics.summarizeVideoResults(rows),
              completedBatches,
              totalBatches: batches.length,
            });
          }
          report({
            stage: "querying",
            message: `已完成${completedBatches}/${batches.length}`,
            batchIndex,
            completedBatches,
            totalBatches: batches.length,
          });
        }
      }

      await Promise.all(
        Array.from(
          { length: Math.min(concurrency, Math.max(1, batches.length)) },
          () => consume(),
        ),
      );

      const rows = items.map((item) => {
        if (!item.isValid) {
          return failureRow(
            item,
            "INVALID_VIDEO_URL",
            item.error || "无法识别YouTube视频ID",
          );
        }
        const video = videosById.get(item.videoId);
        if (video) return successRow(item, video, settings);
        const issue = errorsById.get(item.videoId);
        if (issue) return failureRow(item, issue.code, issue.message);
        return failureRow(
          item,
          runState.cancelled ? "QUERY_CANCELLED" : "VIDEO_UNAVAILABLE",
          runState.cancelled
            ? "查询已取消"
            : "视频不存在、已删除或不可公开访问",
        );
      });
      const result = {
        ok: true,
        rows,
        summary: IC.videoMetrics.summarizeVideoResults(rows),
        cancelled: runState.cancelled,
        completedBatches,
        totalBatches: batches.length,
      };
      report({
        stage: runState.cancelled ? "cancelled" : "complete",
        message: runState.cancelled
          ? "查询已取消，已保留完成结果"
          : "查询完成",
        completedBatches,
        totalBatches: batches.length,
      });
      if (isCurrentRun()) {
        callbacks.onComplete?.(result);
        activeRun = null;
      }
      return result;
    }

    return Object.freeze({
      run,
      cancel,
      get cancelled() {
        return Boolean(activeRun?.cancelled);
      },
    });
  }

  IC.videoQueryClient = Object.freeze({
    createQueryController,
    sendRuntimeBatch,
  });
})();
