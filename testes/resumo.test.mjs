// Resumo da turma (V2): ranking geral, sequências, medalhas e última partida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resumirTurma } from '../js/resumo.js';
import { lerBanco } from '../js/banco.js';
import { Partida } from '../js/partida.js';
import { readFileSync } from 'node:fs';

const p1 = { id: 'a', data: '2027-02-01T10:00:00Z', questoes: { Q1: { respostas: 3, acertos: 2, capacidade: 'C1' }, Q2: { respostas: 3, acertos: 1, capacidade: 'C2' } },
  placas: { 1: 'CC', 2: 'Cc', 3: 'Ee' }, totais: { 1: 2000, 2: 1500, 3: 0 } };
const p2 = { id: 'b', data: '2027-02-08T10:00:00Z', questoes: { Q1: { respostas: 3, acertos: 3, capacidade: 'C1' }, Q3: { respostas: 2, acertos: 0, capacidade: 'C3' } },
  placas: { 1: 'CC', 2: 'CE', 3: 'C-' }, totais: { 1: 2400, 2: 700, 3: 1800 } };

test('ranking geral soma pontos e mede precisão', () => {
  const r = resumirTurma([p2, p1, p1]);
  assert.equal(r.partidas, 2);
  assert.deepEqual(r.rankingGeral.map(x => [x.placa, x.pontos]), [[1, 4400], [2, 2200], [3, 1800]]);
  assert.equal(r.rankingGeral[0].taxa, 1);
  assert.deepEqual(r.evolucao.map(e => Math.round(e.taxa * 100)), [50, 60]);
});
test('medalhas: mestre, sequências, precisão e estrela ascendente', () => {
  const r = resumirTurma([p1, p2], { minRespostasPrecisao: 3 });
  const m = Object.fromEntries(r.medalhas.map(x => [x.tipo, x]));
  assert.deepEqual([m.mestre.placa, m.mestre.valor], [1, 2]);
  assert.deepEqual([m.seqVitorias.placa, m.seqVitorias.valor], [1, 2]);
  assert.deepEqual([m.seqAcertos.placa, m.seqAcertos.valor], [1, 4]);
  assert.equal(m.precisao.placa, 1);
  assert.deepEqual([m.ascendente.placa, m.ascendente.valor], [3, 1800]);
  assert.equal(m.engajada, undefined, 'alguém ficou sem responder na última');
});
test('última partida: ranking, maior/menor, certezas e questões mais erradas', () => {
  const r = resumirTurma([p1, p2], { capacidades: { C3: 'Texto C3' } });
  const u = r.ultima;
  assert.deepEqual(u.ranking.map(x => x.placa), [1, 3, 2]);
  assert.equal(u.maior, 2400); assert.equal(u.menor, 700);
  assert.equal(u.dificeis[0].id, 'Q3'); assert.equal(u.dificeis[0].textoCapacidade, 'Texto C3');
  assert.equal(u.certezasCertas, 4 / 5);
});
test('relatórios da V1 (sem placas) entram só na evolução', () => {
  const r = resumirTurma([{ id: 'v1', data: '2027-01-01', questoes: { Q1: { respostas: 4, acertos: 1 } } }]);
  assert.equal(r.partidasComPlacas, 0); assert.equal(r.rankingGeral.length, 0); assert.equal(r.ultima.ranking.length, 0);
  assert.equal(r.evolucao[0].taxa, 0.25);
});
test('partida guarda respostas por placa no histórico, sem nomes', () => {
  const b = lerBanco(readFileSync(new URL('../exemplo/banco-exemplo.json', import.meta.url), 'utf8'));
  const p = new Partida({ banco: b, questoes: b.questoes.slice(0, 2), placas: [1, 2] });
  p.iniciar(); p.avancar(); p.avancar();
  p.registrarLeitura(1, p.rodada.gabarito, false);
  p.avancar(); p.proxima(); p.avancar(); p.avancar();
  p.registrarLeitura(2, p.rodada.gabarito, true);
  p.avancar();
  const h = p.resumoParaHistorico('2º A');
  assert.deepEqual(h.placas, { 1: 'C-', 2: '-c' });
  assert.equal(h.turma, '2º A');
  assert.ok(!JSON.stringify(h).match(/nome/i));
  const r = resumirTurma([h]);
  assert.equal(r.ultima.ranking[0].placa, 1);
});
