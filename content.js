(() => {
  const PANEL_ID = "influencer-tsv-panel";
  const BALL_ID = "influencer-tsv-ball";
  const ESSENTIAL_STYLE_ID = "influencer-tsv-essential-style";
  const SCRIPT_VERSION = "2.7.0";
  const IC = globalThis.InfluencerCapture;
  if (!IC?.parser || !IC?.rating) {
    throw new Error("Influencer Capture core modules are unavailable");
  }
  const {
    clean,
    parseViewCount,
    parseMetricCount,
    compactNumber,
    toK,
    findEmailInText,
  } = IC.parser;
  const {
    contentTypeFor,
    gradeFor,
    gradeNoteFor,
  } = IC.rating;
  const captureGuard = IC.captureGuard.create();

  if (
    window.__influencerTsvCaptureLoadedVersion === SCRIPT_VERSION &&
    document.getElementById(BALL_ID)
  ) return;
  window.__influencerTsvCaptureLoaded = true;
  window.__influencerTsvCaptureLoadedVersion = SCRIPT_VERSION;

  const TARGET_COUNT = 12;
  let ballController = null;
  let videoAnalyzerController = null;
  let dashboardSettingsUnsubscribe = () => {};
  let creatorExportColumns = IC.exportColumns.defaultConfig("creator");
  let instagramCaptureSerial = 0;
  let instagramAutoRefreshEnabled = false;
  let instagramInteractionAt = 0;
  let instagramRouteTimer = null;
  let routeCheckTimer = null;
  let instagramCaptureActive = false;
  const FIELD_IDS = [
    "name",
    "channelUrl",
    "followersK",
    "email",
    "avgViewsText",
    "tier",
    "analysis",
    "category",
    "platform",
    "username",
    "displayName",
    "posts",
    "following",
    "bio",
    "apiStatus",
    "channelId",
    "customUrl",
    "country",
    "channelVideoCount",
    "totalViews",
    "channelDescription",
    "createdAt",
    "dataSource",
    "contentType",
    "source",
    "videoCount",
    "sampleStatus",
    "viewRatio",
    "gradeNote",
    "recentViews",
    "recentVideoDetails",
    "subCategory",
    "confidence",
    "audienceProfile",
    "matchScore",
    "matchProducts",
    "matchReason",
    "analysisEvidence",
    "commentSampleCount",
    "vidiqStatus",
    "contentPillars",
    "riskFlags",
    "instagramFollowersSource",
    "instagramFollowersConfidence",
    "instagramReelsSource",
    "instagramReelsConfidence",
    "instagramWarnings",
    "note",
    "collab",
  ];

  const PLATFORM_META = {
    YT: { label: "YouTube", host: "youtube.com" },
    IG: { label: "Instagram", host: "instagram.com" },
    TK: { label: "TikTok", host: "tiktok.com" },
    FB: { label: "Facebook", host: "facebook.com" },
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function setCaptureProgress(state = "", detail = "") {
    const panel = document.getElementById(PANEL_ID);
    IC.dashboard?.setProgress(panel, state, detail);
    if (detail) setNote(detail);
  }

  function setNote(message) {
    const note = document.getElementById("tsv-note-status");
    if (note) note.textContent = message || "";
  }

  function textOf(el) {
    return clean(el?.innerText || el?.textContent || "");
  }

  function getMeta(name) {
    return clean(
      document.querySelector(`meta[property="${name}"]`)?.content ||
      document.querySelector(`meta[name="${name}"]`)?.content ||
      ""
    );
  }

  function currentPlatform() {
    const host = location.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtube.com" || host.endsWith(".youtube.com")) return "YT";
    if (host === "instagram.com" || host.endsWith(".instagram.com")) return "IG";
    if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return "TK";
    if (host === "facebook.com" || host.endsWith(".facebook.com") || host === "fb.com") return "FB";
    return "YT";
  }

  function pageText(max = 3000) {
    return clean(document.body?.innerText || "").slice(0, max);
  }

  const CATEGORY_RULES = [
    { category: "户外露营", keywords: [["hot tent", 7], ["rain camping", 7], ["solo camping", 7], ["truck camping", 7], ["car camping", 7], ["off grid", 6], ["off-grid", 6], ["bushcraft", 6], ["camping", 5], ["backcountry", 4], ["tent", 4], ["outdoor", 2], ["camp", 2], ["cabin", 2], ["露营", 6], ["帐篷", 5], ["户外", 3]] },
    { category: "钓鱼", keywords: [["fly fishing", 7], ["bass fishing", 7], ["ice fishing", 7], ["fishing", 6], ["angler", 6], ["tackle", 5], ["trout", 4], ["bass", 3], ["fish", 2], ["钓鱼", 7], ["路亚", 6], ["鱼竿", 5]] },
    { category: "狩猎", keywords: [["bow hunting", 8], ["bowhunting", 8], ["bowhunt", 8], ["archery", 7], ["whitetail", 6], ["hunting", 6], ["broadhead", 6], ["compound bow", 6], ["deer", 4], ["elk", 4], ["弓猎", 8], ["狩猎", 7], ["弓箭", 6]] },
    { category: "房车旅行", keywords: [["camper conversion", 8], ["travel trailer", 8], ["teardrop trailer", 8], ["rv living", 8], ["fifth wheel", 8], ["van life", 7], ["vanlife", 7], ["motorhome", 7], ["camper", 6], ["caravan", 6], ["rv", 6], ["trailer", 3], ["房车", 8], ["拖挂房车", 8], ["露营车", 7]] },
    { category: "越野", keywords: [["off road", 8], ["off-road", 8], ["rock crawling", 8], ["overlanding", 7], ["overland", 6], ["4x4", 7], ["four wheel drive", 7], ["jeep", 5], ["winch", 4], ["越野", 8], ["四驱", 6]] },
    { category: "家庭生活", keywords: [["family vlog", 7], ["parenting", 7], ["homeschool", 7], ["home organization", 6], ["family", 5], ["motherhood", 5], ["mom life", 5], ["kids", 3], ["家庭", 7], ["亲子", 7], ["育儿", 7], ["家居收纳", 6]] },
    { category: "科技数码", keywords: [["artificial intelligence", 8], ["ai tools", 8], ["smart home", 7], ["home automation", 7], ["smartphone", 7], ["laptop", 7], ["computer", 5], ["camera", 5], ["software", 5], ["gadget", 5], ["tech", 5], ["phone", 3], ["ai", 4], ["科技", 7], ["数码", 7], ["人工智能", 7]] },
    { category: "电动自行车", keywords: [["electric bicycle", 9], ["electric bike", 9], ["e-bike", 9], ["ebike", 9], ["e bike", 9], ["电动自行车", 9], ["电助力", 8]] },
    { category: "汽车摩托", keywords: [["motorcycle", 8], ["automotive", 7], ["car review", 7], ["test drive", 7], ["truck review", 6], ["car build", 6], ["vehicle", 4], ["truck", 3], ["car", 3], ["汽车", 8], ["摩托", 8], ["车型评测", 7]] },
    { category: "工具装备", keywords: [["woodworking", 8], ["power tools", 8], ["tool review", 7], ["workshop", 6], ["diy project", 6], ["hand tools", 6], ["tool", 4], ["knife", 4], ["工具", 7], ["木工", 7], ["装备实测", 6]] },
    { category: "运动健身", keywords: [["strength training", 8], ["bodybuilding", 8], ["workout", 7], ["fitness", 7], ["gym", 5], ["running", 5], ["training", 3], ["健身", 8], ["训练", 5], ["运动", 4]] },
    { category: "美妆时尚", keywords: [["skin care", 8], ["skincare", 8], ["makeup", 8], ["beauty", 7], ["fashion", 7], ["outfit", 5], ["cosmetics", 6], ["美妆", 8], ["护肤", 8], ["穿搭", 7]] },
    { category: "生活方式", keywords: [["daily vlog", 7], ["travel vlog", 7], ["minimalism", 6], ["lifestyle", 6], ["cooking", 5], ["food", 4], ["travel", 3], ["生活方式", 7], ["日常记录", 6], ["旅行", 4], ["美食", 5]] },
  ];

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function keywordCount(text, keyword) {
    const haystack = clean(text).toLowerCase();
    const needle = clean(keyword).toLowerCase();
    if (!haystack || !needle) return 0;
    if (/[a-z0-9]/i.test(needle)) {
      const phrase = escapeRegExp(needle).replace(/\s+/g, "\\s+");
      const matches = haystack.match(new RegExp(`(?:^|[^a-z0-9])${phrase}(?=$|[^a-z0-9])`, "gi")) || [];
      return Math.min(matches.length, 3);
    }
    return Math.min(haystack.split(needle).length - 1, 3);
  }

  function categorySignalScore(text, keywords, multiplier = 1) {
    return keywords.reduce((sum, [keyword, weight]) => sum + keywordCount(text, keyword) * weight * multiplier, 0);
  }

  function detectCategory({ name = "", description = "", titles = [] } = {}) {
    const cleanTitles = titles.map(clean).filter(Boolean).slice(0, TARGET_COUNT);
    const scores = CATEGORY_RULES.map((rule) => {
      const nameScore = categorySignalScore(name, rule.keywords, 0.75);
      const descriptionScore = categorySignalScore(description, rule.keywords, 1.5);
      let titleScore = 0;
      let matchedTitles = 0;
      for (const title of cleanTitles) {
        const score = categorySignalScore(title, rule.keywords, 2.5);
        if (score > 0) matchedTitles += 1;
        titleScore += Math.min(score, 30);
      }
      const repetitionBonus = matchedTitles >= 6 ? 24 : matchedTitles >= 3 ? 12 : matchedTitles >= 2 ? 5 : 0;
      return {
        category: rule.category,
        score: nameScore + descriptionScore + titleScore + repetitionBonus,
        matchedTitles,
      };
    }).sort((a, b) => b.score - a.score || b.matchedTitles - a.matchedTitles);
    return scores[0]?.score >= 5 ? scores[0].category : "其他";
  }

  function scoreCategory(text) {
    return detectCategory({ description: text });
  }

  function hasAny(text, keywords) {
    return keywords.some((keyword) => keywordCount(text, keyword) > 0);
  }

  function matchedLabels(text, rules, limit = 4) {
    return rules
      .filter(([, keywords]) => hasAny(text, keywords))
      .map(([label]) => label)
      .slice(0, limit);
  }

  function chineseList(items, fallback) {
    const unique = [...new Set(items.filter(Boolean))];
    return unique.length ? unique.join("、") : fallback;
  }

  function detectedVehicle(text) {
    const models = [
      ["Honda Element", ["honda element"]],
      ["Toyota Sienna", ["toyota sienna", "sienna camper"]],
      ["Subaru Outback", ["subaru outback", "outback camper"]],
      ["Ford Transit", ["ford transit", "transit van"]],
      ["Mercedes Sprinter", ["mercedes sprinter", "sprinter van"]],
      ["Jeep", ["jeep wrangler", "jeep gladiator", "jeep camper"]],
    ];
    return models.find(([, keywords]) => hasAny(text, keywords))?.[0] || "";
  }

  function contentProfile(category, corpus) {
    const text = clean(corpus).toLowerCase();
    const vehicle = detectedVehicle(text);
    const isCompactCamper = hasAny(text, [
      "honda element", "micro camper", "mini camper", "compact camper", "camper conversion",
      "car camping build", "suv camper", "camper build", "element camper", "rear kitchen",
      "trunk kitchen", "tailgate kitchen", "sleeping platform",
    ]);

    if (isCompactCamper) {
      const topics = matchedLabels(text, [
        ["车载供电", ["power station", "solar", "battery", "inverter", "electrical", "车载供电"]],
        ["后备箱厨房", ["rear kitchen", "trunk kitchen", "tailgate kitchen", "camp kitchen", "后备箱厨房"]],
        ["车尾自行车架", ["bike rack", "bicycle rack", "hitch rack", "自行车架"]],
        ["车载冰箱测评", ["car fridge", "portable fridge", "12v fridge", "refrigerator", "车载冰箱"]],
        ["车内床铺", ["sleeping platform", "camper bed", "folding bed", "床铺"]],
        ["收纳系统", ["storage system", "drawer system", "organizer", "收纳"]],
        ["车边帐与遮阳系统", ["awning", "car tent", "tailgate tent", "车边帐"]],
      ]);
      const focus = vehicle
        ? `专注于${vehicle}等车型的紧凑型露营车改造`
        : "专注于小型汽车和 SUV 的紧凑型露营车改造";
      return {
        identity: "微型房车DIY改装与装备实测博主",
        focus,
        topics: chineseList(topics, "空间布局、车载装备与露营改装方案"),
        trait: "动手实用属性强",
      };
    }

    if (category === "户外露营") {
      const scenes = matchedLabels(text, [
        ["独自露营", ["solo camping", "solo camp"]],
        ["雨雪露营", ["rain camping", "snow camping", "storm camping", "heavy rain", "winter camping"]],
        ["热帐篷露营", ["hot tent", "wood stove tent"]],
        ["卡车露营", ["truck camping", "pickup camping"]],
        ["离网生活", ["off grid", "off-grid"]],
        ["野外生存", ["bushcraft", "survival", "backcountry"]],
      ]);
      const topics = matchedLabels(text, [
        ["帐篷搭建", ["tent", "shelter"]],
        ["露营装备", ["camping gear", "outdoor gear", "equipment", "setup"]],
        ["野外烹饪", ["camp cooking", "outdoor cooking", "cook", "stove"]],
        ["营地生活", ["campsite", "camp life", "cabin"]],
      ]);
      return {
        identity: "户外露营与装备体验博主",
        focus: `专注于${chineseList(scenes, "真实户外露营场景")}`,
        topics: chineseList(topics, "营地搭建、户外装备与野外生活"),
        trait: "场景化体验和实用参考价值突出",
      };
    }

    if (category === "房车旅行") {
      const topics = matchedLabels(text, [
        ["房车空间布局", ["layout", "interior", "floor plan", "inside"]],
        ["拖挂房车实测", ["travel trailer", "trailer review", "towable"]],
        ["露营车DIY改装", ["camper conversion", "rv renovation", "van build", "camper build"]],
        ["供电与水路系统", ["solar", "battery", "power", "plumbing", "water system"]],
        ["营地旅行", ["road trip", "campground", "rv travel"]],
        ["全时房车生活", ["full time rv", "full-time rv", "rv living", "van life", "vanlife"]],
        ["房车装备升级", ["upgrade", "modification", "rv gear", "accessories"]],
      ]);
      return {
        identity: "房车旅行与装备实测博主",
        focus: "专注于房车体验、旅行场景与车辆功能评测",
        topics: chineseList(topics, "车型体验、空间功能与旅行装备"),
        trait: "购买参考和场景展示价值较强",
      };
    }

    if (category === "钓鱼") {
      const topics = matchedLabels(text, [
        ["路亚技巧", ["lure", "bass", "casting"]],
        ["淡水钓鱼", ["lake", "river", "trout", "freshwater"]],
        ["海钓", ["saltwater", "ocean", "offshore", "sea fishing"]],
        ["钓具实测", ["rod", "reel", "tackle", "gear review"]],
      ]);
      return {
        identity: "钓鱼技巧与钓具实测博主",
        focus: "专注于真实垂钓过程、技巧分享与装备体验",
        topics: chineseList(topics, "垂钓技巧、鱼情记录与钓具测评"),
        trait: "垂直度高，适合钓具和户外用品场景合作",
      };
    }

    if (category === "狩猎") {
      const topics = matchedLabels(text, [
        ["弓猎", ["bowhunt", "archery", "compound bow"]],
        ["鹿猎", ["deer", "whitetail"]],
        ["野外追踪", ["tracking", "scouting", "trail camera"]],
        ["狩猎装备", ["hunting gear", "bow review", "broadhead"]],
      ]);
      return {
        identity: "狩猎技巧与户外装备博主",
        focus: "专注于狩猎实战、射箭技巧与野外行动",
        topics: chineseList(topics, "狩猎过程、射箭训练与装备实测"),
        trait: "专业场景鲜明，受众兴趣集中",
      };
    }

    if (category === "越野") {
      const topics = matchedLabels(text, [
        ["四驱越野", ["4x4", "four wheel drive", "off road"]],
        ["车辆改装", ["build", "upgrade", "lift kit", "suspension"]],
        ["穿越路线", ["trail", "overland", "expedition"]],
        ["救援装备", ["winch", "recovery gear", "traction board"]],
      ]);
      return {
        identity: "越野改装与户外穿越博主",
        focus: "专注于四驱车辆、改装方案和真实路况体验",
        topics: chineseList(topics, "车辆改装、越野路线与户外装备"),
        trait: "车辆场景和装备展示能力强",
      };
    }

    if (category === "电动自行车") {
      const topics = matchedLabels(text, [
        ["整车测评", ["review", "test", "first ride"]],
        ["续航测试", ["range test", "battery range", "miles"]],
        ["通勤体验", ["commute", "city ride", "urban"]],
        ["改装配件", ["upgrade", "accessories", "rack", "conversion kit"]],
      ]);
      return {
        identity: "电动自行车测评与骑行博主",
        focus: "专注于电动自行车性能、骑行场景与产品体验",
        topics: chineseList(topics, "整车体验、续航表现与实用配件"),
        trait: "产品演示直观，适合功能型产品合作",
      };
    }

    if (category === "科技数码") {
      const topics = matchedLabels(text, [
        ["手机与移动设备", ["phone", "smartphone", "iphone", "android"]],
        ["电脑与生产力工具", ["laptop", "computer", "pc", "productivity"]],
        ["影像设备", ["camera", "lens", "gimbal", "microphone"]],
        ["AI工具", ["artificial intelligence", "ai tool", "chatgpt"]],
        ["智能家居", ["smart home", "home automation"]],
      ]);
      return {
        identity: "科技产品测评与应用体验博主",
        focus: "专注于消费电子、数码工具和真实使用体验",
        topics: chineseList(topics, "新品体验、功能测试与使用建议"),
        trait: "产品信息密度高，实测和购买参考属性强",
      };
    }

    if (category === "汽车摩托") {
      const topics = matchedLabels(text, [
        ["车型评测", ["car review", "test drive", "vehicle review"]],
        ["车辆改装", ["modification", "upgrade", "build"]],
        ["维修保养", ["repair", "maintenance", "service"]],
        ["驾驶体验", ["driving", "road test", "ride"]],
      ]);
      return {
        identity: "汽车摩托体验与改装博主",
        focus: "专注于车辆体验、性能展示和实用改装",
        topics: chineseList(topics, "车型体验、驾驶场景与车辆装备"),
        trait: "产品植入场景明确，实用属性较强",
      };
    }

    const genericProfiles = {
      "家庭生活": ["家庭生活与居家好物博主", "专注于家庭日常、居家场景和实用产品分享", "生活记录、亲子互动与家居用品", "内容亲和自然，适合生活消费类产品种草"],
      "工具装备": ["工具装备实测与DIY博主", "专注于工具使用、项目制作和装备性能验证", "工具测试、动手项目与使用技巧", "操作展示清晰，实用决策价值强"],
      "运动健身": ["运动健身与训练分享博主", "专注于训练方法、运动过程和装备体验", "训练动作、体能提升与运动装备", "内容目标明确，适合运动健康类合作"],
      "美妆时尚": ["美妆时尚与产品体验博主", "专注于妆容、护肤和日常穿搭", "产品试用、效果展示与搭配建议", "视觉呈现直观，种草属性较强"],
      "生活方式": ["生活方式与日常体验博主", "专注于真实生活场景和消费体验分享", "日常记录、旅行体验与实用好物", "内容自然易懂，适合场景化产品曝光"],
    };
    const genericTopicRules = {
      "家庭生活": [["亲子育儿", ["parenting", "motherhood", "mom life", "kids", "育儿", "亲子"]], ["家庭日常", ["family vlog", "family life", "家庭日常"]], ["家居整理", ["home organization", "declutter", "cleaning", "收纳"]], ["家庭旅行", ["family travel", "road trip with kids", "亲子旅行"]]],
      "工具装备": [["木工制作", ["woodworking", "woodshop", "木工"]], ["工具实测", ["tool review", "power tools", "hand tools", "工具测评"]], ["维修项目", ["repair", "fix", "maintenance", "维修"]], ["DIY制作", ["diy project", "build", "make", "制作"]]],
      "运动健身": [["力量训练", ["strength training", "weight training", "bodybuilding", "力量训练"]], ["居家训练", ["home workout", "居家健身"]], ["跑步与耐力", ["running", "marathon", "cardio", "跑步"]], ["运动装备", ["fitness gear", "shoes review", "运动装备"]]],
      "美妆时尚": [["妆容教程", ["makeup tutorial", "makeup look", "妆容"]], ["护肤体验", ["skincare", "skin care", "护肤"]], ["产品测评", ["beauty review", "first impressions", "产品测评"]], ["日常穿搭", ["outfit", "fashion haul", "穿搭"]]],
      "生活方式": [["旅行记录", ["travel vlog", "trip", "旅行"]], ["美食烹饪", ["cooking", "recipe", "food", "烹饪", "美食"]], ["极简生活", ["minimalism", "declutter", "极简"]], ["日常Vlog", ["daily vlog", "day in my life", "日常记录"]]],
    };
    const fallback = genericProfiles[category] || [
      "垂直内容创作者",
      "围绕个人经验和近期主题持续创作",
      "实际体验、过程记录与观点分享",
      "内容定位需结合更多近期作品进一步确认",
    ];
    const dynamicTopics = matchedLabels(text, genericTopicRules[category] || []);
    return {
      identity: fallback[0],
      focus: fallback[1],
      topics: chineseList(dynamicTopics, fallback[2]),
      trait: fallback[3],
    };
  }

  function buildAnalysis({ category, titles = [], description = "" }) {
    const profile = contentProfile(category || "其他", `${description} ${titles.filter(Boolean).join(" ")}`);
    return `${profile.identity}，${profile.focus}。内容包含${profile.topics}，${profile.trait}。`;
  }

  function rowFromData(data) {
    return IC.tsv.serialize({
      ...data,
      platform: data.platform || currentPlatform(),
    }, creatorExportColumns);
  }

  function applyCreatorExportColumns(settings) {
    const profile = settings && settings.exportColumns
      ? settings.exportColumns.creator
      : undefined;
    creatorExportColumns = IC.exportColumns.validateConfig("creator", profile);
  }

  async function refreshCreatorExportColumns() {
    const settings = await IC.storage?.getSettings?.();
    applyCreatorExportColumns(settings);
    return creatorExportColumns;
  }

  async function waitFor(condition, timeout = 7000, interval = 250) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const result = condition();
      if (result) return result;
      await sleep(interval);
    }
    return null;
  }

  // YouTube
  function isYouTubeChannelPage() {
    if (currentPlatform() !== "YT") return false;
    return /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)/.test(location.pathname);
  }

  function youtubePageType() {
    if (!isYouTubeChannelPage()) return "Other";
    const selectedTab = document.querySelector(
      '[aria-selected="true"] a[href], tp-yt-paper-tab[selected] a[href], yt-tab-shape[tab-selected] a[href]',
    );
    return IC.youtubeDomSampler.detectPageType(
      location.pathname,
      selectedTab?.getAttribute("href") || selectedTab?.href || "",
    );
  }

  function youtubeChannelRootUrl() {
    const parts = location.pathname.split("/").filter(Boolean);
    let path = "";
    if (parts[0]?.startsWith("@")) path = `/${parts[0]}`;
    else if (["channel", "c", "user"].includes(parts[0]) && parts[1]) path = `/${parts[0]}/${parts[1]}`;
    if (path) return `${location.origin}${path}`;
    const canonical = document.querySelector('link[rel="canonical"]')?.href || location.href.split("?")[0];
    return clean(canonical)
      .replace(/\/(videos|shorts|streams|playlists|community|featured|about|channels)(\/.*)?$/i, "")
      .replace(/\/$/, "");
  }

  function youtubeHandleFromPage() {
    const candidates = [
      location.pathname.split("/").filter(Boolean)[0] || "",
      document.querySelector('link[rel="canonical"]')?.href || "",
      youtubeHeader()?.querySelector('a[href*="/@"]')?.href || "",
    ];
    for (const candidate of candidates) {
      let decoded = String(candidate);
      try { decoded = decodeURIComponent(decoded); } catch { /* Keep the original value. */ }
      const match = decoded.match(/(?:youtube\.com\/)?@([^/?#&\s]{3,100})/i);
      if (match) return `@${match[1]}`;
    }
    return "";
  }

  function youtubeLegacyUsernameFromPage() {
    const parts = location.pathname.split("/").filter(Boolean);
    return parts[0]?.toLowerCase() === "user" ? clean(parts[1]) : "";
  }

  function youtubeChannelIdFromPage() {
    const candidates = [
      location.pathname,
      document.querySelector('meta[itemprop="channelId"]')?.content || "",
      document.querySelector('meta[name="channelId"]')?.content || "",
      document.querySelector('link[rel="canonical"]')?.href || "",
      youtubeHeader()?.querySelector('a[href*="/channel/UC"]')?.href || "",
      youtubeHeader()?.outerHTML || "",
    ];
    for (const candidate of candidates) {
      const match = String(candidate).match(/(?:channel\/|channelId["'=:\s]+)(UC[A-Za-z0-9_-]{20,})/i);
      if (match) return match[1];
      const direct = String(candidate).match(/^(UC[A-Za-z0-9_-]{20,})$/);
      if (direct) return direct[1];
    }
    return "";
  }

  function normalizeYouTubeCustomUrl(customUrl) {
    const value = clean(customUrl);
    if (!value) return "";
    if (/^https?:\/\//i.test(value)) {
      try {
        const parsed = new URL(value);
        return parsed.pathname.split("/").filter(Boolean)[0] || "";
      } catch {
        return value;
      }
    }
    return value.replace(/^\/+/, "").replace(/\/+$/, "");
  }

  function youtubePreferredChannelUrl(apiChannel, fallbackUrl) {
    const customUrl = normalizeYouTubeCustomUrl(apiChannel?.customUrl);
    if (customUrl.startsWith("@")) return `https://www.youtube.com/${customUrl}`;
    if (fallbackUrl) return fallbackUrl;
    return apiChannel?.channelId ? `https://www.youtube.com/channel/${apiChannel.channelId}` : "";
  }

  function formatInteger(number) {
    return Number.isFinite(number) && number >= 0 ? Math.round(number).toLocaleString("en-US") : "";
  }

  function youtubeApiLookupInput() {
    const handle = youtubeHandleFromPage();
    const username = youtubeLegacyUsernameFromPage();
    return {
      // URL identifiers are authoritative and avoid accidentally selecting a signed-in user's channel link.
      channelId: handle || username ? "" : youtubeChannelIdFromPage(),
      handle,
      username,
    };
  }

  function youtubeApiStatus(apiResult) {
    if (apiResult?.ok) {
      if (apiResult.cached) return `已连接（API 缓存，${apiResult.videos?.length || 0} 条视频）`;
      if (Array.isArray(apiResult.videos)) {
        return `已连接（频道及 ${apiResult.videos.length} 条近期视频）`;
      }
      return "已连接（API 频道数据）";
    }
    return apiResult?.message || "未连接，已使用页面数据。";
  }

  function youtubeHeader() {
    return (
      document.querySelector("yt-page-header-view-model") ||
      document.querySelector("ytd-page-header-renderer") ||
      document.querySelector("ytd-c4-tabbed-header-renderer") ||
      document.querySelector("yt-page-header-renderer") ||
      document.querySelector("#page-header") ||
      document.querySelector("#channel-header")
    );
  }

  function youtubeHeaderText() {
    return textOf(youtubeHeader());
  }

  function youtubeName() {
    const header = youtubeHeader();
    const candidates = [
      header?.querySelector("h1"),
      header?.querySelector("yt-dynamic-text-view-model h1 span"),
      header?.querySelector("yt-formatted-string.ytd-channel-name"),
      header?.querySelector("#channel-name #text"),
    ];
    const name = candidates.map(textOf).find(Boolean);
    return name || clean(getMeta("og:title") || document.title.replace(/\s*-\s*YouTube\s*$/i, ""));
  }

  function youtubeSubscribers() {
    const sources = [youtubeHeaderText(), getMeta("og:description"), getMeta("description")];
    const patterns = [
      /([\d.,]+\s*[KkMmBb万亿]?)\s+subscribers/i,
      /([\d.,]+\s*[KkMmBb万亿]?)\s*位订阅者/,
    ];
    for (const source of sources) {
      for (const pattern of patterns) {
        const match = source.match(pattern);
        if (match) return parseMetricCount(match[1]);
      }
    }
    return 0;
  }

  function youtubePublicDescription() {
    const header = youtubeHeader();
    const nativeSelectors = [
      "#description",
      "#description-container",
      'yt-attributed-string[slot="description"]',
      '[data-content-type="description"]',
    ];
    const nativeTexts = nativeSelectors
      .map((selector) => textOf(header?.querySelector(selector)))
      .filter((value) => value.length >= 10);
    const aboutText = textOf(document.querySelector("ytd-channel-about-metadata-renderer #description"));
    const values = [
      ...nativeTexts,
      aboutText,
      getMeta("og:description"),
      getMeta("description"),
    ].map(clean).filter(Boolean);
    return [...new Set(values)].join(" ").slice(0, 2200);
  }

  async function youtubeDescriptionAndEmail() {
    let text = youtubePublicDescription();
    let email = findEmailInText(text);
    const header = youtubeHeader();
    const button = [...(header?.querySelectorAll("button, a, [role='button']") || [])].find((node) => {
      const label = clean([textOf(node), node.getAttribute("aria-label"), node.getAttribute("title")].join(" ")).toLowerCase();
      return /\.\.\.more|more|about|简介|更多/.test(label);
    });
    if (button) {
      button.click();
      const dialog = await waitFor(() =>
        [...document.querySelectorAll("[role='dialog'], tp-yt-paper-dialog")].find((node) => textOf(node).length > 50),
      2200, 150);
      if (dialog) {
        text = clean(`${text} ${textOf(dialog)}`).slice(0, 3200);
        email = findEmailInText(text);
        const closeButton = [...dialog.querySelectorAll("button, [role='button']")].find((node) => {
          const label = clean([textOf(node), node.getAttribute("aria-label"), node.getAttribute("title")].join(" "));
          return /^(close|done|关闭|完成)$/i.test(label);
        });
        closeButton?.click();
      }
    }
    return { description: text, email };
  }

  function isBadYouTubeCard(card, source) {
    const text = textOf(card).toLowerCase();
    const href = card.querySelector(
      "a[href*='/watch?v='], a[href*='/shorts/']",
    )?.href || card.querySelector("a[href]")?.href || "";
    if (/sponsored|广告/.test(text)) return true;
    if (/playlist|播放列表/i.test(text) || href.includes("list=") || href.includes("/playlist")) return true;
    if (/live now|upcoming|premiere|streamed|直播回放/i.test(text)) return true;
    if (source === "Videos" && href.includes("/shorts/")) return true;
    if (source === "Shorts" && href && !href.includes("/shorts/")) return true;
    return false;
  }

  function youtubeCards(source) {
    const anchorSelector = source === "Shorts"
      ? "a[href*='/shorts/']"
      : "a[href*='/watch?v=']";
    const cardSelector = [
      "yt-lockup-view-model",
      "ytm-shorts-lockup-view-model-v2",
      "ytm-shorts-lockup-view-model",
      "ytd-shorts-lockup-view-model",
      "ytd-rich-grid-media",
      "ytd-rich-grid-slim-media",
      "ytd-grid-video-renderer",
      "ytd-video-renderer",
      "ytd-rich-item-renderer",
      "ytd-reel-item-renderer",
    ].join(", ");
    const scope = document.querySelector("ytd-browse #contents") || document;
    const cards = [];
    const seen = new Set();
    for (const anchor of scope.querySelectorAll(anchorSelector)) {
      const href = anchor.getAttribute("href") || anchor.href || "";
      if (!IC.youtubeDomSampler.hrefMatchesSource(href, source)) continue;
      const card = anchor.closest(cardSelector) || anchor.parentElement;
      if (!card || seen.has(card) || card.closest('[aria-hidden="true"]')) continue;
      seen.add(card);
      if (!isBadYouTubeCard(card, source)) cards.push(card);
    }
    return cards;
  }

  function cardTitle(card) {
    const titleNode =
      card.querySelector("#video-title") ||
      card.querySelector("a#video-title-link") ||
      card.querySelector("h3") ||
      card.querySelector("[class*='title']") ||
      card.querySelector("a[href*='/watch']") ||
      card.querySelector("a[href*='/shorts']");
    return clean(titleNode?.getAttribute("title") || titleNode?.getAttribute("aria-label") || textOf(titleNode) || textOf(card).split(" views")[0]);
  }

  function extractViewCountFromCard(card, source) {
    const trustedSelectors = [
      "#metadata-line span",
      "span.inline-metadata-item",
      ".metadata-line span",
      "yt-content-metadata-view-model span",
      "[class*='metadata-row'] span",
      "[class*='metadata-text']",
      "#view-count",
      "[class*='view-count']",
      ...(source === "Shorts" ? [
        "[class*='ShortsLockupViewModelHostMetadataSubhead']",
        "[class*='shortsLockupViewModelHostMetadataSubhead']",
        "[class*='shorts-lockup'] [class*='metadata']",
      ] : []),
    ].join(", ");
    const candidates = [
      ...[...card.querySelectorAll(trustedSelectors)].map((node) => ({
        text: textOf(node),
        trusted: true,
      })),
      ...[...card.querySelectorAll("[aria-label], [title]")].flatMap((node) => [
        { text: node.getAttribute("aria-label") || "", trusted: false },
        { text: node.getAttribute("title") || "", trusted: false },
      ]),
      { text: textOf(card), trusted: false },
    ];
    return IC.youtubeDomSampler.parseViewCandidates(candidates);
  }

  function youtubeCardIdentity(card) {
    const anchor = card.querySelector(
      "a[href*='/watch?v='], a[href*='/shorts/']",
    );
    const href = anchor?.getAttribute("href") || anchor?.href || "";
    if (!href) return "";
    try {
      const url = new URL(href, location.origin);
      const videoId = url.searchParams.get("v");
      if (videoId) return `watch:${videoId}`;
      const shortId = url.pathname.match(/\/shorts\/([^/?#]+)/i)?.[1];
      if (shortId) return `shorts:${shortId}`;
      return `${url.pathname}${url.search}`;
    } catch {
      return href.split("#")[0];
    }
  }

  function dedupeYouTubeItems(items, limit = TARGET_COUNT) {
    const seen = new Set();
    const result = [];
    for (const item of items) {
      if (!Number.isFinite(item?.views)) continue;
      const key = item.key || `${String(item.title || "").toLowerCase()}|${item.views}`;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push(item);
      if (result.length >= limit) break;
    }
    return result;
  }

  function dedupeYouTubeTitles(items, limit = TARGET_COUNT) {
    const seen = new Set();
    const result = [];
    for (const item of items) {
      const title = clean(item?.title);
      if (!title) continue;
      const key = item.key || title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(item);
      if (result.length >= limit) break;
    }
    return result;
  }

  function currentYouTubeItems(source) {
    return dedupeYouTubeItems(
      youtubeCards(source).map((card) => ({
        key: youtubeCardIdentity(card),
        title: cardTitle(card),
        views: extractViewCountFromCard(card, source),
        url: card.querySelector(source === "Shorts" ? "a[href*='/shorts/']" : "a[href*='/watch?v=']")?.href || "",
      })),
    );
  }

  function currentYouTubeTitleSamples(source) {
    return dedupeYouTubeTitles(
      youtubeCards(source).map((card) => ({
        key: youtubeCardIdentity(card),
        title: cardTitle(card),
        views: extractViewCountFromCard(card, source),
      })),
    );
  }

  async function collectYouTubeItems(source) {
    await waitFor(() => youtubeCards(source).length > 0, 8000);
    let lastCount = 0;
    let idle = 0;
    for (let i = 0; i < 12; i += 1) {
      const items = currentYouTubeItems(source);
      setNote(`当前来源：${source}，已识别 ${items.length}/${TARGET_COUNT} 个播放量...`);
      if (items.length >= TARGET_COUNT) return items;
      const before = document.documentElement.scrollHeight;
      window.scrollBy({ top: Math.round(window.innerHeight * 0.85), behavior: "smooth" });
      await sleep(750);
      const count = youtubeCards(source).length;
      idle = count === lastCount && document.documentElement.scrollHeight === before ? idle + 1 : 0;
      lastCount = count;
      if (idle >= 3) break;
    }
    return currentYouTubeItems(source);
  }

  function youtubeAnalysisCategory(result) {
    const labels = {
      "Outdoor/Camping": "户外露营",
      "Outdoor/Hiking": "徒步",
      "Outdoor/Survival": "荒野生存",
      "Outdoor/Fishing": "钓鱼",
      "Outdoor/Hunting": "狩猎",
      "Technology/AI": "人工智能",
      "Technology/Coding": "编程开发",
      "Technology/Gadgets": "科技数码",
      "Automotive/Ebike": "电动自行车",
      "Automotive/EV": "电动汽车",
      "Automotive/Motorcycle": "汽车摩托",
      "Automotive/Cars": "汽车改装",
      "Lifestyle/Homestead": "农场生活",
      "Lifestyle/Travel": "旅行生活",
      "Lifestyle/Family": "家庭生活",
      "Lifestyle/Daily Vlog": "生活方式",
      "Fitness/Workout": "运动健身",
      "Fitness/Sports": "体育运动",
      "Gaming/General Gaming": "游戏",
      "Other/Insufficient Evidence": "其他",
    };
    return labels[`${result?.category}/${result?.subCategory}`]
      || result?.subCategoryLabel
      || result?.categoryLabel
      || "";
  }

  function recentVideoDetails(videos = []) {
    return videos.slice(0, 50).map((video) => {
      const date = clean(video?.publishedAt).slice(0, 10);
      const views = Number.isFinite(video?.viewCount)
        ? compactNumber(video.viewCount)
        : Number.isFinite(video?.views)
          ? compactNumber(video.views)
          : "";
      return [date, views, clean(video?.title)].filter(Boolean).join(" · ");
    }).filter(Boolean).join("\n");
  }

  async function captureYouTube() {
    setCaptureProgress("正在识别频道");
    if (!isYouTubeChannelPage()) {
      return makeIdleData("YT", "请打开 YouTube 创作者频道页。");
    }

    const settings = await IC.storage.getSettings().catch(
      () => IC.storage.validateSettings(),
    );
    const type = youtubePageType();
    await waitFor(() => youtubeHeader() && youtubeName(), 8000);

    setCaptureProgress("正在获取 API 数据");
    const useApi = settings.capture.youtubeApiChannel
      || settings.capture.youtubeRecentVideos;
    const apiPromise = useApi
      ? (
        settings.capture.youtubeRecentVideos
          ? IC.youtubeClient.getChannelAnalysis({
            ...youtubeApiLookupInput(),
            includeComments: settings.capture.youtubeComments,
          })
          : IC.youtubeClient.getChannel(youtubeApiLookupInput())
      )
      : Promise.resolve({
        ok: false,
        code: "API_DISABLED",
        message: "已在设置中关闭 YouTube API 数据。",
        videos: [],
      });
    const [about, apiResult] = await Promise.all([
      youtubeDescriptionAndEmail(),
      apiPromise,
    ]);
    const apiChannel = apiResult?.ok ? apiResult.channel : null;

    setCaptureProgress("正在分析视频");
    const sourceKind = type === "Shorts" ? "Shorts" : type === "Videos" ? "Videos" : "";
    const source = sourceKind === "Shorts" ? "YouTube Shorts" : sourceKind === "Videos" ? "YouTube Videos" : "";
    const shortsEnabled = sourceKind !== "Shorts"
      || settings.capture.youtubeShortsDom;
    const items = sourceKind && shortsEnabled
      ? await collectYouTubeItems(sourceKind)
      : [];
    const domSubscribers = youtubeSubscribers();
    const apiSubscribers = apiChannel && !apiChannel.hiddenSubscriberCount
      ? apiChannel.subscriberCount
      : 0;
    const description = [...new Set([
      clean(apiChannel?.description),
      clean(about.description),
    ].filter(Boolean))].join("\n");
    const domChannelUrl = youtubeChannelRootUrl();
    const data = buildCapturedData({
      platform: "YT",
      name: clean(apiChannel?.title) || youtubeName(),
      channelUrl: youtubePreferredChannelUrl(apiChannel, domChannelUrl),
      followers: apiSubscribers || domSubscribers,
      email: about.email || findEmailInText(apiChannel?.description || ""),
      source,
      items,
      description,
      warnings: [
        apiResult?.ok || apiResult?.code === "API_DISABLED" ? "" : youtubeApiStatus(apiResult),
        apiResult?.warning || "",
        source ? "" : "当前不是 Videos 或 Shorts 页面，平均观看未计算。",
        sourceKind === "Shorts" && !shortsEnabled ? "已在设置中关闭 YouTube Shorts 页面样本抓取。" : "",
        source && !items.length ? "未识别到视频播放量，请切换到 Videos 或 Shorts 页面后重新抓取。" : "",
        source && items.length > 0 && items.length < TARGET_COUNT ? "当前页面视频数据不足，请滚动页面加载更多后重新抓取。" : "",
      ],
    });
    data.apiStatus = youtubeApiStatus(apiResult);
    data.channelId = clean(apiChannel?.channelId) || youtubeChannelIdFromPage();
    data.customUrl = normalizeYouTubeCustomUrl(apiChannel?.customUrl) || youtubeHandleFromPage();
    data.country = clean(apiChannel?.country);
    data.channelVideoCount = apiChannel ? formatInteger(apiChannel.videoCount) : "";
    data.totalViews = apiChannel ? formatInteger(apiChannel.viewCount) : "";
    data.channelDescription = description;
    data.createdAt = clean(apiChannel?.publishedAt).slice(0, 10);
    data.dataSource = apiResult?.ok
      ? "YouTube API + 页面 DOM"
      : "YouTube 页面 DOM";

    const apiVideos = settings.capture.youtubeRecentVideos
      && Array.isArray(apiResult?.videos)
      ? apiResult.videos
      : [];
    const vidiqEvidence = IC.youtubePageEvidence.collectVidiqEvidence(document);
    const analysisComments = apiVideos
      .flatMap((video) => Array.isArray(video?.comments) ? video.comments : [])
      .slice(0, 30);
    const analysisVideos = apiVideos.length
      ? apiVideos
      : sourceKind ? currentYouTubeTitleSamples(sourceKind).map((item) => ({
        title: item.title,
        description: "",
        viewCount: item.views,
        publishedAt: "",
      })) : [];
    data.recentVideoDetails = recentVideoDetails(
      sourceKind && items.length ? items : apiVideos,
    );

    if (settings.capture.youtubeLocalAnalysis) {
      setCaptureProgress("正在生成本地智能分析");
      const validViews = items
        .map((item) => item.views)
        .filter((value) => Number.isFinite(value));
      const averageViews = validViews.length
        ? validViews.reduce((sum, value) => sum + value, 0) / validViews.length
        : 0;
      const followers = apiSubscribers || domSubscribers;
      const ratingSample = {
        averageViews,
        followers,
        contentType: sourceKind.toLowerCase(),
        sampleCount: validViews.length,
      };
      const analysisResult = IC.youtubeAnalyzer.analyze({
        channel: {
          ...apiChannel,
          title: clean(apiChannel?.title) || youtubeName(),
          description,
          subscriberCount: followers,
        },
        videos: analysisVideos,
        comments: analysisComments,
        vidiqText: vidiqEvidence.text,
        ratingSample,
      });
      data.analysis = analysisResult.analysis;
      data.category = youtubeAnalysisCategory(analysisResult);
      data.subCategory = analysisResult.subCategoryLabel;
      data.confidence = `${Math.round(analysisResult.confidence * 100)}%`;
      data.audienceProfile = analysisResult.audienceProfile;
      data.matchScore = String(analysisResult.matchScore);
      data.matchProducts = analysisResult.matchProducts.join("、");
      data.matchReason = analysisResult.matchReason;
      data.analysisEvidence = analysisResult.evidenceSources.join("、");
      data.commentSampleCount = String(analysisComments.length);
      data.vidiqStatus = vidiqEvidence.available
        ? `已读取（${vidiqEvidence.signals.join("、") || "可见文本"}）`
        : "未检测到，不影响分析";
      data.contentPillars = analysisResult.contentPillars.join("、");
      data.riskFlags = analysisResult.riskFlags.join("；");
      if (vidiqEvidence.available || analysisComments.length) {
        data.dataSource = [
          data.dataSource,
          vidiqEvidence.available ? "vidIQ 可见数据" : "",
          analysisComments.length ? "公开视频评论" : "",
        ].filter(Boolean).join(" + ");
      }
    }

    data.row = rowFromData(data);
    setCaptureProgress("完成");
    return data;
  }

  // Instagram
  const INSTAGRAM_RESERVED_PATHS = new Set([
    "about", "accounts", "developer", "direct", "directory", "explore", "legal",
    "privacy", "reels", "stories", "web",
  ]);
  const INSTAGRAM_MEDIA_LINK_SELECTOR = 'a[href*="/reel/"], a[href*="/reels/"], a[href*="/p/"], a[href*="/tv/"]';

  // Instagram multi-source integration helpers
  const INSTAGRAM_BRIDGE_SOURCE = "influencer-capture-instagram-bridge";
  const INSTAGRAM_BRIDGE_VERSION = 1;
  const INSTAGRAM_BRIDGE_MAX_BYTES = 256 * 1024;
  const INSTAGRAM_BRIDGE_MAX_RECORDS = 256;
  const INSTAGRAM_BRIDGE_PROFILE_FIELDS = new Set([
    "username", "displayName", "bio", "email", "followers", "following", "posts",
  ]);
  const INSTAGRAM_INTEGRATION_RESERVED_PATHS = new Set([
    "about", "accounts", "developer", "direct", "directory", "explore", "legal",
    "privacy", "reel", "reels", "stories", "web", "p",
  ]);

  function normalizedInstagramPageUrl(value) {
    try {
      const url = new URL(String(value || ""));
      if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return "";
      url.search = "";
      url.hash = "";
      url.pathname = `/${url.pathname.split("/").filter(Boolean).join("/")}${url.pathname === "/" ? "" : "/"}`;
      return url.toString();
    } catch {
      return "";
    }
  }

  function instagramProfileIdentity(value) {
    const normalized = normalizedInstagramPageUrl(value);
    if (!normalized) return "";
    const parts = new URL(normalized).pathname.split("/").filter(Boolean);
    const first = decodeURIComponent(parts[0] || "").replace(/^@/, "").toLowerCase();
    if (!first || INSTAGRAM_INTEGRATION_RESERVED_PATHS.has(first)) return "";
    if (parts.length === 1 || (parts.length === 2 && parts[1].toLowerCase() === "reels")) return first;
    return "";
  }

  function instagramBridgePageMatches(messageUrl, currentUrl) {
    const messagePage = normalizedInstagramPageUrl(messageUrl);
    const currentPage = normalizedInstagramPageUrl(currentUrl);
    if (!messagePage || !currentPage) return false;
    if (messagePage === currentPage) return true;
    const messageIdentity = instagramProfileIdentity(messagePage);
    return !!messageIdentity && messageIdentity === instagramProfileIdentity(currentPage);
  }

  function serializedByteLength(value) {
    try {
      const serialized = JSON.stringify(value);
      return typeof TextEncoder === "function"
        ? new TextEncoder().encode(serialized).byteLength
        : unescape(encodeURIComponent(serialized)).length;
    } catch {
      return Number.POSITIVE_INFINITY;
    }
  }

  function instagramEvidenceKey(item) {
    return [
      item.field,
      item.value,
      item.source,
      item.mediaId,
      item.url,
      item.username,
      item.raw,
    ].join("\u0001");
  }

  function instagramMediaIdentityKeys(item) {
    const keys = new Set();
    const mediaId = String(item?.mediaId || "").trim();
    if (mediaId) keys.add(`id:${mediaId}`);
    try {
      const url = new URL(String(item?.url || ""));
      if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return keys;
      const parts = url.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
      const marker = parts.findIndex((part) => /^(?:reel|reels|p|tv)$/i.test(part));
      const code = marker >= 0 ? parts[marker + 1] || "" : "";
      if (code) {
        keys.add(`id:${code}`);
        keys.add(`path:${/^(?:reel|reels)$/i.test(parts[marker]) ? "reel" : "post"}:${code}`);
      }
    } catch {
      // Invalid URLs contribute no identity key.
    }
    return keys;
  }

  function instagramMediaIdentitySet(items) {
    const identities = new Set();
    for (const item of items || []) {
      for (const key of instagramMediaIdentityKeys(item)) identities.add(key);
    }
    return identities;
  }

  function instagramMediaMatches(item, identities) {
    for (const key of instagramMediaIdentityKeys(item)) {
      if (identities.has(key)) return true;
    }
    return false;
  }

  function instagramEvidenceIsPinned(item, pinnedUrls = new Set(), pinnedMediaIds = new Set()) {
    const pinned = instagramMediaIdentitySet([
      ...Array.from(pinnedUrls || [], (url) => ({ url })),
      ...Array.from(pinnedMediaIds || [], (mediaId) => ({ mediaId })),
    ]);
    return instagramMediaMatches(item, pinned);
  }

  function createBridgeEvidenceBuffer({
    windowObject = globalThis.window,
    locationObject = globalThis.location,
    resolver = IC.instagramResolver,
    maxBytes = INSTAGRAM_BRIDGE_MAX_BYTES,
    maxRecords = INSTAGRAM_BRIDGE_MAX_RECORDS,
  } = {}) {
    let routeUrl = normalizedInstagramPageUrl(locationObject?.href);
    let records = [];
    let destroyed = false;

    function syncRoute() {
      const current = normalizedInstagramPageUrl(locationObject?.href);
      if (current !== routeUrl) {
        routeUrl = current;
        records = [];
      }
      return current;
    }

    function reset() {
      routeUrl = normalizedInstagramPageUrl(locationObject?.href);
      records = [];
    }

    function handleMessage(event) {
      if (destroyed || event?.source !== windowObject) return;
      const currentUrl = syncRoute();
      const message = event.data;
      if (
        !message
        || typeof message !== "object"
        || message.source !== INSTAGRAM_BRIDGE_SOURCE
        || message.version !== INSTAGRAM_BRIDGE_VERSION
        || message.type !== "evidence"
        || !Array.isArray(message.evidence)
        || !instagramBridgePageMatches(message.pageUrl, currentUrl)
        || serializedByteLength(message) > maxBytes
      ) return;

      const currentIdentity = instagramProfileIdentity(currentUrl);
      const next = [];
      for (const candidate of message.evidence) {
        const sanitized = resolver?.sanitizeEvidence?.(candidate);
        if (!sanitized) continue;
        if (sanitized.source !== "response" && sanitized.source !== "bootstrap") continue;
        const evidenceIdentity = String(sanitized.username || "").replace(/^@/, "").toLowerCase();
        const usernameValue = sanitized.field === "username"
          ? String(sanitized.value || "").replace(/^@/, "").toLowerCase()
          : "";
        const profileIdentity = usernameValue || evidenceIdentity;
        if (
          currentIdentity
          && ((INSTAGRAM_BRIDGE_PROFILE_FIELDS.has(sanitized.field) && profileIdentity !== currentIdentity)
            || (evidenceIdentity && evidenceIdentity !== currentIdentity))
        ) continue;
        next.push(sanitized);
      }

      const merged = new Map(records.map((item) => [instagramEvidenceKey(item), item]));
      for (const item of next) merged.set(instagramEvidenceKey(item), item);
      records = [...merged.values()].slice(-Math.max(1, Math.floor(maxRecords)));
    }

    function snapshot() {
      if (destroyed) return [];
      syncRoute();
      return records.map((item) => ({ ...item, labels: item.labels.slice() }));
    }

    function destroy() {
      reset();
      destroyed = true;
      windowObject?.removeEventListener?.("message", handleMessage);
    }

    windowObject?.addEventListener?.("message", handleMessage);
    return Object.freeze({ snapshot, reset, destroy, handleMessage });
  }

  function resolveCaptureEvidence({
    username = "",
    profileEvidence = [],
    reelEvidence = [],
    bridgeEvidence = [],
    discoveredReels = [],
    pinnedUrls = new Set(),
    pinnedMediaIds = new Set(),
    limit = 12,
  } = {}) {
    const sanitize = (items) => (Array.isArray(items) ? items : [])
      .map((item) => IC.instagramResolver.sanitizeEvidence(item))
      .filter(Boolean);
    const routeIdentity = String(username || "").replace(/^@/, "").toLowerCase();
    const safeProfileEvidence = sanitize(profileEvidence);
    const safeReelEvidence = sanitize(reelEvidence)
      .filter((item) => !instagramEvidenceIsPinned(item, pinnedUrls, pinnedMediaIds));
    const safeBridgeEvidence = sanitize(bridgeEvidence)
      .filter((item) => item.source === "response" || item.source === "bootstrap");
    const bridgeProfileEvidence = safeBridgeEvidence.filter((item) => {
      if (!INSTAGRAM_BRIDGE_PROFILE_FIELDS.has(item.field) || !routeIdentity) return false;
      const identity = item.field === "username" ? item.value : item.username;
      return String(identity || "").replace(/^@/, "").toLowerCase() === routeIdentity;
    });
    const publicReels = [
      ...safeReelEvidence,
      ...(Array.isArray(discoveredReels) ? discoveredReels : []),
    ]
      .filter((item) => !instagramEvidenceIsPinned(item, pinnedUrls, pinnedMediaIds));
    const publicReelIdentities = instagramMediaIdentitySet(publicReels);
    const bridgeReelEvidence = safeBridgeEvidence.filter((item) => (
      item.field === "views"
      && String(item.username || "").replace(/^@/, "").toLowerCase() === routeIdentity
      && !instagramEvidenceIsPinned(item, pinnedUrls, pinnedMediaIds)
      && instagramMediaMatches(item, publicReelIdentities)
    ));
    const profileItems = [...safeProfileEvidence, ...bridgeProfileEvidence];
    const reelItems = [...safeReelEvidence, ...bridgeReelEvidence];
    const profile = IC.instagramResolver.resolveProfile(profileItems, { username });
    const resolvedReels = IC.instagramResolver.resolveReels(reelItems, { username, limit });
    return {
      profile,
      reels: resolvedReels.reels,
      warnings: [...new Set([...profile.warnings, ...resolvedReels.warnings].filter(Boolean))],
    };
  }

  function instagramSourceLabel(source) {
    return ({
      response: "页面响应",
      bootstrap: "页面初始化数据",
      meta: "页面元数据",
      dom: "页面 DOM",
      accessibility: "无障碍文本",
      geometry: "页面位置",
    })[source] || "";
  }

  function instagramConfidencePercentage(value) {
    return Number.isFinite(value) && value > 0 ? `${Math.round(value * 100)}%` : "";
  }

  IC.instagramIntegration = Object.freeze({
    createBridgeEvidenceBuffer,
    resolveCaptureEvidence,
    instagramProfileIdentity,
    instagramBridgePageMatches,
  });
  // End Instagram multi-source integration helpers

  const instagramBridgeEvidenceBuffer = createBridgeEvidenceBuffer({
    windowObject: window,
    locationObject: location,
  });

  function detectInstagramPageType(url = location.href) {
    try {
      const parsed = new URL(url);
      const parts = parsed.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
      const first = (parts[0] || "").toLowerCase();
      const second = (parts[1] || "").toLowerCase();
      if (first === "reel") return "single_reel";
      if (first === "p") return "single_post";
      if (parts.length >= 2 && second === "reels" && !INSTAGRAM_RESERVED_PATHS.has(first)) return "profile_reels";
      if (parts.length === 1 && first && !INSTAGRAM_RESERVED_PATHS.has(first)) return "profile";
      return "other";
    } catch {
      return "other";
    }
  }

  function instagramUsernameFromUrl(url = location.href) {
    const type = detectInstagramPageType(url);
    if (type !== "profile" && type !== "profile_reels") return "";
    try {
      return decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean)[0] || "").replace(/^@/, "");
    } catch {
      return "";
    }
  }

  function normalizeInstagramProfileUrl(username) {
    const safeUsername = clean(username).replace(/^@/, "").replace(/[^A-Z0-9._]/gi, "");
    return safeUsername ? `https://www.instagram.com/${safeUsername}/` : "";
  }

  function normalizeReelUrl(href, { allowPost = false } = {}) {
    try {
      const parsed = new URL(href, "https://www.instagram.com");
      const parts = parsed.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
      const reelIndex = parts.findIndex((part) => /^(?:reel|reels)$/i.test(part));
      if (reelIndex >= 0 && parts[reelIndex + 1] && !/^(?:audio|topics?|explore)$/i.test(parts[reelIndex + 1])) {
        return `https://www.instagram.com/reel/${parts[reelIndex + 1]}/`;
      }
      if (allowPost) {
        const postIndex = parts.findIndex((part) => /^(?:p|tv)$/i.test(part));
        if (postIndex >= 0 && parts[postIndex + 1]) {
          return `https://www.instagram.com/${parts[postIndex].toLowerCase()}/${parts[postIndex + 1]}/`;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  function parseInstagramUnitValue(numberText, unitText = "") {
    const value = Number(String(numberText || "").replace(/,/g, ""));
    if (!Number.isFinite(value)) return null;
    const unit = String(unitText || "").toUpperCase();
    if (unit === "K" || unit === "THOUSAND") return Math.round(value * 1000);
    if (unit === "M" || unit === "MILLION" || unit === "百万" || unit === "百萬") return Math.round(value * 1000000);
    if (unit === "B" || unit === "BILLION") return Math.round(value * 1000000000);
    if (unit === "万" || unit === "萬") return Math.round(value * 10000);
    return Math.round(value);
  }

  function parseSocialCount(text) {
    const normalized = clean(text)
      .replace(/followers?|fans?|位?粉丝|位?粉絲/gi, "")
      .replace(/,/g, "")
      .trim();
    const match = normalized.match(/([\d.]+)\s*(BILLION|MILLION|THOUSAND|百万|百萬|万|萬|K|M|B)?/i);
    return match ? parseInstagramUnitValue(match[1], match[2]) : null;
  }

  function parseInstagramViewCount(text, allowBare = true) {
    const raw = clean(text);
    if (!raw) return null;
    const hasViewLabel = /views?|plays?|次播放|次观看|次觀看|播放量|观看量|觀看量/i.test(raw);
    if (/likes?|comments?|liked by|点赞|點讚|赞|評論|评论/i.test(raw) && !hasViewLabel) return null;
    const normalized = raw.replace(/,/g, "");
    const explicitPatterns = [
      /([\d.]+)\s*(BILLION|MILLION|THOUSAND|百万|百萬|万|萬|K|M|B)?\s*(?:views?|plays?|次播放|次观看|次觀看|播放量?|观看量?|觀看量?)/i,
      /(?:views?|plays?|次播放|次观看|次觀看|播放量?|观看量?|觀看量?)\s*[:：]?\s*([\d.]+)\s*(BILLION|MILLION|THOUSAND|百万|百萬|万|萬|K|M|B)?/i,
    ];
    for (const pattern of explicitPatterns) {
      const match = normalized.match(pattern);
      if (match) return parseInstagramUnitValue(match[1], match[2]);
    }
    if (!allowBare) return null;
    const bare = raw.match(/^\s*([\d,.]+)\s*(BILLION|MILLION|THOUSAND|百万|百萬|万|萬|K|M|B)?\s*$/i);
    return bare ? parseInstagramUnitValue(bare[1], bare[2]) : null;
  }

  function calculateAverageViews(reels) {
    const validViews = reels
      .map((item) => item.views)
      .filter((value) => Number.isFinite(value) && value >= 0);
    if (!validViews.length) return null;
    return Math.round(validViews.reduce((sum, value) => sum + value, 0) / validViews.length);
  }

  function hasInstagramStatValue(result) {
    return !!result && Number.isFinite(result.value) && result.value >= 0;
  }

  function visibleMetricTokens(text) {
    const raw = clean(text);
    if (!raw) return [];
    const tokens = [];
    const pattern = /(?:^|[^\d.])((?:\d{1,3}(?:,\d{3})+|\d{4,}|[\d.]+\s*(?:BILLION|MILLION|THOUSAND|百万|百萬|万|萬|K|M|B)))(?!\s*[x×])/gi;
    let match;
    while ((match = pattern.exec(raw))) {
      const token = clean(match[1]);
      if (parseInstagramViewCount(token, true) !== null && !tokens.includes(token)) tokens.push(token);
    }
    return tokens;
  }

  function preferredVisibleMetric(text) {
    const tokens = visibleMetricTokens(text);
    const strong = tokens.filter((token) => /,|BILLION|MILLION|THOUSAND|百万|百萬|万|萬|K|M|B/i.test(token));
    if (strong.length === 1) return strong[0];
    return tokens.length === 1 ? tokens[0] : "";
  }

  function instagramDebug(event, details = {}) {
    IC.logger?.debug?.("Instagram", event, details);
  }

  function cancelInstagramCapture(reason = "cancelled") {
    instagramCaptureSerial += 1;
    instagramCaptureActive = false;
    instagramDebug("抓取任务已取消", { reason, serial: instagramCaptureSerial });
  }

  function assertInstagramRun(runId) {
    if (runId !== instagramCaptureSerial) {
      const error = new Error("Instagram 页面已切换，旧抓取任务已取消");
      error.code = "INSTAGRAM_CAPTURE_CANCELLED";
      throw error;
    }
  }

  async function waitForElement(selectors, timeout = 10000, root = document, runId = null) {
    const selectorList = Array.isArray(selectors) ? selectors : [selectors];
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (runId !== null) assertInstagramRun(runId);
      for (const selector of selectorList) {
        const element = root.querySelector(selector);
        if (element) return element;
      }
      await sleep(300);
    }
    return null;
  }

  async function waitForDomStable(root, runId, quietMs = 700, timeout = 3500) {
    if (!root || typeof MutationObserver !== "function") {
      await sleep(quietMs);
      return;
    }
    let lastMutationAt = Date.now();
    const start = Date.now();
    const observer = new MutationObserver(() => {
      lastMutationAt = Date.now();
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    try {
      while (Date.now() - start < timeout) {
        assertInstagramRun(runId);
        if (Date.now() - lastMutationAt >= quietMs) break;
        await sleep(120);
      }
    } finally {
      observer.disconnect();
    }
  }

  function instagramMain() {
    return document.querySelector("main");
  }

  function instagramProfileHeader(main = instagramMain()) {
    if (!main) return null;
    const directHeader = main.querySelector("header");
    if (directHeader) return directHeader;
    const followersLink = main.querySelector('a[href*="/followers/"]');
    if (followersLink) return followersLink.closest("header, section") || followersLink.parentElement;
    return [...main.querySelectorAll("section")].find((section) =>
      /followers?|位?粉丝|位?粉絲/i.test(clean(section.innerText))
    ) || null;
  }

  function instagramNodeEvidence(node) {
    if (!node) return "";
    return clean([
      textOf(node),
      node.getAttribute?.("aria-label"),
      node.getAttribute?.("title"),
      ...[...node.querySelectorAll?.("[aria-label], [title]") || []]
        .slice(0, 20)
        .map((child) => `${child.getAttribute("aria-label") || ""} ${child.getAttribute("title") || ""}`),
    ].join(" "));
  }

  function extractLabeledSocialCount(text, labelPattern) {
    const valuePattern = "([\\d.,]+\\s*(?:BILLION|MILLION|THOUSAND|百万|百萬|万|萬|K|M|B)?)";
    const before = new RegExp(`${valuePattern}\\s*(?:${labelPattern})`, "i");
    const after = new RegExp(`(?:${labelPattern})\\s*[:：]?\\s*${valuePattern}`, "i");
    const match = clean(text).match(before) || clean(text).match(after);
    return match ? { raw: match[0], value: parseSocialCount(match[1]) } : null;
  }

  function instagramStat(stat, header = instagramProfileHeader()) {
    const config = {
      followers: { href: "/followers/", label: "followers?|位?粉丝|位?粉絲" },
      following: { href: "/following/", label: "following|关注|關注" },
      posts: { href: "", label: "posts?|帖子|貼文" },
    }[stat];
    if (!config) return { value: null, raw: "" };

    const nodes = [];
    const scope = header || instagramMain();
    if (scope) {
      if (config.href) nodes.push(...scope.querySelectorAll(`a[href*="${config.href}"]`));
      nodes.push(...scope.querySelectorAll("li, [aria-label], [title]"));
      nodes.push(scope);
    }
    const seen = new Set();
    for (const node of nodes) {
      if (seen.has(node)) continue;
      seen.add(node);
      const evidence = instagramNodeEvidence(node);
      const labeled = extractLabeledSocialCount(evidence, config.label);
      if (hasInstagramStatValue(labeled)) return labeled;
      if (config.href && node.matches?.(`a[href*="${config.href}"]`)) {
        const direct = parseSocialCount(evidence);
        if (direct !== null) return { raw: evidence, value: direct };
      }
    }

    for (const metaText of [getMeta("og:description"), getMeta("description")]) {
      const labeled = extractLabeledSocialCount(metaText, config.label);
      if (hasInstagramStatValue(labeled)) return labeled;
    }
    return { value: null, raw: "" };
  }

  function instagramDisplayName(header, username) {
    const metaTitle = clean(getMeta("og:title") || document.title);
    const metaMatch = metaTitle.match(/^(.+?)\s*\(@[^)]+\)/);
    if (metaMatch && !/^instagram$/i.test(clean(metaMatch[1]))) return clean(metaMatch[1]);
    const candidates = [
      ...[...(header?.querySelectorAll("h1, h2") || [])].map(textOf),
      ...(header?.innerText || "").split(/\r?\n/).map(clean),
    ];
    return candidates.find((value) => {
      if (!value || value.length > 80 || value.toLowerCase() === username.toLowerCase()) return false;
      return !/followers?|following|posts?|粉丝|粉絲|关注|關注|帖子|follow|message|编辑|編輯/i.test(value);
    }) || "";
  }

  function instagramBio(header, username, displayName) {
    const excludedExact = new Set([username.toLowerCase(), displayName.toLowerCase()]);
    const lines = (header?.innerText || "")
      .split(/\r?\n/)
      .map(clean)
      .filter((line) => {
        const lower = line.toLowerCase();
        if (!line || line.length > 180 || excludedExact.has(lower)) return false;
        if (/followers?|following|posts?|位?粉丝|位?粉絲|关注|關注|帖子/i.test(line)) return false;
        if (/^(follow|following|message|contact|subscribe|编辑主页|編輯個人檔案|更多|more)$/i.test(line)) return false;
        return true;
      });
    const unique = [...new Set(lines)].slice(0, 10);
    if (unique.length) return clean(unique.join(" ")).slice(0, 800);

    const meta = clean(getMeta("og:description") || getMeta("description"));
    const quotedBio = meta.match(/(?:on Instagram|Instagram)\s*[:：]\s*["“]?(.+?)["”]?$/i)?.[1] || "";
    return clean(quotedBio).slice(0, 800);
  }

  function instagramAccessIssue(main, header) {
    const text = clean(main?.innerText || document.body?.innerText || "");
    if (/this account is private|此帐户为私密帐户|此帳號不公開|这是私密帐号|這是私人帳號/i.test(text)) return "当前账号可能为私密账号";
    if (/sorry, this page isn't available|page isn't available|页面不可用|找不到此页面|找不到這個頁面/i.test(text)) return "Instagram 页面不可用或账号不存在";
    if (!header && /log in to see|login to see|登录以查看|登入即可查看|sign up to see/i.test(text)) return "未检测到登录后的主页内容";
    return "";
  }

  function instagramProfileData(main, header) {
    const username = instagramUsernameFromUrl();
    const emptyStat = { value: null, raw: "" };
    const followers = instagramStat("followers", header) || emptyStat;
    const following = instagramStat("following", header) || emptyStat;
    const posts = instagramStat("posts", header) || emptyStat;
    const displayName = instagramDisplayName(header, username);
    const bio = instagramBio(header, username, displayName);
    instagramDebug("主页基础信息", {
      url: location.href,
      pageType: detectInstagramPageType(),
      username,
      displayName,
      followersRaw: followers.raw,
      followers: followers.value,
      followingRaw: following.raw,
      postsRaw: posts.raw,
    });
    return {
      username,
      displayName,
      profileUrl: normalizeInstagramProfileUrl(username),
      followers: followers.value,
      following: following.value,
      posts: posts.value,
      bio,
      email: findEmailInText(bio),
      accessIssue: instagramAccessIssue(main, header),
    };
  }

  function instagramResolvedProfileData(main, header) {
    const username = instagramUsernameFromUrl();
    const profileEvidence = IC.instagramEvidence.collectProfileEvidence({
      document,
      location,
      panelRoot: document.getElementById(PANEL_ID),
    });
    const resolution = resolveCaptureEvidence({
      username,
      profileEvidence,
      bridgeEvidence: instagramBridgeEvidenceBuffer.snapshot(),
      limit: TARGET_COUNT,
    });
    const resolved = resolution.profile;
    const bio = clean(resolved.bio || "");
    instagramDebug("主页多源解析", {
      username,
      evidenceCount: profileEvidence.length,
      followersSource: resolved.fields.followers.source,
      followersConfidence: resolved.fields.followers.confidence,
      warningCount: resolution.warnings.length,
    });
    return {
      username: resolved.username || username,
      displayName: clean(resolved.displayName || ""),
      profileUrl: normalizeInstagramProfileUrl(resolved.username || username),
      followers: resolved.followers,
      following: resolved.following,
      posts: resolved.posts,
      bio,
      email: clean(resolved.email || "") || findEmailInText(bio),
      accessIssue: instagramAccessIssue(main, header),
      fields: resolved.fields,
      warnings: resolution.warnings,
    };
  }

  function isInstagramPinnedReel(link) {
    const reelUrl = normalizeReelUrl(link.href || link.getAttribute("href"), {
      allowPost: detectInstagramPageType() === "profile_reels",
    });
    const parentEvidence = instagramContainerBelongsToReel(link.parentElement, reelUrl)
      ? instagramNodeEvidence(link.parentElement)
      : "";
    const evidence = clean([
      instagramNodeEvidence(link),
      parentEvidence,
    ].join(" "));
    return /pinned|pinned post|固定|置顶|置頂/i.test(evidence);
  }

  function isStructuralInstagramReelLink(link, pageType) {
    if (pageType !== "profile_reels" || !link?.querySelector("img, video")) return false;
    const cardText = clean(`${link.innerText || ""} ${link.parentElement?.innerText || ""}`);
    if (!preferredVisibleMetric(cardText)) return false;
    if (typeof link.getBoundingClientRect === "function") {
      const rect = link.getBoundingClientRect();
      if (rect.width && rect.height && (rect.width < 90 || rect.height < 120)) return false;
    }
    try {
      const parsed = new URL(link.href || link.getAttribute("href"), location.origin);
      return parsed.pathname !== location.pathname && !/\/(?:followers|following)\/?$/i.test(parsed.pathname);
    } catch {
      return false;
    }
  }

  function instagramReelLinks(root = instagramMain() || document, pageType = detectInstagramPageType()) {
    const unique = new Map();
    const anchors = pageType === "profile_reels"
      ? root.querySelectorAll("a[href]")
      : root.querySelectorAll('a[href*="/reel/"], a[href*="/reels/"]');
    for (const link of anchors) {
      const href = link.href || link.getAttribute("href");
      let url = normalizeReelUrl(href, { allowPost: pageType === "profile_reels" });
      if (!url && isStructuralInstagramReelLink(link, pageType)) {
        try {
          const parsed = new URL(href, location.origin);
          url = `${parsed.origin}${parsed.pathname.replace(/\/$/, "")}/`;
        } catch {
          url = null;
        }
      }
      if (url && !unique.has(url)) unique.set(url, link);
    }
    return unique;
  }

  function metricOnlyLines(value) {
    return String(value || "")
      .split(/\r?\n/)
      .map(clean)
      .filter((line) => /^\s*[\d,.]+\s*(?:BILLION|MILLION|THOUSAND|百万|百萬|万|萬|K|M|B)?\s*$/i.test(line));
  }

  function instagramContainerBelongsToReel(container, reelUrl) {
    if (!container) return false;
    const urls = new Set(
      [...container.querySelectorAll(INSTAGRAM_MEDIA_LINK_SELECTOR)]
        .map((anchor) => normalizeReelUrl(anchor.href || anchor.getAttribute("href"), { allowPost: detectInstagramPageType() === "profile_reels" }))
        .filter(Boolean)
    );
    return urls.size <= 1 && (!urls.size || urls.has(reelUrl));
  }

  function visibleScreenMetric(container) {
    if (!container?.querySelectorAll || typeof container.getBoundingClientRect !== "function") return null;
    const cardRect = container.getBoundingClientRect();
    if (!cardRect.width || !cardRect.height) return null;
    const candidates = [];
    const nodes = [container, ...container.querySelectorAll("span, div")];
    for (const node of nodes) {
      if (typeof node.getBoundingClientRect !== "function") continue;
      const rawText = clean(node.innerText || node.textContent);
      if (!rawText || rawText.length > 40 || /likes?|comments?|点赞|點讚|赞|評論|评论|\b[\d.]+\s*[x×]\b/i.test(rawText)) continue;
      const token = preferredVisibleMetric(rawText);
      if (!token) continue;
      const value = parseInstagramViewCount(token, true);
      if (value === null) continue;
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      if (centerX < cardRect.left || centerX > cardRect.right || centerY < cardRect.top || centerY > cardRect.bottom) continue;
      const relativeX = (centerX - cardRect.left) / cardRect.width;
      const relativeY = (centerY - cardRect.top) / cardRect.height;
      let score = /,|BILLION|MILLION|THOUSAND|百万|百萬|万|萬|K|M|B/i.test(token) ? 3 : 1;
      if (relativeX <= 0.55) score += 2;
      if (relativeY >= 0.55) score += 2;
      if (rawText === token) score += 1;
      candidates.push({ rawText: token, value, score, relativeX, relativeY });
    }
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0]?.score >= 6 ? candidates[0] : null;
  }

  function extractInstagramReelViews(link) {
    const reelUrl = normalizeReelUrl(link.href || link.getAttribute("href"), {
      allowPost: detectInstagramPageType() === "profile_reels",
    });
    const nearbyContainers = [link.parentElement, link.parentElement?.parentElement]
      .filter((node) => instagramContainerBelongsToReel(node, reelUrl));
    const explicitCandidates = [
      link.getAttribute("aria-label"),
      link.getAttribute("title"),
      ...[...link.querySelectorAll("[aria-label], [title]")]
        .map((node) => `${node.getAttribute("aria-label") || ""} ${node.getAttribute("title") || ""}`),
      link.innerText,
      link.textContent,
      ...nearbyContainers.map((node) => node.innerText),
    ].filter(Boolean);

    for (const rawText of explicitCandidates) {
      const value = parseInstagramViewCount(rawText, false);
      if (value !== null) return { rawText: clean(rawText), value, method: "explicit" };
    }

    const markerSelector = '[aria-label*="play" i], [aria-label*="view" i], [aria-label*="播放" i], [aria-label*="观看" i], [title*="play" i], [title*="view" i]';
    const playMarkers = [
      ...link.querySelectorAll(markerSelector),
      ...nearbyContainers.flatMap((container) => [...container.querySelectorAll(markerSelector)]),
    ];
    for (const marker of playMarkers) {
      let node = marker.parentElement;
      for (let level = 0; node && level < 3; level += 1, node = node.parentElement) {
        const bareLines = metricOnlyLines(node.innerText || node.textContent);
        if (bareLines.length === 1) {
          const value = parseInstagramViewCount(bareLines[0], true);
          if (value !== null) return { rawText: bareLines[0], value, method: "play-icon" };
        }
        if (node === link) break;
      }
    }

    const linkBareLines = metricOnlyLines(link.innerText || link.textContent);
    if (linkBareLines.length === 1) {
      const value = parseInstagramViewCount(linkBareLines[0], true);
      if (value !== null) return { rawText: linkBareLines[0], value, method: "single-overlay-number" };
    }

    for (const container of nearbyContainers) {
      const evidence = instagramNodeEvidence(container);
      if (/likes?|comments?|点赞|點讚|赞|評論|评论/i.test(evidence) && !/views?|plays?|播放|观看|觀看/i.test(evidence)) continue;
      const bareLines = metricOnlyLines(container.innerText || container.textContent);
      if (bareLines.length === 1) {
        const value = parseInstagramViewCount(bareLines[0], true);
        if (value !== null) return { rawText: bareLines[0], value, method: "scoped-card-overlay" };
      }
      const visualToken = preferredVisibleMetric(container.innerText || container.textContent);
      if (visualToken) {
        const value = parseInstagramViewCount(visualToken, true);
        if (value !== null) return { rawText: visualToken, value, method: "visible-card-text" };
      }
    }

    for (const container of [link, ...nearbyContainers]) {
      const screenMetric = visibleScreenMetric(container);
      if (screenMetric) {
        return { rawText: screenMetric.rawText, value: screenMetric.value, method: "screen-position" };
      }
    }
    return null;
  }

  function instagramReelTitle(link) {
    const imageAlt = clean(link.querySelector("img[alt]")?.getAttribute("alt"));
    const aria = clean(link.getAttribute("aria-label"));
    return (imageAlt || aria).replace(/\b[\d,.]+\s*(?:K|M|B)?\s*(?:views?|plays?)?\b/gi, "").slice(0, 180);
  }

  function scanInstagramReels(results, loggedUrls, discoveredUrls) {
    const pageType = detectInstagramPageType();
    const links = instagramReelLinks(undefined, pageType);
    for (const url of links.keys()) discoveredUrls.add(url);
    instagramDebug("扫描Reels链接", {
      pageType,
      oldStyleLinks: document.querySelectorAll('main a[href*="/reel/"]').length,
      pluralLinks: document.querySelectorAll('main a[href*="/reels/"]').length,
      postLinks: document.querySelectorAll('main a[href*="/p/"]').length,
      allAnchors: document.querySelectorAll("main a[href]").length,
      uniqueLinks: discoveredUrls.size,
    });
    for (const [url, link] of links) {
      if (results.has(url)) continue;
      if (isInstagramPinnedReel(link)) {
        if (!loggedUrls.has(`${url}:pinned`)) instagramDebug("过滤Reel", { url, reason: "置顶内容" });
        loggedUrls.add(`${url}:pinned`);
        continue;
      }
      const parsed = extractInstagramReelViews(link);
      if (!parsed || !Number.isFinite(parsed.value) || parsed.value < 0) {
        if (!loggedUrls.has(`${url}:no-views`)) instagramDebug("过滤Reel", { url, reason: "未找到明确播放量；未使用点赞量或其他裸数字" });
        loggedUrls.add(`${url}:no-views`);
        continue;
      }
      results.set(url, {
        url,
        views: parsed.value,
        rawViews: parsed.rawText,
        title: instagramReelTitle(link),
      });
      instagramDebug("Reel播放量", { url, rawViews: parsed.rawText, views: parsed.value, method: parsed.method });
      if (results.size >= TARGET_COUNT) break;
    }
    return { discoveredCount: discoveredUrls.size, validCount: results.size };
  }

  async function collectFirst12InstagramReels(runId) {
    const originalScrollY = window.scrollY;
    const captureUrl = location.href;
    const startedAt = Date.now();
    const results = new Map();
    const loggedUrls = new Set();
    const discoveredUrls = new Set();
    let discoveredCount = 0;
    let previousValidCount = -1;
    let previousDiscoveredCount = -1;
    let unchangedRounds = 0;
    let movedPage = false;
    let stoppedByInteraction = false;

    try {
      if (originalScrollY > 160) {
        window.scrollTo({ top: 0, behavior: "auto" });
        movedPage = true;
        await sleep(900);
      }

      for (let round = 0; round < 8; round += 1) {
        assertInstagramRun(runId);
        const scan = scanInstagramReels(results, loggedUrls, discoveredUrls);
        discoveredCount = Math.max(discoveredCount, scan.discoveredCount);
        setNote(`已发现 ${results.size} 个有效 Reels${results.size < TARGET_COUNT ? "，继续加载……" : ""}`);
        if (results.size >= TARGET_COUNT) break;

        if (scan.validCount === previousValidCount && scan.discoveredCount === previousDiscoveredCount) unchangedRounds += 1;
        else unchangedRounds = 0;
        previousValidCount = scan.validCount;
        previousDiscoveredCount = scan.discoveredCount;
        if (unchangedRounds >= 2) break;

        if (instagramInteractionAt > startedAt) {
          stoppedByInteraction = true;
          instagramDebug("停止自动滚动", { reason: "用户在抓取期间操作了页面" });
          break;
        }
        window.scrollBy({ top: Math.max(Math.round(window.innerHeight * 0.85), 600), behavior: "smooth" });
        movedPage = true;
        await sleep(1000);
      }
    } finally {
      if (
        movedPage &&
        !stoppedByInteraction &&
        runId === instagramCaptureSerial &&
        location.href === captureUrl
      ) {
        window.scrollTo({ top: originalScrollY, behavior: "auto" });
      }
    }

    return {
      reels: [...results.values()].slice(0, TARGET_COUNT),
      discoveredCount,
      stoppedByInteraction,
    };
  }

  function instagramReelMediaId(url) {
    try {
      const parts = new URL(url).pathname.split("/").filter(Boolean);
      const marker = parts.findIndex((part) => /^(?:reel|reels|p|tv)$/i.test(part));
      return marker >= 0 ? parts[marker + 1] || "" : "";
    } catch {
      return "";
    }
  }

  function instagramReelOrder(state, url, mediaId = "") {
    const keys = [mediaId ? `media:${mediaId}` : "", url ? `url:${url}` : ""].filter(Boolean);
    for (const key of keys) {
      if (state.orderByIdentity.has(key)) return state.orderByIdentity.get(key);
    }
    const order = state.nextOrder;
    state.nextOrder += 1;
    for (const key of keys) state.orderByIdentity.set(key, order);
    return order;
  }

  function addInstagramReelEvidence(state, candidate) {
    const sanitized = IC.instagramResolver.sanitizeEvidence(candidate);
    if (
      !sanitized
      || sanitized.field !== "views"
      || instagramEvidenceIsPinned(sanitized, state.pinnedUrls, state.pinnedMediaIds)
    ) return;
    // Replace a refreshed value for the same card, rather than keeping an old scan.
    const key = [sanitized.field, sanitized.url || sanitized.mediaId, sanitized.source].join("|");
    state.evidence.set(key, sanitized);
  }

  function scanInstagramReelEvidence(state) {
    const pageType = detectInstagramPageType();
    const links = instagramReelLinks(undefined, pageType);
    for (const [url, link] of links) {
      state.discoveredUrls.add(url);
      const mediaId = instagramReelMediaId(url);
      instagramReelOrder(state, url, mediaId);
      if (isInstagramPinnedReel(link)) {
        state.pinnedUrls.add(url);
        if (mediaId) state.pinnedMediaIds.add(mediaId);
        continue;
      }
      state.titlesByUrl.set(url, instagramReelTitle(link));
    }

    // Lock the sample to the first twelve non-pinned cards in DOM order. Missing
    // counters must not cause older, high-performing videos to replace the sample.
    const sampleUrls = new Set([...state.discoveredUrls].filter(url => !state.pinnedUrls.has(url)).slice(0, TARGET_COUNT));

    const collected = IC.instagramEvidence.collectReelEvidence({
      document,
      location,
      panelRoot: document.getElementById(PANEL_ID),
    });
    for (const item of collected) {
      if (!sampleUrls.has(item.url)) continue;
      const order = instagramReelOrder(state, item.url, item.mediaId);
      addInstagramReelEvidence(state, { ...item, order });
    }

    // Response/bootstrap fields can represent a different play metric or cached
    // counts. Profile data still uses them; Reels averages use card counters only.
    const bridgeEvidence = [];
    const resolution = resolveCaptureEvidence({
      username: instagramUsernameFromUrl(),
      reelEvidence: [...state.evidence.values()].filter((item) => sampleUrls.has(item.url) && !instagramEvidenceIsPinned(item, state.pinnedUrls, state.pinnedMediaIds)),
      bridgeEvidence,
      discoveredReels: [...state.discoveredUrls].map((url) => ({
        mediaId: instagramReelMediaId(url),
        url,
      })),
      pinnedUrls: state.pinnedUrls,
      pinnedMediaIds: state.pinnedMediaIds,
      limit: TARGET_COUNT,
    });
    state.reels = resolution.reels.map((item) => ({
      ...item,
      rawViews: item.raw,
      title: state.titlesByUrl.get(item.url) || "",
    }));
    state.warnings = resolution.warnings;
    instagramDebug("扫描Reels多源证据", {
      pageType,
      discoveredCount: state.discoveredUrls.size,
      evidenceCount: state.evidence.size + bridgeEvidence.length,
      validCount: state.reels.length,
      warningCount: state.warnings.length,
    });
    return {
      discoveredCount: state.discoveredUrls.size,
      validCount: state.reels.length,
    };
  }

  async function collectFirst12InstagramReelsMultiSource(runId) {
    const originalScrollY = window.scrollY;
    const captureUrl = location.href;
    const startedAt = Date.now();
    const state = {
      evidence: new Map(),
      orderByIdentity: new Map(),
      nextOrder: 0,
      pinnedUrls: new Set(),
      pinnedMediaIds: new Set(),
      titlesByUrl: new Map(),
      discoveredUrls: new Set(),
      reels: [],
      warnings: [],
    };
    let previousValidCount = -1;
    let previousDiscoveredCount = -1;
    let unchangedRounds = 0;
    let movedPage = false;
    let stoppedByInteraction = false;

    try {
      if (originalScrollY > 160) {
        window.scrollTo({ top: 0, behavior: "auto" });
        movedPage = true;
        await sleep(900);
      }

      for (let round = 0; round < 8; round += 1) {
        assertInstagramRun(runId);
        const scan = scanInstagramReelEvidence(state);
        setNote(`已发现 ${state.reels.length} 个有效 Reels${state.reels.length < TARGET_COUNT ? "，继续加载……" : ""}`);
        if (state.reels.length >= TARGET_COUNT) break;

        if (scan.validCount === previousValidCount && scan.discoveredCount === previousDiscoveredCount) unchangedRounds += 1;
        else unchangedRounds = 0;
        previousValidCount = scan.validCount;
        previousDiscoveredCount = scan.discoveredCount;
        if (unchangedRounds >= 2) break;

        if (instagramInteractionAt > startedAt) {
          stoppedByInteraction = true;
          instagramDebug("停止自动滚动", { reason: "用户在抓取期间操作了页面" });
          break;
        }
        window.scrollBy({ top: Math.max(Math.round(window.innerHeight * 0.85), 600), behavior: "smooth" });
        movedPage = true;
        await sleep(1000);
      }
    } finally {
      if (
        movedPage
        && !stoppedByInteraction
        && runId === instagramCaptureSerial
        && location.href === captureUrl
      ) {
        window.scrollTo({ top: originalScrollY, behavior: "auto" });
      }
    }

    return {
      reels: state.reels.slice(0, TARGET_COUNT),
      discoveredCount: state.discoveredUrls.size,
      stoppedByInteraction,
      warnings: state.warnings,
    };
  }

  function buildInstagramCapturedData(profile, collection, pageType, extraErrors = []) {
    const reels = collection.reels || [];
    const averageViews = calculateAverageViews(reels);
    const hasAverage = averageViews !== null;
    const hasFollowers = Number.isFinite(profile.followers) && profile.followers > 0;
    const viewRatio = hasAverage && hasFollowers ? averageViews / profile.followers : NaN;
    const calculatedGrade = hasAverage && hasFollowers
      ? gradeFor("IG", "Instagram Reels", averageViews, profile.followers)
      : "";
    const sampleStatus = reels.length >= TARGET_COUNT
      ? "样本完整（12个）"
      : reels.length >= 3
        ? `按实际 ${reels.length} 个样本计算`
        : reels.length > 0
          ? `仅 ${reels.length} 个有效Reels，样本不足`
          : "无有效Reels样本";
    const tier = hasAverage && hasFollowers
      ? (reels.length < 3 ? "样本不足" : calculatedGrade)
      : "";
    const category = detectCategory({
      name: `${profile.username} ${profile.displayName}`,
      description: profile.bio,
      titles: reels.map((item) => item.title),
    });
    const errors = [...new Set([
      profile.accessIssue,
      ...(profile.warnings || []),
      ...(collection.warnings || []),
      ...extraErrors,
      !hasFollowers ? "未识别到粉丝量" : "",
      collection.discoveredCount > 0 && reels.length === 0 ? "已识别Reels，但未找到公开播放量" : "",
      collection.discoveredCount === 0 && pageType === "profile_reels" ? "Reels页面未发现公开Reels卡片" : "",
      !profile.accessIssue && pageType === "profile" && reels.length < 3 ? "主页帖子宫格未显示足够播放量，请切换到Reels标签页" : "",
      !profile.accessIssue && reels.length > 0 && reels.length < 3 ? `仅识别到${reels.length}个有效Reels，样本不足` : "",
      !profile.accessIssue && reels.length >= 3 && reels.length < TARGET_COUNT ? `当前按${reels.length}个有效Reels计算平均播放量` : "",
      collection.stoppedByInteraction ? "检测到页面操作，已停止自动滚动并保留当前结果" : "",
    ].filter(Boolean))];
    const followerField = profile.fields?.followers || {};
    const reelSources = [...new Set(reels.map((item) => item.source).filter(Boolean))];
    const reelConfidences = reels.map((item) => item.confidence).filter(Number.isFinite);
    const reelConfidence = reelConfidences.length
      ? reelConfidences.reduce((sum, value) => sum + value, 0) / reelConfidences.length
      : 0;
    const fieldSources = {
      followers: followerField.source || "",
      reels: reelSources,
    };
    const fieldConfidence = {
      followers: Number.isFinite(followerField.confidence) ? followerField.confidence : 0,
      reels: reelConfidence,
    };
    const usesBridgeEvidence = [fieldSources.followers, ...reelSources]
      .some((source) => source === "response" || source === "bootstrap");
    const gradeNote = !hasFollowers
      ? "未识别到粉丝量，无法评级"
      : reels.length > 0 && reels.length < 3
        ? sampleStatus
        : gradeNoteFor("IG", "Instagram Reels", viewRatio, tier);
    const data = {
      name: profile.username || profile.displayName,
      username: profile.username,
      displayName: profile.displayName,
      channelUrl: profile.profileUrl,
      profileUrl: profile.profileUrl,
      followers: profile.followers,
      followersK: hasFollowers ? toK(profile.followers) : "",
      following: profile.following,
      posts: profile.posts,
      bio: profile.bio,
      email: profile.email || "",
      avgViewsText: hasAverage ? (averageViews === 0 ? "0" : compactNumber(averageViews)) : "",
      averageViews,
      tier,
      analysis: profile.bio || reels.some((item) => item.title)
        ? buildAnalysis({ category, titles: reels.map((item) => item.title), description: profile.bio })
        : "",
      category,
      platform: "IG",
      contentType: "竖版短视频",
      source: "Instagram Reels",
      dataSource: usesBridgeEvidence ? "Instagram 公开页面多源融合" : "Instagram 页面 DOM",
      createdAt: "",
      videoCount: reels.length ? String(reels.length) : "",
      detectedCount: collection.discoveredCount,
      validViewCount: reels.length,
      sampleStatus,
      viewRatio: Number.isFinite(viewRatio) ? viewRatio.toFixed(2) : "",
      gradeNote,
      recentViews: reels.map((item) => compactNumber(item.views) || "0").join(", "),
      recentVideoDetails: reels.map((item, index) => `${index + 1}. ${item.rawViews || item.raw || compactNumber(item.views)} | ${instagramSourceLabel(item.source || "dom")}\n${item.url || ""}`).join("\n"),
      subCategory: "",
      confidence: "",
      audienceProfile: "",
      matchScore: "",
      matchProducts: "",
      matchReason: "",
      fieldSources,
      fieldConfidence,
      instagramFollowersSource: instagramSourceLabel(fieldSources.followers),
      instagramFollowersConfidence: instagramConfidencePercentage(fieldConfidence.followers),
      instagramReelsSource: reelSources.map(instagramSourceLabel).filter(Boolean).join("、"),
      instagramReelsConfidence: instagramConfidencePercentage(fieldConfidence.reels),
      instagramWarnings: errors.join("；"),
      reels,
      note: "",
      collab: "",
      errors,
      warnings: errors,
    };
    data.row = rowFromData(data);
    instagramDebug("抓取结果", {
      username: data.username,
      detectedCount: data.detectedCount,
      validViewCount: data.validViewCount,
      views: reels.map((item) => item.views),
      averageViews,
      viewRatio: data.viewRatio,
      grade: data.tier,
      sampleStatus,
      errors,
    });
    setNote(errors.length ? errors.join("；") : "抓取完成");
    return data;
  }

  async function captureInstagram({ captureReels = true, multiSource = true } = {}) {
    const runId = ++instagramCaptureSerial;
    instagramCaptureActive = true;
    const pageType = detectInstagramPageType();
    instagramDebug("开始抓取", { url: location.href, pageType, runId });
    try {
      if (pageType !== "profile" && pageType !== "profile_reels") {
        return makeIdleData("IG", "当前不是Instagram红人主页");
      }

      setNote("正在识别Instagram主页……");
      const main = await waitForElement("main", 12000, document, runId);
      if (!main) {
        instagramDebug("加载超时", { reason: "main元素未出现" });
        return makeIdleData("IG", "Instagram页面加载超时，请刷新后重试");
      }

      setNote("正在等待主页数据加载……");
      const header = await waitForElement(["main header", 'main a[href*="/followers/"]', "main section"], 4500, document, runId);
      await waitForDomStable(main, runId);
      assertInstagramRun(runId);

      setNote("正在读取粉丝量……");
      const profileHeader = header?.closest?.("header") || instagramProfileHeader(main);
      const profile = multiSource
        ? instagramResolvedProfileData(main, profileHeader)
        : instagramProfileData(main, profileHeader);
      if (profile.email && !profile.fields?.email?.value) {
        profile.email = IC.instagramResolver.sanitizeEvidence({
          field: "email", value: profile.email, raw: profile.email, source: "dom", labels: ["email"],
        })?.value || "";
      }
      if (!profile.username) {
        return makeIdleData("IG", "未能从当前Instagram主页识别用户名");
      }
      if (profile.accessIssue) {
        return buildInstagramCapturedData(profile, { reels: [], discoveredCount: 0, stoppedByInteraction: false }, pageType);
      }
      if (!captureReels) {
        return buildInstagramCapturedData(
          profile,
          { reels: [], discoveredCount: 0, stoppedByInteraction: false },
          pageType,
          ["已在设置中关闭 Instagram Reels 页面样本抓取。"],
        );
      }

      setNote("正在识别Reels……");
      await waitForElement([
        'main a[href*="/reel/"]',
        'main a[href*="/reels/"]',
        'main a[href*="/p/"]',
        "main article a[href]",
      ], 3500, document, runId);
      // Both settings modes share the corrected native-card sampler. The toggle
      // controls profile evidence fusion, not whether stale view parsing returns.
      const collection = await collectFirst12InstagramReelsMultiSource(runId);
      assertInstagramRun(runId);
      setNote(`已抓取 ${collection.reels.length} 个有效 Reels，正在计算平均播放量……`);
      return buildInstagramCapturedData(profile, collection, pageType);
    } catch (error) {
      if (error?.code === "INSTAGRAM_CAPTURE_CANCELLED") throw error;
      instagramDebug("抓取异常", { message: error?.message, stack: error?.stack });
      return makeIdleData("IG", `Instagram抓取失败：${error?.message || "未知错误"}`);
    } finally {
      if (runId === instagramCaptureSerial) instagramCaptureActive = false;
    }
  }

  // TikTok / Facebook
  function profileRootUrl(platform) {
    const parts = location.pathname.split("/").filter(Boolean);
    if (platform === "TK") return `${location.origin}/${parts[0] || ""}`;
    if (platform === "FB") return `${location.origin}/${parts[0] || ""}`;
    return location.href.split(/[?#]/)[0];
  }

  function genericName(platform) {
    if (platform === "TK") {
      return clean(document.querySelector('[data-e2e="user-title"]')?.textContent || document.querySelector('[data-e2e="user-subtitle"]')?.textContent || getMeta("og:title").replace(/\s*\|\s*TikTok.*$/i, "") || location.pathname.split("/").filter(Boolean)[0]?.replace(/^@/, "") || "");
    }
    if (platform === "FB") {
      return clean(document.querySelector("h1")?.textContent || getMeta("og:title").replace(/\s*\|\s*Facebook.*$/i, "") || document.title.replace(/\s*\|\s*Facebook.*$/i, ""));
    }
    return "";
  }

  function genericFollowers(platform) {
    const text = `${pageText(5000)} ${getMeta("og:description")} ${getMeta("description")}`;
    const rules = platform === "TK"
      ? [/([\d.,]+\s*[KkMmBb万亿]?)\s+followers/i, /([\d.,]+\s*[KkMmBb万亿]?)\s+fans/i, /([\d.,]+\s*[KkMmBb万亿]?)\s*粉丝/]
      : [/([\d.,]+\s*[KkMmBb万亿]?)\s+followers/i, /([\d.,]+\s*[KkMmBb万亿]?)\s*位粉丝/];
    for (const rule of rules) {
      const match = text.match(rule);
      if (match) return parseMetricCount(match[1]);
    }
    return 0;
  }

  function genericCards(platform) {
    if (platform === "TK") return [...document.querySelectorAll('[data-e2e="user-post-item"], [data-e2e="user-post-item-list"] > div, a[href*="/video/"]')];
    if (platform === "FB") return [...document.querySelectorAll('[role="article"], a[href*="/videos/"], a[href*="/reel/"]')];
    return [];
  }

  function genericItemViews(card, platform) {
    const text = clean([textOf(card), card.getAttribute?.("aria-label"), card.getAttribute?.("title")].join(" "));
    const matches = text.match(/(?:[\d.,]+\s*(?:K|M|B|k|m|b|万|亿)?\s*(?:views?|plays?|次观看|次觀看|观看|觀看)|^[\d.,]+\s*(?:K|M|B|k|m|b|万|亿)$)/gi) || [];
    for (const match of matches) {
      const parsed = parseViewCount(match);
      if (parsed !== null) return parsed;
    }
    return null;
  }

  async function collectGenericItems(platform) {
    await waitFor(() => genericCards(platform).length > 0, 7000);
    const seen = [];
    const seenKeys = new Set();
    let idle = 0;
    let lastCount = 0;
    for (let i = 0; i < 10; i += 1) {
      for (const card of genericCards(platform)) {
        const key = card.href || card.querySelector?.("a[href]")?.href || textOf(card).slice(0, 120);
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        const views = genericItemViews(card, platform);
        if (views !== null) {
          seen.push({ title: clean(textOf(card)).slice(0, 80), views });
        }
        if (seen.length >= TARGET_COUNT) break;
      }
      setNote(`当前来源：${PLATFORM_META[platform].label}，已识别 ${Math.min(seen.length, TARGET_COUNT)}/${TARGET_COUNT} 个播放量...`);
      if (seen.length >= TARGET_COUNT) break;
      const before = document.documentElement.scrollHeight;
      window.scrollBy({ top: Math.round(window.innerHeight * 0.75), behavior: "smooth" });
      await sleep(700);
      const count = genericCards(platform).length;
      idle = count === lastCount && document.documentElement.scrollHeight === before ? idle + 1 : 0;
      lastCount = count;
      if (idle >= 3) break;
    }
    return seen.slice(0, TARGET_COUNT);
  }

  async function captureGeneric(platform) {
    const text = pageText(5000);
    const publicContactText = [
      getMeta("og:description"),
      getMeta("description"),
      platform === "TK"
        ? textOf(document.querySelector('[data-e2e="user-bio"]'))
        : "",
    ].map(clean).filter(Boolean).join(" ");
    const items = await collectGenericItems(platform);
    const source = platform === "TK" ? "TikTok Videos" : "Facebook Reels";
    return buildCapturedData({
      platform,
      name: genericName(platform),
      channelUrl: profileRootUrl(platform),
      followers: genericFollowers(platform),
      email: findEmailInText(publicContactText),
      source,
      items,
      description: `${publicContactText} ${text}`,
      warnings: [
        items.length ? "" : `${PLATFORM_META[platform].label} 未识别到有效短视频数据；如果页面只显示点赞量，不会用点赞量替代播放量。`,
      ],
    });
  }

  function buildCapturedData({ platform, name, channelUrl, followers, email, source, items, description, warnings = [] }) {
    const views = items.map((item) => item.views).filter((n) => Number.isFinite(n));
    const avgViews = views.length ? Math.round(views.reduce((sum, n) => sum + n, 0) / views.length) : 0;
    const category = detectCategory({
      name,
      description,
      titles: items.map((item) => item.title),
    });
    const viewRatio = avgViews && followers ? avgViews / followers : NaN;
    const tier = gradeFor(platform, source, avgViews, followers);
    const contentType = contentTypeFor(platform, source);
    const gradeNote = gradeNoteFor(platform, source, viewRatio, tier);
    const data = {
      name,
      channelUrl,
      followersK: toK(followers),
      email: email || "",
      avgViewsText: compactNumber(avgViews),
      tier,
      analysis: buildAnalysis({ platform, source, category, avgViews, followers, titles: items.map((item) => item.title), description, tier, viewRatio }),
      category,
      platform,
      contentType,
      source,
      dataSource: source ? `${source} 页面 DOM` : "页面 DOM",
      createdAt: "",
      videoCount: views.length ? String(views.length) : "",
      sampleStatus: views.length >= TARGET_COUNT ? "样本完整（12个）" : views.length ? `按实际 ${views.length} 个样本计算` : "无有效样本",
      viewRatio: Number.isFinite(viewRatio) ? viewRatio.toFixed(2) : "",
      gradeNote,
      recentViews: views.map(compactNumber).join(", "),
      recentVideoDetails: recentVideoDetails(items),
      subCategory: "",
      confidence: "",
      audienceProfile: "",
      matchScore: "",
      matchProducts: "",
      matchReason: "",
      note: "",
      collab: "",
      warnings: [
        followers ? "" : "未识别到粉丝量。",
        views.length ? "" : "未识别到有效短视频数据。",
        views.length > 0 && views.length < 3 ? "样本数量较少，评级仅供参考。" : "",
        avgViews && followers ? "" : "平均播放量或粉丝量缺失，等级留空。",
        ...warnings,
      ].filter(Boolean),
    };
    data.row = rowFromData(data);
    setNote(data.warnings.length ? data.warnings.join("；") : "抓取完成");
    return data;
  }

  async function captureCurrentPlatform() {
    const platform = currentPlatform();
    setActivePlatform(platform);
    if (platform === "YT") return captureYouTube();
    setCaptureProgress("正在识别频道", "正在识别创作者主页");
    setCaptureProgress("正在分析视频");
    const settings = await IC.storage.getSettings().catch(
      () => IC.storage.validateSettings(),
    );
    const data = platform === "IG"
      ? await captureInstagram({
        captureReels: settings.capture.instagramReels,
        multiSource: settings.capture.instagramMultiSource,
      })
      : await captureGeneric(platform);
    setCaptureProgress("完成");
    return data;
  }

  function makeIdleData(platform = currentPlatform(), message = "") {
    const msg = message || `点击“深度抓取”开始读取 ${PLATFORM_META[platform]?.label || platform} 页面数据。`;
    return {
      name: "",
      channelUrl: location.href.split("#")[0],
      followersK: "",
      email: "",
      avgViewsText: "",
      tier: "",
      analysis: msg,
      category: "",
      platform,
      apiStatus: platform === "YT" ? "等待抓取" : "",
      channelId: "",
      customUrl: "",
      country: "",
      channelVideoCount: "",
      totalViews: "",
      channelDescription: "",
      createdAt: "",
      dataSource: "",
      contentType: contentTypeFor(platform, ""),
      source: "",
      videoCount: "",
      sampleStatus: "",
      viewRatio: "",
      gradeNote: "",
      recentViews: "",
      recentVideoDetails: "",
      subCategory: "",
      confidence: "",
      audienceProfile: "",
      matchScore: "",
      matchProducts: "",
      matchReason: "",
      note: "",
      collab: "",
      warnings: [msg],
      row: rowFromData({ platform, analysis: msg, channelUrl: location.href.split("#")[0] }),
    };
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function mountRoot() {
    return document.body || document.documentElement;
  }

  function ensureEssentialStyle() {
    if (document.getElementById(ESSENTIAL_STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = ESSENTIAL_STYLE_ID;
    style.textContent = `
      #${BALL_ID} {
        position: fixed !important;
        width: 42px !important;
        height: 42px !important;
        min-width: 42px !important;
        min-height: 42px !important;
        border-radius: 50% !important;
        border: 1px solid rgba(12, 103, 91, .28) !important;
        background: #0c675b !important;
        color: #fff !important;
        box-shadow: 0 10px 28px rgba(15, 22, 18, .22) !important;
        display: grid !important;
        place-items: center !important;
        z-index: 2147483647 !important;
        visibility: visible !important;
        opacity: var(--ic-ball-opacity, .92) !important;
        pointer-events: auto !important;
        cursor: grab !important;
        padding: 0 !important;
        margin: 0 !important;
        user-select: none !important;
        touch-action: none !important;
      }
      #${BALL_ID} .tsv-ball-mark {
        font-size: 14px !important;
        font-weight: 800 !important;
        line-height: 1 !important;
      }
      #${BALL_ID} .tsv-ball-dot {
        position: absolute !important;
        right: 3px !important;
        top: 3px !important;
        width: 9px !important;
        height: 9px !important;
        border-radius: 50% !important;
        background: #37d67a !important;
        border: 1px solid #fff !important;
      }
      #${PANEL_ID} {
        z-index: 2147483647 !important;
        visibility: visible !important;
        opacity: 1 !important;
        pointer-events: auto !important;
      }
      #${BALL_ID}.ic-force-hidden,
      #${BALL_ID}.ic-user-hidden,
      #${PANEL_ID}.ic-force-hidden {
        display: none !important;
      }
    `;
    const root = document.head || document.documentElement || document.body;
    if (!root) return;
    root.appendChild(style);
  }

  function createWidget() {
    ensureEssentialStyle();
    if (!ballController) {
      ballController = IC.floatingBall.create({
        onActivate: openPanel,
        onPositionChange: positionPanelFromBall,
      });
    }
    ballController.mount().catch((error) => {
      console.warn("[Influencer Capture] floating ball mount failed", error);
    });
    return ballController;
  }

  function positionPanelFromBall() {
    const panel = document.getElementById(PANEL_ID);
    const ball = document.getElementById(BALL_ID);
    if (!panel || !ball) return;
    const rect = ball.getBoundingClientRect();
    const width = Math.min(760, window.innerWidth - 24);
    const measuredHeight = panel.getBoundingClientRect().height || 650;
    const visibleHeight = Math.min(measuredHeight, Math.max(240, window.innerHeight - 16));
    const top = clamp(
      rect.top - 16,
      8,
      Math.max(8, window.innerHeight - visibleHeight - 8),
    );
    panel.style.width = `${width}px`;
    panel.style.top = `${top}px`;
    panel.style.setProperty("--ic-panel-top", `${top}px`);
    panel.style.left = "auto";
    panel.style.right = "10px";
    panel.dataset.side = "right";
  }

  function closePanel() {
    captureGuard.cancel();
    if (videoAnalyzerController) {
      videoAnalyzerController.cancel();
      videoAnalyzerController.destroy();
    }
    videoAnalyzerController = null;
    if (currentPlatform() === "IG") {
      instagramAutoRefreshEnabled = false;
      cancelInstagramCapture("用户关闭面板");
      instagramBridgeEvidenceBuffer.reset();
    }
    const panel = document.getElementById(PANEL_ID);
    if (panel) panel.remove();
    dashboardSettingsUnsubscribe();
    dashboardSettingsUnsubscribe = () => {};
    ballController?.setDashboardElement(null);
  }

  function openPanel() {
    createWidget();
    createPanel();
    positionPanelFromBall();
  }

  function createPanel() {
    if (document.getElementById(PANEL_ID)) return;
    const root = mountRoot();
    if (!root) return;
    const platform = currentPlatform();
    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.innerHTML = IC.dashboard.template({
      platform,
      platformLabel: PLATFORM_META[platform]?.label || platform,
    });
    IC.dashboard.applyTheme(panel, "system");
    root.appendChild(panel);
    ballController?.setDashboardElement(panel);
    videoAnalyzerController = IC.videoBatchAnalyzer.create({
      panel,
      storage: IC.storage,
      queryClient: IC.multiPlatformQuery,
      exporter: IC.videoExport,
    });
    videoAnalyzerController.mount();
    IC.storage?.getSettings?.().then((settings) => {
      if (document.getElementById(PANEL_ID) === panel) {
        applyCreatorExportColumns(settings);
        rebuildFromFields();
        IC.dashboard.applyTheme(panel, settings.theme, settings.customTheme);
        const ball = document.getElementById(BALL_ID);
        if (ball && settings.theme === "custom") {
          ball.style.setProperty("--color-floating-ball", settings.customTheme.floatingBall);
        } else if (ball) {
          ball.style.removeProperty("--color-floating-ball");
        }
      }
    }).catch(() => {});
    dashboardSettingsUnsubscribe();
    dashboardSettingsUnsubscribe = IC.storage?.subscribe?.((settings) => {
      if (document.getElementById(PANEL_ID) === panel) {
        applyCreatorExportColumns(settings);
        rebuildFromFields();
        IC.dashboard.applyTheme(panel, settings.theme, settings.customTheme);
        const ball = document.getElementById(BALL_ID);
        if (ball && settings.theme === "custom") {
          ball.style.setProperty("--color-floating-ball", settings.customTheme.floatingBall);
        } else if (ball) {
          ball.style.removeProperty("--color-floating-ball");
        }
      }
    }) || (() => {});
    bindPanel();
  }

  function setActiveWorkspace(workspace = "creator") {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    if (workspace === "settings") {
      openYouTubeApiSettings();
      return;
    }
    const nextWorkspace = workspace === "video" ? "video" : "creator";
    panel.dataset.workspace = nextWorkspace;
    const creatorWorkspace = panel.querySelector("#tsv-creator-workspace");
    if (creatorWorkspace) creatorWorkspace.hidden = nextWorkspace !== "creator";
    panel.querySelectorAll(".tsv-feature-tab").forEach((tab) => {
      const selected = tab.dataset.workspace === nextWorkspace;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-selected", String(selected));
    });
    if (nextWorkspace === "video") {
      videoAnalyzerController?.show();
    } else {
      videoAnalyzerController?.hide();
    }
    positionPanelFromBall();
  }

  function setActivePlatform(platform = currentPlatform()) {
    const panel = document.getElementById(PANEL_ID);
    IC.dashboard?.setPlatform(panel, platform);
    const f = fields();
    if (f.platform) f.platform.value = platform;
    const reelsButton = document.getElementById("tsv-open-reels");
    if (reelsButton) reelsButton.hidden = currentPlatform() !== "IG";
    const instagramSection = document.getElementById("tsv-instagram-profile");
    if (instagramSection) instagramSection.hidden = platform !== "IG";
    const youtubeApiSection = document.getElementById("tsv-youtube-api");
    if (youtubeApiSection) youtubeApiSection.hidden = platform !== "YT";
  }

  function fields() {
    return Object.fromEntries(FIELD_IDS.map((id) => [id, document.getElementById(`tsv-${id}`)]));
  }

  function dataFromFields() {
    const f = fields();
    return {
      name: clean(f.name?.value),
      channelUrl: clean(f.channelUrl?.value),
      followersK: clean(f.followersK?.value),
      email: clean(f.email?.value),
      avgViewsText: clean(f.avgViewsText?.value),
      tier: clean(f.tier?.value),
      analysis: clean(f.analysis?.value),
      category: clean(f.category?.value),
      platform: clean(f.platform?.value) || currentPlatform(),
      username: clean(f.username?.value),
      displayName: clean(f.displayName?.value),
      posts: clean(f.posts?.value),
      following: clean(f.following?.value),
      bio: clean(f.bio?.value),
      apiStatus: clean(f.apiStatus?.value),
      channelId: clean(f.channelId?.value),
      customUrl: clean(f.customUrl?.value),
      country: clean(f.country?.value),
      channelVideoCount: clean(f.channelVideoCount?.value),
      totalViews: clean(f.totalViews?.value),
      channelDescription: clean(f.channelDescription?.value),
      createdAt: clean(f.createdAt?.value),
      dataSource: clean(f.dataSource?.value),
      contentType: clean(f.contentType?.value),
      source: clean(f.source?.value),
      videoCount: clean(f.videoCount?.value),
      sampleStatus: clean(f.sampleStatus?.value),
      viewRatio: clean(f.viewRatio?.value),
      gradeNote: clean(f.gradeNote?.value),
      recentViews: clean(f.recentViews?.value),
      recentVideoDetails: clean(f.recentVideoDetails?.value),
      subCategory: clean(f.subCategory?.value),
      confidence: clean(f.confidence?.value),
      audienceProfile: clean(f.audienceProfile?.value),
      matchScore: clean(f.matchScore?.value),
      matchProducts: clean(f.matchProducts?.value),
      matchReason: clean(f.matchReason?.value),
      analysisEvidence: clean(f.analysisEvidence?.value),
      commentSampleCount: clean(f.commentSampleCount?.value),
      vidiqStatus: clean(f.vidiqStatus?.value),
      contentPillars: clean(f.contentPillars?.value),
      riskFlags: clean(f.riskFlags?.value),
      note: clean(f.note?.value),
      collab: clean(f.collab?.value),
    };
  }

  function rebuildFromFields() {
    const output = document.getElementById("tsv-output");
    if (output) output.textContent = rowFromData(dataFromFields());
  }

  function render(data) {
    const panel = document.getElementById(PANEL_ID);
    const output = document.getElementById("tsv-output");
    if (!panel || !output) return false;
    const f = fields();
    for (const id of FIELD_IDS) {
      if (f[id]) f[id].value = data[id] || "";
    }
    setActivePlatform(data.platform || currentPlatform());
    output.textContent = data.row || rowFromData(data);
    setNote((data.warnings || []).join("；"));
    return true;
  }

  function clearPanel() {
    captureGuard.cancel();
    if (currentPlatform() === "IG") {
      instagramAutoRefreshEnabled = false;
      cancelInstagramCapture("用户清空数据");
    }
    render(makeIdleData(currentPlatform()));
    setCaptureProgress("", "等待抓取");
  }

  async function runDeepCapture({ automatic = false } = {}) {
    const panelAtStart = document.getElementById(PANEL_ID);
    if (!panelAtStart) return;
    const captureToken = captureGuard.start(panelAtStart);
    const btn = panelAtStart.querySelector("#tsv-deep");
    if (btn) btn.disabled = true;
    if (currentPlatform() === "IG" && !automatic) instagramAutoRefreshEnabled = true;
    try {
      const data = await captureCurrentPlatform();
      if (!captureGuard.isCurrent(
        captureToken,
        document.getElementById(PANEL_ID),
      )) return;
      render(data);
      if (!clean(data?.name)) {
        setCaptureProgress("", data?.warnings?.[0] || "未抓取到有效数据");
      }
    } catch (error) {
      if (!captureGuard.isCurrent(
        captureToken,
        document.getElementById(PANEL_ID),
      )) return;
      if (error?.code === "INSTAGRAM_CAPTURE_CANCELLED") {
        setNote("Instagram页面已切换，正在等待新主页加载……");
        setCaptureProgress("", "页面已切换");
      } else {
        console.warn("[Influencer TSV] capture failed", error);
        setNote(`抓取失败：${error?.message || "未知错误"}`);
        setCaptureProgress("", "抓取失败");
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function openInstagramReelsPage() {
    if (currentPlatform() !== "IG") {
      setNote("请先打开Instagram红人主页");
      return;
    }
    const username = instagramUsernameFromUrl();
    if (!username) {
      setNote("当前不是Instagram红人主页");
      return;
    }
    location.assign(`${normalizeInstagramProfileUrl(username)}reels/`);
  }

  async function openYouTubeApiSettings() {
    const response = await IC.settingsLink.open();
    if (!response?.ok) {
      setNote(response?.code === "EXTENSION_RUNTIME_UNAVAILABLE"
        ? "API 设置页仅在 Chrome 扩展版中可用。"
        : response?.message || "无法打开 API 设置页。");
    }
  }

  function bindPanel() {
    document.querySelectorAll(".tsv-feature-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        setActiveWorkspace(tab.dataset.workspace);
      });
    });
    document.querySelectorAll(".tsv-platform-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        setActivePlatform(tab.dataset.platform);
        setNote(`已选择 ${PLATFORM_META[tab.dataset.platform].label}。请切换到对应平台主页后点击深度抓取。`);
      });
    });
    document.getElementById("tsv-deep").addEventListener("click", () => runDeepCapture());
    document.getElementById("tsv-copy").addEventListener("click", async () => {
      await refreshCreatorExportColumns().catch(() => {});
      rebuildFromFields();
      await navigator.clipboard.writeText(document.getElementById("tsv-output").textContent);
      setNote("TSV 已复制");
    });
    document.getElementById("tsv-clear").addEventListener("click", clearPanel);
    document.getElementById("tsv-open-reels").addEventListener("click", openInstagramReelsPage);
    document.getElementById("tsv-youtube-api-settings").addEventListener("click", openYouTubeApiSettings);
    document.getElementById("tsv-settings").addEventListener("click", openYouTubeApiSettings);
    document.getElementById("tsv-close").addEventListener("click", closePanel);
    render(makeIdleData(currentPlatform()));
    setCaptureProgress("", "等待抓取");
    setActiveWorkspace("creator");
  }

  function normalizeMount() {
    if (!document.body) return;
    const ball = document.getElementById(BALL_ID);
    const panel = document.getElementById(PANEL_ID);
    if (ball && ball.parentElement !== document.body) document.body.appendChild(ball);
    if (panel && panel.parentElement !== document.body) document.body.appendChild(panel);
  }

  function boot() {
    try {
      ensureEssentialStyle();
      createWidget();
      normalizeMount();
      const ball = document.getElementById(BALL_ID);
      if (!ball) return;
      ball.classList.add("tsv-ready");
      ball.title = `${PLATFORM_META[currentPlatform()]?.label || "平台"} 红人数据抓取`;
      IC.logger?.debug("boot", `widget ready ${SCRIPT_VERSION}`);
    } catch (error) {
      console.warn(`[Influencer TSV Capture ${SCRIPT_VERSION}] failed to boot`, error);
    }
  }

  let lastUrl = location.href;

  function handleRouteChange(source = "url-check") {
    const nextUrl = location.href;
    if (nextUrl === lastUrl) return;
    const previousUrl = lastUrl;
    lastUrl = nextUrl;
    captureGuard.cancel();
    const wasInstagram = /(^|\.)instagram\.com$/i.test(new URL(previousUrl).hostname);
    const isInstagram = currentPlatform() === "IG";
    if (wasInstagram || isInstagram) {
      cancelInstagramCapture(`SPA路由变化：${source}`);
      instagramBridgeEvidenceBuffer.reset();
    }
    instagramDebug("页面路由变化", { source, previousUrl, nextUrl, pageType: isInstagram ? detectInstagramPageType() : "other" });

    boot();
    setActivePlatform(currentPlatform());
    if (document.getElementById(PANEL_ID)) {
      render(makeIdleData(currentPlatform(), isInstagram ? "Instagram页面已切换，正在等待新主页加载……" : "页面已切换，请点击深度抓取"));
      setCaptureProgress("", "页面已切换");
    }

    clearTimeout(instagramRouteTimer);
    if (
      isInstagram &&
      instagramAutoRefreshEnabled &&
      document.getElementById(PANEL_ID) &&
      ["profile", "profile_reels"].includes(detectInstagramPageType())
    ) {
      instagramRouteTimer = setTimeout(() => {
        if (!instagramCaptureActive && document.getElementById(PANEL_ID)) runDeepCapture({ automatic: true });
      }, 900);
    }
  }

  function scheduleRouteCheck(source = "dom") {
    clearTimeout(routeCheckTimer);
    routeCheckTimer = setTimeout(() => handleRouteChange(source), 250);
  }

  function installSpaRouteListeners() {
    if (window.__influencerTsvSpaListenersInstalled) return;
    window.__influencerTsvSpaListenersInstalled = true;

    for (const method of ["pushState", "replaceState"]) {
      const original = history[method];
      if (typeof original !== "function") continue;
      try {
        history[method] = function patchedHistoryMethod(...args) {
          const result = original.apply(this, args);
          scheduleRouteCheck(method);
          return result;
        };
      } catch (error) {
        instagramDebug("无法包装History方法，改用URL轮询", { method, message: error?.message });
      }
    }
    window.addEventListener("popstate", () => scheduleRouteCheck("popstate"));

    const observer = new MutationObserver(() => {
      if (location.href !== lastUrl) scheduleRouteCheck("main-dom");
    });
    const observeRoot = document.documentElement || document;
    observer.observe(observeRoot, { childList: true, subtree: true });

    const recordInteraction = (event) => {
      if (currentPlatform() !== "IG") return;
      if (event.target?.closest?.(`#${PANEL_ID}, #${BALL_ID}`)) return;
      instagramInteractionAt = Date.now();
    };
    window.addEventListener("wheel", recordInteraction, { passive: true, capture: true });
    window.addEventListener("touchstart", recordInteraction, { passive: true, capture: true });
    window.addEventListener("pointerdown", recordInteraction, { passive: true, capture: true });
    window.addEventListener("keydown", recordInteraction, { capture: true });
  }

  function registerUserscriptMenu() {
    if (typeof GM_registerMenuCommand !== "function" || window.__influencerTsvMenuRegistered) return;
    window.__influencerTsvMenuRegistered = true;
    GM_registerMenuCommand("显示红人抓取悬浮球", () => {
      boot();
    });
    GM_registerMenuCommand("打开红人抓取面板", () => {
      boot();
      openPanel();
    });
  }

  registerUserscriptMenu();
  installSpaRouteListeners();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  }
  boot();
  window.addEventListener("pageshow", boot);
  document.addEventListener("yt-navigate-finish", () => setTimeout(boot, 300));

  let startupChecks = 0;
  const startupTimer = setInterval(() => {
    startupChecks += 1;
    boot();
    if (document.getElementById(BALL_ID) && startupChecks >= 20) clearInterval(startupTimer);
  }, 1000);

  setInterval(() => {
    const missingBall = !document.getElementById(BALL_ID);
    if (location.href !== lastUrl) scheduleRouteCheck("url-poll");
    if (missingBall) setTimeout(boot, 300);
  }, 1000);
})();
