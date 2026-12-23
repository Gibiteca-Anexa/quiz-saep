// Sprites dos bonecos (plano de arte de 22/12): o modelo 3D é animado no Blender e cada animação vira uma folha,
// uma imagem só com todos os quadros em grade. O sprite traz o que o CORPO faz. O caminho pelo palco (pulo, chegada)
// vem à parte, em "dx" e "dy", e o app aplica por cima: ele corre liso mesmo com 12 quadros por segundo. A poeira também vem
// à parte, porque é do chão: dentro do quadro ela subiria junto com o boneco.
//
// Cada personagem tem um arquivo com as suas folhas (campo "sprites" de config/personagens.json). Por animação:
//   fps, n: quadros por segundo e quantos quadros · laco: true se a animação se repete
//   dx, dy: caminho, em fração da figura (dy para cima), com pontos igualmente espaçados do começo ao fim
//   poeira: nuvens que saem do chão, cada uma [começo e duração em s, tamanho, x, y]; tamanho negativo: sai para a direita
//   p, g: a folha pequena (figura de 128 px: Placar e plateia) e a grande (384 px: herói e pódio), com
//     arq: imagem, na mesma pasta · cols: colunas da grade · x, y, w, h: onde o quadro fica na figura, em fração dela
export const ANIMACOES = ['espera', 'lida', 'sequencia', 'acertou_duvida', 'acertou_certeza', 'errou_duvida', 'errou_certeza', 'perdeu_sequencia', 'heroi'];

// Quais animações tocar, em ordem; a última se repete ou fica parada no último quadro.
//   vel: 0 a 5, a velocidade da sequência de certezas (a partir de 2 ele corre, cada vez mais rápido).
export function filaDe({ categoria = 'espera', situacao = '', vel = 0 } = {}) {
  const corre = v => ({ nome: 'sequencia', ritmo: +(.47 / (.68 - .07 * v)).toFixed(2) }), depois = vel >= 2 ? corre(vel) : { nome: 'espera', ritmo: 1 };
  if (situacao === 'mais_tempo') return [corre(5)];
  const acao = { conquista: 'heroi', confirmacao: 'lida' }[categoria] || (ANIMACOES.includes(situacao) && situacao !== 'espera' ? situacao : '');
  if (!acao) return ['ganho', 'perda'].includes(categoria) ? [] : [depois];
  // Quem errou com certeza fica com a cara triste até a próxima tela, como na imagem parada.
  return [{ nome: acao, ritmo: 1 }, ...(acao === 'errou_certeza' ? [] : [depois])];
}
const duracao = (f, ritmo) => f.n / f.fps * 1000 / ritmo;
export const duracaoDaAcao = (folhas, fila) => fila.filter(x => !folhas[x.nome].laco).reduce((s, x) => s + duracao(folhas[x.nome], x.ritmo), 0);
// Item da fila e quadro no instante t (ms). Antes de começar vale o primeiro quadro; laço com t negativo já entra andando.
export function quadroEm(folhas, fila, t) {
  let k = 0;
  while (k < fila.length - 1 && t >= duracao(folhas[fila[k].nome], fila[k].ritmo)) { t -= duracao(folhas[fila[k].nome], fila[k].ritmo); k++; }
  const f = folhas[fila[k].nome], q = Math.floor(t * f.fps * fila[k].ritmo / 1000 + 1e-6);
  return { k, q: f.laco ? ((q % f.n) + f.n) % f.n : Math.max(0, Math.min(f.n - 1, q)) };
}

// O caminho, só no trecho em que o boneco sai do lugar (de e ate: fração da animação). Fora dele não há transform nenhum:
// com transform, o navegador põe o boneco entre dois pixels e ele fica borrado, mesmo parado.
export function trechoDoCaminho({ dx, dy, laco }) {
  const n = laco ? 0 : (dx || dy || []).length, longe = j => !!((dx && dx[j]) || (dy && dy[j])); let a = 0, b = n - 1;
  while (a < n && !longe(a)) a++; if (a >= n) return null; while (!longe(b)) b--;
  const fill = longe(0) ? (longe(n - 1) ? 'both' : 'backwards') : longe(n - 1) ? 'forwards' : 'none'; a = Math.max(0, a - 1); b = Math.min(n - 1, b + 1);
  const pct = v => v ? +(v * 100).toFixed(2) + '%' : '0%';
  return { de: a / (n - 1), ate: b / (n - 1), fill, pontos: Array.from({ length: b - a + 1 }, (_, j) => ({ transform: `translate(${pct(dx && dx[a + j])}, ${pct(dy && -dy[a + j])})` })) };
}

// Uma nuvem de poeira: cresce depressa, anda um pouco para longe do boneco e some. fim: fração da volta em que ela acaba.
const POEIRA = 'tema/personagens/poeira.svg';
const nuvem = (lado, fim = 1) => [[0, .35, 1], [.35, 1, 1], [.55, 1.04, 1], [1, 1.12, 0]].map(([k, s, opacity]) =>
  ({ offset: k * fim, opacity, transform: `translate(${(-16 * k * lado).toFixed(1)}%, ${(-6 * k).toFixed(1)}%) scale(${s * lado}, ${s})`, easing: k ? 'linear' : 'ease-out' }));

// ---------- folhas baixadas ----------
const personagens = new Map(); // placa -> { pasta, folhas }
const imagens = new Map();     // endereço -> Image
const semMovimento = () => !globalThis.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches;
const endereco = (placa, nome, tam) => { const p = personagens.get(placa), f = p && p.folhas[nome]; return f && f[tam] ? p.pasta + f[tam].arq : ''; };
export function definirFolhas(placa, folhas, pasta = '') { personagens.set(+placa, { pasta, folhas }); }
// Baixa as folhas de um personagem. nomes: só estas animações. Uma falha não atrapalha: o boneco usa a imagem parada.
export async function baixarFolhas(placa, url, tam = 'p', nomes = ANIMACOES) {
  if (semMovimento()) return;
  placa = +placa; if (!imagens.has(POEIRA)) { const img = new Image(); img.src = POEIRA; imagens.set(POEIRA, img); }
  try {
    if (!personagens.has(placa)) definirFolhas(placa, await (await fetch(url)).json(), url.replace(/[^/]*$/, ''));
    await Promise.all(nomes.map(nome => {
      const u = endereco(placa, nome, tam); if (!u) return null;
      // Só a grande é aberta (decode) antes da hora. As pequenas da turma toda, abertas, ocupariam uns 500 MB de memória.
      if (!imagens.has(u)) { const img = new Image(); img.src = u; img.pronta = tam === 'g' ? img.decode() : new Promise((ok, falhou) => { img.onload = ok; img.onerror = falhou; }); img.pronta.catch(() => imagens.delete(u)); imagens.set(u, img); }
      return imagens.get(u).pronta;
    }));
  } catch (e) { /* sem internet ou arquivo com defeito */ }
}
const chegou = u => { const img = imagens.get(u); return !!(img && img.complete && img.naturalWidth); };

// O boneco animado, ou '' quando falta alguma folha da fila: aí vale a imagem parada, com o movimento do app.
//   grande: folha de 384 px (herói e pódio) · atraso: ms até a ação começar · i: posição, para os que só esperam não andarem juntos
//   --fim: quando a ação acaba, para o app somar o movimento que vem depois (o pulinho da conquista)
export function sprite(placa, { grande = false, atraso = 0, i = 0, ...o } = {}) {
  const fila = filaDe(o), tam = grande ? 'g' : 'p', p = personagens.get(+placa);
  if (!p || !fila.length || semMovimento() || !fila.every(x => chegou(endereco(+placa, x.nome, tam)))) return '';
  const inicio = p.folhas[fila[0].nome].laco ? i * -370 : atraso;
  return `<span class="bn-viva" style="--fim:${Math.round(inicio + duracaoDaAcao(p.folhas, fila))}ms"><bn-sprite data-placa="${+placa}" data-tam="${tam}" data-inicio="${inicio}" data-fila="${fila.map(x => x.nome + ':' + x.ritmo).join(' ')}"></bn-sprite></span>`;
}

// ---------- quem desenha ----------
// <bn-sprite> começa sozinho quando entra na tela e para quando sai. Canvas, e não a folha andando atrás de uma janela:
// cada quadro cai sempre nos mesmos pixels e não puxa cor do quadro vizinho.
// Num projetor de 1366 px o boneco do Placar tem metade do tamanho da folha, e o drawImage reduz borrando: o contorno some.
// Aí a folha inteira é reduzida, uma vez por tamanho, com cada quadro em pixels inteiros. É uma folha de cada vez, para a tela
// não travar quando a turma toda aparece; enquanto a dele não fica pronta, o boneco sai pelo drawImage.
const reduzidas = new Map(); let vez = Promise.resolve(); // endereço e tamanho -> promessa da folha reduzida
function reduzir(img, cols, linhas, w, h) {
  const chave = `${img.src} ${w}x${h}`, { naturalWidth: W, naturalHeight: H } = img;
  if (!reduzidas.has(chave)) {
    const menor = vez.then(() => new Promise(r => setTimeout(r)))
      .then(() => W / (cols * w) > 3 ? createImageBitmap(img, { resizeWidth: W / 2, resizeHeight: H / 2, resizeQuality: 'medium' }) : img) // bem menor: primeiro pela metade, para não serrilhar
      .then(i => createImageBitmap(i, { resizeWidth: cols * w, resizeHeight: linhas * h, resizeQuality: 'high' }));
    vez = menor.catch(() => {}); reduzidas.set(chave, menor);
    if (reduzidas.size > 200) reduzidas.delete(reduzidas.keys().next().value);
  }
  return reduzidas.get(chave);
}
const ativos = new Set(); let pedido = 0;
function passo() { pedido = ativos.size ? requestAnimationFrame(passo) : 0; for (const el of ativos) el.desenhar(); }
const medidor = globalThis.ResizeObserver && new ResizeObserver(es => { for (const e of es) e.target.medir(e.contentRect.width); });
class BonecoSprite extends (globalThis.HTMLElement || class {}) {
  connectedCallback() { if (!this.tela) this.montar(); if (this.tela) medidor.observe(this); }
  disconnectedCallback() { ativos.delete(this); medidor.unobserve(this); }
  montar() {
    const { placa, tam, inicio, fila } = this.dataset, p = personagens.get(+placa); if (!p) return;
    this.folhas = p.folhas; this.inicio = +inicio; this.fila = fila.split(' ').map(x => { const [nome, ritmo] = x.split(':'); return { nome, ritmo: +ritmo }; });
    this.partes = this.fila.map(({ nome }) => { const f = p.folhas[nome], g = f[tam], img = imagens.get(endereco(+placa, nome, tam)); return { ...g, img, linhas: Math.ceil(f.n / g.cols) }; });
    const lado = (a, b) => [Math.min(...this.partes.map(q => q[a])), Math.max(...this.partes.map(q => q[a] + q[b]))];
    [this.x0, this.x1] = lado('x', 'w'); [this.y0, this.y1] = lado('y', 'h');
    this.corpo = document.createElement('i'); this.tela = document.createElement('canvas'); this.corpo.append(this.tela); this.append(this.corpo);
    this.relogio = this.animate([], { duration: 1000, iterations: Infinity });
    let t = this.inicio; // o caminho e a poeira de cada animação, no tempo dela
    for (const { nome, ritmo } of this.fila) {
      const f = this.folhas[nome], d = duracao(f, ritmo), c = trechoDoCaminho(f), ms = s => s * 1000 / ritmo;
      if (c) this.corpo.animate(c.pontos, { delay: t + c.de * d, duration: (c.ate - c.de) * d, fill: c.fill });
      for (const [de, dura, tam, x, y] of f.poeira || []) {
        const img = new Image(), lado = Math.sign(tam); img.src = POEIRA; img.style.cssText = `--tam:${Math.abs(tam)};--x:${x};--y:${y}`; this.corpo.before(img);
        img.animate(nuvem(lado, f.laco ? ms(dura) / d : 1), { delay: t + ms(de), duration: f.laco ? d : ms(dura), iterations: f.laco ? Infinity : 1 });
      }
      t += d;
    }
  }
  // S: largura da figura em px. Zero quando a tela está escondida.
  medir(S) {
    if (!S) { ativos.delete(this); return; }
    const k = devicePixelRatio || 1, { tela } = this; this.S = S * k;
    const x = Math.floor(this.x0 * this.S), y = Math.floor(this.y0 * this.S); this.ox = -x; this.oy = -y;
    tela.width = Math.ceil(this.x1 * this.S) - x; tela.height = Math.ceil(this.y1 * this.S) - y;
    // O canvas começa num pixel inteiro da tela, senão tudo sai borrado (a tela pode estar deslizando: vale a posição dentro dela)
    const a = this.getBoundingClientRect(), b = (this.closest('.tela') || document.documentElement).getBoundingClientRect(), quebra = v => (v * k - Math.round(v * k)) / k;
    Object.assign(tela.style, { left: x / k - quebra(a.x - b.x) + 'px', top: y / k - quebra(a.y - b.y) + 'px', width: tela.width / k + 'px', height: tela.height / k + 'px' });
    for (const q of this.partes) {
      const w = Math.round(q.w * this.S), h = Math.round(q.h * this.S), S = this.S; q.menor = null;
      if (q.img.naturalWidth / q.cols > 1.6 * w) reduzir(q.img, q.cols, q.linhas, w, h).then(m => { if (this.S === S && m.width === w * q.cols) { q.menor = m; this.ultimo = ''; } }).catch(() => {});
    }
    this.ultimo = ''; this.desenhar(); ativos.add(this); if (!pedido) pedido = requestAnimationFrame(passo);
  }
  desenhar() {
    const { k, q } = quadroEm(this.folhas, this.fila, (this.relogio.currentTime || 0) - this.inicio), chave = k + ':' + q; if (chave === this.ultimo) return; this.ultimo = chave;
    const { img, menor, cols, linhas, x, y, w, h } = this.partes[k], { S, ox, oy, tela } = this, g = tela.getContext('2d'), m = menor || img, sw = m.width / cols, sh = m.height / linhas;
    g.clearRect(0, 0, tela.width, tela.height); g.imageSmoothingQuality = 'high';
    g.drawImage(m, q % cols * sw, Math.floor(q / cols) * sh, sw, sh, ...(menor ? [Math.round(x * S) + ox, Math.round(y * S) + oy, sw, sh] : [x * S + ox, y * S + oy, w * S, h * S]));
  }
}
if (globalThis.customElements && !customElements.get('bn-sprite')) customElements.define('bn-sprite', BonecoSprite);
