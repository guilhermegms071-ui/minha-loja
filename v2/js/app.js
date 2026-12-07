// Versão 2 — interface: carregamento, rolagem suave, animações de entrada, sabores, harmonização, ingredientes em
// sequência horizontal, temperos, vidro retornável, pedido por WhatsApp e dúvidas. O palco 3D fica em stage.js.
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasG = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
const canHover = matchMedia('(hover:hover)').matches;
const ASSETS = root.dataset.assets || '../assets/';
if (reduced) root.classList.add('reduced');
// animações guiadas pela rolagem direto no CSS (onde o navegador suporta)
const sda = !reduced && !!(window.CSS && CSS.supports('animation-timeline: view()'));
if (sda) root.classList.add('sda');
$('#year').textContent = new Date().getFullYear();

/* ---------- carregamento ---------- */
const ld = $('#ld'), ldNum = $('#ldNum'), ldBar = $('#ldBar');
let prog = .04, shown = 0, done = false, fallback = false;
addEventListener('v2-progress', e => { prog = Math.max(prog, e.detail); });
(function tick() {
  shown = Math.min(prog, shown + (prog - shown) * .14 + .002);
  ldNum.textContent = String(Math.round(shown * 100)).padStart(3, '0');
  ldBar.style.width = (shown * 100).toFixed(1) + '%';
  if (!done) requestAnimationFrame(tick);
})();
function finish() {
  if (done) return; done = true;
  ldNum.textContent = '100'; ldBar.style.width = '100%';
  setTimeout(() => { ld.classList.add('done'); heroIn(); }, reduced ? 0 : 280);
}
// sem WebGL: a foto inteira de cada garrafa entra no lugar dela (a parte transparente sobra, nada é cortado)
function showPhotos() {
  if (fallback) return; fallback = true;
  for (const s of $$('.slot')) {
    const img = new Image(904, 1280);
    img.src = ASSETS + `garrafa-${s.dataset.slot === 'D' ? 'defumada' : 'tradicional'}.webp`;
    img.alt = ''; img.className = 'fb'; img.decoding = 'async';
    s.append(img);
  }
}
addEventListener('v2-ready', () => { finish(); if (fallback) { $$('.slot .fb').forEach(i => i.remove()); fallback = false; } });
addEventListener('v2-failed', () => { showPhotos(); finish(); });
setTimeout(() => { if (!root.classList.contains('gl')) showPhotos(); finish(); }, 7000);

/* ---------- rolagem suave ---------- */
let lenis = null;
if (hasG) gsap.registerPlugin(ScrollTrigger);
if (!reduced && window.Lenis) {
  lenis = new Lenis({ lerp: .1, smoothWheel: true });
  if (hasG) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
}
window.DB = Object.assign(window.DB || {}, { lenis, flavor: 'tradicional', heat: .4 });
const goTo = (t, dur = 1.4) => {
  const flush = t.id === 'inicio' || t.classList.contains('chapter');
  if (lenis) lenis.scrollTo(t, { offset: flush ? 0 : -64, duration: dur });
  else t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
};
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href');
  if (id.length < 2) return;
  const t = document.getElementById(id.slice(1));
  if (!t) return;
  e.preventDefault();
  closeMenu();
  goTo(t);
  history.replaceState(null, '', id);
});

/* ---------- cabeçalho: fundo ao rolar, cor clara sobre os capítulos, seção atual, barra de progresso ---------- */
const hd = $('#hd'), theme = $('meta[name="theme-color"]');
const darkEls = $$('.chapter, .ft');
const scrollCss = !reduced && !!(window.CSS && CSS.supports('animation-timeline: scroll()'));
function onScroll() {
  hd.classList.toggle('solid', scrollY > 40);
  let under = null;
  for (const el of darkEls) { const r = el.getBoundingClientRect(); if (r.top <= 34 && r.bottom >= 34) { under = el; break; } }
  hd.classList.toggle('on-dark', !!under);
  theme.content = !under ? '#fef4e3' : under.classList.contains('ch-green') ? '#014c04' : '#c90002';
  if (!scrollCss) hd.style.setProperty('--sp', (scrollY / Math.max(1, root.scrollHeight - innerHeight)).toFixed(4));
}
addEventListener('scroll', onScroll, { passive: true }); onScroll();
// seção atual no menu: a que está na linha de 45% da tela (nenhuma no topo e no rodapé)
const navLinks = $$('.hd-nav a'), navSecs = $$('main section[id]');
const navMap = { tradicional: 'sabores', defumada: 'sabores', ingredientes: 'alquimia', origem: 'sustentabilidade', duvidas: 'pedido' };
let navCur = null;
function navSpy() {
  const y = innerHeight * .45;
  const s = navSecs.find(el => { const r = el.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
  const id = s ? navMap[s.id] || s.id : null;
  if (id === navCur) return; navCur = id;
  navLinks.forEach(l => l.classList.toggle('on', l.getAttribute('href') === '#' + id));
}
addEventListener('scroll', navSpy, { passive: true }); navSpy();

/* menu (celular) */
const burger = $('#burger'), menu = $('#menu');
function closeMenu() {
  if (!menu.classList.contains('open')) return;
  menu.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); burger.setAttribute('aria-label', 'Abrir menu');
  lenis?.start();
}
burger.addEventListener('click', () => {
  const o = !menu.classList.contains('open');
  menu.classList.toggle('open', o); burger.setAttribute('aria-expanded', String(o));
  burger.setAttribute('aria-label', o ? 'Fechar menu' : 'Abrir menu');
  if (o) lenis?.stop(); else lenis?.start();
});
addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

/* ---------- cursor e botões magnéticos ---------- */
const cur = $('#cursor');
if (canHover) {
  let cx = innerWidth / 2, cy = innerHeight / 2, tx = cx, ty = cy;
  addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; cur.classList.add('on'); }, { passive: true });
  document.addEventListener('pointerleave', () => cur.classList.remove('on'));
  const loop = () => { cx += (tx - cx) * .2; cy += (ty - cy) * .2; cur.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`; requestAnimationFrame(loop); };
  loop();
  document.addEventListener('pointerover', e => cur.classList.toggle('hover', !!e.target.closest('a,button,input,textarea,label,summary,.pour-stage')));
  if (!reduced) $$('.magnetic').forEach(b => {
    b.addEventListener('pointermove', e => {
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * .18).toFixed(1)}px,${((e.clientY - r.top - r.height / 2) * .3).toFixed(1)}px)`;
    });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });
}

/* ---------- títulos que sobem linha a linha e revelações ---------- */
const masks = $$('.h-xl, .sus-h').filter(h => h.querySelector('.ln'));
for (const h of masks) {
  for (const ln of h.querySelectorAll('.ln')) { const sp = document.createElement('span'); sp.append(...ln.childNodes); ln.append(sp); }
  h.classList.add('mask');
}
const RV = '.lu-lead, .lu-sel, .mf-lead, .fact, .sources, .derrame .lead, .mini-toggle, .pour-count, .pour-meter, .pour-tip, .pour-actions, .pour-stage, .tp-photo, .tp-list li, .tp-foot, .sus-grid > *, .sus-steps li, .sus-tags, .or-copy .lead, .or-steps li, .or-map, .pd-copy .lead, .channels, .order, .acc details, .ft-top, .ft-grid > div';
const rvs = $$(RV);
if (innerWidth < 861) rvs.push(...$$('.ing'));
rvs.forEach(el => el.classList.add('rv'));
const once = (els, cls, opts) => {
  if (reduced) { els.forEach(e => e.classList.add(cls)); return; }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add(cls); io.unobserve(e.target); } }), opts);
  els.forEach(e => io.observe(e));
};
once(masks, 'in', { rootMargin: '0px 0px -10% 0px' });
if (!sda) once(rvs, 'in', { rootMargin: '0px 0px -8% 0px' });
once($$('.or-map'), 'in', { threshold: .35 });

/* ---------- abertura ---------- */
function heroIn() {
  if (!hasG || reduced || scrollY > innerHeight * .5) return;
  const sides = $$('.hero-w');
  gsap.set(sides, { clipPath: 'inset(-25% -8% 0% -8%)' });
  gsap.from('.hero-w .ch', { yPercent: 115, duration: 1.6, ease: 'expo.out', stagger: .14, delay: .5, onComplete: () => gsap.set(sides, { clipPath: 'none' }) });
  gsap.from('.hero-cap, .hero-foot > *', { opacity: 0, y: 22, duration: 1.1, ease: 'power3.out', stagger: .08, delay: 1.05 });
  gsap.from('.hd > *', { opacity: 0, y: -14, duration: .9, ease: 'power3.out', stagger: .05, delay: .8, clearProps: 'all' });
}
if (hasG && !reduced) {
  // ao sair da abertura, as palavras se afastam da garrafa
  const out = { trigger: '.hero', start: 'top top', end: 'bottom 35%', scrub: true };
  gsap.to('.hero-l .hero-w', { xPercent: -16, opacity: 0, ease: 'none', scrollTrigger: out });
  gsap.to('.hero-r .hero-w', { xPercent: 16, opacity: 0, ease: 'none', scrollTrigger: out });
  gsap.to('.hero-cap, .hero-foot', { opacity: 0, y: -24, ease: 'none', scrollTrigger: { ...out, end: 'bottom 70%' } });
  // capítulos: o texto entra, a palavra gigante desliza e a dica de girar some
  for (const ch of $$('.chapter')) {
    gsap.from(ch.querySelectorAll('.ch-copy > *'), { y: 36, opacity: 0, duration: 1, ease: 'power3.out', stagger: .07, scrollTrigger: { trigger: ch, start: 'top 55%' } });
    gsap.fromTo(ch.querySelector('.ch-word'), { xPercent: 4 }, { xPercent: -4, ease: 'none', scrollTrigger: { trigger: ch, start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.to(ch.querySelector('.ch-spin'), { opacity: 0, ease: 'none', scrollTrigger: { trigger: ch, start: 'top top', end: '25% top', scrub: true } });
  }
}

/* ---------- sabores ---------- */
const FLAVORS = { tradicional: 'Vermelha Tradicional', defumada: 'Verde Defumada' };
function setFlavor(f, twirl) {
  if (!FLAVORS[f]) return;
  const changed = window.DB.flavor !== f;
  window.DB.flavor = f;
  document.body.dataset.flavor = f;
  $$('.lu-sel [role=radio]').forEach(b => { const on = b.dataset.flavor === f; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
  $$('.mini-toggle button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.flavor === f)));
  if (changed) dispatchEvent(new CustomEvent('flavor', { detail: f }));
  if (twirl) dispatchEvent(new CustomEvent('v2-twirl', { detail: f }));
}
window.DB.setFlavor = setFlavor;
$$('.lu-sel [role=radio]').forEach(b => b.addEventListener('click', () => setFlavor(b.dataset.flavor, true)));
$$('.mini-toggle button').forEach(b => b.addEventListener('click', () => setFlavor(b.dataset.flavor, false)));
$('.lu-sel').addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const next = e.key === 'Home' ? 'tradicional' : e.key === 'End' ? 'defumada' : (window.DB.flavor === 'tradicional' ? 'defumada' : 'tradicional');
  setFlavor(next, true); $(`#sel-${next}`).focus();
});

/* harmonização: cada prato troca o texto com uma View Transition (só o texto anima; a página segue ao vivo) */
for (const group of $$('.chips')) {
  const pair = group.parentElement.querySelector('.pair');
  group.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    const update = () => {
      group.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const t = document.createElement('b'); t.textContent = b.dataset.t;
      pair.replaceChildren(t, b.dataset.p);
    };
    if (document.startViewTransition && !reduced) {
      pair.style.viewTransitionName = 'pair';
      const vt = document.startViewTransition(update);
      vt.finished.finally(() => { pair.style.viewTransitionName = ''; });
    } else update();
  });
}

/* ---------- manifesto: palavra por palavra conforme a rolagem ---------- */
const mf = $('#mfText');
const HOT = /^(pitada|gotas|alquimia)/i;
const words = mf.textContent.trim().split(/\s+/);
mf.replaceChildren(...words.flatMap((w, i) => {
  const s = document.createElement('span'); s.className = 'w' + (HOT.test(w) ? ' hot' : ''); s.textContent = w;
  return i ? [' ', s] : [s];
}));
const wEls = $$('.w', mf);
if (!reduced) {
  let last = -1;
  const paint = () => {
    const r = mf.getBoundingClientRect(), vh = innerHeight;
    const n = Math.round(Math.min(1, Math.max(0, (vh * .85 - r.top) / (r.height + vh * .3))) * wEls.length);
    if (n === last) return; last = n;
    wEls.forEach((w, i) => w.classList.toggle('on', i < n));
  };
  addEventListener('scroll', paint, { passive: true }); paint();
}

/* ---------- ingredientes: a fileira anda para o lado enquanto a área fica presa (telas largas) ---------- */
const ingrScroll = $('#ingrScroll'), track = $('#ingrTrack');
if (hasG && !reduced) {
  gsap.matchMedia().add('(min-width: 861px)', () => {
    root.classList.add('hscroll');
    const travel = () => Math.max(0, track.scrollWidth - innerWidth);
    const setH = () => { ingrScroll.style.height = (innerHeight + travel()) + 'px'; };
    setH();
    gsap.to(track, {
      x: () => -travel(), ease: 'none',
      scrollTrigger: { trigger: ingrScroll, start: 'top top', end: 'bottom bottom', scrub: .6, invalidateOnRefresh: true, onRefreshInit: setH }
    });
    return () => { root.classList.remove('hscroll'); ingrScroll.style.height = ''; gsap.set(track, { clearProps: 'transform' }); };
  });
}

/* ---------- temperos: destaca a embalagem na foto (a foto fica inteira) ---------- */
const tPhoto = $('#tpPhoto'), spots = $$('.spot', tPhoto);
let tSel = -1;
function spot(i, btn) {
  tSel = i;
  tPhoto.classList.toggle('focus', i >= 0);
  spots.forEach((s, k) => s.classList.toggle('on', k === i));
  $$('#tpList button').forEach(b => b.setAttribute('aria-pressed', String(b === btn && i >= 0)));
}
$$('#tpList button').forEach(b => {
  const i = +b.dataset.spot;
  b.addEventListener('click', () => spot(tSel === i ? -1 : i, b));
  if (canHover) { b.addEventListener('pointerenter', () => spot(i, b)); b.addEventListener('pointerleave', () => spot(-1, null)); }
});

/* ---------- R$ 1,00 contando ---------- */
const susNum = $('#susNum');
if (!reduced) {
  susNum.textContent = '0,00';
  new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return;
    o.disconnect();
    const t0 = performance.now();
    const step = now => {
      const u = Math.min(1, (now - t0) / 1400), v = 1 - (1 - u) ** 3;
      susNum.textContent = v.toFixed(2).replace('.', ',');
      if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, { threshold: .6 }).observe(susNum);
}

/* ---------- pedido / cotação via WhatsApp ---------- */
const PHONE = '5521983919300';
const q = { tradicional: 0, defumada: 0 };
const draftKey = 'pdb-pedido-v2';
const form = $('#order');
const tipo = () => form.querySelector('input[name=tipo]:checked').value;
const temps = () => $$('input[name=tempero]:checked', form).map(i => i.value);
try {
  const s = JSON.parse(localStorage.getItem(draftKey) || 'null');
  if (s) {
    for (const k in q) q[k] = Math.max(0, Math.min(999, +(s.q && s.q[k]) || 0));
    $('#oName').value = s.n || ''; $('#oCity').value = s.c || ''; $('#oNote').value = s.o || ''; $('#oBiz').value = s.b || '';
    if (s.t === 'estab') form.querySelector('input[value=estab]').checked = true;
    $$('input[name=tempero]', form).forEach(i => { i.checked = (s.tp || []).includes(i.value); });
  }
} catch (e) { }
function message() {
  const estab = tipo() === 'estab';
  const items = Object.entries(q).filter(([, n]) => n > 0).map(([k, n]) => `• ${n}x Pimenta da Boa ${FLAVORS[k]} (60 ml)`);
  const tp = temps().map(t => `• Tempero da Boa ${t}`);
  const n = $('#oName').value.trim(), b = $('#oBiz').value.trim(), c = $('#oCity').value.trim(), o = $('#oNote').value.trim();
  const info = [n && `Nome: ${n}`, estab && b && `Estabelecimento: ${b}`, c && `Bairro/cidade: ${c}`, o && `Obs.: ${o}`].filter(Boolean);
  const head = estab ? 'Olá! Quero solicitar uma cotação da Pimenta da Boa para o meu estabelecimento 🌶️' : 'Olá! Quero fazer um pedido da Pimenta da Boa 🌶️';
  const body = [...items, ...(tp.length ? [...(items.length ? [''] : []), 'Temperos de interesse:', ...tp] : [])];
  return [head, ...(body.length ? ['', ...body] : []), ...(info.length ? ['', ...info] : [])].join('\n');
}
function renderOrder() {
  for (const k in q) $('#q-' + k).textContent = q[k];
  const estab = tipo() === 'estab';
  $('#oBizWrap').hidden = !estab;
  const total = q.tradicional + q.defumada, nt = temps().length;
  const parts = [total && `${total} ${total === 1 ? 'frasco' : 'frascos'} de 60 ml`, nt && `${nt} ${nt === 1 ? 'tempero' : 'temperos'}`].filter(Boolean);
  $('#oTotal').textContent = parts.length ? parts.join(' + ') + (estab ? ' na cotação' : ' no pedido') : (estab ? 'Cotação sem itens: conte na observação o que procura' : 'Nenhum item ainda');
  const ok = total > 0 || nt > 0 || estab;
  const send = $('#oSend');
  send.classList.toggle('disabled', !ok);
  send.setAttribute('aria-disabled', String(!ok));
  send.textContent = estab ? 'Pedir cotação no WhatsApp' : 'Enviar no WhatsApp';
  send.href = ok ? `https://wa.me/${PHONE}?text=${encodeURIComponent(message())}` : '#';
  try { localStorage.setItem(draftKey, JSON.stringify({ q, t: tipo(), tp: temps(), n: $('#oName').value, b: $('#oBiz').value, c: $('#oCity').value, o: $('#oNote').value })); } catch (e) { }
}
form.addEventListener('click', e => {
  const b = e.target.closest('.qty button'); if (!b) return;
  const k = b.closest('.order-item').dataset.k;
  q[k] = Math.max(0, Math.min(999, q[k] + +b.dataset.d)); renderOrder();
});
form.addEventListener('input', renderOrder);
form.addEventListener('change', renderOrder);
form.addEventListener('submit', e => e.preventDefault());
$('#oSend').addEventListener('click', e => { if ($('#oSend').classList.contains('disabled')) e.preventDefault(); });
$$('[data-add]').forEach(b => b.addEventListener('click', () => {
  const f = b.dataset.add;
  q[f]++; renderOrder();
  setFlavor(f, false);
  $('#oMsg').textContent = `+1 ${FLAVORS[f]} adicionada ao pedido.`;
  goTo($('#pedido'), 1.6);
}));
$('#oCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(message()); $('#oMsg').textContent = 'Mensagem copiada. Cole no WhatsApp (21) 98391-9300.'; }
  catch (e) { $('#oMsg').textContent = 'Não deu para copiar automaticamente. Use o botão do WhatsApp.'; }
});
renderOrder();

/* ---------- dúvidas ---------- */
const FAQ = [
  ['Tem conservantes?', 'Não. A Vermelha Tradicional e a Verde Defumada são preparadas artesanalmente, sem adição de conservantes. Os ingredientes são pimenta-malagueta, vinagre e sal.'],
  ['Qual a diferença entre a Tradicional e a Defumada?', 'A Vermelha Tradicional traz a ardência clássica, para servir à mesa com petiscos, feijão e caldos. A Verde Defumada acrescenta o toque defumado, que acompanha carnes na brasa, hambúrgueres e legumes grelhados.'],
  ['Como funciona a recompra do frasco?', 'Nossas garrafas de vidro são retornáveis: a Pimenta da Boa paga R$ 1,00 por frasco de vidro devolvido, e os frascos devolvidos são reutilizados. Não usamos mais frascos plásticos.'],
  ['Vocês atendem atacado e varejo?', 'Sim. Atendemos no atacado e no varejo. Para o seu estabelecimento, solicite uma cotação pelo WhatsApp (21) 98391-9300.'],
  ['Quais são os Temperos da Boa?', 'São quatro fórmulas para temperar, marinar ou finalizar: Carnes vermelhas, Carnes brancas, Frutos do mar e Sal de ervas defumado.'],
  ['Contém glúten?', 'Não contém glúten. A informação está no rótulo dos dois sabores de pimenta.'],
  ['Como devo conservar?', 'Conserve em local fresco e arejado e agite antes de usar. Datas de fabricação, validade e o lote vêm anotados em cada frasco.'],
  ['Como faço meu pedido?', 'Monte o pedido ou a cotação aqui no site e envie pelo WhatsApp (21) 98391-9300, ou fale com a gente no Instagram @pimentadaboaoficial. Para outros assuntos, o SAC atende no (21) 3743-2177.']
];
$('#acc').replaceChildren(...FAQ.map(([qq, a], i) => {
  const d = document.createElement('details'), s = document.createElement('summary'), p = document.createElement('p');
  s.textContent = qq; p.textContent = a; d.append(s, p);
  if (i === 0) d.open = true;
  if (!sda) d.classList.add('rv');
  return d;
}));
if (!sda) once($$('#acc details'), 'in', { rootMargin: '0px 0px -8% 0px' });
else $$('#acc details').forEach(d => d.classList.add('rv'));

/* as medidas mudam quando a fonte termina de carregar */
document.fonts?.ready.then(() => { if (hasG) ScrollTrigger.refresh(); });
}
