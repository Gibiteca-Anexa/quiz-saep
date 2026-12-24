// O número da placa com cenas que todo brasileiro conhece: TV de tubo, painel de senha, letreiro de ônibus, vela de aniversário e outras.
// Cada animação devolve { num: { cena: 'tv', ... } } na pose. O numero.js chama CENAS[cena], e a cena desenha por cima da placa.
// Medidas em pontos da figura (144 x 96): a placa vai de 44 a 100 na largura e de 51 a 74 na altura. As folhas usam as unidades do modelo.
import { naPlaca, contorno } from './base.js';
import { tracos, algarismo, clarao, bola, sorte, rgba, mistura } from './numero.js';
const { sin, cos, PI, min, max, abs, floor, exp, hypot, round, ceil } = Math;
const entre = (t, a, b) => min(1, max(0, (t - a) / (b - a))), suave = s => s * s * (3 - 2 * s), vai = (t, a, b) => suave(entre(t, a, b));
const mola = (t, a, b) => { const s = entre(t, a, b); return s <= 0 ? 0 : 1 - exp(-6 * s) * cos(9 * s); };                          // chega, passa do ponto e volta
const presente = (t, T, entra = .14, sai = .22) => min(vai(t, 0, entra), 1 - vai(t, T - sai, T));                              // a cena aparece por cima da placa e vai embora
const VOO = { tapa: [[.18, .52, 1.25, 1]], segunda: [[.15, .30, .32, 0], [.75, .52, 1.25, 1]], moeda: [[.18, .85, 1.95, 5]] };                       // bafo: [quando leva o tapa, tempo no ar, altura, meias-voltas]
const solta = s => s <= 0 ? {} : { y: 64 * s * s, ang: 26 * s, q: 1 - vai(s, .32, .5) };                                 // o papel que descola e cai
const peso = (t, A) => t < 0 ? 0 : t < .05 ? -A * sin(PI / 2 * t / .05) : -A * exp(-(t - .05) / .075) * cos(2 * PI * (t - .05) / .22) * (1 - vai(t, .24, .34));   // a base desce com o peso e volta
const BRANCA = [255, 255, 255], linhaDe = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); };
const PISCA = .74;                                                                                                              // o tempo de uma piscada do pisca-alerta: 81 por minuto, como no carro
const golpe = (t, A, f = 9, d = .09) => t < 0 ? 0 : A * exp(-t / d) * sin(2 * PI * f * t);

export const BRASIL = {
  // Tudo ou nada: opostos desde o começo, e sempre aos poucos. deu: a luz cresce do número para a placa, e da placa para a base inteira.
  // não deu: acaba a luz, até sobrar só o contorno do número. Volta por igual, sem brilho
  tudoOuNada: { dura: () => 3.6, pose(t, { deu = true } = {}) {
    const T = 3.6; if (t <= 0 || t >= T) return {}; const q = sin(PI / 2 * entre(t, .1, 1.7)) ** 1.15 * (1 - vai(t, T - .85, T - .05));
    return deu ? { clara: q ** 1.5, num: { cena: 'tudo', q } } : { breu: .86 * q ** 1.2, apagada: min(1, q * 1.35), num: { cena: 'nada', q } };
  } },
  // Estou pegando fogo: um fogo de desenho animado queima dentro da base, e o número é oco: dá para ver o fogo através dele. Nada escapa pela borda.
  // nivel 1: fogo baixo, no fundo · 2: o fogo sobe, e a placa esquenta em volta do número · 3: o fogo toma tudo, e a placa inteira fica incandescente. No quiz, repete enquanto a sequência durar
  chamas: { dura: () => 4.4, pose(t, { nivel = 1 } = {}) {
    const T = 4.4; if (t <= 0 || t >= T) return {}; const dentro = vai(t, .05, .8) * (1 - vai(t, T - .85, T - .12)), quente = nivel === 1 ? 0 : vai(t, .45, 1.7) * (1 - vai(t, T - 1.05, T - .08));
    return { apagada: .36 * vai(t, 0, .4) * (1 - vai(t, T - .6, T)), num: { cena: 'chamas', t, nivel, dentro, quente } };
  } },
  // Só relampejou: a placa vira céu de chuva, relampeja perto, relampeja longe, e o tempo abre sem cair uma gota.
  relampago: { dura: () => 2.9, pose(t) {
    const T = 2.9; if (t <= 0 || t >= T) return {}; const abre = vai(t, T - .85, T - .1);
    const raios = [[.70, .75, 94.6], [.82, 1, 94.6], [1.45, .5, 49.6]].map(([a, f, x]) => { const s = t - a; return { f: s <= 0 ? 0 : f * (s < .02 ? s / .02 : exp(-(s - .02) / .13)), s, x }; });
    return { num: { cena: 'relampago', t, ceu: vai(t, 0, .4) * (1 - abre), abre, raios, luz: min(1, raios.reduce((a, r) => a + r.f, 0)) } };
  } },
  // Falta ler: a base está vazia, e o número pisca em laranja com os quatro parafusos, como o pisca-alerta de um carro parado em fila dupla.
  // jeito 'espera': pisca cinco vezes e descansa (no quiz, repete até a câmera ler) · 'lida': pisca, a câmera lê a placa, o personagem cai na base e a luz apaga
  // vezes: quantas piscadas antes da leitura · antes: a pose de quando ele ainda não começou · dono.fora: ninguém em cima da base
  alerta: { antes: { dono: { fora: true } }, dura: ({ jeito = 'espera', vezes = 3 } = {}) => jeito === 'lida' ? .25 + vezes * PISCA + 1.05 : .25 + 5 * PISCA + .3, pose(t, { jeito = 'espera', vezes = 3 } = {}) {
    const T = this.dura({ jeito, vezes }), leu = jeito === 'lida' ? t - .25 - vezes * PISCA : -1, cai = leu - .34; if (t <= 0) return this.antes; if (t >= T) return jeito === 'lida' ? {} : this.antes;
    const s = t - .25, u = s - floor(s / PISCA) * PISCA, q = s < 0 || leu > .5 || t > T - .3 ? 0 : vai(u, 0, .05) * (1 - vai(u, .36, .5)), vidro = min(vai(t, 0, .22), 1 - (jeito === 'lida' ? vai(cai, .16, .5) : vai(t, T - .3, T))), dy = peso(cai, .21);
    return { apagada: .82 * vidro, dy, sombra: { esc: 1 - .11 * dy, forca: 1 - .4 * dy }, dono: leu <= 0 ? { fora: true } : { y: cai < 0 ? 5.5 * (1 - (leu / .34) ** 2) : 0 }, num: { cena: 'alerta', q, vidro } };
  } },
  // Acabou a transmissão: a placa vira uma TV de tubo, com botões, alto-falante e antena com palha de aço.
  // jeito 'desliga': o botão gira, e a imagem vira uma linha, um ponto e some · 'tapa': chuvisco e imagem rolando, até levar um tapa · 'barras': fora do ar, com as barras coloridas
  tv: { dura: ({ jeito = 'desliga' } = {}) => ({ desliga: 2.8, tapa: 3.1, barras: 3.0 })[jeito], pose(t, { jeito = 'desliga' } = {}) {
    const T = this.dura({ jeito }); if (t <= 0 || t >= T) return {};
    const k = floor(t * 24), c = { cena: 'tv', q: presente(t, T), antena: mola(t, .04, .6) * (1 - vai(t, T - .32, T - .08)), k };
    if (jeito === 'tapa') {
      const s = t - 1.35, ruim = 1 - vai(s, .06, .26), a = golpe(s, 6.5, 5, .11);
      return { ang: a, eixo: 0, dx: golpe(s, .16, 5, .09), dono: { x: -a * .02 }, num: { ...c, chuvisco: ruim * (.42 + .22 * sorte(k)), rola: ruim > .02 ? ((t * 1.35) % 1) * ruim : 0, ruim: ruim * (t < 1.35 ? 1 : .6), tapa: entre(s, 0, .3) } };
    }
    if (jeito === 'barras') { const troca = t > 1.75 && t < 2.0 ? 1 : 0, off = t - 2.05; return { num: { ...c, barras: t < 1.75 ? 1 : 0, chuvisco: t < .28 ? 1 : troca, botao: 50 * vai(t, 1.68, 1.76) + 50 * vai(t, 1.98, 2.05), fecha: off > 0 ? off : null } }; }
    return { num: { ...c, chuvisco: 1 - .93 * vai(t, .24, .42), botao: 60 * vai(t, 1.28, 1.36), fecha: t > 1.36 ? t - 1.36 : null } };
  } },
  // Senha 23: o número vira dígito vermelho, muda para o dele e pisca três vezes, com o aviso de som.
  // jeito 'chama': troca da senha anterior para a dele · 'fila': passa por cinco senhas antes
  senha: { dura: ({ jeito = 'chama' } = {}) => ({ chama: 2.5, fila: 2.9 })[jeito], pose(t, { jeito = 'chama' } = {}) {
    const T = this.dura({ jeito }); if (t <= 0 || t >= T) return {}; const chega = jeito === 'fila' ? 1.05 : .5, s = t - chega, falta = s >= 0 ? 0 : jeito === 'fila' ? min(5, ceil(-s / .19)) : 1;
    return { num: { cena: 'senha', q: presente(t, T), falta, liga: s > .02 && s < 1.2 ? (s % .4 < .23 ? 1 : 0) : 1, som: s > 0 && s < 1.2 ? (s % .4) / .4 : null } };
  } },
  // Linha 23: o número vira letreiro de ônibus.
  // jeito 'led': outros números passam em luz laranja e param no dele · 'lona': o letreiro antigo, de pano, enrolado na manivela
  onibus: { dura: ({ jeito = 'led' } = {}) => ({ led: 3.0, lona: 2.7 })[jeito], pose(t, { jeito = 'led' } = {}) {
    const T = this.dura({ jeito }); if (t <= 0 || t >= T) return {}; const c = { cena: 'onibus', jeito, q: presente(t, T) };
    if (jeito === 'lona') { const passos = [[.25, .62], [.80, 1.17], [1.35, 1.80]]; return { num: { ...c, anda: passos.reduce((v, [a, b]) => v + vai(t, a, b), 0) - 3, treme: golpe(t - 1.80, .5, 8, .07) } }; }
    const s = entre(t, .12, 1.95); return { num: { ...c, anda: (1 - s) ** 1.7 * 3.6, liga: t > 2.05 && t < 2.65 ? ((t - 2.05) % .3 < .17 ? 1 : .12) : 1 } };
  } },
  // Parabéns: os algarismos viram velas de aniversário.
  // jeito 'acende': as chamas pegam e dançam · 'sopro': um sopro apaga as duas, e fica a fumaça · 'vulcao': vela vulcão, com chuva de prata · laco: fica acesa sem parar (sequência de certezas)
  vela: { dura: ({ jeito = 'acende', laco = false } = {}) => laco ? 1e9 : ({ acende: 2.7, sopro: 3.0, vulcao: 2.7 })[jeito], pose(t, { jeito = 'acende', laco = false } = {}) {
    const T = this.dura({ jeito, laco }); if (t <= 0 || t >= T) return {}; const q = laco ? vai(t, 0, .25) : presente(t, T, .25, .35), noite = .8 * (laco ? vai(t, 0, .4) : min(vai(t, .05, .4), 1 - vai(t, T - .5, T - .05)));
    const pega = mola(t, .30, .75), s = t - 1.35, vento = jeito === 'sopro' && s > 0 ? vai(s, 0, .16) : 0, chama = jeito === 'sopro' ? pega * (1 - vai(s, .16, .34)) : laco ? pega : pega * (1 - vai(t, T - .55, T - .35));
    return { apagada: noite, num: { cena: 'vela', q, t, chama: max(0, chama), vento, fumaca: jeito === 'sopro' ? max(0, s - .26) : laco ? 0 : max(0, t - (T - .42)), vulcao: jeito === 'vulcao' ? pega * (1 - vai(t, T - .8, T - .45)) : 0 } };
  } },
  // Pula, pula: a placa vira chão, com casas riscadas de giz, e os algarismos pulam a amarelinha.
  // jeito 'ida': jogam a pedrinha e chegam pulando num pé só · 'volta': vão buscar a pedrinha e voltam · 'pulinho': dois pulos no lugar, com os dois pés
  amarelinha: { dura: ({ jeito = 'ida' } = {}) => ({ ida: 3.0, volta: 3.1, pulinho: 1.8 })[jeito], pose(t, { jeito = 'ida' } = {}) {
    const T = this.dura({ jeito }); if (t <= 0 || t >= T) return {};
    return { num: { cena: 'amarelinha', q: presente(t, T, .16, .26), t, jeito, risca: vai(t, .08, jeito === 'pulinho' ? .35 : .55) } };
  } },
  // Noite de São João: uma estrelinha acesa escreve o número no ar, soltando faíscas.
  // jeito 'escreve': uma estrelinha faz tudo · 'duas': uma para cada algarismo, ao mesmo tempo · 'chuva': no fim, o número se desfaz em chuva de faíscas
  estrelinha: { dura: ({ jeito = 'escreve' } = {}) => ({ escreve: 3.2, duas: 2.5, chuva: 3.4 })[jeito], pose(t, { jeito = 'escreve' } = {}) {
    const T = this.dura({ jeito }); if (t <= 0 || t >= T) return {}; const fim = jeito === 'duas' ? 1.35 : 2.0;
    return { apagada: .95 * min(vai(t, 0, .25), 1 - vai(t, T - .35, T)), num: { cena: 'estrelinha', t, p: entre(t, .28, fim), juntas: jeito === 'duas', frio: max(0, t - fim), chuva: jeito === 'chuva' ? max(0, t - fim - .35) : 0, some: 1 - vai(t, T - .5, T - .1) } };
  } },
  // Noite no Cerrado: vaga-lumes formam o número, como nos cupinzeiros do Parque das Emas.
  // jeito 'pousa': chegam voando, pousam e depois vão embora · 'cupinzeiro': acendem no lugar, um de cada vez · 'laco': ficam piscando sem parar
  vagalumes: { dura: ({ jeito = 'pousa' } = {}) => ({ pousa: 3.8, cupinzeiro: 3.0, laco: 1e9 })[jeito], pose(t, { jeito = 'pousa' } = {}) {
    const T = this.dura({ jeito }); if (t <= 0 || t >= T) return {};
    return { apagada: .97 * min(vai(t, 0, .35), 1 - vai(t, T - .35, T)), num: { cena: 'vagalumes', t, voa: jeito !== 'cupinzeiro', sai: t - (T - 1.05), some: 1 - vai(t, T - .45, T - .1) } };
  } },
  // Chegou o parque: lâmpadas coloridas acendem em volta da placa, e o número acende junto.
  // jeito 'alterna': metade de cada vez · 'cores': uma cor de cada vez · 'natal': pisca-pisca, com o fio
  parque: { dura: () => 2.6, pose(t, { jeito = 'alterna' } = {}) {
    const T = this.dura(); if (t <= 0 || t >= T) return {};
    return { apagada: .72 * min(vai(t, .05, .25), 1 - vai(t, T - .4, T - .12)), num: { cena: 'parque', t, jeito, monta: vai(t, 0, .35) * (1 - vai(t, T - .3, T)), liga: vai(t, .28, .4) * (1 - vai(t, T - .5, T - .4)) } };
  } },
  // Bateu, virou: um tapa levanta a placa, e ela vira como figurinha no bafo. O outro lado é brilhante e mostra o x2. Depois vira de volta.
  // jeito 'tapa' · 'segunda': na primeira só balança, na segunda vira · 'moeda': cara ou coroa, com várias voltas no ar · verso: 'x2', 'x3' · fica: segundos mostrando o verso
  bafo: { dura({ jeito = 'tapa', fica = 1.1 } = {}) { const [ini, voo] = VOO[jeito].at(-1); return ini + voo + fica + .52 + .4; }, pose(t, { jeito = 'tapa', fica = 1.1, verso = 'x2' } = {}) {
    if (t <= 0 || t >= this.dura({ jeito, fica })) return {}; const voos = VOO[jeito], [ini, voo] = voos.at(-1), todos = [...voos, [ini + voo + fica, .52, 1.25, 1]]; let dy = 0, y = 0, vira = 0, ar = null, a = 0;
    for (const [de, T, h, n] of todos) { const s = (t - de) / T; dy += peso(t - de, .32) + peso(t - de - T, .22); if (s <= 0) continue; if (s < .5) ar = s * 2; if (s < 1) { y = 4 * h * s * (1 - s); vira += n ? 180 * n * (.5 * s + .5 * suave(s)) : 38 * sin(PI * s); a = 7 * sin(2 * PI * s); } else { vira += 180 * n; a = golpe(t - de - T, 3.5, 8, .07); } }
    return { dy, sombra: { esc: 1 - dy * .12, forca: 1 - dy * .5 }, placa: { ang: a, x: 0, y, meio: true, vira, verso, ar, t } };
  } },
  // Olha o preço: um papel amarelo é colado na placa, e o pincel pinta o número de vermelho, como nos cartazes de mercado.
  // jeito 'pincel' · 'troca': arranca o cartaz de ontem, e o de hoje está embaixo · 'estrela': estoura em uma estrela de promoção
  cartaz: { dura: ({ jeito = 'pincel' } = {}) => ({ pincel: 3.4, troca: 2.6, estrela: 2.2 })[jeito], pose(t, { jeito = 'pincel' } = {}) {
    const T = this.dura({ jeito }); if (t <= 0 || t >= T) return {}; const cola = entre(t, 0, .2);
    return { dy: peso(t - .2, jeito === 'estrela' ? 0 : .12), num: { cena: 'cartaz', jeito, cola, p: jeito === 'pincel' ? entre(t, .45, 1.95) : 1, preto2: jeito === 'pincel' ? vai(t, 1.95, 2.2) : 1, velho: jeito === 'troca' ? max(0, t - .95) : null, cai: jeito === 'estrela' ? 0 : max(0, t - (T - .5)), abre: jeito === 'estrela' ? mola(t, .05, .6) * (1 - vai(t, T - .25, T)) : 1, gira: jeito === 'estrela' ? 5 * sin(t * 7) * exp(-t / .7) - 3 : -1.4 } };
  } },
  // Passa um paninho: a flanela laranja, de desenho animado, lustra a placa para a câmera ler, e a placa brilha.
  // jeito 'lustra': chega, esfrega de um lado para o outro e sai · 'bafora': a placa embaça primeiro, como quem sopra o metal, e a flanela limpa
  flanela: { dura: ({ jeito = 'lustra' } = {}) => jeito === 'bafora' ? 3.05 : 2.45, pose(t, { jeito = 'lustra' } = {}) {
    if (t <= 0 || t >= this.dura({ jeito })) return {}; const s = t - (jeito === 'bafora' ? .6 : 0), p = pressao(s), v = (pressao(s + .02).x - pressao(s - .02).x) / .04, lustra = s > .3 && s < 1.38;
    return { dx: lustra ? .00035 * v : 0, dono: { ang: lustra ? -.006 * v : 0 }, brilho: s > 1.46 ? (s - 1.46) / .95 : null, num: { cena: 'flanela', s, bafo: jeito === 'bafora' ? vai(t, .04, .5) : 0 } };
  } },
  // História de cordel: o número é impresso como xilogravura, com moldura e raios de sol.
  // jeito 'rolo': o rolo de tinta passa e deixa o desenho · 'carimbo': a matriz de madeira desce, aperta e sobe · 'varal': o folheto chega pendurado no barbante
  cordel: { dura: ({ jeito = 'rolo' } = {}) => ({ rolo: 3.2, carimbo: 2.7, varal: 3.2 })[jeito], pose(t, { jeito = 'rolo' } = {}) {
    const T = this.dura({ jeito }); if (t <= 0 || t >= T) return {}; const c = { cena: 'cordel', jeito, q: vai(t, 0, .18), cai: jeito === 'varal' ? 0 : max(0, t - (T - .5)) };
    if (jeito === 'varal') { const chega = entre(t, .12, .75), vai2 = vai(t, T - .5, T); return { num: { ...c, q: vai(t, 0, .12) * (1 - vai(t, T - .15, T)), anda: -70 * (1 - chega) ** 2 + 70 * vai2 ** 2, balanca: t < .75 ? -.30 * sin(PI * chega) : .26 * exp(-(t - .75) / .55) * sin((t - .75) * 8.5) } }; }
    if (jeito === 'carimbo') return { dy: peso(t - .55, .34), num: { ...c, p: t > .55 ? 1 : 0, bloco: t < .55 ? { esc: 1.55 - .55 * entre(t, .25, .55) ** 2, q: vai(t, .22, .36) } : t < 1.05 ? { esc: 1 + .4 * vai(t, .72, 1.05), q: 1 - vai(t, .80, 1.05) } : null } };
    return { num: { ...c, p: entre(t, .35, 1.25), rolo: t > .2 && t < 1.45 ? min(vai(t, .2, .34), 1 - vai(t, 1.27, 1.42)) : 0 } };
  } },
};

// ---------- peças que as cenas usam ----------
// Uma folha (tela, painel, papel) que acompanha a curva da placa. w, h: metade da largura e da altura · r: canto redondo · u, v: centro. Em unidades do modelo
const folhas = new Map();
function folha(w, h, r, u = 0, v = 0) {
  const chave = [w, h, r, u, v].map(x => x.toFixed(3)).join(); let p = folhas.get(chave); if (p) return p; if (folhas.size > 400) folhas.clear();
  p = new Path2D(); let ant = null; const poe = q => { const [x, y] = naPlaca(u + q[0], v + q[1]); p[ant ? 'lineTo' : 'moveTo'](x, y); ant = q; }, anda = q => { if (ant) { const a = ant, n = ceil(hypot(q[0] - a[0], q[1] - a[1]) / .22); for (let i = 1; i < n; i++) poe([a[0] + (q[0] - a[0]) * i / n, a[1] + (q[1] - a[1]) * i / n]); } poe(q); };
  for (const [sx, sy, g0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let i = 0; i <= 5; i++) { const a = (g0 + 18 * i) * PI / 180; anda([sx * (w - r) + r * cos(a), sy * (h - r) + r * sin(a)]); }
  anda([w, h - r]); p.closePath(); folhas.set(chave, p); return p;
}
const degrade = (g, y0, y1, cores) => { const f = g.createLinearGradient(0, y0, 0, y1); cores.forEach(([p, c]) => f.addColorStop(p, c)); return f; };
const tampa = (g, p, cor, risco, w = .5) => { g.fillStyle = cor; g.fill(p); if (risco) { g.strokeStyle = risco; g.lineWidth = w; g.stroke(p); } };
const letras = (g, txt, u, v, tam, cor, espaco = 0) => { const [x, y] = naPlaca(u, v); g.save(); g.font = `800 ${tam}px "Atkinson Hyperlegible Next", sans-serif`; g.letterSpacing = espaco + 'px'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = cor; g.fillText(txt, x + espaco / 2, y); g.restore(); };
let estatica = null;
const chuvisco = k => {                                                                            // o chiado da TV fora do ar, em preto e branco: seis quadros prontos para repetir
  estatica = estatica || Array.from({ length: 6 }, (_, q) => { const t = document.createElement('canvas'), c = t.getContext('2d'); t.width = 64; t.height = 32; const d = c.createImageData(64, 32); for (let i = 0; i < 2048; i++) { const r = sorte(i * 3 + q * 7919), v = r < .5 ? 12 + 50 * r : 120 + 135 * (r - .5) * 2; d.data.set([v, v, v, 255], i * 4); } c.putImageData(d, 0, 0); return t; });
  return estatica[(k * 5 + 1) % 6];
};

// ---------- a flanela ----------
// Onde a mão invisível aperta a flanela em cada instante: x, y em pontos da figura · e: tamanho · a: giro, em graus. Chega pela direita, esfrega quatro vezes e sai por cima.
const IDAS = [[.30, 90, 60.6], [.58, 55, 62.6], [.84, 89, 61.4], [1.07, 56, 63.2], [1.30, 88, 61]];
const pressao = s => {
  if (s < .30) { const u = entre(s, 0, .30), k = 1 - (1 - u) ** 2; return { x: 124 - 34 * k, y: 45 + 15.6 * u ** 1.6 - 8 * sin(PI * u), e: s < 0 ? 0 : .3 + .7 * vai(u, 0, .85), a: 60 * (1 - k) }; }
  if (s >= 1.30) { const u = entre(s, 1.30, 1.66), k = u ** 1.7; return { x: 88 + 37 * u, y: 61 - 36 * u + 17 * u * u, e: 1 - k, a: 80 * k }; }
  const i = IDAS.findIndex(([q]) => q > s) - 1, [q0, x0, y0] = IDAS[i], [q1, x1, y1] = IDAS[i + 1], u = suave(entre(s, q0, q1)); return { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u + (i % 2 ? 2.1 : -2.1) * sin(PI * u), e: 1, a: (i % 2 ? 7 : -7) * sin(PI * u) };
};
// Os oito pontos do pano: quatro pontas e o meio de cada lado. Cada um segue a mão com um atraso próprio, e por isso o pano arrasta, junta e estica.
const PANO = [[-14.0, -10.0, .075], [.4, -8.1, .035], [13.8, -10.4, .06], [12.2, .4, .04], [14.8, 10.2, .085], [.6, 8.8, .04], [-13.4, 11.0, .095], [-12.4, .8, .045]];
const pano = s => PANO.map(([x, y, d], i) => { const k = pressao(s).e, p = pressao(max(0, s - d * k)), a = p.a * PI / 180, b = .6 * sin(s * 15 + i * 1.9); return [p.x + k * (cos(a) * (x + b) - sin(a) * (y - b)), p.y + k * (sin(a) * (x + b) + cos(a) * (y - b))]; });
const entreP = (a, b, q) => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
function bainha(g, v, c, k, dobra) {                                                               // o contorno do pano; k encolhe em volta da mão (para a costura) · dobra: a ponta que fica virada
  const e = p => [c.x + (p[0] - c.x) * k, c.y + (p[1] - c.y) * k], P = v.map(e); g.beginPath(); g.moveTo(...(dobra ? entreP(P[0], P[1], 0) : P[0]));
  for (let i = 0; i < 8; i += 2) { const A = P[i], M = P[i + 1], B = P[(i + 2) % 8], C = [2 * M[0] - (A[0] + B[0]) / 2, 2 * M[1] - (A[1] + B[1]) / 2], corta = dobra && i === 2, volta = dobra && i === 4; if (volta) g.lineTo(...entreP(A, M, .5)); const f = corta ? entreP(M, B, .45) : B; g.quadraticCurveTo(...(corta ? entreP(A, C, .8) : C), ...f); }
  g.closePath();
}

// ---------- as cenas ----------
export const CENAS = {
  tudo(g, T, { q }, parado, fino) {
    if (q > .01) {
      const p1 = vai(q, 0, .6), p2 = vai(q, .15, .85), p3 = vai(q, .4, 1), luz = luzDe('#ffdf8a'); g.save(); g.beginPath(); contorno.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.clip(); g.globalCompositeOperation = 'lighter';
      for (const [a, rx, ry] of [[.55 * p1, T.w * .62 + 5, 15], [.6 * p2, 40, 26], [.5 * p3, 54, 34]]) { g.globalAlpha = a; g.drawImage(luz, 72 - rx, 62.4 - ry, 2 * rx, 2 * ry); } g.restore();
      clarao(g, T, [255, 236, 170], .7 * p1 + .5 * p2 + .7 * p3, fino);
    }
    parado();
  },
  nada(g, T, { q }, parado, fino) {
    parado(); if (q <= .01) return; const a = min(1, q * 3.4); g.save(); g.lineJoin = 'round'; g.fillStyle = `rgba(24,26,42,${a})`; g.fill(T.todos); g.strokeStyle = `rgba(${fino ? '170,184,228' : '196,208,246'},${a})`; g.lineWidth = fino ? .8 : 1.5; g.stroke(T.todos); g.restore();
  },
  chamas(g, T, { t, nivel, dentro, quente }, parado, fino) {
    parado(); if (quente > .01) aquece(g, parado, T, t, nivel, quente);
    if (dentro <= .01) return; const beirada = min(1, dentro * 12); clarao(g, T, [255, 92, 16], (.16 + .1 * nivel) * dentro, fino);
    g.save(); g.clip(T.todos); fogueira(g, T, t, nivel, dentro, fino);          // lá no fundo, um fogo só, maior que o número
    for (const [dy, cor, a] of [[-1.15, nivel === 3 ? [255, 176, 66] : [226, 122, 34], dentro * dentro], [1.45, [34, 5, 2], beirada]]) { g.save(); g.globalAlpha = a; g.fillStyle = rgba(cor, .97); const p = new Path2D(); p.rect(T.x0 - 6, T.y0 - 6, T.w + 12, T.h + 12); p.addPath(T.todos, new DOMMatrix([1, 0, 0, 1, 0, dy])); g.fill(p, 'evenodd'); g.restore(); }                         // a espessura do metal: o pé do recorte recebe a luz do fogo, e o alto fica na sombra
    g.globalAlpha = beirada; g.lineJoin = 'round'; g.strokeStyle = 'rgba(38,6,2,.95)'; g.lineWidth = fino ? 1.25 : 1.7; g.stroke(T.todos); g.restore();
  },
  relampago(g, T, { t, ceu, abre, raios, luz }, parado, fino) {
    parado(); if (ceu <= .01) return; const noite = [[20, 24, 46], [66, 76, 112]], claro = [[118, 128, 206], [184, 193, 242]];
    g.save(); g.beginPath(); contorno.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.clip(); g.globalAlpha = ceu;
    const f = g.createLinearGradient(0, 50, 0, 75); [0, 1].forEach(i => f.addColorStop(i, rgba(mistura(noite[i], claro[i], luz * .8), 1))); g.fillStyle = f; g.fillRect(40, 46, 64, 32);
    const raio = raios.find(r => r.s > 0 && r.s < .15 && r.f > .2); if (raio) { const [x, k] = [raio.x, raio.x < 72 ? .7 : 1], lado = raio.x < 72 ? 1 : -1, p = [[.6, -12], [1.4, -5.4], [-1, -3.6], [.7, 1.6], [-1.5, 3.8], [-.6, 8.4], [-2.4, 15]].map(([a, b]) => [x - lado * a * k, 60 + b * k]), galho = [p[3], [p[3][0] - lado * 2.6 * k, p[3][1] + 3.4 * k], [p[3][0] - lado * 2.2 * k, p[3][1] + 7.4 * k]]; g.lineJoin = g.lineCap = 'round'; for (const [w, cor] of [[2.6, 'rgba(190,200,255,.4)'], [.95, '#ffffff']]) { g.strokeStyle = cor; g.lineWidth = w * k; linhaDe(g, p); g.stroke(); g.lineWidth = w * .6 * k; linhaDe(g, galho); g.stroke(); } }
    const anda = 40 * (1 - vai(t, 0, .6) + vai(abre, 0, .9));                                                       // as nuvens chegam dos dois lados, fecham em cima, e no fim se abrem
    for (const [dy, cor, luzida, bolas] of [[2.2, [44, 50, 80], [150, 160, 222], [[2, 52, 6], [11, 53.4, 6.4], [21, 51.6, 7.4], [30, 55, 7]]], [0, [20, 23, 42], [74, 80, 132], [[-1, 50, 6], [7, 51.4, 6.2], [15, 50, 6.4], [24, 52.6, 6.8], [32, 56.4, 6.4]]]]) for (const d of [-1, 1]) { g.beginPath(); for (const [x, y, r] of bolas) { const X = 72 + d * (x + anda) + (d > 0 ? 1.6 : 0); g.moveTo(X + r * 1.15, y + dy); g.ellipse(X, y + dy, r * 1.15, r * .86, 0, 0, 2 * PI); } g.fillStyle = rgba(mistura(cor, luzida, min(1, luz)), 1); g.fill(); }
    g.restore();
    const vivo = min(1, vai(t, .1, .32)) * (1 - vai(abre, .25, .8)); if (luz > .02) clarao(g, T, [170, 185, 255], 1.15 * luz * vivo, fino); g.save(); g.globalAlpha = vivo; g.fillStyle = rgba(mistura([156, 168, 206], BRANCA, min(1, luz * 1.3)), 1); g.fill(T.todos); g.lineJoin = 'round'; g.strokeStyle = 'rgba(12,14,34,.55)'; g.lineWidth = .5; g.stroke(T.todos); g.restore();
  },
  // q: 0 a 1, a lâmpada acesa · vidro: 0 a 1, o número e os parafusos viram lentes laranja, que se leem mesmo apagadas
  alerta(g, T, { q, vidro }, parado, fino) {
    parado(); const cor = [255, 128, 8], lente = mistura([158, 74, 10], [255, 226, 150], q), luz = luzDe('#ff8008'), halo = (x, y, r, a) => { g.globalAlpha = min(1, a); g.drawImage(luz, x - r, y - r, 2 * r, 2 * r); }; g.save();
    if (q > .01) { g.save(); g.globalCompositeOperation = 'lighter'; for (const [x, r] of [[56, 30], [72, 34], [88, 30]]) halo(x, 62.4, r, .1 * q); g.restore(); clarao(g, T, cor, .72 * q, fino); }
    g.fillStyle = rgba(lente, vidro); g.fill(T.todos); if (q > .01) { g.save(); g.clip(T.todos); g.lineJoin = 'round'; for (const [w, a] of [[3, .3], [1.9, .42], [1, .75]]) { g.strokeStyle = rgba([255, 104, 0], a * q); g.lineWidth = w; g.stroke(T.todos); } g.restore(); }
    for (const [x, y] of [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => naPlaca(a * 1.705, b * .495))) {
      if (q > .01) { g.save(); g.globalCompositeOperation = 'lighter'; halo(x, y, 9, .9 * q); g.restore(); }
      g.beginPath(); g.arc(x, y, 2.25, 0, 2 * PI); g.fillStyle = rgba(lente, vidro); g.fill(); g.strokeStyle = rgba([58, 24, 4], .85 * vidro); g.lineWidth = .5; g.stroke();
      g.beginPath(); g.arc(x - .6, y - .7, .62, 0, 2 * PI); g.fillStyle = rgba([255, 240, 205], vidro * (.22 + .7 * q)); g.fill();
    } g.restore();
  },
  flanela(g, T, { s, bafo }, parado, fino) {
    parado(); const c = pressao(s), v = pano(s); g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
    if (bafo > .01) {                                                                              // o embaçado: a primeira passada tira quase tudo, e a segunda tira o resto
      const ida = entre(s, .36, .58), volta = entre(s, .58, .82), beira = s < .36 ? 104 : s < .58 ? c.x + 2 : 104; g.save(); g.beginPath(); contorno.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.clip();
      const nuvem = (forca, x0, x1, some) => { const n = fino ? 20 : 8, a = 1 - (1 - forca) ** (1 / n), f = g.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0, `rgba(236,241,246,${some ? 0 : a})`); f.addColorStop(1, `rgba(236,241,246,${some ? a : 0})`); g.fillStyle = f; for (let i = 0; i < n; i++) { const k = bafo * (1.12 - .8 * i / (n - 1)); g.beginPath(); g.ellipse(72, 62.6, 30 * k, 14 * k, 0, 0, 2 * PI); g.fill(); } };
      if (ida < 1) nuvem(.62 * bafo, beira - 5, beira + 3); if (ida > 0 && volta < 1) { const x = volta > 0 ? c.x - 2 : 40; g.save(); g.beginPath(); g.rect(ida < 1 ? beira - 2 : 40, 48, 70, 30); g.clip(); nuvem(.32, x - 5, x + 3, true); g.restore(); } g.restore();
    }
    if (c.e < .03 || s < 0) { g.restore(); return; }
    const cor = '#ff7a17', escura = '#d95303', clara = '#ffa553', risco = '#4a1702', w = fino ? 1.05 : 1.5;
    if (s > .22 && s < 1.40) { g.save(); g.translate(1.0, 1.7); bainha(g, v, c, 1.02, true); g.fillStyle = 'rgba(24,8,2,.34)'; g.fill(); g.restore(); }
    bainha(g, v, c, 1, true); g.fillStyle = cor; g.fill(); g.save(); g.clip();
    const lado = (i, q) => entreP([c.x, c.y], v[i], q); g.fillStyle = clara; g.beginPath(); g.moveTo(...lado(0, .16)); g.quadraticCurveTo(...lado(1, .5), ...lado(2, .22)); g.quadraticCurveTo(...lado(1, .98), ...lado(0, 1.02)); g.quadraticCurveTo(...lado(7, .62), ...lado(0, .16)); g.globalAlpha *= .75; g.fill(); g.globalAlpha /= .75;
    g.fillStyle = escura; for (const [i, j] of [[4, 5], [6, 7]]) { g.beginPath(); g.moveTo(...lado(i, .2)); g.quadraticCurveTo(...lado(j, .55), ...lado(i, 1.05)); g.quadraticCurveTo(...entreP(lado(i, .6), lado(j, .5), .28), ...lado(i, .2)); g.fill(); }
    g.strokeStyle = escura; g.lineWidth = .7; for (const [i, q0, q1] of [[0, .22, .78], [2, .24, .74], [5, .3, .74]]) { g.beginPath(); g.moveTo(...lado(i, q0)); g.quadraticCurveTo(...entreP(lado(i, .5), lado((i + 1) % 8, .5), .16), ...lado(i, q1)); g.stroke(); }
    g.restore();
    if (fino) { bainha(g, v, c, .86, true); g.strokeStyle = '#ffe0bd'; g.lineWidth = .5; g.setLineDash([1.5, 1.25]); g.stroke(); g.setLineDash([]); }
    const a = entreP(v[3], v[4], .45), b = entreP(v[4], v[5], .5), m = entreP(a, b, .5), n = [2 * m[0] - v[4][0], 2 * m[1] - v[4][1]]; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...entreP(a, n, .7), ...entreP(n, m, .12)); g.quadraticCurveTo(...entreP(b, n, .7), ...b); g.closePath(); g.fillStyle = clara; g.fill(); g.strokeStyle = risco; g.lineWidth = w * .8; g.stroke();
    bainha(g, v, c, 1, true); g.strokeStyle = risco; g.lineWidth = w; g.stroke(); g.restore();
  },
  tv(g, T, { q, antena, k, chuvisco: suja = 0, barras = 0, rola = 0, ruim = 0, botao = 0, fecha = null, tapa = 0 }, parado, fino) {
    const [ax, ay] = naPlaca(0, .70); g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    if (antena > .02) for (const lado of [-1, 1]) {                                                // a antena, com palha de aço na ponta
      const a = (-90 + lado * (36 + ruim * 7 * sin(k * 1.9 + lado))) * PI / 180, L = 15.5 * antena, x = ax + lado * 1.2 + cos(a) * L, y = ay + sin(a) * L; for (const [cor, w] of [['#15110d', 1.5], ['#d9dee2', .8]]) { g.strokeStyle = cor; g.lineWidth = w; g.beginPath(); g.moveTo(ax + lado * 1.2, ay); g.lineTo(x, y); g.stroke(); }
      g.fillStyle = '#6f757b'; g.beginPath(); g.arc(x, y, 2.3 * min(1, antena), 0, 2 * PI); g.fill(); g.strokeStyle = '#d3d8dc'; g.lineWidth = .28; g.beginPath(); for (let i = 0; i < (fino ? 26 : 8); i++) { const b = 2 * PI * sorte(i + 30 + lado), r = 2.6 * (.35 + .65 * sorte(i + 60)), c = b + 1.2 + sorte(i) * 2; g.moveTo(x + cos(b) * r, y + sin(b) * r); g.quadraticCurveTo(x + cos(b + .8) * r * .3, y + sin(b + .8) * r * .3, x + cos(c) * r, y + sin(c) * r); } g.stroke();
    }
    g.globalAlpha *= q; tampa(g, folha(1.93, .725, .20), degrade(g, 51, 74, [[0, '#efe6cc'], [.5, '#d8caa4'], [1, '#a8966c']]), '#2b2013', .7);
    for (let i = 0; i < 5; i++) { const [x0, y0] = naPlaca(-1.76, .34 - i * .17), [x1, y1] = naPlaca(-1.38, .34 - i * .17); g.strokeStyle = '#57492c'; g.lineWidth = .75; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    for (const [v, r, gira] of [[.27, .20, botao], [-.26, .15, 20]]) { const [x, y] = naPlaca(1.57, v), R = r * 14; g.fillStyle = '#2b2219'; g.beginPath(); g.arc(x, y, R, 0, 2 * PI); g.fill(); g.fillStyle = '#8d836f'; g.beginPath(); g.arc(x, y, R * .62, 0, 2 * PI); g.fill(); g.save(); g.translate(x, y); g.rotate(gira * PI / 180); g.strokeStyle = '#fff6df'; g.lineWidth = .7; g.beginPath(); g.moveTo(0, -R * .1); g.lineTo(0, -R * .92); g.stroke(); g.restore(); }
    tampa(g, folha(1.27, .635, .30), '#1c1712', '#6b5c3c', .5); const tela = folha(1.18, .575, .27), x0 = 54, w = 36, y0 = 53.5, h = 19.5; g.save(); g.clip(tela); g.fillStyle = '#050606'; g.fillRect(x0, y0, w, h);
    const imagem = () => {
      const f = g.createRadialGradient(T.cx, T.cy, 1, T.cx, T.cy, 19); f.addColorStop(0, '#6f7a76'); f.addColorStop(.6, '#4a5350'); f.addColorStop(1, '#1f2523'); g.fillStyle = f; g.fillRect(x0, y0, w, h);
      if (barras) ['#d8d8d8', '#d6cf1e', '#1ecad0', '#22c42c', '#cf28c8', '#d22a22', '#2430cf'].forEach((c, i) => { g.fillStyle = c; g.fillRect(x0 + 1.4 + i * 4.75, y0, 4.8, h); });
      for (const m of rola ? [rola * h, rola * h - h] : [0]) { g.save(); g.translate(ruim * 1.6 * (sorte(k) - .5), m); g.lineJoin = 'round'; if (barras && T.digitos.length > 1) { g.translate(T.cx, T.cy); g.scale(.74, .74); g.translate(-T.cx, -T.cy); } if (ruim > .05) { g.save(); g.translate(2.1, 0); g.fillStyle = 'rgba(235,245,240,.30)'; g.fill(T.todos); g.restore(); } g.strokeStyle = barras ? '#0a0a0a' : 'rgba(8,12,10,.75)'; g.lineWidth = barras ? 2.2 : 1.3; g.stroke(T.todos); g.fillStyle = '#f7fbf8'; g.fill(T.todos); g.restore(); }
      if (rola) { g.fillStyle = '#060807'; g.fillRect(x0, y0 + rola * h - 1.5, w, 3); }
      if (suja > .01) { g.save(); g.globalAlpha *= min(1, suja); g.imageSmoothingEnabled = false; g.drawImage(chuvisco(k), x0 - (k % 3), y0 - (k % 2), w + 4, h + 2); g.restore(); }
      if (fino) { g.fillStyle = 'rgba(0,0,0,.26)'; for (let y = y0; y < y0 + h; y += 1.05) g.fillRect(x0, y, w, .45); }
    };
    if (fecha == null) imagem(); else {
      const a = entre(fecha, 0, .13), b = entre(fecha, .13, .30), d = entre(fecha, .30, .85); g.translate(T.cx, T.cy);
      if (a < 1) { g.save(); g.scale(1 + .06 * a, max(.03, 1 - a ** 1.6)); g.translate(-T.cx, -T.cy); imagem(); g.fillStyle = `rgba(255,255,255,${.75 * a})`; g.fillRect(x0, y0, w, h); g.restore(); }
      else { const L = b < 1 ? 17 * (1 - b) ** 1.6 + .9 : .9 * (1 - .5 * d), v = 1 - d ** 1.5; g.globalCompositeOperation = 'lighter'; for (const [e, c] of [[5.5, .16], [2.8, .34], [1.3, .6]]) { g.save(); g.scale(L + e, e); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, `rgba(226,240,255,${c * v})`); r.addColorStop(1, 'rgba(226,240,255,0)'); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); } g.globalAlpha *= v; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, L, .55 + .35 * b, 0, 0, 2 * PI); g.fill(); }
    }
    g.restore();
    if (tapa > 0 && tapa < 1) { g.strokeStyle = `rgba(255,255,255,${1 - tapa})`; g.lineWidth = 1.5; g.beginPath(); for (const a of [-.55, 0, .55]) { const r0 = 3 + 5 * tapa, r1 = r0 + 5 * (1 - tapa); g.moveTo(15 - cos(a) * r0, 58 + sin(a) * r0); g.lineTo(15 - cos(a) * r1, 58 + sin(a) * r1); } g.stroke(); }
    g.restore();
  },

  senha(g, T, { q, falta, liga, som }, parado, fino) {
    const n = ((T.n - 1 - falta) % 45 + 45) % 45 + 1; g.save(); g.globalAlpha *= q; tampa(g, folha(1.94, .735, .12), '#a7adb4', '#23262a', .5); tampa(g, folha(1.86, .665, .08), degrade(g, 52, 74, [[0, '#1d1011'], [1, '#0a0606']]));
    if (fino) letras(g, 'SENHA', -1.30, .36, 3.4, '#f3efe9', .15); const [cx, cy] = naPlaca(fino ? .28 : 0, 0), L = 8.2, H = 14.2; [...String(n).padStart(2, '0')].forEach((d, i) => seteSegmentos(g, cx + (i ? .9 : -L - .9), cy - H / 2, L, H, d, liga));
    if (fino && som != null) { const [x, y] = naPlaca(1.44, 0); g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const v = max(0, 1 - abs(som * 3.4 - i - .4) / 1.3); g.strokeStyle = `rgba(255,96,72,${(.25 + .75 * v).toFixed(2)})`; g.lineWidth = .8; g.beginPath(); g.arc(x - 1.5, y, 2 + i * 2, -.7, .7); g.stroke(); } }
    g.restore();
  },

  onibus(g, T, { jeito, q, anda = 0, liga = 1, treme = 0 }, parado, fino) {
    g.save(); g.globalAlpha *= q; tampa(g, folha(1.94, .735, .10), '#2c2f33', '#0c0d0e', .5); const vidro = folha(1.87, .665, .06); tampa(g, vidro, '#0b0a08'); g.save(); g.clip(vidro);
    if (jeito === 'lona') {                                                                        // o pano preto com números claros, que sobe de um em um
      const passo = 21; for (let i = -4; i <= 2; i++) { const y = (i - anda) * passo + treme; if (abs(y) > passo * 1.1) continue; const n = i === 0 ? T.n : ((T.n + i * 13) % 45 + 45) % 45 + 1, N = tracos(n); g.save(); g.translate(0, y); g.fillStyle = '#17181a'; g.fillRect(40, T.cy - passo / 2, 64, passo + .1); g.fillStyle = '#f4efdf'; g.fill(N.todos); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = .35; g.beginPath(); g.moveTo(40, T.cy + passo / 2); g.lineTo(104, T.cy + passo / 2); g.stroke(); g.restore(); }
      g.fillStyle = degrade(g, 51, 74, [[0, 'rgba(0,0,0,.65)'], [.22, 'rgba(0,0,0,0)'], [.78, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.6)']]); g.fillRect(40, 48, 64, 30);
    } else { const fila = [0, 17, 31, 8, 26].map(d => (T.n - 1 + d) % 45 + 1); painelDeLuz(g, fila.map((n, i) => [n, (anda - i) * -40]).filter(([, x]) => abs(x) < 46), liga, fino); }
    g.restore(); g.restore();
  },

  vela(g, T, { q, t, chama, vento, fumaca, vulcao }, parado, fino) {
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; const pavios = T.digitos.map(d => { const alto = d.voltas.flat().filter(p => p[1] < d.y0 + .5); return [alto.reduce((s, p) => s + p[0], 0) / alto.length, d.y0]; });
    if (chama > .02 || vulcao > .02) pavios.forEach(([x, y]) => { const r = 19 * min(1.1, chama) * (.93 + .07 * sin(t * 17 + x)); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha *= .55; g.drawImage(luzQuente(), x - r, y - 5 - r, 2 * r, 2 * r); g.restore(); });
    g.globalAlpha *= q; T.digitos.forEach((d, i) => {                                               // a cera: rosa, com beirada branca, como as velas de número
      g.save(); g.translate(.5, .8); g.fillStyle = g.strokeStyle = 'rgba(20,10,4,.45)'; g.lineWidth = 1.8; g.fill(d.caminho); g.stroke(d.caminho); g.restore(); g.strokeStyle = '#fffaf3'; g.lineWidth = 1.9; g.stroke(d.caminho); g.fillStyle = degrade(g, d.y0, d.y1, [[0, '#ff9ac6'], [.35, '#f5529b'], [1, '#d42277']]); g.fill(d.caminho);
      if (fino) { g.save(); g.clip(d.caminho); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = .7; for (let j = -2; j < 9; j++) { g.beginPath(); g.moveTo(d.x0 - 2, d.y0 + j * 3.1); g.lineTo(d.x1 + 2, d.y0 + j * 3.1 - 5); g.stroke(); } g.restore(); }
      const [x, y] = pavios[i]; g.strokeStyle = '#2a211b'; g.lineWidth = .8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + .2, y - 1.9); g.stroke(); });
    pavios.forEach(([x, y], i) => {
      if (vulcao > .02) prata(g, x, y - 1.5, t, vulcao, fino, i); else if (chama > .02) labareda(g, x + .2, y - 1.4, t + i * .37, chama, vento);
      if (fumaca > 0 && fumaca < 1.3) for (let j = 0; j < (fino ? 9 : 4); j++) { const s = entre(fumaca - j * .06, 0, .95); if (s <= 0 || s >= 1) continue; const r = 1.0 + 2.6 * s; g.save(); g.globalAlpha *= .34 * sin(PI * s); g.drawImage(nevoa(), x + 1.8 * sin(s * 5 + i) * s + vento * 1.5 * s - r, y - 2 - 13 * s - r, 2 * r, 2 * r); g.restore(); }
    }); g.restore();
  },

  amarelinha(g, T, { q, t, jeito, risca }, parado, fino) {
    const N = T.digitos.length, S = 13.2, casas = N > 1 ? [-1.5, -.5, .5, 1.5] : [-2, -1, 0, 1, 2], giz = '#f6f3ea'; g.save(); g.globalAlpha *= q; tampa(g, folha(1.94, .735, .10), degrade(g, 51, 74, [[0, '#5a5a62'], [1, '#434349']]), '#24242a', .5); g.save(); g.clip(folha(1.92, .72, .09)); g.lineCap = 'round'; g.lineJoin = 'round';
    if (fino) { g.fillStyle = 'rgba(255,255,255,.10)'; for (let i = 0; i < 70; i++) g.fillRect(45 + 54 * sorte(i), 51 + 23 * sorte(i + 100), .5, .5); g.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 60; i++) g.fillRect(45 + 54 * sorte(i + 200), 51 + 23 * sorte(i + 300), .6, .6); }
    casas.forEach((c, i) => { const s = entre(risca, i / casas.length * .7, i / casas.length * .7 + .3), x = T.cx + c * S; if (s <= 0) return; const pts = []; for (let j = 0; j <= 28; j++) { const f = j / 7, l = floor(f) % 4, k = f % 1, [a, b] = [[-1 + 2 * k, -1], [1, -1 + 2 * k], [1 - 2 * k, 1], [-1, 1 - 2 * k]][j === 28 ? 0 : l]; pts.push([x + (j === 28 ? -1 : a) * (S / 2) + (sorte(i * 40 + j) - .5) * .16, T.cy + (j === 28 ? -1 : b) * 7.9 + abs(x - 72) ** 2 * -.0028 + (sorte(i * 70 + j) - .5) * .16]); } for (const [w, a, d] of [[1.05, .45, 0], [.6, .8, .12]]) { g.strokeStyle = `rgba(246,243,234,${a})`; g.lineWidth = w; g.beginPath(); pts.slice(0, 1 + round(28 * s)).forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](p[0] + d, p[1] - d)); g.stroke(); } if (fino && i === (N > 1 ? 3 : 3) && s >= 1) { g.save(); g.font = '700 4.4px "Comic Sans MS", "Atkinson Hyperlegible Next", sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(246,243,234,.85)'; g.fillText('céu', x, T.cy - 1.6); g.restore(); } }); g.restore();
    const H = .25, pula = (s, n, de) => { const j = floor(s / H), f = s / H - j; return s <= 0 ? { x: de, y: 0, a: 0, f: 0 } : j >= n ? { x: de + n, y: 0, a: 0, f: 0, caiu: s - n * H } : { x: de + j + suave(f), y: 6.2 * 4 * f * (1 - f), a: (j % 2 ? 1 : -1) * 11 * sin(PI * f), f }; };
    const alvo = N > 1 ? 1.5 : 1, onde = (d, k) => { const atras = (N - 1 - k) * .12;
      if (jeito === 'pulinho') { const s = t - .42, j = floor(s / .42), f = s / .42 - j; return s <= 0 || j >= 2 ? { x: 0, y: 0, a: 0, caiu: s - .84 } : { x: 0, y: (j ? 7.4 : 5) * 4 * f * (1 - f), a: (k ? 1 : -1) * 5 * sin(PI * f) }; }
      if (jeito === 'volta') { const s = t - .75 - atras, vai1 = pula(s, 1, 0); if (s < .25 + .3) return vai1; const r = pula(s - .55, 1, 0); return { ...r, x: 1 - r.x, a: -r.a }; }
      return pula(t - .95 - atras, 3, -3); };
    const pedra = jeito === 'pulinho' ? null : (() => { const de = jeito === 'volta' ? .22 : .5, f = entre(t, de, de + .36), some = jeito === 'volta' ? 1 - vai(t, 1.12, 1.22) : 1; return f > 0 && some > 0 ? { x: T.cx - 34 + (alvo * S + 34) * f, y: T.cy + 5.2 - 26 * f * (1 - f) - (f >= 1 ? 1.1 * sin(PI * entre(t, de + .36, de + .48)) : 0), a: 560 * f, some } : null; })();
    if (pedra) { g.save(); g.globalAlpha *= pedra.some; g.translate(pedra.x, pedra.y); g.rotate(pedra.a * PI / 180); g.fillStyle = '#c9562f'; g.strokeStyle = '#5c2110'; g.lineWidth = .4; g.beginPath(); for (const [i, [x, y]] of [[-1.9, -.7], [-.4, -1.5], [1.7, -.9], [2, .6], [.2, 1.3], [-1.6, .9]].entries()) g[i ? 'lineTo' : 'moveTo'](x, y); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    T.digitos.forEach((d, k) => {
      const o = onde(d, k), x = o.x * S, entrou = jeito === 'ida' ? entre(o.x, -3, -2.6) : 1; if (entrou <= 0) return; g.save(); g.globalAlpha *= entrou;
      if (o.caiu > 0 && o.caiu < .3 || o.y > 0 && o.f < .25 && o.f > 0) { const s = o.caiu > 0 ? o.caiu / .3 : o.f * 2; for (let i = 0; i < 5; i++) { const r = 1 + 1.6 * s; g.save(); g.globalAlpha *= .35 * (1 - s); g.drawImage(nevoa(), d.cx + x + (i - 2) * 3.4 * (.6 + s) - r, d.y1 - 1 - 2 * s * sorte(i) - r, 2 * r, 2 * r); g.restore(); } }
      g.fillStyle = `rgba(0,0,0,${.34 - .02 * o.y})`; g.beginPath(); g.ellipse(d.cx + x, d.y1 + .2, 5.2 - .25 * o.y, .9, 0, 0, 2 * PI); g.fill();
      g.translate(d.cx + x, d.y1 - o.y); g.rotate(o.a * PI / 180); g.translate(-d.cx, -d.y1); g.fillStyle = giz; g.fill(d.caminho); if (fino) { g.save(); g.clip(d.caminho); g.strokeStyle = 'rgba(92,92,100,.42)'; g.lineWidth = .32; for (let j = 0; j < 13; j++) { const y = d.y0 - 4 + j * 1.75 + sorte(j + k * 9); g.setLineDash([1.2 + 2 * sorte(j), .8 + 1.6 * sorte(j + 5)]); g.beginPath(); g.moveTo(d.x0 - 1, y + 4); g.lineTo(d.x1 + 1, y); g.stroke(); } g.restore(); } g.restore(); });
    g.restore();
  },

  estrelinha(g, T, { t, p, juntas, frio, chuva, some }, parado, fino) {
    const L = T.digitos.map(maoDe), total = L.reduce((s, m) => s + m.fim, 0) + (L.length - 1) * 5; g.save(); let antes = 0; parado();
    T.digitos.forEach((d, k) => {
      const m = L[k], s = juntas ? p * m.fim : p * total - antes; antes += m.fim + 5; if (s <= 0) return; const cabeca = min(s, m.fim), idade = c => (juntas ? (cabeca - c) / m.fim : (p * total - (antes - m.fim - 5) - c) / total) + frio * .55;
      if (some > .01) { g.save(); g.globalAlpha *= some * (chuva ? 1 - vai(chuva, 0, .5) : 1); if (s >= m.fim || p >= 1) { g.save(); g.globalAlpha *= .8; clarao(g, { ...T, n: T.n + 'e' + k, todos: d.caminho }, [255, 150, 40], .75, fino); g.restore(); } g.clip(d.caminho); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 6.4;
        for (const r of m.riscos) for (let i = 1; i < r.length; i++) { if (r[i - 1][2] > cabeca) break; const a = r[i - 1], b = r[i], q = idade(b[2]), f = min(1, (cabeca - a[2]) / (b[2] - a[2] || 1)); g.strokeStyle = quenteDe(q); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); g.stroke(); } g.restore(); }
      if (p < 1 && s < m.fim + 4) { const [x, y] = m.em(cabeca); faisca(g, x, y, t, fino, k); }
    });
    if (chuva > 0) { g.save(); g.globalCompositeOperation = 'lighter'; const N = fino ? 90 : 26; for (let i = 0; i < N; i++) { const m = L[i % L.length], [x0, y0] = m.em(sorte(i) * m.fim), s = chuva - sorte(i + 40) * .35; if (s <= 0 || s > .95) continue; const x = x0 + (sorte(i + 80) - .5) * 14 * s, y = y0 - 5 * s + 34 * s * s; g.fillStyle = `rgba(255,${190 + 50 * sorte(i) | 0},${90 + 90 * sorte(i + 3) | 0},${(1 - s / .95).toFixed(2)})`; g.beginPath(); g.arc(x, y, .42 + .25 * sorte(i + 7), 0, 2 * PI); g.fill(); } g.restore(); }
    g.restore();
  },

  vagalumes(g, T, { t, voa, sai, some }, parado, fino) {
    const pts = pousosDe(T, fino); g.save(); parado(); let cheio = 0; g.globalCompositeOperation = 'lighter';
    const lista = pts.map(([x, y], i) => { const chega = .45 + 1.15 * sorte(i + 11), s = entre(t, chega - (voa ? .75 : 0), chega), f = sai - .35 * sorte(i + 21); let X = x, Y = y, q = voa ? entre(t, .1 + .4 * sorte(i), .5 + .4 * sorte(i)) : vai(t, chega - .1, chega + .12);
      if (voa && s < 1) { const a = 2 * PI * sorte(i + 31), de = [72 + cos(a) * (44 + 22 * sorte(i + 41)), 46 + sin(a) * (26 + 12 * sorte(i + 51))], v = suave(s); X = de[0] + (x - de[0]) * v + sin(t * 4 + i) * 4 * (1 - v); Y = de[1] + (y - de[1]) * v + cos(t * 3.3 + i * 2) * 3.4 * (1 - v); }
      if (voa && f > 0) { X += (sorte(i + 61) - .5) * 46 * f + sin(t * 5 + i) * 2.5 * f; Y -= 34 * f * f + 8 * f; } cheio += s >= 1 && f <= 0 ? 1 : 0; return [X, Y, q * (.62 + .38 * sin(t * (3 + 3 * sorte(i + 71)) + i * 2.1)) * (voa ? 1 - vai(f, .35, .8) : some)]; });
    cheio /= pts.length; if (cheio > .02) { g.save(); g.globalAlpha *= .6 * cheio * some; clarao(g, T, [96, 220, 40], .6, fino); g.globalCompositeOperation = 'source-over'; g.globalAlpha *= .8; g.fillStyle = '#2f7414'; g.fill(T.todos); g.restore(); }
    for (const [x, y, q] of lista) { if (q <= .02) continue; const r = (fino ? 2.3 : 4.0) * (.75 + .35 * q); g.save(); g.globalAlpha *= q; g.drawImage(verde(), x - r, y - r, 2 * r, 2 * r); g.fillStyle = '#f4ffd0'; g.beginPath(); g.arc(x, y, fino ? .52 : .8, 0, 2 * PI); g.fill(); g.restore(); }
    g.restore();
  },

  parque(g, T, { t, jeito, monta, liga }, parado, fino) {
    const natal = jeito === 'natal', CORES = natal ? ['#ff3b30', '#2ee05a', '#ffd02e', '#3d8bff'] : ['#ff4338', '#ffd23a', '#35c8ff', '#ff62b8'], N = fino ? 28 : 18, passo = floor(t / .24); g.save(); parado();
    const pts = natal ? Array.from({ length: N }, (_, i) => { const f = i / N * 2 * PI, x = 72 + 31.5 * cos(f) * (1 + .02 * sin(f * 9)), y = 61.6 + 14.2 * sin(f) + 1.3 * sin(f * 11) - (cos(f) ** 2) * 1.6; return [x, y]; }) : volta(N);
    const acesa = i => jeito === 'cores' ? passo % CORES.length === i % CORES.length || passo % 9 === 8 : natal ? sin(t * (5 + 3 * sorte(i % 4)) + (i % 4) * 1.7) > -.15 : (i + passo) % 2 === 0;
    if (natal) { g.strokeStyle = '#1f6b33'; g.lineWidth = .7; g.globalAlpha *= monta; g.beginPath(); pts.forEach(([x, y], i) => { const [a, b] = pts[(i + N - 1) % N]; g.moveTo(a, b); g.quadraticCurveTo((a + x) / 2 + (72 - x) * .04, (b + y) / 2 + 1.5, x, y); }); g.stroke(); g.globalAlpha /= monta || 1; }
    const forca = liga * (jeito === 'alterna' ? (passo % 2 ? .75 : 1) : .9); if (forca > .01) { clarao(g, T, natal ? [255, 210, 120] : [255, 206, 96], forca * 1.1, fino); g.save(); g.globalAlpha *= min(1, forca * 1.2); g.lineJoin = 'round'; g.fillStyle = '#fff3cf'; g.fill(T.todos); g.save(); g.clip(T.todos); g.strokeStyle = 'rgba(255,170,50,.65)'; g.lineWidth = 1.2; g.stroke(T.todos); g.restore(); g.restore(); }
    pts.forEach(([x, y], i) => { const s = entre(monta, i / N * .6, i / N * .6 + .4); if (s <= 0) return; const c = CORES[i % CORES.length], on = liga > .5 && acesa(i), r = (natal ? 1.35 : fino ? 1.75 : 2.3) * s; if (on) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha *= .85; g.drawImage(luzDe(c), x - r * 3.4, y - r * 3.4, r * 6.8, r * 6.8); g.restore(); } g.fillStyle = on ? c : escura(c); g.strokeStyle = 'rgba(12,8,6,.75)'; g.lineWidth = .35; g.beginPath(); g.arc(x, y, r, 0, 2 * PI); g.fill(); g.stroke(); g.fillStyle = on ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(x - r * .22, y - r * .25, r * (on ? .52 : .28), 0, 2 * PI); g.fill(); });
    g.restore();
  },

  cartaz(g, T, { jeito, cola, p, preto2, velho, cai, abre, gira }, parado, fino) {
    parado(); const papel = (N, P, S, { y = 0, ang = 0, q = 1 }) => {
      if (q <= 0) return; g.save(); g.globalAlpha *= q; g.translate(T.cx, T.cy + y); g.rotate((gira + ang) * PI / 180); const e = jeito === 'estrela' ? max(.01, abre) : 1.35 - .35 * suave(cola); g.scale(e, e); g.translate(-T.cx, -T.cy); g.globalAlpha *= jeito === 'estrela' ? 1 : min(1, cola * 2.5);
      const f = jeito === 'estrela' ? guarda('estrela', estrelaDePromocao) : folha(2.02, .80, .03); g.save(); g.translate(.9, 1.5); g.fillStyle = 'rgba(0,0,0,.42)'; g.fill(f); g.restore(); tampa(g, f, degrade(g, 50, 76, [[0, '#ffea3d'], [1, '#ffd400']]), jeito === 'estrela' ? '#e5141f' : '#b38c00', jeito === 'estrela' ? 1.5 : .3);
      if (jeito !== 'estrela') for (const u of [-1.72, 1.72]) { const [x, y0] = naPlaca(u, .74); g.save(); g.translate(x, y0); g.rotate(u > 0 ? .5 : -.5); g.fillStyle = 'rgba(255,250,226,.78)'; g.fillRect(-4, -1.5, 8, 3); g.restore(); }
      if (S > 0) { g.save(); g.globalAlpha *= S; g.translate(1.15, 1.0); g.fillStyle = '#17120c'; g.fill(N.todos); g.restore(); }
      const L = N.digitos.map(maoDe), total = L.reduce((s, m) => s + m.fim, 0) + (L.length - 1) * 6; let antes = 0, mao = null; if (P >= 1) { g.fillStyle = '#e5141f'; g.fill(N.todos); }
      N.digitos.forEach((d, k) => { const m = L[k], s = P * total - antes; antes += m.fim + 6; if (s <= 0) return; const c = min(s, m.fim); g.save(); g.clip(d.caminho); g.lineCap = 'round'; g.lineJoin = 'round'; if (P < 1) { g.strokeStyle = '#e5141f'; g.lineWidth = 6.8; ate(g, m, c, 0); } if (fino) for (const [o, cor, w] of [[-1.5, 'rgba(255,128,116,.55)', .34], [-.4, 'rgba(255,150,136,.4)', .26], [.7, 'rgba(160,6,16,.45)', .34], [1.6, 'rgba(255,128,116,.45)', .28]]) { g.strokeStyle = cor; g.lineWidth = w; ate(g, m, c, o); } g.restore(); if (P < 1 && s < m.fim + 6) mao = m.em(c); });
      if (mao) pincel(g, mao[0], mao[1]); g.restore(); };
    papel(T, p, preto2, solta(cai)); if (velho != null) papel(tracos((T.n + 43) % 45 + 1), 1, 1, solta(velho));
  },

  cordel(g, T, { jeito, q, p = 1, cai, rolo = 0, bloco = null, anda = 0, balanca = 0 }, parado, fino) {
    parado(); g.save(); g.globalAlpha *= q; const { y = 0, ang = 0, q: some = 1 } = solta(cai);
    if (jeito === 'varal') {
      g.strokeStyle = '#c9b48a'; g.lineWidth = .55; g.beginPath(); g.moveTo(24, 46.5); g.quadraticCurveTo(72, 50.5, 120, 46.5); g.stroke(); g.save(); g.translate(anda, 0); g.save(); g.translate(0, 49); g.transform(1, 0, balanca, 1 - .05 * abs(balanca), 0, 0); g.translate(0, -49); g.save(); g.translate(1, 1.4); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(52, 49, 40, 27); g.restore(); xilogravura(g, T, fino, true); g.restore();
      for (const x of [57, 87]) { g.fillStyle = '#d9a35c'; g.strokeStyle = '#6b4319'; g.lineWidth = .3; g.beginPath(); g.roundRect(x - 1, 45.6, 2, 6.4, .5); g.fill(); g.stroke(); g.fillStyle = '#6d7278'; g.fillRect(x - 1.1, 48, 2.2, .7); } g.restore(); g.restore(); return;
    }
    g.save(); g.globalAlpha *= some; g.translate(T.cx, T.cy + y); g.rotate(ang * PI / 180); g.translate(-T.cx, -T.cy); g.save(); g.translate(.7, 1.2); g.fillStyle = 'rgba(0,0,0,.4)'; g.fill(folha(1.98, .77, .03)); g.restore(); tampa(g, folha(1.98, .77, .03), '#e9d8ad', '#8a744a', .3);
    const x = 42 + 62 * p; g.save(); if (jeito === 'rolo' && p < 1) { g.beginPath(); g.rect(30, 40, x - 30, 50); g.clip(); } if (p > 0) xilogravura(g, T, fino, false); g.restore(); g.restore();
    if (rolo > 0) { g.save(); g.globalAlpha *= rolo; g.strokeStyle = '#8d939a'; g.lineWidth = 1.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 48.5); g.lineTo(x, 45); g.lineTo(x + 4, 43); g.stroke(); g.fillStyle = '#b8752f'; g.strokeStyle = '#5c3510'; g.lineWidth = .35; g.beginPath(); g.roundRect(x + 2.4, 31, 3.4, 12.5, 1.6); g.fill(); g.stroke(); const f = g.createLinearGradient(x - 3.4, 0, x + 3.4, 0); f.addColorStop(0, '#0b0a0a'); f.addColorStop(.35, '#55504e'); f.addColorStop(.6, '#1d1a19'); f.addColorStop(1, '#050505'); g.fillStyle = f; g.beginPath(); g.roundRect(x - 3.4, 48.5, 6.8, 28.5, 1.4); g.fill(); g.restore(); }
    if (bloco) { g.save(); g.globalAlpha *= bloco.q; g.translate(T.cx, T.cy - (bloco.esc - 1) * 16); g.scale(bloco.esc, bloco.esc); g.translate(-T.cx, -T.cy); g.save(); g.translate(1.5 + 5 * (bloco.esc - 1), 2 + 9 * (bloco.esc - 1)); g.fillStyle = 'rgba(0,0,0,.4)'; g.fill(folha(1.96, .75, .06)); g.restore(); tampa(g, folha(1.96, .75, .06), degrade(g, 50, 75, [[0, '#c98d4c'], [1, '#8f5a26']]), '#4a2b0e', .5); g.save(); g.clip(folha(1.94, .73, .06)); g.strokeStyle = 'rgba(84,46,14,.5)'; g.lineWidth = .4; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(42, 52 + i * 2.7); g.bezierCurveTo(60, 50.5 + i * 2.7 + sorte(i) * 2, 84, 54 + i * 2.7 - sorte(i + 9) * 2, 102, 52 + i * 2.7); g.stroke(); } g.restore(); g.restore(); }
    g.restore();
  },
};

// O outro lado da placa: uma figurinha brilhante, com o x2
export function costas(g, txt, t, fino) {
  g.save(); tampa(g, folha(1.94, .735, .14), '#fdfcf7', '#4a3a18', .5); g.save(); g.clip(folha(1.83, .63, .09)); const m = 26 * sin(t * 2.6), f = g.createLinearGradient(30 + m, 46, 112 + m, 80); ['#ff8fcf', '#ffd45e', '#b9ff8f', '#74ecff', '#b096ff', '#ff8fcf', '#ffd45e'].forEach((c, i) => f.addColorStop(i / 6, c)); g.fillStyle = f; g.fillRect(40, 46, 64, 34);
  if (fino) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = .32; g.beginPath(); for (let x = 26; x < 116; x += 4) { g.moveTo(x, 48); g.lineTo(x + 15, 78); g.moveTo(x + 15, 48); g.lineTo(x, 78); } g.stroke(); } g.restore();
  g.lineCap = 'round'; g.lineJoin = 'round'; const d = algarismo(txt.slice(1)), xis = () => { g.beginPath(); g.moveTo(58.6, 62.2); g.lineTo(65.4, 69.4); g.moveTo(65.4, 62.2); g.lineTo(58.6, 69.4); g.stroke(); }; g.strokeStyle = '#1a1446'; g.lineWidth = 6.4; xis(); g.save(); g.translate(77.4, 63.2); g.lineWidth = 2.6; g.stroke(d); g.fillStyle = '#fff'; g.fill(d); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 3.7; xis(); g.restore();
}
let guardadas = {}; const guarda = (nome, faz) => guardadas[nome] || (guardadas[nome] = faz()), luzQuente = () => guarda('quente', () => bola([255, 150, 50])), nevoa = () => guarda('nevoa', () => bola([205, 200, 208]));
function labareda(g, x, y, t, q, vento) {                                                             // uma chama de vela: gota laranja, miolo amarelo e pé azul
  const h = 8.2 * q * (1 + .08 * sin(t * 13) + .05 * sin(t * 29)) * (1 - .35 * vento), w = 2.0 * min(1, q * 1.1), s = (sin(t * 7.3) * .8 + sin(t * 17) * .35) * q + vento * 7.5, gota = (k, l) => { g.beginPath(); g.moveTo(x, y + .5); g.bezierCurveTo(x - w * l * 1.5, y - h * k * .12, x - w * l * .9 + s * .45, y - h * k * .55, x + s, y - h * k); g.bezierCurveTo(x + w * l * .9 + s * .45, y - h * k * .55, x + w * l * 1.5, y - h * k * .12, x, y + .5); };
  g.save(); gota(1, 1); g.fillStyle = degrade(g, y - h, y, [[0, 'rgba(255,120,20,.75)'], [.45, '#ff9d1f'], [1, '#ffd15c']]); g.fill(); gota(.72, .62); g.fillStyle = '#ffe98f'; g.fill(); gota(.45, .40); g.fillStyle = '#fffdf0'; g.fill(); g.fillStyle = 'rgba(70,120,255,.55)'; g.beginPath(); g.ellipse(x, y - .2, w * .62, .75 * min(1, q), 0, 0, 2 * PI); g.fill(); g.restore();
}
function prata(g, x, y, t, q, fino, semente) {                                                          // vela vulcão: uma fonte de faíscas prateadas
  const N = fino ? 46 : 14; g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < N; i++) { const vida = .34 + .3 * sorte(i + semente * 50), f = (t / vida + sorte(i + 90)) % 1, volta = floor(t / vida + sorte(i + 90)), a = -PI / 2 + (sorte(i * 3 + volta * 7 + semente) - .5) * .95, v = (34 + 20 * sorte(i + volta)) * q, s = f * vida, px = x + cos(a) * v * s, py = y + sin(a) * v * s + 34 * s * s, l = .05; g.strokeStyle = `rgba(${i % 3 ? '255,240,200' : '255,255,255'},${((1 - f) * min(1, q * 1.4)).toFixed(2)})`; g.lineWidth = .45; g.beginPath(); g.moveTo(px, py); g.lineTo(px - cos(a) * v * l, py - (sin(a) * v + 68 * s) * l); g.stroke(); }
  g.drawImage(luzQuente(), x - 3.4, y - 3.4, 6.8, 6.8); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, .8 * q, 0, 2 * PI); g.fill(); g.restore();
}
const SEGMENTOS = { 0: 'ABCDEF', 1: 'BC', 2: 'ABGED', 3: 'ABGCD', 4: 'FGBC', 5: 'AFGCD', 6: 'AFGECD', 7: 'ABC', 8: 'ABCDEFG', 9: 'ABCDFG' };
function seteSegmentos(g, x, y, w, h, d, liga) {                                                        // um dígito de painel: sete barras, e as apagadas aparecem de leve
  const e = 1.75, f = .28, m = h / 2, pt = { A: [[0, 0], [w, 0]], D: [[0, h], [w, h]], G: [[0, m], [w, m]], F: [[0, 0], [0, m]], E: [[0, m], [0, h]], B: [[w, 0], [w, m]], C: [[w, m], [w, h]] };
  const barra = k => { const [[x0, y0], [x1, y1]] = pt[k], deitada = y0 === y1, q = e / 2, a = f + q, p = new Path2D(), dentro = k === 'A' ? q : k === 'D' ? -q : 0, lado = k === 'F' || k === 'E' ? q : k === 'B' || k === 'C' ? -q : 0, v = deitada ? [[x0 + a, y0], [x0 + a + q, y0 - q], [x1 - a - q, y0 - q], [x1 - a, y0], [x1 - a - q, y0 + q], [x0 + a + q, y0 + q]] : [[x0, y0 + a], [x0 + q, y0 + a + q], [x0 + q, y1 - a - q], [x0, y1 - a], [x0 - q, y1 - a - q], [x0 - q, y0 + a + q]]; v.forEach(([X, Y], i) => p[i ? 'lineTo' : 'moveTo'](X + lado, Y + dentro)); p.closePath(); return p; };
  g.save(); g.transform(1, 0, -.09, 1, x + .09 * m, y); const acesas = SEGMENTOS[d]; for (const k of 'ABCDEFG') { const p = barra(k), on = liga && acesas.includes(k); g.fillStyle = on ? '#ff2d1c' : '#33100d'; g.fill(p); if (on) { g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; for (const [l, a] of [[4.6, .10], [2.6, .16], [1.1, .3]]) { g.strokeStyle = `rgba(255,50,24,${a})`; g.lineWidth = l; g.stroke(p); } g.restore(); } }
  g.restore();
}
const PASSO = 1.32, luzes = new Map(); let regua = null;
function pontosDe(n) {                                                                             // quais lâmpadas do painel acendem para mostrar o número n
  if (luzes.has(n)) return luzes.get(n); regua = regua || document.createElement('canvas').getContext('2d'); const N = tracos(n), v = []; for (let i = -16; i <= 16; i++) for (let j = -7; j <= 7; j++) if (regua.isPointInPath(N.todos, N.cx + i * PASSO, N.cy + j * PASSO)) v.push([i, j]); luzes.set(n, v); return v;
}
function painelDeLuz(g, lista, liga, fino) {                                                              // letreiro de lâmpadas laranja: as apagadas ficam marcadas, e o número anda de lâmpada em lâmpada
  const cx = 72, cy = 63.2; if (fino) { const p = guarda('apagadas', () => { const c = new Path2D(); for (let i = -21; i <= 21; i++) for (let j = -8; j <= 8; j++) { const [x, y] = [cx + i * PASSO, cy + j * PASSO]; c.moveTo(x + .42, y); c.arc(x, y, .42, 0, 2 * PI); } return c; }); g.fillStyle = '#33240c'; g.fill(p); }
  for (const [n, dx] of lista) { const X = round(dx / PASSO), a = max(.12, liga); if (!fino) { g.save(); g.translate(X * PASSO, 0); g.globalAlpha *= a; g.fillStyle = '#ffa51f'; g.fill(tracos(n).todos); g.restore(); continue; }
    const p = new Path2D(); for (const [i, j] of pontosDe(n)) { const x = cx + (i + X) * PASSO, y = cy + j * PASSO; if (abs(i + X) > 21) continue; p.moveTo(x + .56, y); p.arc(x, y, .56, 0, 2 * PI); } g.save(); g.globalAlpha *= a; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,140,20,.30)'; g.lineWidth = 1.5; g.stroke(p); g.restore(); g.fillStyle = '#ffb028'; g.fill(p); g.restore(); }
}

// O caminho da mão em cada algarismo: riscos com [x, y, distância andada], o comprimento todo e o ponto em cada distância
function maoDe(d) {
  if (d.mao) return d.mao; let s = 0, ant = null; const riscos = d.riscos.map(r => r.map(([x, y]) => { if (ant) s += hypot(x - ant[0], y - ant[1]); ant = [x, y]; return [x, y, s]; })), todos = riscos.flat();
  return d.mao = { riscos, fim: s, em(c) { let i = 1; while (i < todos.length - 1 && todos[i][2] < c) i++; const a = todos[i - 1], b = todos[i], f = min(1, max(0, (c - a[2]) / (b[2] - a[2] || 1))); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; } };
}
const ESFRIA = [[0, [255, 255, 255]], [.08, [255, 246, 200]], [.3, [255, 206, 90]], [.8, [255, 158, 44]], [1.6, [238, 116, 24]]];
const quenteDe = q => { for (let i = 1; i < ESFRIA.length; i++) if (q <= ESFRIA[i][0]) return rgba(mistura(ESFRIA[i - 1][1], ESFRIA[i][1], (q - ESFRIA[i - 1][0]) / (ESFRIA[i][0] - ESFRIA[i - 1][0])), 1); return rgba(ESFRIA[4][1], 1); };
function faisca(g, x, y, t, fino, semente) {                                                            // a estrelinha acesa: arame, clarão e riscos que estouram em estrelas
  const k = floor(t * 30); g.save(); g.lineCap = 'round'; g.strokeStyle = '#7d838b'; g.lineWidth = .7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 7, y + 17); g.stroke(); g.globalCompositeOperation = 'lighter'; g.drawImage(luzQuente(), x - 11, y - 11, 22, 22); g.drawImage(luzQuente(), x - 5, y - 5, 10, 10);
  for (let i = 0; i < (fino ? 24 : 10); i++) { const a = 2 * PI * sorte(i * 5 + k * 13 + semente), r0 = 1 + 2 * sorte(i + k), r1 = r0 + 2.5 + 6.5 * sorte(i * 7 + k * 3) ** 1.6, X = x + cos(a) * r1, Y = y + sin(a) * r1; g.strokeStyle = i % 3 ? 'rgba(255,226,140,.95)' : 'rgba(255,255,255,.95)'; g.lineWidth = .36; g.beginPath(); g.moveTo(x + cos(a) * r0, y + sin(a) * r0); g.lineTo(X, Y); if (fino && i % 2) for (let j = 0; j < 4; j++) { const b = a + j * PI / 2 + .6, e = .5 + .9 * sorte(i + j + k); g.moveTo(X, Y); g.lineTo(X + cos(b) * e, Y + sin(b) * e); } g.stroke(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 1.1, 0, 2 * PI); g.fill(); g.restore();
}
// ---------- o fogo de desenho animado, dentro da base ----------
const JANELA = [42, 49, 60, 27], temperatura = (cores, v) => { let i = 1; while (i < cores.length - 1 && v > cores[i][0]) i++; const [a, x] = cores[i - 1], [b, y] = cores[i]; return mistura(x, y, min(1, max(0, (v - a) / (b - a)))); };
// Uma língua de desenho animado, do vale A ao vale B, com a ponta em P: os vales são redondos, a barriga vai para um lado e a ponta cai para o outro
const lingua = (g, A, B, P, sobe) => { const [dx, dy] = [B[0] - A[0], B[1] - A[1]], mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, s = P[0] - mx - sobe[0], em = (q, h) => [mx + dx * q + s * h * .1 + sobe[0] * h, my + dy * q + sobe[1] * h]; g.bezierCurveTo(A[0] + dx * .20, A[1] + dy * .20, ...em(-.44, .52), ...P); g.bezierCurveTo(...em(.30, .50), B[0] - dx * .20, B[1] - dy * .20, ...B); };
const pingo = (g, x, y, r, tomba) => { g.moveTo(x + tomba * r, y - 2.5 * r); g.bezierCurveTo(x + .25 * r + tomba * r * .6, y - 1.4 * r, x + r, y - .8 * r, x + r, y); g.arc(x, y, r, 0, PI); g.bezierCurveTo(x - r, y - .8 * r, x - .25 * r + tomba * r * .6, y - 1.4 * r, x + tomba * r, y - 2.5 * r); g.closePath(); };
// O fogo de dentro: camadas de cor chapada, da mais funda à da frente, que é a mais clara e a mais baixa. [cor, cor no nível 3, altura do vale, altura da língua, largura]
const CAMADAS = [[[184, 26, 8], [214, 40, 8], .58, .48, 4.1], [[244, 88, 12], [255, 122, 18], .33, .46, 3.8], [[255, 172, 34], [255, 202, 58], .11, .43, 3.5], [[255, 234, 140], [255, 246, 190], -.08, .34, 3.2]];
function fogueira(g, T, t, nivel, forca, fino) {                                                   // no tamanho pequeno o fogo é mais alto e mais claro por igual, para o número continuar legível
  const pe = T.y1 + .4, alto = T.h * (fino ? [1, 1.3, 1.65] : [1, 1.6, 2.2])[nivel - 1] * forca, V = [.85, 1.05, 1.3][nivel - 1]; g.fillStyle = rgba(mistura([14, 11, 8], nivel === 3 ? [132, 16, 6] : [72, 9, 5], forca), 1); g.fillRect(T.x0 - 2, T.y0 - 2, T.w + 4, T.h + 4);
  CAMADAS.forEach(([cor, quente, vale, sobe, larg], c) => {
    const n = ceil((T.w + 8) / larg) + 1, x0 = 72 - n * larg / 2 + (c % 2) * larg / 2 + .8 * sin(V * t * 1.1 + c * 2), y0 = pe - alto * vale, onde = i => [x0 + (i - .5) * larg + .5 * sin(V * t * 2.3 + i * 2 + c), y0 - alto * .07 * sin(V * t * 2.9 + i * 1.7 + c)]; g.fillStyle = rgba(nivel === 3 ? quente : cor, 1); g.beginPath(); g.moveTo(x0 - larg, pe + 8); g.lineTo(...onde(0));
    for (let i = 0; i < n; i++) { const a = sorte(i * 3.7 + c * 11 + 60), b = sorte(i + c * 7 + 80), H = alto * sobe * (.70 + .44 * sin(V * t * (4.4 + 2 * a) + 6.28 * b)), A = onde(i), B = onde(i + 1); lingua(g, A, B, [(A[0] + B[0]) / 2 + larg * .46 * sin(V * t * (3.4 + 1.5 * b) + 6.28 * a), (A[1] + B[1]) / 2 - H], [0, -H]); }
    g.lineTo(x0 + n * larg, pe + 8); g.closePath();
    if (c < 3) for (let i = 0; i < 3; i++) { const v = V * t * (.8 + .4 * sorte(i + c * 9 + 20)) + sorte(i * 5 + c + 30), k = floor(v), p = v - k, x = T.x0 + T.w * sorte(i * 7 + k * 3.3 + c * 5 + 40); pingo(g, x + .8 * sin(6 * p + i), pe - alto * (vale + sobe * (.8 + .7 * p)), 1.05 * (1 - p) ** .5 * min(1, p * 6), .6 * sin(5 * p + i)); }          // os pingos de fogo que se soltam das pontas
    g.fill('nonzero');
  });
}
// O metal esquenta de dentro para fora: do latão ao vermelho escuro, e do vermelho ao laranja que emite luz. Os riscos, o filete e os parafusos continuam lá
const METAL = [[0, [60, 4, 2]], [.4, [168, 22, 5]], [.72, [226, 54, 8]], [1, [255, 98, 18]]];
function aquece(g, parado, T, t, nivel, q) {
  const [x, y, w, h] = JANELA, k = 3, vivo = 1 + .07 * sin(t * 4.3) * sin(t * 2.9 + 1), meio = nivel === 3 ? 1 : .8, beira = nivel === 3 ? .78 : 0, W = nivel === 3 ? 33 : T.w * .5 + 15, alto = nivel === 3 ? .5 : .62;
  const nova = () => { const c = document.createElement('canvas'); c.width = w * k; c.height = h * k; return c; }, forma = guarda('forma da placa', () => { const f = nova(), d = f.getContext('2d'); d.setTransform(k, 0, 0, k, -x * k, -y * k); parado.placa(d); return f; });
  const tela = guarda('metal', nova), c = tela.getContext('2d');
  for (const [modo, cor] of [['multiply', c => rgba(mistura([255, 255, 255], [255, 112, 52], min(1, c * 1.5)), 1)], ['lighter', c => rgba(temperatura(METAL, c), c * .62)]]) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'copy'; c.setTransform(k, 0, 0, k * alto, (72 - x) * k, (62.4 - y) * k); const f = c.createRadialGradient(0, 0, 3, 0, 0, W); for (let i = 0; i <= 6; i++) { const u = i / 6; f.addColorStop(u, cor(min(1, q * vivo * (meio + (beira - meio) * u * u * (3 - 2 * u))))); } c.fillStyle = f; c.fillRect(-60, -60, 120, 120);
    c.setTransform(k, 0, 0, k, -x * k, -y * k); c.globalCompositeOperation = 'destination-in'; c.drawImage(forma, x, y, w, h); g.save(); g.globalCompositeOperation = modo; g.drawImage(tela, x, y, w, h); g.restore();          // recortado no formato da placa
  }
  if (nivel === 3) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .34 * q * vivo; g.drawImage(luzDe('#ff5a14'), 72 - 50, 62 - 30, 100, 60); g.restore(); }                  // a luz do metal na madeira em volta
}
const verde = () => guarda('verde', () => bola([120, 235, 40])), luzDe = c => guarda('luz' + c, () => bola([1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)))), escura = c => guarda('esc' + c, () => rgba([1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) * .36), 1));
const pousos = new Map();
function pousosDe(T, fino) {                                                                       // onde os vaga-lumes pousam: espalhados por dentro dos algarismos
  const c = T.n + '|' + fino; if (pousos.has(c)) return pousos.get(c); regua = regua || document.createElement('canvas').getContext('2d'); const p = fino ? 1.95 : 3.3, v = []; let i = 0; for (let y = T.y0 + p * .4; y < T.y1; y += p * .87) for (let x = T.x0 + (i % 2) * p / 2; x < T.x1 + p; x += p) { i++; const X = x + (sorte(i) - .5) * p * .5, Y = y + (sorte(i + 500) - .5) * p * .4; if (regua.isPointInPath(T.todos, X, Y)) v.push([X, Y]); } pousos.set(c, v); return v;
}
const voltas = new Map();
function volta(N) {                                                                                // N lugares, com a mesma distância entre eles, na beirada da placa
  if (voltas.has(N)) return voltas.get(N); const c = contorno, ac = [0]; for (let i = 1; i <= c.length; i++) ac.push(ac[i - 1] + hypot(c[i % c.length][0] - c[i - 1][0], c[i % c.length][1] - c[i - 1][1])); const v = Array.from({ length: N }, (_, k) => { const s = ac[c.length] * k / N; let i = 1; while (ac[i] < s) i++; const f = (s - ac[i - 1]) / (ac[i] - ac[i - 1] || 1), a = c[i - 1], b = c[i % c.length]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }); voltas.set(N, v); return v;
}

function ate(g, m, c, o) {                                                                          // risca o caminho da mão até a distância c. o: quanto o risco fica de lado
  for (const r of m.riscos) { if (r[0][2] > c) break; g.beginPath(); for (let i = 0; i < r.length; i++) { const a = r[max(0, i - 1)], b = r[min(r.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * o, ny = (b[0] - a[0]) / l * o, q = r[i][2] > c ? m.em(c) : r[i]; g[i ? 'lineTo' : 'moveTo'](q[0] + nx, q[1] + ny); if (r[i][2] > c) break; } g.stroke(); }
}
function pincel(g, x, y) {                                                                           // pincel chato de cartazista, com a ponta em x, y
  g.save(); g.translate(x, y); g.rotate(-.62); g.lineJoin = 'round'; g.fillStyle = '#e5141f'; g.beginPath(); g.moveTo(-2.7, .4); g.lineTo(2.7, -.4); g.lineTo(2.5, 3.2); g.lineTo(-2.5, 3.2); g.closePath(); g.fill(); g.fillStyle = '#5a2a1c'; g.fillRect(-2.5, 2.8, 5, 2.6); g.fillStyle = '#c4c9ce'; g.strokeStyle = '#5f656b'; g.lineWidth = .3; g.fillRect(-2.7, 5.2, 5.4, 3); g.strokeRect(-2.7, 5.2, 5.4, 3); g.fillStyle = '#d69a45'; g.strokeStyle = '#6e4312'; g.beginPath(); g.moveTo(-2, 8.2); g.lineTo(2, 8.2); g.lineTo(1.1, 25); g.quadraticCurveTo(0, 26.6, -1.1, 25); g.closePath(); g.fill(); g.stroke(); g.restore();
}
function estrelaDePromocao() { const p = new Path2D(); for (let i = 0; i < 36; i++) { const a = i * PI / 18 - PI / 2, f = i % 2 ? .82 : 1; p[i ? 'lineTo' : 'moveTo'](72 + 31 * f * cos(a), 63.2 + 17.5 * f * sin(a)); } p.closePath(); return p; }
function xilogravura(g, T, fino, solto) {                                                            // o desenho do cordel: moldura, raios de sol e o número entalhado na madeira
  const papel = '#e9d8ad', tinta = '#17110c'; g.save(); if (solto) { g.fillStyle = papel; g.fillRect(52, 49, 40, 27); g.strokeStyle = '#8a744a'; g.lineWidth = .3; g.strokeRect(52, 49, 40, 27); }
  const borda = guarda('moldura' + solto, () => { const p = new Path2D(), poe = (a, b, c) => { p.moveTo(...a); p.lineTo(...b); p.lineTo(...c); p.closePath(); }; if (solto) for (let x = 53.2; x < 90.5; x += 2.35) { poe([x, 50.2], [x + 2.2, 50.2], [x + 1.1, 52.1]); poe([x, 74.8], [x + 2.2, 74.8], [x + 1.1, 72.9]); } else for (let u = -1.90; u < 1.82; u += .158) { poe(naPlaca(u, .70), naPlaca(u + .148, .70), naPlaca(u + .074, .575)); poe(naPlaca(u, -.70), naPlaca(u + .148, -.70), naPlaca(u + .074, -.575)); } return p; });
  g.fillStyle = tinta; g.fill(borda); const dentro = solto ? guarda('dentroSolto', () => { const p = new Path2D(); p.rect(53.6, 52.9, 36.8, 19.2); return p; }) : folha(1.86, .535, .02); g.save(); g.clip(dentro); g.beginPath(); for (let i = 0; i < 40; i++) { const a = i * PI / 20 + .04, b = a + .085, c = (a + b) / 2; g.moveTo(72 + 15 * cos(c), 62.8 + 9 * sin(c)); g.lineTo(72 + 46 * cos(a), 62.8 + 30 * sin(a)); g.lineTo(72 + 46 * cos(b), 62.8 + 30 * sin(b)); } g.fill(); g.restore(); g.strokeStyle = tinta; g.lineWidth = .55; g.stroke(dentro);
  g.save(); if (solto) { g.translate(72, 62.7); g.scale(.98, .98); g.translate(-T.cx, -T.cy); } g.lineJoin = 'round'; g.strokeStyle = papel; g.lineWidth = 3; g.stroke(T.todos); g.fillStyle = tinta; g.fill(T.todos);
  if (fino) { g.clip(T.todos); g.strokeStyle = papel; g.lineCap = 'round'; for (const d of T.digitos) { for (let j = 0; j < 9; j++) { const y = d.y0 + 1 + j * 1.8, a = sorte(j + d.x0) * 1.6; g.lineWidth = .32 + .22 * sorte(j); g.beginPath(); g.moveTo(d.x1 + .4, y); g.lineTo(d.x1 - 1.9 - a, y + 1.3); g.moveTo(d.x0 - .4, y + .8); g.lineTo(d.x0 + 1.0 + a * .6, y + 1.5); g.stroke(); } } g.fillStyle = papel; for (let i = 0; i < 60; i++) g.fillRect(T.x0 + T.w * sorte(i), T.y0 + T.h * sorte(i + 77), .28, .28); }
  g.restore(); g.restore();
}
