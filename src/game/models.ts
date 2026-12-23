import * as THREE from "three";
import { instance, ready } from "./realchar";
import { LVL_COLOR, type WeaponDef } from "./data";
import type { LootItem } from "./types";

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function stdMat(color: number, rough = 0.65, metal = 0.15) {
  const k = `${color}-${rough}-${metal}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    matCache.set(k, m);
  }
  return m;
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);

export function bx(w: number, h: number, d: number, x: number, y: number, z: number, color: number, rough = 0.65, metal = 0.15) {
  const m = new THREE.Mesh(boxGeo, stdMat(color, rough, metal));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** cylinder along Z axis */
function cylZ(r: number, len: number, x: number, y: number, z: number, color: number, metal = 0.5) {
  const m = new THREE.Mesh(cylGeo, stdMat(color, 0.4, metal));
  m.scale.set(r, len, r);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** Procedural weapon, barrel pointing to -Z, origin near the grip */
export function buildGun(def: WeaponDef): THREE.Group {
  const g = new THREE.Group();
  const L = def.len;
  const dark = 0x1f2227;
  const c = def.color;
  const maxZoom = Math.max(...def.scopes);
  switch (def.cls) {
    case "fist":
      break;
    case "pistol":
    case "revolver": {
      g.add(bx(0.034, 0.045, L, 0, 0.03, -L / 2, c, 0.35, 0.6));
      g.add(bx(0.03, 0.09, 0.04, 0, -0.03, -0.01, dark));
      if (def.cls === "revolver") g.add(cylZ(0.03, 0.07, 0, 0.025, -0.1, 0x777c84));
      else g.add(bx(0.026, 0.05, 0.03, 0, -0.07, -0.02, dark));
      break;
    }
    case "smg": {
      g.add(bx(0.05, 0.07, L * 0.7, 0, 0.03, -L * 0.35, c, 0.4, 0.5));
      g.add(cylZ(0.012, L * 0.4, 0, 0.035, -L * 0.85, dark));
      g.add(bx(0.03, 0.09, 0.04, 0, -0.04, 0.0, dark));
      g.add(bx(0.03, 0.16, 0.04, 0, -0.1, -L * 0.45, dark));
      g.add(bx(0.03, 0.05, 0.16, 0, 0.0, 0.1, dark));
      break;
    }
    case "shotgun": {
      g.add(bx(0.055, 0.07, L * 0.35, 0, 0.03, -L * 0.15, c, 0.7, 0.2));
      g.add(cylZ(0.016, L * 0.75, 0, 0.045, -L * 0.6, 0x2a2d33));
      g.add(cylZ(0.02, L * 0.4, 0, 0.0, -L * 0.55, c, 0.2));
      g.add(bx(0.045, 0.09, 0.28, 0, -0.01, 0.2, c, 0.8, 0.1));
      g.add(bx(0.03, 0.08, 0.04, 0, -0.05, 0.0, dark));
      break;
    }
    case "crossbow": {
      g.add(bx(0.04, 0.05, L * 0.9, 0, 0.02, -L * 0.4, c, 0.8, 0.1));
      g.add(bx(0.5, 0.018, 0.03, 0, 0.04, -L * 0.8, 0x2b2b2b));
      g.add(bx(0.03, 0.08, 0.04, 0, -0.04, 0.0, dark));
      g.add(bx(0.012, 0.012, L * 0.7, 0, 0.05, -L * 0.5, 0xbbbbbb, 0.3, 0.8));
      break;
    }
    default: {
      // ar, lmg, dmr, sniper
      const heavy = def.cls === "lmg";
      g.add(bx(0.055, 0.075, L * 0.5, 0, 0.03, -L * 0.25, c, 0.4, 0.5));
      g.add(cylZ(0.014, L * 0.6, 0, 0.04, -L * 0.7, dark));
      g.add(bx(0.05, 0.08, L * 0.3, 0, 0.0, L * 0.13, c, 0.8, 0.1));
      g.add(bx(0.03, 0.09, 0.04, 0, -0.05, -0.02, dark));
      g.add(bx(heavy ? 0.1 : 0.035, heavy ? 0.12 : 0.14, 0.07, 0, heavy ? -0.1 : -0.1, -L * 0.28, dark));
      if (def.cls === "sniper") {
        g.add(bx(0.03, 0.05, 0.1, 0, -0.04, -L * 0.75, dark)); // bipod
      }
      break;
    }
  }
  if (maxZoom > 1 && def.cls !== "crossbow") {
    const sl = 0.09 + Math.min(0.14, maxZoom * 0.012);
    g.add(cylZ(0.022, sl, 0, 0.1, -L * 0.3, 0x15171a, 0.6));
    g.add(cylZ(0.03, 0.035, 0, 0.1, -L * 0.3 - sl / 2, 0x15171a, 0.6));
    g.add(bx(0.015, 0.04, 0.02, 0, 0.075, -L * 0.3 - 0.02, dark));
  } else if (def.cls === "crossbow" && maxZoom > 1) {
    g.add(cylZ(0.018, 0.14, 0, 0.085, -L * 0.3, 0x15171a, 0.6));
  }
  g.userData.muzzle = new THREE.Vector3(0, 0.035, -L - 0.02);
  return g;
}

export interface CharRig {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  helmet: THREE.Mesh;
  vest: THREE.Mesh;
  flash: THREE.Mesh;
  mount: THREE.Group;
  gunId: string | null;
  gun: THREE.Group | null;
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  cur?: string;
}

const sphereGeo = new THREE.SphereGeometry(1, 12, 10);
const halfGeo = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffc85a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

const capGeo = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 10);
const part = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rough = 0.75, metal = 0.05) => {
  const m = new THREE.Mesh(g, stdMat(color, rough, metal));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
};

export interface Look { hair: number; style: string; build: number }
export function buildCharacter(shirt: number, pants: number, skin: number, look?: Look): CharRig {
  const group = new THREE.Group();
  const BOOT = 0x1d1d1f;
  const mkLeg = (x: number) => {
    const p = new THREE.Group();
    p.position.set(x, 0.92, 0);
    p.add(part(capGeo(0.095, 0.3), pants, 0, -0.22, 0));
    const shin = new THREE.Group();
    shin.position.set(0, -0.43, 0);
    shin.add(part(capGeo(0.075, 0.3), pants, 0, -0.2, 0));
    shin.add(part(new THREE.BoxGeometry(0.17, 0.14, 0.3), BOOT, 0, -0.4, -0.04, 0.6));
    shin.add(part(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 10), BOOT, 0, -0.3, 0, 0.6));
    p.add(shin);
    p.userData.shin = shin;
    group.add(p);
    return p;
  };
  const legL = mkLeg(-0.11);
  const legR = mkLeg(0.11);
  group.add(part(new THREE.BoxGeometry(0.4, 0.2, 0.24), pants, 0, 0.96, 0));
  const torso = part(capGeo(0.2, 0.2), shirt, 0, 1.2, 0);
  torso.scale.set(1.2, 1, 0.78);
  group.add(torso);
  group.add(part(new THREE.CylinderGeometry(0.235, 0.235, 0.07, 14), 0x2b2b2b, 0, 1.01, 0, 0.5, 0.3));
  const pack = part(new THREE.BoxGeometry(0.34, 0.42, 0.16), 0x4a4f3a, 0, 1.22, 0.2, 0.9);
  group.add(pack);
  const mkArm = (x: number) => {
    const a = new THREE.Group();
    a.position.set(x, 1.4, 0);
    a.add(part(new THREE.SphereGeometry(0.085, 10, 8), shirt, 0, 0, 0));
    a.add(part(capGeo(0.065, 0.2), shirt, 0, -0.17, 0));
    const el = new THREE.Group();
    el.position.set(0, -0.32, 0);
    el.add(part(capGeo(0.055, 0.17), skin, 0, -0.14, 0, 0.8, 0));
    el.add(part(new THREE.SphereGeometry(0.06, 10, 8), 0x22262a, 0, -0.29, 0, 0.6));
    el.rotation.x = -0.3;
    a.add(el);
    a.userData.elbow = el;
    group.add(a);
    return a;
  };
  const armL = mkArm(-0.3);
  const armR = mkArm(0.3);
  group.add(part(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), skin, 0, 1.46, 0, 0.8, 0));
  const head = new THREE.Mesh(sphereGeo, stdMat(skin, 0.7, 0));
  head.scale.set(0.115, 0.14, 0.125);
  head.position.set(0, 1.6, 0);
  head.castShadow = true;
  group.add(head);
  const hc = look?.hair ?? 0x1c1612;
  const sc = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, r = 0.7) => {
    const o = part(g, c, x, y, z, r, 0);
    o.scale.set(sx, sy, sz);
    group.add(o);
    return o;
  };
  sc(sphereGeo, skin, 0, 1.545, -0.012, 0.092, 0.085, 0.1);
  sc(sphereGeo, skin, 0, 1.585, -0.126, 0.016, 0.026, 0.02);
  for (const ex of [-1, 1]) {
    sc(sphereGeo, skin, ex * 0.118, 1.6, 0, 0.014, 0.03, 0.022);
    sc(sphereGeo, 0xf2f2ee, ex * 0.045, 1.613, -0.106, 0.022, 0.014, 0.012, 0.3);
    sc(sphereGeo, 0x1a1210, ex * 0.045, 1.613, -0.117, 0.011, 0.011, 0.006, 0.2);
    sc(boxGeo, hc, ex * 0.045, 1.642, -0.113, 0.052, 0.008, 0.01, 0.9).rotation.z = ex * -0.12;
  }
  sc(boxGeo, 0x8a3b3b, 0, 1.54, -0.114, 0.05, 0.008, 0.01, 0.5);
  const style = look?.style ?? "short";
  const hair = new THREE.Mesh(halfGeo, stdMat(style === "cap" ? 0x1d3a5c : hc, 0.9, 0));
  hair.scale.set(0.125, style === "long" ? 0.15 : 0.13, 0.135);
  hair.position.set(0, 1.608, 0.005);
  group.add(hair);
  if (style === "pony") sc(sphereGeo, hc, 0, 1.58, 0.16, 0.04, 0.12, 0.04).rotation.x = -0.4;
  if (style === "long") sc(sphereGeo, hc, 0, 1.46, 0.07, 0.125, 0.2, 0.07);
  if (style === "cap") sc(boxGeo, 0x1d3a5c, 0, 1.63, -0.15, 0.2, 0.012, 0.11, 0.8);
  const helmet = new THREE.Mesh(halfGeo, stdMat(0x4b83c3, 0.45, 0.3));
  helmet.scale.set(0.16, 0.15, 0.17);
  helmet.position.set(0, 1.62, 0);
  helmet.castShadow = true;
  helmet.visible = false;
  group.add(helmet);
  const vest = bx(0.5, 0.4, 0.3, 0, 1.2, 0, 0x4b83c3, 0.8, 0.1);
  vest.visible = false;
  group.add(vest);
  const mount = new THREE.Group();
  mount.position.set(0.1, 1.2, -0.32);
  group.add(mount);
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), flashMat);
  flash.visible = false;
  if (look) group.scale.setScalar(look.build);
  const rig: CharRig = { group, legL, legR, armL, armR, helmet, vest, flash, mount, gunId: null, gun: null };
  const real = !look && ready("Soldier") ? instance("Soldier", shirt) : null;
  if (real) {
    for (const c of group.children) if (c !== mount && c !== helmet && c !== vest) c.visible = false;
    mount.position.set(0.16, 1.18, -0.4);
    group.add(real.root);
    rig.mixer = real.mixer;
    rig.actions = real.actions;
  }
  return rig;
}

export function setCharGun(r: CharRig, def: WeaponDef | null) {
  const id = def && def.cls !== "fist" ? def.id : null;
  if (r.gunId === id) return;
  if (r.gun) r.mount.remove(r.gun);
  r.gun = null;
  r.gunId = id;
  if (def && id) {
    const g = buildGun(def);
    r.mount.add(g);
    const m = g.userData.muzzle as THREE.Vector3;
    r.flash.position.copy(m);
    g.add(r.flash);
    r.gun = g;
    r.armR.rotation.x = -1.35;
    r.armL.rotation.x = -1.25;
    r.armL.rotation.z = 0.35;
    r.armR.rotation.z = -0.15;
  } else {
    r.armR.rotation.set(0, 0, 0);
    r.armL.rotation.set(0, 0, 0);
  }
}

export function setCharArmor(r: CharRig, helm: number, vest: number) {
  r.helmet.visible = helm > 0;
  if (helm > 0) (r.helmet.material as THREE.MeshStandardMaterial) = stdMat(LVL_COLOR[helm], 0.45, 0.3);
  r.vest.visible = vest > 0;
  if (vest > 0) (r.vest.material as THREE.MeshStandardMaterial) = stdMat(LVL_COLOR[vest], 0.8, 0.1);
}

export interface CrateRig {
  group: THREE.Group;
  lid: THREE.Group;
}

export function buildCrate(air: boolean): CrateRig {
  const group = new THREE.Group();
  const s = air ? 1.5 : 1;
  const body = air ? 0xd2541f : 0x8a5a2b;
  const band = air ? 0xf2f2f2 : 0x3b3b3b;
  group.add(bx(1.0 * s, 0.55 * s, 0.7 * s, 0, 0.275 * s, 0, body, 0.8, 0.05));
  group.add(bx(1.02 * s, 0.57 * s, 0.1 * s, 0, 0.285 * s, -0.2 * s, band, 0.6, 0.3));
  group.add(bx(1.02 * s, 0.57 * s, 0.1 * s, 0, 0.285 * s, 0.2 * s, band, 0.6, 0.3));
  const lid = new THREE.Group();
  lid.position.set(0, 0.55 * s, -0.35 * s);
  lid.add(bx(1.02 * s, 0.1 * s, 0.72 * s, 0, 0.05 * s, 0.36 * s, body, 0.8, 0.05));
  lid.add(bx(0.12 * s, 0.12 * s, 0.74 * s, -0.25 * s, 0.06 * s, 0.36 * s, band, 0.6, 0.3));
  lid.add(bx(0.12 * s, 0.12 * s, 0.74 * s, 0.25 * s, 0.06 * s, 0.36 * s, band, 0.6, 0.3));
  group.add(lid);
  return { group, lid };
}

export function buildParachute(c1 = 0xe03a2a, c2 = 0xf0a020, base = 0xf4f0e6): THREE.Group {
  const g = new THREE.Group();
  const mk = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, side: THREE.DoubleSide });
  const canopy = new THREE.Mesh(halfGeo, mk(base));
  canopy.scale.set(3.4, 2.0, 3.4);
  canopy.position.y = 4.2;
  canopy.castShadow = true;
  g.add(canopy);
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(1.01, 6, 8, (i * Math.PI) / 4, Math.PI / 6, 0, Math.PI / 2), mk(i % 2 ? c1 : c2));
    p.scale.set(3.42, 2.02, 3.42);
    p.position.y = 4.2;
    g.add(p);
  }
  const lineMat = new THREE.LineBasicMaterial({ color: 0xe6e6e6 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(Math.cos(a) * 3.3, 4.2, Math.sin(a) * 3.3), new THREE.Vector3(0, 0.9, 0)]), lineMat));
  }
  return g;
}

export function tintGun(gun: THREE.Object3D, hex: number) {
  if (!hex) return;
  const tc = new THREE.Color(hex);
  gun.traverse((o) => {
    const me = o as THREE.Mesh;
    if (!me.isMesh) return;
    const mat = (me.material as THREE.MeshStandardMaterial).clone();
    if (mat.color && mat.color.r + mat.color.g + mat.color.b < 1.4) {
      mat.color.lerp(tc, 0.75);
      mat.emissive = tc.clone().multiplyScalar(0.18);
    }
    me.material = mat;
  });
}

export function buildPlane(): THREE.Group {
  const g = new THREE.Group();
  const white = 0xeef1f4, blue = 0x1d6f8a;
  const add = (m: THREE.Mesh) => { g.add(m); return m; };
  const body = add(new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 22, 18), stdMat(white, 0.4, 0.3)));
  body.rotation.x = Math.PI / 2;
  const belly = add(new THREE.Mesh(new THREE.CylinderGeometry(2.03, 2.03, 22, 18, 1, false, Math.PI * 0.55, Math.PI * 0.9), stdMat(blue, 0.4, 0.3)));
  belly.rotation.x = Math.PI / 2;
  const nose = add(new THREE.Mesh(new THREE.ConeGeometry(2.0, 5.5, 18), stdMat(white, 0.4, 0.3)));
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -13.7;
  const tail = add(new THREE.Mesh(new THREE.ConeGeometry(2.0, 8, 18), stdMat(white, 0.4, 0.3)));
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(1, 1, 0.6);
  tail.position.set(0, 0.5, 15);
  g.add(bx(2.7, 0.55, 1.6, 0, 1.1, -10, 0x0e1820, 0.1, 0.8));
  g.add(bx(4.05, 0.12, 21, 0, 0.1, 0, 0xff3d9a, 0.4, 0.2), bx(4.07, 0.1, 21, 0, -0.35, 0, 0x19e3ff, 0.4, 0.2));
  g.add(bx(32, 0.5, 4.4, 0, 1.9, -1, 0xd5dade, 0.45, 0.3));
  for (const s of [-1, 1]) g.add(bx(0.5, 0.35, 0.5, s * 15.9, 1.95, -1, s < 0 ? 0xff2d2d : 0x2dff6a, 0.3, 0));
  g.add(bx(11, 0.3, 2.6, 0, 1.6, 14, 0xd5dade, 0.45, 0.3), bx(0.4, 5.2, 3.6, 0, 4.1, 14, 0xff3d9a, 0.45, 0.3));
  g.add(bx(2.6, 0.25, 3.2, 0, -1.7, 13, 0x23262b, 0.6, 0.3), bx(0.1, 1.9, 1.7, -2.03, 0.2, 0, 0x23262b, 0.6, 0.3), bx(0.1, 1.9, 1.7, 2.03, 0.2, 0, 0x23262b, 0.6, 0.3));
  for (const x of [-11, -5.5, 5.5, 11]) {
    const eng = add(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 3.4, 12), stdMat(0x555a60, 0.4, 0.6)));
    eng.rotation.x = Math.PI / 2;
    eng.position.set(x, 1.1, -2.8);
    const prop = bx(0.22, 4.4, 0.12, x, 1.1, -4.7, 0x222222);
    prop.userData.prop = true;
    g.add(prop, bx(0.5, 0.5, 0.5, x, 1.1, -4.55, 0x999999, 0.3, 0.8));
  }
  g.traverse((o) => ((o as THREE.Mesh).castShadow = false));
  return g;
}

const ringGeo = new THREE.RingGeometry(0.35, 0.5, 20);
ringGeo.rotateX(-Math.PI / 2);

export function buildLootMesh(item: Pick<LootItem, "kind" | "lvl" | "tier" | "ammo">, def: WeaponDef | null): THREE.Group {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.name = "inner";
  inner.position.y = 0.55;
  g.add(inner);
  let col = 0xffffff;
  switch (item.kind) {
    case "weapon": {
      if (def) {
        const gun = buildGun(def);
        gun.scale.setScalar(1.4);
        gun.position.z = def.len * 0.7;
        inner.add(gun);
      }
      col = item.tier === 3 ? 0xf5a524 : item.tier === 2 ? 0x9b6cf6 : 0x4b83c3;
      break;
    }
    case "ammo": {
      inner.add(bx(0.32, 0.18, 0.22, 0, 0, 0, 0x555e3a));
      inner.add(bx(0.34, 0.06, 0.24, 0, 0.02, 0, 0xe0b030));
      col = 0xe0b030;
      break;
    }
    case "helmet": {
      const h = new THREE.Mesh(halfGeo, stdMat(LVL_COLOR[item.lvl], 0.4, 0.3));
      h.scale.set(0.24, 0.22, 0.26);
      inner.add(h);
      col = LVL_COLOR[item.lvl];
      break;
    }
    case "vest": {
      inner.add(bx(0.42, 0.46, 0.2, 0, 0, 0, LVL_COLOR[item.lvl], 0.8, 0.1));
      inner.add(bx(0.1, 0.1, 0.22, -0.14, 0.26, 0, 0x2b2b2b));
      inner.add(bx(0.1, 0.1, 0.22, 0.14, 0.26, 0, 0x2b2b2b));
      col = LVL_COLOR[item.lvl];
      break;
    }
    case "med": {
      inner.add(bx(0.36, 0.26, 0.24, 0, 0, 0, 0xf2f2f2));
      inner.add(bx(0.22, 0.07, 0.25, 0, 0, 0, 0xd02828));
      inner.add(bx(0.07, 0.22, 0.25, 0, 0, 0, 0xd02828));
      col = 0xd02828;
      break;
    }
  }
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false }));
  ring.position.y = 0.05;
  ring.scale.setScalar(1.4);
  g.add(ring);
  if (item.tier >= 3 || item.lvl >= 3) {
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 6, 6, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    beam.position.y = 3;
    g.add(beam);
  }
  return g;
}
