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

// leitura: retorno de lerSisbia; matriz: retorno de lerMatriz (pode ser null: aí toda capacidade fica incerta).
// opcoes: { arquivo: nome do PDF, cursosConhecidos: [...], agora: Date }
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
  const omitir = (id, motivo) => resumo.omitidas.push({ id, motivo });
  for (const q of leitura.questoes) {
    if (vistos.has(q.codigo)) { resumo.repetidas++; continue; }
    vistos.add(q.codigo);
    const letras = q.letras || Object.keys(q.alternativas);
    const textos = [q.contexto, q.aposImagem || '', q.comando, ...Object.values(q.alternativas)];
    const gab = leitura.gabarito.get(q.codigo);
    // A ordem das verificações define o motivo mostrado quando há mais de um.
    // V2: imagem do enunciado entra (recortada do PDF). Fica de fora só a alternativa em imagem (o quiz mostra
    // alternativas em texto) e a imagem que não deu para recortar.
    if (q.imagemNasAlternativas) { omitir(q.codigo, 'imagemAlternativas'); continue; }
    const imagens = q.imagens || [];
    if (q.imagem && (!imagens.length || imagens.some(i => !i.dados))) { omitir(q.codigo, 'imagem'); continue; }
    const seguidas = letras.every((L, i) => L === LETRAS[i]);
    if (!q.temAlternativas || letras.length < 4 || !seguidas || letras.some(L => !q.alternativas[L]) || !q.comando) { omitir(q.codigo, 'alternativas'); continue; }
    if (!gab || !q.alternativas[gab]) { omitir(q.codigo, 'gabarito'); continue; }
    // Fórmula escrita em LaTeX (\( ... \)) não aparece direito no quiz: fica de fora como as imagens.
    if (textos.some(s => /\\\(|\\\[|\\frac|\\text\{/.test(s))) { omitir(q.codigo, 'formula'); continue; }

    // 5 → 4: tira uma alternativa errada por sorteio repetível; as que ficam são renomeadas A–D na ordem do PDF.
    let alternativas = { ...q.alternativas }, gabarito = gab, obs = '';
    if (letras.length === 5) {
      const erradas = letras.filter(L => L !== gab);
      const sai = erradas[Math.floor(aleatorio(sementeDe(q.codigo))() * erradas.length)];
      const ficam = letras.filter(L => L !== sai);
      alternativas = {}; ficam.forEach((L, i) => { alternativas[LETRAS[i]] = q.alternativas[L]; });
      gabarito = LETRAS[ficam.indexOf(gab)];
      obs = `Alternativa ${sai} do PDF removida por sorteio (semente = código); gabarito no PDF: ${gab}.`;
      resumo.sorteadas++;
    }
    const nova = { id: q.codigo, capacidade: null, conhecimentos: [], contexto: q.contexto, comando: q.comando, alternativas, gabarito, fonte: 'SISBIA' };
    if (imagens.length) {
      // O banco tem uma imagem por questão: duas ou mais são juntadas antes (gerar.js, juntarImagens).
      if (imagens.length > 1) { omitir(q.codigo, 'imagem'); continue; }
      nova.imagem = imagens[0].dados;
      if (q.aposImagem) nova.apos_imagem = q.aposImagem;
    }
    const cls = matriz ? classificar({ ...nova }, matriz) : { certa: false };
    if (!cls.certa) { omitir(q.codigo, 'capacidade'); continue; }
    nova.capacidade = cls.capacidade; nova.conhecimentos = cls.conhecimentos;
    if (obs) nova.obs = obs;
    questoes.push(nova);
    if (nova.imagem) resumo.comImagem++;
    resumo.porCapacidade[cls.capacidade] = (resumo.porCapacidade[cls.capacidade] || 0) + 1;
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
