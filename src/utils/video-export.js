(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const EXPORT_COLUMNS = Object.freeze(
    IC.exportColumns.VIDEO_COLUMNS.map(({ key, label }) => Object.freeze([key, label])),
  );

  const FALLBACK_KEYS = Object.freeze({
    originalUrl: ["videoUrl", "normalizedUrl"],
    type: ["contentTypeLabel"],
    creatorName: ["channelTitle"],
    creatorUrl: ["channelUrl"],
    ageDays: ["daysSincePublished"],
    views: ["viewCount"],
    comments: ["commentCount"],
    likes: ["likeCount"],
    source: ["apiSource"],
  });

  function fieldValue(row, key) {
    if (!row) return "";
    let value = row[key];
    if (value === null || value === undefined || value === "") {
      for (const fallback of FALLBACK_KEYS[key] || []) {
        if (row[fallback] !== null && row[fallback] !== undefined && row[fallback] !== "") {
          value = row[fallback];
          break;
        }
      }
    }
    if (key === "type" && !value) {
      value = {
        long: "横版",
        shorts: "Short",
        reels: "Reels",
        tiktok: "TikTok",
      }[row.contentType] || "未知";
    }
    if (key === "engagementRate" && Number.isFinite(Number(value))) {
      return Number(value).toFixed(2);
    }
    if (key === "status") {
      return {
        success: "成功",
        ok: "成功",
        partial: "部分可用",
        failed: "失败",
        error: "失败",
      }[value] || row.statusLabel || value || "";
    }
    return value ?? "";
  }

  function tsvCell(value) {
    return String(value ?? "").replace(/[\t\r\n]+/g, " ").trim();
  }

  function csvCell(value) {
    return String(value ?? "");
  }

  function selectedColumns(profile) {
    return IC.exportColumns.enabledColumns("video", profile);
  }

  function cells(row, cleanCell, columns) {
    return columns.map(({ key }) => cleanCell(fieldValue(row, key)));
  }

  function videoRowsToTsv(rows = [], profile) {
    const columns = selectedColumns(profile);
    const header = columns.map(({ label }) => tsvCell(label)).join("\t");
    return [header, ...rows.map((row) => cells(row, tsvCell, columns).join("\t"))].join("\n");
  }

  function quote(value) {
    const text = csvCell(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function videoRowsToCsv(rows = [], profile) {
    const columns = selectedColumns(profile);
    const header = columns.map(({ label }) => quote(label)).join(",");
    return "\uFEFF" + [header, ...rows.map((row) => cells(row, csvCell, columns).map(quote).join(","))].join("\n");
  }

  function downloadTextFile(content, filename, mimeType = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  IC.videoExport = Object.freeze({
    EXPORT_COLUMNS,
    videoRowsToTsv,
    videoRowsToCsv,
    downloadTextFile,
  });
})();
