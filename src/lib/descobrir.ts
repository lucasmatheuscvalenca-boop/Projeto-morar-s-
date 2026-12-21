// Descobrir o que o banqueiro faz: o card curto que explica cada coisa, os 3 botões embaixo das respostas e a lista
// "Ver tudo que eu faço". Os botões misturam uma coisa que a pessoa ainda não usou, o próximo passo da resposta e,
// sempre no fim, "Ver tudo que eu faço". O que ela já usou dá lugar a outra coisa; quem já usou tudo vê só o próximo
// passo. Sem nada de servidor: roda no app e no servidor (testado em tests/descobrir.test.ts).
import type { BotaoConversa } from "./cartaoConversa";
import { fold } from "./text";

/** O card que explica uma coisa: a etiqueta, o título, uma frase e até 3 exemplos para copiar. */
export interface Explica {
  tag: string;
  titulo: string;
  corpo: string;
  exemplos: string[];
}

interface Funcao {
  id: string;
  /** o botão (até 20 letras) */
  botao: string;
  /** o que o toque manda na conversa (e o que a pessoa pode escrever) */
  pede: string;
  /** a linha da lista "Ver tudo que eu faço" (até 24 e 72 letras) */
  lista?: { titulo: string; descricao: string };
  /** o card que explica. Sem ele, o pedido é uma pergunta de verdade e segue o caminho normal (a resposta é a conta) */
  explica?: Explica;
  /** outros jeitos de pedir o mesmo card ("ajuda gastos", do menu antigo) */
  outros?: string[];
}

/** O toque em "Ver tudo que eu faço": no WhatsApp abre a lista; no app, a folha do "O que posso pedir". */
export const PEDE_TUDO = "ver tudo que você faz";

const F: Funcao[] = [
  {
    id: "anotar",
    botao: "Anotar do seu jeito",
    pede: "anotar do seu jeito",
    lista: { titulo: "Anotar do seu jeito", descricao: "texto, áudio, foto, caderno ou extrato" },
    explica: {
      tag: "ANOTAR DO SEU JEITO",
      titulo: "Escreva como você falaria.",
      corpo: "Também vale um áudio, a foto do comprovante ou o extrato do banco. Por exemplo:",
      exemplos: ["uber 23", "almocei 32 no japa", "recebi 900 do João"],
    },
    outros: ["ajuda gastos", "ajuda ganhos"],
  },
  {
    id: "boleto",
    botao: "Mandar um boleto",
    pede: "como mando um boleto?",
    lista: { titulo: "Boleto vira conta", descricao: "foto ou PDF: eu guardo o código e aviso no dia" },
    explica: {
      tag: "BOLETO VIRA CONTA",
      titulo: "Mande a foto ou o PDF do boleto.",
      corpo: "Eu leio o código, guardo a conta e aviso no dia de pagar. Na hora, é só copiar o código.",
      exemplos: [],
    },
  },
  {
    id: "consultor",
    botao: "Parcelo ou à vista?",
    pede: "parcelo ou à vista?",
    lista: { titulo: "Parcelo ou à vista?", descricao: "a conta com o seu mês, antes de comprar" },
  },
  {
    id: "gastar",
    botao: "Quanto dá hoje?",
    pede: "quanto dá para gastar hoje?",
    lista: { titulo: "Quanto dá para gastar", descricao: "o valor do dia e o que falta pagar" },
  },
  {
    id: "contas-ano",
    botao: "Contas do ano",
    pede: "contas do ano",
    lista: { titulo: "Contas do ano", descricao: "IPVA, IPTU, matrícula: eu separo um pouco por mês" },
    explica: {
      tag: "CONTAS DO ANO",
      titulo: "IPVA, IPTU, matrícula, anuidade.",
      corpo: "Me conte uma vez. Eu separo um pouco por mês e aviso antes de vencer. Por exemplo:",
      exemplos: ["IPVA 1.340 todo ano em janeiro", "IPTU 900 todo ano em fevereiro"],
    },
  },
  {
    id: "meta",
    botao: "Meta com prazo",
    pede: "meta com prazo",
    lista: { titulo: "Metas e reserva", descricao: "quanto guardar por mês até a data" },
    explica: {
      tag: "METAS E RESERVA",
      titulo: "Diga quanto e até quando.",
      corpo: "Eu faço a conta com os seus próximos meses e mostro o mês que aperta. Por exemplo:",
      exemplos: ["quero juntar 5 mil até julho", "quanto tenho de reserva?"],
    },
  },
  {
    id: "dividas",
    botao: "Sair das dívidas",
    pede: "como saio das dívidas?",
    lista: { titulo: "Sair das dívidas", descricao: "a ordem para pagar, dos juros mais altos" },
  },
  {
    id: "anotar-divida",
    botao: "Anotar uma dívida",
    pede: "como anoto uma dívida?",
    explica: {
      tag: "SAIR DAS DÍVIDAS",
      titulo: "Me conte cada dívida uma vez.",
      corpo: "Quanto falta e os juros. Mudou? Mande de novo com o mesmo nome. Por exemplo:",
      exemplos: ["empréstimo 4.000 a 3% ao mês", "fatura parcelada 1.800 a 9% ao mês, parcela 300", "quitei a dívida do empréstimo"],
    },
    outros: ["mudar as dividas", "anotar divida"],
  },
  {
    id: "extra",
    botao: "Onde usar o extra",
    pede: "onde usar o extra",
    explica: {
      tag: "DINHEIRO EXTRA",
      titulo: "Vai entrar um dinheiro extra?",
      corpo: "Décimo terceiro, bônus, restituição: eu digo onde ele rende mais no seu mês. Por exemplo:",
      exemplos: ["vou receber 2.400 de décimo terceiro. quito a fatura ou guardo?"],
    },
    outros: ["dinheiro extra"],
  },
  {
    id: "reserva",
    botao: "Minha reserva",
    pede: "quanto tenho de reserva?",
  },
  {
    id: "comprar",
    botao: "Posso comprar?",
    pede: "posso comprar?",
    explica: {
      tag: "POSSO COMPRAR?",
      titulo: "Pergunte antes de comprar.",
      corpo: "Eu digo se cabe agora, em quantas vezes, ou em que mês dá à vista. Por exemplo:",
      exemplos: ["posso comprar uma geladeira de 3.500?", "cabe um tênis de 300?"],
    },
  },
  {
    id: "repete",
    botao: "Contas de todo mês",
    pede: "contas de todo mês",
    explica: {
      tag: "CONTAS DE TODO MÊS",
      titulo: "O que se repete, eu lembro.",
      corpo: "Mande o nome, o valor e o dia. Pode colar várias, uma por linha:",
      exemplos: ["aluguel 1200 todo dia 5", "celular 10x de 300 dia 20"],
    },
    outros: ["ajuda contas"],
  },
  {
    id: "cobrar",
    botao: "Cobrar alguém",
    pede: "cobrar alguém",
    lista: { titulo: "Cobrar com Pix", descricao: "a mensagem pronta, com o Pix no valor certo" },
    explica: {
      tag: "COBRAR COM PIX",
      titulo: "Alguém te deve?",
      corpo: "Eu preparo a mensagem com o Pix no valor certo. Você só encaminha. Por exemplo:",
      exemplos: ["emprestei 200 pra Carla", "cobra a Carla"],
    },
  },
  {
    id: "agenda",
    botao: "Agenda e lembretes",
    pede: "agenda e lembretes",
    lista: { titulo: "Agenda e lembretes", descricao: "dentista dia 15, me lembra amanhã" },
    explica: {
      tag: "AGENDA E LEMBRETES",
      titulo: "Também sou sua agenda.",
      corpo: "Eu aviso 2 dias antes, na véspera e no dia. Por exemplo:",
      exemplos: ["marca dentista dia 15 às 14h", "me lembra de ligar pro João amanhã", "o que tenho amanhã?"],
    },
    outros: ["ajuda agenda"],
  },
  {
    id: "assinaturas",
    botao: "Assinaturas",
    pede: "assinaturas",
    explica: {
      tag: "ASSINATURAS",
      titulo: "Eu junto as do cartão.",
      corpo: "Quando a mesma cobrança volta nas faturas, eu somo na aba Mês e pergunto se você ainda usa cada uma.",
      exemplos: [],
    },
  },
  {
    id: "corrigir",
    botao: "Corrigir",
    pede: "como corrijo?",
    lista: { titulo: "Corrigir", descricao: "desfazer, apagar ou mudar um valor" },
    explica: {
      tag: "CORRIGIR",
      titulo: "Errou? É só falar.",
      corpo: "",
      exemplos: ["desfazer", "apaga o gasto de 30 do mercado", "o uber de ontem foi 25, não 32"],
    },
    outros: ["ajuda corrigir", "corrigir"],
  },
  {
    id: "perguntas",
    botao: "Perguntas",
    pede: "que perguntas posso fazer?",
    explica: {
      tag: "PERGUNTAS",
      titulo: "Pergunte do seu jeito.",
      corpo: "",
      exemplos: ["quanto gastei com Uber desde outubro?", "posso gastar 200 num jantar?", "compara com o mês passado"],
    },
    outros: ["ajuda perguntas"],
  },
  {
    id: "arquivos",
    botao: "Foto e extrato",
    pede: "foto, extrato e áudio",
    explica: {
      tag: "FOTO, EXTRATO E ÁUDIO",
      titulo: "Mande do jeito que tiver.",
      corpo: "A foto do comprovante, da nota ou da página do seu caderno, o extrato do banco em PDF ou print, ou um áudio falando o gasto. Eu leio e anoto.",
      exemplos: [],
    },
    outros: ["ajuda arquivos"],
  },
];

/** Os botões do próximo passo: perguntas de verdade, que nunca "acabam". */
const PASSO: Record<string, BotaoConversa> = {
  faltam: { titulo: "Contas que faltam", texto: "quais contas faltam pagar?" },
  hoje: { titulo: "Quanto dá hoje?", texto: "quanto dá para gastar hoje?" },
  resumo: { titulo: "Meu resumo", texto: "resumo" },
  devem: { titulo: "Quem me deve", texto: "quem me deve?" },
};

const TUDO: BotaoConversa = { titulo: "Ver tudo que eu faço", texto: PEDE_TUDO };

/** A ordem do que é oferecido para descobrir (o primeiro que a pessoa ainda não usou). */
const DESCOBRIR = ["consultor", "boleto", "meta", "contas-ano", "cobrar", "agenda", "assinaturas", "dividas"];

const porId = (id: string) => F.find((f) => f.id === id);
const limpo = (t: string) => fold(t).replace(/[?!.]+/g, "").replace(/\s+/g, " ").trim();

/** O botão de uma coisa para descobrir. */
export function botaoDe(id: string): BotaoConversa | null {
  const f = porId(id);
  return f ? { titulo: f.botao, texto: f.pede } : null;
}

export function botaoPasso(id: keyof typeof PASSO): BotaoConversa {
  return PASSO[id];
}

/**
 * Os 3 botões de uma resposta: uma coisa que a pessoa ainda não usou, o próximo passo e "Ver tudo que eu faço".
 * Quem já usou tudo vê dois próximos passos.
 */
export function botoesDaResposta(ctx: "gastar" | "resumo", usadas: readonly string[] = []): BotaoConversa[] {
  const nova = DESCOBRIR.find((id) => !usadas.includes(id));
  const passos = ctx === "gastar" ? [PASSO.faltam, PASSO.resumo] : [PASSO.hoje, PASSO.faltam];
  const primeiro = nova ? botaoDe(nova) : null;
  return primeiro ? [primeiro, passos[0], TUDO] : [passos[0], passos[1], TUDO];
}

/** Os botões que vão com uma dica: os dela (o que ela ensina e o próximo passo) e "Ver tudo que eu faço" no fim. */
export function botoesComDica(botoes: BotaoConversa[]): BotaoConversa[] {
  return botoes.length ? [...botoes.slice(0, 2), TUDO] : [];
}

/** Os botões de uma resposta do coordenador: os dela (até 2) e "Ver tudo que eu faço" no fim. */
export function comVerTudo(botoes: BotaoConversa[]): BotaoConversa[] {
  return [...botoes.slice(0, 2), TUDO];
}

/** A pessoa pediu o card de uma coisa (tocou no botão, na lista, ou escreveu o mesmo texto): o id e o card. */
export function explicacaoPedida(texto: string): { id: string; explica: Explica } | null {
  const t = limpo(texto);
  if (!t || t.length > 40) return null;
  for (const f of F) {
    if (!f.explica) continue;
    const jeitos = [f.pede, f.botao, f.lista?.titulo ?? "", ...(f.outros ?? [])].filter(Boolean).map(limpo);
    if (jeitos.includes(t)) return { id: f.id, explica: f.explica };
  }
  return null;
}

/** "ver tudo que você faz", "ver tudo que eu faço": o pedido da lista. */
export function pedeTudo(texto: string): boolean {
  return /^ver tudo( que (voce|vc) faz| que eu faco| o que (voce|vc) faz)?$/.test(limpo(texto));
}

/** A lista "Ver tudo que eu faço" (até 10 linhas): cada toque manda o pedido da linha. */
export function listaDoQueFaco(): { texto: string; botao: string; secoes: { titulo: string; linhas: { id: string; titulo: string; descricao: string }[] }[] } {
  const linhas = F.filter((f) => f.lista).slice(0, 10).map((f) => ({ id: `cmd:${f.pede}`, titulo: f.lista!.titulo, descricao: f.lista!.descricao }));
  return { texto: "Escolha um assunto. Eu mostro como mandar, com exemplos.", botao: "Ver assuntos", secoes: [{ titulo: "O que eu faço", linhas }] };
}

/** O card em texto: vai na conversa do app (o app desenha o card) e no WhatsApp se a imagem falhar. */
export function explicaEmTexto(e: Explica): string {
  return [`*${e.titulo}*`, e.corpo, e.exemplos.map((x) => `• ${x}`).join("\n")].filter(Boolean).join("\n");
}

/** A legenda do card no WhatsApp: o primeiro exemplo em texto, para copiar (sem exemplo, nada). */
export function legendaExplica(e: Explica): string {
  return e.exemplos.length ? `Por exemplo: *${e.exemplos[0]}*` : "";
}
