/* Agendamento online — fluxo: serviço → data/horário → dados → confirmação.
   Toda a validação e a proteção contra horário duplicado acontecem no banco (schema.sql). */
(function () {
  var root = document.getElementById('booking-app');
  if (!root || !window.API || !API.enabled()) return;   // sem Supabase configurado: mantém o plano B (Cal.com)

  var TZ = 'America/Sao_Paulo';
  var STEPS = ['Serviço', 'Data e horário', 'Seus dados', 'Confirmado'];
  var S = { step: 1, services: null, category: 'cilios', svc: null, date: null, slot: null,
            viewY: 0, viewM: 0, avail: null, slots: null, loading: false, error: '', result: null };

  /* ---------- utilidades ---------- */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') el.className = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) el.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    [].concat(kids == null ? [] : kids).forEach(function (c) {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(c) : c);
    });
    return el;
  }
  function money(c) { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100); }
  function dur(m) { var H = Math.floor(m / 60), M = m % 60; return H ? (M ? H + 'h' + String(M).padStart(2, '0') : H + 'h') : M + ' min'; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function todayStr() { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); }
  function fmtTime(iso) { return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)); }
  function fmtLong(iso) { return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso)); }
  function dateOf(y, m, d) { return y + '-' + pad(m + 1) + '-' + pad(d); }
  function monthLabel(y, m) {
    var t = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m, 1)));
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function msg(e) {
    if (e && e.status === 0) return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
    return 'Não foi possível concluir agora. Tente novamente em instantes ou fale com o studio pelo WhatsApp.';
  }

  /* ---------- dados ---------- */
  function loadServices() {
    return API.call('/rest/v1/services?select=id,category,group_name,name,duration_minutes,price_cents,sort_order&active=eq.true&order=sort_order.asc')
      .then(function (r) { S.services = r; });
  }
  function loadMonth() {
    var today = todayStr(), first = dateOf(S.viewY, S.viewM, 1);
    var last = dateOf(S.viewY, S.viewM, new Date(Date.UTC(S.viewY, S.viewM + 1, 0)).getUTCDate());
    S.avail = null; S.loading = true; render();
    return API.rpc('get_available_days', { p_service_id: S.svc.id, p_from: first < today ? today : first, p_to: last })
      .then(function (r) { S.avail = {}; r.forEach(function (x) { S.avail[x.day] = true; }); })
      .catch(function (e) { S.error = msg(e); S.avail = {}; })
      .then(function () { S.loading = false; render(); });
  }
  function loadSlots() {
    S.slots = null; render();
    return API.rpc('get_available_slots', { p_service_id: S.svc.id, p_date: S.date })
      .then(function (r) { S.slots = r.map(function (x) { return x.slot_start; }); announce(S.slots.length ? S.slots.length + ' horários disponíveis.' : 'Nenhum horário disponível neste dia.'); })
      .catch(function (e) { S.error = msg(e); S.slots = []; })
      .then(render);
  }

  /* ---------- navegação ---------- */
  function announce(t) { var s = document.getElementById('ba-status'); if (s) s.textContent = t; }
  function go(step) {
    S.step = step; S.error = ''; render();
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var hd = root.querySelector('h3'); if (hd) { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); }
  }
  function chooseService(sv) {
    S.svc = sv; S.date = null; S.slot = null; S.slots = null;
    var t = todayStr().split('-'); S.viewY = +t[0]; S.viewM = +t[1] - 1;
    go(2); loadMonth();
  }
  function chooseDate(d) { S.date = d; S.slot = null; S.error = ''; loadSlots(); }
  function chooseSlot(iso) { S.slot = iso; go(3); }

  /* ---------- telas ---------- */
  function stepper() {
    return h('ol', { class: 'ba-steps' }, STEPS.map(function (t, i) {
      var n = i + 1;
      return h('li', { class: n === S.step ? 'is-current' : n < S.step ? 'is-done' : '' }, [h('span', {}, n < S.step ? '✓' : String(n)), ' ', t]);
    }));
  }
  function errorBox() { return S.error ? h('p', { class: 'ba-error', role: 'alert' }, S.error) : null; }

  function viewServices() {
    var cats = [['cilios', 'Cílios'], ['sobrancelhas', 'Sobrancelhas']];
    var tabs = h('div', { class: 'ba-tabs', role: 'tablist' }, cats.map(function (c) {
      return h('button', { type: 'button', role: 'tab', 'aria-selected': String(S.category === c[0]), class: S.category === c[0] ? 'is-on' : '',
        onclick: function () { S.category = c[0]; render(); } }, c[1]);
    }));
    var groups = {}, order = [];
    S.services.filter(function (s) { return s.category === S.category; }).forEach(function (s) {
      if (!groups[s.group_name]) { groups[s.group_name] = []; order.push(s.group_name); }
      groups[s.group_name].push(s);
    });
    var list = order.map(function (g, i) {
      var d = h('details', { class: 'ba-group', open: i === 0 || order.length === 1 }, [h('summary', {}, g)]);
      d.appendChild(h('div', { class: 'ba-options' }, groups[g].map(function (s) {
        return h('button', { type: 'button', class: 'ba-option', onclick: function () { chooseService(s); } }, [
          h('strong', {}, s.name), h('span', { class: 'ba-meta' }, money(s.price_cents) + ' · ' + dur(s.duration_minutes))
        ]);
      })));
      return d;
    });
    return [h('h3', {}, 'Escolha o serviço'), tabs].concat(list);
  }

  function viewDate() {
    var wrap = [];
    wrap.push(h('h3', {}, 'Escolha o dia e o horário'));
    wrap.push(h('button', { type: 'button', class: 'ba-back', onclick: function () { go(1); } }, '← Trocar serviço'));
    wrap.push(h('p', { class: 'ba-summary' }, [h('strong', {}, S.svc.group_name + ' — ' + S.svc.name), ' · ' + money(S.svc.price_cents) + ' · ' + dur(S.svc.duration_minutes)]));
    var t = todayStr().split('-'), curY = +t[0], curM = +t[1] - 1;
    var atFirst = S.viewY === curY && S.viewM === curM;
    var nav = h('div', { class: 'ba-cal-nav' }, [
      h('button', { type: 'button', 'aria-label': 'Mês anterior', disabled: atFirst, onclick: function () { S.viewM--; if (S.viewM < 0) { S.viewM = 11; S.viewY--; } loadMonth(); } }, '‹'),
      h('strong', {}, monthLabel(S.viewY, S.viewM)),
      h('button', { type: 'button', 'aria-label': 'Próximo mês', onclick: function () { S.viewM++; if (S.viewM > 11) { S.viewM = 0; S.viewY++; } loadMonth(); } }, '›')
    ]);
    var grid = h('div', { class: 'ba-cal', role: 'group', 'aria-label': 'Dias de ' + monthLabel(S.viewY, S.viewM) });
    ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].forEach(function (d) { grid.appendChild(h('span', { class: 'ba-dow', 'aria-hidden': 'true' }, d)); });
    var offset = new Date(Date.UTC(S.viewY, S.viewM, 1)).getUTCDay();
    var days = new Date(Date.UTC(S.viewY, S.viewM + 1, 0)).getUTCDate();
    for (var i = 0; i < offset; i++) grid.appendChild(h('span', {}));
    for (var d = 1; d <= days; d++) {
      (function (day) {
        var ds = dateOf(S.viewY, S.viewM, day);
        var on = S.avail && S.avail[ds];
        grid.appendChild(h('button', { type: 'button', class: 'ba-day' + (on ? ' is-free' : '') + (S.date === ds ? ' is-sel' : ''),
          disabled: !on, 'aria-label': day + ' de ' + monthLabel(S.viewY, S.viewM) + (on ? ', disponível' : ', indisponível'),
          'aria-pressed': String(S.date === ds), onclick: function () { chooseDate(ds); } }, String(day)));
      })(d);
    }
    wrap.push(nav);
    wrap.push(S.loading ? h('p', { class: 'ba-hint' }, 'Carregando datas…') : grid);
    if (S.avail && !S.loading && !Object.keys(S.avail).length) wrap.push(h('p', { class: 'ba-hint' }, 'Sem datas livres neste mês. Veja o mês seguinte.'));
    if (S.date) {
      wrap.push(h('h4', {}, 'Horários em ' + fmtLong(S.date + 'T12:00:00-03:00')));
      if (S.slots === null) wrap.push(h('p', { class: 'ba-hint' }, 'Carregando horários…'));
      else if (!S.slots.length) wrap.push(h('p', { class: 'ba-hint' }, 'Não há horários livres neste dia. Escolha outra data.'));
      else wrap.push(h('div', { class: 'ba-slots' }, S.slots.map(function (iso) {
        return h('button', { type: 'button', class: 'ba-slot', onclick: function () { chooseSlot(iso); } }, fmtTime(iso));
      })));
    }
    return wrap;
  }

  function maskPhone(v) {
    var d = v.replace(/\D/g, '').slice(0, 11);
    if (d.length > 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length > 10 ? 7 : 6) + '-' + d.slice(d.length > 10 ? 7 : 6);
    if (d.length > 2) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    return d;
  }

  function viewForm() {
    var name = h('input', { name: 'name', type: 'text', autocomplete: 'name', required: true, minlength: '2', maxlength: '80', placeholder: 'Como podemos te chamar?' });
    var phone = h('input', { name: 'phone', type: 'tel', inputmode: 'tel', autocomplete: 'tel', required: true, placeholder: '(11) 99999-9999',
      oninput: function () { phone.value = maskPhone(phone.value); } });
    var notes = h('textarea', { name: 'notes', rows: '3', maxlength: '300', placeholder: 'Algo importante para o atendimento? (opcional)' });
    var consent = h('input', { type: 'checkbox', name: 'consent', required: true });
    var trap = h('input', { name: 'website', type: 'text', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' });
    var btn = h('button', { type: 'submit', class: 'ba-primary' }, 'Confirmar agendamento');
    var form = h('form', { class: 'ba-form', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      if (trap.value) return;                                   // robô: ignora em silêncio
      if (!form.reportValidity()) return;
      btn.disabled = true; btn.textContent = 'Confirmando…'; S.error = '';
      API.rpc('create_appointment', { p_service_id: S.svc.id, p_starts_at: S.slot, p_name: name.value, p_phone: phone.value, p_notes: notes.value || null })
        .then(function (r) {
          if (r && r.ok) { S.result = r; go(4); return; }
          S.error = (r && r.message) || msg();
          if (r && r.error === 'slot_taken') { S.slot = null; S.step = 2; loadMonth().then(function () { if (S.date) loadSlots(); }); }
          else { render(); }
        })
        .catch(function (e) { S.error = msg(e); render(); });
    } }, [
      h('label', {}, ['Seu nome', name]),
      h('label', {}, ['WhatsApp', phone]),
      h('label', {}, ['Observações', notes]),
      h('label', { class: 'ba-trap', 'aria-hidden': 'true' }, ['Site', trap]),
      h('label', { class: 'ba-check' }, [consent, h('span', {}, ['Li e concordo com a ', h('a', { href: 'privacidade.html', target: '_blank', rel: 'noopener' }, 'Política de Privacidade'), ' e autorizo o uso do meu nome e telefone para este agendamento e para o contato sobre ele.'])]),
      btn
    ]);
    return [
      h('button', { type: 'button', class: 'ba-back', onclick: function () { go(2); } }, '← Trocar data ou horário'),
      h('div', { class: 'ba-recap' }, [
        h('strong', {}, S.svc.group_name + ' — ' + S.svc.name),
        h('span', {}, fmtLong(S.slot) + ', às ' + fmtTime(S.slot)),
        h('span', {}, money(S.svc.price_cents) + ' · duração ' + dur(S.svc.duration_minutes) + ' · pagamento no local (Pix ou cartão)')
      ]),
      h('h3', {}, 'Seus dados'), form
    ];
  }

  function icsDate(iso) { return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  function viewDone() {
    var r = S.result, place = CONFIG.endereco || '';
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Studio Vitoria Farasco//PT-BR', 'BEGIN:VEVENT',
      'UID:' + r.code + '@studiovitoria', 'DTSTAMP:' + icsDate(new Date().toISOString()), 'DTSTART:' + icsDate(r.starts_at), 'DTEND:' + icsDate(r.ends_at),
      'SUMMARY:' + CONFIG.nome + ' — ' + r.service, 'LOCATION:' + place.replace(/,/g, '\\,'), 'DESCRIPTION:Código do agendamento: ' + r.code, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var gcal = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(CONFIG.nome + ' — ' + r.service) +
      '&dates=' + icsDate(r.starts_at) + '/' + icsDate(r.ends_at) + '&location=' + encodeURIComponent(place) + '&details=' + encodeURIComponent('Código: ' + r.code);
    var wa = 'https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent('Olá! Sou ' + r.name + ' e tenho um agendamento (código ' + r.code + ').');
    return [h('div', { class: 'ba-done' }, [
      h('div', { class: 'ba-check-big', 'aria-hidden': 'true' }, '✓'),
      h('h3', {}, 'Agendamento confirmado!'),
      h('p', {}, 'Tudo certo, ' + r.name.split(' ')[0] + '. Esperamos você no studio.'),
      h('dl', { class: 'ba-dl' }, [
        h('dt', {}, 'Serviço'), h('dd', {}, r.service),
        h('dt', {}, 'Quando'), h('dd', {}, fmtLong(r.starts_at) + ', às ' + fmtTime(r.starts_at)),
        h('dt', {}, 'Valor'), h('dd', {}, money(r.price_cents) + ' — pagamento no local (Pix ou cartão)'),
        h('dt', {}, 'Onde'), h('dd', {}, place),
        h('dt', {}, 'Código'), h('dd', {}, h('strong', { class: 'ba-code' }, r.code))
      ]),
      h('p', { class: 'ba-hint' }, 'Guarde este código: ele é necessário para cancelar. Tire um print desta tela.'),
      h('div', { class: 'ba-actions' }, [
        h('a', { class: 'ba-primary', href: gcal, target: '_blank', rel: 'noopener' }, 'Adicionar ao Google Agenda'),
        h('a', { class: 'ba-ghost', href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: 'agendamento-studio-vitoria.ics' }, 'Baixar (.ics)'),
        h('a', { class: 'ba-ghost', href: wa, target: '_blank', rel: 'noopener' }, 'Falar com o studio'),
        h('button', { type: 'button', class: 'ba-ghost', onclick: function () { S.svc = S.date = S.slot = S.result = null; go(1); } }, 'Novo agendamento')
      ])
    ])];
  }

  /* ---------- cancelar ---------- */
  function cancelBox() {
    var out = h('p', { class: 'ba-hint', role: 'status' });
    var code = h('input', { placeholder: 'Ex.: AD1D6771', maxlength: '8', required: true, autocomplete: 'off', autocapitalize: 'characters' });
    var phone = h('input', { type: 'tel', inputmode: 'tel', placeholder: '(11) 99999-9999', required: true, autocomplete: 'tel', oninput: function () { phone.value = maskPhone(phone.value); } });
    var f = h('form', { class: 'ba-form ba-cancel', onsubmit: function (e) {
      e.preventDefault(); out.textContent = 'Verificando…';
      API.rpc('cancel_appointment', { p_code: code.value, p_phone: phone.value })
        .then(function (r) { out.textContent = r.ok ? 'Agendamento cancelado. O horário foi liberado.' : r.message; if (r.ok) f.reset(); })
        .catch(function (er) { out.textContent = msg(er); });
    } }, [h('label', {}, ['Código do agendamento', code]), h('label', {}, ['Telefone usado no agendamento', phone]), h('button', { type: 'submit', class: 'ba-ghost' }, 'Cancelar agendamento'), out]);
    return h('details', { class: 'ba-cancel-wrap' }, [h('summary', {}, 'Já tem um agendamento e quer cancelar?'), f]);
  }

  /* ---------- render ---------- */
  function render() {
    root.textContent = '';
    var body;
    if (S.services === null) body = [h('p', { class: 'ba-hint' }, 'Carregando agenda…')];
    else if (S.step === 1) body = viewServices();
    else if (S.step === 2) body = viewDate();
    else if (S.step === 3) body = viewForm();
    else body = viewDone();
    root.appendChild(stepper());
    var e = errorBox(); if (e) root.appendChild(e);
    body.forEach(function (n) { root.appendChild(n); });
    if (S.step !== 4) root.appendChild(cancelBox());
  }

  // esconde o botão flutuante do WhatsApp enquanto a agenda está na tela (ele cobria botões no celular)
  var waFloat = document.getElementById('waFloat');
  if (waFloat && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { waFloat.style.visibility = e[0].isIntersecting ? 'hidden' : 'visible'; }).observe(root);
  }

  function moneyShort(c) { return money(c).replace(',00', '').replace(/\u00a0/g, ' '); }
  function syncPrices() {
    var svc = S.services || [];
    function find(cat, grp, name) { return svc.filter(function (s) { return s.category === cat && s.group_name === grp && s.name === name; })[0]; }
    document.querySelectorAll('[data-price]').forEach(function (el) {
      var p = el.getAttribute('data-price').split('|'), s = find(p[0], p[1], p[2]);
      if (s) el.textContent = moneyShort(s.price_cents);
    });
    document.querySelectorAll('[data-price-min]').forEach(function (el) {
      var p = el.getAttribute('data-price-min').split('|'), names = p[2].split(',');
      var list = svc.filter(function (s) {
        return s.category === p[0] && (p[1].slice(-1) === '*' ? s.group_name.indexOf(p[1].slice(0, -1)) === 0 : s.group_name === p[1]) && (p[2] === '*' || names.indexOf(s.name) > -1);
      });
      if (list.length) el.textContent = 'a partir de ' + moneyShort(Math.min.apply(null, list.map(function (s) { return s.price_cents; })));
    });
  }

  render();
  loadServices().then(function () { syncPrices(); render(); }).catch(function (e) {
    root.textContent = '';
    root.appendChild(h('p', { class: 'ba-error', role: 'alert' }, msg(e)));
    if (window.showCalFallback) window.showCalFallback();     // se a API cair, volta para o plano B
  });
})();
