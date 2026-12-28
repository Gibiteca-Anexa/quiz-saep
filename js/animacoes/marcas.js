// A avaliação que o professor dá a cada animação na página de teste, com o comentário dele. Fica só neste navegador.
// Cada animação de vídeo tem a sua marca. Na #0: Base a marca é da versão do movimento: aprovar o Brilho rápido vale para todas as animações que usam ele.
const CHAVE = 'quizSaep.animacoes';
const guardadas = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { return {}; } };
const marcas = guardadas();

// As quatro avaliações, na ordem dos botões (28/12). ok: Aprovada. ressalva: Aprovada com ressalvas. ideia: Ideia reprovada. refazer: Reprovada com ressalva,
// que até a v6.4 era o botão Refazer: quem marcou antes continua com a marca e o comentário.
export const AVALIACOES = ['ok', 'ressalva', 'ideia', 'refazer'];
export const comComentario = s => ['ressalva', 'ideia', 'refazer'].includes(s);
export const pedeComentario = s => s === 'ressalva' || s === 'refazer'; // na ideia reprovada, o comentário é só para quem quiser

// O que cada opção de Mostrar deixa na tela. conferir: ainda sem avaliação. falta: o personagem ainda não tem a animação.
export const FILTROS = { todas: null, aprovadas: ['ok', 'ressalva'], ressalva: ['ressalva'], ideia: ['ideia'], refazer: ['refazer'], conferir: ['conferir'], falta: ['falta'] };
export const entra = (filtro, s) => !FILTROS[filtro] || FILTROS[filtro].includes(s);

export const chaveDe = (placa, ...partes) => [`p${placa}`, ...partes].join('/');
// v: a versão do arquivo. Se o vídeo mudou depois da marca, a animação volta a ficar sem avaliação.
export function marcaDe(chave, v = '') { const m = marcas[chave]; return m && (m.v || '') === (v || '') ? m : null; }
export function marcar(chave, s, { v = '', nota = '' } = {}) {
  if (s) marcas[chave] = { s, ...(v && { v }), ...(nota && { nota }) }; else delete marcas[chave];
  try { localStorage.setItem(CHAVE, JSON.stringify(marcas)); } catch (e) { /* sem armazenamento: vale só até fechar a página */ }
}

// Avaliação de uma cena pelas avaliações das versões dela: aparece primeiro a que ainda pede trabalho.
export const juntar = lista => ['refazer', 'ideia', 'conferir', 'ressalva', 'ok'].find(s => lista.includes(s)) || '';
