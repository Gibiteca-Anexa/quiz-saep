// Testes do gerador de bancos com um PDF FICTÍCIO no layout do SISBIA (questões inventadas, podem ficar no repositório público).
// Os PDFs reais do SISBIA nunca entram no repositório.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from '../vendor/pdf-lib.mjs';
import * as pdfjs from '../vendor/pdfjs/pdf.min.mjs';
import { extrairPaginas } from '../js/gerador/extrair.js';
import { lerSisbia } from '../js/gerador/sisbia.js';
import { lerMatriz, classificar } from '../js/gerador/capacidade.js';
import { montarBanco, nomeDoCurso, sementeDe, aleatorio } from '../js/gerador/montar.js';
import { lerBanco } from '../js/banco.js';

pdfjs.GlobalWorkerOptions.workerSrc = fileURLToPath(new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url));

// PNG mínimo (cor sólida) para os logos e a imagem de questão.
function png(w, h) {
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const bloco = (tipo, dados) => { const t = Buffer.from(tipo); const len = Buffer.alloc(4); len.writeUInt32BE(dados.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, dados]))); return Buffer.concat([len, t, dados, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const linhas = Buffer.alloc((w * 3 + 1) * h, 120); for (let y = 0; y < h; y++) linhas[y * (w * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr), bloco('IDAT', zlib.deflateSync(linhas)), bloco('IEND', Buffer.alloc(0))]);
}

const QUESTOES = [
  { cod: '10001', ctx: ['Uma equipe criou um jogo de plataforma e precisa que o personagem pule quando o', 'jogador apertar a tecla de espaço. A variável noChao indica se ele está no chão.'],
    cmd: ['Qual estrutura de programação deve ser usada?'],
    alts: [['Uma condicional que verifica a variável noChao antes do pulo.'], ['Uma textura nova para o personagem.'], ['Um laço que repete o pulo para sempre.'], ['Uma trilha sonora mais rápida.'], ['Um menu de pausa.']] },
  { cod: '10002', ctx: ['O menu do jogo tem botões pequenos e os jogadores erram o toque com frequência.'],
    cmd: ['Qual princípio de UI e UX resolve o problema?'], alts: [['Aumentar a área de toque dos botões.'], ['Trocar a música.'], ['Usar texto menor.'], ['Esconder o menu.']] },
  { cod: '10003', ctx: ['Considere o gráfico abaixo.'], img: true, legenda: '(Do autor)', cmd: ['Qual opção representa o gráfico?'], alts: [['Um'], ['Dois'], ['Três'], ['Quatro']] },
  { cod: '10004', ctx: ['Uma questão que ficou sem resposta no gabarito, sobre a variável e a função do jogo.'], cmd: ['Qual estrutura?'], alts: [['Variável'], ['Função'], ['Evento'], ['Laço']] },
  { cod: '10005', ctx: ['O programador precisa somar os pontos do jogador a cada moeda coletada.', 'O código usa a variável pontos:'], cmd: ['Qual trecho de código soma corretamente?'],
    alts: [['pontos = 0', 'pontos = pontos + 1'], ['pontos = pontos - 1'], ['imprimir pontos'], ['pontos = "moeda"'], ['moeda = pontos']] },
  { cod: '10001', ctx: ['Repetida.'], cmd: ['Repetida?'], alts: [['A'], ['B'], ['C'], ['D']] },
];
const GABARITO = { '10001': 'A', '10002': 'A', '10003': 'B', '10005': 'A' };

async function pdfFicticio({ comGabarito = true } = {}) {
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo1 = await doc.embedPng(png(400, 106)), logo2 = await doc.embedPng(png(282, 105)), figura = await doc.embedPng(png(300, 200));
  let pg, y;
  const novaPagina = () => {
    pg = doc.addPage([595.28, 841.89]); y = 740;
    pg.drawImage(logo1, { x: 60, y: 790, width: 143, height: 38 }); pg.drawImage(logo2, { x: 400, y: 790, width: 102, height: 38 });
    pg.drawText('Pagina 1 de 1', { x: 480, y: 80, size: 9, font: f });
  };
  const linha = (txt, { x = 85, salto = 18.5, fonte = f, tam = 11 } = {}) => { if (y < 110) novaPagina(); pg.drawText(txt, { x, y, size: tam, font: fonte }); y -= salto; };
  novaPagina();
  for (const q of QUESTOES) {
    linha(`SAEP_${q.cod}.`, { salto: 30 });
    q.ctx.forEach(l => linha(l));
    if (q.img) { if (y < 330) novaPagina(); pg.drawImage(figura, { x: 120, y: y - 200, width: 300, height: 200 }); y -= 220; if (q.legenda) linha(q.legenda); }
    y -= 30; q.cmd.forEach(l => linha(l));
    y -= 8; linha('Alternativas', { fonte: fb, tam: 9, salto: 23 });
    q.alts.forEach((a, i) => { linha(`${'ABCDE'[i]}. ( )`, { x: 108, tam: 9, salto: 30 }); a.forEach(l => linha(l, { x: 108 })); y -= 8; });
    y -= 12;
  }
  novaPagina();
  linha('FOLHA DE RESPOSTA', { fonte: fb });
  linha('RESPOSTAS'); linha('ITEM A B C D E');
  for (const q of QUESTOES.slice(0, 5)) linha(`SAEP_${q.cod}`);
  if (comGabarito) {
    linha('GABARITO', { fonte: fb });
    linha('ITEM RESPOSTA');
    for (const [c, g] of Object.entries(GABARITO)) { pg.drawText(`SAEP_${c}`, { x: 100, y, size: 11, font: f }); pg.drawText(g, { x: 220, y, size: 11, font: f }); y -= 18; }
    y -= 20;
    linha('DADOS DA AVALIAÇÃO', { fonte: fb });
    linha('Curso: Técnico Em Programação De Jogos Digitais');
    linha('Versão da Matriz: 1'); linha('Ano de Aplicação da Matriz:'); linha('Versão do itinerário: 2021'); linha('Quantidade de itens: 5');
  }
  return await doc.save();
}

const MATRIZ = {
  formato: 'quiz-saep-matriz', versao_formato: 1, curso: 'Técnico em Programação de Jogos Digitais', matriz: 'fictícia',
  capacidades: {
    X1: { texto: 'Programação (fictícia)', conhecimentos: [1], palavras: ['programacao'] },
    X2: { texto: 'Interface (fictícia)', conhecimentos: [2], palavras: [] },
  },
  conhecimentos: { 1: { texto: 'Lógica', palavras: ['variavel*|2', 'condicional|2', 'codigo*', 'laco'] }, 2: { texto: 'UI e UX', palavras: ['ui|2', 'ux|2', 'botoes', 'toque', 'menu', 'grafico|2'] } },
};
const CURSOS = ['Técnico em Programação de Jogos Digitais', 'Técnico em Mecânica'];

test('gerador: lê o PDF fictício no layout do SISBIA', async () => {
  const r = lerSisbia(await extrairPaginas(pdfjs, await pdfFicticio()));
  assert.equal(r.questoes.length, 6);
  assert.equal(r.temGabarito, true);
  assert.equal(r.gabarito.size, 4);
  assert.equal(r.dados.quantidade, 5);
  assert.equal(r.dados.itinerario, '2021');
  const q1 = r.questoes[0];
  assert.equal(q1.codigo, 'SAEP_10001');
  assert.deepEqual(q1.letras, ['A', 'B', 'C', 'D', 'E']);
  assert.match(q1.contexto, /^Uma equipe criou um jogo de plataforma e precisa que o personagem pule quando o jogador/);
  assert.equal(q1.comando, 'Qual estrutura de programação deve ser usada?');
  assert.equal(r.questoes[2].imagem, true, 'questão com imagem marcada');
  assert.equal(r.questoes.filter(q => q.imagem).length, 1, 'logos repetidos não contam como imagem');
  assert.equal(r.questoes[2].imagens.length, 1, 'uma imagem no enunciado');
  assert.equal(r.questoes[2].imagemNasAlternativas, false);
  assert.equal(r.questoes[2].contexto, 'Considere o gráfico abaixo.');
  assert.equal(r.questoes[2].aposImagem, '(Do autor)', 'legenda fica depois da imagem');
  assert.equal(r.questoes[2].comando, 'Qual opção representa o gráfico?');
  assert.equal(r.questoes[4].alternativas.A, 'pontos = 0\npontos = pontos + 1', 'código mantém a quebra de linha');
  assert.ok(r.correcoes.logos > 0 && r.correcoes.rodapes > 0);
  assert.ok(!r.questoes.some(q => /Pagina/.test(q.contexto + q.comando)), 'rodapé apagado');
});

test('gerador: monta o banco (omitidas, 5→4 repetível, curso da lista) e o quiz aceita', async () => {
  const leitura = lerSisbia(await extrairPaginas(pdfjs, await pdfFicticio()));
  const m = lerMatriz(JSON.stringify(MATRIZ));
  const r = montarBanco(leitura, m, { arquivo: 'prova-teste.pdf', cursosConhecidos: CURSOS, agora: new Date('2026-12-18T12:00:00Z') });
  assert.equal(r.ok, true);
  assert.equal(r.resumo.repetidas, 1);
  assert.deepEqual(r.banco.omitidas, [{ id: 'SAEP_10003', motivo: 'imagem' }, { id: 'SAEP_10004', motivo: 'gabarito' }]);
  assert.equal(r.banco.questoes.length, 3);
  assert.equal(r.banco.banco.curso, 'Técnico em Programação de Jogos Digitais');
  assert.equal(r.banco.banco.uso_pessoal, true);
  assert.equal(r.resumo.quantidadeConfere, true);
  assert.match(r.nomeArquivo, /^banco_programacao-de-jogos-digitais_prova-teste_USO-PESSOAL\.json$/);
  for (const q of r.banco.questoes) {
    assert.deepEqual(Object.keys(q.alternativas), ['A', 'B', 'C', 'D']);
    assert.ok(q.alternativas[q.gabarito]);
  }
  const q1 = r.banco.questoes.find(q => q.id === 'SAEP_10001');
  assert.equal(q1.capacidade, 'X1');
  assert.equal(q1.alternativas[q1.gabarito], 'Uma condicional que verifica a variável noChao antes do pulo.');
  assert.match(q1.obs, /removida por sorteio/);
  assert.equal(r.banco.questoes.find(q => q.id === 'SAEP_10002').capacidade, 'X2');
  // Mesmo PDF, mesmo banco (as letras batem com o histórico da V3).
  const r2 = montarBanco(leitura, m, { arquivo: 'prova-teste.pdf', cursosConhecidos: CURSOS, agora: new Date('2026-12-18T12:00:00Z') });
  assert.deepEqual(r2.banco, r.banco);
  const lb = lerBanco(JSON.stringify(r.banco));
  assert.equal(lb.questoes.length, 3); assert.equal(lb.problemas.length, 0);
  assert.equal(lb.omitidas.length, 2); assert.equal(lb.uso_pessoal, true);
});

test('gerador: PDF sem gabarito e matriz de outro curso', async () => {
  const sem = lerSisbia(await extrairPaginas(pdfjs, await pdfFicticio({ comGabarito: false })));
  assert.equal(sem.temGabarito, false);
  assert.equal(montarBanco(sem, lerMatriz(MATRIZ)).erro, 'semGabarito');
  const leitura = lerSisbia(await extrairPaginas(pdfjs, await pdfFicticio()));
  const outra = lerMatriz({ ...MATRIZ, curso: 'Técnico em Mecânica' });
  assert.equal(montarBanco(leitura, outra, { cursosConhecidos: CURSOS }).erro, 'matrizOutroCurso');
  // Sem matriz, toda capacidade fica incerta e nada entra.
  const r = montarBanco(leitura, null, { cursosConhecidos: CURSOS });
  assert.equal(r.erro, 'nenhumaQuestao');
  assert.ok(r.resumo.omitidas.some(o => o.motivo === 'capacidade'));
});

test('gerador: capacidade incerta quando as palavras empatam', () => {
  const m = lerMatriz(MATRIZ);
  const q = { contexto: 'A variável e a UI.', comando: 'O que fazer?', alternativas: { A: 'x', B: 'y' }, gabarito: 'A' };
  assert.equal(classificar(q, m).certa, false);
});

test('gerador: nome do curso e sorteio repetível', () => {
  assert.equal(nomeDoCurso('Técnico Em Programação De Jogos Digitais', CURSOS), 'Técnico em Programação de Jogos Digitais');
  assert.equal(nomeDoCurso('Técnico Em Eletrotécnica E Afins', []), 'Técnico em Eletrotécnica e Afins');
  assert.equal(aleatorio(sementeDe('SAEP_12345'))(), aleatorio(sementeDe('SAEP_12345'))());
  assert.notEqual(sementeDe('SAEP_12345'), sementeDe('SAEP_12346'));
});

test('quiz: relatório de fim de partida lista as questões omitidas pelo gerador', async () => {
  const { Partida } = await import('../js/partida.js');
  const { calcularRelatorios } = await import('../js/relatorios.js');
  const { gerarPDF } = await import('../js/pdf.js');
  const { readFileSync } = await import('node:fs');
  const dic = JSON.parse(readFileSync(new URL('../textos/pt-BR.json', import.meta.url), 'utf8'));
  const t = (k, v = {}) => { const s = k.split('.').reduce((o, x) => o && o[x], dic); return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (m, x) => v[x] ?? m) : k; };
  const leitura = lerSisbia(await extrairPaginas(pdfjs, await pdfFicticio()));
  const r = montarBanco(leitura, lerMatriz(MATRIZ), { arquivo: 'prova-teste.pdf', cursosConhecidos: CURSOS });
  const b = lerBanco(JSON.stringify(r.banco));
  const p = new Partida({ banco: b, questoes: b.questoes.slice(0, 1), placas: [1, 2] });
  p.iniciar(); p.avancar(); p.irPara('escaneamento'); p.registrarLeitura(1, p.rodada.gabarito, false); p.avancar();
  while (p.fase !== 'fim') p.avancar();
  const bytes = await gerarPDF({ partida: p, rel: calcularRelatorios(p), historico: [p.resumoParaHistorico()], t, turmaNome: 'Teste' });
  const pags = await extrairPaginas(pdfjs, bytes);
  const texto = pags.flatMap(pg => pg.linhas.map(l => l.texto)).join('\n');
  assert.match(texto, /Questões omitidas do banco/);
  assert.match(texto, /SAEP_10003/); assert.match(texto, /recortar/);
  assert.match(texto, /SAEP_10004/); assert.match(texto, /gabarito não encontrado/);
});

test('gerador: matriz tirada de uma planilha (fictícia) + palavras-chave do gerador', async () => {
  const { matrizDaPlanilha, juntarPalavras, arquivoDePalavras } = await import('../js/gerador/planilha.js');
  const abas = {
    'Visualização': [
      ['Habilitação Profissional: Técnico em Curso Inventado\nAno da matriz: 2030'],
      ['C1', 'C2'], ['Programar coisas inventadas.', 'Desenhar telas inventadas.'],
      ['1 - Produzir coisas, de acordo com metodologia.', '1.1 - Planejar', '1'],
      ['2 - Testar coisas inventadas com qualidade', '2.1 - Conferir', '2'],
      ['1 - Lógica inventada', '2 - Telas inventadas'],
    ],
    'Detalhamento': [
      ['CAPACIDADES SAEP', 'DETALHAMENTO', 'CONHECIMENTOS', 'MÓDULO', 'UNIDADE CURRICULAR', 'CAPACIDADES DO ITINERÁRIO'],
      ['C1 - Programar coisas inventadas.', 'APLICAR', '1', 'BÁSICO', 'Programação inventada', 'Escrever algoritmos inventados'],
      ['', '', '', '', '', 'Usar variáveis inventadas'],
      ['C2 - Desenhar telas inventadas.', 'ENTENDER', '2', 'BÁSICO', 'Interface inventada', 'Desenhar menus inventados'],
    ],
  };
  const d = matrizDaPlanilha(abas);
  assert.equal(d.curso, 'Técnico em Curso Inventado');
  assert.equal(d.matriz, '2030');
  assert.deepEqual(Object.keys(d.capacidades), ['C1', 'C2']);
  assert.deepEqual(d.capacidades.C1.conhecimentos, [1]);
  assert.equal(d.conhecimentos['1'].texto, 'Lógica inventada', 'função "1 - Produzir..., de acordo com" não vira conhecimento');
  assert.equal(d.conhecimentos['2'].texto, 'Telas inventadas', 'função com subfunção "2.1 - ..." na linha não vira conhecimento');
  assert.ok(d.capacidades.C1.palavras.some(p => p.startsWith('algoritm')));
  const m = lerMatriz(juntarPalavras(d, { capacidades: { C2: ['tela*|3'] }, conhecimentos: { 1: ['variavel|3'] } }));
  const q = { contexto: 'Uma variável guarda os pontos.', comando: 'O que usar?', alternativas: { A: 'x', B: 'y' }, gabarito: 'A' };
  assert.equal(classificar(q, m).capacidade, 'C1');
  assert.equal(m.capacidades.C2.texto, 'Desenhar telas inventadas.');
  assert.equal(arquivoDePalavras('Técnico em Programação de Jogos Digitais'), 'tecnico-em-programacao-de-jogos-digitais');
});

test('gerador V2: questão com imagem recortada entra no banco; alternativa em imagem fica de fora', async () => {
  const leitura = lerSisbia(await extrairPaginas(pdfjs, await pdfFicticio()));
  const q3 = leitura.questoes[2];
  // Sem canvas no Node: simula o recorte que o navegador faz.
  q3.imagens = [{ dados: 'data:image/jpeg;base64,AAAA', w: 300, h: 200 }];
  const q2 = leitura.questoes[1];
  q2.imagem = true; q2.imagemNasAlternativas = true;
  const r = montarBanco(leitura, lerMatriz(MATRIZ), { arquivo: 'prova-teste.pdf', cursosConhecidos: CURSOS });
  assert.equal(r.ok, true);
  assert.deepEqual(r.banco.omitidas, [{ id: 'SAEP_10002', motivo: 'imagemAlternativas' }, { id: 'SAEP_10004', motivo: 'gabarito' }]);
  const nova = r.banco.questoes.find(q => q.id === 'SAEP_10003');
  assert.ok(nova, 'questão com imagem entrou');
  assert.equal(nova.imagem, 'data:image/jpeg;base64,AAAA');
  assert.equal(nova.apos_imagem, '(Do autor)');
  assert.equal(r.resumo.comImagem, 1);
  const b = lerBanco(JSON.stringify(r.banco));
  const lida = b.questoes.find(q => q.id === 'SAEP_10003');
  assert.equal(lida.apos_imagem, '(Do autor)');
  // Banco sem imagem: o texto "depois da imagem" vai para o fim do contexto.
  const semImg = JSON.parse(JSON.stringify(r.banco));
  const s3 = semImg.questoes.find(q => q.id === 'SAEP_10003'); delete s3.imagem;
  const l2 = lerBanco(JSON.stringify(semImg)).questoes.find(q => q.id === 'SAEP_10003');
  assert.equal(l2.contexto, 'Considere o gráfico abaixo.\n(Do autor)');
  assert.equal(l2.apos_imagem, '');
});
