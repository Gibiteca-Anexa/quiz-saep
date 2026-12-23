// Tela do computador do professor (projeção + controles).
// V1 (17/12): estado Apresentação, barra de prazo e prorrogação, escaneamento sem tempo,
// botões sincronizados com o celular, nomes por padrão e pódio no fim.
// V2 (18/12): preparação em 6 passos (banco, turma, já jogou?, resumo da turma, configuração, placas),
// pop-up do celular, engrenagem na partida com a mesma configuração, pausar, +2 min, barra em pavio,
// celular com nomes e cores durante o escaneamento.
// V3 (18/12): nome cortado, colégio/curso/série na turma, entrega em pop-up com switch, configuração com
// slider e relógio, celular com "carregando", moldura e switch do histórico de escolhas, insígnias,
// rodada "O dobro ou nada", pontos de som (marcadores provisórios), fontes sorteadas e tema #Escolar.
// V5 (22/12, consultoria 2): tema #padrão, bonecos das placas, passo 1 em "baixe, solte", turma em dois momentos,
// configuração em três seções, Voltar na partida, resultado em verde, pódio com bonecos e lista em vista separada.
import { carregarTextos, t, aplicarTextos } from './textos.js';
import { lerBanco, embaralhar } from './banco.js';
import { somarHistorico, pontosDaQuestao, NIVEIS } from './pontuacao.js';
import { Partida } from './partida.js';
import * as Turma from './turma.js';
import { calcularRelatorios, csvPorAluno } from './relatorios.js';
import { resumirTurma } from './resumo.js';
import { Pavio } from './pavio.js';
import { abrirConexao, novoCodigo } from './conexao.js';
import qrcode from '../vendor/qrcode.mjs';
import * as Som from './som.js';
import { carregarFontes, sortearFontes } from './fontes.js';
import { calcularInsignias, insigniasDe, novasInsignias, TEMPORARIAS } from './insignias.js';
import { escolhasHistoricas, temEscolhas, fracao } from './escolhas.js';
import * as Gerador from './gerador/gerar.js';
import { abrirCriar, ligarCriar } from './criar.js';
import { Webcam, listarCameras } from './webcam.js';
import { icone } from './icones.js';
import { carregarPersonagens, ajustarRetratos, boneco, retrato, plateia, sortearPulo, bordaoDe, numeroDe, impressosDiferentes, efeitoDe, avisoDe, baixarImagens, baixarSprites } from './bonecos.js';
import { ritmoDaTurma, heroisDaQuestao, situacaoNoPlacar } from './situacoes.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduzirMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
// Ordem dos passos proposta em 17/12 (usuário pediu "uma tela por vez" com cuidado na ordem).
const PASSOS = ['banco', 'turma', 'historico', 'resumo', 'config', 'placas'];
const MAIS_MS = 120000; // botão +2 min

const S = {
  cfg: {}, banco: null, historico: [], niveisFora: new Set(), turmas: Turma.carregarTurmas(),
  partida: null, nomes: new Map(), turmaNome: '', conexao: null, pares: 0,
  placar: true, proj: { acertou: false, pct: true, ganhos: false },
  nomesProj: true, modoTeste: false, timer: null, rankingAntes: null, historicoGravado: false, pavio: null,
  // Preparação guiada
  passo: 1, alcancado: 1, historicoPulado: false, momento: 1,
  turmaModo: 'nova',          // 'salva' | 'nova' | 'semLista'
  editando: null,             // { nomeOriginal } quando "editar turma selecionada"
  // V3
  turmasFora: new Set(), // V4-9: turmas dos relatórios que ficam fora das barras, do resumo e das insígnias
  escolas: { series: [], colegios: [] }, histAlt: false, fontes: new Map(), insig: new Map(), novas: [], tema: 'padrao',
};
const RODADAS_SORTEADAS = ['consenso', 'meta', 'mare', 'tudo', 'duplas'];
const camposDaPartida = () => ['n-questoes', 'filtro-niveis', 'k-embaralhar', 'k-dobro', ...RODADAS_SORTEADAS.map(x => 'k-r-' + x)].map($);
const TEMAS = ['padrao', 'quiz-saep', 'escolar'];

// ---------- utilidades ----------
// Uma transição só para o app inteiro (consultoria 2): avançar entra pela direita, voltar entra pela esquerda.
function entrar(el, voltando = false) {
  el.classList.remove('entrando', 'voltando'); void el.offsetWidth; el.classList.add('entrando'); el.classList.toggle('voltando', voltando);
}
function mostrarTela(nome, voltando = false) {
  const mudou = document.body.dataset.tela !== nome;
  document.body.dataset.tela = nome;
  for (const s of document.querySelectorAll('.tela')) s.hidden = s.id !== 'tela-' + nome;
  if (mudou && ['inicio', 'placar', 'fim'].includes(nome)) entrar($('tela-' + nome), voltando);
}
function toast(msg, ms = 4000) {
  const el = $('toast'); el.textContent = msg; el.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), ms);
}
function baixar(nome, dados, tipo) {
  const url = URL.createObjectURL(new Blob([dados], { type: tipo }));
  const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
// Nome de arquivo sem acentos; se passar do limite, corta na última palavra inteira ("resumido").
function nomeArquivoSeguro(s, max = 40) {
  const x = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
  if (x.length <= max) return x;
  const corte = x.slice(0, max + 1), i = corte.lastIndexOf('-');
  return (i > 0 ? corte.slice(0, i) : x.slice(0, max)).replace(/-+$/, '');
}
// Botão principal: o texto muda, o atalho escrito ao lado fica.
function rotular(id, txt) { $(id).querySelector('.rot').textContent = txt; }
const SETA_VOLTAR = '<svg class="ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6"/></svg>';
// Botão que pede um segundo clique para confirmar (sem janelas de alerta).
function confirmarDuplo(btn, acao) {
  btn.addEventListener('click', () => {
    if (btn.dataset.armado) { delete btn.dataset.armado; btn.textContent = t(btn.dataset.t); acao(); return; }
    btn.dataset.armado = '1'; btn.textContent = t('geral.cliqueDeNovo');
    setTimeout(() => { if (btn.dataset.armado) { delete btn.dataset.armado; btn.textContent = t(btn.dataset.t); } }, 4000);
  });
}
function turmaAtual() { return S.turmaModo === 'semLista' ? null : (S.turmas.turmas.find(x => x.nome === S.turmas.atual) || null); }
function nSemLista() { return Math.max(1, Math.min(S.cfg.tamanho_kit, +$('n-placas').value || 0)); }
// Sugestão 2 (16/12): com lista, mostra o nome do estudante por padrão; sem lista, o número da placa.
function rotuloPlaca(placa) {
  const nome = S.nomes.get(placa);
  return S.nomesProj && nome ? nome : t('geral.placaN', { n: numeroDe(placa) });
}
// Nome do estudante, para usar dentro de innerHTML. A fonte sorteada (V3) entra só onde o nome é grande
// (pódio e insígnias novas): em listas e chips os nomes ficavam ilegíveis (consultoria, item 18).
function nomeHTML(placa, sorteada = false) {
  const f = sorteada ? S.fontes.get(placa) : null;
  return `<span class="nome-est"${f ? ` style="font-family:'${esc(f)}',var(--fonte-texto)"` : ''}>${esc(rotuloPlaca(placa))}</span>`;
}
// Insígnias de um estudante, em ícones pequenos (arte provisória até a V4).
function insigHTML(placa, info = S.insig.get(placa)) {
  const l = insigniasDe(info); if (!l.length) return '';
  return `<span class="insignias">${l.map(x => {
    const nome = t('insignias.' + x.tipo + '.nome');
    return `<span class="insig i-${x.tipo}${TEMPORARIAS.has(x.tipo) ? ' temporaria' : ''}" title="${esc(nome)}" aria-label="${esc(nome)}">${icone(x.tipo)}${x.tipo === 'fogo5' ? '<small>5</small>' : x.tipo === 'fogo10' ? '<small>10</small>' : ''}${x.n > 1 ? `<small>×${x.n}</small>` : ''}</span>`;
  }).join('')}</span>`;
}
function aplicarTema(tema) {
  S.tema = TEMAS.includes(tema) ? tema : 'padrao';
  document.documentElement.dataset.tema = S.tema;
  try { localStorage.setItem('quizSaep.tema', S.tema); } catch (e) { /* sem armazenamento */ }
}
// Nível de 1 a 5 pelos pontos (200 = 1 ... 1000 = 5; "sem nível" = 500 fica no meio).
function nivelVisual(P) { return Math.max(1, Math.min(5, Math.round(P / 200))); }
// Texto com singular/plural: usa a chave "...1" quando n = 1 e ela existe.
const tn = (chave, n, vars = {}) => { const um = t(chave + '1', { n, ...vars }); return n === 1 && um !== chave + '1' ? um : t(chave, { n, ...vars }); };
const pct = x => x == null ? '—' : Math.round(100 * x) + '%';
const num = x => x == null ? '—' : Math.round(x).toLocaleString('pt-BR');

// ---------- contadores animados ----------
function animarContadores(raiz) {
  for (const el of raiz.querySelectorAll('[data-ate]')) {
    const de = +el.dataset.de || 0, ate = +el.dataset.ate, sinal = el.dataset.sinal === '1', atraso = +el.dataset.atraso || 0;
    const fmt = v => (sinal && v > 0 ? '+' : '') + Math.round(v).toLocaleString('pt-BR');
    if (reduzirMovimento.matches || de === ate) { el.textContent = fmt(ate); continue; }
    el.textContent = fmt(de);
    const dur = S.cfg.duracao_contador_pontos_ms || 1600;
    setTimeout(() => {
      const t0 = performance.now();
      const passo = agora => {
        const k = Math.min(1, (agora - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        el.textContent = fmt(de + (ate - de) * e);
        if (k < 1 && el.isConnected) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    }, atraso);
  }
}

// =====================================================================
// PREPARAÇÃO GUIADA: fundo grande + uma janela por passo
// =====================================================================
function irPasso(n) {
  const voltando = n < S.passo;
  S.passo = n; S.alcancado = Math.max(S.alcancado, n);
  desenharPreparar();
  if (n > PASSOS.indexOf('turma') + 1) baixarImagens(Turma.placasDaPartida(turmaAtual(), nSemLista())); // já se sabe quem joga: os bonecos chegam antes da partida
  // Item 5 (20/12): o passo 6 é a própria lista de entrega em tela cheia, sem janela intermediária.
  if (PASSOS[n - 1] === 'placas') abrirEntrega();
  const j = $('janela'); entrar(j, voltando); scrollTo(0, 0);
  const foco = j.querySelector(`.passo[data-passo="${n}"] .btn.pri:not([hidden])`);
  if (foco) foco.focus({ preventScroll: true });
}
const nPartidas = () => new Set(S.historico.map(p => p.id)).size;

function resumoPasso(n) {
  const b = S.banco, tu = turmaAtual();
  switch (PASSOS[n - 1]) {
    case 'banco': return b ? t('preparar.resumos.banco', { titulo: b.titulo }) : null;
    case 'turma': return S.alcancado > 2 ? (tu ? t('preparar.resumos.turma', { nome: tu.nome }) : t('preparar.resumos.semLista', { n: nSemLista() })) : null;
    case 'historico': { const np = nPartidas(); return np ? t('preparar.resumos.historico', { n: np }) : (S.historicoPulado ? t('preparar.resumos.historicoPulado') : null); }
    case 'resumo': return S.alcancado > 4 ? (nPartidas() ? t('preparar.resumos.resumo') : t('preparar.resumos.resumoVazio')) : null;
    case 'config': return S.alcancado > 5 ? t('preparar.resumos.config', { n: $('n-questoes').value }) : null;
    case 'placas': return null;
  }
  return null;
}

function desenharPassos() {
  $('passos').innerHTML = PASSOS.map((k, i) => {
    const n = i + 1, atual = n === S.passo, pronto = n < S.alcancado || (n === S.alcancado && n !== S.passo && resumoPasso(n));
    // Consultoria 2: passo feito mostra só o nome e o ✓; o detalhe (banco, turma…) aparece ao passar o mouse.
    const resumo = n !== S.passo ? resumoPasso(n) : null, nome = t('preparar.passos.' + k);
    return `<button class="passo-pilula${atual ? ' atual' : ''}${pronto ? ' pronto' : ''}" data-ir="${n}" ${n > S.alcancado ? 'disabled' : ''} ${atual ? 'aria-current="step"' : ''}${resumo ? ` title="${esc(resumo)}" aria-label="${esc(resumo)}"` : ''}>
      <span class="passo-n" aria-hidden="true">${pronto && !atual ? '✓' : n}</span><span>${esc(nome)}</span></button>`;
  }).join('<span class="passo-liga" aria-hidden="true"></span>');
}

function desenharPreparar() {
  for (const el of document.querySelectorAll('#janela .passo')) el.hidden = +el.dataset.passo !== S.passo;
  $('janela').classList.toggle('larga', PASSOS[S.passo - 1] === 'resumo');
  $('janela').classList.toggle('media', PASSOS[S.passo - 1] === 'banco');
  $('janela').classList.toggle('destaque', PASSOS[S.passo - 1] === 'historico');
  $('janela-passo').textContent = t('preparar.passo', { n: S.passo, total: PASSOS.length });
  desenharPassos();
  const f = { banco: desenharPassoBanco, turma: desenharPassoTurma, historico: desenharPassoHistorico, resumo: desenharResumo, config: desenharPassoConfig, placas: desenharPassoPlacas }[PASSOS[S.passo - 1]];
  f && f();
  enviarEstado();
}

// ---- Passo 1: banco (I1, 18/12): PDF da avaliação do SISBIA + planilha da matriz → banco montado aqui, sem JSON ----
// V4-3 (19/12): vários PDFs do mesmo curso somam num banco só (repetidas ficam uma).
// V4-5 (19/12): o PDF de um banco próprio ("Utilize as suas próprias perguntas") também entra, sozinho ou junto.
// V4-2 (19/12): as questões com alerta podem ser resolvidas aqui e entram no banco.
// V4-4 (19/12): mostra a matriz em uso (curso e ano) e avisa quando o ano é diferente do usado nas palavras-chave.
// V5 (pedido de 20/12): o passo 1 avança sozinho quando os arquivos bastam e não há nada para resolver nem avisar.
// Para somar outro PDF, o professor volta ao passo 1; aí ele não avança sozinho.
const G = { sisbia: [], proprios: [], matrizNova: null, cursos: null, lendo: null, r: null, pendentes: [] };
function desenharPassoBanco() {
  const b = S.banco;
  const arquivos = [
    ...G.sisbia.map((x, i) => ({ tipo: 'sisbia', i, nome: x.arquivo, txt: t('preparar.banco.pdfLido', { arquivo: x.arquivo, n: x.leitura.questoes.length }) })),
    ...G.proprios.map((x, i) => ({ tipo: 'proprio', i, nome: x.arquivo, txt: tn('preparar.banco.proprioLido', (x.json.questoes || []).filter(q => !q.rascunho).length, { arquivo: x.arquivo }) })),
  ];
  $('lista-arquivos').innerHTML = arquivos.map(a => `<li><span>${esc(a.txt)}</span><button type="button" class="link perigo" data-tirar="${a.tipo}:${a.i}" aria-label="${esc(t('preparar.banco.tirar', { arquivo: a.nome }))}">✕</button></li>`).join('');
  $('lista-arquivos').hidden = !arquivos.length;
  $('pdf-estado').textContent = G.lendo ? t('preparar.banco.pdfLendo', { arquivo: G.lendo }) : arquivos.length ? t('preparar.banco.pdfMais') : t('preparar.banco.pdfArrastar');
  $('zona-arquivos').classList.toggle('pronta', arquivos.length > 0 && !G.lendo);
  // Matriz em uso (V4-4)
  const curso = G.r ? G.r.curso : (G.sisbia[0] ? Gerador.nomeDoCurso(G.sisbia[0].leitura.dados.curso, G.cursos || []) : '');
  const info = G.sisbia.length ? Gerador.infoMatriz(curso, G.cursos || []) : null;
  const nomes = Gerador.nomesDasMatrizes(G.cursos || []);
  $('matriz-estado').textContent = info ? t('preparar.banco.matrizEmUso', { curso: info.curso, ano: info.ano || '—' })
    : nomes.length ? t('preparar.banco.matrizGuardada', { lista: nomes.join(', ') }) : t('preparar.banco.matrizArrastar');
  $('matriz-linha').classList.toggle('pronta', !!info || (!G.sisbia.length && nomes.length > 0));
  $('matriz-info').innerHTML = info && info.outroAno ? `<p class="aviso">${esc(t('preparar.banco.matrizOutroAno', { ano: info.ano, anoPalavras: info.anoPalavras }))}</p>` : '';
  // Banco montado
  $('info-banco').innerHTML = b ? `<p><b>${esc(b.titulo)}</b> · ${esc(t('preparar.banco.resumo', { n: b.questoes.length }))}</p>` +
    (G.r && G.r.resumo.repetidas ? `<p class="suave">${esc(t('preparar.banco.repetidas', { n: G.r.resumo.repetidas }))}</p>` : '') +
    (G.r && G.r.resumo.resolvidas ? `<p class="suave">${esc(tn('preparar.banco.resolvidas', G.r.resumo.resolvidas))}</p>` : '') +
    (b.omitidas && b.omitidas.length ? `<p>${esc(t('preparar.banco.omitidas', { n: b.omitidas.length }))}</p>` : '') +
    (b.uso_pessoal ? `<p class="suave">${esc(t('preparar.banco.usoPessoal'))}</p>` : '') +
    (S.bancoSemPalavras ? `<p class="aviso">${esc(t('gerador.resumo.semPalavras'))}</p>` : '') +
    (b.problemas.length ? `<p class="aviso">${esc(t('preparar.banco.problemas', { n: b.problemas.length }))}</p><ul class="problemas">${b.problemas.slice(0, 5).map(p => `<li>${esc(t(p.chave, p.vars))}</li>`).join('')}</ul>` : '') : '';
  const np = G.pendentes.length;
  $('alertas-linha').hidden = !np || !b;
  $('alertas-texto').textContent = np ? tn('alertas.linha', np) : '';
  $('b-exemplo').hidden = !!b || arquivos.length > 0;
  $('b-banco-seguir').hidden = !b;
}
async function cursosDoGerador() { if (!G.cursos) G.cursos = await Gerador.cursosConhecidos(); return G.cursos; }
function erroBanco(chave, vars) { $('banco-erro').textContent = chave ? t(chave, vars) : ''; }
// Recebe arquivos soltos ou escolhidos em qualquer das duas zonas: PDF (SISBIA ou banco próprio) ou planilha da matriz.
async function abrirArquivosPasso1(lista) {
  const arquivos = [...(lista || [])].filter(Boolean);
  if (!arquivos.length || G.lendo) return;
  erroBanco(); $('matriz-linha').classList.remove('falta');
  await cursosDoGerador();
  const pdfs = arquivos.filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  for (const f of arquivos.filter(f => !pdfs.includes(f))) await abrirMatrizDoCurso(f, false);
  const pr = $('banco-progresso');
  for (const f of pdfs) {
    G.lendo = f.name; pr.value = 0; pr.hidden = false; desenharPassoBanco();
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { lerAnexos, NOME_ANEXO } = await import('./pdf.js');
      const { NOME_ANEXO_BANCO, lerPdfBanco } = await import('./pdf-banco.js');
      let nomes = []; try { nomes = (await lerAnexos(bytes)).map(a => a.nome); } catch (e) { /* PDF sem anexos */ }
      if (nomes.includes(NOME_ANEXO_BANCO)) {
        const json = await lerPdfBanco(bytes);
        G.proprios = G.proprios.filter(x => x.arquivo !== f.name).concat([{ arquivo: f.name, json }]);
      } else if (nomes.includes(NOME_ANEXO)) {
        erroBanco('preparar.banco.ehRelatorio', { arquivo: f.name });
      } else {
        const leitura = await Gerador.lerPdfSisbia(f, (n, total) => { pr.max = total; pr.value = n; });
        G.sisbia = G.sisbia.filter(x => x.arquivo !== f.name).concat([{ arquivo: f.name, leitura }]);
      }
    } catch (e) { console.error(e); erroBanco(e.chave || 'gerador.erros.pdfIlegivel', { arquivo: f.name, ...(e.vars || {}) }); }
  }
  G.lendo = null; pr.hidden = true;
  montarBancoDoPasso1();
  if (podeAvancarSozinho()) { toast(t('preparar.banco.avancou', { n: S.banco.questoes.length }), 6000); irPasso(2); }
}
// Só avança na primeira vez, sem erro, sem alerta para resolver e sem aviso que o professor precise ler.
function podeAvancarSozinho() {
  const info = G.sisbia.length && G.r ? Gerador.infoMatriz(G.r.curso, G.cursos || []) : null;
  return S.passo === 1 && S.alcancado === 1 && !!S.banco && !S.banco.problemas.length && !G.pendentes.length
    && !S.bancoSemPalavras && !(info && info.outroAno) && !$('banco-erro').textContent;
}
// Compatível com a página inicial (arrastar um PDF do SISBIA lá).
function abrirPdfDoSisbia(arquivo) { return abrirArquivosPasso1([arquivo]); }
async function abrirMatrizDoCurso(arquivo, montar = true) {
  if (!arquivo) return;
  let m;
  try { m = await Gerador.lerArquivoDeMatriz(arquivo, await cursosDoGerador()); }
  catch (e) { erroBanco(e.chave || 'gerador.erros.matrizFormato'); return; }
  Gerador.guardarMatriz(m, G.cursos);
  G.matrizNova = m;
  $('matriz-linha').classList.remove('falta');
  if (montar) {
    if (G.sisbia.length) montarBancoDoPasso1();
    else { desenharPassoBanco(); if (!G.proprios.length) erroBanco('preparar.banco.faltaPdf'); }
  }
}
function tirarArquivo(chave) {
  const [tipo, i] = chave.split(':');
  if (tipo === 'sisbia') G.sisbia.splice(+i, 1); else G.proprios.splice(+i, 1);
  erroBanco(); montarBancoDoPasso1();
}
// Monta o banco com tudo o que foi aberto no passo 1.
function montarBancoDoPasso1() {
  G.r = null; G.pendentes = []; S.bancoSemPalavras = false;
  let base = null;
  if (G.sisbia.length) {
    let leitura;
    try { leitura = Gerador.juntarLeituras(G.sisbia.map(x => x.leitura)); }
    catch (e) { erroBanco(e.chave); S.banco = null; return desenharPreparar(); }
    const arquivo = G.sisbia.map(x => x.arquivo.replace(/\.pdf$/i, '')).join(' + ') + '.pdf';
    let r = Gerador.gerarBanco(leitura, { arquivo, cursos: G.cursos });
    // PDF sem o curso escrito e várias matrizes guardadas: usa a matriz que acabou de ser aberta.
    if (r.precisaMatriz && !r.curso && G.matrizNova) r = Gerador.gerarBanco(leitura, { arquivo, cursos: G.cursos, matriz: G.matrizNova });
    if (r.precisaMatriz) {
      $('matriz-linha').classList.add('falta');
      erroBanco(r.curso ? 'preparar.banco.faltaMatriz' : 'preparar.banco.faltaMatrizSemCurso', { curso: r.curso });
      S.banco = null; return desenharPreparar();
    }
    if (r.erro === 'matrizOutroCurso') { $('matriz-linha').classList.add('falta'); erroBanco('gerador.erros.matrizOutroCurso', { matriz: r.resumo.cursoMatriz, curso: r.curso }); S.banco = null; return desenharPreparar(); }
    G.r = r; G.pendentes = r.resumo.pendentes || [];
    S.bancoSemPalavras = r.semPalavras;
    if (r.ok) base = r.banco;
    else if (!G.proprios.length && !G.pendentes.length) { erroBanco('gerador.erros.nenhumaQuestao'); S.banco = null; return desenharPreparar(); }
    else base = { ...JSON.parse(JSON.stringify(r.banco || {})), formato: 'quiz-saep-banco', versao_formato: 1,
      banco: { titulo: '', curso: r.curso, uso_pessoal: true }, capacidades: Object.fromEntries(Object.entries(r.matriz.capacidades).map(([k, c]) => [k, c.texto])), questoes: [], omitidas: r.resumo.omitidas };
  }
  // Bancos próprios: as perguntas se somam (V4-5). Código repetido fica uma vez.
  const juntado = juntarProprios(base, G.proprios);
  if (!juntado) { S.banco = null; return desenharPreparar(); }
  abrirBancoDeTexto(JSON.stringify(juntado), false);
}
function juntarProprios(base, proprios) {
  if (!base && !proprios.length) return null;
  const b = base ? JSON.parse(JSON.stringify(base)) : JSON.parse(JSON.stringify(proprios[0].json));
  const resto = base ? proprios : proprios.slice(1);
  const ids = new Set((b.questoes || []).map(q => q.id));
  const titulos = [b.banco.titulo].filter(Boolean);
  for (const p of resto) {
    const j = p.json;
    titulos.push(j.banco && j.banco.titulo || p.arquivo);
    b.capacidades = { ...(j.capacidades || {}), ...(b.capacidades || {}) };
    for (const q of j.questoes || []) if (!q.rascunho && !ids.has(q.id)) { ids.add(q.id); b.questoes.push(q); }
  }
  b.banco.titulo = titulos.join(' + ') || t('preparar.banco.semTitulo');
  if (!b.banco.curso) b.banco.curso = (proprios.find(p => p.json.banco && p.json.banco.curso) || { json: { banco: {} } }).json.banco.curso || '';
  if (!b.questoes.length) return b; // lerBanco avisa
  return b;
}
async function abrirBancoDeTexto(texto, seguir = true) {
  try { S.banco = lerBanco(texto); }
  catch (e) { S.banco = null; if (seguir || G.sisbia.length || G.proprios.length) toast(e.chave ? t(e.chave, e.vars) : t('erros.bancoNaoEJson'), 7000); }
  ajustarNumeroQuestoes();
  desenharPreparar();
  if (seguir && S.banco && !S.banco.problemas.length) irPasso(2);
}

// ---- V4-2: tela para resolver alertas. Uma questão por vez: o professor escolhe a capacidade, marca a certa,
// completa alternativas ou inclui a fórmula. A resolução fica guardada neste navegador pelo código da questão:
// abrindo o mesmo PDF de novo, a questão já entra.
const A = { i: 0 };
function abrirAlertas() { A.i = 0; desenharAlerta(); $('pop-alertas').showModal(); }
function desenharAlerta() {
  const lista = G.pendentes, el = $('alerta-corpo');
  if (!lista.length) { $('pop-alertas').close(); return; }
  A.i = Math.max(0, Math.min(lista.length - 1, A.i));
  const p = lista[A.i], m = G.r && G.r.matriz;
  $('alerta-num').textContent = t('alertas.num', { n: A.i + 1, total: lista.length, codigo: p.id });
  $('alerta-motivo').textContent = t('alertas.motivo.' + p.motivo);
  const editar = p.motivo === 'alternativas' || p.motivo === 'formula';
  const letras = [...new Set([...Object.keys(p.alternativas || {}), ...(p.motivo === 'alternativas' ? ['A', 'B', 'C', 'D'] : [])])].sort();
  const caps = m ? Object.entries(m.capacidades) : [];
  const sug = p.sugestoes || [];
  let h = '';
  if (editar) {
    h += `<label class="campo"><span>${esc(t('criar.editor.contexto'))}</span><textarea id="al-contexto" rows="3">${esc(p.contexto || '')}</textarea></label>`;
    h += `<label class="campo"><span>${esc(t('criar.editor.comando'))}</span><textarea id="al-comando" rows="2">${esc(p.comando || '')}</textarea></label>`;
  } else {
    if (p.contexto) h += `<p class="al-contexto">${esc(p.contexto)}</p>`;
  }
  if (p.imagem) h += `<img class="al-imagem" src="${p.imagem}" alt="">`;
  if (!editar) h += `<p class="al-comando"><b>${esc(p.comando || '')}</b></p>`;
  h += `<fieldset class="al-alternativas"><legend>${esc(t(p.motivo === 'capacidade' || p.motivo === 'formula' ? 'alertas.alternativas' : 'alertas.marqueCerta'))}</legend>`;
  for (const L of letras) {
    const marcada = p.gabarito === L ? ' checked' : '';
    const podeMarcar = p.motivo === 'gabarito' || p.motivo === 'alternativas';
    h += `<div class="al-alt${p.gabarito === L ? ' certa' : ''}">${podeMarcar ? `<input type="radio" name="al-gab" value="${L}"${marcada} aria-label="${esc(t('alertas.certaE', { letra: L }))}">` : `<span class="al-marca" aria-label="${p.gabarito === L ? esc(t('alertas.certaE', { letra: L })) : ''}">${p.gabarito === L ? '✓' : ''}</span>`}<b>${L})</b> ` +
      (editar ? `<textarea data-letra="${L}" rows="1">${esc((p.alternativas || {})[L] || '')}</textarea>` : `<span>${esc((p.alternativas || {})[L] || '')}</span>`) + '</div>';
  }
  h += '</fieldset>';
  if (p.motivo === 'capacidade') {
    h += `<label class="campo"><span>${esc(t('alertas.capacidade'))}</span><select id="al-cap"><option value="">${esc(t('alertas.escolha'))}</option>` +
      caps.map(([k, c]) => `<option value="${esc(k)}">${esc(k)}${sug.includes(k) ? ' ★' : ''} · ${esc(String(c.texto || '').slice(0, 110))}</option>`).join('') + '</select></label>';
    if (sug.length) h += `<p class="suave">${esc(t('alertas.sugestoes', { lista: sug.slice(0, 2).join(' ou ') }))}</p>`;
  }
  if (p.motivo === 'formula') h += `<p class="suave">${esc(t('alertas.formulaAjuda'))}</p>`;
  el.innerHTML = h;
  $('al-anterior').disabled = A.i === 0;
  $('al-proxima').disabled = A.i >= lista.length - 1;
  $('al-erro').textContent = '';
}
function incluirAlerta() {
  const p = G.pendentes[A.i]; if (!p) return;
  const res = {};
  if (p.motivo === 'alternativas' || p.motivo === 'formula') {
    res.contexto = $('al-contexto').value.trim(); res.comando = $('al-comando').value.trim();
    res.alternativas = {}; for (const ta of document.querySelectorAll('#alerta-corpo textarea[data-letra]')) res.alternativas[ta.dataset.letra] = ta.value.trim();
    if (p.motivo === 'formula') res.incluirFormula = true;
  }
  const g = document.querySelector('#alerta-corpo input[name="al-gab"]:checked');
  if (g) res.gabarito = g.value;
  if (p.motivo === 'capacidade') { res.capacidade = $('al-cap').value; if (!res.capacidade) { $('al-erro').textContent = t('alertas.faltaCapacidade'); return; } }
  if ((p.motivo === 'gabarito' || p.motivo === 'alternativas') && !res.gabarito) { $('al-erro').textContent = t('alertas.faltaCerta'); return; }
  if (res.alternativas && Object.values(res.alternativas).filter(Boolean).length < 4) { $('al-erro').textContent = t('alertas.faltaAlternativas'); return; }
  Gerador.guardarResolucao(p.id, res);
  const antes = G.pendentes.length;
  montarBancoDoPasso1();
  // Resolveu um alerta e apareceu outro (ex.: marcou a certa, mas a capacidade ficou incerta): a mesma questão continua na tela.
  const mesma = G.pendentes.findIndex(x => x.id === p.id);
  if (mesma >= 0) { A.i = mesma; desenharAlerta(); $('al-erro').textContent = t('alertas.aindaFalta'); return; }
  if (G.pendentes.length < antes) toast(t('alertas.incluida', { codigo: p.id }));
  desenharAlerta();
}

// P1 (aprovado 18/12): slider que começa no máximo (= questões sem alerta; as com alerta já ficam fora do banco).
function ajustarNumeroQuestoes() {
  const b = S.banco, n = $('n-questoes'); if (!b) return;
  const total = questoesDisponiveis().length;
  n.max = Math.max(1, total);
  if (!n.dataset.mexeu || +n.value > total) n.value = Math.max(1, total);
  $('o-questoes').textContent = n.value;
}

// Pedido 20/12: escolher o nível de dificuldade das questões. O nível vem dos relatórios abertos no passo 3
// (mesma conta da pontuação: todos os relatórios abertos, sem o filtro de turmas). Sem relatório, o menu não aparece.
const NIVEIS_MENU = [...NIVEIS, 'sem_nivel'];
function nivelDaQuestao(q, h) { return pontosDaQuestao(h.get(q.id), S.banco.pontos_por_nivel).nivel || 'sem_nivel'; }
function filtroNiveisAtivo() { return !!S.banco && nPartidas() > 0; }
function questoesDisponiveis() {
  const b = S.banco; if (!b) return [];
  if (!filtroNiveisAtivo() || !S.niveisFora.size) return b.questoes;
  const h = somarHistorico(S.historico);
  return b.questoes.filter(q => !S.niveisFora.has(nivelDaQuestao(q, h)));
}
function desenharFiltroNiveis() {
  const el = $('filtro-niveis');
  const h = filtroNiveisAtivo() ? somarHistorico(S.historico) : null;
  const conta = new Map();
  if (h) for (const q of S.banco.questoes) { const nv = nivelDaQuestao(q, h); conta.set(nv, (conta.get(nv) || 0) + 1); }
  // Só faz sentido se pelo menos uma questão já tem nível medido.
  const temNivel = [...conta.keys()].some(k => k !== 'sem_nivel');
  el.hidden = !temNivel;
  if (!temNivel) { S.niveisFora.clear(); return; }
  for (const k of [...S.niveisFora]) if (!conta.has(k)) S.niveisFora.delete(k);
  $('lista-niveis').innerHTML = NIVEIS_MENU.filter(k => conta.has(k)).map(k =>
    `<label class="chip-nivel nivel-${k}"><input type="checkbox" data-nivel="${k}"${S.niveisFora.has(k) ? '' : ' checked'}>
      <span class="nome">${esc(t('niveis.' + k))}</span><small>${esc(tn('config.niveis.questoes', conta.get(k)))}</small></label>`).join('');
}
function mudarNivel(input) {
  const k = input.dataset.nivel;
  if (input.checked) S.niveisFora.delete(k); else S.niveisFora.add(k);
  if (!questoesDisponiveis().length) { S.niveisFora.delete(k); input.checked = true; toast(t('config.niveis.umPeloMenos'), 4000); }
  ajustarNumeroQuestoes();
}
// P1: tempos com escolha rápida e −/+ com relógio. O valor fica num campo escondido (minutos).
function desenharTempos() {
  for (const w of document.querySelectorAll('.tempo')) {
    // Item 8 (20/12): o tempo aparece sempre arredondado para meio minuto (antes chegou a mostrar "0,2333333 min").
    const alvo = $(w.dataset.alvo), v = Math.round(+alvo.value * 2) / 2;
    w.querySelector('.tempo-valor').textContent = t('config.minutos', { n: String(v).replace('.', ',') });
    w.querySelector('.rapidos').innerHTML = w.dataset.rapidos.split(',').map(x => `<button type="button" class="rapido${+x === v ? ' on' : ''}" data-valor="${x}" aria-pressed="${+x === v}">${esc(t('config.minutosCurto', { n: x }))}</button>`).join('');
  }
}
function mudarTempo(w, valor) {
  const alvo = $(w.dataset.alvo);
  alvo.value = Math.max(+w.dataset.min, Math.min(+w.dataset.max, Math.round(valor * 2) / 2));
  desenharTempos(); aoMudarConfig();
}

// ---- Passo 2: turma (M1: ao escolher a turma, mostra quem está nela; M2: "editar turma selecionada") ----
// V4-6 (19/12): ao criar a turma, o curso já vem marcado com o curso do banco aberto (se estiver na lista de cursos).
function cursoDoBanco() {
  const c = S.banco && S.banco.curso; if (!c) return '';
  const todos = [...new Set([...(S.cursosTodos || []), ...S.escolas.colegios.flatMap(x => x.cursos)])];
  return todos.find(x => semAcento(x) === semAcento(c)) || '';
}
function desenharPassoTurma() {
  const salvas = S.turmas.turmas, modo = S.turmaModo;
  // Turma nova com o curso ainda vazio: marca o curso do banco (uma vez por banco aberto).
  if (modo === 'nova' && !S.editando && S.cursoDoBancoUsado !== S.banco && !$('t-curso').value && cursoDoBanco()) {
    S.cursoDoBancoUsado = S.banco; preencherEscolas($('t-colegio').value, cursoDoBanco(), $('t-serie').value);
  }
  $('turma-salvas').hidden = modo !== 'salva';
  $('turma-nova').hidden = modo !== 'nova';
  $('turma-sem-lista').hidden = modo !== 'semLista';
  $('zona-perigo').hidden = !(modo === 'salva' && salvas.length);
  desenharMomentos();
  if (modo === 'salva') {
    if (!salvas.find(x => x.nome === S.turmas.atual)) S.turmas.atual = salvas[0] ? salvas[0].nome : null;
    $('turma-lista-salvas').innerHTML = salvas.map(x => `<label class="opcao-turma"><input type="radio" name="turma" value="${esc(x.nome)}" ${x.nome === S.turmas.atual ? 'checked' : ''}>
      <span>${esc(t('preparar.turma.opcao', { nome: x.nome, n: x.alunos.length }))}</span></label>`).join('');
    desenharMembros();
  }
  // Links secundários: só os caminhos que fazem sentido no modo atual.
  const outra = $('b-turma-outra'), sem = $('b-turma-sem-lista'), ed = $('b-turma-editar');
  const link = (el, modo, chave) => { el.hidden = !modo; if (modo) { el.dataset.modo = modo; el.textContent = t(chave); } };
  link(outra, modo === 'salva' ? 'nova' : (salvas.length ? 'salva' : null), modo === 'salva' ? 'preparar.turma.outra' : 'preparar.turma.usarSalva');
  link(sem, modo === 'semLista' ? 'nova' : 'semLista', modo === 'semLista' ? 'preparar.turma.comListaLink' : 'preparar.turma.semListaLink');
  ed.hidden = modo !== 'salva' || !salvas.length;
}
// Turma nova em dois momentos (consultoria 2): 1 = escola e curso, 2 = nomes.
function desenharMomentos() {
  for (const b of document.querySelectorAll('.momento')) { const on = +b.dataset.momento === S.momento; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
  $('turma-m1').hidden = S.momento !== 1; $('turma-m2').hidden = S.momento !== 2;
  contarNomes();
}
function irMomento(n) { S.momento = n; $('t-aviso').textContent = ''; desenharMomentos(); (n === 2 ? $('t-nomes') : $('t-nome')).focus(); }
function contarNomes() { const n = Turma.prepararNomes($('t-nomes').value).length; $('t-contagem').textContent = n ? '· ' + tn('preparar.turma.contagem', n) : ''; }
function desenharMembros() {
  const tu = S.turmas.turmas.find(x => x.nome === S.turmas.atual);
  const escola = tu ? [tu.colegio, tu.curso, tu.serie].filter(Boolean).join(' · ') : '';
  $('turma-membros').innerHTML = tu ? `<p class="membros-titulo">${esc(t('preparar.turma.membros', { nome: tu.nome, n: tu.alunos.length }))}</p>
    ${escola ? `<p class="membros-escola">${esc(escola)}</p>` : `<p class="aviso">${esc(t('turma.semEscola'))}</p>`}
    <p class="membros-nomes">${tu.alunos.map(a => esc(a.nome)).join(' · ')}</p>` : '';
}
// P6 (decidido 18/12): colégio, curso e série vêm de fábrica (config/escolas.json); o professor só escolhe.
function preencherEscolas(colegio = $('t-colegio').value, curso = $('t-curso').value, serie = $('t-serie').value) {
  const op = (v, txt, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(txt)}</option>`;
  const E = S.escolas;
  $('t-colegio').innerHTML = op('', t('turma.escolha'), colegio) + E.colegios.map(c => op(c.nome, c.nome, colegio)).join('');
  $('t-curso').value = curso || '';
  S.cursosAbertos = false; S.trocandoCurso = false; S.cursosFiltro = '';
  desenharCursos();
  $('t-serie').innerHTML = op('', t('turma.escolha'), serie) + E.series.map(x => op(x, x, serie)).join('');
}
// I5 (18/12): lista de cursos. No topo, com destaque, os do colégio escolhido; embaixo, o botão "mostrar outros cursos"
// abre a lista completa (config/cursos.json), com os outros de Rio Verde primeiro e um filtro que busca em todos.
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function desenharCursos() {
  const E = S.escolas, sel = $('t-curso').value;
  const col = E.colegios.find(c => c.nome === $('t-colegio').value);
  const doColegio = col ? [...col.cursos].sort((a, b) => a.localeCompare(b, 'pt-BR')) : [];
  const rioVerde = [...new Set(E.colegios.flatMap(c => c.cursos))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const todos = [...new Set([...(S.cursosTodos || []), ...rioVerde])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const f = semAcento(S.cursosFiltro).trim();
  const bate = c => !f || semAcento(c).includes(f);
  const botao = (c, cls) => `<button type="button" role="option" class="curso-op ${cls}" data-curso="${esc(c)}" aria-selected="${c === sel}">${esc(c)}</button>`;
  const grupo = (titulo, lista, cls) => lista.length ? `<p class="curso-grupo">${esc(titulo)}</p>` + lista.map(c => botao(c, cls)).join('') : '';
  const setas = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l6 6 6-6"/><path d="M6 12l6 6 6-6"/></svg>';
  let h = col ? grupo(t('turma.cursosDoColegio'), f ? [] : doColegio, 'destaque') : `<p class="curso-vazio">${esc(t('turma.escolhaColegioPrimeiro'))}</p>`;
  h += `<button type="button" class="curso-mais" id="b-cursos-mais" aria-expanded="${!!S.cursosAbertos}">${setas}<span>${esc(t(S.cursosAbertos ? 'turma.esconderOutros' : 'turma.mostrarOutros'))}</span></button>`;
  if (S.cursosAbertos) {
    h += `<input type="search" class="curso-filtro" id="t-curso-filtro" autocomplete="off" placeholder="${esc(t('turma.filtrarCursos'))}" aria-label="${esc(t('turma.filtrarCursos'))}" value="${esc(S.cursosFiltro || '')}">`;
    // Com filtro, a busca vale para todos os cursos (inclusive os do colégio).
    const daqui = f ? doColegio.filter(bate) : [];
    const rv = rioVerde.filter(c => !doColegio.includes(c) && bate(c));
    const outros = todos.filter(c => !rioVerde.includes(c) && bate(c));
    h += grupo(t('turma.cursosDoColegio'), daqui, 'destaque') + grupo(t('turma.cursosRioVerde'), rv, 'rio-verde') + grupo(t('turma.cursosOutros'), outros, '');
    if (f && !daqui.length && !rv.length && !outros.length) h += `<p class="curso-vazio">${esc(t('turma.nenhumCurso'))}</p>`;
  }
  // Consultoria 2: com o curso escolhido, a lista recolhe e mostra só ele (antes empurrava os nomes para fora da tela).
  if (sel && !S.trocandoCurso && !S.cursosAbertos) h = `<div class="curso-escolhido"><b>${esc(sel)}</b><button type="button" class="btn fino" id="b-curso-trocar">${esc(t('turma.trocarCurso'))}</button></div>`;
  const lista = $('curso-lista');
  const tinhaFoco = document.activeElement && document.activeElement.id === 't-curso-filtro';
  lista.innerHTML = h;
  if (tinhaFoco) { const fi = $('t-curso-filtro'); fi.focus(); fi.setSelectionRange(fi.value.length, fi.value.length); }
}
async function carregarCursos() {
  try { S.cursosTodos = (await (await fetch('config/cursos.json', { cache: 'no-cache' })).json()).cursos || []; } catch (e) { S.cursosTodos = []; }
}
function mudarModoTurma(modo) {
  S.turmaModo = modo; $('t-aviso').textContent = ''; S.momento = 1;
  if (modo === 'nova') { S.editando = null; $('t-nome').value = t('turma.nomePadrao', { n: S.turmas.turmas.length + 1 }); $('t-nomes').value = ''; preencherEscolas('', cursoDoBanco(), ''); S.cursoDoBancoUsado = S.banco; }
  if (modo === 'editar') {
    const tu = S.turmas.turmas.find(x => x.nome === S.turmas.atual); if (!tu) return;
    S.editando = { nomeOriginal: tu.nome }; S.turmaModo = 'nova';
    $('t-nome').value = tu.nome; $('t-nomes').value = tu.alunos.map(a => a.nome).join('\n');
    preencherEscolas(tu.colegio || '', tu.curso || '', tu.serie || '');
    if (tu.colegio && tu.curso && tu.serie) S.momento = 2; // o mais comum ao editar é mexer nos nomes
  }
  S.alcancado = Math.min(S.alcancado, 2);
  desenharPreparar();
  if (modo === 'nova' || modo === 'editar') (S.momento === 2 ? $('t-nomes') : $('t-nome')).focus();
}
function seguirTurma() {
  $('t-aviso').textContent = '';
  if (S.turmaModo === 'nova') {
    const semEscola = () => !$('t-colegio').value || !$('t-curso').value || !$('t-serie').value;
    if (S.momento === 1 && !semEscola()) return irMomento(2);
    const nomes = Turma.prepararNomes($('t-nomes').value);
    if (S.momento === 2 && !nomes.length) { $('t-aviso').textContent = t('turma.listaVazia'); $('t-nomes').focus(); return; }
    const nome = $('t-nome').value.trim() || t('turma.nomePadrao', { n: S.turmas.turmas.length + 1 });
    const original = S.editando ? S.editando.nomeOriginal : null;
    if (S.turmas.turmas.find(x => x.nome === nome && x.nome !== original)) { irMomento(1); $('t-aviso').textContent = t('turma.nomeRepetido'); return; }
    const colegio = $('t-colegio').value, curso = $('t-curso').value, serie = $('t-serie').value;
    if (!colegio || !curso || !serie) { irMomento(1); $('t-aviso').textContent = t('turma.faltaEscola'); (!colegio ? $('t-colegio') : !curso ? ($('curso-lista').querySelector('button') || $('t-colegio')) : $('t-serie')).focus(); return; }
    const antes = new Map(((S.turmas.turmas.find(x => x.nome === original) || {}).alunos || []).map(a => [a.nome, a.recebeu]));
    const alunos = Turma.numerar(nomes, S.cfg.tamanho_kit, S.cfg.recebeu_placa_padrao)
      .map(a => ({ ...a, recebeu: a.placa ? (antes.has(a.nome) ? antes.get(a.nome) : a.recebeu) : false }));
    S.turmas.turmas = S.turmas.turmas.filter(x => x.nome !== original && x.nome !== nome);
    S.turmas.turmas.push({ nome, colegio, curso, serie, alunos });
    S.turmas.turmas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
    S.turmas.atual = nome; S.editando = null;
    if (!Turma.salvarTurmas(S.turmas)) toast(t('turma.naoSalvou'));
    const sem = alunos.filter(a => !a.placa).length;
    if (sem) toast(t('turma.passouDoKit', { n: sem, kit: S.cfg.tamanho_kit }), 7000);
    S.turmaModo = 'salva';
  } else if (S.turmaModo === 'salva') {
    const tu = turmaAtual(); if (!tu) return;
    // Turma salva antes da V3, sem colégio/curso/série: abre a edição para completar.
    if (!tu.colegio || !tu.curso || !tu.serie) { mudarModoTurma('editar'); $('t-aviso').textContent = t('turma.completarEscola'); return; }
    Turma.salvarTurmas(S.turmas);
  }
  irPasso(3);
}

// ---- Passo 3: já jogou com esta turma? ----
function desenharPassoHistorico() {
  const b = S.banco, h = somarHistorico(S.historico), tu = turmaAtual();
  $('historico-titulo').textContent = tu ? t('preparar.historico.tituloTurma', { turma: tu.nome }) : t('preparar.historico.titulo');
  const nPart = nPartidas();
  let comNivel = 0;
  if (b) for (const q of b.questoes) if (pontosDaQuestao(h.get(q.id), b.pontos_por_nivel).nivel) comNivel++;
  $('info-historico').innerHTML = nPart ? `<p>${esc(t('preparar.historico.resumo', { partidas: nPart }))} ${b ? esc(t('preparar.historico.comNivel', { n: comNivel, total: b.questoes.length })) : ''}</p>` : '';
  const lab = $('f-historico').closest('label');
  lab.classList.toggle('pri', !nPart);
  lab.querySelector('span').textContent = t(nPart ? 'preparar.historico.abrirMais' : 'preparar.historico.abrir');
  const seguir = $('b-historico-seguir');
  seguir.textContent = t(nPart ? 'preparar.historico.verResumo' : 'preparar.historico.pular');
  seguir.classList.toggle('pri', !!nPart);
  $('b-limpar-historico').hidden = !nPart;
  desenharFiltroTurmas();
}
// V4-9 (19/12): o professor escolhe quais turmas dos relatórios abertos entram nas barras de escolha, no resumo e nas insígnias.
// ESCOLHA DE CLAUDE: a dificuldade (pontos) continua usando todos os relatórios abertos; todas começam marcadas.
const chaveTurma = p => p.turma || '';
function historicoFiltrado() { return S.historico.filter(p => !S.turmasFora.has(chaveTurma(p))); }
function desenharFiltroTurmas() {
  const grupos = new Map();
  for (const p of S.historico) {
    const k = chaveTurma(p), g = grupos.get(k) || { ids: new Set(), info: [p.colegio, p.serie].filter(Boolean).join(' · ') };
    g.ids.add(p.id); grupos.set(k, g);
  }
  const el = $('filtro-turmas');
  el.hidden = grupos.size < 1 || !S.historico.length;
  if (el.hidden) { el.innerHTML = ''; return; }
  const atual = (turmaAtual() || {}).nome;
  const itens = [...grupos].sort(([a], [b]) => (b === atual) - (a === atual) || a.localeCompare(b, 'pt-BR', { numeric: true }));
  el.innerHTML = `<p class="filtro-titulo">${esc(t('preparar.historico.filtroTitulo'))}</p><div class="filtro-lista">` + itens.map(([k, g]) =>
    `<label class="check filtro-turma${k === atual ? ' atual' : ''}"><input type="checkbox" data-turma="${esc(k)}"${S.turmasFora.has(k) ? '' : ' checked'}>
      <span><b>${esc(k || t('preparar.historico.semTurma'))}</b>${k === atual ? ` <small>${esc(t('preparar.historico.estaTurma'))}</small>` : ''}
      <small class="suave">${esc(tn('preparar.historico.partidas', g.ids.size))}${g.info ? ' · ' + esc(g.info) : ''}</small></span></label>`).join('') + '</div>';
}
async function abrirHistorico(arquivos) {
  const { lerAnexo } = await import('./pdf.js');
  let ok = 0, falhas = 0;
  for (const f of arquivos) {
    try { const partidas = await lerAnexo(new Uint8Array(await f.arrayBuffer())); S.historico.push(...partidas); ok++; }
    catch (e) { falhas++; }
  }
  toast(falhas ? t('preparar.historico.falhas', { ok, falhas }) : t('preparar.historico.abertos', { ok }), 6000);
  desenharPreparar();
}

// ---- Passo 4: resumo da turma (todas as partidas + última partida) ----
// Só entram as partidas desta turma (o anexo guarda o nome da turma desde a V2) e as antigas sem turma.
function partidasDaTurma() {
  const tu = turmaAtual();
  if (!tu) return historicoFiltrado();
  return historicoFiltrado().filter(p => !p.turma || p.turma === tu.nome);
}
function graficoEvolucao(ev) {
  const pts = ev.filter(e => e.taxa != null);
  if (pts.length < 2) return '';
  const W = 520, H = 150, mx = 34, my = 16;
  const x = i => mx + (W - mx - 12) * (pts.length === 1 ? 0.5 : i / (pts.length - 1));
  const y = v => my + (H - 2 * my - 14) * (1 - v);
  const linha = pts.map((e, i) => `${x(i).toFixed(1)},${y(e.taxa).toFixed(1)}`).join(' ');
  const desc = t('resumo.evolucaoAria', { lista: pts.map(e => `${e.n}: ${pct(e.taxa)}`).join(', ') });
  return `<figure class="evolucao"><figcaption>${esc(t('resumo.evolucao'))}</figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc)}">
      ${[0, .5, 1].map(v => `<line x1="${mx}" x2="${W - 12}" y1="${y(v)}" y2="${y(v)}" class="grade"/><text x="${mx - 6}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('')}
      <polyline points="${linha}" class="linha"/>
      ${pts.map((e, i) => `<circle cx="${x(i)}" cy="${y(e.taxa)}" r="4.5" class="ponto"/><text x="${x(i)}" y="${H - 4}" text-anchor="middle">${e.n}</text>`).join('')}
    </svg><p class="nota">${esc(t('resumo.evolucaoEixo'))}</p></figure>`;
}
function desenharResumo() {
  const tu = turmaAtual(), nomes = Turma.nomesPorPlaca(tu);
  const quem = p => p == null ? '' : (nomes.get(p) || t('geral.placaN', { n: numeroDe(p) }));
  const R = resumirTurma(partidasDaTurma(), { capacidades: S.banco ? S.banco.capacidades : {} });
  const el = $('resumo');
  if (!R.partidas) {
    el.innerHTML = `<h2>${esc(t('resumo.titulo', { turma: tu ? tu.nome : '' }).trim())}</h2><p class="explica">${esc(t('resumo.vazio'))}</p>`;
    return;
  }
  // V3: insígnias decididas em 18/12 (substituem as medalhas da V2 neste resumo).
  const IN = calcularInsignias(partidasDaTurma());
  const comInsig = [...IN.values()].filter(x => insigniasDe(x).length).sort((a, b) => b.pontos - a.pontos);
  const medalhas = comInsig.length ? `<ul class="lista-insig">${comInsig.map(x => `<li><span class="quem">${esc(quem(x.placa))}</span>${insigHTML(x.placa, x)}</li>`).join('')}</ul>
      <p class="nota legenda-insig">${['medalhinha', 'fogo5', 'fogo10', 'clube100k', 'precisao', 'ascendente'].map(k => `${icone(k)} ${esc(t('insignias.' + k + '.nome'))}`).join(' · ')}</p>`
    : `<p class="nota">${esc(t(R.partidasComPlacas ? 'insignias.nenhuma' : 'resumo.semDadosPorEstudante'))}</p>`;
  const linhaRk = (pos, nome, a, b, cls = '') => `<li class="${cls}"><span class="pos">${pos}º</span><span class="quem">${esc(nome)}</span><span class="pts">${a}</span><span class="prec">${b}</span></li>`;
  const top = i => i < 3 ? 'top' + (i + 1) : '';
  const rankGeral = R.rankingGeral.length ? `<h4>${esc(t('resumo.rankingGeral'))} <small>${esc(t('resumo.pontosPrecisao'))}</small></h4>
    <ol class="rk">${R.rankingGeral.map((x, i) => linhaRk(x.posicao, quem(x.placa), num(x.pontos), pct(x.taxa), top(x.posicao - 1))).join('')}</ol>` : '';
  const u = R.ultima;
  const dataU = u && u.data ? new Date(u.data) : null;
  const stats = u ? [
    ['resumo.ultima.acertos', pct(u.taxa)],
    ['resumo.ultima.maior', num(u.maior)],
    ['resumo.ultima.menor', num(u.menor)],
    ['resumo.ultima.certezasCertas', pct(u.certezasCertas)],
    ['resumo.ultima.participacao', pct(u.participacao)],
  ].filter(([, v]) => v !== '—') : [];
  const rankU = u && u.ranking.length ? `<h4>${esc(t('resumo.ultima.ranking'))} <small>${esc(t('resumo.pontosPrecisao'))}</small></h4>
    <ol class="rk">${u.ranking.map((x, i) => linhaRk(x.posicao, quem(x.placa), num(x.total), pct(x.taxa), top(x.posicao - 1))).join('')}</ol>` : '';
  const dif = u && u.dificeis.length ? `<h4>${esc(t('resumo.ultima.dificeis'))}</h4><ul class="dificeis">${u.dificeis.map(q => `<li><b>${esc(q.id)}</b> · ${esc(t('resumo.ultima.acertoQuestao', { pct: pct(q.taxa) }))}${q.capacidade ? ` · <span class="suave">${esc(q.capacidade)}${q.textoCapacidade ? ': ' + esc(q.textoCapacidade) : ''}</span>` : ''}</li>`).join('')}</ul>` : '';
  el.innerHTML = `<p class="janela-passo">${esc(t(R.partidas === 1 ? 'resumo.partidas1' : 'resumo.partidasN', { n: R.partidas }))}</p>
    <h2>${esc(t('resumo.titulo', { turma: tu ? tu.nome : '' }).trim())}</h2>
    <div class="resumo-zonas">
      <section class="zona-resumo todas"><h3>${esc(t('resumo.todas'))}</h3>
        <h4>${esc(t('insignias.titulo'))}</h4>${medalhas}${rankGeral}${graficoEvolucao(R.evolucao)}</section>
      <section class="zona-resumo ultima"><h3>${esc(dataU ? t('resumo.ultima.tituloData', { data: dataU.toLocaleDateString('pt-BR') }) : t('resumo.ultima.titulo'))}</h3>
        ${stats.length ? `<dl class="numeros">${stats.map(([k, v]) => `<div><dt>${esc(t(k))}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
        ${rankU}${dif}</section>
    </div>`;
}

// ---- Passo 5: configuração do quiz (V2-5). A engrenagem da partida abre estes mesmos campos (V2-6). ----
function desenharPassoConfig() {
  for (const el of camposDaPartida()) el.disabled = false;
  desenharFiltroNiveis();
  ajustarNumeroQuestoes();
  resumirConfiguracao();
}
// Cada seção da configuração mostra, fechada, o que está escolhido (consultoria 2): dá para continuar sem abrir nada.
function resumirConfiguracao() {
  const v = id => String(Math.round(+$(id).value * 2) / 2).replace('.', ','), on = id => $(id).checked;
  $('sec-partida-resumo').textContent = tn('config.resumos.partida', +$('n-questoes').value, { prazo: v('n-prazo'), prorrogacao: v('n-prorrogacao') });
  const itens = [['k-placar', 'placar'], ['k-proj-acertou', 'quemAcertou'], ['k-proj-pct', 'porcentagem'], ['k-proj-ganhos', 'ganhos'], ['k-nomes', 'nomesProjecao']].filter(([id]) => on(id)).map(([, k]) => t('config.' + k).toLowerCase());
  const nRod = ['k-dobro', ...RODADAS_SORTEADAS.map(x => 'k-r-' + x)].filter(on).length;
  $('sec-projecao-resumo').textContent = `${itens.length ? itens.join(', ') : t('config.resumos.semProjecao')} · ${nRod ? tn('config.resumos.rodadas', nRod) : t('config.resumos.semRodadas')}`;
  $('sec-som-resumo').textContent = `${t(on('k-sons') ? 'config.resumos.somLigado' : 'config.resumos.somDesligado')} · ${$('s-tema').selectedOptions[0] ? $('s-tema').selectedOptions[0].textContent : ''}`;
}
// Lê os campos da configuração. Na partida, vale na hora: o prazo da questão em andamento muda pela diferença.
function lerConfiguracao() {
  S.cfg.prazo_questao_s = Math.max(30, Math.round((+$('n-prazo').value || 5) * 60));
  S.cfg.prorrogacao_s = Math.max(30, Math.round((+$('n-prorrogacao').value || 1) * 60));
  S.placar = $('k-placar').checked;
  S.proj = { acertou: $('k-proj-acertou').checked, pct: $('k-proj-pct').checked, ganhos: $('k-proj-ganhos').checked };
  S.nomesProj = $('k-nomes').checked;
  S.modoTeste = $('k-teste').checked;
  Som.ligarSons($('k-sons').checked);
  if ($('s-tema').value !== S.tema) aplicarTema($('s-tema').value);
  $('o-questoes').textContent = $('n-questoes').value;
  resumirConfiguracao();
}

// V4-17: sliders de volume (mesa de som). Mudam na hora, também na engrenagem durante a partida.
function desenharVolumes() {
  const v = Som.volumesAtuais();
  for (const el of document.querySelectorAll('[data-vol]')) el.value = Math.round(100 * v[el.dataset.vol]);
  for (const el of document.querySelectorAll('[data-vol-out]')) el.textContent = Math.round(100 * v[el.dataset.volOut]);
  $('mesa-som').classList.toggle('desligada', !$('k-sons').checked);
}

// ---- Passo 6: entrega das placas (P2, V3): a lista abre num pop-up ----
// Duas colunas, #placa | estudante, sem marcadores. O número da placa é um switch:
// ligado mostra o número; desligado ("faltou") mostra um X vermelho e tira o estudante da partida.
function desenharPassoPlacas() {
  desenharEntrega();
  const tu = turmaAtual();
  $('placas-resumo-passo').textContent = tu ? $('placas-resumo').textContent : t('preparar.placas.ajudaSemLista', { n: nSemLista() });
}
function abrirEntrega() { desenharEntrega(); if (!$('pop-entrega').open) $('pop-entrega').showModal(); ajustarEntrega(); }
// Item 5 (20/12): colunas lidas de cima para baixo (placa 1, 2, 3… descendo). Usa o menor número de colunas
// em que a lista cabe na altura da tela, até 4; se nem assim couber, a lista rola.
function ajustarEntrega() {
  const el = $('t-lista'), cab = $('pop-entrega').querySelector('.entrega-cab'), n = el.children.length;
  if (!$('pop-entrega').open || !n) { el.style.setProperty('--colunas', 1); cab.style.setProperty('--colunas', 1); return; }
  const cabecalho = cols => { cab.innerHTML = Array.from({ length: cols }, () => `<span class="cab-col"><span>${esc(t('preparar.placas.colPlaca'))}</span><span>${esc(t('preparar.placas.colEstudante'))}</span></span>`).join(''); };
  el.classList.remove('nomes-em-2', 'sem-rosto', 'justa');
  cabecalho(1); // antes de medir: o cabeçalho também ocupa altura
  el.style.setProperty('--colunas', 1); el.style.setProperty('--linhas', n);
  const gap = parseFloat(getComputedStyle(el).rowGap) || 0, hLi = el.firstElementChild.offsetHeight + gap;
  const porColuna = Math.max(1, Math.floor((el.clientHeight + gap) / hLi));
  const cols = Math.min(4, Math.max(1, Math.ceil(n / porColuna)));
  for (const x of [el, cab]) x.style.setProperty('--colunas', cols);
  el.style.setProperty('--linhas', Math.ceil(n / cols));
  cabecalho(cols);
  ajustarNomes(el, '.nome-col');
}
// Turma cheia (até 45 placas) em projetor de 1024 px: o nome nunca é cortado. Primeiro ele quebra em duas linhas;
// se uma palavra ainda não couber, o rosto sai e dá lugar ao nome.
function ajustarNomes(el, seletor) {
  el.classList.remove('nomes-em-2', 'sem-rosto', 'justa');
  const corta = () => [...el.querySelectorAll(seletor)].some(x => x.scrollWidth > x.clientWidth + 1);
  const rola = () => el.scrollHeight > el.clientHeight + 1;
  if (corta()) el.classList.add('nomes-em-2');
  if (corta()) el.classList.add('sem-rosto');
  if (rola()) el.classList.add('justa');       // linhas mais juntas antes de mexer na letra
  if (rola()) el.classList.add('nomes-em-2');
}
function desenharEntrega() {
  const tu = turmaAtual();
  const difere = impressosDiferentes(tu ? tu.alunos.map(a => a.placa) : Turma.placasDaPartida(null, nSemLista()));
  $('placas-impresso').textContent = difere.map(x => t('preparar.placas.impresso', x)).join(' ');
  $('placas-impresso').hidden = !difere.length;
  $('t-titulo-impressao').textContent = t('turma.tituloImpressao', { turma: tu ? tu.nome : '' });
  $('t-imprimir').hidden = !tu;
  $('pop-entrega').querySelector('.entrega-cab').hidden = !tu;
  if (!tu) {
    $('placas-ajuda').textContent = t('preparar.placas.ajudaSemLista', { n: nSemLista() });
    $('t-lista').innerHTML = ''; $('placas-resumo').textContent = '';
    $('b-confirmar-lista').disabled = false;
    return;
  }
  $('placas-ajuda').textContent = t('preparar.placas.ajuda');
  $('t-lista').innerHTML = tu.alunos.map((a, i) => `<li class="${a.placa ? '' : 'sem-placa'}${a.recebeu ? '' : ' nao-recebeu'}">
      ${a.placa ? `<button type="button" class="switch-placa${a.recebeu ? ' on' : ''}" role="switch" aria-checked="${a.recebeu}" data-i="${i}"
        aria-label="${esc(t(a.recebeu ? 'preparar.placas.recebeu' : 'preparar.placas.faltou', { n: numeroDe(a.placa), nome: a.nome }))}"><span class="sw-num">${numeroDe(a.placa)}</span><span class="sw-x" aria-hidden="true">✕</span></button>`
        : `<span class="switch-vazio">${esc(t('turma.semPlaca'))}</span>`}
      ${a.placa ? retrato(a.placa) : ''}<span class="nome-col">${esc(a.nome)}</span></li>`).join('');
  atualizarResumoPlacas();
  ajustarEntrega();
}
function atualizarResumoPlacas() {
  const tu = turmaAtual(); if (!tu) return;
  const comPlaca = tu.alunos.filter(a => a.placa);
  const txt = t('preparar.placas.resumo', { recebeu: comPlaca.filter(a => a.recebeu).length, total: comPlaca.length });
  $('placas-resumo').textContent = txt; $('placas-resumo-passo').textContent = txt;
  $('b-confirmar-lista').disabled = !Turma.placasDaPartida(tu, 0).length;
}

// =====================================================================
// POP-UP DO CELULAR (V2-2 e V2-3)
// Na preparação: QR code e "Começar partida". Na partida: status da conexão; se o celular cair,
// o pop-up abre sozinho com o QR code para reconectar, e a partida continua.
// =====================================================================
function abrirPopCelular() {
  if ($('pop-entrega').open) $('pop-entrega').close();
  desenharPopCelular();
  const d = $('pop-celular');
  if (!d.open) d.showModal();
}
// A preparação terminou ("Confirmar lista") e ainda não há partida: o botão "Começar partida" vale no PC e no celular.
function podeComecarAgora(semCelular = false) {
  return !S.partida && !!S.banco && S.alcancado >= PASSOS.length && document.body.dataset.tela === 'preparar' && (semCelular || S.pares > 0 || S.webcamModo);
}
function desenharPopCelular() {
  mostrarConexao();
  const naPartida = !!S.partida && S.partida.fase !== 'fim';
  const podeComecar = !naPartida && podeComecarAgora(true);
  const ok = S.pares > 0 || S.webcamModo;
  desenharWebcamPop();
  $('pop-celular').classList.toggle('na-partida', naPartida);
  $('pop-celular').classList.toggle('conectado', ok);
  // P5 (decidido 18/12): sinal visual de "esperando o celular ler o QR code".
  $('qr-espera').classList.toggle('esperando', !ok);
  $('qr-espera').dataset.texto = ok ? '' : t('preparar.celular.esperandoQr');
  if (!$('qr-celular').innerHTML) $('qr-celular').innerHTML = icone('celular');
  $('b-comecar').hidden = !podeComecar;
  $('b-comecar').disabled = !ok;
  $('b-comecar-sem').hidden = !podeComecar || ok || !$('k-teste').checked;
  $('aviso-comecar').textContent = podeComecar && !ok ? t('preparar.avisoSemCelular') : (naPartida ? t(S.pares > 0 ? 'preparar.celular.partidaConectado' : S.webcamModo ? 'webcam.naPartida' : 'preparar.celular.partidaCaiu') : '');
  $('b-pop-fechar').textContent = t(naPartida ? 'preparar.celular.voltarPartida' : 'preparar.celular.fechar');
  // Item 8 (20/12): "Abrir o leitor nesta máquina (teste)" só aparece no modo de teste.
  $('link-celular').hidden = !$('k-teste').checked;
}

// =====================================================================
// CONEXÃO COM O CELULAR
// =====================================================================
async function iniciarConexao() {
  const local = params.has('local');
  // Teste do TURN (20/12): ?turn=reserva (só a Metered) ou ?turn=principal (só a ExpressTURN). Vai junto no QR.
  const testeTurn = ['reserva', 'principal'].includes(params.get('turn')) ? params.get('turn') : '';
  S.testeTurn = testeTurn;
  let sala = sessionStorage.getItem('quizSaep.sala'), chave = sessionStorage.getItem('quizSaep.chave');
  if (!sala || !chave) { sala = novoCodigo(10); chave = novoCodigo(16); sessionStorage.setItem('quizSaep.sala', sala); sessionStorage.setItem('quizSaep.chave', chave); }
  const url = new URL('celular.html', location.href);
  url.search = ''; url.hash = `sala=${sala}&chave=${chave}${local ? '&local=1' : ''}${testeTurn ? '&turn=' + testeTurn : ''}`;
  $('link-celular').href = url.href;
  try {
    const q = qrcode(0, 'M'); q.addData(url.href); q.make();
    $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  } catch (e) { $('qr').textContent = url.href; }
  mostrarConexao();
  try {
    S.conexao = await abrirConexao({
      sala, chave, local, turn: S.cfg.servidores_turn || [], testeTurn,
      aoReceberLeituras: receberLeituras,
      aoReceberComando: receberComando,
      aoMudarPares: n => {
        const antes = S.pares; S.pares = n; mostrarConexao();
        if (document.body.dataset.tela === 'preparar') desenharPassos();
        const emJogo = S.partida && S.partida.fase !== 'fim';
        if (emJogo && n === 0 && antes > 0 && !S.webcamModo) { abrirPopCelular(); toast(t('preparar.celular.partidaCaiu'), 6000); }
        if ($('pop-celular').open) desenharPopCelular();
        // Reconectou durante a partida: avisa e fecha o pop-up sozinho.
        if (emJogo && n > 0 && antes === 0 && $('pop-celular').open) setTimeout(() => { if (S.pares > 0 && $('pop-celular').open) $('pop-celular').close(); }, 1500);
        if (n > antes) enviarEstado();
      },
    });
    enviarEstado();
  } catch (e) {
    console.warn(e);
    $('estado-conexao').textContent = t('preparar.celular.semInternet');
  }
}
// ---------- V4-14: webcam do PC ----------
function webcam() {
  if (!S.webcam) S.webcam = new Webcam({ video: $('w-video'), canvas: $('w-canvas'), aoLer: receberLeituras, rotulo: rotuloPlaca,
    placasValidas: () => S.partida ? S.partida.placas : Turma.placasDaPartida(turmaAtual(), nSemLista()), quadros: S.cfg.leitura_quadros_para_confirmar || 2 });
  return S.webcam;
}
function moverPrevia(destino) { const d = $(destino); if ($('webcam-previa').parentElement !== d) d.appendChild($('webcam-previa')); }
async function preencherCameras() {
  const cams = await listarCameras(), sel = $('s-webcam'), atual = sel.value || (S.webcam && S.webcam.deviceId) || '';
  sel.innerHTML = cams.map((c, i) => `<option value="${esc(c.deviceId)}">${esc(c.label || t('webcam.cameraN', { n: i + 1 }))}</option>`).join('');
  if (atual && cams.some(c => c.deviceId === atual)) sel.value = atual;
}
function desenharWebcamPop() {
  $('k-webcam').checked = !!S.webcamModo;
  $('webcam-config').hidden = !S.webcamModo;
}
// Na preparação, a prévia aparece no pop-up para mirar a câmera; na partida, só no escaneamento.
async function ligarWebcamPrevia() {
  const naPartida = !!S.partida && S.partida.fase !== 'fim';
  if (naPartida) return;
  moverPrevia('webcam-lugar-pop');
  $('webcam-estado').textContent = t('webcam.ligando');
  try { await webcam().ligar($('s-webcam').value || null); $('webcam-estado').textContent = t('webcam.mire'); await preencherCameras(); }
  catch (e) { console.warn(e); $('webcam-estado').textContent = t(String(e && e.message) === 'opencv' ? 'webcam.erroLeitor' : 'webcam.erroCamera'); }
}
function sincronizarWebcam() {
  const p = S.partida;
  if (!S.webcamModo || !p || p.fase === 'fim') { $('webcam-painel').hidden = true; if (S.webcam && !$('pop-celular').open) S.webcam.desligar(); return; }
  const escaneando = p.fase === 'escaneamento' && document.body.dataset.tela === 'jogo';
  $('webcam-painel').hidden = !escaneando;
  if (escaneando) {
    moverPrevia('webcam-painel');
    const chave = p.indice;
    if (S.webcamQuestao !== chave) { webcam().zerar(); S.webcamQuestao = chave; }
    webcam().ligar(S.webcam.deviceId).catch(e => { console.warn(e); toast(t('webcam.erroCamera'), 7000); });
  } else if (S.webcam) S.webcam.desligar();
}
function mostrarConexao() {
  const txt = S.pares ? t(S.pares === 1 ? 'preparar.celular.conectado1' : 'preparar.celular.conectadoN', { n: S.pares }) : t('preparar.celular.aguardando');
  $('estado-conexao').textContent = txt;
  $('estado-conexao').classList.toggle('ok', S.pares > 0);
  desenharRota();
  for (const id of ['j-celulares', 'b-celular-prep']) {
    const cam = !S.pares && S.webcamModo;
    $(id).innerHTML = `${icone(cam ? 'webcam' : 'celular')}<span>${esc(cam ? t('webcam.botao') : t('jogo.celularRotulo'))}</span>${S.pares > 1 ? ` <b>${S.pares}</b>` : ''}<i class="luz" aria-hidden="true"></i>`;
    $(id).classList.toggle('ok', S.pares > 0 || !!S.webcamModo);
  }
}

// Teste do TURN (20/12): mostra no pop-up do celular por onde a conexão passa.
function desenharRota() {
  const el = $('rota-conexao'); if (!el) return;
  const mostrar = !!S.testeTurn || $('k-teste').checked;
  if (!mostrar || !S.pares || !S.conexao || !S.conexao.rota) { el.hidden = !S.testeTurn; el.textContent = S.testeTurn ? t('preparar.celular.rotaTeste', { qual: t('preparar.celular.turn_' + S.testeTurn) }) : ''; return; }
  clearTimeout(S.rotaTimer);
  S.rotaTimer = setTimeout(async () => {
    const r = await S.conexao.rota();
    el.hidden = false;
    el.textContent = !r ? t('preparar.celular.rotaDesconhecida') : r.tipo === 'direta' ? t('preparar.celular.rotaDireta') : t('preparar.celular.rotaTurn', { host: r.host || '?' });
  }, 1500);
}

// Estado que o celular vê, incluindo o botão principal (o mesmo do PC) e o prazo, para desenhar a barra.
function faseNaTela() {
  const p = S.partida, tela = document.body.dataset.tela;
  if (!p) return 'preparando';
  if (tela === 'placar') return 'placar';
  return p.fase;
}
function enviarEstado() {
  if (!S.conexao) return;
  const p = S.partida, fase = faseNaTela();
  const pz = prazoAtual();
  const esc_ = p && p.fase === 'escaneamento' && fase === 'escaneamento';
  const estado = {
    fase, questao: p ? p.indice + 1 : 0, total: p ? p.rodadas.length : 0,
    placas: p ? p.placas : [], lidas: esc_ ? p.lidas() : [],
    // Pedido de 18/12: "Começar partida" também no celular, quando a preparação terminou.
    botao: p ? chaveBotaoPrincipal() : (podeComecarAgora() ? 'preparar.comecar' : null),
    prorrogar: !!(p && p.fase === 'questao' && fase === 'questao'),
    mais2: !!pz,
    // Tempo relativo: o relógio do celular pode estar diferente do PC.
    prazo: pz ? { tipo: pz.tipo, restMs: pz.restMs, durMs: pz.durMs, visivel: pz.visivel, pausado: pz.pausado } : null,
    // V3: switch do histórico de escolhas (P4) e tema.
    historico: S.histAlt, histDisponivel: histDisponivel(), tema: S.tema,
  };
  // V2-9 (aprovado 17/12): só o professor vê o celular. No escaneamento, o celular recebe a resposta certa
  // e os nomes, para escrever o nome sobre cada placa e pintar a cor do resultado.
  if (esc_) {
    estado.gabarito = p.rodada.gabarito;
    if (S.nomes.size) estado.nomes = Object.fromEntries(p.placas.filter(n => S.nomes.has(n)).map(n => [n, S.nomes.get(n)]));
  }
  S.conexao.enviarEstado(estado);
}
function receberLeituras(lista) {
  const p = S.partida;
  if (!p || p.fase !== 'escaneamento' || !Array.isArray(lista)) return;
  let mudou = false;
  for (const l of lista) if (l && p.registrarLeitura(+l.placa, l.letra, !!l.duvida)) mudou = true;
  if (mudou) { Som.tocar('leitura'); atualizarGradeLeitura(); enviarEstado(); }
}
// Sugestão 3: botão apertado no celular = o mesmo botão apertado no PC.
// O comando só vale se o PC ainda estiver no estado em que o celular apertou.
function receberComando(c) {
  const p = S.partida;
  if (!p) { if (c && c.acao === 'principal' && c.fase === 'preparando' && podeComecarAgora()) comecarPartida(); return; }
  if (!c || c.fase !== faseNaTela() || +c.questao !== p.indice + 1) return;
  if (c.acao === 'principal') acaoPrincipal();
  else if (c.acao === 'prorrogacao') prorrogar();
  else if (c.acao === 'mais2') maisTempo();
  else if (c.acao === 'historico') { S.histAlt = !!c.valor; desenharHistAlt(); enviarEstado(); }
}

// =====================================================================
// JOGO
// =====================================================================
function comecarPartida() {
  const b = S.banco; if (!b) return;
  const tu = turmaAtual();
  const placas = Turma.placasDaPartida(tu, nSemLista());
  const disp = questoesDisponiveis().length ? questoesDisponiveis() : b.questoes;
  const n = Math.max(1, Math.min(disp.length, +$('n-questoes').value || disp.length));
  const lista = $('k-embaralhar').checked ? embaralhar(disp) : disp;
  lerConfiguracao();
  S.nomes = Turma.nomesPorPlaca(tu);
  S.turmaNome = tu ? tu.nome : '';
  const tuInfo = tu || {};
  S.turmaInfo = { colegio: tuInfo.colegio || null, curso: tuInfo.curso || null, serie: tuInfo.serie || null };
  // Rodadas dinâmicas (V4-7): "O dobro ou nada" na última questão; as outras em questões sorteadas.
  const rodadas = [...($('k-dobro').checked ? ['dobro'] : []), ...RODADAS_SORTEADAS.filter(x => $('k-r-' + x).checked)];
  S.partida = new Partida({ banco: b, questoes: lista.slice(0, n), placas, historico: somarHistorico(S.historico), rodadas,
    metaTurma: Math.max(0.05, Math.min(1, (+S.cfg.meta_turma_pct || 80) / 100)) });
  if (S.partida.rodadasFora.length) toast(t('config.rodadaFora'), 7000);
  S.historicoGravado = false;
  S.fontes = sortearFontes(placas, S.tema);
  S.insigBase = partidasDaTurma();
  S.insig = calcularInsignias(S.insigBase); S.novas = [];
  S.histAlt = false;
  S.partida.iniciar();
  baixarImagens(placas);
  Som.tocarMusica();
  if ($('pop-celular').open) $('pop-celular').close();
  mostrarTela('jogo');
  entrarFase();
}

function desenharQuestao() {
  const p = S.partida, r = p.rodada;
  $('q-num').textContent = t('jogo.questaoDe', { n: p.indice + 1, total: p.rodadas.length });
  // Sugestão 6: selo de pontos com destaque proporcional à dificuldade (discreto).
  const selo = $('q-valor');
  selo.textContent = t('jogo.valor', { p: r.P.toLocaleString('pt-BR') });
  selo.style.setProperty('--nivel', nivelVisual(r.P));
  $('q-contexto').textContent = r.q.contexto; $('q-contexto').hidden = !r.q.contexto;
  $('q-comando').textContent = r.q.comando;
  const img = $('q-imagem');
  if (r.q.imagem) { img.src = r.q.imagem; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
  $('q-apos').textContent = r.q.apos_imagem || ''; $('q-apos').hidden = !r.q.apos_imagem;
  $('quadro').classList.toggle('dobro', !!r.especial);
  if (r.especial) $('quadro').dataset.especial = r.especial; else delete $('quadro').dataset.especial;
  if (r.especial) selo.textContent = textoRodada(r, 'selo');
  $('q-alternativas').innerHTML = p.alternativasNaTela().map(a => `<li data-letra="${a.letra}" data-original="${esc(a.original)}"><span class="letra">${a.letra}</span><span class="texto">${esc(a.texto)}</span><span class="hist" aria-hidden="true"></span></li>`).join('');
  $('quadro').scrollTop = 0;
  desenharHistAlt();
}

// P4 (V3): barras de escolha por alternativa, a partir dos relatórios carregados no início.
// Liga e desliga pelo switch do celular (começa desligado). ESCOLHA PROVISÓRIA de forma (proposta "b"):
// barra = esta turma; tracinho escuro = outras turmas; tracinho claro = outras séries;
// no Resultado, uma barra sólida a mais = esta partida.
function histDaQuestao() {
  const p = S.partida; if (!p || !p.rodada) return null;
  return escolhasHistoricas(historicoFiltrado(), p.rodada.q.id, { turma: S.turmaNome || null, serie: (S.turmaInfo || {}).serie || null });
}
function histDisponivel() {
  const p = S.partida; if (!p || !p.rodada || p.fase === 'fim') return false;
  return temEscolhas(histDaQuestao()) || p.fase === 'resultado';
}
function desenharHistAlt() {
  const p = S.partida, lista = $('q-alternativas'); if (!p || !p.rodada) return;
  const ligado = S.histAlt && histDisponivel();
  $('quadro').classList.toggle('com-hist', ligado);
  let leg = $('q-hist-legenda');
  if (!leg) { leg = document.createElement('p'); leg.id = 'q-hist-legenda'; leg.className = 'hist-legenda'; lista.after(leg); }
  leg.hidden = !ligado;
  if (!ligado) { for (const el of lista.querySelectorAll('.hist')) el.innerHTML = ''; return; }
  const h = histDaQuestao(), r = p.rodada, res = p.fase === 'resultado' ? r.resultado : null;
  const pc = x => x == null ? '' : Math.round(100 * x) + '%';
  for (const li of lista.children) {
    const orig = li.dataset.original, L = li.dataset.letra;
    const fT = fracao(h.estaTurma, orig), fO = fracao(h.outrasTurmas, orig), fS = fracao(h.outrasSeries, orig);
    const fP = res && res.respostas ? (res.porLetra[L].certeza + res.porLetra[L].duvida) / res.respostas : null;
    li.querySelector('.hist').innerHTML = `
      ${fP != null ? `<span class="h-partida" style="--f:${fP}"><b>${pc(fP)}</b></span>` : ''}
      <span class="h-turma" style="--f:${fT ?? 0}">${fT != null ? `<b>${pc(fT)}</b>` : ''}</span>
      ${fO != null ? `<i class="h-outras" style="--f:${fO}" title="${esc(t('jogo.hist.outrasTurmas'))} ${pc(fO)}"></i>` : ''}
      ${fS != null ? `<i class="h-series" style="--f:${fS}" title="${esc(t('jogo.hist.outrasSeries'))} ${pc(fS)}"></i>` : ''}`;
  }
  const partes = [];
  if (res) partes.push(`<span class="lg lg-partida"></span>${esc(t('jogo.hist.estaPartida'))}`);
  partes.push(`<span class="lg lg-turma"></span>${esc(t('jogo.hist.estaTurma', { n: h.estaTurma.total }))}`);
  if (h.outrasTurmas.total) partes.push(`<span class="lg lg-outras"></span>${esc(t('jogo.hist.outrasTurmasN', { n: h.outrasTurmas.total }))}`);
  if (h.outrasSeries.total) partes.push(`<span class="lg lg-series"></span>${esc(t('jogo.hist.outrasSeriesN', { n: h.outrasSeries.total }))}`);
  leg.innerHTML = partes.join(' · ');
  requestAnimationFrame(ajustarTamanho);
}

// Sugestão 6: estado "Apresentação da dificuldade e da capacidade da questão".
function desenharApresentacao() {
  const p = S.partida, r = p.rodada, nv = nivelVisual(r.P);
  $('a-num').textContent = t('jogo.apresentacao.questaoDe', { n: p.indice + 1, total: p.rodadas.length });
  const pts = $('a-pontos');
  pts.dataset.de = 0; pts.dataset.ate = r.P; pts.textContent = '0';
  $('apres').style.setProperty('--nivel', nv);
  $('a-pips').hidden = !r.nivel; // sem nível medido, cinco marcas vazias pareciam "muito fácil"
  $('a-pips').innerHTML = [1, 2, 3, 4, 5].map(k => `<span class="pip${r.nivel && k <= nv ? ' cheio' : ''}"></span>`).join('');
  $('a-nivel').textContent = r.nivel ? t('jogo.apresentacao.nivel', { nivel: t('niveis.' + r.nivel) }) : t('jogo.apresentacao.semNivel');
  const cod = r.q.capacidade, txt = cod ? p.capacidades[cod] : null;
  $('a-cap').textContent = cod ? (txt ? t('jogo.apresentacao.capacidade', { codigo: cod, texto: txt }) : t('jogo.apresentacao.capacidadeSoCodigo', { codigo: cod })) : t('jogo.apresentacao.semCapacidade');
  $('a-dobro').hidden = !r.especial;
  $('apres').classList.toggle('dobro', !!r.especial);
  if (r.especial) {
    $('apres').dataset.especial = r.especial;
    $('a-especial-titulo').textContent = textoRodada(r, 'titulo');
    $('a-especial-regra').textContent = textoRodada(r, 'regra');
  } else delete $('apres').dataset.especial;
  $('a-plateia').innerHTML = plateia(p.placas, { categoria: r.especial ? 'evento' : 'espera', ritmo: ritmoDaTurma(p.rodadas) });
  entrar($('apres'), S.voltando);
  const a = $('apres');
  animarContadores(a);
  Som.tocar(r.especial ? 'dobroOuNada' : 'apresentacao');
}
// Textos das rodadas dinâmicas, com bônus (metade dos pontos), meta e % de acertos.
function textoRodada(r, parte) {
  const P = r.P, res = r.resultado;
  return t(`jogo.rodadas.${r.especial}.${parte}`, {
    bonus: num(Math.round(P / 2)), ganha: num(3 * P), meta: Math.round(100 * (S.partida.metaTurma || 0.8)),
    pct: res && res.taxa != null ? Math.round(100 * res.taxa) : 0,
  });
}

// A questão nunca sai da tela: se não couber, a letra diminui até caber (mínimo 60%).
// Item 1 da consultoria (20/12): a questão mantém o mesmo tamanho em todos os estados. O espaço dela é
// sempre medido como na Questão (faixa pequena embaixo); no Escaneamento e no Resultado a faixa usa só
// o que sobra embaixo da questão, e o que não couber rola dentro da faixa, sem empurrar a questão.
// = altura mínima da faixa (--faixa-min no CSS): cabe a plateia em duas filas. Com a projeção por pessoa ligada, reserva mais uma linha.
const reservaFaixa = () => Math.max(108, innerWidth * 0.08) + (S.proj && (S.proj.acertou || S.proj.ganhos) ? Math.max(40, innerWidth * 0.03) : 0);
function ajustarTamanho() {
  const q = $('quadro'), p = S.partida;
  if (!q || !p || document.body.dataset.tela !== 'jogo' || q.hidden) return;
  const palco = q.parentElement, f = $('faixa');
  const comTempo = p.fase === 'questao' || p.fase === 'prorrogacao';
  palco.classList.toggle('faixa-embaixo', !comTempo);
  if (comTempo) S.reservaFaixa = Math.max(reservaFaixa(), f.offsetHeight);
  // O tamanho da letra é medido sempre com a mesma altura livre, para a questão ficar igual em todos os estados.
  const cs = getComputedStyle(palco);
  const livre = palco.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (parseFloat(cs.rowGap) || 0) - (S.reservaFaixa || reservaFaixa());
  q.style.maxHeight = Math.max(160, Math.floor(livre)) + 'px';
  let e = 1; q.style.setProperty('--escala', e);
  while (q.scrollHeight > q.clientHeight + 1 && e > 0.6) { e = Math.round((e - 0.05) * 100) / 100; q.style.setProperty('--escala', e); }
  if (comTempo) q.style.maxHeight = ''; // com tempo correndo, a moldura ocupa o resto da tela
  const certa = q.querySelector('li.certa'); if (certa) certa.scrollIntoView({ block: 'nearest' });
  paginarRolo();
}
// Lista do Resultado em páginas, de 4 em 4 segundos, sem ninguém precisar tocar em nada. Com o mouse em cima, a página espera.
function paginarRolo() {
  clearInterval(S.rolo);
  const el = $('rolo'), chip = el && el.querySelector('.chip'); if (!chip) return;
  el.style.height = ''; el.scrollTop = 0;
  const gap = parseFloat(getComputedStyle(el).rowGap) || 0, linha = chip.offsetHeight + gap;
  const cabem = Math.max(1, Math.floor((el.clientHeight + gap) / linha)), pagina = cabem * linha;
  const total = Math.ceil((el.scrollHeight + gap - 2) / pagina);
  $('rolo-pag').textContent = '';
  if (total < 2) return;
  el.style.height = pagina - gap + 'px';
  let i = 0;
  const pontos = () => { $('rolo-pag').textContent = Array.from({ length: total }, (_, k) => k === i ? '●' : '○').join(' '); };
  pontos();
  S.rolo = setInterval(() => {
    if (!el.isConnected) return clearInterval(S.rolo);
    if (el.matches(':hover')) return;
    i = (i + 1) % total; pontos();
    el.scrollTo({ top: i * pagina, behavior: reduzirMovimento.matches ? 'auto' : 'smooth' });
  }, 4000);
}

// ---------- prazo: barra em pavio, sem segundos ----------
// Questão (M4, 17/12): a barra aparece depois de "barra_espera_s" (1 min) e dura o resto do prazo (4 min dos 5).
// Ao acabar, a Questão passa para a Prorrogação (pavio mais vermelho). A prorrogação não encerra nada sozinha.
// O Escaneamento não tem tempo. O tempo é sempre automático (V2): "tempo manual" virou Pausar (M6).
// +2 min (M5): soma 2 minutos ao que falta; com a barra na tela, ela volta a ficar cheia.
// Mudar o prazo na engrenagem durante a questão (V2-6) soma a diferença ao que falta.
function iniciarTimer() { S.timer = { fase: S.partida.fase, inicio: Date.now(), extraMs: 0, pausadoEm: null, durMs: null }; document.body.classList.remove('pausado'); }
function prazoAtual() {
  const p = S.partida, tm = S.timer;
  if (!p || !tm || document.body.dataset.tela !== 'jogo' || tm.fase !== p.fase) return null;
  if (p.fase !== 'questao' && p.fase !== 'prorrogacao') return null;
  const agora = tm.pausadoEm ?? Date.now();
  const totalS = p.fase === 'questao' ? S.cfg.prazo_questao_s : S.cfg.prorrogacao_s;
  const fimEm = tm.inicio + totalS * 1000 + tm.extraMs;
  const restMs = fimEm - agora;
  let durMs = p.fase === 'questao' ? Math.max(1000, (totalS - Math.min(S.cfg.barra_espera_s ?? 60, totalS - 10)) * 1000) : totalS * 1000;
  if (tm.durMs) durMs = Math.max(durMs, tm.durMs);
  const visivel = p.fase === 'prorrogacao' || restMs <= durMs;
  return { tipo: p.fase, restMs, durMs, visivel, pausado: tm.pausadoEm != null, fracao: Math.max(0, Math.min(1, restMs / durMs)) };
}
function maisTempo() {
  const pz = prazoAtual(); if (!pz) return;
  if (pz.restMs < 0) S.timer.extraMs -= pz.restMs; // prorrogação já acabou: conta a partir de agora
  S.timer.extraMs += MAIS_MS;
  const novo = prazoAtual();
  if (pz.visivel) S.timer.durMs = Math.max(novo.durMs, novo.restMs); // barra volta a ficar cheia
  atualizarPrazo(true); enviarEstado(); Som.tocar('mais2');
  if (semMovimento()) toast(t('jogo.botoes.mais2Feito'), 2500); else mostrarEnergia();
}
// +2 min: a turma ganha energia (decidido em 20/12). A ola acontece só dentro da faixa, para não cobrir a questão.
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function mostrarEnergia() {
  for (const el of document.querySelectorAll('#faixa .energia')) el.remove();
  const el = document.createElement('div'); el.className = 'energia';
  el.innerHTML = `<b role="img" aria-label="${esc(t('jogo.botoes.mais2Feito'))}">${esc(t('jogo.botoes.mais2'))}</b>${plateia(S.partida.placas, { categoria: 'evento', situacao: 'mais_tempo' })}`;
  el.addEventListener('animationend', e => { if (e.target === el) el.remove(); });
  $('faixa').appendChild(el);
}
function alternarPausa() {
  const tm = S.timer, p = S.partida; if (!tm || !p || (p.fase !== 'questao' && p.fase !== 'prorrogacao')) return;
  if (tm.pausadoEm == null) tm.pausadoEm = Date.now();
  else { tm.extraMs += Date.now() - tm.pausadoEm; tm.pausadoEm = null; }
  document.body.classList.toggle('pausado', tm.pausadoEm != null);
  Som.tocar(tm.pausadoEm != null ? 'pausar' : 'despausar');
  desenharControles(); atualizarPrazo(true); enviarEstado();
}

function entrarFase() {
  const p = S.partida;
  if (p.fase === 'fim') return mostrarFim();
  const q = $('quadro'), emApres = p.fase === 'apresentacao';
  $('apres').hidden = !emApres; q.hidden = emApres; $('faixa').hidden = emApres;
  if (emApres) desenharApresentacao();
  if (p.fase === 'questao') {
    entrar(q, S.voltando);
    desenharQuestao();
  }
  q.dataset.fase = p.fase;
  document.body.dataset.fase = p.fase;
  for (const li of $('q-alternativas').children) li.classList.remove('certa', 'esmaecida');
  if (p.fase === 'resultado') {
    for (const li of $('q-alternativas').children) li.classList.add(li.dataset.letra === p.rodada.gabarito ? 'certa' : 'esmaecida');
    atualizarInsignias();
    const res = p.rodada.resultado, heroi = heroisDaQuestao(res, S.cfg.heroi);
    // Folhas de sprites grandes: só de quem pode aparecer grande em seguida, no momento de herói ou no pódio.
    baixarSprites([...(heroi ? heroi.placas : []), ...p.ranking().slice(0, 3).map(x => x.placa)], 'g');
    Som.tocar(res.respostas && res.acertos === res.respostas ? 'cemPorCento' : 'resultado');
    if (S.novas.length) setTimeout(() => Som.tocar('insignia'), 900);
  }
  if (p.fase === 'questao') Som.tocar('questao');
  if (p.fase === 'prorrogacao') Som.tocar('prorrogacao');
  if (p.fase === 'escaneamento') Som.tocar('escaneamento');
  if (p.fase !== 'apresentacao') desenharHistAlt();
  iniciarTimer();
  desenharFaixa();
  sincronizarWebcam();
  desenharControles();
  requestAnimationFrame(ajustarTamanho);
  enviarEstado();
}

// Botão principal (PC, celular, espaço ou Enter): muda o estado na hora e zera a barra que estiver correndo.
function chaveBotaoPrincipal() {
  const p = S.partida; if (!p) return null;
  if (document.body.dataset.tela === 'placar') return p.ultima ? 'jogo.botoes.verFinal' : 'jogo.botoes.proxima';
  return {
    apresentacao: 'jogo.botoes.mostrarQuestao', questao: 'jogo.botoes.escanear', prorrogacao: 'jogo.botoes.escanear',
    escaneamento: 'jogo.botoes.encerrarLeitura',
    resultado: S.placar ? 'jogo.botoes.verPlacar' : (p.ultima ? 'jogo.botoes.verFinal' : 'jogo.botoes.proxima'),
  }[p.fase] || null;
}
function acaoPrincipal() {
  const p = S.partida; if (!p || p.fase === 'fim') return;
  if (S.heroi) return fecharHeroi(); // o primeiro toque só adianta o placar
  if (document.body.dataset.tela === 'placar') { p.proxima(); mostrarTela('jogo'); return entrarFase(); }
  if (p.fase === 'resultado') {
    if (S.placar) return mostrarPlacar();
    p.proxima(); return entrarFase();
  }
  if (p.fase === 'escaneamento') S.rankingAntes = new Map(p.totais);
  p.avancar();
  entrarFase();
}
// Voltar (consultoria, item 12): desfaz o último avanço. Do Resultado, reabre a leitura e desfaz os pontos da questão.
function voltarFase() {
  const p = S.partida; if (!p || document.body.dataset.tela !== 'jogo' || !p.voltar()) return;
  S.voltando = true; entrarFase(); S.voltando = false;
}
// Insígnias da turma = relatórios carregados desta turma + esta partida até agora (V3).
function atualizarInsignias(completa = false) {
  const p = S.partida; if (!p) return;
  const agora = { ...p.resumoParaHistorico(S.turmaNome, S.turmaInfo), completa };
  const depois = calcularInsignias([...(S.insigBase || []), agora]);
  S.novas = novasInsignias(S.insig, depois);
  S.insig = depois;
}
function prorrogar() {
  const p = S.partida; if (!p || p.fase !== 'questao') return;
  p.prorrogar(); entrarFase();
}

function desenharFaixa() {
  const p = S.partida, f = $('faixa'), r = p.rodada;
  f.dataset.fase = p.fase;
  if (S.pavio) { S.pavio.parar(); S.pavio = null; }
  clearInterval(S.rolo);
  if (p.fase === 'questao' || p.fase === 'prorrogacao') {
    f.innerHTML = `<p class="faixa-texto" id="faixa-texto"></p><div class="prazo" id="prazo" hidden><canvas class="pavio" id="pavio" aria-hidden="true"></canvas></div>`;
    S.pavio = new Pavio($('pavio'));
    atualizarPrazo(true);
  } else if (p.fase === 'escaneamento') {
    // Consultoria 2: plateia da turma. Cada placa é uma base com número; quando ela é lida, o boneco pula na base.
    // Quem falta se vê pelo número das bases vazias; os nomes continuam aparecendo quando faltam poucos.
    f.innerHTML = `<div class="barra leitura cheia" id="barra-lidas" aria-hidden="true"><div class="barra-cheia" style="--alvo:0%"></div></div>
      <div class="faixa-leitura"><div><p class="faixa-texto forte">${esc(t('jogo.faixa.escaneamento'))}</p><span class="lidas grande" id="lidas"></span></div>${plateia(p.placas, { presentes: new Set(p.lidas()), categoria: 'ausencia' })}</div>
      <p class="faltam" id="faltam"></p>`;
    atualizarGradeLeitura();
  } else if (p.fase === 'resultado') {
    const res = r.resultado;
    // Consultoria 2: a letra certa já está marcada na questão; a faixa mostra o número da turma, fora da barra e sem perder contraste.
    const pc = res.respostas ? Math.round(100 * res.acertos / res.respostas) : 0, semResposta = p.placas.length - res.respostas;
    const partes = [t('jogo.faixa.deRespostas', { acertos: res.acertos, respostas: res.respostas }), ...(semResposta ? [tn('jogo.faixa.semResposta', semResposta)] : [])];
    // O que aparece por pessoa (rodada especial, insígnias novas, quem acertou, pontos) vai numa lista só, em páginas:
    // a frase do alto nunca sai da faixa e a questão não encolhe por causa da lista.
    const itens = [];
    if (res.especial) {
      const e = res.especial;
      itens.push(`<p class="frase${e.aconteceu ? ' aconteceu' : ''}" data-especial="${e.tipo}">${esc(textoRodada(r, e.aconteceu ? 'sim' : 'nao'))}</p>`);
      if (e.tipo === 'duplas') for (const d of [...e.duplas].sort((a, b) => !!b.premiada - !!a.premiada)) itens.push(`<span class="chip dupla${d.premiada ? ' certo' : ''}">${d.placas.map(x => nomeHTML(x)).join(' <i class="dupla-e">+</i> ')}${d.premiada ? ` <b>+${e.bonus.toLocaleString('pt-BR')}</b>` : ''}</span>`);
    }
    for (const x of S.novas) itens.push(`<span class="chip insig-nova${TEMPORARIAS.has(x.tipo) ? ' temporaria' : ''}">${icone(x.tipo)} ${nomeHTML(x.placa, true)} <small>${esc(t('insignias.' + x.tipo + '.nome'))}</small></span>`);
    if (S.proj.acertou || S.proj.ganhos) {
      const linhas = res.linhas.filter(l => (S.proj.acertou && l.correta) || (S.proj.ganhos && (l.delta !== 0 || l.piscar))).sort((a, b) => !!b.correta - !!a.correta);
      for (const l of linhas) {
        const pontos = S.proj.ganhos ? ` <b>${l.delta > 0 ? '+' : ''}${l.delta.toLocaleString('pt-BR')}</b>` : '';
        itens.push(`<span class="chip ${l.correta ? 'certo' : 'perdeu'}${l.piscar ? ' piscar' : ''}">${retrato(l.placa, l.correta ? 'ganho' : 'perda')}${nomeHTML(l.placa)}${S.proj.acertou && l.correta && l.duvida ? ' <i class="duvida-marca">?</i>' : ''}${pontos}</span>`);
      }
    }
    let h = `<div class="faixa-linha"><p class="faixa-texto forte">${S.proj.pct ? `<b class="numerao">${pc}%</b> ${esc(t('jogo.faixa.acertaram'))} <small>${esc(partes.join(' · '))}</small>` : esc(t('jogo.faixa.respostaCerta', { letra: r.gabarito }))}</p>
      <span class="rolo-pag" id="rolo-pag" aria-hidden="true"></span>
      <p class="total-turma"><b data-de="0" data-ate="${res.pontosTurma}" data-sinal="1">0</b> ${esc(t('jogo.faixa.pontosTurmaCurto'))}</p></div>`;
    if (itens.length) h += `<div class="rolo" id="rolo">${itens.join('')}</div>`;
    else if (S.proj.pct) h += `<div class="barra fina" aria-hidden="true"><div class="barra-cheia" style="--alvo:${pc}%"></div></div>`;
    f.innerHTML = h;
    requestAnimationFrame(() => f.querySelector('.barra')?.classList.add('cheia'));
    requestAnimationFrame(ajustarTamanho);
    animarContadores(f);
  }
}

// Atualiza a barra do prazo. Avisa o celular quando a barra aparece ou some.
function atualizarPrazo(forcar = false) {
  const p = S.partida, caixa = $('prazo'), txt = $('faixa-texto');
  if (!caixa) return;
  const pz = prazoAtual();
  let visivel = false, fracao = 1, chave = 'jogo.faixa.questao';
  if (pz) {
    visivel = pz.visivel; fracao = pz.fracao;
    if (pz.tipo === 'questao' && visivel) chave = 'jogo.faixa.barra';
    if (pz.tipo === 'prorrogacao') chave = pz.restMs > 0 ? 'jogo.faixa.prorrogacao' : 'jogo.faixa.prorrogacaoFim';
    if (pz.pausado) chave = 'jogo.faixa.pausado';
  }
  const mudou = caixa.hidden === visivel;
  caixa.hidden = !visivel;
  caixa.classList.toggle('prorrogacao', p.fase === 'prorrogacao');
  caixa.classList.toggle('acabou', p.fase === 'prorrogacao' && fracao <= 0);
  if (S.pavio) S.pavio.definir({ fracao, tipo: p.fase === 'prorrogacao' ? 'prorrogacao' : 'questao', pausado: !!(pz && pz.pausado), restMs: pz ? pz.restMs : null });
  if (forcar || txt.dataset.chave !== chave) { txt.dataset.chave = chave; txt.textContent = t(chave); txt.classList.toggle('forte', visivel || chave === 'jogo.faixa.pausado'); }
  if (mudou && !forcar) { enviarEstado(); if (visivel && pz && pz.tipo === 'questao') Som.tocar('barra'); }
  return mudou;
}

// Escaneamento sem tempo (aprovado 17/12): contador "12 de 37" com barra de progresso (item 1, 20/12);
// quando faltam poucos (config "faltantes_em_lista"), a faixa escreve os nomes de quem falta.
function atualizarGradeLeitura() {
  const p = S.partida, barra = $('barra-lidas'); if (!barra || p.fase !== 'escaneamento') return;
  const lidas = new Set(p.lidas()), total = p.placas.length;
  $('lidas').textContent = t('jogo.faixa.lidas', { n: lidas.size, total });
  barra.firstElementChild.style.setProperty('--alvo', (total ? Math.round(100 * lidas.size / total) : 0) + '%');
  for (const el of document.querySelectorAll('#faixa .boneco.vazia')) { const n = +el.dataset.placa; if (lidas.has(n)) el.outerHTML = boneco(n, { categoria: 'confirmacao' }); }
  const faltam = p.placas.filter(n => !lidas.has(n));
  $('faltam').textContent = faltam.length && faltam.length <= (S.cfg.faltantes_em_lista ?? 8) && lidas.size
    ? t('jogo.faixa.faltam', { nomes: faltam.map(rotuloPlaca).join(', ') }) : '';
}

function tique() {
  const p = S.partida; if (!p || p.fase === 'fim' || document.body.dataset.tela !== 'jogo') return;
  if (p.fase === 'questao' || p.fase === 'prorrogacao') {
    atualizarPrazo();
    const pz = prazoAtual();
    if (pz && pz.tipo === 'questao' && !pz.pausado && pz.restMs <= 0) prorrogar();
  }
}

function desenharControles() {
  const p = S.partida, comTempo = p.fase === 'questao' || p.fase === 'prorrogacao';
  const pausado = !!(S.timer && S.timer.pausadoEm != null);
  rotular('b-principal', t(chaveBotaoPrincipal()));
  const antes = p.faseAnterior(), voltar = $('b-voltar');
  voltar.hidden = !antes;
  if (antes) { voltar.innerHTML = `${SETA_VOLTAR}<span>${esc(t(p.fase === 'resultado' ? 'jogo.botoes.voltarPara.escaneamento' : 'jogo.botoes.voltar'))}</span>`; voltar.title = t('jogo.botoes.voltarPara.' + antes); voltar.setAttribute('aria-label', voltar.title); }
  $('b-prorrogar').hidden = p.fase !== 'questao';
  $('b-pausar').hidden = true; // escondido a pedido do usuário (18/12): o +2 min já cobre o caso; o código da pausa fica para voltar se precisar
  $('b-pausar').setAttribute('aria-pressed', pausado ? 'true' : 'false');
  $('b-pausar').querySelector('.ico').textContent = pausado ? '▶' : '❚❚';
  $('b-pausar').querySelector('.rot').textContent = t(pausado ? 'jogo.botoes.despausar' : 'jogo.botoes.pausar');
  $('b-mais2').hidden = !comTempo;
  $('b-simular').hidden = !(S.modoTeste && p.fase === 'escaneamento');
}

function simularLeituras() {
  const p = S.partida; if (!p || p.fase !== 'escaneamento') return;
  const L = ['A', 'B', 'C', 'D'];
  for (const placa of p.placas) {
    if (Math.random() < 0.12) continue; // alguns ficam sem placa lida
    setTimeout(() => {
      const letra = Math.random() < 0.6 ? p.rodada.gabarito : L[Math.floor(Math.random() * 4)];
      receberLeituras([{ placa, letra, duvida: Math.random() < 0.3 }]);
    }, Math.random() * 2500);
  }
}

// ---------- engrenagem na partida (V2-6): os mesmos campos do passo 5 ----------
function abrirEngrenagem() {
  $('lugar-config-dialogo').appendChild($('form-config'));
  const naPartida = !!S.partida && S.partida.fase !== 'fim';
  for (const el of camposDaPartida()) el.disabled = naPartida;
  // Na partida, só o que serve naquele momento, nesta ordem: som, projeção, tempo, encerrar (consultoria, item 14).
  $('config').classList.toggle('na-partida', naPartida);
  if (naPartida) $('form-config').append($('sec-som'), $('sec-projecao'), $('sec-partida'));
  for (const id of ['sec-som', 'sec-projecao', 'sec-partida']) $(id).open = naPartida && id !== 'sec-partida';
  $('b-encerrar').hidden = !naPartida;
  $('config').showModal(); $('config').scrollTop = 0;
}
function aoMudarConfig() {
  lerConfiguracao();
  const p = S.partida;
  if (!p || p.fase === 'fim' || document.body.dataset.tela !== 'jogo') { if (document.body.dataset.tela === 'placar') rotular('b-placar-seguir', t(chaveBotaoPrincipal())); return; }
  if (p.fase === 'resultado') desenharFaixa();
  if (p.fase === 'escaneamento') atualizarGradeLeitura();
  if (p.fase === 'questao' || p.fase === 'prorrogacao') atualizarPrazo(true);
  desenharControles(); enviarEstado();
}

// =====================================================================
// PLACAR ENTRE QUESTÕES E RANKING FINAL
// =====================================================================
// 20/12: no ranking final (pódio e lista) não há empate: o desempate está em Partida.ranking()
// (acertos, acertos com certeza, placa). No placar entre questões, quem tem os mesmos pontos divide a posição.
function rankingComPosicao(semEmpate = false) {
  let pos = 0, ult = null;
  return S.partida.ranking().map((x, i) => {
    if (semEmpate || x.total !== ult) { pos = i + 1; ult = x.total; }
    return { ...x, pos };
  });
}
// Sem pontos, sem posição: "20º" repetido em 19 linhas não dizia nada (consultoria 2).
const posTxt = x => x.total > 0 ? x.pos + 'º' : '–';
// Quem subiu de posição desde o placar anterior.
const subiuHTML = x => x.subiu > 0 ? `<span class="subiu" title="${esc(t('placar.subiu', { n: x.subiu }))}">▲${x.subiu}</span>` : '';
function itemRanking(x, de, extra = '') {
  return `<li class="${x.pos <= 3 && x.total > 0 ? 'top' + x.pos : ''}" ${extra}><span class="pos">${posTxt(x)}</span>${retrato(x.placa)}<span class="quem">${nomeHTML(x.placa)}${subiuHTML(x)}${insigHTML(x.placa)}</span><b class="pts" data-de="${de}" data-ate="${x.total}">${x.total.toLocaleString('pt-BR')}</b></li>`;
}
// Lista compacta em colunas lidas de cima para baixo (item 2, 20/12). Escolhe o menor número de colunas
// em que todos cabem na altura livre: até 3 colunas na letra normal; depois letra menor e até 4 colunas
// (com 4 colunas na letra normal os nomes longos seriam cortados); se nem assim couber, a lista rola.
function listaEmColunas(el, itens, de) {
  el.innerHTML = itens.map(x => itemRanking(x, de(x))).join('');
  el.hidden = !itens.length;
  ajustarColunas(el);
}
function ajustarColunas(el) {
  const n = el.children.length;
  el.classList.remove('compacta', 'nomes-em-2', 'sem-rosto', 'justa');
  if (!n || el.hidden) return;
  const caber = maxCols => {
    el.style.setProperty('--colunas', 1); el.style.setProperty('--linhas', n);
    const alt = el.clientHeight, gap = parseFloat(getComputedStyle(el).rowGap) || 0, hLi = el.firstElementChild.offsetHeight + gap;
    const porColuna = Math.max(1, Math.floor((alt + gap) / hLi));
    const cols = Math.min(maxCols, Math.max(1, Math.ceil(n / porColuna)));
    el.style.setProperty('--colunas', cols);
    el.style.setProperty('--linhas', Math.ceil(n / cols));
    return n <= porColuna * maxCols;
  };
  if (!caber(3)) { el.classList.add('compacta'); caber(4); }
  ajustarNomes(el, '.quem');
}
function listaRanking(elTop, elResto, antes) {
  const rk = rankingComPosicao(), de = x => antes ? (antes.get(x.placa) ?? 0) : x.total;
  // Posição antes desta questão, com a mesma regra (empatados dividem a posição); sem pontos antes, não há subida.
  if (antes) for (const x of rk) { const a = de(x); x.subiu = a > 0 ? 1 + [...antes.values()].filter(v => v > a).length - x.pos : 0; }
  const linhaDe = new Map(((S.partida.rodada || {}).resultado || { linhas: [] }).linhas.map(l => [l.placa, l]));
  const ritmo = ritmoDaTurma(S.partida.rodadas), comInsignia = new Set(S.novas.map(x => x.placa));
  // Quem errou com certeza tomba e levanta; com dúvida, só reage quem tem efeito do tema (não perdeu pontos).
  const reacao = (x, i) => {
    const l = linhaDe.get(x.placa), { vel = 0, freou = false } = ritmo.get(x.placa) || {}, situacao = situacaoNoPlacar(l, { insignia: comInsignia.has(x.placa), freou });
    const o = { situacao, i, vel }, forca = l && l.duvida ? 1 : 2;
    if (situacao === 'conquista') Object.assign(o, { categoria: 'conquista', vel: 0 });
    else if (situacao.startsWith('acertou')) Object.assign(o, { categoria: 'ganho', forca, pulo: sortearPulo(x.placa) });
    else if (situacao === 'errou_certeza' || (situacao === 'errou_duvida' && efeitoDe(x.placa, situacao))) Object.assign(o, { categoria: 'perda', forca });
    else o.freou = freou;
    return boneco(x.placa, o) + avisoDe(x.placa, situacao);
  };
  const top = rk.slice(0, 5);
  elTop.style.setProperty('--n', top.length);
  elTop.innerHTML = top.map((x, i) => `<li class="${x.pos <= 3 && x.total > 0 ? 'top' + x.pos : ''}">${reacao(x, i)}<span class="pos">${posTxt(x)}</span><b class="pts" data-de="${de(x)}" data-ate="${x.total}">${x.total.toLocaleString('pt-BR')}</b><span class="quem">${nomeHTML(x.placa)}${subiuHTML(x)}${insigHTML(x.placa)}</span></li>`).join('');
  listaEmColunas(elResto, rk.slice(5), de);
  animarContadores(elTop); animarContadores(elResto);
}
function mostrarPlacar() {
  mostrarTela('placar');
  if (!mostrarHeroi()) entrarPlacar();
  rotular('b-placar-seguir', t(chaveBotaoPrincipal()));
  enviarEstado();
}

function entrarPlacar() {
  listaRanking($('placar-top'), $('placar-lista'), S.rankingAntes);
  Som.tocar('placar');
}
// Momento de herói (decidido em 20/12): só uma pessoa acertou, ou quase ninguém. O boneco aparece grande, com o bordão
// (config/personagens.json), por 2,5 s; clique, espaço ou o botão do celular adiantam. Uma vez por questão.
const HEROI_MS = 2500;
function mostrarHeroi() {
  const r = S.partida.rodada, h = heroisDaQuestao(r.resultado, S.cfg.heroi), chave = h && h.placas.join();
  if (!h || r.heroiVisto === chave) return false;
  r.heroiVisto = chave;
  const el = $('heroi');
  el.innerHTML = `<h2 class="heroi-titulo">${esc(t('placar.heroi.' + h.tipo))}</h2><ul class="heroi-fila" data-n="${h.placas.length}">` + h.placas.map(p => {
    const b = bordaoDe(p);
    return `<li>${boneco(p, { categoria: 'conquista', grande: true, atraso: 0 })}${b ? `<span class="balao">${esc(b)}</span>` : ''}<span class="heroi-nome">${nomeHTML(p, true)}</span></li>`;
  }).join('') + '</ul>';
  $('placar-top').innerHTML = ''; $('placar-lista').innerHTML = '';
  el.classList.remove('saindo'); el.hidden = false;
  Som.tocar('heroi');
  S.heroi = setTimeout(fecharHeroi, HEROI_MS);
  return true;
}
function fecharHeroi() {
  if (!S.heroi) return;
  clearTimeout(S.heroi); S.heroi = null;
  const el = $('heroi'); el.classList.add('saindo'); setTimeout(() => { if (!S.heroi) el.hidden = true; }, 200);
  if (document.body.dataset.tela === 'placar') entrarPlacar();
}

// Ranking final com mais apelo que o placar (pedido de 17/12): pódio para os 3 primeiros lugares,
// revelado do 3º para o 1º, pontos subindo, brilho no 1º lugar. O resto aparece embaixo, depois.
// Com "reduzir movimento", tudo aparece de uma vez.
// Item 7 (20/12): só sobe ao pódio quem fez pontos; empatados dividem o mesmo degrau (até 4 nomes por degrau;
// os outros empatados ficam na lista de baixo); o degrau é o do lugar (2º à esquerda, 1º no meio, 3º à direita).
const NOMES_POR_DEGRAU = 4;
function desenharPodio() {
  const rk = rankingComPosicao(true);
  const grupos = new Map(); // lugar (1, 2 ou 3) -> estudantes nesse lugar, com pontos
  for (const x of rk) if (x.total > 0 && x.pos <= 3) { if (!grupos.has(x.pos)) grupos.set(x.pos, []); grupos.get(x.pos).push(x); }
  const atrasoPorLugar = { 1: 2400, 2: 1300, 3: 300 };
  $('podio').hidden = !grupos.size;
  $('podio').innerHTML = [2, 1, 3].map(lugar => {
    const g = grupos.get(lugar);
    if (!g) return `<div class="degrau vazio alto${lugar}" aria-hidden="true"></div>`;
    const mostrar = g.slice(0, NOMES_POR_DEGRAU), atraso = atrasoPorLugar[lugar];
    const brilho = lugar === 1 ? '<span class="faiscas" aria-hidden="true">' + Array.from({ length: 10 }, (_, k) => `<i style="--k:${k}"></i>`).join('') + '</span>' : '';
    return `<div class="degrau alto${lugar} lugar${lugar}${mostrar.length > 1 ? ' empate n' + mostrar.length : ''}" style="--atraso:${atraso}ms">
      ${brilho}
      <div class="podio-bonecos">${mostrar.map(x => boneco(x.placa, { categoria: 'conquista', extra: 'grande', grande: true, atraso: atraso + 150 })).join('')}</div>
      <div class="podio-bloco"><span class="podio-lugar">${esc(t('fim.lugar', { n: lugar }))}</span>
        <ul class="podio-nomes">${mostrar.map(x => `<li><span class="podio-nome">${nomeHTML(x.placa, true)}</span>${insigHTML(x.placa)}</li>`).join('')}</ul>
        <p class="podio-pts"><b data-de="0" data-ate="${g[0].total}" data-atraso="${atraso + 300}">0</b></p></div>
    </div>`;
  }).join('');
  const topo = rk.filter(x => x.total > 0).slice(0, 4), empate = topo.some((x, i) => i && x.total === topo[i - 1].total);
  $('fim-desempate').hidden = !empate; $('fim-desempate').textContent = empate ? t('fim.desempate') : '';
  S.rankingFinal = rk;
  mudarVista(grupos.size ? 'podio' : 'lista');
  animarContadores($('podio'));
}
// Pódio e turma toda são duas vistas (consultoria 2): juntos, a lista ficava com letra de 15 px no projetor.
function mudarVista(vista) {
  const tela = $('tela-fim'); tela.dataset.vista = vista;
  const temPodio = !!$('podio').innerHTML.includes('lugar1');
  $('b-vista').hidden = !temPodio;
  $('b-vista').textContent = t(vista === 'podio' ? 'fim.verTodos' : 'fim.verPodio');
  $('fim-lista').hidden = vista !== 'lista';
  if (vista === 'lista') { listaEmColunas($('fim-lista'), S.rankingFinal, x => x.total); entrar($('fim-lista')); }
}
// O aviso "o app não guarda nada" faz parte do botão do relatório: sinal de pendente até baixar o PDF.
function desenharBotaoRelatorio() {
  const btn = $('b-pdf'), ok = !!S.relatorioBaixado;
  btn.classList.toggle('pendente', !ok);
  btn.querySelector('.rot').textContent = t(ok ? 'fim.baixado' : 'fim.baixarPdf');
  btn.title = ok ? '' : t('fim.lembrete');
  $('fim-aviso').textContent = ok ? '' : t('fim.lembrete');
}
function mostrarFim() {
  const p = S.partida;
  Som.pararMusica();
  mostrarTela('fim');
  if (!S.historicoGravado) { S.historico.push(p.resumoParaHistorico(S.turmaNome, S.turmaInfo)); S.historicoGravado = true; S.relatorioBaixado = false; }
  atualizarInsignias(true);
  Som.tocar('podio');
  if (S.pavio) { S.pavio.parar(); S.pavio = null; }
  document.body.classList.remove('pausado');
  const feitas = p.rodadas.filter(r => r.resultado).length;
  $('fim-resumo').textContent = t('fim.resumo', { questoes: feitas, total: p.totalTurma().toLocaleString('pt-BR') });
  desenharBotaoRelatorio();
  desenharPodio();
  enviarEstado();
}
// M8 (17/12): "relatório de fim de partida + banco resumido + turma resumida", com data, hora e minuto.
function nomeBaseArquivo() {
  const d = new Date(S.partida.inicio), z = n => String(n).padStart(2, '0');
  const quando = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}h${z(d.getMinutes())}`;
  return [nomeArquivoSeguro(t('fim.arquivo')), nomeArquivoSeguro(S.partida.banco.titulo, 24), nomeArquivoSeguro(S.turmaNome, 16), quando].filter(Boolean).join('_');
}
async function baixarPDF() {
  const btn = $('b-pdf'); btn.disabled = true; btn.querySelector('.rot').textContent = t('fim.gerando');
  try {
    const { gerarPDF } = await import('./pdf.js');
    const rel = calcularRelatorios(S.partida, S.nomes);
    const cs = getComputedStyle(document.documentElement);
    const cor = n => cs.getPropertyValue(n).trim();
    const bytes = await gerarPDF({ partida: S.partida, rel, historico: S.historico, t, turmaNome: S.turmaNome, escola: S.turmaInfo || {},
      cores: { texto: cor('--pdf-texto'), titulo: cor('--pdf-titulo'), linha: cor('--pdf-linha'), fundoCab: cor('--pdf-fundo-cabecalho') } });
    baixar(nomeBaseArquivo() + '.pdf', bytes, 'application/pdf');
    S.relatorioBaixado = true;
  } catch (e) { console.error(e); toast(t('erros.pdf'), 7000); }
  btn.disabled = false; desenharBotaoRelatorio();
}
function baixarCSV() {
  const rel = calcularRelatorios(S.partida, S.nomes);
  baixar(nomeBaseArquivo() + '.csv', csvPorAluno(rel, t), 'text/csv;charset=utf-8');
}

// =====================================================================
// LIGAÇÕES
// =====================================================================
function ligar() {
  // Barra de passos: volta para qualquer passo já alcançado.
  $('passos').addEventListener('click', e => { const b = e.target.closest('[data-ir]'); if (b && !b.disabled) irPasso(+b.dataset.ir); });

  // Página inicial: "Importar do SISBIA" abre a preparação; "Criar perguntas" abre o editor de perguntas próprias.
  $('p-sisbia').addEventListener('click', () => { mostrarTela('preparar'); irPasso(S.banco ? S.passo : 1); });
  const abrirMinhasPerguntas = arquivo => {
    mostrarTela('criar');
    return abrirCriar({
      cursos: [...new Set([...(S.cursosTodos || []), ...S.escolas.colegios.flatMap(c => c.cursos)])].sort((a, b) => a.localeCompare(b, 'pt-BR')),
      rioVerde: [...new Set(S.escolas.colegios.flatMap(c => c.cursos))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
      toast,
      // "Jogar com estas perguntas": abre o banco no quiz e segue para a Turma (passo 2).
      aoJogar: json => { S.bancoSemPalavras = false; mostrarTela('preparar'); abrirBancoDeTexto(json); },
    }, arquivo);
  };
  $('p-criar').addEventListener('click', () => abrirMinhasPerguntas());
  // Arrastar um arquivo na página inicial (pedido 18/12): o PDF do banco abre nas perguntas dele.
  // Escolha de Claude: um PDF sem banco nem relatório dentro é tratado como avaliação do SISBIA (vai para o passo 1).
  const inicio = $('tela-inicio');
  inicio.addEventListener('dragover', e => { e.preventDefault(); $('p-criar').classList.add('sobre'); });
  inicio.addEventListener('dragleave', e => { if (!inicio.contains(e.relatedTarget)) $('p-criar').classList.remove('sobre'); });
  inicio.addEventListener('drop', async e => {
    e.preventDefault(); $('p-criar').classList.remove('sobre');
    const f = e.dataTransfer.files[0]; if (!f) return;
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
      const [{ lerAnexos, NOME_ANEXO }, { NOME_ANEXO_BANCO }] = await Promise.all([import('./pdf.js'), import('./pdf-banco.js')]);
      let nomes = []; try { nomes = (await lerAnexos(new Uint8Array(await f.arrayBuffer()))).map(a => a.nome); } catch (err) { /* PDF sem anexos */ }
      if (!nomes.includes(NOME_ANEXO_BANCO) && !nomes.includes(NOME_ANEXO)) { mostrarTela('preparar'); irPasso(1); abrirPdfDoSisbia(f); return; }
    }
    abrirMinhasPerguntas(f);
  });
  ligarCriar();
  for (const b of document.querySelectorAll('.b-inicio')) b.addEventListener('click', () => mostrarTela('inicio'));

  // Passo 1: banco
  $('f-arquivos').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; abrirArquivosPasso1(fs); });
  // A janela inteira do passo 1 aceita os arquivos: errar a caixa não abre mais o PDF no navegador.
  const zona = $('zona-arquivos'), passo1 = document.querySelector('.passo[data-passo="1"]');
  passo1.addEventListener('dragover', e => { e.preventDefault(); zona.classList.add('sobre'); });
  passo1.addEventListener('dragleave', e => { if (!passo1.contains(e.relatedTarget)) zona.classList.remove('sobre'); });
  passo1.addEventListener('drop', e => { e.preventDefault(); zona.classList.remove('sobre'); abrirArquivosPasso1(e.dataTransfer.files); });
  $('lista-arquivos').addEventListener('click', e => { const b = e.target.closest('[data-tirar]'); if (b) tirarArquivo(b.dataset.tirar); });
  $('b-alertas').addEventListener('click', abrirAlertas);
  $('al-incluir').addEventListener('click', incluirAlerta);
  $('al-anterior').addEventListener('click', () => { A.i--; desenharAlerta(); });
  $('al-proxima').addEventListener('click', () => { A.i++; desenharAlerta(); });
  $('b-exemplo').addEventListener('click', async () => { S.bancoSemPalavras = false; abrirBancoDeTexto(await (await fetch('exemplo/banco-exemplo.json')).text()); });
  $('b-banco-seguir').addEventListener('click', () => irPasso(2));
  // Passo 2: turma
  $('turma-lista-salvas').addEventListener('change', e => { if (e.target.name === 'turma') { S.turmas.atual = e.target.value; S.alcancado = Math.min(S.alcancado, 2); desenharMembros(); desenharPassos(); } });
  $('turma-lista-salvas').addEventListener('dblclick', e => { if (e.target.closest('.opcao-turma')) seguirTurma(); });
  $('b-turma-outra').addEventListener('click', e => mudarModoTurma(e.currentTarget.dataset.modo));
  $('b-turma-sem-lista').addEventListener('click', e => mudarModoTurma(e.currentTarget.dataset.modo));
  $('b-turma-editar').addEventListener('click', () => mudarModoTurma('editar'));
  $('b-turma-seguir').addEventListener('click', seguirTurma);
  for (const b of document.querySelectorAll('.momento')) b.addEventListener('click', () => irMomento(+b.dataset.momento));
  $('t-nomes').addEventListener('input', contarNomes);
  $('n-placas').addEventListener('input', () => { S.alcancado = Math.min(S.alcancado, 2); desenharPassos(); });
  confirmarDuplo($('t-apagar'), () => {
    S.turmas.turmas = S.turmas.turmas.filter(x => x.nome !== S.turmas.atual);
    S.turmas.atual = null; Turma.salvarTurmas(S.turmas); toast(t('turma.apagada'));
    mudarModoTurma(S.turmas.turmas.length ? 'salva' : 'nova');
  });
  confirmarDuplo($('t-apagar-tudo'), () => {
    Turma.apagarTudo(); S.turmas = Turma.carregarTurmas(); toast(t('turma.tudoApagado')); mudarModoTurma('nova');
  });
  // Passo 3: já jogou? Sem relatório, pula o resumo e vai direto para a configuração.
  $('f-historico').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) abrirHistorico(fs); });
  $('b-historico-seguir').addEventListener('click', () => {
    if (!S.historico.length) { S.historicoPulado = true; S.alcancado = Math.max(S.alcancado, 4); irPasso(5); }
    else irPasso(4);
  });
  confirmarDuplo($('b-limpar-historico'), () => { S.historico = []; S.turmasFora.clear(); desenharPreparar(); });
  $('filtro-turmas').addEventListener('change', e => {
    const k = e.target.dataset.turma; if (k == null) return;
    if (e.target.checked) S.turmasFora.delete(k); else S.turmasFora.add(k);
    S.alcancado = Math.min(S.alcancado, 3); desenharPassos();
  });
  // Passo 4: resumo
  $('b-resumo-seguir').addEventListener('click', () => irPasso(5));
  // Passo 5: configuração
  $('b-config-seguir').addEventListener('click', () => { lerConfiguracao(); desenharPassoPlacas.aberto = false; irPasso(6); });
  $('lista-niveis').addEventListener('change', e => { if (e.target.dataset.nivel) mudarNivel(e.target); });
  $('n-questoes').addEventListener('input', e => { e.target.dataset.mexeu = '1'; $('o-questoes').textContent = e.target.value; resumirConfiguracao(); });
  for (const w of document.querySelectorAll('.tempo')) w.addEventListener('click', e => {
    const r = e.target.closest('.rapido'), b = e.target.closest('.btn-tempo');
    if (r) mudarTempo(w, +r.dataset.valor);
    else if (b) mudarTempo(w, +$(w.dataset.alvo).value + +b.dataset.passo);
  });
  $('t-colegio').addEventListener('change', () => preencherEscolas());
  $('curso-lista').addEventListener('click', e => {
    const op = e.target.closest('.curso-op');
    if (op) { $('t-curso').value = op.dataset.curso; S.trocandoCurso = S.cursosAbertos = false; S.cursosFiltro = ''; desenharCursos(); return; }
    if (e.target.closest('#b-curso-trocar')) { S.trocandoCurso = true; desenharCursos(); return; }
    if (e.target.closest('#b-cursos-mais')) {
      S.cursosAbertos = !S.cursosAbertos; S.cursosFiltro = ''; desenharCursos();
      if (S.cursosAbertos) $('t-curso-filtro').focus();
    }
  });
  $('curso-lista').addEventListener('input', e => { if (e.target.id === 't-curso-filtro') { S.cursosFiltro = e.target.value; desenharCursos(); } });
  $('form-config').addEventListener('change', aoMudarConfig);
  $('mesa-som').addEventListener('input', e => { const c = e.target.dataset.vol; if (c) { Som.mudarVolume(c, e.target.value / 100); desenharVolumes(); } });
  $('mesa-som').addEventListener('change', e => { const c = e.target.dataset.vol; if (c) Som.tocar(c === 'comemoracao' ? 'cemPorCento' : 'resultado'); });
  $('k-sons').addEventListener('change', desenharVolumes);
  $('form-config').addEventListener('input', e => { if (e.target.type === 'number') aoMudarConfig(); });
  // Passo 6: entrega das placas
  $('t-lista').addEventListener('click', e => {
    const b = e.target.closest('.switch-placa'), tu = turmaAtual(); if (!b || !tu) return;
    const a = tu.alunos[+b.dataset.i]; a.recebeu = !a.recebeu; Turma.salvarTurmas(S.turmas);
    b.classList.toggle('on', a.recebeu); b.setAttribute('aria-checked', a.recebeu);
    b.setAttribute('aria-label', t(a.recebeu ? 'preparar.placas.recebeu' : 'preparar.placas.faltou', { n: numeroDe(a.placa), nome: a.nome }));
    b.closest('li').classList.toggle('nao-recebeu', !a.recebeu);
    Som.tocar('leitura');
    atualizarResumoPlacas();
  });
  $('b-abrir-entrega').addEventListener('click', abrirEntrega);
  $('t-imprimir').addEventListener('click', () => { document.body.classList.add('imprimindo-lista'); window.print(); document.body.classList.remove('imprimindo-lista'); });
  $('b-confirmar-lista').addEventListener('click', () => { lerConfiguracao(); S.alcancado = PASSOS.length; S.listaConfirmada = true; desenharPassos(); abrirPopCelular(); enviarEstado(); });
  // Item 5 (20/12): sem janela intermediária no passo 6. Fechar a lista antes de confirmar volta para a configuração.
  $('pop-entrega').addEventListener('close', () => {
    if (!S.listaConfirmada && !S.partida && S.passo === PASSOS.indexOf('placas') + 1) irPasso(S.passo - 1);
  });
  // Pop-up do celular
  $('b-celular-prep').addEventListener('click', abrirPopCelular);
  $('j-celulares').addEventListener('click', abrirPopCelular);
  // V4-14: webcam do PC
  $('k-webcam').addEventListener('change', e => {
    S.webcamModo = e.target.checked;
    desenharPopCelular(); mostrarConexao();
    if (S.webcamModo) ligarWebcamPrevia(); else if (S.webcam) S.webcam.desligar();
    if (document.body.dataset.tela === 'preparar') desenharPassos();
  });
  $('s-webcam').addEventListener('change', () => { if (S.webcam) S.webcam.deviceId = $('s-webcam').value; ligarWebcamPrevia(); });
  $('pop-celular').addEventListener('close', () => { if (!S.partida || S.partida.fase === 'fim') { if (S.webcam) S.webcam.desligar(); } });
  $('b-comecar').addEventListener('click', comecarPartida);
  $('b-comecar-sem').addEventListener('click', comecarPartida);
  // Engrenagem na partida
  $('b-engrenagem').addEventListener('click', abrirEngrenagem);
  $('config').addEventListener('close', () => {
    $('lugar-config').appendChild($('form-config'));
    $('form-config').append($('sec-partida'), $('sec-projecao'), $('sec-som'));
    for (const id of ['sec-partida', 'sec-projecao', 'sec-som']) $(id).open = false;
    for (const el of camposDaPartida()) el.disabled = false;
    aoMudarConfig();
  });

  // Jogo
  $('b-principal').addEventListener('click', acaoPrincipal);
  $('b-prorrogar').addEventListener('click', prorrogar);
  $('b-pausar').addEventListener('click', alternarPausa);
  $('b-mais2').addEventListener('click', maisTempo);
  $('heroi').addEventListener('click', fecharHeroi);
  $('b-placar-seguir').addEventListener('click', acaoPrincipal);
  $('b-voltar').addEventListener('click', voltarFase);
  $('b-placar-voltar').innerHTML = `${SETA_VOLTAR}<span>${esc(t('jogo.botoes.voltar'))}</span>`; $('b-placar-voltar').title = t('jogo.botoes.voltarPara.resultado');
  $('b-placar-voltar').addEventListener('click', () => { mostrarTela('jogo', true); fecharHeroi(); entrar($('quadro'), true); desenharControles(); requestAnimationFrame(ajustarTamanho); enviarEstado(); });
  $('b-simular').addEventListener('click', simularLeituras);
  confirmarDuplo($('b-encerrar'), () => { $('config').close(); S.partida.encerrarPartida(); entrarFase(); });

  // Fim
  $('b-vista').addEventListener('click', () => mudarVista($('tela-fim').dataset.vista === 'podio' ? 'lista' : 'podio'));
  $('b-pdf').addEventListener('click', baixarPDF);
  $('b-csv').addEventListener('click', baixarCSV);
  // Item 7 (20/12): sem o relatório baixado, Nova partida pede um segundo clique e lembra que o app não guarda nada.
  const novaPartida = () => {
    S.partida = null; S.timer = null; S.listaConfirmada = false; mostrarTela('preparar');
    irPasso(PASSOS.indexOf('resumo') + 1); enviarEstado();
  };
  $('b-nova').addEventListener('click', () => {
    const btn = $('b-nova');
    if (S.relatorioBaixado || btn.dataset.armado) { delete btn.dataset.armado; btn.textContent = t('fim.novaPartida'); return novaPartida(); }
    btn.dataset.armado = '1'; btn.textContent = t('geral.cliqueDeNovo'); toast(t('fim.lembrete'), 5000);
    setTimeout(() => { if (btn.dataset.armado) { delete btn.dataset.armado; btn.textContent = t('fim.novaPartida'); } }, 5000);
  });

  document.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, select, button, dialog')) return;
    const tela = document.body.dataset.tela;
    if ((e.key === ' ' || e.key === 'Enter') && (tela === 'jogo' || tela === 'placar')) { e.preventDefault(); acaoPrincipal(); }
  });
  addEventListener('beforeunload', e => { if (S.partida && S.partida.fase !== 'fim') { e.preventDefault(); e.returnValue = ''; } });
  setInterval(tique, 250);
  addEventListener('resize', () => requestAnimationFrame(() => {
    ajustarTamanho();
    ajustarEntrega();
    const tela = document.body.dataset.tela;
    if (tela === 'placar') ajustarColunas($('placar-lista'));
    if (tela === 'fim') ajustarColunas($('fim-lista'));
  }));
}

async function iniciar() {
  await carregarTextos('pt-BR');
  aplicarTextos();
  document.title = t('app.nome');
  S.cfg = await (await fetch('config/padrao.json', { cache: 'no-cache' })).json();
  try { S.escolas = await (await fetch('config/escolas.json', { cache: 'no-cache' })).json(); } catch (e) { /* sem lista */ }
  await carregarCursos();
  await Promise.all([Som.carregarSons(), carregarFontes(), carregarPersonagens()]);
  ajustarRetratos();
  const prateleira = [2, 38, 14, 45, 1, 22, 31, 7, 26, 41];
  $('inicio-bonecos').innerHTML = prateleira.map((n, i) => boneco(n, { i })).join('');
  baixarSprites(prateleira, 'p', ['espera']).then(() => prateleira.forEach((n, i) => { const b = boneco(n, { i }); if (b.includes('<bn-sprite')) $('inicio-bonecos').children[i].outerHTML = b; }));
  let tema = 'padrao'; try { tema = localStorage.getItem('quizSaep.tema') || 'padrao'; } catch (e) { /* sem armazenamento */ }
  if (params.has('tema')) tema = params.get('tema');
  aplicarTema(tema); $('s-tema').value = S.tema;
  preencherEscolas('', '', '');
  $('n-prazo').value = (S.cfg.prazo_questao_s || 300) / 60;
  $('n-prorrogacao').value = (S.cfg.prorrogacao_s || 60) / 60;
  $('n-placas').max = S.cfg.tamanho_kit;
  $('n-questoes').value = S.cfg.questoes_por_partida || 10;
  $('k-embaralhar').checked = !!S.cfg.embaralhar_ordem_questoes;
  $('k-placar').checked = S.cfg.placar_entre_questoes !== false;
  $('k-proj-acertou').checked = !!S.cfg.projecao_quem_acertou;
  $('k-proj-pct').checked = !!S.cfg.projecao_porcentagem;
  $('k-proj-ganhos').checked = !!S.cfg.projecao_ganhos;
  $('k-nomes').checked = S.cfg.nomes_na_projecao !== false;
  $('k-teste').checked = params.has('teste');
  $('k-dobro').checked = !!S.cfg.dobro_ou_nada;
  for (const x of RODADAS_SORTEADAS) $('k-r-' + x).checked = !!(S.cfg.rodadas || {})[x];
  $('k-sons').checked = !!S.cfg.sons_provisorios;
  desenharVolumes();
  desenharTempos();
  lerConfiguracao();
  S.turmaModo = S.turmas.turmas.length ? 'salva' : 'nova';
  $('t-nome').value = t('turma.nomePadrao', { n: S.turmas.turmas.length + 1 });
  ligar();
  irPasso(1);
  mostrarTela('inicio'); // página inicial com as duas portas (aprovada 18/12)
  iniciarConexao();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
iniciar();

// Para testes automáticos no navegador.
window.__quiz = S;
