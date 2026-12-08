(function(){
    // ===== WhatsApp: troque o número abaixo pelo real (DDI+DDD+número, só dígitos) =====
    var whatsappNumber = CONFIG.whatsapp;
    var whatsappMessage = CONFIG.whatsappMensagem;
    var whatsappLink = 'https://wa.me/' + whatsappNumber + '?text=' + encodeURIComponent(whatsappMessage);

    document.querySelectorAll('.js-wa-link').forEach(function(el){ el.setAttribute('href', whatsappLink); });
    var waFloat = document.getElementById('waFloat');
    if (waFloat) waFloat.setAttribute('href', whatsappLink);

    // ===== Agendamento online: troque pelo link real do Event Type no Cal.com =====
    // Exemplo de formato: https://cal.com/seu-usuario/atendimento
    var calLink = CONFIG.calLink;
    var calFrame = document.getElementById('calFrame');
    if (calFrame) calFrame.setAttribute('src', calLink + '?embed=true&theme=light&layout=month_view');
    document.querySelectorAll('.js-cal-cta').forEach(function(el){
      el.setAttribute('href', calLink);
    });

    // Menu mobile
    var menuToggle = document.querySelector('.menu-toggle');
    var nav = document.querySelector('.nav');
    if (menuToggle && nav) {
      menuToggle.addEventListener('click', function(){
        var isOpen = nav.classList.toggle('open');
        menuToggle.setAttribute('aria-expanded', isOpen);
      });
      nav.querySelectorAll('a').forEach(function(link){
        link.addEventListener('click', function(){ nav.classList.remove('open'); });
      });
    }

    // Filtro da galeria
    var filters = document.querySelectorAll('.filter');
    var items = document.querySelectorAll('.gallery-item');
    filters.forEach(function(btn){
      btn.addEventListener('click', function(){
        filters.forEach(function(b){ b.classList.remove('active'); });
        btn.classList.add('active');
        var filter = btn.dataset.filter;
        items.forEach(function(item){
          if (filter === 'todos' || item.dataset.category === filter) {
            item.classList.remove('hidden');
          } else {
            item.classList.add('hidden');
          }
        });
      });
    });

    // Ano no rodapé
    var yearEl = document.getElementById('year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    // Animações suaves ao rolar a página
    var revealTargets = document.querySelectorAll('.section-heading, .service-card, .cert-item, .review-card, .gallery-item, .about-card, .contact-card');
    if ('IntersectionObserver' in window) {
      revealTargets.forEach(function(el, i){
        el.classList.add('reveal');
        el.style.transitionDelay = (i % 4) * 0.08 + 's';
      });
      var revealObserver = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.15 });
      revealTargets.forEach(function(el){ revealObserver.observe(el); });
    }
  })();
