// A placa "em obras" da página inicial (V6): leva ao teste das animações (animacoes/).
// O desenho é uma função do tempo: a garra de uma máquina de pegar bonecos desce, fecha, levanta o boneco,
// põe de volta na #0: Base e solta. Ele pula de braços abertos, e a placa da base brilha.
// Com o mouse em cima, ou o foco do teclado, o desenho se mexe. Quando o mouse sai, ele termina a volta e para.
// As cores e o formato ficam em css/app.css (.obras); o texto, em textos/pt-BR.json (inicio.testarAnimacoes).
const { sin, PI, min, max } = Math;
const entre = (t, a, b) => min(1, max(0, (t - a) / (b - a))), suave = s => s * s * (3 - 2 * s), vai = (t, a, b) => suave(entre(t, a, b));
const mix = (a, b, s) => a + (b - a) * s, n = v => +v.toFixed(2);
// Valor no tempo t numa lista de chaves [tempo, valor, aceleração]
const chave = (t, ks) => { let i = 0; while (i < ks.length - 2 && t >= ks[i + 1][0]) i++; const [a, x, e = suave] = ks[i], [b, y] = ks[i + 1]; return mix(x, y, e(entre(t, a, b))); };
const acelera = s => s * s, traco = (pts, w) => `<path d="M${pts.map(p => p.map(n).join(' ')).join('L')}" stroke-width="${w}"/>`;

export const VOLTA = 3.2; // segundos. No começo e no fim da volta o desenho é o mesmo, o da placa parada
// A garra da máquina de pegar bonecos: cabo, corpo e três dedos com junta. abre: 0 fechada, 1 aberta. (0, 0) é onde os dedos nascem.
// Cada peça tem um contorno laranja por baixo, para não se misturar com o boneco preto.
function garra(abre) {
  const dedo = lado => `<g transform="translate(${10 * lado} 0) rotate(${n(-lado * mix(0, 30, abre))}) scale(${lado} 1)"><path class="laranja" d="M0 0L15 9L18 25L6 37" stroke-width="9.4"/><path d="M0 0L15 9L18 25L6 37" stroke-width="5.4"/><circle cx="15" cy="9" r="5"/><circle cx="15" cy="9" r="1.7" fill="var(--laranja)"/></g>`;
  return `<g class="t"><path d="M0 -90V-14" stroke-width="4"/>${dedo(-1)}${dedo(1)}<path class="laranja" d="M0 2V11" stroke-width="9.4"/><path d="M0 2V11" stroke-width="5.4"/></g>
    <path d="M-5.5 -20H5.5V-14.500C12 -13 16 -8.500 16.500 -3H18.500V4H-18.500V-3H-16.500C-16 -8.500 -12 -13 -5.500 -14.500z" stroke="var(--laranja)" stroke-width="1.8"/>`;
}
export function quadro(t) {
  const FUNDO = 154, PRESO = 57, K = .76, ALTO = 76, PEGA = FUNDO - PRESO; // o tampo da base; da garra aos pés do boneco preso; tamanho do boneco; a garra em cima e embaixo
  const garraY = chave(t, [[0, ALTO], [.4, PEGA], [.64, PEGA], [1.2, 64], [1.38, 66], [1.76, PEGA, acelera], [2, PEGA], [2.3, ALTO], [VOLTA, ALTO]]), solto = t < .6 || t > 1.76;
  const abre = 1 - vai(t, .4, .56) * (1 - vai(t, 1.82, 2)), pende = 5 * sin((t - .66) * 8.5) * vai(t, .7, .9) * (1 - vai(t, 1.45, 1.72));
  const s = entre(t, 2.14, 2.62), pulo = 46 * s * (1 - s), alegre = s > 0 && s < 1, senta = (a, b) => sin(PI * entre(t, a, b));
  const amassa = 1 - .06 * senta(.46, .64) - .14 * senta(1.76, 1.96) - .18 * senta(2.02, 2.16) - .16 * senta(2.62, 2.8), desce = 4 * senta(1.76, 1.92) + 4 * senta(2.62, 2.78);
  const pes = solto ? FUNDO - pulo : garraY + PRESO, mao = alegre ? [25, -41] : solto ? [21, -14] : [17, -11], perna = solto ? 0 : 4 * sin(t * 15) * vai(t, .7, .85) * (1 - vai(t, 1.55, 1.7));
  const boneco = `<g transform="translate(120 ${n(pes)}) scale(${n(K * (2 - amassa))} ${n(K * amassa)})"><g class="t">${traco([[-8, -8], [-9 + perna, -1]], 9)}${traco([[8, -8], [9 + perna, -1]], 9)}${traco([[-11, -26], [-mao[0], mao[1]]], 7.5)}${traco([[11, -26], mao], 7.5)}</g><path d="M-13 -8C-14 -24 -11 -33 0 -33s14 9 13 25z"/><circle cy="-45" r="16.5"/><path d="M-20 -47c0-3 2-4 4-4 1-10 7-15 16-15s15 5 16 15c2 0 4 1 4 4z" stroke="var(--laranja)" stroke-width="2.2"/></g>`;
  const brilho = t > 2.66 && t < 3.14 ? `<path transform="translate(${n(mix(105, 134, entre(t, 2.66, 3.14)))} 166)" d="M0 0h7l-6 15h-7z" fill="#fff"/>` : '';
  return `<g transform="translate(0 ${n(desce)})"><path d="M76 157h88c4 0 5 4 1 6-2 6-2 12 3 16 4 3 3 9-2 9H74c-5 0-6-6-2-9 5-4 5-10 3-16-4-2-3-6 1-6z"/><rect x="99" y="166" width="42" height="15" rx="3" fill="var(--laranja)"/>${brilho}</g>
    ${solto ? boneco : ''}<g transform="rotate(${n(pende)} 120 10)">${solto ? '' : boneco}<g transform="translate(120 ${n(garraY)})">${garra(abre)}</g></g>`;
}

export function ligarPlaca(el) {
  const desenho = el.querySelector('.desenho'), quieto = matchMedia('(prefers-reduced-motion: reduce)');
  let t = 0, antes = 0, pedido = 0, dentro = false;
  const passar = agora => {
    t += min(.05, (agora - antes) / 1000); antes = agora; const fim = t >= VOLTA && !dentro; if (t >= VOLTA) t = fim ? 0 : t - VOLTA;
    desenho.innerHTML = quadro(t); pedido = fim ? 0 : requestAnimationFrame(passar);
  };
  const comecar = () => { dentro = true; if (!pedido && !quieto.matches) { antes = performance.now(); pedido = requestAnimationFrame(passar); } }, parar = () => { dentro = false; };
  desenho.innerHTML = quadro(0);
  el.addEventListener('pointerenter', comecar); el.addEventListener('pointerleave', parar); el.addEventListener('focus', comecar); el.addEventListener('blur', parar);
}
