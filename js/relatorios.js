// Relatórios R1–R7 (todos no MVP, decidido 15/12). Calcula os dados; o desenho do PDF fica em pdf.js.
import { nivelPorTaxa } from './pontuacao.js';
import { numeroDe } from './bonecos.js';

const LETRAS = ['A', 'B', 'C', 'D'];

// placa = código lido pela câmera (é o que o histórico guarda); numero = o que aparece para as pessoas.
export function calcularRelatorios(partida, nomes = new Map()) {
  const rodadas = partida.rodadas.filter(r => r.resultado);
  const nome = p => nomes.get(p) || null;

  // R1 e R3: por aluno
  const alunos = partida.placas.map(placa => {
    const a = { placa, numero: numeroDe(placa), nome: nome(placa), acertos: 0, erros: 0, semResposta: 0, pontos: [], total: partida.totais.get(placa),
      certezaAcerto: 0, duvidaAcerto: 0, certezaErro: 0, duvidaErro: 0 };
    for (const r of rodadas) {
      const l = r.resultado.linhas.find(x => x.placa === placa);
      if (!l || l.letra == null) { a.semResposta++; a.pontos.push({ delta: 0, letra: null }); continue; }
      if (l.correta) { a.acertos++; l.duvida ? a.duvidaAcerto++ : a.certezaAcerto++; }
      else { a.erros++; l.duvida ? a.duvidaErro++ : a.certezaErro++; }
      a.pontos.push({ delta: l.delta, letra: l.letra, duvida: l.duvida, correta: l.correta });
    }
    return a;
  });

  // R2: por questão
  const questoes = rodadas.map((r, i) => {
    const res = r.resultado;
    const cont = LETRAS.map(L => ({ letra: L, certeza: res.porLetra[L].certeza, duvida: res.porLetra[L].duvida,
      total: res.porLetra[L].certeza + res.porLetra[L].duvida, original: r.ordem[LETRAS.indexOf(L)] }))
      .filter((_, k) => k < r.ordem.length);
    const erradas = cont.filter(c => c.letra !== r.gabarito && c.total > 0).sort((a, b) => b.total - a.total);
    // I4 (18/12): texto das alternativas na ordem do jogo e quem escolheu cada uma (placa + certeza/dúvida).
    const alternativas = cont.map(c => ({ letra: c.letra, texto: r.q.alternativas[c.original] || '', certa: c.letra === r.gabarito, total: c.total,
      quem: res.linhas.filter(l => l.letra === c.letra).map(l => ({ placa: l.placa, numero: numeroDe(l.placa), nome: nome(l.placa), duvida: !!l.duvida })) }));
    return { n: partida.rodadas.indexOf(r) + 1, id: r.q.id, capacidade: r.q.capacidade, contexto: r.q.contexto || '', imagem: !!r.q.imagem, aposImagem: r.q.apos_imagem || '', comando: r.q.comando, alternativas,
      gabarito: r.gabarito, respostas: res.respostas, acertos: res.acertos, taxa: res.taxa, contagem: cont,
      erradaMaisEscolhida: erradas[0] ? erradas[0].letra : null, P: r.P, nivelUsado: r.nivel,
      nivelNestaPartida: res.respostas ? nivelPorTaxa(res.taxa) : null,
      semResposta: res.linhas.filter(l => l.letra == null).map(l => l.placa),
      duracao_s: r.inicioEm && r.fimEm ? Math.round((r.fimEm - r.inicioEm) / 1000) : null,
      // V4-7: rodada dinâmica desta questão (tipo, se aconteceu e as duplas sorteadas).
      rodada: res.especial ? { tipo: res.especial.tipo, aconteceu: res.especial.aconteceu,
        duplas: (res.especial.duplas || []).map(d => ({ nomes: d.placas.map(p => nome(p) || String(numeroDe(p))), premiada: d.premiada })) } : null };
  });

  // R3: turma
  const turmaCerteza = alunos.reduce((s, a) => ({
    certezaAcerto: s.certezaAcerto + a.certezaAcerto, duvidaAcerto: s.duvidaAcerto + a.duvidaAcerto,
    certezaErro: s.certezaErro + a.certezaErro, duvidaErro: s.duvidaErro + a.duvidaErro,
  }), { certezaAcerto: 0, duvidaAcerto: 0, certezaErro: 0, duvidaErro: 0 });

  // R4: por capacidade
  const caps = new Map();
  for (const q of questoes) {
    const k = q.capacidade || '—';
    const c = caps.get(k) || { capacidade: k, texto: partida.capacidades[k] || '', questoes: 0, respostas: 0, acertos: 0 };
    c.questoes++; c.respostas += q.respostas; c.acertos += q.acertos; caps.set(k, c);
  }
  const capacidades = [...caps.values()].map(c => ({ ...c, taxa: c.respostas ? c.acertos / c.respostas : null }))
    .sort((a, b) => String(a.capacidade).localeCompare(String(b.capacidade), 'pt-BR', { numeric: true }));

  // R5: participação
  const participacao = alunos.filter(a => a.semResposta > 0).map(a => ({ placa: a.placa, numero: a.numero, nome: a.nome, semResposta: a.semResposta,
    questoes: questoes.filter(q => q.semResposta.includes(a.placa)).map(q => q.n) }));

  // R6: ranking
  const ranking = [...alunos].sort((a, b) => b.total - a.total || a.placa - b.placa)
    .map((a, i, arr) => ({ posicao: i > 0 && arr[i - 1].total === a.total ? null : i + 1, placa: a.placa, numero: a.numero, nome: a.nome, total: a.total }));
  let pos = 1; for (let i = 0; i < ranking.length; i++) { if (ranking[i].posicao == null) ranking[i].posicao = pos; else pos = ranking[i].posicao; }

  return { alunos, questoes, turmaCerteza, capacidades, participacao, ranking, totalQuestoes: rodadas.length };
}

// R7: planilha CSV (dados do R1). Separador ";" e BOM para abrir certo no Excel em português.
export function csvPorAluno(rel, t) {
  const esc = v => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const cab = [t('relatorio.csv.placa'), t('relatorio.csv.nome'), t('relatorio.csv.acertos'), t('relatorio.csv.erros'),
    t('relatorio.csv.semResposta'), ...rel.questoes.map(q => t('relatorio.csv.questao', { n: q.n, id: q.id })), t('relatorio.csv.total')];
  const linhas = rel.alunos.map(a => [a.numero, a.nome || '', a.acertos, a.erros, a.semResposta,
    ...a.pontos.map(p => p.letra == null ? '' : `${p.letra}${p.duvida ? '?' : ''} ${p.delta >= 0 ? '+' : ''}${p.delta}`), a.total]);
  return '﻿' + [cab, ...linhas].map(l => l.map(esc).join(';')).join('\r\n');
}
