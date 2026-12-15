// Todos os textos da interface ficam em textos/<língua>.json.
// Para mudar um texto, edite só o arquivo JSON: o código nunca tem texto escrito direto.
//
// No HTML:  <button data-t="jogo.botoes.escanear"></button>
//           data-t-title, data-t-aria, data-t-placeholder fazem o mesmo para atributos.
// No código: t('jogo.questaoDe', { n: 3, total: 10 })  ->  "Questão 3 de 10"

let dicionario = {};

export async function carregarTextos(lingua = 'pt-BR', base = '') {
  const r = await fetch(`${base}textos/${lingua}.json`, { cache: 'no-cache' });
  dicionario = await r.json();
  document.documentElement.lang = lingua;
  return dicionario;
}

export function t(chave, vars = {}) {
  const v = chave.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), dicionario);
  if (typeof v !== 'string') return chave; // texto faltando: mostra a chave para achar fácil
  return v.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
}

export function aplicarTextos(raiz = document) {
  for (const el of raiz.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of raiz.querySelectorAll('[data-t-title]')) el.title = t(el.dataset.tTitle);
  for (const el of raiz.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', t(el.dataset.tAria));
  for (const el of raiz.querySelectorAll('[data-t-placeholder]')) el.placeholder = t(el.dataset.tPlaceholder);
}
