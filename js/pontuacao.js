// Regras de pontuação do Quiz SAEP (decididas em 15/12/2026).
// Funções puras: sem tela, sem rede. Testadas em testes/pontuacao.test.mjs.

export const NIVEIS = ['muito_facil', 'facil', 'media', 'dificil', 'muito_dificil'];

// Valores usados quando o banco não traz "pontos_por_nivel".
export const PONTOS_PADRAO = {
  muito_facil: 200, facil: 400, media: 600, dificil: 800, muito_dificil: 1000,
  sem_nivel: 500, minimo_respostas: 10,
};

// Os 5 níveis oficiais do SAEP pela % de acerto (TCT).
export function nivelPorTaxa(taxa) {
  if (taxa >= 0.8) return 'muito_facil';
  if (taxa >= 0.6) return 'facil';
  if (taxa >= 0.4) return 'media';
  if (taxa >= 0.2) return 'dificil';
  return 'muito_dificil';
}

// Junta os resultados de várias partidas (vindas dos relatórios abertos).
// Cada partida tem um id; a mesma partida aberta duas vezes só conta uma vez.
// Retorna Map idQuestao -> { respostas, acertos }.
export function somarHistorico(partidas) {
  const vistas = new Set();
  const soma = new Map();
  for (const p of partidas || []) {
    if (!p || !p.id || vistas.has(p.id)) continue;
    vistas.add(p.id);
    for (const [qid, s] of Object.entries(p.questoes || {})) {
      const a = soma.get(qid) || { respostas: 0, acertos: 0 };
      a.respostas += Math.max(0, +s.respostas || 0);
      a.acertos += Math.max(0, +s.acertos || 0);
      soma.set(qid, a);
    }
  }
  return soma;
}

// Pontos P de uma questão, a partir do histórico.
// Questão com menos respostas que o mínimo fica "sem nível" (500).
export function pontosDaQuestao(stats, tabela = PONTOS_PADRAO) {
  const t = { ...PONTOS_PADRAO, ...(tabela || {}) };
  const respostas = stats ? stats.respostas : 0;
  if (!stats || respostas < t.minimo_respostas || respostas === 0) {
    return { P: t.sem_nivel, nivel: null, respostas, taxa: respostas ? stats.acertos / respostas : null };
  }
  const taxa = stats.acertos / respostas;
  const nivel = nivelPorTaxa(taxa);
  return { P: t[nivel], nivel, respostas, taxa };
}

// Pontos de uma resposta. resposta = { letra, duvida } ou null (sem placa lida).
// Certeza: acerta 2P, erra -P. Dúvida: acerta P, erra 0. Sem resposta: 0.
export function pontosDaResposta(P, resposta, gabarito) {
  if (!resposta || !resposta.letra) return { delta: 0, correta: null };
  const correta = resposta.letra === gabarito;
  if (resposta.duvida) return { delta: correta ? P : 0, correta };
  return { delta: correta ? 2 * P : -P, correta };
}

// O total nunca fica negativo. Se o aluno perde pontos estando em 0, "piscar" avisa a tela.
export function aplicarAoTotal(total, delta) {
  const novo = Math.max(0, total + delta);
  return { total: novo, piscar: delta < 0 && total === 0 };
}
