import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Terrain } from "./terrain";

/** shared wind clock, set every frame by the engine */
export const windU = { value: 0 };

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** vertex wind sway: bends more with height, phase per instance */
export function windify(mat: THREE.Material, amp: number, heightScale = 8) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windU;
    sh.vertexShader = "uniform float uWind;\n" + sh.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
      #else
        vec3 ip = vec3(0.0);
      #endif
      float hf = clamp(position.y / ${heightScale.toFixed(1)}, 0.0, 1.0);
      hf *= hf;
      float ph = ip.x * 0.11 + ip.z * 0.13;
      transformed.x += (sin(uWind * 1.7 + ph) + 0.5 * sin(uWind * 3.1 + ph * 1.7)) * ${amp.toFixed(3)} * hf * ${heightScale.toFixed(1)};
      transformed.z += cos(uWind * 1.3 + ph) * ${amp.toFixed(3)} * 0.7 * hf * ${heightScale.toFixed(1)};`,
    );
  };
  return mat;
}

/** world-space brick + plaster detail for building walls */
export function wallify(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = "varying vec3 vWP;\nvarying vec3 vWN;\n" + sh.vertexShader
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);")
    sh.fragmentShader = "varying vec3 vWP;\nvarying vec3 vWN;\n" + sh.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      {
        float h = abs(vWN.x) > abs(vWN.z) ? vWP.z : vWP.x;
        vec2 uv = abs(vWN.y) > 0.6 ? vWP.xz : vec2(h, vWP.y);
        float row = floor(uv.y / 0.21);
        float bxp = uv.x / 0.44 + mod(row, 2.0) * 0.5;
        vec2 cell = vec2(floor(bxp), row);
        float rnd = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        float mortar = step(fract(uv.y / 0.21), 0.09) + step(fract(bxp), 0.045);
        float fine = fract(sin(dot(floor(vWP * 9.0), vec3(12.9, 78.2, 37.7))) * 43758.5);
        float brick = abs(vWN.y) > 0.6 ? 0.0 : 1.0;
        diffuseColor.rgb *= 1.0 - brick * (0.16 * min(mortar, 1.0) + 0.07 * rnd) - 0.05 * fine;
        diffuseColor.rgb *= 1.0 - 0.18 * smoothstep(1.2, 0.0, vWP.y - ${"0.0"}) * 0.0;
      }`,
    );
  };
  return mat;
}

/** darker at the bottom / lighter at the top vertex colours */
export function shade(g: THREE.BufferGeometry, y0: number, y1: number, lo = 0.55, hi = 1.15) {
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
    const v = lo + (hi - lo) * t * (0.9 + 0.2 * hash(p.getX(i), p.getY(i), p.getZ(i)));
    c[i * 3] = v; c[i * 3 + 1] = v; c[i * 3 + 2] = v;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

/** lumpy foliage blob */
export function blob(r: number, x: number, y: number, z: number) {
  const g = new THREE.IcosahedronGeometry(r, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const n = 1 + (hash(p.getX(i) * 2.1, p.getY(i) * 2.1, p.getZ(i) * 2.1) - 0.5) * 0.38;
    p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.85, p.getZ(i) * n);
  }
  g.translate(x, y, z);
  g.computeVertexNormals();
  return g;
}

function grassTexture() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 26; i++) {
    const x = 6 + Math.random() * 116;
    const h = 60 + Math.random() * 62;
    const w = 3 + Math.random() * 4;
    const gr = g.createLinearGradient(0, 128, 0, 128 - h);
    gr.addColorStop(0, "#2d4a1c");
    gr.addColorStop(1, "#9bc24f");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x - w, 128);
    g.quadraticCurveTo(x - w * 0.3 + (Math.random() - 0.5) * 22, 128 - h * 0.55, x + (Math.random() - 0.5) * 26, 128 - h);
    g.quadraticCurveTo(x + w * 0.3 + (Math.random() - 0.5) * 22, 128 - h * 0.55, x + w, 128);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** swaying grass tufts scattered on dry land, away from buildings */
export function buildGrass(terrain: Terrain, rng: () => number, count: number, avoid: { x: number; z: number }[]) {
  const quads: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const q = new THREE.PlaneGeometry(0.85, 0.5);
    q.translate(0, 0.25, 0);
    q.rotateY((i * Math.PI) / 3);
    quads.push(q);
  }
  const geo = mergeGeometries(quads)!;
  const mat = windify(new THREE.MeshStandardMaterial({ map: grassTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }), 0.04, 0.5);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  let n = 0;
  const lim = terrain.size / 2 - 8;
  for (let tries = 0; n < count && tries < count * 4; tries++) {
    const x = (rng() * 2 - 1) * lim;
    const z = (rng() * 2 - 1) * lim;
    const h = terrain.height(x, z);
    if (h < terrain.water + 0.7) continue;
    if (avoid.some((b) => Math.abs(b.x - x) < 7 && Math.abs(b.z - z) < 6.5)) continue;
    const s = 0.6 + rng() * 0.5;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28);
    m4.compose(new THREE.Vector3(x, h - 0.05, z), q, new THREE.Vector3(s, s * (0.8 + rng() * 0.5), s));
    mesh.setMatrixAt(n, m4);
    const v = 0.75 + rng() * 0.5;
    mesh.setColorAt(n, col.setRGB(v, v * (0.95 + rng() * 0.1), v * 0.8));
    n++;
  }
  mesh.count = n;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------- flora: coconut, banana, bushes, broadleaf ----------------
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
function paint(g0: THREE.BufferGeometry, hex: number, y0: number, y1: number, lo = 0.6, hi = 1.15) {
  const g = ni(g0);
  g.deleteAttribute("uv");
  g.computeVertexNormals();
  const p = g.attributes.position;
  const base = new THREE.Color(hex);
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
    const v = (lo + (hi - lo) * t) * (0.92 + 0.16 * hash(p.getX(i), p.getY(i), p.getZ(i)));
    c[i * 3] = base.r * v; c[i * 3 + 1] = base.g * v; c[i * 3 + 2] = base.b * v;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
/** curved leaf strip along +z, rising then drooping */
function leaf(len: number, wid: number, droop: number, rise: number) {
  const pos: number[] = [], idx: number[] = [];
  const N = 7;
  for (let i = 0; i <= N; i++) {
    const t = i / N, w = wid * Math.sin(Math.PI * (0.1 + 0.85 * t)) * (1 - 0.2 * t);
    const y = rise * t - droop * t * t;
    pos.push(-w, y, t * len, w, y, t * len);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
const fan = (mk: () => THREE.BufferGeometry, n: number, tilt: number, at: [number, number, number]) =>
  Array.from({ length: n }, (_, i) => {
    const g = mk();
    g.rotateX(-tilt * (0.8 + 0.4 * hash(i, 1, 2)));
    g.rotateY((i / n) * Math.PI * 2 + hash(i, 3, 4) * 0.4);
    g.translate(...at);
    return g;
  });

function coconutGeo() {
  const H = 9.5;
  const t = new THREE.CylinderGeometry(0.17, 0.32, H, 7, 10, true);
  t.translate(0, H / 2, 0);
  const p = t.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) / H; p.setX(i, p.getX(i) + k * k * 2.3 + Math.sin(p.getY(i) * 5) * 0.015); }
  const parts = [paint(t, 0x8a6a46, 0, H, 0.75, 1.1), ...fan(() => paint(leaf(4.4, 0.55, 2.2, 1.0), 0x3f8a3c, -2, 2, 0.8, 1.2), 11, 0.3, [2.3, H, 0])];
  for (let i = 0; i < 3; i++) { const n = new THREE.SphereGeometry(0.2, 6, 5); n.translate(2.3 + (i - 1) * 0.25, H - 0.3, (i % 2) * 0.2); parts.push(paint(n, 0x5a7a2a, H - 1, H, 0.9, 1.1)); }
  return mergeGeometries(parts)!;
}
function bananaGeo() {
  const t = new THREE.CylinderGeometry(0.1, 0.16, 1.5, 6, 1, true);
  t.translate(0, 0.75, 0);
  return mergeGeometries([paint(t, 0x8fb04a, 0, 1.5, 0.8, 1.1), ...fan(() => paint(leaf(2.6, 0.62, 1.3, 1.0), 0x5aa63a, -1, 1.5, 0.8, 1.2), 7, 0.55, [0, 1.5, 0])])!;
}
function bushGeo() {
  return mergeGeometries([blob(0.7, 0, 0.55, 0), blob(0.55, 0.6, 0.45, 0.2), blob(0.5, -0.5, 0.45, -0.25)].map((g) => paint(g, 0x3c7a30, 0, 1.2, 0.6, 1.2)))!;
}
function broadleafGeo() {
  const t = new THREE.CylinderGeometry(0.28, 0.5, 5, 7, 4, true);
  t.translate(0, 2.5, 0);
  const cr = [blob(2.3, 0, 6.2, 0), blob(1.8, 1.9, 5.6, 0.8), blob(1.8, -1.8, 5.8, -0.8), blob(1.6, 0.4, 7.6, 0.4), blob(1.5, 0.5, 5.4, -2)].map((g) => paint(g, 0x3f7d33, 3.5, 9, 0.55, 1.2));
  return mergeGeometries([paint(t, 0x5f4630, 0, 5, 0.7, 1.1), ...cr])!;
}

function cactusGeo() {
  const cyl = (rt: number, rb: number, h: number) => new THREE.CylinderGeometry(rt, rb, h, 8, 1, false);
  const parts: THREE.BufferGeometry[] = [];
  const t = cyl(0.3, 0.38, 3.6); t.translate(0, 1.8, 0); parts.push(paint(t, 0x4f8a3c, 0, 3.6, 0.8, 1.1));
  const topCap = new THREE.SphereGeometry(0.3, 8, 6); topCap.translate(0, 3.6, 0); parts.push(paint(topCap, 0x5a9a44, 3, 4, 0.9, 1.1));
  for (const [s, y, up] of [[1, 1.7, 1.0], [-1, 2.3, 0.8]] as const) {
    const h = cyl(0.2, 0.2, 0.9); h.rotateZ(Math.PI / 2); h.translate(s * 0.62, y, 0); parts.push(paint(h, 0x4f8a3c, 0, 4, 0.9, 1.05));
    const v = cyl(0.19, 0.2, up); v.translate(s * 1.05, y + up / 2, 0); parts.push(paint(v, 0x56963f, 0, 4, 0.9, 1.1));
  }
  return mergeGeometries(parts)!;
}
function dryBushGeo() {
  return mergeGeometries([blob(0.55, 0, 0.35, 0), blob(0.42, 0.45, 0.28, 0.15), blob(0.38, -0.4, 0.25, -0.2)].map((g) => paint(g, 0x9a8a52, 0, 0.9, 0.7, 1.15)))!;
}
function rockGeo() {
  return mergeGeometries([blob(0.9, 0, 0.45, 0), blob(0.55, 0.9, 0.3, 0.2), blob(0.45, -0.7, 0.25, -0.3)].map((g) => paint(g, 0x8a7a6a, 0, 1.2, 0.65, 1.2)))!;
}

export function buildFlora(terrain: Terrain, rng: () => number, avoid: { x: number; z: number }[], mapId: string, quality: "high" | "low") {
  const group = new THREE.Group();
  const palmy = mapId === "neon" || mapId === "coxs";
  const q = quality === "high" ? 1 : 0.5;
  const kinds: [THREE.BufferGeometry, number, number, number][] =
    mapId === "desert"
      ? [[cactusGeo(), 130 * q, 0.004, 3.6], [dryBushGeo(), 210 * q, 0.012, 1.1], [rockGeo(), 100 * q, 0, 1], [coconutGeo(), 40 * q, 0.03, 9.5]]
      : [
          [coconutGeo(), (palmy ? 170 : 40) * q, 0.03, 9.5],
          [bananaGeo(), 70 * q, 0.05, 2.5],
          [bushGeo(), 190 * q, 0.015, 1.2],
          [broadleafGeo(), (palmy ? 30 : 120) * q, 0.01, 9],
        ];
  const lim = terrain.size / 2 - 10;
  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const col = new THREE.Color();
  for (const [geo, count, amp, H] of kinds) {
    const mat = windify(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }), amp, H);
    const mesh = new THREE.InstancedMesh(geo, mat, Math.ceil(count));
    let n = 0;
    for (let tries = 0; n < count && tries < count * 8; tries++) {
      const x = (rng() * 2 - 1) * lim, z = (rng() * 2 - 1) * lim, h = terrain.height(x, z);
      if (h < terrain.water + 0.9 || avoid.some((b) => Math.abs(b.x - x) < 8 && Math.abs(b.z - z) < 7.5)) continue;
      const s = 0.8 + rng() * 0.55;
      quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28);
      m4.compose(new THREE.Vector3(x, h - 0.1, z), quat, new THREE.Vector3(s, s * (0.9 + rng() * 0.3), s));
      mesh.setMatrixAt(n, m4);
      const v = 0.85 + rng() * 0.3;
      mesh.setColorAt(n, col.setRGB(v, v * (0.95 + rng() * 0.1), v * 0.92));
      n++;
    }
    mesh.count = n;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}
