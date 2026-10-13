const themeSelect = document.querySelector("#theme-select");
const themeStatus = document.querySelector("#theme-status");
const themeColor = document.querySelector('meta[name="theme-color"]');
const validThemes = new Set(["system", "light", "dark"]);
const storageKey = "mediagit-site-theme";
const root = document.documentElement;
const systemPreference = window.matchMedia("(prefers-color-scheme: dark)");

function updateThemeColor(theme) {
  const isDark = theme === "dark" || (theme === "system" && systemPreference.matches);
  if (themeColor) themeColor.content = isDark ? "#121b21" : "#f1f4f4";
}

function applyTheme(theme) {
  root.dataset.theme = theme;
  themeSelect.value = theme;
  updateThemeColor(theme);
}

let theme = "system";
try {
  const savedTheme = window.localStorage.getItem(storageKey);
  if (validThemes.has(savedTheme)) theme = savedTheme;
} catch {
  themeStatus.textContent = "Saved theme preferences are unavailable; using the system theme.";
}

applyTheme(theme);

themeSelect.addEventListener("change", () => {
  theme = validThemes.has(themeSelect.value) ? themeSelect.value : "system";
  applyTheme(theme);
  try {
    window.localStorage.setItem(storageKey, theme);
    themeStatus.textContent = `Using ${theme} theme.`;
  } catch {
    themeStatus.textContent = `Using ${theme} theme for this visit; this browser could not save the preference.`;
  }
});

systemPreference.addEventListener("change", () => {
  if (theme === "system") updateThemeColor(theme);
});
