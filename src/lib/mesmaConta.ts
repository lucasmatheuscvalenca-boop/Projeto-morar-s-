// "O aluguel do carro" não é o Aluguel, e "a academia da minha filha" não é a Academia: a busca pelo nome acha a conta
// parecida, e aqui se vê se é a mesma antes de mexer nela. Na dúvida, o app pergunta. Funções puras, sem servidor:
// testadas em tests/conta-mudou.test.ts.
import { bestMatch, capitalize, faltaDoNome, fold, sobraDoNome, tokens } from "./text";
import { money } from "./money";

/** De quem, ou do que mais, pode ser uma conta com o mesmo nome. */
const DONOS = /^(?:carr[oa]s?|motos?|caminhao|loj(?:a|inha)|salao|empresa|firma|escritorio|trabalho|servico|comercio|restaurante|barraca|consultorio|clinica|estudio|atelie|oficina|sitio|chacara|fazenda|rancho|praia|terreno|mae|maezinha|pai|pais|filh(?:a|o|inha|inho)s?|irmaos?|irmas?|avo|vo|vovo|sogr[ao]s?|esposa|mulher|marido|namorad[ao]|noiv[ao]|ti[ao]s?|prim[ao]s?|net[ao]s?|entead[ao]|sobrinh[ao]s?|criancas?|bebe|cachorr[ao]|gat[ao]|pet|vizinh[ao]|amig[ao]|celular|garagem|vaga|deposito|galpao|sala|som|maquina|roupa|terno|vestido|quadra|campo)$/;
/** Não mudam de que conta se fala: quando, quanto e como pagou. */
const ENCHE = new Set(("fixa fixo mensal novo nova atual todo toda tudo inteira inteiro resto restante metade parte valor preco nosso nossa aqui daqui la este esse deste desse neste nesse " +
  "conta contas plano assinatura mensalidade boleto debito automatico pix credito cartao dinheiro app aplicativo site eletrica encanada premium basico basica mega megas giga gigas fibra wifi " +
  "janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro mes ano semana dia dias passado passada atrasada atrasado vencida vencido ontem hoje cedo agora ja " +
  "caro cara carissimo carissima absurdo absurda alta alto verao inverno calor provedor familiar").split(" "));
/** Cobranças à parte: "a multa do aluguel" e "o IPTU da casa" não são o Aluguel nem o Financiamento. */
const COBRANCA = /^(?:multa|juro|taxa|iptu|ipva|dpvat|licenciamento|matricula|rematricula|acrescimo|desconto|reforma|conserto|mudanca|caucao|entrada|calcao)s?$/;
/** "a taxa da escola" é uma cobrança; "a taxa de luz" e "a taxa do condomínio" são o jeito de chamar a própria conta. */
const TAXA_A_PARTE = /\b(?:extra|escola|escolinha|creche|colegio|faculdade|curso|carro|moto|casa|ape|apartamento|loja|aluguel|financiamento|parcela|prestacao|banco|cartao|emprestimo|matricula|multa|iptu)\b/;
const VEM_JUNTO = "(?:multas?|juros|taxas?|iptu|ipva|descontos?|atraso|acr[eé]scimos?|matr[ií]cula|cau[cç][aã]o)";
/** "a luz com multa", "o aluguel mais o iptu", "a academia, com a matrícula": é a conta, com um valor a mais. */
const O_QUE_VEM_JUNTO = new RegExp(`(?:[\\s,]*\\+\\s*|[\\s,]+(?:e|mais)\\s+|[\\s,]+(?:j[aá]\\s+)?(?:com|sem|incluindo|incluso|incluíd[oa]|teve|tinha|junto com)\\s+(?:(?:o\\s+|a\\s+)?condom[ií]nio\\s+(?:e|mais|\\+)\\s+)?)(?:(?:a|o|as|os)\\s+)?${VEM_JUNTO}(?=[\\s,.!]|$).*$`, "iu");
/** O nome da conta sem o que veio junto dela: "aluguel mais iptu" é "aluguel". */
export const semOQueVemJunto = (dito: string) => dito.replace(O_QUE_VEM_JUNTO, "").trim() || dito;
/** Onde a pessoa mora. */
const CASA = /^(?:casa|ape|ap|apto|apartamento|kitnet|quitinete|lar|predio|residencia|residencial|moradia|imobiliaria)$/;
/** Quem fornece ou recebe: "a luz da Enel" é a Luz. */
const FORNECE = new Set(("claro vivo tim oi net sky nextel brisanet algar vero desktop unifique starlink ligga " +
  "enel light celpe neoenergia cemig copel cpfl equatorial energisa coelba cosern celesc edp elektro rge ceee paulista piratininga coopera " +
  "sabesp compesa copasa cedae sanepar caesb embasa caern saneago corsan cagece saae casan comgas ultragaz liquigas supergasbras " +
  "smart fit smartfit bluefit panobianco selfit bodytech unimed amil hapvida sulamerica notredame intermedica porto allianz tokio mapfre hdi azul youse " +
  "estacio unip uninter anhanguera nubank inter itau bradesco santander caixa picpay banco bb loterica").split(" "));
/** "A parcela do carro" e "o financiamento do carro" são a mesma coisa; o seguro do carro, não. */
const PARCELA = /^(?:parcelas?|prestac(?:ao|oes)|financiamentos?|consorcio|carne|emprestimo)$/;

/** O seguro já é do carro, e a escola já é do filho: dizer isso não faz dela outra conta. */
const JA_E_DELE: [RegExp, RegExp][] = [
  [/\b(?:seguro|financiamento|prestacao|parcela|consorcio|garagem|estacionamento|rastreador|ipva|gasolina|combustivel|manutencao)\b/, /^(?:carros?|motos?|caminhao)$/],
  [/\b(?:escola|escolinha|colegio|creche|bercario|faculdade|curso|van|perua|mesada|baba|natacao|bale|ballet|judo|reforco|uniforme|pediatra|fralda|fraldas)\b/, /^(?:filh(?:a|o|inha|inho)s?|criancas?|bebe|net[ao]s?|entead[ao]|menin[ao]s?)$/],
  [/\b(?:racao|pet|veterinario|banho)\b/, /^(?:cachorr[ao]|gat[ao]|pet)s?$/],
  [/\bsaude\b/, /^(?:unimed|amil|hapvida|sulamerica|notredame|intermedica|bradesco)$/],
  [/\b(?:celular|telefone)\b/, /^(?:vivo|claro|tim|oi)$/],
  [/\b(?:carro|moto|auto)\b/, /^(?:porto|allianz|tokio|mapfre|hdi|azul|youse)$/],
];

/** Cada um destes é uma dívida diferente; "parcela" e "prestação" servem para qualquer um. */
const DIVIDAS = /^(?:financiamentos?|consorcio|emprestimo)$/;
/** O nome da conta já diz de quem ela é ("Escola do João", "Seguro do carro"): dizer outro dono é falar de outra. */
const donosNoNome = (nome: string, dito: string) => [...fold(nome).matchAll(/\bd[ao]s? (?:(?:minh|me)[a-z]+ )?([a-z]{2,})/g)].map(([, x]) => x).filter((x) => !ENCHE.has(x) && !FORNECE.has(x) && !tokens(dito).includes(x));

/** "o aluguel do seu João": é o dono do imóvel, e não outro aluguel. */
const semOdono = (s: string) => s.replace(/\s+(?:d[oe] seu|da dona|do sr\.?|da sra\.?|d[oa] propriet[aá]ri[oa])(?:\s+(\p{L}+))?/giu, (tudo, quem?: string) => (quem && (DONOS.test(fold(quem)) || CASA.test(fold(quem))) ? tudo : ""));

/** "a multa do aluguel", "o iptu da casa": é uma cobrança à parte. Nem parece com a conta, então não há o que perguntar. */
export function cobrancaAParte(dito: string | null | undefined, nome: string): boolean {
  const d = fold(semOQueVemJunto(dito ?? "")), umaSo = (p: string) => p.replace(/s$/, "");
  const primeira = tokens(d).find((p) => !ENCHE.has(p)) ?? "";
  // "o iptu e o aluguel": as duas coisas juntas
  if (!COBRANCA.test(primeira) || /\s(?:e|mais|com)\s|\+/.test(d)) return false;
  if (umaSo(primeira) === "taxa" && !TAXA_A_PARTE.test(d)) return false;
  return !tokens(nome).some((p) => umaSo(p) === umaSo(primeira));
}

/**
 * O que ela disse é outra conta, e não a `nome`? Vale o que ela disse e o nome não tem ("do carro") e também o que o nome
 * tem de diferente: "o plano da Vivo" não é o Plano de saúde, "a parcela do carro" não é o Seguro do carro. `so: "dono"`
 * não estranha um nome que não conhece ("a luz da Coopera"): serve para o pagamento, que ela fala de muitos jeitos.
 */
export function eOutraConta(dito: string | null | undefined, nome: string, so?: "dono"): boolean {
  const d = semOdono(semOQueVemJunto(dito ?? "")), n = fold(nome);
  if (/\boutr[oa]s?\b/.test(fold(d)) && !/\boutr[oa]s?\b/.test(n)) return true;
  const conta = (p: string) => !/^\d/.test(p) && !ENCHE.has(p) && !PARCELA.test(p) && !/^taxas?$/.test(p);
  const ditas = tokens(d), doNome = tokens(nome), qual = doNome[0];
  if (cobrancaAParte(d, nome)) return true;
  const tem = faltaDoNome(d, nome).filter(conta);
  // "a escola do meu filho" e o nome é "Escola do João": o João pode ser o filho. Para mudar o valor, pergunta; para dar baixa, não
  const donos = donosNoNome(nome, d).filter((x) => so !== "dono" || DONOS.test(x) || CASA.test(x));
  const estranho = (p: string) => (FORNECE.has(p) ? tem.some((x) => FORNECE.has(x)) : donos.length > 0 && !(so === "dono" && p === "pet"));
  const diz = sobraDoNome(d, nome).filter((p) => conta(p) && (estranho(p) || !JA_E_DELE.some(([c, dele]) => c.test(n) && dele.test(p))));
  const parcela = doNome.some((p) => PARCELA.test(p));
  const dividas = (xs: string[]) => xs.filter((p) => DIVIDAS.test(p)).map((p) => p.replace(/s$/, ""));
  if (dividas(ditas).length && dividas(doNome).length && !dividas(ditas).some((p) => dividas(doNome).includes(p))) return true;
  // "a parcela do carro", "o carro", e o nome é "Seguro do carro": a palavra que diz o que ela é não foi dita
  if (!parcela && tem.includes(qual) && (ditas.some((p) => PARCELA.test(p)) || ditas.filter((p) => !ENCHE.has(p)).every((p) => CASA.test(p) || /^(?:carros?|motos?)$/.test(p)))) return true;
  if (diz.length && tem.length) return !(!(dividas(doNome).length && tem.some((p) => FORNECE.has(p))) && diz.every((p) => CASA.test(p)) && tem.every((p) => CASA.test(p) || FORNECE.has(p))) && !(diz.every((p) => FORNECE.has(p)) && tem.every((p) => CASA.test(p)));
  return so === "dono" ? diz.some((p) => DONOS.test(p)) : diz.some((p) => !CASA.test(p) && !FORNECE.has(p));
}

/**
 * A conta de quem ela fala. `mais`: outra que também pode ser ("a escola", com a do João e a da Ana). Sem nenhuma que
 * seja ela mesma, volta a parecida, com `outra`.
 */
export function contaDita<T extends { conta: string }>(dito: string, contas: T[]): { conta: T; outra: boolean; mais: T[] } | null {
  const exata = contas.find((r) => fold(r.conta).trim() === fold(dito).trim());
  if (exata) return { conta: exata, outra: false, mais: [] };
  const longe = (r: T) => sobraDoNome(dito, r.conta).length + faltaDoNome(dito, r.conta).length;
  const dela = contas.filter((r) => bestMatch(dito, [r], (x) => x.conta) && !eOutraConta(dito, r.conta)).sort((a, b) => longe(a) - longe(b));
  if (dela.length) return { conta: dela[0], outra: false, mais: dela.slice(1).filter((r) => longe(r) === longe(dela[0])) };
  const parecida = bestMatch(dito, contas.filter((r) => !cobrancaAParte(dito, r.conta)), (r) => r.conta);
  return parecida ? { conta: parecida, outra: true, mais: [] } : null;
}

/** O nome da conta para uma frase de botão: "Internet 500 mega" vira "internet mega", porque o 500 seria lido como valor. */
export const paraDizer = (nome: string) => nome.toLowerCase().split(/\s+/).filter((p) => !/\d/.test(p)).join(" ").trim() || nome.toLowerCase();

/** O nome como ela disse, sem o artigo e sem o "minha": "aluguel do carro". */
export const nomeDito = (dito: string) => dito.trim().replace(/\s+/g, " ").replace(/^(?:(?:o|a|os|as|meu|minha|meus|minhas)\s+)+(?=\S)/i, "").replace(/\b(d[aeo])s? (?:meu|minha)\b/gi, "$1").replace(/^conta (?:d[aeo] )?(?=\S)/i, "").toLowerCase();

/** A pergunta, com as duas saídas em botão (zapUi.ts lê esta frase). */
export function perguntaQualConta(dito: string, conta: { nome: string; valor: number }, seEla: string, seOutra: { frase: string; titulo: string }): string {
  return `*${capitalize(nomeDito(dito))}* é a sua conta *${conta.nome}* (${money(conta.valor)}) ou é outra? Ainda não mudei nada.\n\nPara confirmar, responda *${seEla}* (É essa conta) ou *${seOutra.frase}* (${seOutra.titulo}).`;
}
