// Banco de perguntas próprias salvo em PDF (pedido 18/12): o professor lê e imprime as perguntas,
// vê quais estão completas e quais faltam, e o mesmo PDF guarda o banco (.json anexado) que o app reabre
// para continuar ou jogar. Mesmo jeito do relatório de fim de partida.
import { PDFDocument, StandardFonts } from '../vendor/pdf-lib.mjs';
import { Escritor, cor, lerAnexos, NOME_ANEXO, A4, M } from './pdf.js';

export const NOME_ANEXO_BANCO = 'quiz-saep-banco.json';
const LETRAS = ['A', 'B', 'C', 'D'];

// json = banco no formato quiz-saep-banco; faltas(q) = lista do que falta na pergunta (vazia = completa).
export async function gerarPdfBanco(json, { t, faltas, cores = {} }) {
  const b = json.banco || {};
  const doc = await PDFDocument.create();
  doc.setTitle(t('criar.pdf.tituloArquivo', { titulo: b.titulo || '' }));
  doc.setCreator(t('app.nome')); doc.setProducer(t('app.nome'));
  const fonte = await doc.embedFont(StandardFonts.Helvetica), negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const C = { texto: cor(cores.texto || '#1d1d24'), titulo: cor(cores.titulo || '#3b2a6b'), linha: cor(cores.linha || '#b9b4c9'), fundoCab: cor(cores.fundoCab || '#ece8f6'),
    certo: cor(cores.certo || '#1f8a4c'), errado: cor(cores.errado || '#c0392b'), suave: cor(cores.suave || '#5d5a6b') };
  const w = new Escritor(doc, fonte, negrito, C);
  // Texto com as quebras de linha da pergunta (código, listas…)
  const par = (s, o = {}) => { const ls = String(s || '').split('\n'); ls.forEach((l, i) => w.texto(l || ' ', { ...o, depois: i === ls.length - 1 ? (o.depois ?? 4) : 0 })); };

  const qs = json.questoes || [];
  const falta = new Map(qs.map(q => [q.id, faltas(q)]));
  const completas = qs.filter(q => !falta.get(q.id).length).length;

  // Capa
  w.texto(b.titulo || t('criar.semTitulo'), { tam: 20, negrito: true, cor: C.titulo, depois: 6 });
  w.texto(t('criar.pdf.info', { curso: b.curso || '', codigo: `${b.prefixo || ''}-${b.marca || ''}` }), { tam: 11 });
  const d = new Date();
  w.texto(t('criar.pdf.salvoEm', { data: d.toLocaleDateString('pt-BR'), hora: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }), { tam: 10, cor: C.suave });
  w.texto(t('criar.pdf.resumo', { completas, faltam: qs.length - completas }), { tam: 11, negrito: true, depois: 6 });
  w.texto(t('criar.pdf.aviso'), { tam: 8.5, cor: C.suave, depois: 8 });

  // Visão geral: uma linha por pergunta
  w.titulo(t('criar.pdf.visaoGeral'));
  if (!qs.length) w.texto(t('criar.pdf.nenhuma'), { tam: 10 });
  else w.tabela([{ titulo: t('criar.pdf.colCodigo'), larg: 0.2 }, { titulo: t('criar.pdf.colPergunta'), larg: 0.5 }, { titulo: t('criar.pdf.colSituacao'), larg: 0.3 }],
    qs.map(q => { const f = falta.get(q.id); const cmd = String(q.comando || '').replace(/\s+/g, ' ').trim();
      return [q.id, cmd ? (cmd.length > 110 ? cmd.slice(0, 107) + '…' : cmd) : t('criar.lista.semComando'),
        f.length ? { marca: 'errado', texto: t('criar.pdf.faltaCurto', { n: f.length }) } : { marca: 'certo', texto: t('criar.pdf.completa') }]; }));

  // Cada pergunta por inteiro
  w.titulo(t('criar.pdf.perguntas'));
  for (const q of qs) {
    const f = falta.get(q.id);
    w.espaco(90);
    w.linhaMarcada(f.length ? 'errado' : 'certo', q.id, q.capacidade ? t('criar.pdf.capacidade', { cap: q.capacidade }) : t('criar.pdf.semCapacidade'), { tam: 10.5, depois: 3 });
    if (q.contexto) par(q.contexto, { tam: 9.5, cor: C.suave });
    if (q.imagem) {
      try {
        const bytes = Uint8Array.from(atob(q.imagem.split(',')[1]), c => c.charCodeAt(0));
        const img = /^data:image\/png/i.test(q.imagem) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        const k = Math.min(1, 320 / img.width, 200 / img.height), iw = img.width * k, ih = img.height * k;
        w.espaco(ih + 6); w.pag.drawImage(img, { x: M, y: w.y - ih, width: iw, height: ih }); w.y -= ih + 6;
      } catch (e) { w.texto(t('criar.pdf.imagemNaoCabe'), { tam: 8.5, cor: C.suave }); }
    }
    par(q.comando || t('criar.lista.semComando'), { tam: 10.5, negrito: true });
    for (const l of LETRAS) {
      const txt = String((q.alternativas || {})[l] || '').replace(/\s*\n\s*/g, ' ') || '—';
      w.linhaMarcada(q.gabarito === l ? 'certo' : null, `${l})`, txt, { tam: 10, recuo: q.gabarito === l ? 0 : 11, depois: 1 });
    }
    for (const item of f) w.texto(t('criar.pdf.falta', { item }), { tam: 9, cor: C.errado, recuo: 11, depois: 1 });
    if (q.obs) w.texto(t('criar.pdf.obs', { obs: q.obs }), { tam: 8.5, cor: C.suave, depois: 1 });
    w.y -= 6; w.espaco(10);
    w.pag.drawLine({ start: { x: M, y: w.y }, end: { x: A4[0] - M, y: w.y }, thickness: 0.4, color: C.linha }); w.y -= 10;
  }

  await doc.attach(new TextEncoder().encode(JSON.stringify(json)), NOME_ANEXO_BANCO, {
    mimeType: 'application/json', description: t('criar.pdf.descricaoAnexo'), creationDate: new Date(), modificationDate: new Date(),
  });
  return await doc.save();
}

// Lê o banco guardado dentro do PDF. Erros com .chave (texto para o professor).
export async function lerPdfBanco(bytes) {
  let anexos;
  try { anexos = await lerAnexos(bytes); } catch (e) { throw Object.assign(new Error('pdf'), { chave: 'criar.erros.pdfSemBanco' }); }
  const alvo = anexos.find(a => a.nome === NOME_ANEXO_BANCO);
  if (!alvo) throw Object.assign(new Error('pdf'), { chave: anexos.some(a => a.nome === NOME_ANEXO) ? 'criar.erros.pdfRelatorio' : 'criar.erros.pdfSemBanco' });
  return JSON.parse(new TextDecoder().decode(alvo.dados));
}
