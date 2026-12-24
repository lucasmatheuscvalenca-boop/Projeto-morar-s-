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

- **Legendas (24/12, vídeo dos lápis)**: não gostou de frase alternando rápido de um lado e do outro ("1, 2, 1, 2"), com tique, nem de palavras subindo de baixo para cima: fica ruim de ler. Gosta de aparecer uma coisa, depois a outra, com uma animação pequena. Ficou o padrão "onda". Depois pediu frases curtas e únicas no começo (uma do lado esquerdo, depois uma do direito, nunca um bloco de texto de cada lado) e a **narração já nesse momento**, porque nem todo mundo lê.

## Colagem: o vídeo do porquê da vírgula (`colagem/`)

Estilo aprovado em 24/12 ("achei linda essas artes"): recorte em preto e branco com grão de xerox e borda de tesoura, chão de uma cor só (verde-aurora, papel, azul ou noite) com quadriculado, uma cor de destaque, canetinha à mão, título em Geist com a palavra forte em serifa itálica pesada. Tudo anda em pulinhos de 15 desenhos por segundo. As cenas se ligam por folha rasgada ou por mergulho da câmera num objeto (a vírgula do 1,618 vira o chão da cena seguinte).

- **O que ele corrigiu na primeira versão**: estava rápido demais, sem voz e sem explicar o porquê. Vídeo de curiosidade tem calma: uma ideia por vez, 0,6 a 1 segundo de respiro entre as frases, e nada entra ou sai em menos de meio segundo.
- **O ritmo certo é o do meio**: a primeira versão (57 s) ficou rápida demais e a segunda (2 min 14) lenta demais, sem ele querer tirar nenhuma informação. A terceira fica em 1 min 55: fala perto de 200 palavras por minuto (`../narrador/ritmo.py ... 15.4 .6`) e respiro de 0,4 a 0,7 segundo entre as frases.
- **Final completo, sempre**: ele não quer só a vírgula enchendo. O fecho mostra a formação inteira: a espiral de Fibonacci se desenha, vêm os círculos, a vírgula se forma, enche e fica só a marca. A frase final entra por cima da espiral, que desce um pouco para dar lugar.
- **Ordem que ele pediu**: começa pelo desenho (a espiral que muita gente já viu), nunca pelo retrato, porque ninguém conhece o Fibonacci de rosto. Depois a conta, o nome, o número de ouro, o **porquê** das sementes do girassol, "pra entender melhor, imagina uma linha", o salário como linha e o gancho: o Meu Banqueiro pôs a vírgula bem ali.
- **Explicar é mostrar o contrário primeiro**: as sementes em fila deixam o resto vazio; com o mesmo giro toda vez, cada uma cai no espaço que sobrou, e as espirais aparecem sozinhas. O giro é de 137,5 graus, a conta de verdade do girassol.
- **Cuidado com a verdade**: sem Parthenon (não há prova), a onda é só para lembrar a espiral, e nunca dizer que 1,618 é a divisão certa do dinheiro.
- **Imagens antigas**: gravura do Fibonacci (1850) e A Grande Onda (Hokusai, por volta de 1831), as duas em domínio público, baixadas do Wikimedia Commons. Recortes prontos em `arte/r/`.
- **Tempos**: `roteiro.txt` tem as falas e `filme/tempos.py` dá o respiro entre elas. Sem voz, usa tempos de guia; com `filme/voz.json` (feito por `../narrador/encaixa.py`), o filme e o som se acertam sozinhos.
- **Conferir antes de fazer o filme**: `filme/confere-legendas.cjs` acusa legenda que entra antes de a anterior sumir ou que fica menos de meio segundo inteira. Só siga com 0 problemas.
- **Fazer**: `filme/tempos.py`, depois `filme/tudo.sh` (imagem em 4 partes e som) e `filme/junta.sh saida.mp4`. Para trocar só um trecho sem refazer tudo: `filme/remenda.sh`. O fecho usa os 339 quadros de `../filme/fibd.html` (o filme da formação da marca com a espiral mais baixa), em `filme/fecho2/001.jpg` a `339.jpg`. O servidor espera a pasta com o nome `ouro` ao lado de `fontes` (Geist, Playfair Display itálica e Caveat Brush, do npm `@fontsource`), e `som/base.py` é o mesmo da pasta `som/` de cima.

## Narração na voz do Lucas, de graça (`narrador/`)

Pedido dele em 24/12. Um programa aberto (Qwen3-TTS, licença livre) roda aqui dentro, só com processador, e usa como modelo trechos da narração que ele já tinha aprovado. Nada sai para fora e não gasta crédito.

1. `lote.py <trecho> <pasta> <semente> <falas>` gera várias falas de uma vez, lendo `roteiro.txt`. Faça duas ou três sementes e escolha.
2. `confere.py arquivos` transcreve, compara palavra por palavra e mede timbre, altura e ritmo contra as gravações dele.
3. `encaixa.py voz.json pasta A1=arquivo.wav:0.95 ...` acha o tempo de cada palavra, completa o respiro entre as frases e iguala o volume. O número depois dos dois-pontos deixa a fala mais calma (não passar de 12%).

4. `pausa.py voz.json pasta A3:7=.25 ...` põe mais respiro antes de uma palavra, quando a legenda troca depressa demais.
5. `ritmo.py` aproxima todas as falas do mesmo ritmo e encurta as pausas de dentro, sem mudar o timbre. Rode antes do `pausa.py`.
6. `vogal.py arquivos` mede se a primeira vogal de "desenho" soou E ou I. O Lucas percebeu "disenho" na segunda versão. O que resolveu foi escrever "dêsenho" só no texto dado ao programa (a legenda continua certa) e gerar várias leituras.

Regras: só a voz do próprio Lucas, só para os vídeos do Meu Banqueiro. **As gravações e os trechos nunca entram no repositório** (toda pasta chamada `voz/` fica de fora sozinha). Ao postar, ligar o aviso de conteúdo feito com IA. Se uma palavra soar errada, mude a frase em vez de insistir ("sobraria um monte" virava "sobrariam").

## O que cada vídeo já mostrou

| Vídeo | Partes do app |
| --- | --- |
| Comercial (24/12) | anotar por mensagem, posso gastar?, despesas divididas, foto do comprovante, próximos seis meses, gráficos, plano para um sonho |
| Sete segundos | três gastos num áudio só, agenda, aviso antes de vencer, assinaturas esquecidas |
| Vírgula nascendo dos gráficos | nenhuma: só a marca nascendo |
| Porquê da vírgula (colagem) | a ideia da marca: o que já tem dono e o que é seu; quanto dá para gastar hoje |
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
