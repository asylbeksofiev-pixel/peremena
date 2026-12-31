// Рендер: свет, небо, туман, пост-обработка, камера, авто-качество.
import * as THREE from '../../vendor/three.js';
export { THREE };
export const U = { time: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, fogY: { value: 0.16 } };

// Туман по высоте: гуще у земли и теплее в сторону солнца. Меняем кусок шейдера, общий для всех материалов.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogW;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vFogW = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying float vFogDepth; varying vec3 vFogW; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uFogY;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 float fD = smoothstep(fogNear, fogFar, vFogDepth); float fH = exp(-max(vFogW.y + cameraPosition.y, 0.0) * uFogY);
 float fA = clamp(fD * (0.35 + 0.65 * fH), 0.0, 1.0); float fS = pow(max(dot(normalize(vFogW), uSunDir), 0.0), 6.0);
 gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uSunCol * fS * 0.55, fA);
#endif`;
Object.assign(THREE.UniformsLib.fog, { uSunDir: U.sun, uSunCol: U.sunCol, uFogY: U.fogY });
for (const k of ['standard', 'physical', 'basic', 'lambert', 'phong', 'points', 'sprite']) if (THREE.ShaderLib[k]) Object.assign(THREE.ShaderLib[k].uniforms, { uSunDir: U.sun, uSunCol: U.sunCol, uFogY: U.fogY });
/** все изменённые материалы проходят здесь, чтобы общие величины были одними и теми же объектами */
export function patch(m, f, key) {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { old?.call(m, s, r); Object.assign(s.uniforms, { uSunDir: U.sun, uSunCol: U.sunCol, uFogY: U.fogY, uTime: U.time }); f?.(s); };
  m.customProgramCacheKey = () => key ?? 'fog'; return m;
}

const FINAL = {
  uniforms: { tDiffuse: { value: null }, uExp: { value: 1 }, uBlur: { value: 0 }, uVig: { value: 0.34 }, uSat: { value: 1.1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uFlash: { value: 0 }, uAsp: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uExp, uBlur, uVig, uSat, uFlash, uAsp; uniform vec3 uTint;
  vec3 fit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
  vec3 aces(vec3 c){ const mat3 A = mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777); const mat3 B = mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602); return clamp(B * fit(A * (c / 0.6)), 0.0, 1.0); }
  void main(){ vec2 d = vUv - 0.5; vec3 c = texture2D(tDiffuse, vUv).rgb;
    if (uBlur > 0.001) { float r = dot(d, d); for (int i = 1; i < 8; i++) c += texture2D(tDiffuse, vUv - d * uBlur * r * float(i) * 0.11).rgb; c /= 8.0; } // смаз от скорости: края тянутся, середина резкая
    c = aces(c * uExp); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.18) * mix(vec3(1.0), uTint, 0.5 + 0.5 * l);
    c *= 1.0 - uVig * smoothstep(0.18, 0.95, length(d * vec2(min(uAsp, 1.4), 1.0)) * 1.35); c += uFlash;
    c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; gl_FragColor = vec4(c, 1.0); }`,
};

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.debug.checkShaderErrors = location.search === '?debug'; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.cam = new THREE.PerspectiveCamera(45, 1, 0.15, 400);
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.035; this.sun.shadow.radius = 2.4;
    this.hemi = new THREE.HemisphereLight('#bcd3f0', '#5b4a3a', 0.4);
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.auto = true; this.q = this.touch ? 0 : 1; this.scale = this.touch ? 0.8 : 1; this.ft = 16; this.trauma = 0; this.shakeK = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1; this.blur = 0; this.flash = 0; this.t = 0;
    const saved = localStorage.getItem('prmn-q'); if (saved !== null && saved !== 'auto') { this.q = +saved; this.auto = false; this.scale = 1; }
    addEventListener('resize', () => this.size()); this.build();
  }
  async sky() { // фото неба для глаз и HDR того же неба для света и отражений
    const [hdr, jpg] = await Promise.all([new THREE.HDRLoader().loadAsync('assets/sky/sky.hdr'), new THREE.TextureLoader().loadAsync('assets/sky/sky.webp')]);
    hdr.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose();
    jpg.colorSpace = THREE.SRGBColorSpace; jpg.generateMipmaps = false; jpg.minFilter = THREE.LinearFilter; jpg.wrapS = THREE.RepeatWrapping;
    this.domeM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: jpg }, rot: { value: 0 }, k: { value: new THREE.Color(1, 1, 1) }, gain: { value: 1 }, uSunDir: U.sun, uSunCol: U.sunCol },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform sampler2D t; uniform float rot, gain; uniform vec3 k, uSunDir, uSunCol; void main(){ vec3 d = normalize(vD); float u = fract(atan(d.z, d.x) / 6.2831853 + 0.5 + rot), v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5; v = clamp((v - 0.46875) / 0.53125, 0.002, 0.998);
        vec3 c = texture2D(t, vec2(u, v)).rgb; c = c * (1.0 + 0.9 * c) * k * gain; float s = max(dot(d, uSunDir), 0.0); c += uSunCol * (pow(s, 900.0) * 30.0 + pow(s, 60.0) * 0.35); gl_FragColor = vec4(c, 1.0); }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(200, 40, 24), this.domeM); this.dome.frustumCulled = false; this.dome.renderOrder = -10;
  }
  /** настроение сцены */
  mood(scene, o) {
    const s = o.sun ?? [-0.62, 0.3, 0.55]; U.sun.value.set(...s).normalize(); U.sunCol.value.set(o.sunCol ?? '#ffb870').multiplyScalar(o.glow ?? 0.7);
    this.sun.color.set(o.sunCol ?? '#ffc98f'); this.sun.intensity = o.sunI ?? 4.2; this.hemi.color.set(o.hemi?.[0] ?? '#a9c4ea'); this.hemi.groundColor.set(o.hemi?.[1] ?? '#6b5540'); this.hemi.intensity = o.hemi?.[2] ?? 0.35;
    const az = Math.atan2(U.sun.value.z, U.sun.value.x), th = 0.66 - az; scene.environment = this.env; scene.environmentIntensity = o.env ?? 0.75; scene.environmentRotation.y = th;
    this.domeM.uniforms.rot.value = (0.66 - az) / (Math.PI * 2); this.domeM.uniforms.k.value.set(o.skyTint ?? '#fff'); this.domeM.uniforms.gain.value = o.skyGain ?? 1.15; if (o.sky !== false) scene.add(this.dome); else scene.background = new THREE.Color(o.bg ?? '#1a1c22');
    scene.fog = new THREE.Fog(o.fog ?? '#c9b79f', o.fogR?.[0] ?? 30, o.fogR?.[1] ?? 150); U.fogY.value = o.fogY ?? 0.09;
    this.span = o.span ?? 24; this.shadowAt = o.at ?? null; scene.add(this.sun, this.sun.target, this.hemi); this.exp = o.exp ?? 1; this.vig = o.vig ?? 0.34; this.tint = o.tint ?? [1.03, 1, 0.96]; this.scene = scene; this.wetPass(); this.fitShadow(true);
  }
  fitShadow(force, at) {
    const p = this.shadowAt ? new THREE.Vector3(...this.shadowAt) : at ?? new THREE.Vector3(), c = this.sun.shadow.camera, s = this.span;
    const size = [1024, 2048, 4096][this.q]; if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    const g = (s * 2) / size * 4; p.set(Math.round(p.x / g) * g, 0, Math.round(p.z / g) * g); // сдвиг по сетке, чтобы край тени не дрожал
    this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(U.sun.value, 70);
    if (force) { Object.assign(c, { left: -s, right: s, top: s, bottom: -s, near: 5, far: 150 }); c.updateProjectionMatrix(); }
  }
  // ---------- пост-обработка
  build() {
    this.comp?.dispose(); this.r.shadowMap.needsUpdate = true;
    const w = 4, h = 4, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: [0, 2, 4][this.q] });
    this.comp = new THREE.EffectComposer(this.r, rt); this.rp = new THREE.RenderPass(new THREE.Scene(), this.cam); this.comp.addPass(this.rp);
    this.ao = null;
    this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), 0.32, 0.55, 1.45); const ss = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (a, b) => ss(a / 2, b / 2); this.comp.addPass(this.bloom);
    this.fin = new THREE.ShaderPass(FINAL); this.comp.addPass(this.fin); this.size(); if (this.scene) this.wetPass();
  }
  wetPass() { // затенение в углах (GTAO) только на высоком качестве: на встроенной графике дорого
    this.rp.scene = this.scene;
    if (this.q === 2 && !this.ao) { this.ao = new THREE.GTAOPass(this.scene, this.cam, 4, 4); this.ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 12 }); this.ao.blendIntensity = 0.9;
      this.ao._overrideVisibility = () => this.scene.traverse((o) => { if (o.visible && (o.isSprite || o.isPoints || o.isLine || (o.material?.transparent && !o.children.length))) { o.visible = false; this.ao._visibilityCache.push(o); } }); // подписи и стёкла не должны бросать затенение
      this.comp.insertPass(this.ao, 1); this.size(); }
    if (this.ao) this.ao.scene = this.scene;
  }
  setQ(q) { this.auto = q === 'auto'; localStorage.setItem('prmn-q', q); if (!this.auto) { this.q = +q; this.scale = 1; this.build(); this.fitShadow(true); this.onq?.(); } }
  size() {
    const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, [1, 1.25, 1.75][this.q]) * this.scale;
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.comp.setPixelRatio(pr); this.comp.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.fin.uniforms.uAsp.value = w / h;
  }
  /** шейдеры сцены собираются в фоне: страница не замирает */
  async warm(scene) {
    const r = this.r, tex = new Set(); scene.traverse((o) => { for (const m of [].concat(o.material ?? [])) for (const v of Object.values(m)) if (v?.isTexture && v.image) tex.add(v); });
    r.setRenderTarget(this.comp.readBuffer); const p = r.compileAsync(scene, this.cam, this.sun.parent ?? scene); r.setRenderTarget(null);
    let t = performance.now(); for (const x of tex) { r.initTexture(x); if (performance.now() - t > 12) { await new Promise((f) => setTimeout(f)); t = performance.now(); } } // фото уходят в видеопамять по одному
    await p;
  }
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  render(dt, real) {
    this.t += dt; U.time.value = this.t;
    // авто-качество: держим кадр около 60 в секунду разрешением, потом уровнем
    if (this.auto && real < 100 && !document.hidden) {
      this.ft += (real - this.ft) * 0.05; this.hold = (this.hold ?? 0) + real;
      if (this.hold > 1600) {
        const s = this.scale; if (this.ft > 21) this.scale = Math.max(0.6, s - 0.1); else if (this.ft < 14 && s < 1) this.scale = Math.min(1, s + 0.05);
        if (this.ft > 27 && this.scale <= 0.61 && this.q > 0) { this.q--; this.scale = 0.8; this.build(); this.fitShadow(true); this.onq?.(); this.hold = -2500; } else { if (s !== this.scale) this.size(); this.hold = 0; }
      }
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.5); const k = this.trauma ** 2 * this.shakeK, t = this.t * 31, c = this.cam;
    const px = c.position.x, py = c.position.y, rz = c.rotation.z; c.position.x += Math.sin(t * 1.7) * 0.32 * k; c.position.y += Math.sin(t * 2.3) * 0.28 * k; c.rotation.z += Math.sin(t * 1.1) * 0.03 * k;
    this.flash = Math.max(0, this.flash - dt * 2.4); const u = this.fin.uniforms; u.uExp.value = this.exp; u.uBlur.value = this.blur * 0.55 * this.shakeK; u.uVig.value = this.vig; u.uTint.value.set(...this.tint); u.uFlash.value = this.flash * 0.5 * this.shakeK;
    this.r.info.reset(); this.comp.render(dt); c.position.x = px; c.position.y = py; c.rotation.z = rz;
  }
}
/** освобождает память сцены при смене режима; общие материалы и модели помечены keep */
export function dispose(scene) { scene.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material ?? [])) if (!m.userData.keep) { m.map?.userData?.own && m.map.dispose(); m.dispose(); } }); }
