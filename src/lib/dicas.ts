// Dica na hora: na primeira vez que a pessoa faz cada coisa, a resposta ensina o próximo passo ligado a ela.
// No máximo uma por dia, cada dica uma vez só, e quem já usa uma coisa não recebe a dica dela. Depois de 10 dias de
// uso, param. A pessoa desliga antes com "sem dicas". No card (WhatsApp e app), a dica vai numa faixa colorida embaixo, com até 3 botões.
import type { BotaoConversa } from "./cartaoConversa";
import { botaoDe, botaoPasso, botoesComDica } from "./descobrir";
import type { Intent } from "./parser";
import { fold, semPalavraSozinha } from "./text";
import { diaLocal } from "./dates";

export interface EstadoDicas {
  vistas: string[];
  /** o dia da última dica (AAAA-MM-DD) */
  dia?: string;
  desligadas?: boolean;
  /** o que a pessoa já usa (não recebe dica disso, e o botão dá lugar a outra coisa) */
  usadas?: string[];
  /** os dias (AAAA-MM-DD) em que a pessoa anotou alguma coisa, até passar de DIAS_COM_DICA: depois disso, sem dicas */
  diasDeUso?: string[];
}

/** Depois de tantos dias de uso a pessoa já conhece o app: as dicas param (o card fica só com o que foi anotado). */
export const DIAS_COM_DICA = 10;

export interface MomentoDaDica {
  intents: Intent[];
  texto: string;
  /** veio com foto ou PDF */
  anexo: boolean;
  /** veio por áudio */
  audio: boolean;
  /** de onde veio (a dica do comprovante só serve no WhatsApp) */
  source?: "app" | "whatsapp";
  /** hoje (AAAA-MM-DD): para saber se o gasto foi de outro dia */
  hoje?: string;
}

/** A dica escolhida: a linha de texto (vai no fim da resposta), o texto do card e os botões. */
export interface DicaDaVez {
  id: string;
  /** "_Dica: …_": fica no texto da resposta (histórico, app antigo e WhatsApp sem imagem) */
  linha: string;
  /** o texto da faixa do card, sem marcação */
  texto: string;
  /** a primeira dica de todas: a faixa diz como parar */
  primeira: boolean;
  botoes: BotaoConversa[];
  estado: EstadoDicas;
}

const REPETE = /\b(aluguel|condominio|internet|academia|luz|energia|agua|netflix|spotify|plano de saude|escola|faculdade|mensalidade|seguro)\b/;
const DO_ANO = /\b(ipva|iptu|licenciamento|matricula|material escolar|anuidade)\b/;
const ASSINATURA = /\b(netflix|spotify|disney|hbo|max|prime video|amazon prime|youtube premium|deezer|globoplay|apple tv|icloud|paramount|crunchyroll|chatgpt|academia|smart ?fit|wellhub|gympass)\b/;
const DIVIDA = /\b(juros|emprestimo|financiamento|consignado|fatura parcelada|parcelamento da fatura|rotativo|cheque especial|acordo|renegociacao|divida)\b/;
const EXTRA = /\b(decimo terceiro|13o|13º|13 salario|bonus|plr|ppr|participacao nos lucros|restituicao|ferias|premio|rescisao)\b/;
const SAUDE_E_HORA = /\b(dentista|consulta|medic[oa]|exame|terapia|psicolog[oa]|fisioterapia|fisio|cabeleireir[oa]|manicure|vacina)\b/;

const gastos = (m: MomentoDaDica) => m.intents.filter((i): i is Extract<Intent, { kind: "gasto" }> => i.kind === "gasto");
const nomes = (m: MomentoDaDica) => m.intents.map((i) => ("descricao" in i && typeof i.descricao === "string" ? fold(i.descricao) : "conta" in i && typeof i.conta === "string" ? fold(i.conta) : "")).join(" ");
const sem = <T,>(x: T | null): T[] => (x ? [x] : []);

interface Dica {
  id: string;
  quando: (m: MomentoDaDica) => boolean;
  /** com *negrito* para o texto; no card, o negrito vira aspas */
  texto: (m: MomentoDaDica) => string;
  botoes?: (m: MomentoDaDica) => BotaoConversa[];
}

// as mais específicas primeiro; as de qualquer gasto, no fim
const DICAS: Dica[] = [
  {
    id: "fatura-mes",
    quando: (m) => m.intents.some((i) => i.kind === "faturaMes") && /^proxima fatura/.test(fold(m.texto)),
    texto: () => "da próxima vez pode mandar direto com o mês, por exemplo *fatura de janeiro 1800*.",
  },
  {
    id: "boleto",
    quando: (m) => !m.anexo && m.intents.some((i) => i.kind === "pagar"),
    texto: () => "da próxima, mande a foto ou o PDF do boleto: eu guardo o código e aviso no dia.",
    botoes: () => [...sem(botaoDe("boleto")), botaoPasso("faltam")],
  },
  {
    id: "consultor",
    quando: (m) => gastos(m).some((g) => g.noCartao && (g.parcelas ?? 1) > 1),
    texto: () => "antes de parcelar, me pergunte: à vista com desconto ou em quantas vezes. Eu faço a conta com o seu mês.",
    botoes: () => [...sem(botaoDe("consultor")), botaoPasso("faltam")],
  },
  {
    id: "contas-ano",
    quando: (m) => m.intents.some((i) => i.kind === "gasto" || i.kind === "pagar" || (i.kind === "contaFixa" && !i.anual)) && DO_ANO.test(nomes(m)),
    texto: () => "mande *IPVA 1.340 todo ano em janeiro*: eu separo um pouco por mês e aviso antes.",
    botoes: () => [...sem(botaoDe("contas-ano")), botaoPasso("faltam")],
  },
  {
    id: "cobrar",
    quando: (m) => m.intents.some((i) => i.kind === "emprestimo" && i.valor > 0),
    texto: (m) => {
      const e = m.intents.find((i): i is Extract<Intent, { kind: "emprestimo" }> => i.kind === "emprestimo")!;
      return `quando quiser cobrar, mande *cobra ${e.pessoa}* e eu preparo a mensagem com o Pix no valor certo.`;
    },
    botoes: (m) => {
      const e = m.intents.find((i): i is Extract<Intent, { kind: "emprestimo" }> => i.kind === "emprestimo")!;
      const titulo = `Cobrar ${e.pessoa}`;
      return [{ titulo: titulo.length <= 20 ? titulo : "Cobrar agora", texto: `cobra ${e.pessoa}` }, botaoPasso("devem")];
    },
  },
  {
    id: "extra",
    quando: (m) => m.intents.some((i) => i.kind === "recebimento" || i.kind === "ganhoFixo") && EXTRA.test(`${nomes(m)} ${fold(m.texto)}`),
    texto: () => "antes de usar um dinheiro extra, pergunte *quito a fatura ou guardo?*: eu faço a conta com o seu mês.",
    botoes: () => sem(botaoDe("extra")),
  },
  {
    id: "dividas",
    quando: (m) => m.intents.some((i) => i.kind === "gasto" || i.kind === "pagar") && DIVIDA.test(nomes(m)),
    texto: () => "tem mais de uma dívida? Pergunte *como saio das dívidas?* e eu monto a ordem para pagar.",
    botoes: () => sem(botaoDe("dividas")),
  },
  {
    id: "meta",
    quando: (m) => m.intents.some((i) => i.kind === "guardar" && !i.destino),
    texto: () => "tem um objetivo? Mande *quero juntar 5 mil até julho* e eu digo quanto guardar por mês.",
    botoes: () => [...sem(botaoDe("meta")), ...sem(botaoDe("reserva"))],
  },
  {
    id: "comprovante",
    quando: (m) => m.anexo && m.source === "whatsapp" && m.intents.some((i) => i.kind === "gasto" || i.kind === "pagar"),
    texto: () => "dá para mandar direto do app do banco: toque em *Compartilhar*, escolha o WhatsApp e esta conversa.",
  },
  {
    id: "assinaturas",
    quando: (m) => gastos(m).some((g) => g.noCartao && ASSINATURA.test(fold(g.descricao))),
    texto: () => "eu junto as assinaturas do cartão no app e pergunto se você ainda usa cada uma.",
    botoes: () => sem(botaoDe("assinaturas")),
  },
  {
    id: "agenda",
    quando: (m) => m.intents.some((i) => i.kind === "gasto" || i.kind === "pagar") && SAUDE_E_HORA.test(nomes(m)),
    texto: () => "também sou sua agenda: mande *marca dentista dia 15 às 14h* e eu aviso antes.",
    botoes: () => sem(botaoDe("agenda")),
  },
  {
    id: "parcelado",
    quando: (m) => gastos(m).some((g) => g.noCartao && !g.parcelas),
    texto: () => "se a compra foi parcelada, mande *tênis 540 em 6x no cartão* e eu divido nas faturas.",
  },
  {
    id: "repete",
    quando: (m) => gastos(m).some((g) => !g.noCartao && REPETE.test(fold(g.descricao))),
    texto: () => "se essa conta se repete, mande *aluguel 1200 todo dia 5* (com o nome, o valor e o dia dela) e eu lembro você todo mês.",
  },
  {
    id: "previsto",
    quando: (m) => gastos(m).length > 0,
    texto: () => "vai gastar num dia que ainda vem? Mande *sexta vou gastar 200 no aniversário* e eu já separo do que dá para gastar.",
  },
  {
    id: "audio",
    quando: (m) => !m.audio && !m.anexo && gastos(m).length > 0,
    texto: () => "dá para mandar um áudio falando o gasto, do seu jeito.",
  },
  {
    id: "ontem",
    quando: (m) => gastos(m).length > 0,
    texto: () => "esqueceu de anotar na hora? Mande *mercado 80 ontem* ou *uber 23 dia 12*.",
  },
  {
    id: "pergunta",
    quando: (m) => m.intents.some((i) => i.kind === "gasto" || i.kind === "pagar"),
    texto: () => "pode perguntar quando quiser: *quanto dá para gastar hoje?* ou *quanto gastei com mercado?*",
    botoes: () => [botaoPasso("hoje")],
  },
];

/** O texto da faixa: começa com maiúscula e o *negrito* vira aspas (a imagem não tem negrito no meio da frase). */
export function textoDaFaixa(t: string): string {
  const s = t.replace(/\*([^*]+)\*/g, "“$1”");
  return semPalavraSozinha(s.charAt(0).toUpperCase() + s.slice(1));
}

/** A dica para agora (e o estado novo), ou null: já teve dica hoje, já viu todas, desligou ou a mensagem não pede nenhuma. */
export function dicaDaVez(estado: EstadoDicas | undefined, m: MomentoDaDica, hoje: string): DicaDaVez | null {
  const e = estado ?? { vistas: [] };
  if (e.desligadas || e.dia === hoje || (e.diasDeUso?.length ?? 0) > DIAS_COM_DICA) return null;
  const ja = new Set([...e.vistas, ...(e.usadas ?? [])]);
  const d = DICAS.find((x) => !ja.has(x.id) && x.quando(m));
  if (!d) return null;
  const primeira = e.vistas.length === 0;
  const texto = d.texto(m);
  // os botões da dica: só os de coisas que a pessoa ainda não usou (o próximo passo sempre vale)
  const usadas = new Set(e.usadas ?? []);
  const proprios = (d.botoes?.(m) ?? []).filter((b) => ![...usadas].some((u) => botaoDe(u)?.texto === b.texto));
  return {
    id: d.id,
    linha: `_Dica: ${texto}_${primeira ? "\n_(Para parar com as dicas, mande *sem dicas*.)_" : ""}`,
    texto: textoDaFaixa(texto),
    primeira,
    botoes: botoesComDica(proprios),
    estado: { ...e, vistas: [...e.vistas, d.id], dia: hoje },
  };
}

/**
 * O que a pessoa usou nesta mensagem (quem já usa uma coisa não recebe a dica dela, e o botão dá lugar a outra).
 * Os nomes são os mesmos das dicas e dos botões.
 */
export function usosDaMensagem(m: MomentoDaDica): string[] {
  const out = new Set<string>();
  if (m.audio) out.add("audio");
  if (m.anexo) out.add("comprovante");
  for (const i of m.intents) {
    if (i.kind === "contaAvulsa" && i.codigo) out.add("boleto");
    if (i.kind === "contaFixa") out.add(i.anual ? "contas-ano" : "repete");
    if (i.kind === "compromisso" || i.kind === "verAgenda") out.add("agenda");
    if (i.kind === "gastoPrevisto") out.add("previsto");
    if (i.kind === "consulta" || i.kind === "pergunta" || i.kind === "possoGastar") out.add("pergunta");
    if (i.kind === "faturaMes" && i.mes) out.add("fatura-mes");
    if (i.kind === "guardar" && i.destino) out.add("meta");
    if (i.kind === "gasto" && i.noCartao && i.parcelas) out.add("parcelado");
    if (i.kind === "gasto" && m.hoje && i.data < m.hoje) out.add("ontem");
  }
  return [...out];
}

/**
 * Conta hoje como um dia de uso (a pessoa anotou alguma coisa). Quem ainda não tem a conta começa pelos dias em que
 * mandou mensagem na conversa guardada. Guarda no máximo DIAS_COM_DICA + 1 dias: passou disso, não precisa contar mais.
 * Devolve o mesmo estado quando nada muda (não precisa gravar).
 */
export function comDiaDeUso(estado: EstadoDicas | undefined, hoje: string, conversa: { de: string; at: string }[] = []): EstadoDicas | undefined {
  const e = estado ?? { vistas: [] };
  const conhecidos = e.diasDeUso ?? [...new Set(conversa.filter((m) => m.de === "voce" && typeof m.at === "string").map((m) => diaLocal(m.at)))].filter((d) => d < hoje).sort();
  const cheio = conhecidos.length > DIAS_COM_DICA;
  if (conhecidos.includes(hoje) || cheio) return e.diasDeUso ? estado : { ...e, diasDeUso: conhecidos.slice(-(DIAS_COM_DICA + 1)) };
  return { ...e, diasDeUso: [...conhecidos, hoje].slice(-(DIAS_COM_DICA + 1)) };
}

/** Junta ao estado o que a pessoa passou a usar (null: nada novo, não precisa gravar). */
export function comUsos(estado: EstadoDicas | undefined, usos: string[]): EstadoDicas | null {
  const e = estado ?? { vistas: [] };
  const novos = usos.filter((u) => !(e.usadas ?? []).includes(u));
  return novos.length ? { ...e, usadas: [...(e.usadas ?? []), ...novos] } : null;
}

/** "sem dicas" desliga; "quero dicas" liga de novo. null: a mensagem não é sobre isso. */
export function pedidoSobreDicas(text: string): "desligar" | "ligar" | null {
  const f = fold(text).replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  if (/^(sem dicas?|para(r)? (com )?(as )?dicas?|chega de dicas?|desliga(r)? (as )?dicas?|nao quero (mais )?dicas?)$/.test(f)) return "desligar";
  if (/^(quero dicas?|volta(r)? (com )?(as )?dicas?|liga(r)? (as )?dicas?|com dicas?)$/.test(f)) return "ligar";
  return null;
}
