export interface Profile { coins: number; gems: number; xp: number; char: string; owned: string[]; outfit: Record<string, number>; ownedOutfits: string[]; guns: Record<string, number>; charLvl: Record<string, number>; streak: number; lastClaim: string; gift: string; mis: Mis; own: string[]; sel: { gun: string; chute: string; wall: string } }
export interface Mis { d: string; played: number; kills: number; sec: number; got: boolean[] }
export const MIS0: Mis = { d: "", played: 0, kills: 0, sec: 0, got: [false, false, false] };
export const MISSIONS: { t: string; key: "played" | "kills" | "sec"; goal: number; c: number; g?: number }[] = [
  { t: "১টি ম্যাচ খেলুন", key: "played", goal: 1, c: 60 },
  { t: "৩টি কিল করুন", key: "kills", goal: 3, c: 120 },
  { t: "মোট ৩ মিনিট বেঁচে থাকুন", key: "sec", goal: 180, c: 100, g: 2 },
];
export const todayMis = (m: Mis): Mis => (m.d === today() ? m : { ...MIS0, d: today(), got: [false, false, false] });
export const DEFAULT: Profile = { coins: 300, gems: 10, xp: 0, char: "rafi", owned: ["rafi", "nila", "robo"], outfit: {}, ownedOutfits: [], guns: {}, charLvl: {}, streak: 0, lastClaim: "", gift: "", mis: MIS0, own: [], sel: { gun: "std", chute: "std", wall: "std" } };
const KEY = "md_profile_v1";
export const MAXLV = 5;
export const DAILY: { c?: number; g?: number }[] = [{ c: 100 }, { c: 150 }, { g: 5 }, { c: 250 }, { c: 300 }, { g: 10 }, { c: 600, g: 20 }];
const day = (d: Date) => d.toISOString().slice(0, 10);
export const today = () => day(new Date());
export const level = (xp: number) => Math.floor(Math.sqrt(xp / 120)) + 1;
export const lvlBase = (l: number) => (l - 1) * (l - 1) * 120;
export function loadProfile(): Profile {
  try {
    const pr = { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || "{}") } as Profile;
    if (!pr.owned.includes("robo")) pr.owned = [...pr.owned, "robo"];
    return pr;
  } catch { return DEFAULT; }
}
export function saveProfile(p: Profile) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ } }
export const canClaim = (p: Profile) => p.lastClaim !== today();
export const nextDay = (p: Profile) => (p.lastClaim === day(new Date(Date.now() - 864e5)) ? p.streak : canClaim(p) ? 0 : p.streak) % 7;
export function claimDaily(p: Profile): Profile {
  if (!canClaim(p)) return p;
  const cont = p.lastClaim === day(new Date(Date.now() - 864e5));
  const streak = cont ? p.streak + 1 : 1;
  const r = DAILY[(streak - 1) % 7];
  return { ...p, streak, lastClaim: today(), coins: p.coins + (r.c ?? 0), gems: p.gems + (r.g ?? 0) };
}
export const gunLv = (p: Profile, c: string) => p.guns[c] ?? 1;
export const charLv = (p: Profile, c: string) => p.charLvl[c] ?? 1;
