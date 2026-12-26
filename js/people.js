// 可互動的人物：會走路、叫車、等候、進出車廂，也會回答問題
import * as THREE from '../vendor/three.min.js';
import { Batch } from './batch.js';
import { FLOORS, MR_Y, clamp } from './config.js';

const PI = Math.PI, SLOTS = [[-.1, -.45], [.3, -.05], [.62, -.5], [-.62, .1], [-.18, .1], [.68, .1], [-.4, .52], [.25, .5]];
const CAST = [
  { n: '小宇', role: '高二學生', c: '#3f79b5', p: '#2d3a4a', hair: '#1f1712', pack: '#efb92f', f: 2, h: 1.68, say: ['按一次就好！燈亮代表控制器已經記住我的呼叫，連按不會比較快。', '我要去創客教室做曳引輪模型，用 3D 列印。'] },
  { n: '雅婷', role: '高二學生', c: '#f2f2ee', p: '#33475b', hair: '#2a1a12', long: 1, pack: '#c4574f', f: 3, h: 1.6, say: ['你有沒有發現？電梯起動時身體變重，是因為向上的加速度讓地板多推了你一把。', '等門完全打開，先讓裡面的人出來，再進去。'] },
  { n: '林老師', role: '物理教師', c: '#4f8a63', p: '#3b3430', hair: '#33302e', glass: 1, f: 3, h: 1.74, say: ['配重約等於車廂重量加上額定載重的一半左右，馬達只要負責兩邊的差額。', '繩子兩端張力比要小於 e 的 μα 次方，曳引輪才不會打滑。'] },
  { n: '陳小姐', role: '圖書館員', c: '#8a6bab', p: '#4a3a55', hair: '#3a2015', long: 1, glass: 1, skirt: 1, f: 2, h: 1.62, say: ['二樓只差一層，爬樓梯也很快，把電梯留給需要的人。', '館藏車很重，超載時電梯會響鈴，而且不會關門。'] },
  { n: '王先生', role: '輪椅使用者', c: '#c9803a', p: '#33475b', hair: '#222', wheel: 1, f: 1, h: 1.7, kg: 95, say: ['低位操作盤、扶手和後方的鏡子，對輪椅使用者很重要。', '門的停留時間可以加長，讓我從容進出。'] },
  { n: '阿嬤', role: '訪客', c: '#c4574f', p: '#54433c', hair: '#c9c9c9', f: 1, h: 1.52, slow: 1, say: ['扶好扶手，站穩最要緊。', '門快關了就別衝，等下一班比較安全。'] },
  { n: '張經理', role: '上班族', c: '#2d3a4a', p: '#2d3a4a', hair: '#1c1612', tie: 1, f: 4, h: 1.76, say: ['上班尖峰時，電梯會先停在一樓等人，這叫尖峰派車模式。', '高樓層常用目的樓層預約，把同方向的人排在同一台。'] },
  { n: '小芸', role: '設計師', c: '#efb92f', p: '#4b6a88', hair: '#5a2f1a', long: 1, f: 4, h: 1.63, say: ['透明車廂要用膠合安全玻璃，破了碎片也會黏在膜上。'] },
  { n: '阿凱', role: '咖啡師', c: '#f4f1ea', p: '#2b2b2b', hair: '#111', apron: '#6b4526', f: 5, h: 1.75, say: ['咖啡豆一箱一箱用電梯送上來，都有算過載重。', '從這裡往下看，配重跟車廂總是反方向移動。'] },
  { n: '小安', role: '國小學生', c: '#e8772e', p: '#3f79b5', hair: '#20150f', pack: '#3f79b5', f: 1, h: 1.22, kg: 30, say: ['我知道！手不可以放在門縫，也不可以在電梯裡跳。', '門邊紅色的線是光幕，碰到它門就會打開！'] },
  { n: '李組長', role: '大樓保全', c: '#33475b', p: '#22303c', hair: '#222', cap: '#22303c', f: 1, h: 1.75, fixed: [6.4, -2.45, 0], say: ['受困時按警鈴，用對講機跟我聯絡，不要自己扒開車門。', '使用許可證貼在車廂裡，記得看有效期限。'] },
  { n: '吳技師', role: '電梯技術人員', c: '#e8772e', p: '#33475b', hair: '#222', cap: '#efb92f', vest: 1, f: 6, h: 1.74, fixed: [-2, -1.1, 1.75], say: ['每個月都要保養：量煞車來令片、檢查鋼索斷絲、測試限速器。', '進機坑前先按下停止開關，確認電梯不會動，才能下去。'] },
  { n: '小傑', role: '國中學生', c: '#4f8a63', p: '#54606b', hair: '#1a120d', pack: '#2d3a4a', f: 5, h: 1.6, say: ['下樓時一開始身體變輕，快停的時候又變重，就像坐雲霄飛車的慢動作。'] },
  { n: '佩如', role: '訪客', c: '#5fa8a0', p: '#c9b79a', hair: '#432718', long: 1, skirt: 1, f: 4, h: 1.61, say: ['我想看機房，那顆橘色的大馬達真的很安靜。'] },
  { n: '小美', role: '科學廣場解說員', c: '#e8772e', p: '#33475b', hair: '#2a1a12', long: 1, f: 1, h: 1.64, fixed: [15.6, 1.5, .9], say: ['先猜猜看：換成半圓槽，繩子會不會打滑？猜完再動手。', '派車塔的小人，顏色就是他們要去的樓層。'] },
  { n: '小昱', role: '高一學生', c: '#4f8a63', p: '#2d3a4a', hair: '#1a120d', glass: 1, pack: '#c4574f', f: 1, h: 1.7, fixed: [15.4, -1.3, 1.3], say: ['包角加大到一百八十度，抓力真的變強了。可是這樣車廂和配重就靠得太近。', 'e 的指數成長得很快，所以多包一點點，差別就很大。'] },
  { n: '奧的斯先生', role: '1854 年展演的扮演者', c: '#2b2b2b', p: '#3a3632', hair: '#4a3320', tie: 1, cap: '#1c1a18', f: 1, h: 1.76, otis: 1, fixed: [-21.15, -1.05, 0], say: ['各位請看，繩子剪斷了，我還好好站在這裡！', '拉力就是鑰匙。拉力不見，彈簧就把爪子推出去。'] },
  { n: '春子', role: '流籠操作員（扮演）', c: '#5b7c8d', p: '#2f4450', hair: '#17100c', cap: '#2f4450', skirt: 1, f: 1, h: 1.58, yo: .28, fixed: [-20.75, -7.55, 0], say: ['歡迎光臨，請問要到幾樓？關門時請小心手。', '手柄往一邊推是上樓，往另一邊是下樓，要停得準，全靠經驗。'] },
  { n: '阿哲', role: '國中學生', c: '#efb92f', p: '#3f79b5', hair: '#1f1712', pack: '#4f8a63', f: 1, h: 1.56, fixed: [-19.3, 1.5, 3.7], say: ['他真的敢站上去！換成是我，也要看過好幾次才敢。', '沒有安全裝置那一次，沙包摔得好大聲。'] },
];

const HOMES = { 0: [[-6.8, 2.6], [7.2, 2.7], [3.6, 2.8]], 1: [[-9, 2.3], [-6, 2.6], [4.6, 2.8], [8.4, 2.6], [-4.4, 3.6]], 2: [[-7.8, 1.6], [-4.6, 2.6], [6.8, .8], [8.8, 2.4]], 3: [[-9.6, 1.2], [5, 1.2], [8.6, 2.2], [-5.2, 2.6]], 4: [[-6.2, 1.2], [4.2, 2.4], [8.6, 2.0], [-9.6, 2.0]], 5: [[-8.4, 2.0], [5.8, 1.4], [9.4, 2.4], [-5, 2.9]] };
// 挑一個離其他人最遠的位置，避免重疊
const spot = (list, me, f) => HOMES[f].map(h => ({ h, d: Math.min(9, ...list.filter(p => p !== me && p.floor === f).map(p => { const e = p.path?.[p.path.length - 1] || p; return Math.hypot(e.x - h[0], e.z - h[1]); })) + Math.random() * .8 })).sort((a, b) => b.d - a.d)[0].h;
const QUEUE = [[-.85, 2.3], [.75, 2.4], [-1.7, 2.7], [1.6, 2.9], [-.1, 3.2], [2.4, 2.4], [-2.5, 2.3], [.9, 3.6]];

export class Person {
  constructor(d, scene, list = []) {
    this.d = d; this.kg = d.kg || 65; this.g = new THREE.Group(); scene.add(this.g); this.build(); this.phase = Math.random() * 9; this.walk = 0; this.path = []; this.state = 'home'; this.timer = 4 + Math.random() * 25; this.wave = 0; this.dest = null; this.floor = d.f; this.ry = 0;
    const h = d.fixed || spot(list, this, d.f); this.x = h[0]; this.z = h[1]; this.y = d.f === 6 ? MR_Y : FLOORS[d.f].y; this.ry = d.fixed ? d.fixed[2] : 0;
  }
  build() {
    const d = this.d, s = d.h / 1.72, body = this.body = new THREE.Group(), skin = d.skin || '#e8b48c'; body.scale.setScalar(s); this.g.add(body); const G = (x, y, z, fn, p = body, raw) => { const b = new Batch(); fn(b); if (!raw) b.g = { matte: Object.values(b.g).flat() }; const o = b.build(p); o.position.set(x, y, z); return o; };
    G(0, 0, 0, b => {
      b.box(.4, .52, .23, 0, 1.17, 0, d.c, 'matte', { r: .09 }).box(.34, .16, .21, 0, .9, 0, d.p, 'matte', { r: .06 }).cyl(.055, .06, .1, 0, 1.46, 0, skin, 'matte');
      b.sph(.135, 0, 1.61, 0, skin, 'matte', { sy: 1.12, sz: .98 }).sph(.146, 0, 1.655, -.022, d.hair, 'matte', { sy: .98 }); if (d.long) b.box(.25, .32, .1, 0, 1.53, -.1, d.hair, 'matte', { r: .045 });
      for (const e of [-1, 1]) b.sph(.017, e * .05, 1.615, .127, '#20201f', 'gloss', { seg: 8 }).sph(.026, e * .137, 1.6, 0, skin, 'matte', { seg: 8 }).sph(.02, e * .075, 1.572, .112, '#e08f78', 'matte', { seg: 8, sz: .4 }); b.box(.055, .01, .01, 0, 1.548, .127, '#a5493a', 'matte').sph(.016, 0, 1.588, .137, skin, 'matte', { seg: 8 });
      if (d.glass) for (const e of [-1, 1]) b.tor(.03, .005, e * .05, 1.615, .14, '#222', 'gloss'); if (d.pack) b.box(.3, .4, .15, 0, 1.18, -.19, d.pack, 'matte', { r: .05 }).box(.2, .16, .05, 0, 1.08, -.28, d.pack, 'gloss', { r: .02 }); if (d.tie) b.box(.05, .3, .012, 0, 1.24, .118, '#c4574f', 'gloss').box(.13, .1, .012, 0, 1.4, .112, '#fff', 'matte'); if (d.apron) b.box(.36, .62, .02, 0, 1.0, .122, d.apron, 'matte', { r: .01 }); if (d.vest) for (const y of [1.08, 1.22]) b.box(.41, .04, .24, 0, y, 0, '#f4f7a0', 'gloss', { r: .015 }); if (d.cap) b.sph(.163, 0, 1.685, -.02, d.cap, 'gloss', { sy: .85 }).box(.2, .02, .12, 0, 1.68, .16, d.cap, 'gloss', { r: .008 }); if (d.skirt) b.cyl(.17, .27, .4, 0, .78, 0, d.p, 'matte');
    });
    this.arms = [-1, 1].map(e => { const u = G(e * .245, 1.38, 0, b => b.box(.1, .3, .11, 0, -.13, 0, d.c, 'matte', { r: .045 })), l = G(0, -.27, 0, b => b.box(.08, .27, .085, 0, -.12, 0, skin, 'matte', { r: .035 }).sph(.045, 0, -.27, 0, skin, 'matte', { seg: 8 }), u); return { u, l }; });
    this.legs = [-1, 1].map(e => { const u = G(e * .095, .86, 0, b => b.box(.145, .44, .16, 0, -.19, 0, d.p, 'matte', { r: .05 })), l = G(0, -.4, 0, b => b.box(.12, .42, .13, 0, -.18, 0, d.skirt ? skin : d.p, 'matte', { r: .04 }).box(.115, .085, .25, 0, -.415, .045, '#2b2523', 'gloss', { r: .03 }), u); return { u, l }; });
    if (d.wheel) { this.wc = G(0, 0, 0, b => { b.box(.46, .05, .44, 0, .48, 0, '#2d3a4a', 'matte').box(.46, .5, .05, 0, .76, -.24, '#2d3a4a', 'matte').box(.4, .03, .16, 0, .14, .42, '#777', 'metal'); for (const e of [-1, 1]) b.box(.03, .03, .4, e * .25, .7, 0, '#333', 'gloss').cyl(.07, .07, .03, e * .2, .07, .32, '#222', 'gloss', { axis: 'x' }).rod([e * .22, .48, .2], [e * .2, .14, .4], .014, '#aaa', 'chrome').rod([e * .23, 1.0, -.26], [e * .23, 1.0, -.38], .014, '#333', 'gloss'); }, this.g, 1); this.wheels = [-1, 1].map(e => G(e * .29, .3, -.06, b => { b.tor(.29, .02, 0, 0, 0, '#222', 'gloss', { axis: 'x' }).tor(.24, .008, e * .03, 0, 0, '#ccc', 'chrome', { axis: 'x' }); for (let i = 0; i < 6; i++) b.box(.008, .56, .008, 0, 0, 0, '#ccc', 'chrome', { rx: i * PI / 6 }); }, this.g, 1)); body.position.y = -.36; }
    const hit = new THREE.Mesh(new THREE.CapsuleGeometry(.3, d.h * .62, 4, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = d.h * .5; hit.userData.pick = { type: 'person', p: this }; this.g.add(hit); this.hit = hit;
  }
  goto(pts) { this.path = pts.map(p => ({ x: p[0], z: p[1] })); }
  step(dt, t) {
    let sp = 0; if (this.path.length) { const p = this.path[0], dx = p.x - this.x, dz = p.z - this.z, L = Math.hypot(dx, dz), v = (this.d.slow ? .85 : this.d.h < 1.4 ? 1.1 : 1.3) * dt; if (L <= v) { this.x = p.x; this.z = p.z; this.path.shift(); } else { this.x += dx / L * v; this.z += dz / L * v; this.face(Math.atan2(dx, dz), dt); } sp = 1; }
    this.walk += (sp - this.walk) * Math.min(1, dt * 9); this.phase += dt * (this.d.slow ? 5.5 : 7.5) * (sp ? 1 : 0); const w = this.walk, a = Math.sin(this.phase) * .55 * w; if (this.wave > 0) this.wave -= dt;
    this.g.position.set(this.x, this.y, this.z); this.g.rotation.y = this.ry; if (this.d.wheel) { this.legs.forEach(l => { l.u.rotation.x = -1.45; l.l.rotation.x = 1.3; }); this.arms.forEach((m, i) => { m.u.rotation.x = -.35 + Math.sin(this.phase) * .35 * w; m.l.rotation.x = -.7; }); this.wheels.forEach(o => o.rotation.x = this.phase * .6); } else { this.legs[0].u.rotation.x = a; this.legs[1].u.rotation.x = -a; this.legs[0].l.rotation.x = Math.max(0, -Math.cos(this.phase)) * .8 * w; this.legs[1].l.rotation.x = Math.max(0, Math.cos(this.phase)) * .8 * w; this.arms[0].u.rotation.set(-a * .8, 0, -.06); this.arms[1].u.rotation.set(a * .8, 0, .06); this.arms.forEach(m => m.l.rotation.x = -.18 - .3 * w); this.body.position.y = Math.abs(Math.cos(this.phase)) * .025 * w + Math.sin(t * 1.6 + this.phase) * .004; }
    if (this.wave > 0 || this.press > 0) { const m = this.arms[1]; if (this.press > 0) { this.press -= dt; m.u.rotation.set(-1.35, 0, 0); m.l.rotation.x = -.15; } else { m.u.rotation.set(0, 0, 2.6); m.l.rotation.set(0, 0, Math.sin(t * 10) * .4); } } else this.arms[1].l.rotation.z = 0;
  }
  face(a, dt) { let d = a - this.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); this.ry += d * Math.min(1, dt * 8); }
}

export class People {
  constructor(scene, lift) { this.lift = lift; this.list = []; for (const d of CAST) this.list.push(new Person(d, scene, this.list)); this.pick = this.list.map(p => p.hit); this.traffic = true; this.t = 0; }
  freeQueue(f, me) { const used = new Set(this.list.filter(p => p !== me && p.floor === f && p.q !== undefined && ['toLift', 'wait'].includes(p.state)).map(p => p.q)); for (let i = 0; i < QUEUE.length; i++) if (!used.has(i)) return i; return 7; }
  /** 讓某人去搭電梯 */
  send(p, dest) { if (p.d.fixed || p.state !== 'home' || dest === p.floor) return false; p.dest = dest; p.state = 'toLift'; p.q = this.freeQueue(p.floor, p); const q = QUEUE[p.q]; p.goto([[p.x, Math.max(p.z, 2.6)], [q[0] + Math.sign(p.x) * 1.2, 2.9], q]); return true; }
  update(dt) {
    this.t += dt; const L = this.lift; let n = 0, kg = 0, crossing = 0, obstruct = false, boarding = false; const at = L.doorState !== 'closed' && !L.moving ? L.nearest : -1, open = at >= 0 && L.door > .92; const inside = this.list.filter(p => p.state === 'ride' || p.state === 'board' || p.state === 'exit' && p.z < .9); const leaving = this.list.some(p => p.state === 'exit' && p.z < 1.7);
    let load = L.crateKg + L.ballast + inside.reduce((s, p) => s + p.kg, 0);
    for (const p of this.list) {
      const fy = p.d.f === 6 ? MR_Y : FLOORS[p.floor]?.y + (p.d.yo ?? (p.d.fixed && Math.abs(p.x) > 14 ? .055 : 0)); p.timer -= dt;
      if (p.state === 'home') { if (this.traffic && !p.d.fixed && p.timer < 0) { let d; do d = Math.random() * 6 | 0; while (d === p.floor); this.send(p, d); } p.y = fy; if (!p.path.length && !p.d.fixed) p.face(p.home ?? 0, dt); }
      else if (p.state === 'toLift') { p.y = fy; if (!p.path.length) { p.state = 'wait'; p.timer = .6; p.press = .7; } }
      else if (p.state === 'wait') {
        p.y = fy; if (!p.path.length) p.face(PI, dt); const dir = Math.sign(p.dest - p.floor), set = dir > 0 ? L.up : L.down;
        if (L.mode !== 'normal') { p.timer = .5; if (L.mode === 'fire' || L.mode === 'quake') { p.state = 'exit'; p.dest = p.floor; p.goto([[p.x, 3.2], spot(this.list, p, p.floor)]); } }
        else if (open && at === p.floor) { if (!leaving && !this.list.some(q => q.state === 'board' && q.z > 1.5) && inside.length < 8 && load + p.kg <= 1000 && (L.arrow === 0 || L.arrow === dir || !L.hasCalls)) { const used = new Set(inside.map(q => q.slot)); let s = p.d.wheel ? 4 : 0; while (used.has(s)) s = (s + 1) % 8; p.slot = s; p.state = 'board'; inside.push(p); load += p.kg; p.goto([[clamp(p.x, -.25, .25), 1.75], [0, .7], SLOTS[s]]); } }
        else if (p.timer < 0 && !set.has(p.floor) && at !== p.floor) { L.callHall(p.floor, dir); p.press = .5; p.timer = 3; }
      }
      else if (p.state === 'board') { p.y = p.z < .9 ? L.y : fy; if (p.z > .75) crossing++; if (!p.path.length) { p.state = 'ride'; p.timer = .3; L.callCar(p.dest); p.press = .5; } }
      else if (p.state === 'ride') { p.y = L.y; p.face(0, dt); const evac = open && ['fire', 'quake', 'power'].includes(L.mode); if (open && (at === p.dest || evac)) { p.floor = at; p.state = 'exit'; const e = spot(this.list, p, at), hx = e[0]; p.goto([[0, .7], [0, 1.6], [Math.sign(hx) * .8, 2.7], [hx, 2.9], [hx, e[1]]]); } else if (L.mode === 'normal' && !L.moving && L.doorState === 'closed' && !L.car.has(p.dest) && L.nearest !== p.dest) L.callCar(p.dest); }
      else if (p.state === 'exit') { p.y = p.z < .9 ? L.y : FLOORS[p.floor].y; if (p.z < 1.3) crossing++; if (!p.path.length) { p.state = 'home'; p.timer = 12 + Math.random() * 40; p.home = (Math.random() - .5) * 2; } }
      if (['ride', 'board'].includes(p.state) && p.z < .9 || p.state === 'exit' && p.z < .9) { n++; kg += p.kg; }
      if (p.d.otis) { const on = this.plaza?.ot.safe !== false; p.x = p.d.fixed[0] + (on ? 0 : 2.9); p.z = p.d.fixed[1] + (on ? 0 : 1.6); p.y = on ? this.plaza?.otisY ?? fy : .055; }
      if (p.d.vest) { const on = L.mode === 'inspect'; p.x = on ? .1 : p.d.fixed[0]; p.z = on ? .44 : p.d.fixed[1]; p.y = on ? L.y + 2.46 : MR_Y; p.ry = on ? .5 : p.d.fixed[2]; if (on && L.insp) p.press = .1; }
      p.step(dt, this.t);
    }
    L.people = n; L.peopleKg = kg; L.boarding = crossing;
  }
  /** 導覽切章時清空車廂 */
  clear() { for (const p of this.list) if (['board', 'ride', 'exit', 'wait', 'toLift'].includes(p.state)) { const f = p.state === 'ride' ? p.dest : p.floor; p.floor = f; const h = spot(this.list, p, f); p.x = h[0]; p.z = h[1]; p.path = []; p.state = 'home'; p.timer = 10 + Math.random() * 25; } }
}
