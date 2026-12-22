// Barra de tempo "pavio queimando" (V2-4, decidido em 17/12 e 18/12).
// - Fina no começo e mais grossa no minuto final e na prorrogação (22/12), para ser vista do fundo da sala. Sem números.
// - Diminui da direita para a esquerda; a ponta brilha e solta faíscas, e o pedaço queimado vira cinza.
// - Na prorrogação, o pavio fica mais vermelho.
// - Pausar congela a barra, as faíscas e a cintilação.
// - Com "reduzir movimento" no sistema: sem faíscas, sem cintilação; fica só a barra encurtando.
// Cores vêm de tema/tema.css (--pavio-*), para mudar sem mexer no código.

const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

function cor(nome, padrao) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  return v || padrao;
}

export class Pavio {
  constructor(canvas) {
    this.cv = canvas;
    this.fracao = 1;          // 1 = cheio, 0 = acabou
    this.tipo = 'questao';    // 'questao' | 'prorrogacao'
    this.pausado = false;
    this.urgencia = 0;        // 0 = fino, 1 = grosso (minuto final)
    this.parts = [];
    this.fimAnterior = null;
    this.acumCinza = 0;
    this.acumFaisca = 0;
    this.tAnim = 0;
    this.ultimo = performance.now();
    this.cores = null;
    this.vivo = true;
    const loop = agora => {
      if (!this.vivo) return;
      const dt = Math.min(0.05, (agora - this.ultimo) / 1000); this.ultimo = agora;
      if (this.cv.isConnected && this.cv.offsetParent !== null) { this.passo(dt); this.desenhar(); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  definir({ fracao, tipo, pausado, restMs }) {
    if (restMs != null) this.urgencia = Math.max(0, Math.min(1, (70000 - restMs) / 10000)); // engrossa em 10 s, até faltar 1 min
    if (tipo && tipo !== this.tipo) { this.tipo = tipo; this.fimAnterior = null; }
    if (fracao != null) {
      const f = Math.max(0, Math.min(1, fracao));
      if (f > this.fracao + 0.02) this.fimAnterior = null; // +2 min: a barra volta a crescer, sem cinzas
      this.fracao = f;
    }
    if (pausado != null) this.pausado = !!pausado;
  }

  parar() { this.vivo = false; }

  passo(dt) {
    if (this.pausado) return;
    this.tAnim += dt;
    this.parts = this.parts.filter(p => {
      p.vida -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      return p.vida > 0;
    });
  }

  lerCores() {
    this.cores = {
      questao: cor('--pavio-questao', 'rgba(222,208,182,0.65)'),
      prorrogacao: cor('--pavio-prorrogacao', 'rgb(236,72,64)'),
      queimado: cor('--pavio-queimado', 'rgba(40,30,30,0.7)'),
      fino: parseFloat(cor('--pavio-fino', '3.5')) || 3.5, grosso: parseFloat(cor('--pavio-grosso', '9')) || 9,
    };
  }

  desenhar() {
    const c = this.cv, dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) return;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    if (!this.cores) this.lerCores();
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const semMov = reduzir.matches;
    const x0 = 10, L = W - 20, cy = H - 10;
    const urg = this.tipo === 'prorrogacao' ? 1 : this.urgencia, esp = this.cores.fino + (this.cores.grosso - this.cores.fino) * urg;
    const fimX = x0 + L * this.fracao;
    const pror = this.tipo === 'prorrogacao';

    // Cinzas do pedaço que queimou desde o último quadro
    if (this.fimAnterior != null && fimX < this.fimAnterior && !this.pausado && !semMov) {
      this.acumCinza += this.fimAnterior - fimX;
      let n = 0;
      while (this.acumCinza >= 3.5 && n < 12) {
        this.acumCinza -= 3.5; n++;
        this.parts.push({ t: 'cinza', x: fimX + Math.random() * 4, y: cy, vx: (Math.random() - 0.3) * 20, vy: 10 + Math.random() * 20, g: 120, tam: 1 + Math.random() * 1.6, vida: 0.7 + Math.random() * 0.5, max: 1.2 });
      }
    }
    this.fimAnterior = fimX;

    if (fimX - x0 >= 1) {
      const pulso = semMov || this.pausado ? 0.75 : 0.75 + 0.12 * Math.sin(this.tAnim * 2 * Math.PI * 0.8);
      g.lineCap = 'round';
      g.strokeStyle = pror ? this.cores.prorrogacao : this.cores.questao;
      g.globalAlpha = pror ? pulso : 1;
      g.lineWidth = esp;
      g.beginPath(); g.moveTo(x0, cy); g.lineTo(fimX, cy); g.stroke();
      g.globalAlpha = 1;
      // Trama do pavio
      g.strokeStyle = pror ? 'rgba(120,20,20,0.35)' : 'rgba(90,72,50,0.35)';
      g.lineWidth = 0.8 + urg * 0.6;
      for (let x = x0; x < fimX - 2; x += 4 + urg * 4) { g.beginPath(); g.moveTo(x, cy + esp / 2); g.lineTo(x + esp * 0.6, cy - esp / 2); g.stroke(); }
      // Ponta queimada
      g.strokeStyle = this.cores.queimado; g.lineWidth = esp; g.lineCap = 'butt';
      g.beginPath(); g.moveTo(Math.max(x0, fimX - 5), cy); g.lineTo(fimX, cy); g.stroke();
      // Brilho da brasa
      if (this.fracao > 0) {
        const fl = semMov || this.pausado ? 1 : 0.8 + 0.15 * Math.sin(this.tAnim * 21) + 0.08 * Math.sin(this.tAnim * 37);
        const R = (10 + esp * 0.8) * fl;
        const gr = g.createRadialGradient(fimX, cy, 0, fimX, cy, R);
        gr.addColorStop(0, pror ? 'rgba(255,215,200,0.9)' : 'rgba(255,240,200,0.9)');
        gr.addColorStop(0.35, pror ? 'rgba(240,80,60,0.55)' : 'rgba(255,170,90,0.5)');
        gr.addColorStop(1, 'rgba(255,60,40,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(fimX, cy, R, 0, Math.PI * 2); g.fill();
        // Faíscas
        if (!this.pausado && !semMov) {
          this.acumFaisca += 32 / 60;
          while (this.acumFaisca >= 1) {
            this.acumFaisca -= 1;
            this.parts.push({ t: 'faisca', x: fimX, y: cy, vx: (-30 + Math.random() * 170) * 0.6, vy: (-60 - Math.random() * 170) * 0.6, g: 300, vida: 0.2 + Math.random() * 0.35, max: 0.55 });
          }
        }
      }
    }
    if (semMov) return;
    for (const p of this.parts) {
      const a = Math.max(0, Math.min(1, p.vida / p.max));
      if (p.t === 'faisca') {
        g.strokeStyle = `rgba(255,${Math.round(170 + 70 * a)},${Math.round(90 + 80 * a)},${0.9 * a})`;
        g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); g.stroke();
      } else {
        g.fillStyle = `rgba(150,150,165,${0.5 * a})`; g.fillRect(p.x, p.y, p.tam, p.tam);
      }
    }
  }
}
