# Conversar com o app como um cliente inventado

Sem servidor, sem internet e sem custo. Só dados inventados. Relógio em 12/12/2026 (mude com `--hoje`).

```
npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/conversar.ts "gastei 32 no almoço" "posso comprar um ps5 de 3500?"
```

- Cada frase começa com um cliente novo. Com `--seguida`, é a mesma pessoa do começo ao fim (para testar a conversa que emenda).
- `--perfil`: `novo` (nada anotado), `simples` (salário e contas), `comissao` (recebe de várias fontes), `apertado` (ganha pouco).
- `--frases arquivo.txt`: uma frase por linha. `frases.txt` tem 128 jeitos de falar.
- `--saida arquivo.txt`: guarda em vez de mostrar.

Cada resposta mostra quem leu (o app sozinho ou o cérebro), o que a pessoa recebe e o que mudou nos dados.

## Fazer o papel do cérebro (sem usar a chave)

Quem responde é o agente `cerebro`. Passe para ele só o comando e a pasta, nunca o que você espera ver.

```
npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/conversar.ts "ce acha q da pra eu i no cinema hj" "e se for amanha" --cerebro PASTA --saida PASTA/saida.txt
```

1. Rode o comando. Cada pedido que o app faria fica em `NNN-pedido.txt` (001 é a primeira frase), com o formato da resposta em `NNN-formato.json`.
2. Para cada pedido "sem resposta", leia o pedido e escreva `NNN-resposta.json`: só o JSON, com todos os campos do formato.
3. Rode o mesmo comando de novo e repita até não sobrar nenhum "sem resposta" nem "recusada". Com `--seguida`, cada resposta muda o pedido seguinte, então só aparece um pedido por vez.

Com `--saida`, a tela mostra só o andamento, sem o que o app respondeu:

- **o app leu sozinho:** não houve pedido.
- **respondeu:** a resposta entrou. Se em `saida.txt` aparece "o app trocou", a resposta estava no formato, mas o texto não chegou igual à pessoa (um número que não bate, por exemplo).
- **sem resposta:** falta escrever, e a pessoa viu a reserva.
- **recusada:** fora do formato, com o motivo. A pessoa também viu a reserva.

Se o app faz outro pedido na mesma frase (para refazer a resposta, por exemplo), ele vira `NNNb-pedido.txt`, depois `NNNc`, cada um com a sua resposta. Ele só aparece quando o anterior já foi respondido.

`frases.json` guarda de qual frase é cada resposta. Mudou a frase, o perfil, o dia ou, na conversa seguida, o que veio antes: a resposta velha vira `NNN-resposta.velha.json` e não é usada. Mudou a instrução do app: use uma pasta nova, porque a resposta antiga foi escrita para a instrução antiga.

## Vários agentes ao mesmo tempo

- Uma pasta para cada um, fora do repositório. O comando limpa e regrava os pedidos da pasta de `--cerebro`: nunca aponte para a pasta de outro.
- Para usar as respostas do cérebro enquanto ele trabalha, copie e rode na cópia o mesmo comando, com as mesmas frases, o mesmo perfil e a mesma ordem: `cp -r PASTA_DO_CEREBRO SUA_PASTA/conversa-1`. Para pegar as que chegaram depois, copie de novo para `conversa-2`.

## O que isto não mostra

- Para ver a reserva (o app sem o cérebro), rode as mesmas frases sem `--cerebro`.
- Isto testa as instruções e a conferência do app. Não prova o que o modelo de verdade vai responder: isso só se vê com uso real.

## A prova (muitos pedidos, corrigidos em parte sozinhos)

Pedidos de seis pessoas inventadas, cada um na conta dela e do zero, com a resposta certa ao lado. Em `prova/`:

- `contas/*.json`: as contas, no formato do app. Saem de `montar-contas.ts`; `conferir-contas.ts` compara com os totais da folha e vê se cada pedido aponta para uma linha que existe.
- `pedidos-a.json`: a frase, o certo, o grave e, em `muda`, o que tem de mudar nos dados (a escrita está explicada em `foto.ts`).
- `amostra-40.txt`: 40 pedidos, pelo menos 2 de cada tipo.

```
npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/prova/provar.ts --saida /tmp/prova.txt
npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/prova/provar.ts --pedidos 1,5,10-20 --tipo data --pessoa rafael
npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/prova/provar.ts --lista scripts/teste-conversa/prova/amostra-40.txt --cerebro PASTA
```

- Com `--teste`, cada pedido roda na conta do modo teste: é onde entra primeiro o que ainda não vale para todos (hoje, mudar por `mudancas`).
- Com `--cerebro` funciona como no `conversar.ts`: `A001-pedido.txt`, `A001-formato.json`, `A001-resposta.json`. A tela só diz o que falta. A pasta nunca tem a resposta certa, mas `prova/` tem: quem faz o papel do cérebro não abre `prova/`.
- Terminou? O mesmo comando com `--saida ARQUIVO` (fora da pasta do cérebro) escreve a correção: o que a pessoa leu, o que mudou de quanto para quanto, o livre de dezembro e janeiro, e se "desfazer" devolveu tudo.
- Nota com "?" ou "ler" é para uma pessoa conferir. O teste não julga se o texto está bom.
- `--prova ARQUIVO` usa outros pedidos no mesmo formato; `--juntos 2` usa menos a máquina (o máximo é 3).
