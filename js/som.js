// Pontos de som (V3). Decidido 18/12: por enquanto SEM som. Cada momento que terá efeito chama tocar('evento').
// Com "Sons provisórios" ligado na engrenagem, toca um marcador simples (bip, plim, brilho, botão ou buzina)
// para o professor ouvir onde cada efeito entra. Quando um efeito for escolhido, basta pôr o arquivo em
// config/sons.json ("arquivo") e ele toca no lugar do marcador. Nada é baixado da internet.
let eventos = {}, ligado = false, ctx = null;

export async function carregarSons() {
  try { eventos = (await (await fetch('config/sons.json', { cache: 'no-cache' })).json()).eventos || {}; } catch (e) { eventos = {}; }
}
export function ligarSons(v) { ligado = !!v; }
export function sonsLigados() { return ligado; }
export function listaEventos() { return eventos; }

// Marcadores provisórios feitos na hora (Web Audio), sem arquivos.
const MARCADORES = {
  bip:    [[880, 0, 0.09]],
  plim:   [[1320, 0, 0.12], [1760, 0.07, 0.16]],
  brilho: [[988, 0, 0.1], [1319, 0.08, 0.1], [1976, 0.16, 0.18]],
  botao:  [[440, 0, 0.05]],
  buzina: [[196, 0, 0.35], [185, 0, 0.35]],
};
function marcador(tipo) {
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  const agora = ctx.currentTime;
  for (const [f, ini, dur] of MARCADORES[tipo] || MARCADORES.bip) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo === 'buzina' ? 'sawtooth' : 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, agora + ini); g.gain.exponentialRampToValueAtTime(0.18, agora + ini + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, agora + ini + dur);
    o.connect(g).connect(ctx.destination); o.start(agora + ini); o.stop(agora + ini + dur + 0.02);
  }
}
export function tocar(nome) {
  if (!ligado) return;
  const ev = eventos[nome]; if (!ev) return;
  try {
    if (ev.arquivo) { const a = new Audio(ev.arquivo); a.play().catch(() => {}); }
    else marcador(ev.provisorio);
  } catch (e) { /* sem áudio neste navegador */ }
}
