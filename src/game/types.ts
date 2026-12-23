import type * as THREE from "three";
import type { AmmoType } from "./data";

export interface Armor {
  lvl: number;
  dur: number;
}

export type LootKind = "weapon" | "ammo" | "helmet" | "vest" | "med";

export interface LootItem {
  id: number;
  kind: LootKind;
  wid?: string;
  ammo?: AmmoType;
  amount: number;
  lvl: number;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Object3D;
  taken: boolean;
  label: string;
  tier: number;
}

export interface Actor {
  id: number;
  name: string;
  isPlayer: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  hp: number;
  alive: boolean;
  helmet: Armor;
  vest: Armor;
  kills: number;
}
