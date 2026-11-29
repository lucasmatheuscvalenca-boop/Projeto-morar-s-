# Controle financeiro — app pessoal

App de uso pessoal que faz o mesmo que a planilha *Controle Financeiro* (mesmas contas, mesmas fórmulas), com:

- **App no celular** (Samsung/Android e iPhone), instalado pela tela inicial — não vai para loja nenhuma.
- **Notificações** de contas vencendo, mês novo, saldo que passou para o mês seguinte, lembrete de guardar e cada lançamento feito pelo WhatsApp.
- **WhatsApp**: mande “gastei 45,90 no mercado” e ele anota, recalcula tudo e responde com o novo “gaste como quiser”.
- **Login com senha**: só você entra. O WhatsApp só aceita o seu número.

> **Privacidade:** este repositório guarda só o código. Os seus dados ficam no banco de dados (e no arquivo de backup), nunca no Git. Mesmo assim, recomendo deixar o repositório **privado** (GitHub → Settings → General → Danger Zone → Change visibility).

## Telas

| Tela | O que tem (equivale na planilha) |
| --- | --- |
| **Início** | Mês atual: gaste como quiser, recebido, a receber, pago, a pagar; meta do mês; total guardado e reserva de emergência; últimos lançamentos; lista de meses (aba *Início*) |
| **Mês** | Tudo da aba do mês: ganhos (comissão de 10% automática, status, parcial), parcelas e contas fixas com “pago”, contas avulsas e gastos, compras no cartão, guardado e meta de 30%, contratos, comparativo com o mês anterior, dias úteis, projeção |
| **Contas fixas e parcelas** | Cadastro único; cada mês mostra a parcela certa (2/3, 4/8…) sozinho |
| **Resumo** | Totais e médias do período (médias só dos meses finalizados), meses que bateram os 30% |
| **Lançar** | Campo rápido (escreve como no WhatsApp) ou formulário |
| **Ajustes** | Notificações, WhatsApp, últimas alterações com “desfazer”, regras (10%, 30%, 6 meses, dia 15), feriados, backup |

As regras são as da planilha: ganho = ganho manual ou 10% do valor do sistema; *preciso ganhar* = contas ÷ 0,7; *gaste como quiser* = (recebido − pago) − guardado; depois do dia 15, o que ficou a receber passa como “Saldo do mês anterior”; reserva = 6 × média das contas dos meses já começados; dias úteis com feriados nacionais (inclui Carnaval). Os testes em `tests/` conferem esses números com os da planilha.

**Compras no cartão de crédito** (“comprei tênis 299 no cartão”) ficam listadas à parte e não somam nas contas do mês, porque o valor já entra quando a fatura for lançada — assim nada conta duas vezes.

## O que dá para mandar no WhatsApp

```
gastei 45,90 no mercado          → gasto pago hoje
uber 23 ontem                    → gasto com data
gastei 50 no mercado e 20 na farmácia
comprei tênis 299 no cartão      → vai para a fatura
paguei o telefone                → marca a parcela do mês como paga
paguei 670 do cartão             → marca a conta e ajusta o valor
recebi 900 do Dr. Silva      → recebido (ou parcial, se for menos)
fechei contrato de 15 mil com Dr. Fulano → comissão prevista de 10%
guardei 1000
resumo · contas · a receber · gastos
desfazer
```

Sem nada configurado, um leitor próprio entende essas frases. Com a chave da API do Claude (`ANTHROPIC_API_KEY`), ele entende mensagens mais livres; se a API falhar, volta para o leitor próprio. Áudio ainda não é entendido.

---

## Como colocar no ar (uma vez)

Tudo cabe nos planos gratuitos da Vercel (app + cron diário) e do Neon (banco Postgres).

### 1. Projeto e banco na Vercel

1. Em [vercel.com](https://vercel.com) → **Add New → Project** → importe este repositório.
2. No projeto: **Storage → Create → Neon (Postgres)** → conecte ao projeto. Isso cria a variável `DATABASE_URL` sozinho. (Qualquer Postgres serve: Supabase, etc.)
3. Gere as chaves (no seu computador, com Node 20+): `npm install && npm run vapid`. Saem `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `AUTH_SECRET`, `CRON_SECRET` e `WHATSAPP_VERIFY_TOKEN`.
4. Em **Settings → Environment Variables**, cadastre:

| Variável | Valor |
| --- | --- |
| `APP_PASSWORD` | a senha para entrar no app |
| `AUTH_SECRET` | gerado no passo 3 |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | gerados no passo 3 |
| `VAPID_SUBJECT` | `mailto:` + um e-mail seu |
| `CRON_SECRET` | gerado no passo 3 (a Vercel usa para chamar o alerta diário) |
| `APP_TIMEZONE` | `America/Recife` |

5. **Deployments → Redeploy**. As tabelas do banco são criadas sozinhas no primeiro acesso.
6. Opcional e recomendado: **Settings → Deployment Protection** deixa os endereços de *preview* fechados. O endereço principal fica protegido pela senha do app (o webhook do WhatsApp e o cron precisam ficar acessíveis; ambos são protegidos por assinatura/segredo).

### 2. Seus dados da planilha

Abra o app, entre com a senha, vá em **Ajustes → Backup → Importar backup** e escolha o arquivo `.json` com os dados da planilha (ele não fica no repositório). Depois disso o app vira o lugar oficial dos lançamentos.

### 3. Instalar no celular e ligar as notificações

- **Samsung / Android**: abra o endereço do app no Chrome ou Samsung Internet → menu ⋮ → **Adicionar à tela inicial / Instalar app**. Abra pelo ícone → **Ajustes → Ligar notificações**.
- **iPhone** (iOS 16.4 ou mais novo): abra no **Safari** → **Compartilhar → Adicionar à Tela de Início**. Abra pelo ícone → **Ajustes → Ligar notificações**. (No iPhone, as notificações só funcionam com o app aberto pela Tela de Início.)

O alerta diário roda às 8h de Recife (`vercel.json`).

### 4. WhatsApp (Meta WhatsApp Cloud API)

1. Em [developers.facebook.com](https://developers.facebook.com) → **Meus apps → Criar app** → tipo **Empresa** → adicione o produto **WhatsApp**.
2. Em **WhatsApp → Configuração da API**: anote o **Phone number ID** do número de teste que a Meta fornece e, em “Para”, cadastre e confirme **o seu celular** (é ele que vai mandar as mensagens).
3. Token permanente: **Configurações do negócio → Usuários do sistema → Adicionar** (admin) → **Gerar token** para o app, com as permissões `whatsapp_business_messaging` e `whatsapp_business_management`. (O token temporário da tela de configuração expira em 24h.)
4. **Configurações do app → Básico → Chave secreta do app** (App Secret).
5. Na Vercel, cadastre e faça redeploy:

| Variável | Valor |
| --- | --- |
| `WHATSAPP_TOKEN` | token do passo 3 |
| `WHATSAPP_PHONE_NUMBER_ID` | do passo 2 |
| `WHATSAPP_APP_SECRET` | do passo 4 |
| `WHATSAPP_VERIFY_TOKEN` | gerado pelo `npm run vapid` |
| `WHATSAPP_ALLOWED_NUMBER` | seu número só com dígitos, ex.: `5581999999999` |

6. Em **WhatsApp → Configuração → Webhook**: URL de callback `https://SEU-APP.vercel.app/api/whatsapp` (a tela Ajustes mostra a URL certa), token de verificação = `WHATSAPP_VERIFY_TOKEN`. Clique em **Verificar e salvar** e assine o campo **messages**.
7. Salve o número de teste da Meta nos contatos e mande **oi**.

Pelas regras atuais da Meta, as respostas a mensagens que você mesmo manda (dentro de 24h) não são cobradas. O app só responde; ele não inicia conversas no WhatsApp — os avisos vão pelas notificações do celular.

### 5. Claude (opcional)

Crie uma chave em [platform.claude.com](https://platform.claude.com) e cadastre `ANTHROPIC_API_KEY`. O modelo padrão é `claude-opus-5-5` com esforço baixo (troque em `ANTHROPIC_MODEL`). Cada mensagem custa frações de centavo.

---

## Desenvolvimento

```bash
npm install
cp .env.example .env.local   # preencha DATABASE_URL e APP_PASSWORD
npm run dev                  # http://localhost:3000
npm test                     # confere as fórmulas com os números da planilha
npm run typecheck
```

Estrutura:

```
src/lib/finance.ts    fórmulas da planilha (função pura, testada)
src/lib/parser.ts     leitor de mensagens em português
src/lib/ai.ts         leitura com Claude (opcional)
src/lib/commands.ts   executa a mensagem e monta a resposta (WhatsApp e app)
src/lib/repo.ts       banco de dados, desfazer, backup
src/lib/notify.ts     alertas diários
src/app/api/whatsapp  webhook da Meta
src/app/api/cron      alerta diário
public/sw.js          service worker das notificações
```

## Segurança

- Tudo exige login, exceto o webhook do WhatsApp (assinatura `X-Hub-Signature-256` conferida com o App Secret e só o seu número é aceito) e o cron (`CRON_SECRET`).
- Cada mensagem do WhatsApp é processada uma vez só (a Meta às vezes reenvia).
- Toda mudança feita por mensagem pode ser desfeita (“desfazer” ou Ajustes → Últimas alterações).
- O site pede para não ser indexado por buscadores.
