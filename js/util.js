// Small shared helpers: maths, materials and text sprites.

import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
/** Frame-rate independent approach: move `a` toward `b` with rate `k` per second. */
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ── materials ────────────────────────────────────────────────────────────────
export function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.55, metalness: o.metal ?? 0.1, ...o.extra });
}
export function glow(color, intensity = 2) {
  return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity, roughness: 1 });
}
export function holo(color, opacity = 0.55) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
}

export function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
export function cyl(rt, rb, h, material, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ── text sprites ─────────────────────────────────────────────────────────────
/**
 * A text label drawn to a canvas and shown as a sprite. Sprites are real 3D objects, so in the
 * woven view each label sits at its own depth next to what it names. `set(text)` redraws it.
 */
export function label(text, o = {}) {
  const size = (o.size ?? 56) * 2; // drawn at 2x so labels stay crisp on an 8K panel
  const pad = size * 0.45;
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: o.depthTest ?? true }));
  sprite.renderOrder = 10;
  const draw = (t) => {
    const font = `${o.weight ?? 700} ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.font = font;
    const lines = String(t).split('\n');
    const w = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2 + (o.dot ? size * 0.8 : 0));
    const h = Math.ceil(lines.length * size * 1.2 + pad * 1.4);
    cv.width = w; cv.height = h;
    ctx.font = font;
    ctx.fillStyle = o.bg ?? 'rgba(8,12,28,0.78)';
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, Math.min(h / 2, size * 0.7));
    ctx.fill();
    if (o.border) { ctx.strokeStyle = o.border; ctx.lineWidth = Math.max(3, size * 0.07); ctx.stroke(); }
    let x = pad;
    if (o.dot) {
      ctx.fillStyle = o.border ?? '#fff';
      ctx.beginPath(); ctx.arc(pad + size * 0.25, h / 2, size * 0.22, 0, Math.PI * 2); ctx.fill();
      x += size * 0.8;
    }
    ctx.fillStyle = o.color ?? '#fff';
    ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, x, pad * 0.7 + size * 0.6 + i * size * 1.2));
    tex.needsUpdate = true;
    const s = o.scale ?? 1;
    sprite.scale.set((w / h) * s, s, 1);
  };
  draw(text);
  sprite.userData.set = (t) => { if (t !== sprite.userData.text) { sprite.userData.text = t; draw(t); } };
  sprite.userData.text = text;
  return sprite;
}

/** Fade a material (or sprite material) in/out without touching its base opacity forever. */
export function setOpacity(obj, a) {
  obj.traverse?.((o) => {
    if (!o.material) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (m.userData.baseOpacity === undefined) m.userData.baseOpacity = m.opacity;
      m.transparent = true;
      m.opacity = m.userData.baseOpacity * a;
    }
  });
  obj.visible = a > 0.01;
}
