import * as THREE from "three";
import type { Game, Crate } from "./engine";
import { W, HELM_DUR, VEST_DUR, type AmmoType, type WeaponDef } from "./data";
import { setAnim } from "./realchar";
import { buildCharacter, buildParachute, setCharArmor, setCharGun, type CharRig } from "./models";
import { moveBody, surfaceAt, type Body } from "./colliders";
import type { Actor, Armor, LootItem } from "./types";

const SHIRTS = [0x2f6f9f, 0x9f3f2f, 0x3f8f4f, 0x8f6f2f, 0x6f3f8f, 0x2f8f8f, 0x8f2f5f, 0x555555, 0xb06a2a];
const PANTS = [0x2a2f3a, 0x3a3326, 0x26332a, 0x40302a];
const SKINS = [0xe0b08a, 0xc68a62, 0x9a6a46, 0xd9a37a];

const wscore = (d: WeaponDef | null) => (d ? ((d.dmg * d.pellets * d.rpm) / 60) * (0.5 + d.range / 400) * (d.cls === "shotgun" ? 0.7 : 1) : 20);

interface Goal {
  x: number;
  z: number;
  kind: "loot" | "crate" | "zone" | "wander" | "hunt";
  item?: LootItem;
  crate?: Crate;
}

export class Bot implements Actor, Body {
  isPlayer = false;
  x = 0;
  y = -1000;
  z = 0;
  vy = 0;
  yaw = 0;
  hp = 100;
  alive = true;
  helmet: Armor = { lvl: 0, dur: 0 };
  vest: Armor = { lvl: 0, dur: 0 };
  kills = 0;
  grounded = false;
  inWater = false;
  fall = 0;
  rig: CharRig;
  phase: "plane" | "air" | "ground" = "plane";
  weapon: WeaponDef | null = null;
  mag = 0;
  ammo: Partial<Record<AmmoType, number>> = {};
  meds = 0;
  skill: number;
  goal: Goal | null = null;
  target: Actor | null = null;
  seen = false;
  targetSeen = -99;
  lastX = 0;
  lastZ = 0;
  hunt: { x: number; z: number; t: number } | null = null;
  fireCd = 0;
  reactT = 0;
  burst = 0;
  reload = 0;
  heal = 0;
  think = 0;
  stuckT = 0;
  stuckX = 0;
  stuckZ = 0;
  stuckN = 0;
  sidestep = 0;
  sideDir = 1;
  strafeT = 0;
  strafeDir = 1;
  deadT = 0;
  acc = 0;
  walkT = 0;
  dropX = 0;
  dropZ = 0;
  chute: THREE.Group | null = null;
  flashT = 0;
  speedNow = 0;
  stepAcc = 0;
  removed = false;
  lastHit = -99;

  constructor(private g: Game, public id: number, public name: string, private jumpAt: number) {
    const r = g.rng;
    this.rig = buildCharacter(SHIRTS[Math.floor(r() * SHIRTS.length)], PANTS[Math.floor(r() * PANTS.length)], SKINS[Math.floor(r() * SKINS.length)]);
    this.rig.group.rotation.order = "YXZ";
    this.rig.group.visible = false;
    g.scene.add(this.rig.group);
    this.skill = (0.3 + r() * 0.55) * g.diff.skill;
  }

  private startAmmo(a: AmmoType) {
    return this.ammo[a] ?? 0;
  }

  hear(x: number, z: number, src: Actor) {
    if (this.phase !== "ground" || this.target) return;
    if (this.g.rng() < 0.6) this.hunt = { x, z, t: this.g.time };
    void src;
  }

  onHit(src: Actor | null) {
    if (!src || !src.alive || src === this) return;
    this.lastHit = this.g.time;
    if (!this.target || this.g.rng() < 0.5) {
      this.target = src;
      this.targetSeen = this.g.time;
      this.lastX = src.x;
      this.lastZ = src.z;
      this.reactT = 0.25 + (1 - this.skill) * 0.4 + this.g.diff.react;
    }
  }

  onDeath() {
    const g = this.g;
    this.rig.flash.visible = false;
    if (this.chute) {
      this.rig.group.remove(this.chute);
      this.chute = null;
    }
    if (this.weapon) {
      g.dropAt(this.x, this.y, this.z, "weapon", { wid: this.weapon.id, tier: this.weapon.tier });
      if (this.weapon.ammo) {
        const n = this.startAmmo(this.weapon.ammo);
        if (n > 3) g.dropAt(this.x, this.y, this.z, "ammo", { ammo: this.weapon.ammo, amount: Math.min(n, 40), tier: 1 });
      }
    }
    if (this.helmet.lvl) g.dropAt(this.x, this.y, this.z, "helmet", { lvl: this.helmet.lvl, tier: 1 });
    if (this.vest.lvl) g.dropAt(this.x, this.y, this.z, "vest", { lvl: this.vest.lvl, tier: 1 });
    if (this.meds > 0) g.dropAt(this.x, this.y, this.z, "med", {});
    this.phase = "ground";
  }

  private take(it: LootItem) {
    const g = this.g;
    switch (it.kind) {
      case "weapon": {
        const d = W[it.wid!];
        if (wscore(d) <= wscore(this.weapon) * 1.1) return;
        if (this.weapon) g.dropAt(this.x, this.y, this.z, "weapon", { wid: this.weapon.id, tier: this.weapon.tier });
        this.weapon = d;
        this.mag = d.mag;
        if (d.ammo) this.ammo[d.ammo] = this.startAmmo(d.ammo) + d.mag;
        setCharGun(this.rig, d);
        break;
      }
      case "ammo":
        this.ammo[it.ammo!] = this.startAmmo(it.ammo!) + it.amount;
        break;
      case "helmet":
        if (it.lvl > this.helmet.lvl) {
          this.helmet.lvl = it.lvl;
          this.helmet.dur = HELM_DUR[it.lvl];
        }
        break;
      case "vest":
        if (it.lvl > this.vest.lvl) {
          this.vest.lvl = it.lvl;
          this.vest.dur = VEST_DUR[it.lvl];
        }
        break;
      case "med":
        this.meds++;
        break;
    }
    setCharArmor(this.rig, this.helmet.lvl, this.vest.lvl);
    g.removeLoot(it);
  }

  private want(it: LootItem) {
    const g = this.g;
    if (it.y - g.terrain.height(it.x, it.z) > 1.0) return 0;
    switch (it.kind) {
      case "weapon": {
        const d = W[it.wid!];
        return wscore(d) > wscore(this.weapon) * 1.1 ? 10 + d.tier * 3 : 0;
      }
      case "ammo":
        if (this.weapon && it.ammo === this.weapon.ammo && this.startAmmo(it.ammo) < this.weapon.mag * 3) return this.startAmmo(it.ammo) < this.weapon.mag ? 12 : 6;
        return 0;
      case "helmet":
        return it.lvl > this.helmet.lvl ? 6 + it.lvl : 0;
      case "vest":
        return it.lvl > this.vest.lvl ? 6 + it.lvl : 0;
      case "med":
        return this.meds < 3 ? 4 : 0;
    }
    return 0;
  }

  private chooseDrop() {
    const g = this.g;
    const r = g.rng;
    let best: { x: number; z: number } | null = null;
    const cand = g.world.buildings.filter((b) => Math.hypot(b.x - this.x, b.z - this.z) < 170);
    if (cand.length && r() < 0.75) {
      const b = cand[Math.floor(r() * cand.length)];
      best = { x: b.x + (r() - 0.5) * 8, z: b.z + 6 };
    }
    if (!best) {
      for (let i = 0; i < 8; i++) {
        const a = r() * Math.PI * 2;
        const d = 40 + r() * 120;
        const x = Math.max(-380, Math.min(380, this.x + Math.cos(a) * d));
        const z = Math.max(-380, Math.min(380, this.z + Math.sin(a) * d));
        if (g.terrain.height(x, z) > 1.5) {
          best = { x, z };
          break;
        }
      }
    }
    if (!best) best = { x: this.x * 0.5, z: this.z * 0.5 };
    this.dropX = best.x;
    this.dropZ = best.z;
  }

  update(dt0: number) {
    const g = this.g;
    if (!this.alive) {
      this.deadT += dt0;
      const rg = this.rig.group;
      rg.position.set(this.x, this.y + 0.15, this.z);
      rg.rotation.y = this.yaw;
      rg.rotation.x = -Math.min(1.45, this.deadT * 4);
      if (this.deadT > 90 && !this.removed) {
        this.removed = true;
        g.scene.remove(rg);
      }
      return;
    }
    if (this.phase === "plane") {
      if (g.time >= this.jumpAt) {
        const pl = g.startPlane;
        this.x = pl.x;
        this.z = pl.z;
        this.y = pl.y - 3;
        this.vy = -8;
        this.phase = "air";
        this.rig.group.visible = true;
        this.chooseDrop();
      }
      return;
    }
    const p = g.p;
    const dist = Math.hypot(this.x - p.x, this.z - p.z);
    this.acc += dt0;
    if (dist > 220 && this.phase === "ground" && this.acc < 0.12) return;
    const dt = this.acc;
    this.acc = 0;
    const rg = this.rig.group;

    if (this.phase === "air") {
      const s = surfaceAt(g.terrain, g.cols, this.x, this.z, this.y, 0.35);
      const alt = this.y - s.g;
      const chute = alt < 95;
      if (chute && !this.chute) {
        this.chute = buildParachute();
        this.chute.scale.setScalar(0.8);
        rg.add(this.chute);
      }
      this.vy += ((chute ? -8 : -42) - this.vy) * Math.min(1, dt * 2.5);
      const dx = this.dropX - this.x;
      const dz = this.dropZ - this.z;
      const dd = Math.hypot(dx, dz);
      const sp = chute ? 9 : 20;
      if (dd > 3) {
        this.x += (dx / dd) * sp * dt;
        this.z += (dz / dd) * sp * dt;
        this.yaw = Math.atan2(-dx, -dz);
      }
      this.y += this.vy * dt;
      const s2 = surfaceAt(g.terrain, g.cols, this.x, this.z, this.y, 0.35);
      if (this.y <= s2.g) {
        this.y = s2.g;
        this.vy = 0;
        this.phase = "ground";
        this.grounded = true;
        if (this.chute) {
          rg.remove(this.chute);
          this.chute = null;
        }
        this.rig.armL.rotation.set(0, 0, 0);
        this.rig.armR.rotation.set(0, 0, 0);
      } else {
        this.rig.armL.rotation.set(-2.6, 0, 0.4);
        this.rig.armR.rotation.set(-2.6, 0, -0.4);
      }
      rg.position.set(this.x, this.y, this.z);
      rg.rotation.y = this.yaw;
      return;
    }

    // ---------------- ground ----------------
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.reactT = Math.max(0, this.reactT - dt);
    this.flashT = Math.max(0, this.flashT - dt);
    this.rig.flash.visible = this.flashT > 0;
    if (this.reload > 0) {
      this.reload -= dt;
      if (this.reload <= 0 && this.weapon && this.weapon.ammo) {
        const a = this.weapon.ammo;
        const take = Math.min(this.weapon.mag - this.mag, this.startAmmo(a));
        this.mag += take;
        this.ammo[a] = this.startAmmo(a) - take;
      }
    }
    if (this.heal > 0) {
      this.heal -= dt;
      if (this.heal <= 0) {
        this.hp = Math.min(100, this.hp + 45);
        this.meds--;
      }
    }
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.3 + g.rng() * 0.15;
      this.decide();
    }

    // ---- movement & combat ----
    let mx = 0;
    let mz = 0;
    let speed = 4.6 * (0.9 + this.skill * 0.25) * g.diff.speed;
    let jump = false;
    const tgt = this.target;
    const engaged = tgt && tgt.alive && this.seen && g.time - this.targetSeen < 1.0;
    if (engaged && tgt) {
      const dx = tgt.x - this.x;
      const dz = tgt.z - this.z;
      const d = Math.hypot(dx, dz);
      const want = Math.atan2(-dx, -dz);
      let err = want - this.yaw;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      const turn = (3 + this.skill * 4) * dt;
      this.yaw += Math.abs(err) < turn ? err : Math.sign(err) * turn;
      const w = this.weapon;
      const cls = w ? w.cls : "fist";
      const ideal = !w || (w.ammo && this.mag <= 0 && this.startAmmo(w.ammo) <= 0) ? 1.5 : cls === "shotgun" || cls === "pistol" || cls === "smg" || cls === "revolver" ? 14 : cls === "ar" || cls === "crossbow" ? 35 : 60;
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = 1 + g.rng() * 2;
        this.strafeDir = g.rng() < 0.5 ? -1 : 1;
      }
      if (d > ideal * 1.25) {
        mx = fx;
        mz = fz;
        speed *= 1.35;
      } else if (d < ideal * 0.5 && ideal > 5) {
        mx = -fx * 0.8;
        mz = -fz * 0.8;
      } else if (ideal > 5) {
        mx = -fz * this.strafeDir * 0.6;
        mz = fx * this.strafeDir * 0.6;
      }
      if (Math.abs(err) < 0.14 && this.reactT <= 0) this.tryShoot(tgt, d);
    } else {
      // goal movement
      const goal = this.goal;
      if (goal) {
        const dx = goal.x - this.x;
        const dz = goal.z - this.z;
        const d = Math.hypot(dx, dz);
        if (d < (goal.kind === "crate" ? 1.8 : goal.kind === "loot" ? 1.1 : 3)) {
          this.arrive(goal);
        } else {
          let ang = Math.atan2(-dx, -dz);
          if (this.sidestep > 0) {
            this.sidestep -= dt;
            ang += this.sideDir * 1.2;
            jump = true;
          }
          let err = ang - this.yaw;
          while (err > Math.PI) err -= Math.PI * 2;
          while (err < -Math.PI) err += Math.PI * 2;
          this.yaw += Math.sign(err) * Math.min(Math.abs(err), 6 * dt);
          mx = -Math.sin(this.yaw);
          mz = -Math.cos(this.yaw);
          if (goal.kind !== "wander") speed *= 1.4;
        }
      }
    }
    if (this.heal > 0 || this.reload > 0) speed *= 0.6;
    if (this.inWater) speed *= 0.5;
    const before = { x: this.x, z: this.z };
    moveBody(this, mx * speed * dt, mz * speed * dt, dt, g.terrain, g.cols, jump);
    this.speedNow = Math.hypot(this.x - before.x, this.z - before.z) / Math.max(dt, 0.001);
    if (this.fall > 0) {
      const dmg = (this.fall - 13) * 6;
      this.fall = 0;
      if (dmg > 0) {
        this.hp -= dmg;
        if (this.hp <= 0) g.kill(this, null, "");
      }
    }
    // stuck detection
    this.stuckT += dt;
    if (this.stuckT > 0.7) {
      const moved = Math.hypot(this.x - this.stuckX, this.z - this.stuckZ);
      if ((mx !== 0 || mz !== 0) && moved < 0.5 && !engaged) {
        this.stuckN++;
        this.sidestep = 0.8;
        this.sideDir = g.rng() < 0.5 ? -1 : 1;
        if (this.stuckN > 3) {
          this.goal = null;
          this.stuckN = 0;
        }
      } else if (moved > 1.5) this.stuckN = 0;
      this.stuckT = 0;
      this.stuckX = this.x;
      this.stuckZ = this.z;
    }

    // ---- animation ----
    rg.visible = dist < 300;
    rg.position.set(this.x, this.y, this.z);
    rg.rotation.y = this.yaw;
    this.walkT += this.speedNow * dt * 1.6;
    if (this.rig.mixer) {
      setAnim(this.rig, this.speedNow > 3.8 ? "run" : this.speedNow > 0.5 ? "walk" : "idle");
      this.rig.mixer.update(dt);
    }
    const sw = Math.min(1, this.speedNow / 5) * 0.8;
    this.rig.legL.rotation.x = Math.sin(this.walkT) * sw;
    this.rig.legR.rotation.x = -Math.sin(this.walkT) * sw;
    const k = Math.sin(this.walkT);
    (this.rig.legL.userData.shin as THREE.Object3D).rotation.x = -Math.max(0, k) * sw * 1.5 - 0.05;
    (this.rig.legR.userData.shin as THREE.Object3D).rotation.x = -Math.max(0, -k) * sw * 1.5 - 0.05;
    if (!this.rig.mixer) this.rig.group.position.y += Math.abs(k) * sw * 0.05;
    if (!this.weapon) {
      this.rig.armL.rotation.x = -Math.sin(this.walkT) * sw;
      this.rig.armR.rotation.x = Math.sin(this.walkT) * sw;
    }
  }

  private arrive(goal: Goal) {
    const g = this.g;
    if (goal.kind === "loot" && goal.item && !goal.item.taken) this.take(goal.item);
    if (goal.kind === "crate" && goal.crate && !goal.crate.opened) g.openCrate(goal.crate);
    this.goal = null;
    this.think = 0;
  }

  private tryShoot(a: Actor, dist: number) {
    const g = this.g;
    const w = this.weapon;
    if (this.fireCd > 0 || this.reload > 0 || this.heal > 0) return;
    const noAmmo = !w || (w.ammo !== null && this.mag <= 0 && this.startAmmo(w.ammo) <= 0);
    if (noAmmo) {
      if (dist < 2.4) {
        this.fireCd = 0.6;
        g.damage(a, 8, false, this, "ঘুষি");
      }
      return;
    }
    if (this.mag <= 0) {
      this.reload = w.reload * 1.1;
      return;
    }
    this.mag--;
    const ox = this.x;
    const oy = this.y + 1.55;
    const oz = this.z;
    const ty = a.y + 0.95 + g.rng() * 0.65;
    let dx = a.x - ox;
    let dy = ty - oy;
    let dz = a.z - oz;
    const l = Math.hypot(dx, dy, dz);
    dx /= l;
    dy /= l;
    dz /= l;
    const spread = w.spread * 0.8 + (1.7 - this.skill) * (0.7 + dist * 0.03);
    const from = new THREE.Vector3();
    if (this.rig.gun) this.rig.flash.getWorldPosition(from);
    else from.set(ox, oy, oz);
    g.fireRay(this, ox, oy, oz, dx, dy, dz, w, spread, from);
    this.flashT = 0.05;
    g.soundShot(w, ox, oy, oz);
    g.noise(this.x, this.z, w.silent ? 22 : 140, this);
    if (w.auto) {
      this.burst--;
      if (this.burst <= 0) {
        this.burst = 3 + Math.floor(g.rng() * 5);
        this.fireCd = 0.25 + g.rng() * 0.45;
      } else this.fireCd = 60 / w.rpm;
    } else this.fireCd = (60 / w.rpm) * (1.1 + g.rng() * 0.6);
  }

  private decide() {
    const g = this.g;
    const eyeY = this.y + 1.55;
    setCharArmor(this.rig, this.helmet.lvl, this.vest.lvl);
    // doors in the way
    for (const d of g.world.doors) {
      if (d.open) continue;
      if (Math.abs(d.x - this.x) < 2 && Math.abs(d.z - this.z) < 2 && Math.abs(d.y - this.y) < 2.5) g.toggleDoor(d, true);
    }
    // find enemies
    const range = this.weapon && (this.weapon.cls === "sniper" || this.weapon.cls === "dmr") ? 150 : 100;
    let best: Actor | null = null;
    let bd = range;
    for (const a of g.actors) {
      if (a === this || !a.alive || a.y < -500) continue;
      if (!this.weapon && g.time - this.lastHit > 6) continue;
      const pa = a as Bot;
      if (!a.isPlayer && pa.phase !== "ground") continue;
      if (a.isPlayer && g.p.phase !== "ground") continue;
      const d = Math.hypot(a.x - this.x, a.z - this.z);
      if (d >= bd) continue;
      if (g.hasLOS(this.x, eyeY, this.z, a.x, a.y + 1.3, a.z)) {
        best = a;
        bd = d;
      }
    }
    if (best) {
      if (this.target !== best) this.reactT = 0.2 + (1 - this.skill) * 0.6 + g.diff.react;
      this.target = best;
      this.seen = true;
      this.targetSeen = g.time;
      this.lastX = best.x;
      this.lastZ = best.z;
    } else {
      this.seen = false;
      if (this.target && (!this.target.alive || g.time - this.targetSeen > 6)) this.target = null;
    }
    if (this.seen) {
      if (this.weapon && this.weapon.ammo && this.mag < this.weapon.mag * 0.25 && this.startAmmo(this.weapon.ammo) > 0 && this.reload <= 0) this.reload = this.weapon.reload;
      return;
    }
    // reload while safe
    if (this.weapon && this.weapon.ammo && this.mag < this.weapon.mag && this.startAmmo(this.weapon.ammo) > 0 && this.reload <= 0) this.reload = this.weapon.reload;
    if (this.hp < 55 && this.meds > 0 && this.heal <= 0) this.heal = 2.5;

    // zone first
    const z = g.zone;
    const outsideNow = g.zoneOutside(this.x, this.z) > -8;
    const outsideNext = Math.hypot(this.x - z.tx, this.z - z.tz) > z.tr - 8 && (z.state === "shrink" || z.timer < 20);
    if (outsideNow || outsideNext) {
      const a = g.rng() * Math.PI * 2;
      const r = Math.sqrt(g.rng()) * z.tr * 0.6;
      if (!this.goal || this.goal.kind !== "zone") this.goal = { x: z.tx + Math.cos(a) * r, z: z.tz + Math.sin(a) * r, kind: "zone" };
      return;
    }
    // hunt a noise / last known enemy
    if (this.target && this.target.alive) {
      this.goal = { x: this.lastX, z: this.lastZ, kind: "hunt" };
      return;
    }
    if (this.hunt && g.time - this.hunt.t < g.diff.hunt && this.skill > 0.4) {
      this.goal = { x: this.hunt.x, z: this.hunt.z, kind: "hunt" };
      return;
    }
    if (this.goal && this.goal.kind !== "wander") {
      if (this.goal.item?.taken || this.goal.crate?.opened) this.goal = null;
      else return;
    }
    // loot
    let bi: LootItem | null = null;
    let bs = 0;
    for (const it of g.loot) {
      const d = Math.hypot(it.x - this.x, it.z - this.z);
      if (d > 90) continue;
      const w = this.want(it);
      if (w <= 0) continue;
      const sc = (w * 100) / (d + 15);
      if (sc > bs) {
        bs = sc;
        bi = it;
      }
    }
    // airdrop & crates
    let bc: Crate | null = null;
    let bcs = 0;
    for (const c of g.crates) {
      if (c.opened || !c.landed) continue;
      const d = Math.hypot(c.x - this.x, c.z - this.z);
      if (c.y - g.terrain.height(c.x, c.z) > 1.0) continue;
      const lim = c.kind === "air" ? 230 : 70;
      if (d > lim) continue;
      const sc = ((c.kind === "air" ? 14 : 5) * 100) / (d + 15);
      if (sc > bcs) {
        bcs = sc;
        bc = c;
      }
    }
    if (bc && bcs > bs) {
      this.goal = { x: bc.x, z: bc.z, kind: "crate", crate: bc };
      return;
    }
    if (bi) {
      this.goal = { x: bi.x, z: bi.z, kind: "loot", item: bi };
      return;
    }
    if (!this.goal) {
      for (let i = 0; i < 6; i++) {
        const a = g.rng() * Math.PI * 2;
        const d = 25 + g.rng() * 60;
        const x = this.x + Math.cos(a) * d;
        const zz = this.z + Math.sin(a) * d;
        if (Math.abs(x) < 380 && Math.abs(zz) < 380 && g.terrain.height(x, zz) > 1.0 && g.zoneOutside(x, zz) < -10) {
          this.goal = { x, z: zz, kind: "wander" };
          break;
        }
      }
    }
  }
}
