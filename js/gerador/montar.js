// Gerador de banco: transforma a leitura do PDF (sisbia.js) num banco "quiz-saep-banco" versão 1.
//
// Regras decididas (17/12): gabarito não encontrado, alternativas faltando, capacidade incerta e questão com imagem
// = questão OMITIDA (o texto não vai para o banco; fica só o código e o motivo). Repetida = fica uma.
// Compatibilidade com a V3 (18/12): código do SISBIA intacto; sorteio 5→4 sempre igual para a mesma questão
// (semente = código); capacidade com os códigos da matriz; curso com o mesmo nome da lista de cursos da turma.

import { PONTOS_PADRAO } from '../pontuacao.js';
import { classificar, normalizar } from './capacidade.js';

export const VERSAO_GERADOR = 'gerador-v1';
const LETRAS = ['A', 'B', 'C', 'D', 'E'];

// Sorteio repetível: FNV-1a do código vira a semente de um gerador mulberry32.
export function sementeDe(txt) {
  let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function aleatorio(semente) {
  let a = semente >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// "Técnico Em Programação De Jogos Digitais" -> nome igual ao da lista de cursos ("Técnico em Programação de Jogos Digitais").
export function nomeDoCurso(curso, cursosConhecidos = []) {
  if (!curso) return '';
  const alvo = normalizar(curso);
  const achado = cursosConhecidos.find(c => normalizar(c) === alvo);
  if (achado) return achado;
  return curso.trim().replace(/\s+/g, ' ').split(' ').map((p, i) => i > 0 && /^(em|de|da|do|das|dos|e)$/i.test(p) ? p.toLowerCase() : p).join(' ');
}

const curto = curso => curso.replace(/^T[ée]cnico (em|de)\s+/i, '');
const slug = s => normalizar(s).trim().replace(/\s+/g, '-').slice(0, 60) || 'banco';

export const RESOLVIVEIS = new Set(['capacidade', 'gabarito', 'alternativas', 'formula']);
const LATEX = /\\\(|\\\[|\\frac|\\text\{/;

// Uma questão do PDF → questão do banco, ou { motivo, pendente } quando fica de fora.
// res (V4-2, resolução do professor guardada neste navegador): { gabarito, contexto, comando, alternativas, capacidade, incluirFormula }.
export function prepararQuestao(q0, gab0, matriz, res = null) {
  const q = { ...q0, alternativas: { ...q0.alternativas } };
  let gab = gab0;
  if (res) {
    if (res.contexto != null) q.contexto = res.contexto;
    if (res.comando != null) q.comando = res.comando;
    if (res.alternativas) {
      q.alternativas = {}; for (const [L, v] of Object.entries(res.alternativas)) if (String(v).trim()) q.alternativas[L] = String(v).trim();
      q.letras = Object.keys(q.alternativas).sort(); q.temAlternativas = true;
    }
    if (res.gabarito) gab = res.gabarito;
  }
  const letras = q.letras || Object.keys(q.alternativas);
  const pendente = { contexto: q.contexto, comando: q.comando, alternativas: { ...q.alternativas }, gabarito: gab && q.alternativas[gab] ? gab : null,
    imagem: (q.imagens || [])[0]?.dados || null, apos_imagem: q.aposImagem || '' };
  const fora = (motivo, extra = {}) => ({ motivo, pendente: { ...pendente, ...extra } });
  // A ordem das verificações define o motivo mostrado quando há mais de um.
  // V2: imagem do enunciado entra (recortada do PDF). Fica de fora só a alternativa em imagem (o quiz mostra
  // alternativas em texto) e a imagem que não deu para recortar.
  if (q.imagemNasAlternativas) return fora('imagemAlternativas');
  const imagens = q.imagens || [];
  if (q.imagem && (!imagens.length || imagens.some(i => !i.dados))) return fora('imagem');
  if (imagens.length > 1) return fora('imagem'); // o banco tem uma imagem por questão: duas ou mais são juntadas antes (gerar.js)
  const seguidas = letras.every((L, i) => L === LETRAS[i]);
  if (!q.temAlternativas || letras.length < 4 || letras.length > 5 || !seguidas || letras.some(L => !q.alternativas[L]) || !q.comando) return fora('alternativas');
  if (!gab || !q.alternativas[gab]) return fora('gabarito');
  // Fórmula escrita em LaTeX (\( ... \)) não aparece direito no quiz: fica de fora, a não ser que o professor a inclua (V4-2).
  const textos = [q.contexto, q.aposImagem || '', q.comando, ...Object.values(q.alternativas)];
  if (!(res && res.incluirFormula) && textos.some(s => LATEX.test(s))) return fora('formula');

  // 5 → 4: tira uma alternativa errada por sorteio repetível; as que ficam são renomeadas A–D na ordem do PDF.
  let alternativas = { ...q.alternativas }, gabarito = gab, obs = '', sorteada = false;
  if (letras.length === 5) {
    const erradas = letras.filter(L => L !== gab);
    const sai = erradas[Math.floor(aleatorio(sementeDe(q.codigo))() * erradas.length)];
    const ficam = letras.filter(L => L !== sai);
    alternativas = {}; ficam.forEach((L, i) => { alternativas[LETRAS[i]] = q.alternativas[L]; });
    gabarito = LETRAS[ficam.indexOf(gab)];
    obs = `Alternativa ${sai} do PDF removida por sorteio (semente = código); gabarito no PDF: ${gab}.`;
    sorteada = true;
  }
  const nova = { id: q.codigo, capacidade: null, conhecimentos: [], contexto: q.contexto, comando: q.comando, alternativas, gabarito, fonte: 'SISBIA' };
  if (imagens.length) {
    nova.imagem = imagens[0].dados;
    if (q.aposImagem) nova.apos_imagem = q.aposImagem;
  }
  if (res && res.capacidade && matriz && matriz.capacidades[res.capacidade]) {
    nova.capacidade = res.capacidade; nova.capacidade_manual = true;
  } else {
    const cls = matriz ? classificar({ ...nova }, matriz) : { certa: false, placar: [] };
    if (!cls.certa) return fora('capacidade', { sugestoes: (cls.placar || []).filter(x => x.s > 0).map(x => x.c) });
    nova.capacidade = cls.capacidade; nova.conhecimentos = cls.conhecimentos;
  }
  if (obs) nova.obs = obs;
  if (res) nova.alerta_resolvido = true;
  return { questao: nova, sorteada };
}

// leitura: retorno de lerSisbia; matriz: retorno de lerMatriz (pode ser null: aí toda capacidade fica incerta).
// opcoes: { arquivo: nome do PDF, cursosConhecidos: [...], agora: Date, resolucoes: { codigo: resolução do professor } }
// Retorna { ok, erro?, banco?, nomeArquivo?, resumo }
export function montarBanco(leitura, matriz, opcoes = {}) {
  const arquivo = opcoes.arquivo || 'avaliacao.pdf';
  const cursosConhecidos = opcoes.cursosConhecidos || [];
  const resumo = {
    lidas: leitura.questoes.length, entram: 0, omitidas: [], repetidas: 0, sorteadas: 0, comImagem: 0,
    correcoes: { ...leitura.correcoes }, quantidadeEsperada: (leitura.dados && leitura.dados.quantidade) || null,
    curso: nomeDoCurso(leitura.dados && leitura.dados.curso, cursosConhecidos), porCapacidade: {},
  };
  if (!leitura.questoes.length) return { ok: false, erro: 'semQuestoes', resumo };
  if (!leitura.temGabarito) return { ok: false, erro: 'semGabarito', resumo };
  const cursoMatriz = matriz ? nomeDoCurso(matriz.curso, cursosConhecidos) : '';
  if (matriz && resumo.curso && cursoMatriz && normalizar(resumo.curso) !== normalizar(cursoMatriz)) {
    return { ok: false, erro: 'matrizOutroCurso', resumo: { ...resumo, cursoMatriz } };
  }
  const curso = resumo.curso || cursoMatriz;

  const vistos = new Set();
  const questoes = [];
  const resolucoes = opcoes.resolucoes || {};
  // V4-2: as omitidas que o professor pode resolver (capacidade, gabarito, alternativas, fórmula) voltam em "pendentes",
  // com o texto lido do PDF, para a tela de alertas. Imagem nas alternativas não tem como resolver.
  resumo.pendentes = []; resumo.resolvidas = 0;
  for (const q of leitura.questoes) {
    if (vistos.has(q.codigo)) { resumo.repetidas++; continue; }
    vistos.add(q.codigo);
    const res = resolucoes[q.codigo] || null;
    const r = prepararQuestao(q, leitura.gabarito.get(q.codigo), matriz, res);
    if (r.motivo) {
      resumo.omitidas.push({ id: q.codigo, motivo: r.motivo });
      if (RESOLVIVEIS.has(r.motivo)) resumo.pendentes.push({ id: q.codigo, motivo: r.motivo, ...r.pendente });
      continue;
    }
    if (res) resumo.resolvidas++;
    if (r.sorteada) resumo.sorteadas++;
    questoes.push(r.questao);
    if (r.questao.imagem) resumo.comImagem++;
    resumo.porCapacidade[r.questao.capacidade] = (resumo.porCapacidade[r.questao.capacidade] || 0) + 1;
  }
  resumo.entram = questoes.length;
  resumo.quantidadeConfere = resumo.quantidadeEsperada == null ? null : resumo.quantidadeEsperada === vistos.size;
  if (!questoes.length) return { ok: false, erro: 'nenhumaQuestao', resumo };

  const base = arquivo.replace(/\.pdf$/i, '');
  const agora = opcoes.agora || new Date();
  const capacidades = {};
  if (matriz) for (const [k, c] of Object.entries(matriz.capacidades)) capacidades[k] = c.texto;
  const banco = {
    formato: 'quiz-saep-banco', versao_formato: 1,
    banco: {
      titulo: `${curto(curso) || 'Banco'} · SISBIA · ${base}`,
      curso, matriz: matriz ? String(matriz.original.matriz || matriz.versao || '') : '', versao: 1,
      uso_pessoal: true,
    },
    origem: {
      tipo: 'SISBIA', arquivo, gerado_em: agora.toISOString(), gerador: VERSAO_GERADOR,
      itinerario: (leitura.dados && leitura.dados.itinerario) || null, versao_matriz: (leitura.dados && leitura.dados.versaoMatriz) || null,
      quantidade_itens: resumo.quantidadeEsperada,
    },
    pontos_por_nivel: { ...PONTOS_PADRAO },
    capacidades,
    questoes,
    // Decidido 17/12: as omitidas ficam fora do quiz; o banco guarda só o código e o motivo para o relatório de fim de partida.
    omitidas: resumo.omitidas,
  };
  return { ok: true, banco, resumo, nomeArquivo: `banco_${slug(curto(curso))}_${slug(base)}_USO-PESSOAL.json` };
}
