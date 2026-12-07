// The connected city diorama: a night ground with a glowing grid, a star dome, the central 5G
// tower and four hexagonal district platforms around it. Persistent beams run from the tower to
// each district so the network is always visibly "on"; districts are built by their own modules.

import * as THREE from 'three';
import { mat, glow, holo, cyl, label } from './util.js';

export const TOWER_TIP = new THREE.Vector3(0, 24, 0);

export function buildWorld(scene, fx, districts) {
  scene.background = new THREE.Color(0x060a18);
  scene.fog = new THREE.Fog(0x060a18, 110, 260);

  // ── lights ─────────────────────────────────────────────────────────────────
  const hemi = new THREE.HemisphereLight(0x9cb8ff, 0x2a1a4a, 1.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1e0, 2.6);
  sun.position.set(-30, 60, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 160 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x7a5cff, 0.8);
  rim.position.set(40, 20, -50);
  scene.add(rim);

  // ── ground ─────────────────────────────────────────────────────────────────
  const ground = new THREE.Mesh(new THREE.CircleGeometry(150, 96), mat(0x0b1126, { rough: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(220, 110, 0x2a4c8c, 0x152548);
  grid.material.transparent = true;
  grid.material.opacity = 0.35;
  grid.material.depthWrite = false;
  grid.position.y = 0.02;
  scene.add(grid);

  // ── stars ──────────────────────────────────────────────────────────────────
  const N = 1800, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.95);
    const r = 330;
    pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) + 10, r * Math.sin(ph) * Math.sin(th)], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbfd4ff, size: 1.3, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.85 }));
  scene.add(stars);

  // ── central tower ──────────────────────────────────────────────────────────
  const tower = new THREE.Group();
  scene.add(tower);
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.6, 0.6, 48), mat(0x141c3a, { rough: 0.7 }));
  plaza.position.y = 0.3; plaza.receiveShadow = true;
  tower.add(plaza);
  const plazaRing = new THREE.Mesh(new THREE.TorusGeometry(7.1, 0.08, 8, 96), glow(0x36f1ff, 2.2));
  plazaRing.rotation.x = Math.PI / 2; plazaRing.position.y = 0.62;
  tower.add(plazaRing);
  // lattice mast: tapered edges + a slim core
  const mastGeo = new THREE.CylinderGeometry(0.35, 1.9, 22, 4, 7, true);
  const lattice = new THREE.LineSegments(new THREE.WireframeGeometry(mastGeo), new THREE.LineBasicMaterial({ color: 0xbcd0ff, transparent: true, opacity: 0.75 }));
  lattice.position.y = 11.6;
  tower.add(lattice);
  const core = cyl(0.22, 0.5, 22, mat(0xdfe6f5, { metal: 0.6, rough: 0.3 }), 10);
  core.position.y = 11.6;
  tower.add(core);
  // antenna panels
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.6, 0.22), mat(0xf2f5ff, { rough: 0.4 }));
    p.position.set(Math.sin(a) * 0.85, 19.5, Math.cos(a) * 0.85);
    p.rotation.y = a;
    p.castShadow = true;
    tower.add(p);
  }
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14), glow(0xff4d6d, 4));
  tip.position.copy(TOWER_TIP);
  tower.add(tip);
  const halos = [];
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(2.4 + i * 1.1, 0.05, 8, 80), holo(0x36f1ff, 0.6));
    h.position.y = 15 + i * 2.6;
    h.rotation.x = Math.PI / 2;
    tower.add(h);
    halos.push(h);
  }
  const tLabel = label('5G • AI • CLOUD', { size: 60, scale: 1.6, border: '#36f1ff', color: '#e8fbff' });
  tLabel.position.set(0, 27, 0);
  tower.add(tLabel);

  // ── district platforms ─────────────────────────────────────────────────────
  const pickables = [];
  const beams = [];
  for (const d of districts) {
    const g = new THREE.Group();
    g.position.copy(d.center);
    scene.add(g);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(13, 13.8, 0.8, 6), mat(0x121a36, { rough: 0.8 }));
    top.rotation.y = Math.PI / 6;
    top.position.y = 0.0;
    top.receiveShadow = true;
    top.userData.chapter = d.id;
    g.add(top);
    pickables.push(top);
    const pts = [];
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; pts.push(new THREE.Vector3(Math.sin(a) * 13.05, 0.42, Math.cos(a) * 13.05)); }
    const rimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: d.color }));
    g.add(rimLine);
    const rimGlow = new THREE.Mesh(new THREE.CylinderGeometry(13.85, 13.85, 0.12, 6, 1, true), holo(d.color, 0.5));
    rimGlow.rotation.y = Math.PI / 6; rimGlow.position.y = 0.4;
    g.add(rimGlow);
    const lb = label(d.name, { size: 64, scale: 2.1, border: '#' + new THREE.Color(d.color).getHexString(), dot: true });
    lb.position.set(0, 12.5, -6);
    g.add(lb);
    d.platformLabel = lb;
    beams.push(fx.beam(TOWER_TIP, d.center.clone().add(new THREE.Vector3(0, 9, 0)), { color: d.color, count: 7, size: 0.22, rate: 0.22, persist: true, line: 0.28, lift: 4 }));
  }

  return {
    sun, hemi, pickables, beams, halos, tip,
    update(dt, t) {
      halos.forEach((h, i) => { h.rotation.z = t * (0.4 + i * 0.25) * (i % 2 ? -1 : 1); h.position.y = 15 + i * 2.6 + Math.sin(t * 1.2 + i) * 0.25; });
      tip.material.emissiveIntensity = 3 + Math.sin(t * 4) * 1.5;
      plazaRing.material.emissiveIntensity = 1.8 + Math.sin(t * 2) * 0.6;
      stars.rotation.y = t * 0.004;
    },
  };
}
