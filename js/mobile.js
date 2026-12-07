// Mobile district: a giant phone stands on the platform, its screen a live canvas, app tiles
// orbiting it. Features: gigabit 5G (a packet stream from the tower and a speed gauge), AR that
// leaps out of the screen (a globe flies out toward the viewer, the strongest depth moment of the
// tour) and a holographic call (a caller materialises in front of the phone).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, glow, holo, box, cyl, label, clamp, smooth, lerp } from './util.js';
import { TOWER_TIP } from './world.js';

const SW = 512, SH = 1056;

export class Mobile {
  constructor({ scene, fx, center, color }) {
    this.fx = fx;
    this.color = color;
    const g = (this.group = new THREE.Group());
    g.position.copy(center).setY(0.4);
    scene.add(g);
    this.mode = { speed: -1, ar: -1, call: -1 };

    // plinth
    const plinth = cyl(3.6, 4.0, 0.6, mat(0x1a2240, { rough: 0.5 }), 48); plinth.position.y = 0.3; g.add(plinth);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.06, 8, 96), glow(color, 2.5)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.62; g.add(ring);

    // phone
    this.phone = new THREE.Group(); this.phone.position.set(0, 7.0, -0.5); this.phone.rotation.x = -0.1; g.add(this.phone);
    const body = new THREE.Mesh(new RoundedBoxGeometry(6.2, 12.4, 0.55, 6, 0.7), mat(0x1b1f2b, { rough: 0.25, metal: 0.7 }));
    body.castShadow = true; this.phone.add(body);
    const cv = document.createElement('canvas'); cv.width = SW * 2; cv.height = SH * 2; // 2x backing store for an 8K panel
    this.ctx = cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const screenGeo = new RoundedBoxGeometry(5.8, 12.0, 0.02, 4, 0.55);
    // RoundedBoxGeometry UVs are per face; a plane maps the canvas cleanly, so use a plane in front
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 12.0), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    screen.position.z = 0.285; this.phone.add(screen);
    screenGeo.dispose();
    const island = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.32, 0.04, 3, 0.15), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    island.position.set(0, 5.55, 0.3); this.phone.add(island);
    const stand = box(1.6, 0.7, 1.6, mat(0x2a3350, { metal: 0.5, rough: 0.3 }), 0, 0.95, -0.6); g.add(stand);

    // orbiting app tiles
    const apps = [['🎬', '#ff5c8a'], ['🎮', '#9d7bff'], ['🎵', '#36f1ff'], ['💳', '#ffc24b'], ['🗺️', '#7cff6b'], ['🏥', '#ff7a2f'], ['🛒', '#2b6cff'], ['📚', '#e94bff']];
    this.tiles = apps.map(([e, bg], i) => {
      const s = label(e, { size: 90, scale: 1.25, bg, border: 'rgba(255,255,255,.7)' });
      g.add(s);
      return { s, a: (i / apps.length) * Math.PI * 2 };
    });

    // AR globe
    this.globe = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(1, 3);
    const cols = []; const c = new THREE.Color();
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i += 3) {
      const y = pos.getY(i), x = pos.getX(i), z = pos.getZ(i);
      const land = Math.sin(x * 4.2 + z * 2.1) + Math.cos(y * 3.3 - x * 1.7) > 0.55;
      c.setHex(Math.abs(y) > 0.85 ? 0xf2f6ff : land ? 0x3fbf6a : 0x1f6bd6);
      for (let k = 0; k < 3; k++) cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const earth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7 }));
    this.globe.add(earth);
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.12, 32, 20), holo(0x5fc8ff, 0.18)); this.globe.add(atmo);
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.015, 6, 96), holo(0x36f1ff, 0.7)); orbit.rotation.x = 1.2; this.globe.add(orbit);
    this.sat = box(0.16, 0.1, 0.1, glow(0xffc24b, 3)); this.globe.add(this.sat);
    this.orbitTilt = orbit.rotation.x;
    this.earth = earth;
    this.globe.visible = false; g.add(this.globe);

    // hologram caller
    this.holo = new THREE.Group();
    const hm = holo(0x5fe3ff, 0.55);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), hm); head.position.y = 3.15; this.holo.add(head);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.1, 6, 16), hm); torso.position.y = 2.0; this.holo.add(torso);
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 6, 16), hm); legs.position.y = 0.75; this.holo.add(legs);
    this.armR = new THREE.Group(); this.armR.position.set(0.7, 2.5, 0); this.holo.add(this.armR);
    const ar = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 1.0, 4, 10), hm); ar.position.y = -0.6; this.armR.add(ar);
    const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 1.0, 4, 10), hm); armL.position.set(-0.75, 1.9, 0); armL.rotation.z = -0.15; this.holo.add(armL);
    const wire = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.CapsuleGeometry(0.62, 2.6, 4, 10)), new THREE.LineBasicMaterial({ color: 0x5fe3ff, transparent: true, opacity: 0.25 }));
    wire.position.y = 1.9; this.holo.add(wire);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), holo(0x5fe3ff, 0.35)); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02; this.holo.add(disc);
    const beamCone = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 3.8, 32, 1, true), holo(0x5fe3ff, 0.08)); beamCone.position.y = 1.9; this.holo.add(beamCone);
    this.holo.position.set(4.6, 0.62, 3.4);
    this.holo.visible = false; g.add(this.holo);
    this.holoMats = [hm, wire.material, disc.material, beamCone.material];

    this.speed = 0;
    this.drawScreen(0);
  }

  // ── screen ────────────────────────────────────────────────────────────────
  drawScreen(t) {
    const c = this.ctx, M = this.mode;
    c.setTransform(2, 0, 0, 2, 0, 0);
    const bg = c.createLinearGradient(0, 0, SW, SH);
    bg.addColorStop(0, '#16123a'); bg.addColorStop(0.55, '#0b2a5a'); bg.addColorStop(1, '#06545e');
    c.fillStyle = bg; c.fillRect(0, 0, SW, SH);
    // status bar
    c.fillStyle = '#fff'; c.font = '600 30px Segoe UI'; c.textBaseline = 'middle';
    c.fillText('9:41', 40, 50);
    c.textAlign = 'right'; c.fillText('100%', SW - 36, 50); c.fillText('5G', SW - 172, 50); c.textAlign = 'left';
    for (let i = 0; i < 4; i++) c.fillRect(SW - 160 + i * 12, 62 - (i + 1) * 6, 9, (i + 1) * 6);

    if (M.speed >= 0) {
      const v = this.speed;
      c.fillStyle = '#fff'; c.font = '700 44px Segoe UI'; c.textAlign = 'center';
      c.fillText('Speed test', SW / 2, 170);
      const cx = SW / 2, cy = 470, R = 180;
      c.lineWidth = 26; c.lineCap = 'round';
      c.strokeStyle = 'rgba(255,255,255,.15)'; c.beginPath(); c.arc(cx, cy, R, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
      const gr = c.createLinearGradient(cx - R, 0, cx + R, 0); gr.addColorStop(0, '#36f1ff'); gr.addColorStop(1, '#ff5c8a');
      c.strokeStyle = gr; c.beginPath(); c.arc(cx, cy, R, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * clamp(v / 2, 0, 1)); c.stroke();
      c.font = '800 96px Segoe UI'; c.fillStyle = '#fff'; c.fillText(v.toFixed(2), cx, cy);
      c.font = '500 34px Segoe UI'; c.fillStyle = '#9fe8ff'; c.fillText('Gbps download', cx, cy + 80);
      c.font = '500 30px Segoe UI'; c.fillStyle = 'rgba(255,255,255,.8)';
      c.fillText('4K movie (6 GB) in ' + (v > 0.1 ? Math.max(25, Math.round(48 / v)) + ' s' : '…'), cx, 780);
      c.fillText('Latency 7 ms', cx, 840);
      c.textAlign = 'left';
    } else if (M.ar >= 0) {
      // "camera" view of a room, with AR placement reticle
      c.fillStyle = '#3a3a48'; c.fillRect(0, 90, SW, SH - 90);
      c.fillStyle = '#4b4b5c'; c.fillRect(0, 640, SW, SH - 640);
      c.fillStyle = '#5e5e72'; c.fillRect(60, 300, 160, 260); c.fillRect(300, 380, 150, 180);
      c.strokeStyle = '#36f1ff'; c.lineWidth = 6;
      const r = 90 + Math.sin(t * 4) * 10;
      c.beginPath(); c.ellipse(SW / 2, 700, r * 1.6, r * 0.5, 0, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(30, SH - 170, SW - 60, 100);
      c.fillStyle = '#fff'; c.font = '600 32px Segoe UI'; c.textAlign = 'center';
      c.fillText('AR: Explore the Earth', SW / 2, SH - 120); c.textAlign = 'left';
    } else if (M.call >= 0) {
      c.fillStyle = '#fff'; c.textAlign = 'center';
      c.font = '400 34px Segoe UI'; c.fillText('Holographic call', SW / 2, 210);
      c.beginPath(); c.fillStyle = '#5fe3ff'; c.arc(SW / 2, 400, 110, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#0b2a5a'; c.font = '700 90px Segoe UI'; c.fillText('L', SW / 2, 404);
      c.fillStyle = '#fff'; c.font = '700 48px Segoe UI'; c.fillText('Layla', SW / 2, 590);
      const s = Math.max(0, Math.floor(M.call - 1.5));
      c.font = '400 32px Segoe UI'; c.fillStyle = '#9fe8ff'; c.fillText(M.call < 1.5 ? 'Connecting…' : `00:0${Math.min(9, s)}  •  3D live`, SW / 2, 650);
      c.fillStyle = '#ff3b5c'; c.beginPath(); c.arc(SW / 2, 900, 64, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.font = '600 50px Segoe UI'; c.fillText('✆', SW / 2, 902);
      c.textAlign = 'left';
    } else {
      c.textAlign = 'center'; c.fillStyle = '#fff';
      c.font = '200 150px Segoe UI'; c.fillText('9:41', SW / 2, 240);
      c.font = '400 32px Segoe UI'; c.fillText('Monday, 7 December', SW / 2, 330);
      c.textAlign = 'left';
      const icons = ['🎬', '🎮', '🎵', '💳', '🗺️', '🏥', '🛒', '📚', '🚗', '🏠', '🤖', '☁️'];
      icons.forEach((e, i) => {
        const x = 70 + (i % 4) * 112, y = 480 + Math.floor(i / 4) * 140;
        c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.roundRect(x - 44, y - 44, 88, 88, 22); c.fill();
        c.font = '52px Segoe UI Emoji'; c.textAlign = 'center'; c.fillText(e, x, y + 4); c.textAlign = 'left';
      });
      c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.roundRect(40, 900, SW - 80, 100, 50); c.fill();
      c.fillStyle = '#fff'; c.font = '500 30px Segoe UI'; c.fillText('✨  Ask your AI assistant…', 80, 950);
    }
    this.tex.needsUpdate = true;
  }

  w(x, y, z) { return new THREE.Vector3(x, y, z).add(this.group.position); }

  get features() {
    return [
      { id: 'speed', title: 'Gigabit 5G', text: 'Data streams in from the network: a full 4K movie downloads in under a minute, with latency low enough for cloud gaming.', stat: ['Download', '1.8 Gbps'] },
      { id: 'ar', title: 'AR that leaps out', text: 'Augmented reality rendered in the cloud and streamed to the phone: here the Earth rises out of the screen toward you.', stat: ['Rendered at', 'the edge'] },
      { id: 'call', title: 'Holographic call', text: 'A 3D video call: the caller appears life-like in front of you instead of flat on a screen.', stat: ['Call quality', '3D HD'] },
    ];
  }

  view(id) {
    const c = this.group.position;
    const V = {
      speed: [[0, 9, 20], [0, 6.5, 0]],
      ar: [[0, 7.5, 17], [0, 6.5, 2]],
      call: [[9, 8, 21], [2, 5, 1]],
    }[id] ?? [[0, 10, 23], [0, 6, 0]];
    return { pos: c.clone().add(new THREE.Vector3(...V[0])), target: c.clone().add(new THREE.Vector3(...V[1])) };
  }

  run(id) {
    for (const k in this.mode) this.mode[k] = -1;
    this.globe.visible = this.holo.visible = false;
    if (id === 'speed') {
      this.mode.speed = 0; this.speed = 0;
      this.fx.beam(TOWER_TIP, this.w(0, 13.2, -0.5), { color: 0x36f1ff, dur: 7, count: 40, size: 0.16, rate: 1.4, lift: 6 });
      this.fx.beam(TOWER_TIP, this.w(0.5, 13.2, -0.5), { color: 0xff5c8a, dur: 7, count: 30, size: 0.12, rate: 1.1, lift: 8 });
      return 8;
    }
    if (id === 'ar') { this.mode.ar = 0; this.globe.visible = true; return 10; }
    if (id === 'call') {
      this.mode.call = 0; this.holo.visible = true;
      this.fx.beam(TOWER_TIP, this.w(4.6, 4, 3.4), { color: 0x5fe3ff, dur: 9, count: 12, rate: 0.8 });
      return 10;
    }
    return 0;
  }

  update(dt, t) {
    const M = this.mode;
    this.tiles.forEach((tl, i) => {
      const a = tl.a + t * 0.25;
      tl.s.position.set(Math.cos(a) * 6.4, 7 + Math.sin(t * 1.3 + i) * 0.6 + Math.sin(a) * 1.5, Math.sin(a) * 4.2 - 0.5);
    });
    // phone breathes slightly
    this.phone.rotation.y = Math.sin(t * 0.3) * 0.12;

    if (M.speed >= 0) {
      M.speed += dt;
      this.speed = M.speed < 6.5 ? 1.8 * smooth(M.speed / 4) + (M.speed > 4 ? Math.sin(t * 9) * 0.03 : 0) : this.speed;
      if (M.speed > 8) M.speed = -1;
    }
    if (M.ar >= 0) {
      M.ar += dt;
      const k = M.ar;
      const out = smooth((k - 0.8) / 2.2) * (1 - smooth((k - 8.4) / 1.4));
      // from the screen centre out toward the viewer (+z in phone space)
      const p = new THREE.Vector3(0, 0, 0.4 + out * 5.2).applyEuler(this.phone.rotation).add(this.phone.position);
      p.y += out * 0.6;
      this.globe.position.copy(p);
      this.globe.scale.setScalar(0.15 + out * 1.85);
      this.earth.rotation.y += dt * 0.7;
      const sa = t * 1.4;
      this.sat.position.set(Math.cos(sa) * 1.7, Math.sin(sa) * 1.7 * Math.cos(this.orbitTilt), Math.sin(sa) * 1.7 * Math.sin(this.orbitTilt));
      if (k > 10) { M.ar = -1; this.globe.visible = false; }
    }
    if (M.call >= 0) {
      M.call += dt;
      const k = M.call;
      const a = smooth((k - 0.8) / 1.2) * (1 - smooth((k - 8.6) / 1.2));
      const flicker = 0.85 + 0.15 * Math.sin(t * 37) * Math.sin(t * 13);
      const base = [0.55, 0.25, 0.35, 0.08];
      this.holoMats.forEach((m, i) => (m.opacity = base[i] * a * flicker));
      this.holo.scale.set(1, Math.max(0.01, a), 1);
      this.armR.rotation.z = 2.6 + Math.sin(k * 6) * 0.35;
      this.holo.rotation.y = -0.5;
      if (k > 10) { M.call = -1; this.holo.visible = false; }
    }
    // redraw the screen at ~30 fps
    this.screenT = (this.screenT ?? 0) + dt;
    if (this.screenT > 1 / 30) { this.screenT = 0; this.drawScreen(t); }
  }
}
