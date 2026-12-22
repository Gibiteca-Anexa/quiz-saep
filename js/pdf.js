// Relatório de fim de partida: PDF único, bonito para ler e imprimir,
// com os dados da partida anexados dentro (arquivo JSON invisível), que o app relê no próximo quiz.
// O anexo NÃO tem nomes: só números de placa e contagens por questão.

import { PDFDocument, StandardFonts, rgb, PDFName, PDFDict, PDFArray, PDFRawStream, decodePDFRawStream } from '../vendor/pdf-lib.mjs';

export const NOME_ANEXO = 'quiz-saep-dados.json';
export const FORMATO_ANEXO = 'quiz-saep-partidas';

export const A4 = [595.28, 841.89];
export const M = 40;

export function cor(hex) { const n = parseInt(hex.replace('#', ''), 16); return rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); }

export class Escritor {
  constructor(doc, fonte, negrito, cores) {
    Object.assign(this, { doc, fonte, negrito, cores });
    this.cacheOk = new Map();
    this.novaPagina();
  }
  novaPagina() { this.pag = this.doc.addPage(A4); this.y = A4[1] - M; }
  // Troca caracteres que a fonte padrão do PDF não tem.
  limpar(s) {
    let out = '';
    for (const ch of String(s ?? '')) {
      if (!this.cacheOk.has(ch)) { let ok = true; try { this.fonte.widthOfTextAtSize(ch, 10); this.negrito.widthOfTextAtSize(ch, 10); } catch (e) { ok = false; } this.cacheOk.set(ch, ok); }
      out += this.cacheOk.get(ch) ? ch : (ch === '→' ? '->' : ch === '✓' ? 'v' : ch === '\n' ? ' ' : '?');
    }
    return out;
  }
  quebrar(texto, larg, tam, f = this.fonte) {
    const palavras = this.limpar(texto).split(/\s+/).filter(Boolean);
    const linhas = []; let atual = '';
    for (const p of palavras) {
      const t = atual ? atual + ' ' + p : p;
      if (f.widthOfTextAtSize(t, tam) <= larg) { atual = t; continue; }
      if (atual) linhas.push(atual);
      atual = p;
      while (f.widthOfTextAtSize(atual, tam) > larg && atual.length > 1) {
        let k = atual.length - 1; while (k > 1 && f.widthOfTextAtSize(atual.slice(0, k), tam) > larg) k--;
        linhas.push(atual.slice(0, k)); atual = atual.slice(k);
      }
    }
    if (atual || !linhas.length) linhas.push(atual);
    return linhas;
  }
  espaco(h) { if (this.y - h < M) this.novaPagina(); }
  texto(s, { tam = 10, negrito = false, cor: c = this.cores.texto, recuo = 0, depois = 4 } = {}) {
    const f = negrito ? this.negrito : this.fonte;
    for (const l of this.quebrar(s, A4[0] - 2 * M - recuo, tam, f)) {
      this.espaco(tam * 1.3);
      this.pag.drawText(l, { x: M + recuo, y: this.y - tam, size: tam, font: f, color: c });
      this.y -= tam * 1.3;
    }
    this.y -= depois;
  }
  // ✓ ou ✗ desenhados com linhas (a fonte padrão do PDF não tem esses símbolos).
  marca(tipo, x, yBase, tam) {
    const s = tam * 0.72, c = tipo === 'certo' ? this.cores.certo : this.cores.errado, th = Math.max(0.9, tam / 8);
    if (tipo === 'certo') {
      this.pag.drawLine({ start: { x, y: yBase + s * 0.45 }, end: { x: x + s * 0.35, y: yBase + s * 0.05 }, thickness: th, color: c });
      this.pag.drawLine({ start: { x: x + s * 0.35, y: yBase + s * 0.05 }, end: { x: x + s, y: yBase + s * 0.95 }, thickness: th, color: c });
    } else {
      this.pag.drawLine({ start: { x: x + s * 0.1, y: yBase + s * 0.1 }, end: { x: x + s * 0.9, y: yBase + s * 0.9 }, thickness: th, color: c });
      this.pag.drawLine({ start: { x: x + s * 0.1, y: yBase + s * 0.9 }, end: { x: x + s * 0.9, y: yBase + s * 0.1 }, thickness: th, color: c });
    }
    return s + tam * 0.35;
  }
  // Linha de texto com marca opcional e um trecho inicial em negrito, quebrando com recuo.
  linhaMarcada(marca, inicio, resto, { tam = 9, recuo = 0, depois = 2 } = {}) {
    const larg = A4[0] - 2 * M - recuo, wm = marca ? tam * 1.1 : 0;
    const ini = this.limpar(inicio), wi = this.negrito.widthOfTextAtSize(ini + ' ', tam);
    const linhas = this.quebrar(resto, larg - wm - wi, tam);
    linhas.forEach((l, k) => {
      this.espaco(tam * 1.3);
      const yb = this.y - tam, x0 = M + recuo;
      if (k === 0) {
        if (marca) this.marca(marca, x0, yb, tam);
        this.pag.drawText(ini, { x: x0 + wm, y: yb, size: tam, font: this.negrito, color: this.cores.texto });
      }
      this.pag.drawText(l, { x: x0 + wm + wi, y: yb, size: tam, font: this.fonte, color: this.cores.texto });
      this.y -= tam * 1.3;
    });
    this.y -= depois;
  }
  titulo(s) { this.espaco(60); this.y -= 8; this.texto(s, { tam: 15, negrito: true, cor: this.cores.titulo, depois: 2 });
    this.pag.drawLine({ start: { x: M, y: this.y }, end: { x: A4[0] - M, y: this.y }, thickness: 1, color: this.cores.linha }); this.y -= 8; }
  // colunas: [{titulo, larg (fração), alinhar}] ; linhas: arrays de textos
  tabela(colunas, linhas, { tam = 8.5 } = {}) {
    const L = A4[0] - 2 * M, ws = colunas.map(c => c.larg * L), pad = 3;
    const desenharLinha = (cel, cab) => {
      const f = cab ? this.negrito : this.fonte;
      const marcas = cel.map(v => v && typeof v === 'object' ? v.marca : null);
      const wm = tam * 1.1;
      const partes = cel.map((v, i) => this.quebrar(v && typeof v === 'object' ? v.texto : v, ws[i] - 2 * pad - (marcas[i] ? wm : 0), tam, f));
      const h = Math.max(...partes.map(p => p.length)) * tam * 1.25 + 2 * pad;
      if (this.y - h < M) { this.novaPagina(); if (!cab) desenharLinha(colunas.map(c => c.titulo), true); }
      if (cab) this.pag.drawRectangle({ x: M, y: this.y - h, width: L, height: h, color: this.cores.fundoCab });
      let x = M;
      partes.forEach((ls, i) => {
        ls.forEach((l, k) => {
          const w = f.widthOfTextAtSize(l, tam) + (marcas[i] && k === 0 ? wm : 0);
          const al = colunas[i].alinhar;
          const tx = al === 'dir' ? x + ws[i] - pad - w : al === 'centro' ? x + (ws[i] - w) / 2 : x + pad;
          const yb = this.y - pad - tam - k * tam * 1.25 + 1.5;
          if (marcas[i] && k === 0) { this.marca(marcas[i], tx, yb, tam); this.pag.drawText(l, { x: tx + wm, y: yb, size: tam, font: f, color: this.cores.texto }); }
          else this.pag.drawText(l, { x: tx, y: yb, size: tam, font: f, color: this.cores.texto });
        });
        x += ws[i];
      });
      this.y -= h;
      this.pag.drawLine({ start: { x: M, y: this.y }, end: { x: M + L, y: this.y }, thickness: 0.4, color: this.cores.linha });
    };
    desenharLinha(colunas.map(c => c.titulo), true);
    for (const l of linhas) desenharLinha(l.map(v => v == null ? '' : typeof v === 'object' ? v : String(v)), false);
    this.y -= 10;
  }
}

const pct = t => t == null ? '—' : Math.round(t * 100) + '%';
const num = n => Number(n).toLocaleString('pt-BR');

// rel = calcularRelatorios(...); historico = lista de partidas (resumoParaHistorico) já abertas + esta
export async function gerarPDF({ partida, rel, historico, t, turmaNome, escola = {}, cores = {} }) {
  const doc = await PDFDocument.create();
  doc.setTitle(t('relatorio.tituloArquivo', { banco: partida.banco.titulo }));
  doc.setCreator(t('app.nome'));
  doc.setProducer(t('app.nome'));
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const C = { texto: cor(cores.texto || '#1d1d24'), titulo: cor(cores.titulo || '#3b2a6b'), linha: cor(cores.linha || '#b9b4c9'), fundoCab: cor(cores.fundoCab || '#ece8f6'),
    certo: cor(cores.certo || '#1f8a4c'), errado: cor(cores.errado || '#c0392b') };
  const w = new Escritor(doc, fonte, negrito, C);
  const comNomes = rel.alunos.some(a => a.nome);
  const quem = a => comNomes ? `${a.numero}. ${a.nome || '—'}` : String(a.numero);
  const nivelTxt = n => n ? t('niveis.' + n) : t('niveis.sem_nivel');

  // Capa
  w.texto(t('relatorio.titulo'), { tam: 20, negrito: true, cor: C.titulo, depois: 6 });
  const data = new Date(partida.inicio);
  w.texto(t('relatorio.banco', { banco: partida.banco.titulo }), { tam: 11 });
  w.texto(t('relatorio.data', { data: data.toLocaleDateString('pt-BR'), hora: data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }), { tam: 11 });
  if (turmaNome) w.texto(t('relatorio.turma', { turma: turmaNome }), { tam: 11 });
  // P6 (V3): colégio, curso e série da turma, e a duração da partida, discretos.
  const esc = [escola.colegio, escola.curso, escola.serie].filter(Boolean).join(' · ');
  if (esc) w.texto(esc, { tam: 9, cor: C.linha });
  const fim = partida.fimEm ? Date.parse(partida.fimEm) : Date.now();
  w.texto(t('relatorio.duracao', { min: Math.max(1, Math.round((fim - Date.parse(partida.inicio)) / 60000)) }), { tam: 9, cor: C.linha });
  w.texto(t('relatorio.resumo', { questoes: rel.totalQuestoes, placas: rel.alunos.length, total: num(partida.totalTurma()) }), { tam: 11 });
  w.texto(t('relatorio.avisoAnexo'), { tam: 8.5, cor: C.linha, depois: 8 });

  // R6
  w.titulo(t('relatorio.r6.titulo'));
  w.tabela([{ titulo: t('relatorio.col.posicao'), larg: 0.12, alinhar: 'centro' }, { titulo: comNomes ? t('relatorio.col.placaNome') : t('relatorio.col.placa'), larg: 0.63 }, { titulo: t('relatorio.col.total'), larg: 0.25, alinhar: 'dir' }],
    rel.ranking.map(r => [r.posicao + 'º', quem(r), num(r.total)]));

  // R1
  w.titulo(t('relatorio.r1.titulo'));
  w.tabela([{ titulo: comNomes ? t('relatorio.col.placaNome') : t('relatorio.col.placa'), larg: 0.44 }, { titulo: t('relatorio.col.acertos'), larg: 0.14, alinhar: 'centro' },
    { titulo: t('relatorio.col.erros'), larg: 0.14, alinhar: 'centro' }, { titulo: t('relatorio.col.semResposta'), larg: 0.14, alinhar: 'centro' }, { titulo: t('relatorio.col.total'), larg: 0.14, alinhar: 'dir' }],
    rel.alunos.map(a => [quem(a), a.acertos, a.erros, a.semResposta, num(a.total)]));
  const POR = 8;
  for (let i = 0; i < rel.questoes.length; i += POR) {
    const qs = rel.questoes.slice(i, i + POR);
    w.texto(t('relatorio.r1.pontosPorQuestao', { de: qs[0].n, ate: qs[qs.length - 1].n }), { tam: 9, negrito: true });
    const lq = 0.72 / qs.length;
    w.tabela([{ titulo: comNomes ? t('relatorio.col.placaNome') : t('relatorio.col.placa'), larg: 0.28 }, ...qs.map(q => ({ titulo: 'Q' + q.n, larg: lq, alinhar: 'centro' }))],
      rel.alunos.map(a => [quem(a), ...qs.map(q => { const p = a.pontos[rel.questoes.indexOf(q)]; return p.letra == null ? '—' : { marca: p.correta ? 'certo' : 'errado', texto: `${p.letra}${p.duvida ? '?' : ''} ${p.delta > 0 ? '+' : ''}${p.delta}` }; })]), { tam: 7.5 });
  }
  w.texto(t('relatorio.r1.legenda'), { tam: 8, cor: C.linha });

  // R2
  w.titulo(t('relatorio.r2.titulo'));
  const minSeg = s => s == null ? '—' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  w.tabela([{ titulo: 'Nº', larg: 0.05, alinhar: 'centro' }, { titulo: t('relatorio.col.codigo'), larg: 0.14 }, { titulo: t('relatorio.col.acerto'), larg: 0.08, alinhar: 'centro' },
    ...['A', 'B', 'C', 'D'].map(L => ({ titulo: L, larg: 0.07, alinhar: 'centro' })), { titulo: t('relatorio.col.erroComum'), larg: 0.1, alinhar: 'centro' },
    { titulo: t('relatorio.col.nivelMedido'), larg: 0.14 }, { titulo: t('relatorio.col.pontosUsados'), larg: 0.11, alinhar: 'dir' }, { titulo: t('relatorio.col.tempo'), larg: 0.1, alinhar: 'centro' }],
    rel.questoes.map(q => [q.n, q.id, pct(q.taxa), ...['A', 'B', 'C', 'D'].map(L => { const c = q.contagem.find(x => x.letra === L); return c ? (L === q.gabarito ? `*${c.total}*` : c.total) : '—'; }),
      q.erradaMaisEscolhida || '—', q.nivelNestaPartida ? nivelTxt(q.nivelNestaPartida) : '—', num(q.P), minSeg(q.duracao_s)]));
  w.texto(t('relatorio.r2.legenda'), { tam: 8, cor: C.linha });

  // I4 (18/12): cada questão por escrito, com as alternativas e quem escolheu cada uma (nomes agrupados).
  w.titulo(t('relatorio.questoes.titulo'));
  w.texto(t('relatorio.questoes.legenda'), { tam: 8, cor: C.linha, depois: 6 });
  const quemCurto = x => (comNomes ? (x.nome || String(x.numero)) : String(x.numero)) + (x.duvida ? '?' : '');
  for (const q of rel.questoes) {
    w.espaco(70);
    const cab = [`Q${q.n}`, q.id, q.capacidade, t('relatorio.questoes.pontos', { n: num(q.P) }), t('relatorio.questoes.acerto', { p: pct(q.taxa) })].filter(Boolean).join(' · ');
    w.texto(cab, { tam: 9.5, negrito: true, cor: C.titulo, depois: 2 });
    if (q.rodada) {
      const duplas = q.rodada.duplas.length ? ' · ' + q.rodada.duplas.map(d => d.nomes.join(' + ') + (d.premiada ? ' ' + t('relatorio.questoes.duplaPremiada') : '')).join('; ') : '';
      w.texto(t('relatorio.questoes.rodada', { nome: t(`jogo.rodadas.${q.rodada.tipo}.titulo`), situacao: t(q.rodada.aconteceu ? 'relatorio.questoes.rodadaSim' : 'relatorio.questoes.rodadaNao') }) + duplas, { tam: 8, cor: C.titulo, depois: 2 });
    }
    if (q.contexto) w.texto(q.contexto, { tam: 8, depois: 2 });
    if (q.imagem) w.texto(t('relatorio.questoes.imagem'), { tam: 8, cor: C.linha, depois: 2 });
    if (q.aposImagem) w.texto(q.aposImagem, { tam: 8, depois: 2 });
    w.texto(q.comando, { tam: 8, depois: 3 });
    for (const a of q.alternativas) {
      const nomes = a.quem.map(quemCurto).join(', ');
      w.linhaMarcada(a.certa ? 'certo' : null, `${a.letra})`, `${a.texto} — ${a.total}${nomes ? ': ' + nomes : ''}`, { tam: 8.5, recuo: 6, depois: 1 });
    }
    if (q.semResposta.length) {
      const sr = q.semResposta.map(pl => { const al = rel.alunos.find(x => x.placa === pl) || { numero: pl }; return comNomes && al.nome ? al.nome : String(al.numero); }).join(', ');
      w.texto(t('relatorio.questoes.semResposta', { lista: sr }), { tam: 8, cor: C.linha, recuo: 6, depois: 1 });
    }
    w.y -= 8;
  }

  // R3
  w.titulo(t('relatorio.r3.titulo'));
  const tc = rel.turmaCerteza;
  w.texto(t('relatorio.r3.turma', tc), { tam: 10 });
  w.tabela([{ titulo: comNomes ? t('relatorio.col.placaNome') : t('relatorio.col.placa'), larg: 0.36 }, { titulo: t('relatorio.col.certezaAcerto'), larg: 0.16, alinhar: 'centro' },
    { titulo: t('relatorio.col.duvidaAcerto'), larg: 0.16, alinhar: 'centro' }, { titulo: t('relatorio.col.certezaErro'), larg: 0.16, alinhar: 'centro' }, { titulo: t('relatorio.col.duvidaErro'), larg: 0.16, alinhar: 'centro' }],
    rel.alunos.map(a => [quem(a), a.certezaAcerto, a.duvidaAcerto, a.certezaErro, a.duvidaErro]));
  w.texto(t('relatorio.r3.legenda'), { tam: 8, cor: C.linha });

  // R4
  w.titulo(t('relatorio.r4.titulo'));
  w.tabela([{ titulo: t('relatorio.col.capacidade'), larg: 0.55 }, { titulo: t('relatorio.col.questoes'), larg: 0.15, alinhar: 'centro' }, { titulo: t('relatorio.col.respostas'), larg: 0.15, alinhar: 'centro' }, { titulo: t('relatorio.col.acerto'), larg: 0.15, alinhar: 'centro' }],
    rel.capacidades.map(c => [c.texto ? `${c.capacidade}: ${c.texto}` : c.capacidade, c.questoes, c.respostas, pct(c.taxa)]));

  // R5
  w.titulo(t('relatorio.r5.titulo'));
  if (!rel.participacao.length) w.texto(t('relatorio.r5.todos'), { tam: 10 });
  else w.tabela([{ titulo: comNomes ? t('relatorio.col.placaNome') : t('relatorio.col.placa'), larg: 0.4 }, { titulo: t('relatorio.col.semResposta'), larg: 0.15, alinhar: 'centro' }, { titulo: t('relatorio.col.quais'), larg: 0.45 }],
    rel.participacao.map(p => [quem(p), p.semResposta, p.questoes.map(n => 'Q' + n).join(', ')]));

  // Gerador (V1, decidido 17/12): questões do PDF que ficaram fora do banco (só código e motivo).
  const omitidas = (partida.banco && partida.banco.omitidas) || [];
  if (omitidas.length) {
    w.titulo(t('relatorio.omitidas.titulo'));
    w.texto(t('relatorio.omitidas.texto', { n: omitidas.length }), { tam: 10 });
    w.tabela([{ titulo: t('relatorio.col.codigo'), larg: 0.35 }, { titulo: t('relatorio.col.motivo'), larg: 0.65 }],
      omitidas.map(o => [o.id, t('relatorio.omitidas.motivos.' + o.motivo) === 'relatorio.omitidas.motivos.' + o.motivo ? (o.motivo || '—') : t('relatorio.omitidas.motivos.' + o.motivo)]));
  }

  // R7 vai como arquivo separado (CSV); aqui só o aviso.
  w.titulo(t('relatorio.r7.titulo'));
  w.texto(t('relatorio.r7.texto'), { tam: 10 });

  // Anexo com os dados (sem nomes)
  const anexo = { formato: FORMATO_ANEXO, versao_formato: 1, gerado_em: new Date().toISOString(), partidas: historico };
  await doc.attach(new TextEncoder().encode(JSON.stringify(anexo)), NOME_ANEXO, {
    mimeType: 'application/json', description: t('relatorio.descricaoAnexo'), creationDate: new Date(), modificationDate: new Date(),
  });
  return await doc.save();
}

// Lista os arquivos anexados num PDF: [{ nome, dados (Uint8Array) }]. Usado pelo relatório e pelo banco salvo em PDF.
export async function lerAnexos(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  const nomes = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  const ef = nomes && nomes.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
  if (!ef) return [];
  const achados = [];
  const visitar = no => {
    const arr = no.lookupMaybe(PDFName.of('Names'), PDFArray);
    if (arr) for (let i = 0; i + 1 < arr.size(); i += 2) {
      const n = arr.lookup(i); const nome = n && n.decodeText ? n.decodeText() : '';
      const spec = arr.lookup(i + 1, PDFDict);
      const efd = spec.lookupMaybe(PDFName.of('EF'), PDFDict);
      const st = efd && efd.lookupMaybe(PDFName.of('F'), PDFRawStream);
      if (st) achados.push({ nome, dados: decodePDFRawStream(st).decode() });
    }
    const kids = no.lookupMaybe(PDFName.of('Kids'), PDFArray);
    if (kids) for (let i = 0; i < kids.size(); i++) visitar(kids.lookup(i, PDFDict));
  };
  visitar(ef);
  return achados;
}

// Lê o anexo de dados de um relatório em PDF. Retorna a lista de partidas ou lança erro.
export async function lerAnexo(bytes) {
  const alvo = (await lerAnexos(bytes)).find(a => a.nome === NOME_ANEXO);
  if (!alvo) throw new Error('sem-anexo');
  const d = JSON.parse(new TextDecoder().decode(alvo.dados));
  if (d.formato !== FORMATO_ANEXO || !Array.isArray(d.partidas)) throw new Error('anexo-invalido');
  return d.partidas;
}
