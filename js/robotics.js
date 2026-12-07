// Robotics district: a smart-factory cell. Two industrial arms work a conveyor, a delivery rover
// loops the platform and a drone waits on its pad. Features: remote precision (an operator's
// hologram arm drives the real arm over the network), autonomous delivery (route plan + ETA)
// and drone inspection (take-off, scan cone, live feed tag).

import * as THREE from 'three';
import { mat, glow, holo, box, cyl, label, clamp, smooth, lerp } from './util.js';
import { TOWER_TIP } from './world.js';

const ORANGE = mat(0xff7a2f, { rough: 0.35, metal: 0.3 });
const STEEL = mat(0xc8d0de, { rough: 0.3, metal: 0.7 });
const DARK = mat(0x1c2236, { rough: 0.6 });

/** A 6-axis-style arm. Returns { root, pose(yaw, shoulder, elbow, wrist, grip) }. */
function makeArm(m = ORANGE, joint = STEEL, accent = glow(0x36f1ff, 2.5)) {
  const root = new THREE.Group();
  const base = cyl(0.75, 0.9, 0.5, joint, 24); base.position.y = 0.25; root.add(base);
  const turret = new THREE.Group(); turret.position.y = 0.5; root.add(turret);
  const tb = cyl(0.55, 0.65, 0.6, m, 20); tb.position.y = 0.3; turret.add(tb);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 32), accent); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; turret.add(ring);
  const shoulder = new THREE.Group(); shoulder.position.y = 0.75; turret.add(shoulder);
  const sj = cyl(0.32, 0.32, 0.9, joint, 16); sj.rotation.z = Math.PI / 2; shoulder.add(sj);
  const upper = box(0.42, 2.4, 0.42, m, 0, 1.2, 0); shoulder.add(upper);
  const elbow = new THREE.Group(); elbow.position.y = 2.4; shoulder.add(elbow);
  const ej = cyl(0.26, 0.26, 0.7, joint, 16); ej.rotation.z = Math.PI / 2; elbow.add(ej);
  const fore = box(0.34, 2.0, 0.34, m, 0, 1.0, 0); elbow.add(fore);
  const wrist = new THREE.Group(); wrist.position.y = 2.0; elbow.add(wrist);
  const wj = cyl(0.2, 0.2, 0.32, joint, 14); wrist.add(wj);
  const l = box(0.08, 0.45, 0.2, joint, -0.15, 0.32, 0); const r = box(0.08, 0.45, 0.2, joint, 0.15, 0.32, 0);
  wrist.add(l, r);
  const tipPt = new THREE.Object3D(); tipPt.position.y = 0.45; wrist.add(tipPt);
  return {
    root, tip: tipPt,
    pose(yaw, sh, el, wr = 0, grip = 0.5) {
      turret.rotation.y = yaw;
      shoulder.rotation.x = sh;
      elbow.rotation.x = el;
      wrist.rotation.x = wr;
      l.position.x = -0.08 - grip * 0.12; r.position.x = 0.08 + grip * 0.12;
    },
  };
}

function makeRover() {
  const g = new THREE.Group();
  const body = box(1.5, 0.6, 1.0, mat(0xf4f6fb, { rough: 0.35 }), 0, 0.65, 0); g.add(body);
  const lid = box(1.2, 0.18, 0.8, mat(0x2b6cff, { rough: 0.4 }), 0, 1.03, 0); g.add(lid);
  const eye = box(0.06, 0.16, 0.7, glow(0x36f1ff, 3), 0.77, 0.75, 0); g.add(eye);
  const wheels = [];
  for (const x of [-0.5, 0, 0.5]) for (const z of [-0.55, 0.55]) {
    const w = cyl(0.24, 0.24, 0.16, DARK, 16); w.rotation.x = Math.PI / 2; w.position.set(x, 0.26, z); g.add(w); wheels.push(w);
  }
  const ant = cyl(0.02, 0.02, 0.6, STEEL, 6); ant.position.set(-0.55, 1.4, 0.3); g.add(ant);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), glow(0x7cff6b, 4)); beacon.position.set(-0.55, 1.72, 0.3); g.add(beacon);
  const parcel = box(0.5, 0.4, 0.5, mat(0xc89b62, { rough: 0.9 }), 0, 1.32, 0); g.add(parcel);
  return { g, wheels, parcel, beacon };
}

function makeDrone() {
  const g = new THREE.Group();
  g.add(box(0.7, 0.2, 0.7, mat(0x20263a, { rough: 0.4 }), 0, 0, 0));
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf4f6fb, { rough: 0.3 }));
  top.position.y = 0.08; g.add(top);
  const rotors = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const arm = box(0.9, 0.06, 0.08, STEEL, Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45); arm.rotation.y = -a; g.add(arm);
    const rot = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.02, 20), holo(0xbfe8ff, 0.35));
    rot.position.set(Math.cos(a) * 0.9, 0.12, Math.sin(a) * 0.9); g.add(rot); rotors.push(rot);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), glow(i < 2 ? 0x7cff6b : 0xff3b5c, 4));
    led.position.set(Math.cos(a) * 0.9, -0.05, Math.sin(a) * 0.9); g.add(led);
  }
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.4, 5, 32, 1, true), holo(0x36f1ff, 0.18));
  cone.position.y = -2.6; cone.visible = false; g.add(cone);
  return { g, rotors, cone };
}

export class Robotics {
  constructor({ scene, fx, center, color }) {
    this.fx = fx;
    this.color = color;
    this.center = center;
    const g = (this.group = new THREE.Group());
    g.position.copy(center).setY(0.4);
    scene.add(g);
    this.t = 0;
    this.mode = { remote: 0, route: 0, drone: -1 };

    // conveyor
    const frame = box(17, 0.9, 2.4, DARK, 0, 0.45, 1.2); g.add(frame);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 32;
    const c = cv.getContext('2d'); c.fillStyle = '#20242e'; c.fillRect(0, 0, 256, 32);
    c.fillStyle = '#3a4152'; for (let i = 0; i < 16; i++) c.fillRect(i * 16, 0, 6, 32);
    this.beltTex = new THREE.CanvasTexture(cv); this.beltTex.wrapS = THREE.RepeatWrapping; this.beltTex.repeat.set(6, 1);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(16.6, 2), new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.8 }));
    belt.rotation.x = -Math.PI / 2; belt.position.set(0, 0.91, 1.2); belt.receiveShadow = true; g.add(belt);
    const edge = box(17, 0.08, 0.08, glow(0x36f1ff, 2), 0, 0.92, 2.42); g.add(edge);
    this.boxes = [];
    const colors = [0xffc24b, 0x36f1ff, 0xff5c8a, 0x9d7bff];
    for (let i = 0; i < 7; i++) {
      const b = box(0.8, 0.7, 0.8, mat(colors[i % 4], { rough: 0.5 }), 0, 1.27, 1.2);
      g.add(b); this.boxes.push(b);
    }

    // two arms behind the line
    this.arms = [-3.5, 3.5].map((x) => { const a = makeArm(); a.root.position.set(x, 0, -1.4); g.add(a.root); return a; });

    // operator console with a hologram twin of arm 0
    const desk = box(2.6, 1.0, 1.2, DARK, -4.6, 0.5, 6.2); g.add(desk);
    const screen = box(2.2, 1.1, 0.08, glow(0x2b6cff, 1.2), -4.6, 1.7, 5.75); screen.rotation.x = -0.2; g.add(screen);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.06, 40), holo(0x36f1ff, 0.35)); pad.position.set(-4.6, 1.04, 6.4); g.add(pad);
    const hm = holo(0x36f1ff, 0.45);
    this.ghost = makeArm(hm, hm, hm);
    this.ghost.root.scale.setScalar(0.38);
    this.ghost.root.position.set(-4.6, 1.06, 6.4);
    this.ghost.root.visible = false;
    g.add(this.ghost.root);
    this.consoleLabel = label('Operator: Abu Dhabi  →  Arm: Dubai', { size: 44, scale: 0.6, border: '#36f1ff' });
    this.consoleLabel.position.set(-4.6, 3.3, 6.6); this.consoleLabel.visible = false; g.add(this.consoleLabel);

    // rover + route
    this.rover = makeRover(); g.add(this.rover.g);
    const pts = [];
    for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 9.6, 0.06, 3.2 + Math.sin(a) * 6.2)); }
    this.route = new THREE.CatmullRomCurve3(pts, true);
    const routeLine = new THREE.Mesh(new THREE.TubeGeometry(this.route, 160, 0.07, 6, true), holo(0x7cff6b, 0.0));
    g.add(routeLine); this.routeLine = routeLine;
    this.roverU = 0.1;
    this.roverLabel = label('ETA 2 min', { size: 44, scale: 0.8, border: '#7cff6b', dot: true });
    this.roverLabel.visible = false; g.add(this.roverLabel);

    // drone + pad
    const dpad = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.1, 6), mat(0x262e48)); dpad.position.set(8, 0.05, -6); g.add(dpad);
    const H = label('H', { size: 64, scale: 0.6, bg: 'rgba(0,0,0,0)', color: '#ffc24b' }); H.position.set(8, 0.5, -6); g.add(H);
    this.drone = makeDrone(); this.drone.g.position.set(8, 0.35, -6); g.add(this.drone.g);
    this.droneLabel = label('LIVE 4K FEED', { size: 44, scale: 0.75, border: '#ff3b5c', dot: true, color: '#ffd6dd' });
    this.droneLabel.visible = false; g.add(this.droneLabel);
  }

  w(x, y, z) { return new THREE.Vector3(x, y, z).add(this.group.position); }

  get features() {
    return [
      { id: 'remote', title: 'Remote precision', text: 'An operator in another city moves a hologram arm; the real factory arm follows it instantly over a low-latency 5G link.', stat: ['Round trip', '< 10 ms'] },
      { id: 'route', title: 'Autonomous delivery', text: 'A delivery rover plans its route, avoids the work cell and reports its ETA live over the network.', stat: ['Fleet uptime', '99.9 %'] },
      { id: 'drone', title: 'Drone inspection', text: 'A connected drone lifts off, scans the production line and streams 4K video back to the control room.', stat: ['Live uplink', '4K / 60'] },
    ];
  }

  view(id) {
    const c = this.group.position;
    const V = {
      remote: [[-8, 10, 19], [-3, 2.2, 2]],
      route: [[3, 15, 21], [0, 1, 2]],
      drone: [[10, 9, 14], [5, 4, -2]],
    }[id] ?? [[0, 11, 22], [0, 2.4, 0]];
    return { pos: c.clone().add(new THREE.Vector3(...V[0])), target: c.clone().add(new THREE.Vector3(...V[1])) };
  }

  run(id) {
    if (id === 'remote') {
      this.mode.remote = 9;
      this.fx.beam(this.w(-4.6, 2.2, 6.4), TOWER_TIP, { color: 0x36f1ff, dur: 9, count: 8, rate: 0.9 });
      this.fx.beam(TOWER_TIP, this.w(-3.5, 4, -1.4), { color: 0x36f1ff, dur: 9, count: 8, rate: 0.9 });
      this.fx.ring(this.w(-4.6, 1.1, 6.4), { color: 0x36f1ff, r1: 4 });
      return 9;
    }
    if (id === 'route') {
      this.mode.route = 8;
      this.fx.beam(TOWER_TIP, this.w(0, 2, 3), { color: 0x7cff6b, dur: 3, count: 10, rate: 0.8 });
      return 8;
    }
    if (id === 'drone') {
      this.mode.drone = 0;
      this.fx.ring(this.w(8, 0.2, -6), { color: 0xffc24b, r1: 3 });
      return 11;
    }
    return 0;
  }

  update(dt, t) {
    this.t += dt;
    const M = this.mode;
    // conveyor
    this.beltTex.offset.x -= dt * 0.35;
    this.boxes.forEach((b, i) => {
      const u = ((t * 0.09 + i / this.boxes.length) % 1);
      b.position.x = -8 + u * 16;
    });

    // arms: rhythmic pick-and-place; arm 0 is driven by the operator in remote mode
    M.remote = Math.max(0, M.remote - dt);
    const remote = M.remote > 0;
    this.ghost.root.visible = remote;
    this.consoleLabel.visible = remote;
    this.arms.forEach((a, i) => {
      const ph = t * 1.4 + i * 2.1;
      let yaw = Math.sin(ph * 0.5) * 0.8, sh = 0.55 + Math.sin(ph) * 0.25, el = 1.1 + Math.sin(ph + 1.2) * 0.3, wr = 0.6, grip = 0.5 + 0.5 * Math.sin(ph * 2);
      if (i === 0 && remote) {
        const k = 9 - M.remote; // a slow, deliberate "precision" path the operator traces
        yaw = Math.sin(k * 0.9) * 1.1;
        sh = 0.3 + Math.sin(k * 0.6) * 0.35;
        el = 1.4 + Math.cos(k * 0.75) * 0.45;
        wr = Math.sin(k * 1.3) * 0.6;
        grip = 0.5 + 0.5 * Math.sin(k * 2.2);
        this.ghost.pose(yaw, sh, el, wr, grip);
      }
      a.pose(yaw, sh, el, wr, grip);
    });

    // rover
    M.route = Math.max(0, M.route - dt);
    const fast = M.route > 0;
    this.roverU = (this.roverU + dt * (fast ? 0.045 : 0.02)) % 1;
    const p = this.route.getPointAt(this.roverU), tan = this.route.getTangentAt(this.roverU);
    this.rover.g.position.set(p.x, 0, p.z);
    this.rover.g.rotation.y = Math.atan2(-tan.z, tan.x);
    this.rover.wheels.forEach((w) => (w.rotation.y += dt * (fast ? 9 : 4)));
    this.rover.beacon.material.emissiveIntensity = 2 + Math.sin(t * 8) * 2;
    this.routeLine.material.opacity = lerp(this.routeLine.material.opacity, fast ? 0.7 : 0, 1 - Math.exp(-4 * dt));
    this.roverLabel.visible = fast;
    if (fast) {
      this.roverLabel.position.set(p.x, 2.6, p.z);
      this.roverLabel.userData.set(`ETA ${Math.max(1, Math.ceil(M.route * 12))} s  •  route clear`);
    }

    // drone
    const d = this.drone;
    d.rotors.forEach((r) => (r.rotation.y += dt * 40));
    if (M.drone >= 0) {
      M.drone += dt;
      const k = M.drone;
      const lift = smooth(k / 1.5) * (1 - smooth((k - 9.5) / 1.5));
      const orbit = clamp((k - 1.5) / 8, 0, 1);
      const a = orbit * Math.PI * 2;
      const ox = lerp(8, Math.cos(a + Math.PI * 0.75) * 5.5 + 1.5, smooth(Math.min(orbit * 6, 1)) * (1 - smooth((k - 9) / 1)));
      const oz = lerp(-6, Math.sin(a + Math.PI * 0.75) * 4 + 0.5, smooth(Math.min(orbit * 6, 1)) * (1 - smooth((k - 9) / 1)));
      d.g.position.set(ox, 0.35 + lift * 6, oz);
      d.g.rotation.z = Math.sin(k * 2) * 0.08 * lift;
      d.cone.visible = lift > 0.6;
      d.cone.material.opacity = 0.12 + 0.06 * Math.sin(t * 10);
      this.droneLabel.visible = lift > 0.6;
      this.droneLabel.position.set(ox, d.g.position.y + 1.4, oz);
      if (Math.floor(k * 2) !== Math.floor((k - dt) * 2) && lift > 0.6) this.fx.ring(new THREE.Vector3(ox, 1.2, oz).add(this.group.position), { color: 0x36f1ff, r1: 2.6, dur: 0.9 });
      if (k > 11) { M.drone = -1; d.cone.visible = false; this.droneLabel.visible = false; d.g.position.set(8, 0.35, -6); }
    } else {
      d.g.position.y = 0.35;
    }
  }
}
