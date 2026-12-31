(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  function freezeCatalog(entries) {
    return Object.freeze(entries.map(([key, label]) => Object.freeze({ key, label })));
  }

  const CREATOR_COLUMNS = freezeCatalog([
    ["name", "网红名称"],
    ["channelUrl", "频道链接"],
    ["videoUrl", "视频链接"],
    ["followersK", "订阅量(K)"],
    ["email", "邮箱"],
    ["avgViewsText", "平均观看次数"],
    ["tier", "等级"],
    ["analysis", "分析"],
    ["category", "类目"],
    ["platform", "平台"],
    ["recipientAddress", "收件人地址"],
    ["note", "备注"],
    ["collab", "合作内容"],
  ]);

  const VIDEO_COLUMNS = freezeCatalog([
    ["index", "序号"],
    ["title", "视频标题"],
    ["originalUrl", "视频链接"],
    ["platform", "平台"],
    ["type", "类型"],
    ["creatorName", "频道名称"],
    ["creatorUrl", "频道链接"],
    ["publishedDate", "发布日期"],
    ["ageDays", "发布天数"],
    ["views", "播放量"],
    ["viewsPerDay", "日均播放量"],
    ["comments", "评论量"],
    ["likes", "点赞量"],
    ["shares", "分享量"],
    ["engagementRate", "平均互动率"],
    ["status", "查询状态"],
    ["source", "数据来源"],
    ["error", "错误信息"],
  ]);

  function catalogFor(kind) {
    return kind === "video" ? VIDEO_COLUMNS : CREATOR_COLUMNS;
  }

  function defaultConfig(kind) {
    return catalogFor(kind).map(({ key }) => ({ key, enabled: true }));
  }

  function validateConfig(kind, input) {
    const catalog = catalogFor(kind);
    const known = new Set(catalog.map(({ key }) => key));
    const seen = new Set();
    const result = [];
    if (Array.isArray(input)) {
      for (const item of input) {
        const key = String(item?.key || "");
        if (!known.has(key) || seen.has(key)) continue;
        seen.add(key);
        result.push({ key, enabled: item?.enabled !== false });
      }
    }
    for (const { key } of catalog) {
      if (seen.has(key)) continue;
      result.push({ key, enabled: true });
    }
    if (!result.some(({ enabled }) => enabled)) return defaultConfig(kind);
    return result;
  }

  function enabledColumns(kind, input) {
    const labels = new Map(catalogFor(kind).map((column) => [column.key, column]));
    return validateConfig(kind, input)
      .filter(({ enabled }) => enabled)
      .map(({ key }) => labels.get(key));
  }

  IC.exportColumns = Object.freeze({
    CREATOR_COLUMNS,
    VIDEO_COLUMNS,
    defaultConfig,
    validateConfig,
    enabledColumns,
  });
})();
