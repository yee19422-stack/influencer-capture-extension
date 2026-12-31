(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const DEFAULT_TIMEOUT_MS = 15000;

  function clientError(code, message, detail = "") {
    return { ok: false, code, message, detail };
  }

  function classifyRuntimeError(message = "") {
    if (/context invalidated|receiving end does not exist/i.test(message)) {
      return clientError(
        "EXTENSION_CONTEXT_INVALID",
        "插件刚刚更新或重新加载，请刷新当前网页后重试。",
        message,
      );
    }
    return clientError(
      "BACKGROUND_UNAVAILABLE",
      "插件后台暂时不可用，请刷新网页后重试。",
      message,
    );
  }

  function send(type, payload = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
    if (!globalThis.chrome?.runtime?.sendMessage) {
      return Promise.resolve(clientError(
        "EXTENSION_CONTEXT_INVALID",
        "当前页面无法连接插件后台，请刷新网页后重试。",
      ));
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      };
      const timer = setTimeout(() => finish(clientError(
        "BACKGROUND_TIMEOUT",
        "YouTube API 请求超时，已保留页面抓取结果。",
      )), timeoutMs);

      try {
        chrome.runtime.sendMessage({ type, ...payload }, (response) => {
          const runtimeMessage = chrome.runtime.lastError?.message || "";
          if (runtimeMessage) {
            finish(classifyRuntimeError(runtimeMessage));
            return;
          }
          finish(response || clientError(
            "EMPTY_BACKGROUND_RESPONSE",
            "插件后台没有返回数据，已保留页面抓取结果。",
          ));
        });
      } catch (error) {
        finish(classifyRuntimeError(error?.message || ""));
      }
    });
  }

  IC.youtubeClient = Object.freeze({
    getChannel(input = {}) {
      return send("youtubeApi.getChannel", input);
    },
    getChannelAnalysis(input = {}) {
      return send("youtubeApi.getChannelAnalysis", input, 30000);
    },
    testKey(apiKey) {
      return send("youtubeApi.testKey", { apiKey });
    },
    clearCache() {
      return send("youtubeApi.clearCache");
    },
    status() {
      return send("youtubeApi.status");
    },
    openOptions() {
      return send("youtubeApi.openOptions");
    },
  });
})();
