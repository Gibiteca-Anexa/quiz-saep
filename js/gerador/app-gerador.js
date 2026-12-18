// Tela do gerador de bancos (gerador/index.html). Textos em textos/pt-BR.json, seção "gerador".
import * as pdfjs from '../../vendor/pdfjs/pdf.min.mjs';
import { carregarTextos, aplicarTextos, t } from '../textos.js';
import { extrairPaginas } from './extrair.js';
import { lerSisbia } from './sisbia.js';
import { lerMatriz, normalizar } from './capacidade.js';
import { montarBanco, nomeDoCurso } from './montar.js';
import { lerBanco } from '../banco.js';
import { matrizDaPlanilha, juntarPalavras, arquivoDePalavras } from './planilha.js';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CHAVE_MATRIZES = 'quiz-saep.gerador.matrizes';
const S = { arquivo: null, leitura: null, resultado: null, cursos: [] };

function toast(msg, ms = 4000) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms); }

function mostrar(passo) {
  for (const el of document.querySelectorAll('.passo')) el.hidden = el.dataset.passo !== passo;
  const n = { pdf: 1, lendo: 1, matriz: 2, resumo: 3 }[passo];
  $('janela-passo').textContent = t('gerador.passoDe', { n, total: 3 });
  const j = document.querySelector('.janela'); j.classList.remove('entrando'); void j.offsetWidth; j.classList.add('entrando');
}

// ---- Matrizes guardadas neste navegador (a matriz é do professor; o site não traz nenhuma) ----
function matrizesGuardadas() { try { return JSON.parse(localStorage.getItem(CHAVE_MATRIZES)) || {}; } catch { return {}; } }
function guardarMatriz(m) {
  const todas = matrizesGuardadas();
  todas[normalizar(nomeDoCurso(m.curso, S.cursos)).trim()] = m.original;
  try { localStorage.setItem(CHAVE_MATRIZES, JSON.stringify(todas)); } catch { /* sem espaço: segue só na memória */ }
  desenharRodape();
}
function matrizDoCurso(curso) {
  const todas = matrizesGuardadas();
  const chaves = Object.keys(todas);
  let d = curso ? todas[normalizar(curso).trim()] : null;
  if (!d && !curso && chaves.length === 1) d = todas[chaves[0]]; // PDF sem o curso escrito: usa a única matriz guardada
  try { return d ? lerMatriz(d) : null; } catch { return null; }
}
function desenharRodape() {
  const todas = matrizesGuardadas();
  const nomes = Object.values(todas).map(d => nomeDoCurso(d.curso, S.cursos)).filter(Boolean);
  $('matrizes-guardadas').textContent = nomes.length ? t('gerador.matriz.guardadas', { lista: nomes.join(', ') }) : t('gerador.matriz.nenhumaGuardada');
  $('b-esquecer-matrizes').hidden = !nomes.length;
}

// ---- Passo 1: PDF ----
async function abrirPdf(arquivo) {
  if (!arquivo) return;
  $('pdf-erro').textContent = '';
  if (!/\.pdf$/i.test(arquivo.name) && arquivo.type !== 'application/pdf') { $('pdf-erro').textContent = t('gerador.erros.naoEPdf'); return; }
  S.arquivo = arquivo.name;
  $('lendo-arquivo').textContent = arquivo.name;
  $('lendo-progresso').value = 0;
  mostrar('lendo');
  try {
    const dados = new Uint8Array(await arquivo.arrayBuffer());
    const paginas = await extrairPaginas(pdfjs, dados, (n, total) => { $('lendo-progresso').max = total; $('lendo-progresso').value = n; });
    S.leitura = lerSisbia(paginas);
  } catch (e) {
    console.error(e);
    mostrar('pdf'); $('pdf-erro').textContent = t('gerador.erros.pdfIlegivel'); return;
  }
  const L = S.leitura;
  if (!L.questoes.length) { mostrar('pdf'); $('pdf-erro').textContent = t('gerador.erros.naoESisbia'); return; }
  // Decidido 18/12: avisar logo quando o PDF vem sem gabarito (opção esquecida no SISBIA), em vez de omitir tudo.
  if (!L.temGabarito) { mostrar('pdf'); $('pdf-erro').textContent = t('gerador.erros.semGabarito', { n: L.questoes.length }); return; }
  seguirComMatriz();
}

function seguirComMatriz(matriz = null) {
  const curso = nomeDoCurso(S.leitura.dados.curso, S.cursos);
  const m = matriz || matrizDoCurso(curso);
  if (!m) {
    $('matriz-ajuda').textContent = curso ? t('gerador.matriz.ajuda', { curso }) : t('gerador.matriz.ajudaSemCurso');
    $('matriz-erro').textContent = '';
    mostrar('matriz');
    return;
  }
  const r = montarBanco(S.leitura, m, { arquivo: S.arquivo, cursosConhecidos: S.cursos });
  if (r.erro === 'matrizOutroCurso') {
    $('matriz-ajuda').textContent = t('gerador.matriz.ajuda', { curso });
    $('matriz-erro').textContent = t('gerador.erros.matrizOutroCurso', { matriz: r.resumo.cursoMatriz, curso });
    mostrar('matriz');
    return;
  }
  if (r.ok) {
    // O gerador nunca entrega um arquivo que o quiz recuse: confere com o mesmo código que o quiz usa.
    try { const lb = lerBanco(JSON.stringify(r.banco)); if (lb.problemas.length) console.warn(lb.problemas); }
    catch (e) { console.error(e); r.ok = false; r.erro = 'nenhumaQuestao'; }
  }
  r.semPalavras = !!(m.original && m.original.sem_palavras_do_gerador);
  S.resultado = r;
  desenharResumo();
  mostrar('resumo');
}

// ---- Passo 2: matriz ----
async function abrirMatriz(arquivo, seguir = true) {
  if (!arquivo) return;
  $('matriz-erro').textContent = '';
  let m;
  try { m = lerMatriz(/\.(xlsx?|ods)$/i.test(arquivo.name) ? await lerPlanilha(arquivo) : await arquivo.text()); }
  catch (e) { const msg = t(e.chave || 'gerador.erros.matrizFormato'); if (seguir) $('matriz-erro').textContent = msg; else toast(msg, 6000); return; }
  guardarMatriz(m);
  toast(t('gerador.matriz.guardada', { curso: nomeDoCurso(m.curso, S.cursos) || arquivo.name }));
  if (seguir && S.leitura) seguirComMatriz(m);
}

// Planilha da matriz SAEP (.xls do SISBIA, .xlsx ou .ods): lida com o SheetJS, carregado só quando precisa.
async function lerPlanilha(arquivo) {
  if (!window.XLSX) await new Promise((ok, erro) => {
    const sc = document.createElement('script');
    sc.src = new URL('../../vendor/xlsx/xlsx.core.min.js', import.meta.url).href; sc.onload = ok; sc.onerror = erro;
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
    const r = await fetch(new URL(`../../config/palavras-chave/${arquivoDePalavras(nomeDoCurso(d.curso, S.cursos))}.json`, import.meta.url), { cache: 'no-cache' });
    if (!r.ok) throw new Error('sem palavras');
    return juntarPalavras(d, await r.json());
  } catch {
    d.regra = { minimo: 2, vantagem: 2 };
    d.sem_palavras_do_gerador = true;
    return d;
  }
}

// ---- Passo 3: resumo (sem o texto das perguntas, decidido 17/12) ----
function desenharResumo() {
  const r = S.resultado, R = r.resumo;
  const omit = R.omitidas.length;
  $('resumo-titulo').textContent = r.ok ? t('gerador.resumo.titulo') : t('gerador.resumo.tituloNenhuma');
  const num = (n, chave, cls = '') => `<div class="num ${cls}"><b>${n}</b><span>${esc(t(chave))}</span></div>`;
  $('resumo-numeros').innerHTML = num(R.lidas, 'gerador.resumo.lidas') + num(R.entram, 'gerador.resumo.entram', 'ok') + num(omit, 'gerador.resumo.omitidas', omit ? 'omit' : '');

  const partes = [];
  if (R.curso) partes.push(`<p>${esc(t('gerador.resumo.curso', { curso: R.curso }))}</p>`);
  if (omit) {
    const porMotivo = {};
    for (const o of R.omitidas) (porMotivo[o.motivo] = porMotivo[o.motivo] || []).push(o.id);
    partes.push(`<p><b>${esc(t('gerador.resumo.omitidasTitulo'))}</b></p><ul class="problemas">` +
      Object.entries(porMotivo).map(([m, ids]) => `<li><b>${esc(t('gerador.motivos.' + m))}</b> (${ids.length}): ${esc(ids.join(', '))}</li>`).join('') + '</ul>');
  }
  const corr = [];
  if (R.sorteadas) corr.push(t('gerador.resumo.sorteadas', { n: R.sorteadas }));
  if (R.correcoes.grudadas) corr.push(t('gerador.resumo.grudadas', { n: R.correcoes.grudadas }));
  if (R.repetidas) corr.push(t('gerador.resumo.repetidas', { n: R.repetidas }));
  if (R.correcoes.logos || R.correcoes.rodapes) corr.push(t('gerador.resumo.logos'));
  if (corr.length) partes.push(`<p><b>${esc(t('gerador.resumo.correcoesTitulo'))}</b></p><ul class="problemas">${corr.map(c => `<li>${esc(c)}</li>`).join('')}</ul>`);
  const caps = Object.entries(R.porCapacidade).sort(([a], [b]) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  if (caps.length) partes.push(`<p>${esc(t('gerador.resumo.porCapacidade'))} ${caps.map(([c, n]) => `${esc(c)}: ${n}`).join(' · ')}</p>`);
  if (r.semPalavras) partes.push(`<p class="aviso">${esc(t('gerador.resumo.semPalavras'))}</p>`);
  if (R.quantidadeConfere === false) partes.push(`<p class="aviso">${esc(t('gerador.resumo.quantidadeNaoConfere', { esperada: R.quantidadeEsperada, achadas: R.lidas }))}</p>`);
  else if (R.quantidadeConfere) partes.push(`<p>${esc(t('gerador.resumo.quantidadeConfere', { n: R.quantidadeEsperada }))}</p>`);
  $('resumo-detalhes').innerHTML = partes.join('');

  const alerta = $('resumo-alerta');
  alerta.hidden = r.ok; alerta.textContent = r.ok ? '' : t('gerador.erros.nenhumaQuestao');
  $('b-baixar').hidden = !r.ok; $('b-jogar').hidden = !r.ok; $('resumo-selo').hidden = !r.ok; $('resumo-depois').hidden = !r.ok;
}

function baixar() {
  const r = S.resultado; if (!r || !r.ok) return;
  const blob = new Blob([JSON.stringify(r.banco, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = r.nomeArquivo;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(t('gerador.resumo.baixado', { arquivo: r.nomeArquivo }), 6000);
}

// Abre o banco direto no quiz (mesmo site): passa pelo sessionStorage desta aba e some quando o quiz lê.
function jogar() {
  const r = S.resultado; if (!r || !r.ok) return;
  try { sessionStorage.setItem('quiz-saep.bancoDoGerador', JSON.stringify(r.banco)); }
  catch { toast(t('gerador.erros.semEspaco'), 7000); return; }
  location.href = new URL('../../', import.meta.url).href;
}

function reiniciar() { S.leitura = null; S.resultado = null; S.arquivo = null; $('f-pdf').value = ''; $('pdf-erro').textContent = ''; mostrar('pdf'); }

function soltar(zona, aoSoltar) {
  zona.addEventListener('dragover', e => { e.preventDefault(); zona.classList.add('sobre'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('sobre'));
  zona.addEventListener('drop', e => { e.preventDefault(); zona.classList.remove('sobre'); aoSoltar(e.dataTransfer.files[0]); });
}

async function iniciar() {
  await carregarTextos('pt-BR', '../');
  aplicarTextos();
  document.title = t('gerador.tituloPagina');
  try {
    const escolas = await (await fetch('../config/escolas.json', { cache: 'no-cache' })).json();
    S.cursos = [...new Set((escolas.colegios || []).flatMap(c => c.cursos || []))];
  } catch { S.cursos = []; }
  $('f-pdf').addEventListener('change', e => abrirPdf(e.target.files[0]));
  $('f-matriz').addEventListener('change', e => { abrirMatriz(e.target.files[0]); e.target.value = ''; });
  $('f-matriz-extra').addEventListener('change', e => { abrirMatriz(e.target.files[0], false); e.target.value = ''; });
  soltar($('zona-pdf'), abrirPdf);
  soltar($('zona-matriz'), f => abrirMatriz(f));
  $('b-baixar').addEventListener('click', baixar);
  $('b-jogar').addEventListener('click', jogar);
  $('b-outro').addEventListener('click', reiniciar);
  $('b-matriz-voltar').addEventListener('click', reiniciar);
  $('b-esquecer-matrizes').addEventListener('click', () => { localStorage.removeItem(CHAVE_MATRIZES); desenharRodape(); toast(t('gerador.matriz.esquecidas')); });
  desenharRodape();
  mostrar('pdf');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
}
iniciar();
