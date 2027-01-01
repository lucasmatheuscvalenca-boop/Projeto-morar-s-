// Antes de anotar: quando a mensagem pode cair no mês errado, o banqueiro pergunta em vez de adivinhar.
// A pergunta termina com as duas respostas prontas; no WhatsApp elas viram botões (zapUi.ts) e, tocando,
// a pessoa manda a frase certa. Sem estado guardado: a resposta é uma mensagem como outra qualquer.
import { daysInMonth, addMonths, monthKeyOf, monthName } from "./dates";
import { money, parseValor } from "./money";
import { fold } from "./text";
import { categorizar } from "./categorias";
import { jeitoDeEscrever } from "./daPraGastar";
import { contaQueMuda, emLinhas, umaPorDia } from "./contasIguais";
import type { Recurring } from "./finance";
import type { Intent } from "./parser";
import { linhaDoTotal } from "./totalDaLista";
import { FATURA_MUDOU } from "./totalDaFatura";

const MES = /\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b/;
/** já diz de quando é (ou é um pagamento): não precisa perguntar */
const JA_DIZ = /\b(mes|proxim[ao]|que vem|paguei|pago|pagar|pagamento|hoje|ontem|passad[ao]|adiantei|parcela)\b/;
/** "X valor dia N" que é cadastro, lembrete ou outra coisa que tem o caminho dela */
const NAO_E_GASTO = /\b(todo|toda|todos|cai|vence|vencimento|fecha|vou|vai|paguei|pagar|recebi|receber|salario|lembra|lembrar|marca|marcar|fatura|parcela|parcelas|guardar|guardei|mensal|fixa|fixo|emprestei|devolve|desde|ate|comissao|comissoes|reembolso|decimo|13o|bonus|premio|premiacao|participacao|plr|aposentadoria|pensao|adiantamento|rendimentos?|gorjetas?|freelas?|vend[aei]\w*|deve\w*|ping\w+|entr[ao]\w*|cair\w*|caiu|ganh\w+|bico|extra|cliente)\b|\d\s?x\b/;

/** em letras: umas 120 contas, uma por linha */
const LISTA_COMPRIDA = 4_000;
/** A mensagem, conta por conta. "gastei 60 no mercado, luz 190 dia 10": depois de "gastei", a vírgula separa também sem o número antes dela */
export function pedacos(texto: string): string[] {
  const l = cru(texto).flatMap(umaPorDia), semTotal = l.filter((x) => !linhaDoTotal(x));
  // "total 1090", no fim da lista, é a soma, e não uma conta
  return semTotal.some((x) => /\d/.test(x)) ? semTotal : l;
}
/** "diarista 150 dia 8 e dia 22": a mensagem com uma conta por linha, uma para cada dia. Null quando não é isso. */
export function porDia(texto: string, contas: Recurring[], hoje: string): string | null {
  const l = texto.length > LISTA_COMPRIDA || /\?/.test(texto) ? null : emLinhas(cru(texto));
  // "mercado 100 dia 8 e dia 22", antes do dia 22: pode ter sido no mês passado, e aí o app pergunta
  return l && (/\b(?:todo dia|vou|vamos|pagar)\b/.test(fold(texto)) || contasFaladas(texto, contas, hoje) || [...l.matchAll(/dia (\d{1,2})$/gm)].every((m) => Number(m[1]) <= Number(hoje.slice(8)))) ? l : null;
}
function cru(texto: string): string[] {
  return jeitoDeEscrever(texto.trim()).split(/\s*\n\s*|(?=\s*[,;]|\s+e\s)(?<=\d(?: reais)?|\b(?:gastei|comprei|paguei) [^,;\n]{0,60}\d[^,;\n]{0,60})(?:\s*[,;]\s*(?:e\s+)?|\s+e\s+)(?!(?:no )?dia \d|vence )(?=\p{L})/iu).filter((x) => x.trim());
}

/** A conta que quase sempre é de todo mês, pelo nome. */
export const CONTA_TODO_MES = /^(?:o |a )?(?:aluguel|luz|energia|agua|gas|internet|condominio|escola|creche|faculdade|curso|academia|telefone|celular|plano(?: de saude| do celular)?|prestacao(?: d[aeo] [a-z]+)?|financiamento(?: d[aeo] [a-z]+)?)$/;
export interface ContaFalada { nome: string; valor: number; dia: number; /** "é", "custa": diz quanto a conta é */ diz: boolean; vence: boolean; /** "agora", "sempre": de todo mês, também a luz */ sempre: boolean; /** a que já está nas contas dela */ dela?: Recurring; /** está na lista, mas não é nome de conta que o app conhece: quem leu pode saber que é outra coisa */ suposta?: true }
/** O que a pergunta "são contas de todo mês, ou só desta vez?" guarda de cada conta. `minha`: já está nas contas dela. */
export interface ContaPerguntada { nome: string; valor: number; dia: number; minha?: true }
/** "aluguel 950 dia 5 e escola 720 dia 7, já tá tudo pago": nenhuma delas é conta em aberto */
export const TUDO_PAGO = /(?<!\bnao (?:ta |esta )?)\b(?:tudo|tod[ao]s|(?:as|os) (?:duas|dois|tres)) (?:ja )?(?:(?:ta|tao|esta|estao|foi|foram) )?(?:pag|quitad)[ao]s?\b|(?<!\bnao )\b(?:paguei|pagamos|quitei|quitamos) (?:tudo|tod[ao]s|(?:as|os) (?:duas|dois|tres))\b/;
const NOME_DO_MES = "janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
/** "só esse mês: aluguel 950 dia 5", "…, mas só desta vez": nada é de todo mês, e o valor é só o deste */
const SO_AGORA = new RegExp(`\\b(?:so|somente|apenas) (?:(?:em|para|pra|por|n?o) )?(?:[dn]?es[st][ae] (?:mes|vez)|${NOME_DO_MES})\\b|\\b[dn]?es[st]e mes so\\b`);
/** ela fala de um mês, ou de uma vez: se quem leu deu a conta como de uma vez só, é só a deste mês */
export const DESTE_MES = new RegExp(`\\b(?:[dn]?es[st]e mes|(?:em|de|para|pra) (?:${NOME_DO_MES})|[dn]?es[st]a vez)\\b`);
const PAGO = /\b(?:pag(?:uei|amos|ou|[oa]s?)|quit\w+|gastei|comprei|ja (?:foi|foram))\b/;
/**
 * "O aluguel é 900 dia 5", "a natação custa 150, dia 8", "aluguel 900 vence dia 5": ela fala de uma conta, e não de um gasto que aconteceu. Sem o verbo
 * ("aluguel 900 dia 5"), só com o nome de uma conta de todo mês, ou de uma dela. "O mercado deu 90 dia 5" é gasto. A de toda semana e a parcelada, não.
 */
function contaFalada(texto: string, contas: Recurring[], naLista = false): ContaFalada | null {
  if (texto.length > 100) return null;
  // "- aluguel: 900 (dia 5)", "aluguel dia 5 900", "dia 5 aluguel 900"
  const todo = jeitoDeEscrever(texto.trim()).replace(/^[-–•*\s]+/, "").replace(/\s*[:()=–—]\s*|\s+-\s+|\s+/g, " ").trim().replace(/^(?:(?:no )?dia (\d{1,2}),? (\D{3,40}\d[\d.,]*)|(\D{3,40}?),? dia (\d{1,2}),? ((?:r\$ ?)?\d[\d.,]*(?: reais)?))$/i, (_x, d, a, nome, d2, v) => (a ? `${a} dia ${d}` : `${nome} ${v} dia ${d2}`)), t = todo.replace(/\b(?:agora|sempre)\b,? ?/gi, ""), m = fold(t).match(/^((?:[oa] )?(?:meu |minha )?)([a-z][a-z ]{1,38}?),? (?:(e|eh|custa|fica em|sai por),? )?(?:de )?(?:r\$ ?)?(\d[\d.,]*\d|\d)(?: reais)?,? (?:e )?(?:(vence) )?(?:no )?dia (\d{1,2})[.! ]*$/);
  if (!m || Number(m[6]) < 1 || Number(m[6]) > 31 || PAGO.test(m[2]) || NAO_E_GASTO.test(m[2].replace(/^parcela (?=d)/, "")) || JA_DIZ.test(m[2].replace(/^parcela (?=d)/, "")) || /\b(?:deu|foi|era|custou|ficou|saiu|veio|vem|cartao|boleto|conta|nao)\b/.test(m[2])) return null;
  const iguais = contas.filter((c) => fold(c.conta).trim() === m[2] && !c.fim), dela = iguais.find((c) => c.dia === Number(m[6])) ?? iguais[0], valor = parseValor(m[4]);
  if (!valor || (dela && (dela.semana != null || dela.parcelas != null))) return null;
  return dela || naLista || CONTA_TODO_MES.test(m[2]) || (m[3] && !m[5]) ? { nome: t.slice(m[1].length, m[1].length + m[2].length), valor, dia: Number(m[6]), diz: Boolean(m[3]), vence: Boolean(m[5]), sempre: t !== todo, dela, ...(naLista && !dela && !CONTA_TODO_MES.test(m[2]) ? { suposta: true as const } : {}) } : null;
}
/**
 * As contas que ela falou, uma ou várias ("aluguel 900 dia 5, luz 180 dia 12"). `outras`: veio mais coisa junto ("mercado 90 dia 3"). Com "paguei:" em cima, ou "tudo pago" no fim, não é aqui: já foram pagas.
 */
export function contasFaladas(texto: string, contas: Recurring[], hoje?: string): { contas: ContaFalada[]; outras: boolean; /** gasto do dia a dia com um dia que não chegou, no meio das contas */ naDuvida: ContaFalada[]; /** a fatura no meio das contas, sem ela dizer se pagou */ fatura: { nome: string; valor: number } | null; /** ela disse, em cima ou no fim da lista, que é só deste mês */ soAgora: boolean } | null {
  // uma mensagem gigante não é a lista de contas de ninguém: procurar nela prendia o servidor por minutos
  if (texto.length > LISTA_COMPRIDA) return null;
  let l = pedacos(texto);
  // ("só esse mês: aluguel 990 dia 5", sozinha: o começo ficava no nome, e o app perguntava se já tinha acontecido no mês passado)
  const uma = l.filter((x) => /\d/.test(x)).length < 2;
  if (uma && hoje && SO_AGORA.test(fold(texto)) && deOutroMes(texto, hoje)) return null;
  if (!uma || SO_AGORA.test(fold(texto).split(/\d/)[0]) || /^(?:os |as |meus |minhas )?(?:gastos|despesas|boletos|contas)[^\d:]{0,30}:/.test(fold(texto).trim())) l = semComecos(l).filter((x) => x);
  const soltas = l.filter((x) => !/\d/.test(x)).map(fold);
  if (/\?/.test(texto) || TUDO_PAGO.test(fold(texto)) || [fold(l[0] ?? ""), ...soltas].some((x) => PAGO.test(x)) || (hoje && l.length > 1 && deOutroMes(texto, hoje))) return null;
  const lidas = l.map((x) => contaFalada(x, contas)), dia = Number(hoje?.slice(8)), naDuvida: ContaFalada[] = [];
  // junto de uma conta, "natação 150 dia 7", num dia que ainda não chegou, é outra conta da lista: entra na mesma pergunta, e nunca como paga. A gasolina e o mercado,
  // que são do dia a dia, podem ter sido no mês passado: o app não anota, e diz como mandar
  // "diarista 150 dia 8 e dia 22": duas vezes no mês, em dias certos, é conta, e cada dia é uma. Se o app só tem uma, a outra é nova
  const emLista = l.map((x, i) => lidas[i] ?? contaFalada(x, contas, true)), irmas = (c: ContaFalada | null) => (c ? emLista.filter((y) => y && fold(y.nome) === fold(c.nome)).map((y) => y!.dia) : []), usadas: Recurring[] = [];
  emLista.forEach((c, i) => {
    const dias = irmas(c);
    if (!c || new Set(dias).size < 2 || (!lidas[i] && (DO_DIA_A_DIA.has(categorizar(c.nome)) || dias.every((d) => d <= dia)))) return;
    const minha = contaQueMuda(contas.filter((r) => !r.fim && !usadas.includes(r)), c.nome, c.dia, dias);
    if (minha && minha !== "qual") usadas.push(minha);
    lidas[i] = { ...c, dela: minha === "qual" ? undefined : minha };
  });
  const quantas = lidas.filter((x) => x).length;
  if (hoje && quantas) l.forEach((x, i) => {
    const c = lidas[i] || daFatura(x) ? null : contaFalada(x, contas, true);
    if (!c || c.dia <= dia) return;
    if (!DO_DIA_A_DIA.has(categorizar(c.nome)) || /\b(?:ipva|seguro|licenciamento|van|estacionamento)\b/.test(fold(c.nome))) lidas[i] = c;
    else naDuvida.push(c);
  });
  const ditas = lidas.filter((x) => x != null), fat = l.map(daFatura).find((x) => x);
  return ditas.length ? { contas: ditas, naDuvida, outras: l.some((x, i) => !lidas[i] && /\d/.test(x)), fatura: fat && parseValor(fat[2]) ? { nome: fat[1].replace(/^(?:fatura|cartao)(?: de credito)?(?: d[aeo])?(?: cartao)?(?: d[aeo])? ?/, "").trim(), valor: parseValor(fat[2])! } : null, soAgora: [fold(texto).split(/\d/)[0], ...soltas].some((x) => SO_AGORA.test(x)) } : null;
}
const daFatura = (x: string) => fold(x).replace(/[:()=]/g, " ").replace(/\s+/g, " ").trim().match(/^(?:[ae] |minha )*((?:fatura|cartao)[a-z ]*?|nubank)(?: (?:e|eh|deu|veio|fechou em))? (?:de )?(?:r\$ ?)?(\d[\d.,]*\d|\d)(?: reais)?(?:,? (?:vence )?(?:no )?dia \d{1,2})?[.! ]*$/);
export const DO_DIA_A_DIA = new Set<string>(["Mercado", "Alimentação", "Transporte", "Compras", "Lazer", "Cuidados pessoais"]);
/** o que se diz antes de uma lista do que vai pagar: "bom dia", "anota aí", "já separa", "esse mês tenho", "a gente paga", "falta", "tenho que pagar" */
const COMECO = new RegExp(`^(?:${[
  "bom dia|boa tarde|boa noite|oi+|ol[aá]|opa|ent[aã]o|olha(?: s[oó])?|por favor|s[oó]",
  "anot[ae]r?(?: a[ií])?(?: (?:pra|para) mim)?|registra|(?:coloca|bota|p[oõ]e)(?: a[ií])?|(?:j[aá] )?(?:separa|reserva)(?! (?:de|pra|para) )",
  "aqui em casa(?: (?:[ée]|tem))?|(?:a gente|n[oó]s) paga|de contas? (?:eu )?(?:tenho|tem)",
  `(?:(?:n?es[st]e|em|para|pra) )?(?:m[eê]s|${NOME_DO_MES})(?: (?:[ée]|vai ser|(?:eu )?(?:tenho|tem)))?`,
  "(?:eu |a gente )?(?:ainda )?(?:(?:tenho|temos|tem|falta|faltam)(?: (?:que|de|pra|para))?(?: pagar)?|(?:preciso|vou|vamos|vai)(?: ter)?(?: que| de)? pagar)(?: tudo)?",
  "vencem?|(?:(?:minhas |as )?contas )?(?:(?:a|pra|para) )?pagar|seguem?|(?:cadastra|adiciona|inclui)(?: a[ií])?|(?:pode|quero) anotar|s[aã]o essas|(?:minha )?lista(?: de contas)?(?=\\s*:)",
  "(?:os |as |meus |minhas )?(?:gastos fixos|(?:gastos|despesas|boletos)(?: fix[oa]s)?(?: d[eo] m[eê]s)?(?: s[aã]o|(?=\\s*:)))",
].join("|")})(?:[\\s,:;!.]+|\\s*[–-]\\s*)(?=\\p{L})`, "iu");
/** nome de dinheiro que pode ser de quem recebe */
const PODE_ENTRAR = /\b(?:quinzena|vale|inss|bolsa|auxilio|mesada|beneficio|inquilin[oa]|aulas?|diarias?)\b/;
/** "1) aluguel", "2 - luz" */
const NUMERADA = /^\s*\d{1,2}(?:[.)]|\s*[-–])\s+(?=\p{L})/u;
/** Sem o que vem antes da lista: "bom dia", "contas de janeiro:", "tenho que pagar", "1)". Ficava no nome da primeira conta, e ela entrava como paga no mês passado. */
function semComeco(linha: string, primeira: boolean): string {
  let s = linha.replace(NUMERADA, "");
  if (!primeira) return s;
  for (let i = 0; i < 6; i++) {
    const antes = s;
    s = s.replace(/^(?:segue |seguem )?(?:as |minhas |essas s[aã]o as )?(?:minhas )?contas(?: fixas)?(?: (?:d[eo]|desse|deste) (?:m[eê]s(?: de)? ?)?(?:\p{L}+)?)?(?:(?: s[aã]o)?\s*[:–-]\s*| s[aã]o )/iu, "").replace(COMECO, "").trim();
    if (s === antes) break;
  }
  // "mês 900 dia 5", "casa 500 dia 5": sem isso não sobra nome nenhum
  return /^\p{L}/u.test(s) ? s : linha.replace(NUMERADA, "");
}
/** As linhas sem o começo. "Vou pagar diarista 150 dia 8" e "vou pagar diarista 150 dia 22": o mesmo começo em cada uma */
export function semComecos(l: string[]): string[] {
  const [p] = l, limpa = semComeco(p, true), veio = limpa !== p && p.endsWith(limpa) ? p.slice(0, -limpa.length) : "";
  return l.map((x, i) => (i ? semComeco(veio && x.startsWith(veio) ? x.slice(veio.length) : x, false) : limpa));
}
/** O começo da mensagem fala de outro mês ("contas de dezembro:", "em fevereiro:", "mês que vem"): não é a lista deste. */
export function deOutroMes(texto: string, hoje: string): boolean {
  const antes = fold(texto).split(/\d/)[0], m = antes.match(MES);
  return /\b(?:mes que vem|proximo mes|mes passado|outro mes)\b/.test(antes) || Boolean(m && !monthName(monthKeyOf(hoje)).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").startsWith(m[1].slice(0, 3)));
}
/** "tenho pra pagar aluguel 900 dia 5, escola 700 dia 7": só a lista, uma conta por linha, sem o que veio antes. Nulo quando não há o que tirar, ou quando a mensagem tem mais alguma coisa. */
export function listaSemComeco(texto: string, contas: Recurring[], hoje: string): string | null {
  const c = contasFaladas(texto, contas, hoje);
  // "minhas contas:" é cadastro, e o leitor de sempre já sabe
  if (!c || c.contas.length < 2 || c.outras || c.naDuvida.length || c.fatura || c.soAgora || /\b(?:contas|fix[ao]s?|todo mes)\b/.test(fold(texto).split(/\d/)[0])) return null;
  // "esse mês tenho quinzena 1500 dia 20 e luz 190 dia 10": o "tenho" diz a quem lê que é dinheiro que entra, e fica
  if (c.contas.some((x) => x.suposta && PODE_ENTRAR.test(fold(x.nome)))) return null;
  const l = pedacos(texto), limpos = semComecos(l);
  // "em janeiro o aluguel é 950 dia 5": quem lê precisa saber que é só daquele mês
  return limpos[0] !== l[0].trim() && l.every((x) => /\d/.test(x)) ? [...limpos, ...(DESTE_MES.test(fold(l[0]).split(/\d/)[0]) ? ["esse mês"] : [])].join("\n") : null;
}
const QUANDO = `(?:[dn]?es[st]e mes|(?:[dn]?o )?(?:mes que vem|proximo mes)|${NOME_DO_MES.replace("mar[cç]o", "marco")})`, E_QUANTO = "(e|eh|vai ser|vai dar|fica em|fica|sera)", O_VALOR = "(?:de )?(?:r\\$ ?)?(\\d[\\d.,]*\\d|\\d)(?: reais)?(?:,? (?:vence )?(?:no )?dia (\\d{1,2}))?";
const MES_ANTES = new RegExp(`^(so |somente |apenas )?(?:(?:em|para|pra|n?o) )?(${QUANDO})(:)?,? ?(?:[oa] )?(?:meu |minha )?([a-z][a-z ]{1,38}?) (?:${E_QUANTO} )?${O_VALOR}[.! ]*$`);
const MES_DEPOIS = new RegExp(`^(?:[oa] )?(?:meu |minha )?([a-z][a-z ]{1,38}?) (?:${E_QUANTO} )?${O_VALOR},? (?:mas )?(?:so|somente|apenas) (?:(?:em|para|pra|n?o) )?(${QUANDO})[.! ]*$`);
/**
 * "Só esse mês: aluguel 990 dia 5", "aluguel 990 só em fevereiro", "esse mês o aluguel é 990": o valor é só daquele mês, e os outros não mudam. A conta que ela
 * ainda não tem é uma conta de uma vez só. Nulo quando não é isso, ou quando o mês já passou.
 */
export function soDesteMes(texto: string, contas: Recurring[], hoje: string): Extract<Intent, { kind: "valorDaConta" | "contaAvulsa" | "gastoPrevisto" }>[] | null {
  if (texto.length > LISTA_COMPRIDA || /\?/.test(texto)) return null;
  const atual = monthKeyOf(hoje), data = (mes: string, dia: number) => `${mes}-${String(Math.min(dia, daysInMonth(Number(mes.slice(0, 4)), Number(mes.slice(5))))).padStart(2, "0")}`, capital = (n: string) => n.replace(/^./, (x) => x.toUpperCase());
  const lista = contasFaladas(texto, contas, hoje);
  if (lista?.soAgora && !lista.outras && !lista.naDuvida.length && !lista.fatura) return lista.contas.map((x) => (x.dela ? { kind: "valorDaConta", conta: x.dela.conta, valor: x.valor, data: hoje, vem: "", dia: x.dia } : { kind: "contaAvulsa", conta: capital(x.nome), valor: x.valor, data: data(atual, x.dia) }));
  const cru = texto.length > 100 ? "" : jeitoDeEscrever(texto.trim()).replace(/\s+/g, " ").trim(), f = fold(cru), a = f.match(MES_ANTES), b = a ? null : f.match(MES_DEPOIS);
  if (f.length !== cru.length || !(b || (a && (a[1] || a[3] || (a[5] && /es[st]e mes/.test(a[2])))))) return null;
  const [quando, nome, v, dito] = a ? [a[2], a[4], a[6], a[7]] : [b![5], b![1], b![3], b![4]], valor = parseValor(v), dia = dito ? Number(dito) : null;
  if (!valor || (dia != null && (dia < 1 || dia > 31)) || PAGO.test(f) || /\b(?:nao|foi|deu|veio|saiu|recebi|recebo|salario|cartao|fatura)\b/.test(nome)) return null;
  // "só em fevereiro" é o próximo; o mês que acabou de passar já aconteceu
  const mes = /mes que vem|proximo mes/.test(quando) ? addMonths(atual, 1) : /es[st]e mes/.test(quando) ? atual : Array.from({ length: 11 }, (_, k) => addMonths(atual, k)).find((k) => fold(monthName(k)) === quando);
  if (!mes) return null;
  const dela = contas.find((c) => fold(c.conta).trim() === nome && !c.fim && c.semana == null && c.parcelas == null);
  if (dela) return [{ kind: "valorDaConta", conta: dela.conta, valor, data: hoje, vem: mes === atual ? "" : mes, ...(dia ? { dia } : {}) }];
  if (dia == null || data(mes, dia) <= hoje) return null;
  const onde = f.indexOf(nome), como = capital(cru.slice(onde, onde + nome.length));
  return [DO_DIA_A_DIA.has(categorizar(nome)) ? { kind: "gastoPrevisto", valor, descricao: como, data: data(mes, dia) } : { kind: "contaAvulsa", conta: como, valor, data: data(mes, dia) }];
}
/** O que o app não anotou da lista, e como mandar cada um. */
export function ficouDeFora(f: { naDuvida: ContaFalada[]; fatura: { nome: string; valor: number } | null }, hoje: string): string {
  const v = (x: number) => money(x).replace(/^R\$\s*/, "").replace(/,00$/, ""), mes = hoje.slice(5, 7), antes = addMonths(monthKeyOf(hoje), -1).slice(5, 7);
  const l: string[] = [], [x, ...mais] = f.naDuvida, lista = f.naDuvida.map((y) => `*${y.nome.replace(/^./, (c) => c.toUpperCase())}* (${money(y.valor)}, dia ${y.dia})`), n0 = x?.nome.toLowerCase();
  if (mais.length) l.push(`${lista.slice(0, -1).join(", ")} e ${lista.at(-1)} eu não anotei: já foram ou ainda vão ser? Mande um de cada vez, com o mês: *gastei ${v(x.valor)} em ${n0} dia ${x.dia}/${antes}* ou *vou gastar ${v(x.valor)} em ${n0} dia ${x.dia}/${mes}*.`);
  else if (x) l.push(`${lista[0]} eu não anotei: se já foi, mande *gastei ${v(x.valor)} em ${n0} dia ${x.dia}/${antes}*; se ainda vai ser, *vou gastar ${v(x.valor)} em ${n0} dia ${x.dia}/${mes}*.`);
  if (f.fatura) { const n = `${f.fatura.nome ? ` ${f.fatura.nome}` : ""} ${v(f.fatura.valor)}`; l.push(`A *fatura* de ${money(f.fatura.valor)} eu não anotei: se ainda vai pagar, mande *próxima fatura${n}*; se já pagou, *paguei a fatura${n}*.`); }
  return l.join("\n");
}
/** Conta nova no meio de uma lista: uma pergunta só, e nada delas é anotado antes da resposta. */
export function perguntaDasContas(contas: ContaPerguntada[]) {
  const l = contas.map((x) => `*${x.nome}* (${money(x.valor)}, dia ${x.dia})`);
  return { kind: "conversa" as const, contas, texto: `${l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)} são contas` : `${l[0]} é uma conta`} de todo mês, ou só desta vez?` };
}
/** O nome, do jeito que vai no exemplo e no botão: "o mercado deu" é "mercado". */
const soONome = (nome: string) => nome.replace(/^(?:(?:gastei|comprei) )?(?:(?:[oa]s?|n[oa]s?|uma?|meu|minha) )*(?=\p{L})/iu, "").replace(/[\s,]+$/, "").replace(/(?:[\s,]+(?:não|nao|é|eh|era|deu|foi|custou|custa|ficou|saiu|também|tambem|tb)){1,3}$/iu, "").replace(/,$/, "").trim() || nome;

const frase = (a: string, ta: string, b: string, tb: string) => `Para confirmar, responda *${a}* (${ta}) ou *${b}* (${tb}).`;

/** A pergunta a fazer antes de anotar, ou null quando a mensagem não deixa dúvida. */
export function perguntaAntes(text: string, today: string, contas: Recurring[] = []): string | null {
  if (text.length > 400) return null;
  const t = jeitoDeEscrever(text).trim().replace(/\s+/g, " ");
  if (!t || t.length > 80 || /\n/.test(text)) return null;
  const f = fold(t);

  // "fatura 1800", "a fatura do nubank deu 1.500": é a que ainda vai pagar ou uma que já pagou?
  const fat = f.match(/^(?:a |minha |o valor da )?fatura(?: d[oae] ([a-z0-9 ]{2,24}?))?(?: (?:deu|veio|vai ser|foi|ficou|fechou em|fechou|esta em|e|de))? ?(?:r\$ ?)?(\d[\d.,]*\d|\d)(?: reais)?[.!]?$/);
  // "a fatura do nubank é 900 e a luz é 180": são duas coisas
  // "a fatura do cartão subiu 80", "foi pra 1.360": ela conta que a fatura mudou, e "cartão subiu" não é nome de cartão
  if (fat && !/ (?:e|eh) .*\d/.test(fat[1] ?? "") && !FATURA_MUDOU.test(fat[1] ?? "") && !MES.test(f) && !JA_DIZ.test(f)) {
    const nome = fat[1] && !/^(cartao|cartao de credito|credito)$/.test(fat[1].trim()) ? ` do ${fat[1].trim()}` : "";
    const valor = fat[2];
    return `Essa fatura${nome} de *${valor}* é uma que você *ainda vai pagar* ou uma que *já pagou*? Pergunto para pôr no mês certo.\n\n${frase(`próxima fatura${nome} ${valor}`, "Ainda vou pagar", `paguei a fatura${nome} ${valor}`, "Já paguei")}`;
  }

  // "o aluguel não é 900 dia 5": nada muda, e o app pergunta o certo
  const nega = t.match(/^(?:[oa] )?(?:meu |minha )?([\p{L} ]{2,30}?) n[aã]o (?:é|eh|custa) (?:mais )?(?:de )?(?:r\$ ?)?\d[\d.,]*(?: reais)?(?:,? (?:no )?dia \d{1,2})?[.! ]*$/iu), dela = nega && contas.find((c) => fold(c.conta).trim() === fold(nega[1]) && !c.fim);
  if (nega && (dela || CONTA_TODO_MES.test(fold(nega[1])))) return `Certo, não mudei nada.${dela ? ` *${dela.conta}* está com ${money(dela.valor)}${dela.dia ? `, dia ${dela.dia}` : ""}.` : ""} Qual é o certo? Mande assim: *${nega[1].toLowerCase()} é 1.000 dia 10*.`;

  // "mercado 180 dia 20", mandado antes do dia 20: foi no mês passado ou ainda vai ser?
  const dia = t.match(/^(.{2,40}?) (?:r\$ ?)?(\d[\d.,]*\d|\d)(?: reais)? (?:no )?dia (\d{1,2})[.!]?$/i);
  // "minha internet é 99 dia 20", "a luz vem 200 dia 20": está contando a conta, e não um gasto
  if (dia && !contasFaladas(t, contas) && !soDesteMes(t, contas, today) && !NAO_E_GASTO.test(f) && !MES.test(f) && !/^(?:o |a )?(?:meu|minha) .*\b(?:e|eh|custa|fica|sai)$|\b(?:vem|vira)$/.test(fold(dia[1]))) {
    const n = Number(dia[3]);
    const hoje = Number(today.slice(8, 10));
    if (n >= 1 && n <= 31 && n > hoje) {
      const mm = (k: string) => k.slice(5, 7);
      // novembro não tem dia 31: o botão falava em "31/11"
      const ant = addMonths(monthKeyOf(today), -1);
      const passado = `${Math.min(n, daysInMonth(Number(ant.slice(0, 4)), Number(ant.slice(5, 7))))}/${mm(ant)}`;
      const vem = `${n}/${mm(monthKeyOf(today))}`;
      // "mercado 90 dia 5, uber 25 dia 3": com mais de um valor, o exemplo com as palavras dela saía errado
      if (/\d/.test(dia[1])) return `O dia ${n} deste mês ainda não chegou. Esses gastos *já aconteceram* (em ${passado}) ou *ainda vão acontecer* (em ${vem})? Mande um de cada vez, com o mês, por exemplo: *mercado 50 dia ${passado}*.`;
      const nomeGasto = soONome(dia[1].trim());
      return `O dia ${n} deste mês ainda não chegou. Esse gasto *já aconteceu* (em ${passado}) ou *ainda vai acontecer* (em ${vem})?\n\n${frase(`${nomeGasto} ${dia[2]} dia ${passado}`, `Foi dia ${passado}`, `dia ${vem} vou gastar ${dia[2]} em ${nomeGasto}`, `Vai ser dia ${vem}`)}`;
    }
  }
  return null;
}
