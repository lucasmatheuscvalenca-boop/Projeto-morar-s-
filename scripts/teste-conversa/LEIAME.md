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

1. Rode com `--cerebro pasta`. Quando o app chama o cérebro, o pedido inteiro fica em `NNN-pedido.txt` e o formato da resposta em `formato.json`.
2. Leia o pedido, escreva em `NNN-resposta.json` exatamente o que ele pede, no formato (todos os campos).
3. Rode de novo com as mesmas frases: o app recebe a sua resposta, confere os números e mostra o que a pessoa veria.

Isso testa as instruções e a conferência do app. Não prova o que o modelo de verdade vai responder: isso só se vê com uso real.
