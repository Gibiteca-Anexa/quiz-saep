// Pontos de som (V3). Decidido 18/12: por enquanto SEM som. Cada momento que terá efeito chama tocar('evento').
// Com "Sons provisórios" ligado na engrenagem, toca um marcador simples (bip, plim, brilho, botão ou buzina)
// para o professor ouvir onde cada efeito entra. Quando um efeito for escolhido, basta pôr o arquivo em
// config/sons.json ("arquivo") e ele toca no lugar do marcador. Nada é baixado da internet.
// V4-17 (decidido 19/12): volume por categoria, com 3 sliders de mesa de som: música, efeitos de placar e comemoração.
// Os sons sem categoria conhecida entram em efeitos de placar. Os volumes ficam guardados neste navegador.
let eventos = {}, ligado = false, ctx = null, musica = null;
export const CATEGORIAS = ['musica', 'placar', 'comemoracao'];
const CHAVE_VOL = 'quizSaep.volumes';
let volumes = { musica: 0.5, placar: 0.8, comemoracao: 1 };
try { volumes = { ...volumes, ...(JSON.parse(localStorage.getItem(CHAVE_VOL)) || {}) }; } catch (e) { /* sem armazenamento */ }
export function volumesAtuais() { return { ...volumes }; }
export function mudarVolume(cat, v) {
  if (!CATEGORIAS.includes(cat)) return;
  volumes[cat] = Math.max(0, Math.min(1, +v || 0));
  try { localStorage.setItem(CHAVE_VOL, JSON.stringify(volumes)); } catch (e) { /* ok */ }
  if (musica) musica.volume = volumes.musica;
}
const categoriaDe = ev => CATEGORIAS.includes(ev && ev.categoria) ? ev.categoria : 'placar';

export async function carregarSons() {
  try { eventos = (await (await fetch('config/sons.json', { cache: 'no-cache' })).json()).eventos || {}; } catch (e) { eventos = {}; }
}
export function ligarSons(v) { ligado = !!v; if (!ligado) pararMusica(); }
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
function marcador(tipo, vol = 1) {
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  const agora = ctx.currentTime;
  for (const [f, ini, dur] of MARCADORES[tipo] || MARCADORES.bip) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo === 'buzina' ? 'sawtooth' : 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, agora + ini); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.18 * vol), agora + ini + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, agora + ini + dur);
    o.connect(g).connect(ctx.destination); o.start(agora + ini); o.stop(agora + ini + dur + 0.02);
  }
}
export function tocar(nome) {
  if (!ligado) return;
  const ev = eventos[nome]; if (!ev) return;
  const vol = volumes[categoriaDe(ev)];
  if (vol <= 0) return;
  try {
    if (ev.arquivo) { const a = new Audio(ev.arquivo); a.volume = vol; a.play().catch(() => {}); }
    else if (ev.provisorio) marcador(ev.provisorio, vol);
  } catch (e) { /* sem áudio neste navegador */ }
}
// Música de fundo da partida: só toca se houver arquivo escolhido em config/sons.json ("musica").
export function tocarMusica() {
  const ev = eventos.musica;
  if (!ligado || !ev || !ev.arquivo || musica) return;
  try { musica = new Audio(ev.arquivo); musica.loop = ev.repetir !== false; musica.volume = volumes.musica; musica.play().catch(() => {}); } catch (e) { musica = null; }
}
export function pararMusica() { if (musica) { try { musica.pause(); } catch (e) { /* ok */ } musica = null; } }
