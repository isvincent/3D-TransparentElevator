// 電梯本體：依曳引式電梯的實際構成建立每一個零件，並依控制器狀態更新姿態
import * as THREE from '../vendor/three.min.js';
import { Batch, sign, material } from './batch.js';
import { COP, COP2 } from './displays.js';
import { FLOORS, FH, TOP_Y, MR_Y, PIT_Y, SPEC, lerp } from './config.js';

const PI = Math.PI;
const C = { drive: '#e8772e', cw: '#2f5f9e', safe: '#d33a2c', ctrl: '#2f8f74', steel: '#aeb8bc', dark: '#3b464a', rail: '#8d999e', rope: '#77827f', yellow: '#efb92f' };
const RAIL_TOP = MR_Y - .45, SY = MR_Y + .95, SZ = -.5, R = SPEC.r;   // 曳引輪中心
const DY = MR_Y + .12, DZ = -1.2, DR = .25;                            // 導向輪：繩由 z = -1.45 垂下
const ropeZ = 0, cwZ = DZ - DR, XS = [-.16, -.08, 0, .08, .16];

const ropeTexture = () => {
  const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#8b9693'; g.fillRect(0, 0, 32, 64); g.strokeStyle = '#3d4745'; g.lineWidth = 5;
  for (let i = -2; i < 5; i++) { g.beginPath(); g.moveTo(0, i * 21); g.lineTo(32, i * 21 + 26); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
};

export class Elevator {
  constructor(scene, lift, displays) {
    this.lift = lift; this.d = displays; this.parts = {}; this.pick = []; this.root = new THREE.Group(); scene.add(this.root); this.explodeK = 0; this.sparks = null;
    this.buildShaft(); this.buildMachineRoom(); this.buildRopes(); this.buildCar(); this.buildCounterweight(); this.buildLandings(); this.buildPit(); this.buildSparks();
  }
  /** 註冊為可點選、可查詢的部件 */
  part(id, obj, parent) { parent?.add(obj); this.parts[id] = obj; obj.traverse(m => { if (m.isMesh) { m.userData.pick = { type: 'part', id }; this.pick.push(m); } }); return obj; }

  buildShaft() {
    const b = new Batch(), H = MR_Y - .3 - PIT_Y, m = (MR_Y - .3 + PIT_Y) / 2;
    for (const x of [-1.52, 1.52]) for (const z of [-1.92, 1.08]) b.box(.12, H, .12, x, m, z, '#1f5560', 'gloss');
    for (let i = 0; i <= 13; i++) { const y = PIT_Y + 1.9 + i * FH / 2; if (y > MR_Y - .4) break; for (const x of [-1.52, 1.52]) b.box(.07, .07, 2.95, x, y, -.42, '#2d6b76', 'gloss'); b.box(3, .07, .07, 0, y, -1.92, '#2d6b76', 'gloss'); }
    b.build(this.root);
    const gl = new Batch(); for (const x of [-1.52, 1.52]) gl.box(.03, H, 2.9, x, m, -.42, '#bfe6ea', 'glass'); gl.box(3, H, .03, 0, m, -1.92, '#bfe6ea', 'glass'); gl.build(this.root, { shadow: false });
    // T 型導軌
    const r = new Batch(), h = RAIL_TOP - PIT_Y, y = (RAIL_TOP + PIT_Y) / 2;
    for (const s of [-1, 1]) {
      r.box(.016, h, .13, s * 1.34, y, 0, C.rail, 'metal').box(.08, h, .02, s * 1.295, y, 0, '#d5dcde', 'chrome');
      r.box(.05, h, .012, s * .74, y, cwZ, '#c6ced0', 'chrome').box(.012, h, .09, s * .77, y, cwZ, C.rail, 'metal');
      for (let k = PIT_Y + 1; k < RAIL_TOP; k += 2.1) { r.box(.16, .1, .2, s * 1.42, k, 0, C.dark, 'metal'); r.box(.7, .06, .06, s * 1.13, k, cwZ, C.dark, 'metal'); for (const dz of [-.05, .05]) r.cyl(.012, .012, .03, s * 1.325, k + .02, dz, '#eee', 'chrome', { axis: 'x', seg: 6 }); }
      for (let k = PIT_Y + 5; k < RAIL_TOP; k += 5) r.box(.03, .4, .15, s * 1.352, k, 0, '#7a868b', 'metal');
    }
    this.part('rails', r.build(this.root));
    // 極限開關與平層感應磁條
    const sw = new Batch(); for (const [k, c] of [[-4.75, C.safe], [-4.45, C.yellow], [TOP_Y + .3, C.yellow], [TOP_Y + .6, C.safe]]) sw.box(.12, .16, .1, -1.38, k + .4, .55, c, 'gloss', { r: .02 }).rod([-1.32, k + .4, .55], [-1.16, k + .5, .55], .012, '#ddd', 'chrome').cyl(.035, .035, .02, -1.16, k + .5, .55, '#222', 'gloss', { axis: 'z' });
    this.part('limit', sw.build(this.root));
    const lv = new Batch(); for (const f of FLOORS) lv.box(.02, .34, .1, 1.36, f.y + 2.55, .6, C.ctrl, 'gloss').box(.12, .02, .02, 1.43, f.y + 2.55, .6, C.dark, 'metal'); lv.box(.012, H - 1.4, .03, 1.3, m, .78, '#1b2224', 'gloss');
    this.part('leveling', lv.build(this.root));
    const li = new Batch(); for (const f of FLOORS) li.box(.05, .7, .09, -1.42, f.y + 3.4, -1.7, '#fff6dd', 'glow'); li.build(this.root);
  }

  buildMachineRoom() {
    const g = new Batch();
    // 機械梁
    for (const x of [-.52, .52]) g.box(.12, .22, 3.6, x, MR_Y + .16, -.5, '#56646a', 'metal').box(.2, .03, 3.6, x, MR_Y + .28, -.5, '#6b7a80', 'metal');
    // 電纜線路（不屬於任何可點選部件）
    g.tube([[.8, SY + .55, SZ - .1], [1.0, SY + .4, SZ - .8], [1.7, MR_Y + .3, SZ - 1.3], [2.4, MR_Y + .06, -1.9], [2.9, MR_Y + .06, -2.4]], .025, '#222', 'matte').tube([[1.2, SY, SZ], [1.5, SY - .3, SZ - .5], [2.2, MR_Y + .1, -1.6], [2.9, MR_Y + .05, -2.3]], .012, C.ctrl, 'matte').tube([[2.1, MR_Y + .6, -2.6], [2.1, MR_Y + .1, -2.4], [1.5, MR_Y + .06, -1.5], [.9, MR_Y + .3, -.9]], .03, C.drive, 'matte');
    g.build(this.root);
    // 永磁同步無齒輪曳引機
    const m = new Batch();
    m.box(1.15, .1, .9, .55, MR_Y + .34, SZ, C.dark, 'metal');
    m.cyl(.47, .47, .55, .72, SY, SZ, C.drive, 'gloss', { axis: 'x', seg: 36 });
    for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; m.box(.46, .05, .02, .72, SY + Math.cos(a) * .485, SZ + Math.sin(a) * .485, '#c55f1f', 'gloss', { rx: a }); }
    m.cyl(.3, .36, .1, 1.05, SY, SZ, '#c55f1f', 'gloss', { axis: 'x', seg: 30 }).box(.3, .5, .6, .72, MR_Y + .6, SZ, '#c55f1f', 'gloss');
    m.box(.2, .16, .22, .8, SY + .55, SZ, '#f4f4f0', 'gloss', { r: .02 });
    m.box(.12, .72, .34, -.36, MR_Y + .62, SZ, '#c55f1f', 'gloss').cyl(.12, .12, .14, -.36, SY, SZ, C.steel, 'metal', { axis: 'x' });
    this.part('motor', m.build(this.root));
    const enc = new Batch(); enc.cyl(.09, .09, .1, 1.15, SY, SZ, C.ctrl, 'gloss', { axis: 'x' }); this.part('encoder', enc.build(this.root));
    // 曳引輪（會轉）
    const s = new Batch(); s.cyl(R - .02, R - .02, .5, 0, 0, 0, '#c9d0d2', 'metal', { axis: 'x', seg: 48 });
    for (let i = 0; i <= 5; i++) s.tor(R - .018, .018, -.2 + i * .08, 0, 0, '#e9eef0', 'chrome', { axis: 'x' });
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; s.cyl(.09, .09, .52, 0, Math.cos(a) * .27, Math.sin(a) * .27, C.dark, 'matte', { axis: 'x' }); s.cyl(.02, .02, .56, 0, Math.cos(a + .5) * .15, Math.sin(a + .5) * .15, C.drive, 'gloss', { axis: 'x', seg: 6 }); }
    s.box(.54, .05, .12, 0, R - .1, 0, C.yellow, 'gloss');
    this.sheave = s.build(); this.sheave.position.set(0, SY, SZ); this.part('sheave', this.sheave, this.root);
    // 制動器：煞車盤 + 兩組獨立卡鉗
    const disc = new Batch(); disc.cyl(.43, .43, .03, 0, 0, 0, '#d4dadc', 'chrome', { axis: 'x', seg: 40 }); for (let i = 0; i < 12; i++) disc.cyl(.025, .025, .034, 0, Math.cos(i / 6 * PI) * .33, Math.sin(i / 6 * PI) * .33, '#4b575b', 'matte', { axis: 'x', seg: 8 });
    this.disc = disc.build(); this.disc.position.set(.37, SY, SZ); this.root.add(this.disc);
    const br = new THREE.Group(); this.pads = [];
    for (const z of [-1, 1]) for (const x of [-1, 1]) { const p = new Batch(); p.box(.05, .22, .2, 0, 0, 0, C.safe, 'gloss', { r: .015 }).box(.02, .18, .16, -x * .034, 0, 0, '#2b2b2b', 'matte'); const o = p.build(br); o.position.set(.37 + x * .062, SY + .05, SZ + z * .4); o.userData.x = x; this.pads.push(o); }
    const cb = new Batch(); for (const z of [-1, 1]) cb.box(.2, .06, .22, .37, SY + .19, SZ + z * .4, '#8f2219', 'gloss').cyl(.05, .05, .12, .37, SY + .27, SZ + z * .4, C.dark, 'metal'); br.add(cb.build()); this.part('brake', br, this.root);
    // 導向輪
    const df = new Batch(); df.cyl(DR - .015, DR - .015, .46, 0, 0, 0, '#9aa6aa', 'metal', { axis: 'x', seg: 32 }); for (let i = 0; i <= 5; i++) df.tor(DR - .012, .014, -.2 + i * .08, 0, 0, '#e4eaeb', 'chrome', { axis: 'x' }); df.box(.48, .04, .06, 0, DR - .06, 0, C.yellow, 'gloss'); df.cyl(.04, .04, 1.05, 0, 0, 0, C.dark, 'metal', { axis: 'x' });
    this.deflector = df.build(); this.deflector.position.set(0, DY, DZ); this.part('deflector', this.deflector, this.root);
    // 控制櫃、變頻器、緊急救援電源
    const cc = new Batch(); cc.box(.9, 2.0, .5, 3.1, MR_Y + 1.02, -2.5, '#d9dfdc', 'gloss', { r: .03 }).box(.86, .04, .52, 3.1, MR_Y + .3, -2.5, C.ctrl, 'gloss');
    for (const [i, c] of [C.safe, C.yellow, '#36c07a'].entries()) cc.cyl(.03, .03, .04, 2.85 + i * .12, MR_Y + 1.0, -2.24, c, 'lamp', { axis: 'z' }); cc.cyl(.05, .05, .06, 3.4, MR_Y + 1.0, -2.23, C.safe, 'gloss', { axis: 'z' }); for (let i = 0; i < 6; i++) cc.box(.6, .015, .01, 3.1, MR_Y + .45 + i * .05, -2.245, '#7c8a87', 'matte');
    const co = cc.build(); const hmi = this.d.plane(this.d.hmi, .72, .45); hmi.position.set(3.1, MR_Y + 1.5, -2.24); co.add(hmi); this.part('controller', co, this.root);
    const inv = new Batch(); inv.box(.6, 1.1, .35, 2.1, MR_Y + 1.15, -2.65, '#4a5b63', 'gloss', { r: .03 }); for (let i = 0; i < 10; i++) inv.box(.5, .02, .02, 2.1, MR_Y + .75 + i * .05, -2.465, '#2f3d43', 'matte'); inv.box(.24, .12, .02, 2.1, MR_Y + 1.5, -2.47, '#59e0a8', 'glow'); this.part('inverter', inv.build(this.root));
    const ard = new Batch(); ard.box(.7, .8, .4, 4.05, MR_Y + .42, -2.55, '#6a7a52', 'gloss', { r: .03 }).box(.3, .06, .01, 4.05, MR_Y + .68, -2.345, '#a8f06a', 'lamp'); for (let i = 0; i < 3; i++) ard.box(.2, .22, .3, 3.84 + i * .21, MR_Y + .95, -2.55, '#20292b', 'gloss', { r: .015 }).cyl(.02, .02, .03, 3.84 + i * .21, MR_Y + 1.07, -2.5, i % 2 ? '#333' : C.safe, 'gloss'); this.part('ard', ard.build(this.root));
    // 限速器
    const gb = new Batch(); gb.box(.05, .5, .3, 1.4, MR_Y + .3, .45, C.safe, 'gloss').box(.3, .05, .4, 1.3, MR_Y + .06, .45, C.dark, 'metal').box(.12, .1, .08, 1.36, MR_Y + .62, .2, C.yellow, 'gloss');
    const gov = gb.build(); this.govWheel = new THREE.Group(); const gw = new Batch(); gw.tor(.17, .022, 0, 0, 0, '#dfe5e6', 'chrome', { axis: 'x' }).cyl(.03, .03, .2, 0, 0, 0, C.dark, 'metal', { axis: 'x' }); for (let i = 0; i < 4; i++) gw.box(.02, .32, .025, 0, 0, 0, '#b6c0c2', 'metal', { rx: i * PI / 4 }); this.govWheel.add(gw.build()); this.govWheel.position.set(1.24, MR_Y + .38, .45);
    this.fly = [0, PI].map(a => { const h = new THREE.Group(), p = new Batch(); h.rotation.x = a; p.box(.03, .05, .15, 0, 0, .05, C.drive, 'gloss', { r: .01 }).cyl(.035, .035, .04, 0, 0, .12, C.drive, 'gloss', { axis: 'x' }); const w = p.build(); w.position.y = .07; h.add(w); h.userData.w = w; this.govWheel.add(h); return h; });
    gov.add(this.govWheel); const jaw = new Batch(); jaw.box(.08, .1, .06, 0, 0, 0, C.safe, 'gloss', { r: .01 }); this.jaw = jaw.build(gov); this.jaw.position.set(1.24, MR_Y + .1, .72); this.part('governor', gov, this.root);
  }

  buildRopes() {
    this.ropeMat = []; const mk = () => { const t = ropeTexture(), m = new THREE.MeshStandardMaterial({ map: t, roughness: .45, metalness: .6 }); this.ropeMat.push(m); return m; };
    const geo = new THREE.CylinderGeometry(.013, .013, 1, 7); geo.translate(0, -.5, 0);
    const line = (n, xs, z, mat, g = geo) => { const im = new THREE.InstancedMesh(g, mat, n); im.castShadow = false; im.frustumCulled = false; im.userData = { xs, z }; return im; };
    this.carRope = line(5, XS, ropeZ, mk()); this.cwRope = line(5, XS, cwZ, mk());
    // 曳引輪 → 導向輪的外公切線
    const c1 = [SZ, SY], c2 = [DZ, DY], dz = c2[0] - c1[0], dy = c2[1] - c1[1], L = Math.hypot(dz, dy), base = Math.atan2(dy, dz), off = Math.acos((R - DR) / L); const a1 = base - off;
    const arc = (c, r, from, to, n) => Array.from({ length: n }, (_, i) => { const a = lerp(from, to, i / (n - 1)); return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; });
    const end = a1 < 0 ? a1 + 2 * PI : a1; this.wrap = end; // 包角（弧度）
    const path = [...arc(c1, R + .008, 0, end, 26), ...arc(c2, DR + .008, end, PI, 10)];
    const top = new THREE.Group();
    for (const x of XS) { const crv = new THREE.CurvePath(); for (let i = 1; i < path.length; i++) crv.add(new THREE.LineCurve3(new THREE.Vector3(x, path[i - 1][1], path[i - 1][0]), new THREE.Vector3(x, path[i][1], path[i][0]))); top.add(new THREE.Mesh(new THREE.TubeGeometry(crv, 60, .013, 6), this.ropeMat[0])); }
    const g = new THREE.Group(); g.add(this.carRope, this.cwRope, top); this.part('ropes', g, this.root);
    this.govMat = mk(); this.gr = [.28, .62].map(z => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, MR_Y + .38 - (PIT_Y + .55), 6), this.govMat); m.position.set(1.24, (MR_Y + .38 + PIT_Y + .55) / 2, z); this.root.add(m); return m; });
    this.govMat.map.repeat.y = 160;
  }

  buildCar() {
    const car = this.carG = new THREE.Group(); this.root.add(car);
    // 車架
    const f = new Batch(); for (const s of [-1, 1]) f.box(.1, 3.15, .14, s * 1.1, 1.34, 0, '#5a686e', 'metal').rod([s * 1.08, .1, .1], [s * 1.08, .9, .62], .014, C.steel, 'metal').rod([s * 1.08, .1, -.1], [s * 1.08, .9, -.62], .014, C.steel, 'metal');
    f.box(2.3, .2, .08, 0, 2.94, .09, '#5a686e', 'metal').box(2.3, .2, .08, 0, 2.94, -.09, '#5a686e', 'metal').box(2.3, .16, .24, 0, -.26, 0, '#5a686e', 'metal'); for (const s of [-1, 1]) for (const y of [2.9, 2.98, -.24]) f.cyl(.018, .018, .32, s * 1.02, y, 0, '#eef', 'chrome', { axis: 'z', seg: 6 });
    this.part('frame', f.build(car));
    // 繩頭與荷重感測器
    const h = new Batch(); XS.forEach(x => { h.cyl(.02, .02, .34, x, 3.12, 0, C.steel, 'chrome').cyl(.032, .032, .05, x, 3.3, 0, C.dark, 'metal'); for (let i = 0; i < 5; i++) h.tor(.03, .007, x, 2.72 + i * .025, 0, C.yellow, 'gloss', { axis: 'y' }); }); h.box(.5, .035, .12, 0, 2.68, 0, C.ctrl, 'gloss').box(.09, .06, .05, .32, 2.68, 0, C.ctrl, 'gloss'); this.part('loadcell', h.build(car));
    // 車廂體（可拆解）
    this.shell = {}; const S = (k, fn, off) => { const b = new Batch(); fn(b); const o = b.build(); o.userData.off = off; this.shell[k] = o; car.add(o); return o; };
    S('floor', b => { b.box(1.96, .1, 1.62, 0, -.11, 0, C.dark, 'metal').box(1.9, .06, 1.56, 0, -.03, 0, '#b9ab93', 'tile'); b.box(1.2, .03, .06, 0, -.012, .81, '#dfe5e5', 'chrome'); }, [0, -1, 0]);
    const wall = s => b => { b.box(.02, 2.02, 1.42, s * .95, 1.2, -.03, '#c9ecee', 'glass'); for (const z of [-.76, .7]) b.box(.055, 2.4, .055, s * .955, 1.2, z, '#ff7a14', 'gloss'); b.box(.045, .16, 1.46, s * .955, .1, -.03, '#ff7a14', 'gloss').box(.045, .1, 1.46, s * .955, 2.34, -.03, '#ff7a14', 'gloss').cyl(.018, .018, 1.2, s * .89, .92, -.05, '#f4f6f6', 'chrome', { axis: 'z' }); for (const z of [-.55, .45]) b.cyl(.01, .01, .06, s * .92, .92, z, '#ddd', 'chrome', { axis: 'x' }); };
    S('left', wall(-1), [-1.6, 0, 0]); S('right', wall(1), [1.6, 0, 0]);
    S('back', b => { b.box(1.84, 2.02, .02, 0, 1.2, -.78, '#c9ecee', 'glass').box(1.9, .16, .045, 0, .1, -.78, '#ff7a14', 'gloss').box(1.9, .1, .045, 0, 2.34, -.78, '#ff7a14', 'gloss').cyl(.018, .018, 1.6, 0, .92, -.72, '#f4f6f6', 'chrome', { axis: 'x' }); }, [0, 0, -1.7]);
    S('front', b => { for (const s of [-1, 1]) b.box(.4, 2.38, .04, s * .76, 1.2, .74, '#d4dada', 'metal'); b.box(1.9, .28, .04, 0, 2.25, .74, '#d4dada', 'metal'); }, [0, 0, 1.4]);
    const roof = S('roof', b => { b.box(1.96, .06, 1.62, 0, 2.425, 0, '#ff7a14', 'gloss').box(1.5, .012, 1.1, 0, 2.385, -.04, '#ffffff', 'matte'); for (const x of [-.5, 0, .5]) b.box(.3, .014, 1, x, 2.376, -.04, '#fff3d6', 'glow'); b.box(.5, .02, .42, -.6, 2.455, -.45, '#9aa6a8', 'metal').box(.12, .03, .03, -.6, 2.475, -.3, C.yellow, 'gloss'); for (const s of [-1, 1]) b.box(.03, .03, 1.5, s * .93, 2.95, 0, C.yellow, 'gloss').box(.03, .5, .03, s * .93, 2.7, -.72, C.yellow, 'gloss').box(.03, .5, .03, s * .93, 2.7, .72, C.yellow, 'gloss'); b.box(1.86, .03, .03, 0, 2.95, -.74, C.yellow, 'gloss'); }, [0, 1.25, 0]);
    // 通風扇、緊急照明、檢修盒
    const fan = new Batch(); fan.cyl(.16, .16, .1, .6, 2.5, -.45, '#eceeea', 'gloss', { open: true }).box(.02, .1, .3, .6, 2.55, -.45, C.dark, 'metal'); const fg = fan.build(roof); this.fanBlade = new THREE.Group(); const fb = new Batch(); for (let i = 0; i < 5; i++) fb.box(.13, .008, .05, .07 * Math.cos(i * 1.2566), 0, .07 * Math.sin(i * 1.2566), '#41565c', 'gloss', { ry: -i * 1.2566, rx: .3 }); this.fanBlade.add(fb.build()); this.fanBlade.position.set(.6, 2.5, -.45); fg.add(this.fanBlade); this.part('fan', fg);
    this.emMat = new THREE.MeshBasicMaterial({ color: '#5a4320' }); const em = new THREE.Mesh(new THREE.BoxGeometry(.5, .02, .07), this.emMat); em.position.set(0, 2.36, .62); roof.add(em); this.part('emergency', em);
    const ins = new Batch(); ins.box(.24, .12, .18, -.3, 2.51, .3, C.yellow, 'gloss', { r: .015 }).cyl(.03, .03, .04, -.36, 2.59, .3, C.safe, 'gloss').cyl(.022, .022, .03, -.27, 2.585, .3, '#36c07a', 'gloss').cyl(.022, .022, .03, -.21, 2.585, .3, '#eee', 'gloss'); this.part('inspection', ins.build(roof));
    // 操作盤
    const cop = new THREE.Group(), face = this.d.plane(this.d.cop, .32, 1.12); face.rotation.y = PI; face.position.set(.76, 1.3, .71); cop.add(face); this.part('cop', cop, this.shell.front); face.userData.pick = { type: 'cop', map: COP, id: 'cop' };
    const low = new THREE.Group(), lf = this.d.plane(this.d.cop2, .66, .19), lb = new Batch(); lb.box(.02, .22, .7, .888, 1.09, -.12, '#8b9799', 'metal', { r: .008 }); low.add(lb.build()); lf.rotation.y = -PI / 2; lf.position.set(.875, 1.09, -.12); low.add(lf); this.part('lowcop', low, this.shell.right); lf.userData.pick = { type: 'cop', map: COP2, id: 'lowcop' };
    const mir = new Batch(); mir.box(.86, 1.16, .012, .3, 1.56, -.763, '#8b9799', 'metal').box(.82, 1.12, .012, .3, 1.56, -.757, '#f3fafc', 'chrome'); this.part('mirror', mir.build(), this.shell.back);
    const pm = new THREE.Group(), ps = sign('使用許可證', .3, .19, { bg: '#fdfcf4', fg: '#1f5a3f', size: .34, sub: '展示模型　限載 1000 kg' }); ps.rotation.y = PI; ps.position.set(-.76, 1.78, .715); pm.add(ps); this.part('permit', pm, this.shell.front); this.buildScale(car);
    const lcd = this.d.plane(this.d.hall, .36, .18); lcd.rotation.y = PI; lcd.position.set(0, 2.26, .715); this.shell.front.add(lcd);
    const notice = sign('緊急時請按警鈴', .32, .12, { bg: '#f7e7b0', fg: '#222', size: .42 }); notice.rotation.y = PI; notice.position.set(-.76, 1.5, .715); this.shell.front.add(notice);
    // 導靴（滾輪式）
    const gs = new THREE.Group(); this.rollers = []; for (const y of [2.75, -.12]) for (const s of [-1, 1]) { const p = new Batch(); p.box(.1, .14, .22, s * 1.15, y, 0, C.dark, 'metal'); gs.add(p.build()); for (const z of [-1, 1]) { const w = new Batch(); w.cyl(.05, .05, .035, 0, 0, 0, '#22282a', 'gloss', { axis: 'x' }).box(.037, .07, .012, 0, 0, 0, C.yellow, 'gloss'); const o = w.build(gs); o.position.set(s * 1.24, y, z * .062); this.rollers.push(o); } } this.part('shoes', gs, car);
    // 安全鉗
    const sg = new THREE.Group(); this.wedges = []; for (const s of [-1, 1]) { const p = new Batch(); p.box(.16, .24, .05, s * 1.24, -.42, .1, C.safe, 'gloss', { r: .012 }).box(.16, .24, .05, s * 1.24, -.42, -.1, C.safe, 'gloss', { r: .012 }).box(.05, .24, .25, s * 1.15, -.42, 0, '#8f2219', 'gloss'); sg.add(p.build()); for (const z of [-1, 1]) { const w = new Batch(); w.box(.09, .16, .03, 0, 0, 0, C.yellow, 'gloss'); const o = w.build(sg); o.position.set(s * 1.285, -.5, z * .055); o.userData.z = z; this.wedges.push(o); } } const lk = new Batch(); lk.cyl(.016, .016, 2.3, 0, -.42, .16, C.safe, 'gloss', { axis: 'x' }).box(.03, .04, .36, 1.24, -.42, .32, C.safe, 'gloss'); sg.add(lk.build()); this.part('safety', sg, car);
    // 門機
    const op = new THREE.Group(), ob = new Batch(); ob.box(1.95, .24, .05, 0, 2.6, .86, '#7c898d', 'metal').box(1.95, .025, .05, 0, 2.52, .9, '#e2e8e8', 'chrome').cyl(.075, .075, .16, .72, 2.72, .82, C.drive, 'gloss', { axis: 'z' }).box(.2, .13, .1, .4, 2.72, .84, C.ctrl, 'gloss'); op.add(ob.build());
    this.pulleys = [-.8, .8].map(x => { const p = new Batch(); p.cyl(.065, .065, .03, 0, 0, 0, '#dce2e3', 'chrome', { axis: 'z' }).box(.11, .016, .034, 0, 0, 0, C.dark, 'matte'); const o = p.build(op); o.position.set(x, 2.63, .925); return o; }); const bt = new Batch(); for (const s of [-1, 1]) bt.box(1.6, .008, .024, 0, 2.63 + s * .067, .925, '#1a1f20', 'matte'); op.add(bt.build()); this.part('dooroperator', op, car);
    // 車廂門
    this.carDoors = [-1, 1].map(s => { const b = new Batch(); b.box(.53, 1.9, .018, 0, 1.08, 0, '#d2eff0', 'glass').box(.57, .14, .035, 0, .07, 0, '#d7dede', 'metal').box(.57, .1, .035, 0, 2.06, 0, '#d7dede', 'metal'); for (const e of [-1, 1]) b.box(.035, 2.1, .035, e * .268, 1.05, 0, '#d7dede', 'metal'); b.box(.3, .32, .02, 0, 2.28, 0, '#9aa7ab', 'metal'); for (const e of [-.11, .11]) b.cyl(.035, .035, .03, e, 2.43, .03, '#2b3335', 'gloss', { axis: 'z' }); if (s > 0) b.box(.025, .34, .06, -.12, 2.3, .06, C.safe, 'gloss').box(.025, .34, .06, -.04, 2.3, .06, C.safe, 'gloss'); return b.build(); });
    const dg = new THREE.Group(); dg.position.z = .86; dg.add(...this.carDoors); this.part('cardoor', dg, car);
    // 光幕
    const lc = new Batch(); for (const s of [-1, 1]) lc.box(.02, 1.95, .03, s * .59, 1.03, .94, '#222a2c', 'gloss'); const lcg = lc.build(); this.beamMat = new THREE.LineBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: .5 }); const pts = []; for (let i = 0; i < 16; i++) pts.push(-.58, .15 + i * .118, .94, .58, .15 + i * .118, .94); this.beams = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), this.beamMat); lcg.add(this.beams); this.part('curtain', lcg, car);
    // 護腳板
    const ap = new Batch(); ap.box(1.2, .7, .015, 0, -.42, .84, '#d5dbdb', 'metal'); this.part('apron', ap.build(car));
    // 測試砝碼
    this.weights = []; for (let i = 0; i < 12; i++) { const b = new Batch(); b.box(.3, .16, .24, 0, .08, 0, C.yellow, 'gloss', { r: .02 }).tor(.05, .012, 0, .17, 0, C.dark, 'metal', { arc: PI }); const t = sign('100kg', .2, .09, { bg: '#efb92f', fg: '#222', size: .7 }); t.position.set(0, .08, .1215); const o = b.build(car); o.add(t); o.position.set(-.62 + (i % 4) * .4, Math.floor(i / 4) * .17, -.58); o.visible = false; this.weights.push(o); }
    this.carLight = new THREE.PointLight('#fff0d0', 5, 5, 1.6); this.carLight.position.set(0, 2.1, 0); car.add(this.carLight);
    // 隨行電纜
    const cm = material('matte'); const black = new THREE.MeshStandardMaterial({ color: '#23292b', roughness: .7 });
    const seg = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(.012, 1, .1), black); m.geometry.translate(0, -.5, 0); return m; };
    this.tc = { r: .28, fx: -1.44, cx: -.88, fy: 8, L: 0 }; this.tcA = seg(); this.tcB = seg(); this.tcA.position.set(this.tc.fx, this.tc.fy, -.45); this.tcB.position.set(this.tc.cx, 0, -.45); this.tcU = new THREE.Mesh(new THREE.TorusGeometry(.28, .02, 6, 20, PI), black); this.tcU.scale.z = 2.4; this.tcU.rotation.z = PI; const tg = new THREE.Group(); tg.add(this.tcA, this.tcB, this.tcU); const tb = new Batch(); tb.box(.1, .3, .2, this.tc.fx, this.tc.fy + .1, -.45, C.ctrl, 'gloss'); tg.add(tb.build()); this.part('cable', tg, this.root);
    this.tc.L = this.tc.fy + (-4.2 - .34) - 2 * (PIT_Y + .55) + PI * .28;
    // 補償鏈
    const chain = new THREE.MeshStandardMaterial({ color: '#6c777a', metalness: .7, roughness: .4 }); const cs = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1, 6), chain); m.geometry.translate(0, -.5, 0); return m; }; this.chA = cs(); this.chB = cs(); this.chU = new THREE.Mesh(new THREE.TorusGeometry(-cwZ / 2, .02, 6, 30, PI), chain); this.chU.rotation.set(0, PI / 2, PI); const chg = new THREE.Group(); this.chA.position.set(.48, 0, 0); this.chB.position.set(.48, 0, cwZ); this.chU.position.set(.48, PIT_Y + .85, cwZ / 2); chg.add(this.chA, this.chB, this.chU); this.part('chain', chg, this.root);
  }

  /** 體重計、砝碼、彈簧秤與受力箭頭，只在「體重計」視角出現 */
  buildScale(car) {
    const g = this.scaleG = new THREE.Group(); g.position.set(-.42, 0, -.4); const b = new Batch(); b.box(.42, .05, .36, 0, .03, 0, '#f4f4f0', 'gloss', { r: .02 }).box(.36, .008, .3, 0, .058, 0, C.dark, 'matte').cyl(.13, .13, .26, 0, .195, 0, C.yellow, 'gloss', { seg: 28 }).cyl(.05, .07, .05, 0, .35, 0, C.yellow, 'gloss').tor(.04, .012, 0, .39, 0, C.dark, 'metal').box(.04, .62, .04, -.36, .31, -.2, C.dark, 'metal'); g.add(b.build()); const w = sign('60 kg', .2, .09, { bg: '#efb92f', fg: '#222', size: .74 }); w.position.set(0, .19, .134); g.add(w); const d = this.d.plane(this.d.scale, .56, .36); d.position.set(-.1, .82, -.19); g.add(d);
    const pts = []; for (let i = 0; i <= 200; i++) { const a = i / 200 * PI * 2 * 14; pts.push(new THREE.Vector3(Math.cos(a) * .035, -i / 200, Math.sin(a) * .035)); } this.spr = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, .004, 5), new THREE.MeshStandardMaterial({ color: '#dfe5e6', metalness: .9, roughness: .3 })); this.spr.position.set(.36, 2.36, -.12); g.add(this.spr); const bb = new Batch(); bb.sph(.075, 0, -.09, 0, C.safe, 'gloss').cyl(.006, .006, .05, 0, 0, 0, C.dark, 'metal').box(.1, .008, .008, .06, 0, 0, C.dark, 'metal'); this.bob = bb.build(g); this.bob.position.set(.36, 1.6, -.12); const rb = new Batch(); rb.box(.03, .5, .01, .52, 1.6, -.14, '#fbfaf2', 'gloss'); for (let i = 0; i <= 10; i++) rb.box(i % 5 ? .014 : .028, .004, .012, .515, 1.4 + i * .04, -.138, i === 5 ? C.safe : '#222', 'matte'); g.add(rb.build());
    const arrow = (c, x) => { const o = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), s = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, 1, 10), m), h = new THREE.Mesh(new THREE.ConeGeometry(.042, .09, 14), m); s.geometry.translate(0, .5, 0); o.add(s, h); o.position.set(x, .22, .2); g.add(o); return { o, set(L) { s.scale.y = L; h.position.y = L + .04; } }; }; this.aN = arrow('#3fd08a', .06); this.aG = arrow('#ff5a44', -.06); this.aG.o.rotation.z = PI; this.aG.o.position.y = .42; this.part('scale', g, car); g.visible = false;
  }

  buildCounterweight() {
    const b = new Batch(); for (const s of [-1, 1]) b.box(.08, 2.5, .16, s * .62, 1.25, 0, '#27425f', 'metal'); b.box(1.32, .14, .2, 0, 2.5, 0, '#27425f', 'metal').box(1.32, .1, .2, 0, .05, 0, '#27425f', 'metal');
    for (let i = 0; i < 17; i++) b.box(1.14, .118, .22, 0, .17 + i * .123, 0, i % 2 ? '#2f5f9e' : '#3a6fb4', 'gloss'); XS.forEach(x => b.cyl(.018, .018, .3, x, 2.68, 0, C.steel, 'chrome')); for (const y of [.02, 2.52]) for (const s of [-1, 1]) b.box(.09, .1, .1, s * .7, y, 0, C.dark, 'metal');
    this.cw = b.build(); this.cw.position.z = cwZ; const t = sign('配重 1650 kg', .9, .22, { bg: '#f3efe4', fg: '#1d3b5c', size: .6 }); t.position.set(0, 1.4, -.115); t.rotation.y = PI; this.cw.add(t); const t2 = t.clone(); t2.rotation.y = 0; t2.position.z = .115; this.cw.add(t2); this.part('counterweight', this.cw, this.root);
  }

  buildLandings() {
    this.landing = FLOORS.map(f => {
      const g = new THREE.Group(); g.position.y = f.y; this.root.add(g); const b = new Batch();
      for (const s of [-1, 1]) b.box(.1, 2.3, .16, s * .64, 1.15, 1.13, '#e6ebea', 'metal'); b.box(1.38, .12, .16, 0, 2.24, 1.13, '#e6ebea', 'metal').box(1.2, .03, .12, 0, -.012, 1.04, '#dfe5e5', 'chrome').box(1.7, .04, .06, 0, 2.84, 1.05, '#808d91', 'metal').box(.86, .28, .02, .1, 2.62, 1.075, '#59666a', 'metal').box(1.7, .02, .05, 0, 2.5, 1.0, '#e2e8e8', 'chrome'); g.add(b.build());
      const gl = new Batch(); for (const s of [-1, 1]) gl.box(.8, 2.3, .02, s * 1.09, 1.15, 1.1, '#c5e8ea', 'glass'); gl.box(3, 1.1, .02, 0, 3.4, 1.1, '#c5e8ea', 'glass').box(1.7, .4, .02, 0, 2.63, 1.09, '#c5e8ea', 'glass'); g.add(gl.build());
      const doors = [-1, 1].map(s => { const p = new Batch(); p.box(.53, 1.9, .016, 0, 1.08, 0, '#c3e9e6', 'glass').box(.57, .13, .03, 0, .065, 0, '#c9d2d2', 'metal').box(.57, .1, .03, 0, 2.06, 0, '#c9d2d2', 'metal'); for (const e of [-1, 1]) p.box(.03, 2.1, .03, e * .27, 1.05, 0, '#c9d2d2', 'metal'); p.box(.26, .5, .02, 0, 2.33, -.02, '#97a4a7', 'metal'); for (const e of [-.09, .09]) p.cyl(.035, .035, .03, e, 2.54, -.04, '#2b3335', 'gloss', { axis: 'z' }); return p.build(g); }); doors.forEach(d => d.position.z = 1.02);
      const lock = new Batch(); lock.box(.2, .12, .07, .28, 2.72, .98, C.safe, 'gloss', { r: .01 }).box(.07, .07, .05, .08, 2.7, .97, C.yellow, 'gloss'); const lg = lock.build(); const hook = new Batch(); hook.box(.2, .035, .03, .09, 0, 0, '#f1f4f4', 'chrome').box(.03, .07, .03, 0, -.02, 0, '#f1f4f4', 'chrome'); const hk = hook.build(lg); hk.position.set(.06, 2.77, .95); g.add(lg);
      const ind = this.d.plane(this.d.hall, .46, .23); ind.position.set(0, 2.62, 1.09); g.add(ind);
      const fl = sign(f.label, .34, .34, { bg: f.color, size: .62 }); fl.position.set(-1.02, 1.75, 1.13); g.add(fl);
      // 方向燈與叫車按鈕
      const lampM = [1, -1].map(d => { const m = new THREE.MeshBasicMaterial({ color: '#3d4749' }), s = new THREE.Shape([new THREE.Vector2(0, .07), new THREE.Vector2(.07, -.05), new THREE.Vector2(-.07, -.05)]), o = new THREE.Mesh(new THREE.ShapeGeometry(s), m); o.position.set(.45, 2.62 + d * .08, 1.09); o.rotation.z = d > 0 ? 0 : PI; g.add(o); return m; });
      const plate = new Batch(); plate.box(.17, .38, .03, 1.02, 1.15, 1.13, '#e8ecec', 'metal', { r: .01 }); const hb = plate.build(); const btn = {};
      for (const d of [1, -1]) { if ((d > 0 && f.id === 5) || (d < 0 && f.id === 0)) continue; const m = new THREE.MeshBasicMaterial({ color: '#f7f9f8' }), c = new THREE.Mesh(new THREE.CylinderGeometry(.048, .048, .025, 24), m); c.rotation.x = PI / 2; c.position.set(1.02, 1.15 + d * .085, 1.15); const a = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, .026), new THREE.Vector2(.025, -.02), new THREE.Vector2(-.025, -.02)])), new THREE.MeshBasicMaterial({ color: '#222c2e' })); a.rotation.z = d > 0 ? 0 : PI; a.position.set(1.02, 1.15 + d * .085, 1.1655); hb.add(c, a); btn[d] = { m, c }; }
      g.add(hb);
      const reg = (id, o) => { o.traverse(m => { if (m.isMesh) { m.userData.pick ||= { type: 'part', id, floor: f.id }; this.pick.push(m); } }); if (f.id === 1) this.parts[id] = o; };
      for (const d of [1, -1]) if (btn[d]) btn[d].c.userData.pick = { type: 'hall', floor: f.id, dir: d };
      const dgrp = new THREE.Group(); g.add(dgrp); dgrp.add(...doors); reg('landingdoor', dgrp); reg('interlock', lg); reg('hallbutton', hb); reg('indicator', ind);
      return { doors, hook: hk, lampM, btn, open: 0 };
    });
  }

  buildPit() {
    const mkBuf = (x, z, h) => { const g = new THREE.Group(), b = new Batch(); b.box(.4, .05, .4, 0, .025, 0, C.dark, 'metal').cyl(.12, .14, h * .5, 0, h * .25, 0, C.yellow, 'gloss').cyl(.15, .15, .05, 0, h * .5, 0, C.dark, 'metal'); g.add(b.build()); const p = new Batch(); p.cyl(.075, .075, h * .5, 0, h * .25, 0, '#e6ecec', 'chrome').cyl(.16, .16, .06, 0, h * .5, 0, '#30393b', 'matte'); for (let i = 0; i < 9; i++) p.tor(.115, .012, 0, h * .03 + i * h * .052, 0, C.safe, 'gloss', { axis: 'y' }); const pl = p.build(g); pl.position.y = h * .5; g.position.set(x, PIT_Y, z); g.userData.pl = pl; return g; };
    this.bufCar = mkBuf(0, 0, 1.25); this.part('buffer', this.bufCar, this.root); this.bufCw = mkBuf(0, cwZ, 1.6); this.part('buffercw', this.bufCw, this.root);
    const t = new THREE.Group(); this.tension = new THREE.Group(); const w = new Batch(); w.tor(.17, .02, 0, 0, 0, '#dfe5e6', 'chrome', { axis: 'x' }).cyl(.03, .03, .1, 0, 0, 0, C.dark, 'metal', { axis: 'x' }); for (let i = 0; i < 3; i++) w.box(.02, .32, .025, 0, 0, 0, '#b6c0c2', 'metal', { rx: i * PI / 3 }); this.tension.add(w.build()); this.tension.position.set(1.24, PIT_Y + .55, .45); t.add(this.tension); const tb = new Batch(); tb.box(.18, .2, .22, 1.24, PIT_Y + .22, .45, C.dark, 'metal').box(.02, .3, .04, 1.33, PIT_Y + .42, .45, C.steel, 'metal'); t.add(tb.build()); this.part('tension', t, this.root);
    const l = new Batch(); for (const x of [-1.0, -.65]) l.box(.03, 2.6, .03, x, PIT_Y + 1.35, .95, C.yellow, 'gloss'); for (let i = 0; i < 8; i++) l.cyl(.013, .013, .35, -.825, PIT_Y + .25 + i * .3, .95, C.yellow, 'gloss', { axis: 'x' }); l.box(.14, .2, .06, -.35, PIT_Y + 1.3, 1.0, '#f0f0ea', 'gloss').cyl(.045, .045, .06, -.35, PIT_Y + 1.33, .95, C.safe, 'gloss', { axis: 'z' }); this.part('pitstop', l.build(this.root));
    const fl = new Batch(); fl.box(3.1, .3, 3.1, 0, PIT_Y - .15, -.42, '#a9adaa', 'concrete').box(.5, .02, .4, 1.0, PIT_Y + .01, -1.4, '#5b6668', 'metal'); fl.build(this.root);
  }

  buildSparks() {
    const n = 160, p = new Float32Array(n * 3).fill(-99); this.sp = { n, v: new Float32Array(n * 3), life: new Float32Array(n), i: 0 }; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffc45a', size: .05 })); this.sparks.frustumCulled = false; this.root.add(this.sparks);
  }
  spark(dt, on) {
    const s = this.sp, p = this.sparks.geometry.attributes.position; if (on) for (let k = 0; k < 6; k++) { const i = s.i = (s.i + 1) % s.n, side = k % 2 ? 1 : -1; p.setXYZ(i, side * 1.29, this.lift.y - .45, 0); s.v.set([-side * Math.random() * 1.4, 1 + Math.random() * 3, (Math.random() - .5) * 3], i * 3); s.life[i] = .7; }
    let any = false; for (let i = 0; i < s.n; i++) if (s.life[i] > 0) { any = true; s.life[i] -= dt; s.v[i * 3 + 1] -= 9 * dt; p.setXYZ(i, p.getX(i) + s.v[i * 3] * dt, p.getY(i) + s.v[i * 3 + 1] * dt, p.getZ(i) + s.v[i * 3 + 2] * dt); if (s.life[i] <= 0) p.setY(i, -99); } if (any || on) p.needsUpdate = true;
  }
  /** 緩衝器示範：k = 0…1 為壓縮量 */
  compress(k) { this.bufCar.userData.pl.position.y = 1.25 * .5 - k * .5; }

  update(dt, time) {
    const L = this.lift, y = L.y, cy = L.cwY, k = this.explodeK, dist = y / R;
    const sway = L.quake * Math.sin(time * 9) * .035; this.carG.position.set(sway * .3, y, 0); this.cw.position.set(sway * .4, cy, cwZ);
    this.sheave.rotation.x = -dist; this.disc.rotation.x = -dist; this.deflector.rotation.x = -y / DR; this.govWheel.rotation.x = -y / .17; this.tension.rotation.x = -y / .17;
    const m4 = this._m ||= new THREE.Matrix4();
    for (const [im, top, bot] of [[this.carRope, SY, y + 3.3], [this.cwRope, DY, cy + 2.8]]) { const len = top - bot, mid = L.quake; im.userData.xs.forEach((x, i) => im.setMatrixAt(i, m4.makeScale(1, len, 1).setPosition(x + mid * Math.sin(time * 14 + i) * .02, top, im.userData.z))); im.instanceMatrix.needsUpdate = true; im.material.map.repeat.y = len * 7; }
    this.ropeMat[0].map.offset.y = (y * 7) % 1; this.ropeMat[1].map.offset.y = (-y * 7) % 1; this.govMat.map.offset.y = (y * 5.8) % 1;
    // 煞車來令片間隙（誇大顯示）
    this._b = lerp(this._b ?? 1, L.brake, Math.min(1, dt * 14)); this.pads.forEach(p => p.position.x = .37 + p.userData.x * (.05 + (1 - this._b) * .035));
    const sp = Math.min(1.4, Math.abs(L.v) / SPEC.v); this.fly.forEach(h => { h.userData.w.position.y = .05 + sp * .075; h.userData.w.rotation.x = -sp * .5; }); this.jaw.position.z = lerp(.74, .655, L.governorTrip);
    this.wedges.forEach(w => { w.position.y = -.5 + L.wedge * .1; w.position.z = w.userData.z * (.055 - L.wedge * .025); }); this.rollers.forEach((r, i) => r.rotation.x = (i % 2 ? 1 : -1) * y / .05);
    this.spark(dt, L.mode === 'overspeed' && L.phase === 'grip' && L.wedge > .9 && L.v < -.05);
    // 門
    const px = d => .285 + d * .56; this.carDoors.forEach((o, i) => o.position.x = (i ? 1 : -1) * px(L.door)); this.pulleys.forEach(p => p.rotation.z = L.door * .56 / .065);
    const zone = Math.abs(y - FLOORS[L.nearest].y) < .15 ? L.nearest : -1;
    this.landing.forEach((l, i) => { const d = i === zone ? L.door : 0; l.doors.forEach((o, s) => o.position.x = (s ? 1 : -1) * px(d)); l.hook.rotation.z = i === zone && L.doorT > 0 ? -.5 : 0; const lit = i === zone && L.doorT > 0 && L.power; l.lampM[0].color.set(lit && L.arrow > 0 && i < 5 ? '#46e08f' : '#3d4749'); l.lampM[1].color.set(lit && L.arrow < 0 && i > 0 ? '#ff6a3a' : '#3d4749'); if (l.btn[1]) l.btn[1].m.color.set(L.up.has(i) ? '#ff8a1c' : '#f7f9f8'); if (l.btn[-1]) l.btn[-1].m.color.set(L.down.has(i) ? '#ff8a1c' : '#f7f9f8'); });
    const cut = L.obstructed || L.testObstruct > 0; this.beamMat.opacity = L.door > .05 ? (cut ? .95 : .45) : 0; this.beamMat.color.set(cut ? '#ff2a1a' : '#ff8a6a');
    // 電纜與補償鏈
    const T = this.tc, cb = y - .34, u = (T.fy + cb + PI * T.r - T.L) / 2; this.tcA.scale.y = T.fy - u; this.tcB.position.y = cb; this.tcB.scale.y = cb - u; this.tcU.position.set((T.fx + T.cx) / 2, u, -.45);
    const uy = PIT_Y + .85; this.chA.position.y = y - .3; this.chA.scale.y = Math.max(.01, y - .3 - uy); this.chB.position.y = cy; this.chB.scale.y = Math.max(.01, cy - uy);
    this.fanBlade.rotation.y += dt * 14 * (L.power ? 1 : 0); this.carLight.intensity = L.power ? 5 : 1.1; this.emMat.color.set(L.power ? '#5a4320' : '#ffd98a');
    const n = Math.round(L.ballast / 100); this.weights.forEach((w, i) => w.visible = i < n);
    if (this.scaleG.visible) { const q = L.a / SPEC.g, y0 = 1.6 - q * 1.6; this.bob.position.y = y0; this.spr.scale.y = 2.36 - y0; this.aN.set(.3 * (1 + q * 4)); this.aG.set(.3); }
    for (const o of Object.values(this.shell)) o.position.set(...o.userData.off.map(v => v * k)); const dgz = this.parts.cardoor; dgz.position.z = .86 + k * 2; this.parts.dooroperator.position.set(0, k * .4, k * 1.0); this.parts.curtain.position.z = k * 1.5;
  }
}
