// Página de teste das animações: as duas maneiras de tocar uma animação, com os mesmos comandos.
//   Filme: o vídeo do personagem, com a base junto. É protótipo: no quiz, cada animação vira uma folha de sprites (js/sprites.js)
//   Base: a #0: Base, desenhada na hora pelo código dela (js/base/), com o boneco de ensaio marcando o lugar do personagem
// Comandos: tocar(sim), ritmo(k), ir(segundos), agora(), dura(), soltar(). aoFim: chamado a cada volta completa.
import { abrirBase, MOVIMENTOS } from '../base/base.js';
import { ensaio, saltoDoEnsaio } from '../base/ensaio.js';
import { TURMA } from '../base/turma.js';

export const QPS = 24; // quadros por segundo dos vídeos, e o passo de quem anda quadro a quadro
// O quadro dos vídeos tem 840 x 804, com a base sempre no mesmo lugar. A cena da base usa as mesmas medidas (conferidas sobre o primeiro quadro da 04A): lado a lado, as duas ficam iguais.
const LUGAR = { larg: .5935, x: .5, y: .852 }, RAIZ = '../tema/personagens/';

let folhas = null; // as imagens da base servem a todas as cenas
const abrir = () => folhas || (folhas = abrirBase(RAIZ, 'g').catch(e => { folhas = null; throw e; }));

export class Filme {
  constructor(el, { arq, parado = '', aoFim = () => {} }) {
    const v = this.v = document.createElement('video');
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto', poster: parado, src: arq }); v.tabIndex = -1;
    v.addEventListener('ended', () => { if (this.anda) { aoFim(); v.currentTime = 0; v.play().catch(() => {}); } });
    el.append(v);
  }
  tocar(sim) { this.anda = sim; if (sim) this.v.play().catch(() => {}); else this.v.pause(); }
  ritmo(k) { this.v.defaultPlaybackRate = this.v.playbackRate = k; }
  ir(t) { this.v.currentTime = Math.min(t + .5 / QPS, this.dura() - .01); } // o meio do quadro, para não cair no vizinho
  agora() { return this.v.currentTime; }
  dura() { return this.v.duration || 0; }
  soltar() { this.tocar(false); this.v.removeAttribute('src'); this.v.load(); this.v.remove(); }
}

const ativas = new Set(); let antes = 0, pedido = 0;
function volta(agora) { const dt = Math.min(.05, (agora - antes) / 1000); antes = agora; for (const c of ativas) c.passar(dt); pedido = ativas.size ? requestAnimationFrame(volta) : 0; }

export class Base {
  constructor(el, { mov = null, op = {}, numero = 23, aoFim = () => {} }) {
    this.tela = document.createElement('canvas'); el.append(this.tela); this.k = 1; this.numero = numero; this.aoFim = aoFim;
    this.trocar(mov, op); this.olho = new ResizeObserver(() => this.desenhar()); this.olho.observe(el);
    abrir().then(b => { this.base = b; this.desenhar(); }, () => {});
  }
  // mov: nome em MOVIMENTOS, 'turma:' e nome em TURMA, ou null (a base fica parada)
  trocar(mov, op = {}) {
    this.turma = !!mov && mov.startsWith('turma:'); this.mov = mov && (this.turma ? TURMA[mov.slice(6)] : MOVIMENTOS[mov]); this.op = op; this.t = 0;
    // No baque o boneco de ensaio pula antes, e a base sente a queda. Nos outros, um respiro antes de começar.
    this.salto = mov === 'baque' && !op.jeito ? saltoDoEnsaio(op.forca) : null; this.pre = this.salto ? this.salto.dura : .2;
    this.desenhar();
  }
  tocar(sim) { if (sim) { ativas.add(this); if (!pedido) { antes = performance.now(); pedido = requestAnimationFrame(volta); } } else ativas.delete(this); }
  ritmo(k) { this.k = k; }
  ir(t) { this.t = t; this.desenhar(); }
  agora() { return this.t; }
  dura() { const [cols, linhas] = this.grade(); return !this.mov ? 2 : this.pre + (this.op.laco ? 2 : this.mov.dura({ ...this.op, cols, linhas })) + .75; }
  soltar() { this.tocar(false); this.olho.disconnect(); this.tela.remove(); }
  grade() { return this.tela.clientWidth > 420 ? [6, 5] : [4, 4]; }
  passar(dt) { this.t += dt * this.k; if (this.t >= this.dura()) { this.t = 0; this.aoFim(); } this.desenhar(); }
  pose(s, c, l) {
    if (!this.mov) return {}; const [cols, linhas] = this.grade();
    if (this.turma) return s <= 0 ? {} : this.mov.pose(s, { ...this.op, c, l, cols, linhas });
    return s <= 0 ? this.mov.antes || {} : this.mov.pose(this.op.laco && s > 2 ? 9 : s, this.op);
  }
  desenhar() {
    const { tela, base } = this, w = tela.clientWidth, h = tela.clientHeight; if (!base || !w) return;
    const k = Math.min(2, devicePixelRatio || 1), W = Math.round(w * k), H = Math.round(h * k); if (tela.width !== W || tela.height !== H) { tela.width = W; tela.height = H; }
    const g = tela.getContext('2d'), s = this.t - this.pre; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
    if (this.turma) {
      const [cols, linhas] = this.grade(), cx = w / (cols + .3), larg = cx * .92, ay = Math.min(h / (linhas + .5), larg * .95), y0 = (h - ay * linhas) / 2 + ay * .72;
      for (let i = 0; i < cols * linhas; i++) { const c = i % cols, l = Math.floor(i / cols); base.desenhar(g, { x: cx * (c + .65), y: y0 + l * ay, larg, numero: i + 1, pose: this.pose(s, c, l) }); }
      return;
    }
    const onde = { x: w * LUGAR.x, y: h * LUGAR.y, larg: w * LUGAR.larg, pose: this.pose(s) };
    base.desenhar(g, { ...onde, numero: this.numero }); ensaio(g, base, { ...onde, salto: this.salto && s < 0 ? this.salto.y(this.t) : 0 });
  }
}
