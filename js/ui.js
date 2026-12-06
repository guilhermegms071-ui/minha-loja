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
setTimeout(finish, 7000);

/* ---------- smooth scroll ---------- */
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
window.DB = { lenis, flavor: 'tradicional' };

$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href');
  if (id.length < 2) return;
  const t = $(id); if (!t) return;
  e.preventDefault();
  closeMenu();
  if (lenis) lenis.scrollTo(t, { offset: -70, duration: 1.4 });
  else t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
}));

/* ---------- nav ---------- */
const nav = $('#nav'), burger = $('#burger'), mnav = $('#mnav');
const onScroll = () => nav.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true }); onScroll();
function closeMenu() { mnav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); }
burger.addEventListener('click', () => {
  const o = !mnav.classList.contains('open');
  mnav.classList.toggle('open', o); burger.setAttribute('aria-expanded', String(o));
});
const links = $$('.nav-links a');
const secObs = new IntersectionObserver(es => es.forEach(en => {
  if (en.isIntersecting) links.forEach(l => l.classList.toggle('active', l.getAttribute('href') === '#' + en.target.id));
}), { rootMargin: '-45% 0px -50% 0px' });
$$('section[id]').forEach(s => secObs.observe(s));

/* ---------- cursor + magnetic ---------- */
const cur = $('#cursor');
if (matchMedia('(hover:hover)').matches) {
  let cx = 0, cy = 0, tx = 0, ty = 0;
  addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; cur.classList.add('on'); });
  const loop = () => { cx += (tx - cx) * .2; cy += (ty - cy) * .2; cur.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); };
  loop();
  document.addEventListener('pointerover', e => cur.classList.toggle('hover', !!e.target.closest('a,button,input,textarea,.stage,.dish')));
  if (!reduced) $$('.magnetic').forEach(b => {
    b.addEventListener('pointermove', e => {
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .25}px,${(e.clientY - r.top - r.height / 2) * .35}px)`;
    });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });
}

/* ---------- tilt cards ---------- */
if (!reduced) $$('.tilt').forEach(c => {
  c.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    c.style.transform = `perspective(800px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`;
  });
  c.addEventListener('pointerleave', () => { c.style.transform = ''; });
});

/* ---------- intro + reveals ---------- */
function intro() {
  if (!hasG || reduced) { $$('.reveal').forEach(r => { r.style.opacity = 1; r.style.transform = 'none'; }); return; }
  gsap.from('.hero-title .line>span', { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: .12 });
  gsap.to('.hero .reveal', { opacity: 1, y: 0, duration: 1, ease: 'power3.out', stagger: .1, delay: .35 });
  $$('.band .h2, .band .lead, .band .eyebrow, .ing, .flavor-card, .heat-out, .pairing, .steps li, .ntable, .order, .acc details, .route, .thermo').forEach(el => {
    gsap.from(el, { opacity: 0, y: 40, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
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
    name: 'Tradicional', ean: '0 602883 881600',
    desc: 'O vermelho vivo da malagueta, ardido limpo e direto, com o toque ácido do vinagre. É a pimenta de todo dia: no feijão, na pizza, no ovo, no pastel.',
    chips: ['Ardido marcante', 'Sabor fresco', 'Pimenta-malagueta', 'Sem conservantes']
  },
  defumada: {
    name: 'Defumada', ean: '0 602883 881709',
    desc: 'A mesma malagueta com alma de brasa. Notas defumadas que dão profundidade a carnes, caldos e hambúrguer, sem perder o ardido da casa.',
    chips: ['Notas defumadas', 'Ardido marcante', 'Pimenta-malagueta', 'Sem conservantes']
  }
};
function setFlavor(f, fromUser) {
  if (!FLAVORS[f]) return;
  const d = FLAVORS[f];
  window.DB.flavor = f;
  document.body.dataset.flavor = f;
  $$('.toggle button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.flavor === f)));
  $('#flName').textContent = d.name; $('#flDesc').textContent = d.desc; $('#flEan').textContent = d.ean;
  $('#flChips').innerHTML = d.chips.map(c => `<li>${c}</li>`).join('');
  window.dispatchEvent(new CustomEvent('flavor', { detail: f }));
  if (fromUser && hasG && !reduced) gsap.fromTo('#flavorCard', { opacity: .3, y: 14 }, { opacity: 1, y: 0, duration: .6, ease: 'power3.out' });
}
$$('.toggle button').forEach(b => b.addEventListener('click', () => setFlavor(b.dataset.flavor, true)));
$('.toggle').addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const next = window.DB.flavor === 'tradicional' ? 'defumada' : 'tradicional';
    setFlavor(next, true); $(`#tab-${next}`).focus();
  }
});
setFlavor('tradicional');

/* drag para girar (a cena lê window.DB.drag) */
const stage = $('#stage');
window.DB.drag = 0;
let dragging = false, lastX = 0;
stage.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', e => { if (!dragging) return; window.DB.drag += (e.clientX - lastX) * .012; lastX = e.clientX; });
['pointerup', 'pointercancel'].forEach(t => stage.addEventListener(t, () => { dragging = false; }));

/* ---------- ardência ---------- */
const LEVELS = [
  ['Só o cheirinho', 'Pingue no canto do prato e vá provando.'],
  ['Iniciante', 'Misture no molho ou na maionese para suavizar.'],
  ['Curioso', 'Bom ponto para ovos e pastel.'],
  ['Gosto de sentir', 'Ardido presente, sabor da pimenta em primeiro plano.'],
  ['Encaro bem', 'Feijão e caldo agradecem.'],
  ['Calor bom', 'Agora sim, a malagueta mostra a que veio.'],
  ['Sem medo', 'Deixe um copo de leite por perto, por precaução.'],
  ['Destemido', 'Churrasco, feijoada e pizza no talo.'],
  ['Lenda local', 'Você é a pessoa que todo mundo chama para provar primeiro.'],
  ['Da Boa de verdade', 'Respeito. Use com sabedoria e chame os amigos.']
];
const heat = $('#heat'), drops = $('#drops');
drops.innerHTML = '<i></i>'.repeat(10);
const dropEls = $$('i', drops);
function setHeat() {
  const v = +heat.value, [name, tip] = LEVELS[v - 1];
  $('#heatName').textContent = name; $('#heatTip').textContent = tip;
  const g = v * 1 + (v > 6 ? v - 6 : 0);
  $('#dropsN').textContent = `${g} ${g === 1 ? 'gota' : 'gotas'}`;
  dropEls.forEach((d, i) => d.classList.toggle('on', i < Math.min(10, g)));
  $('#thermoFill').style.height = (8 + v * 9) + '%';
  window.DB.heat = v / 10;
}
heat.addEventListener('input', setHeat); setHeat();
$('#shake').addEventListener('click', () => window.dispatchEvent(new Event('shake')));

/* ---------- harmonizador ---------- */
const DISHES = [
  ['Churrasco', 'defumada', 'Brasa com brasa', 'A Defumada reforça o sabor do carvão. Pingue na picanha fatiada ou misture no vinagrete.'],
  ['Feijoada', 'tradicional', 'O clássico do sábado', 'A Tradicional corta a gordura e acorda o caldo. Algumas gotas direto no prato.'],
  ['Pizza', 'tradicional', 'Na borda, na fatia', 'Ardido limpo que não briga com o queijo. Experimente no fio de azeite.'],
  ['Hambúrguer', 'defumada', 'Maionese da casa', 'Misture a Defumada na maionese e passe no pão: vira molho de hamburgueria.'],
  ['Ovos', 'tradicional', 'Café da manhã acordado', 'Mexidos, fritos ou omelete: a Tradicional dá vida em duas gotas.'],
  ['Pastel e salgados', 'tradicional', 'Mordeu, pingou', 'Pastel de feira, coxinha, bolinho: a Tradicional é a companhia certa.'],
  ['Caldos e sopas', 'defumada', 'Profundidade na colher', 'A Defumada dá um fundo de fogão a lenha a caldos de feijão e sopas.'],
  ['Frutos do mar', 'tradicional', 'Acidez que combina', 'O vinagre da Tradicional casa com camarão, peixe frito e moqueca.'],
  ['Frango', 'defumada', 'Marinada esperta', 'Use a Defumada na marinada de coxas e asinhas antes de assar.'],
  ['Petiscos de bar', 'tradicional', 'Mesa de boteco', 'Batata frita, torresmo e amendoim pedem a Tradicional por perto.']
];
const dishesEl = $('#dishes');
dishesEl.innerHTML = DISHES.map((d, i) => `<button class="dish" role="option" aria-selected="${i === 0}" data-i="${i}">${d[0]}</button>`).join('');
function pick(i) {
  const [, f, t, p] = DISHES[i];
  $$('.dish', dishesEl).forEach(b => b.setAttribute('aria-selected', String(+b.dataset.i === i)));
  $('#pairTag').textContent = 'Use a ' + FLAVORS[f].name;
  $('#pairTitle').textContent = t; $('#pairText').textContent = p;
  $('#pairing').style.setProperty('--acc', f === 'defumada' ? 'var(--green)' : 'var(--red)');
  if (hasG && !reduced) gsap.fromTo('#pairing', { y: 12, opacity: .4 }, { y: 0, opacity: 1, duration: .5, ease: 'power3.out' });
}
dishesEl.addEventListener('click', e => { const b = e.target.closest('.dish'); if (b) pick(+b.dataset.i); });
pick(0);

/* ---------- pedido ---------- */
const PHONE = '5521983919300';
const q = { tradicional: 0, defumada: 0 };
let draftKey = 'pdb-pedido';
try { const s = JSON.parse(localStorage.getItem(draftKey) || 'null'); if (s) { Object.assign(q, s.q || {}); $('#oName').value = s.n || ''; $('#oCity').value = s.c || ''; $('#oNote').value = s.o || ''; } } catch (e) { }
function message() {
  const items = Object.entries(q).filter(([, n]) => n > 0).map(([k, n]) => `• ${n}x Pimenta Da Boa ${FLAVORS[k].name} (60 ml)`);
  const n = $('#oName').value.trim(), c = $('#oCity').value.trim(), o = $('#oNote').value.trim();
  const info = [n && `Nome: ${n}`, c && `Bairro/cidade: ${c}`, o && `Obs.: ${o}`].filter(Boolean);
  return ['Olá! Quero fazer um pedido da Pimenta Da Boa 🌶️', '', ...items, ...(info.length ? ['', ...info] : [])].join('\n');
}
function renderOrder() {
  for (const k in q) $('#q-' + k).textContent = q[k];
  const total = q.tradicional + q.defumada;
  $('#oTotal').textContent = total ? `${total} ${total === 1 ? 'frasco' : 'frascos'} de 60 ml no pedido` : 'Nenhum frasco ainda';
  const send = $('#oSend');
  send.classList.toggle('disabled', !total);
  send.setAttribute('aria-disabled', String(!total));
  send.href = total ? `https://wa.me/${PHONE}?text=${encodeURIComponent(message())}` : '#';
  try { localStorage.setItem(draftKey, JSON.stringify({ q, n: $('#oName').value, c: $('#oCity').value, o: $('#oNote').value })); } catch (e) { }
}
$('#order').addEventListener('click', e => {
  const b = e.target.closest('.qty button'); if (!b) return;
  const k = b.closest('.order-item').dataset.k;
  q[k] = Math.max(0, Math.min(99, q[k] + +b.dataset.d)); renderOrder();
});
$('#order').addEventListener('input', renderOrder);
$('#order').addEventListener('submit', e => e.preventDefault());
$('#flAdd').addEventListener('click', () => {
  q[window.DB.flavor]++; renderOrder();
  const t = $('#pedido');
  $('#oMsg').textContent = `+1 ${FLAVORS[window.DB.flavor].name} adicionada ao pedido.`;
  if (lenis) lenis.scrollTo(t, { offset: -70, duration: 1.6 }); else t.scrollIntoView({ behavior: 'smooth' });
});
$('#oCopy').addEventListener('click', async () => {
  if (!(q.tradicional + q.defumada)) { $('#oMsg').textContent = 'Escolha pelo menos um frasco antes de copiar.'; return; }
  try { await navigator.clipboard.writeText(message()); $('#oMsg').textContent = 'Mensagem copiada. Cole no WhatsApp (21) 98391-9300.'; }
  catch (e) { $('#oMsg').textContent = 'Não deu para copiar automaticamente. Use o botão Enviar no WhatsApp.'; }
});
renderOrder();

/* ---------- faq ---------- */
const FAQ = [
  ['Tem conservantes?', 'Não. A Pimenta Da Boa é produzida sem conservantes químicos e sem agentes artificiais. Os ingredientes são só pimenta-malagueta, vinagre e sal.'],
  ['Contém glúten?', 'Não contém glúten. A informação está no rótulo dos dois sabores.'],
  ['Qual a diferença entre Tradicional e Defumada?', 'As duas partem da mesma malagueta. A Tradicional tem sabor fresco e ardido direto; a Defumada traz notas de defumado, ótima para carnes, hambúrguer e caldos.'],
  ['Como devo conservar?', 'Conserve em local fresco e arejado e agite antes de usar. Datas de fabricação, validade e o lote vêm anotados em cada frasco.'],
  ['Qual o tamanho do frasco?', 'Cada frasco tem 60 ml. Uma porção de 10 g equivale a uma colher de sopa.'],
  ['Como faço meu pedido?', 'Monte o pedido aqui no site e envie pelo WhatsApp (21) 98391-9300. Valores, frete e entrega são combinados na conversa. Para outros assuntos, o SAC atende no (21) 3743-2177.'],
  ['Vocês atendem revenda e restaurantes?', 'Chame no WhatsApp contando sua ideia (quantidade, cidade, tipo de negócio) e a equipe responde com as condições.']
];
$('#acc').innerHTML = FAQ.map(([qq, a], i) => `<details${i === 0 ? ' open' : ''}><summary>${qq}</summary><p>${a}</p></details>`).join('');
}
