# Quiz SAEP

Quiz de sala para o SAEP do SENAI. O estudante responde com uma placa impressa e indica se tem certeza ou dúvida, e um celular lê a turma inteira pela câmera. A dificuldade de cada questão é medida pela própria turma e gera relatórios por aluno, questão e capacidade.

**Como funciona.** O professor projeta a questão pelo computador. Cada estudante tem uma placa impressa com um código e levanta a placa virada para a letra que escolheu. Um lado da placa significa "tenho certeza"; o outro, "estou em dúvida". O professor passa o celular pela sala, a câmera lê todas as placas e o computador mostra o resultado na hora.

**Por que certeza ou dúvida.** Acertar com certeza vale o dobro; errar com certeza tira pontos. Acertar com dúvida vale os pontos normais; errar com dúvida não tira nada. Assim o estudante aprende a avaliar o que sabe de verdade, e o professor enxerga o excesso de confiança e a insegurança da turma, não só os acertos.

**Dificuldade medida em sala.** Cada questão começa valendo 500 pontos. Com o uso, o app mede a porcentagem de acerto e classifica a questão nos 5 níveis oficiais do SAEP, que valem de 200 a 1000 pontos. O professor não precisa informar nada.

**Relatórios.** No fim da partida, o app gera um PDF com resultados por estudante, por questão, por capacidade SAEP, certeza x acerto, participação e ranking, além de uma planilha CSV. O PDF guarda dentro dele os dados da partida, sem nomes, e pode ser reaberto nas próximas aulas para acompanhar o progresso.

**Privacidade em primeiro lugar.** Sem login, sem cadastro, sem servidor. A lista de nomes fica só no navegador do computador do professor. Durante o escaneamento, o celular do professor recebe os nomes pela conexão cifrada com o computador, só para escrever o nome sobre cada placa; o celular não guarda nada. O app não guarda histórico: ele fica nos arquivos, com o professor.

**Questões à parte.** O app não traz questões. Cada professor abre o próprio banco de questões (arquivo JSON), e o mesmo app serve para qualquer curso ou banco.

Um projeto do selo **Gibiteca Anexa**, de fomento à cultura e à educação.

## Como usar (professor)

A preparação é guiada: uma janela por passo, com a barra de passos no alto (dá para voltar a qualquer passo já feito).

1. **Banco**: abra os PDFs das avaliações do SISBIA (gerados com gabarito; vários do mesmo curso se somam, e as repetidas ficam uma) e a planilha da matriz SAEP do curso (.xls do SISBIA). O PDF de um banco de perguntas próprias também entra, sozinho ou junto. A caixa da matriz mostra qual está em uso (curso e ano) e avisa quando a planilha é de outro ano que o usado nas palavras-chave; para trocar, arraste a planilha nova. Questões com alerta (capacidade incerta, gabarito ou alternativas faltando, fórmula) podem ser resolvidas em **Resolver alertas**, uma por vez; a resolução fica guardada no navegador. A matriz também fica guardada: nas próximas vezes basta o PDF. Tudo entra pela mesma área de soltar arquivos. Quando não há nada para conferir (sem alertas nem avisos), o app segue sozinho para a Turma. Para só experimentar, há o botão **Experimentar com questões de exemplo**.
2. **Turma**: escolha uma turma salva neste computador (o app mostra quem está nela) ou crie uma, em dois momentos: **1 · Escola e curso** (lista de fábrica em `config/escolas.json`) e **2 · Nomes** (cole a lista, um por linha). Nome com mais de duas palavras fica com a primeira e a última ("Mateus de Araújo Silva" → "Mateus Silva"). "Editar turma selecionada" muda os nomes. Também dá para jogar sem lista, só com números de placa. Na turma nova, o curso já vem marcado com o curso do banco aberto.
3. **Já jogou com esta turma?**: abra os PDFs das partidas anteriores, para o app saber a dificuldade de cada questão e montar o resumo. Escolha quais turmas desses relatórios entram nas barras de escolha, no resumo e nas insígnias (a dificuldade usa todos). Na primeira vez, pule.
4. **Resumo da turma** (só aparece com relatório aberto): todas as partidas (insígnias da V3, ranking geral com precisão, evolução dos acertos) e a última partida (números, ranking e as questões em que a turma mais errou).
5. **Configuração do quiz**: já vem pronta; três seções fechadas mostram o resumo do que está valendo, e só abre quem quer mudar. Dentro delas: número de questões (slider que começa no máximo), ordem, prazo e prorrogação (escolha rápida ou −/+), o que aparece na projeção (botões com ícone que acendem), as **rodadas dinâmicas** (todas desligadas no começo; cada uma ligada acontece uma vez, numa questão sorteada, nunca duas na mesma), tema visual (#padrão, #quiz-saep ou #Escolar), sons e os volumes em 3 sliders de mesa de som (música, efeitos de placar, comemoração).
6. **Placas**: a lista de entrega abre num pop-up com duas colunas, #placa e estudante. Toque no número da placa de quem faltou (vira um X vermelho) e clique em **Confirmar lista**. Abre o pop-up do celular: leia o QR code; **Começar partida** acende quando o celular conecta. Sem celular, marque **Escanear com a webcam deste computador**: a webcam lê as placas no escaneamento, sem conexão entre aparelhos (no projetor aparece só uma prévia pequena com o contorno e o nome de quem foi lido).

Rodadas dinâmicas (V4, bônus = metade dos pontos da questão): **O dobro ou nada** (última questão: acertou dobra o total da partida, errou zera), **Consenso** (todos que responderam acertaram = bônus para todos), **Meta da turma** (a turma bate a meta de acertos, 80% por padrão = bônus para todos que responderam), **Contra a maré** (só em questão difícil: menos de 30% acertam = quem acertou ganha o dobro) e **Tudo ou nada** (certeza vale o triplo para mais e para menos; dúvida normal).

No celular, depois de ler o QR code, aparece "Conectando ao computador…" até conectar (com ajuda depois de 10 s); no PC, o QR pulsa enquanto espera.

Na partida, cada questão passa por: **Apresentação** (pontos, dificuldade e capacidade) → **Questão** → **Prorrogação** (se precisar) → **Escaneamento** (conferência final) → **Resultado** → Placar.
O botão grande, a barra de espaço e o botão igual no celular avançam; apertar no celular vale como apertar no PC e muda o estado na hora. **Voltar** desfaz um avanço sem querer: volta uma etapa e guarda o que já foi lido; do Resultado, ele reabre a leitura e refaz a conta dos pontos.
A barra do prazo é um pavio fino: aparece depois do 1º minuto e queima nos 4 minutos seguintes; ao acabar, começa a prorrogação de 1 minuto (pavio mais vermelho). No minuto final o pavio engrossa. **+2 min** (no PC e no celular) soma 2 minutos e enche a barra de novo. O escaneamento não tem tempo: o professor encerra.
No escaneamento, a câmera do celular liga sozinha e mostra o vídeo ao vivo na tela inteira, com o nome sobre cada placa e o resultado dentro dela: ✓ verde = certa, ✗ vermelho = errada, cor lisa = certeza, cor listrada = dúvida (o mesmo código da borda da placa). Em cima fica a contagem; o botão **Faltam N** abre a lista de quem falta. No PC, a turma aparece na faixa de baixo: base vazia com o número = falta ler; boneco em pé = lida. O switch **Mostrar escolhas** no celular (começa desligado) mostra, embaixo de cada alternativa, a barra de quem escolheu cada letra nesta turma (relatórios carregados), um tracinho para outras turmas e outro para outras séries; no Resultado, também a barra desta partida. Se o celular desconectar, o pop-up com o QR code volta na tela do PC e a partida continua.
A engrenagem na partida abre só o que faz sentido mudar no meio do jogo (som, projeção, tempo) e o botão **Encerrar partida**; as mudanças valem na hora.
Insígnias (V3): Medalhinha (cada 1º lugar), 5 pegando fogo (5 certas com certeza seguidas), 10 pegando fogo (10 certas seguidas), Clube dos 100k, e as temporárias (só um estudante por vez, com brilho) Melhor Precisão Coletiva e Estrela Ascendente. Os desenhos estão em `js/icones.js`. As novas aparecem no Resultado; todas aparecem no placar e no pódio.
No fim, o ranking final mostra o pódio (e, em **Ver a turma toda**, a lista completa); baixe o relatório em PDF (com os dados anexados dentro) e a planilha CSV. O nome do arquivo é `relatorio-de-fim-de-partida_<banco>_<turma>_<data>_<hora>`.

## Utilize as suas próprias perguntas (`js/criar.js`)

Na página inicial, a porta **Utilize as suas próprias perguntas** abre o editor em 3 passos: Seu banco, Suas perguntas (com a prévia do projetor) e Salvar e jogar. O rascunho fica salvo neste navegador a cada letra. **Baixar o PDF do banco** gera um PDF para ler e imprimir (visão geral com o que está completo e o que falta, depois cada pergunta por inteiro) com o banco guardado dentro (`quiz-saep-banco.json` anexado, `js/pdf-banco.js`). Para continuar ou jogar depois, abra esse mesmo PDF em "Continuar um banco salvo" ou arraste-o na página inicial. Pergunta incompleta não entra no quiz.

## Gerador de bancos (`gerador/`)

Página do mesmo site: https://gibiteca-anexa.github.io/quiz-saep/gerador/ . O quiz já monta o banco sozinho no passo 1 (mesmo código, `js/gerador/gerar.js`); esta página serve só para baixar o banco em `.json` e guardar no repositório privado. O PDF é lido só no navegador (pdf.js); nada vai para servidor, e o site não traz nenhuma questão.

1. **PDF**: no SISBIA, gere o PDF da avaliação **marcando a opção de gabarito** e abra aqui. Sem gabarito, o gerador avisa e não monta o banco.
2. **Matriz do curso** (só na primeira vez de cada curso): a **planilha da matriz SAEP** do curso, como vem do SISBIA (`.xls`; também aceita `.xlsx`, `.ods` ou a matriz em `.json`). Da planilha saem as capacidades, os conhecimentos e qual conhecimento é de qual capacidade. As palavras-chave vêm de `config/palavras-chave/<curso>.json` (escritas pelo gerador, sem texto do SENAI; hoje só Jogos). Curso sem esse arquivo: palavras tiradas dos textos da planilha, com regra mais rígida e aviso no resumo. Fica no repositório **privado** (a matriz do SAEP é "não publicar"); o navegador guarda para as próximas vezes.
3. **Resumo**: questões lidas, quantas entram, quais ficaram de fora (só código e motivo; o gerador não mostra o texto das perguntas) e as correções automáticas. Botão **Baixar banco (.json)**. O arquivo sai com o selo "uso pessoal" e vai para o repositório privado.

Regras (decididas 17–18/12): questão com imagem, gabarito não encontrado, alternativas faltando ou capacidade incerta é **omitida** (o banco guarda só `omitidas: [{ id, motivo }]`, e o relatório de fim de partida lista). Fórmula em LaTeX também fica de fora. Repetida fica uma. Questão com 5 alternativas perde uma errada por sorteio **repetível** (semente = código da questão), para as letras baterem com o histórico da V3. O código do SISBIA (`SAEP_12345`) fica intacto. O curso usa o mesmo nome da lista de cursos (`config/escolas.json`). Um PDF = um banco.

Formato da matriz (`quiz-saep-matriz`):
```json
{ "formato": "quiz-saep-matriz", "versao_formato": 1, "curso": "Técnico em ...",
  "regra": { "minimo": 2, "vantagem": 1.3 },
  "capacidades": { "C1": { "texto": "...", "conhecimentos": [1, 2], "palavras": ["documentacao"] } },
  "conhecimentos": { "1": { "texto": "...", "palavras": ["planilha*|3", "editor de texto*|4"] } } }
```
Palavra-chave casa a palavra inteira; `*` no fim casa o começo da palavra; `|2` dá peso 2; acento e maiúscula não importam. A capacidade é a de maior pontuação (conhecimentos somados); fica **incerta** se fizer menos que `minimo` ou não passar a segunda colocada em `vantagem` vezes.

## Simulação do quiz (`simulacao/`)

Uma partida de verdade com uma turma de mentira, para ver os bonecos aprovados nas telas do quiz. Abre em `simulacao/`, em `?simular=1` ou pelo botão "Ver no quiz" do Teste de animações. O botão **Próximo** (ou Espaço) faz o papel do professor, e as respostas chegam sozinhas.

- Entram os personagens com animação aprovada (`"ok": true` em `animacoes/pNN/lista.json`). Quem não tem a animação do momento fica parado, e o painel "Quem faz o quê" mostra.
- A partida combinada está no alto de `js/simulacao.js`: uma linha por questão, com a resposta de cada placa e a rodada especial.
- Os vídeos sem fundo ficam em `animacoes/pNN/sem-fundo/` (VP9 com transparência: Chrome, Edge e Firefox).
- Só na simulação: o momento de herói e a ola do +2 min esperam a animação acabar. No quiz, eles duram 2,5 s e 2,3 s.

## Teste de animações (`animacoes/`)

Na página inicial, a placa **Testar animações**, em frente às duas portas, abre a página que mostra todas as animações do storyboard (V6). Cada animação é um cartão, com os personagens que já a fazem lado a lado e, embaixo do nome dela, quem falta. Só entra a animação que o professor aprovou na página do personagem.

- **Só as aprovadas** deixa na tela só o que passou, com ou sem ressalvas. A lista **Mostrar** traz cada avaliação em separado, o que ainda está sem avaliação e o que falta fazer. Clicar em um personagem mostra só ele, e cada outro clicado entra junto.
- Clique em uma animação para ver em tamanho grande, pausar, andar quadro a quadro, ver em câmera lenta e no tamanho do placar. Ao lado ficam a avaliação e o que ela precisa mostrar para estar pronta.
- São quatro avaliações: **Aprovada**, **Aprovada com ressalvas** (comentário: o que ajustar), **Ideia reprovada** (comentário só se quiser) e **Reprovada com ressalva** (comentário: o que mudar). Esta última é o **Refazer** da v6.4: quem marcou antes continua com a marca e o comentário.
- As avaliações ficam guardadas neste navegador. **Copiar o que marquei** junta tudo em um texto para colar na conversa. Se o vídeo muda, a marca dele deixa de valer.
- No teclado, na vista grande: ← e → trocam de animação, espaço pausa, e 1 a 4 dão a avaliação, na ordem dos botões.
- Os vídeos são protótipos. No quiz, cada animação vira uma folha de sprites (`js/sprites.js`). A página fica fora da lista do `sw.js`, que também vai para o celular.
- **Extras**, no fim da página, são ideias aprovadas que ainda não têm momento no storyboard. Cada uma é de um personagem só, e o código leva o número dele: `EX1-p06` é a extra 1 do `#6: Tereza`, e na tela aparece como EX1.
- Personagem novo: uma pasta `animacoes/pNN/` com `lista.json` e os vídeos, e uma linha em `config/animacoes.json`. O código não muda.

## Onde mudar cada coisa (sem mexer no código)

| O quê | Arquivo |
|---|---|
| **Todos os textos da interface e do relatório** (e do gerador, seção `gerador`) | `textos/pt-BR.json` |
| Cores, fontes, molduras, durações das animações | `tema/tema-padrao.css` (#padrão, o que abre com o app), `tema/tema.css` (#quiz-saep, o visual escuro, e a base dos outros) e `tema/tema-escolar.css` (#Escolar, provisório) |
| **Arte dos personagens** (um por placa) | `config/personagens.json` + imagens em `tema/personagens/` (o formato está explicado no próprio arquivo). Sem imagem, a placa aparece como um boneco em branco |
| **Animação dos personagens** (sprites tirados do modelo 3D) | `config/personagens.json`, campo `sprites`: um `tema/personagens/pNN_sprites.json` e as folhas que ele cita (o formato está no alto de `js/sprites.js`; `npm test` confere as medidas e o peso). Quem não tem folhas usa a imagem parada, com o movimento do app |
| **Efeitos do tema de um personagem** (poeira, chama, fumaça, placa de trânsito) | `config/personagens.json`, campo `efeitos`, por situação; os desenhos ficam em `tema/personagens/`. Quem não tem `efeitos` só faz os movimentos comuns |
| **Página de teste das animações**: storyboard e quem aparece | `config/animacoes.json`; o que cada personagem já faz, em `animacoes/pNN/lista.json` |
| Movimento dos bonecos (9 categorias: espera, confirmação, ganho, perda, sequência, conquista, evento, ausência, retrato) | `css/bonecos.css`. Quem tem sprites mexe o próprio corpo, e daqui vem só o que é do palco: a ola, a arrancada do +2 min e o pulinho da comemoração. As alturas usam `--u` (1/64 da largura do boneco), nunca `px`, para valer em qualquer tamanho de tela |
| Colégios, cursos e séries | `config/escolas.json` |
| Palavras-chave do gerador por curso (capacidade automática) | `config/palavras-chave/<curso>.json` |
| Sons de cada momento (arquivos em `tema/sons/`, todos CC0; créditos em `tema/sons/CREDITOS.md`) | `config/sons.json`: caminho do arquivo em `arquivo` |
| Fontes sorteadas para os nomes (#Escolar: 100 fontes do Google Fonts escolhidas pelo professor; licenças em `tema/fontes/licencas/`) | `config/fontes.json` + arquivos em `tema/fontes/` |
| Tempos padrão, tamanho do kit, estado inicial dos botões, rodadas, meta da turma | `config/padrao.json` (o que está marcado PROVISÓRIO ainda não foi decidido) |
| Servidores TURN (o 2º é a reserva: os dois são tentados juntos) | `config/padrao.json`, `servidores_turn` |
| Banco de exemplo (questões fictícias, pode publicar) | `exemplo/banco-exemplo.json` |

## Estrutura do código

- `js/pontuacao.js`: regras de pontos (níveis SAEP 200–1000, sem nível = 500, certeza 2P/−P, dúvida P/0, total para em zero).
- `js/banco.js`: lê e confere o banco JSON; embaralha as alternativas.
- `js/rodadas.js`: sorteio das rodadas dinâmicas (V4).
- `js/webcam.js`: leitura das placas pela webcam do PC (V4), com o mesmo leitor do celular.
- `js/partida.js`: máquina de estados (apresentacao → questao → prorrogacao → escaneamento → resultado) e pontos de cada questão (só números de placa, sem nomes).
- `js/resumo.js`: resumo da turma (medalhas, ranking geral, sequências, precisão, última partida) a partir dos anexos dos PDFs.
- `js/insignias.js`: insígnias da V3 a partir dos anexos dos PDFs + a partida atual.
- `js/escolhas.js`: histórico de escolha por alternativa (esta turma, outras turmas, outras séries).
- `js/som.js` e `js/fontes.js`: pontos de som e fontes sorteadas por estudante.
- `js/bonecos.js`: bonecos das placas (arte de `config/personagens.json` ou boneco em branco), retratos e a plateia da turma. O app move o boneco e recorta o rosto das listas (ou usa `rosto`). Quem tem sprites aparece animado; os outros, com a imagem parada. A figura é separada da base, então um movimento pode levar o boneco para fora dela sem mexer no número.
- `js/sprites.js`: toca as folhas de sprites em `<bn-sprite>` (canvas): qual animação em cada situação, o caminho do pulo, a poeira no chão e a folha reduzida para o tamanho da tela. Só o PC baixa as folhas, as da turma e antes da partida; o celular e o "reduzir movimento" ficam com a imagem parada.
- `js/situacoes.js`: quando um boneco entra em sequência (velocidade de 0 a 5), quando há momento de herói (limites em `config/padrao.json`, `heroi`) e qual é a reação de cada um no Placar.
- `js/obras.js`: o desenho da placa "em obras" da página inicial, que se mexe com o mouse em cima.
- `js/animacoes/`: página de teste das animações. `app-animacoes.js` (cartões, filtro, vista grande), `cenas.js` (toca o vídeo do personagem ou desenha a base, com os mesmos comandos) e `marcas.js` (as quatro avaliações com o comentário, guardadas no navegador, e o que cada opção do filtro mostra). Visual em `css/animacoes.css`.
- `js/simulacao.js` e `css/simulacao.css`: a simulação do quiz. Escolhe a animação de cada situação, toca os vídeos em `<bn-filme>` e aperta os botões do professor. O quiz normal não carrega estes arquivos.
- `js/base/`: a `#0: Base` e as animações dela, desenhadas em canvas (`base.js`, `numero.js`, `brasil.js`, `glifos.js`, `letras.js`, `rodadas.js`, `turma.js`; `dizeres.js` tem o nome e a cor de cada rodada; `ensaio.js` é o boneco que marca o lugar do personagem). Por enquanto, só a página de teste usa.
- `js/icones.js`: ícones do app (celular, webcam, insígnias), no lugar de emojis.
- `js/pavio.js`: barra de tempo em pavio (canvas; respeita "reduzir movimento" e a pausa).
- `js/turma.js`: lista de nomes (salva só no `localStorage` do PC).
- `js/relatorios.js` e `js/pdf.js`: relatórios R1–R7, CSV e PDF com anexo JSON (o anexo não tem nomes: só números de placa, o nome da turma, contagens por questão e, desde a V2, o código de cada resposta por placa e o total; desde a V3, colégio, curso, série, duração da partida e de cada questão e quantos escolheram cada alternativa).
- `js/conexao.js`: PC ↔ celular por WebRTC (Trystero, sinalização por relays Nostr públicos). Leva o estado para o celular, as leituras e os comandos dos botões sincronizados para o PC. `?local=1` testa em duas abas sem rede.
- `js/leitor-core.js`: núcleo do leitor aprovado (OpenCV.js, DICT_4X4_100, ID+50 = dúvida, troca B↔D).
- `js/app-pc.js`, `js/app-celular.js`: telas.
- `js/gerador/`: gerador de bancos. `extrair.js` (linhas e imagens do PDF com o pdf.js), `sisbia.js` (layout do SISBIA: questões, gabarito, dados da avaliação), `capacidade.js` (matriz e palavras-chave), `planilha.js` (matriz a partir da planilha do SISBIA), `montar.js` (regras do banco), `gerar.js` (PDF + matriz → banco, usado pelo passo 1 do quiz e pela página do gerador), `app-gerador.js` (tela do gerador).
- `vendor/`: bibliotecas copiadas para funcionar sem CDN: trystero 0.27.0 (MIT), pdf-lib 1.17.1 (MIT), qrcode-generator 2.0.4 (MIT), @techstark/opencv-js 4.12.0-release.1 (Apache-2.0), pdfjs-dist 6.5.438 legacy (Apache-2.0, em `vendor/pdfjs/`), SheetJS xlsx 0.18.5 core (Apache-2.0, em `vendor/xlsx/`, lê a planilha da matriz).
- `sw.js`: guarda o app no aparelho para abrir sem internet depois da primeira visita.

## Testar

```
npm test                      # lógica, relatórios, PDF e gerador (PDF fictício no layout do SISBIA) (Node 22+)
python3 -m http.server 8080   # depois abra http://localhost:8080/?local=1&teste=1
```
Com `?teste=1` aparece o botão "Leitura simulada" e o link "começar sem celular". Com `?local=1`, o link "Abrir o leitor nesta máquina" abre o celular numa aba do mesmo navegador.

A câmera ao vivo só funciona em HTTPS (GitHub Pages) ou em `localhost`.

## Nunca publicar

Bancos de questões do SISBIA/SAEP, PDFs do SISBIA, matrizes do curso (`quiz-saep-matriz`), PDFs de relatórios (têm nomes) e listas de estudantes. O `.gitignore` já bloqueia `*.pdf`, `*.csv` e pastas `banco*/`.
