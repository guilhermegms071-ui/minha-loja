// Versão 2 — o palco WebGL (three.js), em duas camadas:
//   #stage    atrás do conteúdo: o estúdio creme com tampo; o capítulo vermelho (sol dourado, ar quente e brasas) e o
//             verde (fumaça), pintados exatamente na área da sua seção, como cartões com cantos arredondados;
//   #stageFg  na frente do conteúdo (não recebe cliques): as garrafas, o reflexo no tampo, a sombra e as gotas.
// As garrafas são as FOTOS OFICIAIS (inteiras, sem nenhuma alteração; só o fundo branco virou transparente).
// Onde cada garrafa fica, quem decide é o HTML/CSS: cada seção tem lugares [data-slot="T"] / [data-slot="D"] e o
// palco segue esses lugares conforme a rolagem, misturando as seções vizinhas.
// Abertura: uma gota de pimenta cai, gira em espiral e vira a garrafa (a segunda garrafa se forma do mesmo jeito
// quando os dois sabores aparecem). Nos capítulos, a garrafa gira 360° com a rolagem (modelo feito com o perfil
// medido na foto: a frente é a própria foto e o verso é o rótulo de trás original).
const say = (n, d) => window.dispatchEvent(new CustomEvent(n, { detail: d }));
const halt = () => new Promise(() => {});                    // para o módulo sem erro: a página mostra as fotos
const bgCanvas = document.getElementById('stage'), fgCanvas = document.getElementById('stageFg');
function fail(msg, e) {
  console.warn(msg, e || '');
  document.documentElement.classList.add('no-webgl');
  bgCanvas.style.display = fgCanvas.style.display = 'none';
  say('v2-failed');
}
say('v2-progress', .12);

let THREE, G;
try {
  [THREE, G] = await Promise.all([import('../../js/vendor/three.module.min.js'), import('../../js/garrafas.js')]);
} catch (e) { fail('three.js indisponível', e); await halt(); }
say('v2-progress', .45);
const { IMG_W, IMG_H, AXIS_X, TOP, BOT, BOTTLE_H, K, MIDY, PROF, profY } = G;

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let bgR, fgR;
try {
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) throw new Error('WebGL 2 indisponível');
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  bgR = new THREE.WebGLRenderer({ canvas: bgCanvas, antialias: false, powerPreference: 'high-performance' });
  fgR = new THREE.WebGLRenderer({ canvas: fgCanvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
} catch (e) { fail('palco 3D indisponível:', e.message); await halt(); }
for (const r of [bgR, fgR]) { r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; }
fgR.setClearColor(0x000000, 0);
const DPR_FG = Math.min(devicePixelRatio || 1, 2), DPR_BG = Math.min(devicePixelRatio || 1, 1.25);
fgR.setPixelRatio(DPR_FG); bgR.setPixelRatio(DPR_BG);

const bgScene = new THREE.Scene(), fgScene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
camera.position.set(0, 0, 12);
const HH = Math.tan(THREE.MathUtils.degToRad(15)) * 12;     // meia altura visível no plano das garrafas
const TAU = Math.PI * 2;
const clamp01 = v => Math.max(0, Math.min(1, v));
const ss = t => t * t * (3 - 2 * t);
const smooth = (a, b, v) => ss(clamp01((v - a) / (b - a)));
const inOut = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

/* ---------- fundo ---------- */
// faixa de uma seção na tela (px CSS a partir do topo): topo, base, raio dos cantos de cima e de baixo
const BAND = `uniform vec2 uRes;
float band(vec2 p,vec4 b){if(b.y-b.x<1.)return 0.;
  float a=clamp(p.y-b.x+.5,0.,1.)*clamp(b.y-p.y+.5,0.,1.);if(a<=0.)return 0.;
  bool up=p.y<(b.x+b.y)*.5;float r=up?b.z:b.w;if(r<.5)return a;
  float cy=up?b.x+r:b.y-r,dx=min(p.x,uRes.x-p.x)-r;
  if(dx<0.&&(up?p.y<cy:p.y>cy))a*=clamp(.5-(length(vec2(dx,p.y-cy))-r),0.,1.);
  return a;}`;
const NOISE = `float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n2(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}`;
const bgMat = new THREE.ShaderMaterial({
  uniforms: {
    uRes: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 },
    uRedB: { value: new THREE.Vector4() }, uGreenB: { value: new THREE.Vector4() },
    uGlow: { value: new THREE.Vector3(0, 0, 400) }, uSun: { value: new THREE.Vector3(0, 0, 100) }, uSmoke: { value: new THREE.Vector3(0, 0, 400) },
    uFloor: { value: new THREE.Vector2(0, 0) }
  },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,.9999,1.);}',
  fragmentShader: `varying vec2 vUv;uniform float uT;uniform vec4 uRedB,uGreenB;uniform vec3 uGlow,uSun,uSmoke;uniform vec2 uFloor;
  ${BAND}${NOISE}
  vec3 floorize(vec3 c,vec2 p,float k){return mix(c,c*vec3(k,k*.985,k*.97),smoothstep(uFloor.x-4.,uFloor.x+70.,p.y)*uFloor.y);}
  void main(){
    vec2 p=vec2(vUv.x*uRes.x,(1.-vUv.y)*uRes.y),q=p/uRes.y;float L=length(uRes);
    // estúdio creme: luz suave atrás da garrafa e bordas um pouco mais quentes
    float dg=length(p-uGlow.xy)/uGlow.z,dv=length((p-uRes*.5)/uRes)*1.25;
    vec3 c=mix(vec3(.996,.957,.89),vec3(.969,.914,.82),smoothstep(.35,1.,dv));
    c=mix(c,vec3(1.,.984,.957),exp(-dg*dg*1.6)*.9);
    c=floorize(c,p,.965);
    float mr=band(p,uRedB),mg=band(p,uGreenB);
    if(mr>0.){                                   // Vermelha Tradicional: sol dourado e ar tremendo de calor
      float hz=fbm(q*3.2+vec2(0.,-uT*.45));
      vec2 ps=p-uSun.xy;ps.x+=(hz-.5)*uSun.z*.12;ps.y+=(fbm(q*5.+uT*.3)-.5)*uSun.z*.06;
      float rs=length(ps),ds=length(p-uSun.xy)/L;
      vec3 r=mix(vec3(.86,.03,.02),vec3(.788,0.,.008),smoothstep(0.,.45,ds));
      r=mix(r,vec3(.592,0.,0.),smoothstep(.35,.95,ds));
      r+=vec3(1.,.42,.12)*exp(-pow(rs/(uSun.z*1.9),2.))*.3;
      float sun=clamp(uSun.z-rs+.75,0.,1.),yy=ps.y/uSun.z;
      // faixas no pé do sol: retas (sem a distorção do calor), cada vez mais grossas para baixo
      float y0=(p.y-uSun.y)/uSun.z,f=fract(y0*4.5),th=smoothstep(.12,1.,y0)*.55,aw=fwidth(y0)*4.5+.002;
      float cut=(1.-smoothstep(th-aw,th+aw,f))*step(.12,y0);
      vec3 sc=mix(vec3(.996,.85,.52),vec3(.941,.66,.3),smoothstep(-1.,1.,yy));
      r=mix(r,sc,sun*(1.-cut)*.97);
      c=mix(c,floorize(r,p,.8),mr);
    }
    if(mg>0.){                                   // Verde Defumada: brasa embaixo e fumaça subindo
      float ds=length(p-uSmoke.xy)/L;
      vec3 g=mix(vec3(.03,.4,.05),vec3(.004,.298,.016),smoothstep(0.,.45,ds));
      g=mix(g,vec3(0.,.169,.008),smoothstep(.35,.95,ds));
      vec2 e=(p-vec2(uSmoke.x,uFloor.x))/vec2(uSmoke.z*1.5,uSmoke.z*.42);
      g+=vec3(.94,.6,.22)*exp(-dot(e,e))*.3;
      vec2 s=vec2(q.x*1.6,q.y*1.15+uT*.07);
      float w=fbm(s+vec2(fbm(s*1.7+uT*.05),fbm(s*1.3-uT*.04))*1.6);
      g=mix(g,vec3(.9,.88,.76),smoothstep(.5,.95,w)*.18*smoothstep(-.2,.8,1.-q.y+.2));
      c=mix(c,floorize(g,p,.74),mg);
    }
    gl_FragColor=vec4(c,1.);}`,
  depthWrite: false, depthTest: false
});
const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
bg.frustumCulled = false; bg.renderOrder = -10; bgScene.add(bg);

// brasas douradas (só aparecem dentro das faixas dos capítulos)
const EN = 280, ePos = new Float32Array(EN * 3), eRnd = new Float32Array(EN);
for (let i = 0; i < EN; i++) { ePos.set([(Math.random() - .5) * 13, Math.random() * 7 - 3.5, (Math.random() - .5) * 3], i * 3); eRnd[i] = Math.random(); }
const emGeo = new THREE.BufferGeometry();
emGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
emGeo.setAttribute('aRnd', new THREE.BufferAttribute(eRnd, 1));
const emMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uPx: { value: 1 }, uA: { value: 0 }, uDpr: { value: DPR_BG }, uRes: bgMat.uniforms.uRes, uRedB: bgMat.uniforms.uRedB, uGreenB: bgMat.uniforms.uGreenB },
  vertexShader: `attribute float aRnd;uniform float uT,uPx;varying float vA,vK;
  void main(){vec3 p=position;p.y=mod(p.y+uT*(.18+aRnd*.4)+3.5,7.)-3.5;p.x+=sin(uT*.7+aRnd*20.)*.2;
  vA=smoothstep(3.5,1.8,abs(p.y))*(.35+aRnd*.65);vK=fract(aRnd*7.31);
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(1.4+aRnd*3.)*uPx*(12./-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform float uA,uDpr;uniform vec4 uRedB,uGreenB;varying float vA,vK;${BAND}
  void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
  vec2 p=vec2(gl_FragCoord.x/uDpr,uRes.y-gl_FragCoord.y/uDpr);
  float m=band(p,uRedB)+band(p,uGreenB)*.4;if(m<=0.)discard;
  gl_FragColor=vec4(mix(vec3(1.,.78,.4),vec3(1.,.5,.2),step(.6,vK)),smoothstep(.5,.15,d)*vA*uA*m);}`,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
});
const embers = new THREE.Points(emGeo, emMat); embers.frustumCulled = false; bgScene.add(embers);

/* ---------- as fotos ---------- */
const loader = new THREE.TextureLoader();
const loadTex = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
const ASSETS = document.documentElement.dataset.assets || '../assets/';
let texT, texD;
try {
  [texT, texD] = await Promise.all([loadTex(ASSETS + 'garrafa-tradicional.webp'), loadTex(ASSETS + 'garrafa-defumada.webp')]);
} catch (e) { fail('fotos das garrafas indisponíveis', e); await halt(); }
const maxAniso = fgR.capabilities.getMaxAnisotropy();
for (const t of [texT, texD]) { t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.anisotropy = maxAniso; }
say('v2-progress', .8);

const Y_B = (MIDY - BOT) * K, Y_T = (MIDY - TOP) * K;          // pé e topo da garrafa (espaço local)
const BOTTLE_W = 2 * Math.max(...PROF) * K;
const PH = BOTTLE_H * IMG_H / (BOT - TOP), PW = PH * IMG_W / IMG_H;
const planeGeo = new THREE.PlaneGeometry(PW, PH);
planeGeo.translate((IMG_W / 2 - AXIS_X) / IMG_W * PW, ((TOP + BOT) / 2 - IMG_H / 2) / IMG_H * PH, 0);
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const PREMUL = {
  transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
};
function profR(row) {                                            // raio da silhueta (px da foto) em cada linha
  const n = PROF.length, a = profY(n - 2);
  if (row <= profY(0)) return PROF[0];
  if (row >= a) return PROF[n - 2] + (PROF[n - 1] - PROF[n - 2]) * Math.min(1, (row - a) / (BOT - a));
  const f = (row - profY(0)) / 3, i = Math.floor(f);
  return PROF[i] + (PROF[i + 1] - PROF[i]) * (f - i);
}
const PROF_N = 512, PROF_TEX = (() => {
  const d = new Uint8Array(PROF_N * 4);
  for (let i = 0; i < PROF_N; i++) { d[i * 4] = Math.round(profR(TOP + (BOT - TOP) * i / (PROF_N - 1)) / 160 * 255); d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, PROF_N, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
})();
const PX = `vec2 photoPx(vec2 uv){return vec2(uv.x*${IMG_W.toFixed(1)},(1.-uv.y)*${IMG_H.toFixed(1)});}`;
// formação: o molho sobe pela silhueta (uRev = frente do molho, em linhas da foto) e logo atrás aparece a foto (uRev2)
const FORM = `uniform float uIn,uRev,uRev2,uSw;uniform sampler2D uProf;
vec4 form(vec4 c,vec2 uv){vec2 p=photoPx(uv);float dx=p.x-${AXIS_X.toFixed(2)};
  float r=max(texture2D(uProf,vec2((p.y-${TOP}.)/${BOT - TOP}.*${((PROF_N - 1) / PROF_N).toFixed(6)}+${(.5 / PROF_N).toFixed(6)},.5)).r*160.,6.);
  float nx=clamp(dx/r,-1.,1.),nz=sqrt(max(0.,1.-nx*nx));
  float y1=p.y+nx*5.*sin(uSw*6.)+sin(dx*.055-uSw*9.)*2.2;
  float f1=smoothstep(uRev-1.6,uRev+1.6,y1);
  if(f1<=0.)return vec4(0.);
  float f2=smoothstep(uRev2-20.,uRev2+20.,y1);
  vec3 s=c.a>.002?c.rgb/c.a:vec3(0.);
  vec3 lq=mix(vec3(.42,.012,.006),vec3(.9,.075,.02),pow(nz,.65));
  lq*=1.+.09*sin(asin(nx)*3.+p.y*.028-uSw*11.);
  lq+=vec3(1.,.86,.8)*(exp(-pow((nx+.5)/.075,2.))*.65+exp(-pow((nx-.64)/.045,2.))*.25);
  lq=mix(lq,vec3(.98,.62,.56),pow(1.-nz,3.)*.28);
  lq+=vec3(1.,.82,.76)*exp(-pow((y1-uRev-3.5)/2.4,2.))*.5;
  return vec4(mix(lq,s,f2)*c.a,c.a)*f1;}`;
const formUniforms = () => ({ uIn: { value: 0 }, uRev: { value: 0 }, uRev2: { value: 0 }, uSw: { value: 0 }, uProf: { value: PROF_TEX } });
const photoMat = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 1 }, ...formUniforms() },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D uMap;uniform float uOp;varying vec2 vUv;${PX}${FORM}
  void main(){vec4 c=texture2D(uMap,vUv);if(uIn>.5)c=form(c,vUv);gl_FragColor=c*uOp;}`,
  depthWrite: false, depthTest: true, ...PREMUL
});
const depthMat = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 1 }, uIn: { value: 0 }, uRev: { value: 0 } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D uMap;uniform float uOp,uIn,uRev;varying vec2 vUv;${PX}
  void main(){if(texture2D(uMap,vUv).a*uOp<.5)discard;if(uIn>.5&&photoPx(vUv).y<uRev)discard;gl_FragColor=vec4(0.);}`,
  colorWrite: false, depthWrite: true, depthTest: true
});
// reflexo no tampo: a mesma foto espelhada, sumindo com a distância e levemente desfocada (brilho de verniz)
const reflMat = tex => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: tex }, uOp: { value: 0 }, uIn: { value: 0 }, uRev2: { value: 0 } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D uMap;uniform float uOp,uIn,uRev2;varying vec2 vUv;${PX}
  void main(){vec2 p=photoPx(vUv);float d=${BOT}.-p.y;if(d>420.)discard;
    float b=(1.5+d*.012)/${IMG_H}.;
    vec4 c=texture2D(uMap,vUv)*.4+(texture2D(uMap,vUv+vec2(0.,b))+texture2D(uMap,vUv-vec2(0.,b)))*.2+(texture2D(uMap,vUv+vec2(0.,b*2.))+texture2D(uMap,vUv-vec2(0.,b*2.)))*.1;
    float a=uOp*pow(1.-d/420.,2.2);
    if(uIn>.5)a*=smoothstep(uRev2-20.,uRev2+20.,p.y);
    gl_FragColor=c*a;}`,
  depthWrite: false, depthTest: false, side: THREE.DoubleSide, ...PREMUL
});
// sombra de contato no pé
const shadowMat = () => new THREE.ShaderMaterial({
  uniforms: { uOp: { value: 0 } },
  vertexShader: VS,
  fragmentShader: `varying vec2 vUv;uniform float uOp;void main(){vec2 p=(vUv-.5)*2.;
    float win=(1.-smoothstep(.5,1.,abs(p.x)))*(1.-smoothstep(.4,1.,abs(p.y)));
    float a=(exp(-dot(p,p)*3.2)*.5+exp(-dot(p*vec2(1.,2.2),p*vec2(1.,2.2))*9.)*.35)*win;gl_FragColor=vec4(0.,0.,0.,a*uOp);}`,
  transparent: true, depthWrite: false, depthTest: false
});
const shadowGeo = new THREE.PlaneGeometry(1.9, .34);

/* ---------- garrafa 360° (perfil medido na foto girado em torno do eixo) ---------- */
const SEG = 96, NR = PROF.length, TH = BOT - TOP + 1;
const latheGeo = (() => {
  const lp = [], ln = [], lu = [], li = [];
  const ys = PROF.map((r, i) => (MIDY - profY(i)) * K), rs = PROF.map(r => r * K);
  for (let i = 0; i < NR; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(NR - 1, i + 1);
    let nr = -(ys[i1] - ys[i0]), ny = rs[i1] - rs[i0];
    const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
    const v = 1 - (profY(i) - TOP + .5) / TH;
    for (let j = 0; j <= SEG; j++) {
      const ph = -Math.PI + TAU * j / SEG, sn = Math.sin(ph), cs = Math.cos(ph);
      lp.push(rs[i] * sn, ys[i], rs[i] * cs); ln.push(nr * sn, ny, nr * cs); lu.push(j / SEG, v);
    }
  }
  for (let i = 0; i < NR - 1; i++) for (let j = 0; j < SEG; j++) {
    const a = i * (SEG + 1) + j, b = a + 1, c = a + SEG + 1, d = c + 1;
    li.push(a, c, b, b, c, d);
  }
  const top = lp.length / 3; lp.push(0, ys[0], 0); ln.push(0, 1, 0); lu.push(.5, 1 - .5 / TH);
  for (let j = 0; j < SEG; j++) li.push(top, j, j + 1);
  const b0 = (NR - 1) * (SEG + 1), bot = lp.length / 3; lp.push(0, ys[NR - 1], 0); ln.push(0, -1, 0); lu.push(.5, .5 / TH);
  for (let j = 0; j < SEG; j++) li.push(bot, b0 + j + 1, b0 + j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2));
  g.setIndex(li);
  return g;
})();
// frente = pixels da foto; verso = rótulo de trás original. O alfa marca o que foi refeito (só ali entra o reflexo de estúdio)
const latheMat = refl => new THREE.ShaderMaterial({
  uniforms: { uA: { value: null }, uOp: { value: 0 }, uRefl: { value: refl ? 1 : 0 } },
  vertexShader: `varying vec2 vUv;varying vec3 vN,vP;varying float vY;
  void main(){vUv=uv;vY=position.y;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vP=mv.xyz;gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `uniform sampler2D uA;uniform float uOp,uRefl;varying vec2 vUv;varying vec3 vN,vP;varying float vY;
  void main(){vec4 t=texture2D(uA,vUv);
  float syn=clamp((1.-t.a)*2.008,0.,1.);
  vec3 n=normalize(vN),v=normalize(-vP);float ndv=clamp(dot(n,v),0.,1.);
  float streak=exp(-pow((n.x+.5)/.085,2.))*.42+exp(-pow((n.x-.7)/.05,2.))*.16;
  vec3 c=t.rgb+streak*syn*vec3(1.,.9,.86);
  c=mix(c,vec3(1.,.95,.93),pow(1.-ndv,2.6)*.32);
  float a=uOp;if(uRefl>0.)a*=uRefl*pow(clamp(1.-(vY-(${Y_B.toFixed(4)}))/1.56,0.,1.),2.2);
  gl_FragColor=vec4(c*a,a);}`,
  depthWrite: !refl, depthTest: !refl, side: refl ? THREE.BackSide : THREE.FrontSide, ...PREMUL
});

/* ---------- os dois atores ---------- */
function makeActor(tex, k, key, m) {
  const g = new THREE.Group(); fgScene.add(g);
  const pm = photoMat(tex), dm = depthMat(tex), rm = reflMat(tex), sm = shadowMat();
  const d = new THREE.Mesh(planeGeo, dm); d.renderOrder = 1;
  const mesh = new THREE.Mesh(planeGeo, pm); mesh.renderOrder = 3;
  const refl = new THREE.Mesh(planeGeo, rm); refl.scale.y = -1; refl.position.y = 2 * Y_B; refl.renderOrder = .5;
  const sh = new THREE.Mesh(shadowGeo, sm); sh.position.set(0, Y_B + .02, 0); sh.renderOrder = .8;
  const lm = latheMat(false), lrm = latheMat(true);
  const lathe = new THREE.Mesh(latheGeo, lm); lathe.renderOrder = 3.5; lathe.visible = false;
  const latheR = new THREE.Mesh(latheGeo, lrm); latheR.scale.y = -1; latheR.position.y = 2 * Y_B; latheR.renderOrder = .6; latheR.visible = false;
  g.add(d, mesh, refl, sh, lathe, latheR);
  return {
    k, key, m, g, pm, dm, rm, sm, mesh, refl, sh, lathe, latheR, lm, lrm,
    x: 0, y: 0, s: 1, o: 0, op: 0, has: false, dim: 0, tw: 0, fs: 'pending', ft: -1, hit: false, flick: false, formShadow: 1,
    acc: 0, sx: 0, sy: 0, ss: 0
  };
}
const AT = makeActor(texT, 'T', 'tradicional', 1), AD = makeActor(texD, 'D', 'defumada', -1);
const ACT = [AT, AD];

let latheReady = false, latheLoading = false;
function load360() {
  if (latheLoading) return; latheLoading = true;
  Promise.all([loadTex(ASSETS + 'garrafa-360-tradicional.webp'), loadTex(ASSETS + 'garrafa-360-defumada.webp')]).then(([a, b]) => {
    for (const t of [a, b]) { t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false; t.wrapS = THREE.RepeatWrapping; t.anisotropy = maxAniso; fgR.initTexture?.(t); }
    AT.lm.uniforms.uA.value = AT.lrm.uniforms.uA.value = a;
    AD.lm.uniforms.uA.value = AD.lrm.uniforms.uA.value = b;
    latheReady = true;
  }).catch(e => console.warn('garrafa 360° indisponível', e));
}

/* ---------- respingos ---------- */
function pointsPool(n, frag, order) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), sa = new Float32Array(n * 2);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSA', new THREE.BufferAttribute(sa, 2).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uS: { value: 1 } },
    vertexShader: `attribute vec2 aSA;uniform float uS;varying float vA;
    void main(){vA=aSA.y;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,aSA.x*uS/-mv.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = order; fgScene.add(pts);
  return { n, geo, pos, sa, mat, P: [] };
}
const SP = pointsPool(300, `varying float vA;void main(){vec2 q=gl_PointCoord-.5;float d=length(q);if(d>.5)discard;
  vec3 c=mix(vec3(.95,.16,.04),vec3(.62,.05,.01),smoothstep(.05,.5,d));c+=smoothstep(.17,0.,length(q-vec2(-.13,-.13)))*.7;
  gl_FragColor=vec4(c,smoothstep(.5,.36,d)*vA);}`, 5);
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

/* ---------- a formação: gota que cai, espiral de molho e a garrafa aparecendo ---------- */
const IN = { TF: .62, SQ: .16, R0: .64, TR: 1.25, LAG: .2, LEAD: .1, WAIT: .3 };
const IN_RIB_END = IN.R0 + IN.TR + .42, IN_PHOTO_END = IN.R0 + IN.TR + IN.LAG + .12, IN_END = Math.max(IN_RIB_END, IN_PHOTO_END);
const RD = .26, SPAN = 1.6, PITCH_R = 1.25, RIB_W = .085, RIB_N = 150, Y_R = Y_B + RIB_W;
const ribMat = new THREE.ShaderMaterial({
  vertexShader: `attribute float aV,aF,aX,aA;varying float vV,vF,vX,vA;
  void main(){vV=aV;vF=aF;vX=aX;vA=aA;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying float vV,vF,vX,vA;
  void main(){float fw=fwidth(vV)*1.5+.001,a=(1.-smoothstep(1.-fw,1.,abs(vV)))*vA;if(a<.004)discard;
    float o=smoothstep(-.2,.2,vF);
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
  mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false;
  return { mesh, geo, pos, aF, aX, aA, cx: new Float32Array(RIB_N + 1), cy: new Float32Array(RIB_N + 1), cz: new Float32Array(RIB_N + 1), arc: new Float32Array(RIB_N + 1), head: new THREE.Vector3(), th: 0 };
}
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
    c+=vec3(1.,.42,.18)*smoothstep(.7,0.,length(qq-vec2(.28,-.48)))*.45;
    vec3 rf=reflect(-L,n);
    c+=vec3(1.,.93,.88)*(pow(max(rf.z,0.),90.)*1.3+pow(max(rf.z,0.),12.)*.12);
    c=mix(c,vec3(.3,0.,0.),pow(1.-z,3.)*.4);
    c+=vec3(1.,.82,.76)*pow(1.-z,9.)*.35;
    gl_FragColor=vec4(c,a);}`,
  transparent: true, depthWrite: false, depthTest: false
});
const dropQuad = new THREE.PlaneGeometry(2, 2);
for (const A of ACT) {
  A.R = makeRibbon(); A.g.add(A.R.mesh);
  A.D = { mat: bigDropMat() }; A.D.mesh = new THREE.Mesh(dropQuad, A.D.mat);
  A.D.mesh.renderOrder = 4.5; A.D.mesh.visible = false; A.D.mesh.frustumCulled = false; fgScene.add(A.D.mesh);
}
const headY = tau => Y_B + (Y_T + .22 - Y_B) * ss(clamp01((tau - IN.R0) / IN.TR));
const v3 = new THREE.Vector3();
function formDrop(A, tau) {
  const M = A.D.mesh, U = A.D.mat.uniforms;
  if (tau < 0 || tau > IN.R0 + .3) { M.visible = false; return; }
  const s = A.g.scale.x, bx = A.g.position.x, by = A.g.position.y + Y_B * s;
  const top = HH + RD * s * 4;
  let rx = 1, ry = 1, y, op = 1, sd = 0, sr = 0;
  if (tau < IN.TF) {
    const u = tau / IN.TF, v = 2 * (top - by) / s * u / IN.TF;
    ry = 1 + Math.min(.3, v * .02); rx = 1 / Math.sqrt(ry);
    const wb = 1 + .045 * Math.sin(tau * 31); rx *= wb; ry /= wb;
    y = by + (top - by) * (1 - u * u) + ry * RD * s;
    const mm = 1 - smooth(.45, .85, u); sd = .6 * mm; sr = .2 * Math.sqrt(mm);
  } else {
    const u = clamp01((tau - IN.TF) / IN.SQ), e = 1 - (1 - u) ** 3;
    const k = Math.exp(-(tau - IN.TF) * 9) * Math.sin((tau - IN.TF) * 34) * .12;
    rx = 1 + 1.25 * e + k - .35 * smooth(IN.R0, IN.R0 + .3, tau); ry = Math.max(.2, 1 - .68 * e - k * .5);
    y = by + ry * RD * s;
    op = 1 - smooth(IN.R0 + .02, IN.R0 + .3, tau);
  }
  M.visible = true;
  M.position.set(bx, y, .08);
  M.scale.set(RD * s * 3, RD * s * 3, 1);
  U.uR.value.set(rx, ry); U.uSat.value.set(sd, sr); U.uOp.value = op * A.op;
}
function formRibbon(A, tau) {
  const R = A.R, t0 = IN.R0 - .02, m = A.m;
  if (tau < t0 || tau > IN_RIB_END) { R.mesh.visible = false; return; }
  const yh = headY(tau) + .2 * smooth(IN.R0 + IN.TR - .1, IN_RIB_END, tau);
  const len = 1 - smooth(IN.R0 + IN.TR - .14, IN_RIB_END - .02, tau);
  const wid = smooth(t0, IN.R0 + .16, tau) * (1 - .55 * smooth(IN.R0 + IN.TR - .05, IN_RIB_END, tau));
  const th0 = TAU * (yh - Y_B) / PITCH_R + 1.7 * (tau - IN.R0) - .5;
  const yt = Math.max(Y_R, yh - SPAN * len), yh1 = Math.max(yh, Y_R);
  let arc = 0;
  for (let i = 0; i <= RIB_N; i++) {
    const s = i / RIB_N, y = yt + (yh1 - yt) * s, th = th0 - TAU * (yh1 - y) / PITCH_R;
    const r = profR(MIDY - y / K) * K + .08 + .1 * smooth(.7, 1, s) + .22 * smooth(Y_B + .45, Y_B, y);
    R.cx[i] = m * r * Math.sin(th); R.cy[i] = y; R.cz[i] = r * Math.cos(th);
    if (i) arc += Math.hypot(R.cx[i] - R.cx[i - 1], R.cy[i] - R.cy[i - 1], R.cz[i] - R.cz[i - 1]);
    R.arc[i] = arc;
    R.aF[i * 2] = R.aF[i * 2 + 1] = Math.cos(th); R.aX[i * 2] = R.aX[i * 2 + 1] = m * Math.sin(th);
  }
  const W = RIB_W * wid, op = A.op;
  for (let i = 0; i <= RIB_N; i++) {
    const dh = arc - R.arc[i], d0 = R.arc[i];
    const tip = dh < W ? Math.sqrt(Math.max(0, 1 - (1 - dh / W) ** 2)) : 1;
    const w = W * tip * (.55 + .45 * smooth(0, .5, d0)), j = i * 6;
    R.pos[j] = R.cx[i]; R.pos[j + 1] = R.cy[i] - w; R.pos[j + 2] = R.cz[i];
    R.pos[j + 3] = R.cx[i]; R.pos[j + 4] = R.cy[i] + w; R.pos[j + 5] = R.cz[i];
    R.aA[i * 2] = R.aA[i * 2 + 1] = op * smooth(0, .3, d0);
  }
  const g = R.geo.attributes;
  g.position.needsUpdate = g.aF.needsUpdate = g.aX.needsUpdate = g.aA.needsUpdate = true;
  R.mesh.visible = op > .01;
  R.head.set(R.cx[RIB_N], R.cy[RIB_N], R.cz[RIB_N]); R.th = th0;
}
function formSplash(A) {
  const s = A.g.scale.x, x = A.g.position.x, y = A.g.position.y + Y_B * s;
  for (let i = 0; i < 16; i++) {
    const a = Math.PI * (.08 + Math.random() * .84), sp = (.9 + Math.random() * 1.6) * s;
    emit(SP, { x: x + Math.cos(a) * RD * s * .8, y: y + .01, z: .1, vx: Math.cos(a) * sp * 1.4, vy: Math.sin(a) * sp * 1.1, vz: 0, size: (.03 + Math.random() * .05) * s, t: 0, life: .4 + Math.random() * .35, g: 9 * s, drag: .5, floor: y });
  }
}
function formFlick(A) {
  const R = A.R, s = A.g.scale.x;
  A.g.updateMatrixWorld(true);
  const c = A.g.localToWorld(v3.copy(R.head));
  const tx = A.m * Math.cos(R.th), tz = -Math.sin(R.th);
  for (let i = 0; i < 8; i++) {
    const sp = (.7 + Math.random() * 1.1) * s;
    emit(SP, { x: c.x, y: c.y, z: c.z, vx: tx * sp + (Math.random() - .5) * .5 * s, vy: (.6 + Math.random() * 1.2) * s, vz: tz * sp * .5, size: (.025 + Math.random() * .035) * s, t: 0, life: .45 + Math.random() * .3, g: 7 * s, drag: .8 });
  }
}
// aplica a formação na foto, no reflexo e na sombra (pending: ainda nada; done: a foto pura)
function formApply(A) {
  const on = A.fs !== 'done';
  const tau = A.fs === 'forming' ? A.ft : -1;
  const u = A.pm.uniforms, ud = A.dm.uniforms, ur = A.rm.uniforms;
  u.uIn.value = ud.uIn.value = ur.uIn.value = on && tau < IN_PHOTO_END ? 1 : 0;
  u.uRev.value = ud.uRev.value = MIDY - (headY(tau) - IN.LEAD) / K;
  u.uRev2.value = ur.uRev2.value = MIDY - (headY(tau - IN.LAG) - IN.LEAD) / K;
  u.uSw.value = Math.max(0, tau);
  A.formShadow = on ? smooth(IN.TF, IN.TF + .5, tau) : 1;
  if (A.fs === 'forming') {
    formDrop(A, tau); formRibbon(A, tau);
    if (!A.hit && tau >= IN.TF) { A.hit = true; if (A.op > .5) formSplash(A); }
    if (!A.flick && tau >= IN.R0 + IN.TR + .12) { A.flick = true; if (A.op > .5) formFlick(A); }
  } else { A.D.mesh.visible = false; A.R.mesh.visible = false; }
}

/* ---------- seções e lugares ---------- */
// floor: tampo com reflexo; spin: quem gira 360° com a rolagem; band: fundo do capítulo
const CFG = {
  hero: { floor: 1, floorM: .3, hero: 1 },          // floorM: no celular a palavra fica logo abaixo da garrafa
  lineup: { floor: 1, lineup: 1 },
  tradicional: { floor: .85, spin: 'T', band: 'red' },
  defumada: { floor: .85, spin: 'D', band: 'green' },
  pedido: { floor: 1 },
  off: {}
};
const SECS = [...document.querySelectorAll('[data-pose]')].map(el => ({
  el, cfg: CFG[el.dataset.pose] || CFG.off,
  T: el.querySelector('[data-slot="T"]'), D: el.querySelector('[data-slot="D"]'), w: 0, r: null
}));
let W = 1, H = 1, HW = HH, portrait = false;                 // tamanho do palco (px CSS), meia largura visível, tela em pé
const tmp = { x: 0, y: 0, s: 1, top: 0, bottom: 0, cx: 0 };
// lugar (caixa do HTML) → posição da garrafa: centrada no eixo, apoiada na base da caixa, do tamanho que couber
function slotPose(el, o) {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const k = 2 * HH / H, s = Math.min(r.height * k / BOTTLE_H, r.width * k / BOTTLE_W);
  o.s = s; o.cx = r.left + r.width / 2; o.bottom = r.bottom; o.top = r.bottom - BOTTLE_H * s / k;
  o.x = (o.cx / W * 2 - 1) * HW;
  o.y = (1 - r.bottom / H * 2) * HH - Y_B * s;
  return true;
}
const weight = (r, vh) => ss(clamp01((vh * .75 - r.top) / (vh * .5))) * ss(clamp01((r.bottom - vh * .25) / (vh * .5)));

/* ---------- eventos ---------- */
let mx = 0, my = 0, focus = 'tradicional', picked = false;
addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
window.addEventListener('flavor', e => { focus = e.detail; });
window.addEventListener('v2-twirl', e => {                 // escolheu um sabor: a garrafa dele dá um giro
  picked = true;
  const A = e.detail === 'defumada' ? AD : AT;
  if (!reduced && A.tw <= 0) { A.tw = 1; load360(); }
});
const ldEl = document.getElementById('ld');
let bgKey = '';
function resize() {
  W = Math.max(1, bgCanvas.clientWidth); H = Math.max(1, bgCanvas.clientHeight);
  bgR.setSize(W, H, false); fgR.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix(); HW = HH * camera.aspect;
  portrait = W < 760 || W / H < .8;
  bgMat.uniforms.uRes.value.set(W, H);
  SP.mat.uniforms.uS.value = H / (2 * Math.tan(THREE.MathUtils.degToRad(15))) * DPR_FG;
  emMat.uniforms.uPx.value = DPR_BG;
  bgKey = '';
}
new ResizeObserver(resize).observe(bgCanvas);
resize();

/* ---------- quadro a quadro ---------- */
const clock = new THREE.Clock();
let visible = true, fgEmpty = false;
document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) { clock.getDelta(); requestAnimationFrame(frame); } });
const bandV = (S, rTop, rBot, ext) => S ? [S.r.top, S.r.bottom + (ext || 0), rTop, rBot] : [0, 0, 0, 0];
function frame() {
  if (!visible) return;
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime, vh = innerHeight;

  // 1) peso de cada seção e o lugar de cada garrafa
  for (const A of ACT) { A.acc = A.sx = A.sy = A.ss = A.ax = 0; }
  let Wt = 0, floor = 0, lineup = 0, hero = 0, red = null, green = null;
  const spinW = { T: 0, D: 0 }, spinP = { T: 0, D: 0 };
  for (const S of SECS) {
    const r = S.el.getBoundingClientRect(); S.r = r;
    if (S.cfg.band === 'red' && r.bottom > 0 && r.top < H) red = S;
    if (S.cfg.band === 'green' && r.bottom > 0 && r.top < H) green = S;
    if (r.bottom < -vh * .5 || r.top > vh * 1.5) { S.w = 0; continue; }
    const w = weight(r, vh); S.w = w;
    if (w <= 0) continue;
    Wt += w; floor += ((portrait && S.cfg.floorM != null ? S.cfg.floorM : S.cfg.floor) || 0) * w; lineup += (S.cfg.lineup || 0) * w; hero += (S.cfg.hero || 0) * w;
    for (const A of ACT) {
      const el = S[A.k];
      if (el && slotPose(el, tmp)) { A.acc += w; A.sx += tmp.x * w; A.sy += tmp.y * w; A.ss += tmp.s * w; if (!S.cfg.lineup) A.ax += w; }
    }
    if (S.cfg.spin) { spinW[S.cfg.spin] += w; spinP[S.cfg.spin] = clamp01(-r.top / Math.max(1, r.height - vh)); }
  }
  if (Wt > 0) { floor /= Wt; lineup /= Wt; hero /= Wt; spinW.T /= Wt; spinW.D /= Wt; }
  const loaderDone = !ldEl || ldEl.classList.contains('done');

  // 2) as garrafas
  for (const A of ACT) {
    A.o = Wt > 0 ? A.acc / Wt : 0;
    if (A.acc > 1e-4) { A.x = A.sx / A.acc; A.y = A.sy / A.acc; A.s = A.ss / A.acc; A.has = true; }
    // nos dois sabores, depois de escolher um, o outro fica mais discreto
    A.dim += ((picked && A.key !== focus ? lineup : 0) - A.dim) * (1 - Math.exp(-dt * 7));
    A.op = A.has ? A.o * (1 - .42 * A.dim) : 0;
    const s = A.s * (1 - .05 * A.dim), base = A.y + Y_B * A.s;
    A.g.position.set(A.x, base - Y_B * s, 0);
    A.g.scale.setScalar(s);
    A.g.rotation.y = reduced ? 0 : mx * .06;
    // formação (uma vez): a da Tradicional ao abrir o site no topo; a da Defumada quando os dois sabores aparecem
    if (A.fs === 'pending') {
      if (reduced) A.fs = 'done';
      else if (A === AT) { if (loaderDone) { if (hero > .5) { A.fs = 'forming'; A.ft = -IN.WAIT; } else A.fs = 'done'; } }
      else if (loaderDone && lineup > .5 && hero < .3) { A.fs = 'forming'; A.ft = -.05; }
      else if (Wt > 0 && A.ax / Wt > .05) A.fs = 'done';                  // apareceu antes fora da linha: já pronta
    }
    if (A.fs === 'forming') {
      A.ft += dt * (A.o < .3 ? 6 : 1);                                    // saiu de cena no meio: termina rápido
      if (A.ft >= IN_END) { A.fs = 'done'; A.hit = A.flick = false; }
    }
    // 360°: gira com a rolagem no capítulo do sabor, ou dá um giro quando o sabor é escolhido
    let win = 0, ang = 0;
    if (latheReady && !reduced && A.fs === 'done') {
      const sw = spinW[A.k], pr = spinP[A.k];
      if (sw > 0) { win = sw * smooth(.05, .12, pr) * (1 - smooth(.88, .95, pr)); ang = TAU * ss(clamp01((pr - .08) / .84)); }
      if (A.tw > 0) { const u = 1 - A.tw; ang += TAU * inOut(u); win = Math.max(win, smooth(0, .08, u) * (1 - smooth(.92, 1, u))); }
    }
    if (A.tw > 0) A.tw = Math.max(0, A.tw - dt / 1.15);
    A.lathe.rotation.y = A.latheR.rotation.y = ang;
    const po = A.op * (1 - win), lo = A.op * win;
    A.pm.uniforms.uOp.value = A.dm.uniforms.uOp.value = po;
    A.mesh.visible = po > .004;
    A.lm.uniforms.uOp.value = A.lrm.uniforms.uOp.value = lo;
    A.lrm.uniforms.uRefl.value = .26 * floor;
    A.lathe.visible = A.latheR.visible = lo > .004;
    A.rm.uniforms.uOp.value = po * .26 * floor;
    A.refl.visible = A.rm.uniforms.uOp.value > .003;
    formApply(A);
    A.sm.uniforms.uOp.value = A.op * floor * A.formShadow;
    A.sh.visible = A.sm.uniforms.uOp.value > .003;
  }
  if (spinW.T > .05 || spinW.D > .05 || t > 3) load360();

  // 3) o fundo: luz atrás da garrafa principal, tampo na base dela e as faixas dos capítulos
  const main = AT.op >= AD.op ? AT : AD, k = H / (2 * HH);
  const bx = (main.x / HW * .5 + .5) * W, bBase = (HH - (main.y + Y_B * main.s)) * k, bh = BOTTLE_H * main.s * k;
  const U = bgMat.uniforms;
  U.uGlow.value.set(bx, bBase - bh * .55, Math.max(260, bh * .75));
  U.uFloor.value.set(bBase, floor * Math.max(AT.op, AD.op));
  U.uRedB.value.fromArray(bandV(red, 40, 0, 40));           // o vermelho passa por baixo dos cantos do verde
  U.uGreenB.value.fromArray(bandV(green, 40, 40));
  if (red && red.T && slotPose(red.T, tmp)) U.uSun.value.set(tmp.cx, tmp.top + (tmp.bottom - tmp.top) * .3, (tmp.bottom - tmp.top) * .24);
  if (green && green.D && slotPose(green.D, tmp)) U.uSmoke.value.set(tmp.cx, tmp.top + (tmp.bottom - tmp.top) * .5, (tmp.bottom - tmp.top) * .5);
  const animBg = !reduced && !!(red || green);
  U.uT.value = reduced ? 0 : t;
  emMat.uniforms.uT.value = reduced ? 0 : t;
  emMat.uniforms.uA.value = red || green ? .9 : 0;
  embers.visible = !!(red || green) && !reduced;

  camera.position.x += ((reduced ? 0 : mx * .18) - camera.position.x) * (1 - Math.exp(-dt * 4));
  camera.position.y += ((reduced ? 0 : -my * .1) - camera.position.y) * (1 - Math.exp(-dt * 4));
  camera.lookAt(0, 0, 0);

  const key = [U.uGlow.value.x, U.uGlow.value.y, U.uFloor.value.x, U.uFloor.value.y, U.uRedB.value.x, U.uRedB.value.y, U.uGreenB.value.x, U.uGreenB.value.y].map(v => v.toFixed(1)).join();
  if (animBg || key !== bgKey) { bgR.render(bgScene, camera); bgKey = key; }

  // 4) a frente: só desenha quando há algo para mostrar
  stepPool(SP, dt);
  const busy = AT.op > .003 || AD.op > .003 || SP.P.length > 0;
  if (busy || !fgEmpty) { fgR.render(fgScene, camera); fgEmpty = !busy; }
  requestAnimationFrame(frame);
}
bgR.compile(bgScene, camera); fgR.compile(fgScene, camera);
document.documentElement.classList.add('gl');
frame();
say('v2-progress', 1);
say('v2-ready');
