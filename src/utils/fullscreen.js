(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  function isFullscreenActive(doc = document) {
    if (doc?.fullscreenElement || doc?.webkitFullscreenElement) return true;
    const player = doc?.querySelector?.("#movie_player");
    if (player?.classList?.contains("ytp-fullscreen")) return true;
    const flexy = doc?.querySelector?.("ytd-watch-flexy");
    return Boolean(flexy?.hasAttribute?.("fullscreen"));
  }

  function subscribe(doc = document, callback) {
    if (!doc || typeof callback !== "function") return () => {};
    const notify = () => callback(isFullscreenActive(doc));
    doc.addEventListener?.("fullscreenchange", notify);
    doc.addEventListener?.("webkitfullscreenchange", notify);

    let queued = false;
    const notifyObserved = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        notify();
      });
    };

    const Observer = globalThis.MutationObserver;
    const observer = typeof Observer === "function" && doc.documentElement
      ? new Observer(notifyObserved)
      : null;
    let observedPlayer = null;
    let observedFlexy = null;

    const observeFullscreenTargets = () => {
      const player = doc.querySelector?.("#movie_player") || null;
      const flexy = doc.querySelector?.("ytd-watch-flexy") || null;
      if (player === observedPlayer && flexy === observedFlexy) return;

      observer?.disconnect();
      observedPlayer = player;
      observedFlexy = flexy;
      if (player) {
        observer?.observe(player, {
          attributes: true,
          attributeFilter: ["class"],
        });
      }
      if (flexy) {
        observer?.observe(flexy, {
          attributes: true,
          attributeFilter: ["fullscreen"],
        });
      }
    };

    const refreshAfterYouTubeNavigation = () => {
      observeFullscreenTargets();
      notifyObserved();
    };
    const youtubeLifecycleEvents = [
      "yt-navigate-finish",
      "yt-page-data-updated",
      "yt-player-updated",
    ];
    for (const eventName of youtubeLifecycleEvents) {
      doc.addEventListener?.(eventName, refreshAfterYouTubeNavigation);
    }

    observeFullscreenTargets();
    notify();
    return () => {
      doc.removeEventListener?.("fullscreenchange", notify);
      doc.removeEventListener?.("webkitfullscreenchange", notify);
      for (const eventName of youtubeLifecycleEvents) {
        doc.removeEventListener?.(eventName, refreshAfterYouTubeNavigation);
      }
      observer?.disconnect();
    };
  }

  IC.fullscreen = Object.freeze({
    isFullscreenActive,
    subscribe,
  });
})();
