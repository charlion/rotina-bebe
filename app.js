'use strict';
/* Rotina do Bebê — fase 1 (dados salvos no próprio aparelho, em localStorage).
   Toda leitura/escrita passa por Store, para trocar por sincronização na nuvem depois. */

const KEY = 'rotina-bebe-v1';
const TYPES = {
  peito:     { label: 'Peito',     icon: ICO.peitoE, color: 'var(--peito)' },
  mamadeira: { label: 'Mamadeira', icon: ICO.mamadeira, color: 'var(--mamadeira)' },
  sono:      { label: 'Sono',      icon: ICO.sono, color: 'var(--sono)' },
  fralda:    { label: 'Fralda',    icon: ICO.fralda, color: 'var(--fralda)' },
  peso:      { label: 'Peso',      icon: ICO.peso, color: 'var(--peso)' },
};
const FRALDA = { xixi: 'Xixi', coco: 'Cocô', ambos: 'Xixi e cocô' };
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

const Store = {
  load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.events) return s; } catch (e) {}
    return { baby: { name: '', birth: '' }, events: [] };
  },
  save(s) { localStorage.setItem(KEY, JSON.stringify(s)); },
};
let S = Store.load();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/* commit: grava, detecta o que mudou (para a sincronização) e redesenha */
let snap = snapshot();
function snapshot() {
  const m = new Map(S.events.map(e => [e.id, JSON.stringify(e)]));
  m.set('__perfil', JSON.stringify(S.baby)); return m;
}
function commit() {
  S.events.sort((a, b) => b.start - a.start);
  S.pending = S.pending || [];
  const now = snapshot(), pend = new Set(S.pending);
  for (const [id, json] of now) if (snap.get(id) !== json) pend.add(id);
  for (const id of snap.keys()) if (!now.has(id)) pend.add(id);
  for (const e of S.events) if (pend.has(e.id) && !e.by && window.Sync && Sync.nome()) e.by = Sync.nome();
  S.pending = [...pend]; snap = snapshot();
  Store.save(S); render();
  if (window.Sync) Sync.push();
}

/* ---------- utilidades de tempo ---------- */
const pad = n => String(n).padStart(2, '0');
const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dur = ms => {
  const m = Math.max(0, Math.round(ms / MIN));
  return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? pad(m % 60) : '');
};
const clock = ms => { const s = Math.floor(ms / 1000); const h = Math.floor(s / 3600);
  return (h ? h + ':' : '') + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60); };
const toLocalInput = t => { const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16); };
const fromLocalInput = v => new Date(v).getTime();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DOW = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function ageText(birth) {
  if (!birth) return '';
  const b = new Date(birth + 'T00:00'), n = new Date();
  let months = (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth();
  if (n.getDate() < b.getDate()) months--;
  const ref = new Date(b); ref.setMonth(b.getMonth() + months);
  const days = Math.floor((startOfDay(n) - ref.getTime()) / DAY);
  if (months < 1) return days + (days === 1 ? ' dia' : ' dias');
  return months + (months === 1 ? ' mês' : ' meses') + (days ? ' e ' + days + (days === 1 ? ' dia' : ' dias') : '');
}

/* ---------- cálculos ---------- */
const isFeed = e => e.type === 'peito' || e.type === 'mamadeira';
const active = () => S.events.filter(e => (e.type === 'peito' || e.type === 'sono') && !e.end);
function overlap(e, a, b) { const end = e.end || Date.now(); return Math.max(0, Math.min(end, b) - Math.max(e.start, a)); }
function dayStats(d0) {
  const d1 = d0 + DAY, inDay = e => e.start >= d0 && e.start < d1;
  return {
    feeds: feedSessions(d0 - DAY).filter(x => x.start >= d0 && x.start < d1).length, // troca de peito = 1 mamada
    feedRecs: S.events.filter(e => isFeed(e) && inDay(e)).length, // registros, antes de juntar
    ml: S.events.filter(e => e.type === 'mamadeira' && inDay(e)).reduce((s, e) => s + (+e.ml || 0), 0),
    sleep: S.events.filter(e => e.type === 'sono').reduce((s, e) => s + overlap(e, d0, d1), 0),
    diapers: S.events.filter(e => e.type === 'fralda' && inDay(e)),
  };
}
function describe(e) {
  switch (e.type) {
    case 'peito': return 'Peito ' + (e.side === 'D' ? 'direito' : 'esquerdo');
    case 'mamadeira': return 'Mamadeira' + (e.ml ? ' · ' + e.ml + ' ml' : '');
    case 'sono': return e.end ? 'Dormiu' : 'Dormindo';
    case 'fralda': return 'Fralda · ' + (FRALDA[e.kind] || '').toLowerCase();
    case 'peso': return 'Peso · ' + String(e.kg).replace('.', ',') + ' kg';
  }
}

/* ---------- aprendizado: padrões tirados dos próprios registros ----------
   Tudo é calculado aqui no aparelho a partir dos registros (que vêm do Supabase).
   Recém-nascido ainda não tem ritmo dia/noite: por isso mostramos padrões do que
   já aconteceu e só liberamos a previsão de soneca com idade e dados suficientes. */
const LEARN_WINDOW = 3 * DAY;          // olha os últimos 3 dias (o recém-nascido muda rápido)
const SESSION_GAP = 20 * MIN;          // trocar de peito ou completar com mamadeira = mesma mamada
const LONG_FEED = 60 * MIN;            // mais que isso: provável "Parar" esquecido; também limita o agrupamento
const PREVISAO_IDADE_DIAS = 42;        // ~6 semanas
const PREVISAO_DIAS_SONO = 7;          // dias com sono registrado nos últimos 14
function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}
const isLongFeed = e => e.type === 'peito' && (e.end || Date.now()) - e.start > LONG_FEED;
/* Junta registros de peito/mamadeira próximos numa "mamada" só (início da primeira).
   Só junta o que começa até LONG_FEED depois do início dela: sem esse limite, um registro
   com "Parar" esquecido (ou uma sequência de mamadas curtas) engolia as mamadas seguintes. */
function feedSessions(since) {
  const feeds = S.events.filter(e => isFeed(e) && e.start >= since).sort((a, b) => a.start - b.start);
  const out = [];
  for (const e of feeds) {
    const cur = out[out.length - 1], end = Math.max(e.end || e.start, e.start);
    if (cur && e.start - cur.end <= SESSION_GAP && e.start - cur.start <= LONG_FEED) { cur.end = Math.max(cur.end, end); cur.items.push(e); }
    else out.push({ start: e.start, end, items: [e] });
  }
  return out;
}
function babyAgeDays() {
  if (!S.baby.birth) return null;
  return Math.floor((startOfDay(Date.now()) - new Date(S.baby.birth + 'T00:00').getTime()) / DAY);
}
function learn() {
  const now = Date.now(), since = now - LEARN_WINDOW;
  const sess = feedSessions(since - DAY).filter(x => x.start >= since);
  const gaps = [];
  for (let i = 1; i < sess.length; i++) gaps.push(sess[i].start - sess[i - 1].start);
  gaps.sort((a, b) => a - b);
  const sleeps = S.events.filter(e => e.type === 'sono' && e.end && e.start >= since).map(e => e.end - e.start).sort((a, b) => a - b);
  const day = now - DAY;
  const sleep24 = S.events.filter(e => e.type === 'sono').reduce((s, e) => s + overlap(e, day, now), 0);
  const longest24 = Math.max(0, ...S.events.filter(e => e.type === 'sono' && (e.end || now) > day).map(e => (e.end || now) - Math.max(e.start, day)));
  const feeds24 = feedSessions(day - DAY).filter(x => x.start >= day).length;
  const diasSono = new Set(S.events.filter(e => e.type === 'sono' && e.start >= now - 14 * DAY).map(e => startOfDay(e.start))).size;
  const first = S.events.length ? Math.min(...S.events.map(e => e.start)) : now;
  return {
    feedGap: gaps.length >= 3 ? { med: quantile(gaps, .5), lo: quantile(gaps, .25), hi: quantile(gaps, .75), n: gaps.length } : null,
    sleepBlock: sleeps.length >= 3 ? { med: quantile(sleeps, .5), n: sleeps.length } : null,
    sleep24, longest24, feeds24, diasSono,
    horasDeDados: (now - first) / HOUR, idade: babyAgeDays(),
  };
}
function learnCard(L) {
  const nome = esc(S.baby.name || 'bebê');
  let h = `<div class="card learn"><div class="sub">O que o app aprendeu sobre ${nome}</div>`;
  if (L.horasDeDados < 24) h += `<div class="note" style="margin-top:6px">Ainda aprendendo: com 24 h de registros os padrões começam a aparecer aqui.</div>`;
  h += `<div class="lgrid">
    <div><span>Intervalo entre mamadas (início a início)</span><b>${L.feedGap ? '~' + dur(L.feedGap.med) : '—'}</b>
      <em>${L.feedGap ? 'normalmente de ' + dur(L.feedGap.lo) + ' a ' + dur(L.feedGap.hi) : 'precisa de 4 mamadas'}</em></div>
    <div><span>Mamadas em 24 h</span><b>${L.feeds24}</b><em>últimas 24 horas</em></div>
    <div><span>Sono em 24 h</span><b>${dur(L.sleep24)}</b><em>maior bloco: ${dur(L.longest24)}</em></div>
    <div><span>Bloco de sono típico</span><b>${L.sleepBlock ? dur(L.sleepBlock.med) : '—'}</b>
      <em>${L.sleepBlock ? 'mediana de ' + L.sleepBlock.n + ' sonos' : 'precisa de 3 sonos'}</em></div></div>`;
  // previsão de soneca: só quando fizer sentido
  const faltaIdade = L.idade == null ? null : Math.max(0, PREVISAO_IDADE_DIAS - L.idade);
  const faltaDias = Math.max(0, PREVISAO_DIAS_SONO - L.diasSono);
  h += `<div class="note" style="margin-top:10px">`;
  if (L.idade == null) h += `Coloque a data de nascimento na aba Bebê para o app saber a idade. `;
  else if (faltaIdade || faltaDias) h += `Previsão de soneca: liberada com ~6 semanas de vida e 7 dias de sono registrados` +
    ` (faltam ${[faltaIdade ? faltaIdade + ' dias de idade' : '', faltaDias ? faltaDias + ' dias de registro' : ''].filter(Boolean).join(' e ')}). ` +
    `Antes disso o sono do recém-nascido ainda não tem ritmo dia/noite e é guiado pela fome. `;
  h += `Calculado só com o que foi registrado nos últimos 3 dias; mamadas com menos de 20 min de diferença contam como uma.</div>`;
  if (L.idade != null && L.idade < 30) h += `<div class="note">Referência: recém-nascidos costumam mamar 8 a 12 vezes em 24 h, em livre demanda. Siga a orientação do pediatra, não o relógio.</div>`;
  return h + `</div>`;
}

/* ---------- avisos de mudança de padrão ----------
   Compara as últimas 24 h com a média dos 5 dias anteriores e com mínimos por idade.
   Fontes: AAP e NHS (6+ fraldas molhadas/dia após a 1ª semana, 8+ mamadas/dia), NICE NG9
   (mamar 1/2 a 3/4 do habitual já é alerta), Seattle Children's (8 h sem urina).
   Os cortes são uma triagem conservadora, não um protocolo clínico validado.
   A família troca pouco a fralda, então nº de trocas < nº de xixis: por isso os avisos de
   xixi perguntam como está a fralda em vez de concluir que há pouco xixi.
   Respostas ficam em S.baby.avisos (sincroniza junto com o perfil). */
const AV_IDADE_MIN = 6, AV_XIXI = 6, AV_XIXI_GRAVE = 2, AV_MAMADAS = 8, AV_SEM_XIXI = 8 * HOUR;
const AV_QUEDA = .6;                   // 60% da média ou menos = queda de 40%
const AV_CALMA = 3 * DAY;              // "está tudo bem" silencia o mínimo por 3 dias; se piorar, só por 24 h
const isWet = e => e.type === 'fralda' && e.kind !== 'coco';
const isPoo = e => e.type === 'fralda' && e.kind !== 'xixi';

function windowCounts(end) {
  const a = end - DAY, ev = S.events.filter(e => e.start > a && e.start <= end);
  return { wet: ev.filter(isWet).length, poo: ev.filter(isPoo).length,
    feeds: feedSessions(a - DAY).filter(x => x.start > a && x.start <= end).length };
}
function patternAlerts(now = Date.now()) {
  const past = S.events.filter(e => e.start <= now);
  const first = past.length ? Math.min(...past.map(e => e.start)) : now;
  const idade = babyAgeDays() ?? Math.floor((now - first) / DAY);
  if (now - first < DAY || idade < AV_IDADE_MIN) return [];
  const cur = windowCounts(now), base = [];
  for (let i = 1; i <= 5; i++) {
    if (now - (i + 1) * DAY < first) break;
    const w = windowCounts(now - i * DAY);
    if (w.feeds >= 4 && w.wet + w.poo >= 1) base.push(w); // dia mal registrado não entra na média
  }
  const avg = k => base.length >= 3 ? base.reduce((t, w) => t + w[k], 0) / base.length : null;
  const m = { wet: avg('wet'), poo: avg('poo'), feeds: avg('feeds') };
  const caiu = k => m[k] != null && m[k] > 0 && cur[k] <= m[k] * AV_QUEDA;
  const resp = S.baby.avisos || {};
  const ans = (k, r, ms) => resp[k] && resp[k].r === r && now - resp[k].at < ms;
  const out = [], usaFralda = past.some(e => e.type === 'fralda' && now - e.start < 6 * DAY);
  const usaMamada = past.some(e => isFeed(e) && now - e.start < 6 * DAY);

  // xixi
  const lastWet = Math.max(0, ...past.filter(isWet).map(e => e.start));
  const conferida = resp.sem8h && resp.sem8h.r !== 'mal' ? resp.sem8h.at : 0;
  const seca = !ans('sem8h', 'falei', DAY) && ['sem8h', 'xixi'].some(k => ans(k, 'mal', DAY) && Math.floor(resp[k].at / MIN) * MIN > lastWet);
  const xixiCalmo = ans('sem8h', 'falei', DAY) || ans('xixi', 'bem', cur.wet <= AV_XIXI_GRAVE || caiu('wet') ? DAY : AV_CALMA);
  const poucoXixi = usaFralda && (cur.wet < AV_XIXI || caiu('wet')) && !xixiCalmo;
  // mamadas
  const mamaMal = ans('mamadas', 'mal', DAY);
  const mamaCalmo = ans('mamadas', 'bem', caiu('feeds') ? DAY : AV_CALMA);
  const poucaMamada = usaMamada && ((idade < 30 && cur.feeds < AV_MAMADAS) || caiu('feeds')) && !mamaCalmo;

  if (seca) out.push({ k: 'xixi', tipo: 'seca' });
  else if (usaFralda && now - Math.max(lastWet, conferida, first) >= AV_SEM_XIXI)
    out.push({ k: 'sem8h', tipo: 'sem8h', desde: lastWet ? now - lastWet : null });
  else if (poucoXixi) out.push({ k: 'xixi', tipo: 'xixi', n: cur.wet, media: m.wet, caiu: caiu('wet') });
  if (mamaMal) out.push({ k: 'mamadas', tipo: 'mamaMal' });
  else if (poucaMamada) out.push({ k: 'mamadas', tipo: 'mamadas', n: cur.feeds, media: m.feeds, caiu: caiu('feeds'),
    junto: caiu('feeds') && caiu('wet') && !xixiCalmo,
    longa: past.find(e => isLongFeed(e) && (e.end || now) > now - DAY) });
  // cocô
  if (ans('coco', 'mal', DAY)) out.push({ k: 'coco', tipo: 'liquido' });
  else if (m.poo != null && cur.poo >= 2 * m.poo && cur.poo >= m.poo + 3 && !ans('coco', 'bem', DAY))
    out.push({ k: 'coco', tipo: 'coco', n: cur.poo, media: m.poo });
  return out;
}
function alertCards() {
  const list = patternAlerts(); if (!list.length) return '';
  const nome = esc(S.baby.name || 'o bebê'), n1 = v => v.toFixed(1).replace('.', ',');
  const b = (k, r, txt) => `<button class="btn sec" data-aviso="${k}" data-r="${r}">${txt}</button>`;
  const falta = tipo => `<button class="btn sec" data-falta="${tipo}">Faltou registrar</button>`;
  const media = a => a.media != null ? ` A média dos dias anteriores é ${n1(a.media)}.` : '';
  const vezes = (n, um, varios) => n === 0 ? `Nenhuma ${um} registrada` : n === 1 ? `1 ${um} registrada` : `${n} ${varios} registradas`;
  const LIGUE = 'Ligue para o pediatra agora';
  const card = {
    seca: a => [LIGUE, 'Fralda seca ou pouco molhada pode ser desidratação. Enquanto isso, continue oferecendo o leite. Este aviso some quando uma fralda com xixi for registrada.',
      falta('fralda') + b('sem8h', 'falei', 'Já falei com o pediatra')],
    sem8h: a => ['Veja a fralda agora', `${a.desde ? `Última fralda com xixi registrada há ${dur(a.desde)}.` : 'Nenhuma fralda com xixi registrada.'} Mesmo trocando menos vezes, ela já deveria estar molhada.`,
      b('sem8h', 'bem', 'Está molhada') + b('sem8h', 'mal', 'Está seca') + falta('fralda')],
    xixi: a => ['Como estão as fraldas?', `${vezes(a.n, 'fralda com xixi', 'fraldas com xixi')} nas últimas 24 h.${media(a)} A referência é 6 ou mais por dia, mas trocando menos vezes uma fralda cheia pode juntar vários xixis.`,
      b('xixi', 'bem', 'Vêm cheias e pesadas') + b('xixi', 'mal', 'Vêm secas ou pouco molhadas') + falta('fralda')],
    mamadas: a => [a.junto ? LIGUE : `${nome[0].toUpperCase() + nome.slice(1)} está mamando bem?`,
      `${vezes(a.n, 'mamada', 'mamadas')} nas últimas 24 h.${media(a)}` +
      (a.junto ? ' As fraldas com xixi também caíram. Se não faltou registrar, fale com o pediatra agora.' :
        (babyAgeDays() < 30 ? ' No primeiro mês, o esperado é 8 ou mais por dia.' : '') + ' Ofereça o peito ou a mamadeira.') +
      (a.longa ? ' Há uma mamada com mais de 1 hora: se esqueceram de tocar em Parar, corrija a duração e registre as que faltaram.' : ''),
      b('mamadas', 'bem', a.junto ? 'Já falei com o pediatra' : 'Está mamando bem') + (a.junto ? '' : b('mamadas', 'mal', 'Recusa ou está muito sonolento')) +
      falta('mamada') + (a.longa ? `<button class="btn sec" data-edit="${a.longa.id}">Corrigir duração</button>` : '')],
    mamaMal: a => [LIGUE, 'Recusar várias mamadas ou estar sonolento demais para mamar precisa de avaliação.', b('mamadas', 'bem', 'Já falei com o pediatra')],
    coco: a => ['O cocô está líquido?', `${vezes(a.n, 'fralda com cocô', 'fraldas com cocô')} nas últimas 24 h.${media(a)} Cocô mole e amarelo é normal em quem mama no peito. Líquido como água, com sangue ou muito diferente do habitual pode ser diarreia.`,
      b('coco', 'bem', 'Está como sempre') + b('coco', 'mal', 'Líquido ou diferente')],
    liquido: a => [LIGUE, `Com menos de 3 meses, diarreia precisa de orientação no mesmo dia.`, b('coco', 'bem', 'Já falei com o pediatra')],
  };
  const atraso = window.Sync && Sync.atrasada && Sync.atrasada();
  return list.map(a => { const [t, txt, btns] = card[a.tipo](a);
    return `<div class="card warn"><b>${t}</b><div class="sub">${txt}</div>${btns}</div>`; }).join('') +
    `<div class="note" style="margin:0 4px 14px">${atraso ? '⚠ Este celular não está sincronizado: podem faltar registros feitos no outro. ' : ''}Se ${nome} estiver mole, difícil de acordar, com febre ou dificuldade para respirar, procure atendimento agora, sem esperar o app. A falta de aviso não garante que está tudo bem.</div>`;
}

/* ---------- telas ---------- */
const $ = s => document.querySelector(s);
function render() { applyTema(); renderHoje(); renderSemana(); renderHistorico(); renderPeso(); renderBebe(); renderLivro(); renderFotos(); }

function renderHoje() {
  const now = Date.now(), today = dayStats(startOfDay(now));
  const last = S.events.find(isFeed);
  const name = S.baby.name || 'Bebê';
  const L = learn();
  // "Última mamada" conta a partir do FIM da última mamada terminada
  // (troca de peito / complemento com mamadeira em até 20 min = a mesma mamada).
  const feeding = active().some(e => e.type === 'peito');
  const done = feedSessions(last ? last.start - 2 * DAY : now).filter(x => x.items.every(e => e.end || e.type === 'mamadeira'));
  const ls = done[done.length - 1];
  let u = `<div class="ultima"><div class="sub">Última mamada</div>`;
  if (feeding) {
    u += `<div class="big">agora <small>mamando</small></div>
      ${ls ? `<div class="sub">a anterior terminou às ${hhmm(ls.end)}</div>` : ''}`;
  } else if (ls) {
    const ago = now - ls.end, lados = [...new Set(ls.items.map(e => describe(e).toLowerCase()))].join(' + ');
    u += `<div class="big">${ago < MIN ? '0 min' : dur(ago)} <small>atrás</small></div>
      <div class="sub">terminou às ${hhmm(ls.end)}${ls.end > ls.start ? ` · durou ${dur(ls.end - ls.start)}` : ''}</div>
      <div class="sub">${esc(lados)}</div>`;
  } else u += `<div class="big">—</div><div class="sub">Nenhuma mamada registrada ainda</div>`;
  let h = topo(esc(name) + (S.baby.birth ? ' · ' + ageText(S.baby.birth) : ''), isNight() ? 'Esta noite' : 'Hoje', u + `</div>`,
    `<button class="redondo" data-temas aria-label="Mudar o tema do aplicativo">${ICO.paleta}</button>`);

  for (const e of active()) {
    h += `<div class="card timer"><div><div class="t" data-timer="${e.start}">${clock(now - e.start)}</div>
      <div class="sub">${e.type === 'sono' ? 'dormindo' : 'mamando no ' + describe(e).toLowerCase()} · começou ${hhmm(e.start)}</div></div>
      <button class="stopbtn" data-stop="${e.id}">Parar</button></div>`;
    if (isLongFeed(e)) h += `<div class="card warn"><b>Ainda está mamando?</b>
      <div class="sub">Esta mamada já passou de 1 hora. Se esqueceram de tocar em Parar, informe quanto tempo ela durou.</div>
      <button class="btn sec" data-edit="${e.id}">Corrigir duração</button></div>`;
  }
  h += `<div class="card quick">
    ${qbtn('peito-E', 'peito', 'Peito E')}${qbtn('peito-D', 'peito', 'Peito D')}
    ${qbtn('mamadeira', 'mamadeira', 'Mamadeira')}${qbtn('sono', 'sono', 'Sono')}${qbtn('fralda', 'fralda', 'Fralda')}</div>`;
  h += alertCards() + Fotos.lembrete();
  const xixi = today.diapers.filter(d => d.kind !== 'coco').length, coco = today.diapers.filter(d => d.kind !== 'xixi').length;
  h += `<div class="stats">
    <div class="card stat"><span><i class="dot" style="background:var(--peito)"></i>Mamadas</span><b>${today.feeds}</b>
      <span>${today.ml ? today.ml + ' ml' : 'hoje'}</span></div>
    <div class="card stat"><span><i class="dot" style="background:var(--sono)"></i>Sono</span><b>${dur(today.sleep)}</b><span>hoje</span></div>
    <div class="card stat"><span><i class="dot" style="background:var(--fralda)"></i>Fraldas</span><b>${today.diapers.length}</b>
      <span>${xixi} xixi · ${coco} cocô</span></div></div>`;
  h += learnCard(L);

  const d0 = startOfDay(now);
  const list = S.events.filter(e => e.start >= d0 || (!e.end && e.type === 'sono'));
  h += `<h2>Linha do dia <span class="sub">${list.length}</span></h2>` + eventList(list, 'Toque num botão acima para registrar.');
  const yest = S.events.filter(e => e.start >= d0 - DAY && e.start < d0);
  if (yest.length) h += `<h2>Ontem</h2>` + eventList(yest);
  $('#tab-hoje').innerHTML = h;
}
const qbtn = (act, type, label) =>
  `<button class="qbtn" data-quick="${act}"><i style="background:${TYPES[type].color}">${act === 'peito-D' ? ICO.peitoD : TYPES[type].icon}</i>${label}</button>`;

function eventList(list, emptyMsg = '') {
  if (!list.length) return `<div class="card empty">${emptyMsg}</div>`;
  return `<div class="card"><ul class="list">` + list.map(e => {
    const t = TYPES[e.type];
    const d = (e.type === 'peito' || e.type === 'sono') ? (e.end ? dur(e.end - e.start) : 'agora') : '';
    return `<li data-edit="${e.id}"><span class="hr">${hhmm(e.start)}</span>
      <span class="ic" style="background:${t.color}">${e.side === 'D' ? ICO.peitoD : t.icon}</span>
      <span class="lb">${esc(describe(e))}${(e.note || e.by) ? `<div class="sub">${esc([e.note, e.by && 'por ' + e.by].filter(Boolean).join(' · '))}</div>` : ''}</span>
      <span class="du">${e.end && isLongFeed(e) ? '⚠ ' : ''}${d}</span></li>`;
  }).join('') + `</ul></div>`;
}

function chart(values, color, fmt) {
  const max = Math.max(...values.map(v => v.v), 1);
  const two = values.some(v => v.sub != null); // segunda linha embaixo do dia
  return `<div class="chart${two ? ' two' : ''}">` + values.map(v =>
    `<div class="bar"><em>${fmt(v.v)}</em><div style="height:${(v.v / max) * (two ? 62 : 82)}%;background:${color}"></div><span>${v.l}</span>${v.sub == null ? '' : `<span>${v.sub}</span>`}</div>`
  ).join('') + `</div>`;
}
let semAtras = 0; // quantas semanas atrás a aba Semana está mostrando
function renderSemana() {
  const hoje = startOfDay(Date.now()), primeiro = S.events.reduce((a, e) => Math.min(a, e.start), Date.now());
  const t0 = hoje - semAtras * 7 * DAY, days = [], dm = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  for (let i = 6; i >= 0; i--) { const d = t0 - i * DAY; days.push({ d, s: dayStats(d), l: DOW[new Date(d).getDay()] }); }
  const full = days.filter(x => x.d < hoje && (x.s.feeds || x.s.diapers.length || x.s.sleep)); // dias completos com dados
  const avg = f => full.length ? (full.reduce((a, x) => a + f(x.s), 0) / full.length) : 0;
  const n1 = v => v.toFixed(1).replace('.', ',');
  let h = topo(semAtras ? 'Semanas anteriores' : 'Últimos 7 dias', 'Semana');
  h += `<div class="card nav"><button class="seta" data-sem="1" aria-label="Semana anterior"${days[0].d <= primeiro ? ' disabled' : ''}>${ICO.voltar}</button>
    <b>${dm(days[0].d)} a ${dm(t0)}</b><button class="seta" data-sem="-1" aria-label="Próxima semana"${semAtras ? '' : ' disabled'}>${ICO.avancar}</button></div>`;
  h += `<div class="card"><div class="sub">Mamadas por dia</div><div class="big">${n1(avg(s => s.feeds))} <small>em média</small></div>
    ${chart(days.map(x => ({ v: x.s.feeds, l: x.l, sub: x.s.feedRecs ? `(${x.s.feedRecs})` : '–' })), 'var(--peito)', v => v || '')}
    <div class="note">Entre parênteses, o total de registros de peito e mamadeira do dia. Troca de peito ou complemento logo em seguida conta como uma mamada só.</div></div>`;
  h += `<div class="card"><div class="sub">Sono por dia</div><div class="big">${n1(avg(s => s.sleep / HOUR))} <small>horas</small></div>
    ${chart(days.map(x => ({ v: x.s.sleep / HOUR, l: x.l })), 'var(--sono)', v => v ? n1(v) : '')}</div>`;
  h += `<div class="card"><div class="sub">Fraldas por dia</div><div class="big">${n1(avg(s => s.diapers.length))} <small>em média</small></div>
    ${chart(days.map(x => ({ v: x.s.diapers.length, l: x.l })), 'var(--fralda)', v => v || '')}</div>`;
  h += `<div class="card"><div class="sub">Mamadeira por dia</div>
    ${chart(days.map(x => ({ v: x.s.ml, l: x.l })), 'var(--mamadeira)', v => v ? v : '')}<div class="note">em ml</div></div>`;
  const pesos = S.events.filter(e => e.type === 'peso' && (!semAtras || e.start < t0 + DAY));
  if (pesos.length) {
    const [a, b] = pesos; const diff = b ? Math.round((a.kg - b.kg) * 1000) : 0;
    h += `<div class="card"><div class="sub">Peso</div><div class="big">${String(a.kg).replace('.', ',')} <small>kg</small></div>
      <div class="sub">${new Date(a.start).toLocaleDateString('pt-BR')}${b ? ` · ${diff >= 0 ? '+' : ''}${diff} g desde ${new Date(b.start).toLocaleDateString('pt-BR')}` : ''}</div></div>`;
  }
  h += `<div class="note">${semAtras ? 'A média considera só os dias com registros.' : 'A média considera só os 6 dias anteriores com registros (hoje ainda não terminou).'}</div>`;
  $('#tab-semana').innerHTML = h;
}

const SIGNS = [
  'Febre de 37,8 °C ou mais (axilar) em bebê com menos de 3 meses: procurar atendimento na hora.',
  'Respiração difícil, rápida, com gemido ou com as costelas afundando.',
  'Muito sonolento, mole ou difícil de acordar; ou choro que não para de jeito nenhum.',
  'Recusa várias mamadas seguidas.',
  'Menos fraldas molhadas que o normal (após a 1ª semana, menos de ~6 por dia), boca seca ou moleira afundada.',
  'Vômitos em jato ou repetidos, vômito verde, ou sangue nas fezes.',
  'Pele ou olhos amarelados, lábios arroxeados, ou manchas na pele que não somem ao apertar.',
  'Convulsão ou qualquer coisa que pareça grave: ligue para o SAMU (192).',
];
function renderBebe() {
  let h = topo('Seu bebê, seus dados', esc(S.baby.name) || 'Bebê');
  h += `<div class="card"><label>Nome</label><input id="b-name" value="${esc(S.baby.name)}" placeholder="Nome do bebê">
    <label>Nascimento</label><input id="b-birth" type="date" value="${esc(S.baby.birth)}">
    ${S.baby.birth ? `<div class="sub" style="margin-top:8px">${ageText(S.baby.birth)}</div>` : ''}
    <button class="btn" id="b-save">Salvar</button></div>`;
  h += `<button class="card abre-livro" data-tab="livro"><span class="ic">${ICO.livro}</span>
    <span class="lb"><b>${S.baby.name ? 'Livro do ' + esc(S.baby.name) : 'Livro do bebê'}</b><span class="sub">Nascimento, família, documentos, testes, vacinas, consultas e memórias</span></span>${ICO.avancar}</button>`;
  h += `<button class="card abre-livro" data-tab="fotos"><span class="ic">${ICO.foto}</span>
    <span class="lb"><b>${S.baby.name ? 'Fotos do ' + esc(S.baby.name) : 'Fotos do bebê'}</b><span class="sub">O crescimento mês a mês, só para a família</span></span>${ICO.avancar}</button>`;
  h += `<div class="card"><div class="sub">Peso</div><div class="row" style="align-items:end">
    <div><label>Peso (kg)</label><input id="p-kg" type="number" inputmode="decimal" step="0.01" placeholder="6,14"></div>
    <div><label>Data</label><input id="p-date" type="date" value="${toLocalInput(Date.now()).slice(0, 10)}"></div></div>
    <button class="btn sec" id="p-add">Registrar peso</button></div>`;
  h += `<h2>Tema</h2><div class="card">${temasHTML()}</div>`;
  h += `<h2>Sinais para falar com o pediatra</h2><div class="card"><ul class="signs">` +
    SIGNS.map(s => `<li>${s}</li>`).join('') +
    `</ul><div class="note">Lista de orientação geral, baseada em recomendações da Sociedade Brasileira de Pediatria e da American Academy of Pediatrics. Não substitui o pediatra: na dúvida, ligue para ele.</div></div>`;
  const np = nightPref();
  h += `<h2>Modo noturno</h2><div class="card"><div class="chips">${[['auto', 'Automático (19h–7h)'], ['on', 'Sempre'], ['off', 'Desligado']].map(([k, v]) =>
    `<button class="chip ${np === k ? 'on' : ''}" data-night="${k}">${v}</button>`).join('')}</div>
    <div class="note" style="margin-top:10px">Tela preta com letras âmbar e pouco brilho, para as mamadas da madrugada sem acordar ninguém. Vale só para este aparelho.</div></div>`;
  h += `<h2>Sincronização</h2><div class="card" id="sync-box">${window.Sync ? Sync.statusHTML() : ''}</div>`;
  h += `<h2>Backup</h2><div class="card"><div class="note">Uma cópia em arquivo, por segurança. Exporte de vez em quando.</div>
    <button class="btn sec" id="x-csv">Exportar planilha (CSV)</button>
    <button class="btn sec" id="x-json">Exportar backup</button>
    <button class="btn sec" id="x-import">Restaurar backup</button>
    <input type="file" id="x-file" accept="application/json,.json" class="hidden"></div>`;
  $('#tab-bebe').innerHTML = h;
}

/* ---------- ações ---------- */
function quick(act) {
  const now = Date.now();
  if (act.startsWith('peito')) {
    const side = act.slice(-1);
    const prev = active().filter(e => e.type === 'peito');
    prev.forEach(e => e.end = now); // troca de peito encerra o anterior
    S.events.push({ id: uid(), type: 'peito', side, start: now, end: null });
    commit();
    const long = prev.find(isLongFeed);
    if (long) editSheet(long, false);
    return;
  }
  if (act === 'sono') {
    const cur = active().find(e => e.type === 'sono');
    if (cur) { cur.end = now; toast('Acordou · dormiu ' + dur(now - cur.start)); }
    else S.events.push({ id: uid(), type: 'sono', start: now, end: null });
    return commit();
  }
  if (act === 'fralda') return openSheet(`<h3>Fralda</h3>` + Object.entries(FRALDA).map(([k, v]) =>
    `<button class="opt" data-fralda="${k}"><span class="ic" style="background:var(--fralda)">${ICO.fralda}</span>${v}<span class="sub" style="margin-left:auto">agora, ${hhmm(now)}</span></button>`).join(''));
  if (act === 'mamadeira') return editSheet({ type: 'mamadeira', start: now, ml: lastMl() }, true);
}
const lastMl = () => (S.events.find(e => e.type === 'mamadeira') || {}).ml || 120;

function editSheet(e, isNew) {
  const t = e.type;
  let h = `<h3>${isNew ? 'Novo registro' : 'Editar'} · ${TYPES[t].label}</h3>`;
  if (t === 'peito') h += `<label>Lado</label><div class="chips">${['E', 'D'].map(s =>
    `<button class="chip ${(e.side || 'E') === s ? 'on' : ''}" data-chip="side" data-v="${s}">${s === 'E' ? 'Esquerdo' : 'Direito'}</button>`).join('')}</div>`;
  if (t === 'fralda') h += `<label>Tipo</label><div class="chips">${Object.entries(FRALDA).map(([k, v]) =>
    `<button class="chip ${(e.kind || 'xixi') === k ? 'on' : ''}" data-chip="kind" data-v="${k}">${v}</button>`).join('')}</div>`;
  if (!isNew && isLongFeed(e)) h += `<div class="note">⚠ Esta mamada passou de 1 hora. Se esqueceram de tocar em Parar, corrija a duração abaixo.</div>`;
  h += `<label>${t === 'peso' ? 'Data' : 'Início'}</label><input id="f-start" type="datetime-local" value="${toLocalInput(e.start)}">`;
  if (t === 'peito' || t === 'sono') h += `<label>Duração (min)</label><input id="f-dur" type="number" inputmode="numeric" min="0"
    value="${e.end ? Math.round((e.end - e.start) / MIN) : ''}" placeholder="${e.end || isNew ? '' : 'em andamento'}">`;
  if (t === 'mamadeira') h += `<label>Quantidade (ml)</label><input id="f-ml" type="number" inputmode="numeric" min="0" step="5" value="${e.ml || ''}">`;
  if (t === 'peso') h += `<label>Peso (kg)</label><input id="f-kg" type="number" inputmode="decimal" step="0.01" value="${e.kg || ''}">`;
  h += `<label>Observação</label><input id="f-note" value="${esc(e.note)}" placeholder="opcional">`;
  h += `<button class="btn" id="f-save">Salvar</button>`;
  if (!isNew) h += `<button class="btn del" id="f-del">Apagar registro</button>`;
  openSheet(h);
  const sh = $('#sheet'), draft = { ...e };
  sh.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => {
    sh.querySelectorAll(`[data-chip="${b.dataset.chip}"]`).forEach(x => x.classList.remove('on'));
    b.classList.add('on'); draft[b.dataset.chip] = b.dataset.v;
  });
  $('#f-save').onclick = () => {
    const start = fromLocalInput($('#f-start').value);
    if (!start) return toast('Informe a hora');
    draft.start = start; draft.note = $('#f-note').value.trim();
    if (t === 'peito') draft.side = draft.side || 'E';
    if (t === 'fralda') draft.kind = draft.kind || 'xixi';
    if ($('#f-dur')) { const m = $('#f-dur').value; draft.end = m === '' ? (isNew ? start : null) : start + (+m) * MIN; }
    if ($('#f-ml')) draft.ml = +$('#f-ml').value || 0;
    if ($('#f-kg')) { draft.kg = parseFloat(String($('#f-kg').value).replace(',', '.')); if (!draft.kg) return toast('Informe o peso'); }
    if (isNew) S.events.push({ ...draft, id: uid() }); else Object.assign(S.events.find(x => x.id === e.id), draft);
    closeSheet(); commit(); toast('Salvo');
  };
  if (!isNew) $('#f-del').onclick = () => {
    if (!confirm('Apagar este registro?')) return;
    S.events = S.events.filter(x => x.id !== e.id); closeSheet(); commit(); toast('Apagado');
  };
}

function openSheet(html) { $('#sheet').innerHTML = html; $('#sheet').classList.remove('hidden'); $('#sheet-bg').classList.remove('hidden'); }
function closeSheet() { $('#sheet').classList.add('hidden'); $('#sheet-bg').classList.add('hidden'); }
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2200); }

function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportCSV() {
  const rows = [['data', 'inicio', 'fim', 'tipo', 'detalhe', 'duracao_min', 'ml', 'kg', 'observacao']];
  [...S.events].reverse().forEach(e => rows.push([
    new Date(e.start).toLocaleDateString('pt-BR'), hhmm(e.start), e.end ? hhmm(e.end) : '', TYPES[e.type].label,
    e.type === 'peito' ? (e.side === 'D' ? 'direito' : 'esquerdo') : e.type === 'fralda' ? FRALDA[e.kind] : '',
    e.end ? Math.round((e.end - e.start) / MIN) : '', e.ml || '', e.kg ? String(e.kg).replace('.', ',') : '', e.note || '']));
  download('rotina-bebe.csv', '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv');
}

/* ---------- eventos ---------- */
document.addEventListener('click', ev => {
  const el = ev.target.closest('button, li[data-edit]'); if (!el) return;
  if (el.dataset.tab) {
    document.querySelectorAll('.tabbar [data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === (['livro', 'fotos'].includes(el.dataset.tab) ? 'bebe' : el.dataset.tab)));
    document.querySelectorAll('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + el.dataset.tab));
    renderHistorico(); renderLivro(); renderFotos(); window.scrollTo(0, 0); return;
  }
  if (el.dataset.sem) { semAtras = Math.max(0, semAtras + +el.dataset.sem); return renderSemana(); }
  if (el.dataset.aviso) {
    S.baby.avisos = { ...S.baby.avisos, [el.dataset.aviso]: { r: el.dataset.r, at: Date.now() } };
    commit(); return toast('Resposta salva');
  }
  if (el.dataset.falta === 'fralda') return editSheet({ type: 'fralda', start: Date.now() }, true);
  if (el.id === 'fab' || el.dataset.falta) return openSheet(`<h3>Adicionar registro</h3>` + Object.entries(TYPES)
    .filter(([k]) => !el.dataset.falta || k === 'peito' || k === 'mamadeira').map(([k, t]) =>
    `<button class="opt" data-new="${k}"><span class="ic" style="background:${t.color}">${t.icon}</span>${t.label}</button>`).join('') +
    `<div class="note">Use para registrar algo que já aconteceu, com a hora certa.</div>`);
  if (el.dataset.new) return editSheet({ type: el.dataset.new, start: Date.now(), ml: lastMl() }, true);
  if (el.dataset.quick) return quick(el.dataset.quick);
  if (el.dataset.stop) { const e = S.events.find(x => x.id === el.dataset.stop); e.end = Date.now();
    toast((e.type === 'sono' ? 'Dormiu ' : 'Mamou ') + dur(e.end - e.start)); commit();
    if (isLongFeed(e)) editSheet(e, false); return; }
  if (el.dataset.fralda) { S.events.push({ id: uid(), type: 'fralda', kind: el.dataset.fralda, start: Date.now() });
    closeSheet(); commit(); return toast('Fralda registrada'); }
  if (el.dataset.edit) return editSheet(S.events.find(x => x.id === el.dataset.edit), false);
  if (el.id === 'b-save') { S.baby.name = $('#b-name').value.trim(); S.baby.birth = $('#b-birth').value; commit(); return toast('Salvo'); }
  if (el.id === 'p-add') { const kg = parseFloat(String($('#p-kg').value).replace(',', '.'));
    if (!kg) return toast('Informe o peso');
    S.events.push({ id: uid(), type: 'peso', kg, start: new Date($('#p-date').value + 'T12:00').getTime() });
    commit(); return toast('Peso registrado'); }
  if ('temas' in el.dataset) return openSheet(`<h3>Tema do aplicativo</h3>` + temasHTML());
  if (el.dataset.escolhe) {
    localStorage.setItem(TEMA_KEY, el.dataset.escolhe); render();
    if (!$('#sheet').classList.contains('hidden')) $('#sheet').innerHTML = `<h3>Tema do aplicativo</h3>` + temasHTML();
    return toast(isNight() ? 'Tema salvo. Aparece fora do modo noturno' : 'Tema: ' + TEMAS[el.dataset.escolhe].nome);
  }
  if (el.dataset.night) { localStorage.setItem(NIGHT_KEY, el.dataset.night); render(); return toast('Modo noturno: ' + el.textContent); }
  if (el.id === 'x-csv') return exportCSV();
  if (el.id === 'x-json') return download('rotina-bebe-backup.json', JSON.stringify(S, null, 1), 'application/json');
  if (el.id === 'x-import') return $('#x-file').click();
});
$('#sheet-bg').onclick = closeSheet;
document.addEventListener('change', async ev => {
  if (ev.target.id !== 'x-file' || !ev.target.files[0]) return;
  try {
    const data = JSON.parse(await ev.target.files[0].text());
    if (!Array.isArray(data.events)) throw new Error();
    if (!confirm(`Substituir os dados atuais por este backup (${data.events.length} registros)?`)) return;
    S = { baby: data.baby || { name: '', birth: '' }, events: data.events }; commit(); toast('Backup restaurado');
  } catch (e) { toast('Arquivo de backup inválido'); }
});

setInterval(() => {
  const timers = document.querySelectorAll('[data-timer]');
  timers.forEach(t => t.textContent = clock(Date.now() - +t.dataset.timer));
}, 1000);
setInterval(() => { if ($('#sheet').classList.contains('hidden')) render(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#sheet').classList.contains('hidden')) render(); });

window.App = { get S() { return S; }, set S(v) { S = v; }, commit, render, toast, openSheet, closeSheet, resetSnap: () => { snap = snapshot(); }, esc, hhmm };
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');
render();
