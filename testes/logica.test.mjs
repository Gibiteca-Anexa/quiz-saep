// Testes da lógica (sem navegador): node --test testes/
import test from 'node:test';
import assert from 'node:assert/strict';
import { nivelPorTaxa, pontosDaQuestao, pontosDaResposta, aplicarAoTotal, somarHistorico } from '../js/pontuacao.js';
import { lerBanco, embaralharAlternativas } from '../js/banco.js';
import { Partida } from '../js/partida.js';
import { prepararNomes, numerar, placasDaPartida } from '../js/turma.js';
import { calcularRelatorios, csvPorAluno } from '../js/relatorios.js';
import { gerarPDF, lerAnexo } from '../js/pdf.js';
import { readFileSync } from 'node:fs';

const t = (k, v = {}) => k + (Object.keys(v).length ? JSON.stringify(v) : '');

test('níveis SAEP pela % de acerto', () => {
  assert.equal(nivelPorTaxa(0.8), 'muito_facil'); assert.equal(nivelPorTaxa(0.79), 'facil');
  assert.equal(nivelPorTaxa(0.4), 'media'); assert.equal(nivelPorTaxa(0.2), 'dificil'); assert.equal(nivelPorTaxa(0.19), 'muito_dificil');
});
test('questão sem 10 respostas vale 500', () => {
  assert.equal(pontosDaQuestao(undefined).P, 500);
  assert.equal(pontosDaQuestao({ respostas: 9, acertos: 0 }).P, 500);
  assert.equal(pontosDaQuestao({ respostas: 10, acertos: 1 }).P, 1000);
  assert.equal(pontosDaQuestao({ respostas: 10, acertos: 9 }).P, 200);
});
test('certeza dobra ou tira, dúvida soma ou zera', () => {
  assert.deepEqual(pontosDaResposta(600, { letra: 'A', duvida: false }, 'A'), { delta: 1200, correta: true });
  assert.deepEqual(pontosDaResposta(600, { letra: 'B', duvida: false }, 'A'), { delta: -600, correta: false });
  assert.deepEqual(pontosDaResposta(600, { letra: 'A', duvida: true }, 'A'), { delta: 600, correta: true });
  assert.deepEqual(pontosDaResposta(600, { letra: 'B', duvida: true }, 'A'), { delta: 0, correta: false });
  assert.deepEqual(pontosDaResposta(600, null, 'A'), { delta: 0, correta: null });
});
test('total para em zero e pisca', () => {
  assert.deepEqual(aplicarAoTotal(0, -500), { total: 0, piscar: true });
  assert.deepEqual(aplicarAoTotal(300, -500), { total: 0, piscar: false });
  assert.deepEqual(aplicarAoTotal(0, 1000), { total: 1000, piscar: false });
});
test('histórico não conta a mesma partida duas vezes', () => {
  const p = { id: 'x', questoes: { Q1: { respostas: 6, acertos: 3 } } };
  const h = somarHistorico([p, p, { id: 'y', questoes: { Q1: { respostas: 4, acertos: 1 } } }]);
  assert.deepEqual(h.get('Q1'), { respostas: 10, acertos: 4 });
});
test('banco de exemplo abre e embaralha mantendo o gabarito', () => {
  const b = lerBanco(readFileSync(new URL('../exemplo/banco-exemplo.json', import.meta.url), 'utf8'));
  assert.ok(b.questoes.length >= 5);
  for (const q of b.questoes) for (let s = 0; s < 20; s++) {
    const e = embaralharAlternativas(q); const idx = ['A', 'B', 'C', 'D'].indexOf(e.gabarito);
    assert.equal(e.ordem[idx], q.gabarito);
  }
});
test('lista de nomes em ordem alfabética, sem repetidos', () => {
  const n = prepararNomes('  Zé  Silva\n\n1 - Ana Souza\nbruno lima\nAna souza\nÉrica');
  assert.deepEqual(n, ['Ana Souza', 'bruno lima', 'Érica', 'Zé Silva']);
  const al = numerar(n, 3); assert.equal(al[3].placa, null);
  al[1].recebeu = false; assert.deepEqual(placasDaPartida({ alunos: al }, 0), [1, 3]);
});
test('partida completa, relatórios e PDF com anexo', async () => {
  const b = lerBanco(readFileSync(new URL('../exemplo/banco-exemplo.json', import.meta.url), 'utf8'));
  const p = new Partida({ banco: b, questoes: b.questoes.slice(0, 3), placas: [1, 2, 3] });
  p.iniciar(); assert.equal(p.fase, 'apresentacao');
  p.avancar(); assert.equal(p.fase, 'questao');
  assert.equal(p.registrarLeitura(1, 'A', false), false, 'não lê fora do escaneamento');
  p.prorrogar(); assert.equal(p.fase, 'prorrogacao');
  assert.equal(p.prorrogar(), 'prorrogacao', 'prorrogação só uma vez');
  p.avancar(); assert.equal(p.fase, 'escaneamento');
  const g = p.rodada.gabarito, errada = ['A', 'B', 'C', 'D'].find(L => L !== g);
  p.registrarLeitura(1, errada, false); p.registrarLeitura(1, g, false); // vale a última
  p.registrarLeitura(2, errada, false); p.registrarLeitura(9, g, false); // 9 não está na turma
  p.avancar();
  assert.deepEqual(p.ranking().map(r => r.total), [1000, 0, 0]);
  assert.equal(p.rodada.resultado.linhas.find(l => l.placa === 2).piscar, true);
  assert.ok(p.reabrirLeitura()); assert.equal(p.totais.get(1), 0); p.avancar();
  p.avancar(); assert.equal(p.fase, 'apresentacao', 'cada questão começa na Apresentação');
  p.avancar(); assert.equal(p.prorrogar(), 'prorrogacao');
  p.irPara('escaneamento'); p.registrarLeitura(3, p.rodada.gabarito, true); p.avancar();
  p.avancar(); p.avancar(); p.avancar(); assert.equal(p.fase, 'escaneamento', 'botão principal pula a prorrogação');
  p.avancar(); p.avancar();
  assert.equal(p.fase, 'fim');
  const rel = calcularRelatorios(p, new Map([[1, 'Ana'], [2, 'Bruno']]));
  assert.equal(rel.questoes.length, 3); assert.equal(rel.ranking[0].nome, 'Ana');
  assert.ok(csvPorAluno(rel, t).includes('Ana'));
  const hist = [p.resumoParaHistorico()];
  const bytes = await gerarPDF({ partida: p, rel, historico: hist, t: (k, v) => 'Texto ' + k + ' çã→', turmaNome: '1ª A' });
  const lidas = await lerAnexo(bytes);
  assert.deepEqual(lidas, hist);
  assert.ok(!JSON.stringify(lidas).includes('Ana'), 'anexo sem nomes');
});
