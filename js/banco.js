// Abre e confere o arquivo do banco de questões (JSON, formato "quiz-saep-banco").
// O app não guarda o banco: ele fica só na memória enquanto a página está aberta.

const LETRAS = ['A', 'B', 'C', 'D'];

export class ErroBanco extends Error {
  // chave = texto em textos/pt-BR.json (seção "erros"), vars = valores para o texto
  constructor(chave, vars = {}) { super(chave); this.chave = chave; this.vars = vars; }
}

function texto(v) { return typeof v === 'string' ? v.trim() : ''; }

export function lerBanco(conteudo) {
  let d;
  try { d = typeof conteudo === 'string' ? JSON.parse(conteudo) : conteudo; }
  catch (e) { throw new ErroBanco('erros.bancoNaoEJson'); }
  if (!d || typeof d !== 'object') throw new ErroBanco('erros.bancoNaoEJson');
  if (d.formato && d.formato !== 'quiz-saep-banco') throw new ErroBanco('erros.bancoFormato', { formato: d.formato });
  if (!Array.isArray(d.questoes) || !d.questoes.length) throw new ErroBanco('erros.bancoSemQuestoes');

  const questoes = [];
  const problemas = [];
  const ids = new Set();
  d.questoes.forEach((q, i) => {
    const n = i + 1;
    if (q && q.rascunho === true) return; // Criar perguntas: pergunta incompleta fica no arquivo, mas não entra no quiz
    const id = texto(q.id) || texto(q.codigo) || `Q${String(n).padStart(3, '0')}`;
    const alt = q.alternativas || {};
    const alternativas = {};
    for (const L of LETRAS) if (texto(alt[L])) alternativas[L] = texto(alt[L]);
    const gab = texto(q.gabarito).toUpperCase();
    if (Object.keys(alternativas).length < 2) { problemas.push({ chave: 'erros.questaoPoucasAlternativas', vars: { n, id } }); return; }
    if (!alternativas[gab]) { problemas.push({ chave: 'erros.questaoSemGabarito', vars: { n, id } }); return; }
    if (ids.has(id)) { problemas.push({ chave: 'erros.questaoRepetida', vars: { n, id } }); return; }
    ids.add(id);
    const temImagem = typeof q.imagem === 'string' && q.imagem.startsWith('data:image/');
    questoes.push({
      id,
      contexto: temImagem || !texto(q.apos_imagem) ? texto(q.contexto) : [texto(q.contexto), texto(q.apos_imagem)].filter(Boolean).join('\n'),
      comando: texto(q.comando) || texto(q.enunciado),
      alternativas,
      gabarito: gab,
      imagem: temImagem ? q.imagem : null,
      // Texto que vem depois da imagem (gerador V2). Sem imagem, vai para o fim do contexto.
      apos_imagem: temImagem ? texto(q.apos_imagem) : '',
      capacidade: texto(q.capacidade) || null,
      conhecimentos: Array.isArray(q.conhecimentos) ? q.conhecimentos : [],
    });
  });
  if (!questoes.length) throw new ErroBanco('erros.bancoSemQuestoesValidas');

  const info = d.banco || {};
  // Gerador (V1): questões do PDF que ficaram fora do banco, só com código e motivo (o relatório da partida lista).
  const omitidas = Array.isArray(d.omitidas) ? d.omitidas.filter(o => o && texto(o.id)).map(o => ({ id: texto(o.id), motivo: texto(o.motivo) })) : [];
  return {
    titulo: texto(info.titulo) || texto(d.titulo) || '—',
    curso: texto(info.curso),
    matriz: texto(info.matriz),
    versao: info.versao ?? null,
    uso_pessoal: !!info.uso_pessoal,
    autoria: texto(info.autoria),
    omitidas,
    pontos_por_nivel: d.pontos_por_nivel || null,
    capacidades: normalizarCapacidades(d.capacidades),
    questoes,
    problemas,
  };
}

// Aceita { "C1": "texto" } ou [ { codigo: "C1", texto: "..." } ]
function normalizarCapacidades(c) {
  const out = {};
  if (Array.isArray(c)) for (const x of c) { if (x && (x.codigo || x.id)) out[x.codigo || x.id] = texto(x.texto || x.descricao || x.nome); }
  else if (c && typeof c === 'object') for (const [k, v] of Object.entries(c)) out[k] = typeof v === 'string' ? v : texto(v && (v.texto || v.descricao));
  return out;
}

// Embaralha as alternativas de uma questão para o jogo.
// Retorna { ordem, gabarito }: ordem[i] = letra original que aparece na posição i (A, B, C, D).
export function embaralharAlternativas(q, rnd = Math.random) {
  const originais = Object.keys(q.alternativas);
  const ordem = [...originais];
  for (let i = ordem.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
  const gabarito = LETRAS[ordem.indexOf(q.gabarito)];
  return { ordem, gabarito };
}

export function embaralhar(lista, rnd = Math.random) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
