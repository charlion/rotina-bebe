'use strict';
/* Aparência: temas, ícones e a ilustração do topo.
   Carregado no <head>, antes do CSS desenhar, para o app já abrir na cor certa.
   As cores de cada tema ficam em styles.css ([data-tema="..."]); aqui ficam o nome e o desenho.
   A escolha é de cada aparelho (localStorage) e não sincroniza. */
const TEMA_KEY = 'rotina-bebe-tema', TEMA_PADRAO = 'ceu';
const estrela = (x, y, r = 1.4, o = .9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity="${o}"/>`;
const chao = d => `<path d="${d}" style="fill:var(--bg)"/>`; // última camada na cor da página, emenda o topo com a tela
const nuvem = (x, y, s, o) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" fill-opacity="${o}">
  <path d="M0 30a15 15 0 0 1 4-29 22 22 0 0 1 41-6 17 17 0 0 1 26 11 12 12 0 0 1 3 24z"/></g>`;
const pinheiro = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0-44 11-26H6L16-11H9L20 4H-20L-9-11H-16L-6-26H-11Z"/>`;
const lua = (x, y, r, c) => `<path transform="translate(${x} ${y}) scale(${r / 24})" fill="${c}" d="M6-23A24 24 0 1 0 23 8 19 19 0 0 1 6-23Z"/>`;
const TEMAS = {
  ceu: { nome: 'Céu da manhã', topo: '#1f62a8', cena: () => `
    <circle cx="322" cy="44" r="38" fill="#ffd977" fill-opacity=".25"/><circle cx="322" cy="44" r="26" fill="#ffd977"/>
    ${nuvem(334, 48, .8, .95)}${nuvem(214, 40, .6, .5)}${nuvem(34, 52, .75, .4)}
    <path d="M0 98q30-26 66-10 28-26 64-4 34-22 66 2 36-20 66 2 34-22 70-2 30-14 68 4v40H0z" fill="#fff" fill-opacity=".45"/>
    ${chao('M0 112q40-24 80-6 36-20 76 0 40-20 84 0 36-20 78-2 40-16 82 6v20H0z')}` },
  sol: { nome: 'Pôr do sol', topo: '#7d2a57', cena: () => `
    <circle cx="300" cy="74" r="52" fill="#ffd08a" fill-opacity=".28"/><circle cx="300" cy="74" r="36" fill="#ffd9a0"/>
    <path d="M0 84 60 56l54 26 58-36 72 40 62-26 94 34v50H0z" fill="#a83a5c" fill-opacity=".75"/>
    <path d="M0 104q70-34 150-10t150-6 100 2v40H0z" fill="#7d2a57"/>${chao('M0 118q90-26 190-8t210-10v30H0z')}` },
  floresta: { nome: 'Floresta', topo: '#17493a', cena: () => `
    <circle cx="316" cy="36" r="20" fill="#f6e7b0"/>
    <path d="M0 92q80-46 170-16t230-22v80H0z" fill="#5fa37c"/>
    ${[[30, 92, .8], [58, 86, 1], [214, 84, .75], [344, 74, .85], [372, 74, 1.1]].map(a => pinheiro(...a, '#2c6f52')).join('')}
    <path d="M0 106q100-36 210-8t190-14v50H0z" fill="#235a43"/>${chao('M0 118q110-24 220-6t180-10v30H0z')}` },
  lavanda: { nome: 'Lavanda', topo: '#46358c', cena: () => `
    ${lua(326, 36, 22, '#fff3d1')}${estrela(262, 30)}${estrela(290, 62, 1.8)}${estrela(372, 18)}${estrela(200, 48, 1.2, .7)}
    <path d="M0 88q90-40 200-12t200-18v80H0z" fill="#a592e2"/><path d="M0 104q90-34 190-10t210-14v50H0z" fill="#6a55b8"/>
    ${[20, 48, 78, 300, 330, 362, 388].map((x, i) => `<g transform="translate(${x} ${i % 2 ? 98 : 102})"><path d="M0 16V-4" stroke="#3d7a5c" stroke-width="2"/>
      <ellipse cy="-4" rx="3.6" ry="4" fill="#d9ccff"/><ellipse cy="-10" rx="3.2" ry="4" fill="#d9ccff"/><ellipse cy="-16" rx="2.4" ry="4" fill="#d9ccff"/></g>`).join('')}
    ${chao('M0 118q100-22 200-6t200-10v30H0z')}` },
  mar: { nome: 'Fundo do mar', topo: '#06283a', cena: () => `
    <path d="M0 74q34-16 68 0t68 0 68 0 68 0 68 0 68 0v60H0z" fill="#177487"/>
    <g transform="translate(276 32)"><path d="M0 38C0 14 20 4 44 6c22 2 34 14 44 14 8 0 8-10 4-18 10 2 14 8 14 14 6-4 12-4 18 0-4 10-14 14-24 14-4 22-22 30-46 30H22C8 60 0 52 0 38Z" fill="#8fd9e6"/>
      <path d="M1 42c16 8 38 8 60 2-4 12-14 16-26 16H22C10 60 2 53 1 42Z" fill="#e6f8fb"/><circle cx="20" cy="32" r="3" fill="#06283a"/>
      <path d="M36-4c0-10-12-12-14-4M36-4c0-10 12-12 14-4M36 2v-8" fill="none" stroke="#bdeef5" stroke-width="3" stroke-linecap="round"/></g>
    <path d="M0 92q34-14 68 0t68 0 68 0 68 0 68 0 68 0v40H0z" fill="#0e4f60"/>${chao('M0 112q34-12 68 0t68 0 68 0 68 0 68 0 68 0v20H0z')}` },
  estrelas: { nome: 'Noite estrelada', topo: '#17132f', cena: () => `
    ${lua(322, 40, 26, '#ffe9b0')}${[[30, 60], [92, 40, 1.2, .6], [150, 66], [214, 34, 1.8], [248, 70, 1.2, .6], [276, 20], [374, 66], [386, 14, 1.8]].map(a => estrela(...a)).join('')}
    <path d="M0 92 70 58l50 24 70-36 76 42 54-20 80 30v50H0z" fill="#4a3b85"/><path d="M0 108q80-30 180-10t220-12v50H0z" fill="#2a2150"/>
    ${chao('M0 118q100-22 200-6t200-10v30H0z')}` },
};
const CENA_NOITE = `${lua(326, 44, 20, '#6b4526')}<path d="M0 104q90-28 190-8t210-12v50H0z" fill="#150d07"/>${chao('M0 118q100-22 200-6t200-10v30H0z')}`;
const temaAtual = () => { const t = localStorage.getItem(TEMA_KEY); return TEMAS[t] ? t : TEMA_PADRAO; };
const cenaSVG = (c, lado = 'xMid') => `<svg class="cena" viewBox="0 0 400 124" preserveAspectRatio="${lado}YMax slice" aria-hidden="true">${c}</svg>`;

/* ---------- modo noturno (preferência de cada aparelho, não sincroniza) ---------- */
const NIGHT_KEY = 'rotina-bebe-noite';
const nightPref = () => localStorage.getItem(NIGHT_KEY) || 'auto';
const isNight = () => { const p = nightPref(), h = new Date().getHours();
  return p === 'on' || (p === 'auto' && (h >= 19 || h < 7)); };
function applyTema() {
  const on = isNight(), t = temaAtual(), r = document.documentElement;
  r.dataset.tema = t; r.classList.toggle('noite', on);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = on ? '#000000' : TEMAS[t].topo;
}
applyTema();

/* topo ilustrado das telas; extra = conteúdo abaixo do título */
const topo = (sub, titulo, extra = '', botao = '') => `<header class="topo${extra ? ' alto' : ''}">
  ${cenaSVG(isNight() ? CENA_NOITE : TEMAS[temaAtual()].cena())}
  <div class="topo-txt"><div class="topo-l"><div><div class="sub">${sub}</div><h1>${titulo}</h1></div>${botao}</div>${extra}</div></header>`;

/* seletor de temas: cada botão usa data-tema para mostrar as próprias cores */
function temasHTML() {
  const at = temaAtual();
  return `<div class="temas">${Object.entries(TEMAS).map(([k, t]) =>
    `<button class="tema" data-tema="${k}" data-escolhe="${k}" aria-pressed="${k === at}"><span class="mini">${cenaSVG(t.cena(), 'xMax')}</span>
      <span class="tema-n">${t.nome}</span></button>`).join('')}</div>
    <div class="note">${isNight() ? (nightPref() === 'on' ? 'O modo noturno está em Sempre, então o tema só aparece quando ele for desligado.'
      : 'Agora o modo noturno está ligado. O tema aparece a partir das 7h.') + ' ' : ''}Vale só para este aparelho.</div>`;
}

/* ---------- ícones ---------- */
const svgIco = d => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  peitoE: svgIco('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="currentColor"/>'),
  peitoD: svgIco('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>'),
  mamadeira: svgIco('<path d="M10 5.5V4a2 2 0 0 1 4 0v1.5M7.5 5.5h9v3h-9zM8.5 8.5 7.5 11v8a2.5 2.5 0 0 0 2.5 2.5h4a2.5 2.5 0 0 0 2.5-2.5v-8l-1-2.5M7.5 13.5H11M7.5 17H11"/>'),
  sono: svgIco('<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>'),
  fralda: svgIco('<path d="M3 6.5h18v3.2c-4.5.3-7 3.3-7.3 7.8h-3.4C10 13 7.5 10 3 9.7z"/>'),
  peso: svgIco('<rect x="3.5" y="4" width="17" height="16.5" rx="4"/><path d="M8 10.5a5.5 5.5 0 0 1 8 0l-2 2h-4zM12 12l1-2.5"/>'),
  paleta: svgIco('<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.5.4-2.8 2-2.8H18a3 3 0 0 0 3-3C21 7 17 3 12 3z"/><path d="M7.5 12h.01M9.5 7.8h.01M14.5 7.5h.01"/>'),
};
