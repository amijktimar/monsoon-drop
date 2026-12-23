import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

const cache: Record<string, GLTF> = {};
const b64 = (s: string) => {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
};

/** loads a rigged human model (embedded base64 when present, else /models/<name>.glb) */
export async function preload(name: string) {
  if (cache[name]) return true;
  try {
    const emb = (globalThis as unknown as { __MODELS__?: Record<string, string> }).__MODELS__?.[name];
    const buf = emb ? b64(emb) : await (await fetch(`/models/${name}.glb`)).arrayBuffer();
    cache[name] = await new GLTFLoader().parseAsync(buf, "");
    return true;
  } catch {
    return false;
  }
}
export const ready = (name: string) => !!cache[name];

export interface RealInst { root: THREE.Group; mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction>; cur?: string }

/** clone of the model, facing -z like the procedural rig, normalised to ~1.8 m with feet on y=0 */
export function instance(name: string, tint?: number): RealInst | null {
  const g = cache[name];
  if (!g) return null;
  const model = clone(g.scene) as THREE.Group;
  model.updateMatrixWorld(true);
  let lo = Infinity, hi = -Infinity;
  const v = new THREE.Vector3();
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) { o.getWorldPosition(v); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
  });
  const h = Math.max(0.01, (hi - lo) / 0.88);
  const k = 1.8 / h;
  model.scale.setScalar(k);
  model.position.y = -(lo - 0.05 * h) * k;
  const root = new THREE.Group();
  root.add(model);
  model.rotation.y = name === "Soldier" ? 0 : Math.PI;
  const tc = tint !== undefined ? new THREE.Color(tint).lerp(new THREE.Color(0xffffff), 0.5) : null;
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.frustumCulled = false;
    if (tc) {
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      mat.color.multiply(tc);
      m.material = mat;
    }
  });
  const mixer = new THREE.AnimationMixer(model);
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const c of g.animations) actions[c.name.toLowerCase()] = mixer.clipAction(c);
  return { root, mixer, actions };
}

export function setAnim(r: { actions?: Record<string, THREE.AnimationAction>; cur?: string }, name: string) {
  if (!r.actions || r.cur === name) return;
  const next = r.actions[name];
  if (!next) return;
  if (r.cur) r.actions[r.cur]?.fadeOut(0.25);
  next.reset().fadeIn(0.25).play();
  r.cur = name;
}
