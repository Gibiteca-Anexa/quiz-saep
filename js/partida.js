// Uma partida do quiz: questões, máquina de estados e pontos.
// Estados de cada questão (V1, aprovados em 17/12):
//   apresentacao -> questao -> [prorrogacao] -> escaneamento -> resultado
// "apresentacao" mostra a dificuldade e a capacidade antes da questão.
// "prorrogacao" é opcional: o prazo acabou ou o professor apertou "Prorrogação".
// O antigo "em_seguida" deixou de ser estado: virou a barra que aparece na Questão.
// Da Questão em diante a questão não sai da tela; o estado só muda moldura, faixa e destaque.
// Não guarda nomes: trabalha só com números de placa.

import { embaralharAlternativas } from './banco.js';
import { pontosDaQuestao, pontosDaResposta, aplicarAoTotal } from './pontuacao.js';

export const FASES = ['apresentacao', 'questao', 'prorrogacao', 'escaneamento', 'resultado'];
const LETRAS = ['A', 'B', 'C', 'D'];

function novoId() {
  const b = new Uint8Array(8);
  globalThis.crypto.getRandomValues(b);
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
}

export class Partida {
  // banco: retorno de lerBanco; questoes: lista (já na ordem do jogo);
  // placas: números de placa que participam; historico: Map idQuestao -> {respostas, acertos}
  // dobroOuNada: índices (0, 1, ...) das questões que são a rodada dinâmica "O dobro ou nada" (V3).
  constructor({ banco, questoes, placas, historico = new Map(), rnd = Math.random, embaralharAlt = true, dobroOuNada = [] }) {
    this.id = novoId();
    this.inicio = new Date().toISOString();
    this.fimEm = null;
    this.banco = { titulo: banco.titulo, curso: banco.curso, matriz: banco.matriz, versao: banco.versao, omitidas: banco.omitidas || [] };
    this.capacidades = banco.capacidades || {};
    this.placas = [...new Set(placas)].sort((a, b) => a - b);
    this.totais = new Map(this.placas.map(p => [p, 0]));
    this.rodadas = questoes.map((q, i) => {
      const emb = embaralharAlt ? embaralharAlternativas(q, rnd) : { ordem: Object.keys(q.alternativas), gabarito: q.gabarito };
      const pq = pontosDaQuestao(historico.get(q.id), banco.pontos_por_nivel);
      return { q, ordem: emb.ordem, gabarito: emb.gabarito, P: pq.P, nivel: pq.nivel, respostasAntes: pq.respostas,
        leituras: new Map(), resultado: null, totaisAntes: null, dobro: dobroOuNada.includes(i), inicioEm: null, fimEm: null };
    });
    this.indice = -1;
    this.fase = null;
  }

  get rodada() { return this.rodadas[this.indice] || null; }
  get terminou() { return this.fase === 'fim'; }
  get ultima() { return this.indice >= this.rodadas.length - 1; }

  // Texto de cada alternativa na posição em que aparece no jogo.
  alternativasNaTela(r = this.rodada) {
    return r.ordem.map((orig, i) => ({ letra: LETRAS[i], texto: r.q.alternativas[orig], original: orig }));
  }

  iniciar() { this.indice = 0; this.fase = 'apresentacao'; this.rodada.inicioEm = Date.now(); return this.fase; }

  // Vai para uma fase da questão atual (só para a frente).
  irPara(fase) {
    if (this.terminou || !this.rodada) return this.fase;
    const atual = FASES.indexOf(this.fase), alvo = FASES.indexOf(fase);
    if (alvo <= atual) return this.fase;
    if (fase === 'resultado') this.encerrarLeitura();
    else this.fase = fase;
    return this.fase;
  }

  // Botão "Prorrogação": só a partir da Questão.
  prorrogar() { return this.fase === 'questao' ? this.irPara('prorrogacao') : this.fase; }

  avancar() {
    if (this.terminou) return this.fase;
    if (this.fase === 'resultado') return this.proxima();
    // O botão principal pula a prorrogação: Questão -> Escaneamento. A prorrogação tem botão próprio.
    if (this.fase === 'questao') return this.irPara('escaneamento');
    return this.irPara(FASES[FASES.indexOf(this.fase) + 1]);
  }

  proxima() {
    if (this.ultima) return this.encerrarPartida();
    this.indice++; this.fase = 'apresentacao'; this.rodada.inicioEm = Date.now(); return this.fase;
  }

  encerrarPartida() {
    if (this.fase === 'escaneamento') this.encerrarLeitura();
    this.fase = 'fim'; this.fimEm = new Date().toISOString(); return this.fase;
  }

  // Leitura de uma placa. Só vale durante o escaneamento; vale a última leitura.
  registrarLeitura(placa, letra, duvida) {
    if (this.fase !== 'escaneamento' || !this.totais.has(placa) || !LETRAS.includes(letra)) return false;
    const r = this.rodada, ant = r.leituras.get(placa);
    if (ant && ant.letra === letra && ant.duvida === !!duvida) return false;
    r.leituras.set(placa, { letra, duvida: !!duvida, t: Date.now() });
    return true;
  }

  lidas() { return this.rodada ? [...this.rodada.leituras.keys()] : []; }

  // Calcula os pontos da questão atual e passa para "resultado".
  encerrarLeitura() {
    const r = this.rodada;
    r.totaisAntes = new Map(this.totais);
    const linhas = [];
    const porLetra = { A: { certeza: 0, duvida: 0 }, B: { certeza: 0, duvida: 0 }, C: { certeza: 0, duvida: 0 }, D: { certeza: 0, duvida: 0 } };
    let respostas = 0, acertos = 0, pontosTurma = 0;
    for (const placa of this.placas) {
      const resp = r.leituras.get(placa) || null;
      let { delta, correta } = pontosDaResposta(r.P, resp, r.gabarito);
      const antes = this.totais.get(placa);
      let { total, piscar } = aplicarAoTotal(antes, delta);
      // "O dobro ou nada" (decidido 18/12): acertou dobra os pontos acumulados na partida; errou zera o total.
      // Escolha provisória: os pontos da questão entram como sempre (a placa de certeza dobra os da questão) e depois
      // o total acumulado dobra; vale com certeza e com dúvida; quem não respondeu fica como está.
      if (r.dobro && resp) { total = correta ? total * 2 : 0; delta = total - antes; piscar = false; }
      this.totais.set(placa, total);
      if (resp) { respostas++; porLetra[resp.letra][resp.duvida ? 'duvida' : 'certeza']++; if (correta) acertos++; }
      pontosTurma += total - antes;
      linhas.push({ placa, letra: resp ? resp.letra : null, duvida: resp ? resp.duvida : null, correta, delta, antes, depois: total, piscar });
    }
    r.resultado = { linhas, respostas, acertos, taxa: respostas ? acertos / respostas : null, porLetra, pontosTurma };
    r.fimEm = Date.now();
    this.fase = 'resultado';
    return r.resultado;
  }

  // Volta para o escaneamento (ex.: faltou ler alguém). Desfaz os pontos desta questão.
  reabrirLeitura() {
    const r = this.rodada;
    if (this.fase !== 'resultado' || !r.totaisAntes) return false;
    this.totais = new Map(r.totaisAntes);
    r.resultado = null; r.totaisAntes = null;
    this.fase = 'escaneamento';
    return true;
  }

  ranking() {
    return [...this.totais.entries()].map(([placa, total]) => ({ placa, total }))
      .sort((a, b) => b.total - a.total || a.placa - b.placa);
  }

  totalTurma() { let s = 0; for (const v of this.totais.values()) s += v; return s; }

  // Dados sem nomes, para o anexo do relatório (somam nos níveis das próximas partidas).
  // V2: também guarda, por número de placa, o que cada um respondeu em cada questão
  // ("C" certa com certeza, "c" certa com dúvida, "E" errada com certeza, "e" errada com dúvida, "-" sem resposta)
  // e o total final. Com isso o resumo da turma calcula ranking geral, sequências e medalhas.
  // Continua sem nomes: só números de placa.
  // V3: também guarda colégio, curso e série da turma (P6), a duração da partida e de cada questão,
  // e quantos escolheram cada alternativa pela letra ORIGINAL do banco (P4: histórico por alternativa).
  resumoParaHistorico(turma = '', info = {}) {
    const questoes = {}, respostasPorPlaca = {}, totais = {};
    for (const placa of this.placas) { respostasPorPlaca[placa] = ''; totais[placa] = this.totais.get(placa); }
    for (const r of this.rodadas) {
      if (!r.resultado) continue;
      const alternativas = {};
      r.ordem.forEach((orig, i) => { const c = r.resultado.porLetra[LETRAS[i]]; alternativas[orig] = c.certeza + c.duvida; });
      questoes[r.q.id] = { respostas: r.resultado.respostas, acertos: r.resultado.acertos, capacidade: r.q.capacidade || null,
        alternativas, duracao_s: r.inicioEm && r.fimEm ? Math.round((r.fimEm - r.inicioEm) / 1000) : null };
      for (const l of r.resultado.linhas) {
        respostasPorPlaca[l.placa] += l.letra == null ? '-' : l.correta ? (l.duvida ? 'c' : 'C') : (l.duvida ? 'e' : 'E');
      }
    }
    const fim = this.fimEm || new Date().toISOString();
    return { id: this.id, data: this.inicio, fim, duracao_s: Math.round((Date.parse(fim) - Date.parse(this.inicio)) / 1000),
      banco: this.banco.titulo, turma: turma || null, colegio: info.colegio || null, curso: info.curso || null, serie: info.serie || null,
      questoes, placas: respostasPorPlaca, totais };
  }
}
