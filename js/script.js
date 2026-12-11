/* Comportamento geral do site: contatos, menu, galeria, animações.
   Os dados (WhatsApp, Cal.com, Instagram) vêm de js/config.js. */
(function () {
  'use strict';

  /* ---------- WhatsApp ---------- */
  var whatsappLink = 'https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent(CONFIG.whatsappMensagem);
  document.querySelectorAll('.js-wa-link').forEach(function (el) { el.setAttribute('href', whatsappLink); });
  var waFloat = document.getElementById('waFloat');
  if (waFloat) waFloat.setAttribute('href', whatsappLink);

  /* ---------- Plano B: agenda do Cal.com ----------
     showCalFallback() está em js/api.js. Aqui só ligamos os links e, se o agendamento
     próprio (Supabase) não estiver configurado, mostramos a agenda do Cal.com. */
  document.querySelectorAll('.js-cal-cta').forEach(function (el) { el.setAttribute('href', CONFIG.calLink); });
  if (window.showCalFallback && !(window.API && API.enabled())) window.showCalFallback();

  /* ---------- Menu no celular ---------- */
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.querySelector('.nav');
  function setMenu(open) {
    if (!toggle || !nav) return;
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    toggle.textContent = open ? '✕' : '☰';
  }
  if (toggle && nav) {
    toggle.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    nav.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); toggle.focus(); }
    });
    window.addEventListener('resize', function () { if (window.innerWidth > 700) setMenu(false); });
  }

  /* ---------- Filtro da galeria ---------- */
  var filters = document.querySelectorAll('.filter');
  var items = document.querySelectorAll('.gallery-item');
  filters.forEach(function (btn) {
    btn.addEventListener('click', function () {
      filters.forEach(function (b) { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
      btn.classList.add('active'); btn.setAttribute('aria-pressed', 'true');
      var f = btn.dataset.filter;
      items.forEach(function (item) { item.classList.toggle('hidden', !(f === 'todos' || item.dataset.category === f)); });
    });
  });

  /* ---------- Ano no rodapé ---------- */
  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- Animações suaves ao rolar (respeitam "reduzir movimento") ---------- */
  var targets = document.querySelectorAll('.section-heading, .service-card, .cert-item, .review-card, .gallery-item, .about-card, .contact-card');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !reduce) {
    targets.forEach(function (el, i) { el.classList.add('reveal'); el.style.transitionDelay = (i % 4) * 0.08 + 's'; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); } });
    }, { threshold: 0.15 });
    targets.forEach(function (el) { io.observe(el); });
  }
})();
