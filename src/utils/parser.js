(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  function clean(value) {
    return String(value || "")
      .replace(/\\u0026/g, "&")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseViewCount(text) {
    const raw = clean(text);
    if (!raw || /no\s+views?/i.test(raw)) return null;
    const compact = raw.replace(/,/g, "");
    const match = compact.match(
      /([\d.]+)\s*([KkMmBb]|万|億|亿)?\s*(?:views?|plays?|次观看|次觀看|观看|觀看)?/i,
    );
    if (!match) return null;
    const number = Number(match[1]);
    if (!Number.isFinite(number)) return null;
    const unit = match[2] || "";
    if (/^[Kk]$/.test(unit)) return Math.round(number * 1000);
    if (/^[Mm]$/.test(unit)) return Math.round(number * 1000000);
    if (/^[Bb]$/.test(unit)) return Math.round(number * 1000000000);
    if (unit === "万") return Math.round(number * 10000);
    if (unit === "亿" || unit === "億") return Math.round(number * 100000000);
    return Math.round(number);
  }

  function parseMetricCount(text) {
    return parseViewCount(text) || 0;
  }

  function compactNumber(number) {
    if (!Number.isFinite(number) || number <= 0) return "";
    if (number >= 100000000) {
      return `${Number((number / 100000000).toFixed(1))}亿`;
    }
    if (number >= 1000000) {
      return `${Number((number / 1000000).toFixed(1))}M`;
    }
    if (number >= 1000) {
      return `${Number((number / 1000).toFixed(1))}K`;
    }
    return String(Math.round(number));
  }

  function toK(number) {
    if (!Number.isFinite(number) || number <= 0) return "";
    return `${Number((number / 1000).toFixed(1))}K`.replace(".0K", "K");
  }

  function findEmailInText(text) {
    const matches = clean(text).match(
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
    ) || [];
    const blocked = [
      /^no-?reply@/i,
      /^support@/i,
      /^privacy@/i,
      /@youtube\.com$/i,
      /@google\.com$/i,
      /@instagram\.com$/i,
      /@tiktok\.com$/i,
      /@facebook\.com$/i,
    ];
    return [...new Set(matches)].find(
      (email) => !blocked.some((rule) => rule.test(email)),
    ) || "";
  }

  IC.parser = Object.freeze({
    clean,
    parseViewCount,
    parseMetricCount,
    compactNumber,
    toK,
    findEmailInText,
  });
})();
