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

export interface RealInst { pose?: () => void; root: THREE.Group; mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction>; cur?: string }

/** clone of the model, facing -z like the procedural rig, normalised to ~1.8 m with feet on y=0 */
export function instance(name: string, tint?: number): RealInst | null {
  const g = cache[name];
  if (!g) return null;
  const model = clone(g.scene) as THREE.Group;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const h = Math.max(0.01, box.max.y - box.min.y);
  const k = 1.8 / h;
  model.scale.setScalar(k);
  model.position.y = -box.min.y * k;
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
  const inst: RealInst = { root, mixer, actions };
  if (name === "ReadyPlayer") {
    const bones = findBones(model);
    inst.pose = () => poseDown(root, bones);
  }
  return inst;
}

export function setAnim(r: { actions?: Record<string, THREE.AnimationAction>; cur?: string }, name: string) {
  if (!r.actions || r.cur === name) return;
  const next = r.actions[name];
  if (!next) return;
  if (r.cur) r.actions[r.cur]?.fadeOut(0.25);
  next.reset().fadeIn(0.25).play();
  r.cur = name;
}

/** bone lookup by lower-cased name without the "mixamorig" prefix */
export function findBones(root: THREE.Object3D) {
  const b: Record<string, THREE.Object3D> = {};
  root.traverse((o) => { if ((o as THREE.Bone).isBone) b[o.name.replace(/^mixamorig/i, "").toLowerCase()] = o; });
  return b;
}

const _bp = new THREE.Vector3(), _cp = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
function aimBone(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3) {
  bone.updateWorldMatrix(true, false);
  child.updateWorldMatrix(true, false);
  bone.getWorldPosition(_bp);
  child.getWorldPosition(_cp);
  _cp.sub(_bp).normalize();
  _q.setFromUnitVectors(_cp, dir);
  bone.getWorldQuaternion(_q2);
  _q2.premultiply(_q);
  bone.parent!.getWorldQuaternion(_q);
  bone.quaternion.copy(_q.invert().multiply(_q2));
  bone.updateMatrixWorld(true);
}

/** two-handed rifle hold: arms follow the aim direction (call after the mixer update) */
export function poseArms(b: Record<string, THREE.Object3D>, yaw: number, pitch: number) {
  const { rightarm: ra, rightforearm: rf, righthand: rh, leftarm: la, leftforearm: lf, lefthand: lh } = b;
  if (!ra || !rf || !rh || !la || !lf || !lh) return;
  const qa = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
  const D = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize().applyQuaternion(qa);
  aimBone(ra, rf, D(0.22, -0.5, -0.85));
  aimBone(rf, rh, D(-0.45, 0.05, -1));
  aimBone(la, lf, D(-0.1, -0.35, -0.95));
  aimBone(lf, lh, D(0.4, 0.1, -1));
}

/** put a gun (grip at origin, muzzle toward -z) into the right hand, aimed along yaw/pitch */
export function placeGun(gun: THREE.Object3D, b: Record<string, THREE.Object3D>, yaw: number, pitch: number) {
  const rh = b.righthand;
  if (!rh) return;
  const qa = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
  rh.getWorldPosition(gun.position);
  gun.position.add(new THREE.Vector3(0.14, 0.04, 0.02).applyQuaternion(qa));
  gun.quaternion.copy(qa);
}

/** relaxed standing arms for models that ship without animations */
export function poseDown(root: THREE.Object3D, b: Record<string, THREE.Object3D>) {
  const { leftarm: la, leftforearm: lf, lefthand: lh, rightarm: ra, rightforearm: rf, righthand: rh } = b;
  if (!la || !lf || !lh || !ra || !rf || !rh) return;
  const q = new THREE.Quaternion();
  root.getWorldQuaternion(q);
  const D = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize().applyQuaternion(q);
  aimBone(la, lf, D(-0.16, -1, -0.03));
  aimBone(lf, lh, D(-0.06, -1, -0.12));
  aimBone(ra, rf, D(0.16, -1, -0.03));
  aimBone(rf, rh, D(0.06, -1, -0.12));
}
