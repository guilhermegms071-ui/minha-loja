// Gargalo de rosca: a parte de vidro que a tampa esconde na foto (aparece quando a tampa sai).
// É desenhado com as cores do próprio vidro da foto, medidas logo abaixo da tampa, para ser o mesmo vidro.
// Usado pela cena 3D (brinde) e pela seção Derrame. Coordenadas em px da foto (904×1280).
(function () {
  const AX = 445.3;                       // eixo da garrafa
  const SEAT = 183.4;                     // borda de baixo da tampa (no meio)
  const FIN_R = 64, FIN_H = 66;           // raio do gargalo de rosca e altura até a boca
  const LIP = SEAT - FIN_H;               // linha da boca
  const PITCH = 18.6;                     // passo da rosca
  const X0 = AX - 72, X1 = AX + 72, Y0 = LIP - 4, Y1 = 192, S = 2;   // região desenhada e escala (px de canvas por px da foto)
  const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  // cor do vidro em função da posição horizontal (−1 = borda esquerda, 1 = direita), média das linhas 194–199
  function glassProfile(img) {
    const W = 180, R0 = 194, NR = 6;
    const c = document.createElement('canvas'); c.width = W; c.height = NR;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, Math.round(AX) - W / 2, R0, W, NR, 0, 0, W, NR);
    const d = x.getImageData(0, 0, W, NR).data;
    const N = 97, acc = new Float32Array(N * 3), cnt = new Float32Array(N);
    for (let r = 0; r < NR; r++) {
      let l = -1, rr = -1;
      for (let i = 0; i < W; i++) if (d[(r * W + i) * 4 + 3] > 200) { if (l < 0) l = i; rr = i; }
      if (l < 0) continue;
      const cx = (l + rr) / 2, hw = Math.max(1, (rr - l) / 2);
      for (let i = l; i <= rr; i++) {
        const k = Math.round(((i - cx) / hw + 1) / 2 * (N - 1)), o = (r * W + i) * 4;
        if (k < 0 || k >= N) continue;
        acc[k * 3] += d[o]; acc[k * 3 + 1] += d[o + 1]; acc[k * 3 + 2] += d[o + 2]; cnt[k]++;
      }
    }
    // preenche buracos com o vizinho mais próximo
    const out = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) {
      let j = k, s = 0;
      while (!cnt[j]) { s++; j = k + (s % 2 ? (s + 1) / 2 : -s / 2); if (j < 0 || j >= N) j = k; if (s > N * 2) break; }
      const n = cnt[j] || 1;
      out[k * 3] = acc[j * 3] / n; out[k * 3 + 1] = acc[j * 3 + 1] / n; out[k * 3 + 2] = acc[j * 3 + 2] / n;
    }
    // suaviza (gaussiana, σ ≈ 1,6 posições) para o vidro não ficar listrado como código de barras
    const sm3 = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) {
      let wsum = 0;
      for (let j = Math.max(0, k - 5); j <= Math.min(N - 1, k + 5); j++) {
        const w = Math.exp(-((j - k) ** 2) / (2 * 1.6 * 1.6)); wsum += w;
        for (let ch = 0; ch < 3; ch++) sm3[k * 3 + ch] += out[j * 3 + ch] * w;
      }
      for (let ch = 0; ch < 3; ch++) sm3[k * 3 + ch] /= wsum;
    }
    return u => { const f = Math.max(0, Math.min(N - 1, (u + 1) / 2 * (N - 1))), i = Math.min(N - 2, Math.floor(f)), t = f - i;
      return [0, 1, 2].map(ch => sm3[i * 3 + ch] * (1 - t) + sm3[(i + 1) * 3 + ch] * t); };
  }

  // linhas da rosca (crista) na frente: sobe da esquerda para a direita (rosca direita), 2 trechos visíveis.
  // atrás (vista através do vidro) a mesma hélice desce para a direita, bem mais apagada.
  const crest = (k, phi) => LIP + 16 + k * PITCH - phi / (2 * Math.PI) * PITCH;
  const crestBack = (k, phi) => LIP + 16 + k * PITCH - (Math.PI - phi) / (2 * Math.PI) * PITCH;
  const tri = (t, c, w) => Math.max(0, 1 - Math.abs(t - c) / w);

  function gargalo(img) {
    const prof = glassProfile(img);
    const W = Math.round((X1 - X0) * S), H = Math.round((Y1 - Y0) * S);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const im = ctx.createImageData(W, H), o = im.data;
    const ss = [.25, .75];                                  // 2×2 amostras por pixel (bordas suaves)
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const oy of ss) for (const ox of ss) {
        const X = X0 + (px + ox) / S, Y = Y0 + (py + oy) / S, dx = X - AX;
        // silhueta: raio do gargalo + o relevo da rosca nas bordas
        let hw = FIN_R;
        for (let k = 0; k < 2; k++) {
          const yEdge = crest(k, dx < 0 ? -Math.PI / 2 : Math.PI / 2);
          const q = Math.max(0, 1 - ((Y - yEdge) / 3.6) ** 2);          // relevo arredondado (≈ 2,6 px de altura)
          hw += 2.6 * Math.sqrt(q);
        }
        if (Math.abs(dx) > hw || Y < LIP) continue;
        // cantos da boca arredondados (raio 3 px)
        const cr = 3, ex = Math.abs(dx) - (hw - cr), ey = (LIP + cr) - Y;
        if (ex > 0 && ey > 0 && ex * ex + ey * ey > cr * cr) continue;
        const u = dx / hw;
        let [cr0, cg0, cb0] = prof(u);
        const phi = Math.asin(Math.max(-1, Math.min(1, dx / FIN_R))), facing = Math.sqrt(Math.max(0, Math.cos(phi)));
        // rosca: brilho logo acima da crista e uma linha rosada embaixo (o molho refletido no vidro, como na foto)
        for (let k = -1; k < 3; k++) {
          // atrás: só um traço claro fino
          const tb = Y - crestBack(k, phi), back = tri(tb, 0, 1.3) * .16 * facing;
          cr0 += (255 - cr0) * back; cg0 += (255 - cg0) * back; cb0 += (255 - cb0) * back;
        }
        for (let k = 0; k < 2; k++) {
          // frente: um filete arredondado (≈ 8 px): flanco de cima com brilho, crista clara, flanco de baixo na sombra
          const t = Y - crest(k, phi);
          const hi = (tri(t, -.6, 1.2) * .6 + tri(t, -2.6, 2.2) * .16) * facing;
          const lo = tri(t, 1.9, 2.4) * .34 * facing;
          cr0 += (255 - cr0) * hi; cg0 += (255 - cg0) * hi; cb0 += (255 - cb0) * hi;
          cr0 += (190 - cr0) * lo; cg0 += (108 - cg0) * lo; cb0 += (98 - cb0) * lo;
        }
        // boca: aro de vidro mais claro no topo e uma linha fina embaixo dele
        const yl = Y - LIP;
        const rim = (1 - sm(1.6, 2.6, yl)) * .5, under = Math.max(0, 1 - Math.abs(yl - 3.6) / 1) * .22;
        cr0 += (255 - cr0) * rim; cg0 += (255 - cg0) * rim; cb0 += (255 - cb0) * rim;
        cr0 += (170 - cr0) * under; cg0 += (120 - cg0) * under; cb0 += (115 - cb0) * under;
        r += cr0; g += cg0; b += cb0; a += 1;
      }
      const i = (py * W + px) * 4;
      if (a) { o[i] = r / a; o[i + 1] = g / a; o[i + 2] = b / a; o[i + 3] = a / 4 * 255; }
    }
    ctx.putImageData(im, 0, 0);
    return cv;
  }
  // Relevo da tampa: o desenho em espiral da tampa só aparece na faixa de reflexo da esquerda (x ≈ 389–412).
  // Separa o detalhe fino (foto − desfoque horizontal feito só dentro da faixa) para ele girar junto com a tampa,
  // enquanto a luz, que não gira, continua exatamente a da foto. Guardado como 128 + 2·detalhe (canvas opaco).
  const REL = { x0: 389, x1: 412, y0: 88, y1: 178 };     // colunas [x0, x1) e linhas [y0, y1) da foto
  function relevo(img) {
    const { x0, x1, y0, y1 } = REL, w = x1 - x0, h = y1 - y0, sg = 2.5;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, x0, y0, w, h, 0, 0, w, h);
    const im = x.getImageData(0, 0, w, h), d = im.data, src = Float32Array.from(d);
    for (let r = 0; r < h; r++) for (let i = 0; i < w; i++) {
      let ws = 0, a0 = 0, a1 = 0, a2 = 0;
      for (let j = Math.max(0, i - 7); j <= Math.min(w - 1, i + 7); j++) {
        const wt = Math.exp(-((j - i) ** 2) / (2 * sg * sg)), o = (r * w + j) * 4;
        ws += wt; a0 += src[o] * wt; a1 += src[o + 1] * wt; a2 += src[o + 2] * wt;
      }
      const o = (r * w + i) * 4;
      d[o] = 128 + 2 * (src[o] - a0 / ws); d[o + 1] = 128 + 2 * (src[o + 1] - a1 / ws); d[o + 2] = 128 + 2 * (src[o + 2] - a2 / ws);
      d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  // a cena 3D e a seção Derrame usam as mesmas fotos: cada desenho é feito uma vez só por foto
  const memo = fn => { const m = new Map(); return img => { const k = img.currentSrc || img.src; if (!m.has(k)) m.set(k, fn(img)); return m.get(k); }; };
  window.PDB = Object.assign(window.PDB || {}, { gargalo: memo(gargalo), relevo: memo(relevo), GARGALO: { AX, SEAT, FIN_R, FIN_H, LIP, PITCH, X0, X1, Y0, Y1, S }, RELEVO: REL });
})();
