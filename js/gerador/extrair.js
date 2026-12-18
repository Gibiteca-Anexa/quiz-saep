// Gerador de banco: tira do PDF as linhas de texto e as posições das imagens, página por página.
// Usa o pdf.js (Mozilla) que vem em vendor/pdfjs/. Nada sai do computador: o PDF é lido na memória.
//
// Retorna [{ num, linhas: [{ y, x, direita, texto, mono, larguraLetra }], imagens: [{ y, topo, x, direita, w, h, logo, dados }] }]
// y cresce de baixo para cima (coordenadas do PDF).
//
// Imagens (V2): logo = mesma imagem repetida em metade das páginas (cabeçalho). As outras são recortadas da página
// desenhada num canvas (opcoes.criarCanvas) e viram "dados" = data:image/jpeg com no máximo LADO_MAX px de lado.
// Sem canvas (testes no Node), "dados" fica vazio e o banco omite a questão como antes.

export const LADO_MAX = 1200;
const ESCALA_MAX = 4;

// Mesma imagem (mesmo tamanho em pixels) em pelo menos metade das páginas = logo do cabeçalho.
export function marcarLogos(paginas) {
  const assinaturas = new Map();
  for (const p of paginas) for (const k of new Set(p.imagens.map(i => `${i.w}x${i.h}`))) assinaturas.set(k, (assinaturas.get(k) || 0) + 1);
  for (const p of paginas) for (const i of p.imagens) i.logo = paginas.length > 1 && assinaturas.get(`${i.w}x${i.h}`) >= Math.max(2, paginas.length / 2);
}

// Desenha a página uma vez (na escala que a maior imagem pede) e recorta cada imagem.
async function recortar(pg, imagens, criarCanvas) {
  const pedida = Math.max(...imagens.map(i => Math.min(i.w || LADO_MAX, LADO_MAX) / Math.max(1, i.direita - i.x)));
  const escala = Math.min(ESCALA_MAX, Math.max(1.5, pedida));
  const vp = pg.getViewport({ scale: escala });
  const tela = criarCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
  const ctx = tela.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, tela.width, tela.height);
  await pg.render({ canvasContext: ctx, viewport: vp }).promise;
  for (const i of imagens) {
    // Coordenadas do PDF (origem embaixo) -> canvas (origem em cima).
    const [x0, y0] = vp.convertToViewportPoint(i.x, i.topo);
    const [x1, y1] = vp.convertToViewportPoint(i.direita, i.y);
    const sx = Math.max(0, Math.floor(Math.min(x0, x1))), sy = Math.max(0, Math.floor(Math.min(y0, y1)));
    const sw = Math.min(tela.width - sx, Math.ceil(Math.abs(x1 - x0))), sh = Math.min(tela.height - sy, Math.ceil(Math.abs(y1 - y0)));
    if (sw < 4 || sh < 4) continue;
    const f = Math.min(1, LADO_MAX / Math.max(sw, sh));
    const out = criarCanvas(Math.round(sw * f), Math.round(sh * f));
    const c2 = out.getContext('2d');
    c2.fillStyle = '#fff'; c2.fillRect(0, 0, out.width, out.height);
    c2.drawImage(tela, sx, sy, sw, sh, 0, 0, out.width, out.height);
    try { i.dados = out.toDataURL('image/jpeg', 0.85); } catch (e) { i.dados = null; }
  }
}

function multiplicar(m, n) {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}

export async function extrairPaginas(pdfjs, dados, aoAvancar = null, opcoes = {}) {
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
        // Caixa da imagem = quadrado unitário transformado pela matriz atual.
        const xs = [ctm[4], ctm[4] + ctm[0], ctm[4] + ctm[2], ctm[4] + ctm[0] + ctm[2]];
        const ys = [ctm[5], ctm[5] + ctm[1], ctm[5] + ctm[3], ctm[5] + ctm[1] + ctm[3]];
        imagens.push({ y: Math.min(...ys), topo: Math.max(...ys), x: Math.min(...xs), direita: Math.max(...xs), w, h });
      }
    });
    linhas.sort((a, b) => b.y - a.y);
    paginas.push({ num, linhas, imagens });
    pg.cleanup();
    if (aoAvancar) aoAvancar(num, doc.numPages);
  }
  marcarLogos(paginas);
  if (opcoes.criarCanvas) {
    for (const p of paginas) {
      const imgs = p.imagens.filter(i => !i.logo);
      if (!imgs.length) continue;
      const pg = await doc.getPage(p.num);
      try { await recortar(pg, imgs, opcoes.criarCanvas); } catch (e) { console.warn('imagem', p.num, e); }
      pg.cleanup();
    }
  }
  await tarefa.destroy();
  return paginas;
}
