// V6 (24/12): página de teste das animações (animacoes/) e placa "em obras" da página inicial.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { MOVIMENTOS } from '../js/base/base.js';
import { TURMA } from '../js/base/turma.js';
import { quadro, VOLTA } from '../js/obras.js';
import { AVALIACOES, FILTROS, entra, comComentario, pedeComentario, juntar } from '../js/animacoes/marcas.js';

const raiz = new URL('../', import.meta.url);
const ler = c => readFileSync(new URL(c, raiz), 'utf8'), existe = c => existsSync(new URL(c, raiz)), peso = c => statSync(new URL(c, raiz)).size / 1024;
const { personagens, estados } = JSON.parse(ler('config/animacoes.json')), textos = JSON.parse(ler('textos/pt-BR.json'));
const todas = estados.flatMap(e => e.animacoes.map(a => ({ e, ...a }))), PESO_KB = 450; // limite por vídeo

test('Teste de animações: o storyboard não repete código e diz quando cada animação está pronta', () => {
  assert.ok(todas.length); assert.equal(new Set(todas.map(a => a.cod)).size, todas.length);
  for (const a of todas) { assert.ok(a.cod.startsWith(a.e.n), a.cod); assert.equal(a.quadros.length, 4, a.cod); assert.ok(a.nome && a.fala && (a.pronta || a.e.extra), a.cod); } // extra: aprovada, mas ainda fora do storyboard
  for (const a of todas.filter(a => a.e.extra)) { assert.equal(a.so?.length, 1, a.cod); assert.match(a.cod, new RegExp(`^EX\\d+-p${String(a.so[0]).padStart(2, '0')}$`)); } // cada extra é de um personagem só, e o código diz de quem
});

test('Teste de animações: o que cada personagem lista existe e não pesa', () => {
  assert.equal(new Set(personagens.map(p => p.placa)).size, personagens.length);
  for (const p of personagens) {
    const l = JSON.parse(ler(p.pasta + 'lista.json')); if (l.parado) assert.ok(existe(p.pasta + l.parado), l.parado);
    for (const [cod, itens] of Object.entries(l.animacoes)) {
      const a = todas.find(a => a.cod === cod); assert.ok(a, `${p.nome}: ${cod} não está no storyboard`); assert.ok(!(a.so || a.e.so) || (a.so || a.e.so).includes(p.placa), `${p.nome}: ${cod} não é deste personagem`);
      if (l.movimentos) { for (const [m, comeca = 0] of itens) assert.ok(l.movimentos[m]?.versoes[comeca], `${p.nome}: ${cod}, ${m}`); continue; }
      assert.ok(itens.length, `${p.nome}: ${cod} sem arquivo`); assert.ok(itens.length === 1 || new Set(itens.map(x => x.nome)).size === itens.length && itens.every(x => x.nome), `${p.nome}: ${cod} tem versões sem nome próprio`);
      for (const x of itens) { assert.ok(existe(p.pasta + x.arq), x.arq); assert.ok(peso(p.pasta + x.arq) < PESO_KB, `${x.arq}: ${Math.round(peso(p.pasta + x.arq))} KB`); }
    }
  }
});

test('Teste de animações: os movimentos da base existem no código dela, entram em alguma animação e têm pose do começo ao fim', () => {
  const l = JSON.parse(ler('animacoes/p00/lista.json')), usados = new Set(Object.values(l.animacoes).flat().map(([m]) => m));
  for (const [id, m] of Object.entries(l.movimentos)) {
    assert.ok(usados.has(id), `${m.nome} não aparece em nenhuma animação`);
    for (const x of m.versoes) {
      const mov = x.mov || id, turma = mov.startsWith('turma:'), f = turma ? TURMA[mov.slice(6)] : MOVIMENTOS[mov], op = { ...x.op, c: 1, l: 2, cols: 4, linhas: 4 }; assert.ok(f, mov);
      const d = f.dura(op); assert.ok(d > 0 && d < 20, `${m.nome}, ${x.nome}: ${d} s`);
      for (let i = 0; i <= 12; i++) assert.equal(typeof f.pose(d * i / 12, op), 'object', `${m.nome}, ${x.nome}`);
    }
  }
});

test('Teste de animações: os textos existem, e o que pesa fica fora da lista que vai para o celular', () => {
  const tem = k => k.split('.').reduce((o, p) => o?.[p], textos) !== undefined;
  for (const [, k] of ler('animacoes/index.html').matchAll(/data-t(?:-\w+)?="([\w.]+)"/g)) assert.ok(tem(k), k);
  for (const [, k] of ler('js/animacoes/app-animacoes.js').matchAll(/\bt\('([\w.]+\w)'/g)) assert.ok(tem(k), k);
  const lista = ler('sw.js').split('const ARQUIVOS = [')[1].split('];')[0]; assert.doesNotMatch(lista, /animacoes\/|js\/base\/|p00_/);
  for (const [, a] of lista.matchAll(/'([^']+)'/g)) assert.ok(existe(a), `sw.js cita ${a}`);
});

test('Teste de animações: as quatro avaliações, o filtro e os textos de cada um', () => {
  const x = textos.animacoes; assert.deepEqual(AVALIACOES, ['ok', 'ressalva', 'ideia', 'refazer']); // refazer: o nome que as marcas de antes da v6.5 têm no navegador
  for (const s of [...AVALIACOES, 'conferir']) assert.ok(x.selos[s], s);
  for (const s of AVALIACOES) assert.equal(!!x.notas[s], comComentario(s), s); // quem tem comentário tem o título dele
  assert.deepEqual(AVALIACOES.filter(pedeComentario), ['ressalva', 'refazer']); assert.deepEqual(Object.keys(x.filtros), Object.keys(FILTROS));
  const passa = f => [...AVALIACOES, 'conferir', 'falta'].filter(s => entra(f, s)); assert.equal(passa('todas').length, 6); assert.deepEqual(passa('aprovadas'), ['ok', 'ressalva']);
  for (const f of Object.keys(FILTROS).slice(2)) assert.deepEqual(passa(f), [f]); // as outras opções: uma avaliação cada
  assert.equal(juntar(['ok', 'ressalva', 'ok']), 'ressalva'); assert.equal(juntar(['ressalva', 'conferir']), 'conferir'); assert.equal(juntar(['ideia', 'refazer', 'ok']), 'refazer'); assert.equal(juntar([]), '');
  for (const p of personagens) for (const i of Object.values(JSON.parse(ler(p.pasta + 'lista.json')).animacoes).flat()) if (i.s) assert.ok(AVALIACOES.includes(i.s) && i.ok === (i.s === 'ressalva'), `${p.nome}: ${i.arq}`);
});

test('Placa "em obras": o desenho começa e termina igual, sem falha no meio', () => {
  assert.equal(quadro(0), quadro(VOLTA));
  for (let t = 0; t <= VOLTA; t += .05) assert.doesNotMatch(quadro(t), /NaN|undefined|Infinity/);
  assert.match(ler('index.html'), /class="obras" id="obras" href="animacoes\/"/);
});
