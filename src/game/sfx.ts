let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let master: GainNode | null = null;
let volume = 0.55;
export function setVolume(v: number) { volume = v; if (master) master.gain.value = v; }

function ac() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ac();
}

let panV = 0;
/** stereo pan (-1 left .. 1 right) applied to the next sounds */
export function setPan(p: number) { panV = p; }
function outTo(g: GainNode, c: AudioContext) {
  if (panV !== 0 && c.createStereoPanner) { const sp = c.createStereoPanner(); sp.pan.value = panV; g.connect(sp).connect(master!); } else g.connect(master!);
}

function noise(dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = "lowpass", delay = 0) {
  const c = ac();
  if (!c || !master || !noiseBuf) return;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  const t = c.currentTime + delay;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f).connect(g);
  outTo(g, c);
  s.start(t, Math.random() * 0.5, dur + 0.05);
}

function tone(freq: number, dur: number, vol: number, type: OscillatorType = "sine", slideTo?: number, delay = 0) {
  const c = ac();
  if (!c || !master) return;
  const o = c.createOscillator();
  o.type = type;
  const t = c.currentTime + delay;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g);
  outTo(g, c);
  o.start(t);
  o.stop(t + dur + 0.05);
}

let eng: { o: OscillatorNode; o2: OscillatorNode; g: GainNode } | null = null;
/** car engine hum: pass the speed while driving, null to stop */
export function engineSound(speed: number | null) {
  if (speed === null) {
    if (eng && ctx) { const e = eng; eng = null; e.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); setTimeout(() => { e.o.stop(); e.o2.stop(); }, 400); }
    return;
  }
  const c = ac();
  if (!c || !master) return;
  if (!eng) {
    const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = "sawtooth"; o2.type = "square";
    f.type = "lowpass"; f.frequency.value = 520;
    g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g).connect(master);
    o.start(); o2.start();
    eng = { o, o2, g };
  }
  const fr = 48 + speed * 5.2;
  eng.o.frequency.setTargetAtTime(fr, c.currentTime, 0.08);
  eng.o2.frequency.setTargetAtTime(fr * 0.5, c.currentTime, 0.08);
  eng.g.gain.setTargetAtTime(0.07 + Math.min(1, speed / 30) * 0.07, c.currentTime, 0.1);
}

export const sfx = {
  shot(cls: string, vol = 1, silent = false) {
    if (silent) {
      noise(0.12, 2500, 1, 0.25 * vol, "highpass");
      tone(300, 0.1, 0.12 * vol, "triangle", 120);
      return;
    }
    switch (cls) {
      case "shotgun":
        noise(0.35, 1400, 0.7, 1.0 * vol);
        tone(90, 0.25, 0.7 * vol, "sine", 40);
        break;
      case "sniper":
        noise(0.55, 1800, 0.6, 1.0 * vol);
        tone(70, 0.45, 0.9 * vol, "sine", 30);
        break;
      case "pistol":
      case "revolver":
        noise(0.14, 3000, 0.8, 0.7 * vol);
        tone(160, 0.12, 0.45 * vol, "sine", 60);
        break;
      default:
        noise(0.2, 2600, 0.8, 0.8 * vol);
        tone(120, 0.16, 0.5 * vol, "sine", 50);
    }
  },
  melee(vol = 1) {
    noise(0.1, 600, 1, 0.5 * vol);
  },
  step(water = false, vol = 1) {
    noise(0.07, water ? 900 : 500, 1, (water ? 0.12 : 0.09) * vol, "lowpass");
  },
  hit(head = false) {
    tone(head ? 1500 : 900, 0.07, 0.25, "square");
    if (head) tone(2000, 0.09, 0.2, "square", undefined, 0.05);
  },
  hurt() {
    tone(160, 0.2, 0.4, "sawtooth", 80);
    noise(0.15, 400, 1, 0.3);
  },
  reload(t = 1.5) {
    noise(0.05, 3500, 2, 0.25, "bandpass");
    noise(0.06, 2800, 2, 0.3, "bandpass", Math.max(0.3, t * 0.55));
    noise(0.05, 3200, 2, 0.28, "bandpass", Math.max(0.5, t - 0.1));
  },
  empty() {
    noise(0.04, 3000, 2, 0.25, "bandpass");
  },
  pickup() {
    tone(660, 0.08, 0.25, "triangle");
    tone(990, 0.1, 0.25, "triangle", undefined, 0.07);
  },
  door() {
    tone(110, 0.35, 0.18, "sawtooth", 160);
    noise(0.3, 500, 1, 0.12);
  },
  crate() {
    noise(0.25, 900, 1, 0.35);
    tone(220, 0.2, 0.2, "square", 140);
  },
  zoom() {
    noise(0.05, 4000, 2, 0.12, "bandpass");
  },
  siren() {
    tone(500, 0.5, 0.18, "sine", 900);
    tone(500, 0.5, 0.18, "sine", 900, 0.6);
  },
  plane(vol = 0.3) {
    noise(1.0, 220, 1, vol, "lowpass");
  },
  chute() {
    noise(0.4, 700, 1, 0.4, "lowpass");
  },
  heal() {
    tone(520, 0.2, 0.25, "sine", 780);
  },
  zone() {
    tone(220, 0.6, 0.2, "sawtooth", 180);
  },
  boom(vol = 0.5) {
    noise(0.5, 300, 1, vol);
    tone(60, 0.4, vol, "sine", 30);
  },
  windup() {
    tone(300, 0.3, 0.15, "square", 600);
  },
};
