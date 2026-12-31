(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  function getHorizontalVideoGrade(viewRatio) {
    if (!Number.isFinite(viewRatio)) return "";
    if (viewRatio >= 1.0) return "S";
    if (viewRatio >= 0.6) return "A";
    if (viewRatio >= 0.3) return "B";
    if (viewRatio >= 0.15) return "C";
    return "D";
  }

  function getVerticalVideoGrade(viewRatio) {
    if (!Number.isFinite(viewRatio)) return "";
    if (viewRatio >= 8.0) return "S";
    if (viewRatio >= 4.0) return "A";
    if (viewRatio >= 2.0) return "B";
    if (viewRatio >= 1.0) return "C";
    return "D";
  }

  function isVerticalContent(platform, source) {
    return (
      (platform === "YT" && source === "YouTube Shorts") ||
      platform === "IG" ||
      platform === "TK" ||
      platform === "FB"
    );
  }

  function contentTypeFor(platform, source) {
    return isVerticalContent(platform, source) ? "竖版短视频" : "横版视频";
  }

  function gradeFor(platform, source, avgViews, followers) {
    if (!avgViews || !followers) return "";
    const ratio = avgViews / followers;
    return isVerticalContent(platform, source)
      ? getVerticalVideoGrade(ratio)
      : getHorizontalVideoGrade(ratio);
  }

  function gradeNoteFor(platform, source, viewRatio, grade) {
    if (!Number.isFinite(viewRatio) || !grade) return "";
    if (isVerticalContent(platform, source)) {
      if (grade === "S") return "爆款型短视频账号，内容扩散能力极强";
      if (grade === "A") return "优秀短视频账号，播放表现突出";
      if (grade === "B") return "稳定短视频账号，具备较好的曝光能力";
      if (grade === "C") return "普通短视频账号，播放表现一般";
      return "短视频表现偏弱，需谨慎评估";
    }
    if (grade === "S") return "横版视频播放表现极强";
    if (grade === "A") return "横版视频播放表现优秀";
    if (grade === "B") return "横版视频播放表现稳定";
    if (grade === "C") return "横版视频播放表现一般";
    return "横版视频播放表现偏弱";
  }

  IC.rating = Object.freeze({
    getHorizontalVideoGrade,
    getVerticalVideoGrade,
    isVerticalContent,
    contentTypeFor,
    gradeFor,
    gradeNoteFor,
  });
})();
