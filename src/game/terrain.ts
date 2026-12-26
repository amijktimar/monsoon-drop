import type { MapDef } from "./data";

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number, seed: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function vnoise(x: number, y: number, seed: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number, seed: number, oct: number) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f, seed + i * 17);
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return s / n;
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Feats {
  hills: { x: number; z: number; r: number; h: number }[];
  ponds: { x: number; z: number; r: number }[];
  lake?: { x: number; z: number; r: number };
  canal?: { ax: "x" | "z"; c: number; a: number; b: number; w: number };
}

export class Terrain {
  feats: Feats = { hills: [], ponds: [] };
  readonly size: number;
  readonly N = 200;
  readonly cell: number;
  readonly data: Float32Array;
  readonly pave: Float32Array;
  readonly water = 0;

  constructor(public map: MapDef, size = 800) {
    this.size = size;
    this.cell = size / this.N;
    const n1 = this.N + 1;
    this.data = new Float32Array(n1 * n1);
    this.pave = new Float32Array(n1 * n1);
    this.feats = this.makeFeats();
    for (let iz = 0; iz < n1; iz++) {
      for (let ix = 0; ix < n1; ix++) {
        const x = ix * this.cell - size / 2;
        const z = iz * this.cell - size / 2;
        this.data[iz * n1 + ix] = this.base(x, z);
      }
    }
  }

  private makeFeats(): Feats {
    const rng = mulberry(this.map.seed * 7 + 3);
    const L = this.size / 2 - 120;
    const f: Feats = { hills: [], ponds: [] };
    if (this.map.carve !== "river" && this.map.carve !== "dunes") f.canal = { ax: rng() < 0.5 ? "x" : "z", c: (rng() * 2 - 1) * L * 0.45, a: -L * 0.7, b: L * 0.7, w: 11 };
    const nearCanal = (x: number, z: number, pad: number) => !!f.canal && Math.abs((f.canal.ax === "x" ? z : x) - f.canal.c) < pad;
    for (let n = 0, t = 0; n < 5 && t < 200; t++) {
      const x = (rng() * 2 - 1) * L, z = (rng() * 2 - 1) * L, r = 40 + rng() * 30;
      if (Math.hypot(x, z) < 110 || this.baseRaw(x, z) < 3 || nearCanal(x, z, r + 40)) continue;
      f.hills.push({ x, z, r, h: 14 + rng() * 12 });
      n++;
    }
    const clear = (x: number, z: number, r: number) => !f.hills.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + r + 20) && !nearCanal(x, z, r + 30);
    for (let n = 0, t = 0; n < 6 && t < 300; t++) {
      const x = (rng() * 2 - 1) * L, z = (rng() * 2 - 1) * L;
      const big = n === 0;
      const r = big ? 30 : 11 + rng() * 9;
      if (Math.hypot(x, z) < 90 || this.baseRaw(x, z) < 4.5 || this.baseRaw(x + r * 1.4, z) < 3 || !clear(x, z, r) || f.ponds.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 30)) continue;
      f.ponds.push({ x, z, r });
      if (big) f.lake = { x, z, r };
      n++;
    }
    return f;
  }

  private base(x: number, z: number) {
    let h = this.baseRaw(x, z);
    const f = this.feats;
    for (const k of f.hills) h += k.h * Math.exp(-((x - k.x) ** 2 + (z - k.z) ** 2) / (k.r * k.r));
    for (const p of f.ponds) {
      const s = 1 - smooth(p.r * 0.4, p.r * 1.7, Math.hypot(x - p.x, z - p.z));
      h = h * (1 - s) + -1.7 * s;
    }
    const c = f.canal;
    if (c) {
      const along = c.ax === "x" ? x : z;
      const e = smooth(c.a, c.a + 30, along) * (1 - smooth(c.b - 30, c.b, along));
      const s = (1 - smooth(c.w * 0.5, c.w * 1.8, Math.abs((c.ax === "x" ? z : x) - c.c))) * e;
      h = h * (1 - s) + -2.2 * s;
    }
    return h;
  }

  private baseRaw(x: number, z: number) {
    const m = this.map;
    let h = m.base + (fbm(x * m.scale, z * m.scale, m.seed, 4) - 0.5) * 2 * m.amp;
    if (m.carve === "river") {
      const cz = 70 * Math.sin(x * 0.008 + m.seed) - 30;
      const d = Math.abs(z - cz);
      h -= 11 * (1 - smooth(9, 36, d));
    } else if (m.carve === "dunes") {
      const w = fbm(x * 0.01, z * 0.01, m.seed + 9, 2) * 6;
      h += 3.4 * Math.abs(Math.sin((x * 0.9 + z * 0.45) * 0.045 + w)) + 1.6 * Math.abs(Math.sin((x * -0.4 + z * 0.8) * 0.07 + w * 0.7));
    } else if (m.carve === "lake") {
      const d = Math.hypot(x + 120, z - 140);
      h -= 42 * (1 - smooth(35, 100, d));
    } else {
      h -= 20 * smooth(110, 270, x);
      h += (fbm(x * 0.03, z * 0.03, m.seed + 5, 2) - 0.5) * 1.6;
    }
    const e = Math.max(Math.abs(x), Math.abs(z));
    h -= 26 * smooth(this.size / 2 - 80, this.size / 2 - 12, e);
    return h;
  }

  height(x: number, z: number) {
    const n1 = this.N + 1;
    let gx = (x + this.size / 2) / this.cell;
    let gz = (z + this.size / 2) / this.cell;
    gx = Math.max(0, Math.min(this.N - 0.001, gx));
    gz = Math.max(0, Math.min(this.N - 0.001, gz));
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const i = iz * n1 + ix;
    const a = this.data[i];
    const b = this.data[i + 1];
    const c = this.data[i + n1];
    const d = this.data[i + n1 + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }

  paveAt(x: number, z: number) {
    const n1 = this.N + 1;
    const ix = Math.max(0, Math.min(this.N, Math.round((x + this.size / 2) / this.cell)));
    const iz = Math.max(0, Math.min(this.N, Math.round((z + this.size / 2) / this.cell)));
    return this.pave[iz * n1 + ix];
  }

  /** flatten a circular pad; returns pad height */
  flatten(x: number, z: number, r: number) {
    const h = this.height(x, z);
    const n1 = this.N + 1;
    const rr = r + 9;
    const ix0 = Math.max(0, Math.floor((x - rr + this.size / 2) / this.cell));
    const ix1 = Math.min(this.N, Math.ceil((x + rr + this.size / 2) / this.cell));
    const iz0 = Math.max(0, Math.floor((z - rr + this.size / 2) / this.cell));
    const iz1 = Math.min(this.N, Math.ceil((z + rr + this.size / 2) / this.cell));
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const px = ix * this.cell - this.size / 2;
        const pz = iz * this.cell - this.size / 2;
        const d = Math.hypot(px - x, pz - z);
        const w = 1 - smooth(r, r + 9, d);
        if (w <= 0) continue;
        const i = iz * n1 + ix;
        this.data[i] += (h - this.data[i]) * w;
        this.pave[i] = Math.max(this.pave[i], 1 - smooth(r - 3, r + 2, d));
      }
    }
    return h;
  }
}
