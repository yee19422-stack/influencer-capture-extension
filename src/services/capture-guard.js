(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  function create() {
    let serial = 0;

    function start(panel) {
      serial += 1;
      return Object.freeze({ serial, panel });
    }

    function cancel() {
      serial += 1;
    }

    function isCurrent(token, currentPanel) {
      return Boolean(
        token
        && token.serial === serial
        && token.panel
        && token.panel === currentPanel,
      );
    }

    return Object.freeze({
      start,
      cancel,
      isCurrent,
    });
  }

  IC.captureGuard = Object.freeze({ create });
})();
