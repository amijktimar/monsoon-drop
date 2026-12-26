"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_S, loadSettings, resolveQuality, saveSettings, type Settings } from "@/game/settings";
import { setMusicVolume, setVolume, startMusic, stopMusic } from "@/game/sfx";
import { preload } from "@/game/realchar";
import { CHUTES, GUN_SKINS, WALLS, type Item } from "@/game/store";
import AvatarPreview from "./AvatarPreview";
import { CHARS, GUN_CLASSES } from "@/game/characters";
import { DAILY, DEFAULT, MAXLV, MISSIONS, canClaim, charLv, claimDaily, gunLv, level, lvlBase, loadProfile, nextDay, saveProfile, today, todayMis, type Profile } from "@/game/progress";
import { MAPS } from "@/game/data";
import type { EndResult } from "@/game/engine";

const GameView = dynamic(() => import("./GameView"), { ssr: false });

interface ScoreRow {
  id: number;
  name: string;
  map: string;
  kills: number;
  placement: number;
  score: number;
}

function Skyline() {
  const b = Array.from({ length: 46 }, (_, i) => {
    const t = Math.sin(i * 91.7) * 10000;
    const r = t - Math.floor(t);
    return { x: i * 2.4, w: 1.6 + r * 1.8, h: 8 + ((r * 7919) % 1) * 30, c: r > 0.5 ? "#ff3d9a" : "#19e3ff" };
  });
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-[60vh]">
      <svg viewBox="0 0 110 50" preserveAspectRatio="none" className="h-full w-full">
        <defs><linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe066" /><stop offset="1" stopColor="#ff3d9a" /></linearGradient></defs>
        <circle cx="78" cy="30" r="13" fill="url(#sun)" opacity="0.9" />
        {b.map((o, i) => (<g key={i}><rect x={o.x} y={50 - o.h} width={o.w} height={o.h} fill="#1b0a3a" opacity="0.92" /><rect x={o.x + o.w * 0.2} y={50 - o.h + 1.5} width={o.w * 0.6} height="0.25" fill={o.c} opacity="0.9" /></g>))}
      </svg>
      <div className="absolute bottom-0 left-0 text-[16rem] leading-none opacity-90 [filter:brightness(0)]">🌴</div>
      <div className="absolute bottom-0 right-0 -scale-x-100 text-[13rem] leading-none opacity-90 [filter:brightness(0)]">🌴</div>
    </div>
  );
}

function Boot({ onDone }: { onDone: () => void }) {
  const [pct, setPct] = useState(4);
  const [ready, setReady] = useState(false);
  const tips = ["গাড়ি দিয়ে ধাক্কা দিলে শত্রুর ক্ষতি হয়", "ঢাল-দেয়াল (G) গুলি আটকায়", "জানালা টপকে ঢুকলে সময় বাঁচে", "জোনের বাইরে থাকলে HP কমে", "বাজার ও কারখানায় ভালো লুট মেলে"];
  const [tip] = useState(() => tips[Math.floor(Math.random() * tips.length)]);
  useEffect(() => {
    const t0 = Date.now();
    let done = 0;
    const step = () => { done++; setPct(4 + done * 48); };
    Promise.all([preload("Soldier").then(step), preload("Michelle").then(step)]).then(() => {
      const wait = Math.max(0, 1500 - (Date.now() - t0));
      setPct(100);
      setTimeout(() => setReady(true), wait);
    });
  }, []);
  return (
    <main onClick={() => { if (ready) { startMusic(); onDone(); } }} className={`relative grid min-h-screen place-items-center overflow-hidden bg-gradient-to-b from-[#12062e] via-[#7a1f7a] to-[#ff8a5c] p-6 text-white ${ready ? "cursor-pointer" : ""}`}>
      <Skyline />
      <div className="relative z-10 w-full max-w-md text-center">
        <div className="text-5xl font-black" style={{ textShadow: "0 0 18px #ff3d9a, 0 0 40px #19e3ff" }}>মনসুন <span className="text-fuchsia-400">ড্রপ</span></div>
        <div className="mt-1 text-sm text-cyan-200">ব্যাটল রয়্যাল · বাংলাদেশ</div>
        <div className="mt-10 h-3 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 to-orange-400 transition-all duration-500" style={{ width: `${pct}%` }} /></div>
        {ready ? <div className="mt-3 animate-pulse text-lg font-black text-amber-300">👆 স্পর্শ করে প্রবেশ করুন</div> : <div className="mt-2 text-xs text-slate-200">লোড হচ্ছে… {Math.min(100, Math.round(pct))}%</div>}
        <div className="mt-6 rounded-xl bg-black/30 px-4 py-3 text-sm">💡 {tip}</div>
      </div>
    </main>
  );
}

const Panel = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <div className={`rounded-2xl border border-fuchsia-400/25 bg-[#150a2e]/65 p-3 shadow-[0_0_24px_#ff3d9a22] backdrop-blur ${className}`}>{children}</div>;

export default function GameApp() {
  const [stage, setStage] = useState<"menu" | "play" | "end">("menu");
  const [name, setName] = useState("");
  const [mapId, setMapId] = useState("neon");
  const [S, setS] = useState<Settings>(DEFAULT_S);
  const [showSet, setShowSet] = useState(false);
  const [booted, setBooted] = useState(false);
  const onBooted = useCallback(() => setBooted(true), []);
  const [viewId, setViewId] = useState("rafi");
  const [pickedMap, setPickedMap] = useState("neon");
  const setSet = (f: Partial<Settings>) => setS((p) => { const n = { ...p, ...f }; saveSettings(n); if (f.vol !== undefined) setVolume(n.vol); if (f.music !== undefined) setMusicVolume(n.music); return n; });
  const [result, setResult] = useState<(EndResult & { score?: number }) | null>(null);
  const [scores, setScores] = useState<ScoreRow[]>([]);
  const [runKey, setRunKey] = useState(0);
  const [P, setP] = useState<Profile>(DEFAULT);
  const [tab, setTab] = useState<"char" | "dress" | "gun" | "store">("char");
  const [showTut, setShowTut] = useState(false);
  const [touch, setTouch] = useState(false);
  const [scat, setScat] = useState<"av" | "gs" | "ch" | "wl">("av");
  const [mtab, setMtab] = useState<"play" | "daily" | "shop">("play");
  const upd = (f: (n: Profile) => void) => setP((prev) => { const n = structuredClone(prev); f(n); saveProfile(n); return n; });

  const loadScores = useCallback(() => {
    fetch("/api/scores").then((r) => r.json()).then((d: { scores: ScoreRow[] }) => setScores(d.scores ?? [])).catch(() => {});
  }, []);

  useEffect(() => {
    try { setName(localStorage.getItem("md_name") ?? ""); } catch { /* ignore */ }
    setP(loadProfile());
    const st = loadSettings();
    setS(st);
    setVolume(st.vol);
    setMusicVolume(st.music);
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    loadScores();
  }, [loadScores]);

  const onEnd = useCallback(
    async (r: EndResult) => {
      setResult(r);
      setStage("end");
      upd((n) => { n.coins += r.kills * 20 + (r.won ? 300 : Math.max(0, (31 - r.placement) * 4)); n.xp += 40 + r.kills * 15 + (r.won ? 150 : 0); const m = todayMis(n.mis); m.played += 1; m.kills += r.kills; m.sec += r.survivalSec; n.mis = m; });
      try {
        const res = await fetch("/api/scores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name || "খেলোয়াড়", map: pickedMap, kills: r.kills, placement: r.placement, survivalSec: r.survivalSec }) });
        const d = (await res.json()) as { score?: number };
        setResult({ ...r, score: d.score });
        loadScores();
      } catch { /* ignore */ }
    },
    [name, pickedMap, loadScores],
  );

  const start = () => {
    try { if (!localStorage.getItem("md_tut")) { setShowTut(true); return; } } catch { /* ignore */ }
    try { localStorage.setItem("md_name", name); } catch { /* ignore */ }
    setPickedMap(mapId === "random" ? MAPS[Math.floor(Math.random() * MAPS.length)].id : mapId);
    setRunKey((k) => k + 1);
    setStage("play");
  };

  useEffect(() => {
    if (!booted) return;
    if (stage === "play") stopMusic();
    else startMusic();
  }, [booted, stage]);
  useEffect(() => { setViewId(P.char); }, [P.char]);

  const ch = CHARS.find((c) => c.id === P.char) ?? CHARS[0];
  const vc = CHARS.find((c) => c.id === viewId) ?? ch;
  const vown = P.owned.includes(vc.id);
  const voi = vown ? (P.outfit[vc.id] ?? 0) : 0;
  const oi = P.outfit[ch.id] ?? 0;
  const gunBonus = Object.fromEntries(GUN_CLASSES.map(([c]) => [c, 1 + 0.05 * (gunLv(P, c) - 1)]));
  const defense = 0.03 * (charLv(P, ch.id) - 1);
  const pick = (L: Item[], id: string) => L.find((x) => x.id === id) ?? L[0];
  const skins = { gun: pick(GUN_SKINS, P.sel.gun).c, chute: [pick(CHUTES, P.sel.chute).c, pick(CHUTES, P.sel.chute).c2 ?? 0xf0a020] as [number, number], wall: pick(WALLS, P.sel.wall).c };

  if (!booted) return <Boot onDone={onBooted} />;

  if (stage === "play") return <GameView key={runKey} mapId={pickedMap} quality={resolveQuality(S.quality)} name={name || ch.name} onEnd={onEnd} gunBonus={gunBonus} defense={defense} skins={skins} sens={S.sens} lefty={S.lefty} btn={S.btn} tps={S.tps} difficulty={S.difficulty} />;

  const lv = level(P.xp);
  const xpPct = Math.min(100, ((P.xp - lvlBase(lv)) / (lvlBase(lv + 1) - lvlBase(lv))) * 100);
  const nd = nextDay(P);
  const cycle = (d: number) => { const i = CHARS.findIndex((c) => c.id === vc.id); setViewId(CHARS[(i + d + CHARS.length) % CHARS.length].id); };
  const btn = "rounded-lg px-3 py-2 text-sm lg:py-1.5 font-bold transition disabled:opacity-40";
  const gold = "bg-gradient-to-r from-fuchsia-500 to-orange-400 text-white shadow-[0_0_14px_#ff3d9a88] hover:brightness-110";

  return (
    <main className="relative min-h-screen overflow-hidden bg-gradient-to-b from-[#12062e] via-[#7a1f7a] to-[#ff8a5c] p-3 pb-24 text-white lg:pb-3">
      <Skyline />
      <div className="relative z-10 mx-auto flex max-w-7xl flex-col gap-3">
        <Panel className="flex flex-wrap items-center gap-4">
          <div className="text-2xl font-black" style={{ textShadow: "0 0 12px #ff3d9a, 0 0 26px #19e3ff" }}>মনসুন <span className="text-fuchsia-400">ড্রপ</span></div>
          <div className="flex min-w-[220px] flex-1 items-center gap-2">
            <span className="rounded bg-fuchsia-400 px-2 py-0.5 text-sm font-black text-black">LV {lv}</span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-fuchsia-400" style={{ width: `${xpPct}%` }} /></div>
          </div>
          <div className="flex items-center gap-3 font-bold"><span>🪙 {P.coins}</span><span>💎 {P.gems}</span><button onClick={() => setShowSet(true)} className="rounded-lg bg-white/10 px-2 py-1 text-lg">⚙</button></div>
        </Panel>

        {stage === "end" && result && (
          <Panel className={`text-center ${result.won ? "border-fuchsia-400" : ""}`}>
            <div className="text-2xl font-black">{result.won ? "🏆 আপনি চ্যাম্পিয়ন!" : `আপনার অবস্থান #${result.placement}`}</div>
            <div className="mt-1 text-sm text-slate-200">☠ {result.kills} কিল · ⏱ {Math.floor(result.survivalSec / 60)}:{(result.survivalSec % 60).toString().padStart(2, "0")} · রিওয়ার্ড: 🪙 {result.kills * 20 + (result.won ? 300 : Math.max(0, (31 - result.placement) * 4))}</div>
          </Panel>
        )}

        <div className="grid gap-3 lg:grid-cols-[290px_1fr_340px]">
          <div className={`${mtab === "daily" ? "flex" : "hidden"} flex-col gap-3 lg:flex`}>
            <Panel>
              <h2 className="mb-2 font-bold">📅 দৈনিক সাইন-ইন</h2>
              <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
                {DAILY.map((r, i) => {
                  const done = i < nd || (!canClaim(P) && i === nd - 1 + (nd === 0 ? 7 : 0));
                  const cur = canClaim(P) && i === nd;
                  return (
                    <div key={i} className={`rounded-lg border p-1.5 ${cur ? "border-fuchsia-400 bg-fuchsia-400/15" : done ? "border-emerald-500/50 bg-emerald-500/10" : "border-white/10 bg-black/20"}`}>
                      <div className="text-[10px] text-slate-400">দিন {i + 1}</div>
                      <div className="font-bold">{r.c ? `🪙${r.c}` : ""}{r.g ? `💎${r.g}` : ""}</div>
                      {done && <div className="text-emerald-400">✔</div>}
                    </div>
                  );
                })}
              </div>
              <button disabled={!canClaim(P)} onClick={() => setP((p) => { const n = claimDaily(p); saveProfile(n); return n; })} className={`${btn} ${gold} mt-3 w-full`}>{canClaim(P) ? "🎁 আজকের রিওয়ার্ড নিন" : "আজকের রিওয়ার্ড নেওয়া হয়েছে ✔"}</button>
            </Panel>
            <Panel>
              <h2 className="mb-2 font-bold">🏅 সেরা ১০</h2>
              {scores.length === 0 && <p className="text-xs text-slate-400">এখনো কোনো স্কোর নেই।</p>}
              <ol className="space-y-1 text-xs">
                {scores.map((s, i) => (
                  <li key={s.id} className="flex justify-between rounded bg-black/25 px-2 py-1"><span><span className="mr-1 text-cyan-300">{i + 1}.</span>{s.name} <span className="text-slate-400">☠{s.kills}</span></span><b>{s.score}</b></li>
                ))}
              </ol>
            </Panel>
          </div>

          <div className={`${mtab === "play" ? "flex" : "hidden"} flex-col gap-3 lg:flex`}>
            <Panel className="relative flex-1">
              <div className="h-[52vh] min-h-[340px] lg:h-[560px]"><AvatarPreview charId={vc.id} outfit={voi} /></div>
              <button onClick={() => cycle(-1)} className="absolute left-3 top-1/2 h-10 w-10 -translate-y-1/2 rounded-full bg-black/50 text-xl hover:bg-black/70">‹</button>
              <button onClick={() => cycle(1)} className="absolute right-3 top-1/2 h-10 w-10 -translate-y-1/2 rounded-full bg-black/50 text-xl hover:bg-black/70">›</button>
              <div className="absolute inset-x-0 top-3 text-center"><div className="text-2xl font-black">{vc.name}{vown ? "" : " 🔒"}</div><div className="text-xs text-cyan-300">{vc.tag} · {vc.outfits[voi][2]}{vown ? ` · লেভেল ${charLv(P, vc.id)}` : ""}</div></div>
              <div className="absolute inset-x-3 bottom-3 flex flex-col gap-2">
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {CHARS.map((c) => (
                    <button key={c.id} onClick={() => setViewId(c.id)} className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${c.id === vc.id ? "border-fuchsia-400 bg-fuchsia-500/40" : "border-white/20 bg-black/40"}`}>{P.owned.includes(c.id) ? "" : "🔒 "}{c.name}{c.id === P.char ? " ✔" : ""}</button>
                  ))}
                </div>
                {vown ? (
                  <button disabled={vc.id === P.char} onClick={() => upd((n) => { n.char = vc.id; })} className={`${btn} ${gold} w-full`}>{vc.id === P.char ? "✔ ব্যবহারে আছে" : "এই অবতার ব্যবহার করুন"}</button>
                ) : (
                  <button disabled={P.coins < vc.cost} onClick={() => upd((n) => { n.coins -= vc.cost; n.owned.push(vc.id); n.char = vc.id; })} className={`${btn} ${gold} w-full`}>🔒 কিনুন · 🪙 {vc.cost}{P.coins < vc.cost ? " (কয়েন কম)" : ""}</button>
                )}
              </div>
            </Panel>
            <Panel>
              <div className="grid gap-2 sm:grid-cols-3">
                <input value={name} onChange={(e) => setName(e.target.value.slice(0, 16))} placeholder="আপনার নাম" className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-base outline-none focus:border-fuchsia-400" />
                <select value={mapId} onChange={(e) => setMapId(e.target.value)} className="rounded-lg border border-white/15 bg-slate-900 px-3 py-2"><option value="random">🎲 র‍্যান্ডম ম্যাপ</option>{MAPS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                <select value={S.quality} onChange={(e) => setSet({ quality: e.target.value as Settings["quality"] })} className="rounded-lg border border-white/15 bg-slate-900 px-3 py-2"><option value="auto">অটো গ্রাফিক্স</option><option value="high">হাই গ্রাফিক্স</option><option value="low">লো গ্রাফিক্স</option></select>
              </div>
              <button onClick={start} className={`${btn} ${gold} mt-2 w-full py-3 text-xl`}>✈ ম্যাচ শুরু করুন</button>
              <p className="mt-2 text-center text-[11px] text-slate-400">কম্পিউটারে কিবোর্ড-মাউস, মোবাইলে টাচ কন্ট্রোল · গাড়ির কাছে গিয়ে E চাপুন</p>
            </Panel>
          </div>

          <div className={`${mtab === "shop" ? "flex" : "hidden"} flex-col gap-3 lg:flex`}>
            <Panel>
              <h2 className="mb-2 font-bold">🎯 দৈনিক মিশন</h2>
              <div className="space-y-2">
                {MISSIONS.map((m, i) => {
                  const cur = todayMis(P.mis);
                  const v = Math.min(m.goal, cur[m.key]);
                  const got = cur.got[i];
                  return (
                    <div key={i} className="rounded-xl border border-white/10 bg-black/20 p-2">
                      <div className="flex items-center justify-between gap-2 text-sm"><span>{m.t}</span><button disabled={got || v < m.goal} onClick={() => upd((n) => { const c = todayMis(n.mis); c.got = [...c.got]; c.got[i] = true; n.mis = c; n.coins += m.c; n.gems += m.g ?? 0; })} className={`${btn} ${gold} shrink-0 !px-2 !py-1 text-xs`}>{got ? "✔" : `🪙${m.c}${m.g ? ` 💎${m.g}` : ""}`}</button></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-cyan-300" style={{ width: `${(v / m.goal) * 100}%` }} /></div>
                      <div className="mt-0.5 text-right text-[10px] text-slate-400">{v}/{m.goal}</div>
                    </div>
                  );
                })}
              </div>
            </Panel>
            <Panel>
              <h2 className="mb-2 font-bold">🎁 ফ্রি দৈনিক গিফট</h2>
              <button disabled={P.gift === today()} onClick={() => upd((n) => { n.gift = today(); n.coins += 50; n.gems += 1; })} className={`${btn} ${gold} w-full`}>{P.gift === today() ? "নেওয়া হয়েছে ✔" : "ক্লেইম করুন (🪙50 + 💎1)"}</button>
            </Panel>
            <Panel className="flex-1">
              <div className="mb-3 flex gap-1">
                {([["char", "চরিত্র"], ["dress", "পোশাক"], ["gun", "অস্ত্র"], ["store", "🛒স্টোর"]] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setTab(k)} className={`${btn} flex-1 !px-1 text-xs ${tab === k ? gold : "bg-white/10"}`}>{l}</button>
                ))}
              </div>
              {tab === "char" && (
                <div className="space-y-2">
                  {CHARS.map((c) => {
                    const own = P.owned.includes(c.id);
                    const cl = charLv(P, c.id);
                    return (
                      <div key={c.id} className={`rounded-xl border p-2 ${c.id === ch.id ? "border-fuchsia-400" : "border-white/10"}`}>
                        <div className="flex items-center justify-between">
                          <div><b>{c.name}</b> <span className="text-xs text-slate-400">{c.tag} · LV {cl} (−{3 * (cl - 1)}% ড্যামেজ)</span></div>
                          {own ? <button disabled={c.id === ch.id} onClick={() => upd((n) => { n.char = c.id; })} className={`${btn} bg-white/15`}>{c.id === ch.id ? "বাছাই করা" : "বেছে নিন"}</button> : <button disabled={P.coins < c.cost} onClick={() => upd((n) => { n.coins -= c.cost; n.owned.push(c.id); n.char = c.id; })} className={`${btn} ${gold}`}>🪙 {c.cost}</button>}
                        </div>
                        {own && <button disabled={cl >= MAXLV || P.coins < 200 * cl} onClick={() => upd((n) => { n.coins -= 200 * cl; n.charLvl[c.id] = cl + 1; })} className={`${btn} mt-1.5 w-full bg-emerald-600 text-xs`}>{cl >= MAXLV ? "সর্বোচ্চ লেভেল" : `⬆ লেভেল আপ 🪙 ${200 * cl}`}</button>}
                      </div>
                    );
                  })}
                </div>
              )}
              {tab === "dress" && (
                <div className="space-y-2">
                  {ch.outfits.map((o, i) => {
                    const key = `${ch.id}:${i}`;
                    const own = i === 0 || P.ownedOutfits.includes(key);
                    return (
                      <div key={i} className={`flex items-center justify-between rounded-xl border p-2 ${i === oi ? "border-fuchsia-400" : "border-white/10"}`}>
                        <div className="flex items-center gap-2"><span className="h-6 w-6 rounded-full border border-white/30" style={{ background: `#${o[0].toString(16).padStart(6, "0")}` }} /><b>{o[2]}</b></div>
                        {own ? <button disabled={i === oi} onClick={() => upd((n) => { n.outfit[ch.id] = i; })} className={`${btn} bg-white/15`}>{i === oi ? "পরা আছে" : "পরুন"}</button> : <button disabled={P.coins < 250} onClick={() => upd((n) => { n.coins -= 250; n.ownedOutfits.push(key); n.outfit[ch.id] = i; })} className={`${btn} ${gold}`}>🪙 250</button>}
                      </div>
                    );
                  })}
                </div>
              )}
              {tab === "store" && (
                <div>
                  <div className="mb-2 flex flex-wrap gap-1">
                    {([["av", "অবতার"], ["gs", "গান স্কিন"], ["ch", "প্যারাস্যুট"], ["wl", "ঢাল-দেয়াল"]] as const).map(([k, l]) => (
                      <button key={k} onClick={() => setScat(k)} className={`${btn} !px-2 text-xs ${scat === k ? "bg-cyan-300 text-black" : "bg-white/10"}`}>{l}</button>
                    ))}
                    <button onClick={() => setTab("dress")} className={`${btn} bg-white/10 !px-2 text-xs`}>পোশাক →</button>
                  </div>
                  <div className="space-y-2">
                    {scat === "av" && CHARS.map((c) => {
                      const own = P.owned.includes(c.id);
                      return (
                        <div key={c.id} className="flex items-center justify-between rounded-xl border border-white/10 p-2">
                          <div><b>{c.name}</b> <span className="text-xs text-slate-400">{c.tag}</span></div>
                          {own ? <button disabled={c.id === ch.id} onClick={() => upd((n) => { n.char = c.id; })} className={`${btn} bg-white/15`}>{c.id === ch.id ? "ব্যবহারে" : "ব্যবহার"}</button> : <button disabled={P.coins < c.cost} onClick={() => upd((n) => { n.coins -= c.cost; n.owned.push(c.id); n.char = c.id; })} className={`${btn} ${gold}`}>🪙 {c.cost}</button>}
                        </div>
                      );
                    })}
                    {scat !== "av" && ((scat === "gs" ? GUN_SKINS : scat === "ch" ? CHUTES : WALLS) as Item[]).map((it) => {
                      const k = scat === "gs" ? "gun" : scat === "ch" ? "chute" : "wall";
                      const own = it.price === 0 || P.own.includes(`${k}:${it.id}`);
                      return (
                        <div key={it.id} className={`flex items-center justify-between rounded-xl border p-2 ${P.sel[k] === it.id ? "border-fuchsia-400" : "border-white/10"}`}>
                          <div className="flex items-center gap-2"><span className="h-7 w-7 rounded-full border border-white/30" style={{ background: it.c ? `linear-gradient(135deg,#${it.c.toString(16).padStart(6, "0")},#${(it.c2 ?? it.c).toString(16).padStart(6, "0")})` : "#444" }} /><b>{it.name}</b></div>
                          {own ? <button disabled={P.sel[k] === it.id} onClick={() => upd((n) => { n.sel[k] = it.id; })} className={`${btn} bg-white/15`}>{P.sel[k] === it.id ? "ব্যবহারে" : "ব্যবহার"}</button> : <button disabled={P.coins < it.price} onClick={() => upd((n) => { n.coins -= it.price; n.own.push(`${k}:${it.id}`); n.sel[k] = it.id; })} className={`${btn} ${gold}`}>🪙 {it.price}</button>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {tab === "gun" && (
                <div className="space-y-2">
                  {GUN_CLASSES.map(([c, nm]) => {
                    const l = gunLv(P, c);
                    return (
                      <div key={c} className="flex items-center justify-between rounded-xl border border-white/10 p-2">
                        <div><b>{nm}</b><div className="text-xs text-slate-400">LV {l} · +{5 * (l - 1)}% ড্যামেজ</div><div className="mt-1 flex gap-0.5">{Array.from({ length: MAXLV }, (_, i) => <span key={i} className={`h-1.5 w-5 rounded ${i < l ? "bg-fuchsia-400" : "bg-white/15"}`} />)}</div></div>
                        <button disabled={l >= MAXLV || P.coins < 150 * l} onClick={() => upd((n) => { n.coins -= 150 * l; n.guns[c] = l + 1; })} className={`${btn} ${gold}`}>{l >= MAXLV ? "MAX" : `⬆ 🪙 ${150 * l}`}</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
          </div>
        </div>
      </div>
      {showSet && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-fuchsia-400/40 bg-[#150a2e] p-5 text-white shadow-2xl">
            <h2 className="mb-3 text-xl font-black">⚙ সেটিংস</h2>
            {([["sens", "ঘোরানোর সংবেদনশীলতা", 0.4, 2, 0.05], ["vol", "শব্দ ও ইফেক্ট", 0, 1, 0.05], ["music", "গানের আওয়াজ", 0, 1, 0.05], ["btn", "টাচ বোতামের আকার", 0.8, 1.3, 0.05]] as const).map(([k, l, mn, mx, st]) => (
              <label key={k} className="mb-3 block text-sm">{l}: <b>{S[k].toFixed(2)}</b>
                <input type="range" min={mn} max={mx} step={st} value={S[k]} onChange={(e) => setSet({ [k]: Number(e.target.value) } as Partial<Settings>)} className="mt-1 w-full" />
              </label>
            ))}
            <label className="mb-3 flex items-center justify-between text-sm"><span>বটের কঠিনতা</span>
              <select value={S.difficulty} onChange={(ev) => setSet({ difficulty: ev.target.value as Settings["difficulty"] })} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1.5"><option value="easy">সহজ</option><option value="normal">মাঝারি</option><option value="hard">কঠিন</option></select>
            </label>
            <label className="mb-3 flex items-center justify-between text-sm"><span>থার্ড-পারসন ক্যামেরা (পেছন থেকে দেখা)</span><input type="checkbox" checked={S.tps} onChange={(ev) => setSet({ tps: ev.target.checked })} className="h-5 w-5" /></label>
            <label className="mb-3 flex items-center justify-between text-sm"><span>বাঁহাতি লেআউট (টাচ)</span><input type="checkbox" checked={S.lefty} onChange={(e) => setSet({ lefty: e.target.checked })} className="h-5 w-5" /></label>
            <p className="mb-3 text-xs text-slate-400">গ্রাফিক্স আর "অটো" থাকলে ফোনে লো, কম্পিউটারে হাই নেওয়া হয়। এটা লবির মাঝের বক্সে বদলানো যায়।</p>
            <button onClick={() => setShowSet(false)} className={`${btn} ${gold} w-full py-2.5`}>ঠিক আছে</button>
          </div>
        </div>
      )}
      {showTut && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-black/75 p-4">
          <div className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-fuchsia-400/40 bg-[#150a2e] p-5 text-white shadow-2xl">
            <h2 className="mb-3 text-xl font-black">কীভাবে খেলবেন</h2>
            <ol className="space-y-2.5 text-sm">
              <li>✈ <b>ঝাঁপ দিন:</b> প্লেন থেকে {touch ? "⤒ বোতাম" : "F বা Space"} চেপে ঝাঁপ দিন, বাড়ির কাছে নামুন।</li>
              <li>📦 <b>লুট করুন:</b> বাড়ি ও বাক্স থেকে {touch ? "E বোতামে" : "E চেপে"} অস্ত্র, হেলমেট, ভেস্ট আর মেডকিট তুলুন।</li>
              <li>🔫 <b>লড়ুন:</b> {touch ? "🔥 দিয়ে গুলি, 🎯 দিয়ে এইম করুন।" : "বাম ক্লিকে গুলি, ডান ক্লিকে এইম করুন।"} মাথায় গুলি লাগলে ড্যামেজ বেশি।</li>
              <li>🌀 <b>জোন:</b> সাদা বৃত্তের ভেতরে থাকুন। বাইরে থাকলে HP কমে।</li>
              <li>🚗 <b>গাড়ি:</b> গাড়ির কাছে {touch ? "E বোতাম" : "E"} চাপুন। জোরে ধাক্কা দিলে শত্রুর ক্ষতি হয়, দেয়ালে লাগলে আপনারও।</li>
              <li>🏆 <b>জিতুন:</b> সবার শেষে বেঁচে থাকলে চ্যাম্পিয়ন। কয়েন দিয়ে অস্ত্র ও চরিত্র আপগ্রেড করুন।</li>
            </ol>
            <button onClick={() => { try { localStorage.setItem("md_tut", "1"); } catch { /* ignore */ } setShowTut(false); start(); }} className={`${btn} ${gold} mt-4 w-full py-3 text-base`}>বুঝেছি, শুরু করি</button>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-1.5 border-t border-fuchsia-400/30 bg-[#150a2e]/95 p-2 backdrop-blur lg:hidden" style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}>
        {([["daily", "📅", "সাইন-ইন"], ["play", "🏠", "হোম"], ["shop", "🛒", "আপগ্রেড"]] as const).map(([k, ic, l]) => (
          <button key={k} onClick={() => setMtab(k)} className={`flex flex-1 flex-col items-center rounded-lg py-1 text-[11px] font-bold ${mtab === k ? "bg-white/15 text-cyan-300" : "text-slate-300"}`}><span className="text-lg leading-none">{ic}</span>{l}</button>
        ))}
        <button onClick={start} className={`${btn} ${gold} flex-[1.4] py-3 text-base`}>✈ খেলুন</button>
      </nav>
    </main>
  );
}
