// Simulação do quiz (pedido de 29/12): a partida de verdade, com uma turma de mentira e as animações que o professor já aprovou.
// Abre com index.html?simular=1 (ou pela pasta simulacao/). O botão "Próximo" faz o papel do professor: cada clique é o próximo passo da aula.
// As respostas da turma chegam sozinhas. Nada é guardado, e o quiz normal não carrega este arquivo.
//
// Só entram os personagens com animações aprovadas (config/animacoes.json) e, de cada um, só os vídeos com "ok": true.
// Os vídeos sem fundo ficam em animacoes/pNN/sem-fundo/, feitos por recorta.py a partir dos aprovados; lista.json diz onde a base está no quadro.
// Quem não tem animação para o momento fica parado: o painel "Quem faz o quê" mostra quem é.
import { t, carregarTextos } from './textos.js';
import { lerBanco } from './banco.js';
import { definirPersonagens, definirVivos } from './bonecos.js';

// ---------- a partida combinada ----------
// Uma linha por questão. Cada letra é a resposta de uma placa, na ordem de PLACAS:
//   C certa com certeza · c certa com dúvida · E errada com certeza · e errada com dúvida
// Foi procurada por programa, para aparecerem todas as rodadas e o máximo de animações, e para todos passarem pelo alto do placar.
export const PLACAS = [1, 2, 4, 6, 7, 8, 10];
export const ROTEIRO = [
  { respostas: 'CEECcce' },
  { respostas: 'ECECecC', mais2: true },
  { respostas: 'CCCCCCc', especial: 'consenso' },
  { respostas: 'CEeEEEE', especial: 'mare' },
  { respostas: 'CCCCCEC', especial: 'meta' },
  { respostas: 'CCCEeCc' },
  { respostas: 'CeeeccE', especial: 'tudo' },
  { respostas: 'CcceECe', especial: 'dobro' },
];

// ---------- que animação cada situação pede ----------
// Códigos do storyboard modelo v3 (config/animacoes.json). Devolve grupos em ordem de preferência: vale o primeiro em que o personagem tem alguma.
const DA_RODADA = { dobro: 'B', consenso: 'C', meta: 'D', mare: 'E', tudo: 'F' };
const ESPERA_DA_RODADA = { dobro: '16C', consenso: '17C', meta: '18D', mare: '19D', tudo: '20C' };
function resultadoDaRodada({ tipo, aconteceu }, certa, duvida) {
  if (tipo === 'dobro') return certa ? ['16A', '16B'] : ['07'];
  if (tipo === 'tudo') return duvida ? null : certa ? ['20A'] : ['20B'];
  if (tipo === 'consenso') return aconteceu ? ['17A'] : certa ? null : ['17B'];
  if (tipo === 'meta') return aconteceu ? certa ? ['18A'] : ['18B'] : ['18C'];
  return aconteceu ? certa ? ['19A'] : ['19B'] : certa ? null : ['19C'];
}
//   o: as opções que boneco() recebeu · rodada: tipo da rodada especial da questão · res: o que aconteceu nela · linha: a resposta dele · lugar: 1 a 3 no pódio
export function pedidos(o, { rodada = null, res = null, linha = null, lugar = 0 } = {}) {
  const { categoria = 'espera', situacao = '', vel = 0, grande = false } = o;
  const espera = vel >= 2 && categoria !== 'confirmacao' ? [[vel >= 5 ? '14C' : vel >= 3 ? '14B' : '14A'], ['14'], ['01']] : [['01']];
  let acao = [];
  if (lugar) acao = [['10' + 'ABC'[lugar - 1]], ['10'], ['09'], ['04']];
  else if (categoria === 'conquista' && grande) acao = [...(rodada === 'mare' ? [['19A']] : []), ['13'], ['09'], ['04']];
  else if (situacao === 'mais_tempo') acao = [['12']];
  else if (categoria === 'evento') acao = [['11' + (DA_RODADA[rodada] || 'A')], ['11A']];
  else if (categoria === 'confirmacao') { acao = [['02']]; if (rodada) espera.unshift([ESPERA_DA_RODADA[rodada]]); }
  else if (situacao === 'conquista') acao = [['09'], ['04']];
  else if (situacao === 'perdeu_sequencia') acao = [['15'], ['06'], ['05']];
  else if (/^(acertou|errou)/.test(situacao)) {
    const certa = situacao.startsWith('acertou'), duvida = situacao.endsWith('duvida'), comum = certa ? (duvida ? ['03'] : ['04']) : duvida ? ['05'] : ['06'];
    const daRodada = res && linha && resultadoDaRodada(res, certa, duvida);
    acao = daRodada ? [daRodada, comum] : [comum];
  }
  return { acao, espera };
}
// Das animações do personagem ({ código: [ids] }), a do primeiro grupo que existe; entre as que servem, a que apareceu menos.
export function escolher(tem, grupos, vezes = new Map(), chave = '') {
  for (const g of grupos) {
    const serve = Object.keys(tem).filter(c => g.some(x => c === x || (x.length === 2 && c.startsWith(x)))).flatMap(c => tem[c]);
    if (!serve.length) continue;
    const conta = id => vezes.get(chave + id) || 0, id = serve.reduce((a, b) => conta(b) < conta(a) ? b : a);
    vezes.set(chave + id, conta(id) + 1); return id;
  }
  return null;
}

// ---------- os vídeos ----------
const V = new Map(); // placa -> { nome, pasta, tem: { código: [ids] }, titulo: { id: nome }, medidas: { id: { larg, x, y, prop } }, parado, base }
const vezes = new Map();
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const escAttr = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function carregarVideos() {
  const ler = async u => (await fetch(u, { cache: 'no-cache' })).json(), { personagens, estados } = await ler('config/animacoes.json');
  const nomes = new Map(estados.flatMap(e => e.animacoes.map(a => [a.cod, a.nome])));
  await Promise.all(personagens.filter(p => PLACAS.includes(p.placa)).map(async p => {
    const [lista, limpos] = await Promise.all([ler(p.pasta + 'lista.json'), ler(p.pasta + 'sem-fundo/lista.json')]), tem = {}, titulo = {};
    for (const [cod, vs] of Object.entries(lista.animacoes)) for (const v of vs) {
      const id = v.arq.replace(/\.\w+$/, ''); if (!v.ok || !limpos.videos[id]) continue;
      (tem[cod] = tem[cod] || []).push(id); titulo[id] = v.nome || nomes.get(cod) || cod;
    }
    V.set(p.placa, { nome: p.nome.replace(/^#\d+: /, ''), pasta: p.pasta + 'sem-fundo/', tem, titulo, medidas: limpos.videos, parado: limpos.parado, base: limpos.base, rosto: limpos.rosto });
  }));
}
// A base do vídeo cai em cima do lugar da base do boneco: 52 de 64 de largura, com o pé em 83 de 84 (js/bonecos.js).
const lugarDe = m => {
  const larg = 52 / 64 / m.larg, alt = larg / m.prop * 64 / 84, pc = v => (v * 100).toFixed(2) + '%';
  return `width:${pc(larg)};left:${pc(.5 - m.x * larg)};top:${pc(83 / 84 - m.y * alt)};height:${pc(alt)}`;
};
let S = null; // o estado do quiz (js/app-pc.js)
function filme(placa, o) {
  const p = V.get(+placa); if (!p) return '';
  const partida = S.partida, r = partida && partida.rodada, res = r && r.resultado, final = o.extra === 'grande';
  const ctx = { rodada: r && r.especial, res: res && res.especial, linha: res && res.linhas.find(l => l.placa === +placa), lugar: final ? partida.ranking().findIndex(x => x.placa === +placa) + 1 : 0 };
  const { acao, espera } = pedidos(o, ctx), fez = acao.length ? escolher(p.tem, acao, vezes, placa + '/') : null, fica = escolher(p.tem, espera, vezes, placa + '/');
  // Depois da ação ele espera: uma variação e a respiração, em volta. Na sequência de certezas, só a corrida.
  const calmo = fica && fica.startsWith('01') && p.tem['01A'] ? p.tem['01A'][0] : null, fila = [fez, fica, calmo !== fica ? calmo : null].filter(Boolean);
  const falta = acao.length && !fez, volta = fica ? fez ? 1 : 0 : -1, atraso = fez ? o.atraso : (o.i || 0) * 260;
  return `<span class="boneco filme${o.extra ? ' ' + escAttr(o.extra) : ''}" data-cat="${escAttr(o.categoria)}" data-placa="${+placa}" aria-hidden="true"><bn-filme data-placa="${+placa}" data-fila="${fila.join(' ')}" data-volta="${volta}" data-atraso="${Math.max(0, atraso || 0)}"${falta ? ` data-falta="${escAttr(acao[0].join(' ou '))}"` : ''}>` +
    `${p.base ? `<img class="bf-base" src="${p.pasta}${p.base.arq}" alt="" style="${lugarDe(p.base)}">` : ''}<img class="bf-parado" src="${p.pasta}${p.parado.arq}" alt="" style="${lugarDe(p.parado)}"></bn-filme></span>`;
}
// <bn-filme>: toca a fila de vídeos sem emenda. Cada vídeo só aparece quando já tem imagem; até lá fica o que estava antes.
class BonecoFilme extends (globalThis.HTMLElement || class {}) {
  connectedCallback() {
    if (this.fila) return; const { placa, fila, volta, atraso } = this.dataset;
    this.p = V.get(+placa); this.fila = fila ? fila.split(' ') : []; this.volta = +volta; this.k = -1;
    if (!this.fila.length || semMovimento()) return;
    this.prox = this.abrir(0); this.hora = setTimeout(() => this.seguir(), +atraso);
    this.mostrar(this.prox); // o primeiro quadro já aparece enquanto espera a vez
  }
  disconnectedCallback() { clearTimeout(this.hora); this.fim = true; for (const v of this.querySelectorAll('video')) { v.pause(); v.removeAttribute('src'); v.load(); } }
  abrir(k) {
    const v = document.createElement('video'), id = this.fila[k]; Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: `${this.p.pasta}${id}.webm` });
    v.disablePictureInPicture = true; v.style.cssText = lugarDe(this.p.medidas[id]) + ';opacity:0'; v.k = k; this.append(v);
    v.addEventListener('ended', () => this.seguir()); v.addEventListener('error', () => { if (!this.fim) v.falhou = true; }); return v;
  }
  mostrar(v) {
    const ver = () => { if (this.fim || v.tirado) return; v.style.opacity = 1; for (const x of [...this.children]) if (x !== v && x !== this.prox && !x.classList.contains('bf-base')) { x.tirado = true; x.remove(); } };
    v.requestVideoFrameCallback ? v.requestVideoFrameCallback(ver) : v.addEventListener('loadeddata', ver, { once: true });
  }
  // Fora da tela (a apresentação que já passou, o pódio na vista da lista), o vídeo para e continua quando voltar.
  descansar(sim) { if (!!this.parou === sim) return; this.parou = sim; for (const v of this.querySelectorAll('video')) if (v.k === this.k && v !== this.prox && !v.ended) sim ? v.pause() : v.play().catch(() => {}); }
  seguir() {
    const v = this.prox; if (this.fim || !v) return; if (v.falhou) { this.prox = null; return; }
    this.k = v.k; const depois = v.k + 1 < this.fila.length ? v.k + 1 : this.volta; this.prox = null;
    v.play().catch(() => {}); if (v.style.opacity !== '1') this.mostrar(v);
    if (depois === v.k) v.loop = true; else if (depois >= 0) this.prox = this.abrir(depois);
  }
}
// Baixa o resto aos poucos, para a troca de tela não esperar a internet.
async function adiantar() {
  const todos = [...V.values()].flatMap(p => Object.values(p.tem).flat().map(id => `${p.pasta}${id}.webm`));
  const puxa = async () => { while (todos.length) { try { await (await fetch(todos.shift())).arrayBuffer(); } catch (e) { return; } } };
  await Promise.all([puxa(), puxa(), puxa()]);
}

// ---------- o professor de mentira ----------
let app = null, relogio = 0; const botoes = {};
const $ = id => document.getElementById(id);
const doRoteiro = () => ROTEIRO[S.partida.indice];
function leituraDe(i) {
  const p = S.partida, x = doRoteiro().respostas[i], g = p.rodada.gabarito, certa = /c/i.test(x), errada = 'ABCD'.replace(g, '')[(i + p.indice) % 3];
  return { placa: PLACAS[i], letra: certa ? g : errada, duvida: x === x.toLowerCase() };
}
// As placas são lidas uma por uma, fora de ordem, como na câmera.
function lerAosPoucos() {
  clearInterval(relogio); const p = S.partida, questao = p.indice, ordem = [3, 0, 5, 1, 6, 2, 4];
  relogio = setInterval(() => {
    if (S.partida !== p || p.fase !== 'escaneamento' || p.indice !== questao) return clearInterval(relogio);
    const i = ordem.find(k => !p.rodada.leituras.has(PLACAS[k])); if (i === undefined) return clearInterval(relogio);
    app.receberLeituras([leituraDe(i)]);
  }, 650);
}
const fase = () => document.body.dataset.tela === 'jogo' ? S.partida.fase : document.body.dataset.tela;
const vaiDarTempo = () => fase() === 'questao' && doRoteiro().mais2 && !S.partida.rodada.deuTempo;
function proximo() {
  if (!S.partida || S.partida.fase === 'fim') return;
  if (vaiDarTempo()) { S.partida.rodada.deuTempo = true; app.maisTempo(); return painel(); }
  if (fase() === 'escaneamento') app.receberLeituras(PLACAS.map((p, i) => leituraDe(i)).filter(l => !S.partida.rodada.leituras.has(l.placa)));
  app.acaoPrincipal();
  if (fase() === 'escaneamento') lerAosPoucos();
  painel();
}
function comecar() {
  vezes.clear();
  S.turmaModo = 'salva'; S.turmas = { atual: t('simulacao.turma'), turmas: [{ nome: t('simulacao.turma'), alunos: PLACAS.map(placa => ({ placa, nome: V.get(placa).nome, recebeu: true })) }] };
  S.historico = []; S.historicoPulado = true; $('n-questoes').max = S.banco.questoes.length; $('n-questoes').value = ROTEIRO.length; $('k-embaralhar').checked = false; $('k-placar').checked = true;
  for (const el of document.querySelectorAll('#k-dobro, [id^="k-r-"]')) el.checked = false;
  app.comecarPartida();
  S.partida.rodadas.forEach((r, i) => { r.especial = (ROTEIRO[i] || {}).especial || null; r.dobro = r.especial === 'dobro'; });
  painel();
}

// ---------- painel "Quem faz o quê" ----------
// Lê o que está na tela agora, e não o que foi pedido: se um vídeo não abriu, aparece como parado.
function painel() {
  for (const f of document.querySelectorAll('bn-filme')) if (f.descansar) f.descansar(!f.offsetParent);
  const el = $('sim-lista'), passo = $('sim-passo'); if (!el) return;
  const naTela = [...document.querySelectorAll('.tela:not([hidden]) bn-filme')].filter(f => f.offsetParent), h = !$('heroi').hidden;
  const linhas = naTela.filter(f => !h || f.closest('#heroi')).map(f => {
    const p = V.get(+f.dataset.placa), id = f.k >= 0 ? f.fila[f.k] : '';
    const falta = f.dataset.falta ? ` <small>${escAttr(t('simulacao.falta', { cod: f.dataset.falta }))}</small>` : '';
    return `<li><b>${escAttr(p.nome)}</b> ${id ? `${id} ${escAttr(p.titulo[id])}` : escAttr(t('simulacao.parado'))}${falta}</li>`;
  }).join('') || `<li>${escAttr(t('simulacao.ninguem'))}</li>`;
  if (el.dataset.agora !== linhas) { el.dataset.agora = linhas; el.innerHTML = linhas; }
  const chave = document.body.dataset.tela === 'fim' ? '' : vaiDarTempo() ? botoes.mais2 : botoes[{ apresentacao: 'mostrarQuestao', questao: 'escanear', prorrogacao: 'escanear', escaneamento: 'encerrarLeitura', resultado: 'verPlacar' }[fase()]] || (S.partida && S.partida.ultima ? botoes.verFinal : botoes.proxima);
  passo.textContent = chave ? t('simulacao.professor', { botao: chave }) : '';
}

export async function iniciarSimulacao(estado, acoes) {
  S = estado; app = acoes; S.heroiMs = 9000; document.body.classList.add('simulando');
  document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="css/simulacao.css">');
  await carregarVideos();
  if (!customElements.get('bn-filme')) customElements.define('bn-filme', BonecoFilme);
  // Nas listas e nos nomes, o rosto também é o do personagem aprovado.
  definirPersonagens(Object.fromEntries([...V].map(([placa, p]) => [placa, { nome: p.nome, poses: { parado: p.pasta + p.parado.arq }, rosto: { parado: p.rosto } }])));
  definirVivos(filme);
  S.banco = lerBanco(await (await fetch('exemplo/banco-exemplo.json')).text());
  // Todos os botões principais viram "Próximo"; o painel diz qual seria no quiz de verdade.
  const b = (await carregarTextos('pt-BR')).jogo.botoes; Object.assign(botoes, b);
  for (const k of ['mostrarQuestao', 'escanear', 'encerrarLeitura', 'verPlacar', 'proxima', 'verFinal']) b[k] = t('simulacao.proximo');
  document.title = t('simulacao.titulo');
  const el = document.createElement('div');
  el.innerHTML = `<dialog class="sim-inicio" id="sim-inicio"><h2>${t('simulacao.titulo')}</h2><p>${t('simulacao.explica')}</p><button class="btn pri grande" id="sim-comecar" autofocus>${t('simulacao.comecar')}</button></dialog>
    <details class="sim-painel" id="sim-painel"><summary>${t('simulacao.painel')}</summary><div><p id="sim-passo"></p><ul id="sim-lista"></ul></div></details>`;
  document.body.append(...el.children);
  $('sim-inicio').addEventListener('cancel', e => e.preventDefault());
  $('sim-comecar').addEventListener('click', () => { $('sim-inicio').close(); comecar(); adiantar(); });
  $('sim-inicio').showModal();
  $('sim-painel').firstElementChild.addEventListener('click', e => { if (e.detail) e.currentTarget.blur(); }); // depois do clique, o Espaço volta a ser do Próximo
  // O clique e o Espaço passam primeiro por aqui.
  addEventListener('click', e => { if (e.target.closest('#b-principal, #b-placar-seguir')) { e.stopPropagation(); proximo(); } else if (e.target.closest('#b-nova')) { e.stopPropagation(); S.partida = null; comecar(); } }, true);
  addEventListener('keydown', e => {
    if (e.key !== ' ' && e.key !== 'Enter') return; if (e.target.closest('summary')) return e.stopPropagation();
    if (e.target.closest('input, textarea, select, button, dialog') || !['jogo', 'placar'].includes(document.body.dataset.tela)) return;
    e.preventDefault(); e.stopPropagation(); if (!e.repeat) proximo();
  }, true);
  setInterval(painel, 400);
}
