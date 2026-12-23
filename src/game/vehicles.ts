import * as THREE from "three";
import { stdMat } from "./models";

const ext = (shape: THREE.Shape, depth: number, bevel: number) => {
  const gm = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 });
  gm.translate(0, 0, -depth / 2);
  gm.rotateY(Math.PI / 2);
  return gm;
};
const poly = (pts: number[][]) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };

export class Vehicle {
  group = new THREE.Group();
  spins: THREE.Group[] = [];
  steers: THREE.Group[] = [];
  x = 0; y = 0; z = 0; yaw = 0; speed = 0; steer = 0; wet = false;
  constructor(color: number) {
    const g = this.group;
    g.rotation.order = "YXZ";
    const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.65, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1620, metalness: 0.9, roughness: 0.05 });
    const add = (m: THREE.Mesh) => { m.castShadow = true; g.add(m); return m; };
    add(new THREE.Mesh(ext(poly([[-2.25, 0.38], [-2.3, 0.62], [-2.2, 0.95], [-1.5, 1.02], [-0.75, 1.5], [0.55, 1.52], [1.25, 1.02], [2.2, 0.9], [2.3, 0.62], [2.25, 0.38]]), 1.7, 0.1), paint));
    add(new THREE.Mesh(ext(poly([[-1.3, 1.08], [-0.78, 1.46], [0.5, 1.48], [1.08, 1.08]]), 1.95, 0.01), glass));
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.86), glass);
    ws.rotation.x = -2.19; ws.position.set(0, 1.36, -0.96); g.add(ws);
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.8), glass);
    rw.rotation.x = -1.0; rw.position.set(0, 1.34, 1.18); g.add(rw);
    const dark = stdMat(0x0a0a0c, 0.7, 0.3);
    const lamp = (c: number, e: number) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: 1.6 });
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
    box(1.0, 0.2, 0.08, 0, 0.6, -2.42, dark);
    box(2.0, 0.14, 0.2, 0, 0.42, -2.36, dark);
    box(2.0, 0.14, 0.2, 0, 0.42, 2.36, dark);
    for (const sx of [-0.66, 0.66]) {
      box(0.4, 0.14, 0.08, sx, 0.82, -2.4, lamp(0xfff6d0, 0xffe9a0));
      box(0.42, 0.12, 0.08, sx, 0.84, 2.4, lamp(0xc81c1c, 0xff2020));
      box(0.14, 0.1, 0.22, sx * 1.6, 1.12, -0.55, paint);
    }
    box(1.8, 0.06, 0.5, 0, 1.12, 2.1, paint);
    for (const sx of [-1.05, 1.05]) { box(0.02, 0.5, 0.01, sx, 0.8, -0.2, dark); box(0.02, 0.5, 0.01, sx, 0.8, 0.95, dark); }
    const ug = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 4.0), new THREE.MeshBasicMaterial({ color: 0x19e3ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    ug.rotation.x = -Math.PI / 2; ug.position.y = 0.12; g.add(ug);
    const tire = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 20); tire.rotateZ(Math.PI / 2);
    const rim = new THREE.CylinderGeometry(0.26, 0.26, 0.32, 12); rim.rotateZ(Math.PI / 2);
    const arch = new THREE.CylinderGeometry(0.47, 0.47, 0.34, 16); arch.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1, -1.45], [1, -1.45], [-1, 1.45], [1, 1.45]]) {
      const st = new THREE.Group();
      st.position.set(wx * 0.88, 0.4, wz);
      const archM = new THREE.Mesh(arch, dark);
      archM.position.set(wx * 0.78, 0.4, wz);
      g.add(archM);
      const sp = new THREE.Group();
      const t = new THREE.Mesh(tire, stdMat(0x131313, 0.9, 0)); t.castShadow = true;
      const rimM = new THREE.Mesh(rim, stdMat(0xc8ccd2, 0.25, 0.9));
      sp.add(t, rimM);
      for (let k = 0; k < 5; k++) { const sk = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.05, 0.4), stdMat(0x9aa0a8, 0.3, 0.9)); sk.rotation.x = (k / 5) * Math.PI; sp.add(sk); }
      st.add(sp);
      g.add(st);
      this.spins.push(sp);
      if (wz < 0) this.steers.push(st);
    }
  }
}
