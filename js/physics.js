// Rapier 剛體：可拖曳的貨箱與球，會被車廂載走、會碰撞，也會觸發光幕與荷重感測
import { FLOORS, SPEC } from './config.js';
import * as THREE from '../vendor/three.min.js';
import { Batch, sign } from './batch.js';

export class Physics {
  constructor(scene, lift) { this.scene = scene; this.lift = lift; this.items = []; this.pick = []; this.ready = false; this.drag = null; this.acc = 0; }
  async init() {
    const R = this.R = (await import('../vendor/rapier.min.js')).default; await R.init(); const w = this.w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
    const wall = (hx, hy, hz, x, y, z) => w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(.8));
    for (const f of FLOORS) { for (const [x0, x1, z0, z1] of [[-13, -1.6, -6, 5], [1.6, 13, -6, 5], [-1.6, 1.6, .97, 5]]) wall((x1 - x0) / 2, .15, (z1 - z0) / 2, (x0 + x1) / 2, f.y - .15, (z0 + z1) / 2); for (const s of [-1, 1]) wall(.5, 1.9, .05, s * 1.1, f.y + 1.9, 1.1); wall(13, 2, .1, 0, f.y + 2, 5); wall(13, 2, .1, 0, f.y + 2, -6); wall(.1, 2, 6, -13, f.y + 2, 0); wall(.1, 2, 6, 13, f.y + 2, 0); }
    wall(1.5, 11, .05, 0, 9, -1.95); for (const s of [-1, 1]) wall(.05, 14, 1.5, s * 1.55, 8, -.4); wall(1.6, .55, .45, 6.4, .55, -1.6); wall(1.6, .2, 1.6, 0, -6.4, -.4);
    this.car = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, this.lift.y, 0)); const cc = (hx, hy, hz, x, y, z) => w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(1), this.car); cc(.97, .1, .86, 0, -.1, .08); for (const s of [-1, 1]) { cc(.03, 1.2, .75, s * .96, 1.2, 0); cc(.2, 1.2, .03, s * .76, 1.2, .76); } cc(.97, 1.2, .03, 0, 1.2, -.79);
    this.doorL = [-1, 1].map(() => { const b = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()); w.createCollider(R.ColliderDesc.cuboid(.28, 1.05, .1), b); return b; });
    this.gates = FLOORS.map(f => { const b = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, f.y + 1.05, 1.06)); return w.createCollider(R.ColliderDesc.cuboid(.6, 1.05, .04), b); });
    const add = (kind, x, z, s, kg, color) => { const b = new Batch(); if (kind === 'box') { b.box(s, s, s, 0, 0, 0, '#c79a63', 'wood', { r: .02 }).box(s + .01, .07, s + .01, 0, 0, 0, color, 'gloss').box(.09, s + .01, s + .01, 0, 0, 0, color, 'gloss'); } else b.sph(s, 0, 0, 0, color, 'gloss', { seg: 22 }).tor(s, .006, 0, 0, 0, '#222', 'gloss').tor(s, .006, 0, 0, 0, '#222', 'gloss', { axis: 'x' }); const m = b.build(this.scene); if (kind === 'box') { const t = sign(kg + ' kg', s * .72, s * .3, { bg: '#fff8e8', fg: '#222', size: .66 }); t.position.set(0, s * .22, s / 2 + .007); m.add(t); } const rb = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, s, z).setLinearDamping(.25).setAngularDamping(kind === 'box' ? 1.2 : .4).setCcdEnabled(true)); w.createCollider((kind === 'box' ? R.ColliderDesc.cuboid(s / 2, s / 2, s / 2) : R.ColliderDesc.ball(s)).setMass(kg / 20).setFriction(.8).setRestitution(kind === 'box' ? .05 : .65), rb); const it = { m, rb, kg, s, home: [x, s, z] }; m.traverse(o => { if (o.isMesh) { o.userData.pick = { type: 'item', it }; this.pick.push(o); } }); this.items.push(it); };
    add('box', 3.0, 3.9, .55, 200, '#e8772e'); add('box', 3.7, 4.1, .5, 150, '#2f8f74'); add('box', 4.4, 3.8, .55, 200, '#3f79b5'); add('box', 3.3, 4.55, .42, 100, '#efb92f'); add('ball', 5.1, 4.0, .2, 3, '#c4574f'); add('ball', 5.6, 4.4, .24, 4, '#efb92f'); this.ready = true;
  }
  grab(it, point) { this.drag = { it, h: Math.max(it.rb.translation().y, 0) + .35, t: new THREE.Vector3().copy(point) }; it.rb.setGravityScale(0, true); it.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); }
  moveTo(ray) { // 拖曳平面：水平面；視角太平時改用面向鏡頭的垂直面
    const d = this.drag; if (!d) return; const o = ray.origin, v = ray.direction, p = d.it.rb.translation(); if (Math.abs(v.y) > .12) { const k = (d.h - o.y) / v.y; if (k > 0 && k < 80) d.t.copy(v).multiplyScalar(k).add(o); } else { const k = (p.z - o.z) / v.z; if (k > 0) { d.t.copy(v).multiplyScalar(k).add(o); d.h = d.t.y; } } d.t.x = Math.min(12, Math.max(-12, d.t.x)); d.t.z = Math.min(4.6, Math.max(-5, d.t.z));
  }
  drop() { if (this.drag) { this.drag.it.rb.setGravityScale(1, true); this.drag = null; } }
  reset() { for (const i of this.items) { i.rb.setTranslation({ x: i.home[0], y: i.home[1], z: i.home[2] }, true); i.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); i.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); } }
  update(dt) {
    if (!this.ready) return; this.acc = Math.min(this.acc + dt, .1); const L = this.lift, steps = Math.floor(this.acc * 60); const y0 = this.cy ?? L.y; 
    for (let k = 1; k <= steps; k++) {
      this.acc -= 1 / 60; const y = y0 + (L.y - y0) * k / steps; this.car.setNextKinematicTranslation({ x: 0, y, z: 0 }); this.doorL.forEach((b, i) => b.setNextKinematicTranslation({ x: (i ? 1 : -1) * (.285 + L.door * .56), y: y + 1.05, z: .92 })); if (this.drag) { const { it, t, h } = this.drag, p = it.rb.translation(), g = 9; it.rb.setLinvel({ x: (t.x - p.x) * g, y: (h - p.y) * g, z: (t.z - p.z) * g }, true); } this.w.step();
    }
    if (steps) this.cy = L.y; const zone = !L.moving && Math.abs(L.y - FLOORS[L.nearest].y) < .1 ? L.nearest : -1; this.gates.forEach((g, i) => g.setEnabled(!(i === zone && L.door > .6)));
    let kg = 0, ob = false; for (const it of this.items) { const p = it.rb.translation(), q = it.rb.rotation(); if (p.y < -9) { it.rb.setTranslation({ x: it.home[0], y: 1, z: it.home[2] }, true); it.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); } it.m.position.set(p.x, p.y, p.z); it.m.quaternion.set(q.x, q.y, q.z, q.w); if (p.y > L.y - .3 && p.y < L.y + 2.4) { if (Math.abs(p.x) < 1 && p.z < .95 && p.z > -.9) kg += it.kg; if (Math.abs(p.x) < .8 && p.z + it.s / 2 > .82 && p.z - it.s / 2 < 1.12) ob = true; } } L.crateKg = kg; L.obstructed = ob;
  }
}
