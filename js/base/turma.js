// A turma toda em movimento: a mesma animação em todas as bases, cada uma na sua hora.
//   pose = TURMA.onda.pose(t, { jeito, c, l, cols, linhas })     c, l: coluna e linha da base na tela
import { MOVIMENTOS, ALTURA } from './base.js';
import { BATUQUE } from './rodadas.js';
const { sin, cos, PI, min, max, abs, exp, hypot, floor, ceil } = Math, entre = (t, a, b) => min(1, max(0, (t - a) / (b - a))), suave = s => s * s * (3 - 2 * s), vai = (t, a, b) => suave(entre(t, a, b));
const sombraDe = dy => ({ esc: 1 - .11 * dy, forca: dy > 0 ? 1 - .27 * dy : 1 - .4 * dy });
const cai = (s, A) => s < 0 ? 0 : s < .05 ? -A * sin(PI / 2 * s / .05) : -A * exp(-(s - .05) / .075) * cos(2 * PI * (s - .05) / .22) * (1 - vai(s, .24, .34));
const salto = (s, h, T = .46) => s <= 0 ? 0 : s < T ? 4 * h * (s / T) * (1 - s / T) : cai(s - T, .20);
const aceso = q => { const l = entre(q, .4, 1); return { apagada: .85 * entre(q, 0, .45), num: { luz: { cor: [255, 196, 92], q: l, halo: 1.1 * l } } }; };   // a placa escurece antes de o número acender, para ele nunca sumir
export const TURMA = {
  // Juntos a gente chega lá: a onda do estádio. 'domino': cada uma inclina e empurra a vizinha. 'centro': começa no meio, se espalha, e todas batem juntas no fim.
  // 'meta': como 'centro', e no fim todos os números acendem juntos. 'metade': a onda para no meio, a turma desce, e os números acesos apagam devagar.
  // 'juntas': a onda passa, e todas pulam e batem no mesmo instante. 'luzes': só os números acendem, um depois do outro.
  onda: {
    dura({ jeito = 'onda', cols = 15, linhas = 3 } = {}) { const n = cols * linhas; return jeito === 'domino' ? n * .042 + .75 : jeito === 'centro' || jeito === 'meta' ? hypot((cols - 1) / 2, (linhas - 1) * .8) * .085 + (jeito === 'meta' ? 2.7 : 1.55) : jeito === 'metade' ? cols * .062 + linhas * .07 + 2.6 : jeito === 'luzes' ? cols * .06 + linhas * .08 + 1.0 : jeito === 'juntas' ? cols * .062 + linhas * .07 + 1.5 : cols * .062 + linhas * .07 + .85; },
    pose(t, { jeito = 'onda', c = 0, l = 0, cols = 15, linhas = 3 } = {}) {
      if (jeito === 'domino') {
        const volta = l % 2, k = l * cols + (volta ? cols - 1 - c : c), d = volta ? -1 : 1, s = t - .05 - k * .042; if (s <= 0 || s > .62) return {};
        const a = s < .13 ? 15 * (s / .13) ** 1.6 : s < .19 ? 15 : s < .36 ? 15 * (1 - ((s - .19) / .17) ** 2) : s < .50 ? -2.6 * sin(PI * (s - .36) / .14) : .7 * sin(PI * (s - .50) / .12); return { ang: d * a, eixo: d * a >= 0 ? 1 : -1, sombra: { esc: 1, forca: 1 - .01 * abs(a) } };
      }
      if (jeito === 'centro' || jeito === 'meta') {
        const longe = hypot((cols - 1) / 2, (linhas - 1) * .8) * .085, s = t - .05 - hypot(c - (cols - 1) / 2, (l - (linhas - 1) / 2) * 1.6) * .085, f = t - longe - .72, dy = salto(s, .38 * ALTURA) + salto(f, .24 * ALTURA, .32), q = jeito === 'meta' ? vai(f, .30, .42) * (1 - vai(f, 1.3, 1.9)) : 0, b = s > .05 && s < .85 && f < 0 ? { brilho: (s - .05) / .8 } : q > 0 ? aceso(q) : {}; return { dy, sombra: sombraDe(dy), ...b };
      }
      if (jeito === 'luzes') { const s = t - .05 - c * .06 - l * .08; return s > 0 ? MOVIMENTOS.acende.pose(.12 + s, { jeito: 'pulsa', uma: true }) : {}; }
      if (jeito === 'metade') {                                                                    // a onda perde a força no caminho, todos param no meio da subida e descem juntos
        const F = cols * .062 + linhas * .07 + .45, s = t - .05 - c * .062 - l * .07, forca = .46 * (1 - .62 * c / (cols - 1)), sobe = forca * vai(s, 0, .34), d = t - F, treme = .012 * sin(2 * PI * 9 * t) * vai(s, .2, .5) * (1 - vai(d, -.1, 0)), dy = ALTURA * (d < 0 ? sobe + treme : 0) + (d >= 0 ? ALTURA * sobe * (1 - min(1, d / .26) ** 2) + cai(d - .26, .16) : 0), q = vai(s, .05, .3) * (1 - vai(d, .5, 1.9)); return { dy, sombra: sombraDe(dy), ...(q > 0 && aceso(q)) };
      }
      if (jeito === 'juntas') { const F = cols * .062 + linhas * .07 + .5; if (t > F) { const f = t - F, dy = salto(f, .34 * ALTURA, .36); return { dy, sombra: sombraDe(dy) }; } }
      const s = t - .05 - c * .062 - l * .07, u = entre(s, 0, .62), dy = u > 0 && u < 1 ? .46 * ALTURA * sin(PI * u) ** 2 : 0; return { dy, ang: 5.5 * sin(2 * PI * u) * (u > 0 && u < 1 ? 1 : 0), eixo: 0, sombra: sombraDe(dy) };
    },
  },
  // O aviso de rodada especial: todos os números acendem no mesmo instante, duas vezes.
  aviso: { dura: () => 1.8, pose: t => MOVIMENTOS.acende.pose(t, { jeito: 'pulsa' }) },
  // O nome da rodada no letreiro de ônibus de todas as bases, no mesmo instante. rodada: 'dobro', 'consenso', 'meta', 'mare' ou 'tudo'
  letreiro: { dura: ({ rodada } = {}) => MOVIMENTOS.onibus.dura({ rodada }), pose: (t, { rodada } = {}) => MOVIMENTOS.onibus.pose(t, { rodada }) },
  // As placas viram como figurinhas no bafo e mostram o nome da rodada. Cada rodada vira do seu jeito, e todas desviram juntas.
  // dobro: metade da turma, e depois a outra metade · consenso e tudo: todas no mesmo instante · meta: uma depois da outra · mare: a onda vem ao contrário, da direita para a esquerda
  bafo: {
    espera: ({ rodada = 'dobro', c = 0, l = 0, cols = 15 }) => ({ dobro: (c + l) % 2 * .5, meta: c * .75 / cols + l * .07, mare: (cols - 1 - c) * .75 / cols + l * .07 })[rodada] || 0,
    ultima: ({ rodada = 'dobro', linhas = 3 }) => ({ dobro: .5, meta: .75 + linhas * .07, mare: .75 + linhas * .07 })[rodada] || 0,
    dura(op = {}) { return this.ultima(op) + MOVIMENTOS.bafoRodada.dura(op); },
    pose(t, op = {}) { const d = this.espera(op); return MOVIMENTOS.bafoRodada.pose(t - d, { rodada: op.rodada, fica: 1.9 + this.ultima(op) - d }); },
  },
  // Quadrilha: as vizinhas inclinam para lados contrários, trocam e param juntas.
  quadrilha: { dura: () => 2.4, pose(t, { c = 0, l = 0 } = {}) { const p = (c + l) % 2 ? 1 : -1, k = min(3, floor(t / .52)); return t <= 0 || t >= 2.1 ? {} : { ...MOVIMENTOS.gangorra.pose((t - k * .52) * 1.3, { lado: p * (k % 2 ? -1 : 1), graus: 11 }), dono: {} }; } },
  // Batucada: uma começa, as vizinhas entram no ritmo, e no fim a turma inteira bate junto. De longe, cada batida é um pulinho que cai no tempo. sozinha: quem começa
  batucada: { dura: () => 6.5, pose(t, { c = 0, l = 0, cols = 15, linhas = 3, sozinha = [floor(cols / 2), floor(linhas / 2)] } = {}) {
    const longe = hypot(c - sozinha[0], (l - sozinha[1]) * 1.4), entra = ceil(longe / (cols / 6)) * .5; let dy = 0;
    for (let v = 0; v < 3; v++) for (const [q, f] of BATUQUE.samba) { const b = .25 + v * 2 + q; if (b > entra) dy += salto(t - b + .17, (1.2 + .5 * v) * f * ALTURA, .17); }
    dy += salto(t - 5.93, .55 * ALTURA, .32); return t <= 0 || t >= 6.5 ? {} : { dy, sombra: sombraDe(dy) }; } },
  // Fôlego novo: o brilho passa por uma base depois da outra, como em uma fila de carteiras.
  fileira: { dura: ({ cols = 15, linhas = 3 } = {}) => cols * .055 + linhas * .3 + .8, pose: (t, { c = 0, l = 0 } = {}) => MOVIMENTOS.brilho.pose(t - c * .055 - l * .3, {}) },
};
