(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const SETTINGS_KEY = "influencerCaptureSettingsV2";
  const POSITION_KEY = "influencerCaptureBallPositionV2";
  const MIGRATION_KEY = "influencerCaptureLegacyPositionMigratedV2";
  const LEGACY_KEY = "influencerTsvWidgetState";

  function frozenColumnDefaults(kind) {
    return Object.freeze(
      IC.exportColumns.defaultConfig(kind).map((item) => Object.freeze(item)),
    );
  }

  const DEFAULT_SETTINGS = Object.freeze({
    schemaVersion: 6,
    theme: "system",
    customTheme: Object.freeze({
      ...(IC.theme?.DEFAULT_CUSTOM_THEME || {
        primary: "#0C675B",
        accent: "#E87924",
        background: "#F5F7F4",
        surface: "#FFFFFF",
        border: "#D8DED5",
        textPrimary: "#202620",
        textSecondary: "#667168",
        success: "#16805D",
        warning: "#B76118",
        error: "#B5473A",
        buttonBackground: "#0C675B",
        buttonText: "#FFFFFF",
        floatingBall: "#0C675B",
        tableHeader: "#EEF3EF",
        selectedRow: "#E8F4F0",
      }),
    }),
    floatingBall: Object.freeze({
      enabled: true,
      hideInFullscreen: true,
      autoSnap: true,
      rememberPosition: true,
      opacity: 0.92,
    }),
    capture: Object.freeze({
      youtubeApiChannel: true,
      youtubeRecentVideos: true,
      youtubeComments: true,
      youtubeLocalAnalysis: true,
      youtubeShortsDom: true,
      instagramReels: true,
      instagramMultiSource: true,
    }),
    advanced: Object.freeze({
      debug: false,
      verboseLogs: false,
    }),
    videoAnalysis: Object.freeze({
      batchSize: 50,
      concurrency: 1,
      cacheHours: 6,
      calculateViewsPerDay: true,
      defaultExportFormat: "tsv",
      showDetails: false,
      maxInputs: 500,
    }),
    exportColumns: Object.freeze({
      creator: frozenColumnDefaults("creator"),
      video: frozenColumnDefaults("video"),
    }),
  });

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function booleanOr(value, fallback) {
    return typeof value === "boolean" ? value : fallback;
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function integerInRange(value, fallback, minimum, maximum) {
    const number = Number(value);
    return Number.isFinite(number)
      ? clamp(Math.trunc(number), minimum, maximum)
      : fallback;
  }

  function validateSettings(input = {}) {
    const ball = input?.floatingBall || {};
    const capture = input?.capture || {};
    const advanced = input?.advanced || {};
    const videoAnalysis = input?.videoAnalysis || {};
    const exportColumns = input?.exportColumns || {};
    const opacity = Number(ball.opacity);
    return {
      schemaVersion: 6,
      theme: ["light", "dark", "system", "custom"].includes(input?.theme)
        ? input.theme
        : DEFAULT_SETTINGS.theme,
      customTheme: IC.theme?.validateCustomTheme?.(input?.customTheme)
        || clone(DEFAULT_SETTINGS.customTheme),
      floatingBall: {
        enabled: booleanOr(ball.enabled, DEFAULT_SETTINGS.floatingBall.enabled),
        hideInFullscreen: booleanOr(
          ball.hideInFullscreen,
          DEFAULT_SETTINGS.floatingBall.hideInFullscreen,
        ),
        autoSnap: booleanOr(
          ball.autoSnap,
          DEFAULT_SETTINGS.floatingBall.autoSnap,
        ),
        rememberPosition: booleanOr(
          ball.rememberPosition,
          DEFAULT_SETTINGS.floatingBall.rememberPosition,
        ),
        opacity: Number.isFinite(opacity)
          ? clamp(opacity, 0.35, 1)
          : DEFAULT_SETTINGS.floatingBall.opacity,
      },
      capture: {
        youtubeApiChannel: booleanOr(
          capture.youtubeApiChannel,
          DEFAULT_SETTINGS.capture.youtubeApiChannel,
        ),
        youtubeRecentVideos: booleanOr(
          capture.youtubeRecentVideos,
          DEFAULT_SETTINGS.capture.youtubeRecentVideos,
        ),
        youtubeComments: booleanOr(
          capture.youtubeComments,
          DEFAULT_SETTINGS.capture.youtubeComments,
        ),
        youtubeLocalAnalysis: booleanOr(
          capture.youtubeLocalAnalysis,
          DEFAULT_SETTINGS.capture.youtubeLocalAnalysis,
        ),
        youtubeShortsDom: booleanOr(
          capture.youtubeShortsDom,
          DEFAULT_SETTINGS.capture.youtubeShortsDom,
        ),
        instagramReels: booleanOr(
          capture.instagramReels,
          DEFAULT_SETTINGS.capture.instagramReels,
        ),
        instagramMultiSource: booleanOr(
          capture.instagramMultiSource,
          DEFAULT_SETTINGS.capture.instagramMultiSource,
        ),
      },
      advanced: {
        debug: booleanOr(advanced.debug, DEFAULT_SETTINGS.advanced.debug),
        verboseLogs: booleanOr(
          advanced.verboseLogs,
          DEFAULT_SETTINGS.advanced.verboseLogs,
        ),
      },
      videoAnalysis: {
        batchSize: integerInRange(
          videoAnalysis.batchSize,
          DEFAULT_SETTINGS.videoAnalysis.batchSize,
          1,
          50,
        ),
        concurrency: integerInRange(
          videoAnalysis.concurrency,
          DEFAULT_SETTINGS.videoAnalysis.concurrency,
          1,
          3,
        ),
        cacheHours: [0, 1, 6, 24].includes(Number(videoAnalysis.cacheHours))
          ? Number(videoAnalysis.cacheHours)
          : DEFAULT_SETTINGS.videoAnalysis.cacheHours,
        calculateViewsPerDay: booleanOr(
          videoAnalysis.calculateViewsPerDay,
          DEFAULT_SETTINGS.videoAnalysis.calculateViewsPerDay,
        ),
        defaultExportFormat: ["csv", "tsv"].includes(
          videoAnalysis.defaultExportFormat,
        )
          ? videoAnalysis.defaultExportFormat
          : DEFAULT_SETTINGS.videoAnalysis.defaultExportFormat,
        showDetails: booleanOr(
          videoAnalysis.showDetails,
          DEFAULT_SETTINGS.videoAnalysis.showDetails,
        ),
        maxInputs: DEFAULT_SETTINGS.videoAnalysis.maxInputs,
      },
      exportColumns: {
        creator: IC.exportColumns.validateConfig(
          "creator",
          exportColumns.creator,
        ),
        video: IC.exportColumns.validateConfig(
          "video",
          exportColumns.video,
        ),
      },
    };
  }

  function mergeSettings(base, patch = {}) {
    return {
      ...base,
      ...patch,
      customTheme: {
        ...base.customTheme,
        ...(patch.customTheme || {}),
      },
      floatingBall: {
        ...base.floatingBall,
        ...(patch.floatingBall || {}),
      },
      capture: {
        ...base.capture,
        ...(patch.capture || {}),
      },
      advanced: {
        ...base.advanced,
        ...(patch.advanced || {}),
      },
      videoAnalysis: {
        ...base.videoAnalysis,
        ...(patch.videoAnalysis || {}),
      },
      exportColumns: {
        ...base.exportColumns,
        ...(patch.exportColumns || {}),
      },
    };
  }

  async function getSettings() {
    const result = await chrome.storage.local.get(SETTINGS_KEY);
    const stored = result[SETTINGS_KEY];
    const validated = validateSettings(stored || clone(DEFAULT_SETTINGS));
    if (
      stored
      && (
        stored.schemaVersion !== DEFAULT_SETTINGS.schemaVersion
        || JSON.stringify(stored) !== JSON.stringify(validated)
      )
    ) {
      await chrome.storage.local.set({ [SETTINGS_KEY]: validated });
    }
    return validated;
  }

  async function updateSettings(patch) {
    const current = await getSettings();
    const next = validateSettings(mergeSettings(current, patch));
    await chrome.storage.local.set({ [SETTINGS_KEY]: next });
    return next;
  }

  async function resetSettings() {
    const defaults = validateSettings(clone(DEFAULT_SETTINGS));
    await chrome.storage.local.set({ [SETTINGS_KEY]: defaults });
    return defaults;
  }

  function validatePosition(value) {
    if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.y)) {
      return null;
    }
    return {
      x: Math.round(value.x),
      y: Math.round(value.y),
      side: value.side === "left" ? "left" : "right",
    };
  }

  async function migrateLegacyPosition() {
    const result = await chrome.storage.local.get([
      POSITION_KEY,
      MIGRATION_KEY,
    ]);
    const existing = validatePosition(result[POSITION_KEY]);
    if (existing) return existing;
    if (result[MIGRATION_KEY]) return null;

    let migrated = null;
    try {
      const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || "null");
      migrated = validatePosition(legacy);
    } catch {
      migrated = null;
    }

    const values = { [MIGRATION_KEY]: true };
    if (migrated) values[POSITION_KEY] = migrated;
    await chrome.storage.local.set(values);
    try {
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      // Some restricted pages do not expose localStorage.
    }
    return migrated;
  }

  async function getBallPosition() {
    const migrated = await migrateLegacyPosition();
    if (migrated) return migrated;
    const result = await chrome.storage.local.get(POSITION_KEY);
    return validatePosition(result[POSITION_KEY]);
  }

  async function saveBallPosition(position) {
    const valid = validatePosition(position);
    if (!valid) return;
    await chrome.storage.local.set({
      [POSITION_KEY]: valid,
      [MIGRATION_KEY]: true,
    });
  }

  function subscribe(listener) {
    if (!chrome.storage?.onChanged?.addListener) return () => {};
    const handler = (changes, areaName) => {
      if (areaName !== "local" || !changes[SETTINGS_KEY]) return;
      listener(validateSettings(changes[SETTINGS_KEY].newValue || {}));
    };
    chrome.storage.onChanged.addListener(handler);
    return () => chrome.storage.onChanged.removeListener(handler);
  }

  IC.storage = Object.freeze({
    SETTINGS_KEY,
    POSITION_KEY,
    DEFAULT_SETTINGS,
    validateSettings,
    getSettings,
    updateSettings,
    resetSettings,
    getBallPosition,
    saveBallPosition,
    subscribe,
  });
})();
