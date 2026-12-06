// Pimenta derramando — interativo (canvas 2D)
// Segure (mouse, toque, botão ou teclado) e a garrafa real (a foto inteira, sem recortes) inclina
// sobre o prato; as gotas caem, espirram e formam uma poça. Cada gota sobe o medidor de ardência.
{
const stageEl = document.getElementById('pourStage');
const cv = document.getElementById('pourCanvas');
if (stageEl && cv) {
const ctx = cv.getContext('2d');
const btn = document.getElementById('pourBtn'), resetBtn = document.getElementById('pourReset');
const nEl = document.getElementById('pourN'), wordEl = document.getElementById('pourWord'), lvlEl = document.getElementById('pourLvl');
const tipEl = document.getElementById('pourTip'), meterEl = document.getElementById('pourMeter');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const live = document.createElement('p'); live.className = 'sr'; live.setAttribute('aria-live', 'polite');
stageEl.parentElement.appendChild(live);

/* fotos das garrafas (as mesmas do site, inteiras) */
const IMG = { tradicional: new Image(), defumada: new Image() };
IMG.tradicional.src = 'assets/garrafa-tradicional.webp';
IMG.defumada.src = 'assets/garrafa-defumada.webp';
const AX = 445.3, CY = 627.5, TOPY = 75, BH = 1105;   // eixo, centro e altura da garrafa na foto (px)
const SAUCE = { base: '#f2280a', deep: '#b80f02', hi: 'rgba(255,190,160,.55)' }; // cor do molho medida na foto

const LEVELS = [
  [0, 'Prato esperando', 'Uma pitada no preparo, algumas gotas na finalização.'],
  [1, 'Só o cheirinho', 'Pingue no canto do prato e vá provando.'],
  [3, 'No ponto', 'Algumas gotas na finalização já mudam o prato.'],
  [6, 'Gosto de sentir', 'Ardência presente, com o sabor da malagueta em primeiro plano.'],
  [10, 'Encaro bem', 'Feijão, caldos e petiscos agradecem.'],
  [15, 'Calor bom', 'Agora sim, a malagueta mostra a que veio.'],
  [22, 'Sem medo', 'Deixe um copo de leite por perto, por precaução.'],
  [30, 'Destemido', 'Respeito! Esse prato ficou marcante.'],
  [42, 'Da Boa de verdade', 'Lenda da mesa. Use com sabedoria e chame os amigos.']
];
const MAXD = 50;

let S = 600, dpr = 1, ox = 0, oy = 0;
let pouring = false, p = 0, pv = 0, flick = 0, flickV = 0;
let nextDrop = 0, forming = null, count = 0, lastLvl = 0, wipe = 0, maxHit = false;
const drops = [], splashes = [], splats = [], steam = [];
let flavor = (window.DB && window.DB.flavor) || 'tradicional';
let running = false, inView = false, lastT = 0, t0 = performance.now();

function size() {
  const r = stageEl.getBoundingClientRect();
  S = Math.max(200, Math.min(r.width, r.height || r.width));   // quadro quadrado, centralizado: nada fica de fora
  ox = (r.width - S) / 2; oy = ((r.height || r.width) - S) / 2;
  dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = Math.round(r.width * dpr); cv.height = Math.round((r.height || r.width) * dpr);
}
new ResizeObserver(() => { const old = S; size(); rescale(old); if (!running) draw(0); }).observe(stageEl);
size();
function rescale(old) { // mantém a poça proporcional se o tamanho mudar
  poolDirty = true;
  if (!old || old === S) return;
  const k = S / old;
  for (const a of [splats, drops, splashes, steam]) for (const o of a) { o.x *= k; o.y *= k; if (o.r) o.r *= k; if (o.R) o.R *= k; if (o.T) o.T *= k; if (o.vx) { o.vx *= k; o.vy *= k; } if (o.ly) o.ly *= k; }
}

/* geometria (frações do lado do quadro) */
const plate = () => ({ cx: .42 * S, cy: .8 * S, rx: .36 * S, ry: .105 * S, wx: .26 * S, wy: .07 * S });
const bottleH = () => .5 * S;
const REST = () => ({ x: .84 * S, y: .865 * S - bottleH() / 2, a: 0 });
const POUR_A = -125 * Math.PI / 180;
function pourPose() {
  const pl = plate(), half = bottleH() * (CY - TOPY) / BH;
  const dx = Math.sin(POUR_A), dy = -Math.cos(POUR_A);      // direção da tampa (para baixo/esquerda)
  const tip = { x: pl.cx + .03 * S, y: .5 * S };
  return { x: tip.x - dx * half, y: tip.y - dy * half, a: POUR_A };
}
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function pose() {
  const r = REST(), q = pourPose(), e = ease(Math.min(1, Math.max(0, p)));
  const lift = Math.sin(Math.PI * Math.min(1, p)) * .07 * S;
  return { x: r.x + (q.x - r.x) * e, y: r.y + (q.y - r.y) * e - lift, a: q.a * Math.pow(Math.min(1, Math.max(0, p)), 1.15) + flick };
}
function tipOf(ps) {
  const half = bottleH() * (CY - TOPY) / BH;
  const dx = Math.sin(ps.a), dy = -Math.cos(ps.a);
  return { x: ps.x + dx * half, y: ps.y + dy * half, dx, dy };
}

/* ---------- desenho ---------- */
function ell(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(.1, rx), Math.max(.1, ry), 0, 0, Math.PI * 2); }
function drawPlate(pl) {
  let g = ctx.createRadialGradient(pl.cx, pl.cy + .03 * S, 0, pl.cx, pl.cy + .03 * S, pl.rx * 1.15);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.scale(1, .3); ctx.fillStyle = g; ell(pl.cx, (pl.cy + .035 * S) / .3, pl.rx * 1.15, pl.rx * 1.15); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#b9ada3'; ell(pl.cx, pl.cy + .014 * S, pl.rx, pl.ry); ctx.fill();          // espessura
  g = ctx.createLinearGradient(0, pl.cy - pl.ry, 0, pl.cy + pl.ry);
  g.addColorStop(0, '#fffaf5'); g.addColorStop(1, '#ddd3ca');
  ctx.fillStyle = g; ell(pl.cx, pl.cy, pl.rx, pl.ry); ctx.fill();                             // aba
  g = ctx.createLinearGradient(0, pl.cy - pl.wy, 0, pl.cy + pl.wy);
  g.addColorStop(0, '#d9cfc6'); g.addColorStop(.35, '#f6f0ea'); g.addColorStop(1, '#fffdfa');
  ctx.fillStyle = g; ell(pl.cx, pl.cy + .006 * S, pl.wx, pl.wy); ctx.fill();                 // fundo do prato
  ctx.strokeStyle = 'rgba(120,100,90,.25)'; ctx.lineWidth = 1; ell(pl.cx, pl.cy + .006 * S, pl.wx, pl.wy); ctx.stroke();
}
// poça: as gotas viram um campo de "metaballs" em baixa resolução; o limiar une as manchas
// num líquido só e a inclinação do campo dá o brilho (luz vindo de cima/esquerda)
const fieldC = document.createElement('canvas'), fieldX = fieldC.getContext('2d', { willReadFrequently: true });
const poolC = document.createElement('canvas'), poolX = poolC.getContext('2d');
let poolDirty = true, poolBox = null;
function renderPool(pl) {
  const bx = pl.cx - pl.wx * 1.08, by = pl.cy - pl.wy * 1.35, bw = pl.wx * 2.16, bh = pl.wy * 2.7;
  const res = Math.min(2, dpr);
  const W = Math.max(8, Math.round(bw * res)), H = Math.max(8, Math.round(bh * res));
  if (fieldC.width !== W || fieldC.height !== H) { fieldC.width = poolC.width = W; fieldC.height = poolC.height = H; }
  fieldX.setTransform(1, 0, 0, 1, 0, 0); fieldX.clearRect(0, 0, W, H);
  fieldX.globalCompositeOperation = 'lighter';
  const sq = pl.wy / pl.wx;
  for (const s of splats) {
    if (s.R < .4) continue;
    const r = s.R * res * 1.6;
    fieldX.setTransform(1, 0, 0, sq, (s.x - bx) * res, (s.y - by) * res);
    const g = fieldX.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.5, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    fieldX.fillStyle = g; fieldX.beginPath(); fieldX.arc(0, 0, r, 0, Math.PI * 2); fieldX.fill();
  }
  fieldX.setTransform(1, 0, 0, 1, 0, 0); fieldX.globalCompositeOperation = 'source-over';
  const f = fieldX.getImageData(0, 0, W, H).data, out = poolX.createImageData(W, H), o = out.data;
  const B = [242, 40, 10], D = [140, 8, 2], L = [255, 170, 130], Wt = [255, 244, 236];
  const off = (Math.max(1, Math.round(res * 2.4)) * W + Math.max(1, Math.round(res * 1.4))) * 4;
  for (let i = 0; i < f.length; i += 4) {
    const a = f[i + 3] / 255;
    if (a < .3) continue;
    const m = Math.min(1, (a - .3) / .2);
    const a2 = i + off < f.length ? f[i + off + 3] / 255 : 0;
    const light = a2 - a;                       // encosta voltada para cima/esquerda = iluminada
    let r = B[0], g = B[1], b = B[2];
    const edge = 1 - Math.min(1, (a - .3) / .55);
    r += (D[0] - r) * edge * .45; g += (D[1] - g) * edge * .45; b += (D[2] - b) * edge * .45;
    if (light > 0) {
      const k = Math.min(1, light * 3);
      r += (L[0] - r) * k; g += (L[1] - g) * k; b += (L[2] - b) * k;
      if (light > .2) { const w = Math.min(1, (light - .2) * 4); r += (Wt[0] - r) * w; g += (Wt[1] - g) * w; b += (Wt[2] - b) * w; }
    } else { const k = Math.min(1, -light * 2.4); r += (D[0] - r) * k; g += (D[1] - g) * k; b += (D[2] - b) * k; }
    o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = m * 255;
  }
  poolX.putImageData(out, 0, 0);
  poolDirty = false;
  return { bx, by, bw, bh };
}
function drawPool(pl, a) {
  if (!splats.length) return;
  if (poolDirty || !poolBox) poolBox = renderPool(pl);
  ctx.save();
  ell(pl.cx, pl.cy + .006 * S, pl.wx * 1.02, pl.wy * 1.06); ctx.clip();
  ctx.globalAlpha = a; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(poolC, poolBox.bx, poolBox.by, poolBox.bw, poolBox.bh);
  ctx.restore();
}
function drawBottle(ps) {
  const img = IMG[flavor]; if (!img.complete || !img.naturalWidth) return;
  const k = bottleH() / BH;
  ctx.save();
  ctx.translate(ps.x, ps.y); ctx.rotate(ps.a);
  ctx.drawImage(img, -AX * k, -CY * k, img.naturalWidth * k, img.naturalHeight * k); // a foto inteira, sem cortar
  ctx.restore();
}
function drawDrop(x, y, r, vx, vy) {
  const sp = Math.hypot(vx, vy), st = Math.min(2.2, 1 + sp / (S * 1.4));
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(vy, vx) - Math.PI / 2);
  const g = ctx.createRadialGradient(-r * .3, -r * .2, r * .1, 0, 0, r * 1.2);
  g.addColorStop(0, '#ff7a4a'); g.addColorStop(.45, SAUCE.base); g.addColorStop(1, SAUCE.deep);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(0, -r * st * 1.15);
  ctx.bezierCurveTo(r * .9, -r * .2, r, r * .55, 0, r);
  ctx.bezierCurveTo(-r, r * .55, -r * .9, -r * .2, 0, -r * st * 1.15); ctx.fill();
  ctx.fillStyle = 'rgba(255,235,220,.7)'; ell(-r * .32, -r * .05, r * .18, r * .28); ctx.fill();
  ctx.restore();
}
function draw(dt) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
  const pl = plate(), ps = pose();
  drawPlate(pl);
  drawPool(pl, 1 - wipe);
  // brilho de calor sobre o prato
  const heat = Math.min(1, count / MAXD);
  if (heat > 0) {
    const g = ctx.createRadialGradient(pl.cx, pl.cy, 0, pl.cx, pl.cy, pl.rx * 1.2);
    g.addColorStop(0, `rgba(255,60,20,${.18 * heat})`); g.addColorStop(1, 'rgba(255,60,20,0)');
    ctx.fillStyle = g; ctx.fillRect(0, pl.cy - pl.rx, S, pl.rx * 2);
  }
  for (const s of steam) { ctx.fillStyle = `rgba(255,${150 + s.k * 80 | 0},60,${s.a})`; ell(s.x, s.y, s.r, s.r); ctx.fill(); }
  // sombra da garrafa na mesa (quando parada)
  const rest = REST(), sh = Math.max(0, 1 - p * 2.2);
  if (sh > 0) {
    ctx.save(); ctx.globalAlpha = .5 * sh; ctx.scale(1, .22);
    const y0 = (rest.y + bottleH() / 2) / .22, g = ctx.createRadialGradient(rest.x + .01 * S, y0, 0, rest.x + .01 * S, y0, .1 * S);
    g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ell(rest.x + .01 * S, y0, .1 * S, .1 * S); ctx.fill(); ctx.restore();
  }
  drawBottle(ps);
  if (forming) { const tp = tipOf(ps); drawDrop(tp.x + tp.dx * forming.r * .9, tp.y + tp.dy * forming.r * .9 + forming.r * .3, forming.r, 0, 1); }
  for (const d of drops) drawDrop(d.x, d.y, d.r, d.vx, d.vy);
  ctx.fillStyle = SAUCE.base;
  for (const s of splashes) { ell(s.x, s.y, s.r, s.r); ctx.fill(); }
}

/* ---------- física ---------- */
const rnd = (a, b) => a + Math.random() * (b - a);
function addSplat(x, y, R) {
  const pl = plate();
  // mantém a poça dentro do fundo do prato
  const nx = (x - pl.cx) / (pl.wx * .92), ny = (y - pl.cy) / (pl.wy * .9), d = Math.hypot(nx, ny);
  if (d > 1) { x = pl.cx + nx / d * pl.wx * .92; y = pl.cy + ny / d * pl.wy * .9; }
  let merged = 0; poolDirty = true;
  for (const s of splats) {
    const dd = Math.hypot(s.x - x, (s.y - y) * (pl.wx / pl.wy));
    if (dd < s.T + R) { s.T = Math.min(.085 * S, s.T + R * .07); merged++; }
  }
  if (splats.length < 260) splats.push({ x, y, R: 0, T: R * (merged ? .85 : 1) });
  else { const s = splats[Math.random() * splats.length | 0]; s.T = Math.min(.09 * S, s.T + R * .2); }
}
function land(d) {
  addSplat(d.x, d.ly, d.r * rnd(1.5, 2.1));
  if (!reduced) for (let i = 0, n = 3 + (Math.random() * 4 | 0); i < n; i++) {
    const a = rnd(Math.PI * 1.1, Math.PI * 1.9);
    splashes.push({ x: d.x, y: d.ly, vx: Math.cos(a) * rnd(.08, .28) * S, vy: Math.sin(a) * rnd(.12, .32) * S, r: d.r * rnd(.18, .38), ly: d.ly + rnd(-.01, .012) * S });
  }
  count++;
  updateUI();
}
function spawnDrop(ps) {
  const tp = tipOf(ps), pl = plate();
  const sp = rnd(.12, .24) * S;
  drops.push({
    x: tp.x + tp.dx * forming.r, y: tp.y + tp.dy * forming.r, r: forming.r,
    vx: tp.dx * sp + rnd(-.05, .05) * S, vy: tp.dy * sp,
    ly: pl.cy + rnd(-.18, .26) * pl.wy
  });
  forming = null;
  if (!reduced) flickV -= .6;   // pequena sacudida, como quem pinga a pimenta
}
function step(dt) {
  // mola da inclinação
  const target = pouring ? 1 : 0;
  const kS = 38, dS = 11;
  pv += ((target - p) * kS - pv * dS) * dt; p += pv * dt;
  flickV += (-flick * 300 - flickV * 18) * dt; flick += flickV * dt;
  const ps = pose();
  if (pouring && p > .86) {
    if (!forming) { nextDrop -= dt; if (nextDrop <= 0) forming = { r: 0, R: rnd(.011, .016) * S, t: 0 }; }
    else { forming.t += dt; forming.r = forming.R * Math.min(1, forming.t / .13); if (forming.t > rnd(.13, .2)) { spawnDrop(ps); nextDrop = rnd(.05, .14); } }
  } else if (forming && !pouring) { forming.r *= .8; if (forming.r < .5) forming = null; }
  const G = 2.4 * S;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.vy += G * dt; d.x += d.vx * dt; d.y += d.vy * dt;
    if (d.y >= d.ly) { drops.splice(i, 1); land(d); }
  }
  for (let i = splashes.length - 1; i >= 0; i--) {
    const s = splashes[i];
    s.vy += G * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.vy > 0 && s.y >= s.ly) { splashes.splice(i, 1); addSplat(s.x, s.ly, s.r * 1.6); }
  }
  for (const s of splats) { const d = s.T - s.R; if (Math.abs(d) > .02) { s.R += d * Math.min(1, dt * 9); poolDirty = true; } }
  // vapor/brasa subindo quando a ardência passa do ponto
  const heat = Math.min(1, count / MAXD);
  if (!reduced && heat > .25 && splats.length && Math.random() < heat * dt * 14) {
    const s = splats[Math.random() * splats.length | 0];
    steam.push({ x: s.x + rnd(-1, 1) * s.R, y: s.y, r: rnd(1, 2.6), vy: -rnd(.06, .16) * S, a: .9, k: Math.random() });
  }
  for (let i = steam.length - 1; i >= 0; i--) { const s = steam[i]; s.y += s.vy * dt; s.x += Math.sin((s.y + s.k * 50) * .05) * .3; s.a -= dt * .7; if (s.a <= 0) steam.splice(i, 1); }
  if (wipe > 0) { wipe = Math.min(1, wipe + dt * 3); if (wipe >= 1) { splats.length = 0; steam.length = 0; wipe = 0; } }
}
function idle() { return !pouring && Math.abs(p) < .002 && Math.abs(pv) < .002 && !drops.length && !splashes.length && !forming && !steam.length && !wipe && splats.every(s => Math.abs(s.T - s.R) < .05) && Math.abs(flick) < .0005; }
function loop(now) {
  const dt = Math.min(.033, (now - lastT) / 1000 || .016); lastT = now;
  step(dt); draw(dt);
  if (inView && !idle()) requestAnimationFrame(loop); else running = false;
}
function kick() { if (!running) { running = true; lastT = performance.now(); requestAnimationFrame(loop); } }

/* ---------- interface ---------- */
function level() { let L = LEVELS[0]; for (const l of LEVELS) if (count >= l[0]) L = l; return L; }
function updateUI() {
  nEl.textContent = count;
  wordEl.textContent = count === 1 ? 'gota no prato' : 'gotas no prato';
  const L = level();
  lvlEl.textContent = L[1]; tipEl.textContent = L[2];
  meterEl.style.width = Math.min(100, count / MAXD * 100) + '%';
  if (window.DB) window.DB.heat = .4 + Math.min(1, count / MAXD) * .6;
  if (L[0] !== lastLvl) { lastLvl = L[0]; live.textContent = `${count} ${count === 1 ? 'gota' : 'gotas'}: ${L[1]}.`; }
  if (count >= LEVELS[LEVELS.length - 1][0] && !maxHit) { maxHit = true; window.dispatchEvent(new Event('shake')); }
}
function start() {
  if (pouring) return;
  pouring = true; stageEl.classList.add('used');
  btn.setAttribute('aria-pressed', 'true'); btn.textContent = 'Derramando…';
  nextDrop = .02; kick();
}
function stop() {
  if (!pouring) return;
  pouring = false;
  btn.setAttribute('aria-pressed', 'false'); btn.textContent = 'Segure para derramar';
  kick();
}
// mouse/toque no prato
stageEl.addEventListener('pointerdown', e => { if (e.button > 0) return; stageEl.setPointerCapture?.(e.pointerId); start(); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => stageEl.addEventListener(t, stop));
stageEl.addEventListener('contextmenu', e => e.preventDefault());
// botão: segurar, teclado (espaço/enter) e clique simples (leitores de tela)
let pressedByPointer = false, keyHeld = false;
btn.addEventListener('pointerdown', e => { if (e.button > 0) return; pressedByPointer = true; btn.setPointerCapture?.(e.pointerId); start(); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => btn.addEventListener(t, () => { stop(); }));
btn.addEventListener('contextmenu', e => e.preventDefault());
btn.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); keyHeld = true; start(); } });
btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); keyHeld = false; stop(); } });
btn.addEventListener('blur', () => { if (keyHeld) { keyHeld = false; stop(); } });
btn.addEventListener('click', e => {
  if (pressedByPointer || keyHeld) { pressedByPointer = false; return; }
  start(); setTimeout(stop, 900);           // ativação sem segurar: uma pequena dose
});
resetBtn.addEventListener('click', () => {
  stop(); drops.length = 0; splashes.length = 0; forming = null;
  if (splats.length) wipe = .001;
  count = 0; lastLvl = -1; maxHit = false; updateUI(); live.textContent = 'Prato limpo.'; kick();
});
window.addEventListener('flavor', e => { flavor = e.detail; if (!running) draw(0); });
for (const k in IMG) IMG[k].addEventListener('load', () => { if (!running) draw(0); });
new IntersectionObserver(([en]) => { inView = en.isIntersecting; if (inView) { draw(0); kick(); } else stop(); }, { rootMargin: '100px' }).observe(stageEl);
updateUI(); lastLvl = 0;
draw(0);
}
}
