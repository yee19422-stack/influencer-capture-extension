(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const DEFAULT_SETTINGS = Object.freeze({
    batchSize: 50,
    concurrency: 1,
    cacheHours: 6,
    calculateViewsPerDay: true,
    defaultExportFormat: "tsv",
    showDetails: false,
    maxInputs: 500,
  });

  const COLUMNS = Object.freeze([
    ["index", "序号", "video-column-index"],
    ["title", "视频标题", "video-column-title"],
    ["type", "类型", "video-column-type"],
    ["creatorName", "频道名称", "video-column-channel"],
    ["publishedDate", "发布日期", "video-column-date"],
    ["ageDays", "发布天数", "video-column-number"],
    ["views", "播放量", "video-column-number"],
    ["viewsPerDay", "日均播放量", "video-column-number"],
    ["comments", "评论量", "video-column-number"],
    ["likes", "点赞量", "video-column-number"],
    ["engagementRate", "平均互动率", "video-column-rate"],
  ]);

  const DETAIL_FIELDS = Object.freeze([
    ["originalUrl", "原始视频链接"],
    ["videoId", "videoId"],
    ["channelId", "channelId"],
    ["creatorUrl", "频道链接"],
    ["publishedAt", "原始发布日期时间"],
    ["duration", "视频时长"],
    ["categoryId", "categoryId"],
    ["description", "视频描述"],
    ["thumbnail", "缩略图"],
    ["source", "数据来源"],
    ["contentTypeSource", "contentTypeSource"],
    ["queriedAt", "查询时间"],
    ["fetchedAt", "缓存时间"],
    ["statusLabel", "API状态"],
    ["error", "错误详情"],
    ["rawSummary", "原始返回数据摘要"],
  ]);

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatNumber(value, maximumFractionDigits = 1) {
    if (value === null || value === undefined || value === "") return "";
    const number = Number(value);
    return Number.isFinite(number)
      ? new Intl.NumberFormat("zh-CN", { maximumFractionDigits }).format(number)
      : "";
  }

  function formatPercent(value) {
    if (value === null || value === undefined || value === "") return "";
    const number = Number(value);
    return Number.isFinite(number) ? `${number.toFixed(2)}%` : "";
  }

  function normalizeSettings(value = {}) {
    return {
      ...DEFAULT_SETTINGS,
      ...(value || {}),
      maxInputs: 500,
    };
  }

  function timestampPart(date = new Date()) {
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  }

  function template() {
    const headers = COLUMNS
      .map(([, label, className]) => (
        `<th class="${className}" scope="col"${label === "平均互动率" ? ' title="（点赞量 + 评论量）÷ 播放量 × 100%"' : ""}>${label}</th>`
      ))
      .join("");
    return `
      <div class="video-batch-shell video-analysis-page">
        <section class="video-batch-input-section" aria-labelledby="video-batch-heading">
          <div class="video-batch-heading-row">
            <div>
              <h2 id="video-batch-heading">批量视频分析</h2>
              <p>支持 YouTube、Instagram Reels 和 TikTok，一行一条或整列粘贴。</p>
            </div>
            <strong class="video-input-count" id="video-batch-input-count">0 条</strong>
          </div>
          <div class="video-batch-input-layout">
            <div class="video-batch-input-main">
              <label class="video-batch-input-label" for="video-batch-input">视频链接</label>
              <textarea id="video-batch-input" name="video-links" rows="7" maxlength="80000" autocomplete="off" spellcheck="false" placeholder="每行粘贴 1 条 YouTube、Instagram Reels 或 TikTok 视频链接…"></textarea>
              <details class="video-input-preview-disclosure">
                <summary class="video-input-preview-heading">
                  <span>展开输入预览</span>
                  <span id="video-batch-input-hint">等待输入</span>
                </summary>
                <div class="video-input-preview" id="video-batch-input-preview"></div>
              </details>
            </div>
            <div class="video-batch-side-actions" aria-label="批量视频操作">
              <button id="video-batch-start" type="button">开始查询</button>
              <button class="tsv-secondary" id="video-batch-clear" type="button">清空内容</button>
              <button class="tsv-secondary" id="video-batch-copy" type="button">复制结果</button>
              <button class="tsv-secondary" id="video-batch-export" type="button">导出表格</button>
            </div>
          </div>
        </section>

        <section class="video-summary-groups" id="video-batch-summary" aria-label="批量查询汇总"></section>

        <section class="video-batch-results" aria-labelledby="video-batch-results-heading">
          <div class="video-batch-results-heading">
            <div>
              <h3 id="video-batch-results-heading">查询结果</h3>
              <div class="video-batch-status" id="video-batch-status" data-tone="neutral" role="status" aria-live="polite">等待查询</div>
            </div>
            <label class="video-batch-switch">
              <input id="video-batch-details-toggle" name="show-video-details" type="checkbox">
              <span>显示详细信息</span>
            </label>
          </div>
          <div class="video-batch-toolbar">
            <label class="video-batch-search">
              <span class="video-batch-visually-hidden">搜索结果</span>
              <input id="video-batch-search" name="video-search" type="search" autocomplete="off" placeholder="搜索标题、频道或视频 ID…">
            </label>
            <label>
              <span>平台</span>
              <select id="video-batch-platform-filter" name="platform-filter">
                <option value="all">全部平台</option>
                <option value="YT">YouTube</option>
                <option value="IG">Instagram</option>
                <option value="TK">TikTok</option>
              </select>
            </label>
            <label>
              <span>类型</span>
              <select id="video-batch-type-filter" name="type-filter">
                <option value="all">全部类型</option>
                <option value="long">横版</option>
                <option value="shorts">Short</option>
                <option value="reels">Reels</option>
                <option value="tiktok">TikTok</option>
              </select>
            </label>
            <label>
              <span>状态</span>
              <select id="video-batch-status-filter" name="status-filter">
                <option value="all">全部状态</option>
                <option value="success">成功</option>
                <option value="partial">部分可用</option>
                <option value="failed">失败</option>
              </select>
            </label>
            <label>
              <span>排序</span>
              <select id="video-batch-sort" name="result-sort">
                <option value="inputOrder:asc">输入顺序</option>
                <option value="views:desc">播放量从高到低</option>
                <option value="views:asc">播放量从低到高</option>
                <option value="viewsPerDay:desc">日均播放从高到低</option>
                <option value="publishedDate:desc">发布日期从新到旧</option>
                <option value="engagementRate:desc">互动率从高到低</option>
              </select>
            </label>
          </div>
          <div class="video-batch-table-scroll" id="video-batch-table-scroll" tabindex="0">
            <table class="video-batch-table" id="video-batch-table">
              <thead><tr>${headers}</tr></thead>
              <tbody id="video-batch-table-body"></tbody>
            </table>
          </div>
          <div class="video-batch-empty" id="video-batch-empty">尚无查询结果</div>
          <aside class="video-detail-drawer" id="video-detail-drawer" hidden aria-label="视频详细信息"></aside>
        </section>
      </div>
    `;
  }

  function create({
    panel,
    storage = IC.storage,
    queryClient = IC.multiPlatformQuery,
    exporter = IC.videoExport,
  } = {}) {
    if (!panel?.querySelector) throw new Error("videoBatchAnalyzer requires a panel element");
    const workspace = panel.querySelector("#tsv-video-workspace");
    const creatorWorkspace = panel.querySelector("#tsv-creator-workspace");
    if (!workspace) throw new Error("videoBatchAnalyzer requires #tsv-video-workspace");

    const controller = queryClient?.createQueryController?.() || queryClient;
    const listeners = [];
    let settings = normalizeSettings();
    let videoColumns = IC.exportColumns.defaultConfig("video");
    let unsubscribeSettings = () => {};
    let mounted = false;
    let destroyed = false;
    let runSerial = 0;
    const state = {
      mode: "idle",
      parsed: null,
      rows: [],
      summary: null,
      search: "",
      platform: "all",
      filter: "all",
      statusFilter: "all",
      sortKey: "inputOrder",
      sortDirection: "asc",
      showDetails: false,
      selectedInputIndex: null,
      forceRefresh: false,
    };
    const byId = (id) => panel.querySelector(`#${id}`) || workspace.querySelector(`#${id}`);

    function listen(node, type, listener) {
      if (!node?.addEventListener) return;
      node.addEventListener(type, listener);
      listeners.push(() => node.removeEventListener?.(type, listener));
    }

    function setStatus(message = "", tone = "neutral") {
      const status = byId("video-batch-status");
      if (!status) return;
      status.textContent = message || "等待查询";
      status.dataset.tone = tone;
    }

    function setMode(mode) {
      state.mode = mode;
      const querying = mode === "querying";
      const start = byId("video-batch-start");
      if (start) start.disabled = querying;
      workspace.dataset.mode = mode;
    }

    function parseInput() {
      const text = String(byId("video-batch-input")?.value || "");
      state.parsed = IC.platformVideoUrl?.parseVideoInput?.(text, {
        maxInputs: settings.maxInputs,
      }) || null;
      return state.parsed;
    }

    function renderInputPreview() {
      const preview = byId("video-batch-input-preview");
      const count = byId("video-batch-input-count");
      const hint = byId("video-batch-input-hint");
      const parsed = state.parsed || parseInput();
      if (count) count.textContent = `${parsed?.uniqueCount || 0} 条`;
      if (hint) {
        hint.textContent = parsed?.inputCount
          ? `有效 ${parsed.uniqueCount} · 重复 ${parsed.duplicateCount} · 无效 ${parsed.invalidCount}`
          : "等待输入";
      }
      if (!preview) return;
      preview.innerHTML = (parsed?.items || []).map((item) => {
        const status = !item.isValid
          ? "invalid"
          : item.isDuplicate
            ? "duplicate"
            : "valid";
        const reason = !item.isValid
          ? item.error
          : item.isDuplicate
            ? "重复链接，查询时自动跳过"
            : `${item.platform} · ${IC.platformVideoUrl.contentTypeLabel(item.contentType)}`;
        return `
          <div class="video-input-preview-row" data-status="${status}">
            <span class="video-input-link" title="${escapeHtml(item.originalUrl)}">${escapeHtml(item.originalUrl)}</span>
            <button class="video-copy-icon" type="button" data-copy-value="${escapeHtml(item.originalUrl)}" title="复制链接" aria-label="复制链接">复制</button>
            <small>${escapeHtml(reason)}</small>
          </div>
        `;
      }).join("");
    }

    function visibleRows() {
      return IC.videoMetrics.sortVideoResults(
        IC.videoMetrics.filterVideoResults(state.rows, {
          search: state.search,
          platform: state.platform,
          contentType: state.filter,
          status: state.statusFilter,
        }),
        state.sortKey,
        state.sortDirection,
      );
    }

    function summaryValue(value, suffix = "") {
      const formatted = formatNumber(value);
      return formatted ? `${formatted}${suffix}` : "-";
    }

    function renderSummary() {
      const root = byId("video-batch-summary");
      if (!root) return;
      const calculated = IC.videoMetrics.summarizeVideoResults(state.rows, {
        totalInput: state.parsed?.uniqueCount || state.rows.length,
      });
      const supplied = state.summary || {};
      const data = {
        ...calculated,
        ...supplied,
        query: { ...calculated.query, ...(supplied.query || {}) },
        playback: { ...calculated.playback, ...(supplied.playback || {}) },
        time: { ...calculated.time, ...(supplied.time || {}) },
        interaction: { ...calculated.interaction, ...(supplied.interaction || {}) },
        contentTypes: { ...calculated.contentTypes, ...(supplied.contentTypes || {}) },
      };
      const typeLine = (label, group) => (
        `<li><span>${label}</span><strong>${group?.count || 0} 条 · 均播 ${summaryValue(group?.averageViews)}</strong></li>`
      );
      const groups = [
        ["播放表现", [
          ["总播放量", data.playback?.totalViews],
          ["平均播放量", data.playback?.averageViews],
          ["中位数播放量", data.playback?.medianViews],
          ["最高播放量", data.playback?.highestViews],
          ["最低播放量", data.playback?.lowestViews],
        ]],
        ["时间表现", [
          ["平均发布天数", summaryValue(data.time?.averagePublishedDays, " 天")],
          ["平均日播放量", data.time?.averageViewsPerDay],
          ["最新发布日期", data.time?.latestPublishedDate],
          ["最早发布日期", data.time?.earliestPublishedDate],
        ]],
        ["互动表现", [
          ["总点赞量", data.interaction?.totalLikes],
          ["总评论量", data.interaction?.totalComments],
          ["平均点赞量", data.interaction?.averageLikes],
          ["平均评论量", data.interaction?.averageComments],
          ["平均互动率", data.interaction?.averageEngagementRate === null || data.interaction?.averageEngagementRate === undefined ? "-" : formatPercent(data.interaction.averageEngagementRate)],
        ]],
      ];
      root.innerHTML = groups.map(([title, values]) => `
        <article class="video-summary-group">
          <h4>${title}</h4>
          <ul>${values.map(([label, value]) => `
            <li><span>${label}</span><strong>${typeof value === "string" ? escapeHtml(value || "-") : summaryValue(value)}</strong></li>
          `).join("")}</ul>
        </article>
      `).join("") + `
        <article class="video-summary-group">
          <h4>内容类型</h4>
          <ul>
            ${typeLine("横版", data.contentTypes?.long)}
            ${typeLine("Short", data.contentTypes?.shorts)}
            ${typeLine("Reels", data.contentTypes?.reels)}
            ${typeLine("TikTok", data.contentTypes?.tiktok)}
          </ul>
        </article>
      `;
    }

    function titleCell(row) {
      const title = row.title || "(无标题)";
      const url = row.normalizedUrl || row.originalUrl;
      const content = url
        ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(title)}">${escapeHtml(title)}</a>`
        : `<span title="${escapeHtml(title)}">${escapeHtml(title)}</span>`;
      return `<div class="video-cell-copy-wrap">${content}<button class="video-copy-icon" type="button" data-copy-value="${escapeHtml(title)}" title="复制标题" aria-label="复制标题">复制</button></div>`;
    }

    function cellValue(row, key) {
      if (key === "title") return titleCell(row);
      if (["ageDays", "views", "viewsPerDay", "comments", "likes"].includes(key)) {
        return escapeHtml(formatNumber(row[key]));
      }
      if (key === "engagementRate") return escapeHtml(formatPercent(row[key]));
      return escapeHtml(row[key] ?? "");
    }

    function renderRows() {
      const body = byId("video-batch-table-body");
      const empty = byId("video-batch-empty");
      if (!body) return;
      const rows = visibleRows();
      body.innerHTML = rows.map((row) => `
        <tr data-status="${escapeHtml(row.status)}" data-input-index="${row.inputIndex}"${state.selectedInputIndex === row.inputIndex ? ' aria-selected="true"' : ""}>
          ${COLUMNS.map(([key, , className]) => `<td class="${className}" title="${key === "title" ? "" : escapeHtml(row[key] ?? "")}">${cellValue(row, key)}</td>`).join("")}
        </tr>
      `).join("");
      if (empty) {
        empty.hidden = rows.length > 0;
        empty.textContent = state.rows.length
          ? "没有符合当前筛选条件的结果"
          : "尚无查询结果";
      }
      renderDetail();
    }

    function renderDetail() {
      const drawer = byId("video-detail-drawer");
      if (!drawer) return;
      if (!state.showDetails) {
        drawer.hidden = true;
        drawer.innerHTML = "";
        return;
      }
      const row = state.rows.find((item) => item.inputIndex === state.selectedInputIndex)
        || visibleRows()[0];
      if (!row) {
        drawer.hidden = true;
        return;
      }
      state.selectedInputIndex = row.inputIndex;
      drawer.hidden = false;
      drawer.innerHTML = `
        <div class="video-detail-heading">
          <div>
            <h4>详细信息</h4>
            <p title="${escapeHtml(row.title)}">${escapeHtml(row.title || "(无标题)")}</p>
          </div>
          <button class="video-copy-icon" id="video-detail-close" type="button" title="关闭详细信息">关闭</button>
        </div>
        <dl>
          ${DETAIL_FIELDS.map(([key, label]) => {
            const value = row[key] ?? "";
            const display = key === "rawSummary" && value && typeof value !== "string"
              ? JSON.stringify(value)
              : String(value);
            return `
              <div>
                <dt>${label}</dt>
                <dd title="${escapeHtml(display)}"><span>${escapeHtml(display || "-")}</span>${display ? `<button class="video-copy-icon" type="button" data-copy-value="${escapeHtml(display)}" title="复制${label}">复制</button>` : ""}</dd>
              </div>
            `;
          }).join("")}
        </dl>
      `;
    }

    function render() {
      renderSummary();
      renderRows();
    }

    async function copyText(value, success = "已复制") {
      try {
        await globalThis.navigator?.clipboard?.writeText(String(value || ""));
        setStatus(success, "success");
      } catch {
        setStatus("复制失败，请检查浏览器剪贴板权限。", "error");
      }
    }

    async function startQuery(inputOverride = "") {
      const input = byId("video-batch-input");
      if (inputOverride && input) input.value = inputOverride;
      const parsed = parseInput();
      renderInputPreview();
      if (parsed?.limitExceeded) {
        setStatus(parsed.error || "一次最多输入 500 条链接。", "error");
        return;
      }
      if (!parsed?.uniqueItems?.length) {
        setStatus("未识别到可查询的视频链接。", "error");
        return;
      }

      const currentRun = ++runSerial;
      state.rows = [];
      state.summary = null;
      state.selectedInputIndex = null;
      state.forceRefresh = Boolean(byId("video-batch-force-refresh")?.checked);
      setMode("querying");
      setStatus(`正在查询，已识别 ${parsed.uniqueCount} 条有效链接……`, "busy");
      render();

      try {
        const result = await controller.run(parsed, {
          ...settings,
          forceRefresh: state.forceRefresh,
        }, {
          onProgress(progress) {
            if (destroyed || currentRun !== runSerial) return;
            setStatus(progress.message || "正在查询……", "busy");
          },
          onBatch(batch) {
            if (destroyed || currentRun !== runSerial) return;
            state.rows = Array.isArray(batch?.rows) ? batch.rows : state.rows;
            state.summary = batch?.summary || state.summary;
            render();
          },
        });
        if (destroyed || currentRun !== runSerial) return;
        state.rows = Array.isArray(result?.rows) ? result.rows : [];
        state.summary = result?.summary || IC.videoMetrics.summarizeVideoResults(state.rows, {
          totalInput: parsed.uniqueCount,
        });
        const success = state.rows.filter((row) => ["success", "partial", "ok"].includes(row.status)).length;
        const failedRows = state.rows.filter(
          (row) => !["success", "partial", "ok"].includes(row.status),
        );
        const failed = failedRows.length;
        const platformCounts = ["YT", "IG", "TK"]
          .map((platform) => {
            const platformRows = state.rows.filter((row) => row.platform === platform);
            if (!platformRows.length) return "";
            const platformSuccess = platformRows.filter(
              (row) => ["success", "partial", "ok"].includes(row.status),
            ).length;
            return `${platform} ${platformSuccess}/${platformRows.length - platformSuccess}`;
          })
          .filter(Boolean)
          .join(" · ");
        setMode(result?.cancelled ? "cancelled" : "complete");
        setStatus(
          result?.cancelled
            ? `查询已取消，已保留 ${state.rows.length} 条结果。`
            : success === 0 && failedRows[0]?.error
              ? `全部 ${failed} 条查询失败：${failedRows[0].error}`
              : `查询完成，成功 ${success} 条，失败 ${failed} 条，总共 ${state.rows.length} 条。${platformCounts ? ` ${platformCounts}` : ""}`,
          result?.cancelled ? "warning" : success === 0 ? "error" : "complete",
        );
        render();
      } catch (error) {
        if (destroyed || currentRun !== runSerial) return;
        setMode("idle");
        setStatus(`查询失败：${error?.message || "未知错误"}`, "error");
      }
    }

    function cancel() {
      controller?.cancel?.();
      if (state.mode === "querying") {
        setMode("cancelled");
        setStatus("正在取消查询，已完成的数据会保留。", "warning");
      }
    }

    function resetResults() {
      state.rows = [];
      state.summary = null;
      state.search = "";
      state.platform = "all";
      state.filter = "all";
      state.statusFilter = "all";
      state.sortKey = "inputOrder";
      state.sortDirection = "asc";
      state.selectedInputIndex = null;
      for (const [id, value] of [
        ["video-batch-search", ""],
        ["video-batch-platform-filter", "all"],
        ["video-batch-type-filter", "all"],
        ["video-batch-status-filter", "all"],
        ["video-batch-sort", "inputOrder:asc"],
      ]) {
        const node = byId(id);
        if (node) node.value = value;
      }
      setMode("idle");
      setStatus("等待查询");
      render();
    }

    async function copyVisibleRows() {
      const rows = visibleRows();
      if (!rows.length) {
        setStatus("当前没有可复制的结果。", "warning");
        return;
      }
      await copyText(
        exporter.videoRowsToTsv(rows, videoColumns),
        `已复制 ${rows.length} 条结果。`,
      );
    }

    function exportVisibleRows(format) {
      const rows = visibleRows();
      if (!rows.length) {
        setStatus("当前没有可导出的结果。", "warning");
        return;
      }
      const isCsv = format === "csv";
      exporter.downloadTextFile(
        isCsv
          ? exporter.videoRowsToCsv(rows, videoColumns)
          : exporter.videoRowsToTsv(rows, videoColumns),
        `multi-platform-video-analysis-${timestampPart()}.${format}`,
        isCsv ? "text/csv;charset=utf-8" : "text/tab-separated-values;charset=utf-8",
      );
      setStatus(`已导出 ${rows.length} 条 ${format.toUpperCase()} 结果。`, "success");
    }

    function bindEvents() {
      listen(byId("video-batch-input"), "input", () => {
        parseInput();
        renderInputPreview();
      });
      listen(byId("video-batch-start"), "click", () => startQuery());
      listen(byId("video-batch-clear"), "click", () => {
        if (state.mode === "querying") cancel();
        runSerial += 1;
        const input = byId("video-batch-input");
        if (input) input.value = "";
        state.parsed = null;
        renderInputPreview();
        resetResults();
      });
      listen(byId("video-batch-copy"), "click", copyVisibleRows);
      listen(byId("video-batch-export"), "click", () => {
        exportVisibleRows(settings.defaultExportFormat === "csv" ? "csv" : "tsv");
      });
      listen(byId("video-batch-api-settings"), "click", () => panel.querySelector("#tsv-settings")?.click?.());
      listen(byId("video-batch-search"), "input", (event) => {
        state.search = event.currentTarget.value || "";
        renderRows();
      });
      listen(byId("video-batch-platform-filter"), "change", (event) => {
        state.platform = event.currentTarget.value || "all";
        renderRows();
      });
      listen(byId("video-batch-type-filter"), "change", (event) => {
        state.filter = event.currentTarget.value || "all";
        renderRows();
      });
      listen(byId("video-batch-status-filter"), "change", (event) => {
        state.statusFilter = event.currentTarget.value || "all";
        renderRows();
      });
      listen(byId("video-batch-sort"), "change", (event) => {
        const [key, direction] = String(event.currentTarget.value || "inputOrder:asc").split(":");
        state.sortKey = key || "inputOrder";
        state.sortDirection = direction === "desc" ? "desc" : "asc";
        renderRows();
      });
      listen(byId("video-batch-details-toggle"), "change", (event) => {
        state.showDetails = Boolean(event.currentTarget.checked);
        if (state.showDetails && state.selectedInputIndex === null) {
          state.selectedInputIndex = visibleRows()[0]?.inputIndex ?? null;
        }
        renderRows();
      });
      listen(workspace, "click", (event) => {
        const copy = event.target?.closest?.("[data-copy-value]");
        if (copy) {
          event.preventDefault?.();
          copyText(copy.dataset.copyValue, "已复制");
          return;
        }
        if (event.target?.closest?.("#video-detail-close")) {
          state.showDetails = false;
          const toggle = byId("video-batch-details-toggle");
          if (toggle) toggle.checked = false;
          renderDetail();
          return;
        }
        const row = event.target?.closest?.("tr[data-input-index]");
        if (row && state.showDetails) {
          state.selectedInputIndex = Number(row.dataset.inputIndex);
          renderRows();
        }
      });
    }

    async function mount() {
      if (mounted || destroyed) return;
      workspace.innerHTML = template();
      mounted = true;
      bindEvents();
      hide();
      try {
        const stored = await storage?.getSettings?.();
        if (destroyed) return;
        settings = normalizeSettings(stored?.videoAnalysis);
        videoColumns = IC.exportColumns.validateConfig(
          "video",
          stored?.exportColumns?.video,
        );
      } catch {
        if (destroyed) return;
        settings = normalizeSettings();
        videoColumns = IC.exportColumns.defaultConfig("video");
      }
      unsubscribeSettings();
      const settingsSubscription = storage?.subscribe?.((stored) => {
        settings = normalizeSettings(stored?.videoAnalysis);
        videoColumns = IC.exportColumns.validateConfig(
          "video",
          stored?.exportColumns?.video,
        );
      }) || (() => {});
      if (destroyed) {
        settingsSubscription();
        return;
      }
      unsubscribeSettings = settingsSubscription;
      state.showDetails = Boolean(settings.showDetails);
      const details = byId("video-batch-details-toggle");
      if (details) details.checked = state.showDetails;
      parseInput();
      renderInputPreview();
      resetResults();
    }

    function show() {
      if (destroyed) return;
      workspace.hidden = false;
      if (creatorWorkspace) creatorWorkspace.hidden = true;
      panel.classList?.add("tsv-video-mode");
      panel.dataset.workspace = "video";
    }

    function hide() {
      workspace.hidden = true;
      if (creatorWorkspace) creatorWorkspace.hidden = false;
      panel.classList?.remove("tsv-video-mode");
      panel.dataset.workspace = "creator";
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      runSerial += 1;
      controller?.cancel?.();
      unsubscribeSettings();
      unsubscribeSettings = () => {};
      listeners.splice(0).forEach((remove) => remove());
      panel.classList?.remove("tsv-video-mode");
      delete panel.dataset.workspace;
    }

    return Object.freeze({
      mount,
      show,
      hide,
      cancel,
      destroy,
    });
  }

  IC.videoBatchAnalyzer = Object.freeze({ create });
})();
