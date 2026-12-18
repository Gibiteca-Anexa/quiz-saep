// Histórico de escolha de cada alternativa (P4, V3). Vem dos relatórios de fim de partida carregados no início.
// Desde a V3 o anexo guarda, por questão, quantos escolheram cada alternativa pela letra ORIGINAL do banco
// (as alternativas são embaralhadas em cada partida). Relatórios da V2 não têm esse dado e ficam de fora.
// Grupos (ESCOLHA PROVISÓRIA): esta turma · outras turmas da mesma série (ou sem série) · outras séries.
import { unicas } from './insignias.js';

const vazio = () => ({ total: 0, porLetra: {} });
function somar(g, alt) {
  for (const [L, n] of Object.entries(alt || {})) { const v = Math.max(0, +n || 0); g.porLetra[L] = (g.porLetra[L] || 0) + v; g.total += v; }
}

// Retorna { estaTurma, outrasTurmas, outrasSeries }, cada um { total, porLetra: { letraOriginal: n } }.
export function escolhasHistoricas(partidas, idQuestao, { turma = null, serie = null } = {}) {
  const r = { estaTurma: vazio(), outrasTurmas: vazio(), outrasSeries: vazio() };
  for (const p of unicas(partidas)) {
    const q = p.questoes && p.questoes[idQuestao];
    if (!q || !q.alternativas) continue;
    const grupo = turma && p.turma === turma ? 'estaTurma' : (serie && p.serie && p.serie !== serie ? 'outrasSeries' : 'outrasTurmas');
    somar(r[grupo], q.alternativas);
  }
  return r;
}
export function temEscolhas(r) { return !!(r && (r.estaTurma.total || r.outrasTurmas.total || r.outrasSeries.total)); }
export function fracao(g, letraOriginal) { return g && g.total ? (g.porLetra[letraOriginal] || 0) / g.total : null; }
