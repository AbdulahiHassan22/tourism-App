export const LIGHT_COLORS = {
  bgTop: "#FFFFFF",
  bgBottom: "#FFFFFF",
  primary: "#4F46E5",
  accent: "#06B6D4",
  cardBg: "#FFFFFF",
  glass: "#F9FAFB",
  text: "#111827",
  muted: "#6B7280",
  success: "#34D399",
  warning: "#F59E0B",
  danger: "#F97373",
  border: "#E5E7EB",
  shadow: "#0000001a",
  drawerBg: "#FFFFFF",
  tabBarBg: "#FFFFFF",
  tabActive: "#4F46E5",
  tabInactive: "#6B7280",
};

export const DARK_COLORS = {
  bgTop: "#0B1020",
  bgBottom: "#0B1020",
  primary: "#8B5CF6",
  accent: "#22D3EE",
  cardBg: "#0F172A",
  glass: "#111827",
  text: "#E5E7EB",
  muted: "#94A3B8",
  success: "#34D399",
  warning: "#F59E0B",
  danger: "#F97373",
  border: "#1F2937",
  shadow: "#00000066",
  drawerBg: "#0B1020",
  tabBarBg: "#0B1020",
  tabActive: "#8B5CF6",
  tabInactive: "#94A3B8",
};

export const COLORS = { ...LIGHT_COLORS };

let currentMode = "light";

export function setThemeMode(mode = "light") {
  currentMode = mode === "dark" ? "dark" : "light";
  const next = currentMode === "dark" ? DARK_COLORS : LIGHT_COLORS;
  Object.assign(COLORS, next);
  return currentMode;
}

export function getThemeMode() {
  return currentMode;
}

export default {
  COLORS,
  LIGHT_COLORS,
  DARK_COLORS,
  setThemeMode,
  getThemeMode,
};

export const SPACING = {
  page: 20,
  card: 14,
};