// V5 (22/12): Voltar dentro da questão e bonecos das placas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { lerBanco } from '../js/banco.js';
import { Partida } from '../js/partida.js';
import { familia, arteDe, definirPersonagens, boneco, plateia, recorteDoRosto, POSE_DE, CATEGORIAS } from '../js/bonecos.js';

const raiz = new URL('../', import.meta.url);
const ler = c => readFileSync(new URL(c, raiz), 'utf8');
function partida(extra = {}) {
  const b = lerBanco(ler('exemplo/banco-exemplo.json'));
  const p = new Partida({ banco: b, questoes: b.questoes.slice(0, 2), placas: [1, 2, 3], ...extra });
  p.iniciar(); return p;
}

test('Voltar desfaz um avanço por vez e nunca sai da questão', () => {
  const p = partida();
  assert.equal(p.faseAnterior(), null); assert.equal(p.voltar(), false);
  p.avancar(); assert.equal(p.voltar(), true); assert.equal(p.fase, 'apresentacao');
  p.avancar(); p.prorrogar(); p.avancar(); assert.equal(p.fase, 'escaneamento');
  assert.equal(p.faseAnterior(), 'prorrogacao'); p.voltar(); assert.equal(p.fase, 'prorrogacao');
  p.voltar(); assert.equal(p.fase, 'questao');
  p.avancar(); assert.equal(p.faseAnterior(), 'questao', 'sem prorrogação, volta direto para a questão');
});

test('Voltar do escaneamento guarda as leituras; do resultado desfaz os pontos', () => {
  const p = partida(); p.avancar(); p.avancar();
  p.registrarLeitura(1, p.rodada.gabarito, false);
  p.voltar(); p.avancar();
  assert.deepEqual(p.lidas(), [1]);
  p.avancar(); assert.ok(p.totais.get(1) > 0);
  p.voltar(); assert.equal(p.fase, 'escaneamento'); assert.equal(p.totais.get(1), 0);
});

test('O dobro ou nada: voltar e encerrar de novo não dobra duas vezes', () => {
  const p = partida({ dobroOuNada: [0] }); p.avancar(); p.avancar();
  p.registrarLeitura(1, p.rodada.gabarito, false); p.avancar();
  const total = p.totais.get(1); p.voltar(); p.avancar();
  assert.equal(p.totais.get(1), total);
});

test('Bonecos: cor da base por dezena, arte cadastrada substitui o boneco em branco', () => {
  assert.deepEqual([1, 9, 10, 29, 30, 45].map(familia), [1, 1, 2, 3, 4, 5]);
  assert.equal(arteDe(22), null); assert.match(boneco(22), /bn-corpo/);
  definirPersonagens({ 22: { poses: { parado: 'p.webp', feliz: 'f.webp' } } });
  assert.equal(arteDe(22, 'ganho'), 'f.webp');
  assert.equal(arteDe(22, 'perda'), 'p.webp', 'pose que falta cai na parada');
  assert.doesNotMatch(boneco(22), /bn-corpo/); definirPersonagens({});
  for (const c of CATEGORIAS) assert.ok(POSE_DE[c], c);
});

test('Plateia mostra uma base por placa e só levanta quem foi lido', () => {
  const h = plateia([1, 2, 3], { presentes: new Set([2]) });
  assert.equal(h.match(/data-placa=/g).length, 3); assert.equal(h.match(/vazia/g).length, 2);
});

test('Todo arquivo do cache offline existe, e os temas e fontes novos estão nele', () => {
  const lista = [...ler('sw.js').matchAll(/'([^']+\.[a-z0-9]+)'/g)].map(m => m[1]);
  for (const a of lista) assert.ok(existsSync(new URL(a, raiz)), a);
  for (const a of ['tema/tema-padrao.css', 'tema/fontes-app.css', 'css/bonecos.css', 'js/bonecos.js', 'js/icones.js', 'config/personagens.json', 'tema/fontes/app/bagel-fat-one.woff2', 'tema/fontes/app/fredoka-numeros.woff2']) assert.ok(lista.includes(a), a);
});

test('Retrato: boneco alto mostra a cabeça e boneco largo aparece inteiro', () => {
  const alto = recorteDoRosto({ x: .2, y: .05, w: .6, h: .95 }); // em pé
  assert.equal(alto.cx, .5); assert.ok(alto.cy < .4, 'olha para o topo'); assert.ok(alto.zoom > 1.5);
  const largo = recorteDoRosto({ x: .05, y: .5, w: .9, h: .5 }); // um carro no chão do quadro
  assert.equal(largo.cy, .75, 'centro do desenho'); assert.ok(1 / largo.zoom >= .9, 'cabe a largura toda');
});
