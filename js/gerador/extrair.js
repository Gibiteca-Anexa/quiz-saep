// Gerador de banco: tira do PDF as linhas de texto e as posições das imagens, página por página.
// Usa o pdf.js (Mozilla) que vem em vendor/pdfjs/. Nada sai do computador: o PDF é lido na memória.
//
// Retorna [{ num, linhas: [{ y, x, direita, texto, mono, larguraLetra }], imagens: [{ y, topo, w, h }] }]
// y cresce de baixo para cima (coordenadas do PDF).

function multiplicar(m, n) {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}

export async function extrairPaginas(pdfjs, dados, aoAvancar = null) {
  const tarefa = pdfjs.getDocument({ data: dados, isEvalSupported: false });
  const doc = await tarefa.promise;
  const O = pdfjs.OPS;
  const paginas = [];
  for (let num = 1; num <= doc.numPages; num++) {
    const pg = await doc.getPage(num);
    const tc = await pg.getTextContent();
    const linhas = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const y = it.transform[5], x = it.transform[4];
      let l = linhas.find(l => Math.abs(l.y - y) < 2);
      if (!l) linhas.push(l = { y, partes: [] });
      const mono = /mono/i.test((tc.styles[it.fontName] || {}).fontFamily || '');
      l.partes.push({ x, w: it.width || 0, s: it.str, mono });
    }
    for (const l of linhas) {
      l.partes.sort((a, b) => a.x - b.x);
      let texto = '', fim = null, letras = 0, largura = 0;
      for (const p of l.partes) {
        // Partes separadas por espaço visível (texto justificado vem palavra por palavra) ganham um espaço.
        if (fim != null && p.x - fim > 1 && !/\s$/.test(texto) && !/^\s/.test(p.s)) texto += ' ';
        texto += p.s; fim = p.x + p.w; letras += p.s.length; largura += p.w;
      }
      l.texto = texto.replace(/\s+/g, ' ').trim();
      l.x = l.partes[0].x;
      l.direita = fim;
      l.mono = l.partes.every(p => p.mono);
      l.larguraLetra = letras ? largura / letras : 5;
      delete l.partes;
    }
    // Imagens: acompanha a matriz de transformação até cada desenho de imagem.
    const imagens = [];
    const ops = await pg.getOperatorList();
    let ctm = [1, 0, 0, 1, 0, 0]; const pilha = [];
    ops.fnArray.forEach((f, i) => {
      const a = ops.argsArray[i];
      if (f === O.save) pilha.push(ctm);
      else if (f === O.restore) ctm = pilha.pop() || ctm;
      else if (f === O.transform) ctm = multiplicar(ctm, a);
      else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject) {
        const w = a && a[1] != null ? a[1] : (a && a[0] && a[0].width) || 0;
        const h = a && a[2] != null ? a[2] : (a && a[0] && a[0].height) || 0;
        imagens.push({ y: Math.min(ctm[5], ctm[5] + ctm[3]), topo: Math.max(ctm[5], ctm[5] + ctm[3]), w, h });
      }
    });
    linhas.sort((a, b) => b.y - a.y);
    paginas.push({ num, linhas, imagens });
    pg.cleanup();
    if (aoAvancar) aoAvancar(num, doc.numPages);
  }
  await tarefa.destroy();
  return paginas;
}
