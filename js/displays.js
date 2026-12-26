// 場景中所有會動的顯示器（Canvas 貼圖）：樓層指示器、操作盤、控制櫃 HMI、數位看板等
import * as THREE from '../vendor/three.min.js';
import { FONT } from './batch.js';
import { FLOORS, SPEC } from './config.js';

export const COP = { w: 300, h: 1050, buttons: [] };
FLOORS.forEach(f => COP.buttons.push({ id: 'f' + f.id, floor: f.id, x: f.id % 2 ? 215 : 85, y: 700 - Math.floor(f.id / 2) * 135, r: 46, t: f.label }));
COP.buttons.push({ id: 'open', x: 85, y: 845, r: 42, t: '◀▶' }, { id: 'close', x: 215, y: 845, r: 42, t: '▶◀' }, { id: 'alarm', x: 150, y: 965, r: 42, t: '警鈴' });

// 低位操作盤（橫式）；BR 為點字：每個字元是六點的位元
export const COP2 = { w: 900, h: 260, buttons: [...FLOORS.map((f, i) => ({ floor: f.id, x: 92 + i * 132, y: 82, r: 40, t: f.label })), { id: 'open', x: 158, y: 200, r: 36, t: '◀▶' }, { id: 'close', x: 330, y: 200, r: 36, t: '▶◀' }, { id: 'alarm', x: 502, y: 200, r: 36, t: '警鈴' }] };
const NUM = 0b111100, DIG = [0b000001, 0b000011, 0b001001, 0b011001, 0b010001], BR = f => f === 0 ? [0b000011, NUM, DIG[0]] : [NUM, DIG[f - 1]];
function braille(g, x, y, cells, r = 2.6) { cells.forEach((c, k) => { for (let d = 0; d < 6; d++) { g.fillStyle = c >> d & 1 ? '#20292b' : 'rgba(0,0,0,.1)'; g.beginPath(); g.arc(x + k * r * 7 + (d / 3 | 0) * r * 2.8, y + (d % 3) * r * 2.8, r, 0, 7); g.fill(); } }); }

export class Displays {
  constructor(lift) {
    this.lift = lift; this.hist = []; this.acc = 0; this.n = 0;
    this.hall = this.make(256, 128); this.cop = this.make(COP.w, COP.h); this.hmi = this.make(640, 400);
    this.lobby = this.make(384, 560); this.meter = this.make(256, 256); this.monitor = this.make(512, 288); this.board = this.make(640, 300); this.cop2 = this.make(COP2.w, COP2.h); this.scale = this.make(512, 330);
    this.draw(true);
  }
  make(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return { c, g: c.getContext('2d'), w, h, tex, mat: new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) };
  }
  plane(d, w, h) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), d.mat); }
  arrow(g, x, y, s, dir, color) { g.fillStyle = color; g.beginPath(); g.moveTo(x, y - s * dir); g.lineTo(x + s, y + s * .7 * dir); g.lineTo(x - s, y + s * .7 * dir); g.fill(); }
  update(dt) {
    this.acc += dt; if (this.acc < .1) return; this.acc = 0; this.n++;
    const L = this.lift; this.hist.push({ v: L.v, a: L.a, y: L.y, kw: L.physics.kw }); if (this.hist.length > 160) this.hist.shift();
    this.draw(this.n % 4 === 0);
  }
  draw(slow) {
    const L = this.lift, P = L.physics, on = L.power > .5, lab = FLOORS[L.nearest].label;
    const status = { normal: L.overload ? '超載' : L.moving ? '運轉中' : L.door > .5 ? '開門' : '待命', overspeed: '超速保護', power: '停電救援', quake: '地震管制', fire: '火災管制' }[L.mode];
    { // 樓層指示器
      const { g, w, h, tex } = this.hall; g.fillStyle = '#080b0c'; g.fillRect(0, 0, w, h);
      if (on) {
        g.fillStyle = '#ff9a2e'; g.font = `800 96px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lab, 160, 70);
        if (L.arrow) { const o = L.moving ? (this.n % 6) * 3 - 8 : 0; this.arrow(g, 55, 64 - o * L.arrow, 30, L.arrow, '#ff9a2e'); }
        if (L.mode !== 'normal') { g.fillStyle = '#d8332a'; g.fillRect(0, 98, w, 30); g.fillStyle = '#fff'; g.font = `700 22px ${FONT}`; g.fillText(status, w / 2, 114); }
      }
      tex.needsUpdate = true;
    }
    { // 車廂操作盤
      const { g, w, h, tex } = this.cop; const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, '#b9c0c2'); s.addColorStop(.5, '#e6eaea'); s.addColorStop(1, '#aab2b4'); g.fillStyle = s; g.fillRect(0, 0, w, h);
      g.fillStyle = '#07090a'; g.fillRect(22, 24, w - 44, 200); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ff9a2e'; g.font = `800 120px ${FONT}`; g.fillText(lab, 185, 115); if (L.arrow) this.arrow(g, 75, 105, 34, L.arrow, '#ff9a2e');
      g.font = `600 26px ${FONT}`; g.fillStyle = L.overload || L.mode !== 'normal' ? '#ff5a4a' : '#8fd6c4'; g.fillText(on ? status : '緊急照明', w / 2, 200);
      g.fillStyle = '#30383a'; g.font = `600 25px ${FONT}`; g.fillText('限載 15 人  1000 kg', w / 2, 262);
      g.fillStyle = '#c4cbcc'; g.fillRect(30, 284, w - 60, 20); g.fillStyle = L.overload ? '#d8332a' : '#2f8f74'; g.fillRect(30, 284, (w - 60) * Math.min(1, L.load / SPEC.rated), 20);
      g.fillStyle = '#30383a'; g.font = `500 22px ${FONT}`; g.fillText(`目前 ${L.load} kg`, w / 2, 328);
      for (const b of COP.buttons) {
        const lit = b.floor !== undefined ? L.car.has(b.floor) || L.target === b.floor : b.id === 'open' ? L.doorState === 'opening' : b.id === 'close' ? L.doorState === 'closing' : false;
        g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fillStyle = lit ? '#ff8a1c' : '#f5f7f6'; g.fill(); g.lineWidth = 7; g.strokeStyle = b.id === 'alarm' ? '#e0b32a' : lit ? '#ffd29a' : '#7d8789'; g.stroke();
        g.fillStyle = lit ? '#fff' : '#1d2628'; g.font = `800 ${b.floor !== undefined ? 46 : 28}px ${FONT}`; g.fillText(b.t, b.x, b.y + 2); if (b.floor !== undefined) braille(g, b.x - b.r - 34 - (b.floor ? 0 : 4), b.y - 8, BR(b.floor), 1.9);
      }
      tex.needsUpdate = true;
    }
    { // 低位操作盤
      const { g, w, h, tex } = this.cop2; g.fillStyle = '#dfe4e4'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const b of COP2.buttons) { const lit = b.floor !== undefined ? L.car.has(b.floor) || L.target === b.floor : b.id === 'open' ? L.doorState === 'opening' : b.id === 'close' && L.doorState === 'closing'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fillStyle = lit ? '#ff8a1c' : '#12343b'; g.fill(); g.lineWidth = 6; g.strokeStyle = b.id === 'alarm' ? '#e0b32a' : '#8b9799'; g.stroke(); g.fillStyle = '#fff'; g.font = `800 ${b.floor !== undefined ? 42 : 25}px ${FONT}`; g.fillText(b.t, b.x, b.y + 2); if (b.floor !== undefined) braille(g, b.x - b.r - 40 + (b.floor ? 6 : 0), b.y - 8, BR(b.floor), 2.1); }
      g.fillStyle = '#07090a'; g.fillRect(590, 150, 290, 92); g.fillStyle = '#ff9a2e'; g.font = `800 40px ${FONT}`; g.fillText(`${lab} 樓${L.arrow > 0 ? ' 上行' : L.arrow < 0 ? ' 下行' : ''}`.replace('B1 樓', 'B1'), 735, 198); tex.needsUpdate = true;
    }
    if (this.scaleOn) { // 體重計
      const { g, w, h, tex } = this.scale, k = 1 + L.a / SPEC.g, v = 60 * k, up = L.a > .02, dn = L.a < -.02; g.fillStyle = '#071d22'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = up ? '#ffb03a' : dn ? '#5fd4ea' : '#fff'; g.font = `800 118px ${FONT}`; g.fillText(v.toFixed(1), w / 2 - 34, 92); g.font = `700 46px ${FONT}`; g.fillText('kg', w - 66, 112); g.fillStyle = '#cfe9ea'; g.font = `700 36px ${FONT}`; g.fillText(up ? '讀數變大：支撐力 ＞ 重力' : dn ? '讀數變小：支撐力 ＜ 重力' : '支撐力 ＝ 重力', w / 2, 196); g.font = `600 31px ${FONT}`; g.fillStyle = '#8fb9bd'; g.fillText(`加速度 ${L.a.toFixed(2)} m/s²`, w / 2, 246); g.fillText('箭頭差異放大 4 倍顯示', w / 2, 294); tex.needsUpdate = true;
    }
    if (!slow && this.n) return;
    { // 控制櫃 HMI
      const { g, w, h, tex } = this.hmi; g.fillStyle = '#071d22'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle';
      g.fillStyle = '#103840'; g.fillRect(0, 0, w, 48); g.fillStyle = '#dff'; g.font = `700 26px ${FONT}`; g.textAlign = 'left'; g.fillText('控制櫃 No.1', 16, 26); g.textAlign = 'right'; g.fillStyle = L.mode === 'normal' ? '#59e0a8' : '#ff6a55'; g.fillText(status, w - 16, 26);
      const cells = [['位置', L.y.toFixed(2) + ' m'], ['速度', L.v.toFixed(2) + ' m/s'], ['轉速', P.rpm.toFixed(1) + ' rpm'], ['力矩', (P.torque / 1000).toFixed(2) + ' kN·m'], ['功率', P.kw.toFixed(1) + ' kW'], ['載重', L.load + ' kg']];
      cells.forEach(([k, v], i) => { const x = 16 + (i % 3) * 206, y = 64 + (i / 3 | 0) * 72; g.fillStyle = '#0c2b32'; g.fillRect(x, y, 196, 62); g.textAlign = 'left'; g.fillStyle = '#7fb3b8'; g.font = `500 18px ${FONT}`; g.fillText(k, x + 10, y + 16); g.fillStyle = '#fff'; g.font = `700 25px ${FONT}`; g.fillText(v, x + 10, y + 43); });
      this.graph(g, 16, 222, w - 32, 160, [['v', 1.9, '#4fd1e8'], ['kw', 14, '#ffb03a']]); g.font = `500 17px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#4fd1e8'; g.fillText('速度', 26, 238); g.fillStyle = '#ffb03a'; g.fillText('功率', 76, 238);
      tex.needsUpdate = true;
    }
    { // 大廳數位看板
      const { g, w, h, tex } = this.lobby; g.fillStyle = '#f3efe4'; g.fillRect(0, 0, w, h); g.fillStyle = '#12343b'; g.fillRect(0, 0, w, 84); g.fillStyle = '#fff'; g.font = `800 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('樓層導覽', w / 2, 44);
      [...FLOORS].reverse().forEach((f, i) => { const y = 122 + i * 62, here = f.id === L.nearest; g.fillStyle = here ? '#ff8a1c' : f.color; g.fillRect(20, y - 24, 70, 48); g.fillStyle = '#fff'; g.font = `800 30px ${FONT}`; g.textAlign = 'center'; g.fillText(f.label, 55, y + 1); g.fillStyle = '#1d2f33'; g.textAlign = 'left'; g.font = `600 30px ${FONT}`; g.fillText(f.name, 108, y + 1); if (here) { g.textAlign = 'right'; g.font = `600 22px ${FONT}`; g.fillStyle = '#c55a00'; g.fillText('電梯在此', w - 18, y + 1); } });
      g.fillStyle = '#d9d2bf'; g.fillRect(20, 490, w - 40, 2); g.fillStyle = '#52666a'; g.textAlign = 'center'; g.font = `500 22px ${FONT}`; g.fillText('地震、火災時請走樓梯', w / 2, 524); tex.needsUpdate = true;
    }
    { // 電表
      const { g, w, h, tex } = this.meter; g.fillStyle = '#0d1517'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fb'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 26px ${FONT}`; g.fillText('用電 Wh', w / 2, 34); g.font = `800 46px ${FONT}`; g.fillText((L.energy * 1000).toFixed(1), w / 2, 80); g.fillStyle = '#ffcf6a'; g.font = `600 26px ${FONT}`; g.fillText('回生 Wh', w / 2, 146); g.font = `800 46px ${FONT}`; g.fillText((L.regen * 1000).toFixed(1), w / 2, 192); tex.needsUpdate = true;
    }
    { // 管理室螢幕：昇降路示意監控
      const { g, w, h, tex } = this.monitor; g.fillStyle = '#0a1a1e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2b5a62'; g.strokeRect(20, 20, 90, h - 40);
      FLOORS.forEach(f => { const y = h - 40 - f.id * 41; g.fillStyle = '#5f8f96'; g.font = `600 18px ${FONT}`; g.textAlign = 'left'; g.fillText(f.label, 118, y - 8); g.fillRect(20, y, 90, 1); }); const cy = h - 40 - (L.y / 4.2 + 1) * 41; g.fillStyle = '#ff8a1c'; g.fillRect(30, cy - 32, 40, 32); g.fillStyle = '#4f86d0'; const wy = h - 40 - ((16.8 - L.y) / 4.2 ) * 41; g.fillRect(82, wy - 30, 18, 30);
      g.fillStyle = '#e4f6f6'; g.font = `700 30px ${FONT}`; g.fillText('電梯監控', 180, 44); g.font = `500 22px ${FONT}`; [`狀態　${status}`, `樓層　${lab}`, `門　　${Math.round(L.door * 100)}%`, `乘客　${L.people} 人`, `趟次　${L.trips}`].forEach((t, i) => g.fillText(t, 180, 92 + i * 38)); tex.needsUpdate = true;
    }
    { // 教室投影幕
      const { g, w, h, tex } = this.board; g.fillStyle = '#fbfbf6'; g.fillRect(0, 0, w, h); g.fillStyle = '#123'; g.font = `800 30px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('T₁ / T₂ ≤ e^(μα)', 24, 34); g.font = `500 24px ${FONT}`; g.fillText(`現在：${P.T2 ? P.ratio.toFixed(2) : '—'}　速度曲線：`, 24, 76); this.graph(g, 24, 100, w - 48, 180, [['v', 1.9, '#1f6fb2']], '#e8ecea'); tex.needsUpdate = true;
    }
  }
  graph(g, x, y, w, h, series, bg = '#0c2b32') {
    g.fillStyle = bg; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(128,160,165,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke();
    for (const [k, m, c] of series) { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); this.hist.forEach((p, i) => { const X = x + i / 159 * w, Y = y + h / 2 - Math.max(-1, Math.min(1, p[k] / m)) * h * .46; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); }
  }
}
