// Gerador de banco: entende o layout dos PDFs de avaliação do SISBIA (formato conferido em 6 PDFs de 4 cursos, 18/12).
//
//   SAEP_nnnnn.            <- começo da questão (sozinho na linha)
//   contexto (1 ou mais parágrafos)
//   comando (último parágrafo antes de "Alternativas")
//   Alternativas
//   A. ( )                 <- letra; o texto vem nas linhas de baixo
//   ...
//   FOLHA DE RESPOSTA      <- fim das questões (lista de códigos: ignorar)
//   GABARITO               <- tabela "SAEP_nnnnn  B" (pode ocupar 2 páginas). Só vem se o professor marcar a opção no SISBIA.
//   DADOS DA AVALIAÇÃO     <- Curso, Versão da Matriz, Versão do itinerário, Quantidade de itens
//
// Também trata: logos repetidos em toda página, rodapé "Pagina 1 de 1", quebra de página no meio da questão,
// alternativas com várias linhas (trechos de código), palavras grudadas e questão repetida.

import { marcarLogos } from './extrair.js';

const RE_INICIO = /^SAEP_(\d+)\s*\.$/;
const RE_LETRA = /^([A-E])\s*\.\s*\(\s*\)?$/;
const RE_RODAPE = /^P[aá]gina\s+\d+\s+de\s+\d+$/i;
const RE_ALTERNATIVAS = /^Alternativas:?$/i;

const sem = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

// Monta a sequência de elementos (linhas e imagens) na ordem de leitura, sem logos e sem rodapé.
export function montarSequencia(paginas) {
  if (paginas.some(p => p.imagens.some(i => i.logo == null))) marcarLogos(paginas);
  const ehLogo = i => i.logo;
  const seq = [];
  let logos = 0, rodapes = 0;
  for (const p of paginas) {
    const els = [];
    for (const l of p.linhas) { if (RE_RODAPE.test(l.texto)) { rodapes++; continue; } els.push({ ...l, pagina: p.num }); }
    for (const i of p.imagens) { if (ehLogo(i)) { logos++; continue; } els.push({ imagem: true, y: i.topo, w: i.w, h: i.h, dados: i.dados || null, pagina: p.num }); }
    els.sort((a, b) => b.y - a.y);
    els.forEach((e, k) => { e.inicioPagina = k === 0; e.gap = k === 0 ? null : els[k - 1].y - e.y; });
    seq.push(...els);
  }
  return { seq, logos, rodapes };
}

// "clicado.Ele" -> "clicado. Ele"  (só letra minúscula + pontuação + palavra com maiúscula e minúscula)
const RE_GRUDADA = /([a-zà-ÿ]{2})([.;:!?])([A-ZÀ-Ý][a-zà-ÿ])/g;
function corrigirGrudadas(s, contador) {
  return s.replace(RE_GRUDADA, (m, a, p, b) => { contador.n++; return `${a}${p} ${b}`; });
}

// Junta linhas de um mesmo bloco. Mantém a quebra quando ela é de propósito (código, listas):
// a primeira palavra da linha de baixo caberia no fim da linha de cima.
function juntarLinhas(linhas, margemDireita) {
  let out = '';
  linhas.forEach((l, i) => {
    if (i === 0) { out = l.texto; return; }
    const ant = linhas[i - 1];
    const palavra = l.texto.split(' ')[0] || '';
    const cabia = ant.direita != null && ant.direita + (palavra.length + 2) * (l.larguraLetra || 5) < margemDireita;
    // Frase que continua (minúscula -> minúscula, sem cara de código) não quebra, mesmo com espaço sobrando.
    const codigo = /[=(){};→<>"]/.test(ant.texto + l.texto);
    const continua = /[a-zà-ÿ,]$/.test(ant.texto) && /^[a-zà-ÿ]/.test(l.texto) && !codigo;
    if (ant.mono || l.mono || (cabia && !continua)) out += '\n' + l.texto;
    else if (/[A-Za-zÀ-ÿ]-$/.test(out) && /^[a-zà-ÿ]/.test(l.texto)) out += l.texto; // palavra hifenizada (boas-vindas)
    else out += ' ' + l.texto;
  });
  return out;
}

function mediana(v) { if (!v.length) return 0; const a = [...v].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; }

// Divide as linhas do enunciado em parágrafos pelo espaço vertical maior que o normal.
function paragrafos(linhas) {
  const gaps = linhas.slice(1).map(l => l.gap).filter(g => g != null && g > 0);
  const normal = mediana(gaps.filter(g => g < 40)) || 18;
  const pars = [];
  linhas.forEach((l, i) => {
    let novo = i === 0;
    if (!novo) {
      if (l.gap != null) novo = l.gap > normal * 1.6;
      else novo = /[.?!:]$/.test(linhas[i - 1].texto) && /^[A-ZÀ-Ý]/.test(l.texto); // começo de página: só se a frase acabou
    }
    if (novo) pars.push([l]); else pars[pars.length - 1].push(l);
  });
  return pars;
}

// Lê o PDF já extraído (extrairPaginas). Não decide nada sobre o banco: só conta o que achou.
export function lerSisbia(paginas) {
  const { seq, logos, rodapes } = montarSequencia(paginas);
  // Margem direita do texto das questões (percentil 90, para não contar a folha de resposta com sublinhados).
  const direitas = seq.filter(e => !e.imagem && e.direita).map(e => e.direita).sort((a, b) => a - b);
  const margemDireita = direitas.length ? direitas[Math.floor(direitas.length * 0.9)] : 0;
  const grudadas = { n: 0 };

  const idxFolha = seq.findIndex(e => !e.imagem && /^FOLHA DE RESPOSTA$/i.test(e.texto));
  const idxGab = seq.findIndex(e => !e.imagem && /^GABARITO$/i.test(e.texto));
  const idxDados = seq.findIndex(e => !e.imagem && /^DADOS DA AVALIA/.test(sem(e.texto)));
  const fimQuestoes = [idxFolha, idxGab, idxDados].filter(i => i >= 0).reduce((a, b) => Math.min(a, b), seq.length);

  // --- questões ---
  const blocos = [];
  for (let i = 0; i < fimQuestoes; i++) {
    const e = seq[i];
    const m = !e.imagem && e.texto.match(RE_INICIO);
    if (m) blocos.push({ codigo: 'SAEP_' + m[1], els: [] });
    else if (blocos.length) blocos[blocos.length - 1].els.push(e);
  }
  const questoes = blocos.map(b => {
    const linhas = b.els.filter(e => !e.imagem);
    let iAlt = linhas.findIndex(l => RE_ALTERNATIVAS.test(l.texto));
    const iLetra = linhas.findIndex(l => RE_LETRA.test(l.texto));
    if (iAlt < 0 || (iLetra >= 0 && iLetra < iAlt)) iAlt = iLetra >= 0 ? iLetra - 1 : linhas.length;
    const enunciado = linhas.slice(0, Math.max(0, iAlt));
    // Imagens (V2): as que vêm antes de "Alternativas" são do enunciado; as de depois são alternativas em imagem.
    const fimEnunciado = iAlt < linhas.length ? b.els.indexOf(linhas[iAlt]) : b.els.length;
    const imgsEnunciado = b.els.filter((e, k) => e.imagem && k < fimEnunciado);
    const imgsAlternativas = b.els.filter((e, k) => e.imagem && k >= fimEnunciado);
    const imagem = imgsEnunciado.length > 0 || imgsAlternativas.length > 0;
    // Texto que vem depois da primeira imagem fica depois dela no quiz.
    const kImg = imgsEnunciado.length ? b.els.indexOf(imgsEnunciado[0]) : -1;
    const depoisDaImagem = new Set(kImg < 0 ? [] : enunciado.filter(l => b.els.indexOf(l) > kImg));
    const resto = linhas.slice(iAlt + 1);
    // alternativas
    const alternativas = {}; const ordem = [];
    let atual = null;
    for (const l of resto) {
      const m = l.texto.match(RE_LETRA);
      if (m) { atual = m[1]; ordem.push(atual); alternativas[atual] = []; continue; }
      if (atual) alternativas[atual].push(l);
    }
    const alts = {};
    for (const L of ordem) {
      const lin = alternativas[L];
      lin.forEach((l, k) => { if (k === 0) l.gap = null; });
      alts[L] = corrigirGrudadas(juntarLinhas(lin, margemDireita), grudadas).trim();
    }
    // enunciado: último parágrafo = comando; o resto = contexto
    const brutos = paragrafos(enunciado);
    const pars = brutos.map(p => corrigirGrudadas(juntarLinhas(p, margemDireita), grudadas).trim());
    const depois = brutos.map(p => depoisDaImagem.has(p[0]));
    // Comando = último parágrafo que não é legenda de imagem ("(O autor)", "Fonte: ...").
    const legenda = t => /^\([^()]*(\([^()]*\)[^()]*)*\)\.?$/.test(t) && t.length < 250 || /^(Fonte|Figura|Imagem|Dispon[ií]vel em)\b/i.test(t);
    let ultimo = pars.map(t => !!t && !(kImg >= 0 && legenda(t))).lastIndexOf(true);
    if (ultimo < 0) ultimo = pars.map(Boolean).lastIndexOf(true);
    let comando = ultimo >= 0 ? pars[ultimo] : '';
    const antes = pars.filter((t, k) => t && k < ultimo && !depois[k]);
    // Depois da imagem: o texto entre a imagem e o comando, e as legendas que vêm depois do comando.
    const aposImagem = pars.filter((t, k) => t && k !== ultimo && (k > ultimo || depois[k])).join('\n');
    let contexto = antes.join('\n');
    if (!contexto && !aposImagem && comando) {
      // Parágrafo único: separa a última pergunta, se houver.
      const m = comando.match(/^([\s\S]*[.!:])\s+([^.!?:]*\?)$/);
      if (m && m[1].length > 20) { contexto = m[1].trim(); comando = m[2].trim(); }
    }
    contexto = contexto.replace(/^Contexto:\s*/i, '');
    return {
      codigo: b.codigo, contexto, comando, alternativas: alts, letras: ordem, imagem, temAlternativas: iLetra >= 0,
      imagens: imgsEnunciado.map(e => ({ dados: e.dados, w: e.w, h: e.h })), imagemNasAlternativas: imgsAlternativas.length > 0,
      aposImagem,
    };
  });

  // --- gabarito ---
  const gabarito = new Map();
  if (idxGab >= 0) {
    const fimGab = idxDados > idxGab ? idxDados : seq.length;
    for (let i = idxGab + 1; i < fimGab; i++) {
      const e = seq[i]; if (e.imagem) continue;
      const m = e.texto.match(/^(SAEP_\d+)\s*\.?\s+([A-E])$/);
      if (m) gabarito.set(m[1], m[2]);
    }
  }

  // --- dados da avaliação ---
  const dados = {};
  if (idxDados >= 0) {
    for (let i = idxDados + 1; i < seq.length; i++) {
      const e = seq[i]; if (e.imagem) continue;
      const m = e.texto.match(/^([^:]+):\s*(.*)$/); if (!m) continue;
      const k = sem(m[1]).trim(), v = m[2].trim();
      if (k === 'CURSO') dados.curso = v;
      else if (k.startsWith('VERSAO DA MATRIZ')) dados.versaoMatriz = v;
      else if (k.startsWith('ANO DE APLICACAO')) dados.anoMatriz = v;
      else if (k.startsWith('VERSAO DO ITINERARIO')) dados.itinerario = v;
      else if (k.startsWith('QUANTIDADE DE ITENS')) dados.quantidade = parseInt(v, 10) || null;
    }
  }

  return { questoes, gabarito, dados, temGabarito: idxGab >= 0 && gabarito.size > 0, temDados: idxDados >= 0,
    paginas: paginas.length, correcoes: { logos, rodapes, grudadas: grudadas.n } };
}
