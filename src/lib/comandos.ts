// O que o aplicativo já sabe fazer sozinho e não é um lançamento: metas, dívidas, cobranças, "não comprei", "tira o 2".
// Quem lê a mensagem escolhe uma destas frases, com os dados que a pessoa deu, e o app faz na hora. A mesma lista
// escreve as instruções e confere o que voltou: só passa o que está aqui, com números que ela disse.
import { numerosNovos } from "./quadro";
import { fold } from "./text";

/** O que precisa estar em aberto na conversa para a frase valer. */
export type Contexto = "lista" | "duvidas" | "revisao" | "sim" | "compra" | "ultimo";

interface Comando {
  /** a frase, como vai nas instruções */
  frase: string;
  quando: string;
  re: RegExp;
  /** exemplos que o teste passa pelo app de verdade */
  exemplos: string[];
  /** a mensagem dela precisa ter isto (o que apaga ou esquece não sai de uma leitura apressada) */
  dito?: RegExp;
  /** só vale com isto em aberto */
  so?: Contexto[];
}

const N = String.raw`(?:r\$ ?)?\d[\d.]*(?:,\d{1,2})?(?: mil)?(?: reais)?`;
const NOME = String.raw`[a-z0-9][a-z0-9 '&.-]{1,40}`;
const MES = String.raw`(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)`;

const COMANDOS: Comando[] = [
  // ── compras ──
  { frase: "TV de 3.000 à vista ou em 10x?", quando: "ela pergunta se é melhor à vista ou parcelado, ou volta à compra de que falavam mudando o preço ou as vezes; com o desconto que ela disse, \"TV de 3.000: à vista com 5% ou em 10x?\"; sem o número de vezes, \"TV de 3.000 à vista ou parcelado?\"", re: new RegExp(`^${NOME} de ${N}(?: a vista (?:com \\d{1,2}(?:,\\d)?% (?:de desconto )?)?ou (?:em \\d{1,2} ?x|parcelado)|: a vista com \\d{1,2}(?:,\\d)?% ou (?:em \\d{1,2} ?x|parcelado))$`), exemplos: ["TV de 3.000 à vista ou em 10x?", "TV de 3.000: à vista com 5% ou em 10x?", "TV de 3.000 à vista ou parcelado?"] },
  { frase: "não comprei", quando: "ela desistiu da compra de que falavam", re: /^nao comprei$/, exemplos: ["não comprei"], so: ["compra"] },
  { frase: "comprei no pix", quando: "ela fechou a compra de que falavam, pelo preço combinado (também \"comprei\", \"comprei no débito\" ou \"comprei em 5x\"); se ela disse outro preço, é a ação gasto", re: /^comprei(?: no pix| no debito| em \d{1,2} ?x)?$/, exemplos: ["comprei", "comprei no pix", "comprei em 5x"], so: ["compra"] },
  { frase: "foi no cartão", quando: "ela diz como pagou o gasto que acabou de anotar (também \"foi no pix\", \"foi no débito\", \"foi em 3x\")", re: /^foi (?:no (?:cartao|pix|debito|dinheiro)|em \d{1,2} ?x)$/, exemplos: ["foi no cartão", "foi no pix", "foi em 3x"], so: ["ultimo"] },
  // ── metas, dívidas e reserva ──
  { frase: "quero juntar 3.000 até julho", quando: "ela quer chegar a um valor (viagem, casamento, reserva); sem o prazo, \"quero juntar 3.000\", e o aplicativo pergunta até quando", re: new RegExp(`^quero juntar ${N}(?: ate ${MES}(?: de 20\\d\\d)?| em \\d{1,2} (?:meses|anos?))?$`), exemplos: ["quero juntar 3.000 até julho", "quero juntar 3.000", "quero juntar 3.000 em 6 meses"] },
  { frase: "quero guardar 300 por mês", quando: "ela diz quanto quer guardar todo mês, em reais ou em % (\"quero guardar 20% por mês\"); se não quer guardar nada, \"não quero guardar\"", re: new RegExp(`^(?:quero guardar (?:${N}|\\d{1,2}%) por mes|nao quero guardar)$`), exemplos: ["quero guardar 300 por mês", "quero guardar 20% por mês", "não quero guardar"] },
  { frase: "tenho 900 guardado", quando: "ela conta que JÁ TINHA um dinheiro guardado antes (não é guardar agora: isso é a ação guardar)", re: new RegExp(`^tenho ${N} guardados?(?: n[ao] [a-z ]{2,20})?$`), exemplos: ["tenho 900 guardado", "tenho 900 guardado na poupança"] },
  { frase: "como está minha reserva?", quando: "ela pergunta da reserva de emergência", re: /^como esta (?:a )?minha reserva$/, exemplos: ["como está minha reserva?"] },
  { frase: "devo 3.000 no cartão a 12% ao mês", quando: "ela conta uma dívida com o saldo e o juro (com a parcela, \"empréstimo 4.000 a 3% ao mês, parcela 400\"); se faltar um dos dois, pergunte na resposta", re: new RegExp(`^(?:devo ${N} (?:n[ao]|para [ao]|d[ao]) ${NOME}|${NOME} (?:de )?${N}) a \\d{1,2}(?:,\\d{1,2})?% ao mes(?:, parcela ${N})?$`), exemplos: ["devo 3.000 no cartão a 12% ao mês", "empréstimo 4.000 a 3% ao mês, parcela 400"] },
  { frase: "como saio das dívidas?", quando: "ela pede um plano para as dívidas; para ver as que contou, \"minhas dívidas\"", re: /^(?:como saio das dividas|minhas dividas)$/, exemplos: ["como saio das dívidas?", "minhas dívidas"] },
  { frase: "quitei a dívida do empréstimo", quando: "ela terminou de pagar uma dívida que tinha contado", re: new RegExp(`^quitei a divida d[aeo] ${NOME}$`), exemplos: ["quitei a dívida do empréstimo"], dito: /quit|pagu|acab|termin|livr|zer|fim/ },
  { frase: "recebi um extra de 800, o que faço?", quando: "ela recebeu um dinheiro a mais e quer saber o que fazer com ele", re: new RegExp(`^recebi um extra de ${N},? o que (?:eu )?faco$`), exemplos: ["recebi um extra de 800, o que faço?"] },
  // ── como ela recebe ──
  { frase: "recebo 60% dia 5 e 40% dia 20", quando: "o salário dela vem em partes, ditas em %", re: /^recebo \d{1,2}% dia \d{1,2} e \d{1,2}% dia \d{1,2}(?:, total (?:r\$ ?)?[\d.,]+)?$/, exemplos: ["recebo 60% dia 5 e 40% dia 20"] },
  { frase: "não vou receber a comissão esse mês", quando: "um ganho dela não vem só neste mês (se parou de vez, é \"fontes\" com \"acabou\")", re: new RegExp(`^nao vou receber (?:[ao] )?${NOME} (?:esse|este|n?esse) mes$`), exemplos: ["não vou receber a comissão esse mês"], dito: /\b(?:nao|sem|nem|num|n|atras|cancel|falt)/ },
  { frase: "não é ganho, é emprestado", quando: "o dinheiro que ela acabou de anotar como recebido é emprestado", re: /^nao e ganho,? e emprestado$/, exemplos: [], so: ["ultimo"] },
  // ── entre pessoas ──
  { frase: "emprestei 50 para o Bruno", quando: "ela emprestou dinheiro a alguém (também \"o Bruno me deve 50\"); quando voltar, \"o Bruno me devolveu 50\"", re: new RegExp(`^(?:emprestei ${N} para (?:[ao] )?${NOME}|(?:[ao] )?${NOME} me (?:deve|devolveu) ${N})$`), exemplos: ["emprestei 50 para o Bruno", "o Bruno me deve 50", "o Bruno me devolveu 50"] },
  { frase: "cobra o Bruno", quando: "ela quer a mensagem pronta para cobrar alguém (com o valor, se ela disse: \"cobra 50 do Bruno\"); para ver quem deve a ela, \"quem me deve?\"", re: new RegExp(`^(?:cobra (?:[ao] )?${NOME}|cobra ${N} d[aeo] ${NOME}|quem me deve)$`), exemplos: ["cobra o Bruno", "cobra 50 do Bruno", "quem me deve?"] },
  // ── perguntas sobre o que já passou ──
  { frase: "quanto gastei com mercado desde outubro?", quando: "pergunta sobre o que já foi gasto, recebido ou guardado num período, ou que pede contagem, média, última vez, dia da semana ou quanto economiza cortando algo, quando nenhuma ação da lista responde. Escreva a pergunta dela arrumada, sem perder nenhuma condição: \"quantas vezes pedi iFood esse mês?\", \"quando foi a última vez que paguei a academia?\", \"quanto recebi de comissão em novembro?\", \"em que dia da semana eu gasto mais?\", \"quanto economizo se cortar o iFood?\"", re: /^(?:quanto (?:eu )?(?:gastei|recebi|ganhei|guardei|paguei|gasto|economizo|sobra)|quantas vezes|quando foi a (?:ultima|primeira) vez|qual foi (?:a ultima vez|o dia|o mes)|em que (?:dia|mes|lugar)|em media,? quanto|onde (?:eu )?mais gastei) .{3,110}$/, exemplos: ["quanto gastei com mercado desde outubro?", "quanto gastei com mercado entre 1/11 e 15/11?", "quantas vezes pedi iFood esse mês?", "quando foi a última vez que paguei a academia?", "quanto recebi de comissão em novembro?", "em que dia da semana eu gasto mais?", "quanto economizo se cortar o iFood?"] },
  { frase: "meu retrato", quando: "ela quer ver a média do que gasta, pelos extratos que mandou", re: /^meu retrato$/, exemplos: ["meu retrato"] },
  { frase: "minha semana sem valores", quando: "ela quer a semana num card sem números, para mostrar a alguém", re: /^minha semana sem valores$/, exemplos: ["minha semana sem valores"] },
  { frase: "fiquei uns dias sem anotar", quando: "ela voltou depois de um tempo sem anotar e quer retomar", re: /^fiquei uns dias sem anotar$/, exemplos: ["fiquei uns dias sem anotar"] },
  // ── acertos ──
  { frase: "apaga os gastos de hoje", quando: "ela quer apagar tudo que anotou num dia (hoje ou ontem)", re: /^apaga os gastos de (?:hoje|ontem)$/, exemplos: ["apaga os gastos de hoje", "apaga os gastos de ontem"], dito: /apag|tir|exclu|remov|limp|delet|zer|some com|desfa/ },
  { frase: "não tenho cartão", quando: "ela diz que não usa cartão de crédito", re: /^nao tenho cartao$/, exemplos: ["não tenho cartão"], dito: /\b(?:nao|sem|nunca|nem|num|n)\b/ },
  { frase: "VR separado", quando: "ela quer o vale-refeição fora do dinheiro do mês", re: /^vr separado$/, exemplos: ["VR separado"] },
  // ── o que o banqueiro sabe e como ele fala ──
  { frase: "o que você sabe de mim?", quando: "ela pergunta o que você guardou sobre ela", re: /^o que voce sabe de mim$/, exemplos: ["o que você sabe de mim?"] },
  { frase: "esquece a comissão", quando: "ela pede para esquecer algo que contou sobre ela ou sobre como recebe (\"esquece tudo que você sabe de mim\" para tudo)", re: new RegExp(`^esquece (?:tudo que voce sabe de mim|(?:que )?(?:[ao]s? )?${NOME})$`), exemplos: ["esquece a comissão", "esquece tudo que você sabe de mim"], dito: /esquec|apag|tir|nao (?:guard|lembr|precis)|remov/ },
  { frase: "como eu separo o meu dinheiro?", quando: "ela quer ver os grupos que criou; para desfazer os grupos, \"volta a separar do jeito do app\"", re: /^(?:como eu separo o meu dinheiro|volta a separar do jeito do app)$/, exemplos: ["como eu separo o meu dinheiro?", "volta a separar do jeito do app"] },
  { frase: "para de me perguntar", quando: "ela não quer que você puxe assunto; para voltar, \"pode me perguntar\"", re: /^(?:para de me perguntar|pode me perguntar)$/, exemplos: ["para de me perguntar", "pode me perguntar"] },
  { frase: "sem dicas", quando: "ela não quer as dicas do aplicativo; para voltar, \"quero dicas\"", re: /^(?:sem dicas|quero dicas)$/, exemplos: ["sem dicas", "quero dicas"] },
  { frase: "ver tudo que você faz", quando: "ela pergunta o que você sabe fazer", re: /^ver tudo que voce faz$/, exemplos: ["ver tudo que você faz"] },
  // ── o que está esperando resposta (o ESPERANDO, no fim) ──
  { frase: "sim", quando: "ela concordou com o que está esperando o ok dela (\"cancela\" se ela não quer)", re: /^(?:sim|cancela)$/, exemplos: [], so: ["lista", "revisao", "sim"] },
  { frase: "tira o 2", quando: "ela quer tirar uma linha da lista que está esperando (o número é o da lista: \"tira o 2\")", re: /^tira o \d{1,2}$/, exemplos: [], so: ["lista", "revisao"] },
  { frase: "o 2 é 45,90", quando: "ela acerta o valor de uma linha da lista", re: /^o \d{1,2} e (?:r\$ ?)?\d[\d.]*(?:,\d{1,2})?$/, exemplos: [], so: ["lista"] },
  { frase: "é o mesmo", quando: "os gastos do extrato que estão em dúvida já estavam anotados; se são outros, \"lança todos\"; se só um é outro, \"lança o 2\"", re: /^(?:e o mesmo|sao os mesmos|lanca|lanca todos|lanca o \d{1,2})$/, exemplos: [], so: ["duvidas"] },
];

/** O pedaço das instruções com as frases. */
export function comandosEmTexto(): string {
  return COMANDOS.map((c) => `- *${c.frase}*: ${c.quando}.`).join("\n");
}

/** Para o teste: cada exemplo, com o que precisa estar em aberto. */
export const exemplosDosComandos = (): { frase: string; so?: Contexto[] }[] => COMANDOS.flatMap((c) => c.exemplos.map((frase) => ({ frase, ...(c.so ? { so: c.so } : {}) })));

/** "meio milhão", "dois paus": o valor que ela falou não está escrito em algarismos na mensagem. */
const VALOR_FALADO = /\b(?:mei[ao]|dobro|metade|triplo|pau|paus|pilas?|contos?|barao|baroes|onca|galo)\b/;

/**
 * A frase que voltou da leitura, conferida: está na lista, o que ela pede em aberto existe, e nenhum número saiu do
 * nada (vale o que ela disse, o que está em aberto e o quadro dela). Null: não serve, e a leitura do app assume.
 */
export function comandoValido(dito: string, sabe: { mensagem: string; conversa: string; aberto: string; quadro: string; contextos: Contexto[] }): string | null {
  const frase = (dito ?? "").replace(/[*_~`"“”]/g, "").replace(/\s+/g, " ").trim();
  if (!frase || frase.length > 160) return null;
  const f = fold(frase).replace(/[?!.\s]+$/, "");
  const c = COMANDOS.find((x) => x.re.test(f));
  if (!c || (c.so && !c.so.some((x) => sabe.contextos.includes(x)))) return null;
  if (c.dito && !c.dito.test(fold(sabe.mensagem))) return null;
  // o número da linha ("tira a padaria" é "tira o 2") vem da lista que está em aberto
  if (!VALOR_FALADO.test(fold(sabe.mensagem)) && numerosNovos(frase, [sabe.mensagem, sabe.conversa, sabe.aberto, sabe.quadro]).length) return null;
  return frase;
}
