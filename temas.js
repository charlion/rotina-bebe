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
/* bichos e brinquedos: cabeça centrada em (0,0), corpo para baixo; o chão cobre a base */
const em = (x, y, s, d) => `<g transform="translate(${x} ${y}) scale(${s})">${d}</g>`;
const bola = (x, y, r, c, ry) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry || r}" fill="${c}"/>`;
const olhos = (d = 7, y = 0, c = '#2b1d16') => [-d, d].map(x => bola(x, y, 2.4, c) + bola(x + .8, y - .9, .8, '#fff')).join('');
const bochecha = (d = 12, y = 7) => [-d, d].map(x => `<circle cx="${x}" cy="${y}" r="3" fill="#ff7d7d" fill-opacity=".45"/>`).join('');
const traco = (d, c, w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const BICHO = {
  elefante: bola(0, 38, 21, '#8296ab', 24) + bola(-23, 0, 16, '#8296ab', 18) + bola(23, 0, 16, '#8296ab', 18) + bola(-23, 1, 10, '#e8b3b8', 12) + bola(23, 1, 10, '#e8b3b8', 12) +
    bola(0, 0, 19, '#9db0c4') + traco('M0 8v14q0 8 8 7', '#8296ab', 9) + olhos(8, -2) + bochecha(13, 6),
  leao: bola(0, 38, 17, '#eeb04d', 22) + Array.from({ length: 11 }, (_, i) => bola(20 * Math.cos(i * .5712), 20 * Math.sin(i * .5712), 8.5, '#a9541f')).join('') +
    bola(-13, -14, 6, '#eeb04d') + bola(13, -14, 6, '#eeb04d') + bola(0, 0, 18, '#f7c566') + bola(0, 8, 9, '#fff0cf', 7) + '<path d="M-3.5 4h7L0 8z" fill="#5b2c17"/>' + traco('M0 8v2q-3 3-5 1M0 10q3 3 5 1', '#5b2c17', 1.5) + olhos(8, -2),
  girafa: '<path d="M-9 6h18l6 90h-30z" fill="#f6cd74"/>' + bola(-3, 30, 4, '#b8692a', 5) + bola(5, 42, 4, '#b8692a', 5) + bola(-5, 55, 5, '#b8692a', 6) + bola(4, 22, 3, '#b8692a') +
    traco('M-6-14v-10M6-14v-10', '#b8692a', 3) + bola(-6, -25, 3.5, '#7a3f16') + bola(6, -25, 3.5, '#7a3f16') + bola(-19, -9, 8, '#f6cd74', 4) + bola(19, -9, 8, '#f6cd74', 4) +
    bola(0, -3, 14, '#f6cd74', 15) + bola(0, 8, 11, '#fbe6b8', 8) + bola(-4, 7, 1.3, '#7a3f16') + bola(4, 7, 1.3, '#7a3f16') + traco('M-3 11q3 2 6 0', '#7a3f16', 1.5) + olhos(8, -5),
  raposa: '<path d="M6 58Q20 52 22 38 18 22 30 8 46 26 36 46 28 62 6 64z" fill="#e2702c"/><path d="M30 8Q41 20 39 34 32 26 24 28 21 19 30 8z" fill="#fff3e2"/>' + bola(0, 38, 15, '#e2702c', 22) + bola(0, 40, 8, '#fff3e2', 17) +
    '<path d="M-20-24-4-13-19 3zM20-24 4-13 19 3z" fill="#e2702c"/><path d="M-17-18-8-11-16-4zM17-18 8-11 16-4z" fill="#5b2a18"/>' + bola(0, 0, 19, '#ee8138', 16) +
    '<path d="M-19 1Q-8 2 0 14 8 2 19 1 14 16 0 17-14 16-19 1z" fill="#fff3e2"/>' + bola(0, 12, 3, '#3a1c12', 2.4) + olhos(8, -1),
  urso: bola(0, 40, 21, '#875334', 24) + bola(0, 42, 12, '#c99468', 16) + bola(-15, -15, 8, '#875334') + bola(15, -15, 8, '#875334') + bola(-15, -15, 4, '#c99468') + bola(15, -15, 4, '#c99468') +
    bola(0, 0, 20, '#9c6340', 19) + bola(0, 8, 10, '#e3bb92', 7.5) + bola(0, 5, 3.6, '#3a1c12', 2.6) + traco('M0 7v3q-3 2-5 0M0 10q3 2 5 0', '#3a1c12', 1.5) + olhos(9, -3) + bochecha(15, 5),
  coruja: '<path d="M-19-14-17-28-6-20H6L17-28 19-14V14Q19 34 0 34T-19 14z" fill="#7b5a8c"/>' + bola(0, 18, 12, '#d9c3e2', 14) + bola(-8, -6, 9.5, '#fff') + bola(8, -6, 9.5, '#fff') + bola(-7, -6, 4, '#2b1d16') + bola(7, -6, 4, '#2b1d16') + bola(-6, -8, 1.4, '#fff') + bola(8, -8, 1.4, '#fff') + '<path d="M-3.5 0h7L0 7z" fill="#f2a83b"/>',
};
const acacia = (x, y, s, c) => em(x, y, s, `<path d="M-3 0-1-26-14-40h4l10 10 10-12h4L3-26 4 0z" fill="${c}"/>${bola(-12, -42, 24, c, 8)}${bola(12, -48, 26, c, 9)}`);
const cogumelo = (x, y, s) => em(x, y, s, `<path d="M-4 0q2-8 0-12h8q-2 4 0 12z" fill="#fff3e2"/><path d="M-13-10Q-12-24 0-24T13-10z" fill="#d6452f"/>${bola(-5, -15, 2, '#fff')}${bola(4, -18, 2.4, '#fff')}`);
const cubo = (x, y, c, l) => em(x, y, 1, `<rect width="26" height="26" rx="4" fill="${c}"/><rect x="4" y="4" width="18" height="18" rx="2" fill="#fff" fill-opacity=".28"/>${traco(l, '#fff', 3)}`);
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
  savana: { nome: 'Bebês da savana', topo: '#7c3f10', cena: () => `
    ${bola(120, 66, 44, '#ffe9a8')}<path d="M0 88q100-30 210-10t190-12v70H0z" fill="#d18a35"/>${acacia(58, 94, 1, '#6d4a1c')}${acacia(180, 88, .55, '#8d5f22')}
    ${em(348, 38, .95, BICHO.girafa)}<path d="M0 104q90-22 200-6t200-8v40H0z" fill="#b06a22"/>${em(224, 78, .9, BICHO.leao)}${em(288, 72, 1.05, BICHO.elefante)}
    ${chao('M0 116q100-18 200-4t200-6v30H0z')}` },
  bichos: { nome: 'Bichinhos da floresta', topo: '#3a4a1c', cena: () => `
    ${bola(64, 46, 34, '#6f8a35')}${bola(28, 62, 32, '#5f7a2d')}${bola(98, 66, 28, '#5f7a2d')}<path d="M60 60h8v60h-8z" fill="#5a3b22"/>
    <path d="M356 0h26q-6 60 6 124h-40q12-60 8-124z" fill="#5a3b22"/>${bola(352, 0, 20, '#5f7a2d', 15)}${bola(396, 2, 26, '#5f7a2d', 20)}${bola(374, -10, 28, '#6f8a35', 18)}<path d="M362 54q-26-2-52-8" stroke="#5a3b22" stroke-width="7" stroke-linecap="round" fill="none"/>${em(326, 22, .8, BICHO.coruja)}
    <path d="M0 100q90-26 200-6t200-10v50H0z" fill="#4c6124"/>${em(190, 66, .95, BICHO.raposa)}${em(270, 68, .95, BICHO.urso)}${cogumelo(136, 112, .9)}${cogumelo(330, 112, 1.05)}
    ${chao('M0 116q100-18 200-4t200-6v30H0z')}` },
  espaco: { nome: 'Astronauta no espaço', topo: '#080c26', cena: () => `
    ${[[24, 30], [30, 84, 1.8], [150, 74], [196, 40, 1.8], [222, 14], [318, 14, 1.2, .6], [352, 68, 1.2], [386, 34, 1.8]].map(a => estrela(...a)).join('')}
    ${em(82, 66, 1, bola(0, 0, 17, '#e98a5b') + '<path d="M-16-5Q0 1 16-5M-16 5Q0 11 16 5" stroke="#c96a43" stroke-width="3" fill="none"/>' + `<ellipse rx="29" ry="7" transform="rotate(-16)" fill="none" stroke="#ffd59b" stroke-width="3.5"/><path d="M-17 0a17 17 0 0 1 34 0z" fill="#e98a5b" transform="rotate(-16)"/>`)}
    ${em(206, 62, .9, '<g transform="rotate(32)"><path d="M-7 24h14l-7 18z" fill="#ffb347"/><path d="M-11 8-21 26l11-3zM11 8l10 18-11-3z" fill="#e4574c"/><path d="M0-36Q13-20 11 24h-22Q-13-20 0-36z" fill="#f4f6ff"/><path d="M0-36q7 9 9.5 20h-19Q-7-27 0-36z" fill="#e4574c"/><circle cy="-3" r="5.5" fill="#4fb3e8" stroke="#aab4d6" stroke-width="2.5"/></g>')}
    <path d="M0 106q100-24 210-8t190-12v50H0z" fill="#3c4680"/>${bola(140, 108, 12, '#2f386b', 4)}${bola(362, 102, 14, '#2f386b', 4)}
    ${em(292, 52, 1.15, '<rect x="-20" y="16" width="40" height="30" rx="8" fill="#8f9bc4"/>' + traco('M-15 26l-14-8M15 26l13-13', '#dfe5fa', 10) + bola(-30, 17, 5, '#e4574c') + bola(29, 12, 5, '#e4574c') + traco('M-7 46v12M7 46v12', '#dfe5fa', 11) + '<rect x="-15" y="16" width="30" height="34" rx="11" fill="#f4f6ff"/><rect x="-8" y="28" width="16" height="10" rx="3" fill="#aab4d6"/>' + bola(-4, 33, 2, '#e4574c') + bola(3, 33, 2, '#ffd15c') +
      bola(0, 0, 22, '#f4f6ff', 21) + '<rect x="-17" y="-13" width="34" height="27" rx="13" fill="#24305f"/>' + bola(0, 2, 12, '#f3c6a0', 11) + '<path d="M-12-1Q-9-11 1-9q9 0 11 8Q4-6-2-5q-6 0-10 4z" fill="#5b3420"/>' + olhos(5, 3) + traco('M-3 8q3 3 6 0', '#a3523a', 1.5) + traco('M-12-8q3-3 6-3', '#fff', 2))}
    ${chao('M0 117q100-18 200-5t200-6v30H0z')}` },
  sonhos: { nome: 'Mundo dos sonhos', topo: '#6b3585', cena: () => `
    ${['#ff9fae', '#ffd28f', '#fff3a6', '#a9e6c4', '#a9d2ff'].map((c, i) => `<circle cx="130" cy="112" r="${84 - i * 8}" fill="none" stroke="${c}" stroke-width="8.5" stroke-opacity=".9"/>`).join('')}
    ${estrela(30, 24, 1.8)}${estrela(236, 22, 1.8)}${estrela(376, 64)}${estrela(214, 58)}
    ${em(344, 26, .9, '<path d="M-20-4a20 20 0 0 1 40 0Q18 12 6 22H-6Q-18 12-20-4z" fill="#fff"/><path d="M-9-22Q-15 4-6 22H-6Q-18 12-20-4-19-16-9-22zM9-22Q15 4 6 22 18 12 20-4 19-16 9-22zM-3-24h6Q7 0 3 22h-6Q-7 0-3-24z" fill="#ff9fc0"/>' + traco('M-6 23l2 9M6 23l-2 9', '#fff', 1.5) + '<rect x="-6" y="31" width="12" height="9" rx="2.5" fill="#b4713f"/>')}
    ${nuvem(26, 82, .9, .8)}${nuvem(168, 86, .7, .7)}
    ${em(232, 60, 1.25, '<path d="M0 30a15 15 0 0 1 4-29 22 22 0 0 1 41-6 17 17 0 0 1 26 11 12 12 0 0 1 3 24z" fill="#fff"/>' + traco('M22 12q3 3 6 0M42 12q3 3 6 0M32 19q3 3 6 0', '#6b3585', 2) + bola(19, 18, 3.5, '#ffb3cd') + bola(51, 18, 3.5, '#ffb3cd'))}
    ${em(240, 44, 1, '<path d="M8 20Q18-4 46 6L66-6 58 16Q34 8 8 20z" fill="#7f6fe0"/>' + bola(67, -6, 5, '#ffe28a'))}
    <path d="M0 104q24-20 50-6 24-20 52-2 26-18 52 2 26-18 52 0 26-18 50 0 26-18 50 0 24-16 48 0 24-14 46 0v40H0z" fill="#fff" fill-opacity=".55"/>${chao('M0 116q40-18 80-4 36-16 76 0 40-16 84 0 36-16 78-2 40-12 82 4v20H0z')}` },
  brinquedos: { nome: 'Quarto de brinquedos', topo: '#0e5a68', cena: () => `
    <path d="M0 14q50 26 100 4 50 24 100 0 50 24 100 0 50 22 100-4" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/>
    ${[[26, 21, '#ffd15c'], [66, 22, '#ff8f7a'], [126, 24, '#fff'], [166, 24, '#ffd15c'], [226, 24, '#ff8f7a'], [266, 24, '#fff'], [326, 22, '#ffd15c'], [366, 18, '#ff8f7a']].map(([x, y, c]) => `<path d="M${x - 8} ${y}h16l-8 15z" fill="${c}"/>`).join('')}
    <path d="M0 102h400v30H0z" fill="#d99b5c"/><path d="M0 98h400v6H0z" fill="#fff" fill-opacity=".75"/>
    ${cubo(28, 86, '#e4574c', 'M9 19l4-12 4 12M10.5 15h5')}${cubo(56, 86, '#3f7fd0', 'M10 7v12h4q3 0 3-3t-3-3h-4 3q3 0 3-3t-3-3z')}${cubo(42, 60, '#e9a21f', 'M17 9q-7-4-8 4t8 4')}
    ${em(122, 100, 1, '<rect x="-24" y="-16" width="34" height="18" rx="4" fill="#e4574c"/><rect x="-24" y="-32" width="17" height="20" rx="3" fill="#3f7fd0"/><rect x="-20" y="-28" width="9" height="8" rx="2" fill="#d6f0ff"/><path d="M0-16v-8h-3v-5h11v5H5v8z" fill="#ffd15c"/><path d="M10-10l10 12H10z" fill="#ffd15c"/>' + bola(-15, 4, 7, '#33302e') + bola(3, 4, 7, '#33302e') + bola(-15, 4, 2.5, '#ffd15c') + bola(3, 4, 2.5, '#ffd15c'))}
    ${em(204, 108, 1, '<rect x="-2.5" y="-62" width="5" height="60" rx="2.5" fill="#f3e3c8"/>' + [['#3f7fd0', 24], ['#4caf6d', 20], ['#ffd15c', 16], ['#e4574c', 12]].map(([c, r], i) => `<rect x="${-r}" y="${-12 - i * 12}" width="${2 * r}" height="12" rx="6" fill="${c}"/>`).join('') + bola(0, -61, 6, '#ff8f7a'))}
    ${em(280, 62, 1.12, bola(-17, 48, 9, '#875334', 8) + BICHO.urso + '<path d="M0 21-13 14v14zM0 21l13-7v14z" fill="#e4574c"/>' + bola(0, 21, 4, '#b93a30') + bola(-15, 56, 9, '#9c6340', 8) + bola(15, 56, 9, '#9c6340', 8))}
    ${em(346, 100, 1, bola(0, 0, 16, '#fff') + '<path d="M0-16A16 16 0 0 1 14-8L0 0zM14 8A16 16 0 0 1 0 16V0zM-14 8a16 16 0 0 1 0-16L0 0z" fill="#e4574c"/>' + bola(0, 0, 3.5, '#ffd15c'))}
    ${chao('M0 118q100-10 200-3t200-3v20H0z')}` },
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
  livro: svgIco('<path d="M12 6.5C10 5 7 4.5 3.5 4.8v13.7c3.5-.3 6.5.2 8.5 1.7 2-1.5 5-2 8.5-1.7V4.8C17 4.5 14 5 12 6.5zM12 6.5v13.7"/>'),
  foto: svgIco('<path d="M4 7.5h3.5L9 5h6l1.5 2.5H20a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5z"/><circle cx="12" cy="13" r="3.8"/>'),
  voltar: svgIco('<path d="M14.5 6 8.5 12l6 6"/>'),
  avancar: svgIco('<path d="M9.5 6l6 6-6 6"/>'),
  paleta: svgIco('<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.5.4-2.8 2-2.8H18a3 3 0 0 0 3-3C21 7 17 3 12 3z"/><path d="M7.5 12h.01M9.5 7.8h.01M14.5 7.5h.01"/>'),
};
