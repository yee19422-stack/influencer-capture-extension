(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  async function open() {
    if (IC.youtubeClient?.openOptions) {
      return IC.youtubeClient.openOptions();
    }
    if (!globalThis.chrome?.runtime?.sendMessage) {
      return {
        ok: false,
        code: "EXTENSION_CONTEXT_INVALID",
        message: "当前页面无法打开插件设置，请刷新网页后重试。",
      };
    }
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { type: "youtubeApi.openOptions" },
        (response) => resolve(response || {
          ok: false,
          code: "EMPTY_BACKGROUND_RESPONSE",
          message: "插件后台没有返回结果。",
        }),
      );
    });
  }

  IC.settingsLink = Object.freeze({ open });
})();
