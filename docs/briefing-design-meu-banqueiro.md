# Meu Banqueiro: briefing completo para o design

> **Atenção (26/12):** este documento é antigo. As funções e o que o dono não quer continuam valendo; as cores e a letra, não. A marca de hoje é a vírgula com dois olhos, letra Geist fina e o degradê aurora (menta, verde-água e azul), sobre papel ou noite. Veja `docs/escritorio.md` para quem cuida do visual.

> **Para quem vai ler (ChatGPT ou qualquer designer):** este documento descreve, do começo ao fim, o aplicativo **Meu Banqueiro** como ele é hoje: o que ele é, para quem é, como funciona, todas as telas, todos os botões, o visual atual, o histórico de decisões de design e o que o dono não quer de jeito nenhum.
>
> O seu trabalho é **criar o design** (imagens das telas). Depois, essas imagens vão para outra IA (Claude), que escreve o código e implementa exatamente o que foi desenhado. Por isso:
> 1. Desenhe telas que **podem ser feitas em um app web** (HTML e CSS, instalado como app no iPhone, iPad e Mac). Nada que só exista em app nativo.
> 2. **Não invente funções novas** e **não tire informação**. Você pode reorganizar, agrupar, esconder em "abrir/fechar", trocar o jeito de mostrar. Mas tudo o que está listado aqui precisa continuar existindo em algum lugar.
> 3. Use os **dados fictícios** da seção 12, sempre os mesmos, para as telas ficarem coerentes entre si.
> 4. Tudo em **português do Brasil**, com valores no formato **R$ 1.234,56** e datas **dd/mm**.
> 5. Leia a seção 10 (**o que o dono não quer**) antes de desenhar qualquer coisa.

---

## Sumário

1. O que é o Meu Banqueiro
2. Objetivo, e o que ele não é
3. Quem usa
4. Os conceitos (como o dinheiro é contado)
5. Como a pessoa usa no dia a dia
6. Estrutura e navegação (celular, iPad, computador)
7. Todas as telas, uma por uma
8. O design atual (sistema visual completo)
9. Histórico do design: tudo o que já foi testado, aprovado e recusado
10. O que o dono gosta e o que ele não quer
11. Regras técnicas e de acessibilidade para o design ser implementável
12. Dados fictícios para usar nas imagens
13. O que eu quero que você gere (entregáveis e formato)
14. Glossário

---

## 1. O que é o Meu Banqueiro

O Meu Banqueiro é um app pessoal de **controle financeiro do dia a dia**, feito para duas pessoas (um casal), cada uma com os **próprios dados, separados**. Ele nasceu de uma planilha de controle e virou um app instalado no celular, no iPad e no computador.

A ideia central: **ter um banqueiro no bolso**. Você conta o que gastou, pagou, recebeu ou guardou, do seu jeito, e ele anota, organiza e te mostra **quanto ainda dá para gastar no mês**, sem mexer no que precisa ser guardado.

Ele cuida das contas grandes (aluguel, cartão, parcelas) e das pequenas (a coxinha, o Uber, o iFood), que no fim do mês são para onde mais vai o dinheiro.

Formas de anotar:
- **Conversa dentro do app** (como um WhatsApp): "almoço 32 no pix", "paguei a luz", "recebi o salário".
- **WhatsApp de verdade**: o mesmo, mandando mensagem para o número do banqueiro. Aceita texto, áudio e foto ou PDF de comprovante.
- **Botões e formulários** nas telas (marcar como pago, adicionar conta, editar).
- **Foto do comprovante** e **extrato do banco** (PDF, print, CSV, planilha .xlsx): ele lê e lança.

Quem entende as mensagens livres é uma IA (Claude). As mensagens simples ("uber 25") são lidas pelo próprio app.

---

## 2. Objetivo, e o que ele não é

**Objetivo**
- Mostrar, num olhar, **quanto está livre no mês** e **quanto dá para gastar por dia** até o fim.
- Garantir que **30% do que entra seja guardado** (a meta, ajustável).
- Não deixar nenhuma **conta vencer** (avisos, agenda, calendário).
- Planejar os **próximos meses** (parcelas que acabam, sobra prevista, metas).
- Ser **prático**: poucas telas, tudo "na cara", rápido de anotar.

**O que ele NÃO é**
- Não é um banco e não mexe em dinheiro. Não conecta na conta bancária (Open Finance foi recusado de propósito).
- Não é app de investimentos, bolsa ou cripto.
- Não é app de empresa nem de muitos usuários. São duas pessoas.
- Não é um app com "1001 abas". O dono tem medo de o app crescer demais e ficar complicado.
- Não é um chat. A conversa é uma ferramenta para anotar, **não a tela principal** (isso foi testado e recusado, ver seção 9).

---

## 3. Quem usa

- **O dono** (administrador): configura tudo (WhatsApp, chave da IA, áudio, backup). Usa iPhone, iPad e Mac.
- **A parceira** (segunda usuária): tem login próprio e só vê os dados dela. Ela **nunca** vê a palavra "administrador" nem as configurações técnicas.
- Os dois **não veem os dados um do outro**. A única coisa em comum é a **Meta do casal** (juntar um valor juntos até uma data), em que cada um vê a sua parte.
- Perfis de ganho:
  - **Salário fixo (CLT, estágio)**: salário, VR/VA e extras.
  - **Salário e comissões**: um fixo e comissões de contratos que caem no mês seguinte.
- Fuso de Recife (Brasil). Idioma: português, tom próximo e simples ("você").
- Entram com usuário e senha ou **Face ID / digital**. Há o botão do **olho**, que esconde todos os valores (vira "R$ ••••") para usar em público.

---

## 4. Os conceitos (como o dinheiro é contado)

Estes termos aparecem nas telas. O design precisa deixá-los claros.

| Termo | O que é |
|---|---|
| **Livre no mês** | O número principal do app. É o que entra no mês, menos as contas (fixas, parcelas, faturas, avulsas), menos a parte de guardar, menos os gastos do dia a dia já anotados. Começa cheio e **vai diminuindo** a cada gasto. Pode ficar negativo (em vermelho). |
| **Por dia** | O livre dividido pelos dias que faltam no mês. "R$ 59,82 por dia até o fim." |
| **Gasto de hoje** | Quanto foi gasto hoje, comparado com o "por dia". Passou, fica vermelho. |
| **Meta de guardar** | 30% do que entra (padrão, ajustável). O livre já desconta essa parte. |
| **Guardado** | O que a pessoa de fato guardou no mês ("guardei 500"). Ao guardar, o anel do logo completa numa animação. |
| **Reserva de emergência** | Quanto já foi guardado no total, contado em meses de contas (meta: alguns meses guardados). |
| **Contas fixas** | Contas que se repetem todo mês (aluguel, internet) ou toda semana (academia toda segunda). |
| **Parcelas** | Contas que acabam ("celular, parcela 4 de 10"). O Plano mostra quando cada uma termina e libera dinheiro. |
| **Contas avulsas** | Contas de uma vez só, com vencimento e aviso (IPVA dia 20). |
| **Gastos do dia a dia** | Tudo o que é anotado na hora: Uber, mercado, padaria. |
| **Cartão de crédito e fatura** | Cada compra no cartão entra na fatura do mês em que vence (pelo fechamento) e **não soma duas vezes**. A fatura vira uma conta a pagar no mês do vencimento. Pode haver **vários cartões**, cada um com a sua fatura. |
| **Forma de pagamento** | Pix, débito, crédito, dinheiro, VR, boleto. E o banco ("débito do Nubank"). |
| **Ganhos** | Salário (fixo), comissões, VR/VA, extras. Cada um "cai" num dia e é marcado como recebido. |
| **Sobra do mês anterior** | O que sobrou de um mês pode passar para o seguinte como ganho. |
| **Fechar o mês** | No fim do mês, a pessoa diz o que aconteceu com o livre que sobrou: gastou sem anotar, passou para o próximo mês, ou está certo. |
| **Conferir com o banco** | A pessoa informa o saldo do banco ("saldo 1.090"); o app compara com o que esperava e mostra a diferença. |
| **Saldo até o fim do mês** | Previsão do saldo na conta, dia a dia, com o dia mais apertado e o aviso de quando fica negativo. |
| **Dinheiro de passagem** | Dinheiro que entra mas é de outra pessoa (vai repassar). Não conta como ganho nem gasto. |
| **Quem me deve** | Dinheiro emprestado. Não é gasto nem ganho. Tem dia combinado, aviso e baixa (total ou parcial). |
| **Categorias** | Mercado, Alimentação, Transporte, Casa, Contas e assinaturas, Saúde, Lazer, Viagem, Compras, Educação, Cuidados pessoais, Fatura do cartão, Outros, mais as **criadas pela pessoa** (ex.: Pet). Cada uma com cor e ícone, e **limite por mês** opcional. |
| **Regras de categoria** | "Ração é sempre Pet": todo gasto com aquele nome vai para a categoria. |
| **Planos** | Juntar para algo (viagem, carro): valor, até quando, quanto por mês. |
| **Meta do casal** | Um valor que os dois juntam até uma data. Anel com a parte de cada um. |
| **Contas da casa** | Despesas divididas do casal: quem pagou, como divide, quem deve a quem, botão "Acertado". |
| **Agenda** | Contas por vencimento **e** compromissos/lembretes ("marca consulta dia 15 às 14h"). |
| **Começo guiado** | Para quem acabou de entrar: 4 passos (mandar extratos, conferir o que se repete, cartão, quanto tem em cada banco). |

---

## 5. Como a pessoa usa no dia a dia

1. **Abre o app e vê o Mês**: o livre, o por dia, o gasto de hoje, as contas que faltam pagar. Esta é a tela mais importante.
2. **Anota um gasto**:
   - pelo botão central **+** (abre a conversa);
   - pelos atalhos no topo do Mês: **Gastei, Paguei, Recebi, Guardei** (abrem a conversa já com a palavra escrita);
   - ou pelo **WhatsApp**.

   Escreve do jeito dela ("almoço 32 no pix"). O banqueiro responde com um **recibo** (ícone, nome, categoria, forma, valor) e o livre atualizado.
3. **Marca contas como pagas** com um toque no círculo ao lado da conta.
4. **Pergunta coisas**: "quanto gastei com mercado?", "quais os meus 3 maiores gastos?", "compara com o mês passado", "quanto já tenho comprometido no mês que vem?", "vou ficar no vermelho?", "o que tenho amanhã?".
5. **Recebe avisos** no celular (e no WhatsApp):
   - **Resumo da manhã** (na hora escolhida).
   - **Cobranças gentis ao longo do dia**, de 2 em 2 horas, só se não anotou nada.
   - **Fechamento do dia** às 22h.
   - **Contas**: vence hoje (com os botões "Paguei" e "Amanhã"), vence amanhã, vence em 3 dias, vencida.
   - **Ganhos e mês**: "Hoje cai o salário", "Como foi novembro" no dia 1, "Quanto você guardou em…".
   - **Limites**: limite da categoria em 80% e quando passa.
   - **Agenda**: compromisso na véspera às 18h, de manhã no dia e um pouco antes; lembrete na hora.
   - **Empréstimos**: "Fulana ficou de devolver hoje".
6. **Calendário**: as contas, faturas, ganhos e compromissos aparecem no calendário do iPhone, do Mac e do Google, com alerta.
7. **Fim do mês**: fecha o mês, vê o Resumo, baixa o relatório em PDF ou planilha.
8. **Planeja**: Plano (próximos 6 meses), Planos (metas), Meta do casal.

O ícone do app mostra um número (badge) com as contas que vencem.

---

## 6. Estrutura e navegação

### 6.1 Celular (iPhone) e iPad (em pé e deitado)
- **Barra de baixo flutuante, em pílula** (escolhida pelo dono): branca, solta das bordas (12px dos lados, 10px de baixo), cantos bem arredondados, borda fina e sombra suave.
  - 5 posições: **Mês · Agenda · [+] · Plano · Resumo**.
  - O **+** é um círculo preto no centro (abre a conversa para anotar).
  - A aba atual tem fundo cinza-claro e texto preto em negrito; as outras ficam cinza.
  - Ícone com nome embaixo, área de toque grande.
- **Topo de cada tela**: título grande à esquerda; à direita dois botões redondos cinza-claro: **olho** (esconde valores) e **⋯** (menu com o resto do app).
- **Menu ⋯** (folha que sobe de baixo): Agenda, Lançamentos, Contas fixas, Planos, Contas da casa (se usa), Ajustes, e Sair.
- **Celular deitado**: a barra vira uma coluna à esquerda.
- **Edição**: tocar numa linha abre uma **folha** (sheet) que sobe de baixo, com o formulário daquela conta, gasto ou ganho.
- **Gestos**: arrastar para os lados troca o mês; arrastar uma linha para a esquerda mostra "Apagar".
- **Conversa no celular e iPad**: abre por cima, como uma folha de tela cheia.

### 6.2 Computador (Mac e notebook)
- **Menu lateral à esquerda** (fixo): logo "Meu Banqueiro" no topo e um botão para recolher o menu (fica só com ícones). Itens: Mês, Plano, Resumo, Agenda, Lançamentos, Contas fixas, Planos, Contas da casa, Ajustes, Sair, e **Banqueiro** (abre a conversa).
- **Conversa à direita** (coluna fixa, ~340px), que pode ser aberta e fechada. **Escolha do dono: começa fechada** e abre no botão Banqueiro.
- **Conteúdo no meio**, largo: o Mês vira um painel com o cartão do topo largo e as seções em **3 colunas**.
- **Ajustes no computador**: índice à esquerda e só o bloco escolhido à direita, como nos Ajustes do Mac.

### 6.3 Larguras de referência
| Aparelho | Largura (px de CSS) |
|---|---|
| iPhone | 390 × 844 |
| iPad em pé | 834 × 1194 |
| iPad deitado | 1194 × 834 |
| Notebook | 1366 × 768 |
| Mac | 1512 × 945 |

---

## 7. Todas as telas, uma por uma

> Os textos entre aspas são os textos reais do app. Sempre que uma tela tiver números, use os dados da seção 12.

### 7.1 Entrar (login)
- Logo (anel + "Meu Banqueiro"), frase "Acesso só seu.".
- Campos **Usuário** e **Senha**, botão **Entrar** (pílula preta).
- Se o aparelho tem Face ID/digital ativado, aparece o botão do Face ID; "Usar senha" troca para usuário e senha.
- Na abertura, o anel do logo faz uma pequena animação.

### 7.2 Mês (tela inicial)
A tela mais importante. Existe para o mês de hoje, meses passados e meses futuros.

**Cartão do topo (mês de hoje)**:
- Linha de cima: seta ‹, nome do mês grande ("Dezembro"; o ano aparece se não for o atual), seta ›; à direita, olho e ⋯.
- "Livre no mês" em cinza, e o **número grande**: "R$" pequeno e cinza, a parte inteira enorme (~46 a 54px, semibold), os centavos menores e cinza ("R$ **1.256**,25").
- "R$ 59,82 por dia até o fim".
- **Barra de progresso violeta**: quanto do livre ainda resta.
- 4 atalhos redondos: **Gastei (−), Paguei (✓), Recebi (+), Guardei (↑)**.
- No computador, o cartão ganha 3 colunas ao lado do número: **Entra** (com "a receber R$ x"), **Contas e gastos** (com "a pagar R$ x") e **Guardar 30%** (com "guardado R$ x · y%").

**Mês passado**: "Sobrou em novembro" + número; embaixo "Entrou R$ x · gastou R$ y · guardou R$ z".

**Mês futuro**: "Previsto para janeiro" + número; "Entra · contas · guardar".

**Mês que ainda não começou**: "Ainda não começou" ou "Previsto para…", e o botão **"Começar janeiro"** ("Entram o ganho fixo, as contas fixas e as parcelas do mês").

**Avisos logo abaixo do cartão**, um por linha e só quando valem:
- "Avisos bloqueados neste aparelho · Como? · ×": quando as notificações estão desligadas.
- **Fechar o mês**, no começo do mês: "Novembro acabou com R$ 312,40 de livre. O que aconteceu com esse dinheiro?" e os botões **Gastei sem anotar**, **Passou para dezembro** e **Está certo assim**.
- Confirmação do **VR** (valor e dia).
- **Começo · 3 de 4** ("agora: quanto tem hoje em cada banco"), com barra de progresso. Abre a lista dos 4 passos, com "✓" nos feitos, "Não uso cartão" e "Já sei usar: tirar os passos".
- **Sugestões**, por exemplo:
  - "Spotify apareceu 3 meses seguidos. R$ 21,90 por volta do dia 18. Virar conta fixa?", com **Virar conta fixa** e **Agora não**.
  - "Alimentação: R$ 640 este mês. A média é R$ 480. Pôr um limite?", com **Pôr limite**.
- Só para o dono: "Os lembretes estão parados" e "Ajuste dos meses pronto para revisar".

**Seções** (no celular são cartões que abrem e fecham; no computador, abertas e em 3 colunas):

1. **Hoje** (só no mês atual)
   - "Hoje", com os nomes dos gastos ("padaria, uber, almoço…") ou "nada anotado ainda".
   - À direita "R$ 77,50 de R$ 59,82", com uma barra que fica **vermelha** quando passa do por dia.
   - Tocar abre a conversa. Sem gastos, aparece o botão **Nada hoje**.
2. **Contas**
   - Resumo: "5 para pagar · próxima 12/12" (ou "· 1 vencida" em vermelho, ou "tudo pago"). Valor a pagar à direita.
   - Lista: cada linha tem um **círculo para marcar como paga**, o nome (com "parcela 4/10" embaixo quando é parcela), a data (dd/mm, ou "venceu" em vermelho) e o valor.
   - As faturas aparecem como "Fatura Nubank · 7 compras".
   - Tocar abre a folha de edição, com nome, valor, dia, tipo, categoria, pago, cartão, parcelas, como pagou, banco, dinheiro de passagem e **Excluir**.
   - "+ Adicionar conta ou gasto".
   - Rodapé: "Pago R$ x · [Somar] · A pagar R$ y".
   - **Somar**: liga um modo em que tocar nas linhas seleciona e uma barra flutuante mostra "3 itens · R$ 1.587,30 · Limpar · Pronto".
3. **Saldo até o fim do mês** (só no mês atual, depois de conferir com o banco uma vez)
   - Gráfico de linha do saldo previsto dia a dia, com o dia mais apertado marcado.
   - "R$ x hoje" e "R$ y no fim"; ao tocar, mostra o dia e o que entra e sai nele.
   - Aviso "fica negativo dia 15" em vermelho quando for o caso.
4. **Cartões** (ou "Cartão" quando é só um)
   - "3 cartões · a próxima fatura de cada um", com o total.
   - Por cartão: nome, "fatura fechada · vence 04/12" ou "fatura aberta", fecha dd/mm, "Fatura de janeiro · a seguinte" e o limite usado.
   - "Compras em dezembro": lista com o **ícone da marca** (Uber preto com U, iFood vermelho com i…), o nome, "Itaú · dia 1" e o valor.
5. **Para onde foi** (categorias)
   - Lista de categorias, cada uma com ícone colorido redondo, nome e valor.
   - Com limite: barra fina e "80% de R$ 600"; a barra fica laranja perto do limite e vermelha quando passa.
   - Abre e mostra os lançamentos da categoria e um campo "Limite por mês" com **Salvar**.
6. **Quem me deve** (quando alguém deve)
   - Pessoa, "emprestado 05/12", data combinada (vermelha se venceu) e valor em aberto.
   - Tocar abre "Quanto voltou (vazio = tudo)", com **Dar baixa** e **Apagar**.
7. **Ganhos**
   - "a receber R$ x" e o total.
   - Linhas com círculo para "Marcar como recebido": "Salário · cai dia 5", "VR (vale-refeição) · cai dia 1", "Sobra de novembro".
   - Ganho parcial: "recebeu R$ x". Comissões mostram o contrato.
   - "Dinheiro de passagem" aparece à parte, com "voltar a contar".
   - "+ Adicionar ganho".
8. **Guardado**
   - Campo para informar o guardado do mês.
   - "Meta do mês · 30% do que entra", "Guardado até agora", "Média por mês".
   - Link "Meta do casal" (anel com as duas partes, "18% juntos · sua parte R$ x").
   - Link **Planos** ("juntar para o que quiser").
   - **Conferir com o saldo do banco** ("última vez em …"), que abre um formulário para informar o saldo de cada banco.

Ordem no computador (3 colunas): coluna 1 Contas e Cartões; coluna 2 Hoje e Para onde foi; coluna 3 Ganhos, Quem me deve e Guardado.

### 7.3 Conversa com o banqueiro
Abre pelo **+**, pelos atalhos ou pelo botão Banqueiro (computador).
- **Cabeçalho**: avatar redondo preto com o anel do logo, "Seu banqueiro · aqui no app", botão fechar ×.
- **Faixa do começo** (para quem é novo): "Começo · passo 4 de 4 · Quanto tem hoje em cada banco", com barra.
- **Balões**:
  - os seus à direita, pretos com texto branco (no escuro, violeta);
  - os do banqueiro à esquerda, brancos com borda fina;
  - hora pequena embaixo, e "· WhatsApp" quando veio de lá.
- **Recibo** (cartão dentro do balão do banqueiro, depois de anotar um gasto): ícone (marca ou categoria), nome em negrito, "Alimentação · pix" e o valor à direita. Embaixo do recibo: "Livre no mês: R$ 1.256,25 · A pagar R$ x · A receber R$ y".
- **Respostas de pergunta**: texto com números, listas e barrinhas (ex.: "Mercado ▓▓▓▓░░ R$ 820").
- Links como "Abrir o relatório".
- **Boas-vindas** para quem é novo: "Vamos começar? São 4 passos…", com o botão "Prefiro uma lista para preencher".
- **Mensagem guardada sem internet**: balão com "sem internet · vai quando a conexão voltar".
- **"De sempre"**: atalhos violeta-claro com os gastos que a pessoa mais repete ("Café R$ 8", "Uber"), anotados com um toque.
- **Atalhos** (pílulas cinza): Gastei, Paguei, Recebi, Guardei, No cartão, Nada hoje, Resumo.
- **Caixa de escrever**:
  - câmera à esquerda (foto, PDF, CSV, planilha);
  - campo arredondado "Escreva do seu jeito", que cresce até umas 5 linhas;
  - à direita, microfone (gravar áudio) que vira seta de enviar quando há texto.
- **Rodapé**: "Desfazer o último", "O que posso pedir" e "Formulário".
- **O que posso pedir**: painel com busca ("Buscar: cartão, pix, categoria…") e frases de exemplo em grupos (Gastos, Contas, Agenda e lembretes, Ganhos e guardar, Perguntas, Cartão, Categorias, Corrigir, Do seu jeito, Como funciona). Tocar numa frase coloca o texto na caixa.

### 7.4 Agenda
- Título "Agenda".
- Destaque: "Falta pagar em dezembro" e o número grande; embaixo "R$ x venceram · R$ y nos próximos 7 dias".
- **Compromissos e lembretes**:
  - cada item tem círculo para "feito", um quadradinho com o dia (violeta) ou "!" (lembrete, laranja), título ("Consulta no dentista"), "ter, 15/12 às 14h · aviso na véspera" e **Desmarcar**;
  - "+ Marcar compromisso ou lembrete" abre um formulário: O quê, Dia, Hora (opcional), Tipo.
- **Contas por grupo**: Vencidas · Hoje e amanhã · Próximos 7 dias · Até o fim de dezembro · Sem dia certo · Janeiro 2027 ("o que já está previsto").
- Cada linha: círculo para pagar, ícone da marca/categoria, nome, "vence amanhã" ou "venceu ontem" (vermelho), "parcela 4/10" ou "toda segunda", e o valor.

### 7.5 Plano
- Destaque: "Sobra prevista, dez a mai" e o número grande; "com o salário, depois das contas e dos 30% guardados"; **gráfico de barras** violeta com a sobra de cada mês ("1,8 mil").
- Seções:
  - **Meta do casal**: anel e "18% juntos · R$ 45.000,00 até ago/2027".
  - **Contas da casa**: "tudo acertado".
  - **Planos**: "juntar para o que quiser".
  - **Mês a mês**: "o que entra, as contas e a sobra", em tabela por mês.
  - **Parcelas que acabam**: cada parcela com "até abr" e quanto libera.
  - **Reserva de emergência**.
  - **E se…**: "um gasto novo por mês, sem gravar nada" (simulador de um gasto mensal novo e o efeito na sobra).
- No computador existe **Meses lado a lado**: os 6 meses em colunas, comparáveis.

### 7.6 Resumo (o que já aconteceu)
- Destaque: "Livre em dezembro, dia a dia" e o número grande.
  - Gráfico de linha do livre caindo ao longo do mês (área violeta clara), com uma linha tracejada do "ritmo ideal".
  - Embaixo: "Acima do ritmo: sobra mais do que o necessário" ou "Abaixo do ritmo…".
- Seções:
  - **Dia a dia**: os gastos pequenos agrupados ("café, padaria, uber"), com quantas vezes, quanto por dia e o limite.
  - **Médias** (dos meses fechados):
    - ganhos, contas e guardado por mês;
    - "Da renda guardado";
    - "Meses que guardaram 30%" (chip "Todos" ou "2 abaixo");
    - "Guardado até agora";
    - variação do primeiro ao último mês.
  - **Categorias mês a mês**: cada categoria numa linha, com 4 barrinhas (um mês cada), a média e o valor do mês (vermelho se passou 15% da média).
  - **Relatório do mês**: link "para salvar em PDF ou baixar a planilha".
  - **Mês a mês**: barras duplas "Ganhos × Contas" por mês e tabela Mês · Ganhos · Contas · Guardado.

### 7.7 Lançamentos (todos os gastos e ganhos)
- Busca "Buscar: uber, farmácia, mercado…".
- Filtros "Todos os meses" e "Todas as categorias", e um seletor Tudo · Gastos · Ganhos.
- Linha de totais: "21 lançamentos · gastos R$ x · ganhos R$ y".
- Botão **Somar**: modo de selecionar, com a barra flutuante da soma.
- Lista agrupada por dia ("sexta-feira, 11 de dezembro"):
  - **gasto**: ícone (marca ou categoria), nome, "Alimentação · pix · Nubank" ou "· crédito Itaú" ou "· a pagar", e o valor;
  - **ganho**: ícone "+" verde, "Fixo · recebido · dezembro 2026", e o valor em verde.
- Tocar abre a folha de edição. No computador: filtros à esquerda e lista à direita.

### 7.8 Contas fixas
- Destaque: "Saem todo mês" e o total.
- Lista: nome, valor, "dez 2026 a set 2027" (parcelas) ou "todo mês", dia do vencimento, "toda segunda (valor de cada vez)".
- "+ Nova conta fixa ou parcela" (formulário):
  - Conta, Valor, Mês de início;
  - Nº de parcelas ("vazio = fixa"), Dia do vencimento ("opcional");
  - Repete (Todo mês / Toda segunda… / Toda domingo…);
  - Categoria;
  - **Adicionar** ou **Salvar** / **Excluir**.

### 7.9 Planos
- Cada plano: nome, anel de progresso, "R$ 2.400 de R$ 6.000 · até jun/2027", "Guardar por mês R$ x".
- "Quanto guardou agora", com **Guardar no plano**.
- **Editar ou apagar o plano**.
- **Novo plano**: nome, valor, meses, quanto guardar.

### 7.10 Meta do casal
- Anel com duas partes (a sua e a dela, em cores diferentes) e "Juntos 18%".
- "Já juntaram", "Até", "Sua parte", "Seus números" (Já tinha guardado, Previsão por mês "os 30% do mês").
- "Mudar a meta" (Valor da meta, Até), **Salvar**.
- Cada pessoa vê o próprio valor. Da outra pessoa, só a parte no anel.

### 7.11 Contas da casa (despesas divididas do casal)
- Destaque: "Bia deve a você R$ 85,00" ou "Ninguém deve nada a ninguém", com **Acertado**.
- **Anotar uma conta da casa** ("só o que é dos dois"): O que foi, Valor, Quem pagou, Como divide.
- **Últimas**: lista das contas divididas.

### 7.12 Ajustes
Blocos que abrem e fecham. No computador: índice à esquerda e bloco à direita. Cada bloco tem o título à esquerda e um resumo à direita.

**Para todos**
- **Aparência**: Automático / Claro / Escuro.
- **Minha conta**: usuário, trocar senha, "Seu WhatsApp", "Começar do zero".
- **Notificações no celular**: ligar neste aparelho, aparelhos ligados, jeito dos lembretes (de 2 em 2 horas, 3 por dia, desligado), hora do resumo da manhã, "Me chamar de", WhatsApp.
- **Face ID e digital**: ativar neste aparelho, aparelhos.
- **Calendário**: Ligar o calendário, **Adicionar ao iPhone ou Mac**, **Google Agenda**, Copiar o link, Trocar o link, Desligar.
- **Pagamento por aproximação**: um atalho do iPhone que anota sozinho a compra feita por aproximação.
- **Regras do controle**: como recebe (salário fixo ou salário e comissões), comissão %, meta de guardar %, reserva em meses de contas, dia do fixo, dia das comissões.
- **Categorias e regras**: as categorias em "chips" com ícone (as próprias com ×), "Nova categoria" com **Criar**, e as regras ("“ração” vai para Pet", **Tirar**) com o formulário "Quando o nome tiver / Vai para / Salvar regra".
- **Cartão de crédito / Cartões de crédito**: por cartão, nome, dia que fecha, dia que vence, limite, **Salvar**, **Desligar** ou **Tirar este cartão**, e "+ Adicionar outro cartão".
- **Feriados**: feriados locais.
- **Apagar um mês de teste**: escolher o mês, escrever APAGAR, **Apagar o mês**.
- **Backup**: baixar a cópia.

**Só o dono**
- **Pessoas**: criar pessoa, senha, WhatsApp dela, desativar, apagar.
- **WhatsApp**: conexão com a Meta.
- **Claude**: chave, modelo, limite de gasto.
- **Áudio**: chave de transcrição.
- **Saúde do app**: backup, lembretes e erros.

### 7.13 Relatório do mês
- "Meu Banqueiro", "Dezembro de 2026", "Gerado em 11/12/2026 · o mês ainda está em andamento".
- Botões **Salvar em PDF** e **Baixar planilha**, e navegação "← Novembro · Janeiro →".
- Totais em 5 quadros: Entrou, Contas, Gastos, Guardou, Livre no mês (ou "Sobrou").
- Tabelas:
  - **Para onde foi**: Categoria · Total · Do total · Limite;
  - **Contas**: Dia · Conta · Valor · Situação;
  - **Gastos**: Dia · Gasto · Categoria · Como · Valor;
  - **Ganhos**;
  - **Quem me deve**.
- Precisa ficar bonito também impresso (PDF, fundo branco).

### 7.14 Lançar (formulário completo)
Alternativa à conversa. Campos O que foi, Valor, Data e Tipo, e o botão **Lançar**.

### 7.15 Notificações, WhatsApp e calendário (fora do app)
- **Notificação**: título curto e uma linha. Exemplos:
  - "Luz vence hoje" / "R$ 186,40. Já pagou? Toque em Paguei.", com os botões Paguei e Amanhã;
  - "Amanhã: Consulta no dentista";
  - "Abertura do dia";
  - "Hoje cai o salário".
- **WhatsApp**: as mesmas respostas da conversa, com *negrito* nos valores.
- **Calendário**: eventos como "Aluguel · R$ 1.200,00", "Fatura Nubank · R$ 1.140,90", "Cai: Salário · R$ 6.200,00" e "Consulta no dentista".
- **Ícone do app** (iPhone, Android, Mac): o anel do logo em fundo grafite.

---

## 8. O design atual (sistema visual completo)

Direção atual: **"Conversa" (caminho A do redesign)**, mas com o **Mês como tela inicial** (ver seção 9). Grafite e violeta, cinza-claro, cartões brancos com borda fina, botões pretos em pílula.

### 8.1 Cores (modo claro)
| Papel | Cor |
|---|---|
| Fundo da tela | `#F4F4F6` (cinza muito claro) |
| Cartões / superfícies | `#FFFFFF` |
| Superfície secundária | `#F3F3F6` |
| Campos e pílulas cinza | `#EEEEF2` |
| Texto | `#121216` (grafite quase preto) |
| Texto secundário | `#6B6B76` |
| Bordas e divisórias | `#E4E4EA` |
| Ação principal (botões, +, balão "eu") | `#121216` com texto branco |
| **Acento violeta** (barras, gráficos, o que pede atenção, links) | `#7C5CFF`; texto violeta escuro `#5B3FD9`; fundo violeta claro `#EEE9FF` |
| Positivo | `#1F9D6B` |
| Negativo / vencido | `#E5484D` |
| Aviso | laranja `#A15800` sobre fundo laranja claro |
| Trilho das barras | `#ECEBF2` |

### 8.2 Cores (modo escuro)
| Papel | Cor |
|---|---|
| Fundo | `#0B0C0E` |
| Cartões | `#17181B` |
| Superfície secundária | `#1E1F23` |
| Campos | `#222327` |
| Texto | `#F2F2F4` |
| Texto secundário | `#9A9AA3` |
| Bordas | `#2A2B30` |
| Ação principal | `#F2F2F4` com texto `#0B0C0E` (pílula clara) |
| Violeta | `#8F75FF` (claro `#B6A5FF`) |
| Positivo / negativo | `#2DBE86` / `#FF6369` |
| Balão "eu" no escuro | violeta `#7C5CFF` com texto branco |

### 8.3 Cores das categorias (círculo com ícone branco)
| Cor | Claro | Escuro | Categoria |
|---|---|---|---|
| verde | `#2B8A3E` | `#40C057` | Mercado |
| laranja | `#E8590C` | `#FD7E14` | Alimentação |
| azul | `#1971C2` | `#339AF0` | Transporte |
| anil | `#3B5BDB` | `#5C7CFA` | Casa |
| ciano | `#0C8599` | `#22B8CF` | Contas e assinaturas |
| vermelho | `#E03131` | `#FA5252` | Saúde |
| roxo | `#9C36B5` | `#CC5DE8` | Lazer |
| turquesa | `#099268` | `#20C997` | Viagem |
| rosa | `#C2255C` | `#F06595` | Compras |
| amarelo | `#E67700` | `#FAB005` | Educação |
| lilás | `#7048E8` | `#845EF7` | Cuidados pessoais |
| grafite | `#495057` | `#868E96` | Fatura do cartão |
| cinza | `#868E96` | `#ADB5BD` | Outros |

- Categorias criadas pela pessoa: círculo com a **primeira letra** e uma dessas cores.
- **Marcas conhecidas** (Uber, 99, iFood, Rappi, Spotify, Netflix, Disney+, Max, Prime Video, Google, Apple, Amazon, Mercado Livre, Mercado Pago, Shopee, Magalu, Shein, Nubank, Itaú, Inter, Bradesco, Santander, Caixa, Banco do Brasil, PicPay, C6, Vivo, Claro, TIM, Starbucks, McDonald's, Burger King, Shell, Ipiranga, Petrobras, Raia Drogasil, Pague Menos, Smart Fit) aparecem como **círculo com a cor e a letra da marca**, nunca com o logotipo.

### 8.4 Tipografia
- **Poppins** (Google Fonts), pesos 400, 500, 600 e 700, em tudo, números inclusive. A anterior era **Jost**, de que a parceira gostava (ver seção 9).
- Títulos de tela: 28 a 30px, bold. Títulos de seção: 17px semibold. Texto: 15 a 16px. Secundário: 13 a 14px. Mínimo: 11px (só a legenda da barra de baixo).
- **Número principal**: "R$" a 45% do tamanho e cinza, parte inteira grande (46 a 54px, semibold, espaçamento −0,02em), centavos a 50% e cinza.
- Valores sempre com algarismos de mesma largura (tabulares) nas listas.

### 8.5 Formas e componentes
- **Cantos**: cartões 18px; folhas (sheets) 26px em cima; campos 12px; botões e pílulas 999px (totalmente redondos).
- **Cartão / seção**: fundo branco, borda 1px `#E4E4EA`, sem sombra. Título 17px à esquerda, resumo cinza embaixo, valor à direita e seta ›. Abre no lugar (no celular).
- **Linha de lista**: altura mínima ~52px, separador fino, círculo de marcar à esquerda (vazio: borda cinza; feito: preto com ✓), nome, detalhe cinza embaixo, data e valor à direita.
- **Botões**: principal em pílula preta com texto branco; secundário em pílula branca com borda; perigo com texto vermelho sobre fundo vermelho claro; "texto" com sublinhado.
- **Chips**: pílula cinza `#EEEEF2` com texto preto semibold; chip de destaque em violeta claro.
- **Barras de progresso**: 8px de altura, cantos redondos, trilho cinza-lilás, preenchimento violeta (ou vermelho quando passou).
- **Folha (sheet)**: sobe de baixo no celular, fundo `#F4F4F6`, alça cinza no topo, título, formulário com campos brancos.
- **Barra de baixo**: pílula branca flutuante (ver 6.1).
- **Topo**: título à esquerda e dois botões redondos de 36px cinza-claro (olho e ⋯).
- **Balões**: raio 18px, o canto do lado de quem fala menos redondo (6px).
- **Recibo**: cartão `#F3F3F6`, raio 14px, ícone de 36px, nome semibold, detalhe 12,5px cinza, valor 16px bold.
- **Ícones**: traço (outline), 2px, cantos redondos, estilo dos ícones do iPhone. Há ícones próprios para Mês (calendário), Plano (linha subindo), Resumo (barras), Agenda (calendário com ✓), Lançamentos (lupa), Contas fixas (lista), Planos (casa), Contas da casa (casa), Ajustes (controles), Sair, Conversa (balão), câmera, microfone, enviar, olho, ⋯, setas.
- **Gráficos**: linhas de 2px violeta, área violeta clara, linha tracejada cinza para referência, barras violeta com topo arredondado, poucas linhas de grade, rótulos 12px cinza.
- **Movimento**: o anel do logo se completa ao guardar dinheiro; transições curtas; nada piscando.

### 8.6 Logo e ícone
- **"O anel dos 30%"**: um anel com dois arcos de traço grosso e pontas arredondadas. Um arco grande (70%, "para viver") em **grafite** `#121216` e um arco menor (30%, "guardado") em **violeta** `#7C5CFF`, com um espaço entre eles.
- No escuro: o arco de 70% fica claro `#F2F2F4` e o de 30% violeta `#8F75FF`.
- Ao lado, o nome "Meu Banqueiro" desenhado em curvas.
- **Ícone do app**: fundo grafite `#121216`, arco de 70% branco e arco de 30% violeta claro `#8F75FF`.
- O desenho do logo é fixo. Só as cores mudaram no redesign.

---

## 9. Histórico do design: tudo o que já foi testado, aprovado e recusado

1. **Começo: uma planilha.** O app nasceu de uma planilha de controle. O pedido era "não quero muitas abas, assim como uma planilha, algo para o meu controle e planejamento".
2. **Primeiras opções de visual.** Das enviadas, o dono escolheu o **"Visual A"**: "Simples, sem frescura. Eu consigo compreender tudo que está lá."
3. **"Visual Nativo"**:
   - jeito do iPhone: listas agrupadas, barra de abas translúcida embaixo, menu lateral nas telas grandes;
   - claro e escuro seguindo o aparelho;
   - verde `#1C7A4B` como cor principal, com uma **faixa verde** no topo do Mês.
4. **Aprovados no Visual Nativo**:
   - a fonte **Jost** (de um projeto anterior do dono; a parceira gostou);
   - o botão **"Anotar" no centro** da barra de baixo;
   - os atalhos **"De sempre"** na conversa;
   - o **anel animado** ao guardar;
   - o **olho** para esconder valores.
5. **Logo "anel dos 30%"**: escolhido entre vários modelos. Na época era verde (`#176A41` e `#45A574`); o dono gostou muito da versão escura e pediu mais contraste no fundo branco.
6. **Mês com número unificado**: o dono pediu **unificar "pode gastar hoje" e "gaste como quiser"** num só número (o Livre), que **diminui** a cada gasto, com a barrinha. E pediu **menos texto, menos legendas, tela menos poluída**, mas sem esconder informação.
7. **Topo novo**: nome da tela, olho e ⋯, com o resto do app no ⋯.
8. **Mês num painel só, com detalhes abrindo no lugar.** Reclamações que levaram a isso:
   - "ver mês completo" repetia informação;
   - não havia como voltar;
   - **os botões verdes de planos e meses no topo eram estranhos**;
   - o dono preferiu **trocar de mês arrastando para os lados**, só com o nome do mês e as setas ‹ ›.
9. **Computador**: o dono não gostou da primeira versão no Mac. Depois de estudar apps de Mac, ficou:
   - o **painel em colunas** (o Mês em 3 colunas);
   - Plano e Resumo no mesmo jeito;
   - "**Meses lado a lado**" no Plano;
   - o menu lateral recolhível;
   - a conversa que abre e fecha.
10. **Ajustes de design (Leva 4)**: telas largas no computador, avisos numa linha só, vermelho para o negativo, **sem faixas coloridas**, toques maiores.
11. **Redesign total, com 4 caminhos, em todos os aparelhos**:
    - **A · Conversa**: o banqueiro no centro, cinza-claro, Poppins, pílulas pretas, violeta (paleta "Grafite e violeta": `#121216`, `#F4F4F6`, `#7C5CFF`, `#1F9D6B`).
    - **B · Carteira**: o dinheiro como objetos. Cartões desenhados como cartões, Livre num bloco verde-escuro com barra lima, Manrope, cantos bem redondos (paleta "Verde-escuro e lima").
    - **C · Painel**: números e gráficos primeiro, painel escuro, Inter, azul e turquesa (paleta "Noite, azul e turquesa").
    - **D · Envelopes**: cada categoria com o seu espaço colorido, fundo creme, Nunito, tomate (paleta "Creme e tomate").
    - Outra paleta mostrada: "Azul-royal e menta".
12. **Escolhido: A · Conversa.** Na prática, porém, o dono **não gostou da conversa como tela principal**: "eu gosto de entrar e ver as contas". O que ficou:
    - o **visual** do A (cores, letra, cartões, pílulas);
    - o **Mês de volta como tela inicial**;
    - **barra de baixo no celular e no iPad**;
    - **menu lateral e conversa ao lado no computador**.
13. **Barra de baixo**: entre "pílula flutuante", "clássica colada" e "escura", ele escolheu a **pílula flutuante branca**. Itens: Mês, Agenda, +, Plano, Resumo.
14. **Computador**: entre "menu e conversa abertos", "menu só com ícones" e "conversa fechada", ele escolheu **conversa fechada** ao abrir.
15. **Logo e ícone** recoloridos em grafite e violeta (mesmo desenho).
16. **Documento de apresentação** (PDF, outro projeto):
    - gostou da capa estilo **"Vitrine"** e das cores do estilo **"Cores do dia a dia"**;
    - **recusou "dia a dia em blocos"**, "antes e depois em blocos" e **balõezinhos numerados** ("1 tira foto, 2 manda WhatsApp") por terem **cara de IA**.

---

## 10. O que o dono gosta, e o que ele NÃO quer

### Gosta
- **Simples e prático**: abrir e entender na hora, "tudo na cara".
- **Profissional de verdade**: quem olhar o app no iPhone, no iPad ou no Mac deve achar que é um produto de uma grande empresa, e não "algo que fizemos".
- **Número grande com centavos pequenos.**
- **Cinza-claro calmo, pílulas pretas, violeta só no que importa.**
- **Listas limpas**, com o círculo de marcar como pago.
- **Trocar de mês arrastando** e as setas ‹ ›.
- Ícones coloridos de categoria e **marcas como cor e letra**.
- O **olho** para esconder valores. O **Face ID**.
- **Barra de baixo** no celular e no iPad; **menu lateral** no computador.
- Recibo depois de anotar; respostas curtas com os números.
- Decisões mostradas **visualmente**, com opções para escolher.

### NÃO quer (muito importante)
- **"Cara de IA"**. Na prática:
  - grades de **cartões/quadradinhos** iguais por toda parte;
  - **"balões"** de destaque;
  - **espaços vazios dentro dos cartões**;
  - **cartões com faixa colorida na lateral** (callouts com borda esquerda colorida);
  - passos numerados em balõezinhos (1, 2, 3);
  - **gradientes roxos**, neon sobre preto, ícones de emoji;
  - tudo centralizado;
  - ilustrações genéricas;
  - textos de marketing;
  - etiquetas em MAIÚSCULAS com letras espaçadas acima dos títulos.
- **Tela poluída**: muito texto, muitas legendas, informação repetida.
- **Muitas abas** ou muitas telas novas. O app não deve "crescer demais".
- **A conversa (chat) como tela principal.**
- **Botões coloridos no topo** para trocar mês ou plano (os antigos botões verdes).
- **Faixas coloridas** atravessando a tela (a antiga faixa verde do topo saiu).
- **Esconder informação** só para parecer limpo: tudo precisa continuar acessível.
- Barra de baixo **com itens demais**.
- Nada da estética **"Explosion"** (outro projeto do dono, sem relação com este).
- Logotipos reais de marcas e bancos (só cor e letra).
- Falar "administrador" para a parceira.

---

## 11. Regras técnicas e de acessibilidade (para o design ser implementável)

- É um **app web instalado** (PWA), feito em HTML/CSS/React. Tudo o que você desenhar precisa poder ser feito assim: nada de componentes exclusivos do iOS, como widgets da tela de bloqueio, Live Activities ou Dynamic Island.
- **Fontes**: só Google Fonts (hoje Poppins). Se sugerir outra, diga qual e por quê.
- **Ícones**: em traço (outline), num estilo só, de 2px. Nada de emoji.
- **Claro e escuro**: toda tela precisa existir nos dois modos, com as cores da seção 8 (ou novas, se você propuser outra paleta: aí dê os códigos das duas versões).
- **Contraste**: texto com pelo menos 4,5:1 sobre o fundo (3:1 para números grandes). Nunca só cor para dizer algo: vencido = vermelho **e** a palavra "venceu".
- **Toque**: alvos de pelo menos 44 × 44px. Ícone sempre com nome na barra de baixo.
- **Áreas seguras do iPhone**: nada importante embaixo do notch nem da barra de gestos.
- **Valores escondidos** (olho fechado): todo valor vira "R$ ••••". O layout não pode quebrar com isso.
- **Números longos**: "R$ 12.345,67" precisa caber no celular de 390px sem cortar.
- **Listas grandes**: a tela precisa funcionar com 2 contas ou com 40.
- **Estados vazios**: "Tudo pago", "Nada anotado ainda", "Ninguém te deve nada agora".
- **Responsivo**: cada tela em celular (1 coluna), iPad em pé (1 a 2 colunas), iPad deitado (3 colunas, barra embaixo), computador (menu lateral, 3 colunas, conversa opcional à direita).

---

## 12. Dados fictícios para usar nas imagens

Use sempre estes dados (são inventados). Hoje é **sexta-feira, 11/12/2026**. Nome da pessoa no "Bom dia": **Bia**.

**Ganhos de dezembro** (entra R$ 7.550,00)
| Ganho | Valor | Situação |
|---|---|---|
| Salário | R$ 6.200,00 | cai dia 5 · recebido |
| VR (vale-refeição) | R$ 900,00 | cai dia 1 · recebido |
| Freela | R$ 450,00 | a receber dia 20 |

**Meta de guardar 30%**: R$ 2.265,00 · guardado até agora R$ 800,00.

**Contas de dezembro**
| Conta | Dia | Valor | Situação |
|---|---|---|---|
| Aluguel | 05/12 | R$ 1.200,00 | paga |
| Condomínio | 10/12 | R$ 380,00 | paga |
| Fatura Nubank (7 compras) | 12/12 | R$ 1.140,90 | a pagar (amanhã) |
| Internet | 12/12 | R$ 99,90 | a pagar |
| Luz | 15/12 | R$ 186,40 | a pagar |
| Spotify | 18/12 | R$ 21,90 | a pagar |
| Celular (parcela 4/10) | 20/12 | R$ 300,00 | a pagar |
| Academia (toda segunda, 4×) | seg | R$ 359,60 | a pagar |

**Livre no mês**: começou em R$ 1.596,30; com R$ 340,05 de gastos do dia a dia, está em **R$ 1.256,25**. **Por dia: R$ 59,82** (21 dias até o fim). **Gasto hoje: R$ 77,50 de R$ 59,82** (passou: barra vermelha).

**Gastos do dia a dia de dezembro**
| Dia | Gasto | Categoria | Como | Valor |
|---|---|---|---|---|
| 11/12 | Almoço | Alimentação | pix | R$ 41,60 |
| 11/12 | Uber | Transporte | pix · Nubank | R$ 23,90 |
| 11/12 | Padaria | Alimentação | débito | R$ 12,00 |
| 09/12 | Mercado Boa Vista | Mercado | débito · Nubank | R$ 230,55 |
| 08/12 | Farmácia | Saúde | pix | R$ 32,00 |
| 07/12 | iFood | Alimentação | crédito Nubank | R$ 58,90 |
| 03/12 | Ração do Thor | Pet (categoria criada) | crédito Itaú | R$ 89,90 |

**Cartões**
- **Nubank** (fecha 5, vence 12, limite R$ 3.000,00): fatura fechada R$ 1.140,90, vence 12/12; próxima (janeiro) R$ 58,90.
- **Itaú** (fecha 25, vence 3): fatura aberta R$ 89,90, vence 03/01.

**Para onde foi (dezembro)**
| Categoria | Total | Limite |
|---|---|---|
| Casa | R$ 1.766,40 | — |
| Contas e assinaturas | R$ 421,80 | — |
| Saúde | R$ 391,60 | — |
| Mercado | R$ 230,55 | R$ 800,00 (29%) |
| Alimentação | R$ 112,50 | R$ 140,00 (80%, perto do limite) |
| Pet | R$ 89,90 | — |
| Transporte | R$ 23,90 | R$ 300,00 (8%) |

**Agenda**
- Consulta no dentista: ter, 15/12 às 14h (aviso na véspera).
- Lembrete: ligar para a Ana, amanhã às 10h.
- IPVA: R$ 1.340,00, dia 20/01 (conta avulsa, com aviso).

**Quem me deve**: Rafael R$ 450,00 (devolve sáb, 12/12) · Ana R$ 80,00 (sem data).

**Plano (sobra prevista, dez a mai)**: dez R$ 1.256 · jan R$ 1.820 · fev R$ 1.880 · mar R$ 1.950 · abr R$ 2.250 · mai R$ 2.600 (a parcela do celular acaba em mar). Total R$ 11.756,00.

**Planos**: Viagem de fim de ano: R$ 2.400 de R$ 6.000 (40%) até jun/2027 · Reserva de emergência: R$ 8.200 de R$ 22.000 (6 meses de contas).

**Meta do casal**: R$ 45.000,00 até ago/2027 · juntos 18% (R$ 8.100,00) · sua parte R$ 4.300,00.

**Contas da casa**: "Rafael deve a você R$ 85,00". Últimas: Mercado do mês R$ 410,00 (você pagou, metade), Gás R$ 120,00 (ele pagou, metade).

**Conversa de exemplo**
- você: "almoço 41,60 no pix" → banqueiro: recibo "Almoço · Alimentação · pix · R$ 41,60" + "Livre no mês: R$ 1.256,25".
- você: "quais os meus 3 maiores gastos?" → "Os 3 maiores gastos de dezembro: 1. Mercado Boa Vista R$ 230,55 · 2. Ração do Thor R$ 89,90 · 3. iFood R$ 58,90".
- você: "marca consulta no dentista dia 15 às 14h" → "Marquei na sua agenda: Consulta no dentista · ter, 15/12 às 14h. Te lembro na véspera, às 18h, e no dia."

---

## 13. O que eu quero que você gere

**Objetivo**: um design completo e coerente do Meu Banqueiro, tela por tela, que eu possa aprovar e depois entregar para outra IA implementar.

**Passo 1. Proposta de direção (antes das telas)**
- 2 ou 3 direções de visual que respeitem tudo acima (seções 9 e 10).
- Cada uma numa imagem com a tela do **Mês no iPhone**, e o nome, a paleta (códigos hex do claro e do escuro), a fonte e uma frase dizendo a ideia.
- Uma delas deve ser **o design atual melhorado** (seção 8).

**Passo 2. Telas, depois que eu escolher a direção**
Uma imagem por tela, sempre com os dados da seção 12, nesta ordem:
1. Mês: iPhone (claro e escuro), iPad em pé, iPad deitado, Mac.
2. Mês com as seções abertas (Contas, Cartões, Para onde foi) no iPhone.
3. Conversa com recibo, atalhos e "O que posso pedir": iPhone e a coluna do Mac.
4. Agenda: iPhone e Mac.
5. Plano: iPhone e Mac.
6. Resumo: iPhone e Mac.
7. Lançamentos com o modo Somar ligado: iPhone.
8. Contas fixas, Planos, Meta do casal e Contas da casa: iPhone.
9. Ajustes: iPhone e Mac (índice à esquerda).
10. Folha de edição de um gasto: iPhone.
11. Entrar (login) e o ícone do app.
12. Relatório do mês (como PDF, em A4).
13. Notificação no iPhone (tela de bloqueio) e mensagem no WhatsApp.

**Para cada imagem**
- Tamanho real do aparelho (iPhone 1170×2532, iPad 1668×2388 ou 2388×1668, Mac 3024×1890), sem moldura de aparelho ou com uma moldura simples.
- Texto real em português, legível, sem "lorem ipsum".
- Embaixo da imagem, uma **ficha curta em texto** com:
  - cores usadas (hex);
  - fonte, tamanhos e pesos;
  - raio dos cantos, espaçamentos e alturas (barra, linhas, botões);
  - o que muda em relação ao design atual.

  A ficha serve para a implementação ser fiel.

**Passo 3. Guia final**
Quando tudo estiver aprovado, gere um **guia do sistema visual** em texto (Markdown) com:
- os tokens (cores claro e escuro, tipografia, espaçamentos, raios, sombras);
- cada componente com os seus estados (normal, pressionado, desativado, vazio, carregando, erro, valor escondido);
- as regras de layout por aparelho.

Esse guia, junto com as imagens, vai para o Claude implementar.

**Regras para você não esquecer**
- Não tire nenhuma informação nem função. Reorganize à vontade.
- Sem "cara de IA" (seção 10).
- O Mês é a tela inicial. A conversa não é.
- Barra de baixo no celular e no iPad; menu lateral no computador.
- Tudo tem que funcionar no claro e no escuro, com o olho fechado (R$ ••••) e com listas longas.

---

## 14. Glossário

- **Livre no mês**: o que dá para gastar no mês sem mexer no que é para guardar.
- **Por dia**: o livre dividido pelos dias que faltam.
- **Guardar 30%**: a meta de guardar, uma porcentagem do que entra.
- **Fatura**: a soma das compras no cartão que vence num mês.
- **Conta fixa / parcela / avulsa**: repete sempre / repete e acaba / uma vez só.
- **Dinheiro de passagem**: entra mas é de outra pessoa.
- **Fechar o mês**: dizer o que aconteceu com o livre que sobrou.
- **Conferir com o banco**: comparar o saldo real com o que o app espera.
- **Folha (sheet)**: painel que sobe de baixo com um formulário.
- **Pílula**: botão ou etiqueta com cantos totalmente arredondados.
- **⋯**: botão de "mais opções" no topo.
- **Olho**: botão que esconde e mostra os valores.
- **Recibo**: cartão que confirma um gasto anotado na conversa.
- **De sempre**: atalhos dos gastos que você mais repete.
