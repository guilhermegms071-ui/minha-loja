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

/* ---------- coreografia do brinde ----------
   Garrafa da esquerda (Tradicional); a da direita (Defumada) é o espelho.
   0–1,1 s parada · 1,38 s pega impulso · 1,62 s TIM-TIM (encostam as tampas) · o choque gira as duas
   para fora até ficarem de cabeça para baixo · 2,5–4,4 s derramam (com 3 chacoalhadas) · voltam e pousam. */
const PI = Math.PI;
export const CLINK_RZ = -0.3;
export const XC = reach(CLINK_RZ);                    // centro da garrafa no instante do encosto
export const CYCLE = 7.0, CLINK_T = 1.62, POUR_A = 2.45, POUR_B = 4.5;
export const SHAKES = [2.85, 3.4, 3.95];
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
const INV = PI - 0.07;                                // de cabeça para baixo, tampa levemente para fora
const tx = track([[0, -1.05], [1.1, -1.05], [1.38, -1.14, 'io'], [CLINK_T, -XC, 'in'], [1.78, -1.02, 'out'], [2.55, -1.2, 'sine'], [4.45, -1.2], [5.35, -1.05, 'io'], [CYCLE, -1.05]]);
// o choque primeiro afasta as tampas (recuo) e então as garrafas giram para fora até ficarem de cabeça para baixo
const trz = track([[0, .04], [1.1, .04], [1.38, .15, 'io'], [CLINK_T, CLINK_RZ, 'in'], [1.78, .22, 'out'], [2.55, INV, 'io'], [4.45, INV], [5.35, -.06, 'io3'], [5.6, .04, 'out'], [CYCLE, .04]]);
const ty = track([[0, 0], [1.1, 0], [1.38, -.04, 'io'], [CLINK_T, .08, 'in'], [1.78, .28, 'out'], [2.1, .8, 'out'], [2.55, .42, 'sine'], [4.45, .42], [4.9, .8, 'out'], [5.35, 0, 'in'], [5.47, .05, 'out'], [5.6, 0, 'in'], [CYCLE, 0]]);
// profundidade: depois do choque a da esquerda vem para a frente e a da direita vai para trás (passam uma pela outra sem se tocar)
const tz = track([[0, 0], [CLINK_T, 0], [1.78, .55, 'out'], [2.1, .95, 'out'], [2.55, .5, 'sine'], [4.45, .5], [4.9, .95, 'out'], [5.35, 0, 'in'], [CYCLE, 0]]);

// onde as tampas se tocam (y local) e a área que o brinde ocupa (unidades locais, já com a perspectiva):
// a cena usa isso para escolher a escala que mantém as duas garrafas inteiras na tela
export const CONTACT_Y = reachPoint(CLINK_RZ)[1] + ty(CLINK_T);
export const DUO_EXT = { minx: -3.5, maxx: 2.95, miny: -2.95, maxy: 3.02 };

function shake(t) {
  for (const s of SHAKES) if (t >= s && t < s + SHAKE_D) return Math.sin(PI * (t - s) / SHAKE_D);
  return 0;
}
// preenche L e R ({x,y,z,rz}) para o tempo t (segundos dentro do ciclo)
export function duoPose(t, L, R) {
  const k = shake(t);
  L.x = tx(t); L.y = ty(t) - k * .14; L.z = tz(t); L.rz = trz(t) + k * .05;
  R.x = -L.x; R.y = L.y; R.z = -L.z; R.rz = -L.rz;
  L.shake = R.shake = k;
  return L;
}
