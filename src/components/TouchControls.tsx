"use client";

import { useRef, useState } from "react";
import type { Game } from "@/game/engine";

const HELD = ["KeyW", "KeyS", "KeyA", "KeyD", "ShiftLeft"];

export default function TouchControls({ game, meds = 0, prompt = true, lefty = false, btn = 1 }: { game: () => Game | null; meds?: number; prompt?: boolean; lefty?: boolean; btn?: number }) {
  const [crouch, setCrouch] = useState(false);
  const knob = useRef<HTMLDivElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  const keys = useRef<Record<string, boolean>>({});
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  const [ads, setAds] = useState(false);
  const m = (s: string) => (lefty ? s.replace(/\bright-/g, "__R").replace(/\bleft-/g, "right-").replace(/__R/g, "left-") : s);

  const set = (code: string, on: boolean) => {
    if (!!keys.current[code] === on) return;
    keys.current[code] = on;
    game()?.touchKey(code, on);
  };
  const tap = (code: string) => {
    game()?.touchKey(code, true);
    setTimeout(() => game()?.touchKey(code, false), 90);
  };
  const joy = (e: React.PointerEvent) => {
    const r = stick.current!.getBoundingClientRect();
    const R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const m = Math.hypot(dx, dy);
    if (m > R) { dx = (dx / m) * R; dy = (dy / m) * R; }
    knob.current!.style.transform = `translate(${dx}px,${dy}px)`;
    const nx = dx / R, ny = dy / R;
    set("KeyW", ny < -0.3); set("KeyS", ny > 0.3); set("KeyA", nx < -0.3); set("KeyD", nx > 0.3);
    set("ShiftLeft", Math.hypot(nx, ny) > 0.92);
  };
  const joyEnd = () => { knob.current!.style.transform = ""; HELD.forEach((k) => set(k, false)); };

  const hold = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); set(code, true); },
    onPointerUp: () => set(code, false),
    onPointerCancel: () => set(code, false),
  });
  const Btn = ({ label, cls, ...h }: { label: string; cls: string } & React.HTMLAttributes<HTMLDivElement>) => (
    <div {...h} style={{ zoom: btn }} className={`absolute grid touch-none select-none place-items-center rounded-full border-2 border-white/50 bg-black/35 font-black text-white backdrop-blur-sm active:bg-fuchsia-500/60 ${m(cls)}`}>{label}</div>
  );

  return (
    <div className="absolute inset-0 z-10 touch-none select-none" onContextMenu={(e) => e.preventDefault()}>
      {/* look area */}
      <div
        className={m("absolute inset-y-0 right-0 w-[62%] touch-none")}
        onPointerDown={(e) => { if (!look.current) { e.currentTarget.setPointerCapture(e.pointerId); look.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; } }}
        onPointerMove={(e) => { const l = look.current; if (l && l.id === e.pointerId) { game()?.touchLook((e.clientX - l.x) * 1.7, (e.clientY - l.y) * 1.7); l.x = e.clientX; l.y = e.clientY; } }}
        onPointerUp={(e) => { if (look.current?.id === e.pointerId) look.current = null; }}
        onPointerCancel={() => { look.current = null; }}
      />
      {/* joystick */}
      <div ref={stick} style={{ zoom: btn }} className={m("absolute bottom-6 left-6 h-32 w-32 touch-none rounded-full border-2 border-white/40 bg-black/25")} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); joy(e); }} onPointerMove={(e) => { if (e.buttons || e.pressure > 0) joy(e); }} onPointerUp={joyEnd} onPointerCancel={joyEnd}>
        <div ref={knob} className="absolute left-1/2 top-1/2 -ml-7 -mt-7 h-14 w-14 rounded-full bg-white/50" />
      </div>
      {/* buttons */}
      <Btn label="🔥" cls="bottom-8 right-6 h-24 w-24 text-3xl !border-fuchsia-400 !bg-fuchsia-500/40" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); game()?.touchFire(true); }} onPointerUp={() => game()?.touchFire(false)} onPointerCancel={() => game()?.touchFire(false)} />
      <Btn label="⤒" cls="bottom-36 right-8 h-16 w-16 text-2xl" {...hold("Space")} />
      <Btn label="🎯" cls={`bottom-10 right-32 h-14 w-14 text-xl ${ads ? "!bg-cyan-400/60" : ""}`} onPointerDown={() => { const n = !ads; setAds(n); game()?.touchAds(n); }} />
      <Btn label="R" cls="bottom-28 right-32 h-12 w-12 text-sm" onPointerDown={() => tap("KeyR")} />
      {prompt && <Btn label="E" cls="bottom-44 right-28 h-14 w-14 text-base !border-amber-300 !bg-amber-500/40" onPointerDown={() => tap("KeyE")} />}
      <Btn label={`🩹 ${meds}`} cls="bottom-6 right-48 h-16 w-16 text-base !border-emerald-400 !bg-emerald-600/50" onPointerDown={() => tap("KeyH")} />
      <Btn label={crouch ? "🧍" : "🧎"} cls={`bottom-44 right-48 h-12 w-12 text-lg ${crouch ? "!bg-cyan-400/60" : ""}`} onPointerDown={() => { tap("KeyC"); setTimeout(() => setCrouch(!!game()?.crouch), 150); }} />
      <Btn label="🔫" cls="bottom-24 right-48 h-12 w-12 text-lg" onPointerDown={() => game()?.cycleWeapon(1)} />
      <Btn label="🧱" cls="bottom-6 right-[17.5rem] h-14 w-14 text-xl" onPointerDown={() => tap("KeyG")} />
      <Btn label="👁" cls="right-52 top-3 h-11 w-11 text-lg" onPointerDown={() => tap("KeyV")} />
      <Btn label="🗺" cls="right-36 top-3 h-11 w-11 text-lg" onPointerDown={() => tap("KeyM")} />
      <div className="absolute inset-0 hidden place-items-center bg-black/80 p-8 text-center text-xl font-bold text-white portrait:grid">📱 ফোনটা আড়াআড়ি (landscape) করে ধরুন</div>
    </div>
  );
}
