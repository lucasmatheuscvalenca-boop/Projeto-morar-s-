# Auditoria mecânica das telas

É o modelo que o Lucas aprovou em 18/12/2026. Use sempre que ele pedir uma "auditoria mecânica" (ou de design, ou de telas). Ela passa por todas as telas, com contas de mentira, e mede a posição de cada texto. Não basta olhar a tela inteira.

Só roda no ambiente de teste local, com dados fictícios. Nunca roda em produção.

## O que tem aqui

| Arquivo | Para quê |
|---|---|
| `colisoes.cjs` | O medidor. Roda dentro da página e devolve os achados. |
| `auditar.cjs` | A rodada completa: 14 contas mais as telas públicas, 26 telas, 6 tamanhos, claro e escuro. Também confere erros na página, rolagem para o lado, isolamento entre as pessoas e espaço sobrando em tela larga. |
| `checar.cjs` | Mede uma tela só, para conferir uma correção. |
| `ver.cjs` | Mede e tira uma foto de perto de cada achado. Serve para decidir se é defeito de verdade. |
| `testar-medidor.cjs` | Confere o próprio medidor com telas de mentira. Rode depois de mexer nele. |
| `hidratacao.cjs` | Repete uma tela até pegar o erro raro "o desenho do servidor e o do aparelho não bateram" e guarda os dois HTMLs. Conta `-` abre sem entrar; `ROTAS=/a,/b`, `CELULAR=1`, `VOLTAS=40` e `ESPERA=1800` (ms) mudam a repetição. |
| `clicar.cjs` | A rodada de cliques (desde 19/12): passa o tour do "?" até o fim, abre cada item do menu ⋯, cada aba, a conversa (escreve e espera a resposta) e cada folha que sobe, e mede o que abriu. Acusa tela errada, folha que não abre ou não fecha, conversa que não responde e texto torto dentro do que abriu. |
| `tocar.cjs` | A rodada de toques (desde 20/12): em cada tela, toca em tudo o que dá para tocar, como um dedo, com o processador 4 vezes mais lento (um Android simples). Acusa botão coberto por outra coisa, seção ou folha que não responde, que demora mais de 0,4 s, que fica presa aberta e erro na página. |
| `baguncar.cjs` | Uso bagunçado de propósito (desde 20/12): no Mês, num Android 6 vezes mais lento, ações ao acaso (seção, folha, toque duplo, rolar, app no fundo, atualizar, aba, pagar) e, depois de cada uma, confere se algo ficou preso e se a seção ainda responde. Exemplo: `baguncar.cjs 3300 admin 150 7 6`. Rode umas 10 sementes em contas diferentes. |

## O que o medidor acusa

Defeitos (a meta é zero):

- **SOBREPOSTO**: texto em cima de texto, como um número do gráfico sobre o vizinho.
- **ENCOSTADO**: menos de 3 px entre dois textos na mesma linha.
- **BARRA**: número do gráfico em cima de uma barra.
- **BORDA**: texto a menos de 4 px da linha da caixa.
- **SAI**: texto passando para fora da caixa.
- **CORTADO**: valor ou texto escondido pela metade, sem reticências (desde 22/12 também letras, como a barra do computador fechada). Dentro de carrossel que rola não conta.
- **RETICENCIAS** (26/12): texto que termina em "…" sobrando quase nada ("i…" no lugar de "iPhone"), ou sem o fim de um valor, porcentagem ou data. Nome comprido com o fim em "…" não conta.
- **SEPARADO** (desde 22/12): "R$" no fim de uma linha e o número na outra. No site e nos textos, junte com espaço que não quebra.
- **TELA**: texto passando da borda da tela. A página não rola para o lado, então o resto some (como o código do boleto numa linha só, em 18/12). Carrossel que rola não conta.
- **SOZINHA**: um pedaço de 1 ou 2 letras sozinho na última linha, como o "8" de "dia 8".
- **PALAVRA** (desde 19/12): a última palavra de um parágrafo de 4 palavras ou mais caiu sozinha na linha de baixo, como "dia ›" no convite do Início. O app evita isso com `text-wrap: pretty` (no corpo) e `balance` (títulos); quando não basta, junte as duas últimas palavras com espaço que não quebra (`{"\u00a0"}`).
- **VAZA**: numa linha que se arrasta para o lado (Pagar, Apagar), o fundo de trás aparece por baixo da frente, como a faixa vermelha embaixo da "Escola Aurora" em 18/12. O texto escondido atrás ("Apagar") não conta como sobreposto.

Avisos (olhar caso a caso):

- **QUEBRA**: nome curto em duas linhas.
- Achados com tudo aberto. No Android, a auditoria abre o que começa fechado e mede de novo.

## Passo a passo

1. Suba o ambiente de teste. Os comandos estão no CLAUDE.md, em "Ambiente de teste". Não rode o build com o servidor no ar.
2. Confira o medidor: `node scripts/auditoria-telas/testar-medidor.cjs`.
3. Rode a rodada completa (leva uns 25 minutos com 4 contas por vez):
   `PAR=4 node scripts/auditoria-telas/auditar.cjs 3300 <pasta>/r1`
   O resumo sai na tela e em `<pasta>/r1/resumo.txt`. O detalhe fica em `relatorio.json` e as fotos das telas com problema ficam na mesma pasta.
4. Para cada defeito, tire a foto de perto antes de chamá-lo de defeito:
   `node scripts/auditoria-telas/ver.cjs 3300 <conta> 360x740 dark <pasta>/fotos <tela>`
   - Se for falso alarme do medidor, corrija o medidor e acrescente o caso em `testar-medidor.cjs`, na parte "sem defeito".
   - Se for defeito de verdade, corrija no app e confira com `checar.cjs` na mesma conta, tamanho e tema.
5. Guarde as fotos de antes, das telas com defeito, para a página final.
6. Depois de corrigir, faça o build de novo, suba o servidor e rode a rodada completa outra vez numa pasta nova (r2, r3…). Repita até dar **0 defeitos**. Na última rodada também precisa dar:
   - nenhum erro na página;
   - nenhuma rolagem para o lado;
   - isolamento ok (cada pessoa só vê o próprio gasto-marcador);
   - nenhuma tela de quem não cuida do app falando em "administrador" ou mostrando a Gestão.
7. Publique seguindo as regras do CLAUDE.md (tsc, testes e build antes). O Lucas autorizou publicar correções. Depois confira a Vercel: a publicação pronta e nenhum erro na última hora.
8. Entregue uma página de antes e depois em português simples:
   - no topo, os números: telas conferidas, contas, tamanhos e defeitos na última rodada;
   - para cada defeito, foto de antes e de depois, lado a lado, e uma frase do que mudou;
   - se o medidor ganhou alguma medida nova, uma parte "o que a auditoria passou a medir";
   - "Ficou anotado": o que não deu para resolver, o que não se repetiu (com quantas vezes apareceu e quantas tentativas) e o que é decisão do Lucas.
   - Só fotos de contas de mentira.
9. Compare com a rodada anterior e atualize `docs/pendencias.md`.

## A rodada de cliques

A rodada das telas mede cada tela parada. Ela não achou, em 18/12, o tour do "?" que travava no iPad: para isso existe a rodada de cliques, que usa o app como uma pessoa.

- `node scripts/auditoria-telas/clicar.cjs <porta> <pasta> [contas] [aparelhos]`. Exemplo: `clicar.cjs 3301 <pasta>/c1 admin,nina`. Sem contas, usa admin e nina; sem aparelhos, os 5 tamanhos.
- `LENTO=1` imita internet de celular fraca (cada pedido demora mais). Rode pelo menos uma vez assim: é onde os toques duplos e os botões que somem aparecem.
- `FOLHAS=0` pula as folhas (fica bem mais rápido).
- O resultado sai em `<pasta>/clicar.json`, com uma foto para cada achado.
- Erro da tela vem com a parte do roteiro e a tela onde nasceu (ex.: `[folhas /planos /plano]`). No erro "o servidor e o aparelho não bateram" (#418), o primeiro de cada conta guarda o HTML recebido e o da tela em `<pasta>/hidratacao-*.html`. Para ver exatamente o que não bateu, rode o mesmo caminho no modo de depuração (`next dev` numa cópia do projeto fora desta pasta, com um arquivo só no `--require` do `NODE_OPTIONS` que carregue `rede-falsa.cjs` e `relogio.cjs`: o `next dev` não aceita dois): o React mostra a diferença linha a linha.
- No computador a conversa abre pela barra do lado ("Seu banqueiro"); no celular e no iPad, pelo Anotar.

Rode as duas (telas e cliques) em portas diferentes ao mesmo tempo, cada uma com o seu servidor (`MB_TESTE_PORTA=3301 MB_TESTE_DIR=/tmp/mb-teste-1 scripts/teste-local/subir.sh`).


## A rodada de toques

Nasceu em 20/12, quando o Lucas tocou em "Ganhos" e nada aconteceu por um tempo. A rodada de cliques segue um roteiro; esta toca em cada coisa de cada tela.

- `node scripts/auditoria-telas/tocar.cjs <porta> [contas] [aparelhos] [telas]`. Exemplo: `tocar.cjs 3300 admin,nina android,ipadp`. Aparelhos: `android` (360×740), `iphone` (390×844), `ipadp` (820×1180) e `pc` (1440×900). Sem telas, passa pelas 15 principais.
- Antes de listar, abre todas as seções (o que fica dentro delas também é tocado). `ABRIR=0` deixa como a pessoa veria.
- `CPU=6` deixa o processador ainda mais lento (o padrão é 4).
- O que acusa: `COBERTO` (o dedo, no meio ou nas pontas do botão, cai em outra coisa), `MUDO` (tocou e não abriu nem fechou), `INVISIVEL` (abriu mas não aparece), `PRESO` (não fechou, ou ficou aberta para o toque seguinte), `DEMORA` (mais de 0,4 s para responder) e `ERRO` (erro na página ou no console).
- Para conferir um achado, abra a mesma tela no mesmo tamanho e veja o que está por cima com `document.elementFromPoint`.

## Outra data no relógio

O relógio do ambiente de teste fica parado em 12/12/2026. Para ver a virada do mês ou do ano, suba com outra data: `MB_RELOGIO=2027-01-01T03:30:00.000Z scripts/teste-local/subir.sh` (meia-noite e meia de 1º de janeiro em São Paulo). O relógio falso vale também para o middleware (a caixa do "edge"); até 19/12 não valia, e com uma data à frente da de hoje todas as telas voltavam para a entrada.

## Folhas que sobem

A folha aberta (o `dialog`) fica por cima de tudo. O medidor para de olhar as caixas em volta dela no código, porque na tela elas ficam atrás. Até 19/12 ele achava que o cartão de trás cortava o código do boleto dentro da folha.

## Animações

As telas são medidas com o aparelho pedindo "menos movimento" (`reducedMotion: 'reduce'`). Assim a abertura do dia, os gráficos crescendo e os números contando não atrapalham a medida: cada tela é medida parada, do jeito que fica depois da animação. As animações em si são conferidas à parte, em vídeo (veja `src/components/Movimento.tsx`).

## Tamanhos e telas

| Tamanho | Largura × altura | Tema |
|---|---|---|
| iPhone | 390 × 844 | claro e escuro |
| Android pequeno | 360 × 740 | claro |
| iPad em pé | 820 × 1180 | claro |
| iPad deitado | 1180 × 820 | claro |
| Computador | 1440 × 900 | claro e escuro |
| Computador com a barra do lado fechada (`pcf`) | 1440 × 900 | claro |

Para medir só alguns tamanhos: `TAM=pc,pcf node scripts/auditoria-telas/auditar.cjs …`.

As telas estão na lista `ROTAS` de `auditar.cjs` (`CARTAO` vira o primeiro cartão da conta) e as de quem ainda não entrou (site, entrada, presente, termos) na lista `PUBLICAS`, medidas na conta de faz de conta `publico`, sem login. Se o app ganhar uma tela nova, acrescente-a nessa lista. A do boleto abre `/boleto/900`: quatro contas de mentira têm esse boleto (admin, gabi, lara com valor milionário e julia com código de conta de luz); as outras veem o "Não achei esse boleto".

## A largura medida

No celular, quando algo passa da largura, o navegador afasta a tela para caber e o `innerWidth` cresce junto. Por isso o medidor e a conferência de rolagem para o lado usam a largura da página (`document.documentElement.clientWidth`), que continua a do aparelho. Até 18/12 usavam o `innerWidth` e não viam esse caso.

As contas estão na lista `TODAS` e em `scripts/teste-local/pessoas.ts`. Se aparecer um caso novo nas fotos do Lucas (um valor muito grande, um nome muito comprido), crie uma conta de mentira com ele.
