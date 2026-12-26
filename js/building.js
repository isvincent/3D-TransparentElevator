// 建築剖面、各樓層陳設與街景。front（+z）側開放，像建築模型一樣可直接看進室內
import * as THREE from '../vendor/three.min.js';
import { Batch, sign, bakeStatic } from './batch.js';
import { FLOORS, FH, MR_Y, PIT_Y } from './config.js';

const PI = Math.PI, W = 13, ZB = -6, ZF = 5;
const pickBox = (w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); return m; };

export class Building {
  constructor(scene, displays) {
    this.d = displays; this.root = new THREE.Group(); scene.add(this.root); this.pick = []; this.anim = []; this.shells = []; this.rooms = [];
    this.structure(); this.b1(); this.lobby(); this.library(); this.maker(); this.office(); this.cafe(); this.machineRoom(); this.roof(); this.city(); bakeStatic(this.root, dt => this.update(dt));
  }
  /** 可點擊互動的物件：fn 為點擊時的動作 */
  act(obj, title, text, fn) { obj.traverse(m => { if (m.isMesh) { m.userData.pick = { type: 'act', title, text, fn }; this.pick.push(m); } }); return obj; }
  group(x, y, z, fn, parent = this.root) { const b = new Batch(); fn(b); const g = b.build(parent); g.position.set(x, y, z); return g; }
  move(fn) { this.anim.push(fn); }

  structure() {
    const kinds = ['concrete', 'tile', 'carpet', 'concrete', 'carpet', 'wood'], cols = ['#9ba3a3', '#e9dfcc', '#c9b79a', '#cfd8dc', '#8794a6', '#c99a63'];
    const walls = ['#c2c8c6', '#f3ece0', '#e7ede2', '#e3ebf1', '#ece8f1', '#f6e9e2'];
    const b = new Batch();
    FLOORS.forEach((f, i) => { // 樓板（中央留昇降路與後方中庭）
      const y = f.y - .03, k = kinds[i], c = cols[i];
      for (const [x0, x1, z0, z1] of [[-W, -2.6, ZB, ZF], [2.6, W, ZB, ZF], [-2.6, 2.6, 1.16, ZF], [-2.6, -1.6, -2, 1.16], [1.6, 2.6, -2, 1.16]]) { b.box(x1 - x0, .06, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, c, k); b.box(x1 - x0, .24, z1 - z0, (x0 + x1) / 2, y - .15, (z0 + z1) / 2, '#f1efe8', 'matte'); }
      b.box(W * 2, .3, .05, 0, f.y - .15, ZF + .025, f.color, 'gloss');
      if (i) { b.box(5.2, .05, .05, 0, f.y + 1.05, -2.02, '#dfe6e6', 'metal'); }
      // 側牆與背牆
      for (const s of [-1, 1]) { b.box(.14, FH - .3, 2.6, s * (W - .07), f.y + (FH - .3) / 2, ZB + 1.3, walls[i], 'matte'); if (i === 0) b.box(.14, FH - .3, 8.4, s * (W - .07), f.y + (FH - .3) / 2, .8, walls[i], 'concrete'); }
      for (const [x0, x1] of [[-W, -11], [-3, -2.6], [2.6, 3], [11, W]]) b.box(x1 - x0, FH - .3, .14, (x0 + x1) / 2, f.y + (FH - .3) / 2, ZB, walls[i], 'matte');
      if (i === 0) b.box(W * 2, FH - .3, .14, 0, f.y + (FH - .3) / 2, ZB - .02, walls[i], 'concrete');
      else for (const s of [-1, 1]) { b.box(8, .7, .12, s * 7, f.y + .35, ZB, walls[i], 'matte'); for (let m = 0; m <= 5; m++) b.box(.07, FH - .3, .09, s * (3 + m * 1.6), f.y + 1.95, ZB, '#58696d', 'metal'); b.box(8, .07, .09, s * 7, f.y + 2.6, ZB, '#58696d', 'metal'); }
      // 天花燈
      for (const s of [-1, 1]) for (const x of [4.6, 7.6, 10.6]) for (const z of [-3, 1.6]) b.box(1.5, .04, .28, s * x, f.y + FH - .34, z, i === 5 || i === 2 ? '#ffe9bd' : '#fffaf0', 'glow').box(1.6, .05, .36, s * x, f.y + FH - .31, z, '#cdd4d4', 'metal');
      b.box(2, .04, .16, 0, f.y + FH - .34, 3, '#fff3d8', 'glow');
      // 柱
      for (const s of [-1, 1]) for (const z of [ZB + .4, 4.6]) { if (i === 0) for (let q = 0; q < 4; q++) b.box(.47, .22, .47, s * 9.1, f.y + .11 + q * .22, z, q % 2 ? '#202627' : '#f2c230', 'gloss'); b.box(.45, FH - .3, .45, s * 9.1, f.y + (FH - .3) / 2, z, '#e5e4dd', 'concrete'); }
    });
    for (const [x0, x1, z0, z1] of [[-W, -1.6, ZB, ZF], [1.6, W, ZB, ZF], [-1.6, 1.6, 1.16, ZF], [-1.6, 1.6, ZB, -2]]) b.box(x1 - x0, .3, z1 - z0, (x0 + x1) / 2, 20.85, (z0 + z1) / 2, '#e9e7df', 'concrete'); // 頂版（留鋼索孔）
    b.build(this.root);
    const gl = new Batch(); FLOORS.forEach((f, i) => { if (!i) return; for (const s of [-1, 1]) { gl.box(8, FH - .3, .03, s * 7, f.y + 1.95, ZB, '#bfe3ea', 'glass').box(.03, FH - .3, 8.3, s * (W - .07), f.y + 1.95, .85, '#bfe3ea', 'glass'); } gl.box(5.2, 1, .03, 0, f.y + .52, -2.02, '#cdeef0', 'glass'); }); gl.build(this.root, { shadow: false });
    FLOORS.forEach(f => { const s = sign(`${f.label === 'B1' ? 'B1' : f.label + 'F'}　${f.name}`, 3.0, .56, { bg: f.color, size: .56 }); s.position.set(-10.6, f.y + FH - .72, ZF - .15); this.root.add(s); const t = s.clone(); t.position.set(10.6, f.y + FH - .72, ZF - .15); this.root.add(t); });
    // 逃生標示、滅火器
    const e = new Batch(); FLOORS.forEach(f => { e.cyl(.07, .07, .42, 2.35, f.y + .24, -1.7, '#d33a2c', 'gloss').cyl(.03, .03, .1, 2.35, f.y + .5, -1.7, '#222', 'gloss').box(.5, .2, .04, -2.25, f.y + 2.6, 1.2, '#1f9a5d', 'glow'); }); e.build(this.root);
  }

  desk(b, x, y, z, ry, c = '#e8e2d4', screen = '#8fd0ff') { b.at(x, y, z, ry).box(1.5, .05, .75, 0, .74, 0, c, 'gloss', { r: .02 }); for (const s of [-1, 1]) b.box(.05, .72, .65, s * .68, .36, 0, '#5c686b', 'metal'); b.box(.62, .38, .03, 0, 1.08, -.14, '#20282a', 'gloss', { r: .01 }).box(.57, .33, .005, 0, 1.08, -.122, screen, 'glow', { glow: .8 }).box(.05, .16, .05, 0, .84, -.16, '#333', 'gloss').box(.44, .02, .15, 0, .775, .14, '#f4f4f4', 'gloss').box(.07, .025, .1, .33, .775, .14, '#333', 'gloss'); b.at(); }
  chair(b, x, y, z, ry, c = '#3f6f8a') { b.at(x, y, z, ry).box(.46, .06, .44, 0, .46, 0, c, 'carpet', { r: .02 }).box(.44, .46, .05, 0, .74, .21, c, 'carpet', { r: .02 }).cyl(.03, .03, .3, 0, .3, 0, '#333', 'metal'); for (let i = 0; i < 5; i++) b.box(.26, .03, .05, .13 * Math.cos(i * 1.257), .12, .13 * Math.sin(i * 1.257), '#333', 'metal', { ry: -i * 1.257 }); b.at(); }
  plant(b, x, y, z, s = 1, c = '#4a8a4c') { b.at(x, y, z).cyl(.2 * s, .15 * s, .34 * s, 0, .17 * s, 0, '#f0ebe0', 'gloss').cyl(.18 * s, .18 * s, .02, 0, .335 * s, 0, '#4b3a2a', 'matte'); for (let i = 0; i < 11; i++) { const a = i * 2.4, h = .55 + (i % 4) * .16; b.sph(.17 * s, Math.cos(a) * .16 * s, h * s, Math.sin(a) * .16 * s, i % 3 ? c : '#66a85c', 'matte', { sx: .45, sy: 1.35, sz: .8, ry: a, rz: .5 * Math.cos(a), seg: 8 }); } b.at(); }
  auto(b, c) { b.box(1.75, .5, 4.1, 0, .52, 0, c, 'gloss', { r: .16 }).box(1.5, .5, 2.1, 0, .97, -.1, c, 'gloss', { r: .18 }).box(1.53, .32, 1.7, 0, 1.0, -.1, '#1c2a30', 'gloss', { r: .06 }).box(1.36, .33, 2.13, 0, 1.0, -.1, '#1c2a30', 'gloss', { r: .06 }); for (const s of [-1, 1]) { b.box(.36, .12, .05, s * .6, .6, 2.03, '#fffbe6', 'lamp').box(.36, .12, .05, s * .6, .62, -2.03, '#d9281c', 'lamp'); for (const z of [1.25, -1.25]) b.cyl(.31, .31, .22, s * .8, .31, z, '#1d2122', 'matte', { axis: 'x' }).cyl(.18, .18, .225, s * .8, .31, z, '#c9d1d3', 'metal', { axis: 'x', seg: 10 }); } b.box(.6, .15, .02, 0, .45, 2.06, '#fff', 'gloss'); }

  b1() {
    const y = FLOORS[0].y, b = new Batch();
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(.09, .012, 4.6, s * (3.6 + i * 2.75), y + .008, -3.1, '#f7f7f2', 'matte');
    for (const s of [-1, 1]) for (const r of [-4.3, -3.6]) b.cyl(.07, .07, 9.6, s * 7.8, y + 3.55, r, r < -4 ? '#c64034' : '#5f8fa8', 'gloss', { axis: 'x' });
    b.box(.5, 1.4, .35, 12.5, y + .7, -4.6, '#eef2f2', 'gloss', { r: .04 }).box(.32, .22, .02, 12.24, y + 1.1, -4.6, '#6fe3b0', 'glow', { ry: PI / 2 }).tube([[12.2, y + .9, -4.4], [11.6, y + .3, -4.0], [11.2, y + .3, -3.4], [11, y + .7, -3.1]], .025, '#1d2a2c', 'gloss');
    for (const [x, c] of [[5, '#2f7fb8'], [10.5, '#f2f2ee'], [-10.5, '#c4574f']]) { b.at(x, y, -3.1); this.auto(b, c); } b.at();
    b.box(1.4, 1.1, .8, -12, y + .6, 1.8, '#3f79b5', 'gloss', { r: .05 }).cyl(.35, .35, 1, -11, y + .8, 1.8, '#3f79b5', 'gloss'); // 泵浦
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(1, .012, .16, s * (4.6 + i * 2.6), y + .008, 3, '#f7f7f2', 'matte');
    b.build(this.root);
    const car = this.group(-5, y, -3.1, b => this.auto(b, '#efb92f')); let k = 0, dir = 0, wait = 6; // 會出入的車
    this.act(car, '小黃車', '這輛車會倒車、出庫。點一下可以讓它馬上移動。', () => wait = 0);
    this.move(dt => { if (dir) { k = Math.min(1, Math.max(0, k + dir * dt / 4)); if (k === 0 || k === 1) { dir = 0; wait = 9; } } else if ((wait -= dt) < 0) dir = k > .5 ? -1 : 1; const e = k * k * (3 - 2 * k); car.position.z = -3.1 + e * 4.4; car.position.x = -5 - Math.max(0, e - .4) * 2.6; car.rotation.y = -Math.max(0, e - .4) * 1.1; });
  }

  lobby() {
    const y = 0, b = new Batch();
    // 服務台與保全
    b.box(3, 1.05, .7, 6.4, y + .52, -1.6, '#8a5a34', 'wood').box(3.2, .06, .9, 6.4, y + 1.08, -1.6, '#f4f1ea', 'gloss').box(3, .06, .02, 6.4, y + .3, -1.24, '#ffd9a0', 'glow');
    this.chair(b, 6.4, y, -2.6, 0, '#444f55');
    // 沙發區
    for (const [x, z, r] of [[-8, -3.6, 0], [-10.6, -1.8, PI / 2]]) b.at(x, y, z, r).box(2.2, .32, .85, 0, .3, 0, '#c9803a', 'carpet', { r: .08 }).box(2.2, .5, .22, 0, .62, -.36, '#c9803a', 'carpet', { r: .08 }).box(.2, .3, .85, -1.05, .55, 0, '#b36f2e', 'carpet', { r: .06 }).box(.2, .3, .85, 1.05, .55, 0, '#b36f2e', 'carpet', { r: .06 }); b.at();
    b.cyl(.55, .55, .05, -8, .42, -1.8, '#f4f1ea', 'gloss').cyl(.05, .2, .4, -8, .2, -1.8, '#4d585b', 'metal').box(.3, .02, .22, -8.1, .455, -1.8, '#c4574f', 'gloss');
    this.plant(b, -12.2, 0, -5, 1.7); this.plant(b, -3.4, 0, -5.2, 1.5); this.plant(b, 12.2, 0, -5, 1.7); this.plant(b, 3.2, 0, .6, 1.1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.box(.5, .34, .4, 9.6 + i * .54, .5 + j * .38, -5.6, i === 1 && j === 1 ? '#c9803a' : '#aab8ba', 'metal', { r: .015 });
    b.box(6, .9, .02, -7.2, 3.1, -5.9, '#12343b', 'gloss');
    b.build(this.root);
    const t = sign('透明電梯展示館', 5.4, .8, { bg: '#12343b', size: .6 }); t.position.set(-7.2, 3.1, -5.87); this.root.add(t);
    const kiosk = this.group(-3.1, 0, .2, b => b.box(.95, 1.95, .14, 0, 1.1, 0, '#e8ecec', 'metal', { r: .03 }).box(.7, .12, .5, 0, .06, 0, '#59676b', 'metal')); const kp = this.d.plane(this.d.lobby, .84, 1.24); kp.position.set(0, 1.35, .075); kiosk.add(kp);
    this.act(kiosk, '數位看板', '看板即時顯示電梯停在哪一層，資料和控制櫃同步。', () => 'indicator');
    const mon = this.group(6.0, 1.1, -1.75, b => b.box(.95, .56, .04, 0, .4, 0, '#1d2527', 'gloss', { r: .02 }).box(.06, .2, .06, 0, .1, 0, '#333', 'gloss')); mon.rotation.y = PI - .25; const mp = this.d.plane(this.d.monitor, .89, .5); mp.position.set(0, .4, .024); mon.add(mp);
    const wm = this.d.plane(this.d.monitor, 2.6, 1.46); wm.position.set(6.6, 2.55, -5.85); this.root.add(wm); const fr = this.group(6.6, 2.55, -5.9, b => b.box(2.74, 1.6, .06, 0, 0, 0, '#1d2527', 'gloss')); this.act(wm, '電梯監控螢幕', '管理室由這個畫面看到車廂、配重、門與乘客的即時狀態。', () => 'controller');
    // 旋轉門
    const rd = this.group(-12.2, 0, 1.6, b => { for (let i = 0; i < 4; i++) { const a = i * PI / 2; b.box(1.1, 2.3, .03, Math.cos(a) * .57, 1.2, -Math.sin(a) * .57, '#cbeef0', 'glass', { ry: a }).box(.05, 2.4, .05, Math.cos(a) * 1.12, 1.2, -Math.sin(a) * 1.12, '#58696d', 'metal'); } b.cyl(.05, .05, 2.5, 0, 1.25, 0, '#58696d', 'metal'); }); this.group(-12.2, 2.5, 1.6, b => b.cyl(1.22, 1.22, .14, 0, 0, 0, '#58696d', 'metal', { seg: 32 })); let v = .5; this.act(rd, '旋轉門', '推一把，讓它轉快一點。', () => { v = 4; }); this.move(dt => { v += (.5 - v) * dt * .6; rd.rotation.y += v * dt; });
    const mt = this.group(3.0, 1.6, -1.9, b => b.box(.6, .7, .1, 0, 0, 0, '#dfe5e4', 'gloss', { r: .03 })); const mp2 = this.d.plane(this.d.meter, .48, .48); mp2.position.set(0, .02, .055); mt.add(mp2); this.act(mt, '智慧電表', '累計電梯用電與「回生電力」。輕載上行或重載下行時，馬達會變成發電機。', () => 'inverter');
  }

  library() {
    const y = FLOORS[2].y, b = new Batch(), pal = ['#c4574f', '#3f79b5', '#efb92f', '#4f8a63', '#8a6bab', '#e8e2d4', '#2d4a55', '#d98c5f']; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const shelf = (x, z, ry, w = 2.6) => { b.at(x, y, z, ry).box(w, 2.1, .04, 0, 1.05, -.16, '#9b6b3f', 'wood'); for (const s of [-1, 1]) b.box(.04, 2.1, .34, s * w / 2, 1.05, 0, '#a87547', 'wood'); for (let l = 0; l < 5; l++) { b.box(w, .035, .34, 0, .08 + l * .42, 0, '#a87547', 'wood'); let p = -w / 2 + .06; while (p < w / 2 - .12) { const t = .03 + rnd() * .04, h = .22 + rnd() * .12; if (rnd() > .1) b.box(t, h, .2, p + t / 2, .1 + l * .42 + h / 2, .02, pal[rnd() * 8 | 0], 'matte'); p += t + .004; } } b.box(w + .04, .04, .36, 0, 2.12, 0, '#a87547', 'wood'); b.at(); };
    shelf(-11.4, -5.6, 0); shelf(-8.5, -5.6, 0); shelf(-5.4, -5.6, 0); shelf(-12.6, -2.4, PI / 2); shelf(11.4, -5.6, 0); shelf(8.5, -5.6, 0); shelf(5.4, -5.6, 0); shelf(12.6, -2.4, -PI / 2);
    for (const x of [-9.5, -6, 9.4]) { b.at(x, y, -1.8).box(2.2, .06, 1.1, 0, .74, 0, '#b98552', 'wood', { r: .02 }); for (const s of [-1, 1]) b.box(.06, .72, .9, s * .95, .36, 0, '#6b4526', 'wood'); b.box(.32, .03, .22, -.5, .785, .15, pal[1], 'matte').box(.34, .015, .24, .4, .78, .1, '#fff', 'matte').cyl(.012, .012, .36, 0, .95, -.2, '#333', 'metal').cyl(.06, .13, .12, 0, 1.15, -.2, '#2f8f74', 'gloss').sph(.05, 0, 1.1, -.2, '#ffe6b0', 'glow'); b.at(); for (const s of [-1, 1]) for (const e of [-.5, .5]) this.chair(b, x + e, y, -1.8 + s * .85, s > 0 ? 0 : PI, '#4f8a63'); }
    b.box(1.8, 1, .6, 5.4, y + .5, -1.6, '#b98552', 'wood').box(1.9, .05, .7, 5.4, y + 1.02, -1.6, '#f3ece0', 'gloss').box(.4, .3, .03, 5.4, y + 1.24, -1.7, '#1d2527', 'gloss').box(1.3, .8, .02, 3.6, y + 2, -5.9, '#fff', 'matte'); this.plant(b, 3.3, y, .4, 1); b.build(this.root);
    const gl = this.group(-3.6, y, -.9, b => b.cyl(.04, .24, .7, 0, .35, 0, '#6b4526', 'wood').tor(.4, .015, 0, 1.12, 0, '#c9a24a', 'chrome')); const ball = this.group(0, 1.12, 0, b => { b.sph(.34, 0, 0, 0, '#3f86b8', 'gloss', { seg: 28 }); for (const [a, e, s] of [[.2, .4, .2], [.9, -.2, .17], [2.4, .5, .22], [2.1, .1, .14], [3.9, .3, .16], [4.3, -.4, .18], [5.4, -.5, .12], [1.5, .8, .15]]) b.sph(s, Math.cos(a) * Math.cos(e) * .23, Math.sin(e) * .23, Math.sin(a) * Math.cos(e) * .23, '#5da35c', 'matte', { seg: 10 }); }, gl); let gv = .3; this.act(gl, '地球儀', '點一下轉動地球儀。', () => { gv = 7; }); this.move(dt => { gv += (.3 - gv) * dt * .7; ball.rotation.y += gv * dt; });
  }

  maker() {
    const y = FLOORS[3].y, b = new Batch(); for (const x of [-11, -8.6, -6.2]) for (const z of [-4.2, -1.8]) { this.desk(b, x, y, z, PI, '#f2f4f5', '#8fe0c8'); this.chair(b, x, y, z - .8, 0 + PI, '#3f79b5'); }
    b.box(2.6, .9, 1, 6.2, y + .45, -2.6, '#dfe6ea', 'metal').box(2.8, .06, 1.2, 6.2, y + .93, -2.6, '#4a5b63', 'gloss').box(1.2, .8, .7, 10.6, y + .4, -4.8, '#4a5b63', 'gloss'); for (let i = 0; i < 6; i++) b.box(.28, .22, .3, 11.9, y + .5 + (i % 3) * .3, -2.6 + (i / 3 | 0) * .4, ['#c4574f', '#efb92f', '#3f79b5'][i % 3], 'gloss', { r: .02 }); b.box(.4, 1.3, 1, 12.0, y + .3, -2.4, '#d7dedf', 'metal'); this.plant(b, 12.3, y, -.4, .9); b.build(this.root);
    const pj = this.d.plane(this.d.board, 4.2, 1.97); pj.position.set(6.6, y + 2.3, -5.86); this.root.add(pj); this.act(pj, '教室投影幕', '螢幕上是曳引條件公式與即時速度曲線。繩兩端張力比不能超過 e 的 μα 次方。', () => 'sheave');
    // 六軸機械手臂
    const arm = new THREE.Group(); arm.position.set(6.2, y + .96, -2.6); this.root.add(arm); const base = this.group(0, 0, 0, b => b.cyl(.2, .26, .16, 0, .08, 0, '#39484d', 'metal'), arm), j1 = this.group(0, .16, 0, b => b.cyl(.16, .18, .22, 0, .11, 0, '#e8772e', 'gloss').box(.12, .2, .2, 0, .28, 0, '#e8772e', 'gloss', { r: .03 }), arm), j2 = this.group(0, .32, 0, b => b.cyl(.09, .09, .22, 0, 0, 0, '#39484d', 'metal', { axis: 'x' }).box(.11, .62, .13, 0, .3, 0, '#e8772e', 'gloss', { r: .03 }), j1), j3 = this.group(0, .6, 0, b => b.cyl(.075, .075, .2, 0, 0, 0, '#39484d', 'metal', { axis: 'x' }).box(.09, .5, .1, 0, .25, 0, '#f2a06a', 'gloss', { r: .03 }), j2), j4 = this.group(0, .5, 0, b => b.cyl(.05, .05, .14, 0, 0, 0, '#39484d', 'metal', { axis: 'x' }).box(.02, .14, .03, -.04, .1, 0, '#d8dedf', 'chrome').box(.02, .14, .03, .04, .1, 0, '#d8dedf', 'chrome'), j3); let run = 1, t = 0; this.act(arm, '機械手臂', '點擊可暫停或繼續。每個關節都像電梯一樣用 S 曲線加減速。', () => { run = run ? 0 : 1; }); this.move(dt => { t += dt * run; j1.rotation.y = Math.sin(t * .6) * 1.3; j2.rotation.x = .5 + Math.sin(t * 1.2) * .35; j3.rotation.x = 1.3 + Math.cos(t * 1.2) * .4; j4.rotation.x = .9; });
    // 3D 列印機
    const pr = this.group(10.6, y + .8, -4.8, b => { for (const x of [-.32, .32]) for (const z of [-.28, .28]) b.box(.035, .8, .035, x, .4, z, '#2b3538', 'metal'); b.box(.7, .05, .62, 0, .03, 0, '#2b3538', 'metal').box(.7, .05, .62, 0, .8, 0, '#2b3538', 'metal').cyl(.12, .14, .2, 0, .15, 0, '#efb92f', 'gloss', { seg: 6 }); }); const hd = this.group(0, .32, 0, b => b.box(.6, .025, .025, 0, 0, 0, '#ddd', 'chrome').box(.1, .1, .1, 0, 0, 0, '#c4574f', 'gloss'), pr); let q = 0; this.act(pr, '3D 列印機', '正在列印一個曳引輪模型。', () => 'sheave'); this.move(dt => { q += dt; hd.position.set(0, .3, Math.sin(q * 2.3) * .16); });
  }

  office() {
    const y = FLOORS[4].y, b = new Batch(); for (const x of [5.2, 8, 10.8]) for (const z of [-4.1, -1.7]) { this.desk(b, x, y, z, 0, '#efe9dd', '#a8c4ff'); this.chair(b, x, y, z + .75, 0, '#6d5a8c'); b.box(1.6, .5, .04, x, y + 1.0, z - .42, '#8a6bab', 'carpet'); }
    b.box(3.4, .07, 1.3, -8.6, y + .75, -2.7, '#7a5232', 'wood', { r: .03 }).box(.5, .7, .5, -9.6, y + .36, -2.7, '#4d585b', 'metal').box(.5, .7, .5, -7.6, y + .36, -2.7, '#4d585b', 'metal'); for (const s of [-1, 1]) for (const e of [-1.1, 0, 1.1]) this.chair(b, -8.6 + e, y, -2.7 + s * .95, s > 0 ? 0 : PI, '#444f55');
    b.box(2.6, 1.4, .06, -8.6, y + 2, -5.86, '#1d2527', 'gloss').box(2.46, 1.26, .01, -8.6, y + 2, -5.82, '#dfe9ff', 'glow', { glow: .7 }); for (let i = 0; i < 7; i++) b.box(.2, .2 + i * .1, .012, -9.5 + i * .3, y + 1.5 + (i * .05), -5.812, i === 6 ? '#e8772e' : '#3f79b5', 'glow'); b.box(.8, 1.0, .7, -4.2, y + .5, -4.8, '#e8ecec', 'gloss', { r: .04 }).box(.4, .06, .3, -4.2, y + 1.03, -4.7, '#8fe0c8', 'glow'); this.plant(b, -12.2, y, -5, 1.4); this.plant(b, 12.3, y, .2, 1.1); b.build(this.root);
    const rack = this.group(-12.3, y, -1.6, b => { b.box(.7, 2, 1, 0, 1, 0, '#232c2f', 'metal', { r: .02 }); for (let i = 0; i < 9; i++) b.box(.02, .15, .86, .355, .25 + i * .2, 0, '#3a474b', 'gloss'); }); const leds = []; for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.015, .03, .03), new THREE.MeshBasicMaterial({ color: '#36e08a' })); m.position.set(.372, .25 + (i % 9) * .2, i < 9 ? .3 : .2); rack.add(m); leds.push(m); } let lt = 0; this.move(dt => { if ((lt += dt) > .18) { lt = 0; leds.forEach(l => l.material.color.set(Math.random() > .35 ? '#36e08a' : '#123a28')); } }); this.act(rack, '伺服器機櫃', '電梯的運轉紀錄可透過網路傳到這裡，做遠端監視與預知保養。', () => 'controller');
  }

  cafe() {
    const y = FLOORS[5].y, b = new Batch(); b.box(4, 1.05, .8, 7.6, y + .52, -2.2, '#6b4526', 'wood').box(4.2, .06, 1, 7.6, y + 1.08, -2.2, '#f4f1ea', 'gloss').box(4, 1, .5, 7.6, y + .5, -5.4, '#6b4526', 'wood'); for (let i = 0; i < 14; i++) b.cyl(.05, .05, .22, 6 + (i % 7) * .5, y + 1.75 + (i / 7 | 0) * .45, -5.6, ['#4f8a63', '#c9803a', '#c4574f'][i % 3], 'gloss'); for (const k of [1.62, 2.07]) b.box(3.8, .04, .3, 7.6, y + k, -5.6, '#a87547', 'wood');
    for (const [x, z] of [[-10.6, -3.8], [-7.4, -3.4], [-10.2, -.8], [-6.6, -.6]]) { b.at(x, y, z).cyl(.45, .45, .04, 0, .74, 0, '#f4f1ea', 'gloss').cyl(.04, .04, .7, 0, .37, 0, '#333', 'metal').cyl(.26, .28, .03, 0, .02, 0, '#333', 'metal').cyl(.045, .035, .09, .15, .81, 0, '#fff', 'gloss').cyl(.04, .04, .005, .15, .853, 0, '#4b2c17', 'matte'); b.at(); this.chair(b, x - .75, y, z, -PI / 2, '#c4574f'); this.chair(b, x + .75, y, z, PI / 2, '#c4574f'); } for (const x of [6.4, 7.6, 8.8]) b.cyl(.004, .004, .9, x, y + 3.4, -2.2, '#222', 'matte').cyl(.08, .2, .2, x, y + 2.9, -2.2, '#efb92f', 'gloss').sph(.07, x, y + 2.82, -2.2, '#ffe6b0', 'glow'); this.plant(b, -12.2, y, -5.2, 1.8); this.plant(b, 12.2, y, -5.2, 1.6); this.plant(b, 3.2, y, -5.2, 1.6); this.plant(b, -3.4, y, .4, 1.2); b.build(this.root);
    const cm = this.group(6.6, y + 1.11, -2.3, b => b.box(.6, .5, .45, 0, .3, 0, '#c4574f', 'gloss', { r: .05 }).box(.5, .12, .1, 0, .28, .24, '#dfe5e5', 'chrome').cyl(.045, .035, .09, -.1, .1, .26, '#fff', 'gloss').box(.62, .04, .5, 0, .03, .02, '#dfe5e5', 'chrome')); const st = []; for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false })); cm.add(s); s.userData.k = i / 7; st.push(s); } let sv = .25; this.act(cm, '咖啡機', '沖一杯！蒸氣會冒出來。', () => { sv = 1; }); this.move(dt => { sv = Math.max(.25, sv - dt * .12); st.forEach(s => { s.userData.k = (s.userData.k + dt * .35) % 1; const k = s.userData.k; s.position.set(-.1 + Math.sin(k * 9) * .04, .2 + k * .8, .28); s.scale.setScalar(.5 + k * 1.8); s.material.opacity = (1 - k) * .3 * sv; }); });
    this.fans = [-8.6, 9.6].map(x => { const h = this.group(x, y + 3.35, -.8, b => b.cyl(.02, .02, .5, 0, .28, 0, '#444', 'metal').cyl(.12, .12, .1, 0, 0, 0, '#6b4526', 'wood')), bl = this.group(0, 0, 0, b => { for (let i = 0; i < 4; i++) { const a = i * PI / 2; b.box(1, .02, .2, Math.cos(a) * .62, 0, -Math.sin(a) * .62, '#a87547', 'wood', { ry: a, rx: .15 }); } }, h); const o = { v: 3, goal: 3 }; this.act(h, '吊扇', '點擊切換風速：停、慢、快。', () => { o.goal = o.goal === 3 ? 9 : o.goal === 9 ? 0 : 3; }); this.move(dt => { o.v += (o.goal - o.v) * dt; bl.rotation.y += o.v * dt; }); return o; });
    const tel = this.group(-12, y, 3, b => { for (let i = 0; i < 3; i++) { const a = i * 2.09; b.rod([0, 1.2, 0], [Math.cos(a) * .45, 0, Math.sin(a) * .45], .02, '#6b4526', 'wood'); } }); const tu = this.group(0, 1.25, 0, b => b.cyl(.09, .07, .9, 0, 0, 0, '#f4f1ea', 'gloss', { axis: 'z' }).cyl(.1, .1, .08, 0, 0, .42, '#c9a24a', 'chrome', { axis: 'z' }), tel); let ta = -1.2, tg = -1.2; this.act(tel, '望遠鏡', '轉動望遠鏡看街景。', () => { tg = -1.2 - Math.random() * 1.6; }); this.move(dt => { ta += (tg - ta) * dt * 2; tu.rotation.set(-.12, ta, 0, 'YXZ'); });
  }

  machineRoom() {
    const y = MR_Y, b = new Batch(); // 機房：地板在昇降路上方留玻璃觀察區
    for (const [x0, x1, z0, z1] of [[-5, -1.6, -3.6, 2.6], [1.6, 5, -3.6, 2.6], [-1.6, 1.6, 1.16, 2.6], [-1.6, 1.6, -3.6, -2]]) b.box(x1 - x0, .3, z1 - z0, (x0 + x1) / 2, y - .15, (z0 + z1) / 2, '#b9bfbd', 'concrete');
    b.box(10, 3.3, .14, 0, y + 1.65, -3.6, '#e9ede9', 'matte').box(.14, 3.3, 2.6, -4.95, y + 1.65, -2.3, '#e9ede9', 'matte').box(.14, 3.3, 2.6, 4.95, y + 1.65, -2.3, '#e9ede9', 'matte').box(10.4, .16, 4.3, 0, y + 3.36, -1.75, '#d8dcd6', 'concrete'); for (const x of [-4.8, 4.8]) b.box(.16, 3.3, .16, x, y + 1.65, .3, '#58696d', 'metal'); b.box(10, .3, .06, 0, y - .15, 2.63, '#e8772e', 'gloss'); for (const x of [-2.6, 2.6]) b.box(1.5, .04, .24, x, y + 3.24, -1.4, '#fffaf0', 'glow'); b.box(.9, .02, .02, 0, y + 1.05, 2.5, '#efb92f', 'gloss'); for (const h of [.55, 1.05]) b.box(9.8, .035, .035, 0, y + h, 2.5, '#efb92f', 'gloss'); for (let i = 0; i <= 7; i++) b.box(.035, 1.05, .035, -4.9 + i * 1.4, y + .52, 2.5, '#efb92f', 'gloss'); b.box(1, .32, .25, -3.4, y + 2.7, -3.4, '#fbfbf8', 'gloss', { r: .04 }); b.cyl(.09, .09, .5, -4.6, y + .27, -3.2, '#d33a2c', 'gloss').box(1, 2.1, .06, -2.2, y + 1.05, -3.5, '#7e939a', 'metal').box(1.3, .8, .5, -4.0, y + .4, -2.9, '#c4574f', 'gloss', { r: .03 }); b.build(this.root);
    const g = new Batch(); g.box(3.2, .03, 3.1, 0, y + .0, -.42, '#cfeef0', 'glass'); g.build(this.root, { shadow: false }); const s = sign('昇降機機房', 2.4, .5, { bg: '#e8772e', size: .58 }); s.position.set(-3.5, y + 2.0, -3.5); this.root.add(s); s.position.x = -.4; s.position.y = y + 2.75;
  }

  roof() {
    const y = 21, b = new Batch(); for (const s of [-1, 1]) { b.box(.15, .9, 11, s * 12.92, y + .45, -.5, '#e9e7df', 'matte'); b.box(8, .9, .15, s * 9, y + .45, -5.92, '#e9e7df', 'matte'); } for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) b.box(1.05, .05, 1.7, -11.6 + i * 1.12, y + .75, -3.6 + j * 2.6, '#1d3f73', 'gloss', { rx: .35 }).box(.05, .7, .05, -11.6 + i * 1.12, y + .35, -4.1 + j * 2.6, '#aab', 'metal'); b.cyl(.9, .9, 1.5, 11, y + 1.5, -3.6, '#d5dcde', 'chrome', { seg: 28 }); b.cyl(.4, .9, .25, 11, y + 2.37, -3.6, '#c0c8ca', 'chrome', { seg: 28 }); for (const a of [0, 1, 2, 3]) b.box(.08, .8, .08, 11 + (a % 2 ? .6 : -.6), y + .4, -3.6 + (a > 1 ? .6 : -.6), '#58696d', 'metal'); for (const x of [6.4, 8.2]) b.box(1.4, .9, 1.2, x, y + .5, -4.2, '#e4e8e6', 'gloss', { r: .04 }); b.cyl(.02, .05, 4, -4.2, MR_Y + 5.3, -3, '#c9d1d3', 'metal'); b.box(7, .06, 2.4, 8.6, y + .04, 2.6, '#79a565', 'grass'); for (let i = 0; i < 9; i++) b.sph(.28 + (i % 3) * .07, 5.8 + i * .7, y + .25, 2.2 + (i % 2) * .8, i % 3 ? '#5b9a55' : '#d98ca0', 'matte', { seg: 8 }); const g = new Batch(true); Object.assign(g.g, b.g); g.build(this.root);
    for (const x of [6.4, 8.2]) { const f = this.group(x, y + .97, -4.2, b => { for (let i = 0; i < 4; i++) b.box(.46, .015, .13, Math.cos(i * PI / 2) * .26, 0, -Math.sin(i * PI / 2) * .26, '#3a474b', 'gloss', { ry: i * PI / 2, rx: .3 }); }); this.move(dt => f.rotation.y += dt * 9); } const wt = this.group(3.6, MR_Y + 3.4, -2.6, b => b.cyl(.04, .06, 1.8, 0, .9, 0, '#f2f4f3', 'gloss')), r = this.group(0, 1.8, .12, b => { b.sph(.08, 0, 0, 0, '#f2f4f3', 'gloss'); for (let i = 0; i < 3; i++) { const a = i * 2.094; b.box(.1, .9, .02, -Math.sin(a) * .48, Math.cos(a) * .48, 0, '#fff', 'gloss', { rz: a }); } }, wt); this.act(wt, '小型風力機', '和屋頂太陽能板一起，補充公共用電。', () => {}); this.move(dt => r.rotation.z -= dt * 3); const beacon = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff3a2a' })); beacon.position.set(-4.2, MR_Y + 7.35, -3); this.root.add(beacon); let bt = 0; this.move(dt => { bt += dt; beacon.material.color.set(bt % 1.6 < .8 ? '#ff3a2a' : '#4a120d'); });
  }

  city() {
    const b = new Batch(true), G = '#8fb573';
    // 地塊與土層（正面切開，露出機坑）
    const slab = (x0, x1, z0, z1) => { const w = x1 - x0, d = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2; b.box(w, .5, d, x, -.31, z, '#7c6246', 'soil'); b.box(w, 2.2, d, x, -1.66, z, '#a5825b', 'soil'); b.box(w, 2.4, d, x, -3.96, z, '#8d7258', 'soil'); b.box(w, 2.6, d, x, -6.46, z, '#7d7a74', 'soil'); };
    slab(-30, -13.1, -24, 5.05); slab(13.1, 30, -24, 5.05); slab(-13.1, 13.1, -24, -6.1);
    b.box(9.3, 3.2, 11, -8.45, -6.15, -.5, '#8d8a82', 'soil').box(9.3, 3.2, 11, 8.45, -6.15, -.5, '#8d8a82', 'soil').box(7.6, 1.2, 11, 0, -7.1, -.5, '#7d7a74', 'soil').box(7.6, 1.9, 3.9, 0, -5.5, -4.05, '#8d8a82', 'soil'); for (const s of [-1, 1]) b.box(2.2, 1.9, 4, s * 2.7, -5.5, -.3, '#a9adaa', 'concrete');
    b.box(60, .1, 6.3, 0, -.01, -9.5, '#cfcabf', 'tile').box(60, .08, 7, 0, .0, -16, '#50595c', 'concrete').box(60, .1, 4.6, 0, -.01, -21.7, '#cfcabf', 'tile'); b.box(16.9, .1, 18, -21.55, -.01, -3.7, G, 'grass').box(16.9, .1, 18, 21.55, -.01, -3.7, G, 'grass').box(3, .12, 17.5, -14.6, 0, -3.7, '#ddd6c8', 'tile').box(3, .12, 17.5, 14.6, 0, -3.7, '#ddd6c8', 'tile').box(14, .125, 2.2, -21, 0, 1.6, '#ddd6c8', 'tile').box(14, .125, 2.2, 21, 0, 1.6, '#ddd6c8', 'tile'); for (let i = -14; i < 15; i++) b.box(1.1, .02, .12, i * 2, .05, -16, '#f5f1e2', 'matte'); for (let i = 0; i < 9; i++) b.box(.45, .02, 5, -17.6 + i * .85, .055, -16, '#f5f5ef', 'matte');
    const tree = (x, z, s, c) => { b.cyl(.1 * s, .16 * s, 1.8 * s, x, .9 * s, z, '#77563a', 'matte', { seg: 8 }); for (let i = 0; i < 6; i++) { const a = i * 1.1 + x; b.sph((.75 + (i % 3) * .16) * s, x + Math.cos(a) * .55 * s, (2.1 + (i % 4) * .4) * s, z + Math.sin(a) * .55 * s, i % 2 ? c : '#5f9a56', 'matte', { seg: 9 }); } };
    for (const [x, z, s] of [[-29.2, 3.6, .9], [29.2, 3.6, .9], [-29.2, -.6, .8], [16.4, -11.6, 1], [27.6, -11.6, 1.1]]) tree(x, z, s, z > 3 ? '#e39ab0' : '#74ad5f'); for (let i = -4; i < 5; i++) tree(i * 6.4 + 1, -11.4, .95, '#74ad5f');
    for (let i = -4; i <= 4; i++) { const x = i * 7 - 1.5; b.cyl(.05, .07, 3.8, x, 1.9, -12.3, '#3c494d', 'metal').box(.08, .08, 1.1, x, 3.8, -12.8, '#3c494d', 'metal').box(.2, .07, .5, x, 3.74, -13.2, '#fff0c4', 'glow'); }
    for (const [x, z] of [[-26.6, 3.3], [-15, 3.6], [15, 3.6], [23, 3.4]]) b.box(1.8, .08, .5, x, .5, z, '#a87547', 'wood').box(1.8, .4, .06, x, .8, z + .25, '#a87547', 'wood').box(.08, .5, .5, x - .7, .25, z, '#444', 'metal').box(.08, .5, .5, x + .7, .25, z, '#444', 'metal');
    b.box(4.4, .12, 1.8, 8, 2.7, -11.6, '#2f8f74', 'gloss').box(.1, 2.7, .1, 6.1, 1.35, -10.9, '#58696d', 'metal').box(.1, 2.7, .1, 9.9, 1.35, -10.9, '#58696d', 'metal').box(3, .07, .5, 8, .5, -11.2, '#a87547', 'wood');
    // 街廓建築
    const pal = ['#d8c3a5', '#b9c7c9', '#cf9f86', '#e3dccb', '#9fb3b0', '#c9b0b0', '#dfd2b8']; let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const lit = new Batch(true); for (let i = 0; i < 9; i++) { const x = -26.5 + i * 6.6, w = 5.6 + rnd() * .8, h = 5 + rnd() * 11; b.box(w, h, 4, x, h / 2, -26, pal[i % 7], 'concrete').box(w + .2, .3, 4.2, x, h + .1, -26, '#8b8f8c', 'matte').box(w - .4, .5, .8, x, 2.7, -23.7, ['#c4574f', '#2f8f74', '#3f79b5', '#c9803a'][i % 4], 'gloss').box(w - .8, 2, .06, x, 1.2, -23.97, '#ffe2a8', 'glow', { glow: .75 }); b.box(1.1, .9, 1.1, x + 1, h + .7, -26, '#c6cccc', 'chrome'); for (let f = 1; f < h / 2.7 - .5; f++) for (let c = 0; c < 4; c++) { const on = rnd() > .45; (on ? lit : b).box(.8, 1.2, .06, x - w / 2 + .9 + c * (w - 1.8) / 3, f * 2.7 + 1.5, -23.97, on ? '#ffdf9c' : '#53717c', on ? 'glow' : 'gloss', { glow: .7 }); } } b.box(60, 1.6, 4.1, 0, -.85, -26, '#8d7258', 'soil'); lit.build(this.root, { shadow: false }); b.build(this.root);
    // 來往車輛
    ['#3f79b5', '#f2f2ee', '#c4574f', '#efb92f'].forEach((c, i) => { const g = this.group(0, .05, -16, b => this.auto(b, c)); const d = i % 2 ? 1 : -1, sp = 5 + i; let x = i * 15 - 25; g.rotation.y = d * PI / 2; g.position.z = -16 + (d > 0 ? 1.8 : -1.8); this.move(dt => { x += d * sp * dt; if (x > 29) x = -29; if (x < -29) x = 29; g.position.x = x; g.scale.setScalar(Math.min(1, (29.2 - Math.abs(x)) / 1.5)); }); });
    const bus = this.group(0, .05, -14.1, b => { b.box(8, 2.4, 2.2, 0, 1.6, 0, '#2f8f74', 'gloss', { r: .15 }).box(7.6, .9, 2.24, 0, 2.0, 0, '#1c2a30', 'gloss').box(8.04, .3, 2.22, 0, 1.0, 0, '#f4f1ea', 'gloss').box(.05, .3, 1.4, 4.01, 2.55, 0, '#ffb03a', 'lamp'); for (const x of [-2.6, 2.6]) for (const s of [-1, 1]) b.cyl(.45, .45, .25, x, .45, s * 1, '#1d2122', 'matte', { axis: 'z' }); }); let bx = -29, bw = 0; this.act(bus, '公車', '到站會停車。', () => {}); this.move(dt => { if (bw > 0) { bw -= dt; return; } const o = bx; bx += dt * 4.5; if (o < 8 && bx >= 8) bw = 5; if (bx > 27) bx = -27; bus.position.x = bx; bus.scale.setScalar(Math.max(.01, Math.min(1, (27.2 - Math.abs(bx)) / 2))); });
  }
  update(dt) { for (const f of this.anim) f(dt); }
}
