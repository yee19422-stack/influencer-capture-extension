(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const RULES = [
    {
      category: "Outdoor",
      categoryLabel: "户外",
      subcategories: [
        {
          name: "Camping",
          label: "露营",
          keywords: [
            "camping", "camp", "tent", "hot tent", "camp cooking",
            "off grid", "backcountry", "bushcraft", "outdoor gear",
            "wild camping", "露营", "帐篷", "野营", "户外装备",
          ],
          audience: "关注露营场景、户外装备和实用技巧的人群",
          products: ["露营装备", "电动自行车", "户外电源", "户外炊具"],
        },
        {
          name: "Hiking",
          label: "徒步",
          keywords: [
            "hiking", "hike", "trail", "trekking", "backpacking",
            "mountain walk", "徒步", "登山", "步道",
          ],
          audience: "关注徒步路线、轻量装备和山野体验的人群",
          products: ["徒步装备", "户外服饰", "运动相机", "导航设备"],
        },
        {
          name: "Survival",
          label: "生存",
          keywords: [
            "survival", "survive", "prepper", "emergency shelter",
            "fire making", "wilderness skills", "生存", "应急", "荒野求生",
          ],
          audience: "关注荒野技能、应急准备和耐用装备的人群",
          products: ["应急装备", "多功能工具", "户外照明", "储能设备"],
        },
        {
          name: "Fishing",
          label: "钓鱼",
          keywords: [
            "fishing", "angler", "bass fishing", "fly fishing", "catch fish",
            "钓鱼", "路亚", "垂钓",
          ],
          audience: "关注垂钓技巧、渔具实测和水域体验的人群",
          products: ["渔具", "户外服饰", "船艇配件", "运动相机"],
        },
        {
          name: "Hunting",
          label: "狩猎",
          keywords: [
            "hunting", "hunter", "bowhunting", "bow hunting", "archery",
            "whitetail", "狩猎", "弓箭", "射箭",
          ],
          audience: "关注狩猎、射箭技巧和专业户外装备的人群",
          products: ["狩猎装备", "弓箭配件", "户外服饰", "光学设备"],
        },
      ],
    },
    {
      category: "Technology",
      categoryLabel: "科技",
      subcategories: [
        {
          name: "AI",
          label: "人工智能",
          keywords: [
            "artificial intelligence", "machine learning", "generative ai",
            "chatgpt", "local llm", "llm", "ai agent", "ai tools",
            "automation", "人工智能", "大模型", "智能体",
          ],
          audience: "关注人工智能工具、效率提升和自动化应用的人群",
          products: ["AI 软件", "效率工具", "云服务", "智能硬件"],
        },
        {
          name: "Coding",
          label: "编程",
          keywords: [
            "coding", "programming", "developer", "software development",
            "javascript", "python", "web development", "编程", "开发教程",
          ],
          audience: "关注软件开发、编程教程和开发工具的人群",
          products: ["开发工具", "在线课程", "云服务", "电脑设备"],
        },
        {
          name: "Gadgets",
          label: "数码产品",
          keywords: [
            "gadget", "smartphone", "laptop", "camera review", "tech review",
            "smart home", "headphones", "unboxing", "数码", "手机", "电脑",
            "智能家居",
          ],
          audience: "关注消费电子、智能家居和产品实测的人群",
          products: ["消费电子", "智能家居", "电脑配件", "影像设备"],
        },
      ],
    },
    {
      category: "Automotive",
      categoryLabel: "汽车",
      subcategories: [
        {
          name: "Ebike",
          label: "整车测评",
          categoryLabel: "电动自行车",
          keywords: [
            "electric bicycle", "electric bicycles", "electric bike",
            "electric bikes", "e-bike", "e-bikes", "ebike", "ebikes",
            "e biking", "e-biking", "pedal assist", "fat tire bike",
            "电动自行车", "电助力自行车", "电助力", "电单车",
          ],
          audience: "关注电动自行车选购、性能实测、骑行体验和实用技巧的人群",
          products: ["电动自行车", "骑行配件", "电池与充电设备", "车载运输装备"],
        },
        {
          name: "EV",
          label: "电动车",
          keywords: [
            "electric vehicle", "electric car", "ev", "ev charging", "ev charger",
            "home charger", "battery range", "tesla", "rivian", "电动汽车",
            "充电桩", "续航",
          ],
          audience: "关注电动车使用、充电体验和新能源技术的人群",
          products: ["充电设备", "车载用品", "新能源配件", "汽车电子"],
        },
        {
          name: "Motorcycle",
          label: "摩托车",
          keywords: [
            "motorcycle", "motorbike", "bike ride", "motocross", "motorcycle gear",
            "摩托车", "骑行装备", "机车",
          ],
          audience: "关注摩托骑行、车辆维护和骑行装备的人群",
          products: ["摩托配件", "骑行装备", "头盔", "运动相机"],
        },
        {
          name: "Cars",
          label: "汽车",
          keywords: [
            "car review", "truck", "automotive", "vehicle", "auto repair",
            "car build", "camper van", "van conversion", "honda element",
            "汽车", "卡车", "改装", "车载",
          ],
          audience: "关注汽车体验、车辆改装和车载装备的人群",
          products: ["汽车配件", "车载电源", "工具装备", "车载冰箱"],
        },
      ],
    },
    {
      category: "Lifestyle",
      categoryLabel: "生活方式",
      subcategories: [
        {
          name: "Homestead",
          label: "自给家园",
          categoryLabel: "农场生活",
          keywords: [
            "homestead", "homesteading", "working homestead", "future homestead",
            "raise animals", "raising animals", "livestock", "farm equipment",
            "farm work", "rural property", "acre property", "chicken coop",
            "self sufficient farm", "self-sufficient farm", "自给农场",
            "农场生活", "乡村生活", "家园建设", "动物养殖", "牲畜", "农机",
          ],
          audience: "关注乡村农场、自给家园建设、动物养殖和土地维护的人群",
          products: ["农机工具", "园艺用品", "养殖设备", "户外与家居建设用品"],
        },
        {
          name: "Travel",
          label: "旅行",
          keywords: [
            "travel", "road trip", "destination", "hotel review", "flight",
            "rv living", "travel trailer", "motorhome", "旅行", "房车", "旅居",
          ],
          audience: "关注旅行目的地、出行体验和旅居生活的人群",
          products: ["旅行用品", "行李箱", "房车用品", "预订服务"],
        },
        {
          name: "Family",
          label: "家庭生活",
          keywords: [
            "family life", "family vlog", "family vlogging", "parenting", "with kids",
            "our kids", "our children", "children", "mom life", "dad life",
            "family routine", "intercultural vlogging", "intercultural family",
            "married", "wife", "husband", "home organization", "家庭", "亲子",
            "育儿", "家居整理", "跨文化家庭",
          ],
          audience: "关注亲子生活、家庭日常和家居实用内容的人群",
          products: ["家居用品", "母婴用品", "厨房用品", "家庭出行产品"],
        },
        {
          name: "Daily Vlog",
          label: "日常生活",
          keywords: [
            "daily vlog", "day in my life", "weekly vlog", "morning routine",
            "lifestyle vlog", "日常记录", "生活记录", "我的一天",
          ],
          audience: "关注日常生活、个人体验和生活方式分享的人群",
          products: ["生活用品", "个护产品", "服饰", "内容创作设备"],
        },
      ],
    },
    {
      category: "Fitness",
      categoryLabel: "运动健身",
      subcategories: [
        {
          name: "Workout",
          label: "健身训练",
          keywords: [
            "workout", "gym", "strength training", "bodybuilding", "squat",
            "mobility", "training plan", "fitness routine", "健身", "力量训练",
          ],
          audience: "关注力量训练、体能提升和科学健身的人群",
          products: ["健身器材", "运动服饰", "营养补剂", "健康设备"],
        },
        {
          name: "Sports",
          label: "体育运动",
          keywords: [
            "sports", "football", "basketball", "soccer", "tennis", "golf",
            "running", "marathon", "体育", "篮球", "足球", "跑步",
          ],
          audience: "关注体育赛事、运动技巧和训练表现的人群",
          products: ["运动装备", "运动服饰", "智能穿戴", "赛事服务"],
        },
      ],
    },
    {
      category: "Gaming",
      categoryLabel: "游戏",
      subcategories: [
        {
          name: "General Gaming",
          label: "游戏",
          keywords: [
            "gaming", "gameplay", "video game", "boss fight", "game review",
            "rpg", "esports", "playthrough", "游戏", "电竞", "实况",
          ],
          audience: "关注游戏体验、攻略和硬件表现的玩家人群",
          products: ["游戏设备", "电脑外设", "游戏软件", "直播设备"],
        },
      ],
    },
  ];

  const UNKNOWN = Object.freeze({
    category: "Other",
    subCategory: "Insufficient Evidence",
    categoryLabel: "其他",
    subCategoryLabel: "证据不足",
    audienceProfile: "当前公开内容不足以形成稳定受众画像",
    matchProducts: [],
  });

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function normalizeText(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  function containsKeyword(text, keyword) {
    if (!text || !keyword) return false;
    if (/[\u3400-\u9fff]/.test(keyword) || /[^a-z0-9 ]/i.test(keyword)) {
      return text.includes(keyword);
    }
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(text);
  }

  function keywordHits(text, keywords) {
    return keywords.filter((keyword) => containsKeyword(text, keyword));
  }

  function scoreRules(channel, videos, { comments = [], vidiqText = "" } = {}) {
    const description = normalizeText(channel?.description);
    const recentVideos = (Array.isArray(videos) ? videos : []).slice(0, 12);

    return RULES.flatMap((categoryRule) => categoryRule.subcategories.map((rule) => {
      let score = 0;
      const evidenceScores = new Map();
      const recentMatches = new Set();

      const addHits = (text, weight, videoIndex = null) => {
        const hits = keywordHits(text, rule.keywords);
        for (const hit of hits) {
          const phraseBonus = hit.includes(" ") ? 1.15 : 1;
          const points = weight * phraseBonus;
          score += points;
          evidenceScores.set(hit, (evidenceScores.get(hit) || 0) + points);
        }
        if (hits.length && videoIndex !== null && videoIndex < 12) {
          recentMatches.add(videoIndex);
        }
      };

      addHits(description, 4);
      recentVideos.forEach((video, index) => {
        addHits(normalizeText(video?.title), 3, index);
      });
      addHits(normalizeText(recentVideos.map((video) => video?.description).join(" ")), 0.35);
      addHits(normalizeText(recentVideos.flatMap((video) => video?.tags || []).join(" ")), 0.6);
      comments.slice(0, 30).forEach((comment) => {
        addHits(normalizeText(comment?.text || comment), 0.15);
      });
      addHits(normalizeText(vidiqText), 1.5);

      const evidence = [...evidenceScores.entries()]
        .sort((left, right) => right[1] - left[1])
        .slice(0, 6)
        .map(([keyword]) => keyword);

      return {
        ...rule,
        category: categoryRule.category,
        categoryLabel: rule.categoryLabel || categoryRule.categoryLabel,
        score,
        evidence,
        recentMatches,
      };
    }));
  }

  function selectClassification(scoredRules, videoCount) {
    const ordered = [...scoredRules].sort((left, right) => right.score - left.score);
    const winner = ordered[0];
    const total = ordered.reduce((sum, item) => sum + item.score, 0);
    if (!winner || winner.score < 4) {
      return { ...UNKNOWN, confidence: 0, evidence: [], score: 0, coverage: 0 };
    }

    const recentBase = Math.min(Math.max(videoCount, 1), 12);
    const share = total > 0 ? winner.score / total : 0;
    const coverage = winner.recentMatches.size / recentBase;
    const evidenceFactor = Math.min(winner.evidence.length / 5, 1);
    const strength = Math.min(winner.score / 45, 1);
    const confidence = clamp(
      share * 0.4 + coverage * 0.3 + evidenceFactor * 0.15 + strength * 0.15,
      0,
      0.99,
    );

    return {
      category: winner.category,
      subCategory: winner.name,
      categoryLabel: winner.categoryLabel,
      subCategoryLabel: winner.label,
      confidence,
      evidence: winner.evidence,
      audienceProfile: winner.audience,
      matchProducts: [...winner.products],
      score: winner.score,
      coverage,
    };
  }

  function calculateCommercialMatch(classification, videos, ratingSample = {}, contentPillars = []) {
    if (classification.category === "Other") {
      return {
        matchScore: 0,
        matchReason: "可用内容证据与表现数据不足，暂不建议仅凭当前结果判断商业匹配。",
      };
    }

    const relevance = 25
      + classification.confidence * 15
      + Math.min(classification.evidence.length * 2, 10);
    const consistency = classification.coverage * 20;

    const averageViews = Number(ratingSample.averageViews);
    const followers = Number(ratingSample.followers);
    const hasPerformance = Number.isFinite(averageViews)
      && averageViews >= 0
      && Number.isFinite(followers)
      && followers > 0;
    const viewRatio = hasPerformance ? averageViews / followers : null;
    const vertical = ["shorts", "reels", "tiktok", "vertical"].includes(
      String(ratingSample.contentType || "").toLowerCase(),
    );
    const performanceTarget = vertical ? 4 : 1;
    const performance = hasPerformance
      ? Math.min(viewRatio / performanceTarget, 1) * 20
      : 0;

    const sampleCount = Number(ratingSample.sampleCount) > 0
      ? Number(ratingSample.sampleCount)
      : Math.min(Array.isArray(videos) ? videos.length : 0, 20);
    const reliability = Math.min(sampleCount / 12, 1) * 10;
    const matchScore = Math.round(clamp(
      relevance + consistency + performance + reliability,
      0,
      100,
    ));

    const consistencyText = classification.coverage >= 0.6
      ? "近期内容主题持续且场景集中"
      : "已有明确主题，但近期内容覆盖仍有波动";
    const performanceText = hasPerformance
      ? `，当前页播放样本可用于辅助评估`
      : "；粉丝量或当前页播放样本缺失，商业评分未计入播放表现";
    const positioningText = contentPillars.length
      ? `频道以${contentPillars.slice(0, 2).join("、")}为核心，`
      : "";
    return {
      matchScore,
      matchReason: `${positioningText}${consistencyText}，与${classification.matchProducts.slice(0, 3).join("、")}的使用人群匹配${performanceText}。`,
    };
  }

  function descriptionSummary(value) {
    const sanitized = String(value || "")
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "")
      .replace(/\bhttps?:\/\/[^\s)]+/gi, "")
      .replace(/\b(?:contact|e-?mail|business inquiries?)\s*[:：]?\s*/gi, "")
      .replace(/\(?\s*(?:affiliate|sponsored|paid promotion)\s*\)?/gi, "");
    const lines = sanitized
      .replace(/\r/g, "\n")
      .split(/\n+|(?<=[.!?])\s+/)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter((line) => (
        line.length >= 12
        && !/(?:^|\s)(?:e-?mail|business inquiries?)\s*[:：]/i.test(line)
        && !/amazon associate|qualifying purchases|affiliate links?/i.test(line)
      ));
    if (!lines.length) return "";
    const normalized = normalizeText(lines.join(" "));
    const topicRules = [
      [/stories?|ideas?/, "个人故事与观点"],
      [/handmade|miniature|paper theaters?/, "手工微缩场景与纸艺剧场"],
      [/stop[- ]motion/, "定格动画布景"],
      [/lighting experiments?/, "灯光实验"],
      [/review|comparison|hands[- ]on|实测|测评|评测/, "产品测评"],
      [/tutorial|how[- ]to|tips?|教程|技巧/, "实用教程"],
      [/diy|build|making|制作|改造/, "动手制作"],
    ];
    const topics = topicRules
      .filter(([pattern]) => pattern.test(normalized))
      .map(([, label]) => label);
    if (topics.length) {
      const uniqueTopics = [...new Set(topics)].slice(0, 4);
      return `频道简介显示该博主主要分享${uniqueTopics.join("、")}等内容。`;
    }

    const selected = [];
    let length = 0;
    for (const line of lines) {
      if (selected.length >= 2 || length >= 220) break;
      const remaining = 220 - length;
      const excerpt = line.length > remaining
        ? `${line.slice(0, Math.max(remaining - 1, 1)).trim()}…`
        : line;
      selected.push(excerpt);
      length += excerpt.length;
    }
    const excerpt = selected.join(" ").replace(/[。.!?]+$/, "");
    return excerpt ? `频道内容主要围绕简介所述的“${excerpt}”展开。` : "";
  }

  function deriveContentPillars(corpus, classification) {
    const rules = [
      [/family|kids?|children|parenting|mom|dad|wife|husband|marriage|家庭|亲子|育儿|婚姻/, "家庭与亲子日常"],
      [/intercultural|kenya|kenyan|swahili|america(?:n)?|bilingual|跨文化|肯尼亚|斯瓦希里|双语/, "跨文化生活"],
      [/jesus|christian|bible|faith|pray|godly|church|基督|圣经|信仰|祷告/, "信仰与价值观"],
      [/review|worth it|comparison|unboxing|test(?:ing)?|测评|评测|开箱|实测/, "产品体验与测评"],
      [/camping|tent|off grid|outdoor|露营|帐篷|户外/, "户外场景"],
      [/e-?bike|electric bike|cycling|ride|骑行|电动自行车/, "骑行与出行"],
      [/homestead|farm|livestock|garden|农场|家园|养殖|园艺/, "乡村家园经营"],
      [/daily vlog|vlogging|day in|life update|日常|生活记录/, "日常 Vlog"],
      [/iphone|robot|gadget|smartphone|tech|手机|数码|科技/, "消费科技体验"],
    ];
    const pillars = rules.filter(([pattern]) => pattern.test(corpus)).map(([, label]) => label);
    if (classification.category !== "Other" && !pillars.length) {
      pillars.push(`${classification.categoryLabel}${classification.subCategoryLabel}`);
    }
    return [...new Set(pillars)].slice(0, 4);
  }

  function deriveAudienceSignals(corpus, comments) {
    const signals = [];
    if (/kenya|kenyan|swahili|kiswahili|肯尼亚|斯瓦希里/.test(corpus)) {
      signals.push("覆盖肯尼亚/斯瓦希里语及英语跨文化受众");
    } else if (/bilingual|双语/.test(corpus)) {
      signals.push("具有双语或跨语言受众特征");
    }
    if (/jesus|christian|bible|faith|pray|godly|基督|圣经|信仰|祷告/.test(corpus)) {
      signals.push("受众关注家庭关系与基督信仰价值观");
    }
    if (/family|kids?|children|parenting|家庭|亲子|育儿/.test(corpus)) {
      signals.push("核心受众偏家庭生活与亲子消费人群");
    }
    const commentText = normalizeText(comments.map((comment) => comment?.text || comment).join(" "));
    if (/\?|how|where|which|worth|price|buy|recommend|适合|哪里|怎么|价格|购买/.test(commentText)) {
      signals.push("公开评论出现问题与决策型互动");
    }
    return [...new Set(signals)].slice(0, 4);
  }

  function deriveRiskFlags(classification, contentPillars, ratingSample, comments) {
    const risks = [];
    if (contentPillars.length >= 4) risks.push("内容主题较多，合作需匹配具体视频场景");
    if (classification.confidence < 0.45) risks.push("内容定位置信度偏低");
    if (Number(ratingSample?.sampleCount || 0) > 0 && Number(ratingSample.sampleCount) < 6) {
      risks.push("播放样本较少");
    }
    if (!comments.length) risks.push("公开评论证据不可用");
    return risks.slice(0, 4);
  }

  function analysisFor(classification, corpus, channelDescription = "", context = {}) {
    if (classification.category === "Other") {
      const summary = descriptionSummary(channelDescription);
      return summary
        || "频道简介和近期标题未显示明确的内容方向，建议补充公开简介后再判断。";
    }

    const templates = {
      Camping: "户外露营与装备实测博主，近期内容集中在帐篷露营、野外生活和营地装备。内容场景明确、实用属性强，适合露营装备、户外电源及出行类产品合作。",
      Hiking: "徒步与山野体验博主，内容围绕路线体验、轻量装备和户外技巧展开。受众目标清晰，适合徒步装备、户外服饰和影像产品合作。",
      Survival: "荒野生存与应急装备博主，重点分享野外技能、应急准备和耐用工具实测。内容功能性强，适合工具、照明及储能类产品合作。",
      Fishing: "垂钓技巧与渔具实测博主，近期内容聚焦钓法、目标鱼种和水域体验。垂直度较高，适合渔具、户外服饰和船艇配件合作。",
      Hunting: "狩猎与射箭装备博主，内容覆盖实战技巧、器材调校和户外场景。专业属性突出，适合弓箭配件、光学设备和户外装备合作。",
      AI: "人工智能工具与效率应用博主，内容聚焦 AI 工具、自动化工作流和实际使用教程。受众偏科技与生产力人群，适合软件、云服务和智能硬件合作。",
      Coding: "编程与软件开发博主，持续分享开发教程、工具链和项目实践。内容学习价值明确，适合开发工具、云服务、课程及电脑设备合作。",
      Gadgets: "消费科技与数码产品实测博主，内容覆盖设备体验、功能对比和使用场景。购买决策属性较强，适合消费电子、智能家居及电脑配件合作。",
      Ebike: "电动自行车整车测评与骑行体验博主，内容聚焦不同品牌 E-bike 的性能、配置、骑行场景和实用技巧。产品评测与购买决策属性强，适合电动自行车、骑行配件及充电设备合作。",
      EV: "电动车使用与技术实测博主，内容围绕续航、充电和真实用车体验展开。受众对新能源产品关注度高，适合充电设备、车载用品和汽车电子合作。",
      Motorcycle: "摩托骑行与装备实测博主，内容覆盖骑行体验、车辆维护和安全装备。场景化与兴趣属性强，适合摩托配件、骑行装备和运动相机合作。",
      Cars: "汽车体验与车辆改装博主，内容聚焦车型使用、动手改装和车载装备。实用决策属性强，适合汽车配件、工具和车载电子产品合作。",
      Homestead: "乡村农场与自给家园建设博主，内容围绕土地开发、住宅建设、动物养殖、园艺和农场设备使用展开。近期视频持续记录农地维护与农场建设，方向明确，适合农机工具、园艺养殖、户外及家居建设类产品合作。",
      Travel: "旅行与出行体验博主，内容围绕目的地、路线和旅居场景展开。具备较强场景展示能力，适合旅行用品、住宿服务和出行产品合作。",
      Family: "家庭生活与实用家居博主，内容聚焦亲子日常、家庭流程和居家整理。受众以家庭消费人群为主，适合家居、母婴和家庭出行产品合作。",
      "Daily Vlog": "生活方式与日常记录博主，内容以个人体验、日常流程和生活好物为主。人格化表达较强，适合生活用品、个护和服饰类产品合作。",
      Workout: "健身训练与动作教学博主，内容覆盖力量训练、训练计划和体能提升。受众目标明确，适合健身器材、运动服饰和健康产品合作。",
      Sports: "体育运动与训练表现博主，内容聚焦运动技巧、赛事体验和装备使用。兴趣人群集中，适合运动装备、智能穿戴和赛事服务合作。",
      "General Gaming": "游戏内容与攻略博主，持续分享玩法实况、评测和进阶技巧。玩家受众集中，适合游戏设备、电脑外设和直播产品合作。",
    };

    const base = templates[classification.subCategory]
      || `${classification.categoryLabel}${classification.subCategoryLabel}内容博主，近期主题较为集中，受众与相关产品使用场景具有匹配度。`;

    if (classification.subCategory === "Homestead") {
      const topics = [
        [/land|property|acres?|clearing|storm damage|farm work|土地|农地/, "土地开发与维护"],
        [/log home|home build|house build|cabin build|住宅|建房|家园建设/, "住宅与家园建设"],
        [/raise animals|raising animals|livestock|chickens?|rabbits?|goats?|pigs?|pasture|动物养殖|牲畜|养鸡|养兔/, "动物养殖"],
        [/garden|growing season|vegetable|orchard|园艺|种植|菜园|果园/, "园艺种植"],
        [/farm equipment|tractor|mower|fuel station|农机|拖拉机|设备/, "农机与设备使用"],
      ]
        .filter(([pattern]) => pattern.test(corpus))
        .map(([, topic]) => topic);
      const focus = [...new Set(topics)].slice(0, 5);
      const focusText = focus.length
        ? focus.join("、")
        : "自给家园建设与乡村生活";
      return `乡村农场与自给家园建设博主，内容围绕${focusText}展开。频道以真实乡村生活和长期家园经营为主，动手实践与过程记录属性强。`;
    }

    if (
      classification.subCategory === "Cars"
      && /honda element|micro camper|camper conversion|rear kitchen/.test(corpus)
    ) {
      return "微型房车 DIY 改装与装备实测博主，专注于 Honda Element 等车型的紧凑型露营车改造。内容包含车载供电、后备箱厨房、车尾自行车架及车载冰箱测评，动手实用属性强。";
    }
    if (classification.subCategory === "Ebike") {
      const reviewFocus = /review|test|worth it|first ride|comparison|测评|评测|实测/.test(corpus);
      const brandReview = /companies? send me|bikes? for review|brand review|送测|品牌合作/.test(corpus);
      const focus = reviewFocus
        ? "以不同品牌整车测评、配置与性能体验为主要内容"
        : "以电动自行车骑行体验、车型介绍和实用技巧为主要内容";
      const cooperation = brandReview
        ? "，简介明确接受品牌送测，商业合作意向清晰"
        : "，具备较强的产品展示和购买决策属性";
      return `电动自行车测评与骑行体验博主，${focus}。内容涵盖城市及户外骑行、车型功能和使用建议${cooperation}。`;
    }
    if (
      classification.subCategory === "Family"
      && /intercultural|kenya|kenyan|swahili|跨文化|肯尼亚|斯瓦希里/.test(corpus)
    ) {
      const faith = /jesus|christian|bible|faith|pray|godly|基督|圣经|信仰|祷告/.test(corpus);
      const audience = context.audienceSignals?.[0]
        ? `评论与内容显示其${context.audienceSignals[0]}`
        : "内容面向跨文化家庭生活受众";
      return `跨文化家庭生活与日常 Vlog 博主，以美国和肯尼亚家庭、亲子互动及英语/斯瓦希里语交流为核心${faith ? "，并持续融入基督信仰与婚姻话题" : ""}。${audience}，适合家庭消费、跨境生活、出行及场景化产品合作。`;
    }
    return base;
  }

  function analyze({ channel = {}, videos = [], comments = [], vidiqText = "", ratingSample = {} } = {}) {
    const safeVideos = Array.isArray(videos) ? videos.slice(0, 12) : [];
    const safeComments = (Array.isArray(comments) ? comments : [])
      .map((comment) => ({ text: String(comment?.text || comment || "").slice(0, 500) }))
      .filter((comment) => comment.text)
      .slice(0, 30);
    const safeVidiqText = String(vidiqText || "").slice(0, 6000);
    const scored = scoreRules(channel, safeVideos, {
      comments: safeComments,
      vidiqText: safeVidiqText,
    });
    const classification = selectClassification(scored, safeVideos.length);
    const corpus = normalizeText([
      channel?.description,
      ...safeVideos.flatMap((video) => [video?.title, video?.description, ...(video?.tags || [])]),
      ...safeComments.map((comment) => comment.text),
      safeVidiqText,
    ].join(" "));
    const contentPillars = deriveContentPillars(corpus, classification);
    const audienceSignals = deriveAudienceSignals(corpus, safeComments);
    const riskFlags = deriveRiskFlags(classification, contentPillars, ratingSample, safeComments);
    const evidenceSources = [
      channel?.description ? "频道简介" : "",
      safeVideos.length ? "近期视频" : "",
      safeVideos.some((video) => video?.description || video?.tags?.length) ? "视频描述/标签" : "",
      safeComments.length ? "公开评论" : "",
      safeVidiqText ? "vidIQ 可见数据" : "",
    ].filter(Boolean);
    const commercial = calculateCommercialMatch(
      classification,
      safeVideos,
      ratingSample,
      contentPillars,
    );

    return Object.freeze({
      category: classification.category,
      subCategory: classification.subCategory,
      categoryLabel: classification.categoryLabel,
      subCategoryLabel: classification.subCategoryLabel,
      confidence: Number(classification.confidence.toFixed(2)),
      evidence: Object.freeze([...classification.evidence]),
      audienceProfile: classification.audienceProfile,
      matchScore: commercial.matchScore,
      matchProducts: Object.freeze([...classification.matchProducts]),
      matchReason: commercial.matchReason,
      contentPillars: Object.freeze(contentPillars),
      audienceSignals: Object.freeze(audienceSignals),
      riskFlags: Object.freeze(riskFlags),
      evidenceSources: Object.freeze(evidenceSources),
      analysis: analysisFor(classification, corpus, channel?.description, {
        contentPillars,
        audienceSignals,
        riskFlags,
      }),
    });
  }

  IC.youtubeAnalyzer = Object.freeze({
    RULES,
    analyze,
  });
})();
