// Tela do gerador de bancos (gerador/index.html). Textos em textos/pt-BR.json, seção "gerador".
import { carregarTextos, aplicarTextos, t } from '../textos.js';
import { nomeDoCurso } from './montar.js';
import { guardarMatriz as guardar, nomesDasMatrizes, esquecerMatrizes, cursosConhecidos, lerArquivoDeMatriz, lerPdfSisbia, gerarBanco } from './gerar.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { arquivo: null, leitura: null, resultado: null, cursos: [] };

function toast(msg, ms = 4000) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms); }

function mostrar(passo) {
  for (const el of document.querySelectorAll('.passo')) el.hidden = el.dataset.passo !== passo;
  const n = { pdf: 1, lendo: 1, matriz: 2, resumo: 3 }[passo];
  $('janela-passo').textContent = t('gerador.passoDe', { n, total: 3 });
  const j = document.querySelector('.janela'); j.classList.remove('entrando'); void j.offsetWidth; j.classList.add('entrando');
}

// ---- Matrizes guardadas neste navegador (js/gerador/gerar.js) ----
function guardarMatriz(m) { guardar(m, S.cursos); desenharRodape(); }
function desenharRodape() {
  const nomes = nomesDasMatrizes(S.cursos);
  $('matrizes-guardadas').textContent = nomes.length ? t('gerador.matriz.guardadas', { lista: nomes.join(', ') }) : t('gerador.matriz.nenhumaGuardada');
  $('b-esquecer-matrizes').hidden = !nomes.length;
}

// ---- Passo 1: PDF ----
async function abrirPdf(arquivo) {
  if (!arquivo) return;
  $('pdf-erro').textContent = '';
  S.arquivo = arquivo.name;
  $('lendo-arquivo').textContent = arquivo.name;
  $('lendo-progresso').value = 0;
  mostrar('lendo');
  try {
    S.leitura = await lerPdfSisbia(arquivo, (n, total) => { $('lendo-progresso').max = total; $('lendo-progresso').value = n; });
  } catch (e) {
    S.leitura = null; mostrar('pdf'); $('pdf-erro').textContent = t(e.chave || 'gerador.erros.pdfIlegivel', e.vars); return;
  }
  seguirComMatriz();
}

function seguirComMatriz(matriz = null) {
  const r = gerarBanco(S.leitura, { arquivo: S.arquivo, cursos: S.cursos, matriz });
  if (r.precisaMatriz) {
    $('matriz-ajuda').textContent = r.curso ? t('gerador.matriz.ajuda', { curso: r.curso }) : t('gerador.matriz.ajudaSemCurso');
    $('matriz-erro').textContent = '';
    mostrar('matriz');
    return;
  }
  if (r.erro === 'matrizOutroCurso') {
    $('matriz-ajuda').textContent = t('gerador.matriz.ajuda', { curso: r.curso });
    $('matriz-erro').textContent = t('gerador.erros.matrizOutroCurso', { matriz: r.resumo.cursoMatriz, curso: r.curso });
    mostrar('matriz');
    return;
  }
  S.resultado = r;
  desenharResumo();
  mostrar('resumo');
}

// ---- Passo 2: matriz ----
async function abrirMatriz(arquivo, seguir = true) {
  if (!arquivo) return;
  $('matriz-erro').textContent = '';
  let m;
  try { m = await lerArquivoDeMatriz(arquivo, S.cursos); }
  catch (e) { const msg = t(e.chave || 'gerador.erros.matrizFormato'); if (seguir) $('matriz-erro').textContent = msg; else toast(msg, 6000); return; }
  guardarMatriz(m);
  toast(t('gerador.matriz.guardada', { curso: nomeDoCurso(m.curso, S.cursos) || arquivo.name }));
  if (seguir && S.leitura) seguirComMatriz(m);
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
  if (R.comImagem) corr.push(t('gerador.resumo.comImagem', { n: R.comImagem }));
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
  $('b-baixar').hidden = !r.ok; $('resumo-selo').hidden = !r.ok; $('resumo-depois').hidden = !r.ok;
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

function reiniciar() { S.leitura = null; S.resultado = null; S.arquivo = null; $('f-pdf').value = ''; $('pdf-erro').textContent = ''; mostrar('pdf'); }

function soltar(zona, aoSoltar) {
  zona.addEventListener('dragover', e => { e.preventDefault(); zona.classList.add('sobre'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('sobre'));
  zona.addEventListener('drop', e => { e.preventDefault(); zona.classList.remove('sobre'); aoSoltar(e.dataTransfer.files[0]); });
}

async function iniciar() {
  // Mesmo tema escolhido no quiz (o navegador guarda a escolha)
  try { const tema = localStorage.getItem('quizSaep.tema'); if (['padrao', 'quiz-saep', 'escolar'].includes(tema)) document.documentElement.dataset.tema = tema; } catch (e) { /* sem armazenamento: fica o #padrão */ }
  await carregarTextos('pt-BR', '../');
  aplicarTextos();
  document.title = t('gerador.tituloPagina');
  S.cursos = await cursosConhecidos();
  $('f-pdf').addEventListener('change', e => abrirPdf(e.target.files[0]));
  $('f-matriz').addEventListener('change', e => { abrirMatriz(e.target.files[0]); e.target.value = ''; });
  $('f-matriz-extra').addEventListener('change', e => { abrirMatriz(e.target.files[0], false); e.target.value = ''; });
  soltar($('zona-pdf'), abrirPdf);
  soltar($('zona-matriz'), f => abrirMatriz(f));
  $('b-baixar').addEventListener('click', baixar);
  $('b-outro').addEventListener('click', reiniciar);
  $('b-matriz-voltar').addEventListener('click', reiniciar);
  $('b-esquecer-matrizes').addEventListener('click', () => { esquecerMatrizes(); desenharRodape(); toast(t('gerador.matriz.esquecidas')); });
  desenharRodape();
  mostrar('pdf');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
}
iniciar();
