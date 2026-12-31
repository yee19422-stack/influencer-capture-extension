(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC?.storage) {
    throw new Error("InfluencerCapture storage service is not initialized");
  }

  let settings = IC.storage.validateSettings();

  async function refresh() {
    settings = await IC.storage.getSettings();
    return settings;
  }

  function debug(scope, message, details) {
    if (!settings.advanced.debug) return;
    const prefix = `[Influencer Capture][${scope}]`;
    if (settings.advanced.verboseLogs && details !== undefined) {
      console.debug(prefix, message, details);
      return;
    }
    console.debug(prefix, message);
  }

  IC.storage.subscribe((next) => {
    settings = next;
  });

  refresh().catch(() => {});

  IC.logger = Object.freeze({
    refresh,
    debug,
  });
})();
