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
import { sortearRodadas, sortearDuplas, bonusDe, LIMITE_MARE } from './rodadas.js';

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
  // rodadas (V4-7): tipos ligados na configuração ('dobro', 'consenso', 'meta', 'mare', 'tudo', 'duplas'); o app sorteia as questões.
  // metaTurma: meta da rodada "Meta da turma" (fração, ex.: 0.8).
  constructor({ banco, questoes, placas, historico = new Map(), rnd = Math.random, embaralharAlt = true, dobroOuNada = [], rodadas = [], metaTurma = 0.8 }) {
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
        leituras: new Map(), resultado: null, totaisAntes: null, especial: dobroOuNada.includes(i) ? 'dobro' : null, inicioEm: null, fimEm: null };
    });
    const sorteio = sortearRodadas(rodadas, this.rodadas, rnd);
    this.rodadasFora = sorteio.fora;
    for (const [i, tipo] of sorteio.porIndice) if (!this.rodadas[i].especial) this.rodadas[i].especial = tipo;
    this.metaTurma = metaTurma;
    for (const r of this.rodadas) {
      r.dobro = r.especial === 'dobro';
      if (r.especial === 'duplas') r.duplas = sortearDuplas(this.placas, rnd);
    }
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
  prorrogar() { if (this.fase === 'questao') { this.rodada.prorrogou = true; return this.irPara('prorrogacao'); } return this.fase; }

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
    const r = this.rodada, P = r.P, tipo = r.especial;
    r.totaisAntes = new Map(this.totais);
    const linhas = [];
    const porLetra = { A: { certeza: 0, duvida: 0 }, B: { certeza: 0, duvida: 0 }, C: { certeza: 0, duvida: 0 }, D: { certeza: 0, duvida: 0 } };
    // 1ª passada: o que cada um respondeu e os pontos normais.
    let respostas = 0, acertos = 0;
    const base = this.placas.map(placa => {
      const resp = r.leituras.get(placa) || null;
      let { delta, correta } = pontosDaResposta(P, resp, r.gabarito);
      // Tudo ou nada: certeza e acerto valem o triplo, certeza e erro tiram o triplo; dúvida joga normal.
      if (tipo === 'tudo' && resp && !resp.duvida) delta = correta ? 3 * P : -3 * P;
      if (resp) { respostas++; porLetra[resp.letra][resp.duvida ? 'duvida' : 'certeza']++; if (correta) acertos++; }
      return { placa, resp, correta, delta, bonus: 0 };
    });
    const taxa = respostas ? acertos / respostas : null;
    // 2ª passada: rodadas que dependem da turma inteira.
    const especial = tipo ? { tipo, aconteceu: false, bonus: tipo === 'mare' ? 0 : bonusDe(P) } : null;
    if (tipo === 'consenso') {
      // Todos que responderam mostraram a mesma letra, e ela é a certa (quem não foi lido não conta). ESCOLHA DE CLAUDE: mínimo 2 respostas.
      especial.aconteceu = respostas >= 2 && acertos === respostas;
      if (especial.aconteceu) for (const b of base) if (b.resp) b.bonus = especial.bonus;
    } else if (tipo === 'meta') {
      especial.meta = this.metaTurma;
      especial.aconteceu = taxa != null && taxa >= this.metaTurma;
      if (especial.aconteceu) for (const b of base) if (b.resp) b.bonus = especial.bonus; // até quem errou
    } else if (tipo === 'mare') {
      especial.aconteceu = taxa != null && acertos > 0 && taxa < LIMITE_MARE;
      if (especial.aconteceu) for (const b of base) if (b.correta) { b.bonus = b.delta; } // ganha o dobro
    } else if (tipo === 'duplas') {
      const certo = new Map(base.map(b => [b.placa, b.correta === true]));
      especial.duplas = r.duplas.map(g => ({ placas: g, premiada: g.length > 1 && g.every(x => certo.get(x)) }));
      especial.aconteceu = especial.duplas.some(d => d.premiada);
      const premiados = new Set(especial.duplas.filter(d => d.premiada).flatMap(d => d.placas));
      for (const b of base) if (premiados.has(b.placa)) b.bonus = especial.bonus;
    } else if (tipo === 'tudo' || tipo === 'dobro') {
      especial.aconteceu = respostas > 0;
    }
    let pontosTurma = 0;
    for (const b of base) {
      const antes = this.totais.get(b.placa);
      let delta = b.delta + b.bonus;
      let { total, piscar } = aplicarAoTotal(antes, delta);
      // "O dobro ou nada" (decidido 18/12): acertou dobra os pontos acumulados na partida; errou zera o total.
      // Confirmado 18/12: os pontos da questão entram como sempre e depois o total acumulado dobra;
      // vale com certeza e com dúvida; quem não respondeu fica como está.
      if (tipo === 'dobro' && b.resp) { total = b.correta ? total * 2 : 0; delta = total - antes; piscar = false; }
      this.totais.set(b.placa, total);
      pontosTurma += total - antes;
      linhas.push({ placa: b.placa, letra: b.resp ? b.resp.letra : null, duvida: b.resp ? b.resp.duvida : null, correta: b.correta,
        delta, bonus: b.bonus, antes, depois: total, piscar });
    }
    r.resultado = { linhas, respostas, acertos, taxa, porLetra, pontosTurma, especial };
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

  // Voltar (22/12): desfaz o último avanço dentro da questão atual. As leituras já feitas ficam guardadas;
  // do Resultado volta ao escaneamento e desfaz os pontos (reabrirLeitura). Não volta para a questão anterior.
  faseAnterior() {
    const r = this.rodada; if (!r || this.terminou) return null;
    return { questao: 'apresentacao', prorrogacao: 'questao', escaneamento: r.prorrogou ? 'prorrogacao' : 'questao', resultado: 'escaneamento' }[this.fase] || null;
  }
  voltar() {
    const antes = this.faseAnterior(); if (!antes) return false;
    if (this.fase === 'resultado') return this.reabrirLeitura();
    if (this.fase === 'prorrogacao') this.rodada.prorrogou = false;
    this.fase = antes;
    return true;
  }

  // Desempate (20/12: o usuário não quer dois nomes no mesmo degrau do pódio): mais pontos; depois mais acertos;
  // depois mais acertos com certeza; por fim o número da placa (menor primeiro). Cada um fica numa posição só.
  ranking() {
    const acertos = new Map(), certezas = new Map();
    for (const r of this.rodadas) for (const l of (r.resultado ? r.resultado.linhas : [])) {
      if (!l.correta) continue;
      acertos.set(l.placa, (acertos.get(l.placa) || 0) + 1);
      if (!l.duvida) certezas.set(l.placa, (certezas.get(l.placa) || 0) + 1);
    }
    return [...this.totais.entries()].map(([placa, total]) => ({ placa, total, acertos: acertos.get(placa) || 0, certezas: certezas.get(placa) || 0 }))
      .sort((a, b) => b.total - a.total || b.acertos - a.acertos || b.certezas - a.certezas || a.placa - b.placa);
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
      if (r.especial) questoes[r.q.id].rodada = r.especial;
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
