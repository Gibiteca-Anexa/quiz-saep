// Insígnias (V3, decididas 18/12). Funções puras: trabalham só com números de placa e com o resumo das partidas
// (o mesmo que vai no anexo do PDF). Os nomes entram depois, na tela.
//   Medalhinha ........ cada vez que o estudante ficou em 1º lugar numa partida.
//   5 pegando fogo .... 5 respostas certas COM CERTEZA seguidas.
//   10 pegando fogo ... 10 respostas certas seguidas, com certeza ou dúvida.
//   Clube dos 100k .... passou de 100 mil pontos.
// Temporárias (só um estudante tem cada uma por vez, com efeito de destaque):
//   Melhor Precisão Coletiva ... maior % de acerto.
//   Estrela Ascendente ......... quem mais subiu de pontos da penúltima para a última partida.
// Errar interrompe as sequências (decidido). ESCOLHAS PROVISÓRIAS (em aberto no plano):
//   - contam todas as partidas carregadas desta turma + a partida atual;
//   - no "5 pegando fogo", certa com dúvida também interrompe;
//   - questão sem resposta ("-") não conta nem interrompe;
//   - ao completar uma sequência, ganha a insígnia e a contagem recomeça (dá para ganhar de novo).
export const TIPOS = ['medalhinha', 'fogo5', 'fogo10', 'clube100k', 'precisao', 'ascendente'];
export const TEMPORARIAS = new Set(['precisao', 'ascendente']);
export const CLUBE = 100000;
export const MIN_RESPOSTAS_PRECISAO = 5;

export function unicas(partidas) {
  const vistas = new Set(), out = [];
  for (const p of partidas || []) {
    if (!p || !p.id || vistas.has(p.id)) continue;
    vistas.add(p.id); out.push(p);
  }
  return out.sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
}

// Retorna Map placa -> { medalhinha, fogo5, fogo10, clube100k, precisao, ascendente, pontos, taxa, seq5, seq10 }
export function calcularInsignias(partidas, { minRespostasPrecisao = MIN_RESPOSTAS_PRECISAO } = {}) {
  const lista = unicas(partidas).filter(p => p.placas && p.totais);
  const M = new Map();
  const de = n => {
    if (!M.has(n)) M.set(n, { placa: n, medalhinha: 0, fogo5: 0, fogo10: 0, clube100k: false, precisao: false, ascendente: false,
      pontos: 0, respostas: 0, acertos: 0, taxa: null, seq5: 0, seq10: 0 });
    return M.get(n);
  };
  for (const p of lista) {
    const placas = Object.keys(p.placas).map(Number);
    const max = Math.max(0, ...placas.map(n => +p.totais[n] || 0));
    for (const n of placas) {
      const a = de(n), tot = +p.totais[n] || 0;
      a.pontos += tot;
      if (p.completa !== false && max > 0 && tot === max) a.medalhinha++;
      for (const ch of String(p.placas[n] || '')) {
        if (ch === '-') continue;
        a.respostas++;
        if (ch === 'C' || ch === 'c') a.acertos++;
        a.seq5 = ch === 'C' ? a.seq5 + 1 : 0;
        if (a.seq5 >= 5) { a.fogo5++; a.seq5 = 0; }
        a.seq10 = ch === 'C' || ch === 'c' ? a.seq10 + 1 : 0;
        if (a.seq10 >= 10) { a.fogo10++; a.seq10 = 0; }
      }
    }
  }
  for (const a of M.values()) { a.taxa = a.respostas ? a.acertos / a.respostas : null; a.clube100k = a.pontos >= CLUBE; }
  // Melhor Precisão Coletiva: um só estudante (empate: menor número de placa).
  let best = null;
  for (const a of M.values()) if (a.respostas >= minRespostasPrecisao && a.taxa > 0 && (!best || a.taxa > best.taxa || (a.taxa === best.taxa && a.placa < best.placa))) best = a;
  if (best) best.precisao = true;
  // Estrela Ascendente: maior subida entre as duas últimas partidas.
  if (lista.length >= 2) {
    const [ant, ult] = lista.slice(-2);
    let up = null, d0 = 0;
    for (const n of Object.keys(ult.totais).map(Number)) {
      if (ant.totais[n] == null) continue;
      const d = (+ult.totais[n] || 0) - (+ant.totais[n] || 0);
      if (d > d0) { d0 = d; up = n; }
    }
    if (up != null) de(up).ascendente = true;
  }
  return M;
}

// Lista das insígnias de um estudante, na ordem de exibição: [{ tipo, n }]
export function insigniasDe(info) {
  if (!info) return [];
  const out = [];
  if (info.medalhinha) out.push({ tipo: 'medalhinha', n: info.medalhinha });
  if (info.fogo5) out.push({ tipo: 'fogo5', n: info.fogo5 });
  if (info.fogo10) out.push({ tipo: 'fogo10', n: info.fogo10 });
  if (info.clube100k) out.push({ tipo: 'clube100k', n: 1 });
  if (info.precisao) out.push({ tipo: 'precisao', n: 1 });
  if (info.ascendente) out.push({ tipo: 'ascendente', n: 1 });
  return out;
}

// O que mudou de "antes" para "depois": [{ placa, tipo }] (ganhou uma insígnia ou mais uma do mesmo tipo).
export function novasInsignias(antes, depois) {
  const out = [];
  for (const [placa, d] of depois) {
    const a = antes.get(placa) || {};
    for (const tipo of TIPOS) {
      const va = typeof d[tipo] === 'boolean' ? +d[tipo] : d[tipo] || 0;
      const vb = typeof a[tipo] === 'boolean' ? +a[tipo] : a[tipo] || 0;
      if (va > vb) out.push({ placa, tipo });
    }
  }
  return out;
}
