# Quiz SAEP

Quiz de sala para o SAEP do SENAI. O estudante responde com uma placa impressa e indica se tem certeza ou dúvida, e um celular lê a turma inteira pela câmera. A dificuldade de cada questão é medida pela própria turma e gera relatórios por aluno, questão e capacidade.

**Como funciona.** O professor projeta a questão pelo computador. Cada estudante tem uma placa impressa com um código e levanta a placa virada para a letra que escolheu. Um lado da placa significa "tenho certeza"; o outro, "estou em dúvida". O professor passa o celular pela sala, a câmera lê todas as placas e o computador mostra o resultado na hora.

**Por que certeza ou dúvida.** Acertar com certeza vale o dobro; errar com certeza tira pontos. Acertar com dúvida vale os pontos normais; errar com dúvida não tira nada. Assim o estudante aprende a avaliar o que sabe de verdade, e o professor enxerga o excesso de confiança e a insegurança da turma, não só os acertos.

**Dificuldade medida em sala.** Cada questão começa valendo 500 pontos. Com o uso, o app mede a porcentagem de acerto e classifica a questão nos 5 níveis oficiais do SAEP, que valem de 200 a 1000 pontos. O professor não precisa informar nada.

**Relatórios.** No fim da partida, o app gera um PDF com resultados por estudante, por questão, por capacidade SAEP, certeza x acerto, participação e ranking, além de uma planilha CSV. O PDF guarda dentro dele os dados da partida, sem nomes, e pode ser reaberto nas próximas aulas para acompanhar o progresso.

**Privacidade em primeiro lugar.** Sem login, sem cadastro, sem servidor. A lista de nomes fica só no navegador do computador do professor e nunca vai para o celular nem para a internet. O celular trabalha apenas com números de placa. O app não guarda histórico: ele fica nos arquivos, com o professor.

**Questões à parte.** O app não traz questões. Cada professor abre o próprio banco de questões (arquivo JSON), e o mesmo app serve para qualquer curso ou banco.

Um projeto do selo **Gibiteca Anexa**, de fomento à cultura e à educação.

## Como usar (professor)

A preparação é guiada: uma janela por passo, com a barra de passos no alto (dá para voltar a qualquer passo já feito).

1. **Banco**: escolha o arquivo `.json` do banco de questões (ou use o banco de exemplo).
2. **Histórico** (opcional): abra os PDFs de partidas anteriores, para o app saber a dificuldade de cada questão. Ou pule.
3. **Turma**: cole os nomes (um por linha) ou continue com uma turma salva neste computador. Também dá para jogar sem lista, só com números de placa.
4. **Placas**: o app mostra "Placa 1 → nome". Desmarque quem não recebeu e clique em **Confirmar lista**.
5. **Celular**: leia o QR code com o celular. **Começar partida** acende quando o celular conecta.

Na partida, cada questão passa por: **Apresentação** (pontos, dificuldade e capacidade) → **Questão** → **Prorrogação** (se precisar) → **Escaneamento** (conferência final) → **Resultado** → Placar.
O botão grande, a barra de espaço e o botão igual no celular avançam; apertar no celular vale como apertar no PC e muda o estado na hora.
Com o tempo automático, a barra do prazo só aparece no último minuto dos 5 minutos; ao acabar, começa a prorrogação de 1 minuto (barra vermelha piscando de leve). O escaneamento não tem tempo: o professor encerra.
No fim, o ranking final mostra o pódio; baixe o relatório em PDF (com os dados anexados dentro) e a planilha CSV.

A engrenagem no canto da preparação guarda as configurações: número de questões, prazo, prorrogação, tempo automático, ordem das questões, nomes ou números e modo de teste.

## Onde mudar cada coisa (sem mexer no código)

| O quê | Arquivo |
|---|---|
| **Todos os textos da interface e do relatório** | `textos/pt-BR.json` |
| Cores, fontes, molduras, durações das animações | `tema/tema.css` (placeholder até a direção de arte escolher o pacote) |
| Ícones dos switches (ampulheta, relógio, pódio, olho fechado) | `tema/icones/*.svg` (placeholders) |
| Tempos padrão, tamanho do kit, estado inicial dos botões | `config/padrao.json` (o que está marcado PROVISÓRIO ainda não foi decidido) |
| Banco de exemplo (questões fictícias, pode publicar) | `exemplo/banco-exemplo.json` |

## Estrutura do código

- `js/pontuacao.js`: regras de pontos (níveis SAEP 200–1000, sem nível = 500, certeza 2P/−P, dúvida P/0, total para em zero).
- `js/banco.js`: lê e confere o banco JSON; embaralha as alternativas.
- `js/partida.js`: máquina de estados (apresentacao → questao → prorrogacao → escaneamento → resultado) e pontos de cada questão (só números de placa, sem nomes).
- `js/turma.js`: lista de nomes (salva só no `localStorage` do PC).
- `js/relatorios.js` e `js/pdf.js`: relatórios R1–R7, CSV e PDF com anexo JSON (o anexo não tem nomes).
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
