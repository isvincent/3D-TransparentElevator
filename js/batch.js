// 幾何合併工具：同材質的零件合併成一個 mesh，讓數千個零件只需要少量繪製呼叫
import * as THREE from '../vendor/three.min.js';

const canvasTex = (s, draw) => {
  const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const speckle = (g, s, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); } };
const TEX = {
  tile: canvasTex(256, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); speckle(g, s, 1800, .05); g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 3; for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, s); g.moveTo(0, i * 128); g.lineTo(s, i * 128); g.stroke(); } }),
  wood: canvasTex(256, (g, s) => { for (let i = 0; i < 8; i++) { const v = 225 + Math.random() * 30 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(0, i * 32, s, 32); g.fillStyle = 'rgba(60,30,0,.28)'; g.fillRect(0, i * 32, s, 1.5); g.fillRect((i * 97) % 256, i * 32, 2, 32); for (let k = 0; k < 9; k++) { g.fillStyle = 'rgba(90,50,10,.06)'; g.fillRect(0, i * 32 + Math.random() * 32, s, 1); } } }),
  concrete: canvasTex(256, (g, s) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, s, s); speckle(g, s, 5000, .07); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, s, 1.5); g.fillRect(0, 0, 1.5, s); }),
  carpet: canvasTex(128, (g, s) => { g.fillStyle = '#eee'; g.fillRect(0, 0, s, s); speckle(g, s, 5000, .16); }),
  grass: canvasTex(256, (g, s) => { g.fillStyle = '#eee'; g.fillRect(0, 0, s, s); speckle(g, s, 9000, .14); }),
  soil: canvasTex(256, (g, s) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, s, s); speckle(g, s, 6000, .2); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '40,30,20' : '255,245,225'},.3)`; g.beginPath(); g.ellipse(Math.random() * s, Math.random() * s, 4 + Math.random() * 9, 3 + Math.random() * 5, 0, 0, 7); g.fill(); } }),
};
const SCALE = { tile: .5, wood: .45, concrete: .32, carpet: .8, grass: .3, soil: .3 };

// uSelf：室內自發光係數（夜間像開了燈，停電時歸零）
export const uSelf = { value: 0.12 };
export const glowColor = new THREE.Color(1, 1, 1);
const cache = {};
export function material(kind) {
  if (cache[kind]) return cache[kind];
  const o = { vertexColors: true }; let m;
  const std = (r, mt, x = {}) => new THREE.MeshStandardMaterial({ ...o, roughness: r, metalness: mt, ...x });
  if (kind === 'metal') m = std(.34, .85);
  else if (kind === 'chrome') m = std(.14, 1);
  else if (kind === 'gloss') m = std(.32, .05);
  else if (kind === 'glow') { m = new THREE.MeshBasicMaterial({ ...o }); m.color = glowColor; }
  else if (kind === 'lamp') m = new THREE.MeshBasicMaterial({ ...o });       // 不受停電影響的燈
  else if (kind === 'glass') m = new THREE.MeshStandardMaterial({ ...o, roughness: .06, metalness: .1, transparent: true, opacity: .17, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
  else if (TEX[kind]) m = std(kind === 'tile' ? .42 : .9, 0, { map: TEX[kind] });
  else m = std(.82, 0);
  if (m.isMeshStandardMaterial && kind !== 'glass') {
    m.onBeforeCompile = s => { s.uniforms.uSelf = uSelf; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uSelf;\nvoid main() {').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.9,.74) * uSelf;'); };
    m.customProgramCacheKey = () => 'self';
  }
  return cache[kind] = m;
}
// 室外材質不吃室內自發光
const extCache = {};
function exterior(kind) {
  if (extCache[kind]) return extCache[kind];
  const m = material(kind).clone(); m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'ext'; if (kind === 'glow') m.color = glowColor;
  return extCache[kind] = m;
}

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const geoCache = new Map();
const cached = (k, f) => { if (!geoCache.has(k)) geoCache.set(k, f()); return geoCache.get(k); };

export class Batch {
  constructor(ext = false) { this.g = {}; this.ext = ext; this.ox = this.oy = this.oz = 0; this.rot = 0; }
  /** 設定後續零件的局部原點與水平旋轉 */
  at(x = 0, y = 0, z = 0, ry = 0) { this.ox = x; this.oy = y; this.oz = z; this.rot = ry; return this; }
  geo(geo, x, y, z, color = '#fff', kind = 'matte', o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    _m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1));
    g.applyMatrix4(_m);
    if (this.rot) g.rotateY(this.rot);
    if (this.ox || this.oy || this.oz) g.translate(this.ox, this.oy, this.oz);
    const n = g.attributes.position.count, col = new Float32Array(n * 3); _c.set(color); if (o.glow) _c.multiplyScalar(o.glow);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const s = SCALE[kind];
    if (s) { // 依主要法線方向投影世界座標，貼圖比例一致
      const p = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv;
      for (let i = 0; i < n; i++) { const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i)); if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i) * s, p.getZ(i) * s); else if (ax >= az) uv.setXY(i, p.getZ(i) * s, p.getY(i) * s); else uv.setXY(i, p.getX(i) * s, p.getY(i) * s); }
    }
    (this.g[kind] ||= []).push(g); return this;
  }
  box(w, h, d, x, y, z, c, k, o = {}) {
    const g = o.r ? cached(`r${w},${h},${d},${o.r}`, () => new THREE.RoundedBoxGeometry(w, h, d, 2, Math.min(o.r, w / 2.01, h / 2.01, d / 2.01))) : cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
    return this.geo(g, x, y, z, c, k, o);
  }
  cyl(rt, rb, h, x, y, z, c, k, o = {}) {
    const seg = o.seg || 20, g = cached(`c${rt},${rb},${h},${seg},${!!o.open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!o.open));
    const p = { ...o }; if (o.axis === 'x') p.rz = Math.PI / 2; if (o.axis === 'z') p.rx = Math.PI / 2;
    return this.geo(g, x, y, z, c, k, p);
  }
  sph(r, x, y, z, c, k, o = {}) { return this.geo(cached(`s${r},${o.seg || 14}`, () => new THREE.SphereGeometry(r, o.seg || 14, (o.seg || 14) * .7 | 0)), x, y, z, c, k, o); }
  tor(r, t, x, y, z, c, k, o = {}) { const p = { ...o }; if (o.axis === 'x') p.ry = Math.PI / 2; if (o.axis === 'y') p.rx = Math.PI / 2; return this.geo(cached(`t${r},${t},${o.arc || 7}`, () => new THREE.TorusGeometry(r, t, 8, 28, o.arc || Math.PI * 2)), x, y, z, c, k, p); }
  tube(pts, r, c, k, seg = 24) { return this.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 7), 0, 0, 0, c, k); }
  /** 兩點之間的桿件 */
  rod(a, b, r, c, k) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(r, r, L, 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const m = A.add(B).multiplyScalar(.5); return this.geo(g, m.x, m.y, m.z, c, k);
  }
  build(parent, { shadow = true, name = '' } = {}) {
    const out = new THREE.Group(); out.name = name;
    for (const [k, list] of Object.entries(this.g)) {
      const mesh = new THREE.Mesh(THREE.mergeGeometries(list), this.ext ? exterior(k) : material(k));
      const solid = !['glass', 'glow', 'lamp'].includes(k);
      mesh.castShadow = shadow && solid; mesh.receiveShadow = solid; if (k === 'glass') mesh.renderOrder = 5;
      out.add(mesh);
    }
    this.g = {}; parent?.add(out); return out;
  }
}

/** 合併靜態網格以減少繪製次數。step 讓動畫先跑幾步，凡是位置變過或在 keep 底下的都保留；key 決定可否併在一起 */
export function bakeStatic(root, step, keep = [], key = m => m.userData.pick ? null : '') {
  const all = [], skip = new Set(); keep.forEach(o => o?.traverse(m => skip.add(m))); root.updateMatrixWorld(true); root.traverse(m => { if (m.isMesh && !m.isInstancedMesh && !skip.has(m) && m.geometry.attributes.color && m.visible) all.push([m, m.matrixWorld.clone()]); });
  for (let i = 0; i < 24; i++) step(.31); root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), sets = new Map();
  for (const [m, w] of all) { const k = key(m); if (k === null || !w.equals(m.matrixWorld)) continue; const id = `${m.material.uuid}|${m.castShadow}|${k}`; if (!sets.has(id)) sets.set(id, []); sets.get(id).push(m); }
  let n = 0; for (const list of sets.values()) { if (list.length < 2) continue; const o = new THREE.Mesh(THREE.mergeGeometries(list.map(m => { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld).applyMatrix4(inv); return g; })), list[0].material), a = list[0]; o.castShadow = a.castShadow; o.receiveShadow = a.receiveShadow; o.renderOrder = a.renderOrder; o.userData = { ...a.userData }; list.forEach(m => { m.removeFromParent(); m.geometry.dispose(); }); root.add(o); n += list.length - 1; if (o.userData.pick) (o.userData.isNew = true); } return n;
}

export const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC","Noto Sans CJK TC",sans-serif';
/** 文字看板 */
export function sign(text, w, h, { bg = '#12343b', fg = '#fff', size = .5, sub = '', glow = true, align = 'center', weight = 700 } = {}) {
  const c = document.createElement('canvas'), H = 128, W = Math.round(H * w / h); c.width = W; c.height = H; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); }
  g.fillStyle = fg; g.textAlign = align; g.textBaseline = 'middle'; g.font = `${weight} ${H * size}px ${FONT}`;
  const x = align === 'center' ? W / 2 : H * .22;
  g.fillText(text, x, sub ? H * .38 : H * .53, W * .94);
  if (sub) { g.font = `500 ${H * size * .5}px ${FONT}`; g.fillText(sub, x, H * .78, W * .94); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const M = glow ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new M({ map: t, transparent: !bg, toneMapped: false })); return m;
}
