"use client";

import type { Skins } from "@/game/store";
import TouchControls from "./TouchControls";
import { useEffect, useRef, useState } from "react";
import type { EndResult, Game, HudState } from "@/game/engine";

const LVL_COLORS = ["#777", "#4b83c3", "#9b6cf6", "#f5a524"];

function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const DIRS = ["উ", "উ-পূ", "পূ", "দ-পূ", "দ", "দ-প", "প", "উ-প"];

export default function GameView({ mapId, quality, name, onEnd, gunBonus, defense, skins, sens, lefty, btn, tps, difficulty }: { mapId: string; quality: "high" | "low"; name: string; onEnd: (r: EndResult) => void; gunBonus?: Record<string, number>; defense?: number; skins?: Skins; sens?: number; lefty?: boolean; btn?: number; tps?: boolean; difficulty?: "easy" | "normal" | "hard" }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const bigRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  useEffect(() => { setIsTouch(window.matchMedia("(pointer: coarse)").matches || new URLSearchParams(location.search).has("touch")); }, []);
  useEffect(() => { if (isTouch && hud) gameRef.current?.enableTouch(); }, [isTouch, !!hud]);
  const [locked, setLocked] = useState(false);
  const [err, setErr] = useState("");
  const endRef = useRef(onEnd);
  endRef.current = onEnd;

  useEffect(() => {
    let disposed = false;
    let g: Game | null = null;
    (async () => {
      try {
        await import("@/game/realchar").then((m) => m.preload("Soldier"));
        const { Game } = await import("@/game/engine");
        if (disposed || !canvasRef.current || !miniRef.current || !bigRef.current) return;
        g = new Game({
          canvas: canvasRef.current,
          mini: miniRef.current,
          big: bigRef.current,
          mapId,
          quality,
          name,
          gunBonus,
          defense,
          skins,
          sens,
          tps,
          difficulty,
          onState: (s) => setHud(s),
          onEnd: (r) => endRef.current(r),
          onLock: (l) => setLocked(l),
        });
        gameRef.current = g;
      } catch (e) {
        setErr(e instanceof Error ? e.message : "গেম চালু করা যায়নি");
      }
    })();
    return () => {
      disposed = true;
      g?.dispose();
      gameRef.current = null;
    };
  }, [mapId, quality, name]);

  const start = () => {
    import("@/game/sfx").then((m) => m.unlockAudio());
    gameRef.current?.requestLock();
  };

  const h = hud;
  const ended = h && (h.phase === "dead" || h.phase === "won");
  const showCross = h && h.phase === "ground" && !h.scoped && !h.reticle;

  return (
    <div className="fixed inset-0 overflow-hidden bg-black select-none">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* minimap: always mounted so the engine can get its canvas before the first HUD state */}
      <div className={`pointer-events-none absolute ${isTouch ? "right-2 top-2 origin-top-right scale-[0.55]" : "bottom-3 left-3"} ${h && !ended ? "" : "hidden"}`}>
        <canvas ref={miniRef} width={400} height={400} className="h-[190px] w-[190px] rounded-full border-2 border-white/70 shadow-lg" />
      </div>

      {err && <div className="absolute inset-0 grid place-items-center bg-black/80 p-8 text-center text-red-300">{err}</div>}

      {/* damage vignette */}
      {h && h.hurt > 0 && <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 160px 40px rgba(220,20,20,${Math.min(0.7, h.hurt * 1.4)})` }} />}
      {h && h.hp < 30 && h.hp > 0 && <div className="pointer-events-none absolute inset-0" style={{ boxShadow: "inset 0 0 120px 20px rgba(160,0,0,0.45)" }} />}
      {h && h.tags.map((t, i) => (
        <div key={`t${i}`} className="pointer-events-none absolute -translate-x-1/2 -translate-y-full text-center" style={{ left: `${t.x}%`, top: `${t.y}%` }}>
          <div className="rounded bg-black/55 px-1.5 text-[11px] font-bold text-white">{t.name} <span className="text-amber-300">{t.hp}</span></div>
          <div className="mx-auto mt-0.5 h-1 w-14 overflow-hidden rounded bg-black/60"><div className="h-full bg-red-500" style={{ width: `${Math.min(100, t.hp)}%` }} /></div>
        </div>
      ))}
      {h && h.dmgn.map((n, i) => (
        <div key={`d${i}`} className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-black ${n.head ? "text-3xl text-red-500" : "text-2xl text-amber-300"}`} style={{ left: `${n.x}%`, top: `${n.y}%`, opacity: Math.max(0, n.f), textShadow: "0 0 4px #000, 0 0 8px #000" }}>{n.v}</div>
      ))}
      {h && h.threats.map((t, i) => (
        <div key={i} className="pointer-events-none absolute left-1/2 top-1/2" style={{ transform: `translate(-50%,-50%) rotate(${t.a}rad) translateY(-${t.hit ? 150 : 130}px)`, opacity: Math.max(0, t.f) }}>
          <div className={t.hit ? "h-0 w-0 border-x-[16px] border-b-[30px] border-x-transparent border-b-red-500" : "h-0 w-0 border-x-[10px] border-b-[20px] border-x-transparent border-b-amber-400"} />
        </div>
      ))}
      {h && h.zoneOutside && <div className="pointer-events-none absolute inset-0" style={{ boxShadow: "inset 0 0 200px 30px rgba(255,60,30,0.28)" }} />}
      {h && h.swim && <div className="pointer-events-none absolute inset-0 bg-cyan-700/25" />}

      {/* damage direction */}
      {h && h.dmgAng !== null && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0" style={{ transform: `rotate(${h.dmgAng}rad)` }}>
          <div className="absolute -left-16 -top-40 h-8 w-32 rounded-t-full bg-gradient-to-b from-red-600/90 to-transparent" />
        </div>
      )}

      {/* scope overlay */}
      {h && h.scoped && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0" style={{ background: "radial-gradient(circle at center, transparent 0, transparent 31vmin, rgba(0,0,0,0.97) 32vmin)" }} />
          <div className="absolute left-1/2 top-1/2 h-[64vmin] w-[64vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-black" />
          <div className="absolute left-1/2 top-[calc(50%-32vmin)] h-[64vmin] w-px -translate-x-1/2 bg-black/90" />
          <div className="absolute left-[calc(50%-32vmin)] top-1/2 h-px w-[64vmin] -translate-y-1/2 bg-black/90" />
          <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
          {[8, 14, 20].map((o) => (
            <div key={o} className="absolute left-1/2 top-1/2 h-px w-4 -translate-x-1/2 bg-black/80" style={{ marginTop: `${o}vmin` }} />
          ))}
          <div className="absolute left-1/2 top-[calc(50%+25vmin)] -translate-x-1/2 rounded bg-black/70 px-3 py-0.5 text-sm font-bold text-amber-300">{h.zoom}x</div>
        </div>
      )}

      {h && h.reticle && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0" style={{ background: "radial-gradient(circle at center, transparent 0, transparent 30vmin, rgba(0,0,0,0.55) 46vmin)" }} />
          <div className="absolute left-1/2 top-1/2 h-[44vmin] w-[44vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/55" />
          <div className="absolute left-1/2 top-[calc(50%-22vmin)] h-[44vmin] w-px -translate-x-1/2 bg-white/35" />
          <div className="absolute left-[calc(50%-22vmin)] top-1/2 h-px w-[44vmin] -translate-y-1/2 bg-white/35" />
          <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500 shadow-[0_0_6px_red]" />
          <div className="absolute left-1/2 top-[calc(50%+24vmin)] -translate-x-1/2 rounded bg-black/60 px-2 py-0.5 text-xs font-bold text-amber-300">{h.zoom}x</div>
        </div>
      )}

      {/* crosshair */}
      {showCross && (
        <div className="pointer-events-none absolute left-1/2 top-1/2">
          {h.ads ? (
            <div className="h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500/90 shadow-[0_0_4px_red]" />
          ) : (
            <>
              <div className="absolute -left-4 top-0 h-px w-2.5 bg-white/90" />
              <div className="absolute left-1.5 top-0 h-px w-2.5 bg-white/90" />
              <div className="absolute -top-4 left-0 h-2.5 w-px bg-white/90" />
              <div className="absolute left-0 top-1.5 h-2.5 w-px bg-white/90" />
            </>
          )}
        </div>
      )}
      {h && h.hit > 0 && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rotate-45" style={{ opacity: Math.min(1, h.hit * 4) }}>
          <div className={`absolute left-0 top-1/2 h-0.5 w-full ${h.hitHead ? "bg-red-500" : "bg-white"}`} />
          <div className={`absolute left-1/2 top-0 h-full w-0.5 ${h.hitHead ? "bg-red-500" : "bg-white"}`} />
        </div>
      )}

      {h && !ended && (
        <>
          {/* compass */}
          <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/45 px-4 py-1 text-xs font-semibold text-white">
            {DIRS[Math.round(h.heading / 45) % 8]} · {Math.round(h.heading)}°
          </div>
          {/* top-left status */}
          <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1 text-sm font-semibold text-white">
            <div className="flex gap-2">
              <span className="rounded bg-black/55 px-2 py-1">👥 {h.alive} জীবিত</span>
              <span className="rounded bg-black/55 px-2 py-1">☠ {h.kills}</span>
              <span className="rounded bg-black/55 px-2 py-1">⏱ {fmt(h.time)}</span>
            </div>
            <div className={`rounded px-2 py-1 ${h.zoneOutside ? "bg-red-700/80" : "bg-black/55"}`}>
              🌀 {h.zoneLabel} · {h.zoneTimer}s {h.zoneOutside && "— জোনের বাইরে!"}
            </div>
            {h.airdrop && <div className="rounded bg-orange-600/85 px-2 py-1">{h.airdrop}</div>}
            {(h.phase === "fall" || h.phase === "chute") && <div className="rounded bg-sky-700/80 px-2 py-1">উচ্চতা {h.altitude} মি {h.phase === "fall" ? "• Space = প্যারাস্যুট" : ""}</div>}
          </div>
          {/* kill feed */}
          <div className={`pointer-events-none absolute right-3 top-3 flex w-72 flex-col items-end gap-1 text-xs text-white ${isTouch ? "top-28 scale-90 origin-top-right" : ""}`}>
            {h.feed.map((f, i) => (
              <div key={i} className="rounded bg-black/55 px-2 py-1">{f}</div>
            ))}
          </div>
          {/* toasts */}
          <div className="pointer-events-none absolute left-1/2 top-16 flex -translate-x-1/2 flex-col items-center gap-1">
            {h.toasts.map((t, i) => (
              <div key={i} className="rounded-lg bg-black/65 px-4 py-1.5 text-sm font-semibold text-amber-200 shadow">{t}</div>
            ))}
          </div>
          {/* prompt */}
          {h.prompt && (
            <div className="pointer-events-none absolute left-1/2 top-[62%] -translate-x-1/2 rounded-lg border border-white/30 bg-black/65 px-4 py-2 text-base font-bold text-white">{h.prompt}</div>
          )}
          {(h.reload > 0 || h.heal > 0) && (
            <div className="pointer-events-none absolute left-1/2 top-[56%] w-44 -translate-x-1/2">
              <div className="mb-1 text-center text-xs font-semibold text-white">{h.heal > 0 ? "মেডকিট ব্যবহার হচ্ছে" : "রিলোড হচ্ছে"}</div>
              <div className="h-1.5 overflow-hidden rounded bg-white/25">
                <div className="h-full bg-amber-400" style={{ width: `${(h.heal > 0 ? h.heal : h.reload) * 100}%` }} />
              </div>
            </div>
          )}
          {/* health + armor */}
          <div className="pointer-events-none absolute bottom-3 left-[230px] flex w-72 flex-col gap-2">
            <div className="flex gap-2">
              {(["helmet", "vest"] as const).map((k) => {
                const a = h[k];
                return (
                  <div key={k} className="flex flex-1 items-center gap-2 rounded bg-black/60 px-2 py-1 text-xs text-white" style={{ borderLeft: `4px solid ${LVL_COLORS[a.lvl]}` }}>
                    <span className="text-lg">{k === "helmet" ? "⛑" : "🦺"}</span>
                    <div className="flex-1">
                      <div className="font-bold">{a.lvl ? `${k === "helmet" ? "হেলমেট" : "ভেস্ট"} Lv${a.lvl}` : k === "helmet" ? "হেলমেট নেই" : "ভেস্ট নেই"}</div>
                      <div className="mt-0.5 h-1 rounded bg-white/20">
                        <div className="h-full rounded" style={{ width: `${Math.min(100, (a.dur / (k === "helmet" ? [1, 60, 100, 150][a.lvl] : [1, 100, 150, 200][a.lvl])) * 100)}%`, background: LVL_COLORS[a.lvl] }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="rounded bg-black/60 p-2">
              <div className="mb-1 flex justify-between text-xs font-bold text-white">
                <span>❤ {h.hp}</span>
                <span>🩹 মেডকিট ×{h.meds} (H)</span>
              </div>
              <div className="h-3 overflow-hidden rounded bg-white/20">
                <div className="h-full transition-all" style={{ width: `${h.hp}%`, background: h.hp > 50 ? "#4ade80" : h.hp > 25 ? "#facc15" : "#ef4444" }} />
              </div>
            </div>
          </div>
          {/* weapons */}
          {h.phase !== "plane" && (
            <div className={`pointer-events-none absolute bottom-3 right-3 flex w-80 flex-col items-end gap-2 ${isTouch ? "hidden" : ""}`}>
              {h.scopes.length > 1 && (
                <div className="flex items-center gap-1 rounded bg-black/60 px-2 py-1 text-xs text-white">
                  <span className="mr-1 text-amber-300">🔭 জুম (Z / স্ক্রল):</span>
                  {h.scopes.map((s, i) => (
                    <span key={s} className={`rounded px-1.5 py-0.5 font-bold ${i === h.zoomIdx ? "bg-amber-400 text-black" : "bg-white/15"}`}>
                      {s}x
                    </span>
                  ))}
                </div>
              )}
              <div className="rounded bg-black/60 px-3 py-2 text-right text-white">
                <div className="text-xs text-white/70">{h.weaponKind}</div>
                <div className="text-lg font-bold">{h.weaponName}</div>
                {!h.isFist && (
                  <div className="text-2xl font-black tabular-nums">
                    {h.mag} <span className="text-base font-semibold text-white/60">/ {h.reserve}</span> <span className="text-xs font-normal text-white/60">{h.ammoLabel}</span>
                  </div>
                )}
              </div>
              <div className="flex gap-1">
                {h.slots.map((s, i) => (
                  <div key={i} className={`flex h-12 w-14 flex-col items-center justify-center rounded border text-[10px] leading-tight text-white ${i === h.cur ? "border-amber-300 bg-amber-400/25" : "border-white/20 bg-black/50"}`}>
                    <span className="text-white/60">{i + 1}</span>
                    <span className="px-0.5 text-center font-semibold">{s ? s.name : "—"}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* big map */}
      <div className={`absolute inset-0 items-center justify-center bg-black/70 ${h?.mapOpen ? "flex" : "hidden"}`}>
        <div className="relative">
          <canvas ref={bigRef} width={900} height={900} className="h-[88vmin] w-[88vmin] rounded border-2 border-white/60" />
          <div className="absolute -bottom-7 left-0 text-xs text-white/80">M = বন্ধ করুন · সাদা বৃত্ত = পরবর্তী নিরাপদ জোন · 🟧 = এয়ারড্রপ</div>
        </div>
      </div>

      {isTouch && h && !ended && <TouchControls game={() => gameRef.current} meds={h.meds} prompt={!!h.prompt} lefty={lefty} btn={btn} />}

      {/* pause overlay */}
      {!locked && !ended && !err && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/65 p-6">
          <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-slate-900/95 p-6 text-white shadow-2xl">
            <h2 className="mb-1 text-2xl font-black">{h ? "বিরতি" : "লোড হচ্ছে..."}</h2>
            <p className="mb-4 text-sm text-slate-300">ক্লিক করে মাউস লক করুন এবং খেলা চালিয়ে যান।</p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-slate-200 sm:grid-cols-3">
              <span><b>W A S D</b> — চলা</span>
              <span><b>Shift</b> — দৌড় / ডাইভ</span>
              <span><b>Space</b> — লাফ / প্যারাস্যুট</span>
              <span><b>মাউস</b> — ঘোরা</span>
              <span><b>বাম ক্লিক</b> — গুলি</span>
              <span><b>ডান ক্লিক</b> — এইম / স্কোপ</span>
              <span><b>Z / X / স্ক্রল (এইমে)</b> — জুম বদল</span>
              <span><b>E</b> — তোলা / দরজা / বক্স</span>
              <span><b>R</b> — রিলোড</span>
              <span><b>H</b> — মেডকিট</span>
              <span><b>1–5 / স্ক্রল</b> — অস্ত্র বদল</span>
              <span><b>F</b> — প্লেন থেকে ঝাঁপ</span>
              <span><b>M</b> — বড় ম্যাপ</span>
            </div>
            <button onClick={start} disabled={!h} className="mt-5 w-full rounded-xl bg-amber-400 py-3 text-lg font-black text-black transition hover:bg-amber-300 disabled:opacity-50">
              ▶ খেলুন
            </button>
          </div>
        </div>
      )}

      {ended && h && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/40">
          <div className="text-center text-4xl font-black text-white drop-shadow-lg">{h.phase === "won" ? "🏆 চ্যাম্পিয়ন!" : "☠ আপনি শেষ"}</div>
        </div>
      )}
      {h && !h.mapOpen && <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] text-white/40">{h.fps} FPS</div>}
    </div>
  );
}
