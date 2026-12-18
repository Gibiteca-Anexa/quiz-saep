// Fontes sorteadas para os nomes dos estudantes (V3, decidido 18/12).
// Cada estudante recebe uma fonte sorteada do conjunto do tema e fica com ela a partida inteira.
// O conjunto vem de config/fontes.json; enquanto estiver vazio, os nomes usam a fonte do tema.
let conjunto = { padrao: [], escolar: [] };
const carregadas = new Set();

export async function carregarFontes() {
  try { const d = await (await fetch('config/fontes.json', { cache: 'no-cache' })).json(); conjunto = { padrao: d.padrao || [], escolar: d.escolar || [] }; }
  catch (e) { /* sem lista: usa a fonte do tema */ }
}
async function garantir(f) {
  if (carregadas.has(f.nome) || !f.arquivo || !('FontFace' in window)) return;
  try { const ff = new FontFace(f.nome, `url(${f.arquivo})`); await ff.load(); document.fonts.add(ff); carregadas.add(f.nome); } catch (e) { /* arquivo faltando */ }
}
// Retorna Map placa -> nome da fonte (vazio se o tema não tem fontes).
export function sortearFontes(placas, tema, rnd = Math.random) {
  const lista = conjunto[tema] || [], m = new Map();
  if (!lista.length) return m;
  const bolsa = [];
  for (const p of placas) {
    if (!bolsa.length) bolsa.push(...lista.map((_, i) => i).sort(() => rnd() - 0.5));
    const f = lista[bolsa.pop()]; m.set(p, f.nome); garantir(f);
  }
  return m;
}
