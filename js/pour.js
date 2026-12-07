// Pimenta derramando — interativo (canvas 2D)
// Segure (mouse, toque, botão ou teclado): a tampa desenrosca e fica no ar, a garrafa real (a foto inteira,
// sem recortes) inclina sobre o prato, o molho desce pelo gargalo e as gotas saem pela boca, espirram e formam
// uma poça. Ao soltar, a garrafa volta e a tampa desce e enrosca. Cada gota sobe o medidor de ardência.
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
const ASSETS = document.documentElement.dataset.assets || 'assets/';   // a versão 2 fica numa pasta ao lado
IMG.tradicional.src = ASSETS + 'garrafa-tradicional.webp';
IMG.defumada.src = ASSETS + 'garrafa-defumada.webp';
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
  const half = bottleH() * (CY - (HAS_CAP && ct > 0 ? LIP : TOPY)) / BH;   // sem a tampa, a pimenta sai da boca
  const dx = Math.sin(ps.a), dy = -Math.cos(ps.a);
  return { x: ps.x + dx * half, y: ps.y + dy * half, dx, dy };
}

/* ---------- a tampa (mesma tampa da foto) e o gargalo de rosca que ela esconde ---------- */
const PDB = window.PDB || {}, GG = PDB.GARGALO, RL = PDB.RELEVO;
const HAS_CAP = !!(PDB.gargalo && PDB.relevo && GG && RL);
const SEAT = 183.4, EDGE = 185.8, CR = 74.6, LIP = SEAT - 66, CAP_ROW = (TOPY + SEAT) / 2, NECK_END = 242;
const smst = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const seatY = dx => SEAT + (EDGE - SEAT) * smst(30, 66, Math.abs(dx));      // borda de baixo da tampa na foto
const TAU = Math.PI * 2, TW_U = 1.1 * TAU, LIFT_T = 18.6 * 1.1, LIFT_P = 89;   // 1,1 volta de rosca; solta a 89 px
const CT = { U: .32, P: .44, F: .8, CLEAR: .47 };   // desenrosca · puxa · voa (s); a garrafa só inclina depois da boca livre
const HOVER = { x: .62, y: .11, a: -.08 };           // onde a tampa espera no ar (fração do quadro; longe da garrafa)
const AXV = 27;                                      // o voo começa subindo pelo eixo (px da foto)
const M_REL = 3 * AXV * (CT.P - CT.U) / ((CT.F - CT.P) * (LIFT_P - LIFT_T));
const sine = u => -(Math.cos(Math.PI * u) - 1) / 2, io = u => (u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
let ct = 0, hov = 0, spinH = 0, spin0 = 0, spinT = 0, closing = false, fill = 0, twPrev = 0;
const CX0 = 365, CY0 = 69, CW = 161, CH = 123;       // recorte da tampa (px da foto)
const NX0 = 385, NY0 = 183, NW = 121, NH = 61;       // gargalo (molho)
const CAPA = {};
function sauce(r, g, b) {                            // o molho dentro do vidro: cor do molho da foto, brilhos por cima
  const k = smst(.9, 1, (.3 * r + .59 * g + .11 * b) / 255) * .7;
  return [r * (.96 + (1 - .96) * k), g * (.08 + (1 - .08) * k), b * (.012 + (1 - .012) * k)];
}
function capAssets(f) {
  if (f in CAPA) return CAPA[f];
  const img = IMG[f]; if (!img.complete || !img.naturalWidth) return null;
  try {
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
    // tampa solta: só os pixels acima da borda
    const [cv, cx] = mk(CW, CH);
    cx.drawImage(img, CX0, CY0, CW, CH, 0, 0, CW, CH);
    const id = cx.getImageData(0, 0, CW, CH), d = id.data;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const m = Math.max(0, Math.min(1, seatY(CX0 + x + .5 - AX) - (CY0 + y + .5) + .5));
      d[(y * CW + x) * 4 + 3] *= m;
    }
    cx.putImageData(id, 0, 0);
    // relevo em espiral (gira com a tampa; a luz da foto fica)
    const rel = PDB.relevo(img), rw = rel.width, rh = rel.height;
    const rd = rel.getContext('2d').getImageData(0, 0, rw, rh).data, det = new Float32Array(rw * rh * 3);
    for (let j = 0; j < rw * rh; j++) for (let c = 0; c < 3; c++) det[j * 3 + c] = (rd[j * 4 + c] - 128) / 2;
    // molho no gargalo: pixels do vidro da foto pintados com o molho, só dentro do furo
    const [nf, nx] = mk(NW, NH), [tc, tx] = mk(NW + 12, NH);
    tx.drawImage(img, NX0 - 6, NY0, NW + 12, NH, 0, 0, NW + 12, NH);
    const src = tx.getImageData(0, 0, NW + 12, NH).data, nid = nx.createImageData(NW, NH), no = nid.data;
    for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++) {
      const X = NX0 + x + .5, Y = NY0 + y + .5, dx = X - AX, si = (y * (NW + 12) + x + 6) * 4;
      const inside = src[si - 20 + 3] / 255 * (src[si + 20 + 3] / 255);
      const m = (1 - smst(50, 58, Math.abs(dx))) * inside * (Y >= seatY(dx) ? 1 : 0) * (1 - smst(240.5, 243, Y));
      const [r, g, b] = sauce(src[si], src[si + 1], src[si + 2]), o = (y * NW + x) * 4;
      no[o] = r; no[o + 1] = g; no[o + 2] = b; no[o + 3] = m * 255;
    }
    nx.putImageData(nid, 0, 0);
    // gargalo de rosca e o funil do redutor de gotas com o fio de molho
    const fin = PDB.gargalo(img), fw = fin.width, fh = fin.height;
    const fd = fin.getContext('2d').getImageData(0, 0, fw, fh).data, [ff, fx] = mk(fw, fh), fid = fx.createImageData(fw, fh), fo = fid.data;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const X = GG.X0 + (x + .5) / GG.S, Y = GG.Y0 + (y + .5) / GG.S, i = (y * fw + x) * 4;
      const w = 6 + 44 * smst(LIP + 46, SEAT + 1, Y);
      const m = smst(LIP + 1, LIP + 3, Y) * (1 - smst(w, w + 5, Math.abs(X - AX))) * .9 * fd[i + 3] / 255;
      const [r, g, b] = sauce(fd[i], fd[i + 1], fd[i + 2]);
      fo[i] = r; fo[i + 1] = g; fo[i + 2] = b; fo[i + 3] = m * 255;
    }
    fx.putImageData(fid, 0, 0);
    // corpo sem a tampa: recorte pela borda de baixo dela
    const body = new Path2D(); body.moveTo(-10, 1290); body.lineTo(-10, seatY(-10 - AX));
    for (let x = -10; x <= 914; x += 2) body.lineTo(x, seatY(x - AX));
    body.lineTo(914, 1290); body.closePath();
    return CAPA[f] = { cv, cx, id, base: new Uint8ClampedArray(d), det, rw, rh, nf, fin, ff, body, tw: 0, twB: 0 };
  } catch (e) { console.warn('tampa solta indisponível', e); return CAPA[f] = null; }
}
// gira o relevo em espiral da tampa: a faixa de reflexo da esquerda mostra o desenho de outro ângulo; muito rápido, borra
function twistCap(A, tw, twB) {
  if (Math.abs(A.tw - tw) < 1e-4 && Math.abs(A.twB - twB) < 1e-4) return;
  A.tw = tw; A.twB = twB;
  const PA = Math.asin((RL.x0 - AX) / CR), W = Math.PI / 8, d = A.id.data, fade = .25 - smst(.15, .6, twB) * .21;
  const detAt = (xs, y, c) => {                      // relevo na coluna xs (interpolado) da linha y
    const u = Math.max(0, Math.min(A.rw - 1.001, xs - RL.x0 - .5)), i0 = u | 0, t = u - i0, r = (y - RL.y0) * A.rw;
    return A.det[(r + i0) * 3 + c] * (1 - t) + A.det[(r + i0 + 1) * 3 + c] * t;
  };
  for (let y = RL.y0 + 4; y < RL.y1 - 4; y++) {
    const ry = smst(RL.y0 + 4, RL.y0 + 12, y + .5) * (1 - smst(RL.y1 - 12, RL.y1 - 4, y + .5));
    for (let x = RL.x0; x < RL.x1; x++) {
      const ph = Math.asin((x + .5 - AX) / CR), bm = ry * smst(PA, PA + .07, ph) * (1 - smst(PA + W - .07, PA + W, ph));
      const o = ((y - CY0) * CW + x - CX0) * 4;
      for (let c = 0; c < 3; c++) {
        let acc = 0;
        if (bm > 0) for (let k = 0; k < 4; k++) {
          const a = ph - tw - twB * (k / 3 - .5) - PA, m2 = ((a % (2 * W)) + 2 * W) % (2 * W);
          acc += detAt(AX + CR * Math.sin(PA + W - Math.abs(m2 - W)), y, c);
        }
        d[o + c] = A.base[o + c] + bm * (acc * fade - detAt(x + .5, y, c));
      }
    }
  }
  A.cx.putImageData(A.id, 0, 0, RL.x0 - CX0, RL.y0 - CY0, RL.x1 - RL.x0, RL.y1 - RL.y0);
}
// ponto da foto (px) -> quadro, com a garrafa na pose ps
function onBottle(ps, X, Y) {
  const k = bottleH() / BH, lx = (X - AX) * k, ly = (Y - CY) * k, c = Math.cos(ps.a), s = Math.sin(ps.a);
  return { x: ps.x + lx * c - ly * s, y: ps.y + lx * s + ly * c };
}
// pose da tampa (centro, ângulo, giro, quanto subiu) para a pose ps da garrafa
function capPose(ps) {
  let lift = 0, free = 0;
  if (ct < CT.U) lift = LIFT_T * sine(ct / CT.U);
  else if (ct < CT.P) { const u = (ct - CT.U) / (CT.P - CT.U); lift = LIFT_T + (LIFT_P - LIFT_T) * (u * u * (3 - 2 * u) + (u * u * u - u * u) * M_REL); }
  else { lift = LIFT_P; free = (ct - CT.P) / (CT.F - CT.P); }
  const tw = TW_U * sine(Math.min(1, ct / CT.U)) + spinH;
  if (reduced) { const c = onBottle(ps, AX, CAP_ROW); return { x: c.x, y: c.y, a: ps.a, tw: 0, lift: 0, alpha: 1 - smst(0, CT.CLEAR, ct) }; }
  const D = onBottle(ps, AX, CAP_ROW - lift);
  if (!free) return { x: D.x, y: D.y, a: ps.a, tw, lift, alpha: 1 };
  const C1 = onBottle(ps, AX, CAP_ROW - lift - AXV), r = Math.min(1, hov / .7);
  const H = { x: HOVER.x * S, y: HOVER.y * S + Math.sin(hov * 2.6) * .006 * S * r, a: HOVER.a + Math.sin(hov * 1.9 + .6) * .03 * r };
  const u = free, v = 1 - u, b0 = v * v * v, b1 = 3 * v * v * u, b2 = 1 - b0 - b1, e = io(u);
  return { x: b0 * D.x + b1 * C1.x + b2 * H.x, y: b0 * D.y + b1 * C1.y + b2 * H.y, a: ps.a + (H.a - ps.a) * e, tw, lift, alpha: 1 };
}
function stepCap(dt) {
  if (!HAS_CAP) return;
  const rate = reduced ? 2.5 : 1;
  if (pouring) { closing = false; ct = Math.min(CT.F, ct + dt * rate); }
  else if (ct > 0 && (ct <= CT.CLEAR || (p < .04 && Math.abs(pv) < .4))) {   // só fecha com a garrafa de volta em pé
    if (!closing && ct >= CT.F) { closing = true; spin0 = spinH; spinT = Math.round(spin0 / (Math.PI / 4)) * (Math.PI / 4); }
    ct = Math.max(0, ct - dt * rate);
  }
  if (ct >= CT.F) { hov += dt; if (pouring && !reduced) spinH += dt * .9 * Math.min(1, hov / .8); }
  else if (closing) spinH = spinT + (spin0 - spinT) * Math.max(0, (ct - CT.P) / (CT.F - CT.P));   // volta a um ângulo que casa com a foto
  if (ct === 0) { hov = 0; closing = false; }
  // o molho desce para o gargalo com a boca para baixo e volta quando a garrafa fica em pé
  const c = Math.cos(pose().a);
  if (c < -.25) fill = Math.min(1, fill + dt / .22); else if (c > -.05) fill = Math.max(0, fill - dt / .4);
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
  const k = bottleH() / BH, A = HAS_CAP && ct > 0 ? capAssets(flavor) : null, cp = A ? capPose(ps) : null;
  ctx.save();
  ctx.translate(ps.x, ps.y); ctx.rotate(ps.a); ctx.scale(k, k); ctx.translate(-AX, -CY);
  const front = NECK_END - (NECK_END - (A ? LIP + 2 : EDGE)) * smst(0, 1, fill);
  const inFill = draw => { if (fill < .001) return; ctx.save(); ctx.beginPath(); ctx.rect(-10, front, 924, NECK_END + 2 - front); ctx.clip(); draw(); ctx.restore(); };
  if (!A || (cp.lift < .5 && cp.alpha >= 1)) ctx.drawImage(img, 0, 0);    // a foto inteira, sem cortar (tampa no lugar)
  else {
    // tampa fora: o gargalo de rosca aparece; o corpo é a foto sem a tampa, recortada pela borda dela
    ctx.drawImage(A.fin, GG.X0, GG.Y0, GG.X1 - GG.X0, GG.Y1 - GG.Y0);
    inFill(() => ctx.drawImage(A.ff, GG.X0, GG.Y0, GG.X1 - GG.X0, GG.Y1 - GG.Y0));
    ctx.save(); ctx.clip(A.body); ctx.drawImage(img, 0, 0); ctx.restore();
  }
  if (A) inFill(() => ctx.drawImage(A.nf, NX0, NY0));
  ctx.restore();
  if (A && cp.alpha > .004) {
    const twB = Math.min(1, Math.abs(cp.tw - twPrev)); twPrev = cp.tw;
    if (!reduced) twistCap(A, cp.tw, twB);
    ctx.save(); ctx.globalAlpha = cp.alpha;
    ctx.translate(cp.x, cp.y); ctx.rotate(cp.a); ctx.scale(k, k);
    ctx.drawImage(A.cv, CX0 - AX, CY0 - CAP_ROW);
    ctx.restore();
  }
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
  stepCap(dt);
  const target = pouring && (!HAS_CAP || ct >= CT.CLEAR) ? 1 : 0;   // inclina depois que a tampa saiu da boca
  const kS = 38, dS = 11;
  pv += ((target - p) * kS - pv * dS) * dt; p += pv * dt;
  flickV += (-flick * 300 - flickV * 18) * dt; flick += flickV * dt;
  const ps = pose();
  if (pouring && p > .86 && (!HAS_CAP || fill > .85)) {   // pinga quando o molho chegou na boca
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
function idle() { return !pouring && ct === 0 && fill === 0 && Math.abs(p) < .002 && Math.abs(pv) < .002 && !drops.length && !splashes.length && !forming && !steam.length && !wipe && splats.every(s => Math.abs(s.T - s.R) < .05) && Math.abs(flick) < .0005; }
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
  start(); setTimeout(stop, HAS_CAP ? 1700 : 900);   // ativação sem segurar: abre, uma pequena dose e fecha
});
resetBtn.addEventListener('click', () => {
  stop(); drops.length = 0; splashes.length = 0; forming = null;
  if (splats.length) wipe = .001;
  count = 0; lastLvl = -1; maxHit = false; updateUI(); live.textContent = 'Prato limpo.'; kick();
});
window.addEventListener('flavor', e => { flavor = e.detail; if (!running) draw(0); });
for (const k in IMG) IMG[k].addEventListener('load', () => {
  if (!running) draw(0);
  if (HAS_CAP) (window.requestIdleCallback || setTimeout)(() => capAssets(k));   // prepara a tampa solta sem travar nada
});
new IntersectionObserver(([en]) => { inView = en.isIntersecting; if (inView) { draw(0); kick(); } else stop(); }, { rootMargin: '100px' }).observe(stageEl);
updateUI(); lastLvl = 0;
draw(0);
}
}
