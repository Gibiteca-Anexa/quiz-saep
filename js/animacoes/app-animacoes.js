// Página de teste das animações (animacoes/index.html). Textos em textos/pt-BR.json, seção "animacoes".
// Um cartão por animação do storyboard, com uma cena para cada personagem. Só as cenas que estão na tela tocam.
import { carregarTextos, aplicarTextos, t } from '../textos.js';
import { Filme, Base, QPS } from './cenas.js';
import { chaveDe, marcaDe, marcar, juntar } from './marcas.js';

const $ = id => document.getElementById(id), RAIZ = '../';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { estados: [], personagens: [], fora: new Set(), mostrar: 'todas', lenta: false }; // fora: placas que a pessoa escondeu
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches; // "reduzir movimento": cada cena só anda quando a pessoa pede
const lento = () => S.lenta ? .3 : 1;
const ICONES = {
  ok: '<path d="M5 12.5l4.5 4.500L19 7.500"/>', refazer: '<path d="M19 12a7 7 0 1 1-2.300-5.200M19 3.500v4.200h-4.200"/>', conferir: '<circle cx="12" cy="12" r="3.500" fill="currentColor"/>',
};
const icone = s => `<svg class="ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[s]}</svg>`;
function toast(msg, ms = 4000) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms); }

// ---------- o que cada personagem faz em cada animação ----------
// Devolve os movimentos da cena: [{ nome, versoes: [{ nome, chave, ok, v, montar(el, aoFim, numero) }], comeca }]. null: ainda não feita. []: a base fica parada.
// Nos personagens de vídeo, cada versão da animação (04D-2, 04D-3...) é um movimento. nome vazio: o nome é o do storyboard.
function movimentosDe(p, cod) {
  const l = p.lista.animacoes[cod]; if (!l) return null;
  if (!p.lista.movimentos) return l.map(x => { const id = x.arq.replace(/\.mp4$/, ''); return { nome: x.nome || '', comeca: 0, versoes: [{ id, nome: '', chave: chaveDe(p.placa, id), ok: x.ok, v: x.v, montar: (el, o) => new Filme(el, { ...o, arq: `${RAIZ}${p.pasta}${x.arq}${x.v ? '?v=' + x.v : ''}`, parado: p.lista.parado && RAIZ + p.pasta + p.lista.parado }) }] }; });
  return l.map(([id, comeca = 0]) => { const m = p.lista.movimentos[id]; return { nome: m.nome, comeca, versoes: m.versoes.map(x => ({ nome: x.nome, chave: chaveDe(p.placa, m.nome, x.nome), ok: x.ok, v: x.v, montar: (el, o) => new Base(el, { ...o, mov: x.mov || id, op: x.op }) })) }; });
}
const situacaoDaVersao = x => { const m = marcaDe(x.chave, x.v); return m ? m.s : x.ok ? 'ok' : 'conferir'; };
const situacaoDe = movs => !movs ? 'falta' : juntar(movs.flatMap(m => m.versoes.map(situacaoDaVersao)));
const faz = (p, a) => !a.so || a.so.includes(p.placa); // há animações só da base, e as extras são de um personagem só
const sigla = a => a.cod.split('-')[0]; // EX1-p06, a extra 1 do personagem 6, aparece como EX1
const entra = s => S.mostrar === 'todas' || s === S.mostrar;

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

function htmlCena(p, a) {
  const movs = movimentosDe(p, a.cod), nome = `<b>${esc(p.nome)}</b>${p.apelido ? ` <span class="suave">(${esc(p.apelido)})</span>` : ''}`;
  const s = situacaoDe(movs), varios = movs.length > 1 || movs.some(m => m.versoes.length > 1), comNome = p.lista.movimentos || (!varios && movs[0].nome);
  const chips = varios ? `<div class="an-movs">${movs.map((m, i) => `<button data-mov="${i}">${esc(m.nome)}</button>`).join('')}</div>` : '';
  return `<div class="an-cena" data-cod="${a.cod}" data-placa="${p.placa}"><button class="an-tela" aria-label="${esc(t('animacoes.abrir', { nome: `${sigla(a)} ${a.nome}, ${p.nome}` }))}"></button>
    <p class="an-nome"><span>${nome}</span>${s ? `<span class="an-selo" data-s="${s}" title="${esc(t('animacoes.selos.' + s))}">${icone(s)}<span>${esc(t('animacoes.selos.' + s))}</span></span>` : ''}</p>${comNome ? '<p class="an-versao suave"></p>' : ''}${chips}</div>`;
}
const presentes = () => S.personagens.filter(p => !S.fora.has(p.placa));
function desenharLista() {
  for (const [el, c] of cenas) { olho.unobserve(el); if (c.toca) c.toca.soltar(); } cenas.clear();
  let quantas = 0; const html = S.estados.map(e => {
    const cartoes = e.animacoes.map(a => { const quem = presentes().filter(p => faz(p, a)), tem = quem.filter(p => movimentosDe(p, a.cod)); return { a, quem, tem, falta: quem.filter(p => !tem.includes(p)) }; })
      .filter(({ a, quem }) => quem.length && (S.mostrar === 'todas' || quem.some(p => entra(situacaoDe(movimentosDe(p, a.cod)))))); quantas += cartoes.length;
    const quantos = Math.max(1, ...cartoes.map(c => c.tem.length)); // o cartão mais cheio dá a medida dos outros
    return !cartoes.length ? '' : `<section class="an-estado" id="e-${e.n}"><h2><span class="an-cod">${e.n}</span> ${esc(e.nome)}</h2><p class="sub">${esc(e.quando)}</p><div class="an-cartoes${quantos > 2 ? ' largos' : ''}" style="--quantos:${quantos}">${cartoes.map(({ a, tem, falta }) => `<article class="an-cartao" id="${a.cod}">
      <h3><span class="an-cod">${sigla(a)}</span> ${esc(a.nome)}${a.vez ? `<small>${esc(a.vez)}</small>` : ''}</h3><p class="an-fala">“${esc(a.fala)}”</p><div class="an-cenas">${tem.map(p => htmlCena(p, a)).join('')}</div>${falta.length ? `<p class="an-falta"><b>${esc(t('animacoes.falta'))}</b> ${falta.map(p => `<span>${esc(p.nome)}</span>`).join(', ')}</p>` : ''}</article>`).join('')}</div></section>`;
  }).join('');
  $('an-lista').innerHTML = quantas ? html : `<p class="an-nada">${esc(t('animacoes.nada'))}</p>`;
  $('an-indice').innerHTML = S.estados.map(e => `<a href="#e-${e.n}"${$('e-' + e.n) ? '' : ' class="vazio"'}><span class="an-cod">${e.n}</span> ${esc(e.nome)}</a>`).join('');
  for (const el of $('an-lista').querySelectorAll('.an-cena[data-cod]')) {
    const p = S.personagens.find(p => p.placa === +el.dataset.placa), movs = movimentosDe(p, el.dataset.cod);
    cenas.set(el, { el, p, cod: el.dataset.cod, movs, qual: 0, versao: movs[0] ? movs[0].comeca : 0 }); olho.observe(el);
  }
}
function desenharBarra() {
  const total = p => S.estados.filter(e => !e.extra).flatMap(e => e.animacoes.filter(a => faz(p, a))); // as extras não contam: não estão no storyboard
  $('an-quem').innerHTML = S.personagens.map(p => { const l = total(p); return `<button class="btn fino toggle" data-placa="${p.placa}" aria-pressed="${!S.fora.has(p.placa)}">${esc(p.nome)} <small>${esc(t('animacoes.feitas', { n: l.filter(a => p.lista.animacoes[a.cod]).length, total: l.length }))}</small></button>`; }).join('');
  const conta = s => S.estados.flatMap(e => e.animacoes.flatMap(a => presentes().filter(p => faz(p, a)).map(p => situacaoDe(movimentosDe(p, a.cod))))).filter(x => x === s).length;
  $('an-mostrar').innerHTML = ['todas', 'conferir', 'refazer', 'ok', 'falta'].map(s => `<option value="${s}"${s === S.mostrar ? ' selected' : ''}>${esc(t('animacoes.filtros.' + s))}${s === 'todas' ? '' : ` (${conta(s)})`}</option>`).join('');
  const n = marcadas().length; $('an-copiar').hidden = !n; $('an-copiar').textContent = t('animacoes.copiar', { n });
}
const redesenhar = () => { const y = scrollY; desenharBarra(); desenharLista(); scrollTo(0, y); };

// ---------- o que foi marcado, para colar na conversa ----------
function marcadas() {
  const vistas = new Set(), r = [];
  for (const p of S.personagens) for (const e of S.estados) for (const a of e.animacoes) for (const m of movimentosDe(p, a.cod) || []) for (const x of m.versoes) {
    const k = marcaDe(x.chave, x.v); if (!k || vistas.has(x.chave)) continue; vistas.add(x.chave);
    r.push({ p, s: k.s, nota: k.nota, nome: x.id ? `${x.id} ${m.nome || a.nome}` : `${m.nome}: ${x.nome}` });
  }
  return r;
}
function textoDasMarcas() {
  const todas = marcadas();
  return S.personagens.filter(p => todas.some(m => m.p === p)).map(p => {
    const [ok, refazer] = ['ok', 'refazer'].map(s => todas.filter(m => m.p === p && m.s === s));
    return [p.nome, ok.length && `${t('animacoes.selos.ok')}: ${ok.map(m => m.nome).join('; ')}`, refazer.length && `${t('animacoes.selos.refazer')}:\n${refazer.map(m => `- ${m.nome}${m.nota ? ': ' + m.nota : ''}`).join('\n')}`].filter(Boolean).join('\n');
  }).join('\n\n');
}
async function copiar() {
  const txt = textoDasMarcas();
  try { await navigator.clipboard.writeText(txt); } catch (e) { const c = document.createElement('textarea'); c.value = txt; document.body.append(c); c.select(); document.execCommand('copy'); c.remove(); }
  toast(t('animacoes.copiado'));
}

// ---------- palco: uma animação em tamanho grande ----------
const G = { p: null, a: null, e: null, movs: null, qual: 0, versao: 0, toca: null, anda: true, numero: 23, relogio: 0, passou: false }; // passou: a pessoa mexeu em alguma marca
const naOrdem = () => S.estados.flatMap(e => e.animacoes.filter(a => faz(G.p, a)).map(a => ({ e, a }))).filter(({ a }) => { const s = situacaoDe(movimentosDe(G.p, a.cod)); return s !== 'falta' && (entra(s) || a === G.a); });
function abrirPalco(cod, placa, qual, versao) {
  const e = S.estados.find(e => e.animacoes.some(a => a.cod === cod)), p = S.personagens.find(p => p.placa === placa), movs = e && p && movimentosDe(p, cod); if (!movs) return;
  Object.assign(G, { e, p, a: e.animacoes.find(a => a.cod === cod), movs, qual: qual ?? 0, versao: versao ?? (movs[0] ? movs[0].comeca : 0), anda: !quieto || qual != null });
  if (!$('an-palco').open) { G.passou = false; $('an-palco').showModal(); for (const c of cenas.values()) andar(c); }
  $('pal-nome').innerHTML = `<span class="an-cod">${sigla(G.a)}</span> ${esc(G.a.nome)}`; $('pal-fala').textContent = `“${G.a.fala}”`;
  $('pal-quem').innerHTML = presentes().filter(q => faz(q, G.a) && movimentosDe(q, cod)).map(q => `<button class="btn fino toggle" data-placa="${q.placa}" aria-pressed="${q === p}">${esc(q.nome)}</button>`).join('');
  $('pal-pronta').hidden = !G.a.pronta; $('pal-pronta').innerHTML = `<b>${esc(t('animacoes.pronta'))}</b> ${esc(G.a.pronta)}`; $('pal-quadros').innerHTML = G.a.quadros.map(q => `<li>${esc(q)}</li>`).join('');
  $('pal-quando').innerHTML = `<b>${esc(`${e.n} ${e.nome}`)}</b> ${esc(e.quando)}`; $('pal-numero').hidden = !p.lista.movimentos;
  const l = naOrdem(), i = l.findIndex(x => x.a === G.a); $('pal-antes').disabled = i <= 0; $('pal-proxima').disabled = i < 0 || i >= l.length - 1;
  tocarNoPalco();
}
function tocarNoPalco() {
  const m = G.movs[G.qual], x = m && m.versoes[G.versao], tela = $('pal-tela'); if (G.toca) G.toca.soltar(); tela.replaceChildren();
  G.toca = x ? x.montar(tela, { numero: G.numero }) : new Base(tela, { numero: G.numero }); G.toca.ritmo(lento()); G.toca.tocar(G.anda);
  $('pal-versoes').innerHTML = m && G.movs.length === 1 && !m.nome ? '' : !m ? `<p>${esc(t('animacoes.parada'))}</p>` : `<div class="an-movs">${G.movs.map((m, i) => `<button data-mov="${i}" class="${i === G.qual ? 'atual' : ''}" aria-pressed="${i === G.qual}">${esc(m.nome)}</button>`).join('')}</div>${m.versoes.length > 1 ? `<div class="an-vers">${m.versoes.map((x, i) => `<button data-versao="${i}" class="${i === G.versao ? 'atual' : ''}" aria-pressed="${i === G.versao}" data-s="${situacaoDaVersao(x)}">${icone(situacaoDaVersao(x))}${esc(x.nome)}</button>`).join('')}</div>` : ''}`;
  desenharMarca(); clearInterval(G.relogio); G.relogio = setInterval(desenharHora, 60); desenharHora();
}
function desenharHora() {
  const d = G.toca.dura(), q = Math.max(1, Math.round(d * QPS)), agora = Math.min(q - 1, Math.floor(G.toca.agora() * QPS + .01));
  $('pal-tempo').max = q - 1; if (document.activeElement !== $('pal-tempo') || G.anda) $('pal-tempo').value = agora;
  $('pal-hora').textContent = t('animacoes.hora', { s: (agora / QPS).toFixed(2).replace('.', ',') }); $('pal-toca').textContent = t(G.anda ? 'animacoes.pausar' : 'animacoes.tocar');
}
const versaoAtual = () => { const m = G.movs[G.qual]; return m && m.versoes[G.versao]; };
function desenharMarca() {
  const x = versaoAtual(), s = x && situacaoDaVersao(x), k = x && marcaDe(x.chave, x.v); document.querySelector('.pal-marca').hidden = !x;
  for (const [id, q] of [['pal-ok', 'ok'], ['pal-refazer', 'refazer']]) { $(id).innerHTML = icone(q) + esc(t(`animacoes.${s === q ? 'selos' : 'marcar'}.${q}`)); $(id).setAttribute('aria-pressed', s === q); }
  $('pal-nota').hidden = s !== 'refazer'; $('pal-nota').value = (k && k.nota) || '';
}
function marcarAtual(s) {
  const x = versaoAtual(); if (!x) return; G.passou = true;
  marcar(x.chave, marcaDe(x.chave, x.v)?.s === s ? null : s, { v: x.v, nota: s === 'refazer' ? $('pal-nota').value.trim() : '' }); // a mesma marca de novo: desfaz
  desenharMarca();
  for (const b of $('pal-versoes').querySelectorAll('[data-versao]')) { const q = situacaoDaVersao(G.movs[G.qual].versoes[+b.dataset.versao]); b.dataset.s = q; b.querySelector('svg').outerHTML = icone(q); }
  if (s === 'refazer' && !$('pal-nota').hidden) $('pal-nota').focus();
}
function pausar(sim = true) { G.anda = !sim; G.toca.tocar(G.anda); desenharHora(); }
function passo(n) { pausar(); const q = Math.max(1, Math.round(G.toca.dura() * QPS)), k = (Math.floor(G.toca.agora() * QPS + .01) + n + q) % q; G.toca.ir(k / QPS); setTimeout(desenharHora, 40); }
function outra(n) { const l = naOrdem(), i = l.findIndex(x => x.a === G.a) + n; if (l[i]) abrirPalco(l[i].a.cod, G.p.placa); }
function fecharPalco() { clearInterval(G.relogio); if (G.toca) G.toca.soltar(); G.toca = null; $('pal-tela').replaceChildren(); if (G.passou) redesenhar(); else for (const c of cenas.values()) andar(c); }
function mudarRitmo() { S.lenta = !S.lenta; for (const b of [$('an-lenta'), $('pal-lenta')]) b.setAttribute('aria-pressed', S.lenta); for (const c of cenas.values()) if (c.toca) c.toca.ritmo(lento()); if (G.toca) G.toca.ritmo(lento()); }

function ligar() {
  const barra = document.querySelector('.an-barra'); // com muitos personagens ela tem várias linhas: ao rolar a página, só a dos controles fica presa no alto
  new ResizeObserver(() => { barra.style.top = `${Math.min(0, $('an-quem').offsetTop - $('an-controles').offsetTop)}px`; }).observe(barra);
  $('an-quem').addEventListener('click', ev => { const b = ev.target.closest('[data-placa]'); if (!b) return; const p = +b.dataset.placa; if (S.fora.has(p)) S.fora.delete(p); else if (presentes().length > 1) S.fora.add(p); redesenhar(); });
  $('an-mostrar').addEventListener('change', ev => { S.mostrar = ev.target.value; redesenhar(); });
  $('an-lenta').addEventListener('click', mudarRitmo); $('pal-lenta').addEventListener('click', mudarRitmo); $('an-copiar').addEventListener('click', copiar);
  $('an-lista').addEventListener('click', ev => {
    const el = ev.target.closest('.an-cena[data-cod]'), c = cenas.get(el), m = ev.target.closest('[data-mov]'); if (!c) return;
    if (m) { const i = +m.dataset.mov, solta = c.presa && c.qual === i; c.presa = !solta; c.qual = i; c.versao = c.movs[i].comeca; montarCena(c); return; } // o mesmo movimento de novo: volta a passar por todos
    if (ev.target.closest('.an-tela')) abrirPalco(c.cod, c.p.placa, c.movs[c.qual] ? c.qual : 0, c.versao);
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
  $('pal-ok').addEventListener('click', () => marcarAtual('ok')); $('pal-refazer').addEventListener('click', () => marcarAtual('refazer'));
  $('pal-nota').addEventListener('input', ev => { const x = versaoAtual(); if (x) marcar(x.chave, 'refazer', { v: x.v, nota: ev.target.value.trim() }); });
  $('pal-antes').addEventListener('click', () => outra(-1)); $('pal-proxima').addEventListener('click', () => outra(1));
  document.addEventListener('keydown', ev => {
    if (!pal.open || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.matches('textarea, input[type="number"]')) return;
    if (ev.target === $('pal-tempo') && ev.key.startsWith('Arrow')) return; // na régua, as setas andam um quadro
    const f = { ArrowLeft: () => outra(-1), ArrowRight: () => outra(1), ' ': () => pausar(G.anda), a: () => marcarAtual('ok'), r: () => marcarAtual('refazer') }[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key];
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
  desenharBarra(); desenharLista(); ligar();
  const alvo = location.hash.length > 1 && $(decodeURIComponent(location.hash.slice(1))); if (alvo) alvo.scrollIntoView();
  window.__animacoes = { S, G, cenas }; // para testes automáticos no navegador
}
iniciar();
