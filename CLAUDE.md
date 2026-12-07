# Meu Banqueiro: notas para o Claude

App de finanças pessoais (Next.js 15, PWA) com bot no WhatsApp. Hoje com duas pessoas (o Lucas, que administra, e a Maria Clara), pensado para crescer. Tudo em português simples.

## Quando o Lucas pedir "a auditoria" (ou "aquela auditoria completa")

Ele já pediu várias vezes e o escopo é sempre o mesmo. Não precisa perguntar; faça tudo:

1. **Operacional**: achar os erros que já acontecem e os que vão acontecer, para prevenir. Inclui:
   - as datas que se aproximam (virada de mês e de ano, fevereiro, dias 29 a 31, feriados);
   - os cálculos do dinheiro;
   - o WhatsApp (janela de 24 horas, trava do mês) e os agendamentos (crons da Vercel e o reserva do GitHub);
   - o banco (Redis), a segurança e o isolamento entre as pessoas;
   - os custos (Vercel, Upstash, Claude, Meta);
   - os erros da Vercel dos últimos 7 dias.

   Cada achado é reproduzido com dados fictícios antes de ser chamado de erro.
2. **Design**: todas as telas, com dados fictícios, em:
   - iPhone, Android pequeno, iPad em pé, iPad deitado e computador;
   - tema claro e escuro.

   Procurar quebras, contraste, áreas de toque, consistência, textos e fluxos (quantos toques para anotar, pagar e ver quanto dá para gastar).
3. **Pesquisa de mercado aprofundada e atual, sempre com fontes**:
   - apps de finanças no Brasil e fora;
   - bots de finanças no WhatsApp;
   - o que os bancos estão lançando;
   - mudanças da Meta, da Apple (PWA) e da Vercel que nos afetam;
   - padrões de design que valem trazer.
4. **Comparar com a auditoria anterior**: o que mudou e o que ficou pendente. As anteriores estão publicadas como páginas ("Auditoria e próximos passos", 3/12).
5. **Agir**: o que for erro confirmado, corrigir, testar e publicar (o Lucas autorizou de antemão publicar correções e melhorias). O que for decisão de produto ou custo vai para um painel de decisão: uma página com o que mudar e por quê.
6. **Entregar** em português simples e visual, sem jargão.

## Regras fixas

- Só dados fictícios em telas, testes, vídeos e páginas. Nunca ler dados reais nem de produção.
- Nunca colocar telefones pessoais nem e-mail no repositório ou em serviços externos. Nunca imprimir segredos.
- Mensagem real no WhatsApp: confirmar com o Lucas antes de mandar.
- Para a Maria Clara, nunca falar em "administrador".
- Os dados de cada pessoa ficam separados.
- Antes de publicar, rodar:
  - `npx tsc --noEmit`
  - `npm test`
  - `env -u KV_REST_API_URL -u KV_REST_API_TOKEN -u BLOB_READ_WRITE_TOKEN -u ANTHROPIC_API_KEY -u DADOS_INICIAIS npm run build`
- Publicar = enviar para a branch padrão do GitHub (a de produção na Vercel). Um app já aberto só pega a versão nova depois de fechar e abrir de novo.
