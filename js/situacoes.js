// Situações dos bonecos decididas em 20/12: momento de herói, sequência que acelera e reação no Placar.
// Funções puras: trabalham só com números de placa e com os resultados da partida.
export const VEL_MAX = 5;

// Ritmo de cada placa: cada acerto com certeza aumenta a velocidade em 1 (até 5); um erro tira 1, sem parar de vez.
// Acerto com dúvida e questão sem resposta não mexem na velocidade (escolha de Claude, a confirmar).
// Retorna Map placa -> { vel, freou }; freou = estava acelerado e errou a última questão.
export function ritmoDaTurma(rodadas) {
  const M = new Map();
  for (const r of rodadas) for (const l of (r.resultado ? r.resultado.linhas : [])) {
    const vel = (M.get(l.placa) || { vel: 0 }).vel;
    if (l.correta && !l.duvida) M.set(l.placa, { vel: Math.min(VEL_MAX, vel + 1), freou: false });
    else if (l.letra && !l.correta) M.set(l.placa, { vel: Math.max(0, vel - 1), freou: vel >= 2 });
    else M.set(l.placa, { vel, freou: false });
  }
  return M;
}

// Momento de herói: só uma pessoa acertou, ou quase ninguém. Os limites ficam em config/padrao.json ("heroi").
// Retorna { tipo: 'unico' | 'poucos', placas } ou null.
export function heroisDaQuestao(resultado, { max_pessoas = 3, max_pct = 15, min_respostas = 5 } = {}) {
  if (!resultado || resultado.respostas < min_respostas || !resultado.acertos) return null;
  const placas = resultado.linhas.filter(l => l.correta).map(l => l.placa);
  if (placas.length === 1) return { tipo: 'unico', placas };
  return placas.length <= max_pessoas && 100 * placas.length <= max_pct * resultado.respostas ? { tipo: 'poucos', placas } : null;
}

// O que aconteceu com a placa na questão que acabou, para escolher a reação dela no Placar. Uma coisa só por vez, nesta ordem:
// insígnia nova, pontos ganhos, sequência perdida, erro. Sem resposta, o boneco só espera. linha = item de resultado.linhas.
export function situacaoNoPlacar(linha, { insignia = false, freou = false } = {}) {
  if (insignia) return 'conquista';
  if (linha && linha.delta > 0) return linha.duvida ? 'acertou_duvida' : 'acertou_certeza';
  if (freou) return 'perdeu_sequencia';
  if (linha && linha.letra && !linha.correta) return linha.duvida ? 'errou_duvida' : 'errou_certeza';
  return 'espera';
}
