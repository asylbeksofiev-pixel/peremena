// Конструктор мира: материалы с фотофактурой, склейка деталей, модели, деревья, трава, окна с комнатами.
import { THREE, U, patch } from './engine.js';
import { rng } from '../sim/phys.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const M4 = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s));

// ---------- фактуры
const TL = new THREE.TextureLoader(), texs = new Map();
export const wait = []; // всё, что надо дождаться до первого кадра
const phone = matchMedia('(pointer: coarse)').matches, half = (t) => { if (!phone || t.image.width <= 512) return; const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(t.image, 0, 0, 512, 512); t.image = c; }; // телефону хватает 512: вчетверо меньше памяти
const load = (name, tag) => {
  const k = name + tag; if (texs.has(k)) return texs.get(k);
  let done; wait.push(new Promise((r) => (done = r)));
  const t = TL.load(`assets/tex/${name}_${tag}.webp`, (t) => { half(t); done(); }, undefined, done); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = tag === 'd' ? 4 : 2; if (tag === 'd') t.colorSpace = THREE.SRGBColorSpace; texs.set(k, t); return t;
};
const SIZE = { asphalt: 3, road: 3, brick: 1.6, plaster: 2.5, grass: 2.4, pavers: 2, concrete: 3, floor: 2.2, tatami: 1.9, track: 1.6, planks: 1.6, tiles: 2.4, iron: 1.6, metal: 2.2, cloth: 0.5, denim: 0.5, snow: 3, bark: 1 };
const NORM = { cloth: [1, 1.315, 1.571], planks: [4, 4.4, 5.2], plaster: [1.55, 1.7, 1.75], tiles: [2.3, 2.6, 2.7], concrete: [1.8, 2, 2.6], snow: [1.8, 1.8, 1.8] }; // выравнивает тёмные фото, чтобы заданный цвет был настоящим цветом
const mats = new Map();
const cuts = new Map();
/** та же картинка с другим шагом плитки. version, а не needsUpdate: иначе картинка уходила бы в видеопамять заново при каждой копии */
const sized = (t, size) => { if (size === 1) return t; const k = t.uuid + size; if (!cuts.has(k)) { const c = t.clone(); c.repeat.setScalar(1 / size); c.version = 1; cuts.set(k, c); } return cuts.get(k); };
/** готовая картинка с плавными пятнами: в шейдере один взгляд в неё вместо десятков синусов на каждую точку */
let spotsT; const spots = () => { if (spotsT) return spotsT; const n = 256, r = rng(5), d = new Uint8Array(n * n * 4); for (const [ch, cell] of [[0, 32], [1, 32], [2, 32]]) { const k = n / cell, g = Float32Array.from({ length: k * k }, () => r()); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / cell, v = y / cell, i = u | 0, j = v | 0, e = (t) => t * t * (3 - 2 * t), a = e(u - i), b = e(v - j), q = (p, w) => g[(w % k) * k + (p % k)]; d[(y * n + x) * 4 + ch] = 255 * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b); } } spotsT = new THREE.DataTexture(d, n, n); spotsT.wrapS = spotsT.wrapT = THREE.RepeatWrapping; spotsT.magFilter = THREE.LinearFilter; spotsT.minFilter = THREE.LinearMipmapLinearFilter; spotsT.generateMipmaps = true; spotsT.needsUpdate = true; return spotsT; };
/** материал с фактурой: цвет, рельеф, шероховатость, затенение щелей. UV у деталей в метрах, размер берётся из SIZE */
export function mat(name, o = {}) {
  const key = name + JSON.stringify(o); if (mats.has(key)) return mats.get(key);
  const { size = SIZE[name], n = 1, gain = 1, phys, macro, ...rest } = o, blend = ['asphalt', 'grass', 'snow', 'road', 'concrete'].includes(name) && macro !== false, one = (t) => sized(t, size);
  const M = phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial, arm = one(load(name, 'a'));
  const m = new M({ map: one(load(name, 'd')), normalMap: one(load(name, 'n')), roughnessMap: arm, aoMap: arm, metalnessMap: ['iron', 'metal'].includes(name) ? arm : null, metalness: ['iron', 'metal'].includes(name) ? 1 : 0, roughness: 1, vertexColors: true, ...rest });
  m.normalScale.setScalar(n); if (gain !== 1) m.color.multiplyScalar(gain); if (NORM[name]) { const [r, g, b] = NORM[name]; m.color.r *= r; m.color.g *= g; m.color.b *= b; } m.userData.keep = true;
  patch(m, macro === false ? null : (s) => { s.uniforms.uSpots = { value: spots() }; // крупные пятна поверх повторяющейся плитки: повтор не виден
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vWp = (modelMatrix * q).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform sampler2D uSpots;`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 p = vWp.xz + vWp.y * 0.7; float a = texture2D(uSpots, p * 0.02875).r * 0.6 + texture2D(uSpots, p * 0.08875 + 0.3).g * 0.4; ' + (blend ? 'vec3 t2 = texture2D(map, mat2(0.8, 0.6, -0.6, 0.8) * vMapUv * 0.61 + 0.37).rgb * diffuse; diffuseColor.rgb = mix(diffuseColor.rgb, t2, smoothstep(0.35, 0.65, texture2D(uSpots, p * 0.04625 + 0.6).b) * 0.85); ' : '') + 'diffuseColor.rgb *= 0.78 + 0.44 * a; }');
  }, macro === false ? 'fog' : blend ? 'macro2' : 'macro');
  mats.set(key, m); return m;
}
/** однотонный материал */
export const flat = (color, o = {}) => { const key = 'flat' + color + JSON.stringify(o); if (mats.has(key)) return mats.get(key); const { phys, ...rest } = o, m = new (phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ color, roughness: 0.6, vertexColors: !rest.transparent, ...rest }); if (rest.emissive) m.emissive = new THREE.Color(rest.emissive); m.userData.keep = true; if (Object.keys(rest).every((k) => FLAT.has(k))) { const c = m.color.clone(), e = m.emissiveIntensity * (rest.emissive ? 1 : 0); if (e) c.copy(m.emissive); m.userData.flat = { c, r: m.roughness * (phys ? 0.75 : 1), m: m.metalness, e }; } mats.set(key, patch(m)); return m; };
const FLAT = new Set(['roughness', 'metalness', 'emissive', 'emissiveIntensity', 'clearcoat', 'clearcoatRoughness']);
/** все однотонные детали рисуются одним материалом: цвет, шероховатость, металл и свечение лежат в вершинах */
let paintM; export const paint = () => (paintM ??= patch(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1 }), { userData: { keep: true } }), (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 pbr; varying vec3 vPbr;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPbr = pbr;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPbr;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPbr.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPbr.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vPbr.z;');
}, 'paint'));
export const glow = (color, k = 2.5, o = {}) => patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), ...o }));

export function canvasTex(w, h, draw, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (!o.linear) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 6; t.userData.own = !o.keep; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

// ---------- геометрия
/** раскладывает UV в метрах по граням, чтобы кирпич был кирпичом на любой детали */
export function meters(g) { const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); if (ay > ax && ay > az) { u[i * 2] = p.getX(i); u[i * 2 + 1] = p.getZ(i); } else if (ax > az) { u[i * 2] = p.getZ(i); u[i * 2 + 1] = p.getY(i); } else { u[i * 2] = p.getX(i); u[i * 2 + 1] = p.getY(i); } } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; }
export const box = (w, h, d, r = 0) => (r ? new THREE.RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d));
export const cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
const tint = new THREE.Color(), boxes = new Map(), sameBox = (w, h, d, r = 0) => { const k = [w, h, d, r].map((v) => v.toFixed(3)).join(); if (!boxes.has(k)) { if (boxes.size > 900) boxes.clear(); boxes.set(k, box(w, h, d, r)); } return boxes.get(k); };
/** копит детали и склеивает по материалам: сотни деталей рисуются несколькими вызовами */
export class Batch {
  constructor() { this.m = new Map(); }
  /** ao: затемнение книзу, как грязь и тень у основания */
  add(material, geo, m4, o = {}) {
    const f = material.userData.flat; if (f) material = paint(); let g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m4) g.applyMatrix4(m4); if (!o.uv) meters(g);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count, c = new Float32Array(n * 3); tint.set(o.c ?? '#fff'); if (f) { tint.multiply(f.c); const q = new Float32Array(n * 3); for (let i = 0; i < n; i++) { q[i * 3] = f.r; q[i * 3 + 1] = f.m; q[i * 3 + 2] = f.e; } g.setAttribute('pbr', new THREE.BufferAttribute(q, 3)); } g.computeBoundingBox(); const y0 = g.boundingBox.min.y, h = Math.max(0.01, g.boundingBox.max.y - y0);
    for (let i = 0; i < n; i++) { const k = o.ao ? 1 - o.ao * (1 - Math.min(1, (g.attributes.position.getY(i) - y0) / Math.min(h, o.aoH ?? h))) : 1; c[i * 3] = tint.r * k; c[i * 3 + 1] = tint.g * k; c[i * 3 + 2] = tint.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const id = material.uuid + (o.noCast ? 'n' : ''); if (!this.m.has(id)) this.m.set(id, { material, list: [], cast: !o.noCast }); this.m.get(id).list.push(g); return this;
  }
  box(material, x, y, z, w, h, d, o = {}) { return this.add(material, sameBox(w, h, d, o.r), M4(x, y, z, o.ry, 1, o.rx, o.rz), o); }
  build(parent) { const out = []; for (const { material, list, cast } of this.m.values()) { const q = new THREE.Mesh(THREE.mergeGeometries(list), material); q.castShadow = cast; q.receiveShadow = true; parent.add(q); out.push(q); list.forEach((g) => g.dispose()); } this.m.clear(); return out; }
}
/** plane и ящики без склейки получают белые цвета вершин, иначе материал с vertexColors чёрный */
export function white(g) { if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; }
export function mesh(parent, g, m, x = 0, y = 0, z = 0, o = {}) { const q = new THREE.Mesh(white(g), m); q.position.set(x, y, z); q.castShadow = o.cast ?? true; q.receiveShadow = o.receive ?? true; if (o.ry) q.rotation.y = o.ry; parent.add(q); return q; }
export function ground(parent, material, w, d, y = 0, x = 0, z = 0) { const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2); g.translate(x, 0, z); meters(g); return mesh(parent, g, material, 0, y, 0, { cast: false }); }
export function inst(parent, geo, material, list, o = {}) { const q = new THREE.InstancedMesh(white(geo), material, Math.max(1, list.length)); list.forEach((m, i) => q.setMatrixAt(i, m)); q.count = list.length; q.castShadow = o.cast ?? true; q.receiveShadow = o.receive ?? true; if (o.colors) o.colors.forEach((c, i) => q.setColorAt(i, tint.set(c))); q.computeBoundingSphere(); parent.add(q); return q; }

// ---------- модели (Poly Haven, CC0)
/** в файле football.glb лежат два мяча рядом: оставляем правый и поправляем габариты */
function half1(geo, bb) { const p = geo.attributes.position, x = (bb.min.x + bb.max.x) / 2, idx = geo.index.array, out = []; for (let i = 0; i < idx.length; i += 3) if (p.getX(idx[i]) > x) out.push(idx[i], idx[i + 1], idx[i + 2]); geo.setIndex(out); bb.makeEmpty(); const v = V(); for (const i of out) bb.expandByPoint(v.fromBufferAttribute(p, i)); }
const models = new Map(), GL = new THREE.GLTFLoader();
export function model(name) {
  if (!models.has(name)) { const p = GL.loadAsync(`assets/models/${name}.glb`).then((g) => { const parts = []; g.scene.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(g.scene); g.scene.traverse((o) => { if (!o.isMesh) return; const geo = o.geometry.clone(); for (const k of Object.keys(geo.attributes)) { const a = geo.attributes[k]; if (a.normalized || a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array)) { const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j); geo.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); } } geo.applyMatrix4(o.matrixWorld); if (name === 'football') half1(geo, bb); geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); geo.userData.keep = true; const m = o.material; m.userData.keep = true; if (m.transparent || m.alphaTest) { m.alphaTest = 0.4; m.transparent = false; m.side = THREE.DoubleSide; } patch(m); parts.push({ geo, m }); }); return { parts, size: bb.getSize(V()) }; }); models.set(name, p); wait.push(p.catch(() => 0)); }
  return models.get(name);
}
const baked = new Map();
/** fit: [ось 0..2, размер в метрах]; mid: центр в середине, как у физического тела */
const bake = (name, parts, size, { fit, mid }) => { if (!fit && !mid) return parts; const k = name + fit + mid; if (!baked.has(k)) { const f = fit ? fit[1] / size.getComponent(fit[0]) : 1; baked.set(k, parts.map((p) => { const geo = p.geo.clone(); if (mid) geo.translate(0, -size.y / 2, 0); geo.scale(f, f, f); geo.userData.keep = true; return { geo, m: p.m }; })); } return baked.get(k); };
/** ставит копии модели; list: матрицы. Возвращает группу, которая наполнится, когда модель скачается */
export function put(parent, name, list, o = {}) {
  const g = new THREE.Group(); parent.add(g);
  model(name).then(({ parts, size }) => { for (const p of bake(name, parts, size, o)) { const q = new THREE.InstancedMesh(p.geo, p.m, list.length); list.forEach((m, i) => q.setMatrixAt(i, m)); q.castShadow = o.cast ?? true; q.receiveShadow = true; q.computeBoundingSphere(); if (o.dyn) q.frustumCulled = false; g.add(q); } g.userData.ready = true; o.done?.(g); }).catch((e) => console.warn('модель', name, e.message)); return g;
}
export function setInst(group, i, m) { for (const q of group.children) { q.setMatrixAt(i, m); q.instanceMatrix.needsUpdate = true; } }

// ---------- окна: за стеклом настоящая по перспективе комната (interior mapping), в стекле отражается небо
let winM; export function windowMat() {
  if (winM) return winM;
  winM = new THREE.MeshStandardMaterial({ color: '#05070a', roughness: 0.07, metalness: 0, envMapIntensity: 2.6 }); winM.userData.keep = true;
  return patch(winM, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying vec3 vR; varying vec4 vH;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ mat4 M = modelMatrix;\n#ifdef USE_INSTANCING\n M = M * instanceMatrix;\n#endif\n vec3 X = M[0].xyz, Y = M[1].xyz; float w = length(X), h = length(Y); vec3 N = normalize(cross(X, Y)), e = (M * vec4(position, 1.0)).xyz - cameraPosition; vP = uv * 2.0 - 1.0; vR = vec3(dot(e, X / w) / (w * 0.5), dot(e, Y / h) / (h * 0.5), -dot(e, N) / 1.9); vec3 o = M[3].xyz; vH = fract(sin(vec4(dot(o, vec3(12.98, 78.2, 37.7)), dot(o, vec3(39.3, 11.1, 83.1)), dot(o, vec3(73.1, 52.2, 9.1)), dot(o, vec3(23.4, 97.3, 61.7)))) * 4375.85); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying vec3 vR; varying vec4 vH;')
      .replace('#include <emissivemap_fragment>', `{ vec3 d = vR, id = 1.0 / d, p = vec3(vP, -1.0), k = abs(id) - p * id; float t = min(min(k.x, k.y), k.z); vec3 q = p + t * d;
        vec3 wall = mix(vec3(0.62, 0.56, 0.44), mix(vec3(0.40, 0.55, 0.50), vec3(0.55, 0.60, 0.68), vH.y), vH.x); vec3 c = wall;
        if (t == k.y) c = d.y > 0.0 ? vec3(0.75) + step(abs(q.x), 0.28) * step(abs(fract(q.z * 1.1) - 0.5), 0.33) * 2.2 : vec3(0.35, 0.23, 0.14); // потолок с лампами и пол
        else if (t == k.z) { c = wall * 0.95; vec2 b = abs(q.xy - vec2(vH.z - 0.5, 0.05)); if (b.x < 0.55 && b.y < 0.36) c = b.x > 0.51 || b.y > 0.32 ? vec3(0.4, 0.26, 0.15) : vec3(0.06, 0.16, 0.12) + 0.05 * step(0.6, fract(q.x * 9.0 + sin(q.y * 21.0))); if (q.y < -0.45) c *= 0.55; } // доска у задней стены
        else c *= 0.8 - 0.25 * step(0.35, abs(fract(q.z * 1.4) - 0.5)) * step(q.y, -0.2);
        float lit = vH.w > 0.45 ? 1.0 : 0.16; vec3 inner = c * lit * vec3(1.0, 0.84, 0.6) * (0.62 - 0.22 * q.z);
        float cw = 0.12 + 0.5 * vH.z * vH.y; if (abs(vP.x) > 1.0 - cw) inner = mix(vec3(0.75, 0.68, 0.55), vec3(0.5, 0.62, 0.6), vH.x) * (0.5 + 0.35 * sin(vP.x * 60.0)) * (0.35 + 0.5 * lit); // шторы
        totalEmissiveRadiance += inner * 0.85; }\n#include <emissivemap_fragment>`);
  }, 'window');
}

// ---------- зелень
const leafTex = () => canvasTex(256, 256, (g) => { const r = rng(5); for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 96, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, s = 15 + r() * 13; g.save(); g.translate(x, y); g.rotate(r() * 6.28); const v = 150 + r() * 105; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.75, -s * 0.2, 0, s); g.quadraticCurveTo(-s * 0.75, -s * 0.2, 0, -s); g.fill(); g.strokeStyle = 'rgba(70,60,40,.5)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -s); g.lineTo(0, s); g.stroke(); g.restore(); } }, { keep: true });
let leafM; const leafMat = () => (leafM ??= patch(Object.assign(new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75, vertexColors: true, envMapIntensity: 0.7 }), { userData: { keep: true } }), (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 o = position;\n#ifdef USE_INSTANCING\n o = (instanceMatrix * vec4(position, 1.0)).xyz;\n#endif\n transformed += vec3(sin(uTime * 1.7 + o.x * 0.9 + o.z), sin(uTime * 2.3 + o.x * 1.7) * 0.5, cos(uTime * 1.4 + o.z * 1.1)) * 0.045 * smoothstep(1.5, 4.0, position.y); }');
  // лист просвечивает на солнце
  s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uSunCol * 0.16 * (0.4 + 0.6 * pow(max(dot(normalize(vFogW), uSunDir), 0.0), 3.0));');
}, 'leaf'));
function treeGeo(seed, colors) {
  const r = rng(seed), wood = [], leaves = [], tips = [];
  const limb = (p, dir, len, rad, depth) => {
    const e = p.clone().addScaledVector(dir, len), g = new THREE.CylinderGeometry(rad * 0.62, rad, len * 1.06, depth > 2 ? 9 : 6, 1); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir)); g.translate(p.x, p.y, p.z); wood.push(g);
    if (depth <= 1) tips.push([e, depth]); if (!depth) return;
    const n = depth > 2 ? 4 : 3; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r() * 1.3, up = 0.55 + r() * 0.5, q = V(Math.cos(a), up, Math.sin(a)).normalize().lerp(dir, 0.35).normalize(); limb(p.clone().addScaledVector(dir, len * (0.62 + r() * 0.38)), q, len * (0.62 + r() * 0.16), rad * 0.56, depth - 1); }
  };
  limb(V(0, -0.1, 0), V((r() - 0.5) * 0.12, 1, (r() - 0.5) * 0.12).normalize(), 2.1, 0.19, 3);
  const mid = V(0, 3.9, 0), P = [], N = [], T = [], C = [], c = new THREE.Color();
  for (const [e] of tips) for (let k = 0; k < 5; k++) {
    const o = e.clone().add(V((r() - 0.5) * 1.1, (r() - 0.35) * 0.9, (r() - 0.5) * 1.1)), s = 0.5 + r() * 0.35, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 6.28, r() * 3)), n = o.clone().sub(mid).normalize(); n.y += 0.25; n.normalize();
    c.set(colors[(r() * colors.length) | 0]).multiplyScalar(0.65 + 0.45 * Math.min(1, Math.max(0, (o.y - 2) / 4)) + r() * 0.15);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const v = V(x * s, y * s, 0).applyQuaternion(q).add(o); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); T.push((x + 1) / 2, (y + 1) / 2); C.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const w = THREE.mergeGeometries(wood.map((q) => q.toNonIndexed())); return { wood: white(w), leaves: g };
}
const AUTUMN = [['#d99a2b', '#e0b040', '#c97a22', '#a9a03a'], ['#b5552a', '#c96a28', '#d98a2e', '#9a4a26'], ['#7f9438', '#98a63c', '#c2a83a', '#6d8434']];
export function trees(parent, list, kinds = AUTUMN) { kinds.forEach((cols, k) => { const t = list.filter((_, i) => i % kinds.length === k); if (!t.length) return; const g = treeGeo(11 + k * 7, cols), ms = t.map(([x, z, s], i) => M4(x, 0, z, i * 2.1 + k, s)); inst(parent, g.wood, mat('bark', { size: 0.5 }), ms); inst(parent, g.leaves, leafMat(), ms); }); }
let grassM; export function grass(parent, spots, n, seed = 3) { // spots(r) -> [x, z] или null
  if (!grassM) { grassM = patch(new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, vertexColors: true, envMapIntensity: 0.6 }), (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 o = instanceMatrix[3].xyz; float w = sin(uTime * 1.9 + o.x * 0.5 + o.z * 0.35) + 0.5 * sin(uTime * 4.1 + o.x * 2.0); transformed.xz += vec2(0.09, 0.05) * w * position.y * position.y * 6.0; }'); }, 'grass'); grassM.userData.keep = true; }
  const P = [], N = [], C = []; const r0 = rng(9); for (let b = 0; b < 6; b++) { const a = r0() * 6.28, x = (r0() - 0.5) * 0.2, z = (r0() - 0.5) * 0.2, h = 0.13 + r0() * 0.16, w = 0.013, lx = Math.cos(a) * 0.07, lz = Math.sin(a) * 0.07; for (const [px, py, pz, k] of [[x - Math.sin(a) * w, 0, z + Math.cos(a) * w, 0.35], [x + Math.sin(a) * w, 0, z - Math.cos(a) * w, 0.35], [x + lx, h, z + lz, 1.1]]) { P.push(px, py, pz); N.push(lx * 2, 1, lz * 2); C.push(k, k, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const r = rng(seed), ms = [], cs = [], pal = ['#7d8f3a', '#94993f', '#b3a24a', '#6c8236', '#a58d44']; for (let i = 0; i < n; i++) { const p = spots(r); if (p) { ms.push(M4(p[0], 0, p[1], r() * 6.28, 0.8 + r() * 0.9)); cs.push(pal[(r() * 5) | 0]); } }
  const q = inst(parent, g, grassM, ms, { cast: false, colors: cs }); return q;
}
