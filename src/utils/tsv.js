(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const COLUMNS = Object.freeze(
    IC.exportColumns.CREATOR_COLUMNS.map(({ label }) => label),
  );

  function cell(value) {
    return String(value || "").replace(/[\t\r\n]+/g, " ").trim();
  }

  function fieldValue(data, key) {
    if (key === "videoUrl" || key === "recipientAddress") return "";
    return data?.[key] ?? "";
  }

  function serialize(data = {}, profile) {
    return IC.exportColumns.enabledColumns("creator", profile)
      .map(({ key }) => cell(fieldValue(data, key)))
      .join("\t");
  }

  IC.tsv = Object.freeze({
    COLUMNS,
    serialize,
  });
})();
