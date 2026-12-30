'use strict';
/* Livro do bebê: registro de nascimento e acompanhamento. Abre pela aba Bebê.
   Carregado antes do app.js; usa as funções dele (S, $, commit, openSheet...) só na hora de desenhar.
   Estrutura tirada da Caderneta da Criança (Ministério da Saúde e Curitiba), da Declaração de Nascido
   Vivo (Lei 12.662/2012) e dos livros de recordações. Nenhum dado da família fica neste arquivo.

   Os dados ficam em S.baby.livro, um mapa { chave: { v, at } }, e sincronizam com o perfil. "at" é a hora
   da última mudança: vale a mais recente de cada campo, então dois celulares podem preencher ao mesmo
   tempo. Apagar grava v = null (não remove a chave), para o outro celular ficar sabendo.
   Não mude as chaves já publicadas: os dados salvos dependem delas. */

const SN = ['Sim', 'Não'], TIPO_SANGUE = ['A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'];
/* campo: [chave, rótulo, tipo (padrão: texto), opções ou exemplo]. Rótulo sozinho = subtítulo. */
const pessoa = p => [[p + '.nome', 'Nome completo'], [p + '.nasc', 'Data de nascimento', 'date'], [p + '.natural', 'Cidade onde nasceu'],
  [p + '.prof', 'Profissão'], [p + '.sangue', 'Tipo sanguíneo', 'chips', TIPO_SANGUE], [p + '.tel', 'Telefone', 'tel']];
const teste = (k, nome) => [[nome], [k + '.data', 'Data', 'date'], [k + '.res', 'Resultado', 'chips', ['Normal', 'Repetir', 'Alterado', 'Aguardando']], [k + '.obs', 'Observação']];
const LIVRO = [
  { id: 'ident', nome: 'Identificação', campos: [
    ['id.nome', 'Nome completo'], ['@birth', 'Data de nascimento', 'date'], ['id.sexo', 'Sexo', 'chips', ['Masculino', 'Feminino']],
    ['id.cidade', 'Cidade e estado onde nasceu'], ['id.cor', 'Raça/cor', 'chips', ['Branca', 'Preta', 'Parda', 'Amarela', 'Indígena']],
    ['Documentos'], ['id.dnv', 'Nº da Declaração de Nascido Vivo (DNV)'], ['id.certidao', 'Matrícula da certidão de nascimento'],
    ['id.cartorio', 'Cartório'], ['id.registro', 'Data do registro', 'date'], ['id.cpf', 'CPF'], ['id.sus', 'Cartão Nacional de Saúde (SUS)'],
    ['Atendimento'], ['id.plano', 'Plano de saúde'], ['id.planon', 'Nº da carteirinha'], ['id.ubs', 'Unidade Básica de Saúde (UBS)'],
    ['id.pediatra', 'Pediatra que acompanha'], ['id.pediatratel', 'Telefone do pediatra', 'tel'], ['id.alergias', 'Alergias', 'area']] },
  { id: 'familia', nome: 'Família', campos: [
    ['Mãe'], ...pessoa('mae'), ['Pai'], ...pessoa('pai'),
    ['Avós maternos'], ['av.ma', 'Avó'], ['av.mo', 'Avô'], ['Avós paternos'], ['av.pa', 'Avó'], ['av.po', 'Avô'],
    ['Mais família'], ['fam.irmaos', 'Irmãos', 'area'], ['fam.padrinhos', 'Padrinhos', 'area'], ['fam.saude', 'Doenças importantes na família', 'area']] },
  { id: 'gravidez', nome: 'Gravidez', campos: [
    ['gr.tipo', 'Gravidez', 'chips', ['Única', 'Gêmeos ou mais']], ['gr.obst', 'Obstetra do pré-natal'], ['gr.local', 'Onde fez o pré-natal'],
    ['gr.consultas', 'Número de consultas', 'num'], ['gr.dum', 'Data da última menstruação', 'date'], ['gr.dpp', 'Data prevista do parto', 'date'],
    ['gr.exames', 'Exames e sorologias', 'area', 'Ex.: sífilis, HIV, hepatite B, toxoplasmose, estreptococo B'],
    ['gr.vacinas', 'Vacinas na gravidez', 'area', 'Ex.: dTpa, VSR, gripe'], ['gr.interc', 'Intercorrências e medicamentos', 'area'],
    ['gr.descoberta', 'Como descobrimos a gravidez', 'area']] },
  { id: 'parto', nome: 'Nascimento', campos: [
    ['pa.hosp', 'Hospital ou maternidade'], ['pa.cidade', 'Cidade do hospital'], ['pa.hora', 'Hora do nascimento', 'time'],
    ['pa.tipo', 'Tipo de parto', 'chips', ['Normal', 'Cesárea', 'Fórceps ou vácuo']], ['pa.apres', 'Apresentação', 'chips', ['Cefálica', 'Pélvica', 'Outra']],
    ['pa.semanas', 'Idade gestacional', 'text', 'Ex.: 39 semanas e 2 dias'],
    ['Equipe'], ['pa.obst', 'Obstetra'], ['pa.crm', 'CRM do obstetra'], ['pa.ped', 'Pediatra ou neonatologista'], ['pa.anest', 'Anestesista'],
    ['pa.enf', 'Enfermagem ou doula'], ['pa.acomp', 'Acompanhante no parto'],
    ['Medidas ao nascer'], ['@peso', 'Peso (kg)', 'dec'], ['pa.comp', 'Comprimento (cm)', 'dec'], ['pa.pc', 'Perímetro cefálico (cm)', 'dec'], ['pa.pt', 'Perímetro torácico (cm)', 'dec'],
    ['pa.apgar1', 'Apgar no 1º minuto', 'num'], ['pa.apgar5', 'Apgar no 5º minuto', 'num'], ['pa.apgar10', 'Apgar no 10º minuto', 'num'],
    ['pa.sangue', 'Tipo sanguíneo do bebê', 'chips', TIPO_SANGUE],
    ['Primeiras horas'], ['pa.pele', 'Contato pele a pele', 'chips', SN], ['pa.mamou', 'Mamou na 1ª hora', 'chips', SN], ['pa.vitk', 'Vitamina K', 'chips', SN],
    ['pa.interc', 'Intercorrências', 'area'],
    ['Alta'], ['pa.alta', 'Data da alta', 'date'], ['pa.altapeso', 'Peso na alta (kg)', 'dec'], ['pa.altaobs', 'Orientações da alta', 'area']] },
  { id: 'testes', nome: 'Testes de triagem', campos: [
    ...teste('te.pe', 'Teste do pezinho'), ...teste('te.or', 'Teste da orelhinha'), ...teste('te.ol', 'Teste do olhinho'),
    ...teste('te.co', 'Teste do coraçãozinho'), ...teste('te.li', 'Teste da linguinha'), ...teste('te.qu', 'Quadril (Ortolani)')] },
  { id: 'vacinas', nome: 'Vacinas', vacinas: true },
  { id: 'consultas', nome: 'Consultas', lista: 'con', novo: 'Adicionar consulta', vazio: 'Nenhuma consulta anotada ainda.', titulo: 'Consulta',
    item: [['data', 'Data', 'date'], ['prof', 'Profissional'], ['local', 'Local'], ['motivo', 'Motivo'], ['comp', 'Comprimento (cm)', 'dec'],
      ['pc', 'Perímetro cefálico (cm)', 'dec'], ['orient', 'Orientações e receitas', 'area'], ['prox', 'Próxima consulta', 'date']] },
  { id: 'primeiras', nome: 'Primeiras vezes', lista: 'pri', novo: 'Adicionar momento', vazio: 'Primeiro banho, primeiro sorriso, primeiro dente…', titulo: 'Primeira vez',
    item: [['oque', 'O que aconteceu', 'sugere', ['Primeiro banho', 'Primeiro passeio', 'Primeiro sorriso', 'Rolou sozinho', 'Sentou sozinho', 'Primeiro dente',
      'Primeira papinha', 'Engatinhou', 'Ficou em pé', 'Primeira palavra', 'Primeiros passos']], ['data', 'Data', 'date'], ['obs', 'Como foi', 'area']] },
  { id: 'memorias', nome: 'Memórias', campos: [
    ['me.escolha', 'Por que escolhemos este nome', 'area'], ['me.dia', 'Como foi o dia do nascimento', 'area'], ['me.parece', 'Com quem parece', 'text'],
    ['me.visitas', 'Primeiras visitas', 'area'], ['me.roupa', 'A primeira roupinha', 'text'], ['me.mae', 'Carta da mãe', 'area'], ['me.pai', 'Carta do pai', 'area']] },
];

/* Calendário Nacional de Vacinação da criança (SUS), Instrução Normativa 2026: [meses, [[chave, vacina, dose]]].
   Até os 4 anos. Ao atualizar o calendário, mantenha as chaves das doses que continuam. */
const VACINAS = [
  [0, [['bcg', 'BCG', 'dose única'], ['hepb0', 'Hepatite B', 'ao nascer']]],
  [2, [['penta1', 'Pentavalente', '1ª dose'], ['vip1', 'Poliomielite (VIP)', '1ª dose'], ['rota1', 'Rotavírus', '1ª dose'], ['pneumo1', 'Pneumocócica', '1ª dose']]],
  [3, [['menc1', 'Meningocócica C', '1ª dose']]],
  [4, [['penta2', 'Pentavalente', '2ª dose'], ['vip2', 'Poliomielite (VIP)', '2ª dose'], ['rota2', 'Rotavírus', '2ª dose'], ['pneumo2', 'Pneumocócica', '2ª dose']]],
  [5, [['menc2', 'Meningocócica C', '2ª dose']]],
  [6, [['penta3', 'Pentavalente', '3ª dose'], ['vip3', 'Poliomielite (VIP)', '3ª dose'], ['gripe1', 'Gripe (influenza)', '1ª dose'], ['covid1', 'Covid-19', '1ª dose']]],
  [7, [['gripe2', 'Gripe (influenza)', '2ª dose, 30 dias após a 1ª'], ['covid2', 'Covid-19', '2ª dose']]],
  [9, [['fa1', 'Febre amarela', '1ª dose'], ['covid3', 'Covid-19', '3ª dose, se for Pfizer']]],
  [12, [['scr1', 'Tríplice viral', '1ª dose'], ['pneumor', 'Pneumocócica', 'reforço'], ['acwy', 'Meningocócica ACWY', 'reforço']]],
  [15, [['scr2', 'Tríplice viral', '2ª dose'], ['varic1', 'Varicela', '1ª dose'], ['hepa', 'Hepatite A', 'dose única'], ['dtp1', 'DTP', '1º reforço'], ['vipr', 'Poliomielite (VIP)', 'reforço']]],
  [48, [['dtp2', 'DTP', '2º reforço'], ['vipr2', 'Poliomielite (VIP)', '2º reforço'], ['varic2', 'Varicela', '2ª dose'], ['fa2', 'Febre amarela', 'reforço']]],
];
const VAC_ITEM = [['data', 'Data em que tomou', 'date'], ['local', 'Local'], ['lote', 'Lote'], ['prof', 'Quem aplicou'], ['obs', 'Reação ou observação', 'area']];
const VAC_OUTRA = [['nome', 'Vacina e dose'], ...VAC_ITEM];

const livroAbertos = new Set();
let livroSujo = false; // formulário aberto com algo digitado e não salvo

/* ---------- dados ---------- */
/* junta dois livros campo a campo: vale a mudança mais recente. Chaves em ordem fixa, para comparar por texto. */
function juntaLivro(a, b) {
  if (!a && !b) return undefined;
  a = a || {}; b = b || {}; const out = {};
  for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    const x = !b[k] || (a[k] && a[k].at > b[k].at) ? a[k] : b[k];
    out[k] = { v: x.v, at: x.at };
  }
  return out;
}
const livroTemNovo = (local, remoto) => Object.keys(local || {}).some(k => !(remoto || {})[k] || local[k].at > remoto[k].at);

const pesoNasc = () => S.baby.birth ? S.events.find(e => e.type === 'peso' && startOfDay(e.start) === new Date(S.baby.birth + 'T00:00').getTime()) : null;
function lerLivro(k) {
  if (k === '@birth') return S.baby.birth || '';
  if (k === '@peso') return (pesoNasc() || {}).kg || '';
  return ((S.baby.livro || {})[k] || {}).v ?? '';
}
function gravarLivro(k, v) {
  if (k === '@birth') { S.baby.birth = v; return; }
  if (k === '@peso') { // o peso ao nascer é uma pesagem comum: aparece também na aba Peso
    const e = pesoNasc();
    if (!v) { if (e) S.events = S.events.filter(x => x !== e); }
    else if (e) e.kg = v;
    else S.events.push({ id: uid(), type: 'peso', kg: v, start: new Date(S.baby.birth + 'T12:00').getTime() });
    return;
  }
  const l = S.baby.livro = { ...S.baby.livro };
  l[k] = { v: v === '' ? null : v, at: Math.max(Date.now(), ((l[k] || {}).at || 0) + 1) };
}
/* itens de lista (consultas, primeiras vezes, outras vacinas): uma chave por item, com um objeto dentro */
const itensLivro = pre => Object.entries(S.baby.livro || {}).filter(([k, x]) => k.startsWith(pre + ':') && x.v)
  .map(([k, x]) => ({ k, ...x.v })).sort((a, b) => (b.data || '').localeCompare(a.data || ''));

/* ---------- desenho ---------- */
const dataBR = v => String(v).split('-').reverse().join('/');
const valorTxt = (v, tipo) => tipo === 'date' ? dataBR(v) : tipo === 'dec' ? String(v).replace('.', ',') : String(v);
const soCampos = c => c.campos.filter(f => f.length > 1);
function somaMeses(iso, n) { // último dia do mês quando o dia não existe (31/12 + 2 meses = 28/02)
  const [a, m, d] = iso.split('-').map(Number), fim = new Date(a, m + n, 0).getDate();
  return new Date(a, m - 1 + n, Math.min(d, fim));
}
const idadeVac = m => m === 0 ? 'Ao nascer' : m < 24 ? m + ' meses' : m / 12 + ' anos';

function progresso(c) {
  if (c.vacinas) { const t = VACINAS.flatMap(g => g[1]); return [t.filter(x => lerLivro('vac:' + x[0])).length, t.length]; }
  if (c.lista) return [itensLivro(c.lista).length, null];
  const f = soCampos(c); return [f.filter(x => lerLivro(x[0]) !== '').length, f.length];
}
function corpoCampos(c) {
  let h = '', sub = '';
  for (const [k, rot, tipo] of c.campos) {
    if (!rot) { sub = k; continue; }
    const v = lerLivro(k); if (v === '') continue;
    if (sub) { h += `<h4>${sub}</h4>`; sub = ''; }
    h += `<div class="campo"><span>${rot}</span><b>${esc(valorTxt(v, tipo))}</b></div>`;
  }
  return (h || `<div class="sub">Nada preenchido ainda. Todos os campos são opcionais.</div>`) +
    `<button class="btn sec" data-livro-editar="${c.id}">${h ? 'Editar' : 'Preencher'}</button>`;
}
function corpoLista(c) {
  const its = itensLivro(c.lista);
  return (its.length ? `<ul class="list">` + its.map(i => {
    const sub = [i.motivo, i.local, i.comp && valorTxt(i.comp, 'dec') + ' cm', i.pc && 'PC ' + valorTxt(i.pc, 'dec') + ' cm', i.orient, i.obs, i.prox && 'próxima em ' + dataBR(i.prox)].filter(Boolean).join(' · ');
    return `<li><button class="linha-l" data-livro-item="${esc(i.k)}"><span class="lb">${esc(i.oque || i.prof || c.titulo)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</span>
      <span class="du">${i.data ? dataBR(i.data) : ''}</span></button>${c.lista === 'pri' ? Fotos.doLivro(i.k) : ''}</li>`; }).join('') + `</ul>` : `<div class="sub">${c.vazio}</div>`) +
    `<button class="btn sec" data-livro-item="${c.lista}:">${c.novo}</button>`;
}
function corpoVacinas() {
  const nasc = S.baby.birth, linha = (k, nome, dose, v) => `<li><button class="linha-l" data-livro-item="${esc(k)}"><i class="marca${v ? ' ok' : ''}">${v ? '✓' : ''}</i>
    <span class="lb">${esc(nome)}${dose ? `<span class="sub">${esc(dose)}</span>` : ''}</span><span class="du">${v ? (v.data ? dataBR(v.data) : 'tomou') : ''}</span></button></li>`;
  let h = nasc ? '' : `<div class="note">Coloque a data de nascimento em Identificação para ver as datas previstas.</div>`;
  for (const [m, vs] of VACINAS) h += `<h4>${idadeVac(m)}${nasc && m ? ` <span class="sub">a partir de ${somaMeses(nasc, m).toLocaleDateString('pt-BR')}</span>` : ''}</h4>
    <ul class="list">${vs.map(([k, n, d]) => linha('vac:' + k, n, d, lerLivro('vac:' + k))).join('')}</ul>`;
  const outras = itensLivro('vax');
  if (outras.length) h += `<h4>Outras vacinas</h4><ul class="list">${outras.map(o => linha(o.k, o.nome || 'Vacina', '', o)).join('')}</ul>`;
  return h + `<button class="btn sec" data-livro-item="vax:">Adicionar outra vacina</button>
    <div class="note" style="margin-top:10px">Calendário do SUS de 2026, até os 4 anos. A gripe é anual depois das primeiras doses. Prematuros e alguns casos seguem outro esquema, e o calendário muda: confirme com a UBS ou o pediatra. Este registro não substitui a caderneta oficial.</div>`;
}
function renderLivro() {
  const tab = $('#tab-livro'); if (!tab.classList.contains('active')) return;
  const nome = S.baby.name;
  let h = topo(esc(lerLivro('id.nome') || nome) || 'Registro de nascimento', nome ? 'Livro do ' + esc(nome) : 'Livro do bebê', '',
    `<button class="redondo" data-tab="bebe" aria-label="Voltar para a aba Bebê">${ICO.voltar}</button>`);
  h += LIVRO.map(c => {
    const [n, t] = progresso(c), ab = livroAbertos.has(c.id);
    return `<div class="card dia${ab ? ' aberto' : ''}"><button data-livro-cap="${c.id}" aria-expanded="${ab}">
      <span class="lb"><b>${c.nome}</b><span class="sub">${t == null ? plural(n, 'anotação', 'anotações') : n + ' de ' + t}</span></span>${ICO.avancar}</button>
      ${ab ? `<div class="cap">${c.vacinas ? corpoVacinas() : c.lista ? corpoLista(c) : corpoCampos(c)}</div>` : ''}</div>`;
  }).join('');
  h += `<div class="note">Estes dados ficam só nos celulares da família e na conta de vocês, com login. O arquivo de backup também os inclui: guarde-o em lugar seguro.</div>`;
  tab.innerHTML = h; Fotos.ligar(tab);
}

/* ---------- formulários ---------- */
function campoHTML([k, rot, tipo = 'text', op], v, i) {
  if (!rot) return `<h4>${k}</h4>`;
  const id = 'lv' + i, at = `id="${id}" data-k="${k}" data-t="${tipo}"`, dica = typeof op === 'string' ? ` placeholder="${esc(op)}"` : '';
  if (tipo === 'chips') return `<label id="${id}">${rot}</label><div class="chips" role="group" aria-labelledby="${id}" data-k="${k}" data-t="chips" data-v="${esc(v)}">${op.map(o =>
    `<button class="chip ${v === o ? 'on' : ''}" aria-pressed="${v === o}" data-livro-chip="${o}">${o}</button>`).join('')}</div>`;
  if (tipo === 'area') return `<label for="${id}">${rot}</label><textarea ${at} rows="3"${dica}>${esc(v)}</textarea>`;
  if (tipo === 'sugere') return `<label for="${id}">${rot}</label><input ${at} value="${esc(v)}"><div class="chips sugere">${op.map(o => `<button class="chip" data-livro-sugere="${o}">${o}</button>`).join('')}</div>`;
  const html = { date: 'type="date"', time: 'type="time"', tel: 'type="tel"', num: 'inputmode="numeric"', dec: 'inputmode="decimal"' }[tipo] || '';
  return `<label for="${id}">${rot}</label><input ${at} ${html}${dica} autocomplete="off" value="${esc(tipo === 'dec' ? valorTxt(v, 'dec') : v)}">`;
}
/* lê o formulário: { chave: valor }, ou null se algum número não for válido */
function lerForm(sh) {
  const out = {};
  for (const el of sh.querySelectorAll('[data-k]')) {
    const { k, t } = el.dataset; let v = t === 'chips' ? el.dataset.v : el.value.trim();
    if (v && (t === 'num' || t === 'dec')) {
      v = Number(v.replace(',', '.'));
      if (!(v >= 0) || (t === 'num' && !Number.isInteger(v))) { el.focus(); toast('Confira o número digitado'); return null; }
    }
    out[k] = v;
  }
  return out;
}
function formLivro(titulo, campos, ler, salvar, apagar) {
  openSheet(`<h3>${titulo}</h3>` + campos.map((f, i) => campoHTML(f, f[1] ? ler(f[0]) : '', i)).join('') +
    `<button class="btn" data-livro-salvar>Salvar</button>` + (apagar ? `<button class="btn del" data-livro-apagar>Apagar</button>` : ''));
  const sh = $('#sheet'); sh.scrollTop = 0; livroSujo = false;
  const antes = lerForm(sh);
  sh.querySelector('[data-livro-salvar]').onclick = () => {
    const f = lerForm(sh); if (!f) return;
    // só o que mudou: não passa por cima do que o outro celular preencheu enquanto este estava aberto
    const mudou = Object.keys(f).filter(k => f[k] !== antes[k]);
    if (mudou.length && salvar(f, mudou) === false) return;
    fechaForm(); if (mudou.length) { commit(); toast('Salvo'); }
  };
  if (apagar) sh.querySelector('[data-livro-apagar]').onclick = () => { if (confirm('Apagar esta anotação?')) { apagar(); fechaForm(); commit(); toast('Apagado'); } };
}
function fechaForm() { livroSujo = false; closeSheet(); }

function editarCapitulo(c) {
  formLivro(c.nome, c.campos, lerLivro, (f, mudou) => {
    if (mudou.includes('@birth')) gravarLivro('@birth', f['@birth']);
    if (mudou.includes('@peso')) {
      if (!S.baby.birth) { toast('Coloque antes a data de nascimento, em Identificação'); return false; }
      if (f['@peso'] && (f['@peso'] < .3 || f['@peso'] > 8)) { toast('Confira o peso: use kg, como 3,25'); return false; }
    }
    mudou.filter(k => k !== '@birth').forEach(k => gravarLivro(k, f[k]));
  });
}
function editarItem(chave) {
  const [pre, id] = chave.split(':'), c = LIVRO.find(x => x.lista === pre);
  const dose = pre === 'vac' && VACINAS.flatMap(g => g[1]).find(x => x[0] === id);
  const k = id ? chave : pre + ':' + uid(), v = id && lerLivro(k) || null;
  const campos = c ? c.item : pre === 'vac' ? VAC_ITEM : VAC_OUTRA;
  const titulo = c ? c.titulo : dose ? `${dose[1]} · ${dose[2]}` : 'Outra vacina';
  formLivro(titulo, campos, f => (v || {})[f] ?? '', f => {
    if (c ? !f.data && !f.oque && !f.prof : !f.data || (pre === 'vax' && !f.nome)) { toast(pre === 'vax' ? 'Informe a vacina e a data' : pre === 'pri' ? 'Escreva o que aconteceu' : 'Informe a data'); return false; }
    gravarLivro(k, Object.fromEntries(Object.entries(f).filter(x => x[1] !== '')));
  }, v ? () => gravarLivro(k, '') : null);
}

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-livro-cap], [data-livro-editar], [data-livro-item], [data-livro-chip], [data-livro-sugere]'); if (!b) return;
  const d = b.dataset;
  if (d.livroCap) {
    if (!livroAbertos.delete(d.livroCap)) livroAbertos.add(d.livroCap);
    renderLivro(); return $(`[data-livro-cap="${d.livroCap}"]`).focus({ preventScroll: true });
  }
  if (d.livroEditar) return editarCapitulo(LIVRO.find(c => c.id === d.livroEditar));
  if (d.livroItem) return editarItem(d.livroItem);
  livroSujo = true;
  if (d.livroSugere) { b.parentElement.previousElementSibling.value = d.livroSugere; return; }
  const g = b.parentElement, tira = g.dataset.v === d.livroChip; // tocar de novo desmarca
  g.dataset.v = tira ? '' : d.livroChip;
  g.querySelectorAll('.chip').forEach(x => { const on = !tira && x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
});
document.addEventListener('input', ev => { if (ev.target.closest('#sheet') && $('#sheet [data-livro-salvar]')) livroSujo = true; });
/* tocar fora fecha a folha: com algo digitado, pergunta antes */
document.addEventListener('click', ev => {
  if (ev.target.id !== 'sheet-bg' || !livroSujo || !$('#sheet [data-livro-salvar]')) return;
  if (confirm('Sair sem salvar o que foi digitado?')) livroSujo = false; else ev.stopPropagation();
}, true);
