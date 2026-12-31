// Вышибалы: спортзал, мячи, маты вместо укрытий.
import { THREE } from './engine.js';
import { Batch, M4, flat, mat, mesh, put, white } from './kit.js';
import { Movers } from './common.js';
import { gym } from './sumo.js';
import { BR, D, MATS, TALL, W } from '../modes/dodge.sim.js';
export default {
  mood: { sun: [-0.72, 0.5, 0.32], sunCol: '#fff0d6', sunI: 4, env: 0.55, hemi: ['#e2ecfa', '#a97c50', 0.8], fog: '#dcdfda', fogR: [45, 120], span: 18, at: [0, 0, 0], sky: false, bg: '#3a3833', exp: 0.93 },
  build(c) {
    const { scene, fx } = c, b = new Batch(); gym(scene, W, D, TALL);
    MATS.forEach(([x, z, w, h, d, ry], i) => { const n = d > 1 ? 1 : 2; for (let k = 0; k < n; k++) b.box(mat('cloth', { size: 0.7 }), x, h / 2, z + 0, w, h, d, { ry, r: 0.12, c: i === 4 ? '#ee8a2c' : ['#2f6fc4', '#3f7fd0'][i % 2] }); b.box(flat('#f2f3f2'), x, h * 0.5, z, w + 0.02, 0.12, d + 0.02, { ry }); }); b.build(scene);
    const mv = new Movers(scene, c.objs, (k, n) => put(scene, 'football', Array.from({ length: n }, () => M4(0, -50, 0)), { dyn: true, mid: true, fit: [1, BR * 2] })), hot = new THREE.InstancedMesh(white(new THREE.SphereGeometry(BR * 1.35, 16, 12)), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(1.8), transparent: true, opacity: 0.4, depthWrite: false }), 8); hot.frustumCulled = false; scene.add(hot); const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    return {
      dust: '#e0d2b8',
      update() { const g = c.s.g, on = g.hv ?? ''; for (const [id, a] of c.actors) a.mode = on[c.idx(id)] === '1' ? 'carry' : 'walk'; mv.update(c.objs); c.objs.forEach((o, i) => { const h = g.hot?.[i] === '1'; hot.setMatrixAt(i, h ? M4(o.x, o.y, o.z) : zero); if (h) fx.burst(o.x, o.y, o.z, { n: 1, c: '#ffd0a0', sp: 0.1, up: 0, size: 0.45, life: 0.25, a: 0.4, grow: 0.3 }); }); hot.instanceMatrix.needsUpdate = true; },
      ev(m) { if (m.k === 'take') c.play('got', c.mine(m.id) ? 0.8 : 0.25); if (m.k === 'throw') { c.play('kick', c.mine(m.id) ? 1 : 0.5, 0.05); if (c.mine(m.id)) c.eng.shake(0.18); } if (m.k === 'hit' && c.mine(m.id)) c.big('Попали!'); },
    };
  },
};
