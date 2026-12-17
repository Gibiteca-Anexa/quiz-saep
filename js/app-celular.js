// Celular do professor: lê as placas pela câmera e manda só NÚMERO + LETRA + certeza/dúvida para o PC.
// O celular não recebe nomes de estudantes nem as respostas certas.
import { carregarTextos, t, aplicarTextos } from './textos.js';
import { abrirConexao } from './conexao.js';

const $ = id => document.getElementById(id);
const MAXLADO = 1920;          // maior lado analisado por quadro (câmera ao vivo)
const MAXLADO_FOTO = 4096;     // foto: usa mais resolução (alunos longe)
const REENVIO_MS = 3000;       // reenvia as leituras confirmadas, caso alguma mensagem se perca

const hash = new URLSearchParams(location.hash.slice(1));
const C = {
  cfg: {}, cv: null, leitor: null, conexao: null, pares: 0,
  estado: { fase: 'preparando', questao: 0, total: 0, placas: [], lidas: [], botao: null, prorrogar: false, prazo: null },
  candidatos: new Map(), // placa -> { chave, n }
  enviadas: new Map(),   // placa -> { placa, letra, duvida }
  camera: null, chaveQuestao: null,
};

function toast(msg, ms = 4000) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), ms); }
function status(txt, tipo = '') { const s = $('c-status'); s.textContent = txt; s.className = 'cel-status ' + tipo; }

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

function desenhar(fonte, w, h, leituras) {
  const cnv = $('c-canvas');
  const k = Math.min(1, 1280 / Math.max(w, h));
  cnv.width = Math.round(w * k); cnv.height = Math.round(h * k);
  const g = cnv.getContext('2d'); g.drawImage(fonte, 0, 0, cnv.width, cnv.height);
  const cs = getComputedStyle(document.documentElement);
  const corOk = cs.getPropertyValue('--cor-certo').trim() || '#2e9e5b', corFora = cs.getPropertyValue('--cor-texto-suave').trim() || '#999';
  const fs = Math.max(16, cnv.width / 30);
  const turma = new Set(C.estado.placas);
  for (const r of leituras) {
    const p = r.pts.map(([x, y]) => [x * k, y * k]);
    const cor = turma.has(r.aluno) ? corOk : corFora;
    g.lineWidth = Math.max(3, fs / 6); g.strokeStyle = cor; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke();
    // Só o número (o celular não mostra a letra para não influenciar ninguém)
    const txt = String(r.aluno); g.font = `800 ${fs}px system-ui, sans-serif`;
    const tw = g.measureText(txt).width + 12, x = r.cx * k - tw / 2, y = Math.max(0, Math.min(...p.map(q => q[1])) - fs * 1.4);
    g.fillStyle = cor; g.fillRect(x, y, tw, fs * 1.3); g.fillStyle = '#fff'; g.fillText(txt, x + 6, y + fs * 1.05);
  }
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
  if (novas.length) { C.conexao && C.conexao.enviarLeituras(novas); desenharGrade(); }
}

// ---------- câmera ----------
async function ligarCamera() {
  if (C.camera) return desligarCamera();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); }
  catch (e) { toast(t('celular.cameraNegada'), 7000); return; }
  const v = $('c-video'); v.srcObject = stream; await v.play();
  let wake = null; try { wake = await navigator.wakeLock?.request('screen'); } catch (e) { /* sem wake lock */ }
  C.camera = { stream, ativo: true, wake };
  $('c-camera').textContent = t('celular.desligarCamera');
  const passo = () => {
    if (!C.camera || !C.camera.ativo) return;
    if (v.videoWidth) {
      const ativo = C.estado.fase === 'escaneamento';
      const leit = ativo ? lerImagem(v, v.videoWidth, v.videoHeight, MAXLADO) : [];
      desenhar(v, v.videoWidth, v.videoHeight, leit);
      somar(leit, C.cfg.leitura_quadros_para_confirmar || 2);
    }
    setTimeout(passo, C.estado.fase === 'escaneamento' ? 40 : 250);
  };
  passo();
  atualizarTela();
}
function desligarCamera() {
  if (!C.camera) return;
  C.camera.ativo = false; C.camera.stream.getTracks().forEach(tr => tr.stop());
  try { C.camera.wake && C.camera.wake.release(); } catch (e) { /* ok */ }
  C.camera = null; $('c-camera').textContent = t('celular.ligarCamera');
  atualizarTela();
}
async function lerFoto(file) {
  if (!C.leitor) return;
  if (C.estado.fase !== 'escaneamento') { toast(t('celular.aguardeEscaneamento')); return; }
  status(t('celular.lendoFoto'));
  let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { try { bmp = await createImageBitmap(file); } catch (e2) { status(t('celular.fotoInvalida'), 'erro'); return; } }
  const leit = lerImagem(bmp, bmp.width, bmp.height, MAXLADO_FOTO);
  desenhar(bmp, bmp.width, bmp.height, leit);
  somar(leit, 1); // foto: um quadro basta (como no leitor aprovado)
  toast(t('celular.fotoLida', { n: leit.filter(r => C.estado.placas.includes(r.aluno)).length }));
  atualizarTela();
}

// ---------- estado vindo do PC ----------
function receberEstado(e) {
  if (!e || typeof e !== 'object') return;
  const chave = e.questao + ':' + (e.fase === 'escaneamento' ? 'esc' : 'outro');
  if (chave !== C.chaveQuestao) { C.candidatos.clear(); C.enviadas.clear(); C.chaveQuestao = chave; }
  $('c-principal').disabled = false; $('c-prorrogar').disabled = false;
  C.estado = { fase: e.fase, questao: e.questao | 0, total: e.total | 0, placas: (e.placas || []).map(Number), lidas: (e.lidas || []).map(Number),
    botao: typeof e.botao === 'string' ? e.botao : null, prorrogar: !!e.prorrogar, prazo: e.prazo && typeof e.prazo === 'object' ? { ...e.prazo, fimEm: Date.now() + (+e.prazo.restMs || 0) } : null };
  document.body.dataset.fase = C.estado.fase;
  atualizarTela();
}

function desenharGrade() {
  const g = $('c-grade'), e = C.estado;
  if (e.fase !== 'escaneamento') { g.innerHTML = ''; return; }
  const lidas = new Set(e.lidas);
  g.innerHTML = e.placas.map(n => `<span class="placa-num ${lidas.has(n) ? 'lida' : C.enviadas.has(n) ? 'enviada' : 'falta'}">${n}</span>`).join('');
}

function atualizarTela() {
  const e = C.estado;
  const txtCon = !C.conexao ? t('celular.conectando') : C.pares ? t('celular.conectado') : t('celular.procurandoPC');
  $('c-conexao').textContent = txtCon; $('c-conexao').classList.toggle('ok', C.pares > 0);
  if (!C.leitor) { desenharGrade(); return; }
  if (e.fase === 'escaneamento') {
    const lidas = e.lidas.length;
    status(t('celular.escaneando', { questao: e.questao, lidas, total: e.placas.length }), 'ativo');
  } else if (e.fase === 'fim') status(t('celular.fim'));
  else if (e.fase === 'preparando' || !e.questao) status(t('celular.aguardandoPartida'));
  else if (['apresentacao', 'questao', 'prorrogacao', 'resultado', 'placar'].includes(e.fase)) status(t('celular.' + e.fase, { questao: e.questao, total: e.total }));
  else status(t('celular.aguardandoPartida'));
  if (!C.camera && C.leitor && e.fase === 'escaneamento') status(t('celular.ligueACamera'), 'ativo');
  desenharGrade();
  desenharBotoes();
}

// Sugestão 3 (V1): o celular mostra o mesmo botão principal do PC (o texto vem do PC)
// e o botão "Prorrogação" na Questão. Apertar manda o comando com o estado em que foi apertado.
function desenharBotoes() {
  const e = C.estado, on = !!(C.pares && e.botao && e.fase !== 'fim');
  $('c-acoes').hidden = !on;
  if (!on) return;
  $('c-principal').textContent = t(e.botao);
  $('c-prorrogar').hidden = !e.prorrogar;
}
function comando(acao) {
  const e = C.estado;
  if (!C.conexao || !C.conexao.enviarComando({ acao, fase: e.fase, questao: e.questao })) { toast(t('celular.procurandoPC')); return; }
  if (navigator.vibrate) navigator.vibrate(20);
  // Evita apertar duas vezes antes de o PC responder: o botão volta quando chega o novo estado.
  $('c-principal').disabled = true; $('c-prorrogar').disabled = true;
  setTimeout(() => { $('c-principal').disabled = false; $('c-prorrogar').disabled = false; }, 1500);
}

// Barra do prazo (mesma regra do PC, sem segundos). O PC manda quanto falta; o celular conta a partir da chegada.
function tique() {
  const pz = C.estado.prazo, caixa = $('c-prazo');
  if (!pz) { caixa.hidden = true; return; }
  const rest = (pz.fimEm - Date.now()) / 1000;
  const vis = pz.tipo === 'prorrogacao' || rest <= pz.aparece;
  caixa.hidden = !vis;
  caixa.classList.toggle('prorrogacao', pz.tipo === 'prorrogacao');
  $('c-prazo-barra').style.width = Math.max(0, Math.min(100, 100 * rest / pz.dur)) + '%';
}

async function iniciar() {
  await carregarTextos('pt-BR');
  aplicarTextos();
  document.title = t('celular.tituloPagina');
  C.cfg = await (await fetch('config/padrao.json', { cache: 'no-cache' })).json();
  $('c-camera').addEventListener('click', ligarCamera);
  $('c-principal').addEventListener('click', () => comando('principal'));
  $('c-prorrogar').addEventListener('click', () => comando('prorrogacao'));
  $('c-foto').addEventListener('change', ev => { const f = ev.target.files[0]; ev.target.value = ''; if (f) lerFoto(f); });
  setInterval(tique, 250);
  setInterval(() => { if (C.estado.fase === 'escaneamento' && C.enviadas.size && C.conexao) C.conexao.enviarLeituras([...C.enviadas.values()]); }, REENVIO_MS);
  const sala = hash.get('sala'), chave = hash.get('chave');
  if (!sala || !chave) { $('c-sem-sala').hidden = false; }
  else {
    try {
      C.conexao = await abrirConexao({ sala, chave, local: hash.has('local'), turn: C.cfg.servidores_turn || [], aoReceberEstado: receberEstado,
        aoMudarPares: n => { C.pares = n; atualizarTela(); } });
    } catch (e) { console.warn(e); toast(t('celular.semInternet'), 8000); }
  }
  atualizarTela();
  carregarOpenCV();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
iniciar();
window.__celular = C;
