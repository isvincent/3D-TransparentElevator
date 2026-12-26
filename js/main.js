// 進入點：場景、光線、鏡頭、點選與主迴圈
import * as THREE from '../vendor/three.min.js';
import { gsap } from '../vendor/gsap.min.js';
import { FLOORS, clamp, lerp } from './config.js';
import { VIEWS, PARTS, GROUPS, EXHIBITS, TOUR } from './content.js';
import { uSelf, glowColor } from './batch.js';
import { Lift } from './lift.js';
import { Displays } from './displays.js';
import { Building } from './building.js';
import { Elevator } from './elevator.js';
import { People } from './people.js';
import { Physics } from './physics.js';
import { Sound } from './audio.js';
import { Tour } from './tour.js';
import { UI } from './ui.js';
import { Plaza } from './plaza.js';

const $ = s => document.querySelector(s), stage = $('#stage');
const SKY = {
  day:   { sun: 2.5, sunC: '#fff0d6', p: [-24, 38, 34], hemi: .8, up: '#dff1f7', dn: '#a8977a', env: .34, self: .06, glow: 1, bg: ['#9fcbe0', '#d9ecee', '#f3efe0'] },
  dusk:  { sun: 1.7, sunC: '#ffb072', p: [-40, 14, 26], hemi: .55, up: '#a9b2d6', dn: '#8d6a5c', env: .3, self: .32, glow: 1.15, bg: ['#41557f', '#c78b8d', '#f6c98f'] },
  night: { sun: .35, sunC: '#a9c4ff', p: [-20, 40, 24], hemi: .22, up: '#4f6b94', dn: '#2b3340', env: .14, self: .5, glow: 1.2, bg: ['#0a1626', '#1c3148', '#36495a'] },
};

const skyTex = {}; // 天空漸層背景
function sky(k) {
  if (skyTex[k]) return skyTex[k]; const c = document.createElement('canvas'); c.width = 4; c.height = 512; const g = c.getContext('2d'), G = g.createLinearGradient(0, 0, 0, 512); SKY[k].bg.forEach((x, i) => G.addColorStop([0, .55, 1][i], x)); g.fillStyle = G; g.fillRect(0, 0, 4, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return skyTex[k] = t;
}

class App {
  constructor() {
    this.sky = 'day'; this.labelsOn = false; this.speed = 1; this.script = []; this.shuttle = false; this.obsN = 0; this.quality = 'auto'; this.frame = { n: 0, t: 0 };
    const small = Math.min(innerWidth, innerHeight) < 600 || matchMedia('(pointer:coarse)').matches; this.low = small;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .96; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; stage.append(r.domElement);
    const s = this.scene = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new THREE.RoomEnvironment(), .04).texture;
    this.camera = new THREE.PerspectiveCamera(38, 1, .08, 260); this.controls = new THREE.OrbitControls(this.camera, r.domElement); Object.assign(this.controls, { enableDamping: true, dampingFactor: .09, minDistance: .6, maxDistance: 95, maxPolarAngle: Math.PI * .72, zoomToCursor: true, rotateSpeed: .7 }); this.controls.addEventListener('start', () => { this.moved = true; if (this.cam) { this.cam.k = 1; this.cam = null; } });
    this.sun = new THREE.DirectionalLight('#fff', 2.5); this.sun.castShadow = true; this.sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); Object.assign(this.sun.shadow.camera, { left: -31, right: 31, top: 27, bottom: -22, near: 5, far: 110 }); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .05; this.sun.target.position.set(0, 7, -4); s.add(this.sun, this.sun.target); this.hemi = new THREE.HemisphereLight('#fff', '#999', 1); s.add(this.hemi); this.mrLight = new THREE.PointLight('#fff4e0', 9, 11, 1.4); this.mrLight.position.set(0, 24.2, 1); s.add(this.mrLight);
    this.lab = new THREE.CSS2DRenderer({ element: $('#labels') });
    this.lift = new Lift(); this.displays = new Displays(this.lift); this.building = new Building(s, this.displays); this.elevator = new Elevator(s, this.lift, this.displays); this.people = new People(s, this.lift); this.plaza = this.people.plaza = new Plaza(s); this.cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 200); r.clippingPlanes = [this.cut]; this.physics = new Physics(s, this.lift); this.sound = new Sound(); this.tour = new Tour(this); this.lift.timeScale = 1;
    this.makeLabels(); this.makeBrackets(); this.ui = new UI(this); this.events(); this.pointer(); this.amb = { ...SKY.day }; s.background = sky('day'); this.applySky(); this.resize(); addEventListener('resize', () => this.resize()); this.view('overview', 0); this.setQuality('auto');
  }
  // ── 天色 ──
  setSky(k) { this.sky = k; this.scene.background = sky(k); document.body.dataset.sky = k; const T = SKY[k], a = this.amb, c = new THREE.Color(); gsap.to(a, { sun: T.sun, hemi: T.hemi, env: T.env, self: T.self, glow: T.glow, duration: 1.2, onUpdate: () => this.applySky() }); for (const [o, v] of [[this.sun.color, T.sunC], [this.hemi.color, T.up], [this.hemi.groundColor, T.dn]]) { c.set(v); gsap.to(o, { r: c.r, g: c.g, b: c.b, duration: 1.2 }); } gsap.to(this.sun.position, { x: T.p[0], y: T.p[1], z: T.p[2], duration: 1.2 }); }
  applySky(init) { const a = this.amb, T = SKY[this.sky]; this.sun.intensity = a.sun; this.hemi.intensity = a.hemi; this.scene.environmentIntensity = a.env; if (!this._sky) { this._sky = 1; this.sun.color.set(T.sunC); this.hemi.color.set(T.up); this.hemi.groundColor.set(T.dn); this.sun.position.set(...T.p); } }
  setQuality(q) { this.quality = q; const low = q === 'low' || (q === 'auto' && this.low); this.dpr = this.dprMax = Math.min(devicePixelRatio || 1, low ? 1.4 : 2); this.fast = 0; this.sun.castShadow = q !== 'low'; this.shadowEvery = low ? 3 : 1; this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = true; this.resize(); }
  // ── 版面：依面板位置平移畫面中心，主體不會被擋住 ──
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.dpr || 1); this.renderer.setSize(w, h); this.lab.setSize(w, h); this.camera.aspect = w / h; const box = q => { const e = $(q); return e && e.offsetHeight ? e.getBoundingClientRect() : null; }; let L = 0, R = 0, T = 0, B = 0; const intro = !$('#intro').classList.contains('off');
    if (w > 900) { R = 400; L = 110; T = 60; B = (box('#player')?.height || 0) + 14; if (box('#quiz')) { L = 570; B = 20; } else if (box('#card')) L = 480; if (w - L - R < 260) L = 110; } else if (h > 560) { const s = document.body.classList.contains('sheet'); L = s || document.body.classList.contains('ctl') || box('#quiz') ? 0 : 58; T = 110; B = s ? h * .52 + 56 : box('#quiz') ? box('#quiz').height + 72 : document.body.classList.contains('ctl') && box('#card') ? box('#card').height + 72 : (box('#player')?.height || 0) + 72; } else { L = 0; R = w * .4; T = 50; B = 56; } this.in = { L, R, T, B }; if (intro) { this.in = w > 900 ? { L: w * .3, R: 0, T: 0, B: 0 } : { L: 0, R: 0, T: 0, B: h * .35 }; } const n = this.in; this.free = (w - n.L - n.R) / Math.max(80, h - n.T - n.B); this.camera.setViewOffset(w, h, (n.R - n.L) / 2, (n.B - n.T) / 2, w, h); this.camera.updateProjectionMatrix(); this.vfrac = (h - n.T - n.B) / h;
  }
  // ── 鏡頭 ──
  base(f) { return f === 'car' ? this.lift.y : f === 'cw' ? this.lift.cwY : 0; }
  view(name, dur = 1.7) {
    const v = VIEWS[name]; if (!v) return; const t = new THREE.Vector3(...v.t), p = new THREE.Vector3(...v.p); if (v.fit) { const need = v.fit >= 1 ? .95 : .72, k = Math.max(1, need / this.free) * lerp(1, 1 / this.vfrac, v.fit >= 1 ? .8 : .65); p.sub(t).multiplyScalar(clamp(k, 1, 2.6)).add(t); }
    const c = this.cam = { k: dur ? 0 : 1, p0: this.camera.position.clone(), t0: this.controls.target.clone(), f0: this.camera.fov, p, t, fov: v.fit ? v.fov : Math.min(84, v.fov * clamp(1.05 / this.camera.aspect, 1, 1.9)), f: v.follow }; this.follow = v.follow; this.viewName = name; this.moved = false; gsap.to(this.cut, { constant: v.cut ? 1.26 : 200, duration: v.cut ? .01 : .01, delay: v.cut ? dur * .55 : 0 }); this.elevator.scaleG.visible = this.displays.scaleOn = name === 'scale'; this.fy = this.base(v.follow); if (dur) gsap.to(c, { k: 1, duration: dur, ease: 'power2.inOut' }); document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === name)); this.controls.minDistance = name === 'cabin' ? .15 : .6; this.stepCam();
  }
  stepCam() {
    const c = this.cam, y = this.base(this.follow); if (c) { const k = c.k, P = this._p ||= new THREE.Vector3(), T = this._t ||= new THREE.Vector3(); P.copy(c.p); P.y += y; T.copy(c.t); T.y += y; this.camera.position.lerpVectors(c.p0, P, k); this.controls.target.lerpVectors(c.t0, T, k); this.camera.fov = lerp(c.f0, c.fov, k); this.camera.updateProjectionMatrix(); if (k >= 1) this.cam = null; } else if (this.follow) { const d = y - this.fy; this.camera.position.y += d; this.controls.target.y += d; } this.fy = y; this.controls.update();
    if (this.lift.quake > .01) { const q = this.lift.quake * .14, t = performance.now() / 1000; this.scene.position.set(Math.sin(t * 23) * q, Math.sin(t * 31) * q * .35, Math.cos(t * 19) * q * .6); } else this.scene.position.set(0, 0, 0);
  }
  // ── 標籤與標示框 ──
  makeLabels() {
    this.labels = Object.entries(PARTS).map(([id, p]) => { const o = this.elevator.parts[id]; if (!o) { console.warn('缺少部件', id); return null; } const e = document.createElement('div'); e.className = 'lb'; e.textContent = p.n; e.style.setProperty('--c', GROUPS[p.g][1]); e.addEventListener('pointerdown', ev => { ev.stopPropagation(); this.focus(id); }); const l = new THREE.CSS2DObject(e); l.visible = false; this.scene.add(l); return { id, p, o, l, e }; }).filter(Boolean); const e = document.createElement('div'); e.className = 'bub'; this.bubObj = new THREE.CSS2DObject(e); this.bubObj.center.set(.5, 1.15); this.bubObj.visible = false; this.scene.add(this.bubObj);
  }
  anchor(id, out) { // 細長部件的標籤放在車廂附近，較容易對照
    const B = this._b ||= new THREE.Box3(), y = this.lift.y; const special = { ropes: [.16, y + 5.4, 0], rails: [1.34, y + 4, 0], cable: [-1.2, Math.max(-5, y - 1.8), -.45], chain: [.48, Math.max(-5.2, y - 2.4), 0], limit: [-1.3, -4.4, .55], leveling: [1.36, FLOORS[this.lift.nearest].y + 2.55, .6] }[id]; if (special) return out.set(...special); B.setFromObject(this.elevator.parts[id]); return B.getCenter(out);
  }
  makeBrackets() { this.brk = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ff7f11', depthTest: false, transparent: true })); this.brk.renderOrder = 99; this.brk.visible = false; this.brk.frustumCulled = false; this.scene.add(this.brk); }
  highlight(id) { this.hl = id; this.brk.visible = !!id; this.labels.forEach(l => l.e.classList.toggle('hl', l.id === id)); }
  updateHl(t) {
    const V = this._v ||= new THREE.Vector3(); if (this.hl) { const B = new THREE.Box3().setFromObject(this.elevator.parts[this.hl]); if (this.hl === 'landingdoor' || B.max.y - B.min.y > 6) { const y = this.lift.y; if (B.max.y - B.min.y > 6) { B.min.y = Math.max(B.min.y, y - 3); B.max.y = Math.min(B.max.y, Math.max(y + 6, B.min.y + 2)); if (this.hl === 'ropes' && this.viewName === 'sheave') { B.min.y = 21; B.max.y = 23; } } } B.translate(this.scene.position.clone().negate()); B.expandByScalar(.05 + Math.sin(t * 5) * .015); const a = B.min, b = B.max, q = [], f = .22; for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) { const X = x ? b.x : a.x, Y = y ? b.y : a.y, Z = z ? b.z : a.z, s = Math.min(.5, Math.max(b.x - a.x, b.y - a.y, b.z - a.z) * f); q.push(X, Y, Z, X + (x ? -1 : 1) * Math.min(s, (b.x - a.x) / 2), Y, Z, X, Y, Z, X, Y + (y ? -1 : 1) * Math.min(s, (b.y - a.y) / 2), Z, X, Y, Z, X, Y, Z + (z ? -1 : 1) * Math.min(s, (b.z - a.z) / 2)); } if (!this.brk.geometry.attributes.position) this.brk.geometry.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); else { this.brk.geometry.attributes.position.array.set(q); this.brk.geometry.attributes.position.needsUpdate = true; } }
    const dist = this.camera.position.distanceTo(this.controls.target), w = innerWidth, h = innerHeight, taken = []; const order = [...this.labels].sort((a, b) => (b.id === this.hl) - (a.id === this.hl) || (b.p.major || 0) - (a.p.major || 0)); for (const l of order) { let v = l.id === this.hl || (this.labelsOn && l.o.visible && (l.p.major || dist < 16)); if (v) { this.anchor(l.id, V); if (l.id === this.hl && this._b.max.y - V.y < 1.5 && !['ropes', 'rails', 'cable', 'chain', 'limit', 'leveling'].includes(l.id)) V.y = this._b.max.y + .12; l.l.position.copy(V); V.project(this.camera); const x = (V.x + 1) / 2 * w; let y = (1 - V.y) / 2 * h; if (l.id === this.hl && y < this.in.T + 24 && V.z < 1) { this.anchor(l.id, l.l.position); y = this.in.T + 60; } const W = l.p.n.length * 17 + 24; if (V.z > 1) v = false; else if (taken.some(o => Math.abs(o[0] - x) < (o[2] + W) / 2 && Math.abs(o[1] - y) < 29)) v = l.id === this.hl; if (v) taken.push([x, y, W]); } l.l.visible = v; }
    if (this.bub) { const p = this.bub; this.bubObj.position.set(p.x, p.y + p.d.h + .1, p.z); if ((this.bubT -= 1 / 60) < 0) this.bubble(null); }
  }
  focus(id) { if (id === 'scale') this.people.clear(); this.ui.partCard(id); this.view(PARTS[id].v); this.highlight(id); if (innerWidth <= 900) this.ui.sheet(false); }
  bubble(p, text) { this.bub = p; this.bubObj.visible = !!p; if (p) { this.bubObj.element.textContent = text; this.bubT = 7; } }
  talk(p) { p.said = ((p.said ?? -1) + 1) % p.d.say.length; this.bubble(p, p.d.say[p.said]); const say = $('#card .say'); if (say) say.textContent = p.d.say[p.said]; p.wave = 1.6; if (!this.tour.playing) this.read(p.d.say[p.said]); }
  read(t) { if (this.tour.playing) this.tour.toggle(); const my = ++this.tour.token; this.tour.synth?.cancel(); if (this.tour.voiceOn) this.tour.speak(t, my); }
  // ── 導覽與實驗動作 ──
  prepareChapter() { this.toInspect = false; this.plaza.reset(); this.script = []; this.shuttle = false; this.obsN = 0; this.moveFn = null; this.setBallast(0); this.people.traffic = false; this.people.clear(); this.setSpeed(1); gsap.to(this.elevator, { explodeK: 0, duration: .5 }); $('#explode').value = 0; if (this.lift.mode !== 'normal') this.lift.reset(1); this.ui.hideCardOnly(); this.bubble(null); }
  endTour() { this.setSpeed(1); this.script = []; this.shuttle = false; this.moveFn = null; this.highlight(null); if (this.lift.mode !== 'normal') this.lift.restore(); this.setBallast(0); gsap.to(this.elevator, { explodeK: 0, duration: .5 }); this.people.traffic = this.ui.trafficPref; this.sound.apply(false); }
  setBallast(k) { this.lift.ballast = k; if (this.lift.doorState === 'closed' && !this.lift.moving && k > 1000) this.lift.openDoor(); }
  setSpeed(v) { this.speed = v; document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.v === v)); }
  action(a) {
    if (a.startsWith('ex:')) return this.exhibit(...a.slice(3).split(':')); if (a.startsWith('insp:')) { this.lift.insp = +a.slice(5); return; }
    const L = this.lift, norm = () => { this.toInspect = false; this.shuttle = false; this.script = []; this.moveFn = null; if (L.mode !== 'normal') L.reset(L.nearest); }, go = f => () => { if (L.floor !== f || L.moving) L.callCar(f); };
    const moving = fn => { norm(); if (!(L.moving && Math.abs(L.v) > 1.5)) { this.script = [() => L.callCar(L.nearest >= 3 ? 0 : 5)]; } this.moveFn = fn; };
    ({ call5: () => { norm(); this.script = [() => L.callCar(L.floor === 5 ? 0 : 5)]; }, rideslow: () => { norm(); this.setSpeed(1); const up = () => L.callCar(5); this.script = L.y > 1 || L.v ? [go(0), up] : [up]; }, goto0: () => { norm(); this.script = [go(0)]; }, goto2: () => { norm(); this.script = [go(2)]; }, shuttle: () => { norm(); this.shuttle = true; },
      load1000: () => { norm(); this.script = [go(0), () => { this.setBallast(1000); L.callCar(5); }]; }, load0: () => { norm(); this.script = [() => { this.setBallast(0); if (L.floor !== 0) L.callCar(0); }, () => { L.callCar(5); this.shuttle = true; }]; },
      explode: () => gsap.to(this.elevator, { explodeK: 1, duration: 2.2, ease: 'power2.inOut' }), assemble: () => gsap.to(this.elevator, { explodeK: 0, duration: 1.8, ease: 'power2.inOut' }), open: () => { norm(); this.script = [() => L.openDoor()]; }, obstruct: () => { if (L.mode !== 'normal') return this.ui.flash('請先結束安全情境'); this.shuttle = false; this.obsN = 2; if (L.doorState === 'closing') L.testObstruct = 1.3; else this.script = [() => L.openDoor()]; },
      buffer: () => { const o = { k: 0 }; gsap.to(o, { k: 1, duration: .8, ease: 'power3.out', yoyo: true, repeat: 5, repeatDelay: .4, onUpdate: () => this.elevator.compress(o.k) }); }, overspeed: () => { norm(); this.startOverspeed(); }, power: () => moving(() => L.scenario('power')), quake: () => moving(() => { L.scenario('quake'); this.sound.alarm(); }), fire: () => { if (L.mode !== 'normal') L.reset(L.nearest); this.shuttle = false; this.script = L.nearest === 1 ? [() => L.callCar(4)] : []; this.moveFn = L.nearest === 1 ? () => { L.scenario('fire'); this.sound.alarm(); } : null; if (!this.moveFn) { L.scenario('fire'); this.sound.alarm(); } }, inspect: () => { norm(); this.people.clear(); L.clearCalls(); this.toInspect = true; }, reset: () => L.restore(), restore: () => L.restore(),
      send: () => { this.people.list.filter(p => !p.d.fixed && p.floor === 1).slice(0, 3).forEach((p, i) => this.people.send(p, 3 + i % 3)); }, busy: () => { L.restore(); this.people.traffic = true; this.people.list.forEach((p, i) => p.timer = i * 1.3); } })[a]?.();
  }
  /** 戶外展區的操作：導覽腳本與操作卡共用 */
  exhibit(id, v) {
    const P = this.plaza; if (id === 'bench') { const [groove, deg, load] = v.split(',').map(Number); P.setBench({ groove, deg, load }); } else if (id === 'tower') { P.warm(+v); } else if (id === 'otis') { if (v === 'reset') P.otisReset(true); else if (v === 'unsafe') { P.otisReset(false); gsap.delayedCall(2.2, () => { if (!P.ot.safe) { P.otisUp(); P.dropNext = true; } }); } else if (v === 'up') { P.otisReset(true); gsap.delayedCall(1.5, () => P.otisUp()); } else P.otisCut(); }
    this.ui?.exSync?.();
  }
  startOverspeed() { this.people.clear(); this.setBallast(Math.max(0, Math.floor((1000 - this.lift.crateKg) / 100) * 100)); this.lift.scenario('overspeed'); }
  runLab(m) { const L = this.lift; if (L.mode === m) return L.restore(); if (m === 'inspect') { if (this.tour.playing) this.tour.toggle(); this.ui.hideCard(); this.view('inspect'); if (innerWidth <= 900) this.ui.sheet(false); return this.action('inspect'); } if (L.mode !== 'normal') return; if (this.tour.playing) this.tour.toggle(); this.ui.hideCard(); this.view(m === 'quake' ? 'front' : 'follow'); if (innerWidth <= 900) this.ui.sheet(false); if (m === 'overspeed') this.startOverspeed(); else { L.scenario(m); if (m !== 'power') this.sound.alarm(); } }
  xray(on) { this.building.root.visible = this.plaza.root.visible = !on; this.xr = on; }
  events() {
    const L = this.lift, S = this.sound; L.on('start', () => S.brake()).on('arrive', () => { S.brake(); S.ding(L.arrow || -L.dir); }).on('overload', () => S.buzzer()).on('denied', () => S.buzzer());
    L.on('door', d => { if (d === 'closing' && this.obsN > 0) { this.obsN--; gsap.delayedCall(1.1 / this.speed, () => { if (L.doorState === 'closing') L.testObstruct = 1.3; }); } });
    this.plaza.onOtis = s => { if (s === 'high' && this.plaza.dropNext) { this.plaza.dropNext = false; gsap.delayedCall(.9, () => this.plaza.otisCut()); } if (s === 'cut') S.play(() => S.clickS.triggerAttackRelease('C6', .06)); if (s === 'held' || s === 'crash') S.brake(); const p = this.people.list.find(q => s === 'held' ? q.d.otis : q.d.n === '阿哲'); if (s === 'held') this.bubble(p, '安全！平台停住了！'); if (s === 'crash') this.bubble(p, '哇！沒有安全裝置，直接掉到底！'); this.ui.exSync(); };
    L.on('scenario', ({ mode, phase }) => { if (phase === 'fall') this.slow = .4; if (phase === 'held') { this.slow = 1; S.brake(); } if (phase === 'brake') { S.brake(); } if (mode === 'normal') { this.slow = 1; this.setBallast(0); } });
  }
  // ── 點選、拖曳 ──
  pointer() {
    const c = this.renderer.domElement, ray = this.ray = new THREE.Raycaster(), m = new THREE.Vector2(); let down = null, hover = 0; const hit = (e, items) => { m.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(m, this.camera); const seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; }; const list = items || [...this.physics.pick, ...this.people.pick, ...this.elevator.pick, ...this.building.pick, ...this.plaza.pick, ...this.plaza.btop.children]; return ray.intersectObjects(list, false).find(h => h.point.z <= this.cut.constant && seen(h.object)); };
    c.addEventListener('pointerdown', e => { if (e.button) return; down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; const h = this.physics.ready && hit(e, this.physics.pick), b = h && hit(e); if (h && b && b.distance >= h.distance - .02) { this.controls.enabled = false; this.physics.grab(h.object.userData.pick.it, h.point); c.setPointerCapture(e.pointerId); stage.classList.add('drag'); down = null; } }, true);
    c.addEventListener('pointermove', e => { if (this.physics.drag) { m.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(m, this.camera); this.physics.moveTo(ray.ray); return; } if (e.pointerType === 'mouse' && !e.buttons && performance.now() - hover > 90) { hover = performance.now(); stage.classList.toggle('hot', !!hit(e)); } });
    const up = () => { if (this.physics.drag) { this.physics.drop(); this.controls.enabled = true; stage.classList.remove('drag'); down = null; return true; } }; c.addEventListener('pointercancel', () => { up(); down = null; }); c.addEventListener('pointerup', e => { if (up() || !down || e.pointerId !== down.id) return; const mv = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (mv > 7) return; const h = hit(e); if (h) this.clicked(h); });
  }
  clicked(h) {
    const u = h.object.userData.pick, L = this.lift, S = this.sound; S.click(); if (u.type === 'part') { this.highlight(u.id); this.ui.partCard(u.id); } else if (u.type === 'hall') { if (!L.callHall(u.floor, u.dir)) this.ui.flash('目前是安全情境，暫停接受叫車'); } else if (u.type === 'person') { this.highlight(null); this.ui.personCard(u.p); this.talk(u.p); } else if (u.type === 'act') { const id = u.fn?.(); if (id) this.focus(id); this.ui.actCard(u); } else if (u.type === 'ex') { this.highlight(null); this.ui.exCard(u.id); this.view(EXHIBITS[u.id].v); } else if (u.type === 'cop') {
      const M = u.map, x = h.uv.x * M.w, y = (1 - h.uv.y) * M.h, b = M.buttons.find(b => Math.hypot(b.x - x, b.y - y) < b.r + 10); if (!b) { this.highlight(u.id); this.ui.partCard(u.id); } else if (b.floor !== undefined) { if (!L.callCar(b.floor)) this.ui.flash('目前是安全情境，暫停接受叫車'); } else if (b.id === 'open') L.openDoor(); else if (b.id === 'close') L.closeDoor(); else { S.alarm(); this.ui.flash('警鈴已響，管理室用對講機回應：「請留在車內，我們馬上處理。」', 4500); } }
  }
  // ── 主迴圈 ──
  step(dt, t) {
    const L = this.lift, d = Math.min(dt, .05) * this.speed * (this.slow || 1), n = Math.max(1, Math.ceil(d / .017)); for (let i = 0; i < n; i++) L.step(d / n);
    if (L.mode === 'normal' && !L.moving && L.doorState === 'closed' && !L.hasCalls) { if (this.script.length) this.script.shift()(); else if (this.shuttle) L.callCar(L.nearest >= 3 ? 0 : 5); } if (this.toInspect && L.mode === 'normal' && !L.moving) { if (L.nearest === 5) { if (L.doorState === 'closed') { L.clearCalls(); L.callCar(4); } else L.closeDoor(); } else { this.toInspect = false; L.scenario('inspect'); } } if (this.moveFn && L.mode === 'normal' && Math.abs(L.v) > 1.6) { const f = this.moveFn; this.moveFn = null; f(); }
    this.people.update(d); this.physics.update(d); this.building.update(d); this.plaza.update(this.xr ? 0 : d, this.camera.position); this.elevator.update(d, t); this.displays.update(d); this.sound.update(L); this.ui.update(dt);
    const p = this.pw = lerp(this.pw ?? 1, L.power, Math.min(1, dt * 8)); uSelf.value = this.amb.self * lerp(.12, 1, p); glowColor.setScalar(this.amb.glow * lerp(.09, 1, p)); this.mrLight.intensity = 9 * lerp(.15, 1, p); this.stepCam(); this.updateHl(t);
    for (const q of this.people.list) q.g.visible = (!this.xr || q.state === 'ride' || q.d.f === 6) && !(['cabin', 'scale', 'access', 'cop'].includes(this.viewName) && Math.hypot(q.x - this.camera.position.x, q.y + 1.5 - this.camera.position.y, q.z - this.camera.position.z) < .5);
  }
  render() { if (this.sun.castShadow && this.frame.n % this.shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true; this.renderer.render(this.scene, this.camera); this.lab.render(this.scene, this.camera); }
  tick(now) {
    const dt = Math.min(.1, (now - (this.last || now)) / 1000); this.last = now; const f = this.frame; f.n++; f.t += dt; this.step(dt, now / 1000); this.render(); if (f.t > 3) { const fps = (f.n - (f.n0 || 0)) / f.t; f.n0 = f.n; f.t = 0; if (this.quality === 'auto' && fps < 32 && this.dpr > .8) { this.dpr = Math.max(.8, this.dpr * .82); this.shadowEvery = Math.min(6, this.shadowEvery + 1); this.fast = -4; this.resize(); } else if (this.quality === 'auto' && fps > 56 && this.dpr < this.dprMax && ++this.fast >= 2) { this.fast = 0; this.dpr = Math.min(this.dprMax, this.dpr / .82); this.resize(); } }
  }
}

const fail = e => { console.error(e); $('#loading').hidden = false; $('#loading').textContent = '3D 場景無法啟動。請更新瀏覽器，或確認已開啟硬體加速（WebGL 2）。'; };
try {
  await new Promise(r => setTimeout(r, 30)); const app = window.app = new App(); app.step(.016, 0); app.render(); $('#loading').hidden = true; $('#introBtns').hidden = false; if (!location.search.includes('still')) app.renderer.setAnimationLoop(t => app.tick(t)); app.physics.init().catch(e => console.warn('物理引擎未載入，貨箱互動停用', e));
} catch (e) { fail(e); }
new MutationObserver(() => window.app?.resize()).observe($('#intro'), { attributes: true });
new MutationObserver(() => window.app?.resize()).observe($('#card'), { attributeFilter: ['hidden'] });
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !/nosw/.test(location.search)) {
  const had = !!navigator.serviceWorker.controller, reg = () => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) $('#update').hidden = false; })).catch(() => {});
  document.readyState === 'complete' ? reg() : addEventListener('load', reg); $('#update').onclick = () => location.reload();
}
{ // 網址直達：#章-段
  const jump = () => { const m = /^#(\d+)(?:-(\d+))?$/.exec(location.hash); if (!m || !window.app) return; const c = +m[1] - 1, i = (+m[2] || 1) - 1; if (!TOUR[c]?.b[i]) return; $('#intro').classList.add('off'); app.tour.playing = false; app.tour.go(c, i, true); }; jump(); addEventListener('hashchange', () => { if (!app.tour.selfHash) jump(); app.tour.selfHash = false; });
}
