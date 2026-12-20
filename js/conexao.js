// Conexão PC–celular (aprovada 15/12): WebRTC direto entre os aparelhos, com a biblioteca Trystero.
// A "sala" e a "chave" vão no QR code mostrado no PC. Sem servidor contratado.
// Modo "local" (BroadcastChannel): PC e "celular" em duas abas do mesmo navegador, para testar sem rede.
//
// Mensagens:
//   PC -> celular  "estado":  { fase, questao, total, placas: [números], lidas: [números] }
//   PC -> celular  "estado":  também leva { botao, prorrogar, mais2, prazo } para o celular mostrar os mesmos botões e a barra
//   PC -> celular  "estado":  SÓ no escaneamento (V2-9, aprovado 17/12), leva { gabarito, nomes: { placa: nome } }
//                             para o celular do professor escrever o nome e pintar a cor do resultado sobre cada placa.
//                             O celular não guarda nada: os nomes somem quando o escaneamento acaba.
//   celular -> PC  "leit":    [ { placa, letra, duvida } ]
//   celular -> PC  "cmd":     { acao: 'principal' | 'prorrogacao' | 'mais2', fase, questao }
//     Botões sincronizados (V1): apertar no celular vale como apertar no PC.
//     "fase" e "questao" dizem em que estado o botão foi apertado; o PC ignora o comando
//     se o estado já mudou (evita pular duas etapas quando PC e celular apertam juntos).
// A conexão é cifrada (WebRTC) e protegida pela chave do QR code, que só o professor lê.

const APP_ID = 'gibiteca-anexa/quiz-saep/v1';

export function novoCodigo(n = 10) {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  const b = new Uint8Array(n); crypto.getRandomValues(b);
  return [...b].map(x => abc[x % abc.length]).join('');
}

// TURN precisa de endereço, usuário e senha; um item incompleto faria o navegador recusar a conexão inteira.
export function servidoresValidos(lista) {
  return (Array.isArray(lista) ? lista : []).filter(s => {
    const urls = [].concat(s && s.urls || []).filter(Boolean);
    if (!urls.length) return false;
    const precisaSenha = urls.some(u => /^turns?:/i.test(u));
    return !precisaSenha || (s.username && s.credential);
  });
}

// Teste do TURN (20/12): "reserva" usa só o 2º servidor da lista; "principal" só o 1º.
// Nos dois casos a conexão é forçada a passar pelo TURN (iceTransportPolicy 'relay'),
// mesmo quando PC e celular se enxergam direto no mesmo Wi-Fi; assim o teste prova que aquele TURN funciona.
export function turnDoTeste(lista, modo) {
  const l = Array.isArray(lista) ? lista : [];
  if (modo === 'reserva') return l.slice(1, 2);
  if (modo === 'principal') return l.slice(0, 1);
  return l;
}

export async function abrirConexao({ sala, chave, local = false, turn = [], testeTurn = '', aoReceberEstado, aoReceberLeituras, aoReceberComando, aoMudarPares }) {
  if (local) return abrirLocal({ sala, aoReceberEstado, aoReceberLeituras, aoReceberComando, aoMudarPares });
  const { joinRoom } = await import('../vendor/trystero.mjs');
  // TURN: retransmite a conexão quando os aparelhos não se enxergam direto
  // (ex.: mesmo Wi-Fi com isolamento entre aparelhos). Lista vem de config/padrao.json.
  // V4-11 (19/12): pode haver mais de um TURN (reserva). O navegador tenta todos ao mesmo tempo e usa o que responder;
  // se um parar (cota acabou, fora do ar), o outro segura. Servidor sem usuário/senha ainda é ignorado (não quebra a conexão).
  const cfg = { appId: APP_ID, password: chave };
  const validos = servidoresValidos(turnDoTeste(turn, testeTurn));
  if (validos.length) cfg.turnConfig = validos;
  if (testeTurn && validos.length) cfg.rtcConfig = { iceTransportPolicy: 'relay' };
  const room = joinRoom(cfg, sala);
  if (room.onError) room.onError(e => console.warn('[conexão]', e.code, e.message));
  const estado = room.makeAction('estado');
  const leit = room.makeAction('leit');
  const cmd = room.makeAction('cmd');
  const pares = new Set();
  let ultimoEstado = null;
  if (aoReceberEstado) estado.onMessage(d => aoReceberEstado(d));
  if (aoReceberLeituras) leit.onMessage(d => aoReceberLeituras(d));
  if (aoReceberComando) cmd.onMessage(d => aoReceberComando(d));
  room.onPeerJoin(({ peerId }) => {
    pares.add(peerId); aoMudarPares && aoMudarPares(pares.size);
    if (ultimoEstado) estado.send(ultimoEstado, { target: peerId }).catch(() => {});
  });
  room.onPeerLeave(({ peerId }) => { pares.delete(peerId); aoMudarPares && aoMudarPares(pares.size); });
  return {
    enviarEstado(d) { ultimoEstado = d; if (pares.size) estado.send(d).catch(() => {}); },
    enviarLeituras(l) { if (pares.size) leit.send(l).catch(() => {}); return pares.size > 0; },
    enviarComando(c) { if (pares.size) cmd.send(c).catch(() => {}); return pares.size > 0; },
    get pares() { return pares.size; },
    // Por onde a conexão está passando: 'direta' ou o endereço do TURN (para o teste do TURN).
    async rota() {
      try {
        const lista = Object.values(room.getPeers ? room.getPeers() : {});
        for (const p of lista) {
          const c = p && p.connection; if (!c || !c.getStats) continue;
          const st = await c.getStats(); let par = null;
          st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) par = st.get(r.selectedCandidatePairId); });
          if (!par) st.forEach(r => { if (!par && r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') par = r; });
          if (!par) continue;
          const loc = st.get(par.localCandidateId), rem = st.get(par.remoteCandidateId);
          const relay = (loc && loc.candidateType === 'relay') || (rem && rem.candidateType === 'relay');
          if (!relay) return { tipo: 'direta' };
          const url = (loc && loc.candidateType === 'relay' && loc.url) || '';
          const host = (url.match(/^turns?:([^:?]+)/i) || [])[1] || (loc && loc.address) || '';
          return { tipo: 'turn', host };
        }
      } catch (e) { console.warn('[rota]', e); }
      return null;
    },
    sair() { return room.leave(); },
  };
}

function abrirLocal({ sala, aoReceberEstado, aoReceberLeituras, aoReceberComando, aoMudarPares }) {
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
    else if (m.tipo === 'cmd' && aoReceberComando) aoReceberComando(m.dados);
  };
  enviar('ola');
  addEventListener('pagehide', () => enviar('tchau'));
  return {
    enviarEstado(d) { ultimoEstado = d; enviar('estado', d); },
    enviarLeituras(l) { enviar('leit', l); return pares.size > 0; },
    enviarComando(c) { enviar('cmd', c); return pares.size > 0; },
    get pares() { return pares.size; },
    sair() { enviar('tchau'); canal.close(); },
  };
}
