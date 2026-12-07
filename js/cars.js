// Connected-cars district: a loop road with connected EVs, a crosswalk hidden behind a parked
// truck, a roadside unit (RSU) and a solar charging hub in the infield. Features: V2X hazard
// warning (every approaching car brakes before the pedestrian is visible), smart EV charging and
// an over-the-air software update delivered to a moving car.

import * as THREE from 'three';
import { mat, glow, holo, box, cyl, label, clamp, lerp, smooth } from './util.js';
import { TOWER_TIP } from './world.js';

const ROAD_W = 3.4;
const CROSS_X = 1.0;

function makeCar(color) {
  const g = new THREE.Group();
  const paint = mat(color, { rough: 0.25, metal: 0.55 });
  g.add(box(2.1, 0.5, 1.0, paint, 0, 0.42, 0));
  const cabin = box(1.15, 0.42, 0.88, mat(0x0e1626, { rough: 0.1, metal: 0.8 }), -0.15, 0.86, 0); g.add(cabin);
  const roof = box(0.9, 0.06, 0.8, paint, -0.18, 1.1, 0); g.add(roof);
  const wheels = [];
  for (const x of [-0.65, 0.65]) for (const z of [-0.5, 0.5]) {
    const w = cyl(0.22, 0.22, 0.16, mat(0x111318), 14); w.rotation.x = Math.PI / 2; w.position.set(x, 0.22, z); g.add(w); wheels.push(w);
  }
  const head = box(0.04, 0.08, 0.86, glow(0xeaf6ff, 3), 1.06, 0.52, 0); g.add(head);
  const tailMat = glow(0xff2240, 1.2);
  const tail = box(0.04, 0.08, 0.86, tailMat, -1.06, 0.52, 0); g.add(tail);
  const underMat = holo(0x36f1ff, 0.55);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), underMat); under.rotation.x = -Math.PI / 2; under.position.y = 0.04; g.add(under);
  return { g, wheels, tailMat, underMat };
}

function makePerson(shirt) {
  const g = new THREE.Group();
  const legs = box(0.34, 0.8, 0.22, mat(0x2a3350), 0, 0.4, 0); g.add(legs);
  const body = box(0.46, 0.65, 0.28, mat(shirt), 0, 1.12, 0); g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), mat(0xc58c62)); head.position.y = 1.62; head.castShadow = true; g.add(head);
  return g;
}

function windowsTexture(seed) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d'); c.fillStyle = '#0d1428'; c.fillRect(0, 0, 64, 128);
  let s = seed;
  for (let y = 4; y < 128; y += 10) for (let x = 4; x < 64; x += 10) {
    s = (s * 9301 + 49297) % 233280;
    if (s / 233280 > 0.45) { c.fillStyle = s % 3 ? '#ffd38a' : '#9fe8ff'; c.fillRect(x, y, 6, 6); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Cars {
  constructor({ scene, fx, center, color }) {
    this.fx = fx;
    this.color = color;
    const g = (this.group = new THREE.Group());
    g.position.copy(center).setY(0.4);
    scene.add(g);
    this.mode = { hazard: 0, charge: -1, ota: -1 };

    // ── road ─────────────────────────────────────────────────────────────────
    const shape = [];
    const hx = 8.6, hz = 6.4, r = 3.2, cz = 0.6;
    const corner = (cx, czz, a0) => { for (let i = 0; i <= 8; i++) { const a = a0 + (i / 8) * (Math.PI / 2); shape.push(new THREE.Vector3(cx + Math.cos(a) * r, 0, czz + Math.sin(a) * r)); } };
    // counter-clockwise seen from above (+y): front straight runs toward -x
    corner(hx - r, cz + hz - r, 0);
    corner(-hx + r, cz + hz - r, Math.PI / 2);
    corner(-hx + r, cz - hz + r, Math.PI);
    corner(hx - r, cz - hz + r, Math.PI * 1.5);
    this.curve = new THREE.CatmullRomCurve3(shape, true, 'centripetal');
    this.L = this.curve.getLength();
    const N = 200, P = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, p = this.curve.getPointAt(u % 1), t = this.curve.getTangentAt(u % 1);
      const n = new THREE.Vector3(-t.z, 0, t.x);
      P.push(p.x + n.x * ROAD_W / 2, 0.03, p.z + n.z * ROAD_W / 2, p.x - n.x * ROAD_W / 2, 0.03, p.z - n.z * ROAD_W / 2);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    rg.setIndex(idx); rg.computeVertexNormals();
    const road = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x23283a, roughness: 0.9, side: THREE.DoubleSide }));
    road.receiveShadow = true; g.add(road);
    const dash = new THREE.Line(new THREE.BufferGeometry().setFromPoints(this.curve.getSpacedPoints(160).map((p) => p.setY(0.06))), new THREE.LineDashedMaterial({ color: 0xffe9a8, dashSize: 0.6, gapSize: 0.6 }));
    dash.computeLineDistances(); g.add(dash);

    // crosswalk on the front straight
    const front = cz + hz;
    for (let i = -3; i <= 3; i++) g.add(box(0.5, 0.02, 0.32, mat(0xf2f2f2, { rough: 0.6 }), CROSS_X, 0.05, front + i * 0.46));
    this.crossS = this.sOf(new THREE.Vector3(CROSS_X, 0, front));

    // parked truck that hides the pedestrian
    const truck = new THREE.Group();
    truck.add(box(3.4, 2.1, 1.5, mat(0xe9edf5, { rough: 0.5 }), -0.4, 1.4, 0));
    truck.add(box(1.0, 1.3, 1.5, mat(0x2b6cff, { rough: 0.4 }), 1.75, 1.0, 0));
    for (const x of [-1.6, 0.8, 1.9]) for (const z of [-0.72, 0.72]) { const w = cyl(0.3, 0.3, 0.2, mat(0x111318), 14); w.rotation.x = Math.PI / 2; w.position.set(x, 0.3, z); truck.add(w); }
    truck.position.set(CROSS_X + 3.6, 0, front + ROAD_W / 2 + 1.0); truck.rotation.y = Math.PI;
    g.add(truck);

    this.ped = makePerson(0xff5c8a);
    this.pedStart = new THREE.Vector3(CROSS_X, 0, front + ROAD_W / 2 + 0.9);
    this.pedEnd = new THREE.Vector3(CROSS_X, 0, front - ROAD_W / 2 - 0.9);
    this.ped.position.copy(this.pedStart); this.ped.rotation.y = Math.PI;
    g.add(this.ped);

    // roadside unit
    const pole = cyl(0.07, 0.09, 3.6, mat(0x9aa3b8, { metal: 0.6 }), 10); pole.position.set(CROSS_X - 2.2, 1.8, front + ROAD_W / 2 + 0.7); g.add(pole);
    this.rsuLight = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), glow(0x36f1ff, 3));
    this.rsuLight.position.set(CROSS_X - 2.2, 3.7, front + ROAD_W / 2 + 0.7); g.add(this.rsuLight);
    this.rsuPos = this.rsuLight.position.clone();
    this.alert = label('⚠ PEDESTRIAN AHEAD', { size: 48, scale: 0.7, border: '#ff3b5c', color: '#ffd6dd', bg: 'rgba(60,0,12,0.82)' });
    this.alert.visible = false; g.add(this.alert);

    // ── charging hub in the infield ─────────────────────────────────────────
    const canopy = new THREE.Group(); canopy.position.set(-2.4, 0, 0.6); g.add(canopy);
    for (const x of [-2.2, 2.2]) for (const z of [-1.3, 1.3]) { const p = cyl(0.08, 0.08, 2.8, mat(0xdfe6f5, { metal: 0.6 }), 8); p.position.set(x, 1.4, z); canopy.add(p); }
    const roofPanels = box(5.0, 0.12, 3.2, mat(0x1a2f66, { rough: 0.2, metal: 0.6 }), 0, 2.85, 0); canopy.add(roofPanels);
    const charger = box(0.5, 1.3, 0.35, mat(0xf4f6fb), 0, 0.65, -1.15); canopy.add(charger);
    this.chargerLed = box(0.32, 0.5, 0.02, glow(0x7cff6b, 2), 0, 0.85, -0.97); canopy.add(this.chargerLed);
    this.parked = makeCar(0xffffff); this.parked.g.position.set(-2.4, 0, 1.0); g.add(this.parked.g);
    this.cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-2.4, 0.7, -0.4), new THREE.Vector3(-2.0, 0.2, 0.2), new THREE.Vector3(-1.7, 0.55, 0.55)), 20, 0.05, 6), glow(0x2b6cff, 0.6));
    g.add(this.cable);
    this.battery = label('Battery 34 %', { size: 46, scale: 0.85, border: '#7cff6b', dot: true });
    this.battery.position.set(-2.4, 3.8, 1.0); this.battery.visible = false; g.add(this.battery);
    this.charge = 34;

    // a little smart-city block behind the loop
    [[-5.6, -9.4, 6], [-1.6, -9.6, 9], [2.6, -9.4, 7], [6.2, -9.0, 4.5]].forEach(([x, z, h], i) => {
      const t = windowsTexture(17 + i * 31); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, h / 4);
      const b = new THREE.Mesh(new THREE.BoxGeometry(3, h, 2.4), new THREE.MeshStandardMaterial({ color: 0x1a2240, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.6 }));
      b.position.set(x, h / 2, z); b.castShadow = true; g.add(b);
    });

    // ── traffic ──────────────────────────────────────────────────────────────
    const colors = [0x2b6cff, 0xff5c8a, 0xffc24b, 0x9d7bff, 0x36f1ff, 0xe9edf5];
    this.cars = colors.map((c, i) => {
      const car = makeCar(c);
      g.add(car.g);
      return { ...car, s: (i / colors.length) * this.L, v: 6, warn: null };
    });
    this.otaRing = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.07, 8, 64, Math.PI * 2), holo(0xffc24b, 0.9));
    this.otaRing.rotation.x = -Math.PI / 2; this.otaRing.visible = false; g.add(this.otaRing);
    this.otaLabel = label('Downloading update…', { size: 44, scale: 0.85, border: '#ffc24b', dot: true });
    this.otaLabel.visible = false; g.add(this.otaLabel);
  }

  sOf(p) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < 400; i++) { const q = this.curve.getPointAt(i / 400); const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = i / 400; } }
    return best * this.L;
  }

  w(v) { return v.clone().add(this.group.position); }

  get features() {
    return [
      { id: 'hazard', title: 'Hazard warning (V2X)', text: 'A roadside unit sees a pedestrian hidden behind a truck and warns every approaching car over the network, so they brake before the driver can see.', stat: ['Warning sent in', '< 20 ms'] },
      { id: 'charge', title: 'Smart EV charging', text: 'The car books its charger, plugs in and charges from the solar canopy, with live status on the driver\'s phone.', stat: ['Solar share', '82 %'] },
      { id: 'ota', title: 'Over-the-air update', text: 'New features arrive while the car drives: the update streams from the network and installs safely in the background.', stat: ['Update size', '1.2 GB'] },
    ];
  }

  view(id) {
    const c = this.group.position;
    const V = {
      hazard: [[-7, 11, 19], [1.5, 0.5, 4.5]],
      charge: [[-4, 6, 11], [-2.4, 1.4, 0.8]],
      ota: [[0, 16, 20], [0, 0, 1]],
    }[id] ?? [[0, 12, 22], [0, 1.6, 0]];
    return { pos: c.clone().add(new THREE.Vector3(...V[0])), target: c.clone().add(new THREE.Vector3(...V[1])) };
  }

  run(id) {
    if (id === 'hazard') {
      this.mode.hazard = 0.001;
      this.fx.beam(this.w(this.rsuPos), TOWER_TIP, { color: 0xff3b5c, dur: 6, count: 8, rate: 1.2 });
      return 8;
    }
    if (id === 'charge') {
      this.mode.charge = 0;
      this.charge = 34;
      this.fx.beam(this.w(new THREE.Vector3(-2.4, 3, 0.6)), this.w(new THREE.Vector3(-2.4, 1.2, 1.0)), { color: 0x7cff6b, dur: 7, count: 8, rate: 0.9, lift: 1.5 });
      return 8;
    }
    if (id === 'ota') {
      this.mode.ota = 0;
      this.otaCar = this.cars[0];
      return 9;
    }
    return 0;
  }

  update(dt, t) {
    const M = this.mode;
    // hazard timeline: 0–0.8 RSU detects, then pedestrian crosses ~3 s, cars hold, then release
    let hold = false;
    if (M.hazard > 0) {
      M.hazard += dt;
      const k = M.hazard;
      hold = k < 6.5;
      if (k > 0.3 && Math.floor(k * 1.6) !== Math.floor((k - dt) * 1.6) && k < 5) this.fx.ring(this.w(this.rsuPos).setY(0.5), { color: 0xff3b5c, r1: 11, dur: 1.4 });
      this.rsuLight.material.emissive.setHex(hold ? 0xff3b5c : 0x36f1ff);
      const walk = smooth((k - 1.2) / 3.6);
      this.ped.position.lerpVectors(this.pedStart, this.pedEnd, walk);
      this.ped.position.y = walk > 0 && walk < 1 ? Math.abs(Math.sin(k * 9)) * 0.06 : 0;
      this.alert.visible = hold;
      this.alert.position.set(CROSS_X - 2.2, 5.0, this.rsuPos.z);
      if (k > 8) {
        M.hazard = 0; this.alert.visible = false;
        this.ped.position.copy(this.pedStart);
      }
    }

    // car following on the loop, with the V2X stop zone before the crosswalk
    const sorted = [...this.cars].sort((a, b) => a.s - b.s);
    for (let i = 0; i < sorted.length; i++) {
      const c = sorted[i], ahead = sorted[(i + 1) % sorted.length];
      const gap = ((ahead.s - c.s) + this.L) % this.L;
      let target = 6;
      if (gap < 6) target = Math.min(target, Math.max(0, (gap - 3) * 2));
      const toCross = ((this.crossS - c.s) + this.L) % this.L;
      c.warn = hold && toCross < 14 && toCross > 1.8;
      if (c.warn) target = Math.min(target, Math.max(0, (toCross - 2.4) * 1.2));
      if (c === this.otaCar && M.ota >= 0) target = Math.min(target, 4);
      const brake = target < c.v - 0.2;
      c.v = brake ? Math.max(target, c.v - 9 * dt) : Math.min(target, c.v + 3 * dt);
      c.s = (c.s + c.v * dt) % this.L;
      const u = c.s / this.L;
      const p = this.curve.getPointAt(u), tan = this.curve.getTangentAt(u);
      // keep right: drive in the outer lane
      c.g.position.set(p.x - tan.z * 0.8, 0, p.z + tan.x * 0.8);
      c.g.rotation.y = Math.atan2(-tan.z, tan.x);
      c.wheels.forEach((w) => (w.rotation.y -= c.v * dt * 4.5));
      c.tailMat.emissiveIntensity = brake || c.v < 0.5 ? 5 : 1.2;
      c.underMat.color.setHex(c.warn ? 0xff3b5c : c.otaDone ? 0xffc24b : 0x36f1ff);
    }

    // charging
    if (M.charge >= 0) {
      M.charge += dt;
      this.charge = Math.min(100, 34 + M.charge * 11);
      this.battery.visible = M.charge < 8.5;
      this.battery.userData.set(`Battery ${Math.round(this.charge)} %${this.charge >= 100 ? '  ✓' : ''}`);
      this.cable.material.emissiveIntensity = 1.5 + Math.sin(t * 8) * 1.2;
      this.chargerLed.material.emissiveIntensity = 2 + Math.sin(t * 6) * 1.5;
      if (M.charge > 8.5) { M.charge = -1; this.battery.visible = false; this.cable.material.emissiveIntensity = 0.6; }
    }

    // over-the-air update
    if (M.ota >= 0) {
      M.ota += dt;
      const car = this.otaCar;
      const k = M.ota;
      if (k < 7 && Math.floor(k * 3) !== Math.floor((k - dt) * 3)) {
        this.fx.beam(TOWER_TIP, this.w(car.g.position).setY(2.2), { color: 0xffc24b, dur: 0.9, count: 6, rate: 1.6, line: 0.5 });
      }
      const pct = clamp(k / 6.5, 0, 1);
      this.otaRing.visible = this.otaLabel.visible = true;
      this.otaRing.position.set(car.g.position.x, 0.12, car.g.position.z);
      this.otaRing.geometry.dispose();
      this.otaRing.geometry = new THREE.TorusGeometry(1.6, 0.07, 8, 64, Math.max(0.01, pct * Math.PI * 2));
      this.otaLabel.position.set(car.g.position.x, 2.6, car.g.position.z);
      this.otaLabel.userData.set(pct < 1 ? `Software update ${Math.round(pct * 100)} %` : 'Update installed ✓  new driver assist');
      if (pct >= 1 && !car.otaDone) { car.otaDone = true; this.fx.ring(this.w(car.g.position).setY(0.3), { color: 0xffc24b, r1: 5 }); }
      if (k > 9) { M.ota = -1; this.otaRing.visible = this.otaLabel.visible = false; car.otaDone = false; this.otaCar = null; }
    }
  }
}
