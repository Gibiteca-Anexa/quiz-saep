// Tela do computador do professor (projeção + controles).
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

const S = {
  cfg: {}, banco: null, historico: [], turmas: Turma.carregarTurmas(),
  partida: null, nomes: new Map(), turmaNome: '', conexao: null, pares: 0,
  tempoAuto: true, placar: true, proj: { acertou: false, pct: true, ganhos: false },
  nomesProj: false, modoTeste: false, timer: null, rankingAntes: null, historicoGravado: false,
  editando: null,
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
function mmss(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function nomeArquivoSeguro(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); }
// Botão que pede um segundo clique para confirmar (sem janelas de alerta).
function confirmarDuplo(btn, acao) {
  btn.addEventListener('click', () => {
    if (btn.dataset.armado) { delete btn.dataset.armado; btn.textContent = t(btn.dataset.t); acao(); return; }
    btn.dataset.armado = '1'; btn.textContent = t('geral.cliqueDeNovo');
    setTimeout(() => { if (btn.dataset.armado) { delete btn.dataset.armado; btn.textContent = t(btn.dataset.t); } }, 4000);
  });
}
function turmaAtual() { return S.turmas.turmas.find(x => x.nome === S.turmas.atual) || null; }
function rotuloPlaca(placa) {
  const nome = S.nomes.get(placa);
  return S.nomesProj && nome ? nome : t('geral.placaN', { n: placa });
}

// ---------- contadores animados ----------
function animarContadores(raiz) {
  for (const el of raiz.querySelectorAll('[data-ate]')) {
    const de = +el.dataset.de || 0, ate = +el.dataset.ate, sinal = el.dataset.sinal === '1';
    const fmt = v => (sinal && v > 0 ? '+' : '') + Math.round(v).toLocaleString('pt-BR');
    if (reduzirMovimento.matches || de === ate) { el.textContent = fmt(ate); continue; }
    const dur = S.cfg.duracao_contador_pontos_ms || 1600, t0 = performance.now();
    const passo = agora => {
      const k = Math.min(1, (agora - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(de + (ate - de) * e);
      if (k < 1 && el.isConnected) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }
}

// ---------- PREPARAR ----------
function atualizarPreparar() {
  const b = S.banco;
  $('info-banco').innerHTML = b ? `<p><b>${esc(b.titulo)}</b></p><p>${esc(t('preparar.banco.resumo', { n: b.questoes.length }))}</p>` +
    (b.problemas.length ? `<p class="aviso">${esc(t('preparar.banco.problemas', { n: b.problemas.length }))}</p><ul class="problemas">${b.problemas.slice(0, 5).map(p => `<li>${esc(t(p.chave, p.vars))}</li>`).join('')}</ul>` : '')
    : `<p class="suave">${esc(t('preparar.banco.nenhum'))}</p>`;
  if (b) { $('n-questoes').max = b.questoes.length; if (+$('n-questoes').value > b.questoes.length || !$('n-questoes').dataset.mexeu) $('n-questoes').value = Math.min(b.questoes.length, S.cfg.questoes_por_partida || 10); }

  const h = somarHistorico(S.historico);
  let comNivel = 0;
  if (b) for (const q of b.questoes) if (pontosDaQuestao(h.get(q.id), b.pontos_por_nivel).nivel) comNivel++;
  const nPart = new Set(S.historico.map(p => p.id)).size;
  $('info-historico').innerHTML = nPart ? `<p>${esc(t('preparar.historico.resumo', { partidas: nPart }))}</p>` + (b ? `<p>${esc(t('preparar.historico.comNivel', { n: comNivel, total: b.questoes.length }))}</p>` : '')
    : `<p class="suave">${esc(t('preparar.historico.nenhum'))}</p>`;
  $('b-limpar-historico').hidden = !nPart;

  const sel = $('s-turma');
  sel.innerHTML = `<option value="">${esc(t('preparar.turma.semLista'))}</option>` + S.turmas.turmas.map(x => `<option value="${esc(x.nome)}">${esc(x.nome)}</option>`).join('');
  sel.value = turmaAtual() ? S.turmas.atual : '';
  const tu = turmaAtual();
  $('campo-sem-lista').hidden = !!tu;
  $('b-editar-turma').hidden = !tu;
  const placas = Turma.placasDaPartida(tu, Math.max(1, Math.min(S.cfg.tamanho_kit, +$('n-placas').value || 0)));
  $('info-turma').textContent = tu ? t('preparar.turma.resumo', { alunos: tu.alunos.length, placas: placas.length }) : t('preparar.turma.resumoSemLista', { placas: placas.length });

  let aviso = '';
  if (!b) aviso = t('preparar.avisoSemBanco');
  else if (!placas.length) aviso = t('preparar.avisoSemPlacas');
  $('aviso-comecar').textContent = aviso;
  $('b-comecar').disabled = !!aviso;
}

async function abrirBancoDeTexto(texto) {
  try { S.banco = lerBanco(texto); toast(t('preparar.banco.aberto')); }
  catch (e) { S.banco = null; toast(e.chave ? t(e.chave, e.vars) : t('erros.bancoNaoEJson'), 7000); }
  atualizarPreparar();
}

async function abrirHistorico(arquivos) {
  const { lerAnexo } = await import('./pdf.js');
  let ok = 0, falhas = 0;
  for (const f of arquivos) {
    try { const partidas = await lerAnexo(new Uint8Array(await f.arrayBuffer())); S.historico.push(...partidas); ok++; }
    catch (e) { falhas++; }
  }
  toast(falhas ? t('preparar.historico.falhas', { ok, falhas }) : t('preparar.historico.abertos', { ok }), 6000);
  atualizarPreparar();
}

// ---------- CONEXÃO COM O CELULAR ----------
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
      sala, chave, local,
      aoReceberLeituras: receberLeituras,
      aoMudarPares: n => { const antes = S.pares; S.pares = n; mostrarConexao(); if (n > antes) enviarEstado(); },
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
function enviarEstado() {
  if (!S.conexao) return;
  const p = S.partida;
  const fase = !p ? 'preparando' : p.fase;
  S.conexao.enviarEstado({
    fase, questao: p ? p.indice + 1 : 0, total: p ? p.rodadas.length : 0,
    placas: p ? p.placas : [], lidas: p && p.fase === 'escaneamento' ? p.lidas() : [],
    fimEm: S.timer && S.timer.fase === 'escaneamento' && S.tempoAuto ? S.timer.inicio + S.timer.duracao * 1000 : null,
  });
}
function receberLeituras(lista) {
  const p = S.partida;
  if (!p || p.fase !== 'escaneamento' || !Array.isArray(lista)) return;
  let mudou = false;
  for (const l of lista) if (l && p.registrarLeitura(+l.placa, l.letra, !!l.duvida)) mudou = true;
  if (mudou) { atualizarGradeLeitura(); enviarEstado(); }
}

// ---------- TURMA ----------
function abrirTurma(nova) {
  const tu = nova ? null : turmaAtual();
  S.editando = tu ? JSON.parse(JSON.stringify(tu)) : { nome: '', alunos: [] };
  S.editando.nomeOriginal = tu ? tu.nome : null;
  $('t-nome').value = S.editando.nome || t('turma.nomePadrao', { n: S.turmas.turmas.length + 1 });
  $('t-nomes').value = S.editando.alunos.map(a => a.nome).join('\n');
  $('t-aviso').textContent = '';
  desenharEntrega();
  mostrarTela('turma');
}
function salvarEditando() {
  const e = S.editando; if (!e || !e.alunos.length) return;
  const nome = $('t-nome').value.trim() || t('turma.nomePadrao', { n: S.turmas.turmas.length + 1 });
  const outra = S.turmas.turmas.find(x => x.nome === nome && x.nome !== e.nomeOriginal);
  if (outra) { $('t-aviso').textContent = t('turma.nomeRepetido'); return false; }
  S.turmas.turmas = S.turmas.turmas.filter(x => x.nome !== e.nomeOriginal);
  S.turmas.turmas.push({ nome, alunos: e.alunos });
  S.turmas.turmas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
  S.turmas.atual = nome; e.nome = nome; e.nomeOriginal = nome;
  if (!Turma.salvarTurmas(S.turmas)) toast(t('turma.naoSalvou'));
  return true;
}
function montarLista() {
  const nomes = Turma.prepararNomes($('t-nomes').value);
  if (!nomes.length) { $('t-aviso').textContent = t('turma.listaVazia'); return; }
  const antes = new Map((S.editando.alunos || []).map(a => [a.nome, a.recebeu]));
  S.editando.alunos = Turma.numerar(nomes, S.cfg.tamanho_kit, S.cfg.recebeu_placa_padrao).map(a => ({ ...a, recebeu: a.placa ? (antes.has(a.nome) ? antes.get(a.nome) : a.recebeu) : false }));
  const sem = S.editando.alunos.filter(a => !a.placa).length;
  $('t-aviso').textContent = sem ? t('turma.passouDoKit', { n: sem, kit: S.cfg.tamanho_kit }) : t('turma.listaPronta', { n: nomes.length });
  if (salvarEditando() !== false) desenharEntrega();
}
function desenharEntrega() {
  const e = S.editando;
  $('t-titulo-impressao').textContent = t('turma.tituloImpressao', { turma: $('t-nome').value || '' });
  $('t-lista').innerHTML = e.alunos.length ? e.alunos.map((a, i) => `<tr class="${a.placa ? '' : 'sem-placa'}${a.recebeu ? '' : ' nao-recebeu'}">
      <td class="placa-col">${a.placa ? esc(t('turma.placaSeta', { n: a.placa })) : esc(t('turma.semPlaca'))}</td><td>${esc(a.nome)}</td>
      <td class="nao-imprimir">${a.placa ? `<label class="check"><input type="checkbox" data-i="${i}" ${a.recebeu ? 'checked' : ''}><span>${esc(t('turma.recebeu'))}</span></label>` : ''}</td></tr>`).join('')
    : `<tr><td colspan="3" class="suave">${esc(t('turma.vazia'))}</td></tr>`;
}

// ---------- JOGO ----------
function comecarPartida() {
  const b = S.banco; if (!b) return;
  const tu = turmaAtual();
  const nKit = Math.max(1, Math.min(S.cfg.tamanho_kit, +$('n-placas').value || 0));
  const placas = Turma.placasDaPartida(tu, nKit);
  const n = Math.max(1, Math.min(b.questoes.length, +$('n-questoes').value || b.questoes.length));
  const lista = $('k-embaralhar').checked ? embaralhar(b.questoes) : b.questoes;
  S.cfg.tempo_questao_s = Math.max(10, +$('n-tempo').value || 90);
  S.cfg.tempo_escaneamento_s = Math.max(10, +$('n-escaneamento').value || 60);
  S.nomesProj = $('k-nomes').checked;
  S.modoTeste = $('k-teste').checked;
  S.nomes = Turma.nomesPorPlaca(tu);
  S.turmaNome = tu ? tu.nome : '';
  S.partida = new Partida({ banco: b, questoes: lista.slice(0, n), placas, historico: somarHistorico(S.historico) });
  S.historicoGravado = false;
  S.proj = { acertou: !!S.cfg.projecao_quem_acertou, pct: !!S.cfg.projecao_porcentagem, ganhos: !!S.cfg.projecao_ganhos };
  S.partida.iniciar();
  mostrarTela('jogo');
  entrarFase();
}

function desenharQuestao() {
  const p = S.partida, r = p.rodada;
  $('q-num').textContent = t('jogo.questaoDe', { n: p.indice + 1, total: p.rodadas.length });
  $('q-valor').textContent = t('jogo.valor', { p: r.P.toLocaleString('pt-BR'), dobro: (2 * r.P).toLocaleString('pt-BR') });
  $('q-contexto').textContent = r.q.contexto; $('q-contexto').hidden = !r.q.contexto;
  $('q-comando').textContent = r.q.comando;
  const img = $('q-imagem');
  if (r.q.imagem) { img.src = r.q.imagem; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
  $('q-alternativas').innerHTML = p.alternativasNaTela().map(a => `<li data-letra="${a.letra}"><span class="letra">${a.letra}</span><span class="texto">${esc(a.texto)}</span></li>`).join('');
  $('quadro').scrollTop = 0;
}

// A questão nunca sai da tela: se não couber, a letra diminui até caber (mínimo 60%).
function ajustarTamanho() {
  const q = $('quadro'); if (!q || document.body.dataset.tela !== 'jogo') return;
  let e = 1; q.style.setProperty('--escala', e);
  while (q.scrollHeight > q.clientHeight + 1 && e > 0.6) { e = Math.round((e - 0.05) * 100) / 100; q.style.setProperty('--escala', e); }
  const certa = q.querySelector('li.certa'); if (certa) certa.scrollIntoView({ block: 'nearest' });
}

function duracaoDaFase(fase) {
  const c = S.cfg;
  if (fase === 'questao') return S.tempoAuto ? Math.max(5, c.tempo_questao_s - c.contagem_em_seguida_s) : null;
  if (fase === 'em_seguida') return c.contagem_em_seguida_s;
  if (fase === 'escaneamento') return S.tempoAuto ? c.tempo_escaneamento_s : null;
  return null;
}
function iniciarTimer() {
  const fase = S.partida.fase;
  S.timer = { fase, inicio: Date.now(), duracao: duracaoDaFase(fase) };
}
function restante() { return S.timer && S.timer.duracao != null ? S.timer.duracao - (Date.now() - S.timer.inicio) / 1000 : null; }

function entrarFase() {
  const p = S.partida;
  if (p.fase === 'fim') return mostrarFim();
  const q = $('quadro');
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

function avancar() {
  const p = S.partida; if (!p) return;
  if (p.fase === 'resultado') {
    if (S.placar) return mostrarPlacar();
    p.proxima(); return entrarFase();
  }
  if (p.fase === 'escaneamento') S.rankingAntes = new Map(p.totais);
  p.avancar();
  entrarFase();
}

function desenharFaixa() {
  const p = S.partida, f = $('faixa'), r = p.rodada;
  f.dataset.fase = p.fase;
  if (p.fase === 'questao') {
    f.innerHTML = `<p class="faixa-texto">${esc(t('jogo.faixa.questao'))}</p>`;
  } else if (p.fase === 'em_seguida') {
    f.innerHTML = `<p class="faixa-texto forte">${esc(t('jogo.faixa.emSeguida'))}</p><span class="contagem" id="contagem"></span>`;
  } else if (p.fase === 'escaneamento') {
    f.innerHTML = `<div class="faixa-linha"><p class="faixa-texto forte">${esc(t('jogo.faixa.escaneamento'))}</p><span class="lidas" id="lidas"></span></div><div class="grade-placas" id="grade"></div>`;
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
  atualizarRelogio();
}

function atualizarGradeLeitura() {
  const p = S.partida, g = $('grade'); if (!g || p.fase !== 'escaneamento') return;
  const lidas = new Set(p.lidas());
  const rest = restante();
  const alerta = rest != null && rest <= S.cfg.destacar_faltantes_s;
  g.innerHTML = p.placas.map(n => `<span class="placa-num ${lidas.has(n) ? 'lida' : (alerta ? 'falta alerta' : 'falta')}">${n}</span>`).join('');
  $('lidas').textContent = t('jogo.faixa.lidas', { n: lidas.size, total: p.placas.length });
  g.dataset.alerta = alerta ? '1' : '';
}

function atualizarRelogio() {
  const p = S.partida; if (!p || !S.timer) return;
  const rel = $('relogio'), rest = restante();
  if (p.fase === 'resultado') { rel.textContent = ''; }
  else if (rest != null) rel.textContent = t('jogo.relogio.restante', { tempo: mmss(rest) });
  else rel.textContent = t('jogo.relogio.decorrido', { tempo: mmss((Date.now() - S.timer.inicio) / 1000) });
  const c = $('contagem'); if (c && rest != null) c.textContent = Math.max(0, Math.ceil(rest));
}

function tique() {
  const p = S.partida; if (!p || p.fase === 'fim' || document.body.dataset.tela !== 'jogo') return;
  atualizarRelogio();
  if (p.fase === 'escaneamento') {
    const rest = restante(), g = $('grade');
    if (g && rest != null && (rest <= S.cfg.destacar_faltantes_s) !== (g.dataset.alerta === '1')) atualizarGradeLeitura();
  }
  const rest = restante();
  if (rest != null && rest <= 0 && p.fase !== 'resultado') avancar();
}

function desenharControles() {
  const p = S.partida;
  const b = $('b-principal');
  const chave = { questao: 'jogo.botoes.escanear', em_seguida: 'jogo.botoes.escanearAgora', escaneamento: 'jogo.botoes.encerrarLeitura',
    resultado: S.placar ? 'jogo.botoes.verPlacar' : (p.ultima ? 'jogo.botoes.verFinal' : 'jogo.botoes.proxima') }[p.fase];
  b.textContent = t(chave);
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

// ---------- PLACAR E FIM ----------
function listaRanking(el, antes) {
  const p = S.partida;
  const rk = p.ranking();
  let pos = 0, ult = null;
  el.innerHTML = rk.map((x, i) => {
    if (x.total !== ult) { pos = i + 1; ult = x.total; }
    const de = antes ? (antes.get(x.placa) ?? 0) : x.total;
    return `<li class="${pos <= 3 ? 'top' + pos : ''}"><span class="pos">${pos}º</span><span class="quem">${esc(rotuloPlaca(x.placa))}</span><b class="pts" data-de="${de}" data-ate="${x.total}">${x.total.toLocaleString('pt-BR')}</b></li>`;
  }).join('');
  el.classList.toggle('muitos', rk.length > 16);
  animarContadores(el);
}
function mostrarPlacar() {
  mostrarTela('placar');
  listaRanking($('placar-lista'), S.rankingAntes);
  $('b-placar-seguir').textContent = t(S.partida.ultima ? 'jogo.botoes.verFinal' : 'jogo.botoes.proxima');
  enviarEstado();
}
function mostrarFim() {
  const p = S.partida;
  mostrarTela('fim');
  if (!S.historicoGravado) { S.historico.push(p.resumoParaHistorico()); S.historicoGravado = true; }
  const feitas = p.rodadas.filter(r => r.resultado).length;
  $('fim-resumo').textContent = t('fim.resumo', { questoes: feitas, total: p.totalTurma().toLocaleString('pt-BR') });
  listaRanking($('fim-lista'), null);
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

// ---------- LIGAÇÕES ----------
function ligar() {
  $('f-banco').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) abrirBancoDeTexto(await f.text()); });
  $('b-exemplo').addEventListener('click', async () => abrirBancoDeTexto(await (await fetch('exemplo/banco-exemplo.json')).text()));
  $('f-historico').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) abrirHistorico(fs); });
  confirmarDuplo($('b-limpar-historico'), () => { S.historico = []; atualizarPreparar(); });
  $('s-turma').addEventListener('change', e => { S.turmas.atual = e.target.value || null; Turma.salvarTurmas(S.turmas); atualizarPreparar(); });
  $('n-placas').addEventListener('input', atualizarPreparar);
  $('n-questoes').addEventListener('input', e => { e.target.dataset.mexeu = '1'; });
  $('b-editar-turma').addEventListener('click', () => abrirTurma(false));
  $('b-nova-turma').addEventListener('click', () => abrirTurma(true));
  $('b-comecar').addEventListener('click', comecarPartida);

  $('t-montar').addEventListener('click', montarLista);
  $('t-nome').addEventListener('change', () => { if (S.editando.alunos.length) salvarEditando(); desenharEntrega(); });
  $('t-lista').addEventListener('change', e => {
    const i = e.target.dataset.i; if (i == null) return;
    S.editando.alunos[+i].recebeu = e.target.checked; salvarEditando();
    e.target.closest('tr').classList.toggle('nao-recebeu', !e.target.checked);
  });
  $('t-voltar').addEventListener('click', () => { mostrarTela('preparar'); atualizarPreparar(); });
  $('t-imprimir').addEventListener('click', () => { desenharEntrega(); window.print(); });
  confirmarDuplo($('t-apagar'), () => {
    S.turmas.turmas = S.turmas.turmas.filter(x => x.nome !== S.editando.nomeOriginal);
    if (S.turmas.atual === S.editando.nomeOriginal) S.turmas.atual = null;
    Turma.salvarTurmas(S.turmas); toast(t('turma.apagada')); mostrarTela('preparar'); atualizarPreparar();
  });
  confirmarDuplo($('t-apagar-tudo'), () => {
    Turma.apagarTudo(); S.turmas = Turma.carregarTurmas(); toast(t('turma.tudoApagado')); mostrarTela('preparar'); atualizarPreparar();
  });

  $('b-principal').addEventListener('click', avancar);
  $('b-placar-seguir').addEventListener('click', () => { S.partida.proxima(); mostrarTela('jogo'); entrarFase(); });
  $('sw-tempo').addEventListener('click', () => { S.tempoAuto = !S.tempoAuto; if (S.partida && S.partida.fase !== 'fim') iniciarTimer(); desenharSwitches(); atualizarRelogio(); enviarEstado(); });
  $('sw-placar').addEventListener('click', () => { S.placar = !S.placar; desenharControles(); });
  for (const [id, k] of [['p-acertou', 'acertou'], ['p-pct', 'pct'], ['p-ganhos', 'ganhos']])
    $(id).addEventListener('click', () => { S.proj[k] = !S.proj[k]; desenharControles(); desenharFaixa(); });
  $('b-reabrir').addEventListener('click', () => { if (S.partida.reabrirLeitura()) entrarFase(); });
  $('b-simular').addEventListener('click', simularLeituras);
  confirmarDuplo($('b-encerrar'), () => { S.partida.encerrarPartida(); entrarFase(); });

  $('b-pdf').addEventListener('click', baixarPDF);
  $('b-csv').addEventListener('click', baixarCSV);
  $('b-nova').addEventListener('click', () => { S.partida = null; mostrarTela('preparar'); atualizarPreparar(); enviarEstado(); });

  document.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, select, button')) return;
    const tela = document.body.dataset.tela;
    if ((e.key === ' ' || e.key === 'Enter') && tela === 'jogo') { e.preventDefault(); avancar(); }
    else if ((e.key === ' ' || e.key === 'Enter') && tela === 'placar') { e.preventDefault(); $('b-placar-seguir').click(); }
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
  $('n-tempo').value = S.cfg.tempo_questao_s;
  $('n-escaneamento').value = S.cfg.tempo_escaneamento_s;
  $('n-placas').max = S.cfg.tamanho_kit;
  $('k-embaralhar').checked = !!S.cfg.embaralhar_ordem_questoes;
  $('k-nomes').checked = !!S.cfg.nomes_na_projecao;
  $('k-teste').checked = params.has('teste');
  ligar();
  mostrarTela('preparar');
  atualizarPreparar();
  iniciarConexao();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
iniciar();

// Para testes automáticos no navegador.
window.__quiz = S;
