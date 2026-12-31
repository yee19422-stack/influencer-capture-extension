(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const MAX_TEXT_LENGTH = 6000;
  const VIDIQ_SELECTOR = [
    "[id*='vidiq' i]",
    "[class*='vidiq' i]",
    "[data-vidiq]",
    "vidiq-panel",
    "vidiq-extension",
  ].join(", ");

  function clean(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function isVisible(node) {
    if (!node || node.hidden || node.getAttribute?.("aria-hidden") === "true") return false;
    if (node.closest?.("#influencer-tsv-panel, #influencer-tsv-ball, [data-influencer-tsv-root]")) return false;
    const style = typeof getComputedStyle === "function" ? getComputedStyle(node) : null;
    if (style && (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0)) return false;
    return !node.getClientRects || node.getClientRects().length > 0;
  }

  function signalLabels(text) {
    const labels = [];
    if (/average views?|avg\.?\s*views?|平均观看|平均播放/i.test(text)) labels.push("平均观看");
    if (/\bVPH\b|views? per hour|high velocity|播放速度/i.test(text)) labels.push("播放速度");
    if (/outliers?|top hits?|异常视频|高表现/i.test(text)) labels.push("异常视频");
    if (/upload frequency|uploads? per week|发布频率/i.test(text)) labels.push("发布频率");
    if (/engagement|互动率|互动表现/i.test(text)) labels.push("互动表现");
    return [...new Set(labels)];
  }

  function collectVidiqEvidence(root = document) {
    const texts = [];
    const seen = new Set();
    for (const node of root?.querySelectorAll?.(VIDIQ_SELECTOR) || []) {
      if (!isVisible(node)) continue;
      const value = clean(node.textContent);
      if (value.length < 3 || seen.has(value)) continue;
      seen.add(value);
      texts.push(value);
    }
    const text = texts.join("\n").slice(0, MAX_TEXT_LENGTH);
    return Object.freeze({
      available: Boolean(text),
      text,
      signals: Object.freeze(signalLabels(text)),
    });
  }

  IC.youtubePageEvidence = Object.freeze({ collectVidiqEvidence });
})();
