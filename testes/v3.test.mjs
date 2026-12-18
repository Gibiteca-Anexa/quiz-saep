// V3 (18/12): nome cortado, insígnias, histórico de escolhas, O dobro ou nada e dados extras do relatório.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nomeCurto, prepararNomes } from '../js/turma.js';
import { calcularInsignias, insigniasDe, novasInsignias } from '../js/insignias.js';
import { escolhasHistoricas, fracao, temEscolhas } from '../js/escolhas.js';
import { lerBanco } from '../js/banco.js';
import { Partida } from '../js/partida.js';
import { calcularRelatorios } from '../js/relatorios.js';
import { gerarPDF, lerAnexo } from '../js/pdf.js';
import { readFileSync } from 'node:fs';

const banco = () => lerBanco(readFileSync(new URL('../exemplo/banco-exemplo.json', import.meta.url), 'utf8'));

test('nome com mais de duas palavras fica com a primeira e a última', () => {
  assert.equal(nomeCurto('Mateus de Araújo Silva'), 'Mateus Silva');
  assert.equal(nomeCurto('  Ana   Souza '), 'Ana Souza');
  assert.equal(nomeCurto('Érica'), 'Érica');
  assert.deepEqual(prepararNomes('Maria das Graças Lima\nMaria Lima'), ['Maria Lima']);
});

test('insígnias: medalhinha, sequências de fogo, clube dos 100k e temporárias', () => {
  const p1 = { id: 'a', data: '2027-02-01', placas: { 1: 'CCCCCc', 2: 'cccccccccc', 3: 'CCCCECCCCC' }, totais: { 1: 60000, 2: 9000, 3: 50000 } };
  const p2 = { id: 'b', data: '2027-02-08', placas: { 1: 'E', 2: 'C', 3: 'C' }, totais: { 1: 50000, 2: 30000, 3: 0 } };
  const m = calcularInsignias([p2, p1, p1]);
  assert.equal(m.get(1).medalhinha, 2);
  assert.equal(m.get(1).fogo5, 1, '5 certas com certeza');
  assert.equal(m.get(3).fogo5, 1, 'o E interrompe, depois completa 5');
  assert.equal(m.get(2).fogo5, 0, 'dúvida não conta para o 5 pegando fogo');
  assert.equal(m.get(2).fogo10, 1, '10 certas, com dúvida ou certeza');
  assert.equal(m.get(1).clube100k, true); assert.equal(m.get(3).clube100k, false);
  assert.equal(m.get(2).precisao, true, 'só um estudante tem a precisão');
  assert.equal([...m.values()].filter(x => x.precisao).length, 1);
  assert.equal(m.get(2).ascendente, true);
  assert.deepEqual(insigniasDe(m.get(2)).map(x => x.tipo), ['fogo10', 'precisao', 'ascendente']);
  const parcial = calcularInsignias([p1, { ...p2, completa: false }]);
  assert.equal(parcial.get(1).medalhinha, 1, 'partida em andamento não dá medalhinha');
  assert.deepEqual(novasInsignias(parcial, m).filter(x => x.tipo === 'medalhinha'), [{ placa: 1, tipo: 'medalhinha' }]);
});

test('histórico de escolhas separa esta turma, outras turmas e outras séries', () => {
  const h = [
    { id: '1', data: '1', turma: '1A', serie: '1ª série', questoes: { Q: { alternativas: { A: 3, B: 1 } } } },
    { id: '2', data: '2', turma: '1B', serie: '1ª série', questoes: { Q: { alternativas: { A: 1, C: 1 } } } },
    { id: '3', data: '3', turma: '3A', serie: '3ª série', questoes: { Q: { alternativas: { D: 4 } } } },
    { id: '4', data: '4', turma: '1A', questoes: { Q: { respostas: 3, acertos: 1 } } }, // relatório da V2: sem escolhas
  ];
  const r = escolhasHistoricas(h, 'Q', { turma: '1A', serie: '1ª série' });
  assert.equal(fracao(r.estaTurma, 'A'), 0.75);
  assert.equal(fracao(r.outrasTurmas, 'C'), 0.5);
  assert.equal(fracao(r.outrasSeries, 'D'), 1);
  assert.equal(temEscolhas(escolhasHistoricas(h, 'X')), false);
});

function jogarQuestao(p, respostas) {
  p.avancar(); p.avancar();
  const g = p.rodada.gabarito, errada = ['A', 'B', 'C', 'D'].find(L => L !== g);
  for (const [placa, certa, duvida] of respostas) p.registrarLeitura(placa, certa ? g : errada, duvida);
  p.avancar();
}

test('O dobro ou nada: acertou dobra o total da partida, errou zera', () => {
  const b = banco();
  const p = new Partida({ banco: b, questoes: b.questoes.slice(0, 2), placas: [1, 2, 3], dobroOuNada: [1] });
  p.iniciar();
  jogarQuestao(p, [[1, true, false], [2, true, true], [3, true, false]]);
  const antes = new Map(p.totais);
  p.avancar(); assert.equal(p.rodada.dobro, true);
  jogarQuestao(p, [[1, true, true], [2, false, true]]);
  // Escolha provisória: os pontos da questão entram normalmente (dúvida = P) e depois o total acumulado dobra.
  assert.equal(p.totais.get(1), (antes.get(1) + p.rodada.P) * 2);
  assert.equal(p.totais.get(2), 0);
  assert.equal(p.totais.get(3), antes.get(3), 'sem placa lida não muda');
});

test('resumo e PDF guardam colégio, curso, série, durações e escolhas por alternativa', async () => {
  const b = banco();
  const p = new Partida({ banco: b, questoes: b.questoes.slice(0, 1), placas: [1, 2] });
  p.iniciar(); jogarQuestao(p, [[1, true, false], [2, false, false]]); p.avancar();
  const info = { colegio: 'Colégio X', curso: 'Técnico em Programação de Jogos Digitais', serie: '2ª série' };
  const r = p.resumoParaHistorico('2A', info);
  assert.equal(r.serie, '2ª série'); assert.equal(r.colegio, 'Colégio X');
  assert.ok(r.duracao_s >= 0);
  const q = r.questoes[b.questoes[0].id];
  assert.equal(Object.values(q.alternativas).reduce((a, n) => a + n, 0), 2);
  assert.equal(q.alternativas[b.questoes[0].gabarito], 1, 'contagem pela letra ORIGINAL do banco');
  assert.ok(q.duracao_s != null);
  const rel = calcularRelatorios(p, new Map());
  const bytes = await gerarPDF({ partida: p, rel, historico: [r], t: k => k, turmaNome: '2A', escola: info });
  assert.deepEqual(await lerAnexo(bytes), [r]);
});
