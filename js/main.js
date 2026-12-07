// Boot, chapters, camera flights, the guided tour and the UI. The world is one diorama: the 5G
// tower in the middle and four districts around it. A chapter flies the camera to a district; a
// feature flies to its close-up and plays that district's animation. The tour runs every chapter
// and feature in turn (booth/attract mode) and restarts itself after a minute without input.
//
// URL: ?auto starts the tour at once · ?chapter=<id> opens a chapter · ?mono forces 2D ·
// ?depth=0–2 · ?lite turns post-processing off · ?notour never auto-starts the tour.

import * as THREE from 'three';
import { Stage } from './stage.js';
import { FX } from './fx.js';
import { buildWorld, TOWER_TIP } from './world.js';
import { Robotics } from './robotics.js';
import { Cars } from './cars.js';
import { Home } from './home.js';
import { Mobile } from './mobile.js';
import { clamp, easeInOut, lerp } from './util.js';

const Q = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);

// ── chapters ─────────────────────────────────────────────────────────────────
const CHAPTERS = [
  {
    id: 'overview', name: 'Overview', color: 0x36f1ff,
    kicker: 'e& · Connected life', title: 'One network. Every part of life.',
    body: 'A concept tour of what a 5G, AI and cloud network makes possible across robotics, cars, homes and phones, shown in glasses-free 3D. Pick a district or let the tour play.',
  },
  {
    id: 'robotics', name: 'Robotics', color: 0xff7a2f, center: new THREE.Vector3(-24, 0, -24), Cls: Robotics,
    kicker: 'Smart industry', title: 'Robots that work over the network',
    body: 'Factory arms, delivery rovers and drones connected over private 5G, steered remotely and coordinated by AI.',
  },
  {
    id: 'cars', name: 'Connected Cars', color: 0xffc24b, center: new THREE.Vector3(24, 0, -24), Cls: Cars,
    kicker: 'Mobility', title: 'Cars that talk to the road',
    body: 'Vehicles, roadside sensors and chargers share what they see, so cars react to hazards earlier and keep improving after they are sold.',
  },
  {
    id: 'home', name: 'Smart Home', color: 0x7cff6b, center: new THREE.Vector3(-24, 0, 24), Cls: Home,
    kicker: 'Living', title: 'A home that runs itself',
    body: 'Lights, climate, security and energy working as one system, controlled by voice or phone from anywhere.',
  },
  {
    id: 'mobile', name: 'Mobile', color: 0xff5c8a, center: new THREE.Vector3(24, 0, 24), Cls: Mobile,
    kicker: 'Mobile', title: 'Your whole world, in your hand',
    body: 'Gigabit speeds, cloud-rendered AR and 3D calling: the phone becomes a window into everything the network can do.',
  },
];
const OVERVIEW_FEATURES = [
  { id: 'pulse', title: 'Network pulse', text: 'One signal from the tower reaches every district at once: robots, cars, homes and phones on the same network.', stat: ['Districts on one network', '4'] },
  { id: 'data', title: 'Data in motion', text: 'Districts talk to each other through the edge cloud: the car tells the home it is arriving, the home tells the phone.', stat: ['Cloud round trip', 'ms, not s'] },
];

// ── stage + world ───────────────────────────────────────────────────────────
const stage = new Stage($('#scene'));
if (!Q.has('lite')) stage.post = { enabled: true, samples: 4, strength: 0.55, radius: 0.45, threshold: 0.82, grade: true };
if (Q.has('depth')) stage.setDepth(+Q.get('depth'));
if (Q.has('res')) stage.maxEyeW = +Q.get('res');
const fx = new FX(stage.scene);
const districtDefs = CHAPTERS.filter((c) => c.center);
const world = buildWorld(stage.scene, fx, districtDefs);
for (const c of districtDefs) c.d = new c.Cls({ scene: stage.scene, fx, center: c.center, color: c.color });
const byId = Object.fromEntries(CHAPTERS.map((c) => [c.id, c]));
const featuresOf = (c) => (c.d ? c.d.features : OVERVIEW_FEATURES);
function viewOf(c, fid) {
  if (c.d) return c.d.view(fid);
  return fid === 'data'
    ? { pos: new THREE.Vector3(-22, 44, 66), target: new THREE.Vector3(0, 4, 0) }
    : { pos: new THREE.Vector3(0, 40, 72), target: new THREE.Vector3(0, 5, 0) };
}

// ── camera ──────────────────────────────────────────────────────────────────
const cam = {
  pos: new THREE.Vector3(0, 70, 110), target: new THREE.Vector3(0, 4, 0),
  from: null, to: null, k: 1, dur: 2.4,
  yaw: 0, pitch: 0, zoom: 1,
};
function flyTo(v, dur) {
  cam.from = { pos: cam.pos.clone(), target: cam.target.clone() };
  cam.to = { pos: v.pos.clone(), target: v.target.clone() };
  const d = cam.pos.distanceTo(v.pos);
  cam.dur = dur ?? clamp(d / 22, 1.4, 3.2);
  cam.k = 0;
  cam.yaw *= 0.0; cam.pitch = 0; cam.zoom = 1;
}
const tmp = new THREE.Vector3();
function updateCamera(dt, t) {
  if (cam.k < 1) {
    cam.k = Math.min(1, cam.k + dt / cam.dur);
    const e = easeInOut(cam.k);
    cam.pos.lerpVectors(cam.from.pos, cam.to.pos, e);
    cam.pos.y += Math.sin(Math.PI * e) * Math.min(14, cam.from.pos.distanceTo(cam.to.pos) * 0.18);
    cam.target.lerpVectors(cam.from.target, cam.to.target, e);
  }
  // gentle sway plus the user's drag offsets, around the target
  const sway = Math.sin(t * 0.13) * 0.1 + cam.yaw;
  tmp.subVectors(cam.pos, cam.target);
  const r = tmp.length() * cam.zoom;
  const yaw0 = Math.atan2(tmp.x, tmp.z) + sway;
  const pitch0 = clamp(Math.asin(tmp.y / tmp.length()) + cam.pitch, 0.08, 1.35);
  stage.cam.position.set(
    cam.target.x + Math.sin(yaw0) * Math.cos(pitch0) * r,
    cam.target.y + Math.sin(pitch0) * r,
    cam.target.z + Math.cos(yaw0) * Math.cos(pitch0) * r,
  );
  stage.cam.lookAt(cam.target);
  stage.focusDist = r;
}

// ── sim-time waits (the tour runs on the frame clock, so ?simulate works too) ─
let simT = 0;
const waiters = [];
const wait = (sec) => new Promise((res) => waiters.push({ at: simT + sec, res }));

// ── state + actions ─────────────────────────────────────────────────────────
let current = byId.overview;
let active = null; // { chapter, fid, until }
function goChapter(id, { fly = true } = {}) {
  current = byId[id] ?? byId.overview;
  for (const d of districtDefs) d.platformLabel.visible = d !== current;
  if (fly) flyTo(viewOf(current));
  active = null;
  renderPanel();
  renderNav();
}

function runFeature(fid) {
  const c = current;
  flyTo(viewOf(c, fid), 1.6);
  let dur = 6;
  if (c.d) dur = c.d.run(fid);
  else if (fid === 'pulse') {
    for (let i = 0; i < 4; i++) setTimeoutSim(() => fx.ring(new THREE.Vector3(0, 0.8, 0), { color: 0x36f1ff, r1: 48, dur: 2.6 }), i * 0.7);
    for (const d of districtDefs) setTimeoutSim(() => fx.ring(d.center.clone().setY(0.6), { color: d.color, r1: 14, dur: 1.6 }), 1.4);
    world.beams.forEach((b) => (b.boost = 5));
    setTimeoutSim(() => world.beams.forEach((b) => (b.boost = 1)), 5);
    dur = 6;
  } else if (fid === 'data') {
    const D = districtDefs;
    const pairs = [[2, 3], [3, 1], [1, 0], [0, 2], [3, 0]];
    pairs.forEach(([a, b], i) => setTimeoutSim(() => fx.beam(D[a].center.clone().setY(6), D[b].center.clone().setY(6), { color: D[a].color, dur: 5, count: 14, rate: 0.8, lift: 14 }), i * 0.8));
    world.beams.forEach((b) => (b.boost = 3));
    setTimeoutSim(() => world.beams.forEach((b) => (b.boost = 1)), 8);
    dur = 9;
  }
  active = { chapter: c.id, fid, start: simT, until: simT + dur };
  renderPanel();
  return dur;
}
const simTimers = [];
function setTimeoutSim(fn, sec) { simTimers.push({ at: simT + sec, fn }); }

// ── tour ────────────────────────────────────────────────────────────────────
let touring = false, tourToken = 0, lastInput = 0;
async function startTour(from = 'overview') {
  touring = true;
  const token = ++tourToken;
  renderNav();
  const order = CHAPTERS.map((c) => c.id);
  let i = Math.max(0, order.indexOf(from));
  const alive = () => touring && token === tourToken;
  while (alive()) {
    goChapter(order[i]);
    await wait(cam.dur + 2.2);
    for (const f of featuresOf(current)) {
      if (!alive()) return;
      const dur = runFeature(f.id);
      await wait(dur + 1.0);
    }
    if (!alive()) return;
    i = (i + 1) % order.length;
  }
}
function stopTour() {
  if (!touring) return;
  touring = false;
  tourToken++;
  renderNav();
}
function userInput() {
  lastInput = simT;
  stopTour();
}

// ── UI ──────────────────────────────────────────────────────────────────────
const hex = (n) => '#' + new THREE.Color(n).getHexString();
function renderNav() {
  const nav = $('#chapters');
  nav.innerHTML = '';
  for (const c of CHAPTERS) {
    const b = document.createElement('button');
    b.className = 'chip' + (c === current ? ' on' : '');
    b.style.setProperty('--c', hex(c.color));
    b.innerHTML = `<span class="dot"></span>${c.name}`;
    b.onclick = () => { userInput(); goChapter(c.id); };
    nav.appendChild(b);
  }
  $('#tour').textContent = touring ? '❚❚  Pause tour' : '▶  Play tour';
  $('#tour').classList.toggle('on', touring);
}
function renderPanel() {
  const c = current;
  const p = $('#panel');
  p.style.setProperty('--c', hex(c.color));
  $('#kicker').textContent = c.kicker;
  $('#ptitle').textContent = c.title;
  $('#pbody').textContent = c.body;
  const list = $('#features');
  list.innerHTML = '';
  featuresOf(c).forEach((f, i) => {
    const on = active && active.chapter === c.id && active.fid === f.id;
    const el = document.createElement('button');
    el.className = 'feat' + (on ? ' on' : '');
    el.innerHTML = `<div class="fhead"><span class="num">${i + 1}</span><span class="ft">${f.title}</span><span class="play">${on ? '●' : '▶'}</span></div>
      <div class="fx">${f.text}</div>
      <div class="stat"><span>${f.stat[0]}</span><b>${f.stat[1]}</b><i>illustrative</i></div>
      <div class="bar"><div></div></div>`;
    el.onclick = () => { userInput(); runFeature(f.id); };
    list.appendChild(el);
  });
}
function updateUI() {
  const bar = document.querySelector('.feat.on .bar > div');
  if (bar && active) bar.style.width = `${clamp((simT - active.start) / (active.until - active.start), 0, 1) * 100}%`;
  if (active && simT > active.until) { active = null; renderPanel(); }
}

// ── input: drag to orbit, wheel to zoom, click a district ───────────────────
const canvas = $('#scene');
const ray = new THREE.Raycaster();
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.moved > 4) { userInput(); cam.yaw -= dx * 0.005; cam.pitch = clamp(cam.pitch + dy * 0.004, -0.8, 0.8); }
    return;
  }
  canvas.style.cursor = pick(e) ? 'pointer' : 'grab';
});
canvas.addEventListener('pointerup', (e) => {
  if (drag && drag.moved <= 4) {
    const hit = pick(e);
    if (hit) { userInput(); goChapter(hit); }
  }
  drag = null;
});
canvas.addEventListener('wheel', (e) => { userInput(); cam.zoom = clamp(cam.zoom * Math.exp(e.deltaY * 0.001), 0.45, 1.8); e.preventDefault(); }, { passive: false });
function pick(e) {
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), stage.cam);
  const h = ray.intersectObjects(world.pickables, false)[0];
  return h && h.object.userData.chapter !== current.id ? h.object.userData.chapter : null;
}
window.addEventListener('keydown', (e) => {
  const n = +e.key;
  if (n >= 1 && n <= 5) { userInput(); goChapter(CHAPTERS[n - 1].id); }
  if (e.key === ' ') { e.preventDefault(); touring ? (userInput()) : startTour(current.id); }
  if (e.key === 'Escape') { userInput(); goChapter('overview'); }
});

$('#tour').onclick = () => { if (touring) { userInput(); } else { lastInput = simT; startTour(current.id); } };
$('#depth').oninput = (e) => { stage.setDepth(+e.target.value); };
$('#mode').onclick = async () => { await stage.setStereo(!stage.stereo); $('#mode').textContent = stage.stereo ? '3D' : '2D'; };

// ── frame ───────────────────────────────────────────────────────────────────
function tick(dt) {
  simT += dt;
  for (let i = waiters.length - 1; i >= 0; i--) if (simT >= waiters[i].at) { waiters[i].res(); waiters.splice(i, 1); }
  for (let i = simTimers.length - 1; i >= 0; i--) if (simT >= simTimers[i].at) { const f = simTimers[i].fn; simTimers.splice(i, 1); f(); }
  world.update(dt, simT);
  for (const c of districtDefs) c.d.update(dt, simT);
  const dusk = byId.home.d.dusk;
  world.sun.intensity = 2.6 * (1 - 0.7 * dusk);
  world.hemi.intensity = 1.3 * (1 - 0.55 * dusk);
  fx.update(dt);
  updateCamera(dt, simT);
  updateUI();
  // booth mode: drift back into the tour after a minute of no input
  if (!touring && started && !Q.has('notour') && simT - lastInput > 60) startTour('overview');
}
stage.onTick = tick;

let started = false;
function begin(tour) {
  if (started) return;
  started = true;
  $('#title').classList.add('hidden');
  $('#ui').classList.remove('hidden');
  lastInput = simT;
  if (tour) startTour(Q.get('chapter') ?? 'overview');
  else goChapter(Q.get('chapter') ?? 'overview');
}
$('#start').onclick = () => begin(true);
$('#explore').onclick = () => begin(false);

// testing hooks
window.life = {
  stage, world, fx, CHAPTERS, cam,
  go: goChapter, run: runFeature, begin, startTour, stopTour,
  get simT() { return simT; },
  simulate(sec, step = 1 / 30) { for (let s = 0; s < sec; s += step) tick(step); return simT; },
};

(async () => {
  renderNav();
  renderPanel();
  flyTo(viewOf(byId.overview), 6);
  const mono = Q.has('mono');
  const r = mono ? (stage.sizeToCanvas(), stage.monoLoop(), { woven: false }) : await stage.start();
  $('#mode').classList.toggle('hidden', !stage.displayModesSupported);
  stage.onModeChange = (on) => { $('#mode').textContent = on ? '3D' : '2D'; };
  $('#loading').classList.add('hidden');
  if (Q.has('auto') || Q.has('chapter')) begin(Q.has('auto'));
  // the title screen starts the tour on its own after 20 s (booth attract mode)
  else if (!Q.has('notour')) setTimeout(() => begin(true), 20000);
  console.info('[life] ready', r.woven ? 'woven' : '2D');
})();
