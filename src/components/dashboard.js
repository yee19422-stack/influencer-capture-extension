(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const PROGRESS_STATES = Object.freeze([
    "正在识别频道",
    "正在获取 API 数据",
    "正在分析视频",
    "正在生成本地智能分析",
    "完成",
  ]);

  const PLATFORM_LABELS = Object.freeze({
    YT: "YouTube",
    IG: "Instagram",
    TK: "TikTok",
    FB: "Facebook",
  });

  function template({ platform = "YT", platformLabel = "" } = {}) {
    const activeLabel = platformLabel || PLATFORM_LABELS[platform] || platform;
    const tabs = Object.entries(PLATFORM_LABELS)
      .map(([code, label]) => (
        `<button class="tsv-platform-tab" data-platform="${code}" type="button" aria-pressed="${code === platform}">${label}</button>`
      ))
      .join("");

    return `
      <header class="tsv-head">
        <div class="tsv-head-copy">
          <div class="tsv-title">红人数据抓取</div>
          <div class="tsv-subtitle">当前平台：<span id="tsv-current-platform">${activeLabel}</span></div>
          <div class="tsv-progress" id="tsv-capture-progress" data-state="idle">等待抓取</div>
        </div>
        <div class="tsv-head-actions">
          <button class="video-header-action tsv-secondary tsv-head-tool" id="video-batch-api-settings" type="button" title="视频分析 API 设置">API 设置</button>
          <label class="video-header-action tsv-head-toggle" title="忽略缓存并重新查询">
            <input id="video-batch-force-refresh" type="checkbox">
            <span>强制刷新</span>
          </label>
          <button class="tsv-icon" id="tsv-settings" type="button" title="设置" aria-label="打开设置">⚙</button>
          <button class="tsv-icon" id="tsv-close" type="button" title="关闭" aria-label="关闭面板">×</button>
        </div>
      </header>
      <div class="tsv-body">
        <nav class="tsv-feature-tabs" aria-label="功能导航" role="tablist">
          <button class="tsv-feature-tab is-active" id="tsv-feature-creator" data-workspace="creator" type="button" role="tab" aria-controls="tsv-creator-workspace" aria-selected="true">红人分析</button>
          <button class="tsv-feature-tab" id="tsv-feature-video" data-workspace="video" type="button" role="tab" aria-controls="tsv-video-workspace" aria-selected="false">视频分析</button>
        </nav>

        <section class="tsv-creator-workspace" id="tsv-creator-workspace" data-workspace-panel="creator" role="tabpanel" aria-labelledby="tsv-feature-creator">
          <nav class="tsv-platform-tabs" aria-label="抓取平台">${tabs}</nav>

          <div class="tsv-creator-toolbar">
            <div>
              <div class="tsv-section-title">频道数据</div>
              <div class="tsv-section-caption">公开主页信息与当前样本结果</div>
            </div>
            <div class="tsv-actions" aria-label="操作">
              <button id="tsv-deep" type="button">深度抓取</button>
              <button class="tsv-secondary" id="tsv-copy" type="button">复制 TSV</button>
              <button class="tsv-secondary" id="tsv-open-reels" type="button" hidden>打开 Reels 页</button>
              <button class="tsv-secondary" id="tsv-clear" type="button">清空</button>
            </div>
          </div>

          <section class="tsv-profile-sheet" aria-label="频道数据">
            <label class="tsv-sheet-field">
              <span>网红名称</span>
              <input id="tsv-name" name="influencer-name" autocomplete="off">
            </label>
            <label class="tsv-sheet-field">
              <span>平台</span>
              <input id="tsv-platform" name="platform" readonly>
            </label>
            <label class="tsv-sheet-field">
              <span>主页链接</span>
              <input id="tsv-channelUrl" name="channel-url" type="url" autocomplete="off" spellcheck="false">
            </label>
            <label class="tsv-sheet-field">
              <span>类目</span>
              <input id="tsv-category" name="category" autocomplete="off">
            </label>
            <label class="tsv-sheet-field">
              <span>粉丝 / 订阅量(K)</span>
              <input id="tsv-followersK" name="followers-k" inputmode="decimal" autocomplete="off">
            </label>
            <label class="tsv-sheet-field">
              <span>平均观看</span>
              <input id="tsv-avgViewsText" name="average-views" inputmode="numeric" autocomplete="off">
            </label>
            <label class="tsv-sheet-field">
              <span>播放比</span>
              <input id="tsv-viewRatio" name="view-ratio" inputmode="decimal" autocomplete="off">
            </label>
            <label class="tsv-sheet-field">
              <span>等级</span>
              <input id="tsv-tier" name="tier" autocomplete="off">
            </label>
            <label class="tsv-sheet-field">
              <span>邮箱</span>
              <input id="tsv-email" name="public-email" type="email" autocomplete="off" spellcheck="false">
            </label>
            <label class="tsv-sheet-field">
              <span>数据来源</span>
              <input id="tsv-dataSource" name="data-source" readonly>
            </label>
          </section>

          <div class="tsv-creator-lower-grid">
            <section class="tsv-compact-panel tsv-creator-video-panel" aria-labelledby="tsv-recent-video-title">
              <div class="tsv-compact-panel-head">
                <div>
                  <div class="tsv-section-title" id="tsv-recent-video-title">近期视频数据</div>
                  <div class="tsv-section-caption">当前页面有效样本与播放表现</div>
                </div>
              </div>
              <div class="tsv-compact-grid">
                <label>内容类型<input id="tsv-contentType" name="content-type" autocomplete="off"></label>
                <label>当前评级来源<input id="tsv-source" name="rating-source" autocomplete="off"></label>
                <label>已识别数量<input id="tsv-videoCount" name="video-count" inputmode="numeric" autocomplete="off"></label>
                <label>样本状态<input id="tsv-sampleStatus" name="sample-status" autocomplete="off"></label>
              </div>
              <label>前 12 个播放量<textarea id="tsv-recentViews" name="recent-views" spellcheck="false"></textarea></label>
              <label>近期视频明细<textarea id="tsv-recentVideoDetails" name="recent-video-details" readonly></textarea></label>
            </section>

            <section class="tsv-compact-panel tsv-creator-analysis-panel" aria-labelledby="tsv-analysis-title">
              <div class="tsv-compact-panel-head">
                <div>
                  <div class="tsv-section-title" id="tsv-analysis-title">分析与跟进</div>
                  <div class="tsv-section-caption">本地分析结果与合作记录</div>
                </div>
              </div>
              <label>评级说明<input id="tsv-gradeNote" name="grade-note" autocomplete="off"></label>
              <label>分析<textarea id="tsv-analysis" name="analysis"></textarea></label>
              <div class="tsv-compact-grid">
                <label>备注<input id="tsv-note" name="note" autocomplete="off"></label>
                <label>合作内容<input id="tsv-collab" name="collaboration" autocomplete="off"></label>
              </div>
            </section>
          </div>

          <details class="tsv-disclosure tsv-extra-disclosure" id="tsv-extra-information">
            <summary>扩展信息</summary>
            <div class="tsv-disclosure-body">
              <div class="tsv-grid">
                <label>创建时间<input id="tsv-createdAt" name="created-at" readonly></label>
                <label>子类目<input id="tsv-subCategory" name="sub-category" readonly></label>
                <label>置信度<input id="tsv-confidence" name="confidence" readonly></label>
                <label>商业匹配分<input id="tsv-matchScore" name="match-score" readonly></label>
                <label class="tsv-wide">适配产品<input id="tsv-matchProducts" name="match-products" readonly></label>
                <label>评论样本<input id="tsv-commentSampleCount" name="comment-sample-count" readonly></label>
                <label>vidIQ 辅助<input id="tsv-vidiqStatus" name="vidiq-status" readonly></label>
                <label class="tsv-wide">分析证据<input id="tsv-analysisEvidence" name="analysis-evidence" readonly></label>
                <label class="tsv-wide">内容支柱<input id="tsv-contentPillars" name="content-pillars" readonly></label>
              </div>
              <label>受众画像<textarea id="tsv-audienceProfile" name="audience-profile" readonly></textarea></label>
              <label>匹配依据<textarea id="tsv-matchReason" name="match-reason" readonly></textarea></label>
              <label>风险提示<textarea id="tsv-riskFlags" name="risk-flags" readonly></textarea></label>

              <section id="tsv-instagram-profile" hidden>
                <div class="tsv-inline-title">Instagram 主页信息</div>
                <div class="tsv-grid">
                  <label>用户名<input id="tsv-username" name="instagram-username" autocomplete="off" spellcheck="false"></label>
                  <label>显示名称<input id="tsv-displayName" name="instagram-display-name" autocomplete="off"></label>
                  <label>帖子数<input id="tsv-posts" name="instagram-posts" inputmode="numeric" autocomplete="off"></label>
                  <label>关注数<input id="tsv-following" name="instagram-following" inputmode="numeric" autocomplete="off"></label>
                </div>
                <label>公开简介<textarea id="tsv-bio" name="instagram-bio"></textarea></label>
                <div class="tsv-grid">
                  <label>粉丝来源<input id="tsv-instagramFollowersSource" name="instagram-followers-source" readonly></label>
                  <label>粉丝置信度<input id="tsv-instagramFollowersConfidence" name="instagram-followers-confidence" readonly></label>
                  <label>Reels 来源<input id="tsv-instagramReelsSource" name="instagram-reels-source" readonly></label>
                  <label>Reels 置信度<input id="tsv-instagramReelsConfidence" name="instagram-reels-confidence" readonly></label>
                </div>
                <label>冲突与质量提示<textarea id="tsv-instagramWarnings" name="instagram-warnings" readonly></textarea></label>
              </section>

              <section id="tsv-youtube-api" hidden>
                <div class="tsv-section-heading-row">
                  <div class="tsv-inline-title">YouTube API 核心数据</div>
                  <button class="tsv-text-button" id="tsv-youtube-api-settings" type="button">API 设置</button>
                </div>
                <label>API 状态<input id="tsv-apiStatus" name="youtube-api-status" readonly></label>
                <div class="tsv-grid">
                  <label>Channel ID<input id="tsv-channelId" name="youtube-channel-id" readonly></label>
                  <label>Custom URL<input id="tsv-customUrl" name="youtube-custom-url" readonly></label>
                  <label>国家 / 地区<input id="tsv-country" name="youtube-country" readonly></label>
                  <label>频道视频数<input id="tsv-channelVideoCount" name="youtube-video-count" readonly></label>
                  <label class="tsv-wide">频道总播放量<input id="tsv-totalViews" name="youtube-total-views" readonly></label>
                </div>
                <label>频道简介<textarea id="tsv-channelDescription" name="youtube-description" readonly></textarea></label>
              </section>

              <label>TSV 预览<pre id="tsv-output"></pre></label>
            </div>
          </details>

          <div class="tsv-note" id="tsv-note-status" role="status" aria-live="polite"></div>
        </section>

        <section class="video-batch-workspace" id="tsv-video-workspace" data-workspace-panel="video" role="tabpanel" aria-labelledby="tsv-feature-video" hidden></section>
      </div>
    `;
  }

  function setProgress(panel, state = "", detail = "") {
    const progress = panel?.querySelector?.("#tsv-capture-progress");
    if (!progress) return;
    progress.dataset.state = state === "完成" ? "complete" : state ? "busy" : "idle";
    progress.textContent = detail || state || "等待抓取";
  }

  function setPlatform(panel, platform) {
    const label = PLATFORM_LABELS[platform] || platform;
    const current = panel?.querySelector?.("#tsv-current-platform");
    if (current) current.textContent = label;
    panel?.querySelectorAll?.(".tsv-platform-tab").forEach((tab) => {
      const selected = tab.dataset.platform === platform;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-pressed", String(selected));
    });
  }

  function applyTheme(panel, theme = "system", customTheme = {}) {
    if (!panel) return;
    if (IC.theme?.applyTheme) {
      IC.theme.applyTheme(panel, theme, customTheme);
      return;
    }
    panel.dataset.theme = ["light", "dark", "system", "custom"].includes(theme)
      ? theme
      : "system";
  }

  IC.dashboard = Object.freeze({
    PROGRESS_STATES,
    PLATFORM_LABELS,
    template,
    setProgress,
    setPlatform,
    applyTheme,
  });
})();
