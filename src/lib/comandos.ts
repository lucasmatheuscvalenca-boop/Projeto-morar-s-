// O que o aplicativo já sabe fazer sozinho e não é um lançamento: metas, dívidas, cobranças, "não comprei", "tira o 2".
// Quem lê a mensagem escolhe uma destas frases, com os dados que a pessoa deu, e o app faz na hora. A mesma lista
// escreve as instruções e confere o que voltou: só passa o que está aqui, com números que ela disse.
import { numerosDitos, numerosNovos, valoresFalados } from "./quadro";
import { FRASE_CANCELAR, FRASE_DEVOLVER, pediuMesmo } from "./cancelarApp";
import { datasSemNumero } from "./adiado";
import { monthName } from "./dates";
import { fold } from "./text";

/** O que precisa estar em aberto na conversa para a frase valer. */
export type Contexto = "lista" | "duvidas" | "revisao" | "sim" | "compra" | "ultimo" | "parcela" | "parte" | "troca";

interface Comando {
  /** a frase, como vai nas instruções */
  frase: string;
  quando: string;
  re: RegExp;
  /** exemplos que o teste passa pelo app de verdade */
  exemplos: string[];
  /** a mensagem dela precisa ter isto (o que apaga, esquece ou grava de uma vez não sai de uma leitura apressada) */
  dito?: RegExp | ((mensagem: string, frase: string) => boolean);
  /** só vale com isto em aberto */
  so?: Contexto[];
  /** quem tem isto lê a frase no quadro ou no que está esperando: fica fora das instruções, que todo mundo paga */
  noQuadro?: true;
  /** só pergunta, não grava nada: o número pode vir de qualquer lugar do quadro */
  pergunta?: true;
}

const N = String.raw`(?:r\$ ?)?\d[\d.]*(?:,\d{1,2})?(?: mil)?(?: reais)?`;
const NOME = String.raw`[a-z0-9][a-z0-9 '&.-]{1,40}`;
const MES = String.raw`(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)`;

/** Ela pediu mesmo para esquecer: "vou tirar férias" e "esqueci de te contar" não são pedido. */
const ESQUECE = /\b(?:esquec(?:e|er|a|am)|apag(?:a|ar|ue)|delet(?:a|ar|e)|remov(?:e|er|a)|limp(?:a|ar|e)|tira (?:isso|iss?o? ai|o|a|os|as|ess[ae]s?|aquel[ae]s?|da)|nao (?:guarda|guarde|lembra|lembre|precisa (?:mais )?(?:guardar|lembrar|saber)))\b/;
/** Um "sim" de verdade, sem "não" no meio ("não sei se tá certo isso não" não grava nada). */
const CONCORDOU = /\b(?:sim|s|ss|pode|podem|podes|isso|ok|okay|blz|beleza|manda|mande|mandar|grava|grave|gravar|salva|salve|salvar|registra|registre|registrar|lanca|anota|anote|(?:coloca|bota|inclui) (?:ai|tudo|isso)$|certo|certos|certinho|certinha|correto|confirma|confirmo|confirmado|fechou|fechado|fecha|bora|show|joia|perfeito|exato|exatamente|claro|quero|aham|uhum|vai|vamos|top|concordo|tudo|todos|todas|bate|bateu|positivo|obvio|com certeza|por favor|pfv|pf|to dentro|segue|manda ver|ta|esta)\b|[\u{1F44D}\u{2705}\u{1F44C}\u{1F44F}]/u;
/** "não falta nada", "sem dúvida", "não esqueci nada": tem "não" e concorda. */
const NAO_QUE_CONCORDA = /\b(?:(?:nao|nem) (?:ta |esta )?(?:falt\w+|esqueci|tem|ha|precisa)(?: de| mais| que| mexer| mudar| corrigir| tirar| em)* nada(?! (?:certo|certa|disso|dessas|desses|ai|ok))|(?:nao|nem) (?:tem|ha|vi|vejo|achei) (?:mais )?(?:nenhum )?(?:erro|problema)|sem (?:duvidas?|erros?|problemas?)|nada (?:a|para|pra) (?:mudar|corrigir|tirar)|por ?que nao)\b/g;
const DISCORDOU = /\b(?:nao|nem|nunca|num|negativo|errad\w*|espera|pera|calma|cancel\w*|deix[ae]|duvida)\b/;
/** Só o começo da frase discorda: "sim, menos o uber" é sim. */
const concorda = (m: string): boolean => { const t = m.replace(NAO_QUE_CONCORDA, " sim "); return CONCORDOU.test(t) && !DISCORDOU.test(t.replace(/\b(?:menos|tirando|so|mas|mais)\b.*$/, "")); };

const COMANDOS: Comando[] = [
  // ── compras ──
  { frase: "TV de 3.000 à vista ou em 10x?", quando: "ela pergunta se é melhor à vista ou parcelado, ou volta à compra de que falavam mudando o preço ou as vezes; com o desconto que ela disse, \"TV de 3.000: à vista com 5% ou em 10x?\"; sem o número de vezes, \"TV de 3.000 à vista ou parcelado?\"", re: new RegExp(`^${NOME} de ${N}(?: a vista (?:com \\d{1,2}(?:,\\d)?% (?:de desconto )?)?ou (?:em \\d{1,2} ?x|parcelado)|: a vista com \\d{1,2}(?:,\\d)?% ou (?:em \\d{1,2} ?x|parcelado))$`), exemplos: ["TV de 3.000 à vista ou em 10x?", "TV de 3.000: à vista com 5% ou em 10x?", "TV de 3.000 à vista ou parcelado?"], pergunta: true },
  { frase: "não comprei", quando: "ela desistiu da compra de que falavam", re: /^nao comprei$/, exemplos: ["não comprei"], so: ["compra"] },
  { frase: "comprei no pix", quando: "ela fechou a compra de que falavam, pelo preço combinado (também \"comprei\", \"comprei no débito\" ou \"comprei em 5x\"); se ela disse outro preço, é a ação gasto", re: /^comprei(?: no pix| no debito| em \d{1,2} ?x)?$/, exemplos: ["comprei", "comprei no pix", "comprei em 5x"], so: ["compra"] },
  { frase: "foi no cartão", quando: "ela diz como pagou o gasto que acabou de anotar (também \"foi no pix\", \"foi no débito\", \"foi em 3x\")", re: /^foi (?:no (?:cartao|pix|debito|dinheiro)|em \d{1,2} ?x)$/, exemplos: ["foi no cartão", "foi no pix", "foi em 3x"], so: ["ultimo"] },
  { frase: "era a de janeiro", quando: "", noQuadro: true, re: new RegExp(`^era a (?:${NOME} )?de ${MES}$`), exemplos: [], so: ["troca"] },
  { frase: "paguei as duas", quando: "", noQuadro: true, re: /^paguei as duas$/, exemplos: [], so: ["troca"] },
  // ── metas, dívidas e reserva ──
  { frase: "quero juntar 3.000 até julho", quando: "ela quer chegar a um valor (viagem, casamento, reserva); sem o prazo, \"quero juntar 3.000\", e o aplicativo pergunta até quando", re: new RegExp(`^quero juntar ${N}(?: ate ${MES}(?: de 20\\d\\d)?| em \\d{1,2} (?:meses|anos?))?$`), exemplos: ["quero juntar 3.000 até julho", "quero juntar 3.000", "quero juntar 3.000 em 6 meses"] },
  { frase: "quero guardar 300 por mês", quando: "ela decidiu quanto quer guardar todo mês, em reais ou em % (só imaginando, \"e se eu guardar 200?\", é conversa) (\"quero guardar 20% por mês\"); se não quer guardar nada, \"não quero guardar\"", re: new RegExp(`^(?:quero guardar (?:${N}|\\d{1,2}%) por mes|nao quero guardar)$`), exemplos: ["quero guardar 300 por mês", "quero guardar 20% por mês", "não quero guardar"] },
  { frase: "tenho 900 guardado", quando: "ela conta que JÁ TINHA um dinheiro guardado antes (não é guardar agora: isso é a ação guardar)", re: new RegExp(`^tenho ${N} guardados?(?: n[ao] [a-z ]{2,20})?$`), exemplos: ["tenho 900 guardado", "tenho 900 guardado na poupança"] },
  { frase: "como está minha reserva?", quando: "ela pergunta da reserva de emergência", re: /^como esta (?:a )?minha reserva$/, exemplos: ["como está minha reserva?"] },
  { frase: "devo 3.000 no cartão a 12% ao mês", quando: "ela conta uma dívida com o saldo e o juro (com a parcela, \"empréstimo 4.000 a 3% ao mês, parcela 400\"); se faltar um dos dois, pergunte na resposta", re: new RegExp(`^(?:devo ${N} (?:n[ao]|para [ao]|d[ao]) ${NOME}|${NOME} (?:de )?${N}) a \\d{1,2}(?:,\\d{1,2})?% ao mes(?:, parcela ${N})?$`), exemplos: ["devo 3.000 no cartão a 12% ao mês", "empréstimo 4.000 a 3% ao mês, parcela 400"] },
  { frase: "como saio das dívidas?", quando: "ela pede um plano para as dívidas; para ver as que contou, \"minhas dívidas\"", re: /^(?:como saio das dividas|minhas dividas)$/, exemplos: ["como saio das dívidas?", "minhas dívidas"] },
  { frase: "quanto sobra por dia pagando a dívida?", quando: "", noQuadro: true, re: /^quanto sobra por dia pagando a divida$/, exemplos: ["quanto sobra por dia pagando a dívida?"] },
  { frase: "e se eu pagar 300 a mais na dívida?", quando: "", noQuadro: true, re: new RegExp(`^e se eu pagar ${N} a mais na divida$`), exemplos: ["e se eu pagar 300 a mais na dívida?"], pergunta: true },
  { frase: "a parcela do empréstimo já está nas contas", quando: "", noQuadro: true, re: new RegExp(`^a parcela d[aeo] ${NOME}? (?:ja|nao) esta nas contas(?:, dia \\d{1,2})?$`), exemplos: [], so: ["parcela"] },
  { frase: "a parcela do empréstimo é a conta aluguel", quando: "", noQuadro: true, re: new RegExp(`^a parcela d[aeo] ${NOME}? e a conta .{2,40}$`), exemplos: [], so: ["parcela"] },
  { frase: "paguei uma parte de aluguel, 500", quando: "", noQuadro: true, re: new RegExp(`^paguei (?:(?:mais )?uma parte|o resto) de .{2,60}, ${N}$`), exemplos: [], so: ["parte"] },
  { frase: "paguei aluguel, ficou em 500", quando: "", noQuadro: true, re: new RegExp(`^paguei .{2,60}, ficou em ${N}$`), exemplos: [], so: ["parte"] },
  { frase: "foi só uma parte de aluguel, 500", quando: "", noQuadro: true, re: new RegExp(`^foi so uma parte de .{2,60}, ${N}$`), exemplos: [], so: ["parte"] },
  { frase: "paguei a parcela do empréstimo", quando: "", noQuadro: true, re: new RegExp(`^paguei a parcela d[aeo] ${NOME}$`), exemplos: [], dito: /\b(?:pag(?:uei|ou|amos|o|a)|caiu|cairam|debit\w+|descont\w+|saiu|foi|adiant\w+|quitei|ja)\b/ },
  { frase: "o desconto vale até 20/01", quando: "", noQuadro: true, re: /^o desconto vale ate \d{1,2}\/\d{1,2}$/, exemplos: [], so: ["compra"] },
  { frase: "quitei a dívida do empréstimo", quando: "ela terminou de pagar uma dívida que tinha contado", re: new RegExp(`^quitei a divida d[aeo] ${NOME}$`), exemplos: ["quitei a dívida do empréstimo"], dito: /\b(?:quit\w+|pagu?\w*|acab\w+|termin\w+|livr\w+|zer(?:ei|ou|ada|amos)|fim)\b/ },
  { frase: "recebi um extra de 800, o que faço?", quando: "ela recebeu um dinheiro a mais e quer saber o que fazer com ele", re: new RegExp(`^recebi um extra de ${N},? o que (?:eu )?faco$`), exemplos: ["recebi um extra de 800, o que faço?"] },
  // ── como ela recebe ──
  { frase: "recebo 60% dia 5 e 40% dia 20", quando: "o salário dela vem em partes, ditas em %", re: /^recebo \d{1,2}% dia \d{1,2} e \d{1,2}% dia \d{1,2}(?:, total (?:r\$ ?)?[\d.,]+)?$/, exemplos: ["recebo 60% dia 5 e 40% dia 20"] },
  { frase: "não vou receber a comissão esse mês", quando: "um ganho dela não vem só neste mês (se parou de vez, é \"fontes\" com \"acabou\")", re: new RegExp(`^nao vou receber (?:[ao] )?${NOME} (?:esse|este|n?esse) mes$`), exemplos: ["não vou receber a comissão esse mês"], dito: /\b(?:nao|sem|nem|num|n|atras\w+|cancel\w+|falt\w+)\b/ },
  { frase: "o que falta receber passa para 10 de janeiro", quando: "o que ela espera receber só vem depois (pelo nome, sem ser o de todo mês: \"a comissão passa para 10 de janeiro\"; sem dia: \"… para janeiro\")", re: new RegExp(`^(?:o que falta receber|${NOME}(?:(?:, | e )${NOME})*) passam? para (?:\\d{1,2} de )?${MES}(?: de 20\\d\\d)?$`), exemplos: ["o que falta receber passa para 10 de janeiro", "a comissão passa para 10 de janeiro"], dito: (m) => !/\be se\b/.test(m) },
  { frase: "não é ganho, é emprestado", quando: "o dinheiro que ela acabou de anotar como recebido é emprestado", re: /^nao e ganho,? e emprestado$/, exemplos: [], so: ["ultimo"] },
  // ── entre pessoas ──
  { frase: "emprestei 50 para o Bruno", quando: "ela emprestou dinheiro a alguém (também \"o Bruno me deve 50\"); quando voltar, \"o Bruno me devolveu 50\"; se ele não está em \"Devem a ela\", o que ele pagou é a ação recebimento", re: new RegExp(`^(?:emprestei ${N} para (?:[ao] )?${NOME}|(?:[ao] )?${NOME} me (?:deve|devolveu) ${N})$`), exemplos: ["emprestei 50 para o Bruno", "o Bruno me deve 50", "o Bruno me devolveu 50"] },
  { frase: "cobra o Bruno", quando: "ela quer a mensagem pronta para cobrar alguém (com o valor, se ela disse: \"cobra 50 do Bruno\"); para ver quem deve a ela, \"quem me deve?\"", re: new RegExp(`^(?:cobra (?!.*\\bdia \\d)(?:[ao] )?${NOME}|cobra ${N} d[aeo] ${NOME}|quem me deve)$`), exemplos: ["cobra o Bruno", "cobra 50 do Bruno", "quem me deve?"] },
  // ── perguntas sobre o que já passou ──
  { frase: "quanto gastei com mercado desde outubro?", quando: "pergunta sobre o que já foi gasto, recebido ou guardado num período, ou que pede contagem, média, última vez, dia da semana ou quanto economiza cortando algo, quando nenhuma ação da lista responde. Escreva a pergunta dela arrumada, sem perder nenhuma condição: \"quantas vezes pedi iFood esse mês?\", \"quando foi a última vez que paguei a academia?\", \"quanto recebi de comissão em novembro?\", \"em que dia da semana eu gasto mais?\", \"quanto economizo se cortar o iFood?\"", re: /^(?:quanto (?:eu )?(?:gastei|recebi|ganhei|guardei|paguei|gasto|economizo|sobra)|quantas vezes|quando foi a (?:ultima|primeira) vez|qual foi (?:a ultima vez|o dia|o mes)|em que (?:dia|mes|lugar)|em media,? quanto|onde (?:eu )?mais gastei) .{3,110}$/, exemplos: ["quanto gastei com mercado desde outubro?", "quanto gastei com mercado entre 1/11 e 15/11?", "quantas vezes pedi iFood esse mês?", "quando foi a última vez que paguei a academia?", "quanto recebi de comissão em novembro?", "em que dia da semana eu gasto mais?", "quanto economizo se cortar o iFood?"], pergunta: true },
  { frase: "eu mereço um mimo?", quando: "ela pergunta se merece um mimo, um agrado ou um presente para ela, sem dizer o preço (\"trabalhei, mereço?\"); com o preço, é a pergunta da compra", re: /^eu mereco um mimo$/, exemplos: ["eu mereço um mimo?"], pergunta: true },
  { frase: "quanto dá pra gastar amanhã?", quando: "ela pergunta quanto vai ter para gastar amanhã; para o sábado e o domingo, \"quanto dá pra gastar no fim de semana?\"; para um dia só, \"quanto dá pra gastar no sábado?\"; se imagina não gastar mais nada hoje, \"e se eu não gastar mais nada hoje?\"", re: /^(?:quanto da pra gastar (?:amanha|no fim de semana|n[oa] (?:domingo|segunda|terca|quarta|quinta|sexta|sabado))|e se eu nao gastar mais nada hoje)$/, exemplos: ["quanto dá pra gastar amanhã?", "quanto dá pra gastar no fim de semana?", "quanto dá pra gastar no sábado?", "e se eu não gastar mais nada hoje?"], pergunta: true },
  { frase: "meu retrato", quando: "ela quer ver a média do que gasta, pelos extratos que mandou", re: /^meu retrato$/, exemplos: ["meu retrato"] },
  { frase: "minha semana sem valores", quando: "ela quer a semana num card sem números, para mostrar a alguém", re: /^minha semana sem valores$/, exemplos: ["minha semana sem valores"] },
  { frase: "fiquei uns dias sem anotar", quando: "ela voltou depois de um tempo sem anotar e quer retomar", re: /^fiquei uns dias sem anotar$/, exemplos: ["fiquei uns dias sem anotar"] },
  // ── acertos ──
  { frase: "apaga os gastos de hoje", quando: "ela quer apagar tudo que anotou num dia (hoje ou ontem)", re: /^apaga os gastos de (?:hoje|ontem)$/, exemplos: ["apaga os gastos de hoje", "apaga os gastos de ontem"], dito: /\b(?:apag\w+|tir(?:a|ar|e|em)|exclu\w+|remov\w+|limp\w+|delet\w+|zer(?:a|ar|e)|some com|desfa\w+)\b/ },
  { frase: "não tenho cartão", quando: "ela diz que não usa cartão de crédito", re: /^nao tenho cartao$/, exemplos: ["não tenho cartão"], dito: /\b(?:nao|sem|nunca|nem|num|n)\b/ },
  { frase: "VR separado", quando: "ela quer o vale-refeição fora do dinheiro do mês", re: /^vr separado$/, exemplos: ["VR separado"] },
  // ── o que o banqueiro sabe e como ele fala ──
  { frase: "o que você sabe de mim?", quando: "ela pergunta o que você guardou sobre ela", re: /^o que voce sabe de mim$/, exemplos: ["o que você sabe de mim?"] },
  { frase: "quem vê o que eu falo?", quando: "ela pergunta se é seguro, quem vê ou se você conta para alguém o que ela fala", re: /^quem ve o que eu falo$/, exemplos: ["quem vê o que eu falo?"] },
  { frase: "esquece a comissão", quando: "ela pede para esquecer algo que contou sobre ela ou sobre como recebe (\"esquece tudo que você sabe de mim\" para tudo)", re: new RegExp(`^esquece (?:tudo que voce sabe de mim|(?:que )?(?:[ao]s? )?${NOME})$`), exemplos: ["esquece a comissão", "esquece tudo que você sabe de mim"], dito: ESQUECE },
  { frase: "conta nos 30%", quando: "", noQuadro: true, re: /^conta nos \d{1,2}%$/, exemplos: ["conta nos 30%"] },
  { frase: "libera o da viagem", quando: "", noQuadro: true, re: new RegExp(`^libera (?:${N} )?(?:do|o) d[aeo]s? ${NOME}$`), exemplos: ["libera o da viagem", "libera 100 do da viagem"] },
  { frase: "como eu separo o meu dinheiro?", quando: "ela quer ver os grupos que criou; para desfazer os grupos, \"volta a separar do jeito do app\"", re: /^(?:como eu separo o meu dinheiro|volta a separar do jeito do app)$/, exemplos: ["como eu separo o meu dinheiro?", "volta a separar do jeito do app"], dito: (m, f) => !f.startsWith("volta") || /\b(?:separ\w+|grup\w+|volt\w+|desf\w+|jeito|normal|antes|padrao|apag\w+|tira\w*|junt\w+)\b/.test(m) },
  { frase: "para de me perguntar", quando: "ela não quer que você puxe assunto; para voltar, \"pode me perguntar\"", re: /^(?:para de me perguntar|pode me perguntar)$/, exemplos: ["para de me perguntar", "pode me perguntar"] },
  { frase: "sem dicas", quando: "ela não quer as dicas do aplicativo; para voltar, \"quero dicas\"", re: /^(?:sem dicas|quero dicas)$/, exemplos: ["sem dicas", "quero dicas"] },
  { frase: "como funcionam os avisos?", quando: "ela pergunta quantos avisos (notificações) recebe, a que horas, ou como mudar", re: /^como funcionam os avisos$/, exemplos: ["como funcionam os avisos?"] },
  { frase: "ver tudo que você faz", quando: "ela pergunta o que você sabe fazer", re: /^ver tudo que voce faz$/, exemplos: ["ver tudo que você faz"] },
  // ── a assinatura deste aplicativo ──
  { frase: FRASE_CANCELAR, quando: `ela quer cancelar ou parar de pagar ESTE aplicativo, o Meu Banqueiro (Netflix, academia e outras contas dela não são isto); para ter de volta o que pagou por ele, "${FRASE_DEVOLVER}" (dinheiro de compra ou de outra pessoa não é isto). O aplicativo pergunta antes e só cancela com o sim dela a essa pergunta: não diga que já cancelou nem que já devolveu`, re: new RegExp(`^(?:${FRASE_CANCELAR}|${FRASE_DEVOLVER})$`), exemplos: [FRASE_CANCELAR, FRASE_DEVOLVER], dito: pediuMesmo },
  // ── o que está esperando resposta (o ESPERANDO, no fim) ──
  { frase: "sim", quando: "ela concordou com o que está esperando o ok dela", re: /^sim$/, exemplos: [], so: ["lista", "revisao", "sim"], dito: concorda },
  { frase: "cancela", quando: "ela não quer o que está esperando o ok dela", re: /^cancela$/, exemplos: [], so: ["lista", "revisao", "sim"], dito: /\b(?:nao|n|nem|deix\w+|cancel\w+|esquec\w+|para|larga|descart\w+|joga|depois|outra hora|errad\w+|apag\w+|tira|some|pra la)\b/ },
  { frase: "tira o 2", quando: "ela quer tirar uma linha da lista que está esperando (o número é o da lista: \"tira o 2\")", re: /^tira o \d{1,2}$/, exemplos: [], so: ["lista", "revisao"] },
  { frase: "o 2 é 45,90", quando: "ela acerta o valor de uma linha da lista", re: /^o \d{1,2} e (?:r\$ ?)?\d[\d.]*(?:,\d{1,2})?$/, exemplos: [], so: ["lista"] },
  { frase: "é o mesmo", quando: "os gastos do extrato que estão em dúvida já estavam anotados; se são outros, \"lança todos\"; se só um é outro, \"lança o 2\"", re: /^(?:e o mesmo|sao os mesmos|lanca|lanca todos|lanca o \d{1,2})$/, exemplos: [], so: ["duvidas"] },
];

/** O pedaço das instruções com as frases. */
export function comandosEmTexto(): string {
  return COMANDOS.filter((c) => !c.noQuadro).map((c) => `- *${c.frase}*: ${c.quando}.`).join("\n");
}

/** Para o teste: cada exemplo, com o que precisa estar em aberto. */
export const exemplosDosComandos = (): { frase: string; so?: Contexto[] }[] => COMANDOS.flatMap((c) => c.exemplos.map((frase) => ({ frase, ...(c.so ? { so: c.so } : {}) })));

/** Na mesma mensagem ("tira o uber, a farmácia foi 22 e pode gravar"): primeiro acerta, depois tira de baixo para cima, e o ok vai no fim. */
const ordem = (f: string): number => (/^o \d{1,2} e /.test(f) ? 0 : /^tira o \d/.test(f) ? 1 - Number(f.match(/\d+/)![0]) / 100 : /^(?:sim|cancela)$/.test(f) ? 3 : 2);

interface OQueSeSabe { mensagem: string; conversa: string; aberto: string; quadro: string; contextos: Contexto[]; hoje?: string }

/**
 * A frase que voltou da leitura, conferida: está na lista, o que ela pede em aberto existe, e nenhum número saiu do
 * nada (vale o que ela disse, o que está em aberto e os valores do quadro dela). Podem vir até três, separadas por ";",
 * e só passam juntas. Null: não serve, e a leitura do app assume.
 */
export function comandoValido(dito: string, sabe: OQueSeSabe): string | null {
  const frases = (dito ?? "").replace(/[*_~`"“”]/g, "").replace(/\s+/g, " ").split(/\s*;\s*/).map((x) => x.trim()).filter(Boolean);
  if (!frases.length || frases.length > 3) return null;
  const certas = frases.map((x) => umaValida(x, sabe));
  if (certas.some((x) => x == null)) return null;
  return (certas as string[]).map((frase) => ({ frase, n: ordem(fold(frase)) })).sort((a, b) => a.n - b.n).map((x) => x.frase).join("; ");
}

/**
 * A frase está na lista, mas o que ela resolve não está em aberto: "não comprei" sem nenhuma compra na conversa, "tira o 2"
 * sem lista. Não ficou pedido por fazer: não havia o que fazer.
 */
export function semOQueFazer(dito: string, contextos: readonly Contexto[]): boolean {
  const frases = fold(dito ?? "").replace(/[*_~`"“”]/g, "").split(/\s*;\s*/).map((x) => x.replace(/[?!.\s]+$/, "").trim()).filter(Boolean);
  return frases.length > 0 && frases.every((f) => { const c = COMANDOS.find((x) => x.re.test(f)); return Boolean(c?.so && !c.so.some((x) => contextos.includes(x))); });
}

function umaValida(frase: string, sabe: OQueSeSabe): string | null {
  if (frase.length > 160) return null;
  const f = fold(frase).replace(/[?!.\s]+$/, "").replace(/[ºª]/g, ""), mensagem = fold(sabe.mensagem);
  const c = COMANDOS.find((x) => x.re.test(f));
  if (!c || (c.so && !c.so.some((x) => sabe.contextos.includes(x)))) return null;
  if (c.dito && !(typeof c.dito === "function" ? c.dito(mensagem, f) : c.dito.test(mensagem))) return null;
  // o número da linha ("tira a padaria" é "tira o 2") vem da lista em aberto. Do quadro, só o que é valor: o nome de uma
  // conta pode vir de fora ("PIX JOAO 90.000") e não vira dívida de ninguém
  const ditos = [sabe.mensagem, sabe.conversa, sabe.aberto, c.pergunta ? sabe.quadro : (sabe.quadro.match(/R\$\s*\d[\d.]*(?:,\d{1,2})?/g) ?? []).join("\n")];
  // "atrasou pra segunda" vira "passa para 14 de dezembro": o dia que ela não disse em número vale quando o app chega ao mesmo
  const dia = sabe.hoje ? f.match(new RegExp(` passam? para (\\d{1,2}) de (${MES})(?: de 20\\d\\d)?$`)) : null;
  const certo = dia && datasSemNumero(sabe.mensagem, sabe.hoje!).some((d) => Number(d.slice(8)) === Number(dia[1]) && fold(monthName(d.slice(0, 7))) === dia[2]);
  const novos = numerosNovos(certo ? f.slice(0, dia!.index) : frase, ditos);
  if (!novos.length) return frase;
  const falados = valoresFalados(sabe.mensagem, numerosDitos([sabe.mensagem, sabe.conversa, sabe.aberto]));
  return novos.every((n) => falados.some((v) => Math.abs(v - n) < 0.011)) ? frase : null;
}
