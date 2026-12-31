(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const { parseViewCount } = IC.parser;

  function clean(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function detectPageType(pathname = "", selectedHref = "") {
    const path = clean(pathname);
    const selected = clean(selectedHref);
    if (/\/videos(?:$|[/?#])/.test(path)) return "Videos";
    if (/\/shorts(?:$|[/?#])/.test(path)) return "Shorts";
    if (/\/about(?:$|[/?#])/.test(path)) return "About";
    if (/\/videos(?:$|[/?#])/.test(selected)) return "Videos";
    if (/\/shorts(?:$|[/?#])/.test(selected)) return "Shorts";
    return "Channel Home";
  }

  function hrefMatchesSource(href, source) {
    const value = clean(href);
    if (source === "Videos") return /\/watch\?[^#]*\bv=/i.test(value);
    if (source === "Shorts") return /\/shorts\/[^/?#]+/i.test(value);
    return false;
  }

  function parseViewCandidates(candidates = []) {
    for (const candidate of candidates) {
      const value = clean(candidate?.text);
      if (!value || /\bVPH\b|subscribers?|followers?|ago\b|前$|^\d+:\d{2}$/i.test(value)) continue;
      const explicit = value.match(/(?:No views|[\d.,]+\s*(?:K|M|B|k|m|b|万|億|亿)?\s*(?:views?|plays?|次观看|次觀看|观看|觀看))/i);
      if (!explicit) continue;
      const parsed = parseViewCount(explicit[0]);
      if (parsed !== null) return parsed;
    }

    for (const candidate of candidates) {
      if (!candidate?.trusted) continue;
      const value = clean(candidate.text);
      if (!/^[\d.,]+\s*(?:K|M|B|k|m|b|万|億|亿)?$/.test(value)) continue;
      const parsed = parseViewCount(value);
      if (parsed !== null) return parsed;
    }
    return null;
  }

  IC.youtubeDomSampler = Object.freeze({
    detectPageType,
    hrefMatchesSource,
    parseViewCandidates,
  });
})();
