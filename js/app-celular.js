// Celular do professor: lê as placas pela câmera e manda só NÚMERO + LETRA + certeza/dúvida para o PC.
// V2-3: a câmera só liga para escanear (liga sozinha no escaneamento e desliga quando ele acaba).
// V2-9 (aprovado 17/12): só o professor vê o celular. No escaneamento, o vídeo fica ao vivo por baixo e,
// por cima de cada placa, aparece o nome do estudante e o resultado (consultoria 2, 22/12: símbolo + cor, sem palavras):
//   ✓ verde = certa · ✗ vermelho = errada · cor lisa = certeza · cor listrada = dúvida.
// Para isso o PC manda, só durante o escaneamento, a resposta certa e os nomes. Nada fica salvo no celular.
import { carregarTextos, t, aplicarTextos } from './textos.js';
import { abrirConexao } from './conexao.js';
import { Pavio } from './pavio.js';
import { boneco, carregarPersonagens, numeroDe } from './bonecos.js';

const $ = id => document.getElementById(id);
const MAXLADO = 1920;          // maior lado analisado por quadro (câmera ao vivo)
const MAXLADO_FOTO = 4096;     // foto: usa mais resolução (alunos longe)
const REENVIO_MS = 3000;       // reenvia as leituras confirmadas, caso alguma mensagem se perca

const hash = new URLSearchParams(location.hash.slice(1));
const C = {
  cfg: {}, cv: null, leitor: null, conexao: null, pares: 0,
  estado: { fase: 'preparando', questao: 0, total: 0, placas: [], lidas: [], botao: null, prorrogar: false, mais2: false, prazo: null, gabarito: null, nomes: {}, historico: false, histDisponivel: false },
  esperandoDesde: null,
  candidatos: new Map(), // placa -> { chave, n }
  enviadas: new Map(),   // placa -> { placa, letra, duvida }
  camera: null, chaveQuestao: null, pavio: null, cameraFalhou: false,
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg, ms = 4000) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), ms); }
function status(txt, tipo = '') { const s = $('c-status'); if (s.textContent !== txt) s.textContent = txt; s.className = 'cel-status ' + tipo; }

// ---------- leitor (OpenCV) ----------
function carregarOpenCV() {
  status(t('celular.carregandoLeitor'));
  const s = document.createElement('script');
  s.src = 'vendor/opencv.js'; s.async = true;
  s.onload = esperarCv;
  s.onerror = () => status(t('celular.erroLeitor'), 'erro');
  document.body.appendChild(s);
}
function esperarCv() {
  const c = window.cv;
  if (c && c.Mat && c.getPredefinedDictionary) { C.cv = c; return leitorPronto(); }
  if (c instanceof Promise) { c.then(m => { window.cv = m; esperarCv(); }); return; }
  setTimeout(esperarCv, 150);
}
function leitorPronto() {
  try { C.leitor = window.LeitorPlacas.criar(C.cv); }
  catch (e) { status(t('celular.erroLeitor'), 'erro'); return; }
  $('c-camera').disabled = false;
  $('c-foto-btn').removeAttribute('aria-disabled');
  atualizarTela();
  sincronizarCamera();
}

function lerImagem(fonte, w, h, maxLado) {
  const cv = C.cv;
  const k = Math.min(1, maxLado / Math.max(w, h)); const W = Math.round(w * k), H = Math.round(h * k);
  const cnv = lerImagem.cnv || (lerImagem.cnv = document.createElement('canvas'));
  cnv.width = W; cnv.height = H;
  const g = cnv.getContext('2d', { willReadFrequently: true }); g.drawImage(fonte, 0, 0, W, H);
  const rgba = cv.matFromImageData(g.getImageData(0, 0, W, H)); const gray = new cv.Mat(); cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY); rgba.delete();
  let r; try { r = C.leitor.ler(gray); } finally { gray.delete(); }
  for (const x of r) { x.pts = x.pts.map(([a, b]) => [a / k, b / k]); x.cx /= k; x.cy /= k; }
  return r;
}

// Resultado de cada placa lida. Sem resposta certa conhecida, ou placa fora da turma: neutro.
function resultadoDaLeitura(r) {
  const e = C.estado;
  if (!e.placas.includes(r.aluno) || !e.gabarito) return 'neutro';
  return r.letra === e.gabarito ? 'certa' : 'errada';
}
const COR_RESULTADO = { certa: '--cel-certa', errada: '--cel-errada', neutro: '--cor-neutro' };
function rotulo(placa) { return C.estado.nomes[placa] || String(numeroDe(placa)); }

// O vídeo cobre a tela (as sobras saem pelos lados). Vídeo deitado em tela em pé perderia demais: aí ele aparece inteiro.
function ajustarEncaixe(w, h, aoVivo) {
  const v = $('c-visor'), cobre = aoVivo && (w <= h || v.clientWidth >= v.clientHeight);
  v.classList.toggle('inteiro', !cobre);
  return cobre;
}

// Ao vivo (video): o canvas fica por cima do vídeo e recebe só as marcações.
// Foto: o canvas desenha a foto e as marcações.
function desenhar(fonte, w, h, leituras, aoVivo) {
  const cnv = $('c-canvas');
  const k = Math.min(1, 1280 / Math.max(w, h));
  const W = Math.round(w * k), H = Math.round(h * k);
  if (cnv.width !== W || cnv.height !== H) { cnv.width = W; cnv.height = H; }
  $('c-video').hidden = !aoVivo;
  const cobre = ajustarEncaixe(w, h, aoVivo);
  // escala = pontos da tela por ponto do canvas; margem = quanto do canvas fica fora da tela em cada lado
  const cw = cnv.clientWidth || W, ch = cnv.clientHeight || H;
  const escala = (cobre ? Math.max : Math.min)(cw / W, ch / H) || 1;
  const margem = Math.max(0, (W - cw / escala) / 2);
  const g = cnv.getContext('2d');
  g.clearRect(0, 0, W, H);
  if (!aoVivo) g.drawImage(fonte, 0, 0, W, H);
  const cs = getComputedStyle(document.documentElement);
  const fs = Math.max(17 / escala, W / 34);
  // Primeiro as placas, depois os nomes: um nome nunca fica embaixo da placa do vizinho.
  const prontas = leituras.map(r => ({ r, p: r.pts.map(([x, y]) => [x * k, y * k]), res: resultadoDaLeitura(r) }));
  for (const { r, p, res } of prontas) marcarPlaca(g, p, res, r.duvida, cs.getPropertyValue(COR_RESULTADO[res]).trim() || '#777');
  g.font = `800 ${fs}px "Atkinson Hyperlegible Next", system-ui, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
  const ocupado = [];
  for (const { r, p } of prontas.sort((a, b) => a.r.cy - b.r.cy)) {
    const txt = rotulo(r.aluno), tw = g.measureText(txt).width + fs * 0.9, alt = fs * 1.45;
    const x = Math.max(margem + 4, Math.min(W - margem - tw - 4, r.cx * k - tw / 2)), ys = p.map(q => q[1]);
    // Em cima da placa; se outro nome já estiver ali, embaixo; se nem ali couber, desce até achar lugar.
    const bate = y => ocupado.find(o => x < o.x + o.tw && o.x < x + tw && y < o.y + alt && o.y < y + alt);
    let y = Math.max(2, Math.min(...ys) - alt - fs * 0.35);
    if (bate(y)) { y = Math.max(...ys) + fs * 0.35; for (let o, n = 0; (o = bate(y)) && n < 12; n++) y = o.y + alt + 2; }
    ocupado.push({ x, y, tw });
    g.fillStyle = 'rgba(20, 14, 45, .86)'; g.beginPath(); g.roundRect ? g.roundRect(x, y, tw, alt, alt / 2) : g.rect(x, y, tw, alt); g.fill();
    g.fillStyle = '#fff'; g.fillText(txt, x + fs * 0.45, y + alt / 2 + fs * 0.04);
  }
}

// Por dentro da placa: cor lisa = certeza, listrada = dúvida; ✓ ou ✗ por cima. O símbolo diz o resultado mesmo sem ver a cor.
function marcarPlaca(g, p, res, duvida, cor) {
  const lado = Math.min(...p.map(([x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return Math.hypot(a - x, b - y); }));
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  const cx = xs.reduce((s, v) => s + v, 0) / p.length, cy = ys.reduce((s, v) => s + v, 0) / p.length;
  const contorno = () => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  contorno(); g.save(); g.clip();
  g.globalAlpha = 0.88;
  if (!duvida) { g.fillStyle = cor; g.fill(); }
  else {
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), passo = Math.max(8, lado / 4);
    g.fillStyle = '#fff'; g.fill();
    g.strokeStyle = cor; g.lineCap = 'butt'; g.lineWidth = passo * 0.55; g.beginPath();
    for (let x = x0 - (y1 - y0); x < x1 + passo; x += passo) { g.moveTo(x, y1); g.lineTo(x + (y1 - y0), y0); }
    g.stroke();
  }
  g.restore();
  const esp = Math.max(3, lado * 0.07);
  contorno(); g.strokeStyle = '#fff'; g.lineWidth = esp * 1.9; g.stroke();
  contorno(); g.strokeStyle = cor; g.lineWidth = esp; g.stroke();
  if (res !== 'neutro') {
    const r = lado * 0.27;
    const traco = () => { g.beginPath(); if (res === 'certa') { g.moveTo(cx - r, cy + r * 0.05); g.lineTo(cx - r * 0.25, cy + r * 0.75); g.lineTo(cx + r, cy - r * 0.75); } else { g.moveTo(cx - r * 0.8, cy - r * 0.8); g.lineTo(cx + r * 0.8, cy + r * 0.8); g.moveTo(cx + r * 0.8, cy - r * 0.8); g.lineTo(cx - r * 0.8, cy + r * 0.8); } };
    traco(); g.strokeStyle = duvida ? cor : 'rgba(20, 14, 45, .55)'; g.lineWidth = lado * 0.27; g.stroke();
    traco(); g.strokeStyle = '#fff'; g.lineWidth = lado * 0.14; g.stroke();
  }
  g.restore();
}

// Confirma a leitura quando a mesma resposta aparece em N quadros seguidos (evita leitura falsa).
function somar(leituras, quadrosParaConfirmar) {
  if (C.estado.fase !== 'escaneamento') return;
  const turma = new Set(C.estado.placas);
  const novas = [];
  for (const r of leituras) {
    if (!turma.has(r.aluno)) continue; // número fora da turma: ignora
    const chave = r.letra + (r.duvida ? '?' : '');
    const c = C.candidatos.get(r.aluno);
    if (c && c.chave === chave) c.n++; else C.candidatos.set(r.aluno, { chave, n: 1 });
    const cc = C.candidatos.get(r.aluno);
    const env = C.enviadas.get(r.aluno);
    if (cc.n >= quadrosParaConfirmar && (!env || env.letra !== r.letra || env.duvida !== r.duvida)) {
      const l = { placa: r.aluno, letra: r.letra, duvida: r.duvida };
      C.enviadas.set(r.aluno, l); novas.push(l);
      if (navigator.vibrate) navigator.vibrate(30);
    }
  }
  if (novas.length) { C.conexao && C.conexao.enviarLeituras(novas); desenharGrade(); desenharFaltam(); }
}

// ---------- câmera (V2-3: só liga para escanear) ----------
async function ligarCamera() {
  if (C.camera || C.ligando) return;
  C.ligando = true;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); }
  catch (e) { C.ligando = false; C.cameraFalhou = true; toast(t('celular.cameraNegada'), 7000); atualizarTela(); return; }
  C.ligando = false;
  if (C.estado.fase !== 'escaneamento') { stream.getTracks().forEach(tr => tr.stop()); return; } // o escaneamento acabou enquanto abria
  C.cameraFalhou = false;
  const v = $('c-video'); v.srcObject = stream; v.hidden = false;
  try { await v.play(); } catch (e) { /* alguns navegadores pedem toque: o botão continua na tela */ }
  let wake = null; try { wake = await navigator.wakeLock?.request('screen'); } catch (e) { /* sem wake lock */ }
  C.camera = { stream, ativo: true, wake };
  const passo = () => {
    if (!C.camera || !C.camera.ativo) return;
    if (v.videoWidth) {
      const leit = lerImagem(v, v.videoWidth, v.videoHeight, MAXLADO);
      desenhar(v, v.videoWidth, v.videoHeight, leit, true);
      somar(leit, C.cfg.leitura_quadros_para_confirmar || 2);
    }
    setTimeout(passo, 40);
  };
  passo();
  atualizarTela();
}
function desligarCamera() {
  if (!C.camera) return;
  C.camera.ativo = false; C.camera.stream.getTracks().forEach(tr => tr.stop());
  try { C.camera.wake && C.camera.wake.release(); } catch (e) { /* ok */ }
  C.camera = null;
  const v = $('c-video'); v.srcObject = null; v.hidden = true;
  const cnv = $('c-canvas'); cnv.getContext('2d').clearRect(0, 0, cnv.width, cnv.height);
  atualizarTela();
}
// Liga no escaneamento, desliga fora dele.
function sincronizarCamera() {
  if (!C.leitor) return;
  if (C.estado.fase === 'escaneamento') { if (!C.camera && !C.cameraFalhou) ligarCamera(); }
  else {
    C.cameraFalhou = false; desligarCamera();
    const cnv = $('c-canvas'); cnv.getContext('2d').clearRect(0, 0, cnv.width, cnv.height);
  }
}
async function lerFoto(file) {
  if (!C.leitor) return;
  if (C.estado.fase !== 'escaneamento') { toast(t('celular.aguardeEscaneamento')); return; }
  toast(t('celular.lendoFoto'), 15000);
  let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { try { bmp = await createImageBitmap(file); } catch (e2) { toast(t('celular.fotoInvalida')); return; } }
  const leit = lerImagem(bmp, bmp.width, bmp.height, MAXLADO_FOTO);
  desenhar(bmp, bmp.width, bmp.height, leit, false);
  somar(leit, 1); // foto: um quadro basta (como no leitor aprovado)
  toast(t('celular.fotoLida', { n: leit.filter(r => C.estado.placas.includes(r.aluno)).length }));
  atualizarTela();
}

// ---------- estado vindo do PC ----------
function receberEstado(e) {
  if (!e || typeof e !== 'object') return;
  const chave = e.questao + ':' + (e.fase === 'escaneamento' ? 'esc' : 'outro');
  if (chave !== C.chaveQuestao) { C.candidatos.clear(); C.enviadas.clear(); C.chaveQuestao = chave; }
  for (const id of ['c-principal', 'c-prorrogar', 'c-mais2']) $(id).disabled = false;
  const nomes = {};
  if (e.nomes && typeof e.nomes === 'object') for (const [k, v] of Object.entries(e.nomes)) nomes[+k] = String(v);
  C.estado = { fase: e.fase, questao: e.questao | 0, total: e.total | 0, placas: (e.placas || []).map(Number), lidas: (e.lidas || []).map(Number),
    botao: typeof e.botao === 'string' ? e.botao : null, prorrogar: !!e.prorrogar, mais2: !!e.mais2,
    gabarito: typeof e.gabarito === 'string' ? e.gabarito : null, nomes,
    historico: !!e.historico, histDisponivel: !!e.histDisponivel,
    prazo: e.prazo && typeof e.prazo === 'object' ? { ...e.prazo, fimEm: Date.now() + (+e.prazo.restMs || 0) } : null };
  document.body.dataset.fase = C.estado.fase;
  if (['padrao', 'quiz-saep', 'escolar'].includes(e.tema)) document.documentElement.dataset.tema = e.tema;
  sincronizarCamera();
  atualizarTela();
}

// Gaveta "Faltam N": mostra só quem ainda não foi lido.
function placasQueFaltam() {
  const e = C.estado; if (e.fase !== 'escaneamento') return [];
  const lidas = new Set([...e.lidas, ...C.enviadas.keys()]);
  return e.placas.filter(n => !lidas.has(n));
}
function desenharGrade() {
  $('c-grade').innerHTML = placasQueFaltam().map(n => `<span class="placa-num falta">${esc(rotulo(n))}</span>`).join('');
}

// P5 (V3): carregamento até achar o computador; depois de 10 s, aparece uma ajuda.
function atualizarCarregando() {
  const esperando = !!hash.get('sala') && !C.pares;
  if (esperando && C.esperandoDesde == null) C.esperandoDesde = Date.now();
  if (!esperando) C.esperandoDesde = null;
  $('c-carregando').hidden = !esperando;
  $('c-carregando-ajuda').hidden = !(esperando && Date.now() - C.esperandoDesde > 10000);
}

function desenharFaltam() {
  const e = C.estado, gav = $('c-gaveta');
  if (e.fase !== 'escaneamento') { gav.open = false; return; }
  const n = placasQueFaltam().length;
  $('c-contador').textContent = t('celular.contador', { lidas: e.placas.length - n, total: e.placas.length });
  $('c-faltam').textContent = !n ? t('celular.gavetaTodos') : n === 1 ? t('celular.gaveta1') : t('celular.gaveta', { n });
  gav.classList.toggle('todos', !n);
  if (!n) gav.open = false;
}
const quantosFaltam = () => placasQueFaltam().length;

function atualizarTela() {
  const e = C.estado;
  atualizarCarregando();
  const txtCon = !C.conexao ? t('celular.conectando') : C.pares ? t('celular.conectado') : t('celular.procurandoPC');
  $('c-conexao').textContent = txtCon; $('c-conexao').classList.toggle('ok', C.pares > 0);
  // Item 6 (20/12): a ajuda aparece só na tela de espera, antes da partida.
  document.body.classList.toggle('esperando', !e.questao || e.fase === 'preparando');
  const esc_ = e.fase === 'escaneamento';
  $('c-escanear').hidden = !esc_;
  $('c-meio').hidden = esc_ && !!C.leitor;
  $('c-ferramentas').hidden = !esc_ || !C.leitor;
  $('c-falhou').hidden = !esc_ || !!C.camera || !C.cameraFalhou;
  desenharFaltam();
  desenharGrade();
  desenharBotoes();
  if (!C.leitor) return; // o status continua dizendo que o leitor está carregando
  if (e.fase === 'fim') status(t('celular.fim'));
  else if (e.questao && ['apresentacao', 'questao', 'prorrogacao', 'escaneamento', 'resultado', 'placar'].includes(e.fase)) status(t('celular.' + (esc_ ? 'escaneando' : e.fase), { questao: e.questao, total: e.total, lidas: e.lidas.length }));
  else status(t('celular.aguardandoPartida'));
}

// Sugestão 3 (V1): o celular mostra o mesmo botão principal do PC (o texto vem do PC)
// e o botão "Prorrogação" na Questão. Apertar manda o comando com o estado em que foi apertado.
function desenharBotoes() {
  const e = C.estado, on = !!(C.pares && e.botao && e.fase !== 'fim');
  $('c-acoes').hidden = !on;
  if (!on) return;
  const btn = $('c-principal'), faltam = quantosFaltam();
  if (!faltam) desarmar();
  btn.textContent = btn.dataset.armado ? t('celular.encerrarFaltando', { n: faltam }) : t(e.botao);
  btn.classList.toggle('todos-lidos', e.fase === 'escaneamento' && !faltam && e.placas.length > 0);
  $('c-prorrogar').hidden = !e.prorrogar;
  $('c-mais2').hidden = !e.mais2;
  const comHist = ['apresentacao', 'questao', 'prorrogacao', 'escaneamento', 'resultado'].includes(e.fase);
  // Item 6 (20/12): sem histórico (toda primeira partida), o interruptor não aparece.
  $('c-hist-linha').hidden = !comHist || !e.histDisponivel;
  $('c-hist').checked = !!e.historico;
  $('c-hist').disabled = !e.histDisponivel;
}
// Item 6 (20/12): encerrar o escaneamento faltando placas pede um segundo toque ("Faltam 9. Encerrar mesmo assim?").
// Com todas lidas, o botão acende e vale no primeiro toque.
function desarmar() { const b = $('c-principal'); if (b.dataset.armado) { delete b.dataset.armado; clearTimeout(desarmar.h); } }
function apertarPrincipal() {
  const b = $('c-principal'), faltam = quantosFaltam();
  if (C.estado.fase === 'escaneamento' && faltam && !b.dataset.armado) {
    b.dataset.armado = '1'; b.textContent = t('celular.encerrarFaltando', { n: faltam });
    if (navigator.vibrate) navigator.vibrate(20);
    clearTimeout(desarmar.h); desarmar.h = setTimeout(() => { desarmar(); desenharBotoes(); }, 4000);
    return;
  }
  desarmar();
  comando('principal');
}
function comando(acao, valor) {
  const e = C.estado;
  if (!C.conexao || !C.conexao.enviarComando({ acao, fase: e.fase, questao: e.questao, valor })) { toast(t('celular.procurandoPC')); return false; }
  if (navigator.vibrate) navigator.vibrate(20);
  // Evita apertar duas vezes antes de o PC responder: o botão volta quando chega o novo estado.
  const ids = ['c-principal', 'c-prorrogar', 'c-mais2'];
  for (const id of ids) $(id).disabled = true;
  setTimeout(() => { for (const id of ids) $(id).disabled = false; }, 1500);
  return true;
}

// Barra do prazo em pavio (mesma regra do PC, sem segundos). O PC manda quanto falta; o celular conta a partir da chegada.
function tique() {
  const pz = C.estado.prazo, caixa = $('c-prazo');
  if (!pz) { caixa.hidden = true; return; }
  const rest = pz.pausado ? +pz.restMs : pz.fimEm - Date.now();
  const vis = pz.tipo === 'prorrogacao' || rest <= pz.durMs;
  caixa.hidden = !vis;
  caixa.classList.toggle('prorrogacao', pz.tipo === 'prorrogacao');
  if (!C.pavio) C.pavio = new Pavio($('c-pavio'));
  C.pavio.definir({ fracao: rest / pz.durMs, tipo: pz.tipo === 'prorrogacao' ? 'prorrogacao' : 'questao', pausado: !!pz.pausado, restMs: rest });
}

async function iniciar() {
  await carregarTextos('pt-BR');
  aplicarTextos();
  document.title = t('celular.tituloPagina');
  // Loading com bonecos pulando (fica no desenho provisório se a lista de personagens não chegar)
  await carregarPersonagens();
  $('c-carregando-bonecos').innerHTML = [1, 7, 22].map((n, i) => boneco(n, { categoria: 'ganho', i })).join('');
  C.cfg = await (await fetch('config/padrao.json', { cache: 'no-cache' })).json();
  $('c-camera').addEventListener('click', () => { C.cameraFalhou = false; ligarCamera(); });
  $('c-principal').addEventListener('click', apertarPrincipal);
  $('c-prorrogar').addEventListener('click', () => comando('prorrogacao'));
  $('c-mais2').addEventListener('click', () => comando('mais2'));
  $('c-hist').addEventListener('change', ev => { if (!comando('historico', ev.target.checked)) ev.target.checked = !ev.target.checked; });
  $('c-foto').addEventListener('change', ev => { const f = ev.target.files[0]; ev.target.value = ''; if (f) lerFoto(f); });
  setInterval(() => { tique(); if (!$('c-carregando').hidden) atualizarCarregando(); }, 250);
  setInterval(() => { if (C.estado.fase === 'escaneamento' && C.enviadas.size && C.conexao) C.conexao.enviarLeituras([...C.enviadas.values()]); }, REENVIO_MS);
  const sala = hash.get('sala'), chave = hash.get('chave');
  if (!sala || !chave) { $('c-sem-sala').hidden = false; }
  else {
    try {
      C.conexao = await abrirConexao({ sala, chave, local: hash.has('local'), turn: C.cfg.servidores_turn || [], testeTurn: ['reserva', 'principal'].includes(hash.get('turn')) ? hash.get('turn') : '', aoReceberEstado: receberEstado,
        aoMudarPares: n => { C.pares = n; atualizarTela(); } });
    } catch (e) { console.warn(e); toast(t('celular.semInternet'), 8000); }
  }
  atualizarTela();
  carregarOpenCV();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
iniciar();
window.__celular = C;
