// Bonecos das placas (consultoria 2, 22/12). Direção decidida em 21/12: bonequinhos presentes no quiz inteiro,
// algo entre Toy Story e Pokémon (inspiração; desenho próprio).
// Enquanto a arte final não chega, cada placa usa um "boneco em branco": o vinil sem pintura, na cor da base.
// Quando a arte de um personagem ficar pronta, basta pôr os arquivos em tema/personagens/ e citar em
// config/personagens.json; nenhum código muda. O app move o boneco (css/bonecos.css); a arte só troca de pose.
// Quem também tem folhas de sprites (js/sprites.js) mexe o próprio corpo, e o app só soma o que é do palco.
import { sprite, baixarFolhas } from './sprites.js';

// Categorias de animação (as mesmas letras da ficha dos personagens):
//   A espera · B confirmacao · C ganho · D perda · E sequencia · F conquista · G evento · H ausencia · I retrato
export const CATEGORIAS = ['espera', 'confirmacao', 'ganho', 'perda', 'sequencia', 'conquista', 'evento', 'ausencia', 'retrato'];
// Pose usada em cada categoria (3 artes por personagem no nível 1). Sem a pose certa, cai na pose parada.
export const POSE_DE = { espera: 'parado', confirmacao: 'parado', ganho: 'feliz', perda: 'triste', sequencia: 'feliz', conquista: 'feliz', evento: 'feliz', ausencia: 'parado', retrato: 'parado' };
let personagens = {};

export async function carregarPersonagens() {
  try { personagens = (await (await fetch('config/personagens.json', { cache: 'no-cache' })).json()).personagens || {}; }
  catch (e) { personagens = {}; }
}
export function definirPersonagens(d) { personagens = d || {}; }
// Número mostrado para a turma (decidido em 21/12: o Carro é o 95). O código que a câmera lê continua sendo o da placa;
// só o texto muda. Sem "numero" em config/personagens.json, os dois são iguais.
export function numeroDe(placa) { return (personagens[placa] || {}).numero || +placa; }
// Placas cujo número mostrado ainda não é o que está impresso no kit: [{ numero, nome, impresso }], para avisar na entrega.
export function impressosDiferentes(placas) {
  return placas.filter(p => (personagens[p] || {}).impresso).map(p => ({ numero: numeroDe(p), nome: personagens[p].nome || '', impresso: personagens[p].impresso }));
}
// Bordão do personagem (opcional, em config/personagens.json): aparece no balão do momento de herói.
export function bordaoDe(placa) { return (personagens[placa] || {}).bordao || ''; }

// Efeitos do tema (nível 2 do plano de arte): um por situação, só para quem tem "efeitos" em config/personagens.json.
//   jeito: como o app move o boneco e o efeito
//     solta: sai do chão a cada pulo (poeira) · acende: vai junto com o boneco enquanto ele está no ar (chama)
//     sobe: o boneco engasga, tomba e o efeito sobe e some (fumaça) · para: vem andando e para · freia: vinha correndo e perde velocidade
//     acelera: arranca, com riscos de vento
//   aviso: imagem que sobe por trás do cartão do Placar (placa de trânsito).
export const SITUACOES = ['acertou_duvida', 'acertou_certeza', 'errou_duvida', 'errou_certeza', 'perdeu_sequencia', 'mais_tempo'];
export function efeitoDe(placa, situacao) { const p = personagens[placa] || {}; return (p.poses && (p.efeitos || {})[situacao]) || null; }
export function avisoDe(placa, situacao) {
  const { aviso } = efeitoDe(placa, situacao) || {};
  return aviso ? `<span class="aviso-tema" aria-hidden="true"><img src="${escAttr(aviso)}" alt=""></span>` : '';
}
// Baixa antes as imagens dos personagens da turma: sem isso, com a internet da escola, a chama chegaria depois do pulo.
const baixadas = new Map();
export function imagensDe(placa) {
  const { poses = {}, efeitos = {} } = personagens[placa] || {};
  return [...new Set([...Object.values(poses), ...Object.values(efeitos).flatMap(e => [e.arte, e.aviso])].filter(Boolean))];
}
export function baixarImagens(placas) {
  for (const url of placas.flatMap(imagensDe)) if (!baixadas.has(url)) { const img = new Image(); img.src = url; baixadas.set(url, img); }
  baixarSprites(placas);
}
// Folhas de sprites (js/sprites.js) de quem tem. A pequena vale para a turma toda; a grande ('g'), só para quem vai aparecer
// no herói ou no pódio. Pesam mais que as imagens paradas, por isso só o PC baixa: o celular e o sw.js não pedem.
export function baixarSprites(placas, tam, nomes) {
  return Promise.all(placas.filter(p => (personagens[p] || {}).sprites).map(p => baixarFolhas(p, personagens[p].sprites, tam, nomes)));
}

// Ação variada ao ganhar pontos (decidido em 20/12): quatro pulos, sorteados sem repetir o anterior da mesma placa.
export const PULOS = ['salto', 'mortal', 'pirueta', 'gingado'];
const ultimoPulo = new Map();
export function sortearPulo(placa, rnd = Math.random) {
  const opcoes = PULOS.filter(p => p !== ultimoPulo.get(placa)), pulo = opcoes[Math.floor(rnd() * opcoes.length)];
  ultimoPulo.set(placa, pulo); return pulo;
}

// Cor da base por dezena (aprovada em 22/12): 1–9, 10–19, 20–29, 30–39, 40–45.
export function familia(placa) { return Math.min(5, Math.floor((+placa || 0) / 10) + 1); }
// Enfeite da cabeça do boneco em branco, só para os vizinhos não ficarem iguais.
export function molde(placa) { return (+placa || 0) % 5; }
// Pose que existe para a categoria, com a queda para a pose parada. null = boneco em branco.
function poseDe(placa, categoria) {
  const poses = (personagens[placa] || {}).poses, pose = POSE_DE[categoria] || 'parado';
  return !poses ? null : poses[pose] ? pose : poses.parado ? 'parado' : null;
}
export function arteDe(placa, categoria = 'espera') {
  const pose = poseDe(placa, categoria);
  return pose && personagens[placa].poses[pose];
}

const ENFEITES = [
  '<path class="bn-traco" d="M25 13C23 8 20 7 18 4M39 13c2-5 5-6 7-9"/><circle class="bn-vinil" cx="17.5" cy="4" r="3"/><circle class="bn-vinil" cx="46.5" cy="4" r="3"/>',
  '<path class="bn-vinil" d="M15 19L13 4l13 7zM49 19l2-15-13 7z"/>',
  '<path class="bn-peca" d="M13 20C13 9 21 5 32 5s19 4 19 15zM47 20h11c0-4-5-6-9-6z"/>',
  '<path class="bn-peca" d="M30 12c-6-2-7-8-3-11 0 4 3 5 5 4 1-3 5-5 9-3-4 1-3 4-4 6-1 3-4 4-7 4z"/>',
  '<path class="bn-peca" d="M32 9c-4-6-12-6-12-1s8 5 12 1c4 4 12 4 12-1s-8-5-12 1z"/>',
];
const CORPO = m => `<g class="bn-corpo">
  <ellipse class="bn-pe" cx="25.5" cy="65" rx="6" ry="4"/><ellipse class="bn-pe" cx="38.5" cy="65" rx="6" ry="4"/>
  <path class="bn-vinil" d="M22 44c-6 1-10 5-9 8s6 1 9-2zM42 44c6 1 10 5 9 8s-6 1-9-2z"/>
  <path class="bn-vinil" d="M21 45c0-5 22-5 22 0l2.5 17c.5 4-27.5 4-27 0z"/>
  <g class="bn-cabeca">${m === 2 ? '' : ENFEITES[m]}<ellipse class="bn-vinil" cx="32" cy="28" rx="20.5" ry="17.5"/>${m === 2 ? ENFEITES[2] : ''}
    <ellipse class="bn-brilho" cx="23" cy="20" rx="6" ry="3.2" transform="rotate(-28 23 20)"/>
    <ellipse class="bn-olho" cx="25" cy="30" rx="2.4" ry="3.4"/><ellipse class="bn-olho" cx="39" cy="30" rx="2.4" ry="3.4"/>
    <path class="bn-boca bn-feliz" d="M28.5 35.5c1.5 2.6 5.5 2.6 7 0"/><path class="bn-boca bn-triste" d="M28.5 38c1.5-2.4 5.5-2.4 7 0"/>
  </g></g>`;

// Riscos de velocidade atrás de quem está em sequência: 1, 2 ou 3, conforme a velocidade.
const VENTO = n => `<g class="bn-vento">${['M-3 42h13', 'M0 30h10', 'M0 54h10'].slice(0, n).map(d => `<path d="${d}"/>`).join('')}</g>`;

const escAttr = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Boneco inteiro, de pé na base com o número da placa.
//   categoria: animação (ver CATEGORIAS); forca: 1 a 3 (duvida, certeza, momento de herói); i: posição, para não moverem todos juntos.
//   pulo: variação do ganho (PULOS); vel: 0 a 5, velocidade da sequência de certezas (a partir de 2 ele corre); freou: errou e perdeu velocidade.
//   situacao: uma de SITUACOES, para somar o efeito do tema de quem tem.
//   grande: herói e pódio (folha de sprites maior); atraso: ms até a ação do sprite começar. Sem ele, vale o tempo do Placar:
//   a tela termina de entrar e os cartões reagem um depois do outro.
// Quem tem sprites já baixados aparece animado (.bn-viva), com a chama, a fumaça e a poeira dele. Os outros usam a imagem parada (.bn-figura).
// A figura (.bn-figura) é separada da base: tudo o que está dentro dela se move junto, e a base com o número fica no lugar.
export function boneco(placa, { categoria = 'espera', forca = 1, i = 0, extra = '', pulo = 'salto', vel = 0, freou = false, situacao = '', grande = false, atraso = categoria === 'confirmacao' ? 0 : 300 + i * 90 } = {}) {
  const corre = vel >= 2; if (corre && categoria === 'espera') categoria = 'sequencia';
  const ef = efeitoDe(placa, situacao) || {}, poses = (personagens[placa] || {}).poses || {}, riscos = corre ? (vel >= 5 ? 3 : vel >= 3 ? 2 : 1) : ef.riscos || 0;
  const arte = poses[ef.pose] || arteDe(placa, categoria), desce = arte && personagens[placa].desce;
  const [ox, oy] = ef.origem || [.5, 1], efeito = ef.arte ? `<img class="bn-efeito" src="${escAttr(ef.arte)}" alt="" style="--ox:${+ox};--oy:${+oy}">` : '', fixo = efeito && `<span class="bn-fixo">${efeito}</span>`;
  const viva = arte && sprite(placa, { categoria, situacao, vel, i, grande, atraso });
  const figura = viva || arte && `${ef.jeito === 'solta' ? fixo : ''}<span class="bn-figura">${ef.jeito === 'acende' ? efeito : ''}<img class="bn-arte${poses[ef.antes] ? ' bn-depois' : ''}" src="${escAttr(arte)}" alt="">${poses[ef.antes] ? `<img class="bn-arte bn-antes" src="${escAttr(poses[ef.antes])}" alt="">` : ''}</span>${ef.jeito === 'sobe' ? fixo : ''}`;
  return `<span class="boneco${extra ? ' ' + extra : ''}" data-cat="${categoria}"${categoria === 'ganho' ? ` data-pulo="${pulo}"` : ''}${ef.jeito ? ` data-jeito="${escAttr(ef.jeito)}"` : ''}${corre ? ' data-corre' : ''}${freou ? ' data-freou' : ''} data-placa="${+placa}" style="--fam:var(--familia-${familia(placa)});--forca:${forca};--i:${i}${corre ? `;--vel:${vel}` : ''}${desce ? `;--desce:${+desce}%` : ''}" aria-hidden="true">` +
    `<svg viewBox="0 0 64 84"><path class="bn-lado" d="M6 67v8c0 11 52 11 52 0v-8z"/><ellipse class="bn-topo" cx="32" cy="67" rx="26" ry="8.5"/>${riscos ? VENTO(riscos) : ''}${arte ? '' : CORPO(molde(placa))}` +
    `<text class="bn-num" x="32" y="81" text-anchor="middle">${numeroDe(placa)}</text></svg>${figura || ''}</span>`;
}
// Base vazia, vista de cima: a placa ainda não foi lida. Mostra o número grande.
export function baseVazia(placa, i = 0) {
  return `<span class="boneco vazia" data-cat="ausencia" data-placa="${+placa}" style="--fam:var(--familia-${familia(placa)});--i:${i}" aria-hidden="true"><b>${numeroDe(placa)}</b></span>`;
}
// Retrato: só o rosto num disco, para listas e nomes.
export function retrato(placa, categoria = 'retrato') {
  const arte = arteDe(placa, categoria), m = molde(placa), rosto = arte && ((personagens[placa].rosto || {})[poseDe(placa, categoria)] || null);
  return `<span class="retrato" data-cat="${categoria}" style="--fam:var(--familia-${familia(placa)})" aria-hidden="true">` +
    (arte ? `<img class="bn-arte" src="${escAttr(arte)}" alt=""${rosto ? ` data-rosto="${rosto.map(Number).join()}"` : ''}>` : `<svg viewBox="6 0 52 50">${CORPO(m)}</svg>`) + '</span>';
}
// Recorte do retrato quando há arte final. Se o personagem diz onde está o rosto ("rosto" em config/personagens.json:
// centro x, centro y e lado, em fração da imagem), vale isso. Senão o app mede: boneco alto mostra o topo, onde está a
// cabeça; boneco largo (dois patos lado a lado) aparece inteiro. A caixa é a parte desenhada da imagem, em fração (0 a 1).
export function recorteDoRosto({ x, y, w, h }) {
  const largo = w > h * 1.1, lado = largo ? w * 1.1 : w;
  return { cx: x + w / 2, cy: largo ? y + h / 2 : y + lado / 2, zoom: 1 / lado };
}
function caixaDaArte(img) {
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }), k = n / Math.max(img.naturalWidth, img.naturalHeight);
  const lw = img.naturalWidth * k, lh = img.naturalHeight * k; g.drawImage(img, (n - lw) / 2, n - lh, lw, lh);
  const d = g.getImageData(0, 0, n, n).data; let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let i = 0; i < n * n; i++) if (d[i * 4 + 3] > 40) { const x = i % n, y = Math.floor(i / n); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: x0 / n, y: y0 / n, w: (x1 - x0 + 1) / n, h: (y1 - y0 + 1) / n };
}
const recortes = new Map(); // arquivo -> recorte, para medir cada imagem uma vez só
export function ajustarRetratos(raiz = document) {
  raiz.addEventListener('load', e => {
    const img = e.target; if (!img.matches || !img.matches('.retrato .bn-arte')) return;
    const [x, y, lado] = (img.dataset.rosto || '').split(',').map(Number);
    if (!recortes.has(img.src)) recortes.set(img.src, lado ? { cx: x, cy: y, zoom: 1 / lado } : recorteDoRosto(caixaDaArte(img)));
    const { cx, cy, zoom } = recortes.get(img.src), pct = v => `${(v * 100).toFixed(1)}%`;
    Object.assign(img.style, { width: pct(zoom), height: pct(zoom), left: pct(.5 - cx * zoom), top: pct(.5 - cy * zoom), opacity: 1 });
  }, true);
}
// Plateia da turma: uma base por placa; quem está em "presentes" aparece de pé.
export function plateia(placas, { presentes = null, categoria = 'espera', ritmo = null, situacao = '' } = {}) {
  const linhas = placas.length > 22 ? 2 : 1;
  return `<div class="plateia${linhas === 1 ? ' uma-fila' : ''}" style="--por-linha:${Math.max(8, Math.ceil(placas.length / linhas))}" aria-hidden="true">` +
    placas.map((p, i) => presentes && !presentes.has(p) ? baseVazia(p, i) : boneco(p, { categoria, i, vel: ritmo && ritmo.has(p) ? ritmo.get(p).vel : 0, situacao })).join('') + '</div>';
}
