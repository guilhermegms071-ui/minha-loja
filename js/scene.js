// Cena WebGL da Pimenta da Boa — three.js
// A garrafa é a FOTO OFICIAL enviada (sem nenhuma alteração; só o fundo branco virou transparente),
// exibida num plano com as cores exatas, envolta por anéis de partículas, brasas e brilho.
const progress = p => window.dispatchEvent(new CustomEvent('scene-progress', { detail: p }));
progress(.15);

let THREE;
try {
  THREE = await import('./vendor/three.module.min.js');
} catch (e) {
  console.warn('three.js indisponível', e);
  document.getElementById('scene').style.display = 'none';
  window.dispatchEvent(new Event('scene-failed'));
  throw e;
}
progress(.5);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  canvas.style.display = 'none';
  window.dispatchEvent(new Event('scene-failed'));
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const BG = new THREE.Color('#0b0606');
const scene = new THREE.Scene();
scene.background = BG;
const camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
camera.position.set(0, 0, 9);

/* ---------- fundo com brilho ---------- */
const glowMat = new THREE.ShaderMaterial({
  uniforms: { uC: { value: new THREE.Vector2(.7, .5) }, uCol: { value: new THREE.Color('#5c0c07') }, uBg: { value: BG.clone() }, uA: { value: 1 }, uAsp: { value: 1 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.9999,1.);}',
  fragmentShader: `varying vec2 vUv;uniform vec2 uC;uniform vec3 uCol,uBg;uniform float uA,uAsp;
  void main(){vec2 d=vUv-uC;d.x*=uAsp;float g=smoothstep(.75,0.,length(d))*uA;
  vec3 c=mix(uBg,uCol,g*.9);gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }`,
  depthWrite: false, depthTest: false
});
const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowMat);
glow.frustumCulled = false; glow.renderOrder = -10;
scene.add(glow);

/* ---------- as fotos das garrafas ---------- */
const loader = new THREE.TextureLoader();
const loadTex = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
let texT, texD;
try {
  [texT, texD] = await Promise.all([loadTex('assets/garrafa-tradicional.webp'), loadTex('assets/garrafa-defumada.webp')]);
} catch (e) {
  canvas.style.display = 'none';
  window.dispatchEvent(new Event('scene-failed'));
  throw e;
}
const maxAniso = renderer.capabilities.getMaxAnisotropy();
for (const t of [texT, texD]) {
  t.colorSpace = THREE.NoColorSpace;   // pixels originais da foto, sem conversão de cor
  t.premultiplyAlpha = true;           // bordas limpas, sem halo branco
  t.anisotropy = maxAniso;
}
progress(.8);

// imagem 904×1280: a garrafa ocupa x 296–595, y 75–1180 (eixo em x = 445,3)
const IMG_W = 904, IMG_H = 1280, AXIS_X = 445.3, TOP = 75, BOT = 1180;
const BOTTLE_H = 4.1;                                   // altura da garrafa em unidades da cena
const PH = BOTTLE_H * IMG_H / (BOT - TOP), PW = PH * IMG_W / IMG_H;
const planeGeo = new THREE.PlaneGeometry(PW, PH);
// centraliza a garrafa (não a imagem) na origem: eixo em x e meio da altura em y
planeGeo.translate((IMG_W / 2 - AXIS_X) / IMG_W * PW, ((TOP + BOT) / 2 - IMG_H / 2) / IMG_H * PH, 0);

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const photoMat = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 1 } },
  vertexShader: VS,
  fragmentShader: 'uniform sampler2D uMap;uniform float uOp;varying vec2 vUv;void main(){gl_FragColor=texture2D(uMap,vUv)*uOp;}',
  transparent: true, depthWrite: false, depthTest: true,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
});
const depthMat = new THREE.ShaderMaterial({
  uniforms: { uMap: { value: texT }, uOp: { value: 1 } },
  vertexShader: VS,
  fragmentShader: 'uniform sampler2D uMap;uniform float uOp;varying vec2 vUv;void main(){if(texture2D(uMap,vUv).a*uOp<.5)discard;gl_FragColor=vec4(0.);}',
  colorWrite: false, depthWrite: true, depthTest: true
});
const bottle = new THREE.Group(); scene.add(bottle);
const depthMesh = new THREE.Mesh(planeGeo, depthMat); depthMesh.renderOrder = 1; bottle.add(depthMesh);
const matT = photoMat(texT), matD = photoMat(texD);
matD.uniforms.uOp.value = 0;
const meshT = new THREE.Mesh(planeGeo, matT), meshD = new THREE.Mesh(planeGeo, matD);
meshT.renderOrder = meshD.renderOrder = 2;
bottle.add(meshT, meshD);

/* ---------- halo de partículas (anéis pontilhados atrás) ---------- */
const haloPos = [], haloR = [];
for (let r = 1.35; r < 4.2; r += .2) {
  const n = Math.round(Math.PI * 2 * r / .075);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; haloPos.push(Math.cos(a) * r, Math.sin(a) * r, 0); haloR.push(r); }
}
const haloGeo = new THREE.BufferGeometry();
haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
haloGeo.setAttribute('aR', new THREE.Float32BufferAttribute(haloR, 1));
const haloMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color('#ff2418') }, uA: { value: 1 }, uPx: { value: renderer.getPixelRatio() }, uHeat: { value: .4 }, uWave: { value: 0 } },
  vertexShader: `attribute float aR;uniform float uT,uPx,uHeat,uWave;varying float vW;varying float vR;
  void main(){vec3 p=position;float w=sin(aR*5.-uT*1.6)*.5+.5;vW=w;vR=aR;
  float wave=uWave*exp(-pow((aR-1.3-(1.-uWave)*3.),2.)*3.);
  p.z+=w*(.25+uHeat*.35)+wave*.6;p.xy*=1.+w*.02+wave*.04;
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(2.+w*3.+wave*3.)*uPx*(9./-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform vec3 uCol;uniform float uA;varying float vW;varying float vR;
  void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
  float a=(1.-smoothstep(.2,.5,d))*(.18+vW*.75)*uA*smoothstep(4.2,2.6,vR);gl_FragColor=vec4(uCol*(1.+vW),a);}`,
  transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending
});
const halo = new THREE.Points(haloGeo, haloMat); halo.position.z = -1.6; halo.renderOrder = 0; scene.add(halo);

/* ---------- anel em órbita (passa na frente e atrás da garrafa) ---------- */
const ON = 260, oPos = new Float32Array(ON * 3), oRnd = new Float32Array(ON);
for (let i = 0; i < ON; i++) { oPos.set([i / ON * Math.PI * 2, 0, 0], i * 3); oRnd[i] = Math.random(); }
const orbGeo = new THREE.BufferGeometry();
orbGeo.setAttribute('position', new THREE.BufferAttribute(oPos, 3));
orbGeo.setAttribute('aRnd', new THREE.BufferAttribute(oRnd, 1));
const orbMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uPx: { value: renderer.getPixelRatio() }, uA: { value: 1 }, uCol: { value: new THREE.Color('#ff3b2a') } },
  vertexShader: `attribute float aRnd;uniform float uT,uPx;varying float vA;
  void main(){float a=position.x+uT*.35;float r=1.32+sin(a*3.+aRnd*6.)*.03+(aRnd-.5)*.05;
  vec3 p=vec3(cos(a)*r,(aRnd-.5)*.06,sin(a)*r);
  vA=.35+.65*smoothstep(-1.,1.,p.z);
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(1.6+aRnd*2.6)*uPx*(9./-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform float uA;uniform vec3 uCol;varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
  gl_FragColor=vec4(uCol*1.4,(1.-d*2.)*vA*uA);}`,
  transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending
});
const orbit = new THREE.Points(orbGeo, orbMat); orbit.renderOrder = 3;
const orbitPivot = new THREE.Group(); orbitPivot.add(orbit); scene.add(orbitPivot);

/* ---------- brasas ---------- */
const EN = 520, ePos = new Float32Array(EN * 3), eRnd = new Float32Array(EN);
for (let i = 0; i < EN; i++) {
  const a = Math.random() * Math.PI * 2, r = .9 + Math.random() * 2.6;
  ePos.set([Math.cos(a) * r, Math.random() * 6 - 3, Math.sin(a) * r * .7], i * 3); eRnd[i] = Math.random();
}
const emGeo = new THREE.BufferGeometry();
emGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
emGeo.setAttribute('aRnd', new THREE.BufferAttribute(eRnd, 1));
const emMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uBurst: { value: 0 }, uPx: { value: renderer.getPixelRatio() }, uA: { value: 1 }, uHeat: { value: .4 } },
  vertexShader: `attribute float aRnd;uniform float uT,uBurst,uPx,uHeat;varying float vA;
  void main(){vec3 p=position;float sp=.15+aRnd*.35+uHeat*.25;
  p.y=mod(p.y+uT*sp+3.,6.)-3.;p.x+=sin(uT*.8+aRnd*20.)*.15;
  vec2 dir=normalize(p.xz+.0001);p.xz+=dir*uBurst*(1.+aRnd*2.5);p.y+=uBurst*aRnd*1.5;
  vA=smoothstep(3.,1.5,abs(p.y))*(.4+aRnd*.6);
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(1.5+aRnd*3.5+uBurst*4.)*uPx*(9./-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform float uA;varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
  gl_FragColor=vec4(1.,.35+.3*(1.-d*2.),.12,(1.-d*2.)*vA*uA);}`,
  transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending
});
const embers = new THREE.Points(emGeo, emMat); embers.renderOrder = 3; scene.add(embers);

/* ---------- poses por seção ---------- */
const OFF = { xf: .62, yf: 1.2, s: .6, rz: .45, fade: 1 };
const POSES = {
  hero: { xf: .5, yf: -.02, s: 1, rz: -.06 },
  manifesto: { xf: -.56, yf: 0, s: .86, rz: .16 },
  produtos: { anchor: '#stage', s: .86, rz: 0 },
  harmonize: { xf: .74, yf: .04, s: .62, rz: -.42 },
  sustentabilidade: { anchor: '#cycle', s: .4, rz: 0, ring: .62 },
  off: OFF
};
const MOBILE = {
  hero: { xf: 0, yf: .4, s: .58, rz: -.04 },
  produtos: { anchor: '#stage', s: .7, rz: 0 },
  sustentabilidade: { anchor: '#cycle', s: .26, rz: 0, ring: .4 },
  off: { xf: 0, yf: 1.3, s: .5, rz: .4, fade: 1 }
};
const secs = [...document.querySelectorAll('[data-pose]')];
const st = { x: 0, y: 0, s: 1, rz: 0, fade: 0, ring: 1 };
let mx = 0, my = 0, shakeT = 0, burst = 0, switchT = 1, wave = 0;
let flavor = 'tradicional';
const op = { tradicional: 1, defumada: 0 };

function halfH() { return Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z; }
function resolve(name, mobile) {
  const p = (mobile ? MOBILE[name] : POSES[name]) || (mobile ? MOBILE.off : POSES.off);
  const hh = halfH(), hw = hh * camera.aspect;
  let x, y;
  if (p.anchor) {
    const r = document.querySelector(p.anchor).getBoundingClientRect();
    x = ((r.left + r.width / 2) / innerWidth * 2 - 1) * hw;
    y = -((r.top + r.height / 2) / innerHeight * 2 - 1) * hh;
  } else { x = p.xf * hw; y = p.yf * hh; }
  return { x, y, s: p.s, rz: p.rz, fade: p.fade || 0, ring: p.ring || 1 };
}
const ss = t => t * t * (3 - 2 * t);
function target() {
  const mobile = innerWidth < 860;
  const vh = innerHeight;
  // seções com âncora (palco, ciclo) usam o centro da âncora: a garrafa para exatamente ali
  const d = secs.map(s => {
    const ps = (mobile ? MOBILE : POSES)[s.dataset.pose];
    const el = (ps && ps.anchor && document.querySelector(ps.anchor)) || s;
    const r = el.getBoundingClientRect(); return r.top + r.height / 2 - vh / 2;
  });
  let i = 0;
  while (i < d.length - 1 && d[i + 1] <= 0) i++;
  const a = resolve(secs[i].dataset.pose, mobile);
  if (i === d.length - 1 || d[i] > 0) return a;
  const b = resolve(secs[i + 1].dataset.pose, mobile);
  let t = -d[i] / (d[i + 1] - d[i]);
  t = ss(Math.min(1, Math.max(0, (t - .2) / .6)));
  const o = {};
  for (const k in a) o[k] = a[k] + (b[k] - a[k]) * t;
  return o;
}

/* ---------- eventos ---------- */
addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
const haloTarget = new THREE.Color('#ff2418');
window.addEventListener('flavor', e => {
  const f = e.detail;
  if (f === flavor) return;
  flavor = f;
  depthMat.uniforms.uMap.value = f === 'defumada' ? texD : texT;
  haloTarget.set(f === 'defumada' ? '#ff5a1f' : '#ff2418');
  if (started && !reduced) { switchT = 0; burst = 1; wave = 1; }
  else { op.tradicional = f === 'tradicional' ? 1 : 0; op.defumada = 1 - op.tradicional; }
});
window.addEventListener('shake', () => { shakeT = 1; burst = 1; wave = 1; });

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < 600 ? 42 : 35; camera.updateProjectionMatrix();
  glowMat.uniforms.uAsp.value = w / h;
}
addEventListener('resize', resize); resize();

/* ---------- loop ---------- */
const clock = new THREE.Clock();
let started = false, visible = true;
document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) { clock.getDelta(); requestAnimationFrame(frame); } });
const v3 = new THREE.Vector3();
function frame() {
  if (!visible) return;
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  const tg = target(), k = 1 - Math.exp(-dt * 5);
  for (const key in st) st[key] += (tg[key] - st[key]) * k;
  const DB = window.DB || {};
  const tilt = DB.tilt || { x: 0, y: 0, on: 0 };

  // troca de sabor: cruzamento suave entre as duas fotos, com um "pulo" e uma onda nos anéis
  switchT = Math.min(1, switchT + dt / .75);
  const sw = ss(switchT);
  if (switchT < 1) { op[flavor] = sw; op[flavor === 'tradicional' ? 'defumada' : 'tradicional'] = 1 - sw; }
  shakeT = Math.max(0, shakeT - dt * .9); burst = Math.max(0, burst - dt * .7); wave = Math.max(0, wave - dt * .9);
  const sh = reduced ? 0 : shakeT;
  const pop = reduced ? 0 : Math.sin(Math.PI * switchT) * (switchT < 1 ? 1 : 0);

  const vis = 1 - st.fade;
  matT.uniforms.uOp.value = op.tradicional * vis;
  matD.uniforms.uOp.value = op.defumada * vis;
  depthMat.uniforms.uOp.value = vis;
  bottle.visible = vis > .01;

  const float = reduced ? 0 : Math.sin(t * 1.2) * .05;
  bottle.position.set(st.x + mx * .06, st.y - my * .05 + float + Math.abs(Math.sin(t * 22)) * .14 * sh, 0);
  bottle.scale.setScalar(st.s * (1 - pop * .06));
  bottle.rotation.set(
    my * .05 + tilt.y * .1 * tilt.on,
    mx * .1 + tilt.x * .2 * tilt.on,
    st.rz - tilt.x * .1 * tilt.on + pop * .14 * Math.sin(switchT * Math.PI * 2) + Math.sin(t * 34) * .2 * sh
  );

  haloMat.uniforms.uCol.value.lerp(haloTarget, k);
  orbMat.uniforms.uCol.value.lerp(haloTarget, k);
  halo.position.x = st.x; halo.position.y = st.y * .85; halo.scale.setScalar(st.s * st.ring * (1 + sh * .15));
  halo.rotation.z = t * .05;
  haloMat.uniforms.uT.value = reduced ? 1 : t; haloMat.uniforms.uA.value = .3 + vis * .7;
  haloMat.uniforms.uWave.value = reduced ? 0 : ss(wave);
  const heat = DB.heat ?? .4;
  haloMat.uniforms.uHeat.value = emMat.uniforms.uHeat.value = heat;

  orbitPivot.position.copy(bottle.position);
  orbitPivot.scale.setScalar(st.s);
  orbitPivot.rotation.set(1.18 + my * .05, mx * .1, -.22 + st.rz * .5);
  orbMat.uniforms.uT.value = reduced ? 0 : t * (1 + heat);
  orbMat.uniforms.uA.value = vis;

  embers.position.set(st.x, st.y * .7, 0); embers.scale.setScalar(.6 + st.s * .5);
  emMat.uniforms.uT.value = reduced ? 0 : t; emMat.uniforms.uBurst.value = ss(burst); emMat.uniforms.uA.value = .45 + vis * .55;

  v3.set(st.x, st.y, 0).project(camera);
  glowMat.uniforms.uC.value.set(v3.x * .5 + .5, v3.y * .5 + .5);
  glowMat.uniforms.uA.value = .4 + vis * .6;

  camera.position.x += (mx * .25 - camera.position.x) * k;
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
renderer.compile(scene, camera);
if (window.DB?.flavor && window.DB.flavor !== 'tradicional') window.dispatchEvent(new CustomEvent('flavor', { detail: window.DB.flavor }));
frame();
started = true;
progress(1);
window.dispatchEvent(new Event('scene-ready'));
