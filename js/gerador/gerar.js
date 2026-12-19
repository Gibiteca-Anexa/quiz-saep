// Peças do gerador usadas pelo gerador (gerador/) e pelo passo 1 do quiz (I1, 18/12: o professor põe o PDF
// do SISBIA + a planilha da matriz e o banco é montado sozinho, sem arquivo JSON).
// Tudo roda só neste navegador. As matrizes ficam guardadas no localStorage (a matriz é do professor; o site não traz nenhuma).
import { extrairPaginas, LADO_MAX } from './extrair.js';
import { lerSisbia } from './sisbia.js';
import { lerMatriz, normalizar } from './capacidade.js';
import { montarBanco, nomeDoCurso } from './montar.js';
export { nomeDoCurso };
import { lerBanco } from '../banco.js';
import { matrizDaPlanilha, juntarPalavras, arquivoDePalavras } from './planilha.js';

export const CHAVE_MATRIZES = 'quiz-saep.gerador.matrizes';
const RAIZ = new URL('../../', import.meta.url);

// ---- Matrizes guardadas neste navegador ----
export function matrizesGuardadas() { try { return JSON.parse(localStorage.getItem(CHAVE_MATRIZES)) || {}; } catch { return {}; } }
export function guardarMatriz(m, cursos = []) {
  const todas = matrizesGuardadas();
  todas[normalizar(nomeDoCurso(m.curso, cursos)).trim()] = { ...m.original, aberta_em: new Date().toISOString() };
  try { localStorage.setItem(CHAVE_MATRIZES, JSON.stringify(todas)); } catch { /* sem espaço: segue só na memória */ }
}
export function matrizDoCurso(curso) {
  const todas = matrizesGuardadas();
  const chaves = Object.keys(todas);
  let d = curso ? todas[normalizar(curso).trim()] : null;
  if (!d && !curso && chaves.length === 1) d = todas[chaves[0]]; // PDF sem o curso escrito: usa a única matriz guardada
  try { return d ? lerMatriz(d) : null; } catch { return null; }
}
export function nomesDasMatrizes(cursos = []) {
  return Object.values(matrizesGuardadas()).map(d => nomeDoCurso(d.curso, cursos)).filter(Boolean);
}
export function esquecerMatrizes() { localStorage.removeItem(CHAVE_MATRIZES); }
// V4-4: qual matriz está em uso para um curso (ano da planilha, ano das palavras-chave, quando foi aberta).
export function infoMatriz(curso, cursos = []) {
  const todas = matrizesGuardadas();
  let d = curso ? todas[normalizar(curso).trim()] : null;
  if (!d && !curso && Object.keys(todas).length === 1) d = Object.values(todas)[0];
  if (!d) return null;
  const ano = d.matriz ? String(d.matriz) : '', anoPalavras = d.ano_palavras ? String(d.ano_palavras) : '';
  return { curso: nomeDoCurso(d.curso, cursos), ano, anoPalavras, abertaEm: d.aberta_em || null, semPalavras: !!d.sem_palavras_do_gerador,
    outroAno: !!(ano && anoPalavras && ano !== anoPalavras) };
}

// ---- V4-2: alertas resolvidos pelo professor, guardados neste navegador pelo código da questão ----
export const CHAVE_RESOLUCOES = 'quiz-saep.alertas.resolvidos';
export function resolucoesGuardadas() { try { return JSON.parse(localStorage.getItem(CHAVE_RESOLUCOES)) || {}; } catch { return {}; } }
export function guardarResolucao(codigo, res) {
  const todas = resolucoesGuardadas();
  if (res) todas[codigo] = res; else delete todas[codigo];
  try { localStorage.setItem(CHAVE_RESOLUCOES, JSON.stringify(todas)); } catch { /* sem espaço */ }
}

// V4-3: várias avaliações do mesmo curso viram uma leitura só (as repetidas ficam uma, em montarBanco).
// Curso diferente: lança erro com .chave.
export function juntarLeituras(lista) {
  if (lista.length === 1) return lista[0];
  const cursos = [...new Set(lista.map(l => normalizar(l.dados && l.dados.curso).trim()).filter(Boolean))];
  if (cursos.length > 1) throw Object.assign(new Error('cursos'), { chave: 'preparar.banco.pdfsOutroCurso' });
  const gabarito = new Map();
  for (const l of lista) for (const [k, v] of l.gabarito) if (!gabarito.has(k)) gabarito.set(k, v);
  const correcoes = {};
  for (const l of lista) for (const [k, v] of Object.entries(l.correcoes || {})) correcoes[k] = (correcoes[k] || 0) + (+v || 0);
  const comCurso = lista.find(l => l.dados && l.dados.curso) || lista[0];
  const qtd = lista.reduce((s, l) => s + ((l.dados && l.dados.quantidade) || 0), 0);
  return { ...lista[0], questoes: lista.flatMap(l => l.questoes), gabarito, correcoes, temGabarito: lista.every(l => l.temGabarito),
    dados: { ...comCurso.dados, quantidade: null, quantidadeSomada: qtd || null } };
}

// Cursos conhecidos (lista de fábrica), para escrever o nome do curso igual ao da turma.
export async function cursosConhecidos() {
  try {
    const escolas = await (await fetch(new URL('config/escolas.json', RAIZ), { cache: 'no-cache' })).json();
    let todos = [];
    try { todos = (await (await fetch(new URL('config/cursos.json', RAIZ), { cache: 'no-cache' })).json()).cursos || []; } catch { /* só os de Rio Verde */ }
    return [...new Set([...(escolas.colegios || []).flatMap(c => c.cursos || []), ...todos])];
  } catch { return []; }
}

// ---- Matriz: planilha .xls do SISBIA (.xlsx/.ods) ou .json ----
export async function lerArquivoDeMatriz(arquivo, cursos = []) {
  return lerMatriz(/\.(xlsx?|ods)$/i.test(arquivo.name) ? await lerPlanilha(arquivo, cursos) : await arquivo.text());
}
async function lerPlanilha(arquivo, cursos) {
  if (!window.XLSX) await new Promise((ok, erro) => {
    const sc = document.createElement('script');
    sc.src = new URL('vendor/xlsx/xlsx.core.min.js', RAIZ).href; sc.onload = ok; sc.onerror = erro;
    document.head.appendChild(sc);
  });
  const wb = window.XLSX.read(new Uint8Array(await arquivo.arrayBuffer()), { type: 'array' });
  const abas = {};
  for (const n of wb.SheetNames) abas[n] = window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });
  const d = matrizDaPlanilha(abas);
  if (!d) throw Object.assign(new Error('planilha'), { chave: 'gerador.erros.planilhaSemMatriz' });
  // Palavras-chave do gerador para o curso (escolhido 18/12). Sem elas, só as palavras tiradas da planilha,
  // com a regra mais rígida (omite mais, erra menos) e um aviso no resumo.
  try {
    const r = await fetch(new URL(`config/palavras-chave/${arquivoDePalavras(nomeDoCurso(d.curso, cursos))}.json`, RAIZ), { cache: 'no-cache' });
    if (!r.ok) throw new Error('sem palavras');
    return juntarPalavras(d, await r.json());
  } catch {
    d.regra = { minimo: 2, vantagem: 2 };
    d.sem_palavras_do_gerador = true;
    return d;
  }
}

// ---- PDF do SISBIA ----
let pdfjsCarregado = null;
async function pdfjs() {
  if (!pdfjsCarregado) {
    pdfjsCarregado = import('../../vendor/pdfjs/pdf.min.mjs').then(m => {
      m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', RAIZ).href;
      return m;
    });
  }
  return pdfjsCarregado;
}
function criarCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// Várias imagens no enunciado: uma embaixo da outra, numa imagem só (o banco guarda uma imagem por questão).
async function juntarImagens(lista) {
  const imgs = await Promise.all(lista.map(src => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; })));
  const vao = 16;
  const largura = Math.max(...imgs.map(i => i.naturalWidth));
  const altura = imgs.reduce((s, i) => s + i.naturalHeight, 0) + vao * (imgs.length - 1);
  const f = Math.min(1, LADO_MAX / Math.max(largura, altura));
  const c = criarCanvas(Math.round(largura * f), Math.round(altura * f));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  let y = 0;
  for (const i of imgs) {
    const w = i.naturalWidth * f, h = i.naturalHeight * f;
    ctx.drawImage(i, (c.width - w) / 2, y, w, h);
    y += h + vao * f;
  }
  return c.toDataURL('image/jpeg', 0.85);
}

// Devolve a leitura do PDF ou lança um erro com .chave (texto em gerador.erros).
export async function lerPdfSisbia(arquivo, aoAvancar) {
  if (!/\.pdf$/i.test(arquivo.name) && arquivo.type !== 'application/pdf') throw Object.assign(new Error('pdf'), { chave: 'gerador.erros.naoEPdf' });
  let leitura;
  try {
    const dados = new Uint8Array(await arquivo.arrayBuffer());
    const paginas = await extrairPaginas(await pdfjs(), dados, aoAvancar, { criarCanvas });
    leitura = lerSisbia(paginas);
    for (const q of leitura.questoes) {
      if (q.imagens && q.imagens.length > 1 && q.imagens.every(i => i.dados)) q.imagens = [{ dados: await juntarImagens(q.imagens.map(i => i.dados)) }];
    }
  } catch (e) {
    console.error(e);
    throw Object.assign(new Error('pdf'), { chave: 'gerador.erros.pdfIlegivel' });
  }
  if (!leitura.questoes.length) throw Object.assign(new Error('pdf'), { chave: 'gerador.erros.naoESisbia' });
  // Decidido 18/12: avisar logo quando o PDF vem sem gabarito (opção esquecida no SISBIA), em vez de omitir tudo.
  if (!leitura.temGabarito) throw Object.assign(new Error('pdf'), { chave: 'gerador.erros.semGabarito', vars: { n: leitura.questoes.length } });
  return leitura;
}

// ---- Montar o banco ----
// Sem matriz: { precisaMatriz: true, curso }. Matriz de outro curso: r.erro === 'matrizOutroCurso'.
export function gerarBanco(leitura, { arquivo, cursos = [], matriz = null, resolucoes = resolucoesGuardadas() } = {}) {
  const curso = nomeDoCurso(leitura.dados.curso, cursos);
  const m = matriz || matrizDoCurso(curso);
  if (!m) return { precisaMatriz: true, curso };
  const r = montarBanco(leitura, m, { arquivo, cursosConhecidos: cursos, resolucoes });
  r.matriz = m;
  r.curso = curso;
  if (r.ok) {
    // O gerador nunca entrega um banco que o quiz recuse: confere com o mesmo código que o quiz usa.
    try { const lb = lerBanco(JSON.stringify(r.banco)); if (lb.problemas.length) console.warn(lb.problemas); }
    catch (e) { console.error(e); r.ok = false; r.erro = 'nenhumaQuestao'; }
  }
  r.semPalavras = !!(m.original && m.original.sem_palavras_do_gerador);
  return r;
}
