// Garrafa 3D da Pimenta Da Boa — three.js
// O rótulo é redesenhado em código (canvas) com as informações do rótulo original.
const progress = p => window.dispatchEvent(new CustomEvent('scene-progress', { detail: p }));
progress(.15);

let THREE, RoomEnvironment;
try {
  THREE = await import('./vendor/three.module.min.js');
  ({ RoomEnvironment } = await import('./vendor/RoomEnvironment.js'));
} catch (e) {
  console.warn('three.js indisponível', e);
  document.getElementById('scene').style.display = 'none';
  window.dispatchEvent(new Event('scene-failed'));
  throw e;
}
progress(.55);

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
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const BG = new THREE.Color('#0b0606');
const scene = new THREE.Scene();
scene.background = BG;
const camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
camera.position.set(0, 0, 9);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;

/* ---------- luzes ---------- */
const key = new THREE.DirectionalLight('#fff3ea', 2.2); key.position.set(3, 4, 5); scene.add(key);
const rim = new THREE.DirectionalLight('#ff2a1a', 2.6); rim.position.set(-4, 2, -4); scene.add(rim);
const rim2 = new THREE.DirectionalLight('#ff5a2a', 1.6); rim2.position.set(4, -1, -3); scene.add(rim2);
scene.add(new THREE.AmbientLight('#ffffff', .15));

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

/* ---------- rótulo: logo oficial enviado + verso com as informações ---------- */
await Promise.all([
  document.fonts.load('900 100px Archivo'), document.fonts.load('800 40px Archivo'),
  document.fonts.load('700 24px Manrope'), document.fonts.load('600 24px Manrope')
]).catch(() => { });
progress(.65);

const RED = '#e3121b', GREEN = '#0f5c14', INK = '#1a0c0b';
const texLoader = new THREE.TextureLoader();
const loadTex = url => new Promise((res, rej) => texLoader.load(url, res, undefined, rej));
const [logoT, logoD] = await Promise.all([loadTex('assets/logo-tradicional.webp'), loadTex('assets/logo-defumada.webp')]);
const maxAniso = renderer.capabilities.getMaxAnisotropy();
for (const t of [logoT, logoD]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; }
progress(.8);

// EAN-13 real (escaneável), a partir do número impresso no rótulo
function ean13(code) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
  const R = L.map(s => [...s].map(b => b === '0' ? '1' : '0').join(''));
  const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const d = [...code].map(Number);
  let s = '101';
  for (let i = 1; i <= 6; i++) s += (P[d[0]][i - 1] === 'L' ? L : G)[d[i]];
  s += '01010';
  for (let i = 7; i <= 12; i++) s += R[d[i]];
  return s + '101';
}
function wrap(x, txt, X, y, maxW, lh) {
  let line = '';
  for (const word of txt.split(' ')) {
    const test = line ? line + ' ' + word : word;
    if (x.measureText(test).width > maxW && line) { x.fillText(line, X, y); y += lh; line = word; } else line = test;
  }
  x.fillText(line, X, y); return y + lh;
}
function backTexture(flavor) {
  const W = 600, H = 992, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), M = 30, CW = W - M * 2;
  x.fillStyle = '#fbf9f5'; x.fillRect(0, 0, W, H);
  x.strokeStyle = RED; x.lineWidth = 7; x.beginPath(); x.roundRect(8, 8, W - 16, H - 16, 18); x.stroke();
  x.drawImage(logoT.image, W - M - 92, 20, 92, 85);
  let y = 64;
  x.fillStyle = RED; x.font = '900 37px Archivo'; x.fillText('Informação Nutricional', M, y);
  x.fillStyle = INK; x.font = '800 22px Manrope'; y += 34;
  x.fillText('Porção de 10 g (1 colher de sopa)', M, y); y += 28;
  x.fillText('Sódio: 1 mg (0% VD)', M, y); y += 30;
  x.font = '700 19.5px Manrope';
  y = wrap(x, 'Não contém quantidades significativas de carboidratos, gorduras totais, gorduras saturadas, gorduras trans e fibra alimentar.', M, y, CW, 24) + 4;
  x.fillStyle = RED; x.font = '700 17.5px Manrope';
  y = wrap(x, '% Valores Diários de referência com base em uma dieta de 2.000 kcal ou 8.400 kJ. Seus Valores Diários podem ser maiores ou menores dependendo de sua necessidade energética.', M, y, CW, 22) + 6;
  x.font = '800 21px Manrope'; x.fillText('Ingredientes:', M, y);
  const iw = x.measureText('Ingredientes: ').width;
  x.fillStyle = INK; x.font = '700 21px Manrope'; x.fillText('Pimenta-malagueta,', M + iw, y); y += 26;
  x.fillText('vinagre e sal.', M, y); y += 26;
  x.fillText('Conservar em local fresco e arejado.', M, y); y += 36;
  x.textAlign = 'center';
  x.fillStyle = GREEN; x.font = '900 27px Archivo'; x.fillText('100% NATURAL', W / 2, y); y += 30;
  x.fillStyle = RED; x.font = '900 22px Archivo'; x.fillText('PRODUZIDO SEM CONSERVANTES', W / 2, y); y += 25;
  x.fillText('QUÍMICOS E AGENTES ARTIFICIAIS.', W / 2, y); y += 33;
  x.fillStyle = GREEN; x.font = '900 25px Archivo'; x.letterSpacing = '6px'; x.fillText('Agite antes de usar.', W / 2, y); x.letterSpacing = '0px'; y += 30;
  x.fillStyle = RED; x.font = '900 18px Archivo'; x.fillText('INDÚSTRIA BRASILEIRA', W / 2, y); y += 23;
  x.fillStyle = INK; x.font = '600 16.5px Manrope';
  ['Fabricado e envasado por: PIMENTA DA BOA®', 'Nilópolis/RJ - Brasil | CNPJ: 37.909.119/0001-91', 'Inscrição Estadual: 13620911', 'TEL: 21 98391-9300 | SAC: 21 3743-2177']
    .forEach(l => { x.fillText(l, W / 2, y); y += 20; });
  x.fillStyle = RED; x.font = '800 23px Manrope'; x.fillText('www.pimentadaboa.com.br', W / 2, y + 4); y += 18;
  for (const s of ['SEM GLÚTEN', 'PRODUTO ARTESANAL']) {
    x.fillStyle = RED; x.beginPath(); x.roundRect(M, y, CW, 44, 22); x.fill();
    x.fillStyle = '#fff'; x.font = 'italic 900 29px Archivo'; x.fillText(s, W / 2, y + 33); y += 52;
  }
  x.textAlign = 'left';
  x.strokeStyle = RED; x.lineWidth = 3; x.beginPath(); x.roundRect(M, y, CW, 88, 14); x.stroke();
  x.fillStyle = INK; x.font = '800 21px Manrope';
  ['Fabricação:', 'Validade:', 'Lote:'].forEach((l, i) => x.fillText(l, M + 18, y + 27 + i * 25)); y += 98;
  const code = flavor === 'defumada' ? '0602883881709' : '0602883881600', bits = ean13(code);
  const bh = H - 22 - y, mw = 4.7, bw = bits.length * mw, bx = (W - bw) / 2 + 10;
  x.strokeStyle = flavor === 'defumada' ? GREEN : INK; x.lineWidth = 4; x.beginPath(); x.roundRect(M, y, CW, bh, 10); x.stroke();
  x.fillStyle = INK;
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] !== '1') continue;
    const guard = i < 3 || (i >= 45 && i < 50) || i >= 92;
    x.fillRect(bx + i * mw, y + 10, mw + .3, bh - (guard ? 22 : 44));
  }
  x.font = '600 27px Manrope'; x.textAlign = 'center';
  x.fillText(code[0], bx - 20, y + bh - 14);
  x.fillText(code.slice(1, 7).split('').join(' '), bx + 3 * mw + 21 * mw, y + bh - 14);
  x.fillText(code.slice(7).split('').join(' '), bx + 50 * mw + 21 * mw, y + bh - 14);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
}
function sauceTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = 'rgb(205,205,205)'; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i++) { // sementes e pedacinhos de pimenta
    const r = Math.random(), s = 1 + Math.random() * 2.6;
    x.fillStyle = r < .55 ? `rgba(255,${200 + Math.random() * 55 | 0},150,${.5 + Math.random() * .5})` : `rgba(90,90,90,${.25 + Math.random() * .4})`;
    x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 512, s, s * (.6 + Math.random() * .5), Math.random() * 3, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t;
}
const tex = {
  tradicional: { f: logoT, b: backTexture('tradicional') },
  defumada: { f: logoD, b: backTexture('defumada') }
};
progress(.9);

/* ---------- garrafa (proporções medidas no vídeo do produto) ---------- */
const bottle = new THREE.Group(); scene.add(bottle);
const BS = .82;
const body = new THREE.Group(); body.scale.setScalar(BS); body.position.y = -2.52 * BS; bottle.add(body);

const outline = new THREE.SplineCurve([
  [0, 0], [.55, 0], [.61, .025], [.63, .09], [.63, .8], [.63, 1.6], [.63, 2.44], [.623, 2.57], [.6, 2.68], [.545, 2.79], [.47, 2.89],
  [.405, 2.96], [.37, 3.02], [.352, 3.1], [.346, 3.3], [.346, 3.9], [.348, 4.12], [.362, 4.19], [.381, 4.25], [.376, 4.31],
  [.345, 4.38], [.312, 4.45], [.296, 4.51], [.28, 4.58]
].map(([a, b]) => new THREE.Vector2(a, b)));
const outerPts = outline.getPoints(220);
outerPts[0].set(0, 0);
const glassMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0, transmission: 1, thickness: .12, ior: 1.45, clearcoat: 0, envMapIntensity: .55, specularIntensity: 1 });
const glass = new THREE.Mesh(new THREE.LatheGeometry(outerPts, 112), glassMat);
body.add(glass);

const FILL = 4.4;
const saucePts = outerPts.filter(p => p.y > .06 && p.y < FILL).map(p => new THREE.Vector2(p.x * .9, p.y));
saucePts.unshift(new THREE.Vector2(0, .07));
saucePts.push(new THREE.Vector2(0, FILL));
// cor medida no vídeo: vermelho-escuro amarronzado da malagueta
const SAUCE = { tradicional: new THREE.Color('#6e1205'), defumada: new THREE.Color('#4c1607') };
const sauceMat = new THREE.MeshPhysicalMaterial({ color: SAUCE.tradicional.clone(), map: sauceTexture(), roughness: .42, clearcoat: .35, clearcoatRoughness: .3, sheen: .15, sheenColor: new THREE.Color('#ff4a1f'), emissive: new THREE.Color('#120100'), envMapIntensity: .6 });
const sauce = new THREE.Mesh(new THREE.LatheGeometry(saucePts, 80), sauceMat);
body.add(sauce);

const CAP_R = .296, CAP_H = .48, CAP_Y = 4.5 + CAP_H / 2;
const capGeo = new THREE.CylinderGeometry(CAP_R, CAP_R, CAP_H, 180, 1);
{ // frisos finos da tampa
  const p = capGeo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const r = Math.hypot(v.x, v.z);
    if (r > .25 && Math.abs(v.y) < CAP_H / 2 - .015) { const a = Math.atan2(v.z, v.x), k = 1 + .02 * (Math.sin(a * 72) > 0 ? 1 : 0); p.setXYZ(i, v.x * k, v.y, v.z * k); }
  }
  capGeo.computeVertexNormals();
}
const capMat = new THREE.MeshPhysicalMaterial({ color: '#b8081a', roughness: .3, clearcoat: .8, clearcoatRoughness: .2 });
const cap = new THREE.Mesh(capGeo, capMat); cap.position.y = CAP_Y; body.add(cap);
const capTop = new THREE.Mesh(new THREE.SphereGeometry(CAP_R, 72, 16, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
capTop.scale.y = .12; capTop.position.y = CAP_Y + CAP_H / 2 - .005; body.add(capTop);

// fita branca lisa no gargalo, como no produto
const band = new THREE.Mesh(new THREE.CylinderGeometry(.358, .358, 1.12, 112, 1, true), new THREE.MeshStandardMaterial({ color: '#f1efeb', roughness: .88 }));
band.position.y = 3.65; body.add(band);

// rótulo da frente: a arte oficial (losango), envolvendo o corpo como no frasco real
const LH = 2.17, LW = LH * 1054 / 978, LR = .642;
const labelMat = new THREE.MeshPhysicalMaterial({ map: tex.tradicional.f, alphaTest: .5, alphaToCoverage: true, roughness: .38, clearcoat: .35, clearcoatRoughness: .4 });
const label = new THREE.Mesh(new THREE.CylinderGeometry(LR, LR, LH, 160, 1, true, -LW / LR / 2, LW / LR), labelMat);
label.position.y = 1.205; body.add(label);
// verso: tabela nutricional e dados de fabricação
const BH = 2.3, BW = BH * 600 / 992, BR = .638;
const backMat = new THREE.MeshPhysicalMaterial({ map: tex.tradicional.b, roughness: .45, clearcoat: .25 });
const back = new THREE.Mesh(new THREE.CylinderGeometry(BR, BR, BH, 96, 1, true, Math.PI - BW / BR / 2, BW / BR), backMat);
back.position.y = 1.26; body.add(back);

/* ---------- halo de partículas (anéis pontilhados) ---------- */
const haloPos = [], haloR = [];
for (let r = 1.35; r < 4.2; r += .2) {
  const n = Math.round(Math.PI * 2 * r / .075);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; haloPos.push(Math.cos(a) * r, Math.sin(a) * r, 0); haloR.push(r); }
}
const haloGeo = new THREE.BufferGeometry();
haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
haloGeo.setAttribute('aR', new THREE.Float32BufferAttribute(haloR, 1));
const haloMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color('#ff2418') }, uA: { value: 1 }, uPx: { value: renderer.getPixelRatio() }, uHeat: { value: .4 } },
  vertexShader: `attribute float aR;uniform float uT,uPx,uHeat;varying float vW;varying float vR;
  void main(){vec3 p=position;float w=sin(aR*5.-uT*1.6)*.5+.5;vW=w;vR=aR;
  p.z+=w*(.25+uHeat*.35);p.xy*=1.+w*.02;
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(2.+w*3.)*uPx*(9./-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform vec3 uCol;uniform float uA;varying float vW;varying float vR;
  void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
  float a=(1.-smoothstep(.2,.5,d))*(.18+vW*.75)*uA*smoothstep(4.2,2.6,vR);gl_FragColor=vec4(uCol*(1.+vW),a);}`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
});
const halo = new THREE.Points(haloGeo, haloMat); halo.position.z = -1.6; scene.add(halo);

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
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
});
const embers = new THREE.Points(emGeo, emMat); scene.add(embers);

/* ---------- poses por seção ---------- */
const POSES = {
  hero: { xf: .5, yf: 0, s: 1, rz: -.1, spin: .35 },
  manifesto: { xf: -.56, yf: 0, s: .86, rz: .18, spin: .2 },
  sabores: { anchor: '#stage', s: .82, rz: 0, spin: 0, face: 1 },
  ingredientes: { xf: .7, yf: -.05, s: .74, rz: -.45, spin: .25 },
  ardencia: { xf: .74, yf: 0, s: .72, rz: .12, spin: .3 },
  harmonize: { xf: .64, yf: .1, s: .74, rz: -2.35, spin: .15 },
  off: { xf: .5, yf: 2.3, s: .6, rz: .6, spin: .2, fade: 1 }
};
const MOBILE = {
  hero: { xf: 0, yf: .33, s: .5, rz: -.08, spin: .35 },
  sabores: { anchor: '#stage', s: .78, rz: 0, spin: 0, face: 1 },
  off: { xf: .2, yf: 2.4, s: .5, rz: .6, spin: .2, fade: 1 }
};
const secs = [...document.querySelectorAll('[data-pose]')];
const st = { x: 0, y: 0, s: 1, rz: 0, spin: .35, face: 0, fade: 0 };
let spin = 0, drag = 0, flip = 0, shakeT = 0, burst = 0, mx = 0, my = 0;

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
  return { x, y, s: p.s, rz: p.rz, spin: reduced ? 0 : p.spin, face: p.face || 0, fade: p.fade || 0 };
}
const ss = t => t * t * (3 - 2 * t);
function target() {
  const mobile = innerWidth < 860;
  const vh = innerHeight;
  const d = secs.map(s => { const r = s.getBoundingClientRect(); return r.top + r.height / 2 - vh / 2; });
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
let flipTarget = 0;
window.addEventListener('flavor', e => {
  const f = e.detail;
  labelMat.map = tex[f].f; backMat.map = tex[f].b; labelMat.needsUpdate = backMat.needsUpdate = true;
  sauceTarget.copy(SAUCE[f]);
  haloTarget.set(f === 'defumada' ? '#ff6a1a' : '#ff2418');
  if (!reduced && started) flipTarget += Math.PI * 2;
});
window.addEventListener('shake', () => { shakeT = 1; burst = 1; });
const sauceTarget = SAUCE.tradicional.clone(), haloTarget = new THREE.Color('#ff2418');

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < 600 ? 42 : 35; camera.updateProjectionMatrix();
  glowMat.uniforms.uAsp.value = w / h;
}
addEventListener('resize', resize); resize();

/* ---------- loop ---------- */
const clock = new THREE.Clock();
let started = false;
const v3 = new THREE.Vector3();
function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  const tg = target(), k = 1 - Math.exp(-dt * 5);
  for (const key in st) st[key] += (tg[key] - st[key]) * k;

  spin += st.spin * dt;
  if (st.face > .01) { const n = Math.round(spin / (Math.PI * 2)) * Math.PI * 2; spin += (n - spin) * st.face * k * .8; }
  const DB = window.DB || {};
  drag += ((DB.drag || 0) - drag) * (1 - Math.exp(-dt * 8));
  flip += (flipTarget - flip) * (1 - Math.exp(-dt * 3.2));
  shakeT = Math.max(0, shakeT - dt * .9); burst = Math.max(0, burst - dt * .7);
  const sh = reduced ? 0 : shakeT;

  bottle.position.set(st.x + mx * .08, st.y - my * .06 + Math.sin(t * 1.2) * .05 * (reduced ? 0 : 1) + Math.abs(Math.sin(t * 22)) * .18 * sh, 0);
  bottle.scale.setScalar(st.s);
  bottle.rotation.set(my * .12, spin + drag + flip + mx * .25, st.rz + Math.sin(t * 34) * .28 * sh);

  sauceMat.color.lerp(sauceTarget, k);
  haloMat.uniforms.uCol.value.lerp(haloTarget, k);
  const vis = 1 - st.fade;
  halo.position.x = st.x; halo.position.y = st.y * .85; halo.scale.setScalar(st.s * (1 + sh * .15));
  halo.rotation.z = t * .05;
  haloMat.uniforms.uT.value = reduced ? 1 : t; haloMat.uniforms.uA.value = .35 + vis * .65;
  haloMat.uniforms.uHeat.value = emMat.uniforms.uHeat.value = DB.heat ?? .4;
  embers.position.set(st.x, st.y * .7, 0); embers.scale.setScalar(.6 + st.s * .5);
  emMat.uniforms.uT.value = reduced ? 0 : t; emMat.uniforms.uBurst.value = ss(burst); emMat.uniforms.uA.value = .5 + vis * .5;

  v3.set(st.x, st.y, 0).project(camera);
  glowMat.uniforms.uC.value.set(v3.x * .5 + .5, v3.y * .5 + .5);
  glowMat.uniforms.uA.value = .45 + vis * .55;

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
