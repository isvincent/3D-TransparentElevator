// 派車模擬：同一批乘客同時送進兩組電梯，比較「按鈕式」與「目的樓層預約」
// 只有數字與狀態，不碰 3D，方便單獨閱讀與測試。時間單位為模擬秒。
export const TOWER = { floors: 10, cars: 3, cap: 12 };
const FLOOR_T = 1.8, STOP_T = 7, BOARD_T = .9, HOLD_T = 12;

class Group {
  constructor(booking) { this.booking = booking; this.cars = Array.from({ length: TOWER.cars }, (_, i) => ({ i, y: 0, state: 'load', t: 0, in: [], stops: 0, q: [], dests: new Set() })); this.wait = []; this.done = []; this.trips = 0; this.stopSum = 0; }
  arrive(p) {
    const q = { ...p }; this.wait.push(q);
    if (this.booking) { // 預約：能併入相同樓層的優先，其次選目前最空的一台
      const next = c => c.q.filter(x => !x.on), room = c => next(c).length + (c.state === 'load' ? c.in.length : 0) < TOWER.cap, eta = c => c.state === 'load' ? 0 : c.state === 'down' ? c.y * FLOOR_T : (c.y + 6) * FLOOR_T + c.dests.size * STOP_T;
      const cost = c => { const n = next(c), d = new Set(n.map(x => x.to)); if (c.state === 'load') c.in.forEach(x => d.add(x.to)); return eta(c) * .6 + (d.has(q.to) ? 0 : 6 + d.size * 5) + (room(c) ? 0 : 60 + n.length * 4) + n.length * .4; };
      const c = [...this.cars].sort((a, b) => cost(a) - cost(b))[0]; c.q.push(q); q.car = c.i;
    }
  }
  step(dt, now) {
    for (const c of this.cars) {
      c.t += dt;
      if (c.state === 'load') {
        const loadingFirst = this.booking || c === this.cars.filter(x => x.state === 'load').sort((a, b) => b.in.length - a.in.length || a.i - b.i)[0]; // 按鈕式：大家擠進最先開門的那台
        const list = this.booking ? c.q : loadingFirst ? this.wait : [];
        if (list.length && c.in.length < TOWER.cap && (c.b = (c.b || 0) + dt) > BOARD_T) { c.b = 0; const p = list.shift(); p.on = now; c.in.push(p); if (this.booking) this.wait.splice(this.wait.indexOf(p), 1); if (c.in.length === 1) c.t = 0; }
        if (c.in.length && (c.in.length >= TOWER.cap || c.t > HOLD_T)) { c.dests = new Set(c.in.map(p => p.to)); c.stops = c.dests.size; this.trips++; this.stopSum += c.stops; c.state = 'up'; c.t = 0; }
      } else if (c.state === 'up') {
        const to = Math.min(...c.dests); c.y = Math.min(to, c.y + dt / FLOOR_T); if (c.y >= to) { c.state = 'stop'; c.t = 0; }
      } else if (c.state === 'stop') {
        if (c.t > STOP_T) { const f = Math.round(c.y); c.in = c.in.filter(p => { if (p.to !== f) return true; p.off = now; this.done.push(p); return false; }); c.dests.delete(f); c.state = c.dests.size ? 'up' : 'down'; }
      } else if (c.state === 'down') { c.y = Math.max(0, c.y - dt / FLOOR_T); if (c.y <= 0) { c.state = 'load'; c.t = 0; } }
    }
    if (this.done.length > 160) this.done.splice(0, this.done.length - 160);
  }
  get stats() { const d = this.done, avg = f => d.length ? d.reduce((s, p) => s + f(p), 0) / d.length : 0; return { wait: avg(p => p.on - p.at), total: avg(p => p.off - p.at), stops: this.trips ? this.stopSum / this.trips : 0, queue: this.wait.length, n: d.length }; }
}

export class Dispatch {
  constructor() { this.rate = 36; this.reset(); }
  reset() { this.now = 0; this.next = 1; this.a = new Group(false); this.b = new Group(true); }
  step(dt) {
    this.now += dt; this.next -= dt;
    while (this.next < 0) { this.next += -Math.log(1 - Math.random()) * 60 / this.rate; const p = { at: this.now, to: 1 + Math.floor(Math.random() * (TOWER.floors - 1)) }; if (this.a.wait.length < 60) { this.a.arrive(p); this.b.arrive(p); } }
    this.a.step(dt, this.now); this.b.step(dt, this.now);
  }
}
