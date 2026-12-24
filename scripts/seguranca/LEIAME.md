# Segurança: atacar o app no ambiente de mentira

Nunca roda contra a internet: os dois programas recusam qualquer endereço que não seja desta máquina.

1. Monte o app e suba o ambiente de teste (ver `CLAUDE.md`).
2. `node scripts/seguranca/atacar.mjs` tenta entrar por todos os lados: botões sem sessão, sessões inventadas, pessoa comum
   na Gestão, uma pessoa mexendo na outra, avisos falsos de pagamento e de WhatsApp, chute de senhas e de presentes, arquivos
   do servidor, desvios para outro site e texto com código dentro. Cada linha "ABERTA" é uma porta para fechar.
   Para ir mais rápido, rode em dois ambientes ao mesmo tempo: `atacar.mjs botoes` em um e `atacar.mjs portas` no outro
   (`ALVO=http://127.0.0.1:3301 MB_TESTE_DIR=/tmp/mb-teste-1`).
3. `node scripts/seguranca/telas.cjs` abre todas as telas num navegador de verdade e lista o que a proteção barrou sem querer.

O ataque estraga os dados de mentira: suba o ambiente de novo antes de usar as telas.
