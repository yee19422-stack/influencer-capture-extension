(() => {
  const IC = globalThis.InfluencerCapture;
  if (!IC) throw new Error("InfluencerCapture namespace is not initialized");

  const DEFAULT_CUSTOM_THEME = Object.freeze({
    primary: "#0C675B",
    accent: "#E87924",
    background: "#F5F7F4",
    surface: "#FFFFFF",
    border: "#D8DED5",
    textPrimary: "#202620",
    textSecondary: "#667168",
    success: "#16805D",
    warning: "#B76118",
    error: "#B5473A",
    buttonBackground: "#0C675B",
    buttonText: "#FFFFFF",
    floatingBall: "#0C675B",
    tableHeader: "#EEF3EF",
    selectedRow: "#E8F4F0",
  });

  const CSS_VARIABLES = Object.freeze({
    primary: "--color-primary",
    accent: "--color-accent",
    background: "--color-background",
    surface: "--color-surface",
    border: "--color-border",
    textPrimary: "--color-text-primary",
    textSecondary: "--color-text-secondary",
    success: "--color-success",
    warning: "--color-warning",
    error: "--color-error",
    buttonBackground: "--color-button-bg",
    buttonText: "--color-button-text",
    floatingBall: "--color-floating-ball",
    tableHeader: "--color-table-header",
    selectedRow: "--color-selected-row",
  });

  function normalizeHex(value) {
    const input = String(value || "").trim();
    const short = input.match(/^#?([0-9a-f]{3})$/i);
    if (short) {
      return `#${short[1].split("").map((part) => part + part).join("")}`.toUpperCase();
    }
    const full = input.match(/^#?([0-9a-f]{6})$/i);
    return full ? `#${full[1]}`.toUpperCase() : "";
  }

  function validateCustomTheme(value = {}) {
    return Object.fromEntries(
      Object.keys(DEFAULT_CUSTOM_THEME).map((key) => [
        key,
        normalizeHex(value?.[key]) || DEFAULT_CUSTOM_THEME[key],
      ]),
    );
  }

  function relativeLuminance(hex) {
    const color = normalizeHex(hex);
    if (!color) return 0;
    const channels = [1, 3, 5].map((index) => {
      const value = Number.parseInt(color.slice(index, index + 2), 16) / 255;
      return value <= 0.03928
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return (0.2126 * channels[0]) + (0.7152 * channels[1]) + (0.0722 * channels[2]);
  }

  function contrastRatio(first, second) {
    const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
    const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
    return (lighter + 0.05) / (darker + 0.05);
  }

  function auditTheme(value = {}) {
    const theme = validateCustomTheme(value);
    const checks = [
      ["主要文字与页面背景", theme.textPrimary, theme.background],
      ["主要文字与卡片背景", theme.textPrimary, theme.surface],
      ["次要文字与卡片背景", theme.textSecondary, theme.surface],
      ["按钮文字与按钮背景", theme.buttonText, theme.buttonBackground],
    ];
    const issues = checks
      .filter(([, foreground, background]) => contrastRatio(foreground, background) < 4.5)
      .map(([label]) => `${label}对比度低于4.5:1`);
    return { ok: issues.length === 0, issues, theme };
  }

  function applyTheme(target, mode = "system", customTheme = DEFAULT_CUSTOM_THEME) {
    if (!target) return;
    const selected = ["light", "dark", "system", "custom"].includes(mode)
      ? mode
      : "system";
    target.dataset.theme = selected;
    if (selected !== "custom" || !target.style?.setProperty) return;
    const theme = validateCustomTheme(customTheme);
    for (const [key, variable] of Object.entries(CSS_VARIABLES)) {
      target.style.setProperty(variable, theme[key]);
    }
  }

  IC.theme = Object.freeze({
    DEFAULT_CUSTOM_THEME,
    CSS_VARIABLES,
    normalizeHex,
    validateCustomTheme,
    contrastRatio,
    auditTheme,
    applyTheme,
  });
})();
