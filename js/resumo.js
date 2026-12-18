// Resumo da turma (V2, aprovado em 17/12): junta todas as partidas abertas (anexos dos relatórios em PDF)
// e calcula o que a tela "Resumo da turma" mostra.
//   - Todas as partidas: medalhas, ranking geral (pontos somados e precisão), evolução dos acertos da turma.
//   - Última partida: ranking com precisão, acertos, maior e menor pontuação, certezas certas e
//     as questões em que a turma mais errou.
// Funções puras: trabalham só com números de placa. Os nomes entram depois, na tela.
// Partidas de relatórios da V1 não têm dados por placa: entram só na evolução e nos números da turma.

const ACERTO = new Set(['C', 'c']);
const ERRO = new Set(['E', 'e']);

function unicas(partidas) {
  const vistas = new Set(), out = [];
  for (const p of partidas || []) {
    if (!p || !p.id || vistas.has(p.id)) continue;
    vistas.add(p.id); out.push(p);
  }
  return out.sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
}

function taxaDaPartida(p) {
  let r = 0, a = 0;
  for (const q of Object.values(p.questoes || {})) { r += +q.respostas || 0; a += +q.acertos || 0; }
  return r ? a / r : null;
}

function precisao(codigos) {
  let r = 0, a = 0;
  for (const ch of codigos) { if (ACERTO.has(ch)) { a++; r++; } else if (ERRO.has(ch)) r++; }
  return { respostas: r, acertos: a, taxa: r ? a / r : null };
}

// Mínimo de respostas para concorrer à medalha de melhor precisão (evita 1 de 1 = 100%).
export const MIN_RESPOSTAS_PRECISAO = 5;

export function resumirTurma(partidas, { capacidades = {}, minRespostasPrecisao = MIN_RESPOSTAS_PRECISAO } = {}) {
  const lista = unicas(partidas);
  const evolucao = lista.map((p, i) => ({ n: i + 1, data: p.data, taxa: taxaDaPartida(p) }));
  const comPlacas = lista.filter(p => p.placas && typeof p.placas === 'object' && p.totais);

  // ---- Todas as partidas ----
  const A = new Map(); // placa -> acumulado
  const acc = placa => {
    if (!A.has(placa)) A.set(placa, { placa, pontos: 0, respostas: 0, acertos: 0, vitorias: 0, seqVit: 0, maxSeqVit: 0, seqAc: 0, maxSeqAc: 0 });
    return A.get(placa);
  };
  for (const p of comPlacas) {
    const placas = Object.keys(p.placas).map(Number);
    const max = Math.max(0, ...placas.map(n => +p.totais[n] || 0));
    for (const a of A.values()) if (!placas.includes(a.placa)) { a.seqVit = 0; }
    for (const n of placas) {
      const a = acc(n), cod = String(p.placas[n] || '');
      a.pontos += +p.totais[n] || 0;
      const pr = precisao(cod); a.respostas += pr.respostas; a.acertos += pr.acertos;
      const venceu = max > 0 && (+p.totais[n] || 0) === max;
      if (venceu) { a.vitorias++; a.seqVit++; a.maxSeqVit = Math.max(a.maxSeqVit, a.seqVit); } else a.seqVit = 0;
      for (const ch of cod) { if (ACERTO.has(ch)) { a.seqAc++; a.maxSeqAc = Math.max(a.maxSeqAc, a.seqAc); } else a.seqAc = 0; }
    }
  }
  const alunos = [...A.values()].map(a => ({ ...a, taxa: a.respostas ? a.acertos / a.respostas : null }));
  const rankingGeral = [...alunos].sort((x, y) => y.pontos - x.pontos || x.placa - y.placa)
    .map((a, i, arr) => ({ posicao: i + 1, placa: a.placa, pontos: a.pontos, taxa: a.taxa }));
  for (let i = 1; i < rankingGeral.length; i++) if (rankingGeral[i].pontos === rankingGeral[i - 1].pontos) rankingGeral[i].posicao = rankingGeral[i - 1].posicao;

  const melhor = (campo, filtro = () => true) => {
    let best = null;
    for (const a of alunos) if (filtro(a) && a[campo] != null && a[campo] > 0 && (!best || a[campo] > best[campo] || (a[campo] === best[campo] && a.placa < best.placa))) best = a;
    return best;
  };
  const medalhas = [];
  const mestre = melhor('vitorias');
  if (mestre) medalhas.push({ tipo: 'mestre', placa: mestre.placa, valor: mestre.vitorias });
  const seqV = melhor('maxSeqVit');
  if (seqV && seqV.maxSeqVit >= 2) medalhas.push({ tipo: 'seqVitorias', placa: seqV.placa, valor: seqV.maxSeqVit });
  const seqA = melhor('maxSeqAc');
  if (seqA && seqA.maxSeqAc >= 2) medalhas.push({ tipo: 'seqAcertos', placa: seqA.placa, valor: seqA.maxSeqAc });
  const prec = melhor('taxa', a => a.respostas >= minRespostasPrecisao);
  if (prec) medalhas.push({ tipo: 'precisao', placa: prec.placa, valor: prec.taxa, partidas: comPlacas.filter(p => p.placas[prec.placa] != null).length });
  if (comPlacas.length >= 2) {
    const [ant, ult] = comPlacas.slice(-2);
    let best = null;
    for (const n of Object.keys(ult.totais).map(Number)) {
      if (ant.totais[n] == null) continue;
      const d = (+ult.totais[n] || 0) - (+ant.totais[n] || 0);
      if (d > 0 && (!best || d > best.valor)) best = { tipo: 'ascendente', placa: n, valor: d };
    }
    if (best) medalhas.push(best);
  }

  // ---- Última partida ----
  const u = lista[lista.length - 1] || null;
  let ultima = null;
  if (u) {
    const questoes = Object.entries(u.questoes || {}).map(([id, q]) => ({ id, respostas: +q.respostas || 0, acertos: +q.acertos || 0,
      taxa: q.respostas ? q.acertos / q.respostas : null, capacidade: q.capacidade || null }));
    const dificeis = questoes.filter(q => q.respostas > 0).sort((a, b) => a.taxa - b.taxa || a.id.localeCompare(b.id)).slice(0, 3)
      .map(q => ({ ...q, textoCapacidade: q.capacidade ? capacidades[q.capacidade] || '' : '' }));
    ultima = { data: u.data, nQuestoes: questoes.length, taxa: taxaDaPartida(u), dificeis, ranking: [], maior: null, menor: null, certezasCertas: null, participacao: null };
    if (u.placas && u.totais) {
      const placas = Object.keys(u.placas).map(Number);
      ultima.ranking = placas.map(n => ({ placa: n, total: +u.totais[n] || 0, taxa: precisao(String(u.placas[n] || '')).taxa }))
        .sort((a, b) => b.total - a.total || a.placa - b.placa)
        .map((x, i) => ({ posicao: i + 1, ...x }));
      for (let i = 1; i < ultima.ranking.length; i++) if (ultima.ranking[i].total === ultima.ranking[i - 1].total) ultima.ranking[i].posicao = ultima.ranking[i - 1].posicao;
      const tot = placas.map(n => +u.totais[n] || 0);
      ultima.maior = tot.length ? Math.max(...tot) : null;
      ultima.menor = tot.length ? Math.min(...tot) : null;
      let cC = 0, cE = 0, resp = 0, casas = 0;
      for (const n of placas) for (const ch of String(u.placas[n] || '')) { casas++; if (ch === 'C') cC++; if (ch === 'E') cE++; if (ch !== '-') resp++; }
      ultima.certezasCertas = cC + cE ? cC / (cC + cE) : null;
      ultima.participacao = casas ? resp / casas : null;
      if (ultima.participacao === 1) medalhas.push({ tipo: 'engajada', placa: null, valor: 1 });
    }
  }

  return { partidas: lista.length, partidasComPlacas: comPlacas.length, evolucao, rankingGeral, medalhas, ultima };
}
