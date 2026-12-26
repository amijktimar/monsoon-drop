export type AmmoType = "9mm" | "5.56" | "7.62" | "12g" | ".44" | ".50" | "bolt";
export type WClass = "fist" | "pistol" | "revolver" | "smg" | "shotgun" | "ar" | "lmg" | "dmr" | "sniper" | "crossbow";

export interface WeaponDef {
  id: string;
  name: string;
  kind: string;
  cls: WClass;
  ammo: AmmoType | null;
  dmg: number;
  pellets: number;
  spread: number; // degrees (hip)
  rpm: number;
  mag: number;
  reload: number;
  range: number;
  recoil: number;
  auto: boolean;
  scopes: number[]; // available zoom levels
  tier: 1 | 2 | 3;
  len: number;
  color: number;
  silent?: boolean;
}

export const AMMO_LABEL: Record<AmmoType, string> = {
  "9mm": "৯মিমি",
  "5.56": "৫.৫৬",
  "7.62": "৭.৬২",
  "12g": "১২-গেজ",
  ".44": ".৪৪",
  ".50": ".৫০",
  bolt: "তীর",
};

export const AMMO_PACK: Record<AmmoType, number> = {
  "9mm": 36,
  "5.56": 36,
  "7.62": 24,
  "12g": 10,
  ".44": 12,
  ".50": 6,
  bolt: 6,
};

export const WEAPONS: WeaponDef[] = [
  { id: "fist", name: "খালি হাত", kind: "মেলি", cls: "fist", ammo: null, dmg: 20, pellets: 1, spread: 0, rpm: 100, mag: 0, reload: 0, range: 2.4, recoil: 0, auto: false, scopes: [1], tier: 1, len: 0.1, color: 0xd9a37a },
  { id: "sparrow", name: "স্প্যারো", kind: "পিস্তল", cls: "pistol", ammo: "9mm", dmg: 24, pellets: 1, spread: 1.2, rpm: 400, mag: 12, reload: 1.5, range: 90, recoil: 1.0, auto: false, scopes: [1], tier: 1, len: 0.22, color: 0x30343b },
  { id: "viper", name: "ভাইপার", kind: "মেশিন পিস্তল", cls: "pistol", ammo: "9mm", dmg: 16, pellets: 1, spread: 2.0, rpm: 780, mag: 20, reload: 1.7, range: 70, recoil: 1.1, auto: true, scopes: [1, 2], tier: 1, len: 0.26, color: 0x3a3f33 },
  { id: "boulder", name: "বোল্ডার", kind: "রিভলভার", cls: "revolver", ammo: ".44", dmg: 58, pellets: 1, spread: 0.9, rpm: 140, mag: 6, reload: 2.4, range: 120, recoil: 3.2, auto: false, scopes: [1, 2], tier: 1, len: 0.32, color: 0x8b8f96 },
  { id: "jackal", name: "জ্যাকাল", kind: "এসএমজি", cls: "smg", ammo: "9mm", dmg: 18, pellets: 1, spread: 2.2, rpm: 850, mag: 30, reload: 1.9, range: 80, recoil: 1.0, auto: true, scopes: [1, 2], tier: 1, len: 0.42, color: 0x2f3b4a },
  { id: "thunderclap", name: "থান্ডারক্ল্যাপ", kind: "পাম্প শটগান", cls: "shotgun", ammo: "12g", dmg: 13, pellets: 9, spread: 4.5, rpm: 70, mag: 5, reload: 2.8, range: 45, recoil: 4.5, auto: false, scopes: [1], tier: 1, len: 0.78, color: 0x5a3b26 },
  { id: "hailstorm", name: "হেইলস্টর্ম", kind: "অটো শটগান", cls: "shotgun", ammo: "12g", dmg: 9, pellets: 8, spread: 4.0, rpm: 190, mag: 8, reload: 3.0, range: 40, recoil: 3.0, auto: true, scopes: [1, 2], tier: 2, len: 0.7, color: 0x4a3c5e },
  { id: "tiger", name: "টাইগার AR-7", kind: "অ্যাসল্ট রাইফেল", cls: "ar", ammo: "5.56", dmg: 29, pellets: 1, spread: 1.5, rpm: 620, mag: 30, reload: 2.2, range: 200, recoil: 1.5, auto: true, scopes: [1, 2, 3, 4], tier: 2, len: 0.8, color: 0x3d4a2f },
  { id: "kestrel", name: "কেস্ট্রেল", kind: "ভারী রাইফেল", cls: "ar", ammo: "7.62", dmg: 39, pellets: 1, spread: 1.7, rpm: 500, mag: 25, reload: 2.5, range: 220, recoil: 2.2, auto: true, scopes: [1, 2, 3, 4, 6], tier: 2, len: 0.85, color: 0x5b4a2a },
  { id: "bison", name: "বাইসন", kind: "লাইট মেশিনগান", cls: "lmg", ammo: "5.56", dmg: 27, pellets: 1, spread: 2.3, rpm: 720, mag: 100, reload: 5.0, range: 200, recoil: 1.3, auto: true, scopes: [1, 2, 3], tier: 3, len: 1.0, color: 0x2b2f36 },
  { id: "falcon", name: "ফ্যালকন", kind: "মার্কসম্যান রাইফেল", cls: "dmr", ammo: "7.62", dmg: 56, pellets: 1, spread: 0.7, rpm: 240, mag: 10, reload: 2.6, range: 320, recoil: 2.4, auto: false, scopes: [2, 4, 6], tier: 2, len: 0.95, color: 0x4a5560 },
  { id: "heron", name: "হেরন", kind: "স্নাইপার", cls: "sniper", ammo: "7.62", dmg: 98, pellets: 1, spread: 0.3, rpm: 48, mag: 5, reload: 3.4, range: 400, recoil: 5.0, auto: false, scopes: [4, 6, 8], tier: 3, len: 1.15, color: 0x3a4a3a },
  { id: "hawk", name: "হক .৫০", kind: "ভারী স্নাইপার", cls: "sniper", ammo: ".50", dmg: 135, pellets: 1, spread: 0.3, rpm: 40, mag: 3, reload: 4.0, range: 500, recoil: 7.0, auto: false, scopes: [6, 8, 12, 15], tier: 3, len: 1.3, color: 0x6a5a3a },
  { id: "mosquito", name: "মশা", kind: "ক্রসবো", cls: "crossbow", ammo: "bolt", dmg: 75, pellets: 1, spread: 0.5, rpm: 45, mag: 1, reload: 2.4, range: 150, recoil: 0.5, auto: false, scopes: [1, 4], tier: 2, len: 0.7, color: 0x4a3a2a, silent: true },
];

export const W: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export const HELM_RED = [0, 0.3, 0.45, 0.6];
export const HELM_DUR = [0, 60, 100, 150];
export const VEST_RED = [0, 0.3, 0.45, 0.6];
export const VEST_DUR = [0, 100, 150, 200];
export const LVL_COLOR = [0x888888, 0x4b83c3, 0x9b6cf6, 0xf5a524];
export const LVL_NAME = ["", "Lv1", "Lv2", "Lv3"];

export interface MapDef {
  id: string;
  name: string;
  desc: string;
  seed: number;
  base: number;
  amp: number;
  scale: number;
  carve: "river" | "lake" | "coast" | "dunes";
  sky: { top: number; horizon: number; fog: number; fogD: number; sun: [number, number, number]; sunColor: number };
  ground: { low: number; mid: number; high: number; sand: number; pave: number };
  buildings: number;
  trees: number;
  treeKind: "pine" | "palm" | "round";
  walls: number[];
  roofs: number[];
}

export const MAPS: MapDef[] = [
  {
    id: "dhaka", name: "ঢাকা", desc: "শহর, নদী আর ঘন বাড়ি", seed: 11, base: 5, amp: 3, scale: 0.006, carve: "river",
    sky: { top: 0x2f8cf0, horizon: 0xbfe0ff, fog: 0xcfe6f7, fogD: 0.0036, sun: [0.5, 0.65, 0.35], sunColor: 0xfff1d6 },
    ground: { low: 0x7fb04a, mid: 0x4fa835, high: 0x7a9a55, sand: 0xc4b27d, pave: 0x8d8e90 },
    buildings: 46, trees: 230, treeKind: "round",
    walls: [0xd9b08a, 0xb85a3a, 0xe3d9c6, 0xa8b8a0, 0xd88a6a], roofs: [0x8a8f96, 0x6e5b44, 0xa0453a],
  },
  {
    id: "bandarban", name: "বান্দরবান", desc: "পাহাড়, ঘন বন আর হ্রদ", seed: 23, base: 14, amp: 46, scale: 0.0052, carve: "lake",
    sky: { top: 0x3a86d8, horizon: 0xcfeaf5, fog: 0xa8cfc0, fogD: 0.005, sun: [-0.4, 0.55, 0.5], sunColor: 0xffe8c2 },
    ground: { low: 0x4f8a33, mid: 0x3f8a2c, high: 0x7f8a60, sand: 0xa8996a, pave: 0x82837a },
    buildings: 24, trees: 950, treeKind: "pine",
    walls: [0xb08a5a, 0x9c7a50, 0xc9a36a, 0x8a9a76], roofs: [0xb8a05a, 0x9a8a4a, 0x6b5a3a],
  },
  {
    id: "coxs", name: "কক্সবাজার", desc: "সমুদ্রতট, বালিয়াড়ি আর নারকেল গাছ", seed: 37, base: 4.5, amp: 3.2, scale: 0.007, carve: "coast",
    sky: { top: 0x1f8fe8, horizon: 0xcdeeff, fog: 0xdbeef0, fogD: 0.0034, sun: [0.2, 0.7, -0.5], sunColor: 0xfff4d0 },
    ground: { low: 0xd8c690, mid: 0x8dbd48, high: 0x7fa04a, sand: 0xefdfaa, pave: 0x9a9a98 },
    buildings: 30, trees: 380, treeKind: "palm",
    walls: [0xfbe9c6, 0x9fd8e8, 0xf3b59a, 0xf7f1e3, 0xf2d27a], roofs: [0xd2652d, 0xc8502a, 0xb84a30],
  },
  {
    id: "neon", name: "নিয়ন কোস্ট", desc: "সূর্যাস্ত, পাম গাছ আর নিয়ন শহর", seed: 53, base: 4.5, amp: 2.6, scale: 0.007, carve: "coast",
    sky: { top: 0x4a5fc8, horizon: 0xffc0a4, fog: 0xf0b4c4, fogD: 0.003, sun: [-0.6, 0.34, -0.5], sunColor: 0xffc890 },
    ground: { low: 0xc8b39a, mid: 0x7fa064, high: 0x7a7a60, sand: 0xf0d6ac, pave: 0x6b6874 },
    buildings: 36, trees: 420, treeKind: "palm",
    walls: [0xff9ec4, 0x7fe3e6, 0xffd1a1, 0xc7a6ff, 0xf6f0e6], roofs: [0xffffff, 0xd9a6c6, 0x57c5cf],
  },
  {
    id: "desert", name: "মরুভূমি", desc: "তপ্ত বালির টিলা, ওয়েসিস আর পুরোনো কেল্লা", seed: 71, base: 6.0, amp: 3.0, scale: 0.006, carve: "dunes",
    sky: { top: 0x2a86e8, horizon: 0xffe2b0, fog: 0xf0d7aa, fogD: 0.0038, sun: [0.5, 0.55, -0.4], sunColor: 0xfff0c0 },
    ground: { low: 0xe3c78a, mid: 0xd9b878, high: 0xb98d55, sand: 0xf1dca2, pave: 0xa89a80 },
    buildings: 34, trees: 90, treeKind: "palm",
    walls: [0xe8d2a0, 0xd8b88a, 0xc9a070, 0xf0e0c0], roofs: [0xcdb48a, 0xb89a70, 0x9a7a52],
  },
];

export const BOT_NAMES = [
  "রাফি", "তানভীর", "নিলয়", "সাবিহা", "মেঘলা", "ঝড়", "অর্ণব", "ফারিয়া", "রুদ্র", "তাসনিম",
  "শিকারি", "বজ্র", "নাহিদ", "পলাশ", "ইরা", "কাকলি", "দুরন্ত", "সুমন", "ঈগল", "বাঘা",
  "তূর্য", "মৌ", "রিমঝিম", "সায়ন", "অগ্নি", "নীল", "হাসান", "জুঁই", "শিহাব", "দস্যু",
];
