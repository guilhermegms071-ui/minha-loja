{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasG = typeof window.gsap !== 'undefined';
if (reduced) document.documentElement.classList.add('reduced');
if (!hasG) document.documentElement.classList.add('no-js');
$('#year').textContent = new Date().getFullYear();

/* ---------- loader ---------- */
const bar = $('#loaderBar'), loader = $('#loader');
let loaded = false;
window.addEventListener('scene-progress', e => { bar.style.width = Math.round(e.detail * 100) + '%'; });
const finish = () => {
  if (loaded) return; loaded = true;
  bar.style.width = '100%';
  setTimeout(() => { loader.classList.add('done'); intro(); }, 250);
};
window.addEventListener('scene-ready', finish);
window.addEventListener('scene-failed', finish);
// sem WebGL: mostra a foto da garrafa (inteira) direto na página
window.addEventListener('scene-failed', () => {
  if ($('.fallback-bottle')) return;
  document.documentElement.classList.add('no-webgl');
  const mk = (cls, f) => Object.assign(new Image(904, 1280), { src: `assets/garrafa-${f}.webp`, alt: '', className: cls });
  $('#stage').prepend(mk('fallback-bottle in-stage', window.DB?.flavor || 'tradicional'));
  // no topo, as duas garrafas lado a lado (a imagem inteira, sem corte)
  const duo = document.createElement('div'); duo.className = 'fallback-duo';
  duo.append(mk('', 'tradicional'), mk('', 'defumada'));
  $('.hero').append(duo);
});
window.addEventListener('flavor', e => $$('.fallback-bottle').forEach(i => { i.src = `assets/garrafa-${e.detail}.webp`; }));
setTimeout(finish, 7000);

/* ---------- rolagem suave ---------- */
let lenis = null;
if (!reduced && window.Lenis) {
  lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
  if (hasG && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
} else if (hasG && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
window.DB = Object.assign(window.DB || {}, { lenis, flavor: 'tradicional', heat: .4 });

const goTo = (t, dur = 1.4) => {
  if (lenis) lenis.scrollTo(t, { offset: t.id === 'inicio' ? 0 : -70, duration: dur });
  else t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
};
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href');
  if (id.length < 2) return;
  const t = $(id); if (!t) return;
  e.preventDefault();
  closeMenu();
  goTo(t);
}));

/* ---------- nav ---------- */
const nav = $('#nav'), burger = $('#burger'), mnav = $('#mnav');
const onScroll = () => nav.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true }); onScroll();
function closeMenu() {
  if (!mnav.classList.contains('open')) return;
  mnav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); burger.setAttribute('aria-label', 'Abrir menu');
  lenis?.start();
}
burger.addEventListener('click', () => {
  const o = !mnav.classList.contains('open');
  mnav.classList.toggle('open', o); burger.setAttribute('aria-expanded', String(o));
  burger.setAttribute('aria-label', o ? 'Fechar menu' : 'Abrir menu');
  if (o) lenis?.stop(); else lenis?.start();
});
addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
const links = $$('.nav-links a');
const navMap = { alquimia: 'proposta', harmonize: 'derrame', origem: 'sustentabilidade', nutricional: 'sustentabilidade', faq: 'contato' };
const secObs = new IntersectionObserver(es => es.forEach(en => {
  if (!en.isIntersecting) return;
  const id = navMap[en.target.id] || en.target.id;
  links.forEach(l => l.classList.toggle('active', l.getAttribute('href') === '#' + id));
}), { rootMargin: '-45% 0px -50% 0px' });
$$('section[id]').forEach(s => secObs.observe(s));

/* ---------- cursor + botões magnéticos ---------- */
const cur = $('#cursor');
if (matchMedia('(hover:hover)').matches) {
  let cx = 0, cy = 0, tx = 0, ty = 0;
  addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; cur.classList.add('on'); });
  const loop = () => { cx += (tx - cx) * .2; cy += (ty - cy) * .2; cur.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); };
  loop();
  document.addEventListener('pointerover', e => cur.classList.toggle('hover', !!e.target.closest('a,button,input,textarea,label,.pour-stage,.dish,.stage')));
  if (!reduced) $$('.magnetic').forEach(b => {
    b.addEventListener('pointermove', e => {
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px,${(e.clientY - r.top - r.height / 2) * .3}px)`;
    });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });
}

/* ---------- cartões com inclinação ---------- */
if (!reduced) $$('.tilt').forEach(c => {
  c.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    c.style.transform = `perspective(800px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`;
  });
  c.addEventListener('pointerleave', () => { c.style.transform = ''; });
});

/* ---------- entrada + revelações ---------- */
function intro() {
  if (!hasG || reduced) { $$('.reveal').forEach(r => { r.style.opacity = 1; r.style.transform = 'none'; }); return; }
  gsap.from('.hero-title .line>span', { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: .1 });
  gsap.to('.hero .reveal', { opacity: 1, y: 0, duration: 1, ease: 'power3.out', stagger: .08, delay: .3 });
  $$('.band .h2, .band .lead, .band .eyebrow, .prod-years, .flavor-card, .sem, .ing, .fact, .pour-count, .pour-stage, .pairing, .temp-list li, .temp-photo, .temp-logo, .sus-items, .recompra, .cycle, .steps li, .route, .ntable, .seals, .channel, .order, .acc details').forEach(el => {
    gsap.from(el, { opacity: 0, y: 40, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' } });
  });
  gsap.from('.foot-big', { yPercent: 40, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.footer', start: 'top 85%' } });
}

/* manifesto: palavra por palavra conforme a rolagem */
const mt = $('#manifestoText');
mt.innerHTML = mt.textContent.split(' ').map(w => `<span class="w">${w}</span>`).join(' ');
const words = $$('.w', mt);
if (reduced) words.forEach(w => w.style.opacity = 1);
else {
  const paint = () => {
    const r = mt.getBoundingClientRect(), vh = innerHeight;
    const p = Math.min(1, Math.max(0, (vh * .85 - r.top) / (r.height + vh * .35)));
    const n = Math.round(p * words.length);
    words.forEach((w, i) => { w.style.opacity = i < n ? 1 : .14; });
  };
  addEventListener('scroll', paint, { passive: true }); paint();
}
const nt = $('.nao-tem');
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { nt.classList.add('in'); o.disconnect(); } }, { threshold: .6 }).observe(nt);

/* ---------- sabores ---------- */
const FLAVORS = {
  tradicional: {
    num: '01', name: 'Vermelha Tradicional', short: 'Tradicional', ean: '0 602883 881600',
    logo: 'assets/logo-tradicional.webp', w: 1192, h: 1149,
    desc: 'Uma ardência clássica para servir à mesa.',
    goes: 'Petiscos, feijão e caldos.'
  },
  defumada: {
    num: '02', name: 'Verde Defumada', short: 'Defumada', ean: '0 602883 881709',
    logo: 'assets/logo-defumada.webp', w: 1247, h: 1192,
    desc: 'A nota defumada que acompanha o sabor da brasa.',
    goes: 'Carnes na brasa, hambúrgueres e legumes grelhados.'
  }
};
window.DB.FLAVORS = FLAVORS;
function setFlavor(f, fromUser) {
  if (!FLAVORS[f]) return;
  const d = FLAVORS[f], changed = window.DB.flavor !== f;
  window.DB.flavor = f;
  document.body.dataset.flavor = f;
  $$('.toggle [role=tab]').forEach(b => { const on = b.dataset.flavor === f; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  $$('.mini-toggle button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.flavor === f)));
  const logo = $('#flLogo');
  logo.src = d.logo; logo.width = d.w; logo.height = d.h; logo.alt = `Logo Pimenta da Boa ${d.short}`;
  $('#flNum').textContent = d.num; $('#flName').textContent = d.name; $('#flDesc').textContent = d.desc;
  $('#flGoes').textContent = d.goes; $('#flEan').textContent = d.ean;
  if (changed || !fromUser) window.dispatchEvent(new CustomEvent('flavor', { detail: f }));
  if (fromUser && changed && hasG && !reduced) gsap.fromTo('#flavorCard', { opacity: .3, y: 14 }, { opacity: 1, y: 0, duration: .6, ease: 'power3.out' });
}
window.DB.setFlavor = setFlavor;
$$('.toggle [role=tab], .mini-toggle button').forEach(b => b.addEventListener('click', () => setFlavor(b.dataset.flavor, true)));
$('.toggle').addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    const next = e.key === 'Home' ? 'tradicional' : e.key === 'End' ? 'defumada' : (window.DB.flavor === 'tradicional' ? 'defumada' : 'tradicional');
    setFlavor(next, true); $(`#tab-${next}`).focus();
  }
});
setFlavor('tradicional');

/* palco: arraste para girar a garrafa 360° (a cena lê window.DB.spinDrag / spinThrow / spinHold) */
const stage = $('#stage');
const canHover = matchMedia('(hover:hover)').matches;
$('#stageHint').textContent = canHover ? 'Arraste para girar a garrafa 360°' : 'Arraste o dedo para girar a garrafa 360°';
let drag = null;
stage.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  drag = { id: e.pointerId, x: e.clientX, t: performance.now(), v: 0 };
  try { stage.setPointerCapture(e.pointerId); } catch (err) { }
});
stage.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const now = performance.now(), ms = Math.max(8, now - drag.t);
  const rad = (e.clientX - drag.x) / Math.max(200, stage.clientWidth) * Math.PI * 2.4;
  window.DB.spinDrag = (window.DB.spinDrag || 0) + rad;
  window.DB.spinHold = true;
  drag.v = drag.v * .5 + rad / ms * 1000 * .5;
  drag.x = e.clientX; drag.t = now;
  stage.classList.add('dragging');
});
const endDrag = e => {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const still = performance.now() - drag.t > 90;          // parou antes de soltar: não arremessa
  window.DB.spinThrow = still ? 0 : Math.max(-12, Math.min(12, drag.v));
  window.DB.spinHold = false;
  drag = null; stage.classList.remove('dragging');
};
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => stage.addEventListener(n, endDrag));

/* ---------- harmonizador (o que vai bem com cada sabor) ---------- */
const DISHES = [
  ['Feijão', 'tradicional', 'O clássico de todo dia', 'Algumas gotas da Vermelha Tradicional direto no prato acordam o caldo do feijão.'],
  ['Petiscos', 'tradicional', 'Mesa de bar', 'Pastel, bolinho, porção: a ardência clássica da Tradicional é a companhia certa dos petiscos.'],
  ['Caldos', 'tradicional', 'Na colher', 'Uma pitada no preparo e algumas gotas na finalização: o caldo ganha aroma e personalidade.'],
  ['Pescados', 'tradicional', 'Toque picante no peixe', 'Em pequenas quantidades, a malagueta dá um toque picante a peixes e frutos do mar.'],
  ['Carnes na brasa', 'defumada', 'Brasa com brasa', 'A nota defumada da Verde Defumada acompanha o sabor da brasa. Pingue na carne fatiada.'],
  ['Hambúrgueres', 'defumada', 'Direto da chapa', 'Algumas gotas da Defumada no hambúrguer, ou misturadas na maionese, dão aquele toque de brasa.'],
  ['Legumes grelhados', 'defumada', 'Da grelha para a mesa', 'Finalize legumes grelhados com a Verde Defumada: o toque defumado faz a diferença.']
];
const dishesEl = $('#dishes');
dishesEl.innerHTML = DISHES.map((d, i) => `<button type="button" class="dish" role="option" aria-selected="${i === 0}" data-i="${i}" style="--pair:${d[1] === 'defumada' ? 'var(--green)' : 'var(--red)'}">${d[0]}</button>`).join('');
function pick(i) {
  const [, f, t, p] = DISHES[i];
  $$('.dish', dishesEl).forEach(b => b.setAttribute('aria-selected', String(+b.dataset.i === i)));
  $('#pairTag').textContent = 'Use a ' + FLAVORS[f].name;
  $('#pairTitle').textContent = t; $('#pairText').textContent = p;
  $('#pairing').style.setProperty('--acc2', f === 'defumada' ? 'var(--green)' : 'var(--red)');
  if (hasG && !reduced) gsap.fromTo('#pairing', { y: 12, opacity: .4 }, { y: 0, opacity: 1, duration: .5, ease: 'power3.out' });
}
dishesEl.addEventListener('click', e => { const b = e.target.closest('.dish'); if (b) pick(+b.dataset.i); });
dishesEl.addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  const cur = +($('.dish[aria-selected=true]', dishesEl)?.dataset.i || 0);
  const n = (cur + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + DISHES.length) % DISHES.length;
  pick(n); $(`.dish[data-i="${n}"]`, dishesEl).focus();
});
pick(0);

/* ---------- temperos: destaca a embalagem na foto (sem recortar a imagem) ---------- */
const tPhoto = $('#tempPhoto'), spots = $$('.spot', tPhoto);
let tSel = -1;
function spot(i, btn) {
  tSel = i;
  tPhoto.classList.toggle('focus', i >= 0);
  spots.forEach((s, k) => s.classList.toggle('on', k === i));
  $$('#tempList button').forEach(b => b.setAttribute('aria-pressed', String(b === btn && i >= 0)));
}
$$('#tempList button').forEach(b => {
  const i = +b.dataset.spot;
  b.addEventListener('click', () => spot(tSel === i ? -1 : i, b));
  if (canHover) { b.addEventListener('pointerenter', () => spot(i, b)); b.addEventListener('pointerleave', () => spot(-1, null)); }
});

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
    Object.assign(q, s.q || {});
    $('#oName').value = s.n || ''; $('#oCity').value = s.c || ''; $('#oNote').value = s.o || ''; $('#oBiz').value = s.b || '';
    if (s.t === 'estab') form.querySelector('input[value=estab]').checked = true;
    $$('input[name=tempero]', form).forEach(i => { i.checked = (s.tp || []).includes(i.value); });
  }
} catch (e) { }
function message() {
  const estab = tipo() === 'estab';
  const items = Object.entries(q).filter(([, n]) => n > 0).map(([k, n]) => `• ${n}x Pimenta da Boa ${FLAVORS[k].name} (60 ml)`);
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
$('#flAdd').addEventListener('click', () => {
  q[window.DB.flavor]++; renderOrder();
  $('#oMsg').textContent = `+1 ${FLAVORS[window.DB.flavor].name} adicionada ao pedido.`;
  goTo($('#contato'), 1.6);
});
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
$('#acc').innerHTML = FAQ.map(([qq, a], i) => `<details${i === 0 ? ' open' : ''}><summary>${qq}</summary><p>${a}</p></details>`).join('');
}
