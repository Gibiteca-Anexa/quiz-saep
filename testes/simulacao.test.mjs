// Simulação do quiz: a escolha das animações e a partida combinada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { PLACAS, ROTEIRO, pedidos, escolher } from '../js/simulacao.js';

const ler = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
test('cada situação pede a animação do storyboard', () => {
  const acao = (o, c) => pedidos(o, c).acao[0], linha = {};
  assert.deepEqual(acao({ situacao: 'acertou_certeza' }), ['04']);
  assert.deepEqual(acao({ situacao: 'errou_duvida' }, { res: { tipo: 'meta', aconteceu: true }, linha }), ['18B']);
  assert.deepEqual(acao({ situacao: 'errou_certeza' }, { res: { tipo: 'dobro', aconteceu: true }, linha }), ['07']);
  assert.deepEqual(acao({ situacao: 'acertou_duvida' }, { res: { tipo: 'tudo', aconteceu: true }, linha }), ['03']);
  assert.deepEqual(acao({ categoria: 'conquista', grande: true }, { lugar: 2 }), ['10B']);
  assert.deepEqual(acao({ categoria: 'evento' }, { rodada: 'mare' }), ['11E']);
  assert.deepEqual(pedidos({ vel: 5 }).espera[0], ['14C']);
  assert.deepEqual(pedidos({ categoria: 'confirmacao', vel: 5 }, { rodada: 'meta' }).espera[0], ['18D']);
});
test('reveza as animações e cai na comum quando falta a da rodada', () => {
  const tem = { '04A': ['04A'], '04D': ['04D-2'] }, v = new Map();
  assert.deepEqual([1, 2, 3].map(() => escolher(tem, [['20A'], ['04']], v)), ['04A', '04D-2', '04A']);
  assert.equal(escolher(tem, [['13']], v), null);
});
test('a partida combinada tem uma resposta por placa, e as rodadas acontecem', () => {
  for (const r of ROTEIRO) assert.match(r.respostas, new RegExp(`^[CcEe]{${PLACAS.length}}$`));
  const certas = tipo => ROTEIRO.find(r => r.especial === tipo).respostas.replace(/e/gi, '').length;
  assert.equal(certas('consenso'), PLACAS.length); assert.equal(certas('mare'), 1); assert.ok(certas('meta') / PLACAS.length >= .8 && certas('meta') < PLACAS.length);
});
test('todo vídeo sem fundo é de uma animação aprovada e existe', () => {
  for (const placa of PLACAS) {
    const pasta = `animacoes/p${String(placa).padStart(2, '0')}/`, limpos = ler(pasta + 'sem-fundo/lista.json').videos;
    const ok = new Set(Object.values(ler(pasta + 'lista.json').animacoes).flat().filter(v => v.ok).map(v => v.arq.replace(/\.\w+$/, '')));
    assert.ok(Object.keys(limpos).length);
    for (const id of Object.keys(limpos)) { assert.ok(ok.has(id), pasta + id); assert.ok(existsSync(new URL(`../${pasta}sem-fundo/${id}.webm`, import.meta.url)), pasta + id); }
  }
});
