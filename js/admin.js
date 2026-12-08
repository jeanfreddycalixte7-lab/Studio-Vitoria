/* Painel administrativo. A segurança real está no banco (RLS): este arquivo é só a interface.
   O login usa o Supabase Auth; só usuárias registradas em public.profiles enxergam os dados. */
(function () {
  var TZ = 'America/Sao_Paulo', KEY = 'sv_admin_session';
  var $ = function (id) { return document.getElementById(id); };
  var session = null, filter = 'today';

  if (!window.API || !API.enabled()) {
    document.querySelector('.adm-main').textContent = 'Configure supabaseUrl e supabaseKey em js/config.js para usar o painel.';
    return;
  }

  /* ---------- utilidades ---------- */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') el.className = attrs[k]; else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k]);
    });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function money(c) { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100); }
  function fmt(iso, o) { return new Intl.DateTimeFormat('pt-BR', Object.assign({ timeZone: TZ }, o)).format(new Date(iso)); }
  function todayStr() { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); }
  function dayStart(ds) { return new Date(ds + 'T00:00:00-03:00').toISOString(); }
  function addDays(ds, n) { var d = new Date(ds + 'T12:00:00-03:00'); d.setUTCDate(d.getUTCDate() + n); return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d); }
  function phoneFmt(p) { return p.length === 11 ? '(' + p.slice(0, 2) + ') ' + p.slice(2, 7) + '-' + p.slice(7) : p; }
  var STATUS = { confirmed: 'Confirmado', cancelled: 'Cancelado', completed: 'Concluído', no_show: 'Faltou' };

  /* ---------- sessão ---------- */
  function save(s) { session = s; if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); }
  function login(email, password) {
    return API.call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email, password: password } })
      .then(function (r) { save({ access_token: r.access_token, refresh_token: r.refresh_token }); });
  }
  var refreshing = null;   // uma única renovação por vez (consultas simultâneas compartilham o resultado)
  function refresh() {
    if (!session || !session.refresh_token) return Promise.reject(new Error('no_session'));
    if (refreshing) return refreshing;
    refreshing = API.call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } })
      .then(function (r) { save({ access_token: r.access_token, refresh_token: r.refresh_token }); })
      .then(function () { refreshing = null; }, function (e) { refreshing = null; throw e; });
    return refreshing;
  }
  // chamada autenticada: se o token expirou, renova uma vez
  function authed(path, opts) {
    return API.call(path, opts, session && session.access_token).catch(function (e) {
      if (e.status !== 401 && !(e.data && e.data.code === 'PGRST301')) throw e;
      return refresh().then(function () { return API.call(path, opts, session.access_token); });
    });
  }
  function logout() { save(null); show('login'); }
  function show(which) {
    $('adm-login').hidden = which !== 'login'; $('adm-app').hidden = which !== 'app'; $('adm-user').hidden = which !== 'app';
  }

  /* ---------- agendamentos ---------- */
  function range() {
    var t = todayStr();
    if (filter === 'today') return 'starts_at=gte.' + dayStart(t) + '&starts_at=lt.' + dayStart(addDays(t, 1)) + '&order=starts_at.asc';
    if (filter === 'week') return 'starts_at=gte.' + dayStart(t) + '&starts_at=lt.' + dayStart(addDays(t, 7)) + '&order=starts_at.asc';
    if (filter === 'future') return 'starts_at=gte.' + dayStart(t) + '&order=starts_at.asc&limit=300';
    return 'starts_at=lt.' + dayStart(t) + '&starts_at=gte.' + dayStart(addDays(t, -30)) + '&order=starts_at.desc';
  }
  function setStatus(a, status) {
    var body = { status: status, cancelled_by: status === 'cancelled' ? 'admin' : null };
    return authed('/rest/v1/appointments?id=eq.' + a.id, { method: 'PATCH', body: body, headers: { Prefer: 'return=representation' } })
      .then(function (rows) { if (!rows || !rows.length) throw new Error('Sem permissão ou registro não encontrado.'); loadAppointments(); })
      .catch(function (e) { $('adm-msg').textContent = /overlap|exclusion|duplicate/i.test(e.message) ? 'Não é possível reativar: o horário já foi ocupado.' : 'Erro: ' + e.message; });
  }
  function card(a) {
    var actions = [];
    if (a.status === 'confirmed') {
      actions.push(h('button', { class: 'ba-primary', type: 'button', onclick: function () { setStatus(a, 'completed'); } }, 'Concluir'));
      actions.push(h('button', { class: 'ba-ghost', type: 'button', onclick: function () { setStatus(a, 'no_show'); } }, 'Faltou'));
      actions.push(h('button', { class: 'ba-ghost', type: 'button', onclick: function () {
        if (confirm('Cancelar o agendamento de ' + a.customer_name + '? O horário será liberado.')) setStatus(a, 'cancelled'); } }, 'Cancelar'));
    } else {
      actions.push(h('button', { class: 'ba-ghost', type: 'button', onclick: function () { setStatus(a, 'confirmed'); } }, 'Reativar'));
    }
    actions.push(h('a', { class: 'ba-ghost', target: '_blank', rel: 'noopener', href: 'https://wa.me/55' + a.customer_phone }, 'WhatsApp'));
    return h('article', { class: 'adm-item' + (a.status === 'cancelled' ? ' is-cancelled' : '') }, [
      h('div', { class: 'adm-row' }, [
        h('span', { class: 'adm-time' }, fmt(a.starts_at, { hour: '2-digit', minute: '2-digit', hour12: false }) + ' – ' + fmt(a.ends_at, { hour: '2-digit', minute: '2-digit', hour12: false })),
        h('span', { class: 'adm-badge ' + a.status }, STATUS[a.status] || a.status)
      ]),
      h('div', { class: 'adm-row' }, [h('span', { class: 'adm-name' }, a.customer_name), h('span', { class: 'adm-sub' }, phoneFmt(a.customer_phone))]),
      h('div', { class: 'adm-sub' }, a.service_name + ' · ' + money(a.price_cents) + ' · código ' + a.code + (a.cancelled_by ? ' · cancelado por ' + (a.cancelled_by === 'admin' ? 'você' : 'cliente') : '')),
      a.notes ? h('div', { class: 'adm-note' }, 'Obs.: ' + a.notes) : null,
      h('div', { class: 'adm-actions' }, actions)
    ]);
  }
  function loadAppointments() {
    var list = $('adm-list'); $('adm-msg').textContent = 'Carregando…';
    authed('/rest/v1/appointments?select=*&' + range()).then(function (rows) {
      list.textContent = '';
      $('adm-msg').textContent = rows.length ? rows.length + ' agendamento(s)' : 'Nenhum agendamento neste período.';
      var last = '';
      rows.forEach(function (a) {
        var d = fmt(a.starts_at, { weekday: 'long', day: 'numeric', month: 'long' });
        if (d !== last) { list.appendChild(h('div', { class: 'adm-day' }, d)); last = d; }
        list.appendChild(card(a));
      });
    }).catch(function (e) { $('adm-msg').textContent = e.status === 401 ? 'Sessão expirada. Entre novamente.' : 'Erro ao carregar: ' + e.message; if (e.status === 401) logout(); });
  }

  /* ---------- bloqueios ---------- */
  function loadBlocks() {
    authed('/rest/v1/blocked_times?select=*&ends_at=gte.' + new Date().toISOString() + '&order=starts_at.asc').then(function (rows) {
      var box = $('adm-blocks'); box.textContent = '';
      rows.forEach(function (b) {
        box.appendChild(h('div', { class: 'adm-item' }, [
          h('div', { class: 'adm-row' }, [
            h('span', { class: 'adm-name' }, fmt(b.starts_at, { weekday: 'short', day: '2-digit', month: '2-digit' }) + ' · ' + fmt(b.starts_at, { hour: '2-digit', minute: '2-digit', hour12: false }) + ' – ' + fmt(b.ends_at, { hour: '2-digit', minute: '2-digit', hour12: false })),
            h('button', { class: 'ba-ghost', type: 'button', onclick: function () {
              authed('/rest/v1/blocked_times?id=eq.' + b.id, { method: 'DELETE' }).then(loadBlocks); } }, 'Remover')
          ]),
          b.reason ? h('div', { class: 'adm-sub' }, b.reason) : null
        ]));
      });
    }).catch(function () {});
  }

  /* ---------- início ---------- */
  function enter() {
    return authed('/rest/v1/rpc/is_admin', { method: 'POST', body: {} }).then(function (ok) {
      if (ok !== true) { $('adm-login-msg').hidden = false; $('adm-login-msg').textContent = 'Esta conta não tem permissão de administradora.'; logout(); return; }
      show('app'); loadAppointments(); loadBlocks();
    });
  }
  $('adm-login-form').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target, m = $('adm-login-msg'); m.hidden = true;
    login(f.email.value, f.password.value).then(enter).catch(function (er) {
      m.hidden = false; m.textContent = er.status === 0 ? 'Sem conexão.' : 'E-mail ou senha incorretos.';
    });
  });
  $('adm-logout').addEventListener('click', logout);
  $('adm-filter').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    filter = b.dataset.f; [].forEach.call(this.children, function (x) { x.classList.toggle('is-on', x === b); }); loadAppointments();
  });
  $('adm-block-form').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target;
    var s = new Date(f.date.value + 'T' + f.start.value + ':00-03:00'), en = new Date(f.date.value + 'T' + f.end.value + ':00-03:00');
    if (!(en > s)) { $('adm-msg').textContent = 'O fim precisa ser depois do início.'; return; }
    authed('/rest/v1/blocked_times', { method: 'POST', body: { starts_at: s.toISOString(), ends_at: en.toISOString(), reason: f.reason.value || null } })
      .then(function () { f.reason.value = ''; loadBlocks(); $('adm-msg').textContent = 'Horário bloqueado.'; })
      .catch(function (er) { $('adm-msg').textContent = 'Erro ao bloquear: ' + er.message; });
  });
  $('adm-block-form').date.min = todayStr();

  try { session = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { session = null; }
  if (session) enter().catch(function () { logout(); }); else show('login');
})();
