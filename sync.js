'use strict';
/* Sincronização com o Supabase.
   O app continua funcionando sem internet: grava no aparelho e envia quando der.
   Cada registro vira uma linha em public.registros; o perfil do bebê usa o id "__perfil".
   Conflito: quem tem alteração local ainda não enviada vence; o resto segue o servidor.
   Exceção: o livro do bebê (dentro do perfil) é juntado campo a campo, vale a mudança mais recente. */
(function () {
  const cfg = window.APP_CONFIG || {};
  const configured = !!(cfg.supabaseUrl && cfg.supabaseKey);
  let enabled = false, libTries = 0, libLoading = false;
  const LS = 'rotina-bebe-sync';
  const meta = JSON.parse(localStorage.getItem(LS) || '{}'); // { cursor, lastOk }
  const saveMeta = () => localStorage.setItem(LS, JSON.stringify(meta));
  let db = null, user = null, busy = false, again = false, lastErr = '';

  const Sync = {
    nome: () => user && (user.user_metadata?.nome || user.email.split('@')[0]),
    statusHTML() {
      const E = App.esc;
      if (!configured) return `<div class="note">Sincronização desligada (falta configurar o Supabase em config.js). Os dados ficam só neste aparelho.</div>`;
      if (!enabled) return `<div class="note">${libLoading ? 'Carregando a sincronização…' : '⚠ Não consegui carregar a sincronização (internet fraca ao abrir o app). Seus registros estão salvos neste aparelho e serão enviados quando conectar.'}</div>
        <button class="btn sec" data-sync="retry">Tentar de novo</button>`;
      if (!user) return `<div class="note">Você não entrou na sua conta.</div><button class="btn" data-sync="login">Entrar</button>`;
      const pend = (App.S.pending || []).length;
      return `<div>Conectado como <b>${E(Sync.nome())}</b> <span class="sub">(${E(user.email)})</span></div>
        <div class="sub" style="margin-top:6px">${lastErr ? '⚠ ' + E(lastErr) :
          pend ? pend + ' alteração(ões) esperando internet' :
          meta.lastOk ? 'Tudo sincronizado · ' + App.hhmm(meta.lastOk) : 'Sincronizando…'}</div>
        <div class="row"><button class="btn sec" data-sync="now">Sincronizar agora</button>
        <button class="btn sec" data-sync="logout">Sair</button></div>`;
    },
    // sem conta, sem biblioteca ou há mais de 30 min sem sincronizar: podem faltar registros do outro celular
    atrasada: () => configured && (!enabled || !user || Date.now() - (meta.lastOk || 0) > 30 * 60e3),
    async push() { if (user) run(); },
  };
  window.Sync = Sync;

  async function run() {
    if (busy) { again = true; return; }
    busy = true; const atrasada = Sync.atrasada();
    try { do { again = false; await pushPending(); await pull(); } while (again); lastErr = ''; meta.lastOk = Date.now(); saveMeta(); }
    catch (e) { lastErr = navigator.onLine ? (e.message || 'erro ao sincronizar') : 'sem internet; envio depois'; console.warn(e); }
    busy = false; refreshBox(); if (user && window.Fotos) Fotos.sync(db); // separado: erro nas fotos não atrapalha os registros
    if (atrasada && !Sync.atrasada()) App.render();
  }
  async function pushPending() {
    const S = App.S, ids = [...(S.pending || [])];
    if (!ids.length) return;
    if (ids.includes('__perfil')) await juntaPerfil();
    const byId = new Map(S.events.map(e => [e.id, e]));
    const rows = ids.map(id => id === '__perfil' ? { id, data: S.baby, deleted: false }
      : byId.has(id) ? { id, data: byId.get(id), deleted: false } : { id, data: {}, deleted: true });
    const { error } = await db.from('registros').upsert(rows);
    if (error) throw error;
    // só tira da fila o que não mudou de novo enquanto enviava
    const sent = new Map(rows.map(r => [r.id, JSON.stringify(r)]));
    const S2 = App.S, cur = new Map(S2.events.map(e => [e.id, e]));
    const rowNow = id => JSON.stringify(id === '__perfil' ? { id, data: S2.baby, deleted: false }
      : cur.has(id) ? { id, data: cur.get(id), deleted: false } : { id, data: {}, deleted: true });
    S2.pending = (S2.pending || []).filter(id => !sent.has(id) || sent.get(id) !== rowNow(id));
    localStorage.setItem('rotina-bebe-v1', JSON.stringify(S2));
  }

  /* antes de enviar o perfil, traz do servidor o que falta aqui: a linha é gravada inteira e apagaria o que o outro celular preencheu */
  async function juntaPerfil() {
    const { data, error } = await db.from('registros').select('data').eq('id', '__perfil').eq('deleted', false).maybeSingle();
    if (error) throw error;
    if (!data) return;
    const S = App.S, r = data.data, antes = JSON.stringify(S.baby), livro = juntaLivro(S.baby.livro, r.livro);
    // celular novo, ainda sem nome ou nascimento, não apaga os que já estão no servidor
    S.baby = { ...S.baby, name: S.baby.name || r.name || '', birth: S.baby.birth || r.birth || '', ...(livro && { livro }) };
    if (JSON.stringify(S.baby) === antes) return;
    localStorage.setItem('rotina-bebe-v1', JSON.stringify(S));
    App.resetSnap(); App.render();
  }

  async function pull() {
    let q = db.from('registros').select('id,data,deleted,updated_at').order('updated_at').limit(1000);
    // margem de 5 s para não perder linhas gravadas quase ao mesmo tempo; reaplicar é inofensivo
    if (meta.cursor) q = q.gt('updated_at', new Date(Date.parse(meta.cursor) - 5000).toISOString());
    const { data, error } = await q;
    if (error) throw error;
    if (!data.length) return;
    const S = App.S, pend = new Set(S.pending || []);
    const map = new Map(S.events.map(e => [e.id, e]));
    let changed = false;
    for (const r of data) {
      if (pend.has(r.id)) continue;
      if (r.id === '__perfil') { 
        if (r.deleted) continue;
        const livro = juntaLivro(S.baby.livro, r.data.livro), novo = livro ? { ...r.data, livro } : r.data;
        if (livroTemNovo(S.baby.livro, r.data.livro)) { S.pending = [...new Set([...(S.pending || []), '__perfil'])]; again = changed = true; }
        if (JSON.stringify(S.baby) !== JSON.stringify(novo)) { S.baby = novo; changed = true; }
        continue;
      }
      if (r.deleted) { if (map.delete(r.id)) changed = true; }
      else if (JSON.stringify(map.get(r.id)) !== JSON.stringify(r.data)) { map.set(r.id, r.data); changed = true; }
    }
    meta.cursor = data[data.length - 1].updated_at; saveMeta();
    if (data.length === 1000) again = true;
    if (changed) {
      S.events = [...map.values()].sort((a, b) => b.start - a.start);
      localStorage.setItem('rotina-bebe-v1', JSON.stringify(S));
      App.resetSnap(); App.render();
    }
  }
  function refreshBox() { const b = document.getElementById('sync-box'); if (b) b.innerHTML = Sync.statusHTML(); }

  /* ---------- login ---------- */
  function loginSheet(msg = '') {
    App.openSheet(`<h3>Entrar</h3>
      <div class="note">Use a mesma conta nos dois celulares para ver os mesmos registros. Só os e-mails liberados no banco têm acesso.</div>
      ${msg ? `<div class="note" style="color:var(--accent);margin-top:8px">${App.esc(msg)}</div>` : ''}
      <label>E-mail</label><input id="l-email" type="email" autocomplete="email" inputmode="email">
      <label>Senha</label><input id="l-pass" type="password" autocomplete="current-password">
      <label>Seu nome (só ao criar conta)</label><input id="l-nome" placeholder="Ex.: Brenda">
      <button class="btn" data-sync="signin">Entrar</button>
      <button class="btn sec" data-sync="signup">Criar conta</button>
      <button class="btn del" data-sync="local">Usar sem conta por enquanto</button>`);
  }
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-sync]'); if (!b) return;
    const a = b.dataset.sync;
    if (a === 'retry') return loadLib(true);
    if (a === 'login') return loginSheet();
    if (a === 'local') return App.closeSheet();
    if (a === 'now') return run();
    if (a === 'logout') { if (confirm('Sair da conta neste aparelho? Os registros continuam salvos aqui.')) await db.auth.signOut(); return; }
    const email = document.getElementById('l-email').value.trim().toLowerCase();
    const password = document.getElementById('l-pass').value;
    if (!email || password.length < 6) return App.toast('E-mail e senha (mín. 6 caracteres)');
    b.disabled = true;
    if (a === 'signin') {
      const { error } = await db.auth.signInWithPassword({ email, password });
      b.disabled = false;
      if (error) return loginSheet(/confirm/i.test(error.message) ? 'Confirme o e-mail pelo link que chegou e tente de novo.' : 'Não deu certo: ' + error.message);
      App.closeSheet(); App.toast('Conectado');
    }
    if (a === 'signup') {
      const nome = document.getElementById('l-nome').value.trim();
      if (!nome) { b.disabled = false; return App.toast('Informe seu nome'); }
      const { data, error } = await db.auth.signUp({ email, password, options: { data: { nome }, emailRedirectTo: location.origin + location.pathname } });
      b.disabled = false;
      if (error) return loginSheet('Não deu certo: ' + error.message);
      if (!data.session) return loginSheet('Conta criada. Abra o link de confirmação no seu e-mail e depois toque em Entrar.');
      App.closeSheet(); App.toast('Conta criada');
    }
  });

  App.render();
  if (!configured) return;

  // A biblioteca do Supabase (vendor/) pode falhar ao carregar com internet fraca.
  // Em vez de desligar a sincronização de vez, tenta de novo sozinho.
  function loadLib(manual) {
    if (enabled || libLoading) return;
    if (window.supabase) return start();
    libLoading = true; libTries++; refreshBox();
    const s = document.createElement('script');
    s.src = 'vendor/supabase-2.120.0.js?t=' + Date.now();
    s.onload = () => { libLoading = false; if (window.supabase) start(); else refreshBox(); };
    s.onerror = () => { libLoading = false; s.remove(); refreshBox(); if (manual) App.toast('Sem conexão. Tento de novo quando a internet voltar.'); };
    document.head.appendChild(s);
  }
  window.addEventListener('online', () => loadLib());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadLib(); });
  setInterval(() => loadLib(), 30000);
  loadLib();

  function start() {
  if (enabled) return;
  enabled = true;
  db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
  let channel = null;
  db.auth.onAuthStateChange((evt, session) => {
    const prev = user && user.id; user = session ? session.user : null;
    if (user && prev !== user.id) {
      // primeiro login neste aparelho: envia tudo o que já existe aqui
      if (!meta.cursor) { const S = App.S; S.pending = [...new Set([...(S.pending || []), ...S.events.map(e => e.id), '__perfil'])]; }
      setTimeout(run, 0);
      if (!channel) channel = db.channel('registros').on('postgres_changes', { event: '*', schema: 'public', table: 'registros' }, () => run()).subscribe();
    }
    if (!user && channel) { db.removeChannel(channel); channel = null; }
    if (!user && window.Fotos) Fotos.sair();
    App.render();
  });
  db.auth.getSession().then(({ data }) => { if (!data.session && !sessionStorage.getItem('pediu-login')) { sessionStorage.setItem('pediu-login', '1'); loginSheet(); } });
  window.addEventListener('online', run);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && user) run(); });
  setInterval(() => { if (user && !document.hidden) run(); }, 60000);
  refreshBox();
  }
})();
