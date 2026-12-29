'use strict';
/* Aba Histórico: todos os registros, mês a mês, com o resumo de cada dia.
   Tocar num dia abre os registros dele; tocar num registro edita. */
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const HIST_TIPOS = { tudo: 'Tudo', mamadas: 'Mamadas', sono: 'Sono', fraldas: 'Fraldas', peso: 'Peso' };
const HIST_FILTRO = { tudo: () => true, mamadas: isFeedTipo, sono: e => e.type === 'sono', fraldas: e => e.type === 'fralda', peso: e => e.type === 'peso' };
function isFeedTipo(e) { return e.type === 'peito' || e.type === 'mamadeira'; }
let histMes = null, histTipo = 'tudo'; // histMes: início do mês mostrado; null = mês atual
const histAbertos = new Set();         // dias abertos (início do dia)

const inicioMes = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

/* só meses com registro (e o atual): as setas pulam os vazios */
function histMeses() {
  return [...new Set([inicioMes(Date.now()), ...S.events.map(e => inicioMes(e.start))])].sort((a, b) => a - b);
}
function resumoDia(d, evs) {
  const s = dayStats(d), xixi = s.diapers.filter(isWet).length, coco = s.diapers.filter(isPoo).length;
  const kg = evs.filter(e => e.type === 'peso').map(e => String(e.kg).replace('.', ',') + ' kg');
  const p = [];
  if (histTipo === 'mamadas' && s.feedRecs) p.push(plural(s.feeds, 'mamada', 'mamadas'), plural(s.feedRecs, 'registro', 'registros'));
  if (histTipo === 'tudo' && s.feeds) p.push(plural(s.feeds, 'mamada', 'mamadas'));
  if (histTipo === 'mamadas' && s.ml) p.push(s.ml + ' ml');
  if (histTipo === 'tudo' && s.sleep) p.push(dur(s.sleep) + ' de sono');
  if (histTipo === 'sono' && s.sleep) p.push(dur(s.sleep), plural(evs.filter(HIST_FILTRO.sono).length, 'sono', 'sonos'));
  if (histTipo === 'tudo' && s.diapers.length) p.push(plural(s.diapers.length, 'fralda', 'fraldas'));
  if (histTipo === 'fraldas' && s.diapers.length) p.push(plural(s.diapers.length, 'fralda', 'fraldas'), xixi + ' xixi', coco + ' cocô');
  if (histTipo === 'tudo' || histTipo === 'peso') p.push(...kg);
  return p.map(x => x.replace(/ /g, '\u00a0')).join(' · '); // quebra a linha só entre os itens
}

function renderHistorico() {
  const tab = $('#tab-historico');
  if (!tab.classList.contains('active')) return; // percorre tudo: só calcula quando está na tela
  const meses = histMeses();
  let i = histMes == null ? meses.indexOf(inicioMes(Date.now())) : meses.indexOf(histMes);
  if (i < 0) i = meses.indexOf(inicioMes(Date.now())); // o mês ficou sem registros
  const m = new Date(meses[i]), ano = m.getFullYear(), mes = m.getMonth();
  const seta = (alvo, txt, ico) => `<button class="seta" data-hist-mes="${alvo ?? ''}" aria-label="${txt}"${alvo == null ? ' disabled' : ''}>${ico}</button>`;

  const n = S.events.length, hoje = startOfDay(Date.now());
  const primeiro = n ? startOfDay(S.events.reduce((a, e) => Math.min(a, e.start), Infinity)) : hoje;
  const ultimo = Math.max(hoje, n ? startOfDay(S.events.reduce((a, e) => Math.max(a, e.start), 0)) : 0);
  let h = topo(n ? `${plural(n, 'registro', 'registros')} desde ${new Date(primeiro).toLocaleDateString('pt-BR')}` : 'Todos os registros', 'Histórico');
  h += `<div class="card"><div class="nav">${seta(meses[i - 1], 'Mês anterior', ICO.voltar)}<b>${MESES[mes]} ${ano}</b>${seta(meses[i + 1], 'Próximo mês', ICO.avancar)}</div>
    <div class="chips filtro">${Object.entries(HIST_TIPOS).map(([k, v]) =>
    `<button class="chip ${histTipo === k ? 'on' : ''}" data-hist-tipo="${k}" aria-pressed="${histTipo === k}">${v}</button>`).join('')}</div></div>`;

  const porDia = new Map();
  for (const e of S.events) if (inicioMes(e.start) === meses[i] && HIST_FILTRO[histTipo](e)) {
    const d = startOfDay(e.start); if (!porDia.has(d)) porDia.set(d, []); porDia.get(d).push(e);
  }
  let dias = '';
  for (let x = new Date(ano, mes + 1, 0).getDate(); x >= 1; x--) {
    const d = new Date(ano, mes, x).getTime(); if (d < primeiro || d > ultimo) continue;
    const evs = porDia.get(d) || [], txt = resumoDia(d, evs);
    if (!evs.length && histTipo === 'peso') continue;
    const nome = d === hoje ? 'Hoje' : DOW[new Date(d).getDay()], aberto = evs.length > 0 && histAbertos.has(d);
    dias += `<div class="card dia${aberto ? ' aberto' : ''}"><button data-hist-dia="${d}" aria-expanded="${aberto}"${evs.length ? '' : ' disabled'}>
      <span class="num"><b>${x}</b>${nome}</span><span class="lb">${txt || 'Sem registros'}</span>${evs.length ? ICO.avancar : ''}</button>
      ${aberto ? eventList(evs) : ''}</div>`;
  }
  h += dias || `<div class="card empty">Nenhum registro ${histTipo === 'peso' ? 'de peso ' : ''}neste mês.</div>`;
  h += `<div class="note">Toque num dia para ver os registros e num registro para corrigir. Um sono que passa da meia-noite aparece no dia em que começou, mas as horas são divididas entre os dois dias.</div>`;
  tab.innerHTML = h;
}

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-hist-mes], [data-hist-tipo], [data-hist-dia]'); if (!b) return;
  const { histMes: m, histTipo: t, histDia: d } = b.dataset;
  if (m) histMes = +m;
  if (t) histTipo = t;
  if (d && !histAbertos.delete(+d)) histAbertos.add(+d);
  renderHistorico();
  const foco = d ? `[data-hist-dia="${d}"]` : t ? `[data-hist-tipo="${t}"]` : `[aria-label="${b.getAttribute('aria-label')}"]`;
  $('#tab-historico ' + foco)?.focus({ preventScroll: true });
});
