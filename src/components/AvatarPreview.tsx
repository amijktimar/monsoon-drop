"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { buildCharacter } from "@/game/models";
import { CHARS } from "@/game/characters";
import { instance, preload, setAnim } from "@/game/realchar";

export default function AvatarPreview({ charId, outfit }: { charId: string; outfit: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const c = CHARS.find((x) => x.id === charId) ?? CHARS[0];
    const o = c.outfits[outfit] ?? c.outfits[0];
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(r.domElement);
    r.domElement.style.cssText = "width:100%;height:100%;display:block";
    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
    cam.position.set(0, 1.15, 5.2);
    cam.lookAt(0, 0.92, 0);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.5));
    const key = new THREE.DirectionalLight(0xfff0dd, 3);
    key.position.set(2, 3, 3);
    const rim = new THREE.DirectionalLight(0x19e3ff, 3.2);
    rim.position.set(-3, 2, -3);
    const rim2 = new THREE.DirectionalLight(0xff3d9a, 3);
    rim2.position.set(3, 1.5, -3);
    sc.add(key, rim, rim2);
    const rig = buildCharacter(o[0], o[1], c.skin, { hair: c.hair, style: c.style, build: c.build });
    rig.armL.rotation.z = 0.1;
    rig.armR.rotation.z = -0.1;
    sc.add(rig.group);
    let cur: THREE.Object3D = rig.group;
    let mixer: THREE.AnimationMixer | null = null;
    let pose: (() => void) | undefined;
    let gone = false;
    const mname = c.model;
    preload(mname).then(() => {
      const inst = gone ? null : instance(mname, o[0]);
      if (!inst) return;
      sc.remove(rig.group);
      sc.add(inst.root);
      cur = inst.root;
      mixer = inst.mixer;
      pose = inst.pose;
      setAnim(inst, mname === "Michelle" ? "sambadance" : mname === "Robot" ? "dance" : "idle");
    });
    const clock = new THREE.Clock();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.06, 40), new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.6, roughness: 0.3 }));
    disc.position.y = -0.03;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.02, 8, 48), new THREE.MeshBasicMaterial({ color: 0xff3d9a }));
    ring.rotation.x = Math.PI / 2;
    sc.add(disc, ring);
    let rot = 0, drag = false, lx = 0, raf = 0;
    const dn = (e: PointerEvent) => { drag = true; lx = e.clientX; };
    const mv = (e: PointerEvent) => { if (drag) { rot += (e.clientX - lx) * 0.01; lx = e.clientX; } };
    const up = () => { drag = false; };
    r.domElement.addEventListener("pointerdown", dn);
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    const size = () => { const w = el.clientWidth || 300, h = el.clientHeight || 400; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const s = t / 1000;
      cur.rotation.y = Math.PI + rot + (drag ? 0 : Math.sin(s * 0.6) * 0.55);
      mixer?.update(clock.getDelta());
      pose?.();
      r.render(sc, cam);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      r.dispose();
      r.domElement.remove();
    };
  }, [charId, outfit]);
  return <div ref={ref} className="h-full w-full cursor-grab touch-none" />;
}
