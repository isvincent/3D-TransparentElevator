// 電梯「大腦」：S 曲線運動、門機、集合控制派車與五種安全情境。
// 只處理狀態與數值，不碰任何 3D 物件，方便單獨閱讀與測試。
import { FLOORS, SPEC, CW_SUM, clamp, smooth } from './config.js';

/** 限制加加速度（jerk）的 S 曲線，從靜止到靜止，共七段 */
export class Profile {
  constructor(from, to, v = SPEC.v, a = SPEC.a, j = SPEC.j) {
    this.from = from; this.to = to; this.s = Math.sign(to - from) || 1;
    const D = Math.abs(to - from);
    let tj = a / j, ta = tj + v / a;
    if (v * j < a * a) { tj = Math.sqrt(v / j); ta = 2 * tj; }
    let tv = D / v - ta;
    if (tv < 0) {                                    // 距離太短，達不到額定速度
      tv = 0;
      ta = (tj + Math.sqrt(tj * tj + 4 * D / a)) / 2;
      if (ta < 2 * tj) { tj = Math.cbrt(D / (2 * j)); ta = 2 * tj; }
    }
    this.seg = [[tj, j], [ta - 2 * tj, 0], [tj, -j], [tv, 0], [tj, -j], [ta - 2 * tj, 0], [tj, j]];
    this.T = 2 * ta + tv; this.D = D;
  }
  at(t) {
    let p = 0, v = 0, a = 0, jk = 0;
    if (t >= this.T) return { y: this.to, v: 0, a: 0, j: 0, done: true };
    for (const [d, j] of this.seg) {
      const h = Math.min(t, d); jk = j;
      p += v * h + a * h * h / 2 + j * h ** 3 / 6; v += a * h + j * h * h / 2; a += j * h;
      t -= h; if (t <= 0) break;
    }
    return { y: this.from + this.s * p, v: this.s * v, a: this.s * a, j: this.s * jk, done: false };
  }
}

export class Lift {
  constructor() {
    this.y = FLOORS[1].y; this.v = 0; this.a = 0; this.j = 0;
    this.floor = 1; this.dir = 0; this.target = null; this.profile = null; this.t = 0;
    this.doorT = 0; this.door = 0; this.doorState = 'closed'; this.dwell = 0; this.dwellTime = 3.4;
    this.car = new Set(); this.up = new Set(); this.down = new Set();
    this.people = 0; this.peopleKg = 0; this.crateKg = 0; this.ballast = 0;
    this.obstructed = false; this.testObstruct = 0; this.boarding = 0; this.holdOpen = false;
    this.mode = 'normal'; this.phase = ''; this.pt = 0;
    this.brake = 1; this.wedge = 0; this.governorTrip = 0; this.power = 1; this.quake = 0; this.arrow = 0;
    this.trips = 0; this.distance = 0; this.energy = 0; this.regen = 0; this.jamCount = 0;
    this.handlers = {}; this.time = 0;
  }
  on(e, f) { (this.handlers[e] ||= []).push(f); return this; }
  emit(e, d) { (this.handlers[e] || []).forEach(f => f(d)); }

  // ── 讀值 ───────────────────────────────────────────
  get load() { return Math.round(this.peopleKg + this.crateKg + this.ballast); }
  get overload() { return this.load > SPEC.rated; }
  get cwY() { return CW_SUM - this.y; }
  get nearest() { return clamp(Math.round(this.y / 4.2) + 1, 0, 5); }
  get moving() { return Math.abs(this.v) > 1e-4 || !!this.profile; }
  /** 張力、力矩、功率：直接以牛頓第二定律計算 */
  get physics() {
    const { g, r, car, cw, eff } = SPEC, m = car + this.load;
    const held = this.wedge > .5;
    const T1 = held ? 0 : m * (g + this.a), T2 = held ? 0 : cw * (g - this.a);
    const force = T1 - T2, torque = this.brake > .9 && !this.v ? 0 : force * r, rpm = this.v / (2 * Math.PI * r) * 60;
    const mech = this.mode === 'overspeed' ? 0 : force * this.v;
    const elec = this.power < .5 ? 0 : mech >= 0 ? mech / eff : mech * eff;
    return { T1, T2, force, torque, rpm, kw: elec / 1000, ratio: Math.max(T1, T2) / Math.max(1, Math.min(T1, T2)) };
  }

  // ── 叫車 ───────────────────────────────────────────
  callCar(f) {
    if (this.mode !== 'normal') { this.emit('denied'); return false; }
    if (!this.moving && f === this.floor) { this.openDoor(); return true; }
    this.car.add(f); this.emit('calls'); return true;
  }
  callHall(f, dir) {
    if (this.mode !== 'normal') { this.emit('denied'); return false; }
    if (!this.moving && f === this.floor && (this.doorState !== 'closed' || !this.hasCalls)) { this.openDoor(); return true; }
    (dir > 0 ? this.up : this.down).add(f); this.emit('calls'); return true;
  }
  get hasCalls() { return this.car.size + this.up.size + this.down.size > 0; }
  clearCalls() { this.car.clear(); this.up.clear(); this.down.clear(); this.emit('calls'); }
  /** 集合控制：順著目前方向收完所有呼叫，才反向 */
  pick(dir, from) {
    const all = [...FLOORS.keys()].filter(f => dir > 0 ? f > from : f < from);
    if (dir < 0) all.reverse();
    const same = dir > 0 ? this.up : this.down, opp = dir > 0 ? this.down : this.up;
    const hit = all.find(f => this.car.has(f) || same.has(f));
    if (hit !== undefined) return hit;
    return all.reverse().find(f => opp.has(f));
  }
  next() {
    const d = this.dir || 1;
    let f = this.pick(d, this.floor);
    if (f === undefined) f = this.pick(-d, this.floor);
    return f;
  }

  // ── 門 ─────────────────────────────────────────────
  openDoor() {
    if (this.moving || this.doorState === 'opening') return;
    if (Math.abs(this.y - FLOORS[this.nearest].y) > .02) return;
    this.dwell = 0;
    if (this.doorState !== 'open') { this.doorState = 'opening'; this.emit('door', 'opening'); }
  }
  closeDoor() { if (this.doorState === 'open') this.dwell = 99; }
  stepDoor(dt) {
    if (this.testObstruct > 0) this.testObstruct -= dt;
    const blocked = this.obstructed || this.boarding > 0 || this.testObstruct > 0;
    if (this.doorState === 'opening') {
      this.doorT += dt / 2.0;
      if (this.doorT >= 1) { this.doorT = 1; this.doorState = 'open'; this.dwell = Math.min(this.dwell, 0); this.emit('door', 'open'); }
    } else if (this.doorState === 'closing') {
      if (blocked) { this.doorState = 'opening'; this.dwell = 0; this.jamCount++; this.emit('door', 'reopen'); }
      else { this.doorT -= dt / 2.6; if (this.doorT <= 0) { this.doorT = 0; this.doorState = 'closed'; this.emit('door', 'closed'); } }
    } else if (this.doorState === 'open') {
      if (this.overload) { this.dwell = 0; this.buzz = (this.buzz || 0) + dt; if (this.buzz > 1.1) { this.buzz = 0; this.emit('overload'); } }
      else if (this.mode === 'fire' || this.mode === 'quake' || this.mode === 'power') this.dwell = 0;
      else { this.dwell += dt; if (blocked) this.dwell = Math.min(this.dwell, 1); }
      if (this.dwell > this.dwellTime && !this.holdOpen) { this.doorState = 'closing'; this.emit('door', 'closing'); }
    }
    this.door = smooth(clamp(this.doorT, 0, 1));
  }

  // ── 行進 ───────────────────────────────────────────
  go(f, v = SPEC.v) {
    if (f === undefined || f === null) return;
    this.target = f; this.profile = new Profile(this.y, FLOORS[f].y, v); this.t = 0; this.y0 = this.y;
    this.dir = Math.sign(FLOORS[f].y - this.y) || 1; this.arrow = this.dir; this.brake = 0;
    if (this.profile.D < 1e-3) { this.arrive(); return; }
    this.emit('start', f);
  }
  /** 行進中能否改停較近的樓層：新舊曲線此刻的狀態必須完全重疊 */
  tryRetarget(f) {
    if (!this.profile || f === this.target) return false;
    if ((FLOORS[f].y - this.y) * this.dir <= 0) return false;
    const p = new Profile(this.y0, FLOORS[f].y), a = p.at(this.t), b = this.profile.at(this.t);
    if (a.done || Math.abs(a.y - b.y) > .004 || Math.abs(a.v - b.v) > .004 || Math.abs(a.a - b.a) > .01) return false;
    this.profile = p; this.target = f; return true;
  }
  arrive() {
    const f = this.target; this.y = FLOORS[f].y; this.v = this.a = this.j = 0;
    this.profile = null; this.target = null; this.floor = f; this.brake = 1; this.trips++;
    if (this.mode === 'normal') {
      this.car.delete(f);
      const more = this.pick(this.dir, f) !== undefined;
      if (!more) { // 前方已無呼叫：依剩餘的乘場呼叫決定下一個方向
        const want = this.dir > 0 ? this.up : this.down;
        if (!want.has(f)) this.dir = -this.dir;
      }
      (this.dir > 0 ? this.up : this.down).delete(f);
      this.arrow = more || this.hasCalls ? this.dir : 0;
      this.emit('calls');
    } else this.arrow = 0;
    this.emit('arrive', f); this.openDoor();
  }

  // ── 安全情境 ────────────────────────────────────────
  scenario(m) {
    if (m === this.mode) return this.restore();
    if (this.mode !== 'normal' && m !== 'normal') return false;
    this.clearCalls(); this.mode = m; this.pt = 0; this.testObstruct = 0;
    if (m === 'overspeed') this.phase = 'prepare';
    if (m === 'inspect') { this.phase = 'ready'; this.insp = 0; this.profile = null; if (this.doorState !== 'closed') this.doorState = 'closing'; }
    if (m === 'power') { this.power = 0; this.phase = 'brake'; this.profile = null; }
    if (m === 'quake') {
      this.phase = 'pwave';
      if (this.profile) { const o = FLOORS.map(f => f.id).sort((a, b) => Math.abs(FLOORS[a].y - this.y) - Math.abs(FLOORS[b].y - this.y)); for (const f of o) if (this.tryRetarget(f)) break; }
    }
    if (m === 'fire') {
      this.phase = 'recall';
      if (this.profile && !this.tryRetarget(1) && this.target !== 1) for (const f of (this.dir > 0 ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0])) if (this.tryRetarget(f)) break;
    }
    this.emit('scenario', { mode: m, phase: this.phase }); return true;
  }
  setPhase(p) { this.phase = p; this.pt = 0; this.emit('scenario', { mode: this.mode, phase: p }); }
  restore() {
    if (this.mode === 'normal') return false;
    if (this.mode === 'overspeed') { if (this.phase === 'held') this.setPhase('reset'); return true; }
    if (this.mode === 'inspect') { this.insp = 0; this.v = 0; if (this.phase !== 'back') this.setPhase('back'); return true; }
    if (this.moving || this.doorState === 'opening') { this.wantRestore = true; return true; }
    this.finish(); return true;
  }
  finish() {
    this.mode = 'normal'; this.phase = ''; this.power = 1; this.insp = 0; this.quake = 0; this.wedge = 0; this.governorTrip = 0; this.wantRestore = false;
    this.floor = this.nearest; this.dwell = 0; this.emit('scenario', { mode: 'normal', phase: '' });
  }
  /** 立即回到指定樓層的乾淨狀態（導覽切章使用） */
  reset(f = 1) {
    const was = this.mode; this.profile = null; this.target = null; this.v = this.a = this.j = 0; this.clearCalls();
    this.mode = 'normal'; this.phase = ''; this.power = 1; this.insp = 0; this.quake = 0; this.wedge = 0; this.governorTrip = 0; this.brake = 1; this.arrow = 0;
    this.ballast = 0; this.testObstruct = 0; this.holdOpen = false; this.wantRestore = false;
    this.floor = f; this.y = FLOORS[f].y;
    if (this.doorState !== 'closed') { this.doorState = 'closing'; }
    if (was !== 'normal') this.emit('scenario', { mode: 'normal', phase: '' });
  }

  stepScenario(dt) {
    this.pt += dt;
    const free = (acc, vmax) => { // 非伺服控制下的簡易積分
      const v0 = this.v; this.v = clamp(this.v + acc * dt, -Math.abs(vmax), Math.abs(vmax));
      this.a = (this.v - v0) / dt; this.y += this.v * dt;
    };
    if (this.mode === 'overspeed') {
      if (this.phase === 'prepare') {
        if (this.doorState !== 'closed') { if (this.doorState === 'open') { this.doorState = 'closing'; this.emit('door', 'closing'); } return; }
        if (this.y < FLOORS[4].y - .01) { if (!this.profile) this.go(5); return this.follow(dt, () => { this.brake = 1; }); }
        if (this.profile) return this.follow(dt, () => { this.brake = 1; });
        if (this.pt > .5) { this.brake = 0; this.setPhase('fall'); }
      } else if (this.phase === 'fall' || this.phase === 'elec') {
        free(-1.1, 9);
        const r = -this.v / SPEC.v;
        if (this.phase === 'fall' && r >= SPEC.governorE) this.setPhase('elec');
        else if (r >= SPEC.governorM) { this.governorTrip = 1; this.setPhase('grip'); }
      } else if (this.phase === 'grip') {
        this.wedge = clamp(this.wedge + dt * 9, 0, 1);
        if (this.wedge >= 1) { free(5.9, 9); if (this.v >= 0) { this.v = 0; this.a = 0; this.brake = 1; this.setPhase('held'); } } else free(-1.1, 9);
      } else if (this.phase === 'held') { this.v = this.a = 0; if (this.pt > 9) this.setPhase('reset'); }
      else if (this.phase === 'reset') { // 向上提起車廂才能鬆開楔塊
        this.brake = 0; this.wedge = clamp(this.wedge - dt * 1.2, 0, 1); this.governorTrip = this.wedge;
        const f = clamp(Math.floor(this.y / 4.2) + 2, 0, 5), left = FLOORS[f].y - this.y;
        this.arrow = 1; this.v = clamp(left * .9, .04, .35); this.a = 0; this.y += this.v * dt;
        if (left < .012) { this.target = f; this.arrive(); this.finish(); }
      }
    } else if (this.mode === 'power') {
      if (this.phase === 'brake') {
        this.brake = 1; const s = Math.sign(this.v);
        if (Math.abs(this.v) > .02) { free(-s * 1.6, 9); if (Math.sign(this.v) !== s) this.v = 0; }
        else { this.v = this.a = 0; if (this.pt > 2.6) this.setPhase('ard'); }
      } else if (this.phase === 'ard') {
        const near = this.nearest;
        if (Math.abs(this.y - FLOORS[near].y) < .02) { this.target = near; this.arrive(); return this.setPhase('safe'); }
        // 往「較重的一側」走最省電：空車時配重較重，車廂往上
        const up = SPEC.car + this.load < SPEC.cw; let f = Math.floor(this.y / 4.2 + 1) + (up ? 1 : 0); f = clamp(f, 0, 5);
        const left = FLOORS[f].y - this.y; this.brake = 0; this.arrow = Math.sign(left);
        this.v = Math.sign(left) * clamp(Math.abs(left) * .9, .03, .4); this.a = 0; this.y += this.v * dt;
      } else if (this.phase === 'safe' && this.wantRestore && this.doorState === 'open') this.finish();
    } else if (this.mode === 'quake') {
      if (this.profile) this.follow(dt);
      else if (this.phase === 'pwave' && this.pt > .4) { this.floor = this.nearest; this.openDoor(); if (this.doorState === 'open' && this.pt > 3) this.setPhase('swave'); }
      else if (this.phase === 'swave' && this.pt > 9) this.setPhase('check');
      else if (this.phase === 'check' && this.wantRestore) this.finish();
      const goal = this.phase === 'pwave' ? .16 : this.phase === 'swave' ? Math.min(1, (9 - this.pt) / 3) : 0;
      this.quake += (goal - this.quake) * Math.min(1, dt * 3);
    } else if (this.mode === 'inspect') { // 檢修運轉：按住才動、低速、不離開安全範圍
      const v0 = this.v; let v = 0;
      if (this.doorState !== 'closed') v = 0;
      else if (this.phase === 'ready') { v = (this.insp || 0) * .4; if ((v > 0 && this.y >= FLOORS[4].y) || (v < 0 && this.y <= FLOORS[1].y)) v = 0; }
      else { const f = this.nearest, left = FLOORS[f].y - this.y; if (Math.abs(left) < .004) { this.y = FLOORS[f].y; this.v = this.a = 0; this.brake = 1; this.arrow = 0; return this.finish(); } v = Math.sign(left) * clamp(Math.abs(left) * 1.6, .03, .4); }
      this.v = v ? v0 + clamp(v - v0, -.8 * dt, .8 * dt) : 0; this.a = 0; this.brake = v ? 0 : 1; this.arrow = Math.sign(v); this.y += this.v * dt;
    } else if (this.mode === 'fire') {
      if (this.profile) this.follow(dt);
      else if (this.phase === 'recall') {
        this.floor = this.nearest;
        if (this.floor !== 1) { if (this.doorState === 'open') { this.doorState = 'closing'; this.emit('door', 'closing'); } else if (this.doorState === 'closed') this.go(1); }
        else { this.openDoor(); if (this.doorState === 'open') this.setPhase('parked'); }
      } else if (this.wantRestore) this.finish();
    }
  }
  follow(dt, done) {
    this.t += dt; const s = this.profile.at(this.t);
    this.y = s.y; this.v = s.v; this.a = s.a; this.j = s.j;
    if (s.done) { if (this.mode === 'overspeed') { this.floor = this.target; this.profile = null; this.target = null; done?.(); } else if (this.mode === 'fire' && this.target !== 1) { this.floor = this.target; this.profile = null; this.brake = 1; } else this.arrive(); }
  }

  step(dt) {
    this.time += dt; const y0 = this.y;
    if (this.mode !== 'normal') this.stepScenario(dt);
    else if (this.profile) {
      const d = this.dir, same = d > 0 ? this.up : this.down;
      // 順向途中有人叫車，且還來得及減速 → 順路停靠
      const order = d > 0 ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
      for (const f of order) { if (f === this.target) break; if ((this.car.has(f) || same.has(f)) && this.tryRetarget(f)) break; }
      this.follow(dt);
    } else if (this.doorState === 'closed' && this.hasCalls) {
      const f = this.next();
      if (f !== undefined) this.go(f);
      else { this.car.delete(this.floor); this.up.delete(this.floor); this.down.delete(this.floor); this.openDoor(); this.emit('calls'); }
    } else if (this.doorState === 'closed') this.arrow = 0;
    if (!this.moving || this.doorState !== 'closed') this.stepDoor(dt);
    this.distance += Math.abs(this.y - y0);
    const kw = this.physics.kw; if (kw > 0) this.energy += kw * dt / 3600; else this.regen -= kw * dt / 3600;
  }
}
