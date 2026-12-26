export interface Settings { sens: number; vol: number; quality: "auto" | "low" | "high"; lefty: boolean; btn: number; tps: boolean; music: number; difficulty: "easy" | "normal" | "hard" }
export const DEFAULT_S: Settings = { sens: 1, vol: 0.55, quality: "auto", lefty: false, btn: 1, tps: true, music: 0.6, difficulty: "normal" };
const KEY = "md_settings_v1";
export function loadSettings(): Settings {
  try { return { ...DEFAULT_S, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return DEFAULT_S; }
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } }
export function resolveQuality(q: Settings["quality"]): "low" | "high" {
  if (q !== "auto") return q;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const weak = window.matchMedia("(pointer: coarse)").matches || (nav.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4;
  return weak ? "low" : "high";
}
