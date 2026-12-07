// Cena WebGL da Pimenta da Boa — three.js
// As garrafas são as FOTOS OFICIAIS enviadas (sem nenhuma alteração; só o fundo branco virou transparente).
// Topo: ao abrir o site, uma gota de pimenta cai em cada garrafa, gira e vira a garrafa; depois as duas
// (Vermelha Tradicional e Verde Defumada) brindam, abrem a tampa, viram e derramam a pimenta.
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
  await new Promise(() => {});                     // para aqui, sem erro: a página mostra as fotos no lugar da cena
}
progress(.5);
const { IMG_W, IMG_H, AXIS_X, TOP, BOT, BOTTLE_H, K, MIDY, CAP_Y, PROF, profY, duoPose, CYCLE, CLINK_T, SHAKES, POUR_A, POUR_B, CONTACT_Y, DUO_EXT,
  CAP_SEAT, CAP_SEAT_EDGE, CAP_R_PX, CAPC_Y, LIP_Y, FIN_H_PX, FIN_R_PX, capPose } = G;

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('scene');
let renderer;
try {
  // three.js precisa de WebGL 2: sem ele, nem tenta (evita os avisos de erro do three.js no console)
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) throw new Error('WebGL 2 indisponível');
  probe.getExtension('WEBGL_lose_context')?.loseContext();          // devolve o contexto de teste
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  console.warn('cena 3D indisponível:', e.message);
  canvas.style.display = 'none';
  window.dispatchEvent(new Event('scene-failed'));
  await new Promise(() => {});
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const BG = new THREE.Color('#fef4e3');                 // creme do site original; depois segue a cor de cada seção
const scene = new THREE.Scene();
scene.background = BG;
const camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
camera.position.set(0, 0, 9);
const TAU = Math.PI * 2;

/* ---------- fundo com brilho ---------- */
const glowMat = new THREE.ShaderMaterial({
  uniforms: { uC: { value: new THREE.Vector2(.7, .5) }, uCol: { value: new THREE.Color('#fffbf4') }, uBg: { value: BG.clone() }, uA: { value: 1 }, uAsp: { value: 1 } },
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
  console.warn('fotos das garrafas indisponíveis', e);
  canvas.style.display = 'none';
  window.dispatchEvent(new Event('scene-failed'));
  await new Promise(() => {});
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
// corte da tampa: segue a borda de baixo da tampa na foto (y ≈ 183,4 no meio, 185,8 perto dos cantos).
// capMask = 1 na tampa, 0 no corpo; fe = largura da transição em px da foto (0 = corte seco: encaixada, sem fresta)
const CUT = `float seatY(float dx){return ${CAP_SEAT.toFixed(2)}+${(CAP_SEAT_EDGE - CAP_SEAT).toFixed(2)}*smoothstep(30.,66.,abs(dx));}
vec2 photoPx(vec2 uv){return vec2(uv.x*${IMG_W.toFixed(1)},(1.-uv.y)*${IMG_H.toFixed(1)});}
float capMask(vec2 uv,float fe){vec2 p=photoPx(uv);return clamp((seatY(p.x-${AXIS_X.toFixed(2)})-p.y)/max(fe,.001)+.5,0.,1.);}
// o corpo cobre ov px a mais por baixo da tampa enquanto ela está encaixada: nenhuma fresta de 1 pixel na borda
float bodyMask(vec2 uv,float fe,float ov){vec2 p=photoPx(uv);return 1.-clamp((seatY(p.x-${AXIS_X.toFixed(2)})-ov-p.y)/max(fe,.001)+.5,0.,1.);}
// molho no gargalo: com a garrafa de cabeça para baixo o molho desce e enche o vidro até a boca (a cor é a do molho
// da própria foto); os brilhos do vidro continuam por cima
vec3 sauce(vec3 c){float l=dot(c,vec3(.3,.59,.11));return mix(c*vec3(.96,.08,.012),c,smoothstep(.9,1.,l)*.7);}`;
const NECK_END = 242;                                   // onde começa o rótulo verde do gargalo (px da foto)
const LIP_PX = CAP_SEAT - FIN_H_PX;                     // a boca
// raio da silhueta da garrafa (px da foto) em cada linha da foto, medido na própria foto (PROF, de 3 em 3 linhas)
function profR(row) {
  const n = PROF.length, a = profY(n - 2);
  if (row <= profY(0)) return PROF[0];
  if (row >= a) return PROF[n - 2] + (PROF[n - 1] - PROF[n - 2]) * Math.min(1, (row - a) / (BOT - a));
  const f = (row - profY(0)) / 3, i = Math.floor(f);
  return PROF[i] + (PROF[i + 1] - PROF[i]) * (f - i);
}
// o mesmo perfil numa textura de 1 linha (para o molho tomar a forma da garrafa na abertura)
const PROF_N = 512, PROF_TEX = (() => {
  const d = new Uint8Array(PROF_N * 4);
  for (let i = 0; i < PROF_N; i++) { d[i * 4] = Math.round(profR(TOP + (BOT - TOP) * i / (PROF_N - 1)) / 160 * 255); d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, PROF_N, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
})();
// Abertura: o molho sobe pela silhueta (uRev = frente do molho, em linhas da foto) e, logo atrás dele, a foto
// aparece (uRev2). No fim (uIn = 0) é a foto exatamente como ela é.
const INTRO_GLSL = `uniform float uIn,uRev,uRev2,uSw;uniform sampler2D uProf;
vec4 intro(vec4 c,vec2 uv){vec2 p=photoPx(uv);float dx=p.x-${AXIS_X.toFixed(2)};
  float r=max(texture2D(uProf,vec2((p.y-${TOP}.)/${BOT - TOP}.*${((PROF_N - 1) / PROF_N).toFixed(6)}+${(.5 / PROF_N).toFixed(6)},.5)).r*160.,6.);
  float nx=clamp(dx/r,-1.,1.),nz=sqrt(max(0.,1.-nx*nx));
  // a superfície balança de leve (o molho está girando)
  float y1=p.y+nx*5.*sin(uSw*6.)+sin(dx*.055-uSw*9.)*2.2;
  float f1=smoothstep(uRev-1.6,uRev+1.6,y1);
  if(f1<=0.)return vec4(0.);
  float f2=smoothstep(uRev2-20.,uRev2+20.,y1);
  vec3 s=c.a>.002?c.rgb/c.a:vec3(0.);
  // molho com a forma da garrafa: vermelho fundo nas bordas, vivo no meio, faixas girando e os reflexos do vidro
  vec3 lq=mix(vec3(.42,.012,.006),vec3(.9,.075,.02),pow(nz,.65));
  lq*=1.+.09*sin(asin(nx)*3.+p.y*.028-uSw*11.);
  lq+=vec3(1.,.86,.8)*(exp(-pow((nx+.5)/.075,2.))*.65+exp(-pow((nx-.64)/.045,2.))*.25);
  lq=mix(lq,vec3(.98,.62,.56),pow(1.-nz,3.)*.28);
  lq+=vec3(1.,.82,.76)*exp(-pow((y1-uRev-3.5)/2.4,2.))*.5;
  return vec4(mix(lq,s,f2)*c.a,c.a)*f1;}`;
const introUniforms = () => ({ uIn: { value: 0 }, uRev: { value: 0 }, uRev2: { value: 0 }, uSw: { value: 0 }, uProf: { value: PROF_TEX } });
// a foto (uCut = 1: sem a tampa, que está sendo desenhada solta)
const photoMat = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 1 }, uCut: { value: 0 }, uFe: { value: 0 }, uOv: { value: 0 }, uFront: { value: 1e4 }, ...introUniforms() },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D uMap;uniform float uOp,uCut,uFe,uOv,uFront;varying vec2 vUv;${CUT}${INTRO_GLSL}
  void main(){vec4 c=texture2D(uMap,vUv);float k=uCut>.5?bodyMask(vUv,uFe,uOv):1.;
    if(uFront<${NECK_END}.){vec2 p=photoPx(vUv);
      // dentro do furo do gargalo (raio ≈ 56 px): as paredes grossas do vidro continuam claras
      float f=smoothstep(uFront-1.5,uFront+1.5,p.y)*(1.-smoothstep(${NECK_END - 1.5},${NECK_END + 1}.,p.y))*step(seatY(p.x-${AXIS_X.toFixed(2)}),p.y)
        *(1.-smoothstep(50.,58.,abs(p.x-${AXIS_X.toFixed(2)})));
      if(f>0.){f*=texture2D(uMap,vUv+vec2(${(5 / IMG_W).toFixed(6)},0.)).a*texture2D(uMap,vUv-vec2(${(5 / IMG_W).toFixed(6)},0.)).a;c.rgb=mix(c.rgb,sauce(c.rgb),f);}}
    if(uIn>.5)c=intro(c,vUv);
    gl_FragColor=c*(uOp*k);}`,
  depthWrite: false, depthTest: true, ...PREMUL
});
// o gargalo de rosca (textura própria, desenhada por gargalo.js) com o mesmo molho
const finMat = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 1 }, uFront: { value: 1e4 }, uBox: { value: new THREE.Vector4(GG.X0, GG.X1, GG.Y0, GG.Y1) } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D uMap;uniform float uOp,uFront;uniform vec4 uBox;varying vec2 vUv;${CUT}
  void main(){vec4 c=texture2D(uMap,vUv);
    if(uFront<${NECK_END}.){float y=uBox.z+(1.-vUv.y)*(uBox.w-uBox.z),dx=uBox.x+vUv.x*(uBox.y-uBox.x)-${AXIS_X.toFixed(2)};
      // na boca, o molho passa só pelo furinho do redutor de gotas: um fio vermelho no meio do vidro
      // (o redutor é um funil: largo embaixo da rosca, um furinho na boca)
      float w=6.+44.*smoothstep(${(LIP_PX + 46).toFixed(2)},${(CAP_SEAT + 1).toFixed(2)},y);
      float f=smoothstep(uFront-1.5,uFront+1.5,y)*smoothstep(${(LIP_PX + 1).toFixed(2)},${(LIP_PX + 3).toFixed(2)},y)*(1.-smoothstep(w,w+5.,abs(dx)));
      c.rgb=mix(c.rgb,sauce(c.rgb),f*c.a*.9);}
    gl_FragColor=c*uOp;}`,
  depthWrite: false, depthTest: true, ...PREMUL
});
// pré-passe de profundidade: o anel e as brasas passam por trás da garrafa
const depthMatFor = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 1 }, uCut: { value: 0 }, uFe: { value: 0 }, uOv: { value: 0 }, uIn: { value: 0 }, uRev: { value: 0 } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D uMap;uniform float uOp,uCut,uFe,uOv,uIn,uRev;varying vec2 vUv;${CUT}
  void main(){float k=uCut>.5?bodyMask(vUv,uFe,uOv):1.;if(texture2D(uMap,vUv).a*uOp*k<.5)discard;
    if(uIn>.5&&photoPx(vUv).y<uRev)discard;          // abertura: o que o molho ainda não formou não esconde nada
    gl_FragColor=vec4(0.);}`,
  colorWrite: false, depthWrite: true, depthTest: true
});

/* ---------- a tampa solta e o gargalo de rosca (aparecem quando a tampa sai) ---------- */
// A tampa é a própria tampa da foto. Ao girar, só o desenho em espiral (que aparece na faixa de reflexo da esquerda)
// anda com ela; a luz, que não gira, continua a da foto. Muito rápido, o desenho borra (como numa câmera).
const PDB = window.PDB || {};
const RL = PDB.RELEVO, GG = PDB.GARGALO;
let CAPS = !!(PDB.gargalo && PDB.relevo && RL && GG);
const PA = RL ? Math.asin((RL.x0 - AXIS_X) / CAP_R_PX) : 0, PW8 = Math.PI / 8;   // faixa: de x0 até ≈ x1, repete a cada 1/8 de volta
const capMat = (tex, det) => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uDet: { value: det }, uOp: { value: 1 }, uFe: { value: 0 }, uTw: { value: 0 }, uTwB: { value: 0 }, uTwOn: { value: 0 } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D uMap,uDet;uniform float uOp,uFe,uTw,uTwB,uTwOn;varying vec2 vUv;${CUT}
  const float CX=${AXIS_X.toFixed(2)},CR=${CAP_R_PX.toFixed(2)},PA=${PA.toFixed(5)},W=${PW8.toFixed(6)};
  vec3 det(float ph,float y){float x=CX+CR*sin(ph);
    return (texture2D(uDet,vec2((x-${RL ? RL.x0 : 0}.)/${RL ? RL.x1 - RL.x0 : 1}.,1.-(y-${RL ? RL.y0 : 0}.)/${RL ? RL.y1 - RL.y0 : 1}.)).rgb-.502)*.5;}
  void main(){vec2 p=photoPx(vUv);vec4 c=texture2D(uMap,vUv);
    if(uTwOn>.001){
      float ph=asin(clamp((p.x-CX)/CR,-1.,1.));
      float bm=uTwOn*smoothstep(PA,PA+.07,ph)*(1.-smoothstep(PA+W-.07,PA+W,ph))
        *smoothstep(${RL ? RL.y0 + 4 : 0}.,${RL ? RL.y0 + 12 : 1}.,p.y)*(1.-smoothstep(${RL ? RL.y1 - 12 : 0}.,${RL ? RL.y1 - 4 : 1}.,p.y));
      if(bm>0.){vec3 acc=vec3(0.);
        for(int k=0;k<4;k++){float a=ph-uTw-uTwB*(float(k)/3.-.5)-PA;acc+=det(PA+W-abs(mod(a,2.*W)-W),p.y);}
        c.rgb+=bm*(acc*(.25-smoothstep(.15,.6,uTwB)*.21)-det(ph,p.y));}
    }
    gl_FragColor=c*(capMask(vUv,uFe)*uOp);}`,
  depthWrite: false, depthTest: true, ...PREMUL
});
const capDepthMat = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 1 }, uFe: { value: 0 } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D uMap;uniform float uOp,uFe;varying vec2 vUv;${CUT}
  void main(){if(texture2D(uMap,vUv).a*capMask(vUv,uFe)*uOp<.5)discard;gl_FragColor=vec4(0.);}`,
  colorWrite: false, depthWrite: true, depthTest: true
});
const canvasTex = (cv, premul) => {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = premul; t.anisotropy = maxAniso;
  return t;
};
// retângulo da foto (colunas c0–c1, linhas r0–r1, em px) com a origem no eixo e na linha r; as UVs seguem a foto
function photoRect(c0, c1, r0, r1, r) {
  const g = new THREE.PlaneGeometry((c1 - c0) * K, (r1 - r0) * K);
  g.translate(((c0 + c1) / 2 - AXIS_X) * K, (r - (r0 + r1) / 2) * K, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (AXIS_X + p.getX(i) / K) / IMG_W, 1 - (r - p.getY(i) / K) / IMG_H);
  return g;
}
const capGeo = photoRect(AXIS_X - 80, AXIS_X + 80, TOP - 6, CAP_SEAT_EDGE + 5, (TOP + CAP_SEAT) / 2);   // origem no centro da tampa
let finGeo = null;
if (CAPS) {
  finGeo = new THREE.PlaneGeometry((GG.X1 - GG.X0) * K, (GG.Y1 - GG.Y0) * K);
  finGeo.translate(((GG.X0 + GG.X1) / 2 - AXIS_X) * K, (MIDY - (GG.Y0 + GG.Y1) / 2) * K, 0);
}
function addCap(A, tex) {
  const fT = canvasTex(PDB.gargalo(tex.image), true);
  const dT = canvasTex(PDB.relevo(tex.image), false);
  dT.generateMipmaps = false; dT.minFilter = dT.magFilter = THREE.LinearFilter;
  A.fm = finMat(fT); A.fdm = depthMatFor(fT);
  const fd = new THREE.Mesh(finGeo, A.fdm); fd.renderOrder = 1;
  A.fmesh = new THREE.Mesh(finGeo, A.fm);
  A.fin = new THREE.Group(); A.fin.add(fd, A.fmesh);
  A.cm = capMat(tex, dT); A.cdm = capDepthMat(tex);
  const cd = new THREE.Mesh(capGeo, A.cdm); cd.renderOrder = 1;
  A.cmesh = new THREE.Mesh(capGeo, A.cm);
  A.cap = new THREE.Group(); A.cap.add(cd, A.cmesh);
  A.fin.visible = A.cap.visible = false;
  A.g.add(A.fin, A.cap);
  A.C = {}; A.twPrev = 0; A.capZ = 0;
}
const bottle = new THREE.Group(); scene.add(bottle);
function makeActor(tex, side) {
  const g = new THREE.Group();
  const dm = depthMatFor(tex), m = photoMat(tex);
  const d = new THREE.Mesh(planeGeo, dm); d.renderOrder = 1;
  const mesh = new THREE.Mesh(planeGeo, m); mesh.renderOrder = 2;
  g.add(d, mesh); bottle.add(g);
  return { g, m, dm, mesh, side, P: {}, tip: new THREE.Vector3(), last: new THREE.Vector3(), tipV: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), acc: 0, fresh: true, split: false, fill: 0 };
}
const AT = makeActor(texT, -1), AD = makeActor(texD, 1);   // Tradicional à esquerda, Defumada à direita
if (CAPS) {
  try { addCap(AT, texT); addCap(AD, texD); }
  catch (e) { console.warn('tampa solta indisponível', e); CAPS = false; for (const A of [AT, AD]) if (A.fin) A.g.remove(A.fin, A.cap); }
}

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
  uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color('#c90002') }, uA: { value: 1 }, uPx: { value: renderer.getPixelRatio() }, uHeat: { value: .4 }, uWave: { value: 0 } },
  vertexShader: `attribute float aR;uniform float uT,uPx,uHeat,uWave;varying float vW;varying float vR;
  void main(){vec3 p=position;float w=sin(aR*5.-uT*1.6)*.5+.5;vW=w;vR=aR;
  float wave=uWave*exp(-pow((aR-1.3-(1.-uWave)*3.),2.)*3.);
  p.z+=w*(.25+uHeat*.35)+wave*.6;p.xy*=1.+w*.02+wave*.04;
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(2.+w*3.+wave*3.)*uPx*(9./-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform vec3 uCol;uniform float uA;varying float vW;varying float vR;
  void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
  float a=(1.-smoothstep(.3,.5,d))*(.1+vW*.55)*uA*smoothstep(4.2,2.6,vR);gl_FragColor=vec4(uCol,a);
  #include <colorspace_fragment>
  }`,
  transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending
});
const halo = new THREE.Points(haloGeo, haloMat); halo.position.z = -1.6; halo.renderOrder = 0; scene.add(halo);

/* ---------- anel em órbita (passa na frente e atrás da garrafa) ---------- */
const ON = 260, oPos = new Float32Array(ON * 3), oRnd = new Float32Array(ON);
for (let i = 0; i < ON; i++) { oPos.set([i / ON * Math.PI * 2, 0, 0], i * 3); oRnd[i] = Math.random(); }
const orbGeo = new THREE.BufferGeometry();
orbGeo.setAttribute('position', new THREE.BufferAttribute(oPos, 3));
orbGeo.setAttribute('aRnd', new THREE.BufferAttribute(oRnd, 1));
const orbMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uPx: { value: renderer.getPixelRatio() }, uA: { value: 1 }, uCol: { value: new THREE.Color('#c90002') } },
  vertexShader: `attribute float aRnd;uniform float uT,uPx;varying float vA;
  void main(){float a=position.x+uT*.35;float r=1.32+sin(a*3.+aRnd*6.)*.03+(aRnd-.5)*.05;
  vec3 p=vec3(cos(a)*r,(aRnd-.5)*.06,sin(a)*r);
  vA=.35+.65*smoothstep(-1.,1.,p.z);
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(1.6+aRnd*2.6)*uPx*(9./-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform float uA;uniform vec3 uCol;varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
  gl_FragColor=vec4(uCol,smoothstep(.5,.3,d)*vA*uA*.9);
  #include <colorspace_fragment>
  }`,
  transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending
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
  uniforms: { uT: { value: 0 }, uBurst: { value: 0 }, uPx: { value: renderer.getPixelRatio() }, uA: { value: 1 }, uHeat: { value: .4 }, uC1: { value: new THREE.Color('#c90002') }, uC2: { value: new THREE.Color('#e8961e') } },
  vertexShader: `attribute float aRnd;uniform float uT,uBurst,uPx,uHeat;varying float vA;varying float vK;
  void main(){vec3 p=position;float sp=.15+aRnd*.35+uHeat*.25;
  p.y=mod(p.y+uT*sp+3.,6.)-3.;p.x+=sin(uT*.8+aRnd*20.)*.15;
  vec2 dir=normalize(p.xz+.0001);p.xz+=dir*uBurst*(1.+aRnd*2.5);p.y+=uBurst*aRnd*1.5;
  vA=smoothstep(3.,1.5,abs(p.y))*(.4+aRnd*.6);vK=fract(aRnd*7.31);
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(1.5+aRnd*3.5+uBurst*4.)*uPx*(9./-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform float uA;uniform vec3 uC1,uC2;varying float vA;varying float vK;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
  gl_FragColor=vec4(mix(uC1,uC2,step(.62,vK)),smoothstep(.5,.25,d)*vA*uA*.4);
  #include <colorspace_fragment>
  }`,
  transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending
});
const embers = new THREE.Points(emGeo, emMat); embers.renderOrder = 3; scene.add(embers);

/* ---------- gotas de pimenta (saem da boca quando as garrafas viram) ---------- */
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
  float a=smoothstep(.5,.2,d)*vA;gl_FragColor=vec4(mix(vec3(.87,.42,.02),vec3(.58,0.,.001),smoothstep(.1,.45,d)),a);
  #include <colorspace_fragment>
  }`, THREE.NormalBlending, 5);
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
  float core=exp(-r*r*30.);
  float star=exp(-abs(p.y)*34.)*exp(-abs(p.x)*2.6)+exp(-abs(p.x)*34.)*exp(-abs(p.y)*2.6)*.75;
  float a=clamp(core+star,0.,1.)*clamp(uA,0.,1.);
  vec3 c=mix(vec3(.87,.49,.1),vec3(.58,0.,.001),smoothstep(.05,.5,r));
  gl_FragColor=vec4(c,a);
  #include <colorspace_fragment>
  }`,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.NormalBlending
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
// seções com garrafa (.live) ficam transparentes: o fundo do canvas assume a cor delas (--bg-s do CSS)
const liveSecs = secs.filter(s => s.classList.contains('live'))
  .map(el => ({ el, c: new THREE.Color(getComputedStyle(el).getPropertyValue('--bg-s').trim() || '#fef4e3') }));
const bgT = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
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
const haloTarget = new THREE.Color('#c90002');
let spin = 0, spinV = 0;
window.addEventListener('flavor', e => {
  const f = e.detail;
  if (f === flavor) return;
  flavor = f;
  haloTarget.set(f === 'defumada' ? '#014c04' : '#c90002');   // vermelho / verde do site original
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

/* ---------- abertura: uma gota de pimenta cai, gira e vira a garrafa ----------
   Cai uma gota em cada garrafa (a da esquerda primeiro). No pé da garrafa ela se espalha e o molho sobe girando
   em espiral; por onde ele passa a garrafa se forma: primeiro o molho com a forma dela, logo atrás a foto.
   No alto a espiral se enrola sobre a tampa e se desfaz em gotinhas; fica a foto, exatamente como ela é.
   Só uma vez, ao abrir o site, e só no topo (quem chega já rolado ou prefere menos movimento vê as garrafas prontas). */
const Y_B = (MIDY - BOT) * K, Y_T = (MIDY - TOP) * K;          // pé e topo da garrafa (espaço local)
const IN = { TF: .62, SQ: .16, R0: .64, TR: 1.25, LAG: .2, LEAD: .1, SG: .18, WAIT: .3 };
const IN_RIB_END = IN.R0 + IN.TR + .42;                        // a espiral some
const IN_PHOTO_END = IN.R0 + IN.TR + IN.LAG + .12;             // a foto já está inteira
const IN_TOTAL = IN.SG + Math.max(IN_RIB_END, IN_PHOTO_END);
const INTRO = { on: !reduced, go: false, t: -IN.WAIT, done: reduced };
const loaderEl = document.getElementById('loader');
const RD = .26;                                                // raio da gota (espaço local da garrafa)
const SPAN = 1.6, PITCH_R = 1.25, RIB_W = .085, RIB_N = 150;   // espiral: altura visível, passo, meia largura

// a espiral de molho (uma fita grossa e brilhante em volta da garrafa)
const ribMat = new THREE.ShaderMaterial({
  uniforms: { uOp: { value: 1 } },
  vertexShader: `attribute float aV,aF,aX,aA;varying float vV,vF,vX,vA;
  void main(){vV=aV;vF=aF;vX=aX;vA=aA;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform float uOp;varying float vV,vF,vX,vA;
  void main(){float fw=fwidth(vV)*1.5+.001,a=(1.-smoothstep(1.-fw,1.,abs(vV)))*vA*uOp;if(a<.004)discard;
    float o=smoothstep(-.2,.2,vF);                                  // 1: o lado de fora (na frente); 0: o de dentro (atrás)
    vec3 n=normalize(vec3(vX,0.,vF)*(2.*o-1.)*sqrt(max(0.,1.-vV*vV))+vec3(0.,vV*.85,.25));
    vec3 L=normalize(vec3(-.42,.5,.76));
    float dif=max(dot(n,L),0.),sp=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),38.);
    vec3 c=mix(vec3(.45,.015,.008),vec3(.92,.085,.02),dif)*mix(.62,1.,o)+vec3(1.,.9,.85)*sp*mix(.35,1.,o);
    gl_FragColor=vec4(c,a);}`,
  transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide
});
function makeRibbon() {
  const n = (RIB_N + 1) * 2, geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), aV = new Float32Array(n), aF = new Float32Array(n), aX = new Float32Array(n), aA = new Float32Array(n);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aV', new THREE.BufferAttribute(aV, 1));
  for (const [k, a] of [['aF', aF], ['aX', aX], ['aA', aA]]) geo.setAttribute(k, new THREE.BufferAttribute(a, 1).setUsage(THREE.DynamicDrawUsage));
  const idx = [];
  for (let i = 0; i < RIB_N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  for (let i = 0; i <= RIB_N; i++) { aV[i * 2] = -1; aV[i * 2 + 1] = 1; }
  const mesh = new THREE.Mesh(geo, ribMat);
  mesh.frustumCulled = false; mesh.renderOrder = 2.6; mesh.visible = false;
  return { mesh, geo, pos, aF, aX, aA, cx: new Float32Array(RIB_N + 1), cy: new Float32Array(RIB_N + 1), cz: new Float32Array(RIB_N + 1), arc: new Float32Array(RIB_N + 1) };
}
// a gota (corpo um pouco mais estreito em cima e uma gotinha-satélite atrás) e, ao bater, a poça
const bigDropMat = () => new THREE.ShaderMaterial({
  uniforms: { uR: { value: new THREE.Vector2(1, 1) }, uSat: { value: new THREE.Vector2(0, 0) }, uOp: { value: 1 } },
  vertexShader: VS,
  fragmentShader: `uniform vec2 uR,uSat;uniform float uOp;varying vec2 vUv;
  void main(){vec2 p=(vUv*2.-1.)*3.;
    float ry=uR.y,rx=uR.x*(1.-.1*clamp(p.y/ry,-1.,1.));
    vec2 q=p/vec2(rx,ry);float d=(length(q)-1.)*min(rx,ry);
    vec2 sc=vec2(0.,ry+uSat.x);float ds=uSat.y>.01?length(p-sc)-uSat.y:1e3;
    float dd=min(d,ds),fw=fwidth(dd)*1.2+.002,a=(1.-smoothstep(-fw,fw,dd))*uOp;
    if(a<.004)discard;
    vec2 qq=ds<d?(p-sc)/max(uSat.y,.01):q;
    float z=sqrt(max(0.,1.-dot(qq,qq)));
    vec3 n=normalize(vec3(qq,z+.02)),L=normalize(vec3(-.45,.55,.7));
    float dif=max(dot(n,L),0.);
    vec3 c=mix(vec3(.42,.012,.006),vec3(.92,.09,.02),dif*.75+z*.25);
    c+=vec3(1.,.42,.18)*smoothstep(.7,0.,length(qq-vec2(.28,-.48)))*.45;                // a luz que atravessa o molho
    vec3 rf=reflect(-L,n);
    c+=vec3(1.,.93,.88)*(pow(max(rf.z,0.),90.)*1.3+pow(max(rf.z,0.),12.)*.12);          // o brilho
    c=mix(c,vec3(.3,0.,0.),pow(1.-z,3.)*.4);
    c+=vec3(1.,.82,.76)*pow(1.-z,9.)*.35;                                              // reflexo fino na borda
    gl_FragColor=vec4(c,a);}`,
  transparent: true, depthWrite: false, depthTest: true
});
const dropQuad = new THREE.PlaneGeometry(2, 2);
for (const A of [AT, AD]) {
  A.R = makeRibbon(); A.g.add(A.R.mesh);
  A.D = { mat: bigDropMat() }; A.D.mesh = new THREE.Mesh(dropQuad, A.D.mat);
  A.D.mesh.renderOrder = 2.7; A.D.mesh.visible = false; A.D.mesh.frustumCulled = false;
  bottle.add(A.D.mesh);
  A.hit = A.flick = false;
}
const Y_R = Y_B + RIB_W;                                          // a espiral nasce apoiada no chão, não abaixo dele
const headY = tau => Y_B + (Y_T + .22 - Y_B) * ss(clamp01((tau - IN.R0) / IN.TR));
// ponto do pé da garrafa no espaço do grupo das duas garrafas
const baseOf = (A, o) => { const rz = A.g.rotation.z; o.x = A.g.position.x - Math.sin(rz) * Y_B; o.y = A.g.position.y + Math.cos(rz) * Y_B; o.z = A.g.position.z; return o; };
const bo = {};
function introDrop(A, tau) {
  const M = A.D.mesh, U = A.D.mat.uniforms;
  if (tau < 0 || tau > IN.R0 + .3) { M.visible = false; return; }
  baseOf(A, bo);
  const top = (halfH() - bottle.position.y) / bottle.scale.y + RD * 4;   // nasce acima da tela
  let rx = 1, ry = 1, y, op = 1, sd = 0, sr = 0;
  if (tau < IN.TF) {
    const u = tau / IN.TF, v = 2 * (top - bo.y) * u / IN.TF;               // cai como em queda livre
    ry = 1 + Math.min(.3, v * .02); rx = 1 / Math.sqrt(ry);
    const wb = 1 + .045 * Math.sin(tau * 31); rx *= wb; ry /= wb;           // a gota oscila enquanto cai
    y = bo.y + (top - bo.y) * (1 - u * u) + ry * RD;
    const m = 1 - smooth(.45, .85, u); sd = .6 * m; sr = .2 * Math.sqrt(m);  // a gotinha de trás alcança a gota
  } else {
    const u = clamp01((tau - IN.TF) / IN.SQ), e = 1 - (1 - u) ** 3;
    const k = Math.exp(-(tau - IN.TF) * 9) * Math.sin((tau - IN.TF) * 34) * .12;
    rx = 1 + 1.25 * e + k - .35 * smooth(IN.R0, IN.R0 + .3, tau); ry = Math.max(.2, 1 - .68 * e - k * .5);
    y = bo.y + ry * RD;
    op = 1 - smooth(IN.R0 + .02, IN.R0 + .3, tau);
  }
  M.visible = true;
  M.position.set(bo.x, y, bo.z + .06);
  M.scale.set(RD * 3, RD * 3, 1);
  U.uR.value.set(rx, ry); U.uSat.value.set(sd, sr); U.uOp.value = op * A.m.uniforms.uOp.value;
}
function introRibbon(A, tau, m) {
  const R = A.R, t0 = IN.R0 - .02;
  if (tau < t0 || tau > IN_RIB_END) { R.mesh.visible = false; return; }
  const yh = headY(tau) + .2 * smooth(IN.R0 + IN.TR - .1, IN_RIB_END, tau);
  const len = 1 - smooth(IN.R0 + IN.TR - .14, IN_RIB_END - .02, tau);
  const wid = smooth(t0, IN.R0 + .16, tau) * (1 - .55 * smooth(IN.R0 + IN.TR - .05, IN_RIB_END, tau));
  const th0 = TAU * (yh - Y_B) / PITCH_R + 1.7 * (tau - IN.R0) - .5;
  const yt = Math.max(Y_R, Math.min(yh, yh - SPAN * len)), yh1 = Math.max(yh, Y_R);
  // linha central da espiral (raio = o da garrafa naquela altura + uma folga que abre na cabeça e no pé)
  let arc = 0;
  for (let i = 0; i <= RIB_N; i++) {
    const s = i / RIB_N, y = yt + (yh1 - yt) * s, th = th0 - TAU * (yh1 - y) / PITCH_R;
    const r = profR(MIDY - y / K) * K + .08 + .1 * smooth(.7, 1, s) + .22 * smooth(Y_B + .45, Y_B, y);
    R.cx[i] = m * r * Math.sin(th); R.cy[i] = y; R.cz[i] = r * Math.cos(th);
    if (i) arc += Math.hypot(R.cx[i] - R.cx[i - 1], R.cy[i] - R.cy[i - 1], R.cz[i] - R.cz[i - 1]);
    R.arc[i] = arc;
    R.aF[i * 2] = R.aF[i * 2 + 1] = Math.cos(th); R.aX[i * 2] = R.aX[i * 2 + 1] = m * Math.sin(th);
  }
  const W = RIB_W * wid, op = A.m.uniforms.uOp.value;
  for (let i = 0; i <= RIB_N; i++) {
    const dh = arc - R.arc[i], dt0 = R.arc[i];
    const tip = dh < W ? Math.sqrt(Math.max(0, 1 - (1 - dh / W) ** 2)) : 1;   // cabeça redonda
    const w = W * tip * (.55 + .45 * smooth(0, .5, dt0));
    const j = i * 6;
    R.pos[j] = R.cx[i]; R.pos[j + 1] = R.cy[i] - w; R.pos[j + 2] = R.cz[i];
    R.pos[j + 3] = R.cx[i]; R.pos[j + 4] = R.cy[i] + w; R.pos[j + 5] = R.cz[i];
    R.aA[i * 2] = R.aA[i * 2 + 1] = op * smooth(0, .3, dt0);                // o rabo sai da poça
  }
  const g = R.geo.attributes;
  g.position.needsUpdate = g.aF.needsUpdate = g.aX.needsUpdate = g.aA.needsUpdate = true;
  R.mesh.visible = true;
  R.head = R.head || new THREE.Vector3();
  R.head.set(R.cx[RIB_N], R.cy[RIB_N], R.cz[RIB_N]);
  R.th = th0;
}
// respingos: quando a gota bate no pé da garrafa e quando a espiral se desfaz no alto
function introSplash(A) {
  baseOf(A, bo);
  const c = bottle.localToWorld(v3.set(bo.x, bo.y, bo.z + .06)), s = st.s;
  for (let i = 0; i < 16; i++) {
    const a = Math.PI * (.08 + Math.random() * .84), sp = (.9 + Math.random() * 1.6) * s;
    emit(SP, { x: c.x + Math.cos(a) * RD * s * .8, y: c.y + .01, z: c.z, vx: Math.cos(a) * sp * 1.4, vy: Math.sin(a) * sp * 1.1, vz: 0, size: (.03 + Math.random() * .05) * s, t: 0, life: .4 + Math.random() * .35, g: 9 * s, drag: .5, floor: c.y });
  }
  wave = 1; burst = Math.max(burst, .45);
}
function introFlick(A, m) {
  const R = A.R; if (!R.head) return;
  const c = A.g.localToWorld(v3.copy(R.head)), s = st.s;
  const tx = m * Math.cos(R.th), tz = -Math.sin(R.th);                    // para onde a espiral corre
  for (let i = 0; i < 8; i++) {
    const sp = (.7 + Math.random() * 1.1) * s;
    emit(SP, { x: c.x, y: c.y, z: c.z, vx: tx * sp + (Math.random() - .5) * .5 * s, vy: (.6 + Math.random() * 1.2) * s, vz: tz * sp * .5, size: (.025 + Math.random() * .035) * s, t: 0, life: .45 + Math.random() * .3, g: 7 * s, drag: .8 });
  }
}
function introFrame(dt, dw) {
  if (!INTRO.on || INTRO.done) return;
  if (!INTRO.go) INTRO.go = !loaderEl || loaderEl.classList.contains('done');
  if (INTRO.go && INTRO.t < 0 && dw < .5) INTRO.t = IN_TOTAL;                // abriu já rolado: sem abertura
  if (INTRO.go) INTRO.t += dt * (dw < .6 ? 6 : 1);                          // saiu do topo no meio: termina rápido
  const T = INTRO.t;
  for (const [A, m, tau] of [[AT, 1, T], [AD, -1, T - IN.SG]]) {
    const on = tau < IN_PHOTO_END;
    const u = A.m.uniforms, ud = A.dm.uniforms;
    u.uIn.value = ud.uIn.value = on ? 1 : 0;
    u.uRev.value = ud.uRev.value = MIDY - (headY(tau) - IN.LEAD) / K;
    u.uRev2.value = MIDY - (headY(tau - IN.LAG) - IN.LEAD) / K;
    u.uSw.value = Math.max(0, tau);
    introDrop(A, tau);
    introRibbon(A, tau, m);
    if (!A.hit && tau >= IN.TF) { A.hit = true; if (dw > .6) introSplash(A); }
    if (!A.flick && tau >= IN.R0 + IN.TR + .12) { A.flick = true; if (dw > .6) { A.g.updateMatrixWorld(true); introFlick(A, m); } }
  }
  if (T >= IN_TOTAL) {
    INTRO.done = true;
    for (const A of [AT, AD]) { A.m.uniforms.uIn.value = A.dm.uniforms.uIn.value = 0; A.R.mesh.visible = A.D.mesh.visible = false; }
  }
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
// tampa solta: pose relativa à garrafa (m = −1 na da direita, que é o espelho); f puxa de volta ao encaixe
function placeCap(A, C, f, m) {
  const on = C.open > 0 && f > .001 && A.g.visible;
  A.split = on;
  A.m.uniforms.uCut.value = A.dm.uniforms.uCut.value = on ? 1 : 0;
  A.fin.visible = A.cap.visible = on;
  if (!on) { A.twPrev = 0; return; }
  const x = m * C.x * f, y = CAPC_Y + (C.y - CAPC_Y) * f, z = m * C.z * f, rz = m * C.rz * f;
  A.cap.position.set(x, y, z); A.cap.rotation.z = rz;
  // borda da tampa e do corpo: seca enquanto encaixada (sem fresta), suave quando ela se afasta
  const disp = Math.hypot(x, y - CAPC_Y) / K + Math.abs(rz) * 80;
  A.m.uniforms.uFe.value = A.dm.uniforms.uFe.value = A.cm.uniforms.uFe.value = A.cdm.uniforms.uFe.value = 1.2 * smooth(.3, 3, disp);
  A.m.uniforms.uOv.value = A.dm.uniforms.uOv.value = .75 * (1 - smooth(.5, 2.5, disp));
  A.fm.uniforms.uOp.value = A.fdm.uniforms.uOp.value = A.cm.uniforms.uOp.value = A.cdm.uniforms.uOp.value = A.m.uniforms.uOp.value;
  A.cm.uniforms.uTw.value = C.tw; A.cm.uniforms.uTwOn.value = f;
  A.cm.uniforms.uTwB.value = Math.min(1, Math.abs(C.tw - A.twPrev)); A.twPrev = C.tw;
  A.capZ = A.g.position.z + z;
}
// ordem de desenho de trás para frente (garrafas e tampas soltas), para as bordas suaves se misturarem certo
const LAY = [{ z: 0, a: null, b: null }, { z: 0, a: null, b: null }, { z: 0, a: null, b: null }, { z: 0, a: null, b: null }];
const layOrd = [];
function sortLayers() {
  layOrd.length = 0;
  let i = 0;
  for (const A of [AT, AD]) {
    const L = LAY[i++]; L.z = A.g.position.z; L.a = A.split ? A.fmesh : null; L.b = A.mesh; layOrd.push(L);
    if (A.split) { const M = LAY[i++]; M.z = A.capZ; M.a = null; M.b = A.cmesh; layOrd.push(M); }
  }
  layOrd.sort((p, q) => p.z - q.z);
  layOrd.forEach((L, j) => { if (L.a) L.a.renderOrder = 2 + j * .1; L.b.renderOrder = 2 + j * .1 + .01; });
}
function frame() {
  if (!visible) return;
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  const tg = target(), k = started ? 1 - Math.exp(-dt * 5) : 1;   // 1º quadro: já na pose certa (nada voa atrás do carregamento)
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

  // coreografia do brinde (recomeça parada sempre que se volta ao topo; na abertura espera as garrafas se formarem)
  if (!INTRO.done) chorT = .5;
  else if (dw > .02 && !reduced) chorT += dt; else if (dw <= .02) chorT = 0;
  const ct = reduced ? 0 : chorT % CYCLE;
  const crossed = x => (ct >= prevCt ? prevCt < x && x <= ct : x > prevCt || x <= ct);
  duoPose(ct, Lp, Rp);
  placeActor(AT, Lp, dw, op.tradicional * po, vis);
  placeActor(AD, Rp, dw, op.defumada * po, vis);
  if (CAPS) {
    // as tampas desenroscam depois do tim-tim e voltam no fim; fora do topo ficam encaixadas
    const f = reduced ? 0 : smooth(.25, .8, dw);
    capPose(ct, Lp, AT.C, -1); capPose(ct, Lp, AD.C, 1);
    placeCap(AT, AT.C, f, 1); placeCap(AD, AD.C, f, -1);
    sortLayers();
  }

  const float = reduced ? 0 : Math.sin(t * 1.2) * .05;
  bottle.position.set(st.x + mx * .06, st.y - my * .05 + float + Math.abs(Math.sin(t * 22)) * .14 * sh, 0);
  bottle.scale.setScalar(st.s * (1 - pop * .06));
  bottle.rotation.set(my * .05, mx * .1, st.rz + pop * .14 * Math.sin(switchT * Math.PI * 2) + Math.sin(t * 34) * .2 * sh);
  introFrame(dt, dw);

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

  // de onde sai a pimenta (a boca, com a tampa fora; senão o topo da tampa) e a direção de cada garrafa
  bottle.updateMatrixWorld(true);
  for (const A of [AT, AD]) {
    A.g.localToWorld(A.tip.set(0, A.split ? LIP_Y + .01 : CAP_Y + .02, 0));
    if (A.fresh) { A.last.copy(A.tip); A.fresh = false; }
    A.tipV.subVectors(A.tip, A.last).divideScalar(Math.max(dt, .001)).clampLength(0, 6);
    A.last.copy(A.tip);
    const e = A.g.matrixWorld.elements; A.up.set(e[4], e[5], e[6]).normalize();
    // o molho desce para o gargalo quando a boca aponta para baixo e volta quando a garrafa desvira
    if (A.up.y < -.25) A.fill = Math.min(1, A.fill + dt / .35); else if (A.up.y > .1) A.fill = Math.max(0, A.fill - dt / .45);
    const front = NECK_END - (NECK_END - (A.split ? LIP_PX + 2 : CAP_SEAT_EDGE)) * ss(A.fill);
    A.m.uniforms.uFront.value = A.fill > .001 ? front : 1e4;
    if (A.fm) A.fm.uniforms.uFront.value = A.m.uniforms.uFront.value;
  }
  floorY = dw > .5 ? bottle.position.y - st.s * 2.75 : -1e9;   // "mesa" invisível logo abaixo das garrafas
  if (!reduced && dw > .6 && started) {
    if (crossed(CLINK_T)) clink();
    const pouring = ct > POUR_A - .1 && ct < POUR_B - .05;   // para antes de desvirar (nada sai voando de lado)
    for (const A of [AT, AD]) {
      const inv = clamp01((-A.up.y - .55) / .35);
      const full = A.fill > .85 ? 1 : 0;                       // só pinga depois que o molho chegou na boca
      if (pouring) A.acc += dt * 12 * inv * full;
      for (const s of SHAKES) if (crossed(s + .1) && inv > 0 && full) A.acc += 4;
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
  // fundo = cor das seções com garrafa visíveis, pesada pela área de cada uma na tela
  let wsum = 0; bgT.setRGB(0, 0, 0);
  for (const L of liveSecs) {
    const r = L.el.getBoundingClientRect(), v = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    if (v > 0) { bgT.r += L.c.r * v; bgT.g += L.c.g * v; bgT.b += L.c.b * v; wsum += v; }
  }
  if (wsum > 0) BG.lerp(bgT.multiplyScalar(1 / wsum), started ? Math.min(1, k * 2) : 1);
  glowMat.uniforms.uBg.value.copy(BG).multiplyScalar(.94);          // bordas um pouco mais fundas
  glowMat.uniforms.uCol.value.copy(BG).lerp(WHITE, .5);             // luz suave atrás da garrafa

  camera.position.x += (mx * .25 - camera.position.x) * k;
  camera.position.y = Math.sin(t * 83) * .035 * camKick * camKick;
  camera.lookAt(0, camera.position.y * .5, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
renderer.compile(scene, camera);
document.documentElement.classList.add('gl');
if (window.DB?.flavor && window.DB.flavor !== 'tradicional') window.dispatchEvent(new CustomEvent('flavor', { detail: window.DB.flavor }));
frame();
started = true;
progress(1);
window.dispatchEvent(new Event('scene-ready'));
