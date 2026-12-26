import * as THREE from "three";
import { AMMO_LABEL, AMMO_PACK, BOT_NAMES, HELM_DUR, HELM_RED, LVL_NAME, MAPS, VEST_DUR, VEST_RED, W, type AmmoType, type MapDef, type WeaponDef } from "./data";
import { buildWorld, type DoorObj, type World } from "./world";
import { mkBox, moveBody, surfaceAt, type Body, type Box } from "./colliders";
import { buildCharacter, buildCrate, buildGun, buildLootMesh, buildParachute, buildPlane, bx, tintGun, type CharRig } from "./models";
import { findBones, placeGun, poseArms, ready, setAnim } from "./realchar";
import { setPan, engineSound, sfx } from "./sfx";
import { windU } from "./realism";
import { Vehicle } from "./vehicles";
import type { Skins } from "./store";
import { mulberry } from "./terrain";
import type { Actor, Armor, LootItem, LootKind } from "./types";
import { Bot } from "./bots";

export interface HudState {
  phase: "plane" | "fall" | "chute" | "ground" | "dead" | "won";
  hp: number;
  helmet: Armor;
  vest: Armor;
  slots: ({ id: string; name: string; mag: number } | null)[];
  cur: number;
  weaponName: string;
  weaponKind: string;
  isFist: boolean;
  mag: number;
  reserve: number;
  ammoLabel: string;
  zoom: number;
  scopes: number[];
  zoomIdx: number;
  ads: boolean;
  scoped: boolean;
  reticle: boolean;
  reload: number;
  heal: number;
  meds: number;
  alive: number;
  kills: number;
  time: number;
  zoneLabel: string;
  zoneTimer: number;
  zoneOutside: boolean;
  prompt: string;
  threats: { a: number; f: number; hit: boolean }[];
  tags: { x: number; y: number; name: string; hp: number }[];
  dmgn: { x: number; y: number; v: number; head: boolean; f: number }[];
  toasts: string[];
  feed: string[];
  heading: number;
  hit: number;
  hitHead: boolean;
  dmgAng: number | null;
  hurt: number;
  altitude: number;
  airdrop: string;
  mapOpen: boolean;
  swim: boolean;
  fps: number;
}

export interface EndResult {
  won: boolean;
  placement: number;
  kills: number;
  survivalSec: number;
}

export interface GameOptions {
  canvas: HTMLCanvasElement;
  mini: HTMLCanvasElement;
  big: HTMLCanvasElement;
  mapId: string;
  quality: "high" | "low";
  name: string;
  onState: (s: HudState) => void;
  onEnd: (r: EndResult) => void;
  onLock: (locked: boolean) => void;
  gunBonus?: Record<string, number>;
  defense?: number;
  skins?: Skins;
  sens?: number;
  tps?: boolean;
  difficulty?: "easy" | "normal" | "hard";
  testRenderer?: unknown;
}

interface Slot {
  def: WeaponDef;
  mag: number;
  zi: number;
}

export interface Crate {
  id: number;
  kind: "loot" | "air";
  group: THREE.Group;
  lid: THREE.Group;
  x: number;
  y: number;
  z: number;
  opened: boolean;
  openT: number;
  box: Box | null;
  landed: boolean;
  chute: THREE.Group | null;
  pillar: THREE.Mesh | null;
  tier: number;
}

interface PlaneObj {
  group: THREE.Group;
  x: number;
  z: number;
  y: number;
  dx: number;
  dz: number;
  speed: number;
  kind: "start" | "air";
  dropX: number;
  dropZ: number;
  dropped: boolean;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
}

interface Tracer {
  line: THREE.Line;
  life: number;
}

const ZONE_PHASES = [
  { wait: 55, shrink: 45, r: 260, dmg: 1.5 },
  { wait: 45, shrink: 40, r: 165, dmg: 2.5 },
  { wait: 40, shrink: 35, r: 95, dmg: 4 },
  { wait: 30, shrink: 30, r: 45, dmg: 6 },
  { wait: 20, shrink: 25, r: 12, dmg: 9 },
];

export class Player implements Actor, Body {
  id = 0;
  name = "";
  isPlayer = true;
  x = 0;
  y = 200;
  z = 0;
  vy = 0;
  yaw = 0;
  pitch = 0;
  hp = 100;
  alive = true;
  helmet: Armor = { lvl: 0, dur: 0 };
  vest: Armor = { lvl: 0, dur: 0 };
  kills = 0;
  grounded = false;
  inWater = false;
  fall = 0;
  phase: HudState["phase"] = "plane";
  slots: (Slot | null)[] = [null, null, null, null, null];
  cur = 0;
  ammo: Record<AmmoType, number> = { "9mm": 0, "5.56": 0, "7.62": 0, "12g": 0, ".44": 0, ".50": 0, bolt: 0 };
  meds = 0;
  vx = 0;
  vz = 0;
  fireCd = 0;
  reload = 0;
  heal = 0;
  swap = 0;
  adsT = 0;
  bloom = 0;
  camY = 0;
  stepT = 0;
  chute = false;
  jumpTime = 0;
}

const DIFF = {
  easy: { skill: 0.55, react: 0.5, dmg: 0.5, speed: 0.8, hunt: 3 },
  normal: { skill: 0.75, react: 0.3, dmg: 0.7, speed: 0.9, hunt: 5 },
  hard: { skill: 1, react: 0, dmg: 1, speed: 1, hunt: 8 },
};

export class Game {
  get diff() {
    return DIFF[this.opts.difficulty ?? "normal"];
  }
  opts: GameOptions;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  vScene = new THREE.Scene();
  vCam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
  vm = new THREE.Group();
  vmGun: THREE.Group | null = null;
  vmFlash: THREE.Mesh;
  vmFlashT = 0;
  vmKick = 0;
  flashLight = new THREE.PointLight(0xffc070, 0, 14, 2);
  world: World;
  map: MapDef;
  terrain: World["terrain"];
  cols: World["cols"];
  scene: THREE.Scene;
  rng: () => number;
  p = new Player();
  bots: Bot[] = [];
  actors: Actor[] = [];
  loot: LootItem[] = [];
  crates: Crate[] = [];
  planes: PlaneObj[] = [];
  startPlane!: PlaneObj;
  time = 0;
  nextId = 1;
  keys = new Set<string>();
  pressed = new Set<string>();
  mouseDown = false;
  firedThisClick = false;
  locked = false;
  running = true;
  raf = 0;
  lastT = 0;
  hudT = 0;
  mapT = 0;
  fps = 60;
  mapOpen = false;
  doorBase = new Map<DoorObj, number>();
  particles: Particle[] = [];
  tracers: Tracer[] = [];
  toasts: { t: number; text: string }[] = [];
  feed: { t: number; text: string }[] = [];
  hitT = 0;
  hitHead = false;
  hurtT = 0;
  dmgAng: number | null = null;
  dmgAngT = 0;
  mapImg: HTMLCanvasElement;
  lootVisT = 0;
  nextAirdrop = 75;
  airdropCount = 0;
  ended = false;
  endTimer = -1;
  won = false;
  bob = 0;
  zone = { i: 0, state: "wait" as "wait" | "shrink" | "done", timer: 80, cx: 0, cz: 0, r: 600, px: 0, pz: 0, pr: 600, tx: 0, tz: 0, tr: 260, centers: [] as { x: number; z: number }[] };
  zoneAcc = 0;
  private cleanup: (() => void)[] = [];
  private partGeo = new THREE.SphereGeometry(1, 5, 4);
  promptText = "";
  promptAct: (() => void) | null = null;

  constructor(opts: GameOptions) {
    this.opts = opts;
    this.map = MAPS.find((m) => m.id === opts.mapId) ?? MAPS[0];
    this.rng = mulberry((Date.now() & 0xffffff) + 1);
    const hi = opts.quality === "high";
    this.renderer = (opts.testRenderer as THREE.WebGLRenderer | undefined) ?? new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: hi, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? 1.5 : 1));
    this.renderer.shadowMap.enabled = hi;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.autoClear = false;
    this.world = buildWorld(this.map, opts.quality);
    this.scene = this.world.scene;
    this.terrain = this.world.terrain;
    this.cols = this.world.cols;
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1800);
    this.camera.rotation.order = "YXZ";
    this.scene.add(this.camera);
    this.scene.add(this.flashLight);
    for (const d of this.world.doors) this.doorBase.set(d, d.group.rotation.y);
    this.spawnVehicles();
    this.tps = this.opts.tps ?? true;
    if (ready("Soldier")) {
      const r = buildCharacter(0x3d5a80, 0x2b2f3a, 0xc68a62);
      r.helmet.visible = false;
      r.vest.visible = false;
      r.group.traverse((o) => { if ((o as THREE.Bone).isBone && /head$/i.test(o.name)) this.selfHead = o; });
      this.selfRig = r;
      this.bones = findBones(r.group);
      this.scene.add(r.group);
    }

    // viewmodel scene
    this.vScene.add(new THREE.HemisphereLight(0xffffff, 0x666655, 1.6));
    const vl = new THREE.DirectionalLight(0xffffff, 2);
    vl.position.set(1, 2, 1);
    this.vScene.add(vl);
    this.vScene.add(this.vm);
    this.vmFlash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.vmFlash.visible = false;

    this.mapImg = this.buildMapImage();
    this.resize();
    this.bindInput();
    this.initMatch();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  // ===================== setup =====================
  private initMatch() {
    const p = this.p;
    p.id = this.nextId++;
    p.name = this.opts.name || "খেলোয়াড়";
    p.slots[0] = { def: W.fist, mag: 0, zi: 0 };
    this.actors.push(p);
    const ang = this.rng() * Math.PI * 2;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const off = (this.rng() - 0.5) * 240;
    const half = this.terrain.size / 2 + 150;
    const g = buildPlane();
    this.scene.add(g);
    this.startPlane = {
      group: g,
      x: -dx * half - dz * off,
      z: -dz * half + dx * off,
      y: 175,
      dx,
      dz,
      speed: 32,
      kind: "start",
      dropX: 0,
      dropZ: 0,
      dropped: true,
    };
    this.planes.push(this.startPlane);
    p.yaw = Math.atan2(-dx, -dz);
    p.x = this.startPlane.x;
    p.z = this.startPlane.z;
    p.y = this.startPlane.y;

    for (let i = 0; i < 29; i++) {
      const b = new Bot(this, this.nextId++, BOT_NAMES[i % BOT_NAMES.length], 2 + this.rng() * 26);
      this.bots.push(b);
      this.actors.push(b);
    }
    // zone centres
    let cx = 0;
    let cz = 0;
    let pr = 420;
    for (const ph of ZONE_PHASES) {
      const maxOff = Math.max(0, pr - ph.r) * 0.8;
      const a = this.rng() * Math.PI * 2;
      const d = Math.sqrt(this.rng()) * maxOff;
      cx += Math.cos(a) * d;
      cz += Math.sin(a) * d;
      this.zone.centers.push({ x: cx, z: cz });
      pr = ph.r;
    }
    this.zone.tx = this.zone.centers[0].x;
    this.zone.tz = this.zone.centers[0].z;
    this.zone.tr = ZONE_PHASES[0].r;
    this.zone.timer = 85;

    // loot
    for (const s of this.world.lootSpots) {
      if (this.rng() < 0.8) {
        const r = this.rollLoot(1);
        this.spawnLoot(r.kind, s.x + (this.rng() - 0.5) * 0.6, s.y, s.z + (this.rng() - 0.5) * 0.6, r);
        if (this.rng() < 0.35) {
          const r2 = this.rollLoot(1);
          this.spawnLoot(r2.kind, s.x + 0.7, s.y, s.z + 0.5, r2);
        }
      }
    }
    for (const s of this.world.crateSpots) this.spawnCrate(s.x, s.y, s.z, 2);
    // scattered outdoor crates
    for (let i = 0; i < 14; i++) {
      const x = (this.rng() * 2 - 1) * 330;
      const z = (this.rng() * 2 - 1) * 330;
      const h = this.terrain.height(x, z);
      if (h > 1.5) this.spawnCrate(x, h, z, 2);
    }
    for (let i = 0; i < 60; i++) {
      const x = (this.rng() * 2 - 1) * 340;
      const z = (this.rng() * 2 - 1) * 340;
      const h = this.terrain.height(x, z);
      if (h > 1.5) {
        const r = this.rollLoot(1);
        this.spawnLoot(r.kind, x, h, z, r);
      }
    }
    this.selectSlot(0, true);
    this.toast("প্লেন উড়ছে — F চেপে ঝাঁপ দিন!");
  }

  // ===================== loot =====================
  rollLoot(tier: number): { kind: LootKind; wid?: string; ammo?: AmmoType; amount: number; lvl: number; tier: number } {
    const r = this.rng();
    const pick = <T,>(a: T[]) => a[Math.floor(this.rng() * a.length)];
    if (r < 0.3) {
      let pool = ["sparrow", "viper", "jackal", "thunderclap", "boulder"];
      if (tier >= 2) pool = ["tiger", "hailstorm", "falcon", "mosquito", "kestrel", "jackal", "boulder"];
      if (tier >= 3) pool = ["bison", "heron", "hawk", "kestrel", "falcon"];
      else if (this.rng() < 0.22) pool = ["tiger", "hailstorm", "falcon", "mosquito", "kestrel"];
      const wid = pick(pool);
      return { kind: "weapon", wid, amount: 1, lvl: 0, tier: W[wid].tier };
    }
    if (r < 0.62) {
      const a = pick(["9mm", "5.56", "7.62", "12g", ".44", "bolt", "5.56", "9mm", "7.62"] as AmmoType[]);
      return { kind: "ammo", ammo: a, amount: AMMO_PACK[a], lvl: 0, tier: 1 };
    }
    if (r < 0.74) return { kind: "helmet", lvl: this.rng() < 0.6 ? 1 : this.rng() < 0.85 ? 2 : 3, amount: 1, tier: 1 };
    if (r < 0.86) return { kind: "vest", lvl: this.rng() < 0.6 ? 1 : this.rng() < 0.85 ? 2 : 3, amount: 1, tier: 1 };
    return { kind: "med", amount: 1, lvl: 0, tier: 1 };
  }

  spawnLoot(kind: LootKind, x: number, y: number, z: number, o: { wid?: string; ammo?: AmmoType; amount: number; lvl: number; tier: number }) {
    const def = o.wid ? W[o.wid] : null;
    let label = "";
    if (kind === "weapon" && def) label = `${def.name} (${def.kind})`;
    else if (kind === "ammo" && o.ammo) label = `${AMMO_LABEL[o.ammo]} গুলি ×${o.amount}`;
    else if (kind === "helmet") label = `হেলমেট ${LVL_NAME[o.lvl]}`;
    else if (kind === "vest") label = `বুলেটপ্রুফ ভেস্ট ${LVL_NAME[o.lvl]}`;
    else label = "মেডকিট";
    const mesh = buildLootMesh({ kind, lvl: o.lvl, tier: o.tier, ammo: o.ammo }, def);
    mesh.position.set(x, y, z);
    mesh.visible = false;
    this.scene.add(mesh);
    const item: LootItem = { id: this.nextId++, kind, wid: o.wid, ammo: o.ammo, amount: o.amount, lvl: o.lvl, x, y, z, mesh, taken: false, label, tier: o.tier };
    this.loot.push(item);
    return item;
  }

  removeLoot(item: LootItem) {
    item.taken = true;
    this.scene.remove(item.mesh);
    const i = this.loot.indexOf(item);
    if (i >= 0) this.loot.splice(i, 1);
  }

  dropAt(x: number, y: number, z: number, kind: LootKind, o: { wid?: string; ammo?: AmmoType; amount?: number; lvl?: number; tier?: number }) {
    const a = this.rng() * Math.PI * 2;
    const d = 0.6 + this.rng() * 1.2;
    const px = x + Math.cos(a) * d;
    const pz = z + Math.sin(a) * d;
    const s = surfaceAt(this.terrain, this.cols, px, pz, y + 0.5, 0.2);
    return this.spawnLoot(kind, px, Math.max(s.g, y - 0.3), pz, { wid: o.wid, ammo: o.ammo, amount: o.amount ?? 1, lvl: o.lvl ?? 0, tier: o.tier ?? 1 });
  }

  spawnCrate(x: number, y: number, z: number, tier: number, air = false) {
    const rig = buildCrate(air);
    rig.group.position.set(x, y, z);
    rig.group.rotation.y = this.rng() * Math.PI;
    this.scene.add(rig.group);
    const c: Crate = { id: this.nextId++, kind: air ? "air" : "loot", group: rig.group, lid: rig.lid, x, y, z, opened: false, openT: 0, box: null, landed: !air, chute: null, pillar: null, tier };
    if (!air) this.addCrateBox(c, 0.5, 0.55);
    this.crates.push(c);
    return c;
  }

  private addCrateBox(c: Crate, hw: number, h: number) {
    const box: Box = { x0: c.x - hw, y0: c.y, z0: c.z - hw, x1: c.x + hw, y1: c.y + h, z1: c.z + hw, on: true, stamp: 0 };
    this.cols.add(box);
    c.box = box;
  }

  openCrate(c: Crate) {
    if (c.opened || !c.landed) return;
    c.opened = true;
    sfx.crate();
    if (c.kind === "air") {
      const gunId = ["bison", "heron", "hawk", "kestrel", "falcon"][Math.floor(this.rng() * 5)];
      const gd = W[gunId];
      this.dropAt(c.x, c.y + 0.6, c.z, "weapon", { wid: gunId, tier: 3 });
      if (gd.ammo) {
        this.dropAt(c.x, c.y + 0.6, c.z, "ammo", { ammo: gd.ammo, amount: AMMO_PACK[gd.ammo], tier: 1 });
        this.dropAt(c.x, c.y + 0.6, c.z, "ammo", { ammo: gd.ammo, amount: AMMO_PACK[gd.ammo], tier: 1 });
      }
      this.dropAt(c.x, c.y + 0.6, c.z, "helmet", { lvl: 3, tier: 3 });
      this.dropAt(c.x, c.y + 0.6, c.z, "vest", { lvl: 3, tier: 3 });
      this.dropAt(c.x, c.y + 0.6, c.z, "med", {});
      this.dropAt(c.x, c.y + 0.6, c.z, "med", {});
      const r = this.rollLoot(2);
      this.dropAt(c.x, c.y + 0.6, c.z, r.kind, r);
      if (c.pillar) c.pillar.visible = false;
    } else {
      const n = 3 + Math.floor(this.rng() * 2);
      for (let i = 0; i < n; i++) {
        const r = this.rollLoot(c.tier);
        this.dropAt(c.x, c.y + 0.5, c.z, r.kind, r);
      }
    }
  }

  // ===================== input =====================
  private bindInput() {
    const cv = this.opts.canvas;
    const on = <K extends keyof DocumentEventMap>(t: K, f: (e: DocumentEventMap[K]) => void) => {
      document.addEventListener(t, f as EventListener);
      this.cleanup.push(() => document.removeEventListener(t, f as EventListener));
    };
    on("keydown", (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      if (["Space", "Tab", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
    });
    on("keyup", (e) => this.keys.delete(e.code));
    on("mousedown", (e) => {
      if (!this.locked) return;
      if (e.button === 0) this.mouseDown = true;
    });
    on("mouseup", (e) => {
      if (e.button === 0) {
        this.mouseDown = false;
        this.firedThisClick = false;
      }
    });
    on("mousemove", (e) => {
      if (!this.locked || this.p.phase === "dead" || this.p.phase === "won") return;
      const z = this.zoomNow();
      const k = (0.0022 * (this.opts.sens ?? 1)) / Math.pow(z, 0.85);
      this.p.yaw -= e.movementX * k;
      this.p.pitch = Math.max(-1.5, Math.min(1.5, this.p.pitch - e.movementY * k));
    });
    on("wheel", (e) => {
      if (!this.locked) return;
      if (this.adsHeld()) this.cycleZoom(e.deltaY > 0 ? -1 : 1);
      else this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
    });
    on("pointerlockchange", () => {
      this.locked = document.pointerLockElement === cv;
      if (!this.locked) {
        this.mouseDown = false;
        this.keys.clear();
      }
      this.opts.onLock(this.locked);
    });
    const ctx = (e: Event) => e.preventDefault();
    cv.addEventListener("contextmenu", ctx);
    this.cleanup.push(() => cv.removeEventListener("contextmenu", ctx));
    const rs = () => this.resize();
    window.addEventListener("resize", rs);
    this.cleanup.push(() => window.removeEventListener("resize", rs));
    const md = (e: MouseEvent) => {
      if (e.button === 2) {
        this.rmb = true;
        e.preventDefault();
      }
    };
    const mu = (e: MouseEvent) => {
      if (e.button === 2) this.rmb = false;
    };
    cv.addEventListener("mousedown", md);
    document.addEventListener("mouseup", mu);
    this.cleanup.push(() => {
      cv.removeEventListener("mousedown", md);
      document.removeEventListener("mouseup", mu);
    });
  }
  rmb = false;

  enableTouch() {
    this.locked = true;
    this.opts.onLock(true);
  }
  touchKey(code: string, on: boolean) {
    if (on) { this.keys.add(code); this.pressed.add(code); } else this.keys.delete(code);
  }
  touchLook(dx: number, dy: number) {
    if (this.p.phase === "dead" || this.p.phase === "won") return;
    const k = (0.0022 * (this.opts.sens ?? 1)) / Math.pow(this.zoomNow(), 0.85);
    this.p.yaw -= dx * k;
    this.p.pitch = Math.max(-1.5, Math.min(1.5, this.p.pitch - dy * k));
  }
  touchFire(on: boolean) {
    this.mouseDown = on;
    if (!on) this.firedThisClick = false;
  }
  touchAds(on: boolean) {
    this.rmb = on;
  }

  requestLock() {
    this.opts.canvas.requestPointerLock();
  }

  adsHeld() {
    return this.rmb && this.locked && this.p.phase === "ground" && this.p.reload <= 0;
  }

  resize() {
    const cv = this.opts.canvas;
    const w = cv.clientWidth || window.innerWidth;
    const h = cv.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vCam.aspect = w / h;
    this.vCam.updateProjectionMatrix();
  }

  dispose() {
    this.running = false;
    engineSound(null);
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    if (document.pointerLockElement === this.opts.canvas) document.exitPointerLock();
    this.renderer.dispose();
  }

  // ===================== helpers =====================
  toast(text: string) {
    this.toasts.push({ t: this.time, text });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  addFeed(text: string) {
    this.feed.push({ t: this.time, text });
    if (this.feed.length > 6) this.feed.shift();
  }

  curSlot() {
    return this.p.slots[this.p.cur]!;
  }

  zoomLevel() {
    const s = this.curSlot();
    return s.def.scopes[Math.min(s.zi, s.def.scopes.length - 1)];
  }

  zoomNow() {
    const p = this.p;
    const zf = Math.max(1.3, this.zoomLevel());
    const t = p.adsT;
    const e = t * t * (3 - 2 * t);
    return 1 + (zf - 1) * e;
  }

  cycleZoom(dir: number) {
    const s = this.curSlot();
    const n = s.def.scopes.length;
    if (n <= 1) return;
    s.zi = (s.zi + dir + n) % n;
    sfx.zoom();
    this.toast(`জুম ${s.def.scopes[s.zi]}x`);
  }

  cycleWeapon(dir: number) {
    const p = this.p;
    for (let k = 1; k <= 5; k++) {
      const i = (p.cur + dir * k + 50) % 5;
      if (p.slots[i]) {
        this.selectSlot(i);
        return;
      }
    }
  }

  selectSlot(i: number, silent = false) {
    const p = this.p;
    if (!p.slots[i]) return;
    if (i !== p.cur || silent) {
      p.cur = i;
      p.reload = 0;
      p.swap = silent ? 0 : 0.35;
    }
    this.rebuildVm();
  }

  private rebuildVm() {
    if (this.vmGun) this.vm.remove(this.vmGun);
    const def = this.curSlot().def;
    const g = new THREE.Group();
    const skin = 0xd9a37a;
    const sleeve = 0x2f4a3a;
    if (def.cls === "fist") {
      g.add(bx(0.09, 0.09, 0.12, -0.16, -0.18, -0.35, skin));
      g.add(bx(0.09, 0.09, 0.12, 0.16, -0.18, -0.35, skin));
      g.add(bx(0.08, 0.08, 0.4, -0.17, -0.22, -0.05, sleeve));
      g.add(bx(0.08, 0.08, 0.4, 0.17, -0.22, -0.05, sleeve));
    } else {
      const gun = buildGun(def);
      if (this.opts.skins?.gun) tintGun(gun, this.opts.skins.gun);
      g.add(gun);
      g.add(bx(0.055, 0.06, 0.07, 0, -0.06, 0.0, skin));
      g.add(bx(0.07, 0.07, 0.4, 0.05, -0.11, 0.2, sleeve));
      g.add(bx(0.05, 0.05, 0.07, -0.01, -0.05, -def.len * 0.55, skin));
      g.add(bx(0.07, 0.07, 0.4, -0.12, -0.12, -def.len * 0.2 + 0.1, sleeve));
      const m = gun.userData.muzzle as THREE.Vector3;
      this.vmFlash.position.copy(m);
      gun.add(this.vmFlash);
    }
    this.vmGun = g;
    this.vm.add(g);
    if (this.tpsGun) this.scene.remove(this.tpsGun);
    this.tpsGun = null;
    if (def.cls !== "fist") {
      const tg = buildGun(def);
      if (this.opts.skins?.gun) tintGun(tg, this.opts.skins.gun);
      this.scene.add(tg);
      this.tpsGun = tg;
    }
  }

  // ===================== combat core =====================
  private raySphere(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number) {
    const lx = cx - ox;
    const ly = cy - oy;
    const lz = cz - oz;
    const t = lx * dx + ly * dy + lz * dz;
    if (t < 0) return Infinity;
    const d2 = lx * lx + ly * ly + lz * lz - t * t;
    if (d2 > r * r) return Infinity;
    return t - Math.sqrt(r * r - d2);
  }

  terrainHit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number) {
    const step = 1.5;
    let prev = 0;
    for (let t = step; t <= maxT; t += step) {
      const y = oy + dy * t;
      const h = this.terrain.height(ox + dx * t, oz + dz * t);
      if (y < h) {
        let lo = prev;
        let hi = t;
        for (let i = 0; i < 6; i++) {
          const m = (lo + hi) / 2;
          if (oy + dy * m < this.terrain.height(ox + dx * m, oz + dz * m)) hi = m;
          else lo = m;
        }
        return hi;
      }
      prev = t;
    }
    return Infinity;
  }

  hasLOS(ax: number, ay: number, az: number, bx2: number, by: number, bz: number) {
    const dx = bx2 - ax;
    const dy = by - ay;
    const dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.5) return true;
    const nx = dx / d;
    const ny = dy / d;
    const nz = dz / d;
    if (this.cols.ray(ax, ay, az, nx, ny, nz, d - 0.3) < Infinity) return false;
    return this.terrainHit(ax, ay, az, nx, ny, nz, d - 0.5) === Infinity;
  }

  castShot(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, range: number, shooter: Actor | null) {
    let tw = this.cols.ray(ox, oy, oz, dx, dy, dz, range);
    const tt = this.terrainHit(ox, oy, oz, dx, dy, dz, Math.min(range, tw));
    if (tt < tw) tw = tt;
    let best = tw;
    let actor: Actor | null = null;
    let head = false;
    for (const a of this.actors) {
      if (a === shooter || !a.alive) continue;
      if (Math.abs(a.x - ox) > range + 2 || Math.abs(a.z - oz) > range + 2) continue;
      const th = this.raySphere(ox, oy, oz, dx, dy, dz, a.x, a.y + 1.62, a.z, 0.2);
      let t = this.raySphere(ox, oy, oz, dx, dy, dz, a.x, a.y + 1.2, a.z, 0.32);
      t = Math.min(t, this.raySphere(ox, oy, oz, dx, dy, dz, a.x, a.y + 0.8, a.z, 0.32), this.raySphere(ox, oy, oz, dx, dy, dz, a.x, a.y + 0.35, a.z, 0.28));
      if (th < best && th <= range && th <= t + 0.25) {
        best = th;
        actor = a;
        head = true;
      } else if (t < best && t <= range) {
        best = t;
        actor = a;
        head = false;
      }
    }
    return { t: best, actor, head, world: actor === null && best < Infinity };
  }

  /** fire pellets from origin. Returns nothing; applies damage and visuals. */
  fireRay(shooter: Actor, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, def: WeaponDef, spreadDeg: number, tracerFrom: THREE.Vector3 | null) {
    const up = Math.abs(dy) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const d = new THREE.Vector3(dx, dy, dz).normalize();
    const u = new THREE.Vector3().crossVectors(d, up).normalize();
    const v = new THREE.Vector3().crossVectors(d, u);
    const dir = new THREE.Vector3();
    for (let i = 0; i < def.pellets; i++) {
      const ang = (spreadDeg * Math.PI) / 180 * Math.sqrt(this.rng());
      const ph = this.rng() * Math.PI * 2;
      const k = Math.tan(ang);
      dir.copy(d).addScaledVector(u, Math.cos(ph) * k).addScaledVector(v, Math.sin(ph) * k).normalize();
      const hit = this.castShot(ox, oy, oz, dir.x, dir.y, dir.z, def.range, shooter);
      const t = hit.t === Infinity ? def.range : hit.t;
      const hx = ox + dir.x * t;
      const hy = oy + dir.y * t;
      const hz = oz + dir.z * t;
      if (hit.actor) {
        const fall = def.cls === "shotgun" ? 1 - 0.75 * Math.min(1, t / def.range) : 1 - 0.25 * Math.min(1, t / def.range);
        this.damage(hit.actor, def.dmg * fall * (shooter.isPlayer ? this.opts.gunBonus?.[def.cls] ?? 1 : 1), hit.head, shooter, def.name);
        this.spawnFx(hx, hy, hz, 0xaa1111, 4, 2.5, 0.05);
      } else if (hit.world) {
        this.spawnFx(hx, hy, hz, 0xb9ad94, 5, 2.2, 0.06);
      }
      if (tracerFrom && (def.pellets <= 3 || i < 3)) this.addTracer(tracerFrom, hx, hy, hz, def.silent ? 0xdddddd : 0xffe6a0);
    }
  }

  damage(target: Actor, amount: number, head: boolean, src: Actor | null, wname: string) {
    if (!target.alive) return;
    let d = amount * (head ? 2.0 : 1);
    if (target.isPlayer && this.opts.defense) d *= 1 - this.opts.defense;
    if (target.isPlayer && src && !src.isPlayer) d *= this.diff.dmg;
    if (target.isPlayer && src && src !== target) this.dmgSrc.push({ x: src.x, z: src.z, t: 0 });
    if (head && target.helmet.lvl > 0) {
      const ab = d * HELM_RED[target.helmet.lvl];
      d -= ab;
      target.helmet.dur -= ab;
      if (target.helmet.dur <= 0) {
        target.helmet.lvl = 0;
        target.helmet.dur = 0;
        if (target.isPlayer) this.toast("হেলমেট ভেঙে গেছে!");
      }
    } else if (!head && target.vest.lvl > 0) {
      const ab = d * VEST_RED[target.vest.lvl];
      d -= ab;
      target.vest.dur -= ab;
      if (target.vest.dur <= 0) {
        target.vest.lvl = 0;
        target.vest.dur = 0;
        if (target.isPlayer) this.toast("ভেস্ট ভেঙে গেছে!");
      }
    }
    target.hp -= d;
    if (target.isPlayer) {
      this.hurtT = 0.5;
      sfx.hurt();
      if (src) {
        const p = this.p;
        const vx = src.x - p.x;
        const vz = src.z - p.z;
        const fx = -Math.sin(p.yaw);
        const fz = -Math.cos(p.yaw);
        const rx = Math.cos(p.yaw);
        const rz = -Math.sin(p.yaw);
        this.dmgAng = Math.atan2(vx * rx + vz * rz, vx * fx + vz * fz);
        this.dmgAngT = 1.5;
      }
    } else {
      (target as Bot).onHit(src);
    }
    if (src && src.isPlayer && !target.isPlayer) this.dmgNums.push({ x: target.x, y: target.y + 2.0, z: target.z, v: Math.max(1, Math.round(d)), head, t: 0 });
    if (src && src.isPlayer) {
      this.hitT = 0.3;
      this.hitHead = head;
      sfx.hit(head);
    }
    if (target.hp <= 0) this.kill(target, src, wname, head);
  }

  kill(target: Actor, src: Actor | null, wname: string, head = false) {
    if (!target.alive) return;
    target.alive = false;
    target.hp = 0;
    if (src && src !== target) src.kills++;
    this.addFeed(`${src ? src.name : "ঝড়ের জোন"} ➜ ${target.name}${wname ? ` [${wname}${head ? " • হেডশট" : ""}]` : ""}`);
    if (src && src.isPlayer) {
      this.hitT = 0.6;
      this.hitHead = true;
      this.toast(`আপনি ${target.name}-কে শেষ করেছেন!`);
    }
    if (target.isPlayer) {
      this.p.phase = "dead";
      this.endTimer = 2.6;
      this.mouseDown = false;
      // drop inventory
      this.dropAllPlayer();
    } else {
      const b = target as Bot;
      b.onDeath();
    }
    const alive = this.actors.filter((a) => a.alive).length;
    if (alive <= 1 && this.p.alive && !this.ended && this.p.phase !== "dead") {
      this.won = true;
      this.p.phase = "won";
      this.endTimer = 3.2;
      this.toast("🏆 আপনি জিতেছেন! মনসুন চ্যাম্পিয়ন!");
    }
  }

  private dropAllPlayer() {
    const p = this.p;
    p.slots.forEach((s) => {
      if (s && s.def.cls !== "fist") this.dropAt(p.x, p.y, p.z, "weapon", { wid: s.def.id, tier: s.def.tier });
    });
    if (p.helmet.lvl) this.dropAt(p.x, p.y, p.z, "helmet", { lvl: p.helmet.lvl, tier: 1 });
    if (p.vest.lvl) this.dropAt(p.x, p.y, p.z, "vest", { lvl: p.vest.lvl, tier: 1 });
  }

  noise(x: number, z: number, radius: number, src: Actor) {
    for (const b of this.bots) {
      if (!b.alive || b === src) continue;
      if (Math.hypot(b.x - x, b.z - z) < radius) b.hear(x, z, src);
    }
  }

  private pan(x: number, z: number) {
    const p = this.p;
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1;
    return Math.max(-1, Math.min(1, (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d));
  }

  private enemySteps(dt: number) {
    const p = this.p;
    if (p.phase !== "ground") return;
    for (const b of this.bots) {
      if (!b.alive || b.phase !== "ground" || b.speedNow < 0.8) continue;
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d > 32) continue;
      b.stepAcc -= dt;
      if (b.stepAcc > 0) continue;
      b.stepAcc = b.speedNow > 3.8 ? 0.3 : 0.44;
      setPan(this.pan(b.x, b.z));
      sfx.step(false, 3.2 * Math.pow(1 - d / 32, 1.5));
      setPan(0);
    }
  }

  soundShot(def: WeaponDef, x: number, y: number, z: number) {
    if (Math.hypot(x - this.p.x, z - this.p.z) < 200 && !this.pings.some((q) => q.t < 0.8 && Math.hypot(q.x - x, q.z - z) < 10)) this.pings.push({ x, z, t: 0 });
    const d = Math.hypot(x - this.p.x, y - this.p.y, z - this.p.z);
    const v = Math.pow(Math.max(0, 1 - d / (def.silent ? 60 : 260)), 1.6);
    if (v > 0.03) {
      setPan(this.pan(x, z));
      sfx.shot(def.cls, v, def.silent);
      setPan(0);
    }
  }

  // ===================== fx =====================
  spawnFx(x: number, y: number, z: number, color: number, n: number, speed: number, size: number) {
    for (let i = 0; i < n; i++) {
      let pt: Particle | undefined;
      if (this.particles.length < 90) {
        const m = new THREE.Mesh(this.partGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
        this.scene.add(m);
        pt = { mesh: m, vx: 0, vy: 0, vz: 0, life: 0, max: 0 };
        this.particles.push(pt);
      } else {
        pt = this.particles.find((q) => q.life <= 0);
      }
      if (!pt) return;
      (pt.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
      pt.mesh.position.set(x, y, z);
      pt.mesh.scale.setScalar(size);
      pt.mesh.visible = true;
      pt.vx = (this.rng() - 0.5) * speed;
      pt.vy = this.rng() * speed * 0.8;
      pt.vz = (this.rng() - 0.5) * speed;
      pt.max = pt.life = 0.4 + this.rng() * 0.3;
    }
  }

  addTracer(from: THREE.Vector3, tx: number, ty: number, tz: number, color: number) {
    let tr = this.tracers.find((t) => t.life <= 0);
    if (!tr) {
      if (this.tracers.length >= 28) return;
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, fog: false }));
      line.frustumCulled = false;
      this.scene.add(line);
      tr = { line, life: 0 };
      this.tracers.push(tr);
    }
    const pos = tr.line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, tx, ty, tz);
    pos.needsUpdate = true;
    (tr.line.material as THREE.LineBasicMaterial).color.setHex(color);
    tr.line.visible = true;
    tr.life = 0.07;
  }

  private updateFx(dt: number) {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 9 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = p.life / p.max;
    }
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) t.line.visible = false;
    }
  }

  // ===================== doors =====================
  toggleDoor(d: DoorObj, open: boolean, byPlayer = false) {
    if (d.open === open) return true;
    if (!open) {
      // do not close if someone stands in the doorway
      for (const a of this.actors) {
        if (a.alive && Math.hypot(a.x - d.x, a.z - d.z) < 1.1 && Math.abs(a.y - d.y) < 2) {
          if (byPlayer) this.toast("দরজায় কেউ দাঁড়িয়ে আছে");
          return false;
        }
      }
    }
    d.open = open;
    d.box.on = !open;
    const dist = Math.hypot(d.x - this.p.x, d.z - this.p.z);
    if (dist < 40) sfx.door();
    return true;
  }

  // ===================== zone =====================
  zoneOutside(x: number, z: number) {
    return Math.hypot(x - this.zone.cx, z - this.zone.cz) - this.zone.r;
  }

  private updateZone(dt: number) {
    const z = this.zone;
    if (z.state === "wait") {
      z.timer -= dt;
      if (z.timer <= 0) {
        z.state = "shrink";
        z.timer = ZONE_PHASES[z.i].shrink;
        z.px = z.cx;
        z.pz = z.cz;
        z.pr = z.r;
        this.toast("⚠ ঝড়ের জোন ছোট হচ্ছে!");
        sfx.zone();
      }
    } else if (z.state === "shrink") {
      z.timer -= dt;
      const k = 1 - Math.max(0, z.timer) / ZONE_PHASES[z.i].shrink;
      z.cx = z.px + (z.tx - z.px) * k;
      z.cz = z.pz + (z.tz - z.pz) * k;
      z.r = z.pr + (z.tr - z.pr) * k;
      if (z.timer <= 0) {
        z.i++;
        if (z.i >= ZONE_PHASES.length) {
          z.state = "done";
        } else {
          z.state = "wait";
          z.timer = ZONE_PHASES[z.i].wait;
          z.tx = z.centers[z.i].x;
          z.tz = z.centers[z.i].z;
          z.tr = ZONE_PHASES[z.i].r;
        }
      }
    }
    this.world.zoneMesh.scale.set(z.r, 1, z.r);
    this.world.zoneMesh.position.x = z.cx;
    this.world.zoneMesh.position.z = z.cz;
    const dmg = ZONE_PHASES[Math.min(z.i, ZONE_PHASES.length - 1)].dmg;
    this.zoneAcc += dt;
    if (this.zoneAcc >= 0.5) {
      const step = this.zoneAcc;
      this.zoneAcc = 0;
      for (const a of this.actors) {
        if (!a.alive) continue;
        if (a.isPlayer && this.p.phase === "plane") continue;
        if (!a.isPlayer && (a as Bot).phase === "plane") continue;
        if (this.zoneOutside(a.x, a.z) > 0) {
          a.hp -= dmg * step;
          if (a.isPlayer) {
            this.hurtT = 0.25;
            this.dmgAng = null;
          }
          if (a.hp <= 0) this.kill(a, null, "");
        }
      }
    }
  }

  // ===================== airdrop =====================
  private updateAirdropSchedule() {
    if (this.time >= this.nextAirdrop && this.airdropCount < 4) {
      this.airdropCount++;
      this.nextAirdrop = this.time + 95;
      const z = this.zone;
      let tx = z.cx;
      let tz = z.cz;
      for (let i = 0; i < 30; i++) {
        const a = this.rng() * Math.PI * 2;
        const d = Math.sqrt(this.rng()) * z.r * 0.8;
        const x = z.cx + Math.cos(a) * d;
        const zz = z.cz + Math.sin(a) * d;
        if (Math.abs(x) < 360 && Math.abs(zz) < 360 && this.terrain.height(x, zz) > 1.5) {
          tx = x;
          tz = zz;
          break;
        }
      }
      const ang = this.rng() * Math.PI * 2;
      const dx = Math.cos(ang);
      const dz = Math.sin(ang);
      const L = this.terrain.size / 2 + 250;
      const g = buildPlane();
      g.scale.setScalar(0.9);
      this.scene.add(g);
      this.planes.push({ group: g, x: tx - dx * L, z: tz - dz * L, y: 140, dx, dz, speed: 38, kind: "air", dropX: tx, dropZ: tz, dropped: false });
      this.toast("✈ সরবরাহ প্লেন আসছে — এয়ারড্রপ! ম্যাপে দেখুন");
      sfx.siren();
    }
  }

  private updatePlanes(dt: number) {
    for (let i = this.planes.length - 1; i >= 0; i--) {
      const pl = this.planes[i];
      pl.x += pl.dx * pl.speed * dt;
      pl.z += pl.dz * pl.speed * dt;
      pl.group.position.set(pl.x, pl.y, pl.z);
      pl.group.rotation.y = Math.atan2(-pl.dx, -pl.dz);
      pl.group.traverse((o) => {
        if (o.userData.prop) o.rotation.z += dt * 40;
      });
      if (pl.kind === "air" && !pl.dropped && (pl.dropX - pl.x) * pl.dx + (pl.dropZ - pl.z) * pl.dz <= 0) {
        pl.dropped = true;
        const c = this.spawnCrate(pl.x, pl.y - 3, pl.z, 3, true);
        c.chute = buildParachute();
        c.group.add(c.chute);
        this.toast("📦 এয়ারড্রপ নামছে!");
      }
      const far = this.terrain.size / 2 + 400;
      if (Math.abs(pl.x) > far || Math.abs(pl.z) > far) {
        if (pl.kind === "start" && pl !== this.startPlane) continue;
        if (pl.kind === "air" || this.p.phase !== "plane") {
          this.scene.remove(pl.group);
          this.planes.splice(i, 1);
        }
      }
    }
  }

  private updateCrates(dt: number) {
    for (const c of this.crates) {
      if (c.kind === "air" && !c.landed) {
        c.y -= 6 * dt;
        c.x += 0.8 * dt;
        const s = surfaceAt(this.terrain, this.cols, c.x, c.z, c.y, 0.7);
        c.group.position.set(c.x, c.y, c.z);
        if (c.y <= s.g) {
          c.y = s.g;
          c.landed = true;
          c.group.position.y = c.y;
          if (c.chute) {
            c.group.remove(c.chute);
            c.chute = null;
          }
          this.addCrateBox(c, 0.75, 0.85);
          const pillar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.5, 1.2, 90, 10, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
          );
          pillar.position.set(c.x, c.y + 45, c.z);
          this.scene.add(pillar);
          c.pillar = pillar;
          this.toast("📦 এয়ারড্রপ নেমেছে! কমলা ধোঁয়ার দিকে যান");
          sfx.boom(0.25);
        }
      }
      if (c.opened && c.openT < 1) {
        c.openT = Math.min(1, c.openT + dt * 2.5);
        c.lid.rotation.x = -c.openT * 1.9;
      }
    }
  }

  // ===================== player =====================
  private jumpFromPlane() {
    const p = this.p;
    const pl = this.startPlane;
    p.phase = "fall";
    p.x = pl.x;
    p.z = pl.z;
    p.y = pl.y - 4;
    p.vy = -10;
    p.jumpTime = this.time;
    this.toast("ফ্রিফল! Shift = ডাইভ • Space = প্যারাস্যুট");
  }

  private moveInput() {
    const k = this.keys;
    let f = 0;
    let r = 0;
    if (k.has("KeyW")) f += 1;
    if (k.has("KeyS")) f -= 1;
    if (k.has("KeyD")) r += 1;
    if (k.has("KeyA")) r -= 1;
    return { f, r };
  }

  private updatePlayer(dt: number) {
    const p = this.p;
    if (p.phase === "dead" || p.phase === "won") {
      this.updateDeadCam(dt);
      return;
    }
    const sinY = Math.sin(p.yaw);
    const cosY = Math.cos(p.yaw);
    const { f, r } = this.moveInput();
    let wx = -sinY * f + cosY * r;
    let wz = -cosY * f - sinY * r;
    const len = Math.hypot(wx, wz);
    if (len > 0) {
      wx /= len;
      wz /= len;
    }
    if (p.phase === "plane") {
      const pl = this.startPlane;
      p.x = pl.x;
      p.z = pl.z;
      p.y = pl.y;
      if (this.pressed.has("KeyF") || this.pressed.has("Space")) this.jumpFromPlane();
      else if ((pl.x * pl.dx + pl.z * pl.dz) > this.terrain.size / 2 - 40) this.jumpFromPlane();
      return;
    }
    if (p.phase === "fall" || p.phase === "chute") {
      const s = surfaceAt(this.terrain, this.cols, p.x, p.z, p.y, 0.35);
      const alt = p.y - s.g;
      if (p.phase === "fall") {
        const dive = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
        const tv = dive ? -64 : -42;
        p.vy += (tv - p.vy) * Math.min(1, dt * 2);
        const sp = dive ? 22 : 12;
        p.vx += (wx * sp - p.vx) * Math.min(1, dt * 3);
        p.vz += (wz * sp - p.vz) * Math.min(1, dt * 3);
        if (this.pressed.has("Space") || alt < 95) {
          p.phase = "chute";
          sfx.chute();
          this.toast("প্যারাস্যুট খুলেছে");
        }
      } else {
        p.vy += ((alt < 14 ? -3.2 : -7) - p.vy) * Math.min(1, dt * 3);
        p.vx += (wx * 9 - p.vx) * Math.min(1, dt * 2);
        p.vz += (wz * 9 - p.vz) * Math.min(1, dt * 2);
      }
      p.x = Math.max(-this.terrain.size / 2 + 3, Math.min(this.terrain.size / 2 - 3, p.x + p.vx * dt));
      p.z = Math.max(-this.terrain.size / 2 + 3, Math.min(this.terrain.size / 2 - 3, p.z + p.vz * dt));
      p.y += p.vy * dt;
      p.camY = p.y;
      const s2 = surfaceAt(this.terrain, this.cols, p.x, p.z, p.y, 0.35);
      if (p.y <= s2.g) {
        p.y = s2.g;
        p.vy = 0;
        p.phase = "ground";
        p.grounded = true;
        p.camY = p.y;
        p.vx = p.vz = 0;
        this.dropChute();
        this.toast("ল্যান্ড করেছেন! অস্ত্র খুঁজুন — E চেপে তুলুন");
      }
      return;
    }

    if (this.drive) {
      this.updateDrive(dt);
      return;
    }
    if (this.vault) {
      this.updateVault(dt);
      return;
    }
    // ---- ground ----
    if (this.pressed.has("KeyG")) this.placeWall();
    if (this.pressed.has("KeyC") || this.pressed.has("ControlLeft")) this.crouch = !this.crouch;
    if (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.keys.has("Space")) this.crouch = false;
    this.eyeH += ((this.crouch ? 1.05 : 1.62) - this.eyeH) * Math.min(1, dt * 10);
    const ads = this.adsHeld();
    const sprint = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    let speed = sprint && f > 0 && !ads ? 8.2 : 5.2;
    if (this.crouch) speed = 2.6;
    if (ads) speed *= 0.55;
    if (p.inWater) speed *= 0.5;
    if (p.heal > 0) speed *= 0.8;
    const k = Math.min(1, dt * (p.grounded ? 12 : 3));
    p.vx += (wx * speed - p.vx) * k;
    p.vz += (wz * speed - p.vz) * k;
    moveBody(p, p.vx * dt, p.vz * dt, dt, this.terrain, this.cols, this.keys.has("Space"));
    if (p.fall > 0) {
      const dmg = (p.fall - 13) * 6;
      p.fall = 0;
      if (dmg > 0) {
        p.hp -= dmg;
        this.hurtT = 0.4;
        sfx.hurt();
        if (p.hp <= 0) this.kill(p, null, "পতন");
      }
    }
    if (p.grounded) p.camY += (p.y - p.camY) * Math.min(1, dt * 16);
    else p.camY = p.y;
    if (Math.abs(p.camY - p.y) > 1) p.camY = p.y;

    const moving = Math.hypot(p.vx, p.vz) > 1;
    if (!p.grounded) {
      this.airPeak = Math.max(this.airPeak, p.y);
      this.wasAir = true;
    } else {
      if (this.wasAir && !p.inWater && this.airPeak - p.y > 2.6) this.fallHit(this.airPeak - p.y);
      this.wasAir = false;
      this.airPeak = p.y;
    }
    if (moving && p.grounded) {
      p.stepT -= dt;
      this.bob += dt * (sprint ? 12 : 8);
      if (p.stepT <= 0) {
        p.stepT = sprint ? 0.3 : 0.44;
        sfx.step(p.inWater);
      }
    }
    // timers
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.swap = Math.max(0, p.swap - dt);
    p.bloom = Math.max(0, p.bloom - dt * 5);
    const tgt = ads ? 1 : 0;
    p.adsT += Math.sign(tgt - p.adsT) * Math.min(Math.abs(tgt - p.adsT), dt * 7);

    // reload
    if (p.reload > 0) {
      p.reload -= dt;
      if (p.reload <= 0) {
        const s = this.curSlot();
        const a = s.def.ammo!;
        const take = Math.min(s.def.mag - s.mag, p.ammo[a]);
        s.mag += take;
        p.ammo[a] -= take;
      }
    }
    // heal
    if (p.heal > 0) {
      p.heal -= dt;
      if (p.heal <= 0) {
        p.hp = Math.min(100, p.hp + 45);
        p.meds--;
        sfx.heal();
        this.toast("মেডকিট ব্যবহার হয়েছে +45 HP");
      }
    }

    // key actions
    if (this.pressed.has("KeyR")) this.startReload();
    if (this.pressed.has("KeyH") && p.hp < 100 && p.meds > 0 && p.heal <= 0) {
      p.heal = 2.5;
      p.reload = 0;
      this.toast("মেডকিট ব্যবহার হচ্ছে...");
    }
    for (let i = 1; i <= 5; i++) if (this.pressed.has(`Digit${i}`)) this.selectSlot(i - 1);
    if (this.pressed.has("KeyZ")) this.cycleZoom(1);
    if (this.pressed.has("KeyX")) this.cycleZoom(-1);
    if (this.pressed.has("KeyM")) this.mapOpen = !this.mapOpen;
    if (this.pressed.has("KeyE") && this.promptAct) this.promptAct();

    // fire
    const def = this.curSlot().def;
    if (this.mouseDown && this.locked && !this.mapOpen) {
      if (def.auto || !this.firedThisClick) {
        if (this.tryFire()) this.firedThisClick = true;
        else if (!def.auto) this.firedThisClick = true;
      }
    }
  }

  private startReload() {
    const p = this.p;
    const s = this.curSlot();
    if (s.def.cls === "fist" || p.reload > 0 || p.heal > 0) return;
    if (s.mag >= s.def.mag || p.ammo[s.def.ammo!] <= 0) return;
    p.reload = s.def.reload;
    sfx.reload(s.def.reload);
  }

  private tryFire() {
    const p = this.p;
    const s = this.curSlot();
    const def = s.def;
    if (p.fireCd > 0 || p.reload > 0 || p.heal > 0 || p.swap > 0) return false;
    const cam = this.camera;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const eye = this.tpsNow ? cam.position.clone().addScaledVector(dir, this.tpsBack + 0.6) : cam.position;
    if (def.cls === "fist") {
      p.fireCd = 0.45;
      this.vmKick = 1.5;
      sfx.melee();
      const h = this.castShot(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, def.range, p);
      if (h.actor) this.damage(h.actor, def.dmg, h.head, p, "ঘুষি");
      return true;
    }
    if (s.mag <= 0) {
      if (p.ammo[def.ammo!] > 0) this.startReload();
      else {
        sfx.empty();
        p.fireCd = 0.3;
        this.toast("গুলি নেই!");
      }
      return false;
    }
    s.mag--;
    p.fireCd = 60 / def.rpm;
    const moving = Math.hypot(p.vx, p.vz) > 1.5;
    const spread = def.spread * 0.7 * (p.adsT > 0.5 ? 0.25 : 1) * (moving ? 1.2 : 1) * (p.grounded ? 1 : 2) + p.bloom * 0.22;
    let origin = new THREE.Vector3(0.14, -0.12, -0.65).applyQuaternion(cam.quaternion).add(eye);
    if (this.tpsNow && this.tpsGun) {
      this.tpsGun.updateMatrixWorld(true);
      origin = (this.tpsGun.userData.muzzle as THREE.Vector3).clone();
      this.tpsGun.localToWorld(origin);
    }
    this.fireRay(p, eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, def, spread, origin);
    p.bloom = Math.min(3, p.bloom + 0.35);
    const rk = def.recoil * 0.0021 * (p.adsT > 0.5 ? 0.65 : 1);
    p.pitch = Math.min(1.5, p.pitch + rk);
    p.yaw += (this.rng() - 0.5) * def.recoil * 0.0014;
    this.vmKick = Math.min(2.2, this.vmKick + 0.6 + def.recoil * 0.15);
    this.vmFlashT = 0.05;
    this.flashLight.intensity = 6;
    this.flashLight.position.copy(origin);
    sfx.shot(def.cls, 1, def.silent);
    this.noise(p.x, p.z, def.silent ? 22 : 140, p);
    if (s.mag <= 0 && p.ammo[def.ammo!] > 0 && def.cls !== "sniper") setTimeout(() => this.running && this.startReload(), 250);
    return true;
  }

  private updateDeadCam(dt: number) {
    const p = this.p;
    const s = surfaceAt(this.terrain, this.cols, p.x, p.z, p.y, 0.35);
    p.y = Math.max(s.g, p.y - dt * 4);
    p.camY = p.y;
    p.pitch += (0.2 - p.pitch) * dt * 2;
  }

  // ===================== interaction prompt =====================
  tps = true;
  turnOff = -0.45;
  tpsGun: THREE.Group | null = null;
  tpsBack = 3;
  bones: Record<string, THREE.Object3D> = {};
  dmgNums: { x: number; y: number; z: number; v: number; head: boolean; t: number }[] = [];
  selfRig: CharRig | null = null;
  selfHead: THREE.Object3D | null = null;
  curPoi = "";
  airPeak = 0;
  wasAir = false;
  pings: { x: number; z: number; t: number }[] = [];
  deadChutes: { g: THREE.Group; t: number; y0: number; y1: number }[] = [];
  pChute: THREE.Group | null = null;
  pChuteT = 0;
  walls: { mesh: THREE.Mesh; box: ReturnType<typeof mkBox>; t: number; mat: THREE.MeshStandardMaterial }[] = [];
  wallLeft = 3;
  wallCd = 0;

  private updatePlayerChute(dt: number) {
    const p = this.p;
    const want = p.phase === "chute";
    if (want && !this.pChute) {
      const s = this.opts.skins?.chute;
      this.pChute = buildParachute(s?.[0], s?.[1]);
      this.pChuteT = 0;
      this.scene.add(this.pChute);
    }
    const c = this.pChute;
    if (!c) return;
    this.pChuteT = Math.max(0, Math.min(1, this.pChuteT + (want ? dt / 0.7 : -dt / 0.4)));
    const k = this.pChuteT, e = k * k * (3 - 2 * k);
    c.scale.set(0.25 + 0.75 * e, 0.15 + 0.85 * e, 0.25 + 0.75 * e);
    c.position.set(p.x, p.y - 0.9, p.z);
    c.rotation.set(Math.sin(this.time * 1.3) * 0.05 - p.vz * 0.004, 0, Math.cos(this.time * 1.1) * 0.05 + p.vx * 0.004);
    if (!want) this.dropChute();
  }

  private dropChute() {
    const c = this.pChute;
    if (!c) return;
    this.pChute = null;
    this.deadChutes.push({ g: c, t: 0, y0: c.position.y, y1: this.terrain.height(c.position.x, c.position.z) });
  }

  private fallHit(drop: number) {
    const p = this.p;
    const dmg = Math.round((drop - 2.6) * 6.5);
    if (dmg <= 0) return;
    p.hp -= dmg;
    this.hurtT = 0.6;
    sfx.hurt();
    this.toast(`⬇ পড়ে গিয়ে −${dmg} HP`);
    if (p.hp <= 0) this.kill(p, null, "পতন");
  }

  private drawPings(ctx: CanvasRenderingContext2D, s: number) {
    for (const pg of this.pings) {
      const k = pg.t / 3.5;
      ctx.strokeStyle = `rgba(255,60,60,${1 - k})`;
      ctx.lineWidth = 2 / s;
      ctx.beginPath();
      ctx.arc(pg.x, pg.z, 6 + k * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,60,60,${1 - k * 0.6})`;
      ctx.beginPath();
      ctx.arc(pg.x, pg.z, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  dmgSrc: { x: number; z: number; t: number }[] = [];

  private threatList() {
    const p = this.p;
    const out: { a: number; f: number; hit: boolean }[] = [];
    const add = (x: number, z: number, age: number, max: number, hit: boolean) => {
      const dx = x - p.x, dz = z - p.z;
      if (Math.hypot(dx, dz) < 2) return;
      out.push({ a: Math.atan2(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw), -dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw)), f: 1 - age / max, hit });
    };
    for (const q of this.pings) if (q.t < 2 && Math.hypot(q.x - p.x, q.z - p.z) < 130) add(q.x, q.z, q.t, 2, false);
    for (const d of this.dmgSrc) add(d.x, d.z, d.t, 2.5, true);
    return out.slice(0, 8);
  }

  private get tpsNow() {
    const p = this.p;
    return this.tps && p.phase === "ground" && p.alive && !this.drive && !this.vault && !(p.adsT > 0.85 && this.zoomLevel() >= 2);
  }

  private tagList() {
    const p = this.p;
    if (p.phase !== "ground") return [];
    const out: { x: number; y: number; name: string; hp: number; d: number }[] = [];
    const v = new THREE.Vector3();
    for (const b of this.bots) {
      if (!b.alive || b.phase !== "ground") continue;
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d > 60) continue;
      v.set(b.x, b.y + 2.15, b.z).project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      out.push({ x: (v.x * 0.5 + 0.5) * 100, y: (-v.y * 0.5 + 0.5) * 100, name: b.name, hp: Math.max(0, Math.round(b.hp)), d });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, 5);
  }

  private dmgList() {
    const out: { x: number; y: number; v: number; head: boolean; f: number }[] = [];
    const v = new THREE.Vector3();
    for (const n of this.dmgNums) {
      v.set(n.x, n.y + n.t * 0.9, n.z).project(this.camera);
      if (v.z > 1) continue;
      out.push({ x: (v.x * 0.5 + 0.5) * 100, y: (-v.y * 0.5 + 0.5) * 100, v: n.v, head: n.head, f: 1 - n.t / 0.9 });
    }
    return out;
  }

  private updateSelf(dt: number) {
    const r = this.selfRig;
    if (!r) return;
    const p = this.p;
    if (this.pressed.has("KeyV")) this.tps = !this.tps;
    const tps = this.tpsNow;
    const show = p.phase === "ground" && p.alive && !this.drive && !this.vault;
    r.group.visible = show;
    if (this.tpsGun) this.tpsGun.visible = show && tps;
    if (!show) return;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const off = tps ? 0 : 0.2;
    r.group.position.set(p.x - fx * off, p.y, p.z - fz * off);
    const spd = Math.hypot(p.vx, p.vz);
    r.group.rotation.y = p.yaw + (tps ? this.turnOff * (1 - Math.min(1, spd / 3)) : 0);
    r.group.scale.set(1, this.crouch ? 0.8 : 1, 1);
    setAnim(r, spd > 3.8 ? "run" : spd > 0.5 ? "walk" : "idle");
    r.mixer?.update(dt);
    this.selfHead?.scale.setScalar(tps ? 1 : 0.001);
    if (tps && this.tpsGun) {
      poseArms(this.bones, p.yaw, p.pitch);
      placeGun(this.tpsGun, this.bones, p.yaw, p.pitch);
    }
  }

  private checkPoi() {
    const p = this.p;
    const near = this.world.pois.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 46);
    const name = near?.name ?? "";
    if (name !== this.curPoi) {
      this.curPoi = name;
      if (name) this.toast(`📍 ${name}`);
    }
  }

  private drawPoi(ctx: CanvasRenderingContext2D, s: number, labels: boolean) {
    for (const q of this.world.pois) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(q.x, q.z, (labels ? 4 : 3) / (labels ? 1 : 1), 0, Math.PI * 2);
      ctx.fill();
      if (labels) {
        ctx.font = `bold ${15 / s}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.lineWidth = 3 / s;
        ctx.strokeStyle = "rgba(0,0,0,0.85)";
        ctx.strokeText(q.name, q.x, q.z - 8 / s);
        ctx.fillStyle = "#fff";
        ctx.fillText(q.name, q.x, q.z - 8 / s);
      }
    }
  }

  private updateDeadChutes(dt: number) {
    for (const n of this.dmgNums) n.t += dt;
    this.dmgNums = this.dmgNums.filter((n) => n.t < 0.9);
    for (const d of this.dmgSrc) d.t += dt;
    this.dmgSrc = this.dmgSrc.filter((d) => d.t < 2.5);
    for (let i = this.deadChutes.length - 1; i >= 0; i--) {
      const d = this.deadChutes[i];
      d.t += dt;
      const k = Math.min(1, d.t / 0.9);
      d.g.scale.set(1 + 0.4 * k, 1 - 0.9 * k, 1 + 0.4 * k);
      d.g.position.y = d.y0 + (d.y1 - d.y0) * k;
      d.g.rotation.x = 0.5 * k;
      if (d.t > 7) { this.scene.remove(d.g); this.deadChutes.splice(i, 1); }
    }
  }

  private placeWall() {
    const p = this.p;
    if (this.wallCd > 0 || p.phase !== "ground") return;
    if (this.wallLeft <= 0) { this.toast("ঢাল-দেয়াল শেষ"); return; }
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const alongX = Math.abs(fz) >= Math.abs(fx);
    const cx = p.x + fx * 2.4, cz = p.z + fz * 2.4, y = this.terrain.height(cx, cz);
    if (this.cols.blocked(cx, cz, y, 0.9, 1.2)) { this.toast("এখানে দেয়াল বসানো যাবে না"); return; }
    const hw = 1.8, th = 0.15;
    const x0 = alongX ? cx - hw : cx - th, x1 = alongX ? cx + hw : cx + th, z0 = alongX ? cz - th : cz - hw, z1 = alongX ? cz + th : cz + hw;
    const box = mkBox(x0, y - 0.3, z0, x1, y + 2.4, z1);
    this.cols.add(box);
    const col = this.opts.skins?.wall ?? 0x19e3ff;
    const mat = new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.75, emissive: col, emissiveIntensity: 0.35, roughness: 0.2 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 2.7, z1 - z0), mat);
    mesh.position.set((x0 + x1) / 2, y + 1.05, (z0 + z1) / 2);
    this.scene.add(mesh);
    this.walls.push({ mesh, box, t: 0, mat });
    this.wallLeft--;
    this.wallCd = 1.2;
    this.toast(`ঢাল-দেয়াল বসালেন (${this.wallLeft}টি বাকি)`);
  }

  private updateWalls(dt: number) {
    this.wallCd -= dt;
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      w.t += dt;
      if (w.t > 20) w.mat.opacity = 0.45 + 0.3 * Math.sin(w.t * 12);
      if (w.t > 24) { w.box.on = false; this.scene.remove(w.mesh); this.walls.splice(i, 1); }
    }
  }

  crouch = false;
  eyeH = 1.62;
  vault: { t: number; sx: number; sz: number; ex: number; ez: number } | null = null;

  private startVault(w: { x: number; z: number; y: number; nx: number; nz: number }) {
    const p = this.p;
    const side = (p.x - w.x) * w.nx + (p.z - w.z) * w.nz > 0 ? 1 : -1;
    const ex = w.x - side * w.nx * 1.3, ez = w.z - side * w.nz * 1.3;
    this.vault = { t: 0, sx: p.x, sz: p.z, ex, ez };
    this.crouch = false;
    p.vx = p.vz = 0;
    sfx.step();
  }

  private updateVault(dt: number) {
    const v = this.vault!;
    const p = this.p;
    v.t = Math.min(1, v.t + dt / 0.8);
    const k = v.t * v.t * (3 - 2 * v.t);
    p.x = v.sx + (v.ex - v.sx) * k;
    p.z = v.sz + (v.ez - v.sz) * k;
    p.vx = p.vz = 0;
    p.camY = p.y - 0.4 * Math.sin(v.t * Math.PI);
    p.grounded = true;
    if (v.t >= 1) {
      p.x = v.ex; p.z = v.ez; p.camY = p.y;
      this.vault = null;
      sfx.step();
      if (p.y > this.terrain.height(p.x, p.z) + 1.5) { p.grounded = false; p.vy = 1.2; this.airPeak = p.y; this.wasAir = true; }
    }
  }

  vehicles: Vehicle[] = [];
  drive: Vehicle | null = null;

  private vBlocked(x: number, z: number, y: number) {
    return Math.abs(x) > this.terrain.size / 2 - 4 || Math.abs(z) > this.terrain.size / 2 - 4 || this.cols.blocked(x, z, y, 1.0, 1.5);
  }

  private spawnVehicles() {
    const t = this.terrain;
    const cols = [0xff2d78, 0x19b8e6, 0xffb020, 0x8a4dff, 0xf2f2f2, 0x161616];
    for (let tries = 0, n = 0; n < 8 && tries < 800; tries++) {
      const x = (this.rng() * 2 - 1) * (t.size / 2 - 50);
      const z = (this.rng() * 2 - 1) * (t.size / 2 - 50);
      const h = t.height(x, z);
      if (h < 3 || Math.abs(t.height(x + 4, z) - h) > 0.8 || Math.abs(t.height(x, z + 4) - h) > 0.8 || this.vBlocked(x, z, h)) continue;
      const v = new Vehicle(cols[n % cols.length]);
      v.x = x; v.z = z; v.y = h; v.yaw = this.rng() * 6.28;
      this.scene.add(v.group);
      this.vehicles.push(v);
      n++;
    }
  }

  private updateVehicles(dt: number) {
    const t = this.terrain;
    if (this.drive && !this.p.alive) this.drive = null;
    if (!this.drive) engineSound(null);
    for (const v of this.vehicles) {
      if (v !== this.drive) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 6 * dt);
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
      if (v !== this.drive && Math.abs(v.speed) > 0.1) {
        const nx = v.x + fx * v.speed * dt, nz = v.z + fz * v.speed * dt;
        if (this.vBlocked(nx, nz, v.y)) v.speed = 0; else { v.x = nx; v.z = nz; }
      }
      const gh = (px: number, pz: number) => {
        const s = surfaceAt(t, this.cols, px, pz, v.y + 0.7, 0.6);
        return s.water ? t.water : s.g;
      }
      v.wet = surfaceAt(t, this.cols, v.x, v.z, v.y + 0.7, 0.6).water;
      v.y += (gh(v.x, v.z) - v.y) * Math.min(1, dt * 12);
      const pitch = Math.atan2(gh(v.x + fx * 2, v.z + fz * 2) - gh(v.x - fx * 2, v.z - fz * 2), 4);
      const roll = Math.atan2(gh(v.x - fz * 1.2, v.z + fx * 1.2) - gh(v.x + fz * 1.2, v.z - fx * 1.2), 2.4);
      v.group.position.set(v.x, v.y, v.z);
      v.group.rotation.set(pitch, v.yaw, roll * 0.6);
      for (const s of v.spins) s.rotation.x -= (v.speed * dt) / 0.4;
      for (const s of v.steers) s.rotation.y = v.steer * 0.6;
    }
  }

  private updateDrive(dt: number) {
    const v = this.drive!;
    const p = this.p;
    const k = this.keys;
    const thr = (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0);
    const st = (k.has("KeyA") ? 1 : 0) - (k.has("KeyD") ? 1 : 0);
    const boost = k.has("ShiftLeft") || k.has("ShiftRight");
    if (thr !== 0) v.speed += thr * (thr > 0 ? (boost ? 17 : 11) : 14) * dt;
    if (k.has("Space")) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 24 * dt);
    v.speed = Math.max(-8, Math.min(boost ? 32 : 23, v.speed));
    if (v.wet) {
      v.speed = Math.max(-4, Math.min(9, v.speed));
      if (Math.abs(v.speed) > 2 && Math.random() < dt * 14) this.spawnFx(v.x, v.y + 0.3, v.z, 0xcfeaf5, 3, 3, 0.2);
    }
    v.steer += (st * 0.55 - v.steer) * Math.min(1, dt * 6);
    v.yaw += (v.speed / 2.8) * Math.tan(v.steer / (1 + Math.abs(v.speed) * 0.06)) * dt;
    const nx = v.x - Math.sin(v.yaw) * v.speed * dt, nz = v.z - Math.cos(v.yaw) * v.speed * dt;
    if (this.vBlocked(nx, nz, v.y)) {
      const hard = Math.abs(v.speed);
      if (hard > 12) {
        p.hp -= (hard - 12) * 2.2;
        this.hurtT = 0.4;
        sfx.hurt();
        if (p.hp <= 0) this.kill(p, null, "দুর্ঘটনা");
      }
      v.speed = -v.speed * 0.3;
    } else {
      v.x = nx;
      v.z = nz;
    }
    if (Math.abs(v.speed) > 5) {
      for (const a of this.actors) {
        if (a === p || !a.alive || Math.hypot(a.x - v.x, a.z - v.z) > 2.3 || Math.abs(a.y - v.y) > 2) continue;
        this.damage(a, Math.abs(v.speed) * 7, false, p, "গাড়ি");
        v.speed *= 0.9;
      }
    }
    engineSound(Math.abs(v.speed));
    p.x = v.x; p.z = v.z; p.y = v.y; p.camY = v.y; p.vx = p.vz = 0; p.grounded = true;
    if (this.pressed.has("KeyE")) {
      for (const s of [1, -1]) {
        const ex = v.x + Math.cos(v.yaw) * 2.7 * s, ez = v.z - Math.sin(v.yaw) * 2.7 * s;
        if (!this.vBlocked(ex, ez, v.y) || s === -1) { p.x = ex; p.z = ez; p.y = this.terrain.height(ex, ez); p.camY = p.y; break; }
      }
      this.drive = null;
    }
  }

  private updatePrompt() {
    const p = this.p;
    this.promptText = "";
    this.promptAct = null;
    if (this.drive) {
      this.promptText = "E — নামুন · W/S গ্যাস-ব্রেক · A/D স্টিয়ার · Space হ্যান্ডব্রেক · Shift বুস্ট";
      return;
    }
    if (p.phase === "plane") {
      this.promptText = "F — প্লেন থেকে ঝাঁপ দিন";
      return;
    }
    if (p.phase !== "ground") return;
    let best = 99;
    const consider = (d: number, text: string, act: () => void) => {
      if (d < best) {
        best = d;
        this.promptText = text;
        this.promptAct = act;
      }
    };
    for (const w of this.world.windows) {
      const d = Math.hypot(w.x - p.x, w.z - p.z);
      if (d < 1.5 && Math.abs(w.y - p.y) < 1.2) consider(d, w.y > this.terrain.height(w.x, w.z) + 1.5 ? "E — জানালা দিয়ে লাফ দিন" : "E — জানালা টপকান", () => this.startVault(w));
    }
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (d < 4) consider(d, "E — গাড়িতে উঠুন", () => { this.drive = v; v.speed = 0; this.toast("গাড়ি চালাচ্ছেন — যেকোনো শত্রুকে ধাক্কা দিন!"); });
    }
    for (const it of this.loot) {
      const d = Math.hypot(it.x - p.x, it.z - p.z);
      if (d < 2.4 && Math.abs(it.y - p.y) < 1.8) consider(d, `E — তুলুন: ${it.label}`, () => this.pickup(it));
    }
    for (const c of this.crates) {
      if (c.opened || !c.landed) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z) - 0.4;
      if (d < 2.4 && Math.abs(c.y - p.y) < 1.8) consider(d, c.kind === "air" ? "E — এয়ারড্রপ খুলুন" : "E — লুট বক্স খুলুন", () => this.openCrate(c));
    }
    for (const d of this.world.doors) {
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      if (dist < 2.3 && Math.abs(d.y - p.y) < 2.5) consider(dist + 0.2, d.open ? "E — দরজা বন্ধ করুন" : "E — দরজা খুলুন", () => this.toggleDoor(d, !d.open, true));
    }
  }

  pickup(it: LootItem) {
    const p = this.p;
    if (it.taken) return;
    switch (it.kind) {
      case "ammo": {
        p.ammo[it.ammo!] += it.amount;
        this.toast(`+${it.amount} ${AMMO_LABEL[it.ammo!]} গুলি`);
        this.removeLoot(it);
        break;
      }
      case "med":
        p.meds++;
        this.toast("মেডকিট নিলেন (H চাপুন)");
        this.removeLoot(it);
        break;
      case "helmet":
      case "vest": {
        const a = it.kind === "helmet" ? p.helmet : p.vest;
        if (it.lvl <= a.lvl) {
          this.toast("আপনার কাছে আরও ভালো আছে");
          return;
        }
        if (a.lvl > 0) this.dropAt(p.x, p.y, p.z, it.kind, { lvl: a.lvl, tier: 1 });
        a.lvl = it.lvl;
        a.dur = it.kind === "helmet" ? HELM_DUR[it.lvl] : VEST_DUR[it.lvl];
        this.toast(`${it.label} পরলেন`);
        this.removeLoot(it);
        break;
      }
      case "weapon": {
        const def = W[it.wid!];
        const have = p.slots.findIndex((s) => s && s.def.id === def.id);
        if (have >= 0) {
          p.ammo[def.ammo!] += def.mag;
          this.toast(`${def.name}: গুলি যোগ হলো`);
          this.removeLoot(it);
          break;
        }
        let idx = p.slots.findIndex((s, i) => i > 0 && !s);
        if (idx < 0) {
          idx = p.cur > 0 ? p.cur : 1;
          const old = p.slots[idx]!;
          this.dropAt(p.x, p.y, p.z, "weapon", { wid: old.def.id, tier: old.def.tier });
        }
        p.slots[idx] = { def, mag: def.mag, zi: 0 };
        this.toast(`${def.name} নিলেন`);
        this.removeLoot(it);
        if (p.cur === 0 || idx === p.cur) {
          p.cur = idx;
          p.swap = 0.35;
          p.reload = 0;
          this.rebuildVm();
        }
        break;
      }
    }
    sfx.pickup();
  }

  // ===================== frame =====================
  private frame(now: number) {
    if (!this.running) return;
    this.raf = requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.05, (now - (this.lastT || now)) / 1000);
    this.lastT = now;
    if (dt <= 0) return;
    this.fps += (1 / dt - this.fps) * 0.05;
    this.update(dt);
    this.render();
  }

  private update(dt: number) {
    this.time += dt;
    windU.value = this.time;
    const p = this.p;
    this.updatePlanes(dt);
    this.updatePlayer(dt);
    this.updateVehicles(dt);
    this.updateWalls(dt);
    this.updateDeadChutes(dt);
    this.updateSelf(dt);
    this.checkPoi();
    for (const pg of this.pings) pg.t += dt;
    this.pings = this.pings.filter((x) => x.t < 3.5);
    this.enemySteps(dt);
    this.updatePlayerChute(dt);
    for (const b of this.bots) b.update(dt);
    this.updateZone(dt);
    this.updateAirdropSchedule();
    this.updateCrates(dt);
    this.updatePrompt();
    this.updateFx(dt);
    // doors animate
    for (const d of this.world.doors) {
      const target = d.open ? 1.75 : 0;
      if (d.ang !== target) {
        d.ang += Math.sign(target - d.ang) * Math.min(Math.abs(target - d.ang), dt * 3.5);
        d.group.rotation.y = (this.doorBase.get(d) ?? 0) + d.ang;
      }
    }
    // loot animation / visibility
    this.lootVisT -= dt;
    const showAll = this.lootVisT <= 0;
    if (showAll) this.lootVisT = 0.4;
    for (const it of this.loot) {
      if (showAll) it.mesh.visible = Math.hypot(it.x - p.x, it.z - p.z) < 90;
      if (it.mesh.visible) {
        const inner = it.mesh.getObjectByName("inner");
        if (inner) {
          inner.rotation.y += dt * 1.4;
          inner.position.y = 0.6 + Math.sin(this.time * 2 + it.id) * 0.06;
        }
      }
    }
    // timers
    this.hitT = Math.max(0, this.hitT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.dmgAngT = Math.max(0, this.dmgAngT - dt);
    this.vmKick = Math.max(0, this.vmKick - dt * 9);
    this.vmFlashT = Math.max(0, this.vmFlashT - dt);
    this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 120);
    this.toasts = this.toasts.filter((t) => this.time - t.t < 4.5);
    this.feed = this.feed.filter((t) => this.time - t.t < 7);
    this.pressed.clear();

    if (this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0 && !this.ended) {
        this.ended = true;
        const placement = this.won ? 1 : this.actors.filter((a) => a.alive).length + 1;
        this.opts.onEnd({ won: this.won, placement, kills: p.kills, survivalSec: Math.max(0, Math.floor(this.time - p.jumpTime)) });
        if (document.pointerLockElement === this.opts.canvas) document.exitPointerLock();
      }
    }

    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.emitHud();
    }
    this.mapT -= dt;
    if (this.mapT <= 0) {
      this.mapT = this.mapOpen ? 0.1 : 0.12;
      this.drawMaps();
    }
  }

  private render() {
    const p = this.p;
    const cam = this.camera;
    const zn = this.zoomNow();
    const baseFov = 75;
    cam.fov = (2 * Math.atan(Math.tan((baseFov * Math.PI) / 360) / zn) * 180) / Math.PI;
    cam.updateProjectionMatrix();
    let pitch = p.pitch;
    let yaw = p.yaw;
    if (p.adsT > 0.9 && this.zoomLevel() >= 4) {
      pitch += Math.sin(this.time * 1.3) * 0.0006 * zn;
      yaw += Math.cos(this.time * 0.9) * 0.0005 * zn;
    }
    if (p.phase === "plane") {
      const pl = this.startPlane;
      cam.position.set(pl.x - pl.dx * 34, pl.y + 10, pl.z - pl.dz * 34);
    } else {
      cam.position.set(p.x, p.camY + (p.phase === "dead" ? 0.4 : this.eyeH), p.z);
    }
    cam.rotation.set(pitch, yaw, 0);
    const tpsNow = this.tpsNow;
    if (tpsNow) {
      const dist = 3.2 - p.adsT * 1.4, side = 1.0 - p.adsT * 0.45, cp = Math.cos(pitch);
      const f = new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
      const rt = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const pv = new THREE.Vector3(p.x, p.camY + (this.crouch ? 1.15 : 1.55), p.z);
      const des = pv.clone().addScaledVector(f, -dist).addScaledVector(rt, side);
      des.y += 0.15;
      let tt = 1;
      for (let s = 1; s <= 10; s++) {
        const k = s / 10, x = pv.x + (des.x - pv.x) * k, y = pv.y + (des.y - pv.y) * k, z = pv.z + (des.z - pv.z) * k;
        if (this.terrain.height(x, z) + 0.3 > y || this.cols.blocked(x, z, y - 0.3, 0.15, 0.6)) { tt = (s - 1) / 10; break; }
      }
      cam.position.set(pv.x + (des.x - pv.x) * tt, pv.y + (des.y - pv.y) * tt, pv.z + (des.z - pv.z) * tt);
      this.tpsBack = Math.max(0.5, cam.position.distanceTo(pv));
    }
    if (this.vault) cam.rotation.z = Math.sin(this.vault.t * Math.PI * 2) * 0.08;
    if (this.drive) {
      const v = this.drive;
      cam.position.set(v.x + Math.sin(v.yaw) * 7.5, v.y + 3.4, v.z + Math.cos(v.yaw) * 7.5);
      cam.rotation.set(-0.16 + p.pitch * 0.4, v.yaw, 0);
    }
    this.world.update(0, this.time, cam.position);

    // viewmodel
    const showVm = p.phase === "ground" && !this.drive && !tpsNow && !(p.adsT > 0.85 && this.zoomLevel() >= 2);
    this.vm.visible = showVm;
    if (showVm) {
      const def = this.curSlot().def;
      const hasScope = Math.max(...def.scopes) > 1;
      const e = p.adsT * p.adsT * (3 - 2 * p.adsT);
      const moving = Math.hypot(p.vx, p.vz) > 1 && p.grounded;
      const bobA = moving ? 0.012 : 0.003;
      const bx0 = Math.sin(this.bob) * bobA * (1 - e * 0.8);
      const by0 = Math.abs(Math.cos(this.bob)) * bobA * (1 - e * 0.8) + Math.sin(this.time * 1.6) * 0.0015;
      const adsY = hasScope ? -0.105 : -0.062;
      const hipX = 0.17;
      const hipY = -0.17;
      const hipZ = -0.38;
      let rx = 0;
      let py = 0;
      if (p.reload > 0) {
        const k = 1 - p.reload / Math.max(0.1, def.reload);
        rx = Math.sin(k * Math.PI) * 0.9;
        py = -Math.sin(k * Math.PI) * 0.1;
      }
      if (p.swap > 0) {
        const k = p.swap / 0.35;
        py -= k * 0.25;
        rx += k * 0.6;
      }
      if (p.heal > 0) py -= 0.12;
      this.vm.position.set(hipX * (1 - e) + bx0, hipY * (1 - e) + (adsY + 0) * e + by0 + py, hipZ * (1 - e) * 1 + -0.3 * e + this.vmKick * 0.04);
      this.vm.rotation.set(rx + this.vmKick * 0.05, 0, 0);
      if (def.cls === "fist") {
        this.vm.position.set(0, -0.02 + by0, -0.1 + (this.vmKick > 0 ? -this.vmKick * 0.12 : 0));
      }
      this.vmFlash.visible = this.vmFlashT > 0 && def.cls !== "fist";
      if (this.vmFlash.visible) {
        this.vmFlash.rotation.z = this.rng() * 6;
        this.vmFlash.scale.setScalar(0.8 + this.rng() * 0.6);
        this.vmFlash.rotation.y = 0;
      }
    }
    this.renderer.clear();
    this.renderer.render(this.scene, cam);
    if (showVm) {
      this.renderer.clearDepth();
      this.renderer.render(this.vScene, this.vCam);
    }
  }

  // ===================== HUD / maps =====================
  private emitHud() {
    const p = this.p;
    const s = p.slots[p.cur] ?? p.slots[0]!;
    const def = s.def;
    const z = this.zone;
    let zoneLabel = "";
    if (z.state === "wait") zoneLabel = `জোন ${z.i + 1} • সংকোচন শুরু`;
    else if (z.state === "shrink") zoneLabel = `জোন ${z.i + 1} • ছোট হচ্ছে`;
    else zoneLabel = "ফাইনাল জোন";
    let airdrop = "";
    let bestD = 1e9;
    for (const c of this.crates) {
      if (c.kind !== "air" || c.opened) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bestD) bestD = d;
    }
    if (bestD < 1e9) airdrop = `📦 এয়ারড্রপ ${Math.round(bestD)} মি`;
    const heading = ((-p.yaw * 180) / Math.PI) % 360;
    const st: HudState = {
      phase: p.phase,
      hp: Math.max(0, Math.round(p.hp)),
      helmet: { ...p.helmet, dur: Math.round(p.helmet.dur) },
      vest: { ...p.vest, dur: Math.round(p.vest.dur) },
      slots: p.slots.map((q) => (q ? { id: q.def.id, name: q.def.name, mag: q.mag } : null)),
      cur: p.cur,
      weaponName: def.name,
      weaponKind: def.kind,
      isFist: def.cls === "fist",
      mag: s.mag,
      reserve: def.ammo ? p.ammo[def.ammo] : 0,
      ammoLabel: def.ammo ? AMMO_LABEL[def.ammo] : "",
      zoom: this.zoomLevel(),
      scopes: def.scopes,
      zoomIdx: s.zi,
      ads: p.adsT > 0.5,
      scoped: p.adsT > 0.85 && this.zoomLevel() >= 3 && p.phase === "ground",
      reticle: p.adsT > 0.85 && this.zoomLevel() === 2 && p.phase === "ground",
      reload: p.reload > 0 ? 1 - p.reload / Math.max(0.1, def.reload) : 0,
      heal: p.heal > 0 ? 1 - p.heal / 2.5 : 0,
      meds: p.meds,
      alive: this.actors.filter((a) => a.alive).length,
      kills: p.kills,
      time: Math.floor(this.time),
      zoneLabel,
      zoneTimer: Math.max(0, Math.ceil(z.timer)),
      zoneOutside: this.zoneOutside(p.x, p.z) > 0 && p.phase !== "plane",
      threats: this.threatList(),
      tags: this.tagList(),
      dmgn: this.dmgList(),
      prompt: this.promptText,
      toasts: this.toasts.map((t) => t.text),
      feed: this.feed.map((t) => t.text),
      heading: (heading + 360) % 360,
      hit: this.hitT,
      hitHead: this.hitHead,
      dmgAng: this.dmgAngT > 0 ? this.dmgAng : null,
      hurt: this.hurtT,
      altitude: Math.max(0, Math.round(p.y - this.terrain.height(p.x, p.z))),
      airdrop,
      mapOpen: this.mapOpen,
      swim: p.inWater,
      fps: Math.round(this.fps),
    };
    this.opts.onState(st);
  }

  private buildMapImage() {
    const S = 480;
    const cv = document.createElement("canvas");
    cv.width = cv.height = S;
    const cx = cv.getContext("2d")!;
    const img = cx.createImageData(S, S);
    const size = this.terrain.size;
    const g = this.map.ground;
    const hex = (h: number) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
    const mid = hex(g.mid);
    const high = hex(g.high);
    const sand = hex(g.sand);
    const pave = hex(g.pave);
    for (let py = 0; py < S; py++) {
      for (let px = 0; px < S; px++) {
        const x = (px / S) * size - size / 2;
        const z = (py / S) * size - size / 2;
        const h = this.terrain.height(x, z);
        const i = (py * S + px) * 4;
        let c: number[];
        if (h < 0) {
          const d = Math.min(1, -h / 8);
          c = [60 - d * 25, 120 - d * 40, 160 - d * 30];
        } else {
          const hn = Math.min(1, Math.max(0, (h - 2) / (this.map.amp * 1.3 + 6)));
          const sd = Math.max(0, 1 - h / 2);
          c = mid.map((v, k) => v * (1 - hn) + high[k] * hn);
          c = c.map((v, k) => v * (1 - sd) + sand[k] * sd);
          const pv = this.terrain.paveAt(x, z) * 0.9;
          c = c.map((v, k) => v * (1 - pv) + pave[k] * pv);
          const sh = (this.terrain.height(x + 6, z + 6) - h) * 0.06;
          c = c.map((v) => Math.max(0, Math.min(255, v * (1 - sh))));
        }
        img.data[i] = c[0];
        img.data[i + 1] = c[1];
        img.data[i + 2] = c[2];
        img.data[i + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    cx.fillStyle = "#2a2a2a";
    for (const b of this.world.buildings) {
      const px = ((b.x + size / 2) / size) * S;
      const pz = ((b.z + size / 2) / size) * S;
      cx.fillRect(px - 2.2, pz - 2.2, 4.4, 4.4);
    }
    return cv;
  }

  private drawLayer(ctx: CanvasRenderingContext2D, s: number) {
    const z = this.zone;
    const size = this.terrain.size;
    ctx.drawImage(this.mapImg, -size / 2, -size / 2, size, size);
    ctx.lineWidth = 2 / s;
    ctx.strokeStyle = "rgba(255,70,50,0.95)";
    ctx.beginPath();
    ctx.arc(z.cx, z.cz, z.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,60,40,0.14)";
    ctx.beginPath();
    ctx.rect(-size, -size, size * 2, size * 2);
    ctx.arc(z.cx, z.cz, z.r, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
    if (z.state !== "done") {
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.arc(z.tx, z.tz, z.tr, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const c of this.crates) {
      if (c.kind !== "air" || c.opened) continue;
      ctx.fillStyle = "#ff8a1a";
      ctx.strokeStyle = "#fff";
      const r = 7 / s;
      ctx.beginPath();
      ctx.rect(c.x - r / 2, c.z - r / 2, r, r);
      ctx.fill();
      ctx.stroke();
    }
    for (const pl of this.planes) {
      ctx.fillStyle = pl.kind === "air" ? "#ff8a1a" : "#ffffff";
      ctx.beginPath();
      ctx.arc(pl.x, pl.z, 5 / s, 0, Math.PI * 2);
      ctx.fill();
      if (pl === this.startPlane && this.p.phase === "plane") {
        ctx.strokeStyle = "rgba(255,255,255,0.6)";
        ctx.setLineDash([8 / s, 6 / s]);
        ctx.beginPath();
        ctx.moveTo(pl.x - pl.dx * 700, pl.z - pl.dz * 700);
        ctx.lineTo(pl.x + pl.dx * 700, pl.z + pl.dz * 700);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  private arrow(ctx: CanvasRenderingContext2D, size: number) {
    ctx.fillStyle = "#37e08a";
    ctx.strokeStyle = "#04120a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.7, size * 0.8);
    ctx.lineTo(0, size * 0.4);
    ctx.lineTo(-size * 0.7, size * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private drawMaps() {
    const p = this.p;
    const size = this.terrain.size;
    {
      const cv = this.opts.mini;
      const ctx = cv.getContext("2d");
      if (ctx) {
        const w = cv.width;
        const s = w / 260;
        ctx.save();
        ctx.clearRect(0, 0, w, w);
        ctx.beginPath();
        ctx.arc(w / 2, w / 2, w / 2 - 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = "#16303a";
        ctx.fillRect(0, 0, w, w);
        ctx.translate(w / 2, w / 2);
        ctx.rotate(p.yaw);
        ctx.scale(s, s);
        ctx.translate(-p.x, -p.z);
        this.drawLayer(ctx, s);
        this.drawPoi(ctx, s, false);
        this.drawPings(ctx, s);
        ctx.restore();
        ctx.save();
        ctx.translate(w / 2, w / 2);
        this.arrow(ctx, 7);
        ctx.restore();
      }
    }
    if (this.mapOpen) {
      const cv = this.opts.big;
      const ctx = cv.getContext("2d");
      if (ctx) {
        const w = cv.width;
        const s = w / size;
        ctx.save();
        ctx.clearRect(0, 0, w, w);
        ctx.translate(w / 2, w / 2);
        ctx.scale(s, s);
        this.drawLayer(ctx, s);
        this.drawPoi(ctx, s, true);
        this.drawPings(ctx, s);
        ctx.save();
        ctx.translate(p.x, p.z);
        ctx.rotate(-p.yaw);
        ctx.scale(1 / s, 1 / s);
        this.arrow(ctx, 9);
        ctx.restore();
        ctx.restore();
      }
    }
  }
}
