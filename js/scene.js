// Cena WebGL da Pimenta da Boa — three.js
// As garrafas são as FOTOS OFICIAIS enviadas (sem nenhuma alteração; só o fundo branco virou transparente).
// Topo: as duas garrafas (Vermelha Tradicional e Verde Defumada) brindam, viram e derramam a pimenta.
// Produtos: a garrafa em 3D, montada a partir da própria foto e do rótulo de trás original, gira 360°.
const progress = p => window.dispatchEvent(new CustomEvent('scene-progress', { detail: p }));
progress(.15);

let THREE, G;
try {
  [THREE, G] = await Promise.all([import('./vendor/three.module.min.js'), import('./garrafas.js')]);
} catch (e) {
  console.warn('three.js indisponível', e);
  document.getElementById('scene').style.display = 'none';
  window.dispatchEvent(new Event('scene-failed'));
  throw e;
}
progress(.5);
const { IMG_W, IMG_H, AXIS_X, TOP, BOT, BOTTLE_H, K, MIDY, CAP_Y, PROF, profY, duoPose, CYCLE, CLINK_T, SHAKES, POUR_A, POUR_B, CONTACT_Y, DUO_EXT } = G;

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
const TAU = Math.PI * 2;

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

// a foto inteira num plano; a garrafa (não a imagem) fica centrada na origem: eixo em x e meio da altura em y
const PH = BOTTLE_H * IMG_H / (BOT - TOP), PW = PH * IMG_W / IMG_H;
const planeGeo = new THREE.PlaneGeometry(PW, PH);
planeGeo.translate((IMG_W / 2 - AXIS_X) / IMG_W * PW, ((TOP + BOT) / 2 - IMG_H / 2) / IMG_H * PH, 0);

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const PREMUL = {
  transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
};
const photoMat = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 1 } },
  vertexShader: VS,
  fragmentShader: 'uniform sampler2D uMap;uniform float uOp;varying vec2 vUv;void main(){gl_FragColor=texture2D(uMap,vUv)*uOp;}',
  depthWrite: false, depthTest: true, ...PREMUL
});
// pré-passe de profundidade: o anel e as brasas passam por trás da garrafa
const depthMatFor = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 1 } },
  vertexShader: VS,
  fragmentShader: 'uniform sampler2D uMap;uniform float uOp;varying vec2 vUv;void main(){if(texture2D(uMap,vUv).a*uOp<.5)discard;gl_FragColor=vec4(0.);}',
  colorWrite: false, depthWrite: true, depthTest: true
});
const bottle = new THREE.Group(); scene.add(bottle);
function makeActor(tex, side) {
  const g = new THREE.Group();
  const dm = depthMatFor(tex), m = photoMat(tex);
  const d = new THREE.Mesh(planeGeo, dm); d.renderOrder = 1;
  const mesh = new THREE.Mesh(planeGeo, m); mesh.renderOrder = 2;
  g.add(d, mesh); bottle.add(g);
  return { g, m, dm, side, P: {}, tip: new THREE.Vector3(), last: new THREE.Vector3(), tipV: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), acc: 0, fresh: true };
}
const AT = makeActor(texT, -1), AD = makeActor(texD, 1);   // Tradicional à esquerda, Defumada à direita

/* ---------- garrafa 360° (perfil medido na foto, girado em torno do eixo) ---------- */
const SEG = 96, NR = PROF.length, TH = BOT - TOP + 1;
const lp = [], ln = [], lu = [], li = [];
const ys = PROF.map((r, i) => (MIDY - profY(i)) * K), rs = PROF.map(r => r * K);
for (let i = 0; i < NR; i++) {
  const i0 = Math.max(0, i - 1), i1 = Math.min(NR - 1, i + 1);
  let nr = -(ys[i1] - ys[i0]), ny = rs[i1] - rs[i0];          // normal do perfil (para fora)
  const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
  const v = 1 - (profY(i) - TOP + .5) / TH;
  for (let j = 0; j <= SEG; j++) {
    const ph = -Math.PI + TAU * j / SEG, sn = Math.sin(ph), cs = Math.cos(ph);   // φ = 0 olha para a câmera
    lp.push(rs[i] * sn, ys[i], rs[i] * cs); ln.push(nr * sn, ny, nr * cs); lu.push(j / SEG, v);
  }
}
for (let i = 0; i < NR - 1; i++) for (let j = 0; j < SEG; j++) {
  const a = i * (SEG + 1) + j, b = a + 1, c = a + SEG + 1, d = c + 1;
  li.push(a, c, b, b, c, d);
}
{ // fecha o topo da tampa e o fundo
  const top = lp.length / 3; lp.push(0, ys[0], 0); ln.push(0, 1, 0); lu.push(.5, 1 - .5 / TH);
  for (let j = 0; j < SEG; j++) li.push(top, j, j + 1);
  const b0 = (NR - 1) * (SEG + 1), bot = lp.length / 3; lp.push(0, ys[NR - 1], 0); ln.push(0, -1, 0); lu.push(.5, .5 / TH);
  for (let j = 0; j < SEG; j++) li.push(bot, b0 + j + 1, b0 + j);
}
const latheGeo = new THREE.BufferGeometry();
latheGeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
latheGeo.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3));
latheGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2));
latheGeo.setIndex(li);
// textura desenrolada: frente = pixels da foto; verso = rótulo de trás original + molho/vidro refeitos a partir da foto.
// O alfa da textura marca o que foi refeito (255 = foto); só ali entra o reflexo de estúdio.
const latheMat = new THREE.ShaderMaterial({
  uniforms: { uA: { value: null }, uB: { value: null }, uMix: { value: 0 }, uOp: { value: 0 } },
  vertexShader: `varying vec2 vUv;varying vec3 vN,vP;
  void main(){vUv=uv;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vP=mv.xyz;gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform sampler2D uA,uB;uniform float uMix,uOp;varying vec2 vUv;varying vec3 vN,vP;
  void main(){vec4 t=mix(texture2D(uA,vUv),texture2D(uB,vUv),uMix);
  float syn=clamp((1.-t.a)*2.008,0.,1.);
  vec3 n=normalize(vN),v=normalize(-vP);float ndv=clamp(dot(n,v),0.,1.);
  float streak=exp(-pow((n.x+.5)/.085,2.))*.42+exp(-pow((n.x-.7)/.05,2.))*.16;
  vec3 c=t.rgb+streak*syn*vec3(1.,.9,.86);
  c=mix(c,vec3(1.,.95,.93),pow(1.-ndv,2.6)*.32);
  gl_FragColor=vec4(c*uOp,uOp);}`,
  depthWrite: true, depthTest: true, ...PREMUL
});
const lathe = new THREE.Mesh(latheGeo, latheMat);
lathe.renderOrder = 2.5; lathe.visible = false; bottle.add(lathe);
let latheReady = false, latheLoading = false, latheIn = 0;
function load360() {
  if (latheLoading) return; latheLoading = true;
  Promise.all([loadTex('assets/garrafa-360-tradicional.webp'), loadTex('assets/garrafa-360-defumada.webp')]).then(([a, b]) => {
    for (const t of [a, b]) {
      t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false;   // o alfa aqui é só uma marca, não transparência
      t.wrapS = THREE.RepeatWrapping; t.anisotropy = maxAniso;
      renderer.initTexture?.(t);
    }
    latheMat.uniforms.uA.value = a; latheMat.uniforms.uB.value = b; latheReady = true;
  }).catch(e => console.warn('garrafa 360° indisponível', e));
}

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

/* ---------- gotas de pimenta (caem das tampas quando as garrafas viram) ---------- */
const DN = 180, D = [];
const dropGeo = new THREE.InstancedBufferGeometry();
dropGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
dropGeo.setIndex([0, 1, 2, 0, 2, 3]);
const dPos = new Float32Array(DN * 3), dVel = new Float32Array(DN * 2), dSA = new Float32Array(DN * 2);
const aPos = new THREE.InstancedBufferAttribute(dPos, 3).setUsage(THREE.DynamicDrawUsage);
const aVel = new THREE.InstancedBufferAttribute(dVel, 2).setUsage(THREE.DynamicDrawUsage);
const aSA = new THREE.InstancedBufferAttribute(dSA, 2).setUsage(THREE.DynamicDrawUsage);
dropGeo.setAttribute('iPos', aPos); dropGeo.setAttribute('iVel', aVel); dropGeo.setAttribute('iSA', aSA);
dropGeo.instanceCount = 0;
const dropMat = new THREE.ShaderMaterial({
  vertexShader: `attribute vec3 iPos;attribute vec2 iVel,iSA;varying vec2 vQ;varying float vA;
  void main(){float sp=length(iVel);vec2 dir=sp>.001?iVel/sp:vec2(0.,-1.);vec2 side=vec2(dir.y,-dir.x);
  float st=1.+min(sp*.09,.9);
  vec2 off=side*position.x*iSA.x+dir*position.y*iSA.x*st;
  vQ=position.xy;vA=iSA.y;gl_Position=projectionMatrix*viewMatrix*vec4(iPos+vec3(off,0.),1.);}`,
  // forma de gota: cabeça redonda na frente (sentido da queda) e cauda fina atrás; brilho no alto
  fragmentShader: `varying vec2 vQ;varying float vA;
  void main(){vec2 q=vQ;float d;
  if(q.y>.3)d=length(q-vec2(0.,.3))-.66;else d=abs(q.x)-.66*sqrt(clamp((q.y+1.)/1.3,0.,1.));
  float fw=max(fwidth(d),.02);float a=1.-smoothstep(-fw,fw,d);if(a<.01)discard;
  vec3 c=mix(vec3(.62,.05,.01),vec3(.95,.16,.04),smoothstep(-.7,.4,-q.x*.8+q.y*.25));
  c+=vec3(1.,.85,.8)*smoothstep(.2,0.,length(q-vec2(-.24,.46)))*.8;
  gl_FragColor=vec4(c,a*vA);}`,
  transparent: true, depthWrite: false, depthTest: true
});
const drops = new THREE.Mesh(dropGeo, dropMat); drops.frustumCulled = false; drops.renderOrder = 4; scene.add(drops);

// respingos e faíscas (partículas simples)
function pointsPool(n, frag, blending, order) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), sa = new Float32Array(n * 2);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSA', new THREE.BufferAttribute(sa, 2).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uS: { value: 1 } },
    vertexShader: `attribute vec2 aSA;uniform float uS;varying float vA;
    void main(){vA=aSA.y;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,aSA.x*uS/-mv.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: frag, transparent: true, depthWrite: false, depthTest: true, blending
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = order; scene.add(pts);
  return { n, geo, pos, sa, mat, P: [] };
}
const SP = pointsPool(420, `varying float vA;void main(){vec2 q=gl_PointCoord-.5;float d=length(q);if(d>.5)discard;
  vec3 c=mix(vec3(.95,.16,.04),vec3(.62,.05,.01),smoothstep(.05,.5,d));c+=smoothstep(.17,0.,length(q-vec2(-.13,-.13)))*.7;
  gl_FragColor=vec4(c,smoothstep(.5,.36,d)*vA);}`, THREE.NormalBlending, 4);
const SK = pointsPool(140, `varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
  float a=pow(1.-d*2.,1.5)*vA;gl_FragColor=vec4(vec3(1.,.8,.5)*1.5,a);}`, THREE.AdditiveBlending, 5);
const emit = (pl, p) => { if (pl.P.length < pl.n) pl.P.push(p); };
function stepPool(pl, dt) {
  let k = 0;
  for (const p of pl.P) {
    p.t += dt; if (p.t >= p.life) continue;
    const dr = Math.exp(-p.drag * dt);
    p.vy -= p.g * dt; p.vx *= dr; p.vy *= dr; p.vz *= dr;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.floor != null && p.y < p.floor) { p.y = p.floor; p.vy *= -.25; p.vx *= .5; }
    const u = p.t / p.life;
    pl.P[k] = p;
    pl.pos[k * 3] = p.x; pl.pos[k * 3 + 1] = p.y; pl.pos[k * 3 + 2] = p.z;
    pl.sa[k * 2] = p.size; pl.sa[k * 2 + 1] = (1 - u * u) * Math.min(1, p.t * 30);
    k++;
  }
  pl.P.length = k;
  pl.geo.setDrawRange(0, k);
  pl.geo.attributes.position.needsUpdate = pl.geo.attributes.aSA.needsUpdate = true;
}
// clarão do tim-tim
const flashMat = new THREE.ShaderMaterial({
  uniforms: { uA: { value: 0 } },
  vertexShader: VS,
  fragmentShader: `varying vec2 vUv;uniform float uA;void main(){vec2 p=vUv*2.-1.;float r=length(p);
  float core=exp(-r*r*26.),gl=exp(-r*r*4.)*.4;
  float star=exp(-abs(p.y)*40.)*exp(-abs(p.x)*2.8)+exp(-abs(p.x)*40.)*exp(-abs(p.y)*2.8)*.7;
  vec3 c=vec3(1.,.88,.7)*(core+star*.9)+vec3(1.,.3,.1)*gl;gl_FragColor=vec4(c*uA,1.);}`,
  transparent: true, depthWrite: false, depthTest: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor
});
const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flashMat); flash.renderOrder = 6; flash.visible = false; scene.add(flash);

/* ---------- poses por seção ---------- */
const OFF = { xf: .62, yf: 1.2, s: .6, rz: .45, fade: 1 };
const POSES = {
  hero: { xf: .44, yf: -.02, s: .8, rz: 0, duo: 1 },
  manifesto: { xf: -.56, yf: 0, s: .86, rz: .16 },
  produtos: { anchor: '#stage', s: .86, rz: 0, m3d: 1 },
  harmonize: { xf: .74, yf: .04, s: .62, rz: -.42 },
  sustentabilidade: { anchor: '#cycle', s: .4, rz: 0, ring: .62 },
  off: OFF
};
const MOBILE = {
  hero: { xf: 0, yf: .385, s: .5, rz: 0, duo: 1, center: 1 },
  produtos: { anchor: '#stage', s: .7, rz: 0, m3d: 1 },
  sustentabilidade: { anchor: '#cycle', s: .26, rz: 0, ring: .4 },
  off: { xf: 0, yf: 1.3, s: .5, rz: .4, fade: 1 }
};
const secs = [...document.querySelectorAll('[data-pose]')];
const st = { x: 0, y: 0, s: 1, rz: 0, fade: 0, ring: 1, duo: 1, m3d: 0 };
let mx = 0, my = 0, shakeT = 0, burst = 0, switchT = 1, wave = 0;
let flavor = 'tradicional';
const op = { tradicional: 1, defumada: 0 };

function halfH() { return Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z; }
function resolve(name, mobile) {
  const p = (mobile ? MOBILE[name] : POSES[name]) || (mobile ? MOBILE.off : POSES.off);
  const hh = halfH(), hw = hh * camera.aspect;
  let x, y, s = p.s;
  if (p.anchor) {
    const r = document.querySelector(p.anchor).getBoundingClientRect();
    x = ((r.left + r.width / 2) / innerWidth * 2 - 1) * hw;
    y = -((r.top + r.height / 2) / innerHeight * 2 - 1) * hh;
  } else { x = p.xf * hw; y = p.yf * hh; }
  if (p.duo) {
    // o brinde inteiro (inclusive a virada) cabe na tela: nenhuma garrafa sai cortada
    const m = Math.min(hw, hh) * .05, E = DUO_EXT;
    if (p.center) { s = Math.min(s, (2 * hw - 2 * m) / (E.maxx - E.minx)); x = -s * (E.maxx + E.minx) / 2; }
    else s = Math.min(s, (hw - m - x) / E.maxx, (hw - m + x) / -E.minx);
    s = Math.min(s, (hh - m - y) / E.maxy, (hh - m + y) / -E.miny);
  }
  return { x, y, s, rz: p.rz || 0, fade: p.fade || 0, ring: p.ring || 1, duo: p.duo || 0, m3d: p.m3d || 0 };
}
const ss = t => t * t * (3 - 2 * t);
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => ss(clamp01((v - a) / (b - a)));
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
let spin = 0, spinV = 0;
window.addEventListener('flavor', e => {
  const f = e.detail;
  if (f === flavor) return;
  flavor = f;
  haloTarget.set(f === 'defumada' ? '#ff5a1f' : '#ff2418');
  if (started && !reduced) { switchT = 0; burst = 1; wave = 1; if (st.m3d > .5) spinV += 7; }
  else { op.tradicional = f === 'tradicional' ? 1 : 0; op.defumada = 1 - op.tradicional; }
});
window.addEventListener('shake', () => { shakeT = 1; burst = 1; wave = 1; });

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < 600 ? 42 : 35; camera.updateProjectionMatrix();
  glowMat.uniforms.uAsp.value = w / h;
  // tamanho dos pontos em px: unidade da cena -> pixels a 1 unidade de distância
  const px = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * renderer.getPixelRatio();
  SP.mat.uniforms.uS.value = SK.mat.uniforms.uS.value = px;
}
addEventListener('resize', resize); resize();

/* ---------- brinde: tim-tim, gotas e respingos ---------- */
const v3 = new THREE.Vector3();
let flashT = 0, camKick = 0, floorY = -1e9;
function clink() {
  const c = bottle.localToWorld(v3.set(0, CONTACT_Y, .12));
  flash.position.copy(c); flash.rotation.z = Math.random() * .6 - .3; flashT = 1;
  const s = st.s;
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * TAU, sp = (1.2 + Math.random() * 3) * s;
    emit(SK, { x: c.x, y: c.y, z: c.z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .8 + .9 * s, vz: (Math.random() - .5) * sp, size: (.035 + Math.random() * .05) * s, t: 0, life: .3 + Math.random() * .45, g: 5 * s, drag: 2.4 });
  }
  wave = 1; burst = Math.max(burst, .55); camKick = 1;
}
function spawnDrop(A) {
  if (D.length >= DN) return;
  const s = st.s / .8, u = A.up;
  const out = .5 + Math.random() * .45;
  D.push({
    x: A.tip.x + (Math.random() - .5) * .04 * s, y: A.tip.y, z: A.tip.z + .03,
    vx: A.tipV.x * .45 + u.x * out * s + (Math.random() - .5) * .3 * s,
    vy: A.tipV.y * .45 + u.y * out * s,
    size: (.04 + Math.random() * .026) * s, t: 0, g: 8 * s
  });
}
function splash(p) {
  const s = st.s / .8, n = 6 + (Math.random() * 5 | 0);
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (.1 + Math.random() * .8), sp = (.5 + Math.random() * 1.2) * s;
    emit(SP, { x: p.x, y: floorY + .005, z: p.z, vx: Math.cos(a) * sp * 1.3 + p.vx * .15, vy: Math.sin(a) * sp, vz: 0, size: (.03 + Math.random() * .045) * s, t: 0, life: .35 + Math.random() * .35, g: 8 * s, drag: .6, floor: floorY });
  }
  // gotinha que fica um instante na "mesa"
  emit(SP, { x: p.x, y: floorY, z: p.z, vx: 0, vy: 0, vz: 0, size: (.06 + Math.random() * .035) * s, t: 0, life: .7, g: 0, drag: 0 });
}
function stepDrops(dt) {
  let k = 0;
  for (const p of D) {
    p.t += dt;
    p.vy -= p.g * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.y < floorY) { splash(p); continue; }
    if (p.y < -14 || p.t > 4) continue;
    D[k] = p;
    dPos[k * 3] = p.x; dPos[k * 3 + 1] = p.y; dPos[k * 3 + 2] = p.z;
    dVel[k * 2] = p.vx; dVel[k * 2 + 1] = p.vy;
    dSA[k * 2] = p.size * Math.min(1, .35 + p.t * 9); dSA[k * 2 + 1] = 1;
    k++;
  }
  D.length = k;
  dropGeo.instanceCount = k;
  aPos.needsUpdate = aVel.needsUpdate = aSA.needsUpdate = true;
}

/* ---------- loop ---------- */
const clock = new THREE.Clock();
let started = false, visible = true;
document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) { clock.getDelta(); requestAnimationFrame(frame); } });
const Lp = {}, Rp = {};
let chorT = 0, prevCt = 0;
function placeActor(A, P, w, single, vis) {
  A.g.position.set(P.x * w, P.y * w, (P.z - A.side * .02) * w);
  A.g.rotation.z = P.rz * w;
  const o = (single + (1 - single) * w) * vis;
  A.m.uniforms.uOp.value = A.dm.uniforms.uOp.value = o;
  A.g.visible = o > .004;
}
function frame() {
  if (!visible) return;
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  const tg = target(), k = 1 - Math.exp(-dt * 5);
  for (const key in st) st[key] += (tg[key] - st[key]) * k;
  const DB = window.DB || {};

  // troca de sabor: cruzamento suave entre as duas fotos, com um "pulo" e uma onda nos anéis
  switchT = Math.min(1, switchT + dt / .75);
  const sw = ss(switchT);
  if (switchT < 1) { op[flavor] = sw; op[flavor === 'tradicional' ? 'defumada' : 'tradicional'] = 1 - sw; }
  shakeT = Math.max(0, shakeT - dt * .9); burst = Math.max(0, burst - dt * .7); wave = Math.max(0, wave - dt * .9);
  flashT = Math.max(0, flashT - dt / .4); camKick = Math.max(0, camKick - dt * 3.2);
  const sh = reduced ? 0 : shakeT;
  const pop = reduced ? 0 : Math.sin(Math.PI * switchT) * (switchT < 1 ? 1 : 0);
  const vis = 1 - st.fade;

  // pesos: brinde (topo) e garrafa 360° (produtos)
  const dw = smooth(0, 1, st.duo), m3 = st.m3d;
  if (m3 > .01 || (started && t > 1.5)) load360();
  if (latheReady) latheIn = Math.min(1, latheIn + dt / .4);          // entra suave quando a textura termina de carregar
  const lo = latheIn * smooth(.15, .6, m3), po = 1 - latheIn * smooth(.45, .92, m3);

  // coreografia do brinde (recomeça parada sempre que se volta ao topo)
  if (dw > .02 && !reduced) chorT += dt; else if (dw <= .02) chorT = 0;
  const ct = reduced ? 0 : chorT % CYCLE;
  const crossed = x => (ct >= prevCt ? prevCt < x && x <= ct : x > prevCt || x <= ct);
  duoPose(ct, Lp, Rp);
  placeActor(AT, Lp, dw, op.tradicional * po, vis);
  placeActor(AD, Rp, dw, op.defumada * po, vis);

  const float = reduced ? 0 : Math.sin(t * 1.2) * .05;
  bottle.position.set(st.x + mx * .06, st.y - my * .05 + float + Math.abs(Math.sin(t * 22)) * .14 * sh, 0);
  bottle.scale.setScalar(st.s * (1 - pop * .06));
  bottle.rotation.set(my * .05, mx * .1, st.rz + pop * .14 * Math.sin(switchT * Math.PI * 2) + Math.sin(t * 34) * .2 * sh);

  // garrafa 360°: gira sozinha; arrastar gira na mão (a interface escreve em window.DB)
  if (DB.spinDrag) { spin += DB.spinDrag; DB.spinDrag = 0; }
  if (DB.spinThrow != null) { spinV = DB.spinThrow; DB.spinThrow = null; }
  if (latheIn > .5 && m3 > .6) {
    if (!DB.spinHold) {
      const auto = reduced ? 0 : .55 * smooth(.85, .98, m3);
      spinV += (auto - spinV) * (1 - Math.exp(-dt * .9));
      spin += spinV * dt;
    }
  } else {
    // saindo do palco: volta a ficar de frente para trocar com a foto sem salto
    spin += (Math.round(spin / TAU) * TAU - spin) * (1 - Math.exp(-dt * 5)); spinV = 0;
  }
  lathe.rotation.y = spin;
  latheMat.uniforms.uOp.value = lo * vis;
  latheMat.uniforms.uMix.value = op.defumada;
  lathe.visible = lo * vis > .004;

  // ponta das tampas (de onde sai a pimenta) e a direção de cada garrafa
  bottle.updateMatrixWorld(true);
  for (const A of [AT, AD]) {
    A.g.localToWorld(A.tip.set(0, CAP_Y + .02, 0));
    if (A.fresh) { A.last.copy(A.tip); A.fresh = false; }
    A.tipV.subVectors(A.tip, A.last).divideScalar(Math.max(dt, .001)).clampLength(0, 6);
    A.last.copy(A.tip);
    const e = A.g.matrixWorld.elements; A.up.set(e[4], e[5], e[6]).normalize();
  }
  floorY = dw > .5 ? bottle.position.y - st.s * 2.75 : -1e9;   // "mesa" invisível logo abaixo das garrafas
  if (!reduced && dw > .6 && started) {
    if (crossed(CLINK_T)) clink();
    const pouring = ct > POUR_A - .1 && ct < POUR_B - .05;   // para antes de desvirar (nada sai voando de lado)
    for (const A of [AT, AD]) {
      const inv = clamp01((-A.up.y - .55) / .35);
      if (pouring) A.acc += dt * 12 * inv;
      for (const s of SHAKES) if (crossed(s + .1) && inv > 0) A.acc += 4;
      while (A.acc >= 1) { spawnDrop(A); A.acc -= 1; }
    }
  } else AT.acc = AD.acc = 0;
  prevCt = ct;
  stepDrops(dt); stepPool(SP, dt); stepPool(SK, dt);
  flash.visible = flashT > 0;
  if (flash.visible) { flash.scale.setScalar(st.s * (1.1 + 2.4 * (1 - flashT))); flashMat.uniforms.uA.value = flashT ** 1.5 * 1.15; }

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
  orbMat.uniforms.uA.value = vis * (1 - dw);   // no brinde são duas garrafas: o anel sai de cena

  embers.position.set(st.x, st.y * .7, 0); embers.scale.setScalar(.6 + st.s * .5);
  emMat.uniforms.uT.value = reduced ? 0 : t; emMat.uniforms.uBurst.value = ss(burst); emMat.uniforms.uA.value = .45 + vis * .55;

  v3.set(st.x, st.y, 0).project(camera);
  glowMat.uniforms.uC.value.set(v3.x * .5 + .5, v3.y * .5 + .5);
  glowMat.uniforms.uA.value = .4 + vis * .6;

  camera.position.x += (mx * .25 - camera.position.x) * k;
  camera.position.y = Math.sin(t * 83) * .035 * camKick * camKick;
  camera.lookAt(0, camera.position.y * .5, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
renderer.compile(scene, camera);
if (window.DB?.flavor && window.DB.flavor !== 'tradicional') window.dispatchEvent(new CustomEvent('flavor', { detail: window.DB.flavor }));
frame();
started = true;
progress(1);
window.dispatchEvent(new Event('scene-ready'));
