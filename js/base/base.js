// A #0: Base em movimento. O quiz não toca um vídeo: ele mexe as peças capturadas do modelo 3D (madeira, placa, parafusos e números).
// Quando a base vira, a madeira vem de uma folha com 15 imagens, e a placa é projetada na curva, em qualquer ângulo e ritmo.
// Só a gangorra que roda pela beirada é uma sequência pronta, de 40 imagens. As mesmas imagens servem aos 45 personagens, e só o número muda.
//
//   const base = await abrirBase('pasta/', 'p')              'p': listas e plateia · 'g': herói e pódio
//   base.desenhar(ctx, { x, y, larg, numero, pose })         x, y: centro do pé, no chão · larg: largura da base em px
//   pose = MOVIMENTOS.baque.pose(t, { forca: 'forte' })      t em segundos, contado do começo do movimento
//   base.lugarDoPersonagem({ x, y, larg, pose })             matriz [a, b, c, d, e, f]: o personagem vai junto com a base
//
// Medidas em unidades do modelo: o tampo tem raio 4,2, a base tem 8,68 de largura e 2,97 de altura.
import { NUMERO, desenharNumero } from './numero.js';
import { costas } from './dizeres.js';
import { RODADA } from './rodadas.js';
const { sin, cos, PI, min, max, abs, floor, round, ceil, exp, hypot, atan2 } = Math, rad = g => g * PI / 180, sorteio = i => { const s = sin(i * 91.7 + 47.3) * 43758.5453; return s - floor(s); };
const entre = (t, a, b) => min(1, max(0, (t - a) / (b - a))), suave = s => s * s * (3 - 2 * s), vai = (t, a, b) => suave(entre(t, a, b));
export const LARGURA = 8.68, ALTURA = 2.97;

// ---------- os nove movimentos ----------
// Cada um devolve uma pose. O que falta na pose está parado:
//   dx, dy: deslocamento da base, em unidades (dy para cima) · ang: graus, positivo inclina para a direita · eixo: -1 beirada esquerda, 1 direita, 0 centro do pé
//   placa: { ang, x, y } a placa solta da madeira · parafusos: [{ x, y, ang }] os três que escapam, em unidades a partir do furo
//   brilho: 0 a 1, quanto o brilho já andou · estrelas: [{ canto, p }] uma estrela em cada parafuso
//   apagada: 0 a 1, o quanto a placa escureceu · clara: 0 a 1, a base inteira na luz, com um halo atrás · breu: 0 a 1, a base inteira no escuro
//   giro: graus da base inteira · borrao: graus que ela anda enquanto a imagem fica na tela · roda: segundos da gangorra que roda pela beirada · tampo: graus só do tampo · sombra: { esc, forca }
//   dono: { x, y, ang, vira } o que o personagem de ensaio faz em cima dela (o personagem de verdade terá a própria animação)
const FORCA = { leve: .05, normal: .10, forte: .16 };  // quanto ela desce, em fração da própria altura
const batida = (t, A) => t < 0 ? 0 : t < .05 ? -A * sin(PI / 2 * t / .05) : -A * exp(-(t - .05) / .075) * cos(2 * PI * (t - .05) / .22) * (1 - vai(t, .24, .34));
const treme = (t, A) => t < 0 ? 0 : A * exp(-t / .09) * sin(2 * PI * 17 * t);
const sombraDe = dy => ({ esc: 1 - .11 * dy, forca: dy > 0 ? 1 - .27 * dy : 1 - .4 * dy });
// Uma ou várias batidas: [[quando, força], ...]. A placa treme em cada uma.
export const pancadas = (t, lista) => { let dy = 0, a = 0; for (const [q, f] of lista) { dy += batida(t - q, f * ALTURA); a += treme(t - q, 18 * f); } return { dy, placa: abs(a) > .02 ? { ang: a, x: 0, y: 0, meio: true } : null, sombra: { esc: 1 - dy * .12, forca: 1 - dy * .5 } }; };
// Voltas da base, em graus. Cada jeito tem o seu ritmo: recua um pouco antes, passa do ponto e para de frente.
const pega = (t, a, b, g0) => -g0 * (.5 - .5 * cos(PI * entre(t, a, b)));
export const VOLTAS = {
  uma: { T: 1, em: t => t < .16 ? pega(t, 0, .16, 7) : t < .88 ? -7 + 371 * suave((t - .16) / .72) : 364 + pega(t, .88, 1, 4) },
  tres: { T: 1.9, em: t => { if (t < .2) return pega(t, 0, .2, 14); const s = entre(t, .2, 1.72); return t < 1.72 ? -14 + 1102 * (s < .3 ? s * s / .3 : 1 - (1 - s) ** 2 / .7) : 1088 + pega(t, 1.72, 1.9, 8); } },
  lenta: { T: 3.2, em: t => 360 * (s => s < .15 ? s * s / .3 : s > .8 ? .825 - (1 - s) ** 2 / .4 : s - .075)(entre(t, 0, 3.2)) / .825 },
};
const voltaEm = (v, t, lado) => { const f = s => lado * v.em(min(v.T, max(0, s))); return { giro: f(t), borrao: abs(f(t + .0104) - f(t - .0104)) }; };   // o borrão é o que ela anda em meio quadro de cinema
// A gangorra que roda pela beirada, como uma moeda que vai parando: inclinação e direção, em graus. É a mesma conta do pecas.py.
export const rodada = t => { if (t <= .22) return [10 * sin(PI / 2 * max(0, t) / .22), 0]; const s = min(1, (t - .22) / 1.38); return [10 * (1 - s) ** .9, -360 * (s + 1.15 * s * s)]; };

export const MOVIMENTOS = {
  // Olha a minha placa: a faixa clara passa da esquerda para a direita, por trás do número, e uma estrela acende no canto.
  // ritmo: 'normal', 'rapido' ou 'lento' · jeito 'parafusos': antes da faixa, uma estrela acende em cada parafuso
  brilho: { dura: ({ ritmo = 'normal', jeito } = {}) => jeito === 'parafusos' ? 1.75 : { rapido: .35, lento: 1.4 }[ritmo] || 1, pose(t, o = {}) {
    const T = this.dura(o); if (t <= 0 || t >= T) return {};
    if (o.jeito === 'parafusos') return { estrelas: [0, 1, 2, 3].map(i => ({ canto: i, p: (t - .05 - .17 * i) / .5 })), brilho: (t - .75) / 1 };
    return { brilho: t / T };
  } },
  // Senti o seu peso: desce de uma vez, volta passando um pouco do ponto, e a placa treme.
  // forca: 'leve', 'normal' ou 'forte'
  baque: { dura: () => .36, pose: (t, { forca = 'normal' } = {}) => pancadas(t, [[0, FORCA[forca]]]) },
  // Vem coisa forte aí: começa pequeno, cresce e para de repente. laco: treme sem parar (sequência imparável).
  // jeito 'cresce': demora mais, fica cada vez mais forte e estoura em um pulinho · 'ladeira': para cima e para baixo, como carrinho em rua de pedra
  tremor: { dura: ({ jeito } = {}) => jeito === 'cresce' ? 1.75 : jeito === 'ladeira' ? 1.1 : .5, pose(t, { laco = false, jeito } = {}) {
    if (jeito === 'cresce') { const s = entre(t, 0, 1.15), e = 1.5 * s ** 1.8 * (t < 1.15 ? 1 : 0), x = -e * sin(2 * PI * (8 * t + 2.2 * t * t)), v = t - 1.15, dy = v <= 0 ? 0 : v < .26 ? 4 * .62 * (v / .26) * (1 - v / .26) : batida(v - .26, .34); return { dx: x * .02 * LARGURA, ang: x * 1.2, eixo: 0, dy, sombra: sombraDe(dy), dono: { x: -x * .07, y: v > 0 ? max(0, 4 * .9 * entre(v, 0, .34) * (1 - entre(v, 0, .34)) - max(0, dy)) : 0 } }; }
    if (jeito === 'ladeira') { const e = laco ? 1 : vai(t, 0, .12) * (1 - vai(t, .85, 1.05)), k = floor(t / .115), s = t / .115 - k, dy = e * (.10 + .08 * sorteio(k)) * ALTURA * 4 * s * (1 - s), a = e * (sorteio(k + 50) - .5) * 3.4 * sin(PI * s); return { dy, ang: a, eixo: a > 0 ? 1 : -1, sombra: sombraDe(dy), dono: { y: e * .16 * abs(sin(PI * (t / .115 - .35))) } }; }
    const e = laco ? 1 : (.3 + .7 * entre(t, 0, .36)) * (1 - vai(t, .40, .5)) * vai(t, 0, .03), x = -e * sin(2 * PI * 9.5 * t);
    return { dx: x * .02 * LARGURA, ang: x * 1.1, eixo: 0, dono: { x: -x * .07 } };
  } },
  // Cuidado, estou virando: o peso vai para um lado, ela se apoia só na beirada, quase para no alto, cai e balança até parar.
  // lado: 1 direita, -1 esquerda · jeito 'roda': o apoio corre pela beirada, como uma moeda que vai parando
  gangorra: { dura: ({ jeito } = {}) => jeito === 'roda' ? 1.9 : .72, pose(t, { lado = 1, graus = 10, jeito } = {}) {
    if (jeito === 'roda') { if (t <= 0 || t >= 1.9) return {}; if (t >= 1.62) return pancadas(t - 1.62, [[0, .03]]); const [inc, d] = rodada(t), a = -inc * cos(rad(d)); return { roda: t, sombra: { esc: 1, forca: 1 - .012 * inc }, plano: { ang: -a, eixo: -a >= 0 ? 1 : -1 } }; }
    const a = t < .04 ? 0 : t < .25 ? sin(PI / 2 * entre(t, .04, .25)) : t < .34 ? 1 + .05 * sin(PI * (t - .25) / .09) : t < .50 ? 1 - entre(t, .34, .50) ** 2 : t < .62 ? -.24 * sin(PI * (t - .50) / .12) : t < .70 ? .07 * sin(PI * (t - .62) / .08) : 0;
    const p = vai(t, 0, .2) - 1.5 * vai(t, .26, .42) + .5 * vai(t, .46, .66);                       // o personagem pesa primeiro para um lado e depois se joga para o outro
    return { ang: lado * graus * a, eixo: lado * a >= 0 ? 1 : -1, sombra: { esc: 1, forca: 1 - .15 * abs(a) }, dono: { x: lado * .9 * p * graus / 10, ang: lado * 13 * p * graus / 10 } };
  } },
  // Todo mundo junto: abaixa, sai do chão, e a sombra fica menor e mais clara. Cai firme.
  // alto: true ou false · jeito 'duplo': um pulo pequeno e um grande · 'pirueta': dá uma volta inteira no ar e cai de frente
  pulo: { dura: ({ jeito } = {}) => jeito === 'duplo' ? 1.3 : jeito === 'pirueta' ? 1.15 : .8, pose(t, { alto = true, jeito } = {}) {
    if (jeito === 'duplo') { const a = this.pose(t, { alto: false }); if (t < .45) return a; const b = this.pose(t - .45, { alto: true }), dy = b.dy + (t < .56 ? batida(t - .45, .2) * .5 : 0); return { ...b, dy, sombra: sombraDe(dy) }; }
    const pir = jeito === 'pirueta', h = (pir ? .82 : alto ? .56 : .28) * ALTURA, T = pir ? .60 : alto ? .42 : .30, i = pir ? .20 : .15, s = entre(t, i, i + T), no = s > 0 && s < 1, dy = t < i - .04 ? -.24 * sin(PI / 2 * t / (i - .04)) : t < i ? -.24 * (1 - (t - i + .04) / .04) : no ? 4 * h * s * (1 - s) : batida(t - i - T, pir ? .3 : .2);
    const s2 = entre(t, i, i + .05 + T), y2 = 4 * (h + .42) * s2 * (1 - s2), g = u => pega(u, 0, i, 12) + 372 * suave(entre(u, i, i + T)), v = pir && t < i + T ? { giro: g(t), borrao: abs(g(t + .0104) - g(t - .0104)) } : null;   // ele sobe um pouco mais do que ela e chega um instante depois
    return { ...v, dy, sombra: sombraDe(dy), dono: { ...(v && { vira: v.giro }), y: s > 0 ? max(0, y2 - max(0, dy)) + (s2 >= 1 ? batida(t - i - .05 - T, .1) : 0) : 0 }, caiu: t - i - T };
  } },
  // É festa: recua um pouco, dá uma volta inteira com ele em cima, passa do ponto e para. O brilho fecha a festa.
  // jeito 'uma' · 'tres': três voltas, a primeira é a mais rápida · 'lenta': uma volta calma, como vitrine · lado: 1 ou -1 (para o outro lado)
  giro: { dura: ({ jeito = 'uma' } = {}) => VOLTAS[jeito].T + .9, pose(t, { jeito = 'uma', lado = 1 } = {}) { const v = VOLTAS[jeito]; if (t <= 0 || t >= v.T + .9) return {}; if (t >= v.T) return { brilho: t - v.T + .1 }; const q = voltaEm(v, t, lado); return { ...q, dono: { vira: q.giro } }; } },
  // Deixa que eu viro você: gira só o tampo, com quem não vira sozinho. A placa continua de frente.
  // graus e fica: até onde vai, e quanto tempo fica lá · jeito 'meia': vira de costas e volta · 'inteira': dá a volta sem parar
  tampo: { dura: ({ fica = .45, jeito } = {}) => jeito === 'meia' ? 1.3 + fica : jeito === 'inteira' ? 1.5 : .9 + fica, pose(t, { graus = -75, fica = .45, jeito } = {}) {
    const ida = s => s <= 0 ? 0 : s < .13 ? -.05 * sin(PI / 2 * s / .13) : s < .85 ? -.05 + 1.08 * suave((s - .13) / .72) : 1.03 - .03 * suave(min(1, (s - .85) / .15));
    if (jeito === 'meia') { const a = -180 * (t < .65 + fica ? ida(t / .65) : 1 + ida((t - .65 - fica) / .65)); return t >= 1.3 + fica ? {} : { tampo: a, dono: { vira: a } }; }
    if (jeito === 'inteira') { const a = -360 * ida(t / 1.5); return t >= 1.5 ? {} : { tampo: a, dono: { vira: a } }; }
    const a = graus * (t < .45 + fica ? ida(t / .45) : 1 - ida((t - .45 - fica) / .45)); return { tampo: a, dono: { vira: a } };
  } },
  // Acabou a luz: o metal falha duas vezes e escurece. Depois clareia por igual, sem brilho passando. devagar: escurece sem piscar.
  apagada: { dura: ({ fica = .6 } = {}) => .75 + fica, pose(t, { fica = .6, devagar = false } = {}) {
    if (t <= 0) return {};
    const q = devagar ? vai(t, 0, .4) : t < .07 ? .75 * vai(t, 0, .07) : t < .15 ? .75 - .5 * vai(t, .07, .15) : t < .21 ? .25 + .65 * vai(t, .15, .21) : t < .27 ? .9 - .3 * vai(t, .21, .27) : .6 + .4 * vai(t, .27, .4);
    return t < .75 + fica ? { apagada: q * (1 - vai(t, .4 + fica, .75 + fica)) } : {};
  } },
  // Caiu uma peça: três parafusos escapam, e a placa pende no que sobrou, bate no pé da base e fica. Depois tudo volta e aperta sozinho.
  // jeito 'um': só um parafuso pula fora, e a placa fica frouxa · 'inteira': os parafusos escapam, a placa cai em pé no chão, fica encostada e depois volta
  solta: { dura: ({ fica = .5, jeito } = {}) => 1.25 + fica + (jeito === 'inteira' ? .25 : 0), pose(t, { fica = .5, jeito } = {}) {
    const v = t - .6 - fica - (jeito === 'inteira' ? .1 : 0), cai = .24, G = 12.5, um = jeito === 'um', toda = jeito === 'inteira'; if (t <= 0 || v >= .65 + (toda ? .15 : 0)) return {};   // v: tempo desde que começa a voltar
    const quica = s => s <= 0 ? 0 : s < cai ? (s / cai) ** 2 : 1 - .34 * exp(-(s - cai) / .10) * abs(sin(PI * (s - cai) / .13));
    const VOO = [{ x: 1.55, y: -1.90, vy: 6.5, g: 520 }, { x: -1.35, y: -1.36, vy: 3.4, g: -430 }, { x: 1.95, y: -1.34, vy: 4.2, g: 610 }];   // onde cada parafuso cai, no chão da frente
    const parafusos = VOO.map((q, i) => {
      if (um && i) return { x: 0, y: 0, ang: 0, preso: true };                                     // os outros continuam na placa
      const s = t - .02 * i, T = .46, w = v - (toda ? .24 : .12) - .07 * i;                       // sobe, cai, quica uma vez e fica no chão; depois pula de volta e aperta
      if (w > 0) { const r = suave(min(1, w / .24)), a = entre(w, .24, .42); return { x: q.x * (1 - r), y: q.y * (1 - r) + 1.5 * sin(PI * r), ang: q.g * (1 - r) - 270 * (1 - a) * (r >= 1 || r > .6 ? 1 : r / .6), longe: r < 1 }; }
      if (s <= 0) return { x: 0, y: 0, ang: 0 };
      const u = min(1, s / T), y = q.vy * s - (q.vy * T - q.y) / (T * T) * s * s, qu = s > T && s < T + .16 ? .28 * sin(PI * (s - T) / .16) : 0;
      return { x: q.x * (u * .92 + .08 * entre(s, T, T + .16)), y: s < T ? y : q.y + qu, ang: q.g * (u * .9 + .1 * entre(s, T, T + .16)), longe: true };
    });
    if (um) return { placa: { ang: (v < 0 ? 1.5 * vai(t, .02, .12) + 2.2 * exp(-t / .3) * sin(2 * PI * 6 * t) : 1.5 * (1 - vai(v, .1, .34)) + treme(v - .36, 1.6)), x: 0, y: 0 }, parafusos };
    if (toda) {                                                                                    // cai em pé, quica, pende para um lado e volta de um pulo só
      const s = t - .08, C = .20, chao = -.86, y = s <= 0 ? 0 : s < C ? chao * (s / C) ** 2 : s < C + .22 ? chao + .30 * sin(PI * (s - C) / .22) : s < C + .34 ? chao + .08 * sin(PI * (s - C - .22) / .12) : chao, incl = s <= C ? 5 * entre(s, 0, C) : -6 * exp(-(s - C) / .16) * sin(2 * PI * (s - C) / .30) + 5 * exp(-(s - C) / .1) - 3.2 * vai(s, C + .1, C + .5);
      const r = vai(v, 0, .28); return { placa: { ang: v <= 0 ? incl : -3.2 * (1 - r) + treme(v - .28, 5), x: 0, y: v <= 0 ? y : chao * (1 - r) + .42 * sin(PI * r), meio: true, cresce: v <= 0 ? .055 * vai(s, 0, C) : .055 * (1 - r) }, parafusos };
    }
    const ang = v < 0 ? G * quica(t - .05) : v < .20 ? G * (1 - vai(v, 0, .20)) - 2.2 * sin(PI * entre(v, .10, .20)) : 1.1 * sin(2 * PI * entre(v, .20, .32)) * (1 - entre(v, .20, .32));
    return { placa: { ang, x: 0, y: 0 }, parafusos };
  } },
  ...NUMERO,                                                                                       // as animações do número: aceso e as cenas brasileiras
  ...RODADA,                                                                                       // os movimentos que só entram nas rodadas dinâmicas
};

// ---------- a câmera do modelo 3D (a mesma do base.py) ----------
const POS = [0, -30, 10.6], ALVO = [0, 0, 1.35], TG = .18, RAIO = 3.96, ZP = 1.48, PW = 1.96, PH = .75, PC = .17, FIG = 144;
const f0 = [ALVO[0] - POS[0], ALVO[1] - POS[1], ALVO[2] - POS[2]], fn = hypot(...f0), F = f0.map(v => v / fn), C = [0, -F[2], F[1]];   // F: para onde olha · C: para cima, na imagem
// Ponto do modelo na figura de 144 x 96 pontos
export const proj = (x, y, z) => { const a = x - POS[0], b = y - POS[1], c = z - POS[2], k = b * F[1] + c * F[2]; return [(a / k / TG + 1) * FIG / 2, FIG / 3 - (b * C[1] + c * C[2]) / k / TG * FIG / 2]; };
export const naPlaca = (u, h, giro = 0, r = RAIO + .09) => { const a = u / RAIO + rad(giro); return proj(r * sin(a), -r * cos(a), ZP + h); };
const PE = proj(0, 0, 0), UN = proj(1, 0, 0)[0] - PE[0], TOPO = proj(0, 0, 2.97), BEIRA = { '-1': proj(-4.34, -.6, 0), 0: PE, 1: proj(4.34, -.6, 0) }, FURO = naPlaca(-(PW - .255), PH - .255), MEIO = naPlaca(0, 0);
export const contorno = (() => {                                                                          // a borda da placa, por dentro do filete
  const v = [], w = PW - .035, h = PH - .035, c = PC - .02; for (const [sx, sy, g] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let i = 0; i <= 6; i++) { const a = rad(g + 15 * i); v.push([sx * (w - c) + c * cos(a), sy * (h - c) + c * sin(a)]); }
  const p = []; v.forEach((q, i) => { const n = v[(i + 1) % v.length], k = max(1, Math.ceil(abs(n[0] - q[0]) / .25)); for (let j = 0; j < k; j++) p.push(naPlaca(q[0] + (n[0] - q[0]) * j / k, q[1] + (n[1] - q[1]) * j / k)); }); return p;
})();
const tampoAfim = (() => {                                                                         // o tampo visto de cima encaixado na imagem: x' = a x + c y + e, por mínimos quadrados
  let n = 0, xx = 0, yy = 0; const s = { x: [0, 0, 0], y: [0, 0, 0] };
  for (let x = -3.4; x <= 3.4; x += .4) for (let y = -3.4; y <= 3.4; y += .4) if (hypot(x, y) < 3.45) { const [X, Y] = proj(x, y, 2.97); n++; xx += x * x; yy += y * y; for (const [k, V] of [['x', X], ['y', Y]]) { s[k][0] += V * x; s[k][1] += V * y; s[k][2] += V; } }
  return [s.x[0] / xx, s.y[0] / xx, s.x[1] / yy, s.y[1] / yy, s.x[2] / n, s.y[2] / n];
})();
const bordaDoTampo = Array.from({ length: 73 }, (_, i) => proj(3.54 * sin(i * PI / 36), 3.54 * cos(i * PI / 36), 2.97));
// A base inclinada em cima de um ponto da beirada do pé, em 3D: leva um ponto da base parada para o lugar dele no instante t da rodada
const tomba = t => { const [inc, dir] = rodada(t).map(rad), c = [4.34 * cos(dir), 4.34 * sin(dir)], e = [-sin(dir), cos(dir)], k = cos(inc), s = sin(inc); return (x, y, z) => { const a = x - c[0], b = y - c[1], d = (e[0] * a + e[1] * b) * (1 - k); return [c[0] + a * k + e[1] * z * s + e[0] * d, c[1] + b * k - e[0] * z * s + e[1] * d, z * k + (e[0] * b - e[1] * a) * s]; }; };
const ESCURECE = [1, 1, .99, .93, .88, .82, .77, .73, .69, .69];                                    // quanto da luz sobra na placa a cada 7,5 graus, medido no modelo 3D
const longeDaFrente = a => abs(((a + 180) % 360 + 360) % 360 - 180);
const novaTela = (w, h) => { const t = document.createElement('canvas'); t.width = ceil(w); t.height = ceil(h); return t; };
const linha = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };

// ---------- quem desenha ----------
const imagem = url => new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => falha(new Error('não abriu: ' + url)); i.src = url; });
export async function abrirBase(pasta, tam = 'p', medidas = null) {
  const m = medidas || await (await fetch(pasta + 'p00_base.json')).json(), [pecas, volta, roda] = await Promise.all([imagem(`${pasta}p00_pecas_${tam}.webp`), imagem(`${pasta}p00_volta_${tam}.webp`), tam === 'g' && m.roda ? imagem(pasta + 'p00_roda_g.webp') : null]);
  return new Base(m, pecas, tam === 'g' ? 3 : 1, volta, roda);
}
export class Base {
  constructor(medidas, pecas, k, volta, roda) { Object.assign(this, { m: medidas, pecas, k, volta, roda, guardados: new Map() }); }
  // Uma peça da folha, no lugar dela na figura (ou deslocada)
  peca(g, nome, dx = 0, dy = 0) { const q = this.m[nome], k = this.k; g.drawImage(this.pecas, q.x * k, q.y * k, q.w * k, q.h * k, q.fx + dx, q.fy + dy, q.w, q.h); }
  numero(g, n) { const q = this.m.numeros, k = this.k, i = n - 1; if (n >= 1 && n <= 45) g.drawImage(this.pecas, i % q.cols * q.w * k, (q.y + floor(i / q.cols) * q.h) * k, q.w * k, q.h * k, q.fx, q.fy, q.w, q.h); }
  oNumero(g, n, num, esc) { if (!num || n < 1 || n > 45) return this.numero(g, n); const parado = () => this.numero(g, n); parado.placa = c => ['placa', 'p1', 'p2', 'p3'].forEach(p => this.peca(c, p)); desenharNumero(g, parado, n, num, esc); }
  guarda(nome, faz) { let v = this.guardados.get(nome); if (!v) { if (this.guardados.size > 96) this.guardados.clear(); this.guardados.set(nome, v = faz()); } return v; }
  // A placa parada com o número, ou só o número: a imagem que vai ser projetada na curva
  rosto(n, inteira) { return this.guarda(`${inteira ? 'placa' : 'numero'} ${n}`, () => { const q = this.m.placa, t = novaTela(q.w * this.k, q.h * this.k), g = t.getContext('2d'); g.scale(this.k, this.k); g.translate(-q.fx, -q.fy); if (inteira) this.peca(g, 'placa'); this.numero(g, n); if (inteira) for (const p of ['p1', 'p2', 'p3']) this.peca(g, p); return t; }); }
  // A base inteira na luz: a mesma madeira, com os veios à mostra e tom de ouro. A placa fica de fora, porque a luz dela é a da cena do número
  banho() { return this.guarda('banho', () => {
    const q = this.m.parada, t = novaTela(q.w * this.k, q.h * this.k), g = t.getContext('2d', { willReadFrequently: true }); g.scale(this.k, this.k); g.translate(-q.fx, -q.fy); this.peca(g, 'parada');
    const d = g.getImageData(0, 0, t.width, t.height), p = d.data, cx = (MEIO[0] - q.fx) * this.k, cy = (MEIO[1] - q.fy) * this.k, claro = Array.from({ length: 256 }, (_, i) => 20 + 205 * (i / 255) ** .62);
    for (let i = 0; i < p.length; i += 4) { if (!p[i + 3]) continue; const n = i / 4, perto = exp(-((hypot((n % t.width) - cx, (n / t.width | 0) - cy) / (62 * this.k)) ** 2)), v = claro[p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11 | 0] * (.8 + .5 * perto); p[i] = min(255, v); p[i + 1] = min(255, v * .72); p[i + 2] = min(255, v * .38); }
    g.putImageData(d, 0, 0); g.globalCompositeOperation = 'destination-out'; this.peca(g, 'placa'); return t; }); }
  // O vulto da base: a silhueta dela, quase preta
  vulto() { return this.guarda('vulto', () => { const q = this.m.parada, t = novaTela(q.w * this.k, q.h * this.k), g = t.getContext('2d'); g.scale(this.k, this.k); g.translate(-q.fx, -q.fy); this.peca(g, 'parada'); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(11,9,16)'; g.fillRect(0, 0, FIG, 96); return t; }); }
  halo(g, q) { if (!this.sol) { const t = this.sol = novaTela(128, 128), c = t.getContext('2d'), h = c.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 10; i++) h.addColorStop(i / 10, `rgba(255,226,136,${(exp(-((i / 10 * 1.7) ** 2)) * (1 - (i / 10) ** 5)).toFixed(3)})`); c.fillStyle = h; c.fillRect(0, 0, 128, 128); } g.save(); g.globalAlpha = min(1, q); g.drawImage(this.sol, 72 - 80, 44 - 54, 160, 108); g.restore(); }
  soMadeira() { return this.guarda('madeira', () => { const q = this.m.parada, t = novaTela(q.w * this.k, q.h * this.k), g = t.getContext('2d'); g.scale(this.k, this.k); g.translate(-q.fx, -q.fy); this.peca(g, 'parada'); this.peca(g, 'remendo'); return t; }); }
  // Cada coluna da placa parada: a posição na figura, o lugar na curva, e o alto e o pé dela
  colunas() { return this.guarda('colunas', () => { const q = this.m.placa; return Array.from({ length: q.w + 1 }, (_, j) => { const x = q.fx + j; let a = -2.3, b = 2.3; for (let i = 0; i < 24; i++) { const u = (a + b) / 2; naPlaca(u, 0)[0] < x ? a = u : b = u; } const u = (a + b) / 2; return { x, u, a: naPlaca(u, .62)[1], b: naPlaca(u, -.62)[1] }; }); }); }
  // Cola uma imagem da placa parada no lugar para onde cada ponto dela foi, em fatias finas. N: quantos instantes o borrão soma, e s é o instante (0 a 1)
  // onde(u, h, r, s): o ponto na figura · vira(u, s): graus em relação à frente · luz: 0 a 1 · lados(c, s): desenha a espessura da placa
  fatias(g, img, esc, N, onde, vira, luz = 1, lados) {
    const q = this.m.placa, k = this.k, col = this.colunas(), R = RAIO + .09, pula = esc < 1.2 || N > 4 ? 2 : 1, W = ceil(FIG * esc), H = ceil(96 * esc), t = this.tela || (this.tela = novaTela(W, H)); if (t.width !== W || t.height !== H) { t.width = W; t.height = H; }
    const c = t.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 / N;
    for (let j = 0; j < N; j++) {
      const s = (j + .5) / N; for (let i = 0; i + pula <= q.w; i += pula) {
        const A = col[i], B = col[i + pula]; if (cos(rad(vira((A.u + B.u) / 2, s))) < .135) continue; const p = onde(A.u, .62, R, s), d = onde(B.u, .62, R, s), b = onde(A.u, -.62, R, s); if (d[0] <= p[0]) continue;
        const h = A.b - A.a, e = B.a - A.a, m = (b[0] - p[0]) / h, n = (b[1] - p[1]) / h, x = (d[0] - p[0] - m * e) / pula, y = (d[1] - p[1] - n * e) / pula;
        c.setTransform(esc * x, esc * y, esc * m, esc * n, esc * (p[0] - x * A.x - m * A.a), esc * (p[1] - y * A.x - n * A.a)); c.drawImage(img, i * k, 0, pula * k, q.h * k, A.x, q.fy, pula, q.h);
      }
      if (lados) { c.setTransform(esc, 0, 0, esc, 0, 0); lados(c, s); }
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; if (luz < 1) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(16,9,3,${(1 - luz).toFixed(3)})`; c.fillRect(0, 0, W, H); } g.drawImage(t, 0, 0, W / esc, H / esc);
  }
  // A base inteira virada, em qualquer ângulo: a madeira vem da folha, e a placa vai por cima, na curva
  virada(g, n, graus, borrao, esc) {
    const q = this.m.volta, k = this.k, s = ((graus / q.passo) % q.n + q.n) % q.n, i = floor(s), longe = longeDaFrente(graus), p = this.m.parada; g.save(); const base = g.globalAlpha;
    for (const [j, a] of [[i, 1], [(i + 1) % q.n, s - i]]) { g.globalAlpha = base * a; g.drawImage(this.volta, j % q.cols * q.w * k, floor(j / q.cols) * q.h * k, q.w * k, q.h * k, q.fx, q.fy, q.w, q.h); }
    if (longe < 8) { g.globalAlpha = base * (1 - longe / 8); g.drawImage(this.soMadeira(), p.fx, p.fy, p.w, p.h); } g.globalAlpha = base;   // perto da frente, volta para a madeira da imagem parada
    if (longe < 112) {
      const N = borrao < 3 ? 1 : min(12, ceil(borrao * esc / 3)), em = v => graus + (v - .5) * (N > 1 ? borrao : 0), l = min(8.99, longe / 7.5), luz = ESCURECE[floor(l)] + (ESCURECE[floor(l) + 1] - ESCURECE[floor(l)]) * (l % 1);
      this.fatias(g, this.rosto(n, true), esc, N, (u, h, r, v) => naPlaca(u, h, em(v), r), (u, v) => u / RAIO * 180 / PI + em(v), luz, (c, v) => { for (const d of [-1, 1]) { const a = d * PW / RAIO * 180 / PI + em(v), w = longeDaFrente(a); if (w < 88 && sin(rad(a)) * d < 0) { c.fillStyle = '#b08638'; linha(c, [[RAIO, PH - .1, 0], [RAIO + .09, PH - .1, .035], [RAIO + .09, .1 - PH, .035], [RAIO, .1 - PH, 0]].map(([r, h, f]) => naPlaca(d * (PW - f), h, em(v), r))); c.fill(); } } });
    } g.restore();
  }
  // A gangorra que roda: uma das 40 imagens, com o número no lugar dele
  rodando(g, n, t, esc) {
    const q = this.m.roda, i = min(q.n - 1, floor(t * 24)); g.drawImage(this.roda, i % q.cols * q.w * 3, floor(i / q.cols) * q.h * 3, q.w * 3, q.h * 3, q.fx, q.fy, q.w, q.h); if (n < 1 || n > 45) return;
    const N = 5, m = Array.from({ length: N }, (_, j) => tomba((i + .5 + ((j + .5) / N - .5) * .5) / 24)); this.fatias(g, this.rosto(n), esc, N, (u, h, r, v) => proj(...m[floor(v * N)](r * sin(u / RAIO), -r * cos(u / RAIO), ZP + h)), u => u / RAIO * 180 / PI);
  }
  faixa(g, c0, w) { const p = []; for (let j = 0; j <= 8; j++) { const h = (j / 4 - 1) * (PH + .2); p.push(naPlaca(max(-PW - .3, min(PW + .3, c0 - w + .55 * h)), h)); } for (let j = 8; j >= 0; j--) { const h = (j / 4 - 1) * (PH + .2); p.push(naPlaca(max(-PW - .3, min(PW + .3, c0 + w + .55 * h)), h)); } linha(g, p); }
  // Brilho de desenho animado: faixa larga e faixa fina, recortadas na placa, e depois a estrela
  brilho(g, p) { const s = entre(p, .04, .60), c = -PW - 1 + (suave(s) * .5 + s * .5) * (2 * PW + 2.3); if (s <= 0 || s >= 1) return; g.save(); linha(g, contorno); g.clip(); g.fillStyle = 'rgba(255,254,246,.93)'; this.faixa(g, c, .30); g.fill(); g.fillStyle = 'rgba(255,254,246,.8)'; this.faixa(g, c - .60, .085); g.fill(); g.restore(); }
  // A estrela que acende no canto de cima ou, com canto (0 a 3), em um dos quatro parafusos
  estrela(g, p, uma, canto) {
    const s = canto == null ? entre(p, .50, .96) : entre(p, 0, 1); if (s <= 0 || s >= 1) return; const k = sin(PI * s) ** .8, [cx, cy] = canto == null ? naPlaca(PW - .13, PH - .10) : naPlaca([-1, 1, 1, -1][canto] * (PW - .255), [1, 1, -1, -1][canto] * (PH - .255)), r = uma * (canto == null ? .092 : .07) * FIG * k; g.save(); g.translate(cx, cy);
    const h = g.createRadialGradient(0, 0, 0, 0, 0, r * .85); for (let j = 0; j <= 6; j++) h.addColorStop(j / 6, `rgba(255,255,250,${(.55 * k * exp(-((j / 6 * .85 / .42) ** 2)) * (1 - (j / 6) ** 4)).toFixed(3)})`); g.fillStyle = h; g.fillRect(-r, -r, 2 * r, 2 * r);
    g.rotate(rad(-14 + 28 * s)); g.beginPath(); g.moveTo(r, 0); for (const [x, y] of [[0, r], [-r, 0], [0, -r], [r, 0]]) g.quadraticCurveTo(0, 0, x, y); g.fillStyle = '#fffffa'; g.fill(); g.restore();
  }
  // Matriz da base na pose: da figura parada para a figura em movimento, em pontos
  matriz({ dx = 0, dy = 0, ang = 0, eixo = 0 } = {}) { const [cx, cy] = BEIRA[eixo], a = rad(ang), c = cos(a), s = sin(a); return [c, s, -s, c, cx - c * cx + s * cy + dx * UN, cy - s * cx - c * cy - dy * UN]; }
  escala({ x, y, larg }) { const e = larg / (LARGURA * UN); return [e, 0, 0, e, x - PE[0] * e, y - PE[1] * e]; }
  // Onde fica o meio do tampo e para onde ele inclina: aplique antes de desenhar o personagem, com os pés em 0, 0 e 1 = 1 px
  lugarDoPersonagem({ x, y, larg, pose = {} }) {
    const [e, , , , ox, oy] = this.escala({ x, y, larg });
    if (pose.roda != null && this.roda) { const m = tomba((floor(pose.roda * 24) + .5) / 24), [p, l, r] = [0, -3, 3].map(x => proj(...m(x, 0, 2.97))), a = atan2(r[1] - l[1], r[0] - l[0]); return [cos(a), sin(a), -sin(a), cos(a), ox + e * p[0], oy + e * p[1]]; }
    const [a, b, c, d, tx, ty] = this.matriz(pose.plano || pose); return [a, b, c, d, ox + e * (a * TOPO[0] + c * TOPO[1] + tx), oy + e * (b * TOPO[0] + d * TOPO[1] + ty)];
  }
  sombra(g, { esc = 1, forca = 1 } = {}, dx = 0) {
    if (!this.mancha) { const t = this.mancha = document.createElement('canvas'), c = t.getContext('2d'), h = c.createRadialGradient(64, 64, 0, 64, 64, 64); t.width = t.height = 128; [[0, 1], [.62, 1], [.76, .72], [.88, .3], [.95, .09], [1, 0]].forEach(([p, v]) => h.addColorStop(p, `rgba(35,26,77,${v})`)); c.fillStyle = h; c.fillRect(0, 0, 128, 128); }
    const rx = 5.3 * UN * esc, ry = rx * .355; g.globalAlpha = min(1, .34 * max(0, forca)); g.drawImage(this.mancha, PE[0] + dx * UN - rx, PE[1] - ry, 2 * rx, 2 * ry); g.globalAlpha = 1;
  }
  desenhar(g, { x, y, larg, numero = 0, pose = {}, sombra = true }) {
    if (pose.plano && !this.roda) pose = { ...pose.plano, sombra: pose.sombra };                     // no tamanho pequeno, a gangorra que roda vira uma inclinação simples
    g.save(); g.imageSmoothingEnabled = true; const E = this.escala({ x, y, larg }); g.transform(...E);
    const M = g.getTransform(), esc = hypot(M.a, M.b); g.imageSmoothingQuality = esc < .75 * this.k ? 'high' : 'low'; if (sombra) this.sombra(g, pose.sombra, pose.dx); g.transform(...this.matriz(pose)); const uma = larg < 130 ? 1.35 : 1.1;   // a redução caprichada só quando a imagem encolhe bastante
    if (pose.giro != null) this.virada(g, numero, pose.giro, pose.borrao || 0, esc);
    else if (pose.roda != null) this.rodando(g, numero, pose.roda, esc);
    else if (pose.placa) {
      const { ang, x: px, y: py, meio, vira = null, verso, ar, t, cresce = 0 } = pose.placa, [cx, cy] = meio ? MEIO : FURO; this.peca(g, 'parada'); this.peca(g, 'remendo');
      if (ar != null) { g.save(); g.strokeStyle = `rgba(255,255,255,${.85 * (1 - ar)})`; g.lineWidth = 1.3 * (1 - ar) + .3; g.lineCap = 'round'; for (const l of [-1, 1]) for (const j of [-1, 0, 1]) { const x = MEIO[0] + l * (30 + 9 * ar), y = MEIO[1] + 5 + j * 4.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * (6 - abs(j)) * (1 - ar * .5), y + j * 1.6); g.stroke(); } g.restore(); }   // o vento do tapa
      g.save(); g.translate(cx + px * UN, cy - py * UN); g.rotate(rad(ang)); const frente = vira == null ? 1 : cos(rad(vira)), perto = 1 + cresce + .05 * max(0, vira == null ? 0 : py || 0); if (vira != null || cresce) g.scale(perto, perto * (abs(frente) < .05 ? .05 * (frente < 0 ? -1 : 1) : frente)); g.translate(-cx, -cy);
      if (frente < 0) { g.translate(0, cy); g.scale(1, -1); g.translate(0, -cy); costas(g, verso, t, esc > 1.4); g.restore(); g.restore(); return; }
      this.peca(g, 'placa'); this.oNumero(g, numero, pose.num, esc); ['p1', 'p2', 'p3'].forEach((p, i) => { if (!pose.parafusos || pose.parafusos[i].preso) this.peca(g, p); }); g.restore();
      (pose.parafusos || []).forEach((p, i) => { if (p.preso) return; const q = this.m['p' + (i + 1)]; g.save(); g.translate(q.cx + p.x * UN, q.cy - p.y * UN); g.rotate(rad(p.ang)); g.drawImage(this.pecas, q.x * this.k, q.y * this.k, q.w * this.k, q.h * this.k, q.fx - q.cx, q.fy - q.cy, q.w, q.h); g.restore(); });
    } else {
      if (pose.clara) this.halo(g, pose.clara); this.peca(g, 'parada');
      if (pose.tampo) { const q = this.m.tampo, t = this.k; g.save(); linha(g, bordaDoTampo); g.clip(); g.globalAlpha = min(1, longeDaFrente(pose.tampo) / 3); g.transform(...tampoAfim); g.rotate(rad(pose.tampo)); g.scale(1, -1); g.drawImage(this.pecas, q.x * t + .5, q.y * t + .5, q.w * t - 1, q.h * t - 1, -3.9, -3.9, 7.8, 7.8); g.restore(); }
      if (pose.apagada) { g.save(); g.globalAlpha = pose.apagada; this.peca(g, 'escura'); g.restore(); }
      const q = this.m.parada; if (pose.clara) { g.save(); g.globalAlpha = min(1, pose.clara); g.drawImage(this.banho(), q.fx, q.fy, q.w, q.h); g.restore(); }
      if (pose.breu) { g.save(); g.globalAlpha = pose.breu; g.drawImage(this.vulto(), q.fx, q.fy, q.w, q.h); g.restore(); }
      if (pose.brilho != null) this.brilho(g, pose.brilho); this.oNumero(g, numero, pose.num && { noite: pose.apagada, ...pose.num }, esc); if (pose.brilho != null) this.estrela(g, pose.brilho, uma); (pose.estrelas || []).forEach(e => this.estrela(g, e.p, uma, e.canto));
    }
    g.restore();
  }
}
