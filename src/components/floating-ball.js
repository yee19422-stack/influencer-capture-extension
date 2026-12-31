(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const DEFAULT_SIZE = 42;
  const EDGE_MARGIN = 8;
  const YOUTUBE_CONTROL_SAFE_AREA = 120;

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function computeSnappedPosition({
    x,
    y,
    viewportWidth,
    viewportHeight,
    size = DEFAULT_SIZE,
    autoSnap = true,
    youtubeWatch = false,
  }) {
    const maximumX = Math.max(
      EDGE_MARGIN,
      viewportWidth - size - EDGE_MARGIN,
    );
    const lowerMargin = youtubeWatch
      ? YOUTUBE_CONTROL_SAFE_AREA
      : EDGE_MARGIN;
    const maximumY = Math.max(
      EDGE_MARGIN,
      viewportHeight - size - lowerMargin,
    );
    const clampedX = clamp(x, EDGE_MARGIN, maximumX);
    const side = clampedX + size / 2 < viewportWidth / 2 ? "left" : "right";
    return {
      x: autoSnap
        ? (side === "left" ? EDGE_MARGIN : maximumX)
        : clampedX,
      y: clamp(y, EDGE_MARGIN, maximumY),
      side,
    };
  }

  function toggleClass(element, className, enabled) {
    if (!element?.classList) return;
    const active = element.classList.contains(className);
    if (enabled && !active) element.classList.add(className);
    else if (!enabled && active) element.classList.remove(className);
  }

  function applyFullscreenState({
    ball,
    panel,
    active,
    hideInFullscreen,
  }) {
    const hidden = Boolean(active && hideInFullscreen);
    toggleClass(ball, "ic-force-hidden", hidden);
    toggleClass(panel, "ic-force-hidden", hidden);
  }

  function canActivate({ fullscreenActive, hideInFullscreen }) {
    return !fullscreenActive || !hideInFullscreen;
  }

  function create({
    doc = document,
    win = window,
    storage = IC.storage,
    fullscreen = IC.fullscreen,
    logger = IC.logger,
    ballId = "influencer-tsv-ball",
    onActivate = () => {},
    onPositionChange = () => {},
  } = {}) {
    let ball = null;
    let panel = null;
    let mounted = false;
    let manualHidden = false;
    let fullscreenActive = false;
    let settings = storage?.validateSettings?.()
      || {
        floatingBall: {
          enabled: true,
          hideInFullscreen: true,
          autoSnap: true,
          rememberPosition: true,
          opacity: 0.92,
        },
      };
    let unsubscribeFullscreen = () => {};
    let unsubscribeSettings = () => {};

    function isYouTubeWatchPage() {
      return /(^|\.)youtube\.com$/i.test(win.location?.hostname || "")
        && /^\/watch(?:\/|$)/.test(win.location?.pathname || "");
    }

    function setPosition(position) {
      if (!ball || !position) return;
      ball.style.left = `${position.x}px`;
      ball.style.top = `${position.y}px`;
      ball.dataset.side = position.side;
      onPositionChange(position);
    }

    function currentPosition() {
      const rect = ball?.getBoundingClientRect?.();
      return {
        x: rect?.left ?? Number.parseFloat(ball?.style?.left) ?? EDGE_MARGIN,
        y: rect?.top ?? Number.parseFloat(ball?.style?.top) ?? EDGE_MARGIN,
      };
    }

    function normalizedPosition(position = currentPosition()) {
      return computeSnappedPosition({
        ...position,
        viewportWidth: win.innerWidth,
        viewportHeight: win.innerHeight,
        size: ball?.getBoundingClientRect?.().width || DEFAULT_SIZE,
        autoSnap: settings.floatingBall.autoSnap,
        youtubeWatch: isYouTubeWatchPage(),
      });
    }

    function updateVisibility() {
      toggleClass(
        ball,
        "ic-user-hidden",
        manualHidden || !settings.floatingBall.enabled,
      );
      applyFullscreenState({
        ball,
        panel,
        active: fullscreenActive,
        hideInFullscreen: settings.floatingBall.hideInFullscreen,
      });
    }

    function applySettings(next) {
      settings = storage?.validateSettings?.(next) || next || settings;
      ball?.style?.setProperty?.(
        "--ic-ball-opacity",
        String(settings.floatingBall.opacity),
      );
      if (settings.theme === "custom" && settings.customTheme?.floatingBall) {
        ball?.style?.setProperty?.(
          "--color-floating-ball",
          settings.customTheme.floatingBall,
        );
      } else {
        ball?.style?.removeProperty?.("--color-floating-ball");
      }
      updateVisibility();
      if (ball) setPosition(normalizedPosition());
    }

    function setFullscreen(active) {
      fullscreenActive = Boolean(active);
      updateVisibility();
    }

    function setDashboardElement(element) {
      panel = element || null;
      updateVisibility();
    }

    function bindDragging() {
      if (!ball || ball.dataset.icBound === "true") return;
      ball.dataset.icBound = "true";
      let dragging = false;
      let moved = false;
      let startX = 0;
      let startY = 0;
      let startLeft = 0;
      let startTop = 0;

      ball.addEventListener("pointerdown", (event) => {
        dragging = true;
        moved = false;
        startX = event.clientX;
        startY = event.clientY;
        const rect = ball.getBoundingClientRect();
        startLeft = rect.left;
        startTop = rect.top;
        ball.setPointerCapture?.(event.pointerId);
      });
      ball.addEventListener("pointermove", (event) => {
        if (!dragging) return;
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        const position = computeSnappedPosition({
          x: startLeft + dx,
          y: startTop + dy,
          viewportWidth: win.innerWidth,
          viewportHeight: win.innerHeight,
          size: ball.getBoundingClientRect().width || DEFAULT_SIZE,
          autoSnap: false,
          youtubeWatch: isYouTubeWatchPage(),
        });
        setPosition(position);
      });
      ball.addEventListener("pointerup", (event) => {
        if (!dragging) return;
        dragging = false;
        ball.releasePointerCapture?.(event.pointerId);
        const position = normalizedPosition();
        setPosition(position);
        if (settings.floatingBall.rememberPosition) {
          storage?.saveBallPosition?.(position).catch?.(() => {});
        }
        if (!moved && canActivate({
          fullscreenActive,
          hideInFullscreen: settings.floatingBall.hideInFullscreen,
        })) {
          onActivate();
        }
      });
    }

    function ensureElement() {
      ball = doc.getElementById?.(ballId);
      if (!ball) {
        ball = doc.createElement("button");
        ball.id = ballId;
        ball.type = "button";
        ball.setAttribute("aria-label", "红人数据抓取");
        ball.title = "红人数据抓取";
        ball.innerHTML = '<span class="tsv-ball-mark">抓</span><span class="tsv-ball-dot"></span>';
        (doc.body || doc.documentElement).appendChild(ball);
      }
      bindDragging();
      return ball;
    }

    async function mount() {
      if (mounted) return ball;
      mounted = true;
      ensureElement();
      const defaultPosition = computeSnappedPosition({
        x: win.innerWidth - DEFAULT_SIZE - 10,
        y: Math.round(win.innerHeight * 0.42),
        viewportWidth: win.innerWidth,
        viewportHeight: win.innerHeight,
        size: DEFAULT_SIZE,
        autoSnap: true,
        youtubeWatch: isYouTubeWatchPage(),
      });
      setPosition(defaultPosition);

      try {
        const [savedSettings, savedPosition] = await Promise.all([
          storage.getSettings(),
          storage.getBallPosition(),
        ]);
        settings = savedSettings;
        if (savedPosition && settings.floatingBall.rememberPosition) {
          setPosition(normalizedPosition(savedPosition));
        }
        applySettings(settings);
      } catch (error) {
        logger?.debug?.("floating-ball", "使用默认悬浮球设置", {
          message: error?.message || "",
        });
        applySettings(settings);
      }

      unsubscribeFullscreen = fullscreen?.subscribe?.(doc, setFullscreen)
        || (() => {});
      unsubscribeSettings = storage?.subscribe?.(applySettings)
        || (() => {});
      win.addEventListener?.("resize", handleResize);
      return ball;
    }

    function handleResize() {
      if (ball) setPosition(normalizedPosition());
    }

    function show() {
      manualHidden = false;
      updateVisibility();
    }

    function hide() {
      manualHidden = true;
      updateVisibility();
    }

    function destroy() {
      unsubscribeFullscreen();
      unsubscribeSettings();
      win.removeEventListener?.("resize", handleResize);
      ball?.remove?.();
      ball = null;
      panel = null;
      mounted = false;
    }

    return {
      mount,
      applySettings,
      setDashboardElement,
      setFullscreen,
      show,
      hide,
      destroy,
      get element() {
        return ball;
      },
    };
  }

  IC.floatingBall = Object.freeze({
    computeSnappedPosition,
    applyFullscreenState,
    canActivate,
    create,
  });
})();
