import * as THREE from "three";
import { mkBox, type Colliders } from "./colliders";
import type { Terrain } from "./terrain";

type P = { x: number; z: number };
const AD = ["বাংলা ব্রডব্যান্ড", "মনসুন কোলা", "নিয়ন ক্যাফে", "ফ্রি ড্রপ!", "ঢাকা ট্রাভেলস", "সি-বিচ রিসোর্ট"];

export function buildFeatures(scene: THREE.Scene, terrain: Terrain, cols: Colliders, rng: () => number, avoid: P[], mapId: string, quality: "high" | "low") {
  const conc = new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.8 });
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: THREE.Material, hit = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = quality === "high";
    m.receiveShadow = true;
    scene.add(m);
    if (hit) cols.add(mkBox(x0, y0, z0, x1, y1, z1));
  };
  const free = (x0: number, z0: number, x1: number, z1: number, pad = 9) =>
    !avoid.some((b) => b.x > Math.min(x0, x1) - pad && b.x < Math.max(x0, x1) + pad && b.z > Math.min(z0, z1) - pad && b.z < Math.max(z0, z1) + pad);
  /** straight bridge/dam deck along axis `ax` centred on (cx,cz), with approach steps */
  const deck = (cx: number, cz: number, ax: "x" | "z", len: number, wid: number, topPad: number, rails = true) => {
    const a0 = (ax === "x" ? cx : cz) - len / 2, a1 = a0 + len;
    const at = (a: number) => (ax === "x" ? [a, cz] : [cx, a]);
    const gA = terrain.height(...(at(a0) as [number, number])), gB = terrain.height(...(at(a1) as [number, number]));
    const top = Math.max(gA, gB) + topPad;
    const R = (a: number, b: number, y0: number, y1: number, hw = wid / 2, mat: THREE.Material = conc, hit = true) =>
      ax === "x" ? box(a, y0, cz - hw, b, y1, cz + hw, mat, hit) : box(cx - hw, y0, a, cx + hw, y1, b, mat, hit);
    R(a0, a1, top - 0.6, top);
    if (rails) for (const s of [-1, 1]) {
      const o = (wid / 2 - 0.1) * s;
      const rail = (a: number, b: number) => (ax === "x" ? box(a, top, cz + o - 0.1, b, top + 1.0, cz + o + 0.1, dark) : box(cx + o - 0.1, top, a, cx + o + 0.1, top + 1.0, b, dark));
      rail(a0, a1);
    }
    for (let a = a0 + 8; a < a1 - 4; a += 14) R(a - 0.7, a + 0.7, -3, top - 0.6, 1.6, conc, false);
    for (const [g, edge, dir] of [[gA, a0, -1], [gB, a1, 1]] as const) {
      const n = Math.ceil((top - g) / 0.2);
      if (n < 1) continue;
      for (let j = 0; j < n; j++) {
        const s0 = edge + dir * (n - j - 1) * 0.6, s1 = edge + dir * (n - j) * 0.6;
        R(Math.min(s0, s1), Math.max(s0, s1), g - 3, g + ((j + 1) * (top - g)) / n, wid / 2, conc);
      }
    }
  };
  const f = terrain.feats;
  const bridges: [number, number, "x" | "z", number][] = [];
  if (terrain.map.carve === "river") {
    for (let n = -3; n <= 3; n++) {
      const x = (Math.PI / 2 + n * Math.PI - terrain.map.seed) / 0.008;
      if (Math.abs(x) < 300) bridges.push([x, 70 * Math.sin(x * 0.008 + terrain.map.seed) - 30, "z", 92]);
    }
  } else if (f.canal) {
    const c = f.canal;
    for (const k of [0.3, 0.7]) {
      const t = c.a + (c.b - c.a) * k;
      bridges.push(c.ax === "x" ? [t, c.c, "z", 60] : [c.c, t, "x", 60]);
    }
  }
  for (const [x, z, ax, len] of bridges.slice(0, 3)) {
    const [x0, z0, x1, z1] = ax === "z" ? [x - 5, z - len / 2 - 6, x + 5, z + len / 2 + 6] : [x - len / 2 - 6, z - 5, x + len / 2 + 6, z + 5];
    if (free(x0, z0, x1, z1, 8)) deck(x, z, ax, len, 7, 0.3);
  }
  // dam on the big lake's east shore
  if (f.lake) {
    const { x, z, r } = f.lake;
    const dx = x + r * 0.95;
    if (free(dx - 4, z - r, dx + 4, z + r, 8)) deck(dx, z, "z", r * 1.5, 5, 3.2);
  }
  // billboards
  const nb = quality === "high" ? 9 : 5;
  for (let n = 0, t = 0; n < nb && t < 200; t++) {
    const lim = terrain.size / 2 - 40;
    const x = (rng() * 2 - 1) * lim, z = (rng() * 2 - 1) * lim, h = terrain.height(x, z);
    if (h < 2 || Math.abs(terrain.height(x + 6, z) - h) > 1 || Math.abs(terrain.height(x - 6, z) - h) > 1 || !free(x - 8, z - 8, x + 8, z + 8, 10)) continue;
    n++;
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 228;
    const g = cv.getContext("2d")!;
    const gr = g.createLinearGradient(0, 0, 512, 228);
    gr.addColorStop(0, ["#ff3d9a", "#19b8e6", "#ffb020", "#8a4dff"][n % 4]);
    gr.addColorStop(1, "#12062e");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 228);
    g.strokeStyle = "#fff"; g.lineWidth = 8; g.strokeRect(6, 6, 500, 216);
    g.fillStyle = "#fff"; g.font = "bold 58px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(AD[n % AD.length], 256, 114, 470);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const yaw = Math.floor(rng() * 4) * (Math.PI / 2);
    const grp = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.45), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    panel.position.y = 8.6;
    grp.add(panel);
    for (const sx of [-3.6, 3.6]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), dark);
      p.position.set(sx, 3.5, -0.3);
      grp.add(p);
    }
    grp.position.set(x, h, z);
    grp.rotation.y = yaw;
    scene.add(grp);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const sx of [-3.6, 3.6]) {
      const px = x + sx * c + 0.3 * s, pz = z - sx * s + 0.3 * c;
      cols.add(mkBox(px - 0.3, h - 1, pz - 0.3, px + 0.3, h + 7, pz + 0.3));
    }
    avoid.push({ x, z });
  }
}
