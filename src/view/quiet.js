// Завуч не видит: длинный школьный коридор. Завуч в конце: спиной, оборачивается, смотрит.
import { THREE, patch } from './engine.js';
import { Batch, M4, box, canvasTex, cyl, flat, glow, mat, mesh, put, white } from './kit.js';
import { decal, door, lampOn, lockers, outside, plant, room, textTex } from './common.js';
import { waves } from './school.js';
import { Avatar } from './avatar.js';
import { COVER, EYE, FIN, L, START, TALL, W } from '../modes/quiet.sim.js';
export default {
  mood: { sun: [-0.72, 0.5, 0.3], sunCol: '#fff0d8', sunI: 3.9, env: 0.6, hemi: ['#e6eefa', '#b0a08c', 0.85], fog: '#dbe3e6', fogR: [50, 130], span: 19, at: [0, 0, 0], sky: false, bg: '#c9d3d8', exp: 0.92 },
  build(c) {
    const { scene, fx } = c, b = new Batch(), Z = -L / 2; room(scene, { w: W, d: L, h: TALL, floor: mat('tiles', { size: 2.4 }), bays: 15, win: 'l', top: 4.2, doors: [], lamps: 5 });
    for (let z = START + 1; z > Z + 14; z -= 9.6) { lockers(b, M4(W / 2, 0, z, -Math.PI / 2), 9, 0, { seed: Math.round(z) & 3 }); door(b, W / 2 - 0.03, z - 4.7, -Math.PI / 2); const s = mesh(scene, new THREE.PlaneGeometry(0.62, 0.3), patch(new THREE.MeshStandardMaterial({ map: textTex(String(200 + Math.round(START - z)), { w: 128, h: 64, size: 50, bg: '#16294a' }), roughness: 0.4 })), W / 2 - 0.05, 2.75, z - 4.7, { cast: false, ry: -Math.PI / 2 }); s.receiveShadow = true; }
    // оранжевые плитки дорожкой, старт и финиш
    for (let i = 0; i < 46; i++) { const x = ((i * 7) % 11) - 5, z = START - 4 - ((i * 53) % 100) * 0.55; b.box(flat('#ee9a48', { roughness: 0.45 }), x * 1.2, 0.004, z, 0.6, 0.01, 0.6, { noCast: true }); }
    decal(scene, canvasTex(1024, 128, (g) => { for (let i = 0; i < 32; i++) for (let k = 0; k < 4; k++) { g.fillStyle = (i + k) % 2 ? '#16294a' : '#f6f4ea'; g.fillRect(i * 32, k * 32, 32, 32); } }), W, 1.2, 0, FIN + 0.6, { y: 0.008 }); b.box(flat('#e5484d', { roughness: 0.5 }), 0, 0.006, START - 1.2, W, 0.012, 0.16, { noCast: true });
    // столовая за чертой: вывеска, раздача с булочками
    b.box(flat('#ee8a2c', { roughness: 0.5 }), 0, TALL - 0.55, FIN - 0.2, W, 1.1, 0.3); mesh(scene, new THREE.PlaneGeometry(6, 0.95), patch(new THREE.MeshBasicMaterial({ map: textTex('СТОЛОВАЯ', { font: 'Fira Sans Extra Condensed', bg: '#ee8a2c', w: 640, h: 100, size: 92 }), color: new THREE.Color(1.1, 1.1, 1.1) })), 0, TALL - 0.55, FIN - 0.04, { cast: false });
    const st = flat('#cdd2d6', { metalness: 0.92, roughness: 0.3 }), bun = flat('#c47a34', { roughness: 0.4 }); for (const s of [-1, 1]) { b.box(st, s * 5, 0.5, Z + 1.4, 4, 1, 0.9, { r: 0.02 }); for (let i = 0; i < 12; i++) b.add(bun, new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.7, 1), M4(s * 5 - 1.5 + (i % 6) * 0.6, 1.1, Z + 1.2 + ((i / 6) | 0) * 0.42)); } waves(scene, M4(0, 3.2, Z + 0.02), 8, 2, 1.6);
    // укрытия: стенды, кадки, скамейки
    for (const [x, z, w, h, d, k] of COVER) { if (k === 'board') { b.box(flat('#f2f3f2', { roughness: 0.4 }), x, h / 2 + 0.05, z, w, h - 0.1, 0.16, { r: 0.04 }); b.box(flat('#ee8a2c'), x, h, z, w + 0.06, 0.1, 0.2, { r: 0.02 }); for (const s of [-1, 1]) b.box(flat('#8d959b', { metalness: 0.7, roughness: 0.4 }), x + s * (w / 2 - 0.2), 0.05, z, 0.12, 0.1, d); for (const s of [-1, 1]) mesh(scene, new THREE.PlaneGeometry(w - 0.24, h - 0.5), patch(new THREE.MeshStandardMaterial({ map: canvasTex(440, 320, (g, w1, h1) => { g.fillStyle = '#16294a'; g.fillRect(0, 0, w1, h1); g.fillStyle = '#f3c32c'; g.font = '800 58px "Fira Sans Extra Condensed"'; g.fillText(['НЕ БЕГАТЬ!', 'КРУЖКИ', 'ОЛИМПИАДЫ'][Math.abs(z | 0) % 3], 24, 66); for (let i = 0; i < 6; i++) { g.fillStyle = ['#fff', '#ffd9b0', '#cfe6f5'][i % 3]; g.fillRect(24 + (i % 3) * 134, 92 + ((i / 3) | 0) * 108, 118, 92); g.fillStyle = '#8fa3b5'; for (let q = 0; q < 4; q++) g.fillRect(34 + (i % 3) * 134, 106 + ((i / 3) | 0) * 108 + q * 18, 60 + ((i * 17 + q * 23) % 36), 7); } }), roughness: 0.7 })), x, h / 2 + 0.08, z + s * 0.083, { cast: false, ry: s > 0 ? 0 : Math.PI }); }
      if (k === 'tub') { b.box(flat('#f2f3f2', { roughness: 0.5 }), x, 0.4, z, w, 0.8, d, { r: 0.05 }); b.box(flat('#4a3626', { roughness: 1 }), x, 0.81, z, w - 0.16, 0.03, d - 0.16); for (const [u, v] of [[0, 0], [0.3, 0.25], [-0.3, 0.2], [0.1, -0.3]]) plant(b, x + u, 0.62, z + v, (x * 7 + u * 9) | 0, 2.6); }
      if (k === 'bench') { b.box(mat('planks', { size: 0.9 }), x, 0.46, z, w, 0.09, 0.6, { c: '#e8a25a', r: 0.02 }); b.box(mat('planks', { size: 0.9 }), x, 0.76, z - 0.32, w, 0.34, 0.07, { c: '#e8a25a', r: 0.02 }); for (const s of [-1, 1]) b.box(flat('#39424b', { metalness: 0.5, roughness: 0.4 }), x + s * (w / 2 - 0.25), 0.22, z, 0.09, 0.44, 0.56); } }
    b.build(scene); put(scene, 'korean_fire_extinguisher_01', [M4(W / 2 - 0.35, 0, START - 1)], { fit: [1, 0.6] });
    // завуч на возвышении: костюм, указка, большие глаза-фонари над головой
    const boss = new Avatar({ skin: '#e8b98e', hair: 'long', hairColor: '#4a2c1c', top: 'vest', topColor: '#7a1f3a', legs: 'pants', legColor: '#23252b', shoes: '#1a1a1d', tie: true, tall: 1.05, name: 'Завуч' }, 0, { plain: true }); boss.root.scale.setScalar(1.7); boss.root.position.set(EYE[0], 0.7, EYE[2]); scene.add(boss.root); const db = new Batch(); db.box(mat('planks', { size: 0.9 }), EYE[0], 0.35, EYE[2], 3.2, 0.7, 2.4, { c: '#d9a066', r: 0.03 }); db.build(scene);
    const sign = document.createElement('canvas'); sign.width = 256; sign.height = 128; const tx = new THREE.CanvasTexture(sign); tx.colorSpace = THREE.SRGBColorSpace; const sp = mesh(scene, new THREE.PlaneGeometry(3.4, 1.7), patch(new THREE.MeshBasicMaterial({ map: tx, transparent: true, color: new THREE.Color(1.8, 1.8, 1.8) })), 0, 4.75, EYE[2] + 0.4, { cast: false }), draw = (m) => { const g = sign.getContext('2d'); g.clearRect(0, 0, 256, 128); g.fillStyle = ['#2fae5a', '#f0a020', '#e23b3b'][m]; g.beginPath(); g.roundRect(4, 4, 248, 120, 24); g.fill(); g.fillStyle = '#fff'; g.font = '900 76px "Fira Sans Extra Condensed"'; g.textAlign = 'center'; g.fillText(['БЕГИ', 'СТОП', 'ЗАМРИ'][m], 128, 90); tx.needsUpdate = true; }; draw(0);
    const beam = mesh(scene, new THREE.ConeGeometry(W * 0.62, L - 8, 40, 1, true).translate(0, -(L - 8) / 2, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }), EYE[0], EYE[1], EYE[2] + 0.6, { cast: false }); beam.frustumCulled = false; beam.scale.y = 0.42;
    let t = 0, yaw = Math.PI, m0 = -1; const pose = { x: 0, y: 0.87, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, f: 1 };
    return {
      dust: '#dfe6e8',
      update(dt) { t += dt; const m = c.s.g.m ?? 0; if (m !== m0) { m0 = m; draw(m); } const to = m === 0 ? Math.PI : m === 1 ? Math.PI * 0.45 : 0; yaw += (to - yaw) * Math.min(1, dt * (m === 2 ? 16 : 6)); boss.update(dt, pose); boss.root.position.set(EYE[0], 0.7, EYE[2]); boss.root.rotation.y = yaw + (m === 2 ? Math.sin(t * 2.4) * 0.35 : 0); boss.root.scale.setScalar(1.7); beam.material.opacity += ((m === 2 ? 0.11 + Math.sin(t * 9) * 0.02 : 0) - beam.material.opacity) * Math.min(1, dt * 14); sp.scale.setScalar(m === 2 ? 1.06 + Math.sin(t * 12) * 0.04 : 1); },
      ev(m) {
        if (m.k === 'eye') { if (m.m === 1) c.play('tick', 1); if (m.m === 2) { c.play('whistle'); c.eng.shake(0.22); } if (m.m === 0) c.play('got', 0.5); }
        if (m.k === 'caught') { fx.burst(m.x, m.y, m.z, { n: 26, c: ['#ff5a4a', '#ffd23e', '#fff'], sp: 3, up: 3, size: 0.2, life: 0.6, kind: 2, a: 1 }); c.play('out', c.mine(m.id) ? 1 : 0.3); if (c.mine(m.id)) { c.big('Завуч увидел! На старт'); c.eng.flash = 0.35; } }
        if (m.k === 'fin') { fx.confetti(m.x, 1.8, m.z, 50); c.play(c.mine(m.id) ? 'win' : 'lap'); if (c.mine(m.id)) c.big('Успел!'); }
      },
      dispose() { boss.dispose(); },
    };
  },
};
