// Smart-home district: a cutaway villa (living room, kitchen, bedroom), pool garden, solar
// carport and home battery. Features: a "Good evening" scene (dusk falls, rooms light up one by
// one, the TV wakes), doorstep security (camera tracks a courier robot, verifies it, unlocks and
// re-locks the door) and solar energy flow (panels → battery → home).

import * as THREE from 'three';
import { mat, glow, holo, box, cyl, label, clamp, smooth, lerp } from './util.js';
import { TOWER_TIP } from './world.js';

const WALL = mat(0xeef0f6, { rough: 0.85 });
const WOOD = mat(0x9a6b45, { rough: 0.7 });
const FLOOR = mat(0xd9c8b0, { rough: 0.8 });

export class Home {
  constructor({ scene, fx, center, color }) {
    this.fx = fx;
    this.color = color;
    const g = (this.group = new THREE.Group());
    g.position.copy(center).setY(0.4);
    scene.add(g);
    this.mode = { evening: -1, security: -1, energy: -1 };
    this.dusk = 0;

    // ── house shell ─────────────────────────────────────────────────────────
    g.add(box(10.4, 0.3, 8.4, FLOOR, -2, 0.15, -0.5));
    g.add(box(10.4, 3.0, 0.25, WALL, -2, 1.8, -4.6)); // back
    g.add(box(0.25, 3.0, 8.4, WALL, -7.1, 1.8, -0.5)); // left
    g.add(box(0.2, 3.0, 4.0, WALL, -2, 1.8, -2.5)); // partition bedroom | living
    g.add(box(5.0, 3.0, 0.2, WALL, -4.5, 1.8, -0.5)); // partition bedroom | kitchen
    // right wall with a doorway (z 0.2 … 1.6)
    g.add(box(0.25, 3.0, 4.6, WALL, 3.1, 1.8, -2.4));
    g.add(box(0.25, 3.0, 1.9, WALL, 3.1, 1.8, 2.7));
    g.add(box(0.25, 0.9, 1.4, WALL, 3.1, 2.85, 0.9));
    this.door = box(0.1, 2.1, 1.4, mat(0x3a2a20, { rough: 0.5 }), 3.1, 1.35, 0.9); g.add(this.door);
    this.lock = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), glow(0xff3b5c, 3)); this.lock.position.set(3.3, 1.5, 0.35); g.add(this.lock);
    // back-wall windows
    for (const x of [-5.5, -3.6]) g.add(box(1.4, 1.0, 0.05, glow(0x1a3a7a, 0.6), x, 2.0, -4.46));

    // ── furniture ───────────────────────────────────────────────────────────
    // living
    g.add(box(3.0, 0.45, 1.0, mat(0x2b6cff, { rough: 0.9 }), 0.6, 0.52, -0.9));
    g.add(box(3.0, 0.7, 0.3, mat(0x2b6cff, { rough: 0.9 }), 0.6, 0.9, -0.45));
    g.add(box(1.4, 0.35, 0.8, WOOD, 0.6, 0.47, -2.2));
    const cv = document.createElement('canvas'); cv.width = 768; cv.height = 432;
    this.tvCtx = cv.getContext('2d'); this.tvTex = new THREE.CanvasTexture(cv); this.tvTex.colorSpace = THREE.SRGBColorSpace;
    this.tvMat = new THREE.MeshBasicMaterial({ map: this.tvTex, color: 0x222222 });
    const tv = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.46), this.tvMat); tv.position.set(0.6, 1.9, -4.44); g.add(tv);
    this.drawTV(false);
    // smart hub
    this.hub = cyl(0.14, 0.16, 0.3, mat(0x1a1f30), 16); this.hub.position.set(2.4, 0.95, -2.2); g.add(this.hub);
    g.add(box(0.6, 0.65, 0.6, WOOD, 2.4, 0.47, -2.2));
    this.hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 24), glow(0x36f1ff, 3)); this.hubRing.rotation.x = Math.PI / 2; this.hubRing.position.set(2.4, 1.1, -2.2); g.add(this.hubRing);
    // bedroom
    g.add(box(2.2, 0.45, 2.6, WOOD, -4.6, 0.52, -2.9));
    g.add(box(2.0, 0.2, 2.2, mat(0xf2f2f8, { rough: 0.95 }), -4.6, 0.85, -2.7));
    g.add(box(2.2, 1.0, 0.15, WOOD, -4.6, 1.0, -4.25));
    // kitchen
    g.add(box(2.6, 0.95, 1.0, mat(0xf4f6fb, { rough: 0.3 }), -4.4, 0.62, 1.6));
    g.add(box(2.7, 0.06, 1.1, mat(0x2a2f3e, { rough: 0.2, metal: 0.3 }), -4.4, 1.12, 1.6));
    g.add(box(0.25, 3.0, 0.25, WALL, -2, 1.8, 3.6));

    // room lights (point lights + glowing pendants)
    this.lamps = [[0.6, -1.6], [-4.6, -2.6], [-4.4, 1.6]].map(([x, z], i) => {
      const L = new THREE.PointLight(0xffb36b, 0, 9, 1.6); L.position.set(x, 2.6, z); g.add(L);
      const shade = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10), glow(0xffc27a, 0.05)); shade.position.set(x, 2.85, z); g.add(shade);
      return { L, shade, delay: i * 0.7 };
    });

    // ── garden, pool, carport, battery ─────────────────────────────────────
    const pool = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 2.8), new THREE.MeshStandardMaterial({ color: 0x1fa6ff, emissive: 0x0a6bd6, emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.2 }));
    pool.position.set(3.4, 0.05, 6.6); g.add(pool);
    g.add(box(5.8, 0.12, 3.4, mat(0xe6dccb), 3.4, 0.0, 6.6));
    [[-5.8, 6.2], [8.2, 3.0], [-3, 7.4]].forEach(([x, z]) => {
      const trunk = cyl(0.12, 0.18, 1.6, WOOD, 8); trunk.position.set(x, 0.8, z); g.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), mat(0x2fae6a, { rough: 0.8 })); crown.position.set(x, 2.1, z); crown.castShadow = true; g.add(crown);
    });
    const carport = new THREE.Group(); carport.position.set(7.4, 0, -3.6); g.add(carport);
    for (const x of [-1.8, 1.8]) for (const z of [-1.2, 1.2]) { const p = cyl(0.07, 0.07, 2.6, mat(0xdfe6f5, { metal: 0.6 }), 8); p.position.set(x, 1.3, z); carport.add(p); }
    const pcv = document.createElement('canvas'); pcv.width = 128; pcv.height = 96;
    const pc = pcv.getContext('2d'); pc.fillStyle = '#0d2152'; pc.fillRect(0, 0, 128, 96); pc.strokeStyle = '#6f8fd8'; pc.lineWidth = 2;
    for (let x = 0; x <= 128; x += 16) { pc.beginPath(); pc.moveTo(x, 0); pc.lineTo(x, 96); pc.stroke(); }
    for (let y = 0; y <= 96; y += 24) { pc.beginPath(); pc.moveTo(0, y); pc.lineTo(128, y); pc.stroke(); }
    const ptex = new THREE.CanvasTexture(pcv); ptex.colorSpace = THREE.SRGBColorSpace;
    this.panelMat = new THREE.MeshStandardMaterial({ map: ptex, roughness: 0.2, metalness: 0.5, emissive: 0x2b6cff, emissiveIntensity: 0 });
    const panels = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 3.0), this.panelMat); panels.position.y = 2.75; panels.rotation.z = 0.18; panels.castShadow = true; carport.add(panels);
    const bat = box(0.7, 1.3, 0.35, mat(0xf4f6fb, { rough: 0.3 }), 3.45, 0.95, -3.4); g.add(bat);
    this.batBar = box(0.12, 1.0, 0.02, glow(0x7cff6b, 2.5), 3.45, 0.95, -3.21); g.add(this.batBar);
    this.batBar.geometry.translate(0, 0.5, 0); this.batBar.position.y = 0.45;
    this.batLevel = 0.42;

    // security camera on the right wall
    this.cam = new THREE.Group(); this.cam.position.set(3.35, 2.9, 3.4); g.add(this.cam);
    this.cam.add(box(0.4, 0.2, 0.2, mat(0xf4f6fb), 0.15, 0, 0));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6, 5, 28, 1, true), holo(0x36f1ff, 0.14));
    cone.rotation.z = Math.PI / 2; cone.position.x = 2.7; this.cam.add(cone); this.camCone = cone;
    this.camYaw = -0.2;

    // courier robot
    this.bot = new THREE.Group();
    this.bot.add(box(0.9, 0.7, 0.7, mat(0xf4f6fb, { rough: 0.35 }), 0, 0.55, 0));
    this.bot.add(box(0.06, 0.12, 0.5, glow(0x36f1ff, 3), 0.47, 0.7, 0));
    for (const x of [-0.3, 0.3]) for (const z of [-0.38, 0.38]) { const w = cyl(0.18, 0.18, 0.1, mat(0x111318), 12); w.rotation.x = Math.PI / 2; w.position.set(x, 0.18, z); this.bot.add(w); }
    this.parcel = box(0.45, 0.35, 0.45, mat(0xc89b62, { rough: 0.9 }), 0, 1.08, 0); this.bot.add(this.parcel);
    this.bot.visible = false; g.add(this.bot);

    this.note = label('', { size: 44, scale: 0.62, border: '#36f1ff', dot: true });
    this.note.visible = false; g.add(this.note);
  }

  drawTV(on, t = 0) {
    const c = this.tvCtx;
    c.setTransform(2, 0, 0, 2, 0, 0);
    if (!on) { c.fillStyle = '#05060a'; c.fillRect(0, 0, 384, 216); this.tvTex.needsUpdate = true; return; }
    const gr = c.createLinearGradient(0, 0, 384, 216);
    gr.addColorStop(0, '#2b1b6b'); gr.addColorStop(1, '#ff5c8a');
    c.fillStyle = gr; c.fillRect(0, 0, 384, 216);
    c.fillStyle = 'rgba(255,255,255,.12)';
    for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(60 + i * 60 + Math.sin(t + i) * 10, 150 + Math.cos(t * 0.7 + i) * 18, 30, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#fff'; c.font = '700 30px Segoe UI'; c.fillText('Good evening', 24, 56);
    c.font = '400 20px Segoe UI'; c.fillText('Lights 40 % • 22 °C • Doors locked', 24, 90);
    this.tvTex.needsUpdate = true;
  }

  w(x, y, z) { return new THREE.Vector3(x, y, z).add(this.group.position); }

  get features() {
    return [
      { id: 'evening', title: '“Good evening” scene', text: 'One phrase to the home hub: the sun sets, lights warm up room by room, the TV wakes and the climate settles to 22 °C.', stat: ['Devices in scene', '14'] },
      { id: 'security', title: 'Doorstep security', text: 'The AI camera spots a courier robot, verifies the delivery, unlocks the door for the parcel and locks it again.', stat: ['Verified in', '0.4 s'] },
      { id: 'energy', title: 'Solar & home battery', text: 'Solar power flows to the home battery and appliances; the network balances the house against the grid in real time.', stat: ['Solar today', '31 kWh'] },
    ];
  }

  view(id) {
    const c = this.group.position;
    const V = {
      evening: [[-1, 8, 13], [-2, 1.2, -1.2]],
      security: [[9, 6, 12], [4, 1.4, 1]],
      energy: [[10, 9, 10], [5, 1.6, -2.5]],
    }[id] ?? [[0, 12, 21], [0, 1.4, -0.5]];
    return { pos: c.clone().add(new THREE.Vector3(...V[0])), target: c.clone().add(new THREE.Vector3(...V[1])) };
  }

  run(id) {
    if (id === 'evening') {
      this.mode.evening = 0;
      this.fx.ring(this.w(2.4, 1.1, -2.2), { color: 0x36f1ff, r1: 6, dur: 1.4 });
      this.fx.beam(this.w(2.4, 1.2, -2.2), TOWER_TIP, { color: 0x36f1ff, dur: 3, count: 6, rate: 1 });
      return 10;
    }
    if (id === 'security') { this.mode.security = 0; this.bot.visible = true; this.parcel.visible = true; return 11; }
    if (id === 'energy') {
      this.mode.energy = 0;
      this.batLevel = 0.42;
      this.fx.beam(this.w(7.4, 3, -3.6), this.w(3.45, 1.6, -3.3), { color: 0xffc24b, dur: 8, count: 9, rate: 0.7, lift: 1.5 });
      this.fx.beam(this.w(3.45, 1.6, -3.3), this.w(0.6, 2.2, -2), { color: 0x7cff6b, dur: 8, count: 7, rate: 0.6, lift: 1.2 });
      return 9;
    }
    return 0;
  }

  update(dt, t) {
    const M = this.mode;
    this.hubRing.material.emissiveIntensity = 2 + Math.sin(t * 3) * 1;

    // evening scene: dusk comes up, then each room light, then TV
    let duskTarget = 0;
    if (M.evening >= 0) {
      M.evening += dt;
      const k = M.evening;
      duskTarget = k < 9 ? 1 : 0;
      for (const L of this.lamps) {
        const a = k < 9 ? smooth((k - 1 - L.delay) / 1.2) : 0;
        L.L.intensity = a * 14;
        L.shade.material.emissiveIntensity = 0.05 + a * 4;
      }
      const tvOn = k > 3.2 && k < 9;
      this.tvMat.color.setHex(tvOn ? 0xffffff : 0x222222);
      if (tvOn) this.drawTV(true, t); else if (this.tvWasOn) this.drawTV(false);
      this.tvWasOn = tvOn;
      this.note.visible = k > 1 && k < 9;
      this.note.position.set(0, 4.6, -1);
      this.note.userData.set(k < 3.2 ? 'Hub: “Good evening” • 14 devices' : 'Lights 40 % • 22 °C • Doors locked ✓');
      if (k > 10) M.evening = -1;
    }
    this.dusk = lerp(this.dusk, duskTarget, 1 - Math.exp(-1.6 * dt));

    // security: robot drives to the door, gets verified, door opens, parcel goes in, door shuts
    let camTarget = -0.2 + Math.sin(t * 0.5) * 0.5;
    if (M.security >= 0) {
      M.security += dt;
      const k = M.security;
      const pA = new THREE.Vector3(11, 0, 4.2), pB = new THREE.Vector3(4.4, 0, 0.9);
      const go = smooth(k / 3.5), back = smooth((k - 8) / 2.5);
      const p = back > 0 ? pB.clone().lerp(pA, back) : pA.clone().lerp(pB, go);
      this.bot.position.copy(p);
      this.bot.rotation.y = back > 0 ? Math.atan2(-(pA.z - pB.z), pA.x - pB.x) : Math.atan2(-(pB.z - pA.z), pB.x - pA.x);
      camTarget = Math.atan2(-(p.z - this.cam.position.z), p.x - this.cam.position.x);
      const open = smooth((k - 4.4) / 0.6) * (1 - smooth((k - 6.6) / 0.6));
      this.door.position.z = 0.9 - open * 1.35;
      this.lock.material.emissive.setHex(open > 0.05 ? 0x7cff6b : 0xff3b5c);
      if (k > 5.5) this.parcel.visible = false;
      this.camCone.material.color.setHex(k > 3.5 && k < 4.4 ? 0xffc24b : 0x36f1ff);
      this.note.visible = k > 3.4 && k < 9;
      this.note.position.set(4.4, 3.8, 1.6);
      this.note.userData.set(k < 4.4 ? 'Verifying courier…' : k < 7.2 ? 'Courier verified ✓ door unlocked' : 'Parcel inside • door locked 🔒');
      if (Math.abs(k - 3.6) < dt) this.fx.ring(this.w(4.4, 0.3, 0.9), { color: 0xffc24b, r1: 3 });
      if (k > 11) { M.security = -1; this.bot.visible = false; this.note.visible = false; }
    }
    this.camYaw = lerp(this.camYaw, camTarget, 1 - Math.exp(-4 * dt));
    this.cam.rotation.y = this.camYaw;
    this.cam.rotation.z = -0.45;

    // energy: panels glow, battery fills
    if (M.energy >= 0) {
      M.energy += dt;
      const k = M.energy;
      this.panelMat.emissiveIntensity = k < 8 ? 0.6 + Math.sin(t * 4) * 0.3 : 0;
      this.batLevel = Math.min(0.96, 0.42 + k * 0.07);
      this.note.visible = k < 8.5;
      this.note.position.set(6, 5.2, -3.4);
      this.note.userData.set(`Solar 6.2 kW → Battery ${Math.round(this.batLevel * 100)} % → Home 1.8 kW`);
      if (k > 9) { M.energy = -1; this.note.visible = false; this.panelMat.emissiveIntensity = 0; }
    }
    this.batBar.scale.y = this.batLevel;
  }
}
