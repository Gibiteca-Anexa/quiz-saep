// Guarda os arquivos do app no aparelho para abrir sem internet depois da primeira visita.
// Ao publicar uma versão nova, mude VERSAO para o navegador baixar tudo de novo.
const VERSAO = 'quiz-saep-v3.8-criar-perguntas-2026-12-18';
const ARQUIVOS = [
  './', 'index.html', 'celular.html', 'manifest.webmanifest',
  'css/app.css', 'tema/tema.css', 'tema/tema-escolar.css', 'textos/pt-BR.json', 'config/padrao.json',
  'config/escolas.json', 'config/cursos.json', 'config/sons.json', 'config/fontes.json',
  'js/app-pc.js', 'js/app-celular.js', 'js/textos.js', 'js/banco.js', 'js/pontuacao.js', 'js/partida.js',
  'js/turma.js', 'js/resumo.js', 'js/pavio.js', 'js/relatorios.js', 'js/pdf.js', 'js/conexao.js', 'js/leitor-core.js',
  'js/som.js', 'js/fontes.js', 'js/insignias.js', 'js/escolhas.js', 'js/criar.js',
  'vendor/trystero.mjs', 'vendor/pdf-lib.mjs', 'vendor/qrcode.mjs', 'vendor/opencv.js',
  'tema/icones/ampulheta.svg', 'tema/icones/relogio.svg', 'tema/icones/podio.svg', 'tema/icones/olho-fechado.svg', 'tema/icones/icone.svg',
  'exemplo/banco-exemplo.json',
  'gerador/', 'gerador/index.html', 'css/gerador.css',
  'js/gerador/app-gerador.js', 'js/gerador/extrair.js', 'js/gerador/sisbia.js', 'js/gerador/capacidade.js', 'js/gerador/montar.js', 'js/gerador/planilha.js', 'js/gerador/gerar.js',
  'vendor/xlsx/xlsx.core.min.js',
  'config/palavras-chave/especializacao-tecnica-em-manutencao-mecanica-de-hidreletricas.json',
  'config/palavras-chave/tecnico-em-acucar-e-alcool.json',
  'config/palavras-chave/tecnico-em-administracao.json',
  'config/palavras-chave/tecnico-em-alimentos.json',
  'config/palavras-chave/tecnico-em-automacao-industrial.json',
  'config/palavras-chave/tecnico-em-biotecnologia.json',
  'config/palavras-chave/tecnico-em-celulose-e-papel.json',
  'config/palavras-chave/tecnico-em-ceramica.json',
  'config/palavras-chave/tecnico-em-ciberseguranca.json',
  'config/palavras-chave/tecnico-em-cibersistemas-para-automacao.json',
  'config/palavras-chave/tecnico-em-comunicacao-visual.json',
  'config/palavras-chave/tecnico-em-confeitaria.json',
  'config/palavras-chave/tecnico-em-controle-ambiental.json',
  'config/palavras-chave/tecnico-em-desenvolvimento-de-sistemas.json',
  'config/palavras-chave/tecnico-em-design-de-calcados.json',
  'config/palavras-chave/tecnico-em-design-grafico.json',
  'config/palavras-chave/tecnico-em-edificacoes.json',
  'config/palavras-chave/tecnico-em-eletroeletronica.json',
  'config/palavras-chave/tecnico-em-eletromecanica.json',
  'config/palavras-chave/tecnico-em-eletronica.json',
  'config/palavras-chave/tecnico-em-eletrotecnica.json',
  'config/palavras-chave/tecnico-em-fabricacao-mecanica.json',
  'config/palavras-chave/tecnico-em-impressao-offset.json',
  'config/palavras-chave/tecnico-em-informatica-para-internet.json',
  'config/palavras-chave/tecnico-em-informatica.json',
  'config/palavras-chave/tecnico-em-instrumentacao-industrial.json',
  'config/palavras-chave/tecnico-em-internet-das-coisas-iot.json',
  'config/palavras-chave/tecnico-em-logistica.json',
  'config/palavras-chave/tecnico-em-manutencao-automotiva.json',
  'config/palavras-chave/tecnico-em-manutencao-de-maquinas-industriais.json',
  'config/palavras-chave/tecnico-em-manutencao-e-suporte-em-informatica.json',
  'config/palavras-chave/tecnico-em-mecanica-de-precisao.json',
  'config/palavras-chave/tecnico-em-mecanica.json',
  'config/palavras-chave/tecnico-em-mecatronica.json',
  'config/palavras-chave/tecnico-em-programacao-de-jogos-digitais.json',
  'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs',
];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Rede primeiro (pega a versão nova se houver internet); sem internet, usa a cópia guardada.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSAO).then(ca => ca.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
