// Criar perguntas (aprovado 18/12, protótipo da conversa "Planejar criação de perguntas próprias").
// O professor escreve as próprias perguntas, em 3 passos: Seu banco → Suas perguntas (com o editor) → Salvar e jogar.
// O rascunho fica só neste navegador (localStorage). O arquivo .json usa o mesmo formato do banco do quiz.
// Textos em textos/pt-BR.json, seção "criar".
import { t } from './textos.js';
import * as Gerador from './gerador/gerar.js';
import { classificar } from './gerador/capacidade.js';

const LETRAS = ['A', 'B', 'C', 'D'];
const CHAVE = 'quizSaep.criar.rascunho';
const CAPS_SEM_MATRIZ = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10'];
const PASSOS = ['banco', 'perguntas', 'salvar'];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sortearMarca = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let m = ''; for (let i = 0; i < 3; i++) m += c[Math.floor(Math.random() * c.length)]; return m; };
const limparMarca = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

// Prefixo do código: iniciais do curso sem "Técnico em" ("Programação de Jogos Digitais" → PJD); curso de uma palavra → 3 letras.
export function prefixoDe(curso) {
  const nome = String(curso || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(especializacao tecnica|tecnico)\s+(em|de)\s+/i, '');
  const pal = nome.split(/[\s-]+/).filter(p => p && !/^(em|de|da|do|das|dos|e|para|a|o)$/i.test(p));
  const ini = pal.map(p => p[0]).join('').toUpperCase().replace(/[^A-Z]/g, '');
  if (ini.length >= 2) return ini.slice(0, 4);
  return (pal[0] || 'BAN').slice(0, 3).toUpperCase();
}

let C = null;          // { cursos, rioVerde, aoJogar, toast }
let S = { passo: 1, banco: null, editando: null, modo: '', novo: null, msg: '', armado: null };

const codigo = (b, n) => `${b.prefixo}-${b.marca}-${String(n).padStart(4, '0')}`;
function salvar() { try { if (S.banco) localStorage.setItem(CHAVE, JSON.stringify(S.banco)); } catch (e) { /* sem espaço: segue na memória */ } }
function rascunho() { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch (e) { return null; } }

// ---- Matriz do curso (a mesma guardada pelo Importar do SISBIA) ----
function matriz() { return S.banco && !S.banco.semMatriz ? Gerador.matrizDoCurso(S.banco.curso) : null; }
function capacidadesDoBanco() {
  const m = matriz();
  if (m) return Object.fromEntries(Object.entries(m.capacidades).map(([k, v]) => [k, v.texto]));
  return Object.fromEntries(CAPS_SEM_MATRIZ.map(k => [k, '']));
}
function detectar(q) {
  const m = matriz(); if (!m) return null;
  try { return classificar({ ...q, gabarito: q.gabarito || 'A' }, m).capacidade; } catch (e) { return null; }
}
const capFinal = q => q.capacidade_manual || detectar(q);

function problemas(q) {
  const p = [];
  if (!q.comando.trim()) p.push(t('criar.erros.semComando'));
  const vazias = LETRAS.filter(l => !q.alternativas[l].trim());
  if (vazias.length) p.push(t('criar.erros.semAlternativa', { letras: vazias.join(', ') }));
  if (!q.gabarito) p.push(t('criar.erros.semGabarito'));
  const txt = LETRAS.map(l => q.alternativas[l].trim().toLowerCase()).filter(Boolean);
  if (new Set(txt).size < txt.length) p.push(t('criar.erros.repetidas'));
  if (!capFinal(q)) p.push(t('criar.erros.semCapacidade'));
  return p;
}
const novaQ = b => ({ id: codigo(b, b.proximo++), contexto: '', comando: '', alternativas: { A: '', B: '', C: '', D: '' }, gabarito: '', imagem: '', fonte: t('criar.autoriaPropria'), obs: '', capacidade_manual: '' });

// ---- Abrir a tela ----
// arquivo (opcional): PDF do banco arrastado na página inicial; abre direto nas perguntas dele.
export async function abrirCriar(opcoes, arquivo) {
  C = opcoes;
  if (arquivo) { S.banco = null; S.editando = null; S.passo = 1; S.modo = ''; desenhar(); await abrirArquivo(arquivo); return; }
  if (!S.banco) { S.passo = 1; S.modo = ''; }
  desenhar();
}

function desenharPassos() {
  $('c-passos').innerHTML = PASSOS.map((k, i) => {
    const n = i + 1, cls = n === S.passo ? 'atual' : (S.banco && n < S.passo ? 'pronto' : '');
    return (i ? '<span class="passo-liga" aria-hidden="true"></span>' : '') +
      `<button class="passo-pilula ${cls}" data-c-passo="${n}" ${n === 1 || S.banco ? '' : 'disabled'} ${n === S.passo ? 'aria-current="step"' : ''}><span class="passo-n">${n}</span><span>${esc(t('criar.passos.' + k))}</span></button>`;
  }).join('');
  $('c-sub').textContent = S.banco ? t('criar.subBanco', { titulo: S.banco.titulo || t('criar.semTitulo') }) : t('app.nome');
}

function desenhar() {
  desenharPassos();
  const j = $('c-janela');
  j.classList.toggle('larga', !!S.editando || S.passo === 2);
  if (S.editando) desenharEditor(j);
  else if (S.passo === 1) desenharBanco(j);
  else if (S.passo === 2) desenharLista(j);
  else desenharSalvar(j);
  j.classList.remove('entrando'); void j.offsetWidth; j.classList.add('entrando');
}
const cabPasso = n => `<p class="janela-passo">${esc(t('preparar.passo', { n, total: 3 }))}</p>`;

// ---- Passo 1: Seu banco ----
function desenharBanco(j) {
  if (S.modo === 'novo') return desenharNovo(j);
  if (S.banco) {
    const b = S.banco;
    j.innerHTML = cabPasso(1) + `<div class="passo">
      <h2>${esc(t('criar.banco.titulo'))}</h2>
      <div class="caixa"><h3>${esc(b.titulo || t('criar.semTitulo'))}</h3>
        <p class="explica">${esc(t('criar.banco.info', { curso: b.curso, n: b.questoes.length }))}</p>
        ${b.jogado ? `<p class="explica">${esc(t('criar.banco.marcaFixa', { marca: b.marca }))}</p>` :
          `<div class="campo">${esc(t('criar.novo.marca'))}<span class="dica">${esc(t('criar.banco.marcaTrocar'))}</span>
            <div class="marca-linha"><input type="text" id="cb-marca" maxlength="4" value="${esc(b.marca)}" aria-label="${esc(t('criar.novo.marca'))}"><button class="btn fino" id="cb-marca-ok">${esc(t('criar.banco.aplicarMarca'))}</button></div></div>`}
      </div>
      ${caixaMatriz()}
      <p class="aviso" id="cb-erro"></p>
      <button class="btn pri grande" id="cb-seguir">${esc(t('preparar.continuar'))}</button>
      <button class="link" id="cb-outro">${esc(t('criar.banco.outro'))}</button></div>`;
    $('cb-seguir').onclick = () => { S.passo = 2; desenhar(); };
    $('cb-outro').onclick = () => { S.banco = null; S.modo = ''; desenhar(); };
    if ($('cb-marca-ok')) $('cb-marca-ok').onclick = () => {
      const m = limparMarca($('cb-marca').value);
      if (m.length < 2) { $('cb-erro').textContent = t('criar.erros.marcaCurta'); return; }
      const antiga = `${b.prefixo}-${b.marca}-`;
      b.marca = m;
      for (const q of b.questoes) if (q.id.startsWith(antiga)) q.id = `${b.prefixo}-${m}-` + q.id.slice(antiga.length);
      salvar(); C.toast(t('criar.banco.marcaTrocada', { marca: m })); desenhar();
    };
    ligarMatriz();
    return;
  }
  const r = rascunho();
  j.innerHTML = cabPasso(1) + `<div class="passo">
    <h2>${esc(t('criar.banco.tituloEscolha'))}</h2>
    <p class="explica">${esc(t('criar.banco.ajuda'))}</p>
    <div class="escolha">
      ${r ? `<button class="btn pri" id="cb-rasc">${esc(t('criar.banco.continuarRascunho', { titulo: r.titulo || t('criar.semTitulo'), n: (r.questoes || []).length }))}</button>` : ''}
      <button class="btn ${r ? '' : 'pri'}" id="cb-novo">${esc(t('criar.banco.novo'))}</button>
      <label class="btn">${esc(t('criar.banco.abrirPdf'))}<input type="file" id="cb-json" accept=".pdf,application/pdf,.json,application/json" hidden></label>
    </div>
    <p class="aviso" id="cb-erro"></p></div>`;
  if (r) $('cb-rasc').onclick = () => { S.banco = r; S.modo = ''; S.passo = 2; desenhar(); };
  $('cb-novo').onclick = () => { S.modo = 'novo'; S.novo = { titulo: '', curso: C.rioVerde[0] || C.cursos[0] || '', marca: sortearMarca() }; desenhar(); };
  $('cb-json').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    await abrirArquivo(f);
  };
}
// Abre um banco salvo: o PDF do banco (com o .json guardado dentro) ou, por compatibilidade, o próprio .json.
async function abrirArquivo(f) {
  try {
    let d;
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
      const { lerPdfBanco } = await import('./pdf-banco.js');
      d = await lerPdfBanco(new Uint8Array(await f.arrayBuffer()));
    } else d = JSON.parse(await f.text());
    abrirJson(d);
    C.toast(t('criar.banco.aberto', { titulo: S.banco.titulo || t('criar.semTitulo') }));
  } catch (err) {
    if ($('cb-erro')) $('cb-erro').textContent = t(err.chave || 'criar.erros.jsonInvalido');
    else C.toast(t(err.chave || 'criar.erros.jsonInvalido'), 6000);
  }
}
function abrirJson(d) {
  if (!d || d.formato !== 'quiz-saep-banco' || !Array.isArray(d.questoes)) throw Object.assign(new Error('json'), { chave: 'criar.erros.jsonInvalido' });
  const info = d.banco || {};
  // Decidido 18/12: aqui só entram bancos de perguntas próprias; banco do SISBIA (uso pessoal) é recusado.
  if (info.uso_pessoal) throw Object.assign(new Error('json'), { chave: 'criar.erros.jsonSisbia' });
  const curso = info.curso || C.cursos[0] || '';
  const prefixo = info.prefixo || prefixoDe(curso), marca = info.marca || sortearMarca();
  const maiorNum = Math.max(0, ...d.questoes.map(q => +(String(q.id || '').match(/(\d+)$/) || [0, 0])[1]));
  S.banco = {
    titulo: info.titulo || '', curso, prefixo, marca, jogado: !!info.jogado, semMatriz: false,
    proximo: Math.max(info.proximo_numero || 1, maiorNum + 1),
    questoes: d.questoes.map(q => ({
      id: String(q.id || ''), contexto: q.contexto || '', comando: q.comando || '', gabarito: q.gabarito || '',
      alternativas: { A: '', B: '', C: '', D: '', ...(q.alternativas || {}) }, imagem: q.imagem || '', fonte: q.fonte || t('criar.autoriaPropria'), obs: q.obs || '',
      capacidade_manual: q.capacidade_manual ? (q.capacidade || '') : '',
    })),
  };
  for (const q of S.banco.questoes) if (!q.id) q.id = codigo(S.banco, S.banco.proximo++);
  S.modo = ''; salvar(); S.passo = 2; desenhar();
}
function opcoesCursos(sel) {
  const outros = C.cursos.filter(c => !C.rioVerde.includes(c));
  const op = c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`;
  return `<optgroup label="${esc(t('criar.novo.cursosRioVerde'))}">${C.rioVerde.map(op).join('')}</optgroup><optgroup label="${esc(t('turma.cursosOutros'))}">${outros.map(op).join('')}</optgroup>`;
}
function desenharNovo(j) {
  const n = S.novo;
  j.innerHTML = cabPasso(1) + `<div class="passo">
    <h2>${esc(t('criar.novo.titulo'))}</h2>
    <label class="campo">${esc(t('criar.novo.tituloBanco'))}<input type="text" id="cn-titulo" value="${esc(n.titulo)}" placeholder="${esc(t('criar.novo.tituloExemplo'))}"></label>
    <label class="campo">${esc(t('turma.curso'))}<select id="cn-curso">${opcoesCursos(n.curso)}</select></label>
    <div class="campo">${esc(t('criar.novo.marca'))}
      <span class="dica">${esc(t('criar.novo.marcaAjuda'))}</span>
      <div class="marca-linha"><input type="text" id="cn-marca" maxlength="4" value="${esc(n.marca)}" aria-label="${esc(t('criar.novo.marca'))}"><button class="btn fino" id="cn-sortear">${esc(t('criar.novo.sortear'))}</button>
      <span>${esc(t('criar.novo.codigos'))} <span class="codigo-exemplo" id="cn-ex"></span></span></div></div>
    <p class="aviso" id="cn-erro"></p>
    <button class="btn pri grande" id="cn-criar">${esc(t('criar.novo.criar'))}</button>
    <button class="link" id="cn-voltar">${esc(t('criar.voltar'))}</button></div>`;
  const atual = () => { n.titulo = $('cn-titulo').value; n.curso = $('cn-curso').value; n.marca = limparMarca($('cn-marca').value); $('cn-ex').textContent = `${prefixoDe(n.curso)}-${n.marca || '???'}-0001, …`; };
  for (const id of ['cn-titulo', 'cn-curso', 'cn-marca']) $(id).addEventListener('input', atual);
  $('cn-sortear').onclick = () => { n.marca = sortearMarca(); $('cn-marca').value = n.marca; atual(); };
  $('cn-voltar').onclick = () => { S.modo = ''; desenhar(); };
  $('cn-criar').onclick = () => {
    atual();
    if (!n.titulo.trim()) { $('cn-erro').textContent = t('criar.erros.semTitulo'); $('cn-titulo').focus(); return; }
    if (n.marca.length < 2) { $('cn-erro').textContent = t('criar.erros.marcaCurta'); $('cn-marca').focus(); return; }
    S.banco = { titulo: n.titulo.trim(), curso: n.curso, prefixo: prefixoDe(n.curso), marca: n.marca, proximo: 1, jogado: false, semMatriz: false, questoes: [] };
    S.modo = ''; salvar(); desenhar(); // fica no passo 1 para resolver a planilha da matriz
  };
  atual();
}
function caixaMatriz() {
  const b = S.banco, m = Gerador.matrizDoCurso(b.curso);
  if (b.semMatriz) return `<div class="caixa"><h3>${esc(t('criar.matriz.titulo'))}</h3><p class="explica">${esc(t('criar.matriz.semMatriz'))}</p>
    ${m ? `<button class="btn fino" id="cm-usar">${esc(t('criar.matriz.usarGuardada'))}</button>` : abrirPlanilha()}</div>`;
  if (m) return `<div class="caixa"><h3>${esc(t('criar.matriz.titulo'))}</h3><p class="explica">${esc(t('criar.matriz.guardada'))}</p></div>`;
  return `<div class="caixa"><h3>${esc(t('criar.matriz.titulo'))}</h3><p class="explica">${esc(t('criar.matriz.pedir', { curso: b.curso }))}</p>
    ${abrirPlanilha()}<button class="btn fino" id="cm-sem">${esc(t('criar.matriz.seguirSem'))}</button></div>`;
}
const abrirPlanilha = () => `<label class="btn fino">${esc(t('gerador.matriz.abrir'))}<input type="file" id="cm-planilha" accept=".xls,.xlsx,.ods,.json,application/json,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>`;
function ligarMatriz() {
  if ($('cm-sem')) $('cm-sem').onclick = () => { S.banco.semMatriz = true; salvar(); desenhar(); };
  if ($('cm-usar')) $('cm-usar').onclick = () => { S.banco.semMatriz = false; salvar(); desenhar(); };
  if ($('cm-planilha')) $('cm-planilha').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const m = await Gerador.lerArquivoDeMatriz(f, C.cursos);
      Gerador.guardarMatriz(m, C.cursos);
      if (!Gerador.matrizDoCurso(S.banco.curso)) { $('cb-erro').textContent = t('gerador.erros.matrizOutroCurso', { matriz: m.curso, curso: S.banco.curso }); return; }
      S.banco.semMatriz = false; salvar(); C.toast(t('gerador.matriz.guardada', { curso: S.banco.curso })); desenhar();
    } catch (err) { $('cb-erro').textContent = t(err.chave || 'gerador.erros.matrizFormato'); }
  };
}

// ---- Passo 2: Suas perguntas ----
function desenharLista(j) {
  const b = S.banco;
  const itens = b.questoes.map((q, i) => {
    const p = problemas(q), cap = capFinal(q);
    const capTxt = cap ? t(q.capacidade_manual ? 'criar.lista.capEscolhida' : 'criar.lista.capDetectada', { cap }) : t('criar.lista.semCap');
    return `<li><span class="cod">${esc(q.id)}</span><span class="cmd">${q.comando.trim() ? esc(q.comando) : `<i>${esc(t('criar.lista.semComando'))}</i>`}</span>
      <span class="meta">${p.length ? `<span class="estado falta">${esc(t('criar.lista.falta'))}</span>` : `<span class="estado ok">${esc(t('criar.lista.completa'))}</span>`} · ${esc(capTxt)}</span>
      <span class="acoes"><button class="btn" data-ed="${i}">${esc(t('criar.lista.editar'))}</button><button class="btn" data-dup="${i}">${esc(t('criar.lista.duplicar'))}</button><button class="btn" data-ap="${i}">${esc(t(S.armado === i ? 'geral.cliqueDeNovo' : 'criar.lista.apagar'))}</button></span></li>`;
  }).join('');
  j.innerHTML = cabPasso(2) + `<div class="passo">
    <h2>${esc(t('criar.lista.titulo'))}</h2>
    ${b.questoes.length ? `<ul class="lista-q">${itens}</ul>` : `<p class="vazio">${esc(t('criar.lista.vazia'))}</p>`}
    <p class="aviso">${esc(S.msg)}</p>
    <button class="btn pri grande" id="cl-nova">${esc(t('criar.lista.nova'))}</button>
    ${b.questoes.length ? `<button class="link" id="cl-ir3">${esc(t('criar.lista.terminei'))}</button>` : ''}</div>`;
  S.msg = '';
  $('cl-nova').onclick = () => { const q = novaQ(b); b.questoes.push(q); salvar(); S.editando = q; desenhar(); };
  if ($('cl-ir3')) $('cl-ir3').onclick = () => { S.passo = 3; desenhar(); };
  j.querySelectorAll('[data-ed]').forEach(x => x.onclick = () => { S.editando = b.questoes[+x.dataset.ed]; desenhar(); });
  // Duplicar = código novo (decidido 18/12); o número de uma pergunta apagada nunca é reaproveitado.
  j.querySelectorAll('[data-dup]').forEach(x => x.onclick = () => {
    const i = +x.dataset.dup, c = JSON.parse(JSON.stringify(b.questoes[i])); c.id = codigo(b, b.proximo++);
    b.questoes.splice(i + 1, 0, c); salvar(); S.msg = t('criar.lista.duplicada', { id: c.id }); desenhar();
  });
  j.querySelectorAll('[data-ap]').forEach(x => x.onclick = () => {
    const i = +x.dataset.ap;
    if (S.armado !== i) { S.armado = i; desenhar(); setTimeout(() => { if (S.armado === i) { S.armado = null; if (S.passo === 2 && !S.editando) desenhar(); } }, 4000); return; }
    const [q] = b.questoes.splice(i, 1); S.armado = null; salvar(); S.msg = t('criar.lista.apagada', { id: q.id }); desenhar();
  });
}

// ---- Escrever uma pergunta (editor com prévia do projetor) ----
function desenharEditor(j) {
  const q = S.editando, b = S.banco, caps = capacidadesDoBanco(), semM = !matriz();
  j.innerHTML = `<p class="janela-passo">${esc(t('preparar.passo', { n: 2, total: 3 }))} · ${esc(q.id)}</p>
    <div class="editor">
      <div class="passo">
        <h2>${esc(t('criar.editor.titulo'))}</h2>
        <label class="campo">${esc(t('criar.editor.contexto'))} <span class="dica">${esc(t('criar.editor.contextoAjuda'))}</span><textarea id="e-contexto" rows="3">${esc(q.contexto)}</textarea></label>
        <label class="campo">${esc(t('criar.editor.comando'))} <span class="dica">${esc(t('criar.editor.comandoAjuda'))}</span><textarea id="e-comando" rows="2">${esc(q.comando)}</textarea></label>
        <div class="campo">${esc(t('criar.editor.alternativas'))} <span class="dica">${esc(t('criar.editor.alternativasAjuda'))}</span>
          <div class="alts-form">${LETRAS.map(l => `<div class="alt-form ${q.gabarito === l ? 'correta' : ''}" id="af-${l}">
            <label class="marcar ${l}" title="${esc(t('criar.editor.marcarCorreta', { letra: l }))}">${l}<input type="radio" name="gab" value="${l}" ${q.gabarito === l ? 'checked' : ''} aria-label="${esc(t('criar.editor.marcarCorreta', { letra: l }))}"></label>
            <input type="text" id="e-alt-${l}" value="${esc(q.alternativas[l])}" aria-label="${esc(t('criar.editor.textoAlternativa', { letra: l }))}"></div>`).join('')}</div></div>
        <div class="campo">${esc(t('criar.editor.imagem'))} <span class="dica">${esc(t('criar.editor.imagemAjuda'))}</span>
          <div class="img-linha"><label class="btn fino">${esc(t(q.imagem ? 'criar.editor.trocarImagem' : 'criar.editor.escolherImagem'))}<input type="file" id="e-img" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>${q.imagem ? `<button class="btn fino" id="e-img-tirar">${esc(t('criar.editor.tirarImagem'))}</button>` : ''}</div></div>
        <div class="campo cap-detectada">${esc(t('criar.editor.capacidade'))}
          <span class="det" id="e-det"></span>
          <select id="e-cap"><option value="">${esc(t(semM ? 'criar.editor.escolhaCap' : 'criar.editor.usarDetectada'))}</option>${Object.entries(caps).map(([k, v]) => `<option value="${esc(k)}" ${q.capacidade_manual === k ? 'selected' : ''}>${esc(semM ? k : t('criar.editor.trocarPara', { cap: k, texto: v }))}</option>`).join('')}</select></div>
        <label class="campo">${esc(t('criar.editor.fonte'))}<input type="text" id="e-fonte" value="${esc(q.fonte)}"></label>
        <label class="campo">${esc(t('criar.editor.obs'))} <span class="dica">${esc(t('criar.editor.obsAjuda'))}</span><input type="text" id="e-obs" value="${esc(q.obs)}"></label>
        <ul class="erros" id="e-erros"></ul>
        <div class="linha-botoes"><button class="btn pri grande" id="e-pronto">${esc(t('criar.editor.pronto'))}</button><button class="btn" id="e-outra">${esc(t('criar.editor.outra'))}</button></div>
        <p class="explica suave">${esc(t('criar.editor.salvoSozinho'))}</p>
      </div>
      <div class="previa"><p class="previa-rotulo">${esc(t('criar.editor.previa'))}</p>
        <div class="quadro" data-fase="questao"><div class="quadro-cab"><span class="q-num">${esc(t('criar.editor.previaQuestao'))}</span><span class="q-valor selo-pontos">500 pts</span></div>
        <div class="quadro-corpo" id="pv"></div></div></div>
    </div>`;
  const ler = () => {
    q.contexto = $('e-contexto').value; q.comando = $('e-comando').value; q.fonte = $('e-fonte').value; q.obs = $('e-obs').value; q.capacidade_manual = $('e-cap').value;
    for (const l of LETRAS) q.alternativas[l] = $('e-alt-' + l).value;
    const g = j.querySelector('input[name=gab]:checked'); q.gabarito = g ? g.value : '';
    for (const l of LETRAS) $('af-' + l).classList.toggle('correta', q.gabarito === l);
    salvar(); previa();
  };
  const previa = () => {
    const det = detectar(q);
    $('e-det').textContent = semM ? t('criar.editor.detSemMatriz') : det ? t('criar.editor.detectada', { cap: det, texto: caps[det] || '' }) : t('criar.editor.naoDetectada');
    const v = (s, f) => s.trim() ? esc(s) : `<span class="vazio-txt">${esc(f)}</span>`;
    $('pv').innerHTML = (q.contexto.trim() ? `<p class="q-contexto">${esc(q.contexto)}</p>` : '') + (q.imagem ? `<img class="q-imagem" src="${q.imagem}" alt="">` : '') +
      `<p class="q-comando">${v(q.comando, t('criar.editor.previaComando'))}</p><ol class="alternativas">${LETRAS.map(l => `<li data-letra="${l}"><span class="letra">${l}</span><span class="texto">${v(q.alternativas[l], t('criar.editor.previaAlternativa', { letra: l }))}</span></li>`).join('')}</ol>`;
    $('e-erros').innerHTML = problemas(q).map(p => `<li>${esc(p)}</li>`).join('');
  };
  j.querySelectorAll('input,textarea,select').forEach(x => { if (x.type !== 'file') x.addEventListener('input', ler); });
  j.querySelectorAll('input[name=gab]').forEach(x => x.addEventListener('change', ler));
  // Imagem: reduzida para até 1200 px e guardada dentro do arquivo (data URL).
  $('e-img').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const img = new Image(); img.src = URL.createObjectURL(f); await img.decode();
      const k = Math.min(1, 1200 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(img.src);
      q.imagem = cv.toDataURL('image/jpeg', 0.85); salvar(); desenhar();
    } catch (err) { C.toast(t('criar.erros.imagem')); }
  };
  if ($('e-img-tirar')) $('e-img-tirar').onclick = () => { q.imagem = ''; salvar(); desenhar(); };
  $('e-pronto').onclick = () => { S.editando = null; desenhar(); };
  $('e-outra').onclick = () => { const n = novaQ(b); b.questoes.push(n); salvar(); S.editando = n; desenhar(); $('e-comando').focus(); };
  previa();
}

// ---- Passo 3: Salvar e jogar ----
export function montarJson(b = S.banco) {
  const caps = capacidadesDoBanco(), m = matriz();
  const usadas = new Set(b.questoes.map(capFinal).filter(Boolean));
  return {
    formato: 'quiz-saep-banco', versao_formato: 1,
    banco: { titulo: b.titulo, curso: b.curso, matriz: m ? String(m.versao ?? '') : '', versao: 1, autoria: 'propria', prefixo: b.prefixo, marca: b.marca, proximo_numero: b.proximo, jogado: !!b.jogado },
    pontos_por_nivel: { muito_facil: 200, facil: 400, media: 600, dificil: 800, muito_dificil: 1000, sem_nivel: 500, minimo_respostas: 10 },
    capacidades: Object.fromEntries(Object.entries(caps).filter(([k]) => usadas.has(k))),
    questoes: b.questoes.map(q => {
      const o = { id: q.id, capacidade: capFinal(q) || '', conhecimentos: [], contexto: q.contexto, comando: q.comando, alternativas: q.alternativas, gabarito: q.gabarito, fonte: q.fonte };
      if (q.imagem) o.imagem = q.imagem;
      if (q.obs) o.obs = q.obs;
      if (q.capacidade_manual) o.capacidade_manual = true;
      if (problemas(q).length) o.rascunho = true; // incompleta: fica no arquivo, mas não entra no quiz
      return o;
    }),
  };
}
function nomeArquivo(b) {
  const s = String(b.titulo || 'banco').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'banco';
  return `${s}.pdf`;
}
// Cores do PDF tiradas do tema (como no relatório).
function coresPdf() {
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  const hex = x => /^#[0-9a-f]{6}$/i.test(x) ? x : undefined;
  return { texto: hex(v('--pdf-texto')), titulo: hex(v('--pdf-titulo')), linha: hex(v('--pdf-linha')), fundoCab: hex(v('--pdf-fundo-cabecalho')) };
}
async function baixarPdf(b) {
  const { gerarPdfBanco } = await import('./pdf-banco.js');
  const json = montarJson(b);
  const porId = new Map(b.questoes.map(q => [q.id, q]));
  const bytes = await gerarPdfBanco(json, { t, faltas: q => problemas(porId.get(q.id)), cores: coresPdf() });
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a'); a.href = url; a.download = nomeArquivo(b); document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  C.toast(t('criar.salvar.baixado', { arquivo: nomeArquivo(b) }), 6000);
}
function desenharSalvar(j) {
  const b = S.banco, ok = b.questoes.filter(q => !problemas(q).length).length, rasc = b.questoes.length - ok;
  j.innerHTML = cabPasso(3) + `<div class="passo">
    <h2>${esc(t('criar.salvar.titulo'))}</h2>
    <div class="resumo-num"><div><b>${ok}</b>${esc(t('criar.salvar.completas'))}</div><div><b>${rasc}</b>${esc(t('criar.salvar.rascunhos'))}</div></div>
    <button class="btn pri grande" id="cs-jogar" ${ok ? '' : 'disabled'}>${esc(t('criar.salvar.jogar'))}</button>
    <button class="btn" id="cs-baixar">${esc(t('criar.salvar.baixar'))}</button>
    <p class="explica">${esc(t('criar.salvar.ajuda'))}</p>
    <button class="link" id="cs-voltar">${esc(t('criar.salvar.voltar'))}</button></div>`;
  $('cs-baixar').onclick = async () => {
    const bt = $('cs-baixar'); bt.disabled = true;
    try { await baixarPdf(b); } catch (e) { console.error(e); C.toast(t('criar.erros.pdfGerar'), 6000); } finally { bt.disabled = false; }
  };
  // Jogar fixa a marca do banco (decidido 18/12: trocável só até o banco ser jogado).
  $('cs-jogar').onclick = () => { b.jogado = true; salvar(); C.aoJogar(JSON.stringify(montarJson())); };
  $('cs-voltar').onclick = () => { S.passo = 2; desenhar(); };
}

export function ligarCriar() {
  $('c-passos').addEventListener('click', e => {
    const b = e.target.closest('[data-c-passo]'); if (!b || b.disabled) return;
    S.editando = null; S.modo = ''; S.passo = +b.dataset.cPasso; desenhar();
  });
}
