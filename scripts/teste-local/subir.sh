#!/bin/bash
# Sobe o app nesta máquina com dados fictícios, rede falsa (nada sai para Asaas, Meta nem Claude) e o relógio
# parado em 12/12/2026. Antes: npm ci e o build (o comando está no CLAUDE.md). Entrar: senha teste123.
# Uso: scripts/teste-local/subir.sh  (fica em http://127.0.0.1:3300; parar com: kill $(cat "$MB_TESTE_DIR/pid"))
# Para subir mais de um ao mesmo tempo (uma cópia do repositório cada): MB_TESTE_PORTA=3301 MB_TESTE_DIR=/tmp/mb-teste-1 scripts/teste-local/subir.sh
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
PORTA="${MB_TESTE_PORTA:-3300}"
export MB_TESTE_DIR="${MB_TESTE_DIR:-${TMPDIR:-/tmp}/mb-teste}"
rm -rf "$MB_TESTE_DIR" && mkdir -p "$MB_TESTE_DIR"
cp "$AQUI/dados-ficticios.json" "$MB_TESTE_DIR/dados.json"
cd "$RAIZ"
AMB=(env -u KV_REST_API_URL -u KV_REST_API_TOKEN -u BLOB_READ_WRITE_TOKEN -u BLOB_STORE_ID -u DADOS_INICIAIS
  NODE_OPTIONS="--require $AQUI/rede-falsa.cjs --require $AQUI/relogio.cjs"
  DATA_FILE="$MB_TESTE_DIR/dados.json" APP_URL=http://127.0.0.1:$PORTA APP_PASSWORD=teste123
  AUTH_SECRET=segredo-de-teste-local-123456789 CRON_SECRET=cron-teste WHATSAPP_APP_SECRET=segredo-falso-zap
  WHATSAPP_TOKEN=token-falso WHATSAPP_PHONE_NUMBER_ID=000111 WHATSAPP_ALLOWED_NUMBER=5511988880000
  ANTHROPIC_API_KEY=sk-ant-falsa-de-teste)
# pessoas de mentira para as telas de gestão (senha de todas: senha-teste-123)
"${AMB[@]}" npx tsx --tsconfig tsconfig.test.json "$AQUI/pessoas.ts" > "$MB_TESTE_DIR/pessoas.log" 2>&1
nohup "${AMB[@]}" node node_modules/next/dist/bin/next start -p "$PORTA" > "$MB_TESTE_DIR/server.log" 2>&1 &
echo $! > "$MB_TESTE_DIR/pid"
for i in $(seq 1 30); do curl -fsS -o /dev/null http://127.0.0.1:$PORTA/login && break; sleep 1; done
echo "No ar em http://127.0.0.1:$PORTA (pasta: $MB_TESTE_DIR)"
