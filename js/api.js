/* Cliente mínimo da API do Supabase (REST + RPC). Usa apenas a chave PÚBLICA. */
(function () {
  function base() { return String(CONFIG.supabaseUrl || '').replace(/\/+$/, ''); }
  function enabled() { return !!(CONFIG.supabaseUrl && CONFIG.supabaseKey); }

  function headers(token) {
    var h = { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' };
    // Chaves antigas (JWT, começam com "eyJ") também vão em Authorization.
    var bearer = token || (String(CONFIG.supabaseKey).indexOf('eyJ') === 0 ? CONFIG.supabaseKey : '');
    if (bearer) h.Authorization = 'Bearer ' + bearer;
    return h;
  }

  function call(path, opts, token) {
    opts = opts || {};
    return fetch(base() + path, {
      method: opts.method || 'GET',
      headers: Object.assign(headers(token), opts.headers || {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      return res.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (e) { /* resposta vazia */ }
        if (!res.ok) {
          var err = new Error((data && (data.message || data.msg || data.error_description)) || 'http_' + res.status);
          err.status = res.status; err.data = data; throw err;
        }
        return data;
      });
    }, function () { var e = new Error('network'); e.status = 0; throw e; });
  }

  window.API = {
    enabled: enabled,
    call: call,
    rpc: function (name, args, token) { return call('/rest/v1/rpc/' + name, { method: 'POST', body: args || {} }, token); }
  };
})();
