# Auditoria mecânica das telas

É o modelo que o Lucas aprovou em 18/12/2026. Use sempre que ele pedir uma "auditoria mecânica" (ou de design, ou de telas). Ela passa por todas as telas, com contas de mentira, e mede a posição de cada texto. Não basta olhar a tela inteira.

Só roda no ambiente de teste local, com dados fictícios. Nunca roda em produção.

## O que tem aqui

| Arquivo | Para quê |
|---|---|
| `colisoes.cjs` | O medidor. Roda dentro da página e devolve os achados. |
| `auditar.cjs` | A rodada completa: 14 contas, 21 telas, 5 tamanhos, claro e escuro. Também confere erros na página, rolagem para o lado, isolamento entre as pessoas e espaço sobrando em tela larga. |
| `checar.cjs` | Mede uma tela só, para conferir uma correção. |
| `ver.cjs` | Mede e tira uma foto de perto de cada achado. Serve para decidir se é defeito de verdade. |
| `testar-medidor.cjs` | Confere o próprio medidor com telas de mentira. Rode depois de mexer nele. |

## O que o medidor acusa

Defeitos (a meta é zero):

- **SOBREPOSTO**: texto em cima de texto, como um número do gráfico sobre o vizinho.
- **ENCOSTADO**: menos de 3 px entre dois textos na mesma linha.
- **BARRA**: número do gráfico em cima de uma barra.
- **BORDA**: texto a menos de 4 px da linha da caixa.
- **SAI**: texto passando para fora da caixa.
- **CORTADO**: valor escondido pela metade, sem reticências.
- **TELA**: texto passando da borda da tela. A página não rola para o lado, então o resto some (como o código do boleto numa linha só, em 18/12). Carrossel que rola não conta.
- **SOZINHA**: um pedaço de 1 ou 2 letras sozinho na última linha, como o "8" de "dia 8".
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

As telas estão na lista `ROTAS` de `auditar.cjs`. Se o app ganhar uma tela nova, acrescente-a nessa lista. A do boleto abre `/boleto/900`: quatro contas de mentira têm esse boleto (admin, gabi, lara com valor milionário e julia com código de conta de luz); as outras veem o "Não achei esse boleto".

## A largura medida

No celular, quando algo passa da largura, o navegador afasta a tela para caber e o `innerWidth` cresce junto. Por isso o medidor e a conferência de rolagem para o lado usam a largura da página (`document.documentElement.clientWidth`), que continua a do aparelho. Até 18/12 usavam o `innerWidth` e não viam esse caso.

As contas estão na lista `TODAS` e em `scripts/teste-local/pessoas.ts`. Se aparecer um caso novo nas fotos do Lucas (um valor muito grande, um nome muito comprido), crie uma conta de mentira com ele.
