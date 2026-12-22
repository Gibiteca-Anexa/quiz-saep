// V5 (22/12): Voltar dentro da questão e bonecos das placas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { lerBanco } from '../js/banco.js';
import { Partida } from '../js/partida.js';
import { familia, arteDe, definirPersonagens, boneco, baseVazia, retrato, plateia, recorteDoRosto, sortearPulo, bordaoDe, numeroDe, impressosDiferentes, PULOS, POSE_DE, CATEGORIAS } from '../js/bonecos.js';
import { ritmoDaTurma, heroisDaQuestao } from '../js/situacoes.js';
import { calcularRelatorios, csvPorAluno } from '../js/relatorios.js';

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

// ---------- situações dos bonecos (decididas em 20/12) ----------
const L = (placa, r) => ({ placa, letra: r === '-' ? null : 'A', duvida: r === 'c' || r === 'e', correta: r === '-' ? null : r === 'C' || r === 'c' });
const rodadasDe = s => [...s].map(r => ({ resultado: { linhas: [L(1, r)] } }));

test('Sequência: certeza acelera até 5, erro tira um pouco sem parar, dúvida e falta não mexem', () => {
  const de = s => ritmoDaTurma(rodadasDe(s)).get(1);
  assert.deepEqual(de('CCC'), { vel: 3, freou: false });
  assert.deepEqual(de('CCCCCCC'), { vel: 5, freou: false });
  assert.deepEqual(de('CCCE'), { vel: 2, freou: true });
  assert.deepEqual(de('CCCe-'), { vel: 2, freou: false });
  assert.deepEqual(de('CCc-'), { vel: 2, freou: false });
  assert.deepEqual(de('CE'), { vel: 0, freou: false }, 'com um acerto só ainda não estava correndo');
  assert.equal(ritmoDaTurma([{ resultado: null }]).size, 0);
});

test('Momento de herói: único que acertou ou até 3 pessoas e 15%', () => {
  const res = (certos, total) => ({ respostas: total, acertos: certos, linhas: Array.from({ length: total }, (_, i) => L(i + 1, i < certos ? 'C' : 'e')) });
  assert.deepEqual(heroisDaQuestao(res(1, 12)), { tipo: 'unico', placas: [1] });
  assert.deepEqual(heroisDaQuestao(res(3, 40)), { tipo: 'poucos', placas: [1, 2, 3] });
  assert.equal(heroisDaQuestao(res(4, 40)), null);
  assert.equal(heroisDaQuestao(res(3, 12)), null, '25% não é quase ninguém');
  assert.equal(heroisDaQuestao(res(0, 40)), null);
  assert.equal(heroisDaQuestao(res(1, 4)), null, 'turma pequena demais');
  assert.equal(heroisDaQuestao(null), null);
});

test('Pulos variados: nunca o mesmo duas vezes seguidas na mesma placa', () => {
  let ant = null; const vistos = new Set();
  for (let i = 0; i < 60; i++) { const p = sortearPulo(9); assert.notEqual(p, ant); assert.ok(PULOS.includes(p)); vistos.add(p); ant = p; }
  assert.equal(vistos.size, PULOS.length);
});

test('Boneco em sequência corre com riscos de vento; bordão só quando cadastrado', () => {
  assert.doesNotMatch(boneco(5, { vel: 1 }), /data-corre/);
  assert.match(boneco(5, { vel: 2 }), /data-cat="sequencia" data-corre/);
  assert.equal(boneco(5, { vel: 5 }).match(/<path d="M[-0-9]+ (42|30|54)h/g).length, 3);
  assert.equal(bordaoDe(5), ''); definirPersonagens({ 5: { bordao: 'Oi!' } }); assert.equal(bordaoDe(5), 'Oi!'); definirPersonagens({});
});

// ---------- Carro 95 (22/12): o número mostrado pode ser outro; o código da câmera continua sendo o da placa ----------
test('Número do personagem: aparece na base, na base vazia e no relatório; o código e a cor continuam os da placa', () => {
  definirPersonagens({ 1: { nome: 'Carro', numero: 95, impresso: 1, desce: 3.1, poses: { parado: 'p.webp' }, rosto: { parado: [.6, .5, .5] } } });
  assert.deepEqual([1, 2, 45].map(numeroDe), [95, 2, 45]);
  assert.match(boneco(1), />95<\/text>/); assert.match(boneco(1), /data-placa="1"/); assert.match(boneco(1), /familia-1\)/); assert.match(boneco(1), /--desce:3.1%/);
  assert.match(baseVazia(1), /<b>95<\/b>/); assert.match(baseVazia(1), /data-placa="1"/);
  assert.match(retrato(1, 'perda'), /data-rosto="0.6,0.5,0.5"/, 'a pose que falta usa o rosto da parada');
  assert.deepEqual(impressosDiferentes([1, 2]), [{ numero: 95, nome: 'Carro', impresso: 1 }]);
  const p = partida(); p.avancar(); p.avancar(); p.registrarLeitura(1, p.rodada.gabarito, false); p.avancar();
  const rel = calcularRelatorios(p, new Map());
  assert.equal(rel.alunos[0].placa, 1); assert.equal(rel.alunos[0].numero, 95);
  assert.match(csvPorAluno(rel, k => k).split('\r\n')[1], /^95;/);
  definirPersonagens({}); assert.equal(numeroDe(1), 1);
});

test('config/personagens.json: placas do kit, números sem repetição, imagens 512 × 512 no cache offline', () => {
  const { personagens } = JSON.parse(ler('config/personagens.json')), lista = ler('sw.js'), kit = JSON.parse(ler('config/padrao.json')).tamanho_kit;
  const numeros = new Map(Array.from({ length: kit }, (_, i) => [i + 1, i + 1]));
  for (const [placa, d] of Object.entries(personagens)) {
    assert.ok(+placa >= 1 && +placa <= kit, placa); assert.ok(d.nome && d.poses.parado, placa); numeros.set(+placa, d.numero || +placa);
    for (const a of Object.values(d.poses)) {
      assert.ok(lista.includes(`'${a}'`), a);
      const w = readFileSync(new URL(a, raiz)); assert.equal(w.toString('latin1', 8, 12), 'WEBP', a); assert.equal(w.toString('latin1', 12, 16), 'VP8X', a);
      assert.deepEqual([w.readUIntLE(24, 3) + 1, w.readUIntLE(27, 3) + 1], [512, 512], a);
    }
    for (const r of Object.values(d.rosto || {})) assert.ok(r.length === 3 && r.every(v => v > 0 && v <= 1), 'rosto em fração');
  }
  assert.equal(new Set(numeros.values()).size, kit, 'dois estudantes com o mesmo número');
});
