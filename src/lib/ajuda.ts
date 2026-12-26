// "O que posso pedir" (a lista que dá para buscar na conversa) e a conversa explicando o app.
import { fold } from "./text";

export interface GrupoPedidos {
  grupo: string;
  itens: string[];
}

/** Frases que o banqueiro entende, por assunto. Tocar numa delas põe o texto na caixa da conversa. */
export const PEDIDOS: GrupoPedidos[] = [
  { grupo: "Gastos", itens: ["gastei 45,90 no mercado", "uber 23 ontem", "almoço 32 no pix", "farmácia 40 no débito do Nubank", "tênis 299 no cartão em 3x", "jantar 120 no cartão do Itaú", "não gastei nada hoje"] },
  { grupo: "Sair do vermelho", itens: ["empréstimo 4.000 a 3% ao mês, parcela 400", "como saio do vermelho?", "quitei a dívida do empréstimo"] },
  { grupo: "Contas", itens: ["paguei a luz", "paguei 670 da fatura", "me lembra de pagar o IPVA dia 20, 1.340", "IPVA 1.340 todo ano em janeiro", "aluguel 1200 todo dia 5", "celular 10x de 300 dia 20", "toda segunda tem 89,90 da academia"] },
  { grupo: "Comprar e cobrar", itens: ["TV de 3.000: à vista com 5% ou em 10x?", "geladeira 3.500 à vista ou parcelado?", "cobra o Bruno", "minha chave pix é 11 98888-0000", "quem me deve?"] },
  { grupo: "Agenda e lembretes", itens: ["marca consulta no dentista dia 15 às 14h", "me lembra de ligar pro João amanhã às 10h", "tenho reunião sexta às 9", "o que tenho amanhã?", "minha agenda", "desmarca o dentista"] },
  { grupo: "Ganhos e guardar", itens: ["recebi o salário", "recebi 300 de um freela", "guardei 500", "os 200 da Ana são para a minha mãe"] },
  { grupo: "Perguntas", itens: ["resumo", "quanto gastei esse mês?", "quanto gastei com mercado?", "quanto gastei com Uber desde outubro?", "quantas vezes pedi iFood esse mês?", "quais os meus 3 maiores gastos?", "compara com o mês passado", "quanto já tenho comprometido no mês que vem?", "quanto gastei com mercado nos últimos meses?", "quanto gastei no pix?", "quanto foi no cartão do Itaú?", "posso gastar 200 num jantar?", "quanto gastei hoje?", "quais contas faltam pagar?"] },
  { grupo: "Cartão", itens: ["meu cartão fecha dia 5 e vence dia 12", "meu cartão do Itaú fecha dia 25 e vence dia 3", "a fatura do cartão tá 650"] },
  { grupo: "Categorias", itens: ["cria a categoria Pet", "ração é sempre Pet", "padaria é sempre Alimentação"] },
  { grupo: "Corrigir", itens: ["desfazer", "apaga o gasto de 30 do mercado", "o uber de ontem foi 25, não 32", "apaga a conta fixa da academia"] },
  { grupo: "Do seu jeito", itens: ["separo em casa, carro e filha", "uber é do trabalho, não é lazer", "a comissão é para o aluguel", "manda o resumo às 6h30", "para de mandar o resumo", "me chama de Rê", "saldo 1.090", "fecha o mês", "fiquei uns dias sem anotar"] },
  { grupo: "Como funciona", itens: ["o que é o livre?", "como funciona o guardar?", "como funciona o cartão?", "o que é dinheiro de passagem?", "como ligo o calendário?", "como confiro com o banco?"] },
];

interface Tema {
  chaves: RegExp;
  texto: string;
}

const TEMAS: Tema[] = [
  {
    chaves: /^(?:como )?(?:(?:eu )?(?:faco|faz|fazer) )?(?:(?:pra|para) )?(?:eu )?pag(?:ar|o)(?: (?:isso|(?:a |o |minha |meu )?(?:fatura|cartao)(?: d[eo] (?:cartao|credito))?))?$/,
    texto: "Você paga a *fatura* no app do seu banco, no dia do vencimento: eu não mexo no seu dinheiro. No dia, eu te aviso. Depois de pagar, mande *paguei a fatura* e eu dou baixa aqui.",
  },
  {
    chaves: /\b(livre|por dia|quanto posso gastar|numero verde|numero grande)\b/,
    texto: "O *livre* é o que dá para gastar no mês sem mexer no guardado: o que entra, menos as contas (fixas, parcelas, faturas e avulsas), menos a parte de guardar (se você escolheu guardar), menos os gastos do dia a dia já anotados. Dividido pelos dias que faltam, vira o *por dia*. Num mês que ainda vem, o mesmo número aparece como *previsto*.",
  },
  {
    chaves: /\b(guardar|guardado|30|meta|reserva|poupar|poupanca)\b/,
    texto: "A *meta de guardar* é a parte do que entra que fica separada antes de tudo. Você escolhe: *quero guardar 20% por mês* ou *não quero guardar* (também em Ajustes → Regras do controle). O livre já desconta essa parte. Quando guardar de fato, mande *guardei 500*. A *reserva* é quanto você já guardou contado em meses de contas: a meta é ter alguns meses guardados.",
  },
  {
    chaves: /\b(cartao|fatura|credito|fechamento|vencimento)\b/,
    texto: "Cada compra no cartão entra na fatura do mês em que vence (pelo fechamento) e não soma duas vezes: a fatura vira uma conta a pagar no mês do vencimento. Cadastre com *meu cartão fecha dia 5 e vence dia 12*. Tem mais de um? *meu cartão do Itaú fecha dia 25 e vence dia 3*, e depois *jantar 120 no cartão do Itaú*.",
  },
  {
    chaves: /\b(passagem|repasse|nao e meu|de outra pessoa)\b/,
    texto: "*Dinheiro de passagem* é o que entra na sua conta mas é de outra pessoa e vai para ela (um Pix para repassar, uma vaquinha). Ele não conta como ganho nem como gasto. Mande, por exemplo, *os 200 da Ana são para a minha mãe*.",
  },
  {
    chaves: /\b(calendario|agenda|google|icloud|iphone|mac)\b/,
    texto: "Ajustes → Calendário → *Ligar o calendário*. Depois toque em *Adicionar ao iPhone ou Mac* ou *Google Agenda*. Aparecem as contas, as faturas e os ganhos do mês e dos dois seguintes, com aviso às 9h no dia. É só leitura: pagar continua sendo aqui.",
  },
  {
    chaves: /\b(fechar|fecha o mes|fechamento do mes|virar o mes|mes acabou)\b/,
    texto: "Quando o mês acaba e o livre que sobrou foi gasto sem anotar, mande *fecha o mês*: o app lança a diferença como gasto e o mês seguinte começa certo. Se sobrou dinheiro de verdade, toque em *Sobrou* no aviso que aparece no Mês: ele passa para o mês seguinte.",
  },
  {
    chaves: /\b(saldo|conferir|confiro|banco bate|bater com o banco)\b/,
    texto: "Mande *saldo 1.090* com a soma das suas contas no banco (ou separado: *saldo Itaú 300, Nubank 790*). O app compara com o que esperava e mostra a diferença; se faltou anotar algo, *lançar diferença* lança de uma vez. Se as anotações estão certas e a diferença vem de conferências antigas, *recomeçar conferência* compara de novo do zero.",
  },
  {
    chaves: /\b(categoria|categorias|regra|regras)\b/,
    texto: "A categoria sai sozinha pelo nome do gasto. Crie as suas (*cria a categoria Pet*) e regras (*ração é sempre Pet*): tudo com aquele nome vai para lá, inclusive o que já estava anotado. Para ver e apagar: Ajustes → Categorias e regras.",
  },
  {
    chaves: /\b(resumo|manha|aviso|avisos|lembrete|lembretes|notificac)\b/,
    texto: "O *resumo da manhã* chega às 8h com o livre do dia e as contas que vencem. Mude a hora com *manda o resumo às 6h30*, ou pare com *para de mandar o resumo*. Quem começa agora recebe *4 avisos por dia*: às 8h, ao meio-dia, às 18h e às 22h. Para mudar, mande *me avisa mais*, *me avisa menos* ou *desliga os avisos*, ou vá em Ajustes → Notificações. Toda sexta à noite chega o fechamento da semana: aqui no WhatsApp, num cartão, se você falou comigo nas últimas 24 horas; senão, na notificação do celular. Para ver a qualquer hora, mande *resumo da semana*. Para mostrar a alguém sem os valores: *compartilhar minha semana*.",
  },
  {
    chaves: /\b(plano|proximos meses|meses que vem|futuro)\b/,
    texto: "O *Plano* mostra os próximos meses: o que entra, as contas que já se sabe (fixas, parcelas e faturas) e quanto sobra em cada um. Pergunte também: *quanto já tenho comprometido no mês que vem?*",
  },
  {
    chaves: /\b(foto|comprovante|nota|extrato|pdf|print|caderno|caderneta|papel)\b/,
    texto: "Mande a *foto do comprovante* ou da nota pelo botão da câmera: eu leio o valor, o lugar e o dia. Anota no papel? Mande a *foto da página do caderno*: eu mostro a lista e só gravo depois do seu sim. O *extrato do banco* (PDF, print ou o texto colado) serve para achar as contas e os ganhos que se repetem e lançar os gastos do mês que faltam.",
  },
  {
    chaves: /\b(pergunta|perguntas|perguntar)\b/,
    texto: "Pergunte do seu jeito sobre o que já anotou: *quanto gastei com Uber desde outubro?*, *quantas vezes pedi iFood esse ano?*, *qual foi a última vez que paguei a academia?*, *em que dia da semana gasto mais?*, *gastei mais em outubro ou novembro?*, *se eu cortar metade do iFood, quanto economizo?*, *quanto recebi esse ano?* A conta é feita com o que está anotado aqui, e a resposta diz de quando a quando contou.",
  },
  {
    chaves: /\b(agenda|compromisso|compromissos|lembrete|lembretes|lembrar|consulta|agendamento)\b/,
    texto: "Mande do seu jeito: *marca consulta no dentista dia 15 às 14h* ou *me lembra de ligar pro João amanhã às 10h*. O compromisso aparece na Agenda (e no calendário do celular, se você ligar em Ajustes), e eu aviso 2 dias antes, na véspera (18h), de manhã no dia e 1 hora antes. Quer outro tempo? Peça junto: *me lembra 30 minutos antes*. Se você falou comigo no WhatsApp nas últimas 24 horas, o aviso chega lá também. O lembrete chega na hora pedida (também vale *daqui a 20 minutos*) e pode repetir: *me lembra do lixo toda segunda às 8h*, *todo dia 10*, *de segunda a sexta*. Para ver: *o que tenho amanhã?*; para cancelar: *desmarca o dentista*.",
  },
  {
    chaves: /\b(desfazer|errei|errado|corrigir|apagar)\b/,
    texto: "Errou? *desfazer* tira o último lançamento. Para mexer num que já passou: *apaga o gasto de 30 do mercado* ou *o uber de ontem foi 25, não 32*. Na tela, toque no lançamento para editar.",
  },
  {
    chaves: /\b(somar|soma|selecionar|selecionados)\b/,
    texto: "Em Lançamentos e no Mês, toque em *Somar* e depois nos lançamentos que quer juntar: a soma aparece embaixo.",
  },
];

const RESUMO_PEDIDOS = `Dá para pedir quase tudo do seu jeito. Alguns exemplos:

*Gastos* · almoço 32 no pix · tênis 299 no cartão em 3x
*Contas* · paguei a luz · IPVA 1.340 todo ano em janeiro · ou mande a foto do boleto
*Comprar e cobrar* · TV de 3.000: à vista com 5% ou em 10x? · cobra o Bruno
*Perguntas* · quanto gastei com Uber desde outubro? · quantas vezes pedi iFood esse mês? · compara com o mês passado · quanto já tenho comprometido no mês que vem? · quanto gastei no pix?
*Agenda* · marca consulta dia 15 às 14h · me lembra de ligar pro João amanhã às 10h
*Categorias* · cria a categoria Pet · ração é sempre Pet
*Do seu jeito* · separo em casa, carro e filha · uber é do trabalho, não é lazer · a comissão é para o aluguel
*Como funciona* · o que é o livre? · como funciona o cartão?

No app, toque em *O que posso pedir* embaixo da conversa para ver a lista toda e buscar.`;

const O_QUE_EU_SOU = `Você me conta o que gasta e o que recebe, do seu jeito: texto, áudio ou foto. Eu anoto, lembro das contas e digo quanto ainda dá para gastar.

Para sentir como é, mande um destes:
• *mercado 45*
• *quanto posso gastar?*
• *posso comprar um tênis de 300?*

E me conte como você separa o seu dinheiro, que eu arrumo o app assim: *separo em casa, carro e filha*.
Para ver tudo, mande *o que posso pedir?*`;

/** "o que posso pedir?", "o que é o livre?", "como ligo o calendário?" */
export function explicar(tema: string | null): string {
  const f = fold(tema ?? "").trim();
  if (!f || /^(pedir|fazer|perguntar|mandar|comandos?)$/.test(f)) return RESUMO_PEDIDOS;
  // "como funciona esse negócio aqui?", "como funciona o app?": o que ele é, em três linhas, e o que mandar primeiro
  if (/^(?:(?:ess[ea]|est[ea]|o|a|aqui|n[eo]sse|meu) )*(?:isso|isto|aqui|negocio|coisa|treco|app|aplicativo|banqueiro|whatsapp|zap|robo|bot|programa|voce|vc|tudo)(?: (?:aqui|isso|tudo|banqueiro))*$/.test(f)) return O_QUE_EU_SOU;
  const achado = TEMAS.find((t) => t.chaves.test(f));
  if (achado) return achado.texto;
  return `Ainda não sei explicar isso direito. ${RESUMO_PEDIDOS}`;
}
