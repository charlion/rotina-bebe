'use strict';
/* Aba Peso: evolução do peso sobre a curva da OMS.
   Carregado antes do app.js; usa as funções dele (S, $, DAY, editSheet...) só na hora de desenhar. */

/* OMS, Child Growth Standards, peso por idade, MENINOS, 0 a 24 meses: [idade em dias, L, M, S].
   Semanal até 13 semanas, mensal depois. Para menina é outra tabela. */
const OMS_MENINOS = [
  [0, 0.3487, 3.3464, 0.14602], [7, 0.2776, 3.4879, 0.14483], [14, 0.2581, 3.7529, 0.14142],
  [21, 0.2442, 4.0603, 0.13807], [28, 0.2331, 4.3671, 0.13497], [35, 0.2237, 4.659, 0.13215],
  [42, 0.2155, 4.9303, 0.1296], [49, 0.2081, 5.1817, 0.12729], [56, 0.2014, 5.4149, 0.1252],
  [63, 0.1952, 5.6319, 0.1233], [70, 0.1894, 5.8346, 0.12157], [77, 0.184, 6.0242, 0.12001],
  [84, 0.1789, 6.2019, 0.1186], [91, 0.174, 6.369, 0.11732], [122, 0.1553, 7.0023, 0.11316],
  [152, 0.1395, 7.5105, 0.1108], [183, 0.1257, 7.934, 0.10958], [213, 0.1134, 8.297, 0.10902],
  [244, 0.1021, 8.6151, 0.10882], [274, 0.0917, 8.9014, 0.10881], [304, 0.082, 9.1649, 0.10891],
  [335, 0.073, 9.4122, 0.10906], [365, 0.0644, 9.6479, 0.10925], [396, 0.0563, 9.8749, 0.10949],
  [426, 0.0487, 10.0953, 0.10976], [457, 0.0413, 10.3108, 0.11007], [487, 0.0343, 10.5228, 0.11041],
  [517, 0.0275, 10.7319, 0.11079], [548, 0.0211, 10.9385, 0.11119], [578, 0.0148, 11.143, 0.11164],
  [609, 0.0087, 11.3462, 0.11211], [639, 0.0029, 11.5486, 0.11261], [670, -0.0028, 11.7504, 0.11314],
  [700, -0.0083, 11.9514, 0.11369], [730, -0.0137, 12.1515, 0.11426]
];
const Z_P3 = -1.88079, Z_P15 = -1.03643;
const DIAS_RITMO = 3;                 // abaixo disso a oscilação da balança e da fralda pesa mais que o ganho
const DIAS_RECUPERAR = 14;            // prazo para voltar ao peso de nascimento
let pesoSel = null;                   // pesagem tocada no gráfico

function omsLMS(dias) {
  const T = OMS_MENINOS;
  if (dias < 0 || dias > T[T.length - 1][0]) return null;
  let i = 1; while (i < T.length - 1 && T[i][0] < dias) i++;
  const a = T[i - 1], b = T[i], f = (dias - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * f);
}
const lmsKg = ([L, M, s], z) => Math.abs(L) < 1e-6 ? M * Math.exp(s * z) : M * Math.pow(1 + L * s * z, 1 / L);
const omsKg = (dias, z) => lmsKg(omsLMS(dias), z);
/* percentil (0 a 100) de um peso na idade, ou null fora da faixa da tabela */
function omsPercentil(dias, kg) {
  const lms = omsLMS(dias); if (!lms) return null;
  const [L, M, s] = lms, z = Math.abs(L) < 1e-6 ? Math.log(kg / M) / s : (Math.pow(kg / M, L) - 1) / (L * s);
  // distribuição normal acumulada (Abramowitz & Stegun 26.2.17)
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const q = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) *
    t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return 100 * (z > 0 ? 1 - q : q);
}

const kgTxt = kg => String(kg).replace('.', ',') + ' kg';
const gTxt = g => (g > 0 ? '+' : g < 0 ? '−' : '') + Math.abs(g).toLocaleString('pt-BR') + ' g';
const dataTxt = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const idadeTxt = d => d === 0 ? 'ao nascer' : d < 91 ? d + (d === 1 ? ' dia' : ' dias') : Math.floor(d / 30.4375) + ' meses';

/* pesagens da mais antiga para a mais nova, com idade em dias (null sem data de nascimento) */
function pesagens() {
  const nasc = S.baby.birth ? new Date(S.baby.birth + 'T00:00').getTime() : null;
  return S.events.filter(e => e.type === 'peso' && e.kg > 0).sort((a, b) => a.start - b.start)
    .map(e => ({ id: e.id, kg: e.kg, start: e.start, note: e.note,
      idade: nasc == null ? null : Math.round((startOfDay(e.start) - nasc) / DAY) }));
}
const diasEntre = (a, b) => Math.round((startOfDay(b.start) - startOfDay(a.start)) / DAY);
const gramas = (a, b) => Math.round((b.kg - a.kg) * 1000);
/* ritmo: última pesagem contra a mais recente feita pelo menos DIAS_RITMO antes */
function ritmoPeso(ps) {
  const u = ps[ps.length - 1], ant = ps.filter(p => diasEntre(p, u) >= DIAS_RITMO).pop();
  if (!ant) return null;
  const dias = diasEntre(ant, u);
  return { gDia: Math.round(gramas(ant, u) / dias), desde: ant, dias };
}

function graficoPeso(ps) {
  const W = 340, H = 230, l = 30, r = 30, t = 10, b = 26;
  const comCurva = ps[0].idade != null && ps[ps.length - 1].idade <= 730;
  const xd = p => p.idade != null ? p.idade : diasEntre(ps[0], p);
  const xMax = Math.min(Math.max(28, Math.ceil(xd(ps[ps.length - 1]) * 1.15)), comCurva ? 730 : Infinity);
  const kgs = ps.map(p => p.kg);
  if (comCurva) kgs.push(omsKg(0, Z_P3), omsKg(xMax, -Z_P3));
  const passo = [.2, .5, 1, 2, 5].find(s => (Math.max(...kgs) - Math.min(...kgs)) / s <= 6) || 10;
  const y0 = Math.floor(Math.min(...kgs) / passo) * passo;
  const y1 = Math.max(Math.ceil(Math.max(...kgs) / passo) * passo, y0 + passo);
  const X = d => l + d / xMax * (W - l - r), Y = k => H - b - (k - y0) / (y1 - y0) * (H - t - b);
  const pt = (d, k) => X(d).toFixed(1) + ',' + Y(k).toFixed(1);
  let g = '';
  for (let k = y0; k <= y1 + 1e-6; k += passo) g += `<line class="grade" x1="${l}" x2="${W - r}" y1="${Y(k)}" y2="${Y(k)}"/>
    <text x="${l - 5}" y="${Y(k) + 4}" text-anchor="end">${k.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</text>`;
  const meses = xMax > 91, un = meses ? 30.4375 : 7, pu = [1, 2, 3, 4, 6, 12, 24].find(s => xMax / un / s <= 7) || 48;
  for (let i = 0; i * un <= xMax; i += pu) g += `<text x="${X(i * un)}" y="${H - 8}" text-anchor="middle">${i}</text>`;
  if (comCurva) {
    const ds = []; for (let i = 0; i <= 40; i++) ds.push(xMax * i / 40);
    const linha = z => ds.map(d => pt(d, omsKg(d, z)));
    const faixa = z => `<polygon class="faixa" points="${linha(z).concat(linha(-z).reverse()).join(' ')}"/>`;
    g += faixa(Z_P3) + faixa(Z_P15) + `<polyline class="media" points="${linha(0).join(' ')}"/>`;
    for (const [n, z] of [['P97', -Z_P3], ['P50', 0], ['P3', Z_P3]]) g += `<text x="${W - r + 4}" y="${Y(omsKg(xMax, z)) + 4}">${n}</text>`;
  }
  const sel = ps.find(p => p.id === pesoSel);
  const vis = ps.filter(p => xd(p) >= 0);
  g += `<polyline class="linha" points="${vis.map(p => pt(xd(p), p.kg)).join(' ')}"/>`;
  // áreas de toque primeiro, para não cobrirem o ponto vizinho
  for (const p of vis) g += `<circle class="alvo" data-peso="${esc(p.id)}" cx="${X(xd(p))}" cy="${Y(p.kg)}" r="16"/>`;
  for (const p of vis) g += `<circle class="ponto${p.id === pesoSel ? ' sel' : ''}" data-peso="${esc(p.id)}" cx="${X(xd(p))}" cy="${Y(p.kg)}" r="${p.id === pesoSel ? 6 : 4}"/>`;
  return `<div class="sub">Evolução (kg por ${meses ? 'mês' : 'semana'} ${ps[0].idade != null ? 'de vida' : 'desde a 1ª pesagem'})</div>
    <div class="pesosel">${sel ? `<b>${kgTxt(sel.kg)}</b> em ${dataTxt(sel.start)}${sel.idade != null ? ' · ' + idadeTxt(sel.idade) : ''}` : 'Toque num ponto para ver o valor.'}</div>
    <svg class="gpeso" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico do peso por idade. Os valores estão na lista de pesagens abaixo.">${g}</svg>`;
}

function renderPeso() {
  const ps = pesagens(), nome = esc(S.baby.name || 'Bebê');
  const novo = `<button class="btn sec" data-new="peso">Registrar peso</button>`;
  let h = `<div class="sub">${nome}</div><h1>Peso</h1>`;
  if (!ps.length) { $('#tab-peso').innerHTML = h + `<div class="card"><div class="empty">Nenhum peso registrado ainda.</div>${novo}</div>`; return; }

  const u = ps[ps.length - 1], nasc = ps.find(p => p.idade === 0), R = ritmoPeso(ps);
  const pc = u.idade == null ? null : omsPercentil(u.idade, u.kg);
  h += `<div class="card"><div class="sub">Último peso · ${dataTxt(u.start)}${u.idade >= 0 && u.idade != null ? ' · ' + idadeTxt(u.idade) : ''}</div>
    <div class="big">${String(u.kg).replace('.', ',')} <small>kg</small></div><div class="lgrid">`;
  if (nasc && nasc !== u) {
    const dg = gramas(nasc, u);
    h += `<div><span>Desde o nascimento</span><b>${gTxt(dg)}</b><em>${(dg / nasc.kg / 10).toFixed(1).replace('.', ',').replace('-', '−')}% · nasceu com ${kgTxt(nasc.kg)}</em></div>`;
  }
  h += `<div><span>Ritmo</span><b>${R ? gTxt(R.gDia) + '/dia' : '—'}</b>
    <em>${R ? `entre ${dataTxt(R.desde.start)} e ${dataTxt(u.start)}${R.desde.idade != null && R.desde.idade < 5 ? '; inclui a perda dos primeiros dias' : ''}` : `precisa de pesagens com ${DIAS_RITMO} dias de diferença`}</em></div>`;
  if (pc != null) h += `<div><span>Percentil OMS</span><b>${pc < 3 ? 'abaixo do 3' : pc > 97 ? 'acima do 97' : Math.round(pc)}</b>
    <em>${pc < 3 || pc > 97 ? 'fora da faixa mais comum' : `de 100 meninos da idade, ${Math.round(pc)} pesam menos`}</em></div>`;
  h += `</div></div>`;

  // Avisos: só os dois limites que as fontes tratam como motivo de avaliação
  if (nasc && nasc !== u && u.idade > 0) {
    const perda = -gramas(nasc, u) / nasc.kg / 10;
    if (perda > 10) h += `<div class="card warn"><b>Perdeu mais de 10% do peso de nascimento</b>
      <div class="sub">Confira se o peso foi digitado certo. Se foi, fale com o pediatra hoje.</div></div>`;
    else if (perda > 0 && u.idade >= DIAS_RECUPERAR) h += `<div class="card warn"><b>Ainda abaixo do peso de nascimento</b>
      <div class="sub">O esperado é recuperar em cerca de 2 semanas. Confira o registro e fale com o pediatra.</div></div>`;
    else if (perda > 0) h += `<div class="card"><div class="sub">Perder um pouco de peso nos primeiros dias é esperado. O normal é voltar ao peso de nascimento em até cerca de 2 semanas.</div></div>`;
  }

  h += `<div class="card">${graficoPeso(ps)}
    <div class="note">${u.idade == null ? 'Coloque a data de nascimento na aba Bebê para comparar com a curva da OMS.'
      : `<i class="dot" style="background:var(--peso)"></i>${nome} &nbsp; Faixa cinza: curva da OMS para meninos, do percentil 3 ao 97. A linha tracejada é o meio da curva (P50).`}</div></div>`;
  if (u.idade != null && !nasc) h += `<div class="card"><div class="sub">Falta o peso ao nascer. Com ele o app mostra quanto ${nome} ganhou desde o nascimento.</div>
    <button class="btn sec" id="p-nasc">Registrar peso ao nascer</button></div>`;
  h += novo;

  h += `<h2>Pesagens <span class="sub">${ps.length}</span></h2><div class="card"><ul class="list">` + ps.map((p, i) => {
    const a = ps[i - 1], d = a ? diasEntre(a, p) : 0;
    const sub = [p.idade != null && p.idade >= 0 && idadeTxt(p.idade), a && d >= DIAS_RITMO && gTxt(Math.round(gramas(a, p) / d)) + '/dia', p.note].filter(Boolean).join(' · ');
    return `<li data-edit="${esc(p.id)}"><span class="hr">${dataTxt(p.start)}</span><span class="lb">${kgTxt(p.kg)}${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</span>
      <span class="du">${a ? gTxt(gramas(a, p)) : ''}</span></li>`;
  }).reverse().join('') + `</ul></div>`;
  h += `<div class="note">${u.idade != null && u.idade < 91 ? 'Referência: depois da perda dos primeiros dias, o ganho costuma ser de 20 a 30 g por dia nos primeiros meses. ' : ''}` +
    `Use a mesma balança e o bebê sem roupa e sem fralda: a diferença entre balanças pode ser maior que o ganho de alguns dias. ` +
    `Um percentil baixo ou alto sozinho não é problema; o que importa é acompanhar a curva ao longo do tempo, com o pediatra.</div>`;
  $('#tab-peso').innerHTML = h;
}

document.addEventListener('click', ev => {
  const p = ev.target.closest('[data-peso]');
  if (p) { pesoSel = pesoSel === p.dataset.peso ? null : p.dataset.peso; return renderPeso(); }
  if (ev.target.closest('#p-nasc')) editSheet({ type: 'peso', start: new Date(S.baby.birth + 'T12:00').getTime() }, true);
});
