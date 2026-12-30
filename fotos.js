'use strict';
/* Galeria de fotos. Abre pela aba Bebê. Carregado antes do app.js; usa as funções dele só na hora de desenhar.
   Nada aqui passa pelo localStorage (pequeno para fotos) nem pela tabela registros (um celular com a versão
   antiga do app não conheceria o tipo "foto" e quebraria ao desenhar a lista).

   No aparelho (IndexedDB): "itens" = dados de cada foto, "img" = imagens, "kv" = cursor da sincronização.
   No Supabase: tabela fotos + bucket privado "fotos", com <id>/m.jpg (miniatura) e <id>/g.jpg (grande).
   Item: { id, data: { at, cap, by, w, h, sz, mes, liv }, env, pend, rev, del }
     at   data da foto, "AAAA-MM-DDTHH:MM", hora local de quando foi tirada
     mes  é a foto do mês desta idade (0 = recém-nascido); liv = chave da "Primeira vez" no Livro (pri:...)
     env  as imagens e a linha já estão no servidor
     pend tem mudança para enviar; rev muda a cada alteração, para não perder edição feita durante o envio
     del  apagada aqui, falta apagar no servidor */
(function () {
  const LADO_G = 1600, LADO_M = 480, MAX_BYTES = 1.9 * 1024 * 1024, COTA = 1024 ** 3;
  const F = new Map();        // id -> item
  const urls = new Map();     // id -> endereço temporário da miniatura
  let banco = null, db = null, busy = false, again = false, erro = '', ultimoHTML = '', canal = null, carregou = false;
  let escolhidas = null;      // modo comparar: ids já tocados; null = desligado

  /* ---------- armazenamento no aparelho ---------- */
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const pronto = (async () => {
    const o = indexedDB.open('rotina-bebe-fotos', 1);
    o.onupgradeneeded = () => { o.result.createObjectStore('itens', { keyPath: 'id' }); o.result.createObjectStore('img'); o.result.createObjectStore('kv'); };
    banco = await req(o);
    for (const it of await req(loja('itens').getAll())) F.set(it.id, it);
    carregou = true; redesenhar();
  })().catch(e => { console.warn(e); erro = 'este navegador não deixou guardar fotos'; });
  const loja = (n, modo = 'readonly') => banco.transaction(n, modo).objectStore(n);
  const guardar = it => { F.set(it.id, it); return req(loja('itens', 'readwrite').put(it)); };
  // guarda como ArrayBuffer: versões antigas do Safari falham ao guardar Blob
  const lerImg = async (id, t) => { const b = await req(loja('img').get(id + '/' + t)); return b && new Blob([b], { type: 'image/jpeg' }); };
  const guardarImg = async (id, t, blob) => { const b = await blob.arrayBuffer(); return req(loja('img', 'readwrite').put(b, id + '/' + t)); };
  async function esquecer(id) {
    F.delete(id); soltar(id);
    const t = banco.transaction(['itens', 'img'], 'readwrite');
    t.objectStore('itens').delete(id); t.objectStore('img').delete(id + '/m'); t.objectStore('img').delete(id + '/g');
    await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
  }
  function soltar(id) { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } }

  /* ---------- leitura e redução da imagem ---------- */
  /* data em que a foto foi tirada (EXIF DateTimeOriginal), ou null. Procura o bloco "Exif" no arquivo: serve para JPEG e HEIC. */
  function dataExif(buf) {
    const u = new Uint8Array(buf), v = new DataView(buf);
    for (let i = u.indexOf(0x45); i >= 0 && i < u.length - 14; i = u.indexOf(0x45, i + 1)) {
      if (u[i + 1] !== 0x78 || u[i + 2] !== 0x69 || u[i + 3] !== 0x66 || u[i + 4] || u[i + 5]) continue;
      try {
        const t = i + 6, le = u[t] === 0x49 && u[t + 1] === 0x49;
        if ((!le && (u[t] !== 0x4d || u[t + 1] !== 0x4d)) || v.getUint16(t + 2, le) !== 42) continue;
        const achar = (ifd, tag) => { for (let n = v.getUint16(ifd, le), k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (v.getUint16(e, le) === tag) return v.getUint32(e + 8, le); } return 0; };
        const ifd0 = t + v.getUint32(t + 4, le), sub = achar(ifd0, 0x8769), p = (sub && achar(t + sub, 0x9003)) || achar(ifd0, 0x0132);
        const m = p && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(String.fromCharCode(...u.subarray(t + p, t + p + 19)));
        if (m && +m[1] > 1990 && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
      } catch (e) { /* bloco incompleto: segue procurando */ }
    }
    return null;
  }
  /* regrava a imagem menor. Desenhar num canvas descarta todos os dados embutidos, inclusive a localização */
  async function reduzir(img, lado, q) {
    const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    let b; do { b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); q -= .15; } while (b && b.size > MAX_BYTES && q > .2);
    const r = { b, w: c.width, h: c.height }; c.width = c.height = 0; // o iPhone limita a memória somada dos canvas
    if (!b || b.type !== 'image/jpeg') throw new Error('não consegui converter');
    return r;
  }
  async function preparar(file) {
    const exif = dataExif(await file.arrayBuffer()), u = URL.createObjectURL(file), img = new Image();
    try {
      img.src = u; await img.decode();
      const g = await reduzir(img, LADO_G, .82), m = await reduzir(img, LADO_M, .75);
      return { g, m, exif, at: exif || toLocalInput(file.lastModified || Date.now()) };
    } finally { URL.revokeObjectURL(u); }
  }
  async function adicionar(files, extra = {}) {
    await pronto; if (!banco) return toast('Não consegui guardar: ' + erro);
    navigator.storage?.persist?.().catch(() => {}); // pede para o celular não limpar as fotos sozinho
    const novas = []; let falhas = 0, cheio = false;
    for (const [i, f] of files.entries()) {
      toast(files.length > 1 ? `Preparando ${i + 1} de ${files.length}…` : 'Preparando a foto…');
      try {
        const p = await preparar(f), id = uid();
        await guardarImg(id, 'm', p.m.b); await guardarImg(id, 'g', p.g.b);
        const { quando, ...mais } = extra; // quando: data do momento no Livro, usada se a foto não tiver a própria
        const it = { id, data: { ...mais, at: p.exif || !quando ? p.at : quando + 'T12:00', by: window.Sync && Sync.nome() || undefined, w: p.g.w, h: p.g.h, sz: p.g.b.size + p.m.b.size }, env: false, pend: true, rev: 1 };
        await guardar(it); novas.push({ it, certa: !!p.exif });
      } catch (e) { console.warn(e); falhas++; if (e && e.name === 'QuotaExceededError') { cheio = true; break; } }
    }
    if (extra.mes != null && novas.length) await marcarMes(novas[0].it.id, extra.mes, true);
    redesenhar();
    if (cheio) toast('O celular está sem espaço para mais fotos');
    else if (falhas) toast(plural(falhas, 'foto não pôde ser aberta', 'fotos não puderam ser abertas'));
    else toast(plural(novas.length, 'foto adicionada', 'fotos adicionadas'));
    if (novas.length) conferir(novas.map(n => ({ ...n, it: F.get(n.it.id) })));
    enviar();
  }

  /* ---------- sincronização ---------- */
  const semTabela = e => ['42P01', 'PGRST205'].includes(e.code) || /bucket not found/i.test(e.message || '');
  const jaExiste = e => String(e.statusCode || e.status) === '409' || /already exists|duplicate/i.test(e.message || '');
  const enviar = () => { if (db) sync(db); };
  async function sync(cliente) {
    db = cliente;
    if (busy) { again = true; return; }
    busy = true;
    try {
      await pronto; if (!banco) return;
      if (!canal) canal = db.channel('fotos').on('postgres_changes', { event: '*', schema: 'public', table: 'fotos' }, enviar).subscribe();
      do { again = false; await subir(); await baixar(); } while (again && db);
      erro = '';
    } catch (e) {
      console.warn(e);
      erro = !db ? '' : !navigator.onLine ? 'sem internet; envio depois' : semTabela(e) ? 'falta ativar a galeria no Supabase (rodar o fotos.sql)' : e.message || 'erro ao sincronizar';
    } finally { busy = false; redesenhar(); }
  }
  function sair() { if (canal && db) db.removeChannel(canal); canal = null; db = null; }

  async function subir() {
    for (const { id } of [...F.values()].filter(i => i.pend)) {
      if (!db) return;
      const it = F.get(id); if (!it) continue;
      const rev = it.rev, arq = db.storage.from('fotos');
      if (it.del) {
        let r = await db.from('fotos').upsert({ id, data: {}, deleted: true }); if (r.error) throw r.error;
        r = await arq.remove([id + '/m.jpg', id + '/g.jpg']); if (r.error) throw r.error;
        await esquecer(id); continue;
      }
      if (!it.env) {
        // primeiro as imagens, depois a linha: o outro celular nunca vê uma foto pela metade
        for (const t of ['m', 'g']) {
          const b = await lerImg(id, t);
          if (!b) { await esquecer(id); break; } // o celular apagou a imagem antes do envio
          const { error } = await arq.upload(`${id}/${t}.jpg`, b, { contentType: 'image/jpeg' });
          if (error && !jaExiste(error)) throw error;
        }
        if (!F.has(id)) continue;
        const { error } = await db.from('fotos').upsert({ id, data: F.get(id).data, deleted: false }); if (error) throw error;
      } else {
        // só altera se ainda existe: editar não pode trazer de volta uma foto apagada no outro celular
        const { error } = await db.from('fotos').update({ data: it.data }).eq('id', id).eq('deleted', false); if (error) throw error;
      }
      const at = F.get(id); // pode ter mudado durante o envio
      await guardar({ ...at, env: true, pend: at.rev !== rev });
      if (at.rev !== rev) again = true;
      renderFotos();
    }
  }
  async function baixar() {
    if (!db) return;
    const cursor = await req(loja('kv').get('cursor'));
    let q = db.from('fotos').select('id,data,deleted,updated_at').order('updated_at').limit(1000);
    if (cursor) q = q.gt('updated_at', new Date(Date.parse(cursor) - 5000).toISOString()); // margem, como em sync.js
    const { data, error } = await q; if (error) throw error;
    for (const r of data) {
      const it = F.get(r.id);
      if (r.deleted) { if (it && !it.del) await esquecer(r.id); }
      else if (it ? !it.pend && JSON.stringify(it.data) !== JSON.stringify(r.data) : true) await guardar({ id: r.id, data: r.data, env: true, pend: false, rev: 1 });
    }
    if (data.length) await req(loja('kv', 'readwrite').put(data[data.length - 1].updated_at, 'cursor'));
    if (data.length === 1000) again = true;
  }
  /* imagem do aparelho ou, se ainda não veio, do servidor (e guarda aqui). null = não disponível agora */
  async function imagem(id, t) {
    await pronto;
    const b = await lerImg(id, t); if (b) return b;
    if (!db) return null;
    const { data, error } = await db.storage.from('fotos').download(`${id}/${t}.jpg`);
    if (error || !F.has(id)) return null;
    await guardarImg(id, t, data).catch(() => {}); // sem espaço: mostra mesmo assim
    return data;
  }

  /* miniaturas: busca só as que aparecem na tela, 4 por vez */
  const fila = []; let buscando = 0;
  const olho = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { olho.unobserve(e.target); fila.push(e.target); } busca(); }, { rootMargin: '400px' });
  async function busca() {
    while (buscando < 4 && fila.length) {
      const el = fila.shift(); if (!el.isConnected) continue;
      buscando++;
      const id = el.dataset.mini;
      (async () => {
        if (!urls.has(id)) { const b = await imagem(id, 'm').catch(() => null); if (b && !urls.has(id) && F.has(id)) urls.set(id, URL.createObjectURL(b)); }
        if (urls.has(id)) el.src = urls.get(id); else el.dataset.falhou = '1';
      })().finally(() => { buscando--; busca(); });
    }
  }
  const ligarMinis = raiz => raiz.querySelectorAll('img[data-mini]').forEach(el => { const u = urls.get(el.dataset.mini); if (u) el.src = u; else olho.observe(el); });
  const miniHTML = id => `<img data-mini="${esc(id)}" alt="">`;

  /* ---------- desenho ---------- */
  const visiveis = () => [...F.values()].filter(i => !i.del).sort((a, b) => b.data.at.localeCompare(a.data.at) || b.id.localeCompare(a.id));
  const dia = it => it.data.at.slice(0, 10);
  /* idade em [meses, dias] numa data; null sem nascimento; meses negativos = antes de nascer */
  function idadeEm(d) {
    if (!S.baby.birth) return null;
    if (d < S.baby.birth) return [-1, 0];
    const [a, m, x] = S.baby.birth.split('-').map(Number), [a2, m2] = d.split('-').map(Number), t = new Date(d + 'T00:00');
    let n = (a2 - a) * 12 + m2 - m; if (somaMeses(S.baby.birth, n) > t) n--;
    return [n, Math.round((t - somaMeses(S.baby.birth, n)) / DAY)];
  }
  const mesesTxt = n => n < 24 ? plural(n, 'mês', 'meses') : Math.floor(n / 12) + ' anos' + (n % 12 ? ' e ' + plural(n % 12, 'mês', 'meses') : '');
  function idadeTxt(d) {
    const i = idadeEm(d); if (!i) return '';
    if (i[0] < 0) return 'antes de nascer';
    if (!i[0]) return i[1] ? plural(i[1], 'dia', 'dias') : 'dia do nascimento';
    return mesesTxt(i[0]) + (i[1] ? ' e ' + plural(i[1], 'dia', 'dias') : '');
  }
  function grupo(d) {
    const i = idadeEm(d);
    if (!i) { const [a, m] = d.split('-'); return MESES[m - 1] + ' ' + a; }
    return i[0] < 0 ? 'Antes de nascer' : i[0] ? mesesTxt(i[0]) : 'Recém-nascido';
  }
  const tamanho = b => b < 1e6 ? '<1 MB' : Math.round(b / 1024 ** 2) + ' MB';

  /* ---------- foto do mês ---------- */
  /* meses completos na data; até 3 dias antes de completar já vale o mês seguinte */
  function mesDe(d) {
    const i = idadeEm(d); if (!i || i[0] < 0) return null;
    return (somaMeses(S.baby.birth, i[0] + 1) - new Date(d + 'T00:00')) / DAY <= 3.1 ? i[0] + 1 : i[0];
  }
  const fotoDoMes = n => visiveis().find(i => i.data.mes === n);
  async function marcarMes(id, n, liga) { // uma por mês: marcar uma desmarca a anterior
    for (const it of visiveis()) {
      const certo = it.id === id ? (liga ? n : undefined) : it.data.mes === n && liga ? undefined : it.data.mes;
      if (certo !== it.data.mes) await guardar({ ...it, data: { ...it.data, mes: certo }, pend: true, rev: it.rev + 1 });
    }
  }
  /* peso registrado mais perto da data, até 15 dias de distância */
  function pesoPerto(d) {
    const t = new Date(d + 'T12:00').getTime(); let m = null;
    for (const e of S.events) if (e.type === 'peso' && Math.abs(e.start - t) <= 15 * DAY && (!m || Math.abs(e.start - t) < Math.abs(m.start - t))) m = e;
    return m ? String(m.kg).replace('.', ',') + ' kg' : '';
  }
  function mesesHTML() {
    const agora = mesDe(toLocalInput(Date.now()).slice(0, 10)); if (agora == null) return '';
    let h = '';
    for (let n = agora; n >= 0; n--) {
      const it = fotoDoMes(n), nome = n ? mesesTxt(n) : 'Recém-nascido';
      h += it ? `<button class="mes" data-foto="${esc(it.id)}" aria-label="Foto do mês: ${nome}"><span class="foto">${miniHTML(it.id)}</span><b>${nome}</b><span>${pesoPerto(dia(it)) || '&nbsp;'}</span></button>`
        : `<button class="mes" data-foto-mes="${n}" aria-label="Escolher a foto de ${nome}"><span class="foto vaga">+</span><b>${nome}</b><span>escolher</span></button>`;
    }
    return `<h2>Foto do mês</h2><div class="meses">${h}</div>`;
  }
  /* aviso na aba Hoje, na primeira semana depois de completar mês */
  const AVISO = 'rotina-bebe-foto-mes';
  function lembrete() {
    const i = carregou && idadeEm(toLocalInput(Date.now()).slice(0, 10));
    if (!i || i[0] < 1 || i[1] > 6 || fotoDoMes(i[0]) || localStorage.getItem(AVISO) === String(i[0])) return '';
    return `<div class="card"><b>${esc(S.baby.name || 'O bebê')} completou ${mesesTxt(i[0])}!</b><div class="sub">Que tal a foto do mês? No mesmo lugar e na mesma posição, fica mais fácil ver o quanto cresceu.</div>
      <div class="row"><button class="btn" data-foto-mes="${i[0]}">Escolher foto</button><button class="btn sec" data-foto-depois="${i[0]}">Agora não</button></div></div>`;
  }
  /* fotos de uma "Primeira vez" do Livro */
  const doLivro = k => `<div class="fotos-l">${visiveis().filter(i => i.data.liv === k).map(i => `<button class="foto" data-foto="${esc(i.id)}" aria-label="Foto de ${dataBR(dia(i))}">${miniHTML(i.id)}</button>`).join('')}
    <button class="chip" data-foto-liv="${esc(k)}">+ Foto</button></div>`;

  /* ---------- comparar duas fotos ---------- */
  function comparar() {
    const par = escolhidas.map(id => F.get(id)).filter(i => i && !i.del).sort((a, b) => a.data.at.localeCompare(b.data.at));
    escolhidas = null; renderFotos(); if (par.length < 2) return;
    abrirVisor();
    visor.innerHTML = `<div class="v-topo"><button class="redondo" data-visor="fechar" aria-label="Fechar">✕</button><div><b>Comparar</b></div></div>
      <div class="v-par">${par.map(i => { const d = dia(i), t = idadeTxt(d); return `<figure><img alt="Foto de ${dataBR(d)}"><figcaption><b>${t ? t[0].toUpperCase() + t.slice(1) : dataBR(d)}</b><span>${[t && dataBR(d), pesoPerto(d)].filter(Boolean).join(' · ')}</span></figcaption></figure>`; }).join('')}</div>`;
    visor.focus({ preventScroll: true });
    const v = visor;
    visor.querySelectorAll('figure img').forEach((img, k) => {
      const id = par[k].id; if (urls.has(id)) img.src = urls.get(id);
      imagem(id, 'g').catch(() => null).then(b => { if (b && visor === v && img.isConnected) { const u = URL.createObjectURL(b); img.onload = () => { if (img.src === u) URL.revokeObjectURL(u); }; img.src = u; } });
    });
  }

  /* redesenha as telas que mostram fotos */
  function redesenhar() {
    renderFotos();
    if (!carregou || !window.App) return;
    if ($('#tab-livro').classList.contains('active')) renderLivro();
    if ($('#tab-hoje').classList.contains('active')) renderHoje();
  }
  function renderFotos() {
    const tab = document.getElementById('tab-fotos'); if (!tab || !tab.classList.contains('active')) return;
    const its = visiveis(), pend = [...F.values()].filter(i => i.pend).length, nome = S.baby.name;
    const usado = its.reduce((s, i) => s + (i.data.sz || 0), 0);
    let h = topo(its.length ? plural(its.length, 'foto', 'fotos') : 'Crescimento', nome ? 'Fotos do ' + esc(nome) : 'Fotos do bebê', '',
      `<button class="redondo" data-tab="bebe" aria-label="Voltar para a aba Bebê">${ICO.voltar}</button>`);
    h += `<div class="card"><div class="row"><button class="btn" data-foto-add="galeria">Escolher fotos</button><button class="btn sec" data-foto-add="camera">Tirar foto</button></div>
      ${pend ? `<div class="sub" role="status">${pend === 1 ? '1 mudança esperando' : pend + ' mudanças esperando'} envio${erro ? ': ' + esc(erro) : db ? '…' : '. Entre na sua conta, na aba Bebê, para o outro celular receber.'}</div>` :
        erro ? `<div class="sub" role="status">⚠ ${esc(erro)}</div>` : ''}</div>`;
    if (its.length) h += mesesHTML();
    if (its.length > 1) h += `<div class="barra-c"><span class="sub" role="status">${escolhidas ? (escolhidas.length ? 'Toque na segunda foto' : 'Toque em duas fotos') : ''}</span><button class="chip${escolhidas ? ' on' : ''}" data-foto-comparar>${escolhidas ? 'Cancelar' : 'Comparar duas fotos'}</button></div>`;
    let g = null;
    for (const it of its) {
      const t = grupo(dia(it));
      if (t !== g) { h += `${g == null ? '' : '</div>'}<h2>${t}</h2><div class="grade-f">`; g = t; }
      h += `<button class="foto${escolhidas && escolhidas.includes(it.id) ? ' sel' : ''}" data-foto="${esc(it.id)}"${escolhidas ? ` aria-pressed="${escolhidas.includes(it.id)}"` : ''} aria-label="Foto de ${dataBR(dia(it))}${it.data.cap ? ': ' + esc(it.data.cap) : ''}">${miniHTML(it.id)}${it.pend ? '<i class="espera" title="Esperando envio">↑</i>' : ''}</button>`;
    }
    h += g == null ? `<div class="card empty">Nenhuma foto ainda. Que tal começar pela de hoje?</div>` : '</div>';
    h += `<div class="note" style="margin-top:16px">${usado ? `Usando ${tamanho(usado)} de 1 GB${usado > COTA * .8 ? '. ⚠ O espaço gratuito está acabando' : ''}. ` : ''}O app guarda cópias reduzidas e sem a localização, só para quem tem login. Elas não substituem o iCloud ou o Google Fotos: guarde os originais lá. O backup do app não inclui as fotos.</div>`;
    if (h === ultimoHTML && tab.firstChild) return; // evita piscar as fotos quando nada mudou
    ultimoHTML = h; tab.innerHTML = h; ligarMinis(tab);
  }

  /* ---------- conferir data e legenda (fotos novas ou edição) ---------- */
  function conferir(lista, edicao) {
    const semData = lista.filter(x => !x.certa).length;
    openSheet(`<h3>${edicao ? 'Editar foto' : 'Conferir ' + (lista.length > 1 ? 'as fotos' : 'a foto')}</h3>` +
      (semData && !edicao ? `<div class="note">${plural(semData, 'foto veio sem a data em que foi tirada', 'fotos vieram sem a data em que foram tiradas')}. Confira ${semData > 1 ? 'as marcadas' : 'a marcada'} com ⚠.</div>` : '') +
      lista.map(({ it, certa }) => `<div class="confere" data-id="${esc(it.id)}">${miniHTML(it.id)}<div>
        <label>Data ${certa || edicao ? '' : '⚠'}<input type="date" data-c="at" value="${dia(it)}"></label>
        <label>Legenda<input data-c="cap" maxlength="300" placeholder="opcional" value="${esc(it.data.cap)}"></label></div></div>`).join('') +
      `<button class="btn" data-foto-salvar>Salvar</button>`);
    const sh = $('#sheet'); sh.scrollTop = 0; ligarMinis(sh);
    sh.querySelector('[data-foto-salvar]').onclick = async () => {
      const linhas = [...sh.querySelectorAll('.confere')].map(l => ({ id: l.dataset.id, d: l.querySelector('[data-c=at]').value, cap: l.querySelector('[data-c=cap]').value.trim() }));
      if (linhas.some(l => !l.d)) return toast('Informe a data');
      closeSheet();
      for (const { id, d, cap } of linhas) {
        const it = F.get(id); if (!it || it.del) continue; // apagada no outro celular
        const data = { ...it.data, at: d + it.data.at.slice(10), cap: cap || undefined };
        if (JSON.stringify(data) !== JSON.stringify(it.data)) await guardar({ ...it, data, pend: true, rev: it.rev + 1 });
      }
      redesenhar(); if (edicao) mostrar(edicao); toast('Salvo'); enviar();
    };
  }
  async function apagar(id) {
    if (!confirm('Apagar esta foto dos dois celulares? Não dá para desfazer.')) return;
    const it = F.get(id), v = visiveis(), i = v.findIndex(x => x.id === id), prox = v[i + 1] || v[i - 1];
    if (it) await guardar({ ...it, del: true, pend: true, rev: it.rev + 1 });
    soltar(id); redesenhar(); toast('Foto apagada');
    prox ? mostrar(prox.id) : fechar();
    enviar();
  }

  /* ---------- tela cheia ---------- */
  let visor = null, atual = null, urlG = null, blobG = null, volta = null;
  function abrirVisor() {
    if (!visor) {
      volta = document.activeElement?.dataset?.foto;
      visor = document.createElement('div'); visor.className = 'visor'; visor.tabIndex = -1; visor.setAttribute('role', 'dialog'); visor.setAttribute('aria-modal', 'true'); visor.setAttribute('aria-label', 'Foto');
      document.body.append(visor); document.documentElement.classList.add('com-visor');
      let x0 = null, y0 = 0;
      visor.addEventListener('touchstart', e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
      visor.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) passar(dx < 0 ? 1 : -1); });
    }
    atual = blobG = null; if (urlG) URL.revokeObjectURL(urlG); urlG = null;
  }
  function mostrar(id) {
    const v = visiveis(), i = v.findIndex(x => x.id === id); if (i < 0) return fechar();
    const it = v[i], id2 = idadeTxt(dia(it)), n = it.data.mes ?? mesDe(dia(it));
    abrirVisor(); atual = id;
    visor.innerHTML = `<div class="v-topo"><button class="redondo" data-visor="fechar" aria-label="Fechar">✕</button>
        <div><b>${id2 ? id2[0].toUpperCase() + id2.slice(1) : dataBR(dia(it))}</b><span>${id2 ? dataBR(dia(it)) : ''}${it.data.by ? (id2 ? ' · ' : '') + 'por ' + esc(it.data.by) : ''}</span></div>
        ${n == null ? '' : `<button class="v-mes" data-visor="mes" data-n="${n}" aria-pressed="${it.data.mes != null}">${it.data.mes != null ? '★' : '☆'} Foto do mês</button>`}</div>
      <div class="v-foto"><img alt="${esc(it.data.cap || 'Foto de ' + dataBR(dia(it)))}">
        ${i ? `<button class="redondo ant" data-visor="ant" aria-label="Foto mais nova">${ICO.voltar}</button>` : ''}${v[i + 1] ? `<button class="redondo prox" data-visor="prox" aria-label="Foto mais antiga">${ICO.avancar}</button>` : ''}</div>
      ${it.data.cap ? `<p>${esc(it.data.cap)}</p>` : ''}<div class="v-aviso" role="status"></div>
      <div class="v-acoes"><button data-visor="share">Compartilhar</button><button data-visor="editar">Editar</button><button data-visor="apagar">Apagar</button></div>`;
    visor.focus({ preventScroll: true });
    const img = visor.querySelector('.v-foto img');
    if (urls.has(id)) img.src = urls.get(id);
    imagem(id, 'g').catch(() => null).then(b => {
      if (atual !== id || !img.isConnected) return;
      if (!b) { visor.querySelector('.v-aviso').textContent = 'Foto completa indisponível agora. Confira a internet e se você entrou na conta.'; return; }
      blobG = b; urlG = URL.createObjectURL(b); img.src = urlG;
    });
  }
  function passar(n) { if (!atual) return; const v = visiveis(), alvo = v[v.findIndex(x => x.id === atual) + n]; if (alvo) mostrar(alvo.id); }
  function fechar() {
    if (!visor) return;
    visor.remove(); visor = atual = blobG = null; if (urlG) URL.revokeObjectURL(urlG); urlG = null;
    document.documentElement.classList.remove('com-visor');
    if (volta) document.querySelector(`[data-foto="${CSS.escape(volta)}"]`)?.focus({ preventScroll: true });
  }
  async function compartilhar() {
    if (!blobG) return toast('Espere a foto carregar');
    const nome = `foto-${dia(F.get(atual))}.jpg`, file = new File([blobG], nome, { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast('Não consegui compartilhar'); }
    } else download(nome, blobG, 'image/jpeg');
  }

  /* ---------- eventos ---------- */
  function escolher(camera, extra) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.id = 'foto-file'; inp.className = 'hidden';
    if (camera) inp.capture = 'environment'; else inp.multiple = !extra || extra.mes == null;
    document.getElementById('foto-file')?.remove(); document.body.append(inp); // o Safari pode descartar um campo fora da página
    inp.onchange = () => { const fs = [...inp.files]; inp.remove(); if (fs.length) adicionar(fs, extra); };
    inp.click();
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-foto-add], [data-foto], [data-foto-mes], [data-foto-liv], [data-foto-depois], [data-foto-comparar], [data-visor]'); if (!b) return;
    const d = b.dataset;
    if (d.fotoAdd) return escolher(d.fotoAdd === 'camera');
    if (d.fotoMes) return escolher(false, { mes: +d.fotoMes });
    if (d.fotoLiv) { const i = lerLivro(d.fotoLiv) || {}; return escolher(false, { liv: d.fotoLiv, cap: i.oque, quando: i.data }); }
    if (d.fotoDepois) { localStorage.setItem(AVISO, d.fotoDepois); return renderHoje(); }
    if ('fotoComparar' in d) { escolhidas = escolhidas ? null : []; return renderFotos(); }
    if (d.foto && escolhidas && b.closest('.grade-f')) {
      escolhidas = escolhidas.includes(d.foto) ? escolhidas.filter(x => x !== d.foto) : [...escolhidas, d.foto];
      return escolhidas.length === 2 ? comparar() : renderFotos();
    }
    if (d.foto) return mostrar(d.foto);
    if (d.visor === 'mes') { const id = atual, liga = F.get(id).data.mes == null;
      return marcarMes(id, +d.n, liga).then(() => { redesenhar(); if (atual === id) mostrar(id); toast(liga ? 'Marcada como foto do mês: ' + (+d.n ? mesesTxt(+d.n) : 'recém-nascido') : 'Não é mais a foto do mês'); enviar(); }); }
    if (d.visor === 'fechar') return fechar();
    if (d.visor === 'ant') return passar(-1);
    if (d.visor === 'prox') return passar(1);
    if (d.visor === 'share') return compartilhar();
    if (d.visor === 'apagar') return apagar(atual);
    if (d.visor === 'editar') return conferir([{ it: F.get(atual) }], atual);
  });
  document.addEventListener('keydown', ev => {
    if (!visor || !$('#sheet').classList.contains('hidden')) return;
    if (ev.key === 'Escape') fechar(); else if (ev.key === 'ArrowLeft') passar(-1); else if (ev.key === 'ArrowRight') passar(1);
  });

  window.renderFotos = renderFotos;
  window.Fotos = { sync, sair, lembrete, doLivro, ligar: ligarMinis };
})();
