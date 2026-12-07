// Medidas da garrafa na FOTO oficial e a coreografia do brinde (usadas pela cena WebGL).
// Foto 904×1280: a garrafa vai de y = 75 (topo da tampa) a y = 1180 (base), com o eixo em x = 445,3.
export const IMG_W = 904, IMG_H = 1280, AXIS_X = 445.3, TOP = 75, BOT = 1180;
export const BOTTLE_H = 4.1;                         // altura da garrafa em unidades da cena
export const K = BOTTLE_H / (BOT - TOP);             // unidades por pixel da foto
export const MIDY = (TOP + BOT) / 2;
export const CAP_Y = (MIDY - TOP) * K;               // topo da tampa, no espaço local (centro = 0)

// raio da silhueta medido na foto (px), nas linhas y = 76, 79, …, 1177 e 1180
export const PROF = [29.5,52.3,62.0,66.5,68.8,70.8,72.0,72.3,72.6,72.8,72.9,73.0,73.3,73.3,73.3,73.3,73.6,73.7,73.8,73.8,73.8,73.8,74.0,74.3,74.3,74.3,74.3,74.6,74.6,74.6,74.6,74.6,74.6,74.6,74.6,74.6,72.8,66.8,65.8,66.6,66.8,67.8,69.7,71.6,72.9,74.6,76.7,79.1,80.0,80.0,80.0,80.0,79.3,76.9,74.7,74.6,74.7,74.8,74.8,76.4,77.0,77.3,77.3,77.6,77.6,77.6,77.3,77.3,77.3,77.3,77.3,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.3,77.3,77.3,77.3,77.3,77.3,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.6,77.2,76.6,76.3,76.0,76.0,76.0,76.0,76.0,76.3,76.5,76.6,76.8,77.0,77.6,78.3,78.9,79.9,80.8,81.8,83.0,84.1,85.6,86.9,88.6,90.6,92.1,94.1,96.7,98.9,101.5,104.0,106.9,109.9,112.7,115.5,118.2,120.6,122.6,124.8,126.8,128.9,130.7,132.1,133.8,135.0,136.7,137.9,138.9,140.0,140.9,141.7,142.8,143.8,144.7,145.2,145.7,145.9,146.5,146.8,147.0,147.3,147.7,148.0,148.3,148.6,148.6,148.6,148.6,148.8,148.6,148.6,148.6,148.3,148.3,148.3,148.3,148.3,148.5,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.7,148.8,148.7,148.6,148.6,148.8,148.7,148.6,148.6,148.6,148.6,148.6,148.3,148.3,148.3,148.3,148.6,148.6,148.4,148.0,147.8,147.8,148.0,148.3,148.4,148.9,149.0,148.8,148.9,149.3,149.0,149.0,149.5,149.0,148.7,148.6,148.9,148.8,148.3,148.3,148.3,148.3,148.3,148.3,148.3,148.0,148.0,148.0,148.3,148.3,148.6,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.9,148.8,148.8,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.8,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.6,148.4,148.6,148.8,148.8,148.8,148.8,148.9,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.8,148.7,148.6,148.6,148.6,148.8,148.8,148.8,148.8,148.6,148.4,147.9,147.6,147.2,146.7,146.2,144.8,144.5,143.9,143.6,142.9,142.5,141.8,141.0,140.4,139.6,138.6,137.7,136.7,135.6,134.1,131.8,125.5,114.5,95.2,70.8,55.2];
export const profY = i => (i < PROF.length - 1 ? 76 + 3 * i : 1180);

// silhueta (lado direito) no espaço local: [x, y]
export const SIL = PROF.map((r, i) => [r * K, (MIDY - profY(i)) * K]);

// ponto da garrafa inclinada (rz) que mais avança para o lado de dentro: o encosto exato do brinde
export function reachPoint(rz) {
  const c = Math.cos(rz), s = Math.sin(rz);
  let m = -1e9, py = 0;
  for (const [x, y] of SIL) { const v = x * c - y * s; if (v > m) { m = v; py = x * s + y * c; } }
  return [m, py];
}
export const reach = rz => reachPoint(rz)[0];

/* ---------- tampa e boca ----------
   Na foto, a borda de baixo da tampa fica em y ≈ 183,4 no meio e desce até ≈ 185,8 perto dos cantos.
   Embaixo dela (escondido na foto) fica o gargalo de rosca, de vidro: raio de 64 px e 66 px de altura até a boca. */
export const CAP_SEAT = 183.4, CAP_SEAT_EDGE = 185.8, CAP_R_PX = 74.6;
export const FIN_R_PX = 64, FIN_H_PX = 66;
export const CAP_HH = (CAP_SEAT - TOP) / 2 * K;            // meia altura da tampa
export const CAP_R = CAP_R_PX * K;                          // raio da tampa
export const CAPC_Y = (MIDY - (TOP + CAP_SEAT) / 2) * K;    // centro da tampa encaixada (espaço local da garrafa)
export const SEAT_Y = (MIDY - CAP_SEAT) * K;                // onde a tampa assenta
export const LIP_Y = SEAT_Y + FIN_H_PX * K;                 // a boca: topo do gargalo de rosca

/* ---------- coreografia do brinde ----------
   Garrafa da esquerda (Tradicional); a da direita (Defumada) é o espelho.
   0–1,1 s parada · 1,38 s pega impulso · 1,62 s TIM-TIM (encostam as tampas) · o choque afasta as duas, que sobem
   devagar enquanto as tampas desenroscam · 2,6 s viram até ficar de cabeça para baixo · 3,3–5,3 s derramam
   (3 chacoalhadas) · voltam e pousam · as tampas descem e enroscam de novo. */
const PI = Math.PI;
export const CLINK_RZ = -0.3;
export const XC = reach(CLINK_RZ);                    // centro da garrafa no instante do encosto
export const CYCLE = 8.0, CLINK_T = 1.62, POUR_A = 3.29, POUR_B = 5.34;
export const SHAKES = [3.69, 4.24, 4.79];
const SHAKE_D = 0.26;
const E = {
  lin: u => u,
  in: u => u * u,
  out: u => 1 - (1 - u) * (1 - u),
  out3: u => 1 - (1 - u) ** 3,
  io: u => (u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2),
  io3: u => (u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2),
  sine: u => -(Math.cos(PI * u) - 1) / 2
};
function track(keys) {
  return t => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1, e] = keys[i];
      if (t <= t1) {
        const [t0, v0] = keys[i - 1];
        return v0 + (v1 - v0) * E[e || 'lin']((t - t0) / (t1 - t0));
      }
    }
    return keys[keys.length - 1][1];
  };
}
const INV = PI - 0.07;                                // de cabeça para baixo, boca levemente para fora
const tx = track([[0, -1.05], [1.1, -1.05], [1.38, -1.14, 'io'], [CLINK_T, -XC, 'in'], [1.78, -1.02, 'out'], [2.5, -1.06, 'sine'], [2.62, -1.06], [3.39, -1.2, 'sine'], [5.29, -1.2], [6.19, -1.05, 'io'], [CYCLE, -1.05]]);
// o choque afasta as tampas (recuo); as garrafas sobem devagar (as tampas desenroscam) e então giram para fora
const trz = track([[0, .04], [1.1, .04], [1.38, .15, 'io'], [CLINK_T, CLINK_RZ, 'in'], [1.78, .22, 'out'], [2.5, .14, 'sine'], [2.62, .14], [3.39, INV, 'io'], [5.29, INV], [6.19, -.06, 'io3'], [6.44, .04, 'out'], [CYCLE, .04]]);
const ty = track([[0, 0], [1.1, 0], [1.38, -.04, 'io'], [CLINK_T, .08, 'in'], [1.78, .28, 'out'], [2.5, .38, 'sine'], [2.62, .38], [2.94, .6, 'io'], [3.39, .25, 'sine'], [5.29, .25], [5.74, .6, 'out'], [6.19, 0, 'in'], [6.31, .05, 'out'], [6.44, 0, 'in'], [CYCLE, 0]]);
// profundidade: depois do choque a da esquerda vem para a frente e a da direita vai para trás (passam uma pela outra sem se tocar)
const tz = track([[0, 0], [CLINK_T, 0], [1.78, .55, 'out'], [2.5, .66, 'sine'], [2.62, .66], [2.94, .95, 'out'], [3.39, .5, 'sine'], [5.29, .5], [5.74, .95, 'out'], [6.19, 0, 'in'], [CYCLE, 0]]);

// onde as tampas se tocam (y local) e a área que o brinde ocupa (unidades locais, já com a perspectiva):
// a cena usa isso para escolher a escala que mantém as duas garrafas (e as tampas no ar) inteiras na tela
export const CONTACT_Y = reachPoint(CLINK_RZ)[1] + ty(CLINK_T);
export const DUO_EXT = { minx: -3.5, maxx: 2.95, miny: -2.95, maxy: 3.02 };

function shake(t) {
  for (const s of SHAKES) if (t >= s && t < s + SHAKE_D) return Math.sin(PI * (t - s) / SHAKE_D);
  return 0;
}
function poseAt(t, P) {
  const k = shake(t);
  P.x = tx(t); P.y = ty(t) - k * .14; P.z = tz(t); P.rz = trz(t) + k * .05; P.shake = k;
  return P;
}
// preenche L e R ({x,y,z,rz}) para o tempo t (segundos dentro do ciclo)
export function duoPose(t, L, R) {
  poseAt(t, L);
  R.x = -L.x; R.y = L.y; R.z = -L.z; R.rz = -L.rz; R.shake = L.shake;
  return L;
}

/* ---------- a tampa ----------
   Depois do tim-tim, enquanto as garrafas sobem, cada tampa desenrosca (1,1 volta no sentido anti-horário visto de
   cima: a frente anda para a direita) e sobe pela rosca; solta, sai pelo eixo e vai flutuar no alto, entre as
   garrafas, girando devagar enquanto elas derramam. Depois que elas pousam, desce alinhada sobre a boca e enrosca
   (horário) até fechar. As duas giram no mesmo sentido: as roscas são iguais (a da direita não é espelhada).
   A volta inteira soma 1 volta exata (1,1 + 1 − 1,1), então a tampa termina na mesma posição da foto. */
const TURN = 2 * PI;
export const CAP_T = { U0: 1.8, U1: 2.32, U2: 2.5, U3: 3.3, R0: 6.07, R1: 6.54, R2: 6.7, R3: 7.3 };
const T = CAP_T;
const PITCH = 18.6 * K;                               // passo da rosca: ≈ 3,2 mm por volta
const TW_U = 1.1 * TURN, SPIN = TURN;
const LIFT_T = PITCH * TW_U / TURN;                   // quanto a tampa sobe só desenroscando
const LIFT_P = .33;                                   // solta só depois que a borda passou da boca (com folga)
export const LIFT_C = .31;                            // altura de encaixe: a borda da tampa acima da boca, com folga
export const CAP_HOVER = { x: -.4, y: 2.66, z: 0, rz: -.08 };
const H = CAP_HOVER;

function attached(P, lift, o) {
  const c = CAPC_Y + lift;
  o.x = P.x - c * Math.sin(P.rz); o.y = P.y + c * Math.cos(P.rz); o.z = P.z; o.rz = P.rz;
  return o;
}
// partida do voo: a tampa acabou de passar da boca; a curva começa subindo pelo eixo, na mesma velocidade com que
// ela saiu (a garrafa está parada nesse instante), então não há tranco entre o puxão e o voo
const DEP = (() => {
  const P = poseAt(T.U2, {}), A = attached(P, LIFT_P, {});
  return { x: A.x, y: A.y, z: A.z, rz: A.rz, cx: A.x - Math.sin(P.rz) * .1, cy: A.y + Math.cos(P.rz) * .1 };
})();
// puxão: sai parada (fim da rosca) e chega na altura de soltar com a velocidade do começo do voo (3 · 0,1 / duração)
const M_REL = 3 * .1 / (T.U3 - T.U2) * (T.U2 - T.U1) / (LIFT_P - LIFT_T);
const pull = u => u * u * (3 - 2 * u) + (u * u * u - u * u) * M_REL;

/* pose da tampa da esquerda no tempo t, dada a pose P da garrafa da esquerda nesse tempo.
   C.x, C.y, C.z, C.rz: em relação à garrafa (o grupo dela na cena); C.wx…C.wrz: no espaço do brinde.
   C.tw: giro em torno do próprio eixo; C.lift: quanto subiu pelo eixo; C.open: 1 enquanto está fora do lugar.
   side = 1 só muda a fase do balanço no ar (a da direita é o espelho desta, com outra fase). */
const A0 = {};
export function capPose(t, P, C, side = -1) {
  let lift = 0, tw = 0, w = 0;
  if (t >= T.U0 && t < T.R3) {
    if (t < T.U1) { const u = E.sine((t - T.U0) / (T.U1 - T.U0)); tw = TW_U * u; lift = LIFT_T * u; }
    else if (t < T.R2) tw = TW_U + SPIN * E.sine((t - T.U1) / (T.R2 - T.U1));
    if (t >= T.U1 && t < T.U2) lift = LIFT_T + (LIFT_P - LIFT_T) * pull((t - T.U1) / (T.U2 - T.U1));
    else if (t >= T.U2 && t < T.R1) { w = t < T.R0 ? 1 : 1 - E.io((t - T.R0) / (T.R1 - T.R0)); lift = LIFT_C; }
    else if (t >= T.R1 && t < T.R2) lift = LIFT_C + (LIFT_T - LIFT_C) * E.io((t - T.R1) / (T.R2 - T.R1));
    else if (t >= T.R2) { const u = E.sine((t - T.R2) / (T.R3 - T.R2)); tw = TW_U + SPIN - TW_U * u; lift = LIFT_T * (1 - u); }
  }
  attached(P, lift, A0);
  let x = A0.x, y = A0.y, z = A0.z, rz = A0.rz;
  if (w > 0) {
    let hx, hy, hz, hrz;
    if (t < T.U3) {                                   // voo: sai pelo eixo e faz a curva até o ponto de espera
      const u = (t - T.U2) / (T.U3 - T.U2), v = 1 - u, b0 = v * v * v, b1 = 3 * v * v * u, b2 = 1 - b0 - b1, e = E.io(u);
      hx = b0 * DEP.x + b1 * DEP.cx + b2 * H.x; hy = b0 * DEP.y + b1 * DEP.cy + b2 * H.y;
      hz = DEP.z + (H.z - DEP.z) * e; hrz = DEP.rz + (H.rz - DEP.rz) * e;
    } else {                                          // no ar: balança de leve
      const s = t - T.U3, r = E.sine(Math.min(1, s / .7)), ph = side < 0 ? 0 : 1.9;
      hx = H.x; hy = H.y + Math.sin(s * 2.6 + ph) * .016 * r; hz = H.z; hrz = H.rz + Math.sin(s * 1.9 + ph + .6) * .03 * r;
    }
    x += (hx - x) * w; y += (hy - y) * w; z += (hz - z) * w; rz += (hrz - rz) * w;
  }
  const dx = x - P.x, dy = y - P.y, c = Math.cos(P.rz), s = Math.sin(P.rz);
  C.x = dx * c + dy * s; C.y = -dx * s + dy * c; C.z = z - P.z; C.rz = rz - P.rz;
  C.wx = x; C.wy = y; C.wz = z; C.wrz = rz;
  C.tw = tw; C.lift = lift; C.w = w; C.open = t >= T.U0 && t < T.R3 ? 1 : 0;
  return C;
}
