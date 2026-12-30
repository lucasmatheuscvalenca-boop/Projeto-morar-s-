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
5. **Agir**: o que for erro confirmado, corrigir, testar e publicar (o Lucas autorizou de antemão publicar correções e melhorias; o que muda o visual ele vê antes). O que for decisão de produto ou custo vai para um painel de decisão: uma página com o que mudar e por quê.
6. **Entregar** em português simples e visual, sem jargão.

## Quando o Lucas pedir uma "auditoria mecânica"

Faça no modelo aprovado em 18/12 e corrija o que achar, sem perguntar. As ferramentas e o passo a passo estão em `scripts/auditoria-telas/LEIAME.md`. Em resumo:

1. Suba o ambiente de teste com as 14 contas de mentira.
2. Rode a rodada completa: 22 telas, 5 tamanhos, claro e escuro, cerca de 2.156 telas. O medidor acusa:
   - texto sobreposto ou encostado;
   - número em cima de barra;
   - texto colado na borda, saindo da caixa, saindo da tela ou cortado;
   - pedaço sozinho na linha.
3. Confira cada achado com foto de perto antes de chamá-lo de defeito.
4. Corrija no app. Se for falso alarme, corrija o medidor.
5. Rode de novo até dar 0 defeitos.
6. Publique seguindo as regras abaixo.
7. Entregue uma página de antes e depois:
   - números no topo;
   - fotos lado a lado;
   - "Ficou anotado" para o que não deu para resolver ou é decisão dele.

Na auditoria completa, a parte de design (item 2 acima) também usa essa rodada como base.

## Quando o Lucas mandar um vídeo de referência

Adapte no padrão aprovado no comercial de 24/12, sem perguntar o básico: a estrutura do vídeo dele, com a nossa marca, legenda, o mesmo narrador e uma parte do app que os outros vídeos ainda não mostraram. A receita, o que já foi mostrado e as ferramentas estão em `scripts/videos/LEIAME.md`. Nada é agendado ou postado sem o ok dele.

## Quando o Lucas pedir "minhas falas" ou "minha frase sobre o Meu Banqueiro"

Ele guarda as próprias definições do app num documento particular chamado **"Minhas falas sobre o Meu Banqueiro"** (nos artefatos da conta dele; achar pelo nome). Traga as falas com as palavras exatas dele, sem reescrever; versão arrumada só se ele pedir. Quando ele explicar o que o Meu Banqueiro é, acrescente a fala nova lá, com a data. As falas não ficam no repositório, porque ele é público.

O slogan aprovado em 24/12 é **"Antes de gastar, uma vírgula."**. Com a logo na tela, a vírgula da frase é escrita normal (a logo nunca aparece duas vezes). Nos vídeos, cada um termina com a própria frase; o slogan só entra quando combina.

## Regras fixas

- **Visual, só depois do ok do Lucas** (26/12). Post, vídeo, story, site e tela do app: primeiro a imagem, com duas ou três opções e o porquê em uma linha. Ele escolhe, e aí vai para o ar. Correção de defeito que devolve a tela ao que ele já aprovou não precisa.
- Só dados fictícios em telas, testes, vídeos e páginas. Nunca ler dados reais nem de produção.
- Nunca colocar telefones pessoais nem e-mail no repositório ou em serviços externos. Nunca imprimir segredos.
- Mensagem real no WhatsApp: confirmar com o Lucas antes de mandar.
- Para a Maria Clara, nunca falar em "administrador".
- Os dados de cada pessoa ficam separados.
- Antes de publicar, rodar:
  - `npx tsc --noEmit`
  - `npm test`
  - `env -u KV_REST_API_URL -u KV_REST_API_TOKEN -u BLOB_READ_WRITE_TOKEN -u ANTHROPIC_API_KEY -u DADOS_INICIAIS npm run build`
- Depois de cada atualização não precisa da auditoria pesada (pedido do Lucas em 18/12): basta conferir se tem bug, com os três comandos acima e uma olhada nas telas que mudaram. A auditoria mecânica completa só roda quando ele pedir.
- Publicar = enviar para a branch padrão do GitHub (a de produção na Vercel). Um app já aberto só pega a versão nova depois de fechar e abrir de novo.

## Ambiente de teste (dados fictícios)

Para abrir as telas sem tocar na produção:

- `npm ci`, depois o build do jeito acima, depois `scripts/teste-local/subir.sh`.
- Fica em `http://127.0.0.1:3300`, com rede falsa (nada sai para Asaas, Meta nem Claude) e o relógio parado em 12/12/2026.
- Entrar como quem administra: deixar o usuário vazio, senha `teste123`. Pessoas de mentira (bruno, carla, diego, elisa, fabio, gabi, heitor, nina): senha `senha-teste-123`.
- Parar: `kill $(cat /tmp/mb-teste/pid)`. Não rodar o build com ele no ar.

## O escritório (os agentes)

Pedido pelo Lucas em 26/12: **sempre** usar os agentes para implementar. Quem é quem e o caminho de cada pedido: `docs/escritorio.md`. Os arquivos ficam em `.claude/agents/`.

- Cinco equipes: **Operação** (9), **Mídia** (7), **Site e App** (5), **Comercial** (3) e **Cuidado com o cliente** (3). Cada uma tem um coordenador. Mais **Desenvolvimento e Otimização** (3: `criador`, `otimizador`, `olheiro`), que pensa em ideias, vota e fala direto com o Lucas. Acima deles, o **CEO**. Ao lado, o **Juiz** e o **Construtor**.
- **Toda mensagem dele vai para a equipe certa** (26/12). A conversa principal lê, escolhe pela tabela "Quem recebe cada mensagem" de `docs/escritorio.md`, escreve o briefing com as palavras dele e diz na resposta com qual equipe ficou.
- **Trabalho em escala, por prioridade** (27/12, no lugar de "todos ao mesmo tempo"): primeiro erro, depois o resto da Operação, depois as outras equipes; a Mídia por último, salvo peça com data marcada. Dois agentes por vez, no máximo três, e um só programador nos mesmos arquivos. Detalhes em "A escala", em `docs/escritorio.md`.
- **Três caminhos, conforme o risco, e publicação em pedaços** (aprovado em 27/12, no lugar de "tudo passa por todos"). Rápido (texto, cor, defeito simples): faz, testes, no ar. Normal (tela ou função nova): faz, outro confere, testes, no ar. Completo (dinheiro, WhatsApp, senha, dado de pessoa, cobrança): provas antes, faz, revisor, especialistas, CEO e Juiz, no ar. Só erro sério segura a publicação; erro achado vira teste. Detalhes em "Como um pedido anda", em `docs/escritorio.md`.
- Eles são imparciais: elogio e crítica com prova.
- Rodam dentro da conversa, sem custo novo, mas gastam o limite do plano do Lucas.
- Nesta conversa um agente recém-criado pode não aparecer pelo nome: use um agente comum e mande ler o arquivo dele.
- **Widget "Escritório agora"** (pedido do Lucas em 30/12): página particular nos artefatos dele (achar pelo nome) com quantos agentes estão trabalhando, de qual equipe, o que cada um faz e em que passo está. Atualizar a cada agente que começa ou termina: ler e regravar o documento `quadro/agora` do banco da página, com `atualizado` na hora certa. Só agente de verdade conta, e o texto é em português simples, sem dado de pessoa. Os mesmos dados vão também para os dois widgets da tela inicial, "Escritório agora (Android)" e "Escritório agora (iPad)": neles, regravar só o `data.json` com `publish_files`, sem mexer no resto. Os links não ficam aqui.

## O banqueiro que conversa (WhatsApp e app)

- **Ele é o primeiro a ler, sempre** (pedido do Lucas em 26/12: "não só porque ele é programado, mas ele é real"). Toda mensagem escrita ou falada vai primeiro para o Claude, pela chave do próprio app. O app só responde sozinho a: toque em botão, resposta exata ao que ele perguntou, senha, boleto, chave Pix e anotação seca de coisa conhecida ("uber 25").
- O Claude entende e conversa; o app confere, calcula e grava. Quando o pedido é algo que o app já faz, ele escolhe uma frase de `src/lib/comandos.ts` e o app executa. Função nova da conversa: pôr a frase nessa lista.
- Teto de US$ 5 por pessoa por mês, dentro do limite geral de US$ 100 (27/12; documentos têm conta à parte). Se o Claude falhar ou o teto acabar, o modelo leve responde; se os dois falharem, a leitura do próprio app assume. A assinatura do Claude não pode atender os clientes (regra da Anthropic).
- Uma mensagem de cada vez por pessoa (`naVez`, em `src/lib/fila.ts`), para duas mensagens seguidas não se atropelarem.
- Para as pessoas, quem conversa é o Meu Banqueiro. Nunca dizer que é o Claude (isso é só do Lucas).
- Todo número da resposta é conferido com os dados da pessoa (`src/lib/quadro.ts`). Número que não bate, a resposta não sai.
- O que a pessoa conta sobre como recebe fica em `fontes`; o resto, em `sobre`. Ela vê com "o que você sabe de mim?" e apaga com "esquece…".
- Ele puxa conversa no máximo uma vez por dia, das 10h às 20h, e não insiste se a pessoa não responder. "Para de me perguntar" desliga.
- **Personalizar é a pessoa explicar como separa o dinheiro dela** (correção do Lucas em 26/12): "separo em casa, carro e filha", "uber é do trabalho, não é lazer", "a comissão é para o aluguel". O app cria os grupos, leva para eles o que já estava anotado e as contas do mês, e mostra assim em Para onde vai, em Contas fixas e em Ajustes → Como você separa (`src/lib/separar.ts`). Na dúvida de onde entra alguma coisa, pergunta. O que ela diz vale mais que o que o app supôs, e tudo tem volta. Quem já usa há alguns dias recebe a pergunta "Como você separa o seu?" uma vez só.
- Mudar a tela (o que aparece primeiro, esconder, avisos, aparência, foco, respostas curtas) também funciona, mas só quando a pessoa pede na conversa (`src/lib/meuJeito.ts`): não é oferecido nem tem tela.
- "Posso comprar?": o número de parcelas é calculado para cada pessoa e cada preço (de 2 a 12), nunca um número fixo.
- **Modo teste** (28/12): do número de quem administra, "modo teste" abre uma conta de mentira (`src/lib/modoTeste.ts`) e "sair do teste" volta. Nada do teste entra na conta de verdade, e o custo do Claude conta no limite do mês.
- Assunto que não é dinheiro: responde curto e volta. A Meta proíbe assistente geral no WhatsApp, então nunca anunciar o app como "IA que responde tudo".

## Agentes automáticos (tarefas agendadas)

Cada um roda numa sessão nova e segue as regras deste arquivo. Nenhum lê dados reais nem manda WhatsApp.

- **Vigia de erros** e **Design**: pausados para não gastar o plano do Claude. O Lucas pede no chat quando quiser ("roda o vigia", "roda o design"); a receita de cada um está guardada na tarefa agendada, é só disparar.
- **Pendências** (toda semana): atualiza `docs/pendencias.md` e manda a lista.
- **Mudanças de fora** (todo mês): Meta, Apple (PWA), Vercel e Asaas, com fontes.
- **Custos e proteção** (todo mês): gasto na Vercel, pacotes com falha conhecida, segredos no código, repositório.

A lista do que está parado fica em `docs/pendencias.md`.

## Cópia de segurança fora da Vercel

`.github/workflows/copia.yml` chama `/api/cron/copia` uma vez por dia e guarda o pacote trancado por 30 dias. Só roda com o repositório privado e com `COPIA_SENHA` (12 caracteres ou mais) cadastrada na Vercel. Para abrir um pacote: `scripts/abrir-copia.mjs`. A senha fica só com o Lucas e na Vercel: nunca pedir no chat, nunca imprimir.
