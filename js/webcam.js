// V4-14 (19/12): escanear as placas com a webcam do próprio PC, sem celular e sem conexão entre aparelhos.
// Usa o mesmo leitor aprovado do celular (OpenCV.js + js/leitor-core.js). A câmera só liga no escaneamento.
// A prévia que aparece no projetor mostra só o contorno e o nome de quem foi lido: nada de certo/errado
// (o projetor é visto pela turma inteira).

const MAXLADO = 960; // lado maior da imagem que o leitor analisa (como no vídeo do celular)
let cvPronto = null;
function carregarScript(src) {
  return new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = erro; document.head.appendChild(s); });
}
// Carrega o OpenCV e o leitor só quando a webcam é usada (o arquivo do OpenCV é grande).
export function carregarLeitor() {
  if (!cvPronto) cvPronto = (async () => {
    if (!window.LeitorPlacas) await carregarScript('js/leitor-core.js');
    if (!window.cv || !window.cv.Mat) await carregarScript('vendor/opencv.js');
    let c = window.cv;
    for (let i = 0; i < 400 && !(c && c.Mat && c.getPredefinedDictionary); i++) {
      if (c instanceof Promise) { c = await c; window.cv = c; continue; }
      await new Promise(r => setTimeout(r, 150)); c = window.cv;
    }
    if (!(c && c.Mat)) throw new Error('opencv');
    return { cv: c, leitor: window.LeitorPlacas.criar(c) };
  })();
  cvPronto.catch(() => { cvPronto = null; });
  return cvPronto;
}

export async function listarCameras() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch { return []; }
}

export class Webcam {
  // video, canvas: elementos da prévia. aoLer(lista de { placa, letra, duvida }) só com leituras confirmadas.
  // rotulo(placa): texto do contorno. placasValidas(): números da turma. quadros: quadros iguais para confirmar.
  constructor({ video, canvas, aoLer, rotulo = String, placasValidas = () => [], quadros = 2 }) {
    Object.assign(this, { video, canvas, aoLer, rotulo, placasValidas, quadros });
    this.stream = null; this.ativo = false; this.deviceId = null;
    this.candidatos = new Map(); this.enviadas = new Map();
  }
  get ligada() { return !!this.stream; }
  // Nova questão: esquece o que já confirmou (a mesma placa pode responder de novo).
  zerar() { this.candidatos.clear(); this.enviadas.clear(); }
  async ligar(deviceId = this.deviceId) {
    if (this.stream && deviceId === this.deviceId) return true;
    this.desligar();
    this.deviceId = deviceId || null;
    const { cv, leitor } = await carregarLeitor();
    this.cv = cv; this.leitor = leitor;
    const video = { width: { ideal: 1920 }, height: { ideal: 1080 } };
    if (this.deviceId) video.deviceId = { exact: this.deviceId };
    this.stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    this.video.srcObject = this.stream;
    try { await this.video.play(); } catch { /* ok */ }
    this.ativo = true;
    const passo = () => {
      if (!this.ativo) return;
      try { if (this.video.videoWidth) this.quadro(); } catch (e) { console.warn('[webcam]', e); }
      this.timer = setTimeout(passo, 60);
    };
    passo();
    return true;
  }
  desligar() {
    this.ativo = false; clearTimeout(this.timer);
    if (this.stream) this.stream.getTracks().forEach(tr => tr.stop());
    this.stream = null; this.video.srcObject = null;
    const g = this.canvas.getContext('2d'); g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
  ler() {
    const v = this.video, cv = this.cv, w = v.videoWidth, h = v.videoHeight;
    const k = Math.min(1, MAXLADO / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k);
    const cnv = this._cnv || (this._cnv = document.createElement('canvas'));
    cnv.width = W; cnv.height = H;
    const g = cnv.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, W, H);
    const rgba = cv.matFromImageData(g.getImageData(0, 0, W, H)); const gray = new cv.Mat(); cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY); rgba.delete();
    let r; try { r = this.leitor.ler(gray); } finally { gray.delete(); }
    for (const x of r) { x.pts = x.pts.map(([a, b]) => [a / k, b / k]); x.cx /= k; x.cy /= k; }
    return r;
  }
  quadro() {
    const leit = this.ler();
    this.desenhar(leit);
    if (!this.aoLer) return;
    const turma = new Set(this.placasValidas());
    const novas = [];
    for (const r of leit) {
      if (!turma.has(r.aluno)) continue;
      const chave = r.letra + (r.duvida ? '?' : '');
      const c = this.candidatos.get(r.aluno);
      if (c && c.chave === chave) c.n++; else this.candidatos.set(r.aluno, { chave, n: 1 });
      const env = this.enviadas.get(r.aluno);
      if (this.candidatos.get(r.aluno).n >= this.quadros && (!env || env.letra !== r.letra || env.duvida !== r.duvida)) {
        const l = { placa: r.aluno, letra: r.letra, duvida: r.duvida };
        this.enviadas.set(r.aluno, l); novas.push(l);
      }
    }
    if (novas.length) this.aoLer(novas);
  }
  // Só contorno e nome (sem letra, sem certo/errado).
  desenhar(leit) {
    const v = this.video, cnv = this.canvas, w = v.videoWidth, h = v.videoHeight;
    const k = Math.min(1, 960 / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k);
    if (cnv.width !== W || cnv.height !== H) { cnv.width = W; cnv.height = H; }
    const g = cnv.getContext('2d'); g.clearRect(0, 0, W, H);
    const turma = new Set(this.placasValidas());
    const fs = Math.max(14, W / 28);
    for (const r of leit) {
      const p = r.pts.map(([x, y]) => [x * k, y * k]);
      const ok = turma.has(r.aluno) && this.enviadas.has(r.aluno);
      // Cores neutras: roxo cheio = lida, branco fino = ainda confirmando. Verde e vermelho querem dizer acerto e erro, e isso o projetor não mostra aqui.
      const contorno = (cor, esp) => { g.strokeStyle = cor; g.lineWidth = esp; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke(); };
      const esp = Math.max(3, fs / 5);
      contorno('#ffffff', ok ? esp * 2 : esp * 0.7);
      if (ok) contorno('#7c3fe0', esp);
      const txt = turma.has(r.aluno) ? this.rotulo(r.aluno) : String(r.aluno);
      g.font = `800 ${fs}px "Atkinson Hyperlegible Next", system-ui, sans-serif`;
      const tw = g.measureText(txt).width + 12, x = Math.max(0, Math.min(W - tw, r.cx * k - tw / 2)), y = Math.max(0, Math.min(...p.map(q => q[1])) - fs * 1.4);
      g.fillStyle = 'rgba(20, 14, 45, .86)'; g.fillRect(x, y, tw, fs * 1.3); g.fillStyle = '#fff'; g.fillText(txt, x + 6, y + fs * 1.05);
    }
  }
}
