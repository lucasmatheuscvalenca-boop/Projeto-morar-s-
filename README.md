# Meu Banqueiro — controle financeiro pessoal

App de uso pessoal que faz o mesmo que a planilha *Controle Financeiro* (mesmas contas, mesmas fórmulas), com:

- **App no celular** (Samsung/Android e iPhone), instalado pela tela inicial — não vai para loja nenhuma.
- **Notificações** de contas vencendo, mês novo, saldo que passou para o mês seguinte, lembrete de guardar e cada lançamento feito pelo WhatsApp.
- **Lembretes que cobram**: a cada 2 horas (9h às 21h) enquanto você não atualiza o dia. Com 1 atualização ficam 13h, 17h e 21h; com 2, só 21h; com 3 ou “nada hoje”, param. No dia seguinte recomeça. Disparados de hora em hora pelo GitHub Actions (`.github/workflows/lembretes.yml`), porque o cron grátis da Vercel roda só uma vez por dia.
- **Categorias de gasto** escolhidas sozinhas pelo nome (Mercado, Alimentação, Transporte…), com limite por mês e aviso em 80% e 100%.
- **WhatsApp**: mande “gastei 45,90 no mercado” e ele anota, recalcula tudo e responde com o novo “gaste como quiser”.
- **Login com senha**: só você entra. O WhatsApp só aceita o seu número.

> **Privacidade:** este repositório guarda só o código. Os seus dados ficam no banco de dados (e no arquivo de backup), nunca no Git. Mesmo assim, recomendo deixar o repositório **privado** (GitHub → Settings → General → Danger Zone → Change visibility).

## Telas

Três abas embaixo, como as abas de uma planilha, mais o botão **+**. No topo de toda tela ficam o **olhinho** (esconde os valores) e a **engrenagem** (Ajustes).

| Tela | O que tem |
| --- | --- |
| **Mês** | O mês aberto (‹ › troca de mês): gaste como quiser, recebido, a receber, pago, a pagar, meta do mês e quanto guardar; tabelas de **Ganhos** e **Contas** com total (tocar no quadrado paga; tocar na linha edita), compras **no cartão** e os números do mês |
| **Plano** | Próximos 6 meses em dois cenários (só o fixo e com a média de ganhos), parcelas que acabam e quanto liberam, reserva de emergência com data prevista, **metas** (quanto guardar por mês) e a simulação **E se…** |
| **Resumo** | Só o que já aconteceu: médias dos meses fechados, mês a mês com total |
| **+** | Anotar do jeito do WhatsApp, atalhos e os últimos lançamentos com **Desfazer** |
| **Ajustes** | Aparência, notificações, WhatsApp, Claude, regras (10%, 30%, 6 meses, dia 15), feriados, backup — cada um num bloco fechado |
| **Contas fixas e parcelas** | Cadastro único (aberto pelo Plano); cada mês mostra a parcela certa (2/3, 4/8…) sozinho |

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
nada hoje                        → não gastou nada (os lembretes param por hoje)
desfazer
```

Sem nada configurado, um leitor próprio entende essas frases. Com a chave da API do Claude (`ANTHROPIC_API_KEY`), ele entende mensagens mais livres; se a API falhar, volta para o leitor próprio. Áudio ainda não é entendido.

---

## Como está no ar

- **Hospedagem:** Vercel (projeto `controle-financeiro`), com cron diário às 8h de Recife.
- **Dados:** um documento JSON privado por pessoa no **Redis da Upstash** (criado em Vercel → Storage, plano grátis de 500 mil comandos por mês). Ler custa um comando; gravar compara a versão e grava num passo só, para nada se perder quando duas mensagens chegam juntas. O app mede o uso do mês e avisa o administrador na metade, em 80% ou se o ritmo estourar. Cópia de segurança automática todo dia (120 dias no banco, mais uma segunda cópia no Vercel Blob por 60 dias). Sem o Redis configurado, o app usa o Vercel Blob (o armazenamento antigo), de onde os dados são trazidos uma vez na primeira leitura em produção.
- **WhatsApp e Claude:** configurados em **Ajustes**, dentro do app. As chaves ficam criptografadas (AES-256-GCM).
- **Claude no WhatsApp:** modelo escolhido em Ajustes, com **limite de gasto** (padrão US$ 20 no total). Ao bater o limite, o app volta para o leitor próprio e continua anotando.

### WhatsApp (uma vez, na Meta)

Em Ajustes → WhatsApp o app pede só o **token permanente**, a **chave secreta do app** e o seu número. Com isso ele descobre a conta e o número sozinho, registra o webhook na Meta e manda uma mensagem de teste. Os passos na Meta estão na própria tela.

---

## Desenvolvimento

```bash
npm install
cp .env.example .env.local   # preencha APP_PASSWORD e AUTH_SECRET (os dados ficam em .data/)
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
src/lib/store.ts      armazenamento (Redis da Upstash, Vercel Blob ou arquivo local)
src/lib/redis.ts      cliente do Redis (REST) e medidor do uso do mês
src/lib/repo.ts       operações, desfazer, backup
src/lib/config.ts     WhatsApp e Claude configurados no app, limite de gasto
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
