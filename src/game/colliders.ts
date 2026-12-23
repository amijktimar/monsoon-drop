import type { Terrain } from "./terrain";

export interface Box {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  on: boolean;
  stamp: number;
}

export const mkBox = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box => ({
  x0: Math.min(x0, x1),
  y0: Math.min(y0, y1),
  z0: Math.min(z0, z1),
  x1: Math.max(x0, x1),
  y1: Math.max(y0, y1),
  z1: Math.max(z0, z1),
  on: true,
  stamp: 0,
});

export const STEP = 0.55;

export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: Box) {
  let tmin = 0;
  let tmax = Infinity;
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  const lo = [b.x0, b.y0, b.z0];
  const hi = [b.x1, b.y1, b.z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < lo[i] || o[i] > hi[i]) return Infinity;
    } else {
      let t1 = (lo[i] - o[i]) / d[i];
      let t2 = (hi[i] - o[i]) / d[i];
      if (t1 > t2) {
        const t = t1;
        t1 = t2;
        t2 = t;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return Infinity;
    }
  }
  if (tmin <= 0.0001) return Infinity; // origin inside the box
  return tmin;
}

export class Colliders {
  private cs = 16;
  private n: number;
  private off: number;
  private cells: Box[][];
  private st = 0;

  constructor(size: number) {
    this.off = size / 2 + 16;
    this.n = Math.ceil((size + 32) / this.cs);
    this.cells = Array.from({ length: this.n * this.n }, () => []);
  }

  private ci(v: number) {
    return Math.max(0, Math.min(this.n - 1, Math.floor((v + this.off) / this.cs)));
  }

  add(b: Box) {
    const ix0 = this.ci(b.x0);
    const ix1 = this.ci(b.x1);
    const iz0 = this.ci(b.z0);
    const iz1 = this.ci(b.z1);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) this.cells[iz * this.n + ix].push(b);
  }

  each(x0: number, z0: number, x1: number, z1: number, fn: (b: Box) => void, stamp?: number) {
    const s = stamp ?? ++this.st;
    const ix0 = this.ci(x0);
    const ix1 = this.ci(x1);
    const iz0 = this.ci(z0);
    const iz1 = this.ci(z1);
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const arr = this.cells[iz * this.n + ix];
        for (let k = 0; k < arr.length; k++) {
          const b = arr[k];
          if (b.stamp === s) continue;
          b.stamp = s;
          fn(b);
        }
      }
    }
  }

  /** nearest hit distance along normalized ray or Infinity */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number) {
    const s = ++this.st;
    let best = Infinity;
    const seg = 12;
    for (let t0 = 0; t0 < maxT && t0 < best; t0 += seg) {
      const t1 = Math.min(maxT, t0 + seg);
      const xa = ox + dx * t0;
      const xb = ox + dx * t1;
      const za = oz + dz * t0;
      const zb = oz + dz * t1;
      this.each(
        Math.min(xa, xb) - 0.1,
        Math.min(za, zb) - 0.1,
        Math.max(xa, xb) + 0.1,
        Math.max(za, zb) + 0.1,
        (b) => {
          if (!b.on) return;
          const t = rayBox(ox, oy, oz, dx, dy, dz, b);
          if (t < best && t <= maxT) best = t;
        },
        s,
      );
    }
    return best;
  }

  /** highest walkable top under feet (within STEP) */
  groundAt(x: number, z: number, y: number, r: number) {
    let g = -Infinity;
    const rr = r * 0.85;
    this.each(x - rr, z - rr, x + rr, z + rr, (b) => {
      if (!b.on) return;
      if (x + rr < b.x0 || x - rr > b.x1 || z + rr < b.z0 || z - rr > b.z1) return;
      if (b.y1 <= y + STEP && b.y1 > g) g = b.y1;
    });
    return g;
  }

  blocked(x: number, z: number, y: number, r: number, h: number) {
    let hit = false;
    this.each(x - r, z - r, x + r, z + r, (b) => {
      if (hit || !b.on) return;
      if (x + r <= b.x0 || x - r >= b.x1 || z + r <= b.z0 || z - r >= b.z1) return;
      if (b.y1 > y + STEP && b.y0 < y + h) hit = true;
    });
    return hit;
  }
}

export interface Body {
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  inWater: boolean;
  fall: number;
}

export function surfaceAt(t: Terrain, c: Colliders, x: number, z: number, y: number, r: number) {
  let g = t.height(x, z);
  const wl = t.water - 1.1;
  let water = false;
  if (g < wl) {
    g = wl;
    water = true;
  }
  const cg = c.groundAt(x, z, y, r);
  if (cg > g) {
    g = cg;
    water = false;
  }
  return { g, water };
}

const R = 0.35;
const H = 1.75;

export function moveBody(b: Body, dx: number, dz: number, dt: number, t: Terrain, c: Colliders, jump: boolean) {
  const lim = t.size / 2 - 3;
  const blocked = (x: number, z: number) => {
    if (Math.abs(x) > lim || Math.abs(z) > lim) return true;
    if (c.blocked(x, z, b.y, R, H)) return true;
    const th = t.height(x, z);
    if (b.grounded && th > b.y + 0.8 && th > t.water - 1.1) return true;
    return false;
  };
  if (dx !== 0 || dz !== 0) {
    const nx = b.x + dx;
    if (!blocked(nx, b.z)) b.x = nx;
    const nz = b.z + dz;
    if (!blocked(b.x, nz)) b.z = nz;
  }
  if (jump && b.grounded && !b.inWater) {
    b.vy = 6.2;
    b.grounded = false;
  }
  b.vy = Math.max(-60, b.vy - 18 * dt);
  b.y += b.vy * dt;
  const s = surfaceAt(t, c, b.x, b.z, b.y, R);
  b.inWater = s.water;
  if (b.y <= s.g) {
    b.fall = b.vy < -13 && !s.water ? -b.vy : 0;
    b.y = s.g;
    b.vy = 0;
    b.grounded = true;
  } else if (b.grounded && b.vy <= 0 && b.y - s.g < 0.45) {
    b.y = s.g;
    b.vy = 0;
  } else {
    b.grounded = false;
  }
}
