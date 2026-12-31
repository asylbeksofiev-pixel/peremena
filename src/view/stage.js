// Примерочная: уголок класса, где выбирают себя. И портреты для списков.
import { THREE, patch } from './engine.js';
import { Batch, M4, box, canvasTex, flat, ground, inst, mat, mesh, put, windowMat } from './kit.js';
import { Avatar } from './avatar.js';
import { ICONS, chalk } from './common.js';
export function stage(eng) {
  const scene = new THREE.Scene(), b = new Batch(), pl = mat('plaster', { size: 3 });
  eng.mood(scene, { sun: [-0.7, 0.62, 0.75], sunCol: '#ffd9ac', sunI: 3.6, env: 0.42, sky: false, bg: '#cbbfa8', fog: '#cbbfa8', fogR: [20, 60], span: 7, hemi: ['#dbe6f5', '#8a6a48', 0.7], exp: 1.02 });
  ground(scene, mat('floor'), 16, 12, 0, 0, 1); b.box(pl, 0, 2.6, -3.1, 16, 2.6, 0.2, { c: '#f3ead6' }); b.box(pl, 0, 0.72, -3.1, 16, 1.44, 0.2, { c: '#7fae9a' }); b.box(flat('#3c5e54'), 0, 1.44, -2.99, 16, 0.05, 0.02); b.box(mat('planks'), 0, 0.09, -2.97, 16, 0.18, 0.05, { c: '#b98350' });
  const wood = mat('planks', { size: 0.8 }); for (const s of [-1, 1]) { b.box(wood, s * 2.32, 2.05, -2.95, 0.09, 1.75, 0.09, { c: '#c98f58' }); b.box(wood, 0, 2.05 + s * 0.85, -2.95, 4.7, 0.09, 0.09, { c: '#c98f58' }); } b.box(wood, 0, 1.15, -2.86, 4.5, 0.04, 0.16, { c: '#c98f58' }); b.box(flat('#fff'), 0.7, 1.19, -2.85, 0.12, 0.025, 0.025, { ry: 0.4 }); b.box(flat('#d9b066'), -0.9, 1.21, -2.85, 0.2, 0.07, 0.09);
  mesh(scene, new THREE.PlaneGeometry(4.6, 1.66), patch(new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvasTex(1380, 498, (g, W, H) => { g.fillStyle = '#1f382f'; g.fillRect(0, 0, W, H); for (let i = 0; i < 24; i++) { g.strokeStyle = 'rgba(215,228,220,.035)'; g.lineWidth = 50; g.beginPath(); g.moveTo(Math.random() * W, Math.random() * H); g.lineTo(Math.random() * W, Math.random() * H); g.stroke(); } let x = 34; for (const id of ['race', 'ball', 'tanks']) { g.save(); g.translate(x, 60); g.scale(0.78, 0.78); ICONS[id](chalk(g, '#f3f1e7', 6, x)); g.restore(); x += 176; } x = 830; for (const id of ['potato', 'sumo', 'buns']) { g.save(); g.translate(x, 60); g.scale(0.78, 0.78); ICONS[id](chalk(g, '#f3f1e7', 6, x)); g.restore(); x += 180; } chalk(g).crumbs(W, H); }) })), 0, 2.05, -2.96, { cast: false });
  b.build(scene); put(scene, 'schooldesk_01', [M4(-2.7, 0, -1.7, 0.25), M4(2.8, 0, -1.9, -0.2)], { fit: [1, 0.76] }); put(scene, 'schoolchair_01', [M4(-2.8, 0, -1.0, 2.9), M4(3.0, 0, -1.1, 3.4)], { fit: [1, 0.86] }); put(scene, 'korean_fire_extinguisher_01', [M4(3.9, 0, -2.7, 0.4)], { fit: [1, 0.62] });
  const st = { av: null, spin: 0.35, t: 0, scene, exp: eng.exp, vig: eng.vig, tint: eng.tint };
  st.show = (look, color = 0) => { if (st.av) { st.av.dress(look); return; } st.av = new Avatar(look, color, { plain: true }); scene.add(st.av.root); };
  st.update = (dt) => { st.t += dt; if (st.av) { st.av.idle += 0; st.av.update(dt, { x: 0, y: 0.87, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, f: 1 }); st.av.root.rotation.y = st.spin + Math.sin(st.t * 0.6) * 0.12; } };
  st.cheer = () => { if (st.av) st.av.dance = 1.6; };
  return st;
}
/** портреты: маленький рендер головы; по одному за кадр, чтобы не подвисать */
export class Portraits {
  constructor(eng) { this.eng = eng; this.map = new Map(); this.q = []; const s = (this.scene = new THREE.Scene()); const l = new THREE.DirectionalLight('#fff1dc', 2.6); l.position.set(-2, 3, 4); s.add(l, new THREE.HemisphereLight('#dfe9f7', '#a58a68', 1.5)); this.cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20); this.rt = new THREE.WebGLRenderTarget(160, 160, { samples: 4 }); this.buf = new Uint8Array(160 * 160 * 4); this.lut = Uint8Array.from({ length: 256 }, (_, i) => 255 * Math.pow(i / 255, 1 / 2.2)); }
  /** cb(dataURL) сразу или позже */
  get(look, cb) { const k = JSON.stringify({ ...look, name: 0, id: 0, face: look.face ? look.face.length + look.face.slice(-40) : 0 }); if (this.map.has(k)) return cb(this.map.get(k)); const e = this.q.find((q) => q.k === k); if (e) e.cb.push(cb); else this.q.push({ k, look, cb: [cb] }); }
  tick() {
    const e = this.q[0]; if (!e) return; if (!e.av) { e.av = new Avatar(e.look, 0, { plain: true }); e.av.shadow.visible = false; e.av.pose({ hL: 0, hR: 0, kL: 0, kR: 0, sL: 0, sR: 0, eL: 0, eR: 0, rL: 0.05, rR: 0.05, pitch: 0, roll: 0, twist: 0, hy: 0, hp: 0, bob: 0 }); e.wait = e.look.face ? 6 : 1; const r = this.eng.r; this.scene.add(e.av.root); r.setRenderTarget(this.rt); r.compileAsync(this.scene, this.cam).then(() => (e.hot = true)); r.setRenderTarget(null); return; } if (!e.hot || e.wait-- > 0) return; this.q.shift();
    const r = this.eng.r, h = 1.56 * e.look.tall; e.av.root.rotation.y = 0.24; this.cam.position.set(0, h + 0.05, 2.15); this.cam.lookAt(0, h - 0.02, 0); const c = new THREE.Color(), a = r.getClearAlpha(); r.getClearColor(c); r.setClearColor('#cfe0da', 1); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); r.readRenderTargetPixels(this.rt, 0, 0, 160, 160, this.buf); r.setRenderTarget(null); r.setClearColor(c, a);
    const v = document.createElement('canvas'); v.width = v.height = 160; const g = v.getContext('2d'), im = g.createImageData(160, 160); for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) { const s = ((159 - y) * 160 + x) * 4, d = (y * 160 + x) * 4; for (let i = 0; i < 3; i++) im.data[d + i] = this.lut[this.buf[s + i]]; im.data[d + 3] = 255; } g.putImageData(im, 0, 0); const url = v.toDataURL('image/webp', 0.9); this.map.set(e.k, url); e.av.dispose(); e.cb.forEach((f) => f(url));
  }
}
