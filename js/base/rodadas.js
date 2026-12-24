// Os movimentos que só entram nas rodadas dinâmicas (storyboard v3). A pose é a mesma do base.js.
import { ALTURA, LARGURA, pancadas } from './base.js';
const { sin, cos, PI, min, max, abs, exp } = Math, entre = (t, a, b) => min(1, max(0, (t - a) / (b - a))), suave = s => s * s * (3 - 2 * s), vai = (t, a, b) => suave(entre(t, a, b));
const sombraDe = dy => ({ esc: 1 - .11 * dy, forca: dy > 0 ? 1 - .27 * dy : 1 - .4 * dy }), QUENTE = [255, 196, 92];
export const BATUQUE = {                                                                           // [quando, força] de cada batida
  samba: [[0, .05], [.5, .11], [1, .05], [1.25, .04], [1.5, .11]],                                 // o surdo: fraco no um, forte no dois
  torcida: [[0, .08], [.3, .08], [.75, .08], [.97, .08], [1.19, .08], [1.6, .08], [1.76, .08], [1.92, .08], [2.08, .08], [2.5, .15]],   // tá-tá, tá-tá-tá, tá-tá-tá-tá, e todo mundo junto
};
export const RODADA = {
  // Contra a maré: a água empurra, ela desliza, trava e aguenta. Depois volta para o lugar e firma. lado: para onde a água empurra
  // jeito 'freia': desliza, treme segurando e volta · 'derrapa': vai de uma vez, quase vira na freada e volta passando do ponto
  escorrega: { dura: ({ jeito = 'freia' } = {}) => jeito === 'derrapa' ? 1.6 : 2.0, pose(t, { jeito = 'freia', lado = 1 } = {}) {
    if (t <= 0 || t >= this.dura({ jeito })) return {};
    if (jeito === 'derrapa') {
      const x = t < .38 ? 1 - (1 - t / .38) ** 2 : t < .62 ? 1 : 1 - (s => 1 - exp(-5.2 * s) * cos(5.4 * s))(entre(t, .62, 1.5)) * 1, a = t < .28 ? -5 * sin(PI * entre(t, 0, .28)) : t < .62 ? 9 * sin(PI * entre(t, .28, .62)) : -5 * sin(PI * entre(t, .66, .92));
      return { dx: lado * 1.9 * x * (1 - vai(t, 1.45, 1.58)), ang: lado * a, eixo: lado * a >= 0 ? 1 : -1, sombra: { esc: 1, forca: 1 - .012 * abs(a) }, dono: { ang: -lado * a * .6 } };
    }
    if (t >= 1.62) return pancadas(t - 1.62, [[0, .05]]);
    const x = 1.05 * (1 - (1 - entre(t, 0, .5)) ** 2) + .22 * entre(t, .5, 1.15), segura = vai(t, .4, .55) * (1 - vai(t, 1.05, 1.18)), a = -4.5 * vai(t, 0, .16) * (1 - vai(t, 1.12, 1.35)) + segura * .7 * sin(2 * PI * 12 * t);
    return { dx: lado * (x * (1 - vai(t, 1.15, 1.6)) + segura * .02 * sin(2 * PI * 12 * t)), ang: lado * a, eixo: lado * a >= 0 ? 1 : -1, sombra: { esc: 1, forca: .95 }, dono: { ang: -lado * 5 * vai(t, .05, .3) * (1 - vai(t, 1.12, 1.4)) } };
  } },
  // A maré levou: a água levanta a base, ela boia e balança como um barco, e desce quando a maré baixa.
  // jeito 'barco': boia no lugar · 'deriva': vai com a água para um lado, e a maré traz de volta
  boia: { dura: ({ jeito = 'barco' } = {}) => jeito === 'deriva' ? 3.6 : 3.0, pose(t, { jeito = 'barco', lado = 1 } = {}) {
    const T = this.dura({ jeito }); if (t <= 0 || t >= T) return {}; if (t >= T - .36) return pancadas(t - T + .36, [[0, .05]]);
    const F = T - .36, q = vai(t, 0, .55) * (1 - vai(t, F - .45, F)), w = 2 * PI * .85 * t, dy = ALTURA * q * (.34 + .085 * sin(w)), a = q * 5.5 * sin(w - 1.1), longe = jeito === 'deriva' ? 2.7 * sin(PI * entre(t, .25, F - .15)) ** 1.4 : .16 * q * sin(w * .5);
    return { dy, dx: lado * longe, ang: a, eixo: 0, sombra: { esc: 1 - .05 * q, forca: 1 - .5 * q }, dono: { ang: -a * .7 } };
  } },
  // Vamos, gente! A base marca o ritmo, e a placa treme em cada batida. jeito 'samba' · 'torcida' · forca: multiplica as batidas (para crescer a cada volta)
  batucada: { dura: ({ jeito = 'samba' } = {}) => jeito === 'torcida' ? 2.95 : 2, pose: (t, { jeito = 'samba', forca = 1, laco = false } = {}) => { const T = laco ? 2 : 1e9, s = t % T, p = pancadas(s, BATUQUE[jeito].map(([q, f]) => [q, f * forca])); return t <= 0 ? {} : { ...p, dono: { ang: 2.5 * forca * sin(PI * 2 * t) } }; } },
  // Tenho certeza absoluta: fica tudo escuro, só o número dele aceso. A batida traz a luz de volta. espera: segundos no escuro
  // jeito 'batida' · 'coracao': o número pulsa como um coração, cada vez mais rápido, até a batida
  certeza: { dura: ({ espera = 1.4 } = {}) => espera + 1.1, pose(t, { jeito = 'batida', espera = 1.4 } = {}) {
    const v = t - espera, bate = jeito === 'coracao' ? (s => .35 + .65 * abs(sin(PI * (1.6 * s + .9 * s * s))) ** 1.5)(t) : 1, q = vai(t, .08, .3) * bate; if (t <= 0 || v >= 1.1) return {};
    if (v < 0) return { apagada: .92 * vai(t, 0, .22), dy: -.05 * ALTURA * vai(t, 0, .25) * (1 - vai(v, -.22, -.10)) + .12 * ALTURA * vai(v, -.16, -.03) * (1 - entre(v, -.03, 0) ** 2), num: { luz: { cor: QUENTE, q, halo: 1.2 * q } } };
    return { ...pancadas(v, [[0, .18]]), num: { luz: { cor: QUENTE, q: 1 - vai(v, .15, .9), halo: 1.7 * (1 - vai(v, 0, .55)) } } };
  } },
};
