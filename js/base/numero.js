// O número da placa em movimento. Usa o contorno dos algarismos (glifos.js), no mesmo lugar do número gravado.
// Cada animação devolve { num: {...} } na pose, e o base.js chama desenharNumero no lugar do número parado.
// Aqui ficam o número aceso e as contas dos algarismos. As cenas brasileiras (TV antiga, ônibus, vela, figurinha e outras) estão no brasil.js, e o nome das rodadas, no dizeres.js.
// Medidas em pontos da figura (144 x 96), como no base.js.
import { GLIFOS, JUNTA } from './glifos.js';
import { naPlaca, contorno } from './base.js';
import { BRASIL, CENAS } from './brasil.js';
const { sin, PI, min, max, floor, round, exp } = Math;
const entre = (t, a, b) => min(1, max(0, (t - a) / (b - a))), suave = s => s * s * (3 - 2 * s), vai = (t, a, b) => suave(entre(t, a, b));
const sorte = i => { const s = sin(i * 127.1 + 311.7) * 43758.5453; return s - floor(s); };          // sempre o mesmo valor para o mesmo i: a animação se repete igual
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${max(0, min(1, a)).toFixed(3)})`, mistura = (a, b, q) => a.map((v, i) => v + (b[i] - v) * q), BRANCO = [255, 255, 255], QUENTE = [255, 196, 92];
const pisca = (t, passos) => { let v = passos[0][1]; for (const [q, x] of passos) if (t >= q) v = x; return v; };

export const NUMERO = {
  ...BRASIL,
  // Olha o meu número: ele acende por dentro, e a placa escurece um pouco para a luz aparecer.
  // jeito 'pulsa': acende e apaga duas vezes, como um coração · 'neon': falha antes de firmar · uma: pulsa uma vez só
  acende: { dura: ({ jeito = 'pulsa', uma = false } = {}) => jeito === 'neon' ? 1.9 : uma ? 1.05 : 1.8, pose(t, { jeito = 'pulsa', cor = jeito === 'neon' ? [255, 74, 150] : QUENTE, uma = false } = {}) {
    const T = this.dura({ jeito, uma }); if (t <= 0 || t >= T) return {};
    if (jeito === 'pulsa') { const s = entre(t, .12, T - .22), q = s > 0 && s < 1 ? sin(PI * ((s * (uma ? 1 : 2)) % 1)) ** 1.1 : 0; return { apagada: .85 * min(vai(t, 0, .16), 1 - vai(t, T - .2, T)), num: { luz: { cor, q, halo: q * 1.25 } } }; }
    const q = pisca(t, [[0, 0], [.10, 1], [.14, .1], [.22, .8], [.25, .05], [.40, 1], [.44, .35], [.49, 1], [1.12, .55], [1.16, 1]]) * (1 - vai(t, T - .45, T - .2));   // a luz apaga primeiro, e a placa clareia depois
    return { apagada: .88 * vai(t, 0, .10) * (1 - vai(t, T - .22, T)), num: { luz: { cor, q, halo: q * 1.2 } } };
  } },
};

// ---------- os algarismos ----------
const prontos = new Map();
function tracos(n) {
  if (prontos.has(n)) return prontos.get(n);
  const s = String(n); let x = 0; const lista = [...s].map((d, i) => { if (i) x += JUNTA[s[i - 1] + d] || 0; const o = x; x += GLIFOS[d].a; return { d, o }; });
  let a = 9, b = -9, c = 9, e = -9; for (const { d, o } of lista) for (const v of GLIFOS[d].c) for (let i = 0; i < v.length; i += 2) { a = min(a, v[i] + o); b = max(b, v[i] + o); c = min(c, v[i + 1]); e = max(e, v[i + 1]); }
  const T = { n, digitos: [], todos: new Path2D(), x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
  for (const { d, o } of lista) {
    const q = { d, caminho: new Path2D(), voltas: [], x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
    for (const v of GLIFOS[d].c) { const p = []; for (let i = 0; i < v.length; i += 2) { const r = naPlaca(v[i] + o - (a + b) / 2, v[i + 1] - (c + e) / 2, 0, 3.96 + .055); p.push(r); q.x0 = min(q.x0, r[0]); q.x1 = max(q.x1, r[0]); q.y0 = min(q.y0, r[1]); q.y1 = max(q.y1, r[1]); q.caminho[i ? 'lineTo' : 'moveTo'](r[0], r[1]); } q.caminho.closePath(); q.voltas.push(p); }
    q.riscos = GLIFOS[d].m.map(v => Array.from({ length: v.length / 2 }, (_, i) => naPlaca(v[2 * i] + o - (a + b) / 2, v[2 * i + 1] - (c + e) / 2, 0, 3.96 + .055))); q.cx = (q.x0 + q.x1) / 2; q.cy = (q.y0 + q.y1) / 2; T.digitos.push(q); T.todos.addPath(q.caminho); T.x0 = min(T.x0, q.x0); T.x1 = max(T.x1, q.x1); T.y0 = min(T.y0, q.y0); T.y1 = max(T.y1, q.y1);
  }
  T.cx = (T.x0 + T.x1) / 2; T.cy = (T.y0 + T.y1) / 2; T.w = T.x1 - T.x0; T.h = T.y1 - T.y0; prontos.set(n, T); return T;
}

// Um algarismo qualquer, centrado em 0, 0
const soltos = new Map();
function algarismo(d) {
  if (soltos.has(d)) return soltos.get(d); let a = 9, b = -9, c = 9, e = -9; for (const v of GLIFOS[d].c) for (let i = 0; i < v.length; i += 2) { a = min(a, v[i]); b = max(b, v[i]); c = min(c, v[i + 1]); e = max(e, v[i + 1]); }
  const o = naPlaca(0, 0, 0, 3.96 + .055), p = new Path2D(); for (const v of GLIFOS[d].c) { for (let i = 0; i < v.length; i += 2) { const r = naPlaca(v[i] - (a + b) / 2, v[i + 1] - (c + e) / 2, 0, 3.96 + .055); p[i ? 'lineTo' : 'moveTo'](r[0] - o[0], r[1] - o[1]); } p.closePath(); } soltos.set(d, p); return p;
}

// ---------- a luz ----------
const claroes = new Map();
function clarao(g, T, cor, q, fino) {                                                              // a luz que se espalha: desfocada uma vez por número e cor, e guardada
  if (q <= .01) return; const k = fino ? 4 : 2, F = 12, chave = T.n + '|' + cor.map(round) + '|' + k; let c = claroes.get(chave);
  if (!c) { if (claroes.size > 140) claroes.clear(); c = document.createElement('canvas'); c.width = Math.ceil((T.w + 2 * F) * k); c.height = Math.ceil((T.h + 2 * F) * k); const d = c.getContext('2d'), longe = 4000; d.fillStyle = '#000'; for (const [b, a] of [[11, .55], [5, .6], [2, .55]]) { d.save(); d.shadowColor = rgba(cor, a); d.shadowBlur = b * k; d.shadowOffsetX = longe; d.setTransform(k, 0, 0, k, (F - T.x0) * k - longe, (F - T.y0) * k); d.fill(T.todos); d.restore(); } claroes.set(chave, c); }
  g.save(); g.globalCompositeOperation = 'lighter'; for (let r = q; r > .01; r -= 1) { g.globalAlpha = min(1, r); g.drawImage(c, T.x0 - F, T.y0 - F, c.width / k, c.height / k); } g.restore();
}
const brasa = (cor, q) => q < .45 ? mistura([6, 5, 5], cor, suave(q / .45)) : mistura(cor, mistura(cor, BRANCO, .82), (q - .45) / .55);   // do preto à cor e da cor ao branco, como um fio que esquenta
function aceso(g, T, { cor, q, halo = 1 }, fino) {
  if (q <= .01) return; clarao(g, T, cor, halo * .85, fino); g.save(); g.lineJoin = 'round'; g.fillStyle = rgba(brasa(cor, min(1, q)), min(1, q * 12)); g.fill(T.todos); g.clip(T.todos);
  for (const [w, a] of [[2.6, .28], [1.5, .38], [.7, .5]]) { g.strokeStyle = rgba(cor, a * q); g.lineWidth = w; g.stroke(T.todos); } g.restore();
}
function bola(c) {                                                                                 // uma bola de luz macia, pronta para repetir
  const t = document.createElement('canvas'), g = t.getContext('2d'); t.width = t.height = 48; const h = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  for (let i = 0; i <= 8; i++) h.addColorStop(i / 8, rgba(c, exp(-((i / 8 * 2.1) ** 2)) * (1 - (i / 8) ** 6))); g.fillStyle = h; g.fillRect(0, 0, 48, 48); return t;
}

// g: em pontos da figura · parado: desenha o número gravado de sempre · esc: pixels por ponto
// P: { luz: { cor, q, halo } } algarismos acesos · { cena } uma cena do brasil.js · noite: 0 a 1, a placa inteira escurece para a luz aparecer
export function desenharNumero(g, parado, n, P, esc) {
  const T = tracos(n), fino = esc > 1.4;
  if (P.noite) { g.save(); g.beginPath(); contorno.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fillStyle = `rgba(13,9,16,${(.62 * P.noite).toFixed(3)})`; g.fill(); g.restore(); }
  if (P.cena) { if (P.q != null && P.q < 1) parado(); CENAS[P.cena](g, T, P, parado, fino); return; }
  parado(); if (P.luz) aceso(g, T, P.luz, fino);
}
export { tracos, algarismo, clarao, bola, sorte, rgba, mistura };
