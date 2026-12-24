// O que o professor marcou na página de teste (aprovada ou refazer, com uma nota). Fica só neste navegador.
// Cada animação de vídeo tem a sua marca. Na #0: Base a marca é da versão do movimento: aprovar o Brilho rápido vale para todas as animações que usam ele.
const CHAVE = 'quizSaep.animacoes';
const guardadas = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { return {}; } };
const marcas = guardadas();
export const chaveDe = (placa, ...partes) => [`p${placa}`, ...partes].join('/');
// v: a versão do arquivo. Se o vídeo mudou depois da marca, a animação volta para "conferir".
export function marcaDe(chave, v = '') { const m = marcas[chave]; return m && (m.v || '') === (v || '') ? m : null; }
export function marcar(chave, s, { v = '', nota = '' } = {}) {
  if (s) marcas[chave] = { s, ...(v && { v }), ...(nota && { nota }) }; else delete marcas[chave];
  try { localStorage.setItem(CHAVE, JSON.stringify(marcas)); } catch (e) { /* sem armazenamento: vale só até fechar a página */ }
}

// Situação de uma cena pelas situações das versões dela: uma para refazer vale para todas; depois, uma para conferir.
export const juntar = lista => ['refazer', 'conferir', 'ok'].find(s => lista.includes(s)) || '';
