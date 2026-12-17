// Tela do computador do professor (projeção + controles).
// V1 (17/12): preparação guiada em 5 passos, estado Apresentação, barra de prazo e prorrogação,
// escaneamento sem tempo, botões sincronizados com o celular, nomes por padrão e pódio no fim.
import { carregarTextos, t, aplicarTextos } from './textos.js';
import { lerBanco, embaralhar } from './banco.js';
import { somarHistorico, pontosDaQuestao } from './pontuacao.js';
import { Partida } from './partida.js';
import * as Turma from './turma.js';
import { calcularRelatorios, csvPorAluno } from './relatorios.js';
import { abrirConexao, novoCodigo } from './conexao.js';
import qrcode from '../vendor/qrcode.mjs';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduzirMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
const PASSOS = ['banco', 'historico', 'turma', 'placas', 'celular'];

const S = {
  cfg: {}, banco: null, historico: [], turmas: Turma.carregarTurmas(),
  partida: null, nomes: new Map(), turmaNome: '', conexao: null, pares: 0,
  tempoAuto: true, placar: true, proj: { acertou: false, pct: true, ganhos: false },
  nomesProj: true, modoTeste: false, timer: null, rankingAntes: null, historicoGravado: false,
  // Preparação guiada
  passo: 1, alcancado: 1, historicoPulado: false,
  turmaModo: 'nova',          // 'salva' | 'nova' | 'semLista'
  editando: null,             // { nomeOriginal } quando "editar nomes" de uma turma salva
};

// ---------- utilidades ----------
function mostrarTela(nome) {
  document.body.dataset.tela = nome;
  for (const s of document.querySelectorAll('.tela')) s.hidden = s.id !== 'tela-' + nome;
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
function nomeArquivoSeguro(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); }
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
  return S.nomesProj && nome ? nome : t('geral.placaN', { n: placa });
}
// Nível de 1 a 5 pelos pontos (200 = 1 ... 1000 = 5; "sem nível" = 500 fica no meio).
function nivelVisual(P) { return Math.max(1, Math.min(5, Math.round(P / 200))); }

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
// PREPARAÇÃO GUIADA (sugestão 5): fundo grande + uma janela por passo
// =====================================================================
function irPasso(n) {
  S.passo = n; S.alcancado = Math.max(S.alcancado, n);
  desenharPreparar();
  const j = $('janela'); j.classList.remove('entrando'); void j.offsetWidth; j.classList.add('entrando');
  const foco = j.querySelector(`.passo[data-passo="${n}"] .btn.pri:not([hidden])`);
  if (foco) foco.focus({ preventScroll: true });
}

function resumoPasso(n) {
  const b = S.banco, tu = turmaAtual();
  switch (PASSOS[n - 1]) {
    case 'banco': return b ? t('preparar.resumos.banco', { titulo: b.titulo }) : null;
    case 'historico': { const np = new Set(S.historico.map(p => p.id)).size; return np ? t('preparar.resumos.historico', { n: np }) : (S.historicoPulado ? t('preparar.resumos.historicoPulado') : null); }
    case 'turma': return S.alcancado > 3 ? (tu ? t('preparar.resumos.turma', { nome: tu.nome }) : t('preparar.resumos.semLista', { n: nSemLista() })) : null;
    case 'placas': return S.alcancado > 4 ? t('preparar.resumos.placas', { n: Turma.placasDaPartida(tu, nSemLista()).length }) : null;
    case 'celular': return S.pares ? t('preparar.resumos.celular') : null;
  }
  return null;
}

function desenharPassos() {
  $('passos').innerHTML = PASSOS.map((k, i) => {
    const n = i + 1, atual = n === S.passo, pronto = n < S.alcancado || (n === S.alcancado && n !== S.passo && resumoPasso(n));
    const resumo = n !== S.passo ? resumoPasso(n) : null;
    const rot = resumo || t('preparar.passos.' + k);
    return `<button class="passo-pilula${atual ? ' atual' : ''}${pronto ? ' pronto' : ''}" data-ir="${n}" ${n > S.alcancado ? 'disabled' : ''} ${atual ? 'aria-current="step"' : ''}>
      <span class="passo-n" aria-hidden="true">${pronto && !atual ? '✓' : n}</span><span>${esc(rot)}</span></button>`;
  }).join('<span class="passo-liga" aria-hidden="true"></span>');
}

function desenharPreparar() {
  for (const el of document.querySelectorAll('#janela .passo')) el.hidden = +el.dataset.passo !== S.passo;
  $('janela-passo').textContent = t('preparar.passo', { n: S.passo, total: PASSOS.length });
  desenharPassos();
  const f = { 1: desenharPassoBanco, 2: desenharPassoHistorico, 3: desenharPassoTurma, 4: desenharPassoPlacas, 5: desenharPassoCelular }[S.passo];
  f && f();
}

// ---- Passo 1: banco ----
function desenharPassoBanco() {
  const b = S.banco;
  $('info-banco').innerHTML = b ? `<p><b>${esc(b.titulo)}</b> · ${esc(t('preparar.banco.resumo', { n: b.questoes.length }))}</p>` +
    (b.problemas.length ? `<p class="aviso">${esc(t('preparar.banco.problemas', { n: b.problemas.length }))}</p><ul class="problemas">${b.problemas.slice(0, 5).map(p => `<li>${esc(t(p.chave, p.vars))}</li>`).join('')}</ul>` : '') : '';
  const lab = $('f-banco').closest('label');
  lab.classList.toggle('pri', !b); lab.classList.toggle('grande', !b);
  lab.querySelector('span').textContent = t(b ? 'preparar.banco.trocar' : 'preparar.banco.abrir');
  $('b-exemplo').hidden = !!b;
  $('b-banco-seguir').hidden = !b;
}
async function abrirBancoDeTexto(texto) {
  try { S.banco = lerBanco(texto); }
  catch (e) { S.banco = null; toast(e.chave ? t(e.chave, e.vars) : t('erros.bancoNaoEJson'), 7000); }
  ajustarNumeroQuestoes();
  desenharPreparar();
  if (S.banco && !S.banco.problemas.length) irPasso(2);
}
function ajustarNumeroQuestoes() {
  const b = S.banco, n = $('n-questoes'); if (!b) return;
  n.max = b.questoes.length;
  if (!n.dataset.mexeu || +n.value > b.questoes.length) n.value = Math.min(b.questoes.length, S.cfg.questoes_por_partida || 10);
}

// ---- Passo 2: histórico ----
function desenharPassoHistorico() {
  const b = S.banco, h = somarHistorico(S.historico);
  const nPart = new Set(S.historico.map(p => p.id)).size;
  let comNivel = 0;
  if (b) for (const q of b.questoes) if (pontosDaQuestao(h.get(q.id), b.pontos_por_nivel).nivel) comNivel++;
  $('info-historico').innerHTML = nPart ? `<p>${esc(t('preparar.historico.resumo', { partidas: nPart }))} ${b ? esc(t('preparar.historico.comNivel', { n: comNivel, total: b.questoes.length })) : ''}</p>` : '';
  const lab = $('f-historico').closest('label');
  lab.classList.toggle('pri', !nPart); lab.classList.toggle('grande', !nPart);
  lab.querySelector('span').textContent = t(nPart ? 'preparar.historico.abrirMais' : 'preparar.historico.abrir');
  const seguir = $('b-historico-seguir');
  seguir.textContent = t(nPart ? 'preparar.continuar' : 'preparar.historico.pular');
  seguir.classList.toggle('pri', !!nPart); seguir.classList.toggle('grande', !!nPart);
  $('b-limpar-historico').hidden = !nPart;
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

// ---- Passo 3: turma ----
function desenharPassoTurma() {
  const salvas = S.turmas.turmas, modo = S.turmaModo;
  $('turma-salvas').hidden = modo !== 'salva';
  $('turma-nova').hidden = modo !== 'nova';
  $('turma-sem-lista').hidden = modo !== 'semLista';
  $('zona-perigo').hidden = !(modo === 'salva' && salvas.length);
  if (modo === 'salva') {
    if (!salvas.find(x => x.nome === S.turmas.atual)) S.turmas.atual = salvas[0] ? salvas[0].nome : null;
    $('turma-lista-salvas').innerHTML = salvas.map(x => `<label class="opcao-turma"><input type="radio" name="turma" value="${esc(x.nome)}" ${x.nome === S.turmas.atual ? 'checked' : ''}>
      <span>${esc(t('preparar.turma.opcao', { nome: x.nome, n: x.alunos.length }))}</span></label>`).join('');
  }
  // Links secundários: só os caminhos que fazem sentido no modo atual.
  const outra = $('b-turma-outra'), sem = $('b-turma-sem-lista'), ed = $('b-turma-editar');
  const link = (el, modo, chave) => { el.hidden = !modo; if (modo) { el.dataset.modo = modo; el.textContent = t(chave); } };
  link(outra, modo === 'salva' ? 'nova' : (salvas.length ? 'salva' : null), modo === 'salva' ? 'preparar.turma.outra' : 'preparar.turma.usarSalva');
  link(sem, modo === 'semLista' ? 'nova' : 'semLista', modo === 'semLista' ? 'preparar.turma.comListaLink' : 'preparar.turma.semListaLink');
  ed.hidden = modo !== 'salva' || !salvas.length;
}
function mudarModoTurma(modo) {
  S.turmaModo = modo; $('t-aviso').textContent = '';
  if (modo === 'nova') { S.editando = null; $('t-nome').value = t('turma.nomePadrao', { n: S.turmas.turmas.length + 1 }); $('t-nomes').value = ''; }
  if (modo === 'editar') {
    const tu = S.turmas.turmas.find(x => x.nome === S.turmas.atual); if (!tu) return;
    S.editando = { nomeOriginal: tu.nome }; S.turmaModo = 'nova';
    $('t-nome').value = tu.nome; $('t-nomes').value = tu.alunos.map(a => a.nome).join('\n');
  }
  S.alcancado = Math.min(S.alcancado, 3);
  desenharPreparar();
  if (modo === 'nova') $('t-nomes').focus();
}
function seguirTurma() {
  $('t-aviso').textContent = '';
  if (S.turmaModo === 'nova') {
    const nomes = Turma.prepararNomes($('t-nomes').value);
    if (!nomes.length) { $('t-aviso').textContent = t('turma.listaVazia'); $('t-nomes').focus(); return; }
    const nome = $('t-nome').value.trim() || t('turma.nomePadrao', { n: S.turmas.turmas.length + 1 });
    const original = S.editando ? S.editando.nomeOriginal : null;
    if (S.turmas.turmas.find(x => x.nome === nome && x.nome !== original)) { $('t-aviso').textContent = t('turma.nomeRepetido'); return; }
    const antes = new Map(((S.turmas.turmas.find(x => x.nome === original) || {}).alunos || []).map(a => [a.nome, a.recebeu]));
    const alunos = Turma.numerar(nomes, S.cfg.tamanho_kit, S.cfg.recebeu_placa_padrao)
      .map(a => ({ ...a, recebeu: a.placa ? (antes.has(a.nome) ? antes.get(a.nome) : a.recebeu) : false }));
    S.turmas.turmas = S.turmas.turmas.filter(x => x.nome !== original && x.nome !== nome);
    S.turmas.turmas.push({ nome, alunos });
    S.turmas.turmas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
    S.turmas.atual = nome; S.editando = null;
    if (!Turma.salvarTurmas(S.turmas)) toast(t('turma.naoSalvou'));
    const sem = alunos.filter(a => !a.placa).length;
    if (sem) toast(t('turma.passouDoKit', { n: sem, kit: S.cfg.tamanho_kit }), 7000);
    S.turmaModo = 'salva';
  } else if (S.turmaModo === 'salva') {
    if (!turmaAtual()) return;
    Turma.salvarTurmas(S.turmas);
  }
  irPasso(4);
}

// ---- Passo 4: entrega das placas e "Confirmar lista" (sugestão 1) ----
function desenharPassoPlacas() {
  const tu = turmaAtual();
  $('t-titulo-impressao').textContent = t('turma.tituloImpressao', { turma: tu ? tu.nome : '' });
  $('t-imprimir').hidden = !tu;
  if (!tu) {
    const n = nSemLista();
    $('placas-ajuda').textContent = t('preparar.placas.ajudaSemLista', { n });
    $('t-lista').innerHTML = ''; $('placas-resumo').textContent = '';
    return;
  }
  $('placas-ajuda').textContent = t('preparar.placas.ajuda');
  $('t-lista').innerHTML = tu.alunos.map((a, i) => `<li class="${a.placa ? '' : 'sem-placa'}${a.recebeu ? '' : ' nao-recebeu'}">
      ${a.placa ? `<label class="check"><input type="checkbox" data-i="${i}" ${a.recebeu ? 'checked' : ''} aria-label="${esc(t('preparar.placas.recebeu', { n: a.placa }))}"></label>` : '<span class="check-vazio"></span>'}
      <b class="placa-col">${a.placa ? esc(t('turma.placaSeta', { n: a.placa })) : esc(t('turma.semPlaca'))}</b><span class="nome-col">${esc(a.nome)}</span></li>`).join('');
  $('t-lista').classList.toggle('muitos', tu.alunos.length > 8);
  atualizarResumoPlacas();
}
function atualizarResumoPlacas() {
  const tu = turmaAtual(); if (!tu) return;
  const comPlaca = tu.alunos.filter(a => a.placa);
  $('placas-resumo').textContent = t('preparar.placas.resumo', { recebeu: comPlaca.filter(a => a.recebeu).length, total: comPlaca.length });
  $('b-confirmar-lista').disabled = !Turma.placasDaPartida(tu, 0).length;
}

// ---- Passo 5: celular ----
function desenharPassoCelular() {
  mostrarConexao();
  const ok = S.pares > 0;
  $('b-comecar').disabled = !ok;
  $('b-comecar-sem').hidden = ok || !$('k-teste').checked;
  $('aviso-comecar').textContent = ok ? '' : t('preparar.avisoSemCelular');
}

// =====================================================================
// CONEXÃO COM O CELULAR
// =====================================================================
async function iniciarConexao() {
  const local = params.has('local');
  let sala = sessionStorage.getItem('quizSaep.sala'), chave = sessionStorage.getItem('quizSaep.chave');
  if (!sala || !chave) { sala = novoCodigo(10); chave = novoCodigo(16); sessionStorage.setItem('quizSaep.sala', sala); sessionStorage.setItem('quizSaep.chave', chave); }
  const url = new URL('celular.html', location.href);
  url.search = ''; url.hash = `sala=${sala}&chave=${chave}${local ? '&local=1' : ''}`;
  $('link-celular').href = url.href;
  try {
    const q = qrcode(0, 'M'); q.addData(url.href); q.make();
    $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  } catch (e) { $('qr').textContent = url.href; }
  mostrarConexao();
  try {
    S.conexao = await abrirConexao({
      sala, chave, local, turn: S.cfg.servidores_turn || [],
      aoReceberLeituras: receberLeituras,
      aoReceberComando: receberComando,
      aoMudarPares: n => {
        const antes = S.pares; S.pares = n; mostrarConexao();
        if (document.body.dataset.tela === 'preparar') desenharPreparar();
        if (n > antes) enviarEstado();
      },
    });
    enviarEstado();
  } catch (e) {
    console.warn(e);
    $('estado-conexao').textContent = t('preparar.celular.semInternet');
  }
}
function mostrarConexao() {
  const txt = S.pares ? t(S.pares === 1 ? 'preparar.celular.conectado1' : 'preparar.celular.conectadoN', { n: S.pares }) : t('preparar.celular.aguardando');
  $('estado-conexao').textContent = txt;
  $('estado-conexao').classList.toggle('ok', S.pares > 0);
  $('j-celulares').textContent = S.pares ? t('jogo.celulares', { n: S.pares }) : t('jogo.semCelular');
  $('j-celulares').classList.toggle('ok', S.pares > 0);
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
  S.conexao.enviarEstado({
    fase, questao: p ? p.indice + 1 : 0, total: p ? p.rodadas.length : 0,
    placas: p ? p.placas : [], lidas: p && p.fase === 'escaneamento' ? p.lidas() : [],
    botao: p ? chaveBotaoPrincipal() : null,
    prorrogar: !!(p && p.fase === 'questao' && fase === 'questao'),
    prazo: pz ? { tipo: pz.tipo, restMs: pz.fimEm - Date.now(), dur: pz.dur, aparece: pz.aparece } : null, // tempo relativo: o relógio do celular pode estar diferente
  });
}
function receberLeituras(lista) {
  const p = S.partida;
  if (!p || p.fase !== 'escaneamento' || !Array.isArray(lista)) return;
  let mudou = false;
  for (const l of lista) if (l && p.registrarLeitura(+l.placa, l.letra, !!l.duvida)) mudou = true;
  if (mudou) { atualizarGradeLeitura(); enviarEstado(); }
}
// Sugestão 3: botão apertado no celular = o mesmo botão apertado no PC.
// O comando só vale se o PC ainda estiver no estado em que o celular apertou.
function receberComando(c) {
  const p = S.partida;
  if (!p || !c || c.fase !== faseNaTela() || +c.questao !== p.indice + 1) return;
  if (c.acao === 'principal') acaoPrincipal();
  else if (c.acao === 'prorrogacao') prorrogar();
}

// =====================================================================
// JOGO
// =====================================================================
function comecarPartida() {
  const b = S.banco; if (!b) return;
  const tu = turmaAtual();
  const placas = Turma.placasDaPartida(tu, nSemLista());
  const n = Math.max(1, Math.min(b.questoes.length, +$('n-questoes').value || b.questoes.length));
  const lista = $('k-embaralhar').checked ? embaralhar(b.questoes) : b.questoes;
  lerConfiguracao();
  S.nomes = Turma.nomesPorPlaca(tu);
  S.turmaNome = tu ? tu.nome : '';
  S.partida = new Partida({ banco: b, questoes: lista.slice(0, n), placas, historico: somarHistorico(S.historico) });
  S.historicoGravado = false;
  S.proj = { acertou: !!S.cfg.projecao_quem_acertou, pct: !!S.cfg.projecao_porcentagem, ganhos: !!S.cfg.projecao_ganhos };
  S.partida.iniciar();
  mostrarTela('jogo');
  entrarFase();
}
function lerConfiguracao() {
  S.cfg.prazo_questao_s = Math.max(30, Math.round((+$('n-prazo').value || 5) * 60));
  S.cfg.prorrogacao_s = Math.max(30, Math.round((+$('n-prorrogacao').value || 1) * 60));
  S.tempoAuto = $('k-tempo-auto').checked;
  S.nomesProj = $('k-nomes').checked;
  S.modoTeste = $('k-teste').checked;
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
  $('q-alternativas').innerHTML = p.alternativasNaTela().map(a => `<li data-letra="${a.letra}"><span class="letra">${a.letra}</span><span class="texto">${esc(a.texto)}</span></li>`).join('');
  $('quadro').scrollTop = 0;
}

// Sugestão 6: estado "Apresentação da dificuldade e da capacidade da questão".
function desenharApresentacao() {
  const p = S.partida, r = p.rodada, nv = nivelVisual(r.P);
  $('a-num').textContent = t('jogo.apresentacao.questaoDe', { n: p.indice + 1, total: p.rodadas.length });
  const pts = $('a-pontos');
  pts.dataset.de = 0; pts.dataset.ate = r.P; pts.textContent = '0';
  $('apres').style.setProperty('--nivel', nv);
  $('a-pips').innerHTML = [1, 2, 3, 4, 5].map(k => `<span class="pip${r.nivel && k <= nv ? ' cheio' : ''}"></span>`).join('');
  $('a-nivel').textContent = r.nivel ? t('jogo.apresentacao.nivel', { nivel: t('niveis.' + r.nivel) }) : t('jogo.apresentacao.semNivel');
  const cod = r.q.capacidade, txt = cod ? p.capacidades[cod] : null;
  $('a-cap').textContent = cod ? (txt ? t('jogo.apresentacao.capacidade', { codigo: cod, texto: txt }) : t('jogo.apresentacao.capacidadeSoCodigo', { codigo: cod })) : t('jogo.apresentacao.semCapacidade');
  const a = $('apres'); a.classList.remove('entrando'); void a.offsetWidth; a.classList.add('entrando');
  animarContadores(a);
}

// A questão nunca sai da tela: se não couber, a letra diminui até caber (mínimo 60%).
function ajustarTamanho() {
  const q = $('quadro'); if (!q || document.body.dataset.tela !== 'jogo' || q.hidden) return;
  let e = 1; q.style.setProperty('--escala', e);
  while (q.scrollHeight > q.clientHeight + 1 && e > 0.6) { e = Math.round((e - 0.05) * 100) / 100; q.style.setProperty('--escala', e); }
  const certa = q.querySelector('li.certa'); if (certa) certa.scrollIntoView({ block: 'nearest' });
}

// ---------- prazo (sugestão 4): barra, sem segundos ----------
// Questão: com tempo automático, a barra só aparece no último minuto do prazo e diminui da direita
// para a esquerda. Ao acabar, a Questão passa para a Prorrogação (barra vermelha piscando de leve).
// A prorrogação não encerra nada sozinha. O Escaneamento não tem tempo.
function iniciarTimer() { S.timer = { fase: S.partida.fase, inicio: Date.now() }; }
function prazoAtual() {
  const p = S.partida; if (!p || !S.timer || document.body.dataset.tela !== 'jogo') return null;
  if (p.fase === 'questao' && S.tempoAuto) {
    const dur = Math.min(S.cfg.barra_aparece_s || 60, S.cfg.prazo_questao_s);
    return { tipo: 'questao', fimEm: S.timer.inicio + S.cfg.prazo_questao_s * 1000, dur, aparece: dur };
  }
  if (p.fase === 'prorrogacao') return { tipo: 'prorrogacao', fimEm: S.timer.inicio + S.cfg.prorrogacao_s * 1000, dur: S.cfg.prorrogacao_s, aparece: S.cfg.prorrogacao_s };
  return null;
}
function restanteS(pz) { return (pz.fimEm - Date.now()) / 1000; }

function entrarFase() {
  const p = S.partida;
  if (p.fase === 'fim') return mostrarFim();
  const q = $('quadro'), emApres = p.fase === 'apresentacao';
  $('apres').hidden = !emApres; q.hidden = emApres; $('faixa').hidden = emApres;
  if (emApres) desenharApresentacao();
  if (p.fase === 'questao') {
    q.classList.remove('entrando'); void q.offsetWidth; q.classList.add('entrando');
    desenharQuestao();
  }
  q.dataset.fase = p.fase;
  document.body.dataset.fase = p.fase;
  for (const li of $('q-alternativas').children) li.classList.remove('certa', 'esmaecida');
  if (p.fase === 'resultado') for (const li of $('q-alternativas').children) li.classList.add(li.dataset.letra === p.rodada.gabarito ? 'certa' : 'esmaecida');
  iniciarTimer();
  desenharFaixa();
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
  if (document.body.dataset.tela === 'placar') { p.proxima(); mostrarTela('jogo'); return entrarFase(); }
  if (p.fase === 'resultado') {
    if (S.placar) return mostrarPlacar();
    p.proxima(); return entrarFase();
  }
  if (p.fase === 'escaneamento') S.rankingAntes = new Map(p.totais);
  p.avancar();
  entrarFase();
}
function prorrogar() {
  const p = S.partida; if (!p || p.fase !== 'questao') return;
  p.prorrogar(); entrarFase();
}

function desenharFaixa() {
  const p = S.partida, f = $('faixa'), r = p.rodada;
  f.dataset.fase = p.fase;
  if (p.fase === 'questao' || p.fase === 'prorrogacao') {
    f.innerHTML = `<p class="faixa-texto" id="faixa-texto"></p><div class="prazo" id="prazo" hidden><div class="prazo-barra" id="prazo-barra"></div></div>`;
    atualizarPrazo(true);
  } else if (p.fase === 'escaneamento') {
    f.innerHTML = `<div class="faixa-linha"><p class="faixa-texto forte">${esc(t('jogo.faixa.escaneamento'))}</p><span class="lidas" id="lidas"></span></div>
      <div class="grade-placas nomes" id="grade"></div><p class="faltam" id="faltam"></p>`;
    atualizarGradeLeitura();
  } else if (p.fase === 'resultado') {
    const res = r.resultado;
    let h = `<div class="faixa-linha"><p class="faixa-texto forte">${esc(t('jogo.faixa.respostaCerta', { letra: r.gabarito }))}</p>
      <p class="total-turma">${esc(t('jogo.faixa.pontosTurma'))} <b data-de="0" data-ate="${res.pontosTurma}" data-sinal="1">0</b></p></div>`;
    if (S.proj.pct) {
      const pc = res.respostas ? Math.round(100 * res.acertos / res.respostas) : 0;
      h += `<div class="barra" role="img" aria-label="${esc(t('jogo.faixa.porcentagem', { pct: pc, acertos: res.acertos, respostas: res.respostas }))}">
        <div class="barra-cheia" style="--alvo:${pc}%"></div><span class="barra-texto">${esc(t('jogo.faixa.porcentagem', { pct: pc, acertos: res.acertos, respostas: res.respostas }))}</span></div>`;
    }
    if (S.proj.acertou) {
      const certos = res.linhas.filter(l => l.correta);
      h += `<div class="bloco"><p class="bloco-titulo">${esc(t('jogo.faixa.quemAcertou'))}</p><div class="chips">${certos.length ? certos.map(l => `<span class="chip certo">${esc(rotuloPlaca(l.placa))}${l.duvida ? ' <i class="duvida-marca">?</i>' : ''}</span>`).join('') : `<span class="suave">${esc(t('jogo.faixa.ninguem'))}</span>`}</div></div>`;
    }
    if (S.proj.ganhos) {
      const mud = res.linhas.filter(l => l.delta !== 0 || l.piscar);
      h += `<div class="bloco"><p class="bloco-titulo">${esc(t('jogo.faixa.ganhos'))}</p><div class="chips">${mud.length ? mud.map(l => `<span class="chip ${l.delta > 0 ? 'ganhou' : 'perdeu'}${l.piscar ? ' piscar' : ''}">${esc(rotuloPlaca(l.placa))} <b data-de="0" data-ate="${l.delta}" data-sinal="1">0</b></span>`).join('') : `<span class="suave">${esc(t('jogo.faixa.ninguem'))}</span>`}</div></div>`;
    }
    f.innerHTML = h;
    requestAnimationFrame(() => f.querySelector('.barra')?.classList.add('cheia'));
    requestAnimationFrame(ajustarTamanho);
    animarContadores(f);
  }
}

// Atualiza a barra do prazo. Devolve true se a barra apareceu ou sumiu agora.
function atualizarPrazo(forcar = false) {
  const p = S.partida, barra = $('prazo-barra'), caixa = $('prazo'), txt = $('faixa-texto');
  if (!barra) return;
  const pz = prazoAtual();
  let visivel = false, pct = 100, chave = 'jogo.faixa.questao';
  if (pz) {
    const rest = restanteS(pz);
    if (pz.tipo === 'questao' && rest <= pz.aparece) { visivel = true; pct = Math.max(0, 100 * rest / pz.dur); chave = 'jogo.faixa.barra'; }
    if (pz.tipo === 'prorrogacao') { visivel = true; pct = Math.max(0, 100 * rest / pz.dur); chave = rest > 0 ? 'jogo.faixa.prorrogacao' : 'jogo.faixa.prorrogacaoFim'; }
  } else if (p.fase === 'prorrogacao') { visivel = true; pct = 0; chave = 'jogo.faixa.prorrogacaoFim'; }
  const mudou = caixa.hidden === visivel;
  caixa.hidden = !visivel;
  caixa.classList.toggle('prorrogacao', p.fase === 'prorrogacao');
  caixa.classList.toggle('acabou', p.fase === 'prorrogacao' && pct <= 0);
  barra.style.width = pct + '%';
  if (forcar || txt.dataset.chave !== chave) { txt.dataset.chave = chave; txt.textContent = t(chave); txt.classList.toggle('forte', visivel); }
  if (mudou && !forcar) enviarEstado();
  return mudou;
}

// Escaneamento sem tempo. ESCOLHA DE CLAUDE (V1, não decidida pelo usuário) para destacar quem falta:
// cada estudante é um nome; lido fica verde, quem falta fica com borda de aviso (sem piscar);
// quando faltam poucos (config "faltantes_em_lista"), a faixa escreve os nomes de quem falta.
function atualizarGradeLeitura() {
  const p = S.partida, g = $('grade'); if (!g || p.fase !== 'escaneamento') return;
  const lidas = new Set(p.lidas());
  g.innerHTML = p.placas.map(n => `<span class="placa-num ${lidas.has(n) ? 'lida' : 'falta'}">${esc(rotuloPlaca(n))}</span>`).join('');
  $('lidas').textContent = t('jogo.faixa.lidas', { n: lidas.size, total: p.placas.length });
  const faltam = p.placas.filter(n => !lidas.has(n));
  $('faltam').textContent = faltam.length && faltam.length <= (S.cfg.faltantes_em_lista ?? 8) && lidas.size
    ? t('jogo.faixa.faltam', { nomes: faltam.map(rotuloPlaca).join(', ') }) : '';
}

function tique() {
  const p = S.partida; if (!p || p.fase === 'fim' || document.body.dataset.tela !== 'jogo') return;
  if (p.fase === 'questao' || p.fase === 'prorrogacao') {
    atualizarPrazo();
    const pz = prazoAtual();
    if (pz && pz.tipo === 'questao' && restanteS(pz) <= 0) prorrogar();
  }
}

function desenharControles() {
  const p = S.partida;
  $('b-principal').textContent = t(chaveBotaoPrincipal());
  $('b-prorrogar').hidden = p.fase !== 'questao';
  $('proj-botoes').hidden = p.fase !== 'resultado';
  $('b-reabrir').hidden = p.fase !== 'resultado';
  $('b-simular').hidden = !(S.modoTeste && p.fase === 'escaneamento');
  for (const [id, k] of [['p-acertou', 'acertou'], ['p-pct', 'pct'], ['p-ganhos', 'ganhos']]) $(id).setAttribute('aria-pressed', S.proj[k] ? 'true' : 'false');
  desenharSwitches();
}

function desenharSwitches() {
  const st = $('sw-tempo'), sp = $('sw-placar');
  st.setAttribute('aria-checked', S.tempoAuto ? 'true' : 'false');
  st.querySelector('img').src = S.tempoAuto ? 'tema/icones/ampulheta.svg' : 'tema/icones/relogio.svg';
  st.querySelector('.sw-rotulo').textContent = t(S.tempoAuto ? 'jogo.switch.tempoAuto' : 'jogo.switch.tempoManual');
  st.title = t('jogo.switch.tempoDica');
  sp.setAttribute('aria-checked', S.placar ? 'true' : 'false');
  sp.querySelector('img').src = S.placar ? 'tema/icones/podio.svg' : 'tema/icones/olho-fechado.svg';
  sp.querySelector('.sw-rotulo').textContent = t(S.placar ? 'jogo.switch.placarLigado' : 'jogo.switch.placarDesligado');
  sp.title = t('jogo.switch.placarDica');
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

// =====================================================================
// PLACAR ENTRE QUESTÕES E RANKING FINAL
// =====================================================================
function rankingComPosicao() {
  let pos = 0, ult = null;
  return S.partida.ranking().map((x, i) => { if (x.total !== ult) { pos = i + 1; ult = x.total; } return { ...x, pos }; });
}
function itemRanking(x, de, extra = '') {
  return `<li class="${x.pos <= 3 ? 'top' + x.pos : ''}" ${extra}><span class="pos">${x.pos}º</span><span class="quem">${esc(rotuloPlaca(x.placa))}</span><b class="pts" data-de="${de}" data-ate="${x.total}">${x.total.toLocaleString('pt-BR')}</b></li>`;
}
function listaRanking(el, antes) {
  const rk = rankingComPosicao();
  el.innerHTML = rk.map(x => itemRanking(x, antes ? (antes.get(x.placa) ?? 0) : x.total)).join('');
  el.classList.toggle('muitos', rk.length > 16);
  animarContadores(el);
}
function mostrarPlacar() {
  mostrarTela('placar');
  listaRanking($('placar-lista'), S.rankingAntes);
  $('b-placar-seguir').textContent = t(chaveBotaoPrincipal());
  enviarEstado();
}

// Ranking final com mais apelo que o placar (pedido de 17/12): pódio para os 3 primeiros,
// revelado do 3º para o 1º, pontos subindo, brilho no 1º lugar. O resto aparece embaixo, depois.
// Com "reduzir movimento", tudo aparece de uma vez.
function desenharPodio() {
  const rk = rankingComPosicao();
  const top = rk.slice(0, 3), resto = rk.slice(3);
  const ordemVisual = [top[1], top[0], top[2]];           // 2º, 1º, 3º
  const atrasoPorLugar = { 0: 2400, 1: 1300, 2: 300 };     // índice no top -> quando aparece (ms)
  $('podio').innerHTML = ordemVisual.map(x => {
    if (!x) return '<div class="degrau vazio" aria-hidden="true"></div>';
    // Altura pela ordem (alto1 = mais alto); cor pela posição real (empate no 1º = dois dourados).
    const i = top.indexOf(x), lugar = Math.min(3, x.pos), atraso = atrasoPorLugar[i];
    const brilho = i === 0 ? '<span class="faiscas" aria-hidden="true">' + Array.from({ length: 10 }, (_, k) => `<i style="--k:${k}"></i>`).join('') + '</span>' : '';
    return `<div class="degrau alto${i + 1} lugar${lugar}" style="--atraso:${atraso}ms">
      ${brilho}
      <p class="podio-nome">${esc(rotuloPlaca(x.placa))}</p>
      <p class="podio-pts"><b data-de="0" data-ate="${x.total}" data-atraso="${atraso + 300}">0</b></p>
      <div class="podio-bloco"><span class="podio-lugar">${esc(t('fim.lugar', { n: x.pos }))}</span></div>
    </div>`;
  }).join('');
  const el = $('fim-lista');
  el.innerHTML = resto.map(x => itemRanking(x, x.total)).join('');
  el.classList.toggle('muitos', resto.length > 16);
  animarContadores($('podio'));
}
function mostrarFim() {
  const p = S.partida;
  mostrarTela('fim');
  if (!S.historicoGravado) { S.historico.push(p.resumoParaHistorico()); S.historicoGravado = true; }
  const feitas = p.rodadas.filter(r => r.resultado).length;
  $('fim-resumo').textContent = t('fim.resumo', { questoes: feitas, total: p.totalTurma().toLocaleString('pt-BR') });
  desenharPodio();
  $('fim-aviso').textContent = t('fim.lembrete');
  enviarEstado();
}
function nomeBaseArquivo() {
  const d = new Date(S.partida.inicio);
  const data = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return ['quiz-saep', nomeArquivoSeguro(S.turmaNome), data].filter(Boolean).join('-');
}
async function baixarPDF() {
  const btn = $('b-pdf'); btn.disabled = true; btn.textContent = t('fim.gerando');
  try {
    const { gerarPDF } = await import('./pdf.js');
    const rel = calcularRelatorios(S.partida, S.nomes);
    const cs = getComputedStyle(document.documentElement);
    const cor = n => cs.getPropertyValue(n).trim();
    const bytes = await gerarPDF({ partida: S.partida, rel, historico: S.historico, t, turmaNome: S.turmaNome,
      cores: { texto: cor('--pdf-texto'), titulo: cor('--pdf-titulo'), linha: cor('--pdf-linha'), fundoCab: cor('--pdf-fundo-cabecalho') } });
    baixar(nomeBaseArquivo() + '.pdf', bytes, 'application/pdf');
  } catch (e) { console.error(e); toast(t('erros.pdf'), 7000); }
  btn.disabled = false; btn.textContent = t('fim.baixarPdf');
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

  // Passo 1
  $('f-banco').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) abrirBancoDeTexto(await f.text()); });
  $('b-exemplo').addEventListener('click', async () => abrirBancoDeTexto(await (await fetch('exemplo/banco-exemplo.json')).text()));
  $('b-banco-seguir').addEventListener('click', () => irPasso(2));
  // Passo 2
  $('f-historico').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) abrirHistorico(fs); });
  $('b-historico-seguir').addEventListener('click', () => { if (!S.historico.length) S.historicoPulado = true; irPasso(3); });
  confirmarDuplo($('b-limpar-historico'), () => { S.historico = []; desenharPreparar(); });
  // Passo 3
  $('turma-lista-salvas').addEventListener('change', e => { if (e.target.name === 'turma') { S.turmas.atual = e.target.value; S.alcancado = Math.min(S.alcancado, 3); desenharPassos(); } });
  $('turma-lista-salvas').addEventListener('dblclick', e => { if (e.target.closest('.opcao-turma')) seguirTurma(); });
  $('b-turma-outra').addEventListener('click', e => mudarModoTurma(e.currentTarget.dataset.modo));
  $('b-turma-sem-lista').addEventListener('click', e => mudarModoTurma(e.currentTarget.dataset.modo));
  $('b-turma-editar').addEventListener('click', () => mudarModoTurma('editar'));
  $('b-turma-seguir').addEventListener('click', seguirTurma);
  $('n-placas').addEventListener('input', () => { S.alcancado = Math.min(S.alcancado, 3); desenharPassos(); });
  confirmarDuplo($('t-apagar'), () => {
    S.turmas.turmas = S.turmas.turmas.filter(x => x.nome !== S.turmas.atual);
    S.turmas.atual = null; Turma.salvarTurmas(S.turmas); toast(t('turma.apagada'));
    mudarModoTurma(S.turmas.turmas.length ? 'salva' : 'nova');
  });
  confirmarDuplo($('t-apagar-tudo'), () => {
    Turma.apagarTudo(); S.turmas = Turma.carregarTurmas(); toast(t('turma.tudoApagado')); mudarModoTurma('nova');
  });
  // Passo 4
  $('t-lista').addEventListener('change', e => {
    const i = e.target.dataset.i, tu = turmaAtual(); if (i == null || !tu) return;
    tu.alunos[+i].recebeu = e.target.checked; Turma.salvarTurmas(S.turmas);
    e.target.closest('li').classList.toggle('nao-recebeu', !e.target.checked);
    atualizarResumoPlacas();
  });
  $('t-imprimir').addEventListener('click', () => { document.body.classList.add('imprimindo-lista'); window.print(); document.body.classList.remove('imprimindo-lista'); });
  $('b-confirmar-lista').addEventListener('click', () => irPasso(5));
  // Passo 5
  $('b-comecar').addEventListener('click', comecarPartida);
  $('b-comecar-sem').addEventListener('click', comecarPartida);
  // Engrenagem
  $('b-config').addEventListener('click', () => $('config').showModal());
  $('config').addEventListener('close', () => { lerConfiguracao(); if (document.body.dataset.tela === 'preparar') desenharPreparar(); });
  $('n-questoes').addEventListener('input', e => { e.target.dataset.mexeu = '1'; });

  // Jogo
  $('b-principal').addEventListener('click', acaoPrincipal);
  $('b-prorrogar').addEventListener('click', prorrogar);
  $('b-placar-seguir').addEventListener('click', acaoPrincipal);
  $('sw-tempo').addEventListener('click', () => {
    S.tempoAuto = !S.tempoAuto; $('k-tempo-auto').checked = S.tempoAuto;
    if (S.partida && S.partida.fase === 'questao') { iniciarTimer(); atualizarPrazo(true); }
    desenharSwitches(); enviarEstado();
  });
  $('sw-placar').addEventListener('click', () => { S.placar = !S.placar; desenharControles(); enviarEstado(); });
  for (const [id, k] of [['p-acertou', 'acertou'], ['p-pct', 'pct'], ['p-ganhos', 'ganhos']])
    $(id).addEventListener('click', () => { S.proj[k] = !S.proj[k]; desenharControles(); desenharFaixa(); });
  $('b-reabrir').addEventListener('click', () => { if (S.partida.reabrirLeitura()) entrarFase(); });
  $('b-simular').addEventListener('click', simularLeituras);
  confirmarDuplo($('b-encerrar'), () => { S.partida.encerrarPartida(); entrarFase(); });

  // Fim
  $('b-pdf').addEventListener('click', baixarPDF);
  $('b-csv').addEventListener('click', baixarCSV);
  $('b-nova').addEventListener('click', () => { S.partida = null; mostrarTela('preparar'); irPasso(5); enviarEstado(); });

  document.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, select, button, dialog')) return;
    const tela = document.body.dataset.tela;
    if ((e.key === ' ' || e.key === 'Enter') && (tela === 'jogo' || tela === 'placar')) { e.preventDefault(); acaoPrincipal(); }
  });
  addEventListener('beforeunload', e => { if (S.partida && S.partida.fase !== 'fim') { e.preventDefault(); e.returnValue = ''; } });
  setInterval(tique, 250);
  addEventListener('resize', () => requestAnimationFrame(ajustarTamanho));
}

async function iniciar() {
  await carregarTextos('pt-BR');
  aplicarTextos();
  document.title = t('app.nome');
  S.cfg = await (await fetch('config/padrao.json', { cache: 'no-cache' })).json();
  S.tempoAuto = !!S.cfg.tempo_automatico;
  S.placar = !!S.cfg.placar_entre_questoes;
  S.nomesProj = S.cfg.nomes_na_projecao !== false;
  $('n-prazo').value = (S.cfg.prazo_questao_s || 300) / 60;
  $('n-prorrogacao').value = (S.cfg.prorrogacao_s || 60) / 60;
  $('n-placas').max = S.cfg.tamanho_kit;
  $('n-questoes').value = S.cfg.questoes_por_partida || 10;
  $('k-tempo-auto').checked = S.tempoAuto;
  $('k-embaralhar').checked = !!S.cfg.embaralhar_ordem_questoes;
  $('k-nomes').checked = S.nomesProj;
  $('k-teste').checked = params.has('teste');
  S.modoTeste = params.has('teste');
  S.turmaModo = S.turmas.turmas.length ? 'salva' : 'nova';
  $('t-nome').value = t('turma.nomePadrao', { n: S.turmas.turmas.length + 1 });
  ligar();
  mostrarTela('preparar');
  irPasso(1);
  iniciarConexao();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
iniciar();

// Para testes automáticos no navegador.
window.__quiz = S;
