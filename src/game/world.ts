import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MapDef } from "./data";
import { Terrain, mulberry, fbm } from "./terrain";
import { Colliders, mkBox, type Box } from "./colliders";
import { buildFeatures } from "./features";
import { PLACES, type PoiType } from "./places";
import { blob, buildFlora, buildGrass, shade, wallify, windify } from "./realism";

export interface DoorObj {
  box: Box;
  group: THREE.Group;
  open: boolean;
  ang: number;
  x: number;
  y: number;
  z: number;
}

export interface PoiInfo { name: string; type: PoiType; x: number; z: number; r: number }
export type BStyle = "house" | "hut" | "shop" | "tower" | "warehouse" | "barn" | "school" | "hospital" | "villa";
const PAL: Record<BStyle, { walls?: number[]; roofs?: number[] }> = {
  house: {},
  hut: { walls: [0xb08a5a, 0x9b7b4f, 0xc9a36a, 0xa8845a], roofs: [0x8b5a3c, 0x6f7f86, 0xa04a2f] },
  shop: { walls: [0xe8c35a, 0x6cc5d9, 0xe58b8b, 0xf1f1e6, 0x9bd08a], roofs: [0x777777, 0xffffff] },
  tower: { walls: [0xcfd4da, 0x9fb2c8, 0x7a8aa0, 0xb8c2cc], roofs: [0x55606c] },
  warehouse: { walls: [0x8f959b, 0xa7824f, 0x6f8f7a, 0x9aa0a8], roofs: [0x5a6168] },
  barn: { walls: [0xa8432f, 0x9b3b2a], roofs: [0x4a4f55] },
  school: { walls: [0xf2e1a0, 0xf0d4a8, 0xe8e0c0], roofs: [0xb5443a] },
  hospital: { walls: [0xf3f3f3, 0xe9eef2], roofs: [0xcfd6dc] },
  villa: { walls: [0xfaf3e6, 0xf0e0d0, 0xe8f1f2], roofs: [0xb85a3a, 0xa04a2f] },
};

const MAP_PAL: Record<string, Partial<Record<BStyle, { walls?: number[]; roofs?: number[] }>>> = {
  dhaka: { hut: { walls: [0xb85a3a, 0xc9a07a, 0xa86a4a], roofs: [0x8a8f96, 0x6f7f86] }, villa: { walls: [0xe3d9c6, 0xd9b08a], roofs: [0x8a8f96, 0xa0453a] } },
  bandarban: { hut: { walls: [0xc9a36a, 0xb08a5a, 0x9c7a50], roofs: [0xb8a05a, 0x9a8a4a] }, shop: { walls: [0xb08a5a, 0xc9a36a, 0x8a9a76], roofs: [0x6b5a3a] }, villa: { walls: [0x8a6a42, 0xa88a5a], roofs: [0x4c6a48, 0x5d6a50] } },
  desert: { hut: { walls: [0xd8b88a, 0xc9a070, 0xe8d2a0], roofs: [0xb89a70, 0x9a7a52] }, shop: { walls: [0xe8c070, 0xd88a5a, 0xf0e0c0], roofs: [0xb89a70] }, villa: { walls: [0xf0e0c0, 0xe8d2a0], roofs: [0xc0603a, 0xa04a2f] }, tower: { walls: [0xd8b88a, 0xc9a070], roofs: [0x9a7a52] } },
  coxs: { hut: { walls: [0xfbe9c6, 0xf3b59a, 0x9fd8e8], roofs: [0xd2652d, 0xc8502a] }, villa: { walls: [0xf7f1e3, 0xfbe9c6], roofs: [0xd2652d, 0xb84a30] }, shop: { walls: [0xf2d27a, 0x9fd8e8, 0xf3b59a, 0xf7f1e3], roofs: [0xd2652d] } },
};

export interface BuildingInfo {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  base: number;
  k: number;
  rw: number;
  rd: number;
}

export interface Spot {
  x: number;
  y: number;
  z: number;
}

export interface World {
  scene: THREE.Scene;
  terrain: Terrain;
  cols: Colliders;
  doors: DoorObj[];
  windows: { x: number; z: number; y: number; nx: number; nz: number }[];
  pois: PoiInfo[];
  buildings: BuildingInfo[];
  lootSpots: Spot[];
  crateSpots: Spot[];
  sun: THREE.DirectionalLight;
  update: (dt: number, t: number, focus: THREE.Vector3) => void;
  setShadows: (on: boolean) => void;
  zoneMesh: THREE.Mesh;
}

interface Piece {
  b: Box;
  col: number;
}

export function buildWorld(map: MapDef, quality: "high" | "low"): World {
  const rng = mulberry(map.seed * 7919 + 13);
  const scene = new THREE.Scene();
  const terrain = new Terrain(map);
  const cols = new Colliders(terrain.size);
  const doors: DoorObj[] = [];
  const buildings: BuildingInfo[] = [];
  const windows: World["windows"] = [];
  const lootSpots: Spot[] = [];
  const crateSpots: Spot[] = [];
  const pieces: Piece[] = [];
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.8 });

  // ---------- buildings & named places ----------
  const placed: { x: number; z: number; r?: number }[] = [];
  const pois: PoiInfo[] = [];
  const wbox = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: number, solid = true) => {
    const bb = mkBox(x0, y0, z0, x1, y1, z1);
    if (solid) cols.add(bb);
    pieces.push({ b: bb, col });
  };
  const hAt = (x: number, z: number) => terrain.height(x, z);
  const putB = (style: BStyle, cx: number, cz: number, W: number, D: number, floors: number, k = Math.floor(rng() * 4)) => {
    const lim = terrain.size / 2 - 50;
    if (Math.abs(cx) > lim || Math.abs(cz) > lim) return false;
    const R = Math.hypot(W, D) / 2;
    if (placed.some((p) => Math.hypot(p.x - cx, p.z - cz) < R + (p.r ?? 14) + 3)) return false;
    let lo = 1e9, hi = -1e9;
    for (const [ox, oz] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 0]]) { const h = hAt(cx + ox * R * 0.7, cz + oz * R * 0.7); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (lo < 1.2 || hi - lo > 5) return false;
    placed.push({ x: cx, z: cz, r: R });
    genBuilding(cx, cz, k, W, D, floors, terrain.flatten(cx, cz, Math.max(10, R + 2)), style);
    return true;
  };
  const ring = (cx: number, cz: number, n: number, rad: number, fn: (x: number, z: number) => void) => {
    const a0 = rng() * 6.28;
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.28 + (rng() - 0.5) * 0.3; fn(cx + Math.cos(a) * rad, cz + Math.sin(a) * rad); }
  };
  const flat = (x0: number, z0: number, x1: number, z1: number, col: number) => { const h = hAt((x0 + x1) / 2, (z0 + z1) / 2); wbox(x0, h - 0.4, z0, x1, h + 0.07, z1, col, false); };
  const containers = (cx: number, cz: number, nx: number, nz: number) => {
    const cc = [0xc0392b, 0x2c7fb8, 0xe0a030, 0x2e8b57, 0x7a4fa0];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = cx + i * 6.6, z = cz + j * 2.8, h = hAt(x, z), st = rng() < 0.5 ? 2 : 1;
      for (let s = 0; s < st; s++) wbox(x, h + s * 2.6 - 0.3, z, x + 6.2, h + (s + 1) * 2.6 - 0.3, z + 2.5, cc[Math.floor(rng() * cc.length)]);
    }
  };
  const hut = (x: number, z: number) => { putB("hut", x, z, 7.4, 6.6, 1); };
  const recipes: Record<PoiType, (cx: number, cz: number) => void> = {
    village: (cx, cz) => ring(cx, cz, 7, 30, (x, z) => { if (rng() < 0.3) putB("house", x, z, 9, 8, 1); else hut(x, z); }),
    market: (cx, cz) => {
      for (const r of [-1, 1]) for (let i = 0; i < 4; i++) putB("shop", cx + (i - 1.5) * 11, cz + r * 9.5, 8, 7, rng() < 0.35 ? 2 : 1, r < 0 ? 0 : 2);
      for (let i = 0; i < 6; i++) { const x = cx - 24 + i * 9.6, z = cz + (rng() - 0.5) * 3, h = hAt(x, z); wbox(x, h - 0.3, z, x + 2.6, h + 1.1, z + 1.4, 0x8a5a2b); wbox(x - 0.2, h + 2.2, z - 0.4, x + 2.8, h + 2.4, z + 1.8, [0xd63a3a, 0x3a7fd6, 0xe0b020][i % 3], false); }
    },
    school: (cx, cz) => {
      putB("school", cx - 15, cz, 16, 8, 2, 0); putB("school", cx + 15, cz, 16, 8, 2, 0); putB("school", cx, cz - 20, 14, 8, 2, 0);
      flat(cx - 14, cz + 16, cx + 14, cz + 34, 0xb5654a);
      const h = hAt(cx, cz + 10); wbox(cx - 0.2, h - 0.3, cz + 10, cx + 0.2, h + 9, cz + 10.4, 0xdddddd);
    },
    hospital: (cx, cz) => { putB("hospital", cx, cz, 15, 10, 3, 0); putB("hospital", cx + 24, cz + 6, 10, 9, 2, 3); putB("hospital", cx - 22, cz + 4, 9, 8, 1, 1); flat(cx - 8, cz + 16, cx + 16, cz + 28, 0x55575c); },
    factory: (cx, cz) => {
      putB("warehouse", cx - 22, cz - 8, 18, 12, 1, 0); putB("warehouse", cx + 4, cz - 10, 20, 12, 1, 0); putB("warehouse", cx, cz + 18, 16, 11, 1, 2);
      const h = hAt(cx + 22, cz + 16); wbox(cx + 20, h - 0.5, cz + 16, cx + 23, h + 22, cz + 19, 0x9a4a3a);
      containers(cx - 30, cz + 28, 3, 2);
    },
    port: (cx, cz) => {
      putB("warehouse", cx - 20, cz - 14, 18, 12, 1, 0); putB("warehouse", cx + 6, cz - 14, 16, 12, 1, 0); containers(cx - 26, cz + 4, 4, 3);
      const h = hAt(cx + 28, cz + 6); const c = 0xe0a030;
      wbox(cx + 24, h - 0.3, cz + 6, cx + 25.2, h + 15, cz + 7.2, c); wbox(cx + 34, h - 0.3, cz + 6, cx + 35.2, h + 15, cz + 7.2, c); wbox(cx + 22, h + 15, cz + 6, cx + 37, h + 16.2, cz + 7.2, c);
    },
    resort: (cx, cz) => { ring(cx, cz, 5, 27, (x, z) => { putB("villa", x, z, 10, 9, rng() < 0.4 ? 2 : 1); }); flat(cx - 7, cz - 5, cx + 7, cz + 5, 0x2a9fd6); },
    farm: (cx, cz) => {
      putB("barn", cx - 14, cz - 8, 14, 9, 1, 0); putB("barn", cx + 10, cz - 8, 14, 9, 1, 0); putB("house", cx - 26, cz + 10, 9, 8, 1);
      const h = hAt(cx + 28, cz - 6); wbox(cx + 26, h - 0.3, cz - 8, cx + 30, h + 11, cz - 4, 0xbfc4c9);
      flat(cx - 30, cz + 22, cx - 8, cz + 34, 0x6fa13a); flat(cx - 4, cz + 22, cx + 18, cz + 34, 0xc9b24a); flat(cx + 22, cz + 22, cx + 44, cz + 34, 0x4f8a3a);
    },
    tower: (cx, cz) => { putB("tower", cx, cz, 12, 10, 3, 0); ring(cx, cz, 4, 28, (x, z) => { putB("shop", x, z, 8, 7, 1); }); },
    fort: (cx, cz) => {
      const L = 22, h = hAt(cx, cz), T = 1.2, H = 6.5, c = 0x9a8a70;
      wbox(cx - L, h - 1, cz - L - T, cx + L, h + H, cz - L + T, c); wbox(cx - L - T, h - 1, cz - L, cx - L + T, h + H, cz + L, c); wbox(cx + L - T, h - 1, cz - L, cx + L + T, h + H, cz + L, c);
      wbox(cx - L, h - 1, cz + L - T, cx - 4, h + H, cz + L + T, c); wbox(cx + 4, h - 1, cz + L - T, cx + L, h + H, cz + L + T, c);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) wbox(cx + sx * L - 2.5, h - 1, cz + sz * L - 2.5, cx + sx * L + 2.5, h + H + 3, cz + sz * L + 2.5, 0x8a7a60);
      putB("house", cx, cz - 4, 12, 10, 2, 0);
    },
    camp: (cx, cz) => {
      ring(cx, cz, 4, 16, hut);
      ring(cx, cz, 4, 9, (x, z) => { const h = hAt(x, z); wbox(x - 1.6, h - 0.2, z - 1.6, x + 1.6, h + 1.2, z + 1.6, 0x5a7a3a); wbox(x - 1.1, h + 1.2, z - 1.1, x + 1.1, h + 2.2, z + 1.1, 0x5a7a3a, false); });
    },
    lighthouse: (cx, cz) => {
      const h = hAt(cx, cz);
      for (const [y0, y1, col, w] of [[0, 6, 0xf2f2f2, 4.2], [6, 12, 0xd22b3a, 3.6], [12, 18, 0xf2f2f2, 3.0], [18, 24, 0xd22b3a, 2.4]] as const) wbox(cx - w, h + y0 - 0.5, cz - w, cx + w, h + y1 - 0.5, cz + w, col);
      wbox(cx - 1.6, h + 23.5, cz - 1.6, cx + 1.6, h + 26, cz + 1.6, 0xfff1a0, false);
      putB("house", cx + 20, cz + 6, 9, 8, 1, 0); hut(cx - 20, cz + 8);
    },
  };
  {
    const lim0 = terrain.size / 2 - 90;
    for (const pl of PLACES[map.id] ?? []) {
      for (let t = 0; t < 1200; t++) {
        const x = (rng() * 2 - 1) * lim0, z = (rng() * 2 - 1) * lim0;
        if (pois.some((p) => Math.hypot(p.x - x, p.z - z) < (t < 500 ? 125 : 100))) continue;
        const range = t < 300 ? 4.5 : t < 700 ? 7 : 10;
        let lo = 1e9, hi = -1e9;
        for (const [ox, oz] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4], [0, 0]]) { const h = hAt(x + ox * 22, z + oz * 22); lo = Math.min(lo, h); hi = Math.max(hi, h); }
        if (lo < (t < 700 ? 1.6 : 1.2) || hi - lo > range) continue;
        pois.push({ name: pl.name, type: pl.type, x, z, r: 48 });
        recipes[pl.type](x, z);
        break;
      }
    }
    const extra = Math.max(10, Math.round(map.buildings * 0.4));
    for (let n = 0, t = 0; n < extra && t < 1500; t++) {
      const x = (rng() * 2 - 1) * (terrain.size / 2 - 60), z = (rng() * 2 - 1) * (terrain.size / 2 - 60);
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 40)) continue;
      const r = rng();
      const ok = r < 0.4 ? putB("hut", x, z, 7.4, 6.6, 1) : r < 0.75 ? putB("house", x, z, 9 + Math.floor(rng() * 3), 8 + Math.floor(rng() * 2), rng() < 0.5 ? 2 : 1) : putB("shop", x, z, 8, 7, 1);
      if (ok) n++;
    }
  }

  function genBuilding(cx: number, cz: number, k: number, W: number, D: number, floors: number, base: number, style: BStyle = "house") {
    const a = (k * Math.PI) / 2;
    const c = Math.round(Math.cos(a));
    const s = Math.round(Math.sin(a));
    const tf = (lx: number, lz: number): [number, number] => [cx + lx * c + lz * s, cz - lx * s + lz * c];
    const pal = { ...PAL[style], ...(MAP_PAL[map.id]?.[style] ?? {}) };
    const wallCol = (pal.walls ?? map.walls)[Math.floor(rng() * (pal.walls ?? map.walls).length)];
    const roofCol = (pal.roofs ?? map.roofs)[Math.floor(rng() * (pal.roofs ?? map.roofs).length)];
    const slabCol = 0x9a9a96;
    const floorCol = 0xb9a98c;
    const add = (lx0: number, y0: number, lz0: number, lx1: number, y1: number, lz1: number, col: number, solid = true) => {
      if (y1 - y0 < 0.001 || Math.abs(lx1 - lx0) < 0.001 || Math.abs(lz1 - lz0) < 0.001) return;
      const [ax, az] = tf(lx0, lz0);
      const [bx2, bz2] = tf(lx1, lz1);
      const box = mkBox(ax, y0, az, bx2, y1, bz2);
      if (solid) cols.add(box);
      pieces.push({ b: box, col });
    };
    type Op = { c: number; w: number; b: number; t: number };
    const wallX = (z0: number, z1: number, xa: number, xb: number, y0: number, y1: number, ops: Op[], col: number) => {
      let cur = xa;
      for (const o of [...ops].sort((p, q) => p.c - q.c)) {
        add(cur, y0, z0, o.c - o.w / 2, y1, z1, col);
        add(o.c - o.w / 2, y0, z0, o.c + o.w / 2, o.b, z1, col);
        add(o.c - o.w / 2, o.t, z0, o.c + o.w / 2, y1, z1, col);
        cur = o.c + o.w / 2;
      }
      add(cur, y0, z0, xb, y1, z1, col);
    };
    const wallZ = (x0: number, x1: number, za: number, zb: number, y0: number, y1: number, ops: Op[], col: number) => {
      let cur = za;
      for (const o of [...ops].sort((p, q) => p.c - q.c)) {
        add(x0, y0, cur, x1, y1, o.c - o.w / 2, col);
        add(x0, y0, o.c - o.w / 2, x1, o.b, o.c + o.w / 2, col);
        add(x0, o.t, o.c - o.w / 2, x1, y1, o.c + o.w / 2, col);
        cur = o.c + o.w / 2;
      }
      add(x0, y0, cur, x1, y1, zb, col);
    };

    const hw = W / 2;
    const hd = D / 2;
    const T = 0.3;
    const Y0 = base + 0.15;
    const FH = 3;
    // foundation
    add(-hw - 0.3, base - 2.5, -hd - 0.3, hw + 0.3, Y0, hd + 0.3, 0x8a8a86);
    // stair geometry
    const sz0 = -hd + T;
    const sz1 = sz0 + 1.4;
    const nSteps = 12;
    const sx0 = -hw + T;
    const sx1 = sx0 + 3.84;
    const run = (sx1 - sx0) / nSteps;
    const rx1 = hw - T;
    const rx0 = rx1 - 3.84;

    const slabWithHole = (Y: number, hx0: number, hx1: number) => {
      const y0 = Y - 0.25;
      add(-hw, y0, -hd, hw, Y, sz0, slabCol);
      add(-hw, y0, sz0, hx0, Y, sz1, slabCol);
      add(hx1, y0, sz0, hw, Y, sz1, slabCol);
      add(-hw, y0, sz1, hw, Y, hd, slabCol);
    };

    const dc = (rng() - 0.5) * 3; // door centre x
    for (let f = 0; f < floors; f++) {
      const Y = Y0 + f * FH;
      const top = Y + FH - 0.25;
      // floor visual layer
      if (f === 0) add(-hw + T, Y, -hd + T, hw - T, Y + 0.02, hd - T, floorCol, false);
      const front: Op[] = [];
      if (f === 0) front.push({ c: dc, w: 1.3, b: Y, t: Y + 2.2 });
      for (const wx of [-hw * 0.62, hw * 0.62]) if (f > 0 || Math.abs(wx - dc) > 2) front.push({ c: wx, w: 1.2, b: Y + 0.95, t: Y + 2.0 });
      wallX(hd - T, hd, -hw, hw, Y, top, front, wallCol);
      wallX(-hd, -hd + T, -hw, hw, Y, top, [{ c: 0, w: 1.2, b: Y + 0.95, t: Y + 2.0 }], wallCol);
      wallZ(-hw, -hw + T, -hd + T, hd - T, Y, top, [{ c: 0.5, w: 1.2, b: Y + 0.95, t: Y + 2.0 }], wallCol);
      wallZ(hw - T, hw, -hd + T, hd - T, Y, top, [{ c: -0.5, w: 1.2, b: Y + 0.95, t: Y + 2.0 }], wallCol);
      {
        const winAt = (lx: number, lz: number, nx: number, nz: number) => {
          const [x0, z0] = tf(lx, lz);
          const [x1, z1] = tf(lx + nx, lz + nz);
          windows.push({ x: x0, z: z0, y: Y, nx: x1 - x0, nz: z1 - z0 });
        };
        for (const g of front) if (g.b > Y + 0.5 && g.b < Y + 1.2) winAt(g.c, hd - T / 2, 0, 1);
        winAt(0, -hd + T / 2, 0, -1);
        winAt(-hw + T / 2, 0.5, -1, 0);
        winAt(hw - T / 2, -0.5, 1, 0);
      }
      // partition on ground floor
      if (f === 0 && floors < 3 && rng() < 0.45) {
        const px = (rng() - 0.5) * 3;
        wallX(0.4, 0.55, -hw + T, hw - T, Y, top, [{ c: px, w: 1.5, b: Y, t: Y + 2.2 }], 0xd8d2c4);
      }
      // slab above this floor
      const Yn = Y + FH;
      if (f + 1 < floors) {
        if (f === 0) slabWithHole(Yn, sx0, sx1);
        else slabWithHole(Yn, rx0, rx1);
      } else {
        add(-hw, Yn - 0.25, -hd, hw, Yn, hd, slabCol);
        add(-hw - 0.45, Yn, -hd - 0.45, hw + 0.45, Yn + 0.12, hd + 0.45, roofCol);
        // parapet
        add(-hw, Yn + 0.12, -hd, hw, Yn + 0.7, -hd + 0.15, roofCol);
        add(-hw, Yn + 0.12, hd - 0.15, hw, Yn + 0.7, hd, roofCol);
        add(-hw, Yn + 0.12, -hd, -hw + 0.15, Yn + 0.7, hd, roofCol);
        add(hw - 0.15, Yn + 0.12, -hd, hw, Yn + 0.7, hd, roofCol);
      }
      // stairs for this floor -> next floor
      if (f + 1 < floors) {
        if (f === 0) {
          for (let i = 0; i < nSteps; i++) add(sx1 - (i + 1) * run, Y, sz0, sx1 - i * run, Y + (i + 1) * (FH / nSteps), sz1, 0x8d8372);
        } else {
          for (let i = 0; i < nSteps; i++) add(rx0 + i * run, Y, sz0, rx0 + (i + 1) * run, Y + (i + 1) * (FH / nSteps), sz1, 0x8d8372);
        }
      }
      // loot points & crates
      const nLoot = 2 + Math.floor(rng() * 2);
      for (let i = 0; i < nLoot; i++) {
        for (let tryN = 0; tryN < 8; tryN++) {
          const lx = (rng() * 2 - 1) * (hw - 1.2);
          const lz = (rng() * 2 - 1) * (hd - 1.2);
          const leftEx = f === 0 || f === 1;
          const rightEx = (f === 1 && floors === 3) || f === 2;
          const inStair = lz < sz1 + 0.8 && ((leftEx && lx < sx1 + 0.6) || (rightEx && lx > rx0 - 0.6));
          if (inStair || (f === 0 && Math.abs(lz - 0.47) < 0.7)) continue;
          const [wx, wz] = tf(lx, lz);
          if (rng() < 0.2) crateSpots.push({ x: wx, y: Y, z: wz });
          else lootSpots.push({ x: wx, y: Y, z: wz });
          break;
        }
      }
    }
    // front door with a hinge
    {
      const Y = Y0;
      const hinge = dc - 0.65;
      const [dx0, dz0] = tf(hinge, hd - 0.15);
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.08), doorMat);
      mesh.position.set(0.65, 1.1, 0);
      mesh.castShadow = true;
      group.add(mesh);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), new THREE.MeshStandardMaterial({ color: 0xd8b050, metalness: 0.8, roughness: 0.3 }));
      knob.position.set(1.15, 1.0, 0.07);
      group.add(knob);
      group.position.set(dx0, Y, dz0);
      group.rotation.y = a;
      const [ax, az] = tf(dc - 0.65, hd - 0.2);
      const [bx2, bz2] = tf(dc + 0.65, hd - 0.1);
      const box = mkBox(ax, Y, az, bx2, Y + 2.2, bz2);
      cols.add(box);
      const [mx, mz] = tf(dc, hd);
      doors.push({ box, group, open: false, ang: 0, x: mx, y: Y, z: mz });
      scene.add(group);
    }
    {
      const roofY = Y0 + floors * FH;
      if (style === "hut" || style === "villa" || style === "barn") for (let i = 0; i < 4; i++) add(-hw - 0.4, roofY + i * 0.45, -hd - 0.5 + i * 0.95, hw + 0.4, roofY + (i + 1) * 0.45, hd + 0.5 - i * 0.95, roofCol, false);
      if (style === "shop") { const ac = [0xd63a3a, 0x2f7fd6, 0xe0b020, 0x2e9b57][Math.floor(rng() * 4)]; add(dc - 2.4, Y0 + 2.5, hd, dc + 2.4, Y0 + 2.7, hd + 1.7, ac, false); add(-hw, roofY, hd - 0.4, hw, roofY + 0.9, hd, ac, false); }
      if (map.id === "dhaka" && floors >= 2 && style !== "tower") add(-1, roofY, -1, 1, roofY + 1.4, 1, 0x2f6f9f);
      if (style === "tower") { add(-1.6, roofY, -1.6, 1.6, roofY + 2.2, 1.6, 0x6a6f75); add(-0.15, roofY + 2.2, -0.15, 0.15, roofY + 8, 0.15, 0x333333, false); }
      if (style === "warehouse" || style === "barn") for (let i = 0; i < 3; i++) add(hw + 0.8, base, hd - 4.5 + i * 1.4, hw + 2.6, base + 1.2 + (i % 2) * 0.9, hd - 3.3 + i * 1.4, 0x8a6a3a);
      if (style === "hospital") { const yc = Y0 + Math.min(floors * FH - 1.5, 4.5); add(-1.2, yc - 0.3, hd, 1.2, yc + 0.3, hd + 0.12, 0xd22b3a, false); add(-0.3, yc - 1.2, hd, 0.3, yc + 1.2, hd + 0.12, 0xd22b3a, false); }
      if (style === "villa") add(hw + 3, base, -3, hw + 9, base + 0.07, 4, 0x2a9fd6, false);
      if (style === "school") add(-hw, roofY, -hd, hw, roofY + 0.6, hd, 0xb5443a, false);
      // ---- interior layout (ground floor only) ----
      const H = 2.7, pc = 0xd9d2c0;
      const partX = (z: number, gc: number, gw: number) => { add(-hw + T, Y0, z - 0.12, gc - gw / 2, Y0 + H, z + 0.12, pc); add(gc + gw / 2, Y0, z - 0.12, hw - T, Y0 + H, z + 0.12, pc); };
      if (style === "house" || style === "villa") {
        partX(-0.8, dc * 0.3, 2.2);
        add(hw - 3.6, Y0, 1.0, hw - 1.6, Y0 + 0.8, 2.4, 0x7a5a3a);
        add(-hw + 0.5, Y0, 0.8, -hw + 1.4, Y0 + 0.9, 3.0, style === "villa" ? 0xb85a6a : 0x6a4a5a);
      } else if (style === "shop") {
        add(-hw + 0.6, Y0, -1.5, hw - 3.0, Y0 + 1.05, -0.8, 0x8a5a2b);
        add(hw - 3.4, Y0, -hd + 0.5, hw - 0.6, Y0 + 2.0, -hd + 1.1, 0x9a7a4a);
        for (let i = 0; i < 4; i++) add(-hw + 1 + i * 1.5, Y0 + 1.05, -1.4, -hw + 1.6 + i * 1.5, Y0 + 1.45, -0.9, [0xd63a3a, 0x2f7fd6, 0xe0b020, 0x2e9b57][i], false);
      } else if (style === "school") {
        add(-0.65, Y0, -hd + T, -0.35, Y0 + H, 1.5, pc);
        for (const x0 of [-7, -5.2, -3.4, 0.8, 2.6, 4.4, 6.2]) for (const z0 of [-0.2, 1.0]) add(x0, Y0, z0, x0 + 1.3, Y0 + 0.75, z0 + 0.6, 0x8a6a3a);
        add(-6.5, Y0, 2.6, -3.5, Y0 + 1.0, 3.2, 0x5a5f66);
      } else if (style === "hospital") {
        partX(-1.2, 0, 2.4);
        for (const bx0 of [-1.6, 0.6]) add(bx0, Y0, -4.4, bx0 + 1.0, Y0 + 0.55, -2.5, 0xf5f5f5);
        add(-3, Y0, 2.0, 3, Y0 + 1.0, 2.7, 0x7aa0b8);
      } else if (style === "warehouse" || style === "barn") {
        for (let i = 0; i < 3; i++) add(-hw + 2.2 + i * (W - 4.4) / 2.2, Y0, -hd + 0.8, -hw + 4.4 + i * (W - 4.4) / 2.2, Y0 + 2.4, -hd + 2.0, style === "barn" ? 0xcdb35a : 0x7a7f86);
        add(1.5, Y0, 0.5, 3.7, Y0 + 1.6, 2.7, 0x8a6a3a);
        add(-3.8, Y0, 1.2, -2.2, Y0 + 1.0, 2.6, 0x9a7a4a);
      } else if (style === "tower") {
        for (const [px, pz] of [[-2.2, -1.2], [2.2, -1.2], [-2.2, 1.6], [2.2, 1.6]]) add(px - 0.3, Y0, pz - 0.3, px + 0.3, Y0 + H, pz + 0.3, 0xaab0b8);
        add(-1.5, Y0, 1.0, 1.5, Y0 + 1.0, 1.8, 0x333a44);
      } else if (style === "hut") {
        add(-hw + 0.4, Y0, -hd + 0.4, -hw + 1.5, Y0 + 0.5, -hd + 2.6, 0x7a4a3a);
        add(hw - 2.2, Y0, -hd + 0.5, hw - 0.6, Y0 + 0.8, -hd + 1.6, 0x6a4a2a);
      }
    }
    // little front step
    add(dc - 0.9, base, hd, dc + 0.9, base + 0.1, hd + 0.7, 0x9a9a96);
    // outdoor loot
    for (let i = 0; i < 2; i++) {
      const [wx, wz] = tf((rng() * 2 - 1) * (hw + 4), hd + 2 + rng() * 5);
      if (terrain.height(wx, wz) > 0.8) lootSpots.push({ x: wx, y: terrain.height(wx, wz), z: wz });
    }
    buildings.push({ x: cx, z: cz, w: Math.max(W, D), d: Math.min(W, D), floors, base, k, rw: W, rd: D });
  }

  if (map.id === "neon") {
    const gt = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d")!;
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, "rgba(255,255,255,1)");
      r.addColorStop(0.25, "rgba(255,255,255,0.45)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    buildings.forEach((b, i) => {
      const col = i % 2 ? 0xff3d9a : 0x19e3ff;
      const y = b.base + 0.15 + b.floors * 3 + 1.3;
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 0.12), new THREE.MeshBasicMaterial({ color: col }));
      sign.position.set(b.x, y, b.z);
      sign.rotation.y = (b.k * Math.PI) / 2;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      glow.scale.set(11, 11, 1);
      glow.position.copy(sign.position);
      scene.add(sign, glow);
    });
  }

  // ---------- trees ----------
  const treePos: { x: number; z: number; s: number; r: number }[] = [];
  {
    let n = 0;
    let guard = 0;
    while (n < map.trees && guard < map.trees * 20) {
      guard++;
      const lim = terrain.size / 2 - 30;
      const x = (rng() * 2 - 1) * lim;
      const z = (rng() * 2 - 1) * lim;
      const h = terrain.height(x, z);
      if (h < 1.3 || terrain.paveAt(x, z) > 0.01) continue;
      if (buildings.some((b) => Math.hypot(b.x - x, b.z - z) < 14)) continue;
      if (pois.some((p) => ["market", "factory", "port", "hospital", "school", "tower", "fort"].includes(p.type) && Math.hypot(p.x - x, p.z - z) < 52 && rng() < 0.93)) continue;
      if (map.treeKind === "pine" && h > 60) continue;
      const cl = fbm(x * 0.012, z * 0.012, map.seed + 9, 2);
      if (map.treeKind !== "palm" && cl < 0.38 && rng() < 0.8) continue;
      treePos.push({ x, z, s: 0.8 + rng() * 0.7, r: rng() * Math.PI * 2 });
      cols.add(mkBox(x - 0.28, h - 0.5, z - 0.28, x + 0.28, h + 7, z + 0.28));
      n++;
    }
    for (const p of pois) {
      if (!["village", "camp", "resort", "farm", "lighthouse"].includes(p.type)) continue;
      const want = p.type === "camp" ? 70 : p.type === "village" ? 40 : 25;
      for (let i = 0, g = 0; i < want && g < want * 10; g++) {
        const a = rng() * 6.28, d = 14 + rng() * 48, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, h = terrain.height(x, z);
        if (h < 1.3 || terrain.paveAt(x, z) > 0.01 || buildings.some((b) => Math.hypot(b.x - x, b.z - z) < 14)) continue;
        treePos.push({ x, z, s: 0.8 + rng() * 0.7, r: rng() * Math.PI * 2 });
        cols.add(mkBox(x - 0.28, h - 0.5, z - 0.28, x + 0.28, h + 7, z + 0.28));
        i++;
      }
    }
  }

  // ---------- meshes ----------
  // buildings merged
  {
    const geos: THREE.BufferGeometry[] = [];
    const tmp = new THREE.Color();
    for (const p of pieces) {
      const b = p.b;
      const g = new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0);
      g.translate((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
      const v = 0.94 + ((Math.imul(Math.floor(b.x0 * 7) ^ Math.floor(b.z0 * 13), 2654435761) >>> 0) % 100) / 1000;
      tmp.setHex(p.col).multiplyScalar(v);
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = tmp.r;
        arr[i * 3 + 1] = tmp.g;
        arr[i * 3 + 2] = tmp.b;
      }
      g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
      g.deleteAttribute("uv");
      geos.push(g);
    }
    if (geos.length) {
      const merged = mergeGeometries(geos, false);
      if (merged) {
        const m = new THREE.Mesh(merged, wallify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 })));
        m.castShadow = true;
        m.receiveShadow = true;
        scene.add(m);
      }
      geos.forEach((g) => g.dispose());
    }
  }

  // terrain mesh
  {
    const N = terrain.N;
    const geo = new THREE.PlaneGeometry(terrain.size, terrain.size, N, N);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const gc = map.ground;
    const cLow = new THREE.Color(gc.low);
    const cMid = new THREE.Color(gc.mid);
    const cHigh = new THREE.Color(gc.high);
    const cSand = new THREE.Color(gc.sand);
    const cPave = new THREE.Color(gc.pave);
    const col = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrain.height(x, z);
      pos.setY(i, h);
      const n = fbm(x * 0.05, z * 0.05, map.seed + 3, 3);
      const hn = (h - 1) / (map.amp * 1.5 + 6);
      col.copy(cLow).lerp(cMid, Math.min(1, Math.max(0, n * 1.4 - 0.1)));
      col.lerp(cHigh, Math.min(1, Math.max(0, hn * 1.2 - 0.1)));
      const sand = 1 - Math.min(1, Math.max(0, (h - 0.2) / 1.8));
      col.lerp(cSand, sand);
      col.lerp(cPave, terrain.paveAt(x, z) * 0.9);
      col.multiplyScalar(0.9 + n * 0.2);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // water
  const waterTex = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const cx = cv.getContext("2d")!;
    const img = cx.createImageData(128, 128);
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        const v = 200 + Math.sin(x * 0.35) * 20 + Math.sin(y * 0.25 + x * 0.1) * 20 + (Math.random() - 0.5) * 20;
        const i = (y * 128 + x) * 4;
        img.data[i] = v * 0.7;
        img.data[i + 1] = v * 0.85;
        img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
    cx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(220, 220);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: map.id === "neon" ? 0x1fb5c9 : map.id === "desert" ? 0x2fb5b0 : map.id === "coxs" ? 0x2f9fb0 : map.id === "bandarban" ? 0x3a7f86 : 0x5a7f78, map: waterTex, transparent: true, opacity: 0.88, roughness: 0.18, metalness: 0.1 }),
  );
  water.position.y = terrain.water - 0.35;
  scene.add(water);

  // trees instanced
  {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1, 6);
    trunkGeo.translate(0, 0.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: map.treeKind === "palm" ? 0x8a7452 : 0x6a4a30, roughness: 1 });
    let crownGeo: THREE.BufferGeometry;
    let crownMat: THREE.MeshStandardMaterial;
    let trunkH = 4;
    if (map.treeKind === "pine") {
      const a = new THREE.ConeGeometry(2.0, 3.6, 7);
      a.translate(0, 4.6, 0);
      const b = new THREE.ConeGeometry(1.5, 3.0, 7);
      b.translate(0, 6.6, 0);
      const c3 = new THREE.ConeGeometry(1.0, 2.4, 7);
      c3.translate(0, 8.3, 0);
      const a0 = new THREE.ConeGeometry(2.5, 3.2, 8);
      a0.translate(0, 3.2, 0);
      crownGeo = mergeGeometries([a0, a, b, c3])!;
      crownMat = new THREE.MeshStandardMaterial({ color: 0x2c5a30, roughness: 1 });
      trunkH = 5;
    } else if (map.treeKind === "round") {
      crownGeo = mergeGeometries([blob(2.1, 0, 5.4, 0), blob(1.6, 1.4, 6.3, 0.6), blob(1.5, -1.3, 6.1, -0.7), blob(1.3, 0.2, 7.2, -0.2)])!;
      crownMat = new THREE.MeshStandardMaterial({ color: 0x4a8a3a, roughness: 0.95 });
      trunkH = 5;
    } else {
      const leaves: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 7; i++) {
        const l = new THREE.BoxGeometry(0.5, 0.06, 3.4);
        l.translate(0, 0, -1.7);
        l.rotateX(0.5);
        l.rotateY((i / 7) * Math.PI * 2);
        l.translate(0, 7.6, 0);
        leaves.push(l);
      }
      crownGeo = mergeGeometries(leaves)!;
      crownMat = new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 1, side: THREE.DoubleSide });
      trunkH = 7.6;
    }
    shade(crownGeo, 2, trunkH + 3.5, 0.5, 1.2);
    crownMat.vertexColors = true;
    windify(crownMat, 0.012, trunkH + 3);
    trunkGeo.scale(1, 1, 1);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePos.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treePos.length);
    trunks.castShadow = crowns.castShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    treePos.forEach((t, i) => {
      const h = terrain.height(t.x, t.z);
      e.set(0, t.r, 0);
      q.setFromEuler(e);
      m4.compose(new THREE.Vector3(t.x, h - 0.3, t.z), q, new THREE.Vector3(t.s, t.s, t.s));
      crowns.setMatrixAt(i, m4);
      { const v = 0.8 + ((t.r * 7.3) % 1) * 0.45; crowns.setColorAt(i, new THREE.Color(v, v * (0.92 + ((t.x * 3.1) % 1) * 0.16), v * 0.88)); }
      m4.compose(new THREE.Vector3(t.x, h - 0.3, t.z), q, new THREE.Vector3(t.s, trunkH * t.s, t.s));
      trunks.setMatrixAt(i, m4);
    });
    scene.add(trunks, crowns);
    buildFeatures(scene, terrain, cols, rng, placed, map.id, quality);
    scene.add(buildGrass(terrain, rng, quality === "high" ? 42000 : 12000, placed));
    scene.add(buildFlora(terrain, rng, placed, map.id, quality));
  }

  // sky dome
  const sunDir = new THREE.Vector3(...map.sky.sun).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(map.sky.top) },
      hor: { value: new THREE.Color(map.sky.horizon) },
      sun: { value: sunDir },
      sunCol: { value: new THREE.Color(map.sky.sunColor) },
    },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader:
      "varying vec3 vP; uniform vec3 top; uniform vec3 hor; uniform vec3 sun; uniform vec3 sunCol;" +
      "void main(){ float h = clamp(vP.y,0.0,1.0); vec3 c = mix(hor, top, pow(h,0.55));" +
      "float s = max(dot(normalize(vP), sun),0.0); c += sunCol * (pow(s,900.0)*3.0 + pow(s,12.0)*0.25);" +
      "if(vP.y<0.0) c = hor*0.9; gl_FragColor = vec4(c,1.0); }",
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 16), skyMat);
  sky.renderOrder = -1;
  scene.add(sky);

  // clouds
  const cloudTex = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const cx = cv.getContext("2d")!;
    const g = cx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    cx.fillStyle = g;
    cx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cv);
  })();
  const clouds = new THREE.Group();
  const cMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.8, depthWrite: false, fog: false });
  for (let i = 0; i < 40; i++) {
    const sp = new THREE.Sprite(cMat);
    const sc = 150 + rng() * 200;
    sp.scale.set(sc, sc * 0.45, 1);
    const ang = rng() * Math.PI * 2;
    const dist = 300 + rng() * 900;
    sp.position.set(Math.cos(ang) * dist, 260 + rng() * 120, Math.sin(ang) * dist);
    clouds.add(sp);
  }
  scene.add(clouds);

  // lights
  scene.fog = new THREE.FogExp2(map.sky.fog, map.sky.fogD);
  const hemi = new THREE.HemisphereLight(map.id === "neon" ? 0xb59cff : 0xcfe3ff, map.id === "neon" ? 0x7a4a6a : 0x6a6048, map.id === "neon" ? 1.25 : 1.05);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(map.sky.sunColor, 2.4);
  sun.castShadow = quality === "high";
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -70;
  sc.right = 70;
  sc.top = 70;
  sc.bottom = -70;
  sc.near = 1;
  sc.far = 400;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  // zone wall
  const zoneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 300, 72, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff3b2a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false }),
  );
  zoneMesh.position.y = 120;
  scene.add(zoneMesh);

  const update = (dt: number, t: number, focus: THREE.Vector3) => {
    sun.position.copy(focus).addScaledVector(sunDir, 150);
    sun.target.position.copy(focus);
    sky.position.copy(focus);
    clouds.position.set(focus.x * 0.9, 0, focus.z * 0.9);
    waterTex.offset.set(t * 0.004, t * 0.003);
    water.position.x = Math.round(focus.x / 100) * 100;
    water.position.z = Math.round(focus.z / 100) * 100;
    void dt;
  };
  const setShadows = (on: boolean) => {
    sun.castShadow = on;
  };

  return { scene, terrain, cols, doors, windows, pois, buildings, lootSpots, crateSpots, sun, update, setShadows, zoneMesh };
}
