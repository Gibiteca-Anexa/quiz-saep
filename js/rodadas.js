// Rodadas dinâmicas (V4-7, regras aprovadas em 19/12 com "todos ok").
// Cada rodada começa desligada na configuração. A que o professor ligar acontece UMA vez, numa questão sorteada;
// duas rodadas nunca caem na mesma questão. "Contra a maré" (decidido 20/12) cai na questão de nível mais difícil da partida;
// se várias empatam nesse nível, sorteia entre elas. Sem nível conhecido (sem histórico), todas empatam e o sorteio é entre todas.
// "O dobro ou nada" (V3, confirmado 18/12) continua na última questão.
// Bônus (decidido 19/12) = metade dos pontos da questão.

import { NIVEIS } from './pontuacao.js';

export const TIPOS = ['dobro', 'consenso', 'meta', 'mare', 'tudo'];
export const LIMITE_MARE = 0.3; // Contra a maré: menos de 30% acertam

// Posição do nível: sem nível = 0 (abaixo de muito fácil).
const grau = nivel => NIVEIS.indexOf(nivel) + 1;

export const bonusDe = P => Math.round(P / 2);

// ligadas: lista de tipos ligados; rodadas: [{ nivel }] na ordem do jogo.
// Retorna { porIndice: Map indice -> tipo, fora: [tipos que não couberam] }.
export function sortearRodadas(ligadas, rodadas, rnd = Math.random) {
  const porIndice = new Map(), fora = [];
  const n = rodadas.length;
  const livre = i => !porIndice.has(i);
  const sortear = lista => lista[Math.floor(rnd() * lista.length)];
  const set = new Set(ligadas);
  // O dobro ou nada: última questão (V3).
  if (set.has('dobro') && n > 0) porIndice.set(n - 1, 'dobro');
  // Contra a maré primeiro: precisa da questão mais difícil, que ainda está livre.
  const ordem = ['mare', 'consenso', 'meta', 'tudo'].filter(x => set.has(x));
  for (const tipo of ordem) {
    let lugares = rodadas.map((r, i) => i).filter(livre);
    if (tipo === 'mare' && lugares.length) {
      const topo = Math.max(...lugares.map(i => grau(rodadas[i].nivel)));
      lugares = lugares.filter(i => grau(rodadas[i].nivel) === topo);
    }
    if (!lugares.length) { fora.push(tipo); continue; }
    porIndice.set(sortear(lugares), tipo);
  }
  return { porIndice, fora };
}
