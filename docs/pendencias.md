# Pendências do Meu Banqueiro

Lista única do que está parado. Quem mexe: o Claude (nas sessões e no agente semanal de pendências).
Regras: nada de dado pessoal aqui. Item feito ganha [x] e a data; depois de um mês, some.

Atualizado em: 19/12/2026

## Com o Lucas

- [ ] **Prioridade 1 · Ligar o "Continuar com Google"** (o código já está publicado; o botão só aparece depois disto, uma vez só, uns 10 minutos): no Google Cloud (console.cloud.google.com), criar um projeto, configurar a tela de consentimento como "Externo" e publicar, e criar uma credencial "ID do cliente OAuth" do tipo "Aplicativo da Web" com os dois endereços de retorno: `https://meubanqueiro.com/api/google/volta` e `https://www.meubanqueiro.com/api/google/volta`. Depois, guardar na Vercel (Settings → Environment Variables, Production) o ID como `GOOGLE_CLIENT_ID` e a chave secreta como `GOOGLE_CLIENT_SECRET`, e publicar de novo (Redeploy). Nunca colar essas chaves no chat.
- [ ] Deixar o repositório do código privado no GitHub (Settings → General → Danger Zone → Change visibility).
- [ ] Testar o Pix que renova sozinho (já ligado): assinar o mensal com o próprio CPF, ver se o banco oferece o Pix Automático, e cancelar.
- [ ] Ligar a cópia fora da Vercel: criar uma senha comprida (12 letras ou mais), guardar num lugar seguro e cadastrar na Vercel como variável COPIA_SENHA (Settings → Environment Variables, Production). Só funciona com o repositório privado.
- [ ] Decidir o plano da Vercel antes do fim de dezembro (o grátis é só para uso pessoal, sem cobrança de clientes).
- [ ] Trocar a chave de testes do Asaas (a que foi colada no chat).
- [ ] Fazer um pagamento de verdade e uma devolução no Asaas, para conferir o caminho inteiro.
- [ ] Assinar com o próprio cartão e cancelar, antes de ligar "Mensal que renova sozinho (cartão)".
- [ ] Aprovar na Meta o modelo de mensagem "acesso liberado".
- [ ] Decisões da auditoria de 16/12 que faltam: A (modelo "acesso liberado", em espera) e C (bot para quem esconder o telefone, o Lucas pediu mais explicação). G (plano casal) não vai ser feito.
- [ ] Conferir no painel da Meta (WhatsApp Manager) a fatura de outubro e novembro: desde 1/10 a Meta cobra pelas respostas dentro das 24 horas; ver se as 1.000 grátis por mês valem para o número do Banqueiro.
- [ ] Decisões da auditoria de 18/12 (página "Auditoria de 18 de dezembro").
- [ ] Mandar os áudios dos vídeos curtos quando quiser (os vídeos seguem desligados). Em 19/12 o Lucas pediu para deixar todo vídeo para depois, inclusive o novo de 60 segundos.
- [ ] **No futuro:** conversar sobre baixar o app nas lojas. O estudo de 19/12 está na página "Descobrir o banqueiro": Google Play custa US$ 25 uma vez e pede 12 pessoas testando por 14 dias (o app não pode mostrar preço lá dentro); App Store custa US$ 99 por ano e tende a recusar site embrulhado. Até lá, segue instalado pelo navegador, de graça.
- [ ] Depois das dicas e do coordenador do mês: conversar sobre TikTok (sugestão: conta nova só da marca, 10 a 15 vídeos gravados antes, 3 no primeiro dia e depois 1 por dia, cupom só do TikTok) e LinkedIn (pelo perfil dele, o que mostra que o app é dele).
- [ ] Ligar o conector da Vercel nos agentes "Custos e proteção" (e no Vigia, se voltar a usar), em claude.ai/code/routines.

- [ ] Decidir no Boleto qual botão fica em destaque: hoje é "Já paguei" (o preto); a sugestão da auditoria de 18/12 é destacar "Copiar código", que é o que a pessoa faz primeiro.

## Com o Claude

- [ ] Montar os vídeos curtos (depende dos áudios do Lucas).
- [ ] Conferir o primeiro pagamento real por Pix que renova sozinho (depois que o Lucas ligar e testar).
- [ ] Conferir as animações num iPhone de verdade: a conversa no celular sobe curtinho (24 px) para o teclado abrir certo; se o Lucas quiser a subida inteira, testar antes no aparelho dele.
- [ ] Vigiar um erro raro do teste: a tela às vezes avisa que o desenho do servidor e o do aparelho não bateram e se refaz sozinha (a pessoa não perde nada). Quase sempre numa tela que manda para o início ("/comecar" ou "/assinar" já estando dentro). Foram 6 vezes em cerca de 5.600 telas nas primeiras rodadas de 18/12 e mais 2 em 4.116 na segunda auditoria mecânica (uma em "/ajustes", uma em "/assinar"), sem repetir em mais de 560 tentativas. Os relógios do app que podiam causar isso foram conferidos e só rodam depois de a tela abrir. Se voltar, guardar o HTML do servidor e o da tela para comparar.

## Feito há pouco

- [x] 18/12: segunda auditoria mecânica (depois das 7 novidades): 21 telas, 14 contas, 5 tamanhos, claro e escuro, 2.058 telas, 0 defeitos. Corrigido: código do boleto saindo da tela no celular (foto do Lucas; agora quebra só entre os blocos), faixa vermelha do "Apagar" aparecendo embaixo de conta lançada pelo app, valor cortado na tabela de gastos do Relatório no celular pequeno ("Como" foi para baixo do nome), "luz" sozinha na linha, Boleto e Comprovante com a tela vazia no computador (Boleto ganhou o código de barras, conferido com um leitor de verdade, e a lista do que mais vence no mês; Comprovante explica os três jeitos de ele chegar) e boleto que não existe mais (antes uma linha solta, agora um cartão com o que falta pagar no mês). A auditoria passou a medir texto saindo da tela (TELA), fundo de trás aparecendo (VAZA) e a largura certa no celular.
- [x] 18/12: carteira nova no topo do Mês, na entrada e no site (a "carteira do esboço", escolhida pelo Lucas): de couro, meio de lado, com espessura, costura, botão de pressão e notas verdes aparecendo. A de antes era difícil de reconhecer.
- [x] 18/12: animações escolhidas pelo Lucas, publicadas: abrir o app (C, uma vez por dia: o anel se desenha, voa até o número e o número conta de zero), trocar de aba (C), tocar num botão (B), seção que abre (B), folha que sobe (B), número que muda (C: desce contando em vermelho no gasto, sobe em verde no ganho, e espera a conversa fechar), pagar (C), gráficos que crescem (C), trocar de mês (B) e computador (B). Quem pede menos movimento no aparelho vê só um esmaecer curto. A carinha não foi mexida. A auditoria mecânica mede as telas com "menos movimento".
- [x] 18/12: números que encostavam ou ficavam um sobre o outro (fotos do Lucas no Android): gráfico das Contas fixas (cada número procura um lugar livre), Resumo (guardado numa linha só e tabela sem as linhas dos lados, com a letra que cabe), cabeçalho "Todo mês R$ 0,00" escondido, coluna do Plano e quadros do Relatório na largura do maior número, dia da conta descendo para baixo do valor no celular pequeno, mês antes do começo com convite ocupando a tela. A auditoria completa achou e foram corrigidos também: nome longo passando por cima do valor nos Lançamentos, "Minha conta" quebrando em duas linhas nos Ajustes, "da sua parte" espremido no A dois e coluna vazia empurrando o valor para a borda no Relatório. A auditoria agora mede cada texto na tela e acusa o que estiver sobreposto, encostado, em cima de barra, colado na borda, saindo da caixa ou cortado, em 14 contas e 5 tamanhos. Conta de teste nova (Rui) com o caso da foto.
- [x] 18/12: "dia 8" não se separa mais (o número não desce sozinho para a linha de baixo) nas Contas fixas e no Mês. A auditoria ganhou a medida "pedaço sozinho na linha" e a última rodada (1.862 telas, 14 contas) não achou nada encostado.
- [x] 18/12: redesign aprovado de todas as abas, publicado junto: menu enxuto (Agenda sem repetir; Planos e Contas da casa dentro do Plano), Plano novo com as metas dentro, A dois (contas da casa e meta juntos numa tela só), Lançamentos com os meses em botões e o cartão do lado, Contas fixas com o gráfico dos próximos 12 meses, Ajustes em quatro grupos, Gestão em dois lados, Suporte novo. Regra nova: em tela larga nada de vão vazio (colunas terminam juntas; conta vazia ocupa a tela).
- [x] 18/12: conversa do app em cartões (variação A): "quanto posso gastar" em cartão, gastos num cartão só com Desfazer, aviso de passou do dia com faixa vermelha, atalhos numa fileira, conversa vazia com exemplos. O WhatsApp continua em texto. Falta conferir num iPhone e num iPad de verdade.
- [x] 18/12: conversa no iPad abre parada no meio, sem o teclado subir sozinho (falta conferir num iPad de verdade).
- [x] 18/12: ambiente de teste com 13 contas fictícias (inclui quem espera liberação, uso pesado, valores na casa dos milhões e recém-chegada pelo presente) e auditoria automática de todas as telas em 4 tamanhos.
- [x] 18/12: card "Seu retrato" publicado (falta o teste do Lucas com um extrato de verdade em PDF): média dos meses passados do extrato por categoria, rosca com as 4 maiores e o resto, fatura do cartão como fatia com aviso; guardado em `retrato` sem criar meses no app; pedido "meu retrato". O leitor (Claude) passou a devolver `resumo_meses`.
- [x] 17/12: site público fala dos extratos de 3 meses no passo 3 ("Mande os extratos, ou só anote") e no bloco "Lê o extrato do banco", aprovado pelo Lucas.
- 17/12: extratos de 3 meses conferidos com dados fictícios. Corrigido: "saldo Nubank 1200" virava gasto; a comissão que varia era marcada pela média e não pelo que caiu no mês; quem não tem valor fixo ficava sem os ganhos avulsos do mês; o "Livre no mês" da resposta saía atrasado. O começo agora recomenda mandar os extratos, explica o porquê e diz que não é obrigatório.
- [x] 17/12: WhatsApp das pessoas novas auditado (simulação com rede falsa): quem escrevia para o bot sem ter ligado o número (sem o código, com código vencido ou de outro número) ficava sem resposta; agora recebe uma orientação por dia de como ligar. Número que ninguém cadastrou continua sem resposta.
- [x] 17/12: erro real de hoje no app (1 vez): pessoa sem acesso liberado abriu a tela inicial e o app tentou montar o mês antes de levar para a tela do acesso. Agora vai direto; e quem acabou de pagar ou de ser liberado não fica barrado pelos 20 segundos da lista guardada.
- [x] 17/12: auditoria das formas de receber (4 pessoas de mentira, do cadastro a todas as telas). Corrigido: "comissão de 800 do Pedro" virava gasto, agora é ganho; com comissão que muda a cada venda, o valor que caiu preenche o contrato (antes sobrava um contrato de R$ 0); ajuda, dicas e avisos com exemplos de cada forma de receber (sem "salário" para quem não tem fixo).
- [x] 17/12: conta nova começa com uma pergunta só, "como você recebe?" (salário fixo, fixo e comissão, sem valor fixo), e o app já se arruma sozinho; quem tem comissão escreve a porcentagem ou marca que ela muda a cada venda. Quem já usava não é perguntado.
- [x] 17/12: o presente leva o nome da dona do cupom: um cupom de pessoa criado com outro nome passa a mostrar o nome dela, inclusive nos links já enviados.
- [x] 17/12: tela aberta desde antes de uma atualização (aconteceu na entrada em 10/12, 18 tentativas seguidas) agora abre a versão nova sozinha, em vez de prender a pessoa numa tela de erro; isso deixou de contar como erro na Saúde.
- [x] 17/12: Ajustes das pessoas enxugado: saiu "Apagar um mês" (fica só para quem cuida do app) e "Backup" virou "Meus dados" (só baixar, sem restaurar nem termos técnicos).
- [x] 17/12: colocar o app na tela do aparelho virou o passo 1 das boas-vindas, com os passos certos para iPhone, iPad, Android e computador (e botão de instalar onde o navegador deixa); convite na primeira tela para quem ainda usa pelo navegador; mesmo guia em Ajustes → Notificações.
- [x] 17/12: Ajustes: linha da Gestão alinhada com as outras; "Meu cupom de presente" aparece também para quem cuida do app (mandar no WhatsApp, copiar o link); para as pessoas a linha virou "Apagar um mês".
- [x] 17/12: cupom abre o acesso na hora (1 mês grátis contando do dia do cadastro), sem esperar liberação; quem cuida do app continua recebendo o aviso de quem entrou.
- [x] 17/12: revisão das novidades. Compromisso antes das 6h10 agora avisa às 21h da véspera (antes prometia avisar no dia e não avisava); contas vencidas deste mês voltam a aparecer no topo da agenda; "Marcar" abre no dia tocado; o botão do Google some dentro do Instagram/Facebook/TikTok (o Google recusa por ali); conta desativada não entra pelo Google.
- [x] 17/12: agenda nova. No celular, mês com pontos coloridos (vermelho a pagar, verde a receber, violeta compromisso); no iPad e no computador, mês cheio com os nomes. O site ganhou o bloco "Também é a sua agenda" no lugar do "Avisa antes de vencer" (o do extrato ficou).
- [x] 17/12: "Continuar com Google" pronto no cadastro, na entrada e em Ajustes (cada pessoa liga e desliga sozinha; só o identificador é guardado, sem e-mail). Fica escondido até o Lucas cadastrar as duas chaves. Entrar com Apple fica para depois (exige conta paga de desenvolvedor).
- [x] 17/12: "indique e os dois ganham 30 dias" não vai ser feito (decisão do Lucas).
- [x] 17/12: agenda avisa 2 dias antes, na véspera (18h), de manhã no dia (6h se for de manhã, 9h se for depois) e cerca de 1 hora antes; com a janela do WhatsApp aberta, o aviso vai por lá também.
- [x] Oferta do site: botão que troca entre anual (em destaque, com o desconto) e mensal, e garantia de 7 dias. Escolha do Lucas: variação B. Substitui a decisão F. (17/12)
- [x] 18/12: decisão D: área de toque de 44 px nos botões que tinham de 36 a 42 px (o desenho não mudou).
- [x] 18/12: decisão E: "quero guardar 400 por mês" na conversa muda a meta de guardar (antes virava conta fixa).
- [x] 18/12: vibração própria no Android nas notificações; conta nova e pagamento avisam também no WhatsApp de quem cuida do app (só com a janela de 24 horas aberta, sem custo).
- [x] 17/12: usuário "Teste" apagado pelo Lucas.
- [x] 17/12: Pix que renova sozinho ligado (o app ligou sozinho, com a mesma conferência do botão da Gestão).
- [x] 17/12: e-mail de contato do Meu Banqueiro criado e registrado nos Termos, na Privacidade e em "Esqueci a senha" (o endereço fica guardado na Vercel, fora do código).
- [x] 16/12: chave Pix cadastrada no Asaas (o que faltava para o Pix que renova sozinho).
- [x] 17/12: Pix que renova sozinho (Pix Automático pelo Asaas) como opção do mensal; desligado até ligar na Gestão.
- [x] 17/12: pagamento por aproximação para de perguntar depois de 3 "Certo" seguidos no mesmo lugar.
- [x] 17/12: cópia de segurança fora da Vercel (pacote trancado com senha, guardado no GitHub por 30 dias); desligada até cadastrar a senha.
- [x] 17/12: tela "Assinar" não esquece mais a opção escolhida depois de uma mensagem de erro.
- [x] 16/12: sete erros da renovação no cartão corrigidos; telas de gestão mais limpas.
- [x] 16/12: agentes automáticos criados. O Vigia diário e o Design semanal ficam pausados (o Lucas pede quando quiser); seguem ligados: Pendências (sexta), Mudanças de fora (dia 1) e Custos e proteção (dia 3).
- [x] 18/12: Resumo ganhou "Para onde vai o seu dinheiro" (rosca por mês, média e comparação com o mês anterior), no lugar de "Para onde foi" e "Categorias mês a mês".
- [x] 18/12: "Para onde vai o seu dinheiro" ajustado: rosca ao lado da lista em tela larga, "Média" só com dois meses fechados, "O resto" sem comparação, fatura do cartão em violeta. Conferido em 6 tamanhos de tela.
- [x] 18/12: Resumo sem o gráfico "Livre dia a dia" (fica só "Para onde vai o seu dinheiro", que abre a tela no computador). O "por dia até o dinheiro cair" passou a valer também sem saldo do banco: parte do que já entrou, menos o que saiu e a parte de guardar.
- [x] 18/12: avisos de ritmo: puxão de orelha quando o gasto de hoje passa do valor do dia (uma vez por dia, na notificação e, com a janela aberta, no WhatsApp) e elogio no fechamento do dia (no WhatsApp, no máximo a cada 3 dias).
- 18/12: avisos no WhatsApp em card (imagem): ritmo do dia (puxão e elogio, com a fileira de dias até o dinheiro cair), lembretes da agenda, gestão e suporte. A aproximação segue em texto por causa dos botões. Contagem "faltam N dias para o dinheiro cair" passou a incluir o dia em que cai.
- [x] 18/12: auditoria completa depois das atualizações. Corrigido: o "por dia" saltava no dia 1 (contava o salário que ainda não caiu); a fatura que vence antes do salário ficava fora da conta quando o mês seguinte não estava montado; elogio "não gastou nada" depois de compra no cartão; aviso inventava o dia do dinheiro sem data; avisos iam para o número antigo depois de trocar o número; elogio e lembrete da agenda podiam sair em dobro; fontes do card faltavam nas telas de suporte e cadastro; relatório do mês passado mostrava "Sobrou R$ 0,00"; rótulo riscado no gráfico do Plano; reserva "já está pronta" em conta vazia.

## Decisões da auditoria de 18/12 (respondidas pelo Lucas)

- Feito e publicado: Resumo novo (para onde vai de um lado; o que guardou, cada mês e o relatório do outro), explicações ao tocar no Livre e no valor por dia, convite da conta vazia, toque de 44 px nos chips de mês, nomes e contrastes, aproximação em card com botões, retrospectiva do ano (1 a 15 de janeiro), aviso de suporte fora da conversa, blocos do Resumo alinhados em tela larga (rosca maior), pessoa que chega no WhatsApp só com nome de usuário reconhecida, e aviso para quem cuida quando alguém escreve e não é atendido (com o motivo; uma vez por pessoa por dia, até 5 por dia).
- Decidido NÃO fazer: botão para desligar o puxão de orelha (é função do app e vale para todos).
- Esperando o Lucas: conferir a fatura da Meta de outubro e novembro.
- Falta ver num telefone de verdade: o card da aproximação com os botões, a retrospectiva e uma mensagem real de alguém só com nome de usuário.
