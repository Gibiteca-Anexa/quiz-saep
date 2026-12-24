// Boneco de ensaio: só marca o lugar e o peso do personagem em cima da base. A viseira mostra para onde ele está virado.
import { LARGURA } from './base.js';
const TINTA = 'rgb(35,26,77)', prontos = new Map();
function desenho(u, vira) {                                                                        // u: pixels por unidade do modelo
  const chave = u.toFixed(2) + ' ' + Math.round(vira); if (prontos.has(chave)) return prontos.get(chave);
  const r = 1.35 * u, alt = 4.3 * u, b = .05 * u, t = document.createElement('canvas'), m = Math.ceil(b + 2); t.width = Math.ceil(2 * r) + 2 * m; t.height = Math.ceil(alt + r * .3) + 2 * m;
  const g = t.getContext('2d'), a = vira * Math.PI / 180, corpo = d => { g.beginPath(); g.roundRect(-r + d, -alt + d, 2 * r - 2 * d, alt + r * .3 - 2 * d, r * .98 - d); };
  g.translate(m + r, m + alt); corpo(0); g.fillStyle = TINTA; g.fill(); corpo(b); g.fillStyle = 'rgb(200,210,232)'; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgb(228,235,248)'; g.fillRect(-r, -alt, 1.18 * r, alt + r); g.restore();
  if (Math.cos(a) > -.2) { const x = Math.sin(a) * r * .8, l = r * .56 * Math.max(Math.cos(a), .16), y = -alt * .7; g.save(); corpo(b); g.clip(); g.beginPath(); g.roundRect(x - l, y - r * .24, 2 * l, r * .48, Math.min(l, r * .22)); g.fillStyle = TINTA; g.fill(); g.restore(); }
  if (prontos.size > 200) prontos.clear(); const q = { t, x: m + r, y: m + alt }; prontos.set(chave, q); return q;
}
// salto: altura do boneco acima da base, em unidades (no baque, ele pula antes e a base sente a queda)
export function ensaio(g, base, { x, y, larg, pose = {}, salto = 0 }) {
  if (pose.dono?.fora) return;                                                                     // base vazia: a câmera ainda não leu a placa dele
  const u = larg / LARGURA, d = pose.dono || {}, k = Math.hypot(g.getTransform().a, g.getTransform().b) || 1, q = desenho(u * k, d.vira || 0);
  g.save(); g.transform(...base.lugarDoPersonagem({ x, y, larg, pose })); g.translate((d.x || 0) * u, -((d.y || 0) + salto) * u); g.rotate((d.ang || 0) * Math.PI / 180); g.globalAlpha = .8; g.scale(1 / k, 1 / k); g.drawImage(q.t, -q.x, -q.y); g.restore();
}
export function saltoDoEnsaio(forca = 'normal') { const h = { leve: .45, normal: 1.3, forte: 2.4 }[forca], T = 2 * Math.sqrt(2 * h / 46), espera = .3; return { dura: espera + T, y: t => { const s = (t - espera) / T; return s > 0 && s < 1 ? 4 * h * s * (1 - s) : 0; } }; }
