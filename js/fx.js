// Network effects shared by every district: expanding pulse rings and "beams", arcs that carry a
// stream of glowing packets from one point to another. Beams are how the demo shows the network
// doing the work: tower → robot, tower → car, panel → battery. All additive and depth-write off,
// so they read as light in both eyes and never hide the models behind them.

import * as THREE from 'three';
import { clamp } from './util.js';

const RING_GEO = new THREE.RingGeometry(0.92, 1, 72);
const DOT_GEO = new THREE.SphereGeometry(1, 10, 8);

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
  }

  /** An expanding, fading ring. `vertical` stands it up facing +z. */
  ring(pos, { color = 0x36f1ff, r0 = 0.3, r1 = 8, dur = 1.6, vertical = false, parent = this.scene } = {}) {
    const m = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos);
    if (!vertical) m.rotation.x = -Math.PI / 2;
    m.renderOrder = 5;
    parent.add(m);
    const it = { kind: 'ring', mesh: m, t: 0, dur, r0, r1 };
    this.items.push(it);
    return it;
  }

  /**
   * Packets flowing along an arc from a to b. `persist` beams live until removed; others fade
   * after `dur` seconds. `rate` is laps per second for each packet.
   */
  beam(a, b, { color = 0x36f1ff, dur = 3, count = 10, size = 0.18, lift = null, rate = 0.5, persist = false, line = 0.35, parent = this.scene } = {}) {
    const A = a.clone(), B = b.clone();
    const mid = A.clone().lerp(B, 0.5);
    mid.y += lift ?? A.distanceTo(B) * 0.3;
    const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
    const g = new THREE.Group();
    const lineMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: line, blending: THREE.AdditiveBlending, depthWrite: false });
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)), lineMat);
    g.add(ln);
    const dotMat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const dots = [];
    for (let i = 0; i < count; i++) {
      const d = new THREE.Mesh(DOT_GEO, dotMat);
      d.scale.setScalar(size);
      g.add(d);
      dots.push(d);
    }
    parent.add(g);
    const it = { kind: 'beam', group: g, curve, dots, lineMat, dotMat, t: 0, dur, rate, persist, line, boost: 1 };
    this.items.push(it);
    return it;
  }

  remove(it) {
    if (!it) return;
    it.dead = true;
  }

  update(dt) {
    for (const it of this.items) {
      it.t += dt;
      if (it.kind === 'ring') {
        const k = it.t / it.dur;
        const r = it.r0 + (it.r1 - it.r0) * (1 - Math.pow(1 - clamp(k, 0, 1), 2));
        it.mesh.scale.setScalar(r);
        it.mesh.material.opacity = clamp(1 - k, 0, 1) * 0.9;
        if (k >= 1) it.dead = true;
      } else {
        const fadeIn = clamp(it.t / 0.35, 0, 1);
        const fadeOut = it.persist ? 1 : clamp((it.dur - it.t) / 0.5, 0, 1);
        const a = fadeIn * fadeOut;
        it.lineMat.opacity = it.line * a;
        it.dotMat.opacity = a;
        it.phase = (it.phase ?? 0) + dt * it.rate * it.boost;
        const n = it.dots.length;
        for (let i = 0; i < n; i++) {
          const u = (i / n + it.phase) % 1;
          it.curve.getPoint(u, it.dots[i].position);
        }
        if (!it.persist && it.t >= it.dur) it.dead = true;
      }
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (!it.dead) continue;
      if (it.kind === 'ring') { it.mesh.removeFromParent(); it.mesh.material.dispose(); }
      else { it.group.removeFromParent(); it.lineMat.dispose(); it.dotMat.dispose(); it.group.children[0].geometry.dispose(); }
      this.items.splice(i, 1);
    }
  }
}
