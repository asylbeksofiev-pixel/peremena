// Примерочная: школьный коридор, где выбирают себя. И портреты для списков.
import { THREE } from './engine.js';
import { Batch, M4, flat, ground, mat, put } from './kit.js';
import { Avatar } from './avatar.js';
import { door, lockers, plant } from './common.js';
export function stage(eng) {
  const scene = new THREE.Scene(), b = new Batch(), pl = mat('plaster', { size: 3 });
  const light = () => eng.mood(scene, { sun: [-0.55, 0.62, 0.75], sunCol: '#fff0d8', sunI: 3.1, env: 0.55, sky: false, bg: '#dfe6e8', fog: '#dfe6e8', fogR: [20, 60], span: 7, hemi: ['#eaf1fa', '#b9a98f', 0.9], exp: 0.95 }); light();
  ground(scene, mat('tiles', { size: 2.4 }), 24, 14, 0, 0, 1); b.box(pl, 0, 2.9, -3.1, 24, 2.9, 0.2, { c: '#eef1f1' }); b.box(pl, 0, 0.72, -3.1, 24, 1.44, 0.2, { c: '#b9d5e4' }); b.box(flat('#ee8a2c'), 0, 1.45, -2.99, 24, 0.07, 0.03); b.box(flat('#f4f5f3'), 0, 0.08, -2.97, 24, 0.16, 0.05);
  lockers(b, M4(-1.6, 0, -3, 0), 13, 0, { seed: 1 }); lockers(b, M4(6.4, 0, -3, 0), 7, 0, { seed: 2 }); door(b, 3.45, -2.98, 0); plant(b, 4.55, 0, -2.5, 3, 2); b.build(scene); put(scene, 'painted_wooden_bench', [M4(-3.4, 0, -2.1)], { fit: [0, 1.9] });
  const st = { av: null, spin: 0.35, t: 0, scene, light, exp: eng.exp, vig: eng.vig, tint: eng.tint };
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
