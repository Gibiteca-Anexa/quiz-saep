// Conexão PC–celular (aprovada 15/12): WebRTC direto entre os aparelhos, com a biblioteca Trystero.
// A "sala" e a "chave" vão no QR code mostrado no PC. Sem servidor contratado.
// Modo "local" (BroadcastChannel): PC e "celular" em duas abas do mesmo navegador, para testar sem rede.
//
// Mensagens:
//   PC -> celular  "estado":  { fase, questao, total, placas: [números], lidas: [números], fimEm }
//   celular -> PC  "leit":    [ { placa, letra, duvida } ]
// Nenhum nome de estudante passa por aqui.

const APP_ID = 'gibiteca-anexa/quiz-saep/v1';

export function novoCodigo(n = 10) {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  const b = new Uint8Array(n); crypto.getRandomValues(b);
  return [...b].map(x => abc[x % abc.length]).join('');
}

export async function abrirConexao({ sala, chave, local = false, aoReceberEstado, aoReceberLeituras, aoMudarPares }) {
  if (local) return abrirLocal({ sala, aoReceberEstado, aoReceberLeituras, aoMudarPares });
  const { joinRoom } = await import('../vendor/trystero.mjs');
  const room = joinRoom({ appId: APP_ID, password: chave }, sala);
  const estado = room.makeAction('estado');
  const leit = room.makeAction('leit');
  const pares = new Set();
  let ultimoEstado = null;
  if (aoReceberEstado) estado.onMessage(d => aoReceberEstado(d));
  if (aoReceberLeituras) leit.onMessage(d => aoReceberLeituras(d));
  room.onPeerJoin(({ peerId }) => {
    pares.add(peerId); aoMudarPares && aoMudarPares(pares.size);
    if (ultimoEstado) estado.send(ultimoEstado, { target: peerId }).catch(() => {});
  });
  room.onPeerLeave(({ peerId }) => { pares.delete(peerId); aoMudarPares && aoMudarPares(pares.size); });
  return {
    enviarEstado(d) { ultimoEstado = d; if (pares.size) estado.send(d).catch(() => {}); },
    enviarLeituras(l) { if (pares.size) leit.send(l).catch(() => {}); return pares.size > 0; },
    get pares() { return pares.size; },
    sair() { return room.leave(); },
  };
}

function abrirLocal({ sala, aoReceberEstado, aoReceberLeituras, aoMudarPares }) {
  const canal = new BroadcastChannel('quiz-saep-' + sala);
  const eu = novoCodigo(6);
  const pares = new Map(); // id -> último sinal
  let ultimoEstado = null;
  const enviar = (tipo, dados, para) => canal.postMessage({ tipo, dados, de: eu, para });
  const atualizar = () => aoMudarPares && aoMudarPares(pares.size);
  canal.onmessage = ({ data: m }) => {
    if (!m || m.de === eu || (m.para && m.para !== eu)) return;
    const novo = !pares.has(m.de); pares.set(m.de, Date.now()); if (novo) atualizar();
    if (m.tipo === 'ola') { if (novo) enviar('ola', null, m.de); if (ultimoEstado) enviar('estado', ultimoEstado, m.de); }
    else if (m.tipo === 'tchau') { pares.delete(m.de); atualizar(); }
    else if (m.tipo === 'estado' && aoReceberEstado) aoReceberEstado(m.dados);
    else if (m.tipo === 'leit' && aoReceberLeituras) aoReceberLeituras(m.dados);
  };
  enviar('ola');
  addEventListener('pagehide', () => enviar('tchau'));
  return {
    enviarEstado(d) { ultimoEstado = d; enviar('estado', d); },
    enviarLeituras(l) { enviar('leit', l); return pares.size > 0; },
    get pares() { return pares.size; },
    sair() { enviar('tchau'); canal.close(); },
  };
}
