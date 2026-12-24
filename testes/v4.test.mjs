// V4 (19/12): rodadas dinâmicas (Consenso, Meta da turma, Contra a maré, Tudo ou nada).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lerBanco } from '../js/banco.js';
import { Partida } from '../js/partida.js';
import { sortearRodadas } from '../js/rodadas.js';

const banco = () => lerBanco(readFileSync(new URL('../exemplo/banco-exemplo.json', import.meta.url), 'utf8'));
function jogar(p, respostas) {
  p.avancar(); p.avancar();
  const g = p.rodada.gabarito, errada = ['A', 'B', 'C', 'D'].find(L => L !== g);
  for (const [placa, certa, duvida] of respostas) p.registrarLeitura(placa, certa ? g : errada, duvida);
  p.avancar();
  return p.rodada.resultado;
}
// Partida de 1 questão com a rodada forçada nela.
function umaQuestao(tipo, placas = [1, 2, 3, 4], extra = {}) {
  const b = banco();
  const p = new Partida({ banco: b, questoes: b.questoes.slice(0, 1), placas, rodadas: [tipo], ...extra });
  p.iniciar();
  return p;
}

test('sorteio: uma questão por rodada, nunca duas na mesma, dobro na última, maré na mais difícil', () => {
  const rod = [{ nivel: 'facil' }, { nivel: 'dificil' }, { nivel: null }, { nivel: 'media' }, { nivel: 'muito_facil' }, { nivel: null }];
  for (let k = 0; k < 50; k++) {
    const { porIndice, fora } = sortearRodadas(['dobro', 'consenso', 'meta', 'mare', 'tudo'], rod);
    assert.equal(porIndice.size, 5); assert.deepEqual(fora, []);
    assert.equal(porIndice.get(5), 'dobro');
    assert.equal([...porIndice].find(([, t]) => t === 'mare')[0], 1);
  }
  // Empate no nível mais difícil: sorteia entre as empatadas, nunca nas outras.
  const vistas = new Set();
  for (let k = 0; k < 200; k++) {
    const r = sortearRodadas(['mare'], [{ nivel: 'dificil' }, { nivel: 'muito_dificil' }, { nivel: 'media' }, { nivel: 'muito_dificil' }]);
    vistas.add([...r.porIndice.keys()][0]);
  }
  assert.deepEqual([...vistas].sort(), [1, 3]);
  const semDificil = sortearRodadas(['mare', 'consenso'], [{ nivel: 'facil' }, { nivel: null }]);
  assert.deepEqual(semDificil.fora, []); assert.equal(semDificil.porIndice.size, 2);
  const poucas = sortearRodadas(['consenso', 'meta', 'tudo'], [{ nivel: null }, { nivel: null }]);
  assert.equal(poucas.porIndice.size, 2); assert.equal(poucas.fora.length, 1);
});

test('Consenso: todos acertam = bônus de metade dos pontos; alguém diverge = normal', () => {
  let p = umaQuestao('consenso');
  const P = p.rodada.P;
  let r = jogar(p, [[1, true, false], [2, true, true], [3, true, false]]);
  assert.equal(r.especial.aconteceu, true);
  assert.equal(p.totais.get(1), 2 * P + P / 2);
  assert.equal(p.totais.get(2), P + P / 2);
  assert.equal(p.totais.get(4), 0, 'quem não respondeu não ganha');
  p = umaQuestao('consenso');
  r = jogar(p, [[1, true, false], [2, false, true]]);
  assert.equal(r.especial.aconteceu, false);
  assert.equal(p.totais.get(1), 2 * P);
});

test('Meta da turma: bateu a meta, todos que responderam ganham bônus, até quem errou', () => {
  const p = umaQuestao('meta', [1, 2, 3, 4, 5], { metaTurma: 0.8 });
  const P = p.rodada.P;
  const r = jogar(p, [[1, true, false], [2, true, false], [3, true, false], [4, true, true], [5, false, true]]);
  assert.equal(r.especial.aconteceu, true);
  assert.equal(p.totais.get(5), P / 2, 'errou com dúvida (0) + bônus');
  const q = umaQuestao('meta', [1, 2], { metaTurma: 0.8 });
  assert.equal(jogar(q, [[1, true, false], [2, false, false]]).especial.aconteceu, false);
});

test('Contra a maré: menos de 30% acertam, quem acertou ganha o dobro', () => {
  const p = umaQuestao('mare', [1, 2, 3, 4], {});
  // Decidido 20/12: entra em questão de qualquer nível, até sem histórico.
  assert.equal(p.rodada.especial, 'mare'); assert.deepEqual(p.rodadasFora, []);
  const b = banco(), q0 = b.questoes[0];
  const hist = new Map([[q0.id, { respostas: 20, acertos: 2 }]]);
  const m = new Partida({ banco: b, questoes: [q0], placas: [1, 2, 3, 4], rodadas: ['mare'], historico: hist });
  m.iniciar();
  const P = m.rodada.P;
  assert.equal(m.rodada.especial, 'mare');
  const r = jogar(m, [[1, true, false], [2, false, false], [3, false, true], [4, false, true]]);
  assert.equal(r.especial.aconteceu, true);
  assert.equal(m.totais.get(1), 4 * P);
});

test('Tudo ou nada: certeza vale o triplo para mais e para menos; dúvida normal', () => {
  const p = umaQuestao('tudo', [1, 2, 3, 4]);
  const P = p.rodada.P;
  // Placa 4 começa com pontos para ver a perda do triplo.
  p.totais.set(4, 5000);
  jogar(p, [[1, true, false], [2, true, true], [3, false, true], [4, false, false]]);
  assert.equal(p.totais.get(1), 3 * P);
  assert.equal(p.totais.get(2), P);
  assert.equal(p.totais.get(3), 0);
  assert.equal(p.totais.get(4), Math.max(0, 5000 - 3 * P));
});

test('rodada arquivada (24/12): configuração e relatório antigos com "duplas" ainda abrem', async () => {
  const { calcularRelatorios } = await import('../js/relatorios.js');
  const { gerarPDF, lerAnexo } = await import('../js/pdf.js');
  const { somarHistorico } = await import('../js/pontuacao.js');
  const { resumirTurma } = await import('../js/resumo.js');
  const { calcularInsignias } = await import('../js/insignias.js');
  // Configuração antiga: a rodada que não existe mais é ignorada e a questão joga normal.
  const p = umaQuestao('duplas', [1, 2]);
  assert.equal(p.rodada.especial, null); assert.deepEqual(p.rodadasFora, []);
  const P = p.rodada.P;
  jogar(p, [[1, true, false], [2, true, true]]);
  assert.equal(p.totais.get(1), 2 * P); assert.equal(p.totais.get(2), P);
  // Relatório antigo: o anexo do PDF guarda "rodada": "duplas" na questão.
  p.avancar();
  const antiga = p.resumoParaHistorico('T'), id = Object.keys(antiga.questoes)[0];
  antiga.questoes[id].rodada = 'duplas';
  const bytes = await gerarPDF({ partida: p, rel: calcularRelatorios(p), historico: [antiga], t: k => k, turmaNome: 'T', escola: {} });
  const lidas = await lerAnexo(bytes);
  assert.equal(lidas[0].questoes[id].rodada, 'duplas');
  assert.equal(somarHistorico(lidas).get(id).acertos, 2);
  assert.ok(resumirTurma(lidas)); assert.ok(calcularInsignias(lidas));
});

test('TURN de reserva: servidores incompletos são ignorados, os completos ficam', async () => {
  const { servidoresValidos } = await import('../js/conexao.js');
  const l = servidoresValidos([
    { urls: ['turn:a:3478'], username: 'u', credential: 'c' },
    { urls: 'turn:b:3478', username: '', credential: '' },
    { urls: 'stun:c:3478' },
    null,
  ]);
  assert.deepEqual(l.map(s => [].concat(s.urls)[0]), ['turn:a:3478', 'stun:c:3478']);
});

test('relatório: rodada dinâmica aparece na questão e o PDF é gerado', async () => {
  const { calcularRelatorios } = await import('../js/relatorios.js');
  const { gerarPDF } = await import('../js/pdf.js');
  const p = umaQuestao('consenso', [1, 2, 3]);
  jogar(p, [[1, true, false], [2, true, false], [3, true, true]]);
  p.avancar();
  const rel = calcularRelatorios(p, new Map([[1, 'Ana'], [2, 'Bia']]));
  assert.equal(rel.questoes[0].rodada.tipo, 'consenso');
  assert.equal(rel.questoes[0].rodada.aconteceu, true);
  const bytes = await gerarPDF({ partida: p, rel, historico: [], t: k => k, turmaNome: 'T', escola: {} });
  assert.ok(bytes.length > 1000);
});

test('ranking sem empate (20/12): pontos, depois acertos, depois acertos com certeza, depois placa', () => {
  const b = banco();
  const p = new Partida({ banco: b, questoes: b.questoes.slice(0, 1), placas: [1, 2, 3, 4, 5], rodadas: [] });
  p.iniciar();
  // placa 1 erra; 2 acerta com dúvida; 3 acerta com certeza; 4 não responde; 5 acerta com certeza
  jogar(p, [[1, false, true], [2, true, true], [3, true, false], [5, true, false]]);
  for (const k of p.totais.keys()) p.totais.set(k, 100); // força o empate nos pontos
  assert.deepEqual(p.ranking().map(x => x.placa), [3, 5, 2, 1, 4]);
  p.totais.set(4, 200);
  assert.equal(p.ranking()[0].placa, 4);
});
