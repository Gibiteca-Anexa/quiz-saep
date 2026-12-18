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

1. **Banco**: escolha o arquivo `.json` do banco de questões (ou use o banco de exemplo).
2. **Turma**: escolha uma turma salva neste computador (o app mostra quem está nela) ou cole os nomes, um por linha. "Editar turma selecionada" muda os nomes. Também dá para jogar sem lista, só com números de placa.
3. **Já jogou com esta turma?**: abra os PDFs das partidas anteriores, para o app saber a dificuldade de cada questão e montar o resumo. Na primeira vez, pule.
4. **Resumo da turma** (só aparece com relatório aberto): todas as partidas (medalhas e insígnias, ranking geral com precisão, evolução dos acertos) e a última partida (números, ranking e as questões em que a turma mais errou).
5. **Configuração do quiz**: número de questões, ordem, prazo, prorrogação e o que aparece na projeção (placar entre questões, quem acertou, % de acertos, quem ganhou pontos, nomes).
6. **Placas**: o app mostra "Placa 1 → nome". Desmarque quem não recebeu e clique em **Confirmar lista**. Abre o pop-up do celular: leia o QR code; **Começar partida** acende quando o celular conecta.

Na partida, cada questão passa por: **Apresentação** (pontos, dificuldade e capacidade) → **Questão** → **Prorrogação** (se precisar) → **Escaneamento** (conferência final) → **Resultado** → Placar.
O botão grande, a barra de espaço e o botão igual no celular avançam; apertar no celular vale como apertar no PC e muda o estado na hora.
A barra do prazo é um pavio fino: aparece depois do 1º minuto e queima nos 4 minutos seguintes; ao acabar, começa a prorrogação de 1 minuto (pavio mais vermelho). **Pausar** congela a barra e as animações; **+2 min** (no PC e no celular) soma 2 minutos e enche a barra de novo. O escaneamento não tem tempo: o professor encerra.
No escaneamento, a câmera do celular liga sozinha e mostra o vídeo ao vivo com o nome e a cor do resultado sobre cada placa (azul certa com certeza, verde certa com dúvida, amarelo errada com dúvida, vermelho errada com certeza). Se o celular desconectar, o pop-up com o QR code volta na tela do PC e a partida continua.
A engrenagem na partida abre a mesma configuração do passo 5; as mudanças valem na hora.
No fim, o ranking final mostra o pódio; baixe o relatório em PDF (com os dados anexados dentro) e a planilha CSV. O nome do arquivo é `relatorio-de-fim-de-partida_<banco>_<turma>_<data>_<hora>`.

## Onde mudar cada coisa (sem mexer no código)

| O quê | Arquivo |
|---|---|
| **Todos os textos da interface e do relatório** | `textos/pt-BR.json` |
| Cores, fontes, molduras, durações das animações | `tema/tema.css` (placeholder até a direção de arte escolher o pacote) |
| Tempos padrão, tamanho do kit, estado inicial dos botões | `config/padrao.json` (o que está marcado PROVISÓRIO ainda não foi decidido) |
| Banco de exemplo (questões fictícias, pode publicar) | `exemplo/banco-exemplo.json` |

## Estrutura do código

- `js/pontuacao.js`: regras de pontos (níveis SAEP 200–1000, sem nível = 500, certeza 2P/−P, dúvida P/0, total para em zero).
- `js/banco.js`: lê e confere o banco JSON; embaralha as alternativas.
- `js/partida.js`: máquina de estados (apresentacao → questao → prorrogacao → escaneamento → resultado) e pontos de cada questão (só números de placa, sem nomes).
- `js/resumo.js`: resumo da turma (medalhas, ranking geral, sequências, precisão, última partida) a partir dos anexos dos PDFs.
- `js/pavio.js`: barra de tempo em pavio (canvas; respeita "reduzir movimento" e a pausa).
- `js/turma.js`: lista de nomes (salva só no `localStorage` do PC).
- `js/relatorios.js` e `js/pdf.js`: relatórios R1–R7, CSV e PDF com anexo JSON (o anexo não tem nomes: só números de placa, o nome da turma, contagens por questão e, desde a V2, o código de cada resposta por placa e o total).
- `js/conexao.js`: PC ↔ celular por WebRTC (Trystero, sinalização por relays Nostr públicos). Leva o estado para o celular, as leituras e os comandos dos botões sincronizados para o PC. `?local=1` testa em duas abas sem rede.
- `js/leitor-core.js`: núcleo do leitor aprovado (OpenCV.js, DICT_4X4_100, ID+50 = dúvida, troca B↔D).
- `js/app-pc.js`, `js/app-celular.js`: telas.
- `vendor/`: bibliotecas copiadas para funcionar sem CDN: trystero 0.27.0 (MIT), pdf-lib 1.17.1 (MIT), qrcode-generator 2.0.4 (MIT), @techstark/opencv-js 4.12.0-release.1 (Apache-2.0).
- `sw.js`: guarda o app no aparelho para abrir sem internet depois da primeira visita.

## Testar

```
npm test                      # lógica, relatórios e PDF (Node 22+)
python3 -m http.server 8080   # depois abra http://localhost:8080/?local=1&teste=1
```
Com `?teste=1` aparece o botão "Leitura simulada" e o link "começar sem celular". Com `?local=1`, o link "Abrir o leitor nesta máquina" abre o celular numa aba do mesmo navegador.

A câmera ao vivo só funciona em HTTPS (GitHub Pages) ou em `localhost`.

## Nunca publicar

Bancos de questões do SISBIA/SAEP, PDFs de relatórios (têm nomes) e listas de estudantes. O `.gitignore` já bloqueia `*.pdf`, `*.csv` e pastas `banco*/`.
