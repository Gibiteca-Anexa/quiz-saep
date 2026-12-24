// O nome de cada rodada dinâmica na placa: em lâmpadas (letreiro de ônibus), em pano (letreiro de lona) e no outro lado da figurinha (bafo).
// As chaves são as do aplicativo: dobro, consenso, meta, mare e tudo. Medidas em pontos da figura (144 x 96); o contorno das letras, em unidades do modelo.
import { naPlaca } from './base.js';
import { LETRAS, PAR, ESPACO } from './letras.js';
import { tracos, algarismo } from './numero.js';
import { folha, tampa, degrade } from './brasil.js';
const { sin, PI, min, max, abs, floor, round } = Math;

// linhas: o nome, de cima para baixo, em pedaços [texto, tamanho] · painel: o mesmo nome em lâmpadas, em pedaços [texto, vezes, altura em lâmpadas] · foil: as cores da figurinha brilhante
export const RODADAS = {
  dobro: { nome: '2x ou 0', linhas: [[['2x', 1], ['OU', .52], ['0', 1]]], painel: [[['2X', 2, 14], ['OU', 1, 7], ['0', 2, 14]]], foil: ['#ff8fcf', '#ffd45e', '#b9ff8f', '#74ecff', '#b096ff', '#ff8fcf', '#ffd45e'] },
  consenso: { nome: 'Consenso', linhas: [[['CONSENSO', 1]]], painel: [[['CONSENSO', 1, 11]]], foil: ['#1fb978', '#8ff5b4', '#36cf8a', '#d8ff9a', '#27b56f', '#8ff5b4', '#1fb978'] },
  meta: { nome: 'Meta da turma', linhas: [[['META', 1]], [['DA TURMA', 1]]], painel: [[['META', 1, 7]], [['DA TURMA', 1, 7]]], foil: ['#ff9a1f', '#ffe27a', '#ffb52e', '#fff2b0', '#ff8a2a', '#ffd45e', '#ff9a1f'] },
  mare: { nome: 'Contra a maré', linhas: [[['CONTRA', 1]], [['A MARÉ', 1]]], painel: [[['CONTRA', 1, 7]], [['A MARÉ', 1, 7]]], foil: ['#2f7df0', '#7fe6ff', '#3f9bff', '#a8fff0', '#2b6fe0', '#74ecff', '#2f7df0'] },
  tudo: { nome: 'Tudo ou nada', linhas: [[['TUDO', 1]], [['OU NADA', 1]]], painel: [[['TUDO', 1, 7]], [['OU NADA', 1, 7]]], foil: ['#f0386b', '#ff9fc4', '#ff5a4e', '#ffc2a0', '#c93bd6', '#ff9fc4', '#f0386b'] },
};
const ORDEM = Object.keys(RODADAS);

// ---------- o nome em contorno, na curva da placa ----------
const prontos = new Map();
// larg, alto: onde o nome precisa caber, em unidades · estica: quanto a letra de uma linha só pode crescer na altura
function dizer(chave, linhas, larg = 3.3, alto = 1.08, estica = 1.34) {
  if (prontos.has(chave)) return prontos.get(chave); const caminho = new Path2D(), n = linhas.length, vao = linhas.slice(1).some(l => l.some(([t]) => t.includes('É'))) ? .44 : .27;
  const postas = linhas.map(pedacos => { let x = 0; const v = []; pedacos.forEach(([txt, tam], i) => { if (i) x += .27; let antes = ''; for (const c of txt) { if (c === ' ') { x += ESPACO * tam; antes = ''; continue; } x += (PAR[antes + c] || 0) * tam; v.push([c, x, tam]); x += LETRAS[c].a * tam; antes = c; } }); return { v, x }; });
  const h = min(alto / (n + (n - 1) * vao), larg / max(...postas.map(p => p.x))), hy = n > 1 ? h : min(h * estica, alto), todo = n * hy + (n - 1) * vao * h;
  postas.forEach(({ v, x: total }, k) => { const pe = todo / 2 - (k + 1) * hy - k * vao * h; for (const [c, x, tam] of v) for (const p of LETRAS[c].c) { for (let i = 0; i < p.length; i += 2) caminho[i ? 'lineTo' : 'moveTo'](...naPlaca((x + p[i] * tam - total / 2) * h, pe + (p[i + 1] * tam + (1 - tam) / 2) * hy)); caminho.closePath(); } });
  prontos.set(chave, caminho); return caminho;
}
const nome = r => dizer(r, RODADAS[r].linhas), pagina = (r, k) => dizer(r + k, [RODADAS[r].linhas[k]], 3.45, 1.02, 1.75);

// ---------- o letreiro de lâmpadas ----------
const FONTE = { A: '.##.|#..#|#..#|####|#..#|#..#|#..#', C: '.##.|#..#|#...|#...|#...|#..#|.##.', D: '###.|#..#|#..#|#..#|#..#|#..#|###.', E: '####|#...|#...|###.|#...|#...|####', M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#..#|##.#|##.#|#.##|#.##|#..#|#..#', O: '.##.|#..#|#..#|#..#|#..#|#..#|.##.', R: '###.|#..#|#..#|###.|#.#.|#..#|#..#', S: '.###|#...|#...|.##.|...#|...#|###.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..', U: '#..#|#..#|#..#|#..#|#..#|#..#|.##.', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#', 2: '.##.|#..#|...#|..#.|.#..|#...|####', 0: '.##.|#..#|#..#|#..#|#..#|#..#|.##.' };
FONTE['É'] = FONTE.E; const LAMPADA = 1.12, METADE = [22, 7.5], ESTICADA = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6], luzes = new Map(), quedas = new Map(); let regua = null;
function queda(i) {                                                                                // quanto a coluna i desce ou sobe para acompanhar a curva da placa
  if (quedas.has(i)) return quedas.get(i); let u = i * LAMPADA / 14; for (let k = 0; k < 4; k++) u += (72 + i * LAMPADA - naPlaca(u, 0)[0]) / 14; const v = naPlaca(u, 0)[1] - naPlaca(0, 0)[1]; quedas.set(i, v); return v;
}
function lampadasDe(r) {                                                                            // [coluna, linha] de cada lâmpada acesa, a partir do meio do painel
  if (luzes.has(r)) return luzes.get(r); const L = RODADAS[r].painel, v = [], altos = L.map(l => max(...l.map(p => p[2]))), vao = L.length > 1 ? 2 : 0; let y = -(altos.reduce((a, b) => a + b, 0) + vao) / 2;
  L.forEach((pedacos, k) => {
    let x = 0; const l = []; pedacos.forEach(([txt, vezes, alt], i) => { if (i) x += 3; let antes = false; for (const c of txt) { if (c === ' ') { x += 3; antes = false; continue; } if (antes) x += vezes; const f = FONTE[c].split('|'), topo = y + (altos[k] - alt) / 2, w = f[0].length; for (let j = 0; j < alt; j++) { const s = f[alt === 11 ? ESTICADA[j] : floor(j / vezes)]; for (let q = 0; q < w * vezes; q++) if (s[floor(q / vezes)] === '#') l.push([x + q, topo + j]); } if (c === 'É') l.push([x + 1, topo - 1], [x + 2, topo - 2]); x += w * vezes; antes = true; } });
    for (const [a, b] of l) v.push([a - (x - 1) / 2, b + .5]); y += altos[k] + vao;
  }); luzes.set(r, v); return v;
}
function lampadasDoNumero(n) {
  if (luzes.has(n)) return luzes.get(n); regua = regua || document.createElement('canvas').getContext('2d'); const N = tracos(n), v = []; for (let i = -20; i <= 20; i++) for (let j = -6.5; j <= 6.5; j++) if (regua.isPointInPath(N.todos, 72 + i * LAMPADA, 63.2 + j * LAMPADA + queda(i))) v.push([i, j]); luzes.set(n, v); return v;
}
const vidro = (g, w = 1.87, h = .665) => { tampa(g, folha(1.94, .735, .10), '#2c2f33', '#0c0d0e', .5); const v = folha(w, h, .06); tampa(g, v, '#0b0a08'); g.save(); g.clip(v); };
// anda: 0 o número · 1 o nome da rodada · 2 o número de novo · folha_: no tamanho pequeno, o nome aparece uma linha de cada vez, grande
let apagadas = null;
export function letreiroDeLuz(g, T, { rodada, anda, liga, folha_ }, fino) {
  const cx = 72, cy = 63.2, passo = fino ? 47 * LAMPADA : 58; vidro(g);
  if (fino) { if (!apagadas) { apagadas = new Path2D(); for (let i = -METADE[0]; i <= METADE[0]; i++) for (let j = -METADE[1]; j <= METADE[1]; j++) { const x = cx + i * LAMPADA, y = cy + j * LAMPADA + queda(i); apagadas.moveTo(x + .36, y); apagadas.arc(x, y, .36, 0, 2 * PI); } } g.fillStyle = '#33240c'; g.fill(apagadas); }
  for (let k = 0; k < 3; k++) {
    const dx = (k - anda) * passo; if (abs(dx) >= passo) continue; g.save(); g.globalAlpha *= max(.12, liga);
    if (!fino) { g.translate(dx, 0); g.fillStyle = '#ffa51f'; g.fill(k === 1 ? pagina(rodada, min(folha_, RODADAS[rodada].linhas.length - 1)) : T.todos); g.restore(); continue; }
    const X = round(dx / LAMPADA), p = new Path2D(); for (const [i, j] of k === 1 ? lampadasDe(rodada) : lampadasDoNumero(T.n)) { if (abs(i + X) > METADE[0] + .5) continue; const x = cx + (i + X) * LAMPADA, y = cy + j * LAMPADA + queda(i + X); p.moveTo(x + .57, y); p.arc(x, y, .57, 0, 2 * PI); }
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,140,20,.42)'; g.lineWidth = 1.3; g.stroke(p); g.restore(); g.fillStyle = '#ffb530'; g.fill(p); g.restore();
  } g.restore();
}

// ---------- o letreiro de lona ----------
// O pano preto com os nomes em letra clara, enrolado na manivela. anda: 0 o número · 1 e 2 outras rodadas passando · 3 a sorteada · 4 o número de novo
export function letreiroDeLona(g, T, { rodada, anda, treme }) {
  const passo = 21, o = ORDEM.indexOf(rodada), fila = [null, ORDEM[(o + 3) % 5], ORDEM[(o + 4) % 5], rodada, null]; vidro(g);
  fila.forEach((r, k) => { const y = (k - anda) * passo + treme; if (abs(y) > passo * 1.1) return; g.save(); g.translate(0, y); g.fillStyle = '#17181a'; g.fillRect(40, T.cy - passo / 2, 64, passo + .1); g.fillStyle = '#f4efdf'; g.fill(r ? nome(r) : T.todos); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = .35; g.beginPath(); g.moveTo(40, T.cy + passo / 2); g.lineTo(104, T.cy + passo / 2); g.stroke(); g.restore(); });
  g.fillStyle = degrade(g, 51, 74, [[0, 'rgba(0,0,0,.6)'], [.16, 'rgba(0,0,0,0)'], [.84, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.55)']]); g.fillRect(40, 48, 64, 30); g.restore();
}

// ---------- o outro lado da placa: uma figurinha brilhante ----------
// verso: a chave de uma rodada, com o nome e as cores dela, ou 'x2', 'x3'
export function costas(g, verso, t, fino) {
  const R = RODADAS[verso]; g.save(); tampa(g, folha(1.94, .735, .14), '#fdfcf7', '#4a3a18', .5); g.save(); g.clip(folha(1.83, .63, .09)); const m = 26 * sin(t * 2.6), f = g.createLinearGradient(30 + m, 46, 112 + m, 80); (R || RODADAS.dobro).foil.forEach((c, i) => f.addColorStop(i / 6, c)); g.fillStyle = f; g.fillRect(40, 46, 64, 34);
  if (fino) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = .32; g.beginPath(); for (let x = 26; x < 116; x += 4) { g.moveTo(x, 48); g.lineTo(x + 15, 78); g.moveTo(x + 15, 48); g.lineTo(x, 78); } g.stroke(); } g.restore(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#1a1446';
  if (R) { const p = nome(verso); g.lineWidth = verso === 'dobro' ? 2.6 : 2.1; g.stroke(p); g.fillStyle = '#fff'; g.fill(p); g.restore(); return; }
  const d = algarismo(verso.slice(1)), xis = () => { g.beginPath(); g.moveTo(58.6, 62.2); g.lineTo(65.4, 69.4); g.moveTo(65.4, 62.2); g.lineTo(58.6, 69.4); g.stroke(); }; g.lineWidth = 6.4; xis(); g.save(); g.translate(77.4, 63.2); g.lineWidth = 2.6; g.stroke(d); g.fillStyle = '#fff'; g.fill(d); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 3.7; xis(); g.restore();
}
