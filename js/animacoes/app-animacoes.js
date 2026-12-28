// Página de teste das animações (animacoes/index.html). Textos em textos/pt-BR.json, seção "animacoes".
// Um cartão por animação do storyboard, com uma cena para cada personagem. Só as cenas que estão na tela tocam.
import { carregarTextos, aplicarTextos, t } from '../textos.js';
import { Filme, Base, QPS } from './cenas.js';
import { AVALIACOES, FILTROS, entra, comComentario, pedeComentario, chaveDe, marcaDe, marcar, juntar } from './marcas.js';

const $ = id => document.getElementById(id), RAIZ = '../';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { estados: [], personagens: [], so: new Set(), mostrar: 'todas', lenta: false }; // so: as placas dos personagens escolhidos; sem nenhuma, aparecem todos
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches; // "reduzir movimento": cada cena só anda quando a pessoa pede
const lento = () => S.lenta ? .3 : 1;
// Com ressalva, o sinal vem dentro de um balão de fala: há um comentário.
const balao = furo => `<path d="M6 3h12a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-6.5L6.5 22v-4H6a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z${furo}" fill="currentColor" stroke="none" fill-rule="evenodd"/>`;
const ICONES = {
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', ressalva: balao('M5.96 11.57L10.54 16.02L17.98 8.23L16.02 6.37L10.46 12.18L7.84 9.63z'),
  ideia: '<path d="M6 6l12 12M18 6L6 18"/>', refazer: balao('M16.49 13.08L14.58 14.99L12 12.41L9.42 14.99L7.51 13.08L10.09 10.5L7.51 7.92L9.42 6.01L12 8.59L14.58 6.01L16.49 7.92L13.91 10.5z'),
  conferir: '<circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
};
const icone = s => `<svg class="ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[s]}</svg>`;
function toast(msg, ms = 4000) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms); }

// ---------- o que cada personagem faz em cada animação ----------
// Devolve os movimentos da cena: [{ nome, versoes: [{ nome, chave, ok, v, montar(el, aoFim, numero) }], comeca }]. null: ainda não feita. []: a base fica parada.
// Nos personagens de vídeo, cada versão da animação (04D-2, 04D-3...) é um movimento. nome vazio: o nome é o do storyboard.
function movimentosDe(p, cod) {
  const l = p.lista.animacoes[cod]; if (!l) return null;
  if (!p.lista.movimentos) return l.map(x => { const id = x.arq.replace(/\.mp4$/, ''); return { nome: x.nome || '', comeca: 0, versoes: [{ id, nome: '', chave: chaveDe(p.placa, id), ok: x.ok, s: x.s, v: x.v, montar: (el, o) => new Filme(el, { ...o, arq: `${RAIZ}${p.pasta}${x.arq}${x.v ? '?v=' + x.v : ''}`, parado: p.lista.parado && RAIZ + p.pasta + p.lista.parado }) }] }; });
  return l.map(([id, comeca = 0]) => { const m = p.lista.movimentos[id]; return { nome: m.nome, comeca, versoes: m.versoes.map(x => ({ nome: x.nome, chave: chaveDe(p.placa, m.nome, x.nome), ok: x.ok, v: x.v, montar: (el, o) => new Base(el, { ...o, mov: x.mov || id, op: x.op }) })) }; });
}
// A avaliação de uma versão: a marca deste navegador ou, sem ela, a da lista (s: a que ele deu na página do personagem).
const situacaoDaVersao = x => { const m = marcaDe(x.chave, x.v); return m ? m.s : x.s || (x.ok ? 'ok' : 'conferir'); };
const comentarioDe = x => { const m = marcaDe(x.chave, x.v); return m && comComentario(m.s) && m.nota || ''; };
const situacaoDe = movs => juntar(movs.flatMap(m => m.versoes.map(situacaoDaVersao)));
// O que o filtro deixa passar, versão por versão. i e j: o lugar do movimento e da versão na lista inteira.
const passam = movs => movs.map((m, i) => { const versoes = m.versoes.map((x, j) => ({ ...x, j })).filter(x => entra(S.mostrar, situacaoDaVersao(x))); return { ...m, i, versoes, comeca: Math.max(0, versoes.findIndex(x => x.j === m.comeca)) }; }).filter(m => m.versoes.length);
const faz = (p, a) => !a.so || a.so.includes(p.placa); // há animações só da base, e as extras são de um personagem só
const sigla = a => a.cod.split('-')[0]; // EX1-p06, a extra 1 do personagem 6, aparece como EX1

// ---------- cenas ----------
const cenas = new Map(); // elemento -> { p, a, movs, qual, versao, presa, toca }
function montarCena(c) {
  const m = c.movs[c.qual], x = m && m.versoes[c.versao], tela = c.el.querySelector('.an-tela');
  if (c.toca) c.toca.soltar();
  c.toca = x ? x.montar(tela, { aoFim: () => seguinte(c), numero: 23 }) : new Base(tela, { numero: 23 });
  c.toca.ritmo(lento()); legenda(c); andar(c);
}
// Sem ninguém escolher, a cena passa pelos movimentos da base, um por volta. Com um movimento escolhido, passa pelas versões dele.
function seguinte(c) {
  if (c.presa) c.versao = (c.versao + 1) % c.movs[c.qual].versoes.length;
  else { c.qual = (c.qual + 1) % c.movs.length; c.versao = c.movs[c.qual].comeca; }
  if (c.presa ? c.movs[c.qual].versoes.length > 1 : c.movs.length > 1) montarCena(c);
}
const andar = c => c.toca && c.toca.tocar(c.visivel && !quieto && !$('an-palco').open);
function legenda(c) {
  const m = c.movs[c.qual], el = c.el.querySelector('.an-versao');
  if (el) el.textContent = !m ? t('animacoes.parada') : m.versoes.length > 1 ? `${m.nome}: ${m.versoes[c.versao].nome}` : m.nome;
  for (const b of c.el.querySelectorAll('.an-movs button')) { const eu = +b.dataset.mov === c.qual; b.classList.toggle('atual', eu); b.setAttribute('aria-pressed', eu && c.presa); }
}
const olho = new IntersectionObserver(es => { for (const e of es) { const c = cenas.get(e.target); if (!c) continue; c.visivel = e.isIntersecting; if (c.visivel && !c.toca) montarCena(c); else if (!c.visivel && c.toca) { c.toca.soltar(); c.toca = null; } else andar(c); } }, { rootMargin: '120px' });

function htmlCena(p, a, movs) {
  const nome = `<b>${esc(p.nome)}</b>${p.apelido ? ` <span class="suave">(${esc(p.apelido)})</span>` : ''}`, s = situacaoDe(movs), selo = s && esc(t('animacoes.selos.' + s));
  const varios = movs.length > 1 || movs.some(m => m.versoes.length > 1), comNome = p.lista.movimentos || (!varios && movs[0].nome);
  const chips = varios ? `<div class="an-movs">${movs.map((m, i) => { const q = situacaoDe([m]); return `<button data-mov="${i}" data-s="${q}"${q === 'ok' ? '' : ` title="${esc(t('animacoes.selos.' + q))}"`}>${q === 'ok' ? '' : icone(q)}${esc(m.nome)}</button>`; }).join('')}</div>` : '';
  const notas = movs.flatMap(m => m.versoes.map(x => ({ de: varios ? [m.nome, x.nome].filter(Boolean).join(', ') + ': ' : '', nota: comentarioDe(x) }))).filter(x => x.nota);
  return `<div class="an-cena" data-cod="${a.cod}" data-placa="${p.placa}"><button class="an-tela" aria-label="${esc(t('animacoes.abrir', { nome: `${sigla(a)} ${a.nome}, ${p.nome}` }))}"></button>
    <p class="an-nome"><span>${nome}</span>${s === 'ok' ? `<span class="an-selo" data-s="ok" title="${selo}">${icone('ok')}<span>${selo}</span></span>` : ''}</p>${comNome ? '<p class="an-versao suave"></p>' : ''}${chips}${s && s !== 'ok' ? `<button class="an-avaliada" data-s="${s}">${icone(s)}<b>${selo}</b>${notas.map(n => `<span>${esc(n.de + n.nota)}</span>`).join('')}</button>` : ''}</div>`;
}
const presentes = () => S.personagens.filter(p => !S.so.size || S.so.has(p.placa));
// As cenas de uma animação que o filtro deixa ver. A base parada não tem o que avaliar: aparece só em "Todas". Quem ainda não tem a animação entra em "Todas" e em "Faltando".
function cartaoDe(a) {
  const quem = presentes().filter(p => faz(p, a)), falta = quem.filter(p => !p.lista.animacoes[a.cod]), tem = quem.filter(p => !falta.includes(p)).map(p => ({ p, movs: passam(movimentosDe(p, a.cod)) }));
  return { a, tem: tem.filter(c => c.movs.length || S.mostrar === 'todas'), falta: entra(S.mostrar, 'falta') ? falta : [] };
}
function desenharLista() {
  for (const [el, c] of cenas) { olho.unobserve(el); if (c.toca) c.toca.soltar(); } cenas.clear();
  const ver = S.estados.map(e => ({ e, cartoes: e.animacoes.map(cartaoDe).filter(c => c.tem.length || c.falta.length) })).filter(x => x.cartoes.length);
  $('an-lista').innerHTML = ver.map(({ e, cartoes }) => {
    const quantos = Math.max(1, ...cartoes.map(c => c.tem.length)); // o cartão mais cheio dá a medida dos outros
    return `<section class="an-estado" id="e-${e.n}"><h2><span class="an-cod">${e.n}</span> ${esc(e.nome)}</h2><p class="sub">${esc(e.quando)}</p><div class="an-cartoes${quantos > 2 ? ' largos' : ''}" style="--quantos:${quantos}">${cartoes.map(({ a, tem, falta }) => `<article class="an-cartao" id="${a.cod}">
      <h3><span class="an-cod">${sigla(a)}</span> ${esc(a.nome)}${a.vez ? `<small>${esc(a.vez)}</small>` : ''}</h3><p class="an-fala">“${esc(a.fala)}”</p>${tem.length ? `<div class="an-cenas">${tem.map(c => htmlCena(c.p, a, c.movs)).join('')}</div>` : ''}${falta.length ? `<p class="an-falta"><b>${esc(t('animacoes.falta'))}</b> ${falta.map(p => `<span>${esc(p.nome)}</span>`).join(', ')}</p>` : ''}</article>`).join('')}</div></section>`;
  }).join('') || `<p class="an-nada">${esc(t('animacoes.nada'))}</p>`;
  $('an-indice').innerHTML = S.estados.map(e => `<a href="#e-${e.n}"${$('e-' + e.n) ? '' : ' class="vazio" aria-disabled="true"'}><span class="an-cod">${e.n}</span> <span>${esc(e.nome)}</span></a>`).join('');
  for (const { cartoes } of ver) for (const { a, tem } of cartoes) for (const { p, movs } of tem) {
    const el = $(a.cod).querySelector(`[data-placa="${p.placa}"]`); cenas.set(el, { el, p, cod: a.cod, movs, qual: 0, versao: movs[0] ? movs[0].comeca : 0 }); olho.observe(el);
  }
  ondeEstou();
}
// A barra: o botão das aprovadas, a lista Mostrar com as outras avaliações, e os personagens (nenhum escolhido: aparecem todos)
function montarBarra() {
  const todas = p => S.estados.filter(e => !e.extra).flatMap(e => e.animacoes.filter(a => faz(p, a))); // as extras não contam: não estão no storyboard
  $('an-quem').innerHTML = `<button class="btn fino toggle">${esc(t('animacoes.todos'))}</button>${S.personagens.map(p => { const l = todas(p); return `<button class="btn fino toggle" data-placa="${p.placa}">${esc(p.nome)} <small>${esc(t('animacoes.feitas', { n: l.filter(a => p.lista.animacoes[a.cod]).length, total: l.length }))}</small></button>`; }).join('')}`;
  $('an-so').innerHTML = `${icone('ok')}${esc(t('animacoes.filtros.aprovadas'))} <small id="an-so-n"></small>`;
  $('pal-avaliar').innerHTML = AVALIACOES.map((s, i) => `<button class="btn" data-s="${s}" aria-keyshortcuts="${i + 1}">${icone(s)}<span>${esc(t('animacoes.selos.' + s))}</span></button>`).join('');
  pintarBarra();
}
function pintarBarra() {
  const cenas = S.estados.flatMap(e => e.animacoes.flatMap(a => presentes().filter(p => faz(p, a)).map(p => { const m = movimentosDe(p, a.cod); return m ? m.flatMap(m => m.versoes.map(situacaoDaVersao)) : ['falta']; })));
  const quantas = Object.fromEntries(Object.keys(FILTROS).map(f => [f, cenas.filter(l => l.some(s => entra(f, s))).length]));
  for (const b of $('an-quem').children) b.setAttribute('aria-pressed', b.dataset.placa ? S.so.has(+b.dataset.placa) : !S.so.size);
  $('an-so').setAttribute('aria-pressed', S.mostrar === 'aprovadas'); $('an-so-n').textContent = quantas.aprovadas;
  $('an-mostrar').innerHTML = Object.keys(FILTROS).map(f => `<option value="${f}"${f === S.mostrar ? ' selected' : ''}>${esc(t('animacoes.filtros.' + f))}${f === 'todas' ? '' : ` (${quantas[f]})`}</option>`).join('');
  const n = marcadas().length; $('an-copiar').hidden = !n; $('an-copiar').textContent = t('animacoes.copiar', { n });
}
const estreita = matchMedia('(max-width: 1100px)'); // celular e tablet: o índice dos momentos vira uma fita de números, embaixo da barra
const linhaDoAlto = () => (estreita.matches ? $('an-indice') : document.querySelector('.an-barra')).getBoundingClientRect().bottom;
// Redesenha sem perder o lugar: o primeiro cartão que estava na tela, ou o próximo que o filtro deixou, fica onde estava.
function redesenhar() {
  const alto = linhaDoAlto(), antes = [...document.querySelectorAll('.an-cartao')].map(el => [el.id, el.getBoundingClientRect()]).filter(([, r]) => r.bottom > alto + 80);
  pintarBarra(); desenharLista();
  const fica = scrollY > 0 && antes.find(([id]) => $(id)); if (fica) scrollBy({ top: $(fica[0]).getBoundingClientRect().top - (fica[1].top < innerHeight ? fica[1].top : alto + 60), behavior: 'instant' });
}
// O momento que está no alto da tela fica marcado no índice, e a fita do celular anda até ele.
function ondeEstou() {
  const alto = linhaDoAlto() + 90, indice = $('an-indice'), eu = [...document.querySelectorAll('.an-estado')].filter(el => el.getBoundingClientRect().top < alto).pop();
  for (const a of indice.children) {
    const sou = !!eu && a.hash === '#' + eu.id; if (sou === a.hasAttribute('aria-current')) continue;
    if (!sou) { a.removeAttribute('aria-current'); continue; }
    a.setAttribute('aria-current', 'true'); indice.scrollTo({ left: a.offsetLeft - (indice.clientWidth - a.offsetWidth) / 2, top: a.offsetTop - (indice.clientHeight - a.offsetHeight) / 2, behavior: 'instant' });
  }
}

// ---------- o que foi marcado, para colar na conversa ----------
function marcadas() {
  const vistas = new Set(), r = [];
  for (const p of S.personagens) for (const e of S.estados) for (const a of e.animacoes) for (const m of movimentosDe(p, a.cod) || []) for (const x of m.versoes) {
    const k = marcaDe(x.chave, x.v); if (!k || vistas.has(x.chave)) continue; vistas.add(x.chave);
    r.push({ p, s: k.s, nota: comentarioDe(x), nome: x.id ? `${x.id} ${m.nome || a.nome}` : `${m.nome}: ${x.nome}` });
  }
  return r;
}
function textoDasMarcas() {
  const todas = marcadas();
  const bloco = (p, s) => { // aprovadas, em uma linha; as outras, uma por linha, com o comentário
    const l = todas.filter(m => m.p === p && m.s === s), selo = t('animacoes.selos.' + s); if (!l.length) return '';
    return s === 'ok' ? `${selo}: ${l.map(m => m.nome).join('; ')}` : `${selo}:\n${l.map(m => `- ${m.nome}${m.nota ? ': ' + m.nota : ''}`).join('\n')}`;
  };
  return S.personagens.filter(p => todas.some(m => m.p === p)).map(p => [p.nome, ...AVALIACOES.map(s => bloco(p, s))].filter(Boolean).join('\n')).join('\n\n');
}
async function copiar() {
  const txt = textoDasMarcas();
  try { await navigator.clipboard.writeText(txt); } catch (e) { const c = document.createElement('textarea'); c.value = txt; document.body.append(c); c.select(); document.execCommand('copy'); c.remove(); }
  toast(t('animacoes.copiado'));
}

// ---------- palco: uma animação em tamanho grande ----------
const G = { p: null, a: null, e: null, movs: null, qual: 0, versao: 0, toca: null, anda: true, numero: 23, relogio: 0, passou: false, rascunho: {} }; // passou: a pessoa mexeu em alguma marca. rascunho: o comentário de quem desfez a avaliação
const naOrdem = () => S.estados.flatMap(e => e.animacoes.filter(a => faz(G.p, a)).map(a => ({ e, a }))).filter(({ a }) => { const m = movimentosDe(G.p, a.cod); return m && (S.mostrar === 'todas' || a === G.a || passam(m).length); });
function abrirPalco(cod, placa, qual, versao) {
  const e = S.estados.find(e => e.animacoes.some(a => a.cod === cod)), p = S.personagens.find(p => p.placa === placa), movs = e && p && movimentosDe(p, cod); if (!movs) return;
  const f = passam(movs)[0]; // sem ninguém escolher a versão, abre na primeira que o filtro deixa passar
  Object.assign(G, { e, p, a: e.animacoes.find(a => a.cod === cod), movs, qual: qual ?? (f ? f.i : 0), versao: versao ?? (f ? f.versoes[f.comeca].j : movs[0] ? movs[0].comeca : 0), anda: !quieto || qual != null });
  if (!$('an-palco').open) { G.passou = false; $('an-palco').showModal(); for (const c of cenas.values()) andar(c); }
  $('pal-nome').innerHTML = `<span class="an-cod">${sigla(G.a)}</span> ${esc(G.a.nome)}`; $('pal-fala').textContent = `“${G.a.fala}”`;
  $('pal-quem').innerHTML = presentes().filter(q => { const m = faz(q, G.a) && movimentosDe(q, cod); return m && (q === p || S.mostrar === 'todas' || passam(m).length); }).map(q => `<button class="btn fino toggle" data-placa="${q.placa}" aria-pressed="${q === p}">${esc(q.nome)}</button>`).join('');
  $('pal-pronta').hidden = !G.a.pronta; $('pal-pronta').innerHTML = `<b>${esc(t('animacoes.pronta'))}</b> ${esc(G.a.pronta)}`; $('pal-quadros').innerHTML = G.a.quadros.map(q => `<li>${esc(q)}</li>`).join('');
  $('pal-quando').innerHTML = `<b>${esc(`${e.n} ${e.nome}`)}</b> ${esc(e.quando)}`; $('pal-numero').hidden = !p.lista.movimentos;
  const l = naOrdem(), i = l.findIndex(x => x.a === G.a); $('pal-antes').disabled = i <= 0; $('pal-proxima').disabled = i < 0 || i >= l.length - 1;
  tocarNoPalco();
}
function tocarNoPalco() {
  const m = G.movs[G.qual], x = m && m.versoes[G.versao], tela = $('pal-tela'); if (G.toca) G.toca.soltar(); tela.replaceChildren();
  G.toca = x ? x.montar(tela, { numero: G.numero }) : new Base(tela, { numero: G.numero }); G.toca.ritmo(lento()); G.toca.tocar(G.anda);
  desenharVersoes();
  desenharMarca(); clearInterval(G.relogio); G.relogio = setInterval(desenharHora, 60); desenharHora();
}
// As versões da animação aberta, com o sinal da avaliação de cada uma. Com o filtro ligado, só as que ele deixa passar e a que está na tela.
function desenharVersoes() {
  const m = G.movs[G.qual], fica = x => entra(S.mostrar, situacaoDaVersao(x)), sinal = q => q === 'ok' ? '' : icone(q);
  const chip = (dado, i, eu, q, nome) => `<button data-${dado}="${i}" data-s="${q}" title="${esc(t('animacoes.selos.' + q))}" class="${eu ? 'atual' : ''}" aria-pressed="${eu}">${dado === 'mov' ? sinal(q) : icone(q)}${esc(nome)}</button>`;
  $('pal-versoes').innerHTML = !m ? `<p>${esc(t('animacoes.parada'))}</p>` : G.movs.length === 1 && !m.nome ? '' : `<div class="an-movs">${G.movs.map((m, i) => i === G.qual || m.versoes.some(fica) ? chip('mov', i, i === G.qual, situacaoDe([m]), m.nome) : '').join('')}</div>${m.versoes.length > 1 ? `<div class="an-vers">${m.versoes.map((x, i) => i === G.versao || fica(x) ? chip('versao', i, i === G.versao, situacaoDaVersao(x), x.nome) : '').join('')}</div>` : ''}`;
}
function desenharHora() {
  const d = G.toca.dura(), q = Math.max(1, Math.round(d * QPS)), agora = Math.min(q - 1, Math.floor(G.toca.agora() * QPS + .01));
  $('pal-tempo').max = q - 1; if (document.activeElement !== $('pal-tempo') || G.anda) $('pal-tempo').value = agora;
  $('pal-hora').textContent = t('animacoes.hora', { s: (agora / QPS).toFixed(2).replace('.', ',') }); $('pal-toca').textContent = t(G.anda ? 'animacoes.pausar' : 'animacoes.tocar');
}
const versaoAtual = () => { const m = G.movs[G.qual]; return m && m.versoes[G.versao]; };
function desenharMarca() {
  const x = versaoAtual(), k = x && marcaDe(x.chave, x.v), s = x && situacaoDaVersao(x); $('pal-marca').hidden = !x; if (!x) return;
  for (const b of $('pal-avaliar').children) b.setAttribute('aria-pressed', b.dataset.s === s);
  $('pal-comenta').hidden = !comComentario(s); if (comComentario(s)) $('pal-comenta-t').textContent = t('animacoes.notas.' + s);
  $('pal-nota').value = (k ? k.nota : G.rascunho[x.chave]) || '';
}
function marcarAtual(s) {
  const x = versaoAtual(); if (!x) return; G.passou = true;
  const desfaz = marcaDe(x.chave, x.v)?.s === s, nota = $('pal-nota').value.trim(); // a mesma avaliação de novo: desfaz. O comentário continua lá se ele trocar de ideia
  if (desfaz) G.rascunho[x.chave] = nota; marcar(x.chave, desfaz ? null : s, { v: x.v, nota }); desenharMarca(); desenharVersoes();
  if (!desfaz && pedeComentario(s)) $('pal-nota').focus();
}
function pausar(sim = true) { G.anda = !sim; G.toca.tocar(G.anda); desenharHora(); }
function passo(n) { pausar(); const q = Math.max(1, Math.round(G.toca.dura() * QPS)), k = (Math.floor(G.toca.agora() * QPS + .01) + n + q) % q; G.toca.ir(k / QPS); setTimeout(desenharHora, 40); }
function outra(n) { const l = naOrdem(), i = l.findIndex(x => x.a === G.a) + n; if (l[i]) abrirPalco(l[i].a.cod, G.p.placa); }
function fecharPalco() { clearInterval(G.relogio); if (G.toca) G.toca.soltar(); G.toca = null; $('pal-tela').replaceChildren(); if (G.passou) redesenhar(); else for (const c of cenas.values()) andar(c); }
function mudarRitmo() { S.lenta = !S.lenta; for (const b of [$('an-lenta'), $('pal-lenta')]) b.setAttribute('aria-pressed', S.lenta); for (const c of cenas.values()) if (c.toca) c.toca.ritmo(lento()); if (G.toca) G.toca.ritmo(lento()); }

function ligar() {
  const barra = document.querySelector('.an-barra');
  new ResizeObserver(() => { // ao rolar a página, só a linha do filtro fica presa no alto. --an-topo: quanto ela ocupa
    const sobe = Math.min(0, $('an-quem').offsetTop - $('an-so').offsetTop); barra.style.top = `${sobe}px`; $('tela-animacoes').style.setProperty('--an-topo', `${barra.offsetHeight + sobe}px`);
  }).observe(barra);
  let vez = 0; addEventListener('scroll', () => { cancelAnimationFrame(vez); vez = requestAnimationFrame(ondeEstou); }, { passive: true }); estreita.addEventListener('change', ondeEstou);
  $('an-quem').addEventListener('click', ev => { const b = ev.target.closest('button'), p = b && +b.dataset.placa; if (!b) return; if (!b.dataset.placa) S.so.clear(); else if (!S.so.delete(p)) S.so.add(p); redesenhar(); });
  $('an-so').addEventListener('click', () => { S.mostrar = S.mostrar === 'aprovadas' ? 'todas' : 'aprovadas'; redesenhar(); });
  $('an-mostrar').addEventListener('change', ev => { S.mostrar = ev.target.value; redesenhar(); });
  $('an-lenta').addEventListener('click', mudarRitmo); $('pal-lenta').addEventListener('click', mudarRitmo); $('an-copiar').addEventListener('click', copiar);
  $('an-lista').addEventListener('click', ev => {
    const el = ev.target.closest('.an-cena[data-cod]'), c = cenas.get(el), m = ev.target.closest('[data-mov]'); if (!c) return;
    if (m) { const i = +m.dataset.mov, solta = c.presa && c.qual === i; c.presa = !solta; c.qual = i; c.versao = c.movs[i].comeca; montarCena(c); return; } // o mesmo movimento de novo: volta a passar por todos
    if (ev.target.closest('.an-tela, .an-avaliada')) { const m = c.movs[c.qual]; abrirPalco(c.cod, c.p.placa, m ? m.i : 0, m ? m.versoes[c.versao].j : 0); }
  });
  if (quieto) $('an-lista').addEventListener('pointerover', ev => { const c = cenas.get(ev.target.closest('.an-cena[data-cod]')); if (c && c.toca) c.toca.tocar(true); });
  const pal = $('an-palco');
  pal.addEventListener('close', fecharPalco); $('pal-fechar').addEventListener('click', () => pal.close()); pal.addEventListener('click', ev => { if (ev.target === pal) pal.close(); });
  $('pal-quem').addEventListener('click', ev => { const b = ev.target.closest('[data-placa]'); if (b) abrirPalco(G.a.cod, +b.dataset.placa); });
  $('pal-versoes').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.mov) { G.qual = +b.dataset.mov; G.versao = G.movs[G.qual].comeca; } else G.versao = +b.dataset.versao; G.anda = true; tocarNoPalco(); });
  $('pal-toca').addEventListener('click', () => pausar(G.anda)); $('pal-volta').addEventListener('click', () => passo(-1)); $('pal-anda').addEventListener('click', () => passo(1));
  $('pal-tempo').addEventListener('input', ev => { const s = ev.target.value / QPS; pausar(); G.toca.ir(s); $('pal-hora').textContent = t('animacoes.hora', { s: s.toFixed(2).replace('.', ',') }); }); // lê antes de pausar: a pausa redesenha a régua
  $('pal-pequena').addEventListener('click', ev => { const on = ev.currentTarget.getAttribute('aria-pressed') !== 'true'; ev.currentTarget.setAttribute('aria-pressed', on); $('pal-tela').classList.toggle('pequena', on); });
  $('pal-n').addEventListener('change', ev => { G.numero = Math.min(45, Math.max(1, Math.round(+ev.target.value) || 1)); ev.target.value = G.numero; if (G.toca) { G.toca.numero = G.numero; if (G.toca.desenhar) G.toca.desenhar(); } });
  $('pal-avaliar').addEventListener('click', ev => { const b = ev.target.closest('[data-s]'); if (b) marcarAtual(b.dataset.s); });
  $('pal-nota').addEventListener('input', ev => { const x = versaoAtual(); if (x) { G.passou = true; marcar(x.chave, situacaoDaVersao(x), { v: x.v, nota: ev.target.value.trim() }); } });
  $('pal-antes').addEventListener('click', () => outra(-1)); $('pal-proxima').addEventListener('click', () => outra(1));
  document.addEventListener('keydown', ev => {
    if (!pal.open || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.matches('textarea, input[type="number"]')) return;
    if (ev.target === $('pal-tempo') && ev.key.startsWith('Arrow')) return; // na régua, as setas andam um quadro
    const f = { ArrowLeft: () => outra(-1), ArrowRight: () => outra(1), ' ': () => pausar(G.anda) }[ev.key] || (AVALIACOES[ev.key - 1] && (() => marcarAtual(AVALIACOES[ev.key - 1]))); // 1 a 4: as avaliações, na ordem dos botões
    if (f) { ev.preventDefault(); f(); }
  });
}

async function iniciar() {
  let tema = 'padrao'; try { tema = localStorage.getItem('quizSaep.tema') || 'padrao'; } catch (e) { /* sem armazenamento */ }
  document.documentElement.dataset.tema = tema;
  await carregarTextos('pt-BR', RAIZ); aplicarTextos(); document.title = `${t('app.nome')} · ${t('animacoes.titulo')}`;
  const ler = async u => (await fetch(RAIZ + u, { cache: 'no-cache' })).json(), { personagens, estados } = await ler('config/animacoes.json');
  for (const e of estados) for (const a of e.animacoes) a.so ||= e.so; // de quem é: vale para o momento inteiro ou para uma animação só
  S.estados = estados; S.personagens = (await Promise.all(personagens.map(async p => { try { return { ...p, lista: await ler(p.pasta + 'lista.json') }; } catch (e) { return null; } }))).filter(Boolean); // um personagem com defeito não derruba a página
  montarBarra(); ligar(); desenharLista();
  const alvo = location.hash.length > 1 && $(decodeURIComponent(location.hash.slice(1))); if (alvo) alvo.scrollIntoView();
  window.__animacoes = { S, G, cenas }; // para testes automáticos no navegador
}
iniciar();
