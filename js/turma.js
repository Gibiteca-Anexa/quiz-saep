// Lista de estudantes e entrega das placas.
// Os nomes ficam SÓ no navegador deste computador (localStorage) e nunca vão para o celular.

const CHAVE = 'quizSaep.turmas.v1';

// P2 (decidido 18/12): o app corta o nome sozinho. Com mais de duas palavras, fica a primeira e a última
// ("Mateus de Araújo Silva" -> "Mateus Silva").
export function nomeCurto(nome) {
  const p = String(nome || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  return p.length > 2 ? p[0] + ' ' + p[p.length - 1] : p.join(' ');
}

// Transforma o texto colado (um nome por linha) em lista em ordem alfabética, já com o nome cortado.
export function prepararNomes(texto) {
  const vistos = new Set();
  const nomes = [];
  for (const linha of String(texto || '').split(/\r?\n/)) {
    const n = nomeCurto(linha.replace(/^\s*\d+\s*[-.)–]?\s+/, ''));
    if (!n) continue;
    const k = n.toLocaleLowerCase('pt-BR');
    if (vistos.has(k)) continue;
    vistos.add(k); nomes.push(n);
  }
  return nomes.sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
}

// Placa 1 -> primeiro nome em ordem alfabética, e assim por diante.
// Quem passa do tamanho do kit fica sem placa (placa = null).
export function numerar(nomes, tamanhoKit, recebeuPadrao = true) {
  return nomes.map((nome, i) => ({ nome, placa: i < tamanhoKit ? i + 1 : null, recebeu: i < tamanhoKit ? recebeuPadrao : false }));
}

export function carregarTurmas() {
  try { const d = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (d && Array.isArray(d.turmas)) return d; } catch (e) { /* lista corrompida: começa vazia */ }
  return { turmas: [], atual: null };
}

export function salvarTurmas(d) {
  try { localStorage.setItem(CHAVE, JSON.stringify(d)); return true; } catch (e) { return false; }
}

export function apagarTudo() { try { localStorage.removeItem(CHAVE); } catch (e) { /* nada a apagar */ } }

// Placas que entram na partida: com lista, só quem recebeu; sem lista, de 1 até N.
export function placasDaPartida(turma, semListaN) {
  if (turma && turma.alunos && turma.alunos.length) return turma.alunos.filter(a => a.placa && a.recebeu).map(a => a.placa);
  return Array.from({ length: semListaN }, (_, i) => i + 1);
}

export function nomesPorPlaca(turma) {
  const m = new Map();
  if (turma && turma.alunos) for (const a of turma.alunos) if (a.placa) m.set(a.placa, a.nome);
  return m;
}
