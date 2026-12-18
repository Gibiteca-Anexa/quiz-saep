// Gerador de banco: capacidade e conhecimentos de cada questão por palavras-chave (sem internet, sem IA, decidido 15/12).
//
// O arquivo da "matriz do curso" (JSON, formato "quiz-saep-matriz") fica com o professor, no repositório privado:
// {
//   "formato": "quiz-saep-matriz", "versao_formato": 1,
//   "curso": "Técnico em Programação de Jogos Digitais",
//   "capacidades": { "C1": { "texto": "...", "conhecimentos": [1, 2], "palavras": ["..."] }, ... },
//   "conhecimentos": { "1": { "texto": "...", "palavras": ["planilha", "editor de texto*", "procv|2"] }, ... },
//   "regra": { "minimo": 2, "vantagem": 1.5 }
// }
// Palavra-chave: casa com a palavra inteira; com "*" no fim casa com o começo da palavra ("iterativ*");
// "|2" no fim dá peso 2. Acentos e maiúsculas não importam.

export class ErroMatriz extends Error {
  constructor(chave, vars = {}) { super(chave); this.chave = chave; this.vars = vars; }
}

export const normalizar = s => ' ' + String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9#+]+/g, ' ').trim() + ' ';

function compilar(p) {
  let [txt, peso] = String(p).split('|');
  peso = parseFloat(peso) || 1;
  const prefixo = txt.trim().endsWith('*');
  const n = normalizar(txt.replace(/\*$/, '')).trim();
  if (!n) return null;
  return { busca: ' ' + n + (prefixo ? '' : ' '), peso, palavra: txt.trim() };
}

export function lerMatriz(conteudo) {
  let d;
  try { d = typeof conteudo === 'string' ? JSON.parse(conteudo) : conteudo; } catch { throw new ErroMatriz('gerador.erros.matrizNaoEJson'); }
  if (!d || d.formato !== 'quiz-saep-matriz' || !d.capacidades || typeof d.capacidades !== 'object') throw new ErroMatriz('gerador.erros.matrizFormato');
  const conhecimentos = {};
  for (const [k, v] of Object.entries(d.conhecimentos || {})) conhecimentos[k] = { texto: (v && v.texto) || '', palavras: ((v && v.palavras) || []).map(compilar).filter(Boolean) };
  const capacidades = {};
  for (const [k, v] of Object.entries(d.capacidades)) {
    capacidades[k] = { texto: (v && v.texto) || '', conhecimentos: ((v && v.conhecimentos) || []).map(String), palavras: ((v && v.palavras) || []).map(compilar).filter(Boolean) };
  }
  if (!Object.keys(capacidades).length) throw new ErroMatriz('gerador.erros.matrizFormato');
  const regra = { minimo: 2, vantagem: 1.5, ...(d.regra || {}) };
  return { curso: String(d.curso || '').trim(), versao: d.versao ?? null, capacidades, conhecimentos, regra, original: d };
}

function pontuar(palavras, textos) {
  let s = 0; const achadas = [];
  for (const p of palavras) {
    let melhor = 0;
    for (const { txt, peso } of textos) if (txt.includes(p.busca)) melhor = Math.max(melhor, peso);
    if (melhor) { s += p.peso * melhor; achadas.push(p.palavra); }
  }
  return { s, achadas };
}

// Classifica uma questão. textos: contexto e comando valem 1, a alternativa certa vale 1, as erradas valem 0,3.
// Retorna { capacidade, conhecimentos, certa: bool, placar: [{ c, s }] }.
export function classificar(q, matriz) {
  const textos = [
    { txt: normalizar(q.contexto + ' ' + (q.apos_imagem || '') + ' ' + q.comando), peso: 1 },
    { txt: normalizar(q.alternativas[q.gabarito] || ''), peso: 1 },
    { txt: normalizar(Object.entries(q.alternativas).filter(([L]) => L !== q.gabarito).map(([, v]) => v).join(' ')), peso: 0.3 },
  ];
  const porConh = {};
  for (const [k, c] of Object.entries(matriz.conhecimentos)) porConh[k] = pontuar(c.palavras, textos).s;
  const placar = Object.entries(matriz.capacidades).map(([c, cap]) => {
    let s = pontuar(cap.palavras, textos).s;
    for (const k of cap.conhecimentos) s += porConh[k] || 0;
    return { c, s: Math.round(s * 10) / 10 };
  }).sort((a, b) => b.s - a.s);
  const [p1, p2] = placar;
  const segundo = p2 ? p2.s : 0;
  const certa = p1.s >= matriz.regra.minimo && p1.s >= segundo * matriz.regra.vantagem && p1.s > segundo;
  const conhecimentos = certa ? matriz.capacidades[p1.c].conhecimentos.filter(k => porConh[k] > 0).map(Number).filter(n => !isNaN(n)) : [];
  return { capacidade: certa ? p1.c : null, conhecimentos, certa, placar: placar.slice(0, 3) };
}
