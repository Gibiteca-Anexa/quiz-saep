// Gerador de banco: lê a matriz SAEP do curso na planilha do SISBIA (.xls/.xlsx) e monta a matriz do gerador
// ("quiz-saep-matriz"), com as palavras-chave tiradas automaticamente dos textos da própria planilha.
//
// Planilha de Jogos (conferida 18/12): abas "Visualização" (capacidades C1..C8 e a lista de conhecimentos "1 - ..."),
// "Detalhamento" (cada capacidade com conhecimentos, unidade curricular e capacidades do itinerário) e "Relacionamento".
// A planilha fica só com o professor; o app não traz nenhuma.

import { normalizar } from './capacidade.js';

// Palavras que aparecem em quase toda matriz e não ajudam a separar capacidades.
const VAZIAS = new Set(('a o e de da do das dos em no na nos nas para por com sem um uma uns umas ao aos as os que se sua seu suas seus ' +
  'pela pelo tendo vista conforme acordo meio entre sobre sob como mais menos ou nao sim ja qual quais ' +
  'aplicar aplicacao aplicacoes utilizar utilizados utilizadas reconhecer identificar definir desenvolver desenvolvimento compreender ' +
  'diferenciar selecionar analisar criar parametrizar empregar gerenciar documentar elaborar elaboracao executar execucao ' +
  'tecnicas tecnica metodos metodo procedimentos procedimento recursos ferramentas fundamentos introducao processo processos ' +
  'jogos jogo digitais digital sistemas sistema elementos elemento projeto projetos ti informacao comunicacao tecnologia ' +
  'necessidades demandadas inerentes caracteristicas aplicabilidade contexto rotina resultados funcao tipos niveis basico basica').split(' '));

function palavrasDe(txt) {
  return normalizar(txt).trim().split(' ').filter(w => w.length >= 3 && !VAZIAS.has(w) && !/^\d+$/.test(w));
}
// "testes" e "teste", "elaborar" e "elaboracao": casa pelo começo da palavra.
function raiz(w) {
  const m = w.match(/^(.{5,}?)(coes|cao|mente|ais|es|s|a|o|e)$/);
  return m ? m[1] + '*' : w;
}

function numeros(txt) { return String(txt).split(/[^0-9]+/).filter(Boolean).map(Number); }

// sheets: { nomeDaAba: [[célula, ...], ...] } (linhas como a planilha mostra). Retorna o objeto "quiz-saep-matriz".
export function matrizDaPlanilha(sheets) {
  const cap = {}, conh = {};
  let curso = '', ano = '';
  for (const linhas of Object.values(sheets)) {
    for (const linha of linhas) {
      // Linha de função ("1 - Programar sistemas ...") traz as subfunções ("1.1 - ...") ao lado: não é conhecimento.
      const linhaDeFuncao = linha.some(c => /^\d{1,2}\.\d{1,2}\s*-\s/.test(String(c ?? '').trim()));
      for (const c of linha) {
      const s = String(c ?? '').trim(); if (!s) continue;
      const mc = s.match(/Habilita[çc][ãa]o Profissional:\s*([^\n]+)/i); if (mc) curso = mc[1].trim();
      const ma = s.match(/Ano da matriz:\s*(\d{4})/i); if (ma) ano = ma[1];
      // Conhecimento "12 - Elementos audiovisuais". Ficam de fora as funções ("1 - Produzir ..., de acordo com ...")
      // e as células com vários conhecimentos juntos (aba Relacionamento).
      const mk = s.match(/^(\d{1,2})\s*-\s*(.+)$/s);
      if (mk && !linhaDeFuncao && !conh[mk[1]] && !/de acordo com/i.test(s) && !/\s\d{1,2}\s*-\s/.test(mk[2])) conh[mk[1]] = mk[2].replace(/\s+/g, ' ').trim();
      }
    }
  }
  // Aba com o detalhamento: a que tem "CAPACIDADES SAEP" no cabeçalho.
  const det = Object.values(sheets).find(ls => ls.some(l => l.some(c => /CAPACIDADES SAEP/i.test(String(c ?? '')))));
  if (det) {
    const cab = det.findIndex(l => l.some(c => /CAPACIDADES SAEP/i.test(String(c ?? ''))));
    const col = nome => det[cab].findIndex(c => new RegExp(nome, 'i').test(String(c ?? '')));
    const cCap = col('CAPACIDADES SAEP'), cConh = col('^CONHECIMENTOS'), cUC = col('UNIDADE CURRICULAR'), cIt = col('ITINER');
    let atual = null;
    for (const l of det.slice(cab + 1)) {
      const s = String(l[cCap] ?? '').trim();
      const m = s.match(/^(C\d+)\s*-\s*(.+)$/s);
      if (m) { atual = cap[m[1]] = { texto: m[2].replace(/\s+/g, ' ').trim(), conhecimentos: numeros(l[cConh] ?? ''), extras: [] }; }
      if (!atual) continue;
      for (const k of [cUC, cIt]) if (k >= 0 && String(l[k] ?? '').trim()) atual.extras.push(String(l[k]).trim());
    }
  }
  // Sem a aba de detalhamento: capacidades "C1" + texto na linha de baixo (aba Visualização).
  if (!Object.keys(cap).length) {
    for (const linhas of Object.values(sheets)) linhas.forEach((l, i) => l.forEach((c, j) => {
      const s = String(c ?? '').trim();
      if (/^C\d+$/.test(s) && linhas[i + 1] && String(linhas[i + 1][j] ?? '').trim()) cap[s] = cap[s] || { texto: String(linhas[i + 1][j]).trim(), conhecimentos: [], extras: [] };
    }));
  }
  if (!Object.keys(cap).length) return null;

  // Palavras-chave: as que aparecem nos textos de UMA capacidade (ou de duas, com peso menor).
  const porCap = {};
  for (const [c, v] of Object.entries(cap)) {
    const textos = [v.texto, ...v.extras, ...v.conhecimentos.map(n => conh[n] || '')];
    porCap[c] = new Set(textos.flatMap(palavrasDe).map(raiz));
  }
  const freq = new Map();
  for (const ws of Object.values(porCap)) for (const w of ws) freq.set(w, (freq.get(w) || 0) + 1);
  const capacidades = {}, conhecimentos = {};
  for (const [c, v] of Object.entries(cap)) {
    capacidades[c] = {
      texto: v.texto, conhecimentos: v.conhecimentos,
      palavras: [...porCap[c]].filter(w => freq.get(w) <= 2).map(w => freq.get(w) === 1 ? `${w}|2` : w),
    };
  }
  for (const [n, txt] of Object.entries(conh)) conhecimentos[n] = { texto: txt, palavras: [] };
  return { formato: 'quiz-saep-matriz', versao_formato: 1, curso, matriz: ano, versao: 1, origem: 'planilha', capacidades, conhecimentos };
}

// Junta as palavras-chave do gerador (config/palavras-chave/<curso>.json, sem texto do SENAI) à matriz tirada da planilha.
// Escolhido 18/12: com as palavras do gerador a capacidade acerta muito mais do que só com as palavras da planilha.
// apenasGerador = true usa só as palavras do arquivo (as da planilha ficam de fora).
export function juntarPalavras(matriz, palavras, apenasGerador = true) {
  if (!palavras) return matriz;
  const d = JSON.parse(JSON.stringify(matriz));
  for (const [c, v] of Object.entries(d.capacidades)) {
    const extra = (palavras.capacidades || {})[c] || [];
    v.palavras = apenasGerador ? [...extra] : [...(v.palavras || []), ...extra];
  }
  for (const [n, ps] of Object.entries(palavras.conhecimentos || {})) {
    d.conhecimentos[n] = d.conhecimentos[n] || { texto: '', palavras: [] };
    d.conhecimentos[n].palavras = apenasGerador ? [...ps] : [...(d.conhecimentos[n].palavras || []), ...ps];
  }
  if (palavras.regra) d.regra = palavras.regra;
  // V4-4: ano da matriz usada para escrever as palavras-chave (aviso quando a planilha aberta é de outro ano).
  if (palavras.ano_matriz) d.ano_palavras = String(palavras.ano_matriz);
  d.palavras_do_gerador = true;
  return d;
}

// Nome do arquivo de palavras-chave de um curso: "Técnico em Programação de Jogos Digitais" -> "tecnico-em-programacao-de-jogos-digitais".
export const arquivoDePalavras = curso => normalizar(curso).trim().replace(/\s+/g, '-');
