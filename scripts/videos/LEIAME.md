# Vídeos do Meu Banqueiro: o padrão

Quando o Lucas mandar um vídeo de referência e pedir para adaptar, siga este caminho. Ele aprovou o método no comercial de 24/12.

## Receita

1. **Ler a referência**: tirar quadros, separar em cenas e anotar o que prende (o gancho, o ritmo, a virada, o fim). Copiar a estrutura, nunca a imagem, a marca ou o texto.
2. **Trocar pelos nossos objetos**: verde-aurora, azul, papel e noite; letra Geist fina com a palavra forte em negrito; a vírgula com dois olhos.
3. **Uma parte do app por vídeo**: cada vídeo explica algo que os outros ainda não mostraram (ver a lista abaixo). Conferir no app se a promessa é verdade antes de escrever.
4. **Narrador + legenda**: a mesma voz do comercial, com a legenda aparecendo em **onda** (`filme/onda.js`) junto com a fala: o texto surge parado no lugar, focando da esquerda para a direita, primeiro uma parte e depois a outra. Nunca pulando de um lado para o outro, nunca subindo de baixo, e sem tique no som. Música e efeitos feitos aqui (nada de trilha de terceiros), abaixando quando ele fala.
5. **Ligar as cenas**: um objeto leva ao próximo (o vão dos lápis vira o áudio, o círculo do lápis vira a janela do celular). Sem corte seco sem motivo.
6. **Terminar curto**: a vírgula, o nome e meubanqueiro.com. Frase no fim só quando ela nasce do assunto do vídeo; na dúvida, sem frase.
7. **Conferir**: folha de quadros, quadros do meio das passagens, texto encostado, som segundo a segundo. Só depois mostrar.

## O que nunca entra

Preço, número de WhatsApp, marca de outra empresa, dado real, promessa que o app não cumpre. Valores na tela levam "valores de exemplo". Nada é agendado ou postado sem o ok do Lucas.

## O que o Lucas já decidiu (24/12)

- **Vírgula nascendo dos gráficos**: gostou bastante da formação. Sem fórmula, sem conta e sem número na tela: só os gráficos. A vírgula enche como líquido, da ponta da cauda até o alto, devagar o bastante para a pessoa perceber que é uma vírgula; os olhos só abrem quando ela está cheia. Sem bolhas. Líquido e linhas nas nossas cores (menta, aurora, azul), sem faixa larga de azul-piscina entre o verde e o azul.
- **Fantasminha (a bexiga)**: não gostou, não usar. Se um dia voltar, o giro tem de ser anti-horário, no desenho da vírgula.
- **Frases do fim**: "Até a vírgula faz conta" não agrada. "Seu dinheiro some? Eu mostro onde." só quando combinar com o vídeo.
- **Frase de que ele gosta**: a vírgula é "o que separa os reais dos centavos", porque a pessoa enxerga. Novas frases seguem essa linha (as opções foram mandadas em 24/12).
- **Slogan aprovado (24/12)**: "Antes de gastar, uma vírgula." Mas cada vídeo termina com a sua própria frase, que chama a atenção; o slogan só entra quando combina com o assunto. Se a logo já está na tela, a vírgula da frase é escrita normal, para a logo não aparecer duas vezes.

- **Legendas (24/12, vídeo dos lápis)**: não gostou de frase alternando rápido de um lado e do outro ("1, 2, 1, 2"), com tique, nem de palavras subindo de baixo para cima: fica ruim de ler. Gosta de aparecer uma coisa, depois a outra, com uma animação pequena. Ficou o padrão "onda".

## Ideia guardada (só fazer quando ele pedir)

Um vídeo que explica **o porquê da nossa marca**: a ideia do Fibonacci levada para a vida das pessoas, com a espiral crescendo de pequenos passos do dia a dia até virar a vírgula. Também sem fórmula nem número.

## O que cada vídeo já mostrou

| Vídeo | Partes do app |
| --- | --- |
| Comercial (24/12) | anotar por mensagem, posso gastar?, despesas divididas, foto do comprovante, próximos seis meses, gráficos, plano para um sonho |
| Sete segundos | três gastos num áudio só, agenda, aviso antes de vencer, assinaturas esquecidas |
| Vírgula nascendo dos gráficos | nenhuma: só a marca nascendo |
| Fantasminha (não usar) | nenhuma: só a marca brincando |

## Como rodar

Precisa de Node com Playwright, ffmpeg e Python com numpy, scipy e soundfile. As cenas 3D usam o Blender pelo Python (`pip install bpy`), só com processador.

- `node render.cjs <filme> foto 1.2,3.4 saida.jpg` tira fotos nos segundos pedidos.
- `./fila.sh <filme> <quadros> <partes> <processos>` renderiza em partes e junta em `<filme>/imagem.mp4` (1080x1920, 30 quadros por segundo).
- Lápis em 3D, dentro de `sete/`: `giro.py` (os lápis se aproximando), `inteiro.py` (o lápis inteiro) e `lasca.py` (as lascas que viram a vírgula). `lapis.py` é o modelo.
- `python3 som/<filme>.py <segundos>` faz a música e os efeitos em `<filme>/som.wav`.
- Juntar: `ffmpeg -i imagem.mp4 -i som.wav -c:v libx264 -crf 17 -c:a aac -b:a 256k -movflags +faststart saida.mp4`.

Cada filme é uma função do tempo (`filme/<nome>.js`), então qualquer quadro sai igual sempre. `base.js` tem as curvas, o texto palavra por palavra e a vírgula; `fecho.js` é o final com o nome; `tel.js` é o celular.

As gravações da voz não ficam aqui (o repositório é público). Os recortes usados ficam em `voz/`, fora do git, e os tempos em `filme/cortes.js`.
