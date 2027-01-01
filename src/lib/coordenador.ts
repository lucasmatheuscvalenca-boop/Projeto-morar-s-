// O coordenador do mês: as contas de quatro perguntas, com o plano da pessoa e sem o Claude.
// - "quero juntar 5 mil até julho": quanto por mês, e o mês que aperta;
// - "como saio das dívidas?": a ordem (dos juros mais altos para os mais baixos) e quando a primeira acaba;
// - "vou receber o décimo terceiro: quito a fatura ou guardo?": onde o dinheiro extra rende mais;
// - "quanto tenho de reserva?": quantos meses de contas ela cobre e quando chega na meta;
// ("posso comprar uma geladeira de 3.500?" fica em possoComprar.ts)
// Nunca indica produto, banco nem investimento: mostra a conta e diz que a decisão é da pessoa.
// Função pura (sem servidor), testada em tests/coordenador.test.ts. Os dados da pessoa chegam prontos.
import type { BotaoConversa, CartaoCoordenador } from "./cartaoConversa";
import { rendimentoMes } from "./consultor";
import type { Movimento } from "./agendaDinheiro";
import { addMonths, monthDiff, monthName } from "./dates";
import { botaoDe, comVerTudo } from "./descobrir";
import { NOMES_DE_FONTE } from "./fontes";
import { money, numBR, r2 } from "./money";
import { marcaDe } from "./marcas";
import type { Recurring } from "./finance";
import type { ContasTiradas } from "./saldo";
import { fold } from "./text";

/** Um dos próximos meses do plano (o livre já sem o que guardar). */
export interface MesCoord {
  key: string;
  /** "jan", "fev"… */
  rotulo: string;
  renda: number;
  /** o que o plano separa para guardar no mês (os 30%, ou a meta da pessoa) */
  guardar: number;
  /** o livre previsto do mês: entra − contas − guardar */
  sobra: number;
  /** quanto já sai em parcelas no mês */
  parcelas: number;
  /** o mesmo mês só com o ganho certo, sem o que varia (comissão, participação), quando ele conta com isso */
  certo?: { renda: number; guardar: number; sobra: number };
  /** a conta grande que aperta o mês ("IPVA") */
  motivo?: string;
  /** só no mês de hoje: o dia a dia dos dias que faltam (nos outros vale o do mês inteiro) */
  diaADia?: number;
}

/** Uma dívida com juros que a pessoa contou ("empréstimo 4.000 a 3% ao mês"). */
export interface Divida {
  id: string;
  nome: string;
  /** quanto falta pagar */
  saldo: number;
  /** os juros ao mês (0,03 = 3%) */
  juros: number;
  /** a parcela de hoje, se a pessoa disse */
  parcela?: number;
  em: string;
  /** quanto era quando a pessoa contou pela primeira vez (para mostrar o quanto já andou) */
  comeco?: number;
  /** a parcela já está nas contas fixas do mês? (guardado só quando ela disse que sim; false: ainda precisa sair do que sobra) */
  nasContas?: boolean;
  /** a conta fixa que é a parcela: acaba junto com a dívida */
  conta?: number;
  /** essa conta já existia, e o app só a ligou à dívida: apagar a dívida não a apaga */
  suaConta?: true;
  /** o mês em que ela contou o saldo: as parcelas de antes já estavam nele */
  mes?: string;
  /** quando ela disse este saldo: um pagamento de antes já estava nele, e apagá-lo não devolve nada */
  disseEm?: string;
  /** quanto cada parcela paga tirou do saldo, por mês: a do mesmo mês não conta duas vezes, e desmarcar devolve (parcelaPaga.ts) */
  pagas?: Record<string, number>;
}

/** Uma dívida que acabou: fica o quanto era, para o andamento do plano. */
export interface DividaPaga {
  nome: string;
  comeco: number;
  em: string;
  /** como era antes do último pagamento, para desmarcar ou corrigir devolver. `conta` e `fim`: acabou na última parcela; `fixa`: a conta que saiu junto com a dívida */
  era?: { divida: Divida; mes: string; conta?: number; fim?: string | null; fixa?: Recurring };
}

/** Pagando a dívida neste mês: quanto sobra por dia, pela mesma conta do "dá pra gastar hoje?" (dividaNoMes.ts). */
export interface PagandoNoMes {
  /** quanto a mais cabe já neste mês (0: nada) */
  extra: number;
  /** por dia, com a parcela e esse extra */
  porDia: number;
  /** por dia, só com a parcela: o número do "dá pra gastar hoje?" */
  so: number;
  /** até quando vale: "até o salário (dia 5)", "até o fim do mês" */
  ate: string;
  /** o livre do mês, só com a parcela */
  livre: number;
  /** o extra sai do próximo dinheiro, e até lá o dia é o mesmo: "depois do salário (dia 15)" */
  depois?: string;
  /** ela ainda não disse se a parcela está nas contas: serve para não sugerir o que não cabe, mas o dia não é dito */
  semDia?: true;
}

export interface ContextoCoord {
  /** o mês de hoje (AAAA-MM) */
  atual: string;
  /** os próximos meses, a começar pelo que vem */
  meses: MesCoord[];
  /** o livre do mês de hoje */
  livreHoje: number;
  /** quanto o plano ainda quer guardar neste mês (já descontado do livre): o livre negativo pode ser só isso */
  guardarHoje?: number;
  rendaAtual: number;
  /** dias até o fim do mês, contando hoje */
  diasAteFim: number;
  /** o limite de hoje e o que ainda resta dele (abaixo de zero: já passou), os mesmos números do cartão de hoje */
  hoje?: { limite: number; resta: number } | null;
  /** até o próximo dinheiro cair, quando a conta aperta mais que o livre do mês: o que está nela sem destino, e quando cai */
  caixa?: { disponivel: number; porDia: number; dias: number; quando: string } | null;
  /** tudo o que está guardado */
  guardado: number;
  /** de onde veio o guardado, quando a pessoa contou o que já tinha antes do app */
  guardadoDeOnde?: string;
  /** as contas do mês passado que não foram pagas, e que o dinheiro dele não cobriu */
  deAntes?: number;
  /** as contas do mês passado que já saíram de `caixa.disponivel` */
  naCaixa?: number;
  /** quanto custa um mês (a média das contas) */
  custoMes: number;
  /** a meta de reserva da pessoa, em meses de contas */
  mesesReserva: number;
  metas: { nome: string; alvo: number; atual: number; prazo: string }[];
  dividas: Divida[];
  /** compras parceladas sem juros que ainda correm */
  parceladas: { nome: string; parcela: number; restantes: number }[];
  cdiAno: number;
  /** pagou juros, multa ou rotativo do cartão nos últimos 3 meses */
  jurosRecentes: boolean;
  rendaIrregular: boolean;
  /** a pessoa ainda não contou nenhuma conta fixa: "cabe" pode ser engano */
  semContas?: boolean;
  /** os nomes do dinheiro que varia e entra nos próximos meses ("Comissão"), para avisar quando a compra depende dele */
  queVariam?: string[];
  /** o que ainda vai cair e já tem dono ("a comissão é para a viagem"): fica fora da conta, e a resposta diz. `conta`: a parte que paga conta do mês */
  comDono?: { nome: string; data: string; semDia?: true; para: string; guarda?: true; conta?: number }[];
  /** o dinheiro com data (o que entra e o que sai, dia a dia), quando o app sabe o bastante */
  agenda?: AgendaCoord | null;
  /** no plano das dívidas: quanto sobra por dia pagando ele */
  pagando?: PagandoNoMes | null;
}

/** O dinheiro com data, para dizer o dia certo de comprar. */
export interface AgendaCoord {
  hoje: string;
  /** quanto há na conta hoje, pelas contas do app, já sem o que ela ainda quer guardar neste mês */
  base: number;
  /** quanto a mais ela tem para usar hoje se não guardar neste mês (nos meses que vêm, a lista já conta assim) */
  semGuardar?: number;
  /** quanto disso as contas do mês passado em aberto já tiraram (só quando quem manda é o saldo do banco) */
  tirou?: number;
  movimentos: Movimento[];
  /** até que dia o conselho olha */
  ate: string;
  /** até que dia a lista vai, para achar a data de quem não pode contar com o que varia */
  longe?: string;
  /** o que a pessoa costuma gastar por mês no dia a dia (null: ainda não dá para saber) */
  diaADia: number | null;
  /** o cartão em que a 1ª parcela cairia, e quando ela vence */
  fatura?: { cartao: string; vence: string } | null;
}

/** A resposta: o card (sem o texto, que sai dele) e os botões. */
export interface RespostaCoord {
  cartao: Omit<CartaoCoordenador, "texto">;
  botoes: BotaoConversa[];
  /** a frase que vai com o card no WhatsApp */
  legenda: string;
  /** "espere até 5 de janeiro": o dia, e quanto do preço conta com o que sobrar antes do mês dele (o app não leva sobra de um mês para o outro) */
  espere?: { ate: string; antes: number };
}

export const AVISO_PLANO = "Conta feita com o seu plano dos próximos meses. A decisão é sua.";
export const LEGENDA = "Quando decidir, me conte.";

// ───────── ajudantes ─────────

export const margem = (m: { renda: number }) => Math.max(100, 0.1 * m.renda);
const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const reais = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ","));
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const curto = (key: string) => MESES_CURTOS[Number(key.slice(5, 7)) - 1] ?? key;

/** "julho"; mais de um ano à frente, "julho de 2028". */
export function mesLongo(atual: string, key: string): string {
  const nome = monthName(key).toLowerCase();
  return monthDiff(atual, key) > 11 ? `${nome} de ${key.slice(0, 4)}` : nome;
}

/** "0,8 mês", "1 mês", "2,5 meses". */
export function emMeses(x: number): string {
  const v = Math.round(Math.max(0, x) * 10) / 10;
  return `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${v > 0 && v < 2 ? "mês" : "meses"}`;
}

/** O nome na etiqueta do card, numa linha só: corta nas palavras e não termina em "de", "com"... */
export function nomeCurto(nome: string, max = 22): string {
  const t = nome.trim();
  if (t.length <= max) return t;
  const palavras = t.split(/\s+/);
  const fica: string[] = [];
  for (const w of palavras) {
    if ([...fica, w].join(" ").length > max) break;
    fica.push(w);
  }
  while (fica.length > 1 && /^(a|o|as|os|e|de|da|do|das|dos|com|para|pra|em|na|no|nas|nos|um|uma|por|à|ao)$/i.test(fica[fica.length - 1])) fica.pop();
  return fica.length ? fica.join(" ") : t.slice(0, max);
}

/** "9%", "2,5%". */
export function pctMes(i: number): string {
  return `${(Math.round(i * 1000) / 10).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

/** "a fatura parcelada", "o empréstimo": o artigo pelo jeito da primeira palavra. */
export function feminino(nome: string): boolean {
  const original = nome.trim().split(/\s+/)[0] ?? "";
  if (/^(?:tv|cnh|plr|luz|internet|net|moto|foto|smart|air|bike|van|scooter|rede|chave|estante|parede|mae|fonte|nota|pos|creche|classe|saude|kombi|manicure|pedicure|diarista)$/.test(fold(original))) return true;
  // sigla é masculina: o IPVA, o IPTU, o FGTS
  if (/^[A-Z]{2,6}$/.test(original)) return false;
  const p = fold(nome).trim().split(/\s+/)[0] ?? "";
  return /(a|cao|sao|dade|gem)$/.test(p) && !/(ema|oma)$|^(dia|freela|frila|mapa|pijama|sofa|cha|guarda|para|panorama|delta|dentista|eletricista|motorista)/.test(p);
}
export const art = (nome: string) => (feminino(nome) ? "a" : "o");
const pelo = (nome: string) => (feminino(nome) ? "pela" : "pelo");
const no = (nome: string) => (feminino(nome) ? "na" : "no");
export const comMaiuscula = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/**
 * O nome no meio da frase: só a primeira palavra vai para minúscula ("Cartão Nubank" → "cartão Nubank"), e nem ela
 * quando é sigla ("TV", "IPVA") ou marca ("Nubank", "Itaú").
 */
export const minusc = (nome: string) => {
  const [primeira, ...resto] = nome.split(" ");
  if (!primeira || /^[A-Z0-9]{2,6}$/.test(primeira) || marcaDe(primeira)) return nome;
  return [primeira.charAt(0).toLowerCase() + primeira.slice(1), ...resto].join(" ");
};

/** "as contas da casa", "os remédios", "a creche", "o gás": o nome com o artigo, também no plural. Marca vai sem: "Netflix". */
export function comArtigo(nome: string): string {
  if (marcaDe(nome)) return nome;
  const um = nome.trim().split(/\s+/)[0] ?? "";
  // "Tênis", "Gás" e "Carlos" terminam em s, e são um só
  if (!/(?:[aeo]|[aeo]i|õe|ãe)s$/i.test(um) || /^(?:gas|mes|ingles|frances|portugues|tres|atlas|lucas|carlos|marcos|douglas|jonas|elias|matias|tomas|thomas|messias|isaias|josias|pilates)$/.test(fold(um))) return `${art(nome)} ${minusc(nome)}`;
  return `${art(um.replace(/ões$/i, "ão").replace(/ais$/i, "al").replace(/s$/i, ""))}s ${minusc(nome)}`;
}
/** O nome da conta na frase: "o aluguel", "a fatura Nubank". */
export const oNomeDela = (nome: string): string => (/^fatura /i.test(nome) ? `a ${minusc(nome)}` : comArtigo(nome));
/**
 * "Tirei também o aluguel de dezembro (R$ 1.300,00), que aqui ainda está em aberto. Se já pagou, me diz.": vai com o número que
 * contou com ela. Quem pagou quase sempre só esqueceu de marcar: o app pergunta, e não acusa.
 */
export function fraseDasAntigas({ mes, contas }: { /** vazio: são de meses diferentes, e cada nome já diz o seu */ mes: string; contas: { nome: string; valor: number }[] }, /** só esta parte saiu: o resto, o dinheiro daquele mês cobre */ parte = Infinity): string {
  const deMes = mes ? `de ${monthName(mes).toLowerCase()}` : "de meses passados", soma = r2(contas.reduce((a, x) => a + x.valor, 0)), uma = contas.length === 1;
  if (parte < soma - 0.004) return `Tirei também ${money(parte)} para ${uma ? `${oNomeDela(contas[0].nome)} ${deMes}` : `as ${contas.length} contas ${deMes}`}, que aqui ainda ${uma ? "está" : "estão"} em aberto. Se já pagou, me diz.`;
  if (uma) return `Tirei também ${oNomeDela(contas[0].nome)} ${deMes} (${money(soma)}), que aqui ainda está em aberto. Se já pagou, me diz.`;
  const nomes = contas.map((x) => `${oNomeDela(x.nome)} (${money(x.valor)})`);
  return `Tirei também ${contas.length > 3 ? `${contas.length} contas ${deMes} (${money(soma)})` : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}${mes && `, ${deMes}`}`}, que aqui ainda estão em aberto. Se já pagou, me diz.`;
}
/** O contrário: a que está na lista e não saiu do valor (contasAbertas.ts, `ficamNaLista`). Diz, e pergunta, com a frase que marca todas (`contasPagasEmLista`). */
export function fraseDasQueFicam({ mes, contas }: { mes: string; contas: { nome: string; valor: number }[] }): string {
  const deMes = mes ? ` de ${monthName(mes).toLowerCase()}` : "", os = contas.map((x) => oNomeDela(x.nome)), uma = contas.length === 1, muitas = contas.length > 3, juntas = uma ? os[0] : `${os.slice(0, -1).join(", ")} e ${os.at(-1)}`;
  // de meses diferentes, com o nome repetido ou com uma fatura no meio, a frase com todas não marca: vai a primeira, de exemplo
  const todas = uma || (!muitas && mes !== "" && new Set(os).size === os.length && !contas.some((x) => /^fatura /i.test(x.nome)));
  return `Este valor ainda não desconta ${muitas ? `${contas.length} contas${deMes || " de meses passados"}` : `${juntas}${deMes}`} (${money(r2(contas.reduce((a, x) => a + x.valor, 0)))}), que ${uma ? "está" : "estão"} sem resposta. Já pagou? Mande${todas ? "" : ", por exemplo:"} *paguei ${todas ? juntas : os[0]}${deMes}*.`;
}
/** A mesma, curta, para "e amanhã?" e o aviso da noite: "Já contando o aluguel de dezembro, que ainda está em aberto." */
export function fraseCurtaDasAntigas({ mes, contas }: { mes: string; contas: { nome: string }[] }): string {
  const deMes = mes ? `de ${monthName(mes).toLowerCase()}` : "de meses passados", os = contas.map((x) => oNomeDela(x.nome));
  return `Já contando ${os.length === 1 ? `${os[0]} ${deMes}, que ainda está` : `${os.length > 3 ? `${os.length} contas ${deMes}` : `${os.slice(0, -1).join(", ")} e ${os.at(-1)}${mes && `, ${deMes}`}`}, que ainda estão`} em aberto.`;
}
/**
 * "Não contei a comissão (R$ 800,00), que era para o dia 22. Já caiu? Mande *recebi a comissão*.": o dinheiro que passou do dia e
 * ela não disse se caiu não entra no que dá por dia, e a resposta diz por que o número é menor.
 */
export function fraseDoQueNaoCaiu(ganhos: { nome: string; valor: number; dia: number }[]): string {
  const soma = r2(ganhos.reduce((a, x) => a + x.valor, 0)), um = ganhos.length === 1, os = ganhos.map((x) => `${comArtigo(x.nome)} (${money(x.valor)})`);
  return `Não contei ${um ? `${os[0]}, que era para o dia ${ganhos[0].dia}` : `${ganhos.length > 3 ? `${ganhos.length} ganhos (${money(soma)})` : `${os.slice(0, -1).join(", ")} e ${os.at(-1)}`}, que já passaram do dia`}. Já caiu? Mande *recebi ${comArtigo(ganhos[0].nome)}*.`;
}
/** O motivo de não ter folga quando esse dinheiro ficou de fora: "sem o salário". O que está na conta pode até sobrar, e não é dele que se fala. */
export function semOQueNaoCaiu(ganhos: { nome: string }[]): string {
  const os = ganhos.map((x) => comArtigo(x.nome));
  return `sem ${os.length > 3 ? "o que já passou do dia de cair" : os.length > 1 ? `${os.slice(0, -1).join(", ")} e ${os.at(-1)}` : os[0]}`;
}
/** O espelho: quem não marca recebimento quase sempre já recebeu. O dinheiro segue contado, e a resposta diz. */
export function fraseDoQueContei(ganhos: { nome: string; valor: number; dia: number }[]): string {
  const soma = r2(ganhos.reduce((a, x) => a + x.valor, 0)), os = ganhos.map((x) => `${comArtigo(x.nome)} (${money(x.valor)})`);
  return `Contei ${os.length === 1 ? `${os[0]}, que era para dia ${ganhos[0].dia}` : `${os.length > 3 ? `${os.length} ganhos (${money(soma)})` : `${os.slice(0, -1).join(", ")} e ${os.at(-1)}`}, que já passaram do dia`} e você não me confirmou.`;
}
/** Marcou como paga a do mês passado, e não dá para saber se o saldo que ela mandou já estava sem esse dinheiro: diz de onde saiu, e a saída. */
export function fraseDasTiradas(x: ContasTiradas): string {
  return `Tirei ${x.nomes.length > 3 ? `${x.nomes.length} contas${x.mes && ` de ${monthName(x.mes).toLowerCase()}`}` : quaisContas(x)} do saldo de ${money(x.saldo)}, que você me mandou em ${diaMes(x.em)}. Se ele já estava sem esse dinheiro, me manda o saldo de agora.`;
}
/** Marcou a conta de que o app tinha perguntado: o dinheiro não sai de novo. A resposta diz quais (todas, pelo nome), e a saída (tiraDoSaldo.ts). */
export function fraseDasQueFicaram(x: ContasTiradas): string {
  return `Não tirei ${quaisContas(x)} do saldo de ${money(x.saldo)}: o dinheiro já tinha saído quando você me mandou esse saldo, em ${diaMes(x.em)}. Se saiu depois, manda *tira do saldo*.`;
}
/** O espelho das duas, para o ganho que ela marcou depois de mandar o saldo. */
export function fraseDoQueNaoSomou(x: ContasTiradas): string {
  return `Não somei ${quaisContas(x)} ao saldo de ${money(x.saldo)}: o dinheiro já estava nele quando você me mandou esse saldo, em ${diaMes(x.em)}. Se caiu depois, manda *põe no saldo*.`;
}
export function fraseDoQueSomou(x: ContasTiradas): string {
  return `Somei ${quaisContas(x)} ao saldo de ${money(x.saldo)}, que você me mandou em ${diaMes(x.em)}. Se ele já estava com esse dinheiro, me manda o saldo de agora.`;
}
/** O que veio a mais no saldo é bem o valor de ganhos que ela não disse se caíram: fala deles, em vez de sugerir lançar a diferença. */
export function fraseDoQueSobrou(ganhos: { nome: string; mes: string }[], hoje: string): string {
  const nomes = ganhos.map((x) => x.nome + (x.mes < hoje.slice(0, 7) ? ` de ${monthName(x.mes).toLowerCase()}` : "")), um = nomes.length === 1;
  return `É o valor ${eDe(nomes)}, que aqui ainda não ${um ? "caiu" : "caíram"}. Já ${um ? "caiu" : "caíram"}? Manda *recebi ${comArtigo(nomes[0])}*.`;
}
/** "o aluguel de dezembro", "o aluguel e a água, de dezembro," */
export function quaisContas({ mes, nomes }: ContasTiradas): string {
  const deMes = mes && ` de ${monthName(mes).toLowerCase()}`, os = nomes.map(oNomeDela);
  return os.length > 1 ? `${os.slice(0, -1).join(", ")} e ${os.at(-1)}${deMes && `,${deMes},`}` : `${os[0]}${deMes}`;
}
const diaMes = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
/** "do aluguel e da luz" */
export function eDe(nomes: string[]): string {
  const das = nomes.map((n) => { const o = oNomeDela(n); return o === n ? `de ${n}` : `d${o}`; });
  return das.length > 1 ? `${das.slice(0, -1).join(", ")} e ${das.at(-1)}` : das[0];
}
/** O que faltou no saldo é bem o valor de contas vencidas em aberto: fala delas, em vez de sugerir lançar a diferença. */
export function fraseDaPergunta(contas: { nome: string; data: string | null }[], hoje: string): string {
  const deMes = (a: { data: string | null }) => (a.data!.slice(0, 7) === hoje.slice(0, 7) ? "" : ` de ${monthName(a.data!.slice(0, 7)).toLowerCase()}`), iguais = contas.length > 1 && contas.every((a) => deMes(a) === deMes(contas[0]));
  return `É o valor ${contas.length > 3 ? `de ${contas.length} contas` : iguais ? `${eDe(contas.map((a) => a.nome))}${deMes(contas[0]) && `,${deMes(contas[0])}`}` : eDe(contas.map((a) => a.nome + deMes(a)))}, que aqui ainda ${contas.length > 1 ? "estão" : "está"} em aberto. Já pagou? Manda *já paguei*.`;
}
/** A conta que ela marcou e o "Gasto não anotado" que ela lançou antes, do mesmo valor. */
export const fraseRepetida = (nome: string, valor: number): string =>
  `O *Gasto não anotado* de ${money(valor)} e ${oNomeDela(nome)} parecem o mesmo dinheiro, contado duas vezes: se for, mande *apagar gasto não anotado*. ${outroDinheiro(valor)}`;
/** Mandou o saldo de novo, e ele já estava sem o dinheiro das contas que o app tinha tirado na dúvida. */
export function fraseDoAcerto(nomes: string[], valor: number): string {
  return `Acertado. O dinheiro ${eDe(nomes)} já tinha saído antes. ${outroDinheiro(valor)}`;
}
/** (com o valor escrito: quem respondia só "1300" tinha um gasto anotado) */
const outroDinheiro = (valor: number): string => `Se foi outro dinheiro que entrou, manda *recebi ${numBR(valor).replace(/,00$/, "")}*.`;
/** "o dinheiro da comissão", "do aluguel", "da mãe": de quem ou de quê. O nome de uma pessoa vai com "de", sem adivinhar se é homem ou mulher. */
export function deQuem(nome: string): string {
  const um = nome.trim().split(/\s+/)[0] ?? "", f = fold(um);
  const parente = /^(?:pai|mae|padrasto|madrasta|vovo|vova|ti[oa]|irmao?|filh[oa]|sogr[oa]|prim[oa]|namorad[oa]|marido|esposa|chefe|patrao|patroa|cliente)s?$/.test(f);
  const coisa = /^(?:trabalho|trampo|emprego|estagio|servico|beneficio|auxilio|mesada|renda|aulas?|faxinas?|entregas?|costura|consultoria|loja|empresa|escola|igreja|salao|ajuda)$|^alugue(?:l|is)$|(?:cao|sao|dade|gem|coes)$/.test(f) || /^[A-Z]{2,6}$/.test(um) || NOMES_DE_FONTE.some(([re]) => re.test(fold(nome)));
  if ((!parente && !coisa) || marcaDe(nome)) return `de ${nome}`;
  return f.startsWith("freela") ? `do ${nome}` : `d${comArtigo(nome).split(" ")[0]} ${nome}`;
}

/** O k-ésimo mês à frente (1 = o que vem). Além do que o plano enxerga, repete o último (sem a conta grande). */
export function mesDo(ctx: ContextoCoord, k: number): MesCoord {
  const key = addMonths(ctx.atual, k);
  const i = Math.min(k - 1, ctx.meses.length - 1);
  const base = ctx.meses[i] ?? { key, rotulo: curto(key), renda: 0, guardar: 0, sobra: 0, parcelas: 0 };
  if (k - 1 < ctx.meses.length) return base;
  const { motivo: _m, ...resto } = base;
  return { ...resto, key, rotulo: curto(key) };
}

/** Quanto as outras metas pedem por mês num mês (as que ainda não acabaram). */
function outrasMetas(ctx: ContextoCoord, key: string, fora?: string): number {
  return r2(
    soma(
      ctx.metas
        .filter((m) => (fora == null || fold(m.nome) !== fold(fora)) && m.prazo >= key && m.alvo - m.atual > 0.004)
        .map((m) => Math.max(0, m.alvo - m.atual) / Math.max(1, monthDiff(ctx.atual, m.prazo))),
    ),
  );
}

/** O que dá para separar num mês sem apertar: o que já se guarda mais o livre, menos uma folga e as outras metas. */
export function capacidade(ctx: ContextoCoord, m: MesCoord, fora?: string, folga = margem(m)): number {
  return Math.max(0, r2(m.guardar + m.sobra - folga - outrasMetas(ctx, m.key, fora)));
}

/**
 * Divide `falta` pelos meses sem passar do que cada um aguenta: os meses apertados guardam o que dá, os outros
 * dividem o resto por igual. null: nem somando tudo cabe.
 */
export function distribuir(falta: number, caps: number[]): number[] | null {
  if (falta <= 0.004) return caps.map(() => 0);
  if (soma(caps) < falta - 0.5) return null;
  let lo = 0;
  let hi = Math.max(...caps);
  for (let i = 0; i < 60; i++) {
    const meio = (lo + hi) / 2;
    if (soma(caps.map((c) => Math.min(c, meio))) >= falta) hi = meio;
    else lo = meio;
  }
  const nivel = Math.ceil(hi - 1e-9);
  const out = caps.map((c) => Math.min(Math.floor(c), nivel));
  // o arredondamento para baixo dos meses apertados pode deixar faltando uns reais: vão para o mês com mais folga
  let resto = Math.ceil(falta - soma(out) - 1e-9);
  for (let guarda = 0; resto > 0 && guarda < caps.length * 3; guarda++) {
    const i = out.reduce((b, v, j) => (caps[j] - v > caps[b] - out[b] ? j : b), 0);
    const cabe = Math.max(0, Math.floor(caps[i] - out[i]));
    if (!cabe) break;
    const d = Math.min(cabe, resto);
    out[i] += d;
    resto -= d;
  }
  return out;
}

/** Pagar uma dívida com `pagamento` por mês: em quantos meses acaba e quanto vai de juros. null: os juros comem o pagamento. */
export function quitar(saldo: number, juros: number, pagamento: number): { meses: number; juros: number } | null {
  if (saldo <= 0.004) return { meses: 0, juros: 0 };
  if (pagamento <= saldo * juros + 0.004) return null;
  let s = saldo;
  let j = 0;
  let k = 0;
  while (s > 0.004 && k < 600) {
    const jm = s * juros;
    j += jm;
    s = s + jm - pagamento;
    k++;
  }
  return k >= 600 ? null : { meses: k, juros: r2(j) };
}

const piso50 = (v: number) => Math.floor(Math.max(0, v) / 50) * 50;

// ───────── 1. meta com prazo ─────────

export interface PedidoMeta {
  nome: string;
  alvo: number;
  /** o mês final (AAAA-MM) */
  prazo: string;
  /** o que já tem guardado para ela */
  jaTem?: number;
}

/** O texto do botão que cria a meta (o mesmo jeito que o "à vista ou parcelado" já usa). */
export function pedidoCriarMeta(nome: string, alvo: number, prazo: string, atual: string): string {
  const n = monthDiff(atual, prazo);
  // nos próximos 12 meses, o nome do mês; depois disso, em meses (o nome sozinho seria lido como o do ano que vem)
  const quando = n <= 12 ? monthName(prazo).toLowerCase() : `${n} meses`;
  return `criar meta: ${nome}, R$ ${reais(alvo)} até ${quando}`;
}

/** "quero juntar 5 mil até julho": quanto por mês, os meses que apertam e o livre que sobra. */
export function planoDaMeta(p: PedidoMeta, ctx: ContextoCoord): RespostaCoord | { erro: string } {
  const n = monthDiff(ctx.atual, p.prazo);
  if (n < 1) return { erro: `Para juntar com calma, o prazo precisa ser depois de ${monthName(ctx.atual).toLowerCase()}. Por exemplo: *quero juntar ${reais(p.alvo)} até ${monthName(addMonths(ctx.atual, 6)).toLowerCase()}*.` };
  if (n > 60) return { erro: "Esse prazo é longo demais para eu fazer a conta direito. Escolha até 5 anos." };
  const falta = r2(Math.max(0, p.alvo - (p.jaTem ?? 0)));
  const ate = mesLongo(ctx.atual, p.prazo);
  const tag = `Meta com prazo${p.nome && fold(p.nome) !== "minha meta" ? ` · ${nomeCurto(p.nome)}` : ""}`;
  if (falta <= 0.004) {
    return {
      cartao: { tipo: "meta", tag, tom: "bom", veredito: "Essa meta já está pronta.", porque: [`Você já tem os ${money(p.alvo)}.`], aviso: AVISO_PLANO },
      botoes: comVerTudo([...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]),
      legenda: LEGENDA,
    };
  }
  const meses = Array.from({ length: n }, (_, k) => mesDo(ctx, k + 1));
  const caps = meses.map((m) => capacidade(ctx, m, p.nome));
  const igual = Math.ceil(falta / n - 1e-9);
  const plano = distribuir(falta, caps);

  // não cabe até o prazo: o primeiro prazo que cabe (até 3 anos) e quanto cabe até o prazo pedido
  if (!plano) {
    const cabeAte = piso50(soma(caps));
    let n2 = 0;
    for (let k = n + 1; k <= 36 && !n2; k++) {
      const caps2 = Array.from({ length: k }, (_, j) => capacidade(ctx, mesDo(ctx, j + 1), p.nome));
      if (soma(caps2) >= falta - 0.5) n2 = k;
    }
    if (!n2) {
      return {
        cartao: {
          tipo: "meta", tag, tom: "atencao", veredito: "Com o plano de hoje, essa meta não cabe.",
          lados: [{ rotulo: `Até ${ate}`, valor: igual, sub: "por mês, seria preciso" }],
          porque: [
            cabeAte >= 100 ? `Até ${ate}, cabem uns ${money(cabeAte)} sem apertar os meses.` : "Hoje sobra pouco depois das contas e do que já vai para guardar.",
            "Comece por uma meta menor; quando uma parcela acabar, a conta muda.",
          ],
          aviso: AVISO_PLANO,
        },
        botoes: comVerTudo(cabeAte >= 100 ? [{ titulo: `Criar com ${money(cabeAte).replace(/,00$/, "")}`.slice(0, 20), texto: pedidoCriarMeta(p.nome, cabeAte, p.prazo, ctx.atual) }] : []),
        legenda: LEGENDA,
      };
    }
    const prazo2 = addMonths(ctx.atual, n2);
    const igual2 = Math.ceil(falta / n2 - 1e-9);
    const ate2 = mesLongo(ctx.atual, prazo2);
    return {
      cartao: {
        tipo: "meta", tag, tom: "atencao", veredito: `Até ${ate} não cabe. Até ${ate2}, dá.`,
        lados: [
          { rotulo: `Até ${ate2}`, valor: igual2, sub: "por mês, em média", forte: true },
          { rotulo: `Até ${ate}`, valor: igual, sub: "por mês: aperta demais" },
        ],
        porque: [
          `Até ${ate}, cabem uns ${money(cabeAte)} sem apertar os meses.`,
          `Com mais ${n2 - n} ${n2 - n === 1 ? "mês" : "meses"}, os ${money(p.alvo)} ficam prontos.`,
        ],
        aviso: AVISO_PLANO,
      },
      botoes: comVerTudo([{ titulo: `Criar até ${monthName(prazo2).toLowerCase()}`, texto: pedidoCriarMeta(p.nome, p.alvo, prazo2, ctx.atual) }]),
      legenda: "Quer que eu crie a meta?",
    };
  }

  const nivel = Math.max(...plano);
  const apertados = meses.map((m, i) => ({ m, v: plano[i] })).filter((x) => x.v < nivel - 0.5);
  const livres = meses.map((m, i) => r2(m.sobra - Math.max(0, plano[i] + outrasMetas(ctx, m.key, p.nome) - m.guardar)));
  const livreMedio = r2(soma(livres) / livres.length);
  const doGuardar = meses.every((m, i) => plano[i] + outrasMetas(ctx, m.key, p.nome) <= m.guardar + 0.5);
  const guardarMedio = r2(soma(meses.map((m) => m.guardar)) / meses.length);
  const de = n === 1 ? `em ${mesLongo(ctx.atual, meses[0].key)}` : `de ${mesLongo(ctx.atual, meses[0].key)} a ${ate}`;
  const porque: string[] = [];
  if (apertados.length) {
    const a = apertados[0];
    const quais = apertados.length === 1 ? `Em ${mesLongo(ctx.atual, a.m.key)} aperta${a.m.motivo ? ` por causa ${feminino(a.m.motivo) ? "da" : "do"} ${a.m.motivo}` : ""}` : `Em ${apertados.slice(0, 2).map((x) => mesLongo(ctx.atual, x.m.key)).join(" e ")} aperta`;
    porque.push(apertados.length === 1 ? `${quais}: guarde ${money(a.v)} nesse mês e ${money(nivel)} nos outros.` : `${quais}: guarde menos neles e ${money(nivel)} nos outros.`);
  }
  porque.push(doGuardar && guardarMedio > 0 ? `Sai do que você já separa para guardar (uns ${money(guardarMedio)} por mês).` : "Além do que você já separa para guardar, sai um pouco do livre de cada mês.");
  porque.push(`Os ${money(p.alvo)} ficam prontos em ${ate}.`);
  // o outro prazo para comparar: com folga, um mês antes; apertado, um mês depois
  const outro = apertados.length ? addMonths(p.prazo, 1) : n >= 3 ? addMonths(p.prazo, -1) : null;
  const botoes: BotaoConversa[] = [{ titulo: "Criar a meta", texto: pedidoCriarMeta(p.nome, p.alvo, p.prazo, ctx.atual) }];
  if (outro) botoes.push({ titulo: `E até ${monthName(outro).toLowerCase()}?`, texto: `quero juntar R$ ${reais(p.alvo)}${fold(p.nome) !== "minha meta" ? ` para ${minusc(p.nome)}` : ""} até ${monthName(outro).toLowerCase()}${monthDiff(ctx.atual, outro) > 11 ? ` de ${outro.slice(0, 4)}` : ""}` });
  return {
    cartao: {
      tipo: "meta", tag, tom: "bom",
      veredito: apertados.length ? `Dá: ${money(nivel)} por mês, menos em ${mesLongo(ctx.atual, apertados[0].m.key)}.` : `Dá: ${money(igual)} por mês até ${ate}.`,
      lados: [
        { rotulo: "Guardar por mês", valor: apertados.length ? nivel : igual, sub: de, forte: true },
        { rotulo: "Livre depois", valor: livreMedio, sub: "por mês, em média" },
      ],
      ...(n >= 2 ? { meses: meses.slice(0, 12).map((m, i) => ({ rotulo: m.rotulo, livre: livres[i], apertado: livres[i] < margem(m) })), mesesRotulo: "Livre nos próximos meses, já guardando" } : {}),
      porque: porque.slice(0, 3),
      aviso: AVISO_PLANO,
    },
    botoes: comVerTudo(botoes),
    legenda: "Quer que eu crie a meta?",
  };
}

// ───────── 2. sair das dívidas ─────────

export interface PlanoSaida {
  /** da que tem os juros mais altos para a mais baixa, com o mês em que cada uma acaba */
  ordem: (Divida & { acaba: string | null })[];
  total: number;
  /** quanto pôr a mais por mês, sem apertar */
  extra: number;
  /** o mês em que a última acaba (null: do jeito de hoje não acaba) */
  fim: string | null;
  juros: number;
  /** o mesmo, só com as parcelas de hoje */
  semPlano: { fim: string | null; juros: number };
}

/** Mês a mês: juros, parcelas e o que entra a mais na primeira da ordem; a que acaba passa a parcela para a próxima. */
function simular(dividas: Divida[], extra: number, passa: boolean): { acaba: (number | null)[]; juros: number } {
  const s = dividas.map((d) => d.saldo);
  const acaba: (number | null)[] = s.map(() => null);
  let juros = 0;
  for (let k = 1; k <= 480 && acaba.some((a) => a == null); k++) {
    let solto = extra;
    dividas.forEach((d, i) => {
      if (acaba[i] == null) {
        const j = s[i] * d.juros;
        juros += j;
        s[i] += j;
      }
      const p = Math.min(d.parcela ?? 0, s[i]);
      s[i] -= p;
      if (passa) solto += (d.parcela ?? 0) - p;
    });
    dividas.forEach((_, i) => {
      const p = Math.min(solto, s[i]);
      s[i] -= p;
      solto -= p;
      if (acaba[i] == null && s[i] <= 0.004) {
        s[i] = 0;
        acaba[i] = k;
      }
    });
    if (s.some((x) => x > 1e12)) break;
  }
  return { acaba, juros: r2(juros) };
}

/** O plano para sair das dívidas: a ordem, quanto pôr a mais e o mês em que cada uma acaba. null: nenhuma anotada. */
export function planoDeSaida(ctx: ContextoCoord, /** "e se eu pagar 300 a mais?": o extra dela, no lugar do sugerido */ pedido?: number): PlanoSaida | null {
  const dividas = [...ctx.dividas].filter((d) => d.saldo > 0.004).sort((a, b) => b.juros - a.juros || b.saldo - a.saldo);
  if (!dividas.length) return null;
  // metade do que dá para separar no mês mais apertado dos próximos três; a parcela que ainda não está nas contas
  // sai daí primeiro
  const caps = [1, 2, 3].map((k) => capacidade(ctx, mesDo(ctx, k)));
  const foraDasContas = soma(dividas.map((d) => (d.nasContas === false ? (d.parcela ?? 0) : 0)));
  const extra = pedido ?? piso50((Math.min(...caps) - foraDasContas) / 2);
  const com = simular(dividas, extra, true);
  const sem = simular(dividas, 0, false);
  const mes = (k: number | null) => (k == null ? null : addMonths(ctx.atual, k));
  const ultimo = (xs: (number | null)[]) => (xs.some((x) => x == null) ? null : Math.max(...(xs as number[])));
  return {
    ordem: dividas.map((d, i) => ({ ...d, acaba: mes(com.acaba[i]) })),
    total: r2(soma(dividas.map((d) => d.saldo))),
    extra,
    fim: mes(ultimo(com.acaba)),
    juros: com.juros,
    semPlano: { fim: mes(ultimo(sem.acaba)), juros: sem.juros },
  };
}

/** Quanto do que se devia já saiu (0 a 1), contando as que acabaram. null: ainda não andou. */
export function andamentoDasDividas(dividas: Divida[], pagas: DividaPaga[] = []): { parte: number; quitadas: number } | null {
  const devia = soma(dividas.map((d) => Math.max(d.comeco ?? d.saldo, d.saldo))) + soma(pagas.map((p) => p.comeco));
  const deve = soma(dividas.map((d) => d.saldo));
  const parte = devia > 0.004 ? 1 - deve / devia : 0;
  return parte > 0.004 ? { parte, quitadas: pagas.length } : null;
}

/** O que cabe a mais por mês, sem apertar, no mês mais justo dos próximos três. */
export const cabeAMais = (ctx: ContextoCoord): number => piso50(Math.min(...[1, 2, 3].map((k) => capacidade(ctx, mesDo(ctx, k)))) - soma(ctx.dividas.map((d) => (d.nasContas === false ? (d.parcela ?? 0) : 0))));
/** O extra do plano ainda não cabe neste mês: ele começa no mês que vem. */
const soNoMesQueVem = (ctx: ContextoCoord, extra: number) => Boolean(ctx.pagando && extra > 0.004 && ctx.pagando.extra < extra - 0.004);
/** "Pagando assim, sobram uns R$ 57,00 por dia até o salário (dia 5). Só com a parcela, são R$ 173,00." */
export function linhaDoDia(ctx: ContextoCoord, extra: number): string | null {
  const q = ctx.pagando, parcelas = ctx.dividas.filter((d) => (d.parcela ?? 0) > 0.004 && d.saldo > 0.004).length;
  if (!q || q.semDia || (extra <= 0.004 && !parcelas)) return null;
  const daParcela = parcelas > 1 ? "as parcelas" : "a parcela", hoje = `sobram uns ${money(q.so)} por dia ${q.ate}`;
  const so = parcelas ? `Só com ${daParcela}, são ${money(q.so)}.` : `Sem isso, são ${money(q.so)}.`;
  if (q.livre <= 0.004) return `Este mês não dá para adiantar: ele está sem folga (livre ${money(q.livre)}).`;
  if (extra <= 0.004) return q.so > 0.004 ? `Pagando ${daParcela}, ${hoje}.` : null;
  if (q.extra <= 0.004) return `Este mês não dá para adiantar${q.so > 0.004 ? `: ${parcelas ? `só com ${daParcela}, ` : ""}${hoje}` : ""}.`;
  const cabem = q.extra < extra - 0.004 ? `Este mês cabem ${money(q.extra)} a mais` : "";
  if (q.depois) return `${cabem ? `${cabem}. Deixe para` : "Deixe o extra deste mês para"} ${q.depois}. Até lá, ${q.so > 0.004 ? `sobram uns ${money(q.so)} por dia` : "o que está na conta já tem destino"}.`;
  return `${cabem ? `${cabem}: ` : "Pagando assim, "}sobram uns ${money(q.porDia)} por dia ${q.ate}. ${so}`;
}

/** As frases do plano: onde pôr o dinheiro, o que muda, quanto sobra por dia e o que vem depois. */
export function frasesDoPlano(ctx: ContextoCoord, p: PlanoSaida): string[] {
  const d = p.ordem[0];
  const nome = `${no(d.nome)} ${minusc(d.nome)}`;
  const ele = feminino(d.nome) ? "ela" : "ele";
  const out: string[] = [];
  if (p.extra >= 50) {
    out.push(`${soNoMesQueVem(ctx, p.extra) ? `A partir de ${mesLongo(ctx.atual, addMonths(ctx.atual, 1))}, ponha` : "Ponha"} ${money(p.extra)}${d.parcela ? " a mais" : ""} por mês ${nome}${p.ordem.length > 1 ? ", que tem os juros mais altos" : ""}.`);
    const menos = p.semPlano.juros - p.juros;
    const jurosHoje = r2(d.saldo * d.juros);
    if (p.extra + (d.parcela ?? 0) <= jurosHoje) out.push(`Os juros ${feminino(d.nome) ? "dela" : "dele"} hoje são ${money(jurosHoje)} por mês, mais do que esse valor. Um dinheiro extra agora adianta muito a data.`);
    else if (p.fim && p.semPlano.fim && p.semPlano.fim > p.fim) out.push(`Assim acaba em ${mesLongo(ctx.atual, p.fim)}, e não em ${mesLongo(ctx.atual, p.semPlano.fim)}.${menos >= 1 ? ` Você deixa de pagar uns ${money(r2(menos))} de juros.` : ""}`);
    else if (p.fim && !p.semPlano.fim && p.ordem.every((x) => x.parcela)) out.push("Só com as parcelas de hoje não acaba: os juros comem o pagamento.");
    else if (p.fim) out.push(`Os juros até lá: uns ${money(p.juros)}.`);
  } else {
    out.push("Hoje não sobra para adiantar: siga as parcelas em dia.");
    out.push(`Quando entrar um dinheiro extra, ele vai primeiro para ${feminino(d.nome) ? "a" : "o"} ${minusc(d.nome)} e adianta a data.`);
  }
  const dia = linhaDoDia(ctx, p.extra);
  if (dia) out.push(dia);
  if (p.ordem.length > 1) out.push(`Quando ${ele} acabar, o que você pagava ${feminino(d.nome) ? "nela" : "nele"} vai para a próxima da lista.`);
  return out.slice(0, dia ? 4 : 3);
}

/** "como saio das dívidas?": a ordem, dos juros mais altos para os mais baixos, e quando cada uma acaba. */
export function ordemDasDividas(ctx: ContextoCoord, nota?: string): RespostaCoord {
  const tag = "Sair das dívidas";
  const rend = rendimentoMes(ctx.cdiAno);
  const dividas = [...ctx.dividas].filter((d) => d.saldo > 0.004).sort((a, b) => b.juros - a.juros || b.saldo - a.saldo);
  const parc = ctx.parceladas.filter((p) => p.restantes > 0);
  const linhaParceladas = parc.length
    ? [{ nome: parc.length === 1 ? parc[0].nome : "Compras parceladas", valor: r2(soma(parc.map((p) => p.parcela * p.restantes))), sub: parc.length === 1 ? `${parc[0].restantes} ${parc[0].restantes === 1 ? "parcela" : "parcelas"} sem juros: deixe correr` : `${parc.length} sem juros: deixe correr` }]
    : [];
  const anotar: BotaoConversa = { titulo: dividas.length ? "Mudar as dívidas" : "Anotar uma dívida", texto: "como anoto uma dívida?" };
  if (!dividas.length) {
    return {
      cartao: {
        tipo: "dividas", tag, tom: ctx.jurosRecentes ? "atencao" : "bom",
        veredito: parc.length ? "Sem dívida com juros anotada." : "Não vejo dívida anotada.",
        ...(linhaParceladas.length ? { lista: linhaParceladas } : {}),
        porque: [
          ...(ctx.jurosRecentes ? ["Você pagou juros do cartão nos últimos meses. Pague a fatura inteira: o rotativo é a dívida mais cara que existe."] : []),
          "Se tiver empréstimo, cheque especial ou fatura parcelada, me conte uma vez. Por exemplo: “empréstimo 4.000 a 3% ao mês”.",
        ],
        aviso: "A ordem é dos juros mais altos para os mais baixos. A decisão é sua.",
      },
      botoes: comVerTudo([anotar]),
      legenda: nota ?? "Me conte cada dívida uma vez.",
    };
  }
  const primeira = dividas[0];
  const plano = planoDeSaida(ctx)!;
  const acabaEm = new Map(plano.ordem.map((d) => [d.id, d.acaba]));
  // até 4 linhas: se tiver dívida demais, as de juros mais baixos viram uma linha só (nenhuma some)
  const cabem = 4 - linhaParceladas.length;
  const mostra = dividas.length > cabem ? dividas.slice(0, cabem - 1) : dividas;
  const outras = dividas.slice(mostra.length);
  const lista = [
    ...mostra.map((d, i) => ({
      nome: d.nome,
      valor: d.saldo,
      sub: plano.fim && acabaEm.get(d.id) ? `${pctMes(d.juros)} ao mês · acaba em ${mesLongo(ctx.atual, acabaEm.get(d.id)!)}` : `${pctMes(d.juros)} ao mês${i === 0 && dividas.length > 1 && d.juros > rend ? ": a mais cara" : d.juros <= rend ? ": juros baixos" : ""}`,
      destaque: i === 0 && d.juros > rend,
    })),
    ...(outras.length ? [{ nome: "Outras dívidas", valor: r2(soma(outras.map((d) => d.saldo))), sub: `${outras.length} com juros menores` }] : []),
    ...linhaParceladas,
  ];
  const porque: string[] = [];
  let veredito: string;
  if (primeira.juros <= rend) {
    veredito = "Seus juros estão baixos.";
    porque.push("Os juros ficam abaixo do que o dinheiro guardado rende: siga as parcelas em dia e mantenha a reserva.");
    const dia = linhaDoDia(ctx, 0);
    if (dia) porque.push(dia);
  } else if (plano.fim) {
    // o plano fecha: a data em que a última acaba é a resposta
    veredito = `Sem dívidas em ${mesLongo(ctx.atual, plano.fim)}.`;
    porque.push(...frasesDoPlano(ctx, plano));
  } else {
    veredito = `Comece ${pelo(primeira.nome)} ${minusc(primeira.nome)}.`;
    const extra = plano.extra;
    const nome = minusc(primeira.nome);
    const ele = feminino(primeira.nome) ? "ela" : "ele";
    if (primeira.parcela && primeira.parcela > 0) {
      const base = quitar(primeira.saldo, primeira.juros, primeira.parcela);
      const com = extra >= 50 ? quitar(primeira.saldo, primeira.juros, primeira.parcela + extra) : null;
      if (com && base) {
        porque.push(`Com ${money(extra)} a mais por mês ${no(primeira.nome)} ${nome}, ${ele} acaba em ${mesLongo(ctx.atual, addMonths(ctx.atual, com.meses))}, e não em ${mesLongo(ctx.atual, addMonths(ctx.atual, base.meses))}.`);
        if (base.juros - com.juros >= 1) porque.push(`Você deixa de pagar uns ${money(r2(base.juros - com.juros))} de juros.`);
      } else if (com) {
        porque.push(`Só com a parcela de hoje, os juros comem quase tudo. Com ${money(extra)} a mais por mês, acaba em ${mesLongo(ctx.atual, addMonths(ctx.atual, com.meses))}.`);
      } else if (base) {
        porque.push(`Na parcela de hoje, acaba em ${mesLongo(ctx.atual, addMonths(ctx.atual, base.meses))}. Quando entrar um dinheiro extra, ele vai primeiro para ${ele}.`);
      } else {
        porque.push(`A parcela de hoje não cobre os juros (${money(r2(primeira.saldo * primeira.juros))} por mês): a dívida só cresce. Vale conversar com o banco para trocar por uma mais barata.`);
      }
    } else if (extra >= 50) {
      const com = quitar(primeira.saldo, primeira.juros, extra);
      porque.push(
        com
          ? `Pondo ${money(extra)} por mês ${no(primeira.nome)} ${nome}, acaba em ${mesLongo(ctx.atual, addMonths(ctx.atual, com.meses))}. Os juros até lá: uns ${money(com.juros)}.`
          : `Os juros d${ele} passam de ${money(r2(primeira.saldo * primeira.juros))} por mês: pague mais que isso, senão a dívida cresce.`,
      );
    } else {
      porque.push(`Hoje não sobra para pagar mais, e só de juros ${ele} cresce ${money(r2(primeira.saldo * primeira.juros))} por mês. Vale negociar uma parcela que caiba no seu mês.`);
    }
    const dia = linhaDoDia(ctx, extra);
    if (dia) porque.push(dia);
    if (dividas.length > 1) porque.push(`Quando ${ele} acabar, o que você pagava ${feminino(primeira.nome) ? "nela" : "nele"} vai para a próxima da lista.`);
  }
  return {
    cartao: { tipo: "dividas", tag, tom: primeira.juros <= rend ? "bom" : plano.fim ? "acento" : "atencao", veredito, lista, porque: porque.slice(0, ctx.pagando && !ctx.pagando.semDia ? 4 : 3), aviso: "A ordem é dos juros mais altos para os mais baixos. Conta com os seus números; a decisão é sua." },
    botoes: comVerTudo([anotar, ...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]),
    legenda: nota ?? "Mudou alguma dívida? Me conte.",
  };
}

// ───────── 3. dinheiro extra ─────────

interface Destino {
  tipo: "divida" | "mes" | "reserva" | "meta" | "livre";
  rotulo: string;
  valor: number;
  sub: string;
  nome?: string;
}

/** "vou receber 2.400 de décimo terceiro: quito a fatura ou guardo?": onde o extra rende mais, com o mês da pessoa. */
export function ondeUsarExtra(p: { valor: number; origem: string }, ctx: ContextoCoord): RespostaCoord {
  const tag = `Dinheiro extra${p.origem && p.origem !== "dinheiro extra" ? ` · ${nomeCurto(p.origem)}` : ""}`;
  const rend = rendimentoMes(ctx.cdiAno);
  const destinos: Destino[] = [];
  let resto = r2(p.valor);
  const porque: string[] = [];
  // 1. a dívida mais cara (juros bem acima do que o dinheiro guardado rende)
  const cara = [...ctx.dividas].filter((d) => d.saldo > 0.004 && d.juros > 2 * rend).sort((a, b) => b.juros - a.juros)[0];
  if (cara && resto > 0.004) {
    const v = r2(Math.min(resto, cara.saldo));
    const tudo = v >= cara.saldo - 0.004;
    destinos.push({ tipo: "divida", rotulo: tudo ? `Quitar ${art(cara.nome)} ${minusc(cara.nome)}` : `${comMaiuscula(no(cara.nome))} ${minusc(cara.nome)}`, valor: v, sub: `${pctMes(cara.juros)} de juros ao mês`, nome: cara.nome });
    porque.push(`${comMaiuscula(art(cara.nome))} ${minusc(cara.nome)} custa ${pctMes(cara.juros)} ao mês. Guardado, o dinheiro rende perto de ${pctMes(rend)}.`);
    porque.push(`${tudo ? "Quitando" : `Pondo ${feminino(cara.nome) ? "nela" : "nele"}`}, são ${money(r2(v * cara.juros))} de juros a menos por mês${tudo && cara.parcela ? `, e ${money(cara.parcela)} livres a mais` : ""}.`);
    resto = r2(resto - v);
  }
  // 2. um dos próximos três meses no vermelho (mesmo sem guardar nada)
  for (let k = 1; k <= 3 && resto > 0.004; k++) {
    const m = mesDo(ctx, k);
    const falta = r2(-(m.sobra + m.guardar));
    if (falta > 0.004) {
      const v = r2(Math.min(resto, falta));
      const mes = mesLongo(ctx.atual, m.key);
      destinos.push({ tipo: "mes", rotulo: `Separar para ${mes}`, valor: v, sub: m.motivo ? `por causa ${feminino(m.motivo) ? "da" : "do"} ${m.motivo}` : "o mês fica no vermelho" });
      porque.push(`${comMaiuscula(mes)}${m.motivo ? ` tem ${m.motivo} e` : ""} ficaria ${money(falta)} no vermelho.`);
      resto = r2(resto - v);
      break;
    }
  }
  // 3. a reserva, até a meta da pessoa
  const metaReserva = r2(ctx.mesesReserva * ctx.custoMes);
  if (resto > 0.004 && ctx.custoMes > 0 && ctx.guardado < metaReserva - 0.004) {
    const v = r2(Math.min(resto, metaReserva - ctx.guardado));
    destinos.push({ tipo: "reserva", rotulo: "Guardar", valor: v, sub: `reserva vai a ${emMeses((ctx.guardado + v) / ctx.custoMes)}` });
    if (porque.length < 2) porque.push(ctx.guardado / ctx.custoMes < 0.05 ? "Reserva é o dinheiro do imprevisto, e hoje você ainda não tem uma." : `Reserva é o dinheiro do imprevisto: a sua cobre ${emMeses(ctx.guardado / ctx.custoMes)} de contas hoje.`);
    resto = r2(resto - v);
  }
  // 4. a meta de prazo mais perto
  const meta = [...ctx.metas].filter((m) => m.alvo - m.atual > 0.004).sort((a, b) => a.prazo.localeCompare(b.prazo))[0];
  if (resto > 0.004 && meta) {
    const v = r2(Math.min(resto, meta.alvo - meta.atual));
    destinos.push({ tipo: "meta", rotulo: `Meta ${meta.nome}`, valor: v, sub: `fica em ${Math.round(((meta.atual + v) / meta.alvo) * 100)}% dela`, nome: meta.nome });
    if (porque.length < 2) porque.push(`Com ele, a meta ${meta.nome} fica mais perto do prazo (${mesLongo(ctx.atual, meta.prazo)}).`);
    resto = r2(resto - v);
  }
  if (resto > 0.004) {
    destinos.push({ tipo: "livre", rotulo: destinos.length ? "Sobra para usar" : "Livre para usar", valor: resto, sub: destinos.length ? "sem apertar nada" : "reserva já completa" });
    if (!porque.length) porque.push("Sua reserva já está completa e não vejo dívida cara. Dá para adiantar uma meta ou usar com calma.");
  }
  const d1 = destinos[0];
  const veredito =
    d1.tipo === "divida" ? (d1.rotulo.startsWith("Quitar") ? `Quite ${art(d1.nome!)} ${minusc(d1.nome!)} primeiro.` : `Ponha tudo ${no(d1.nome!)} ${minusc(d1.nome!)}.`)
    : d1.tipo === "mes" ? `Separe ${money(d1.valor)} para ${d1.rotulo.replace("Separar para ", "")}.`
    : d1.tipo === "reserva" ? "Guarde na reserva."
    : d1.tipo === "meta" ? `Ponha na meta ${d1.nome}.`
    : "Sua reserva já está completa.";
  const outros = destinos.length > 2 ? [destinos[0], { ...destinos[1], rotulo: "O resto", valor: r2(soma(destinos.slice(1).map((d) => d.valor))), sub: destinos.slice(1).map((d) => d.tipo === "reserva" ? "reserva" : d.tipo === "meta" ? `meta ${d.nome}` : d.tipo === "mes" ? "mês apertado" : "livre").join(" e ") }] : destinos;
  const botoes: BotaoConversa[] =
    d1.tipo === "divida" ? [{ titulo: "Sair das dívidas", texto: "como saio das dívidas?" }, ...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]
    : d1.tipo === "reserva" ? [{ titulo: "Guardei o extra", texto: `guardei ${reais(d1.valor)}` }, ...(botaoDe("meta") ? [botaoDe("meta")!] : [])]
    : d1.tipo === "meta" ? [{ titulo: "Guardei na meta", texto: `guardei ${reais(d1.valor)} para ${minusc(d1.nome!)}` }, ...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]
    : d1.tipo === "mes" ? [{ titulo: "Contas que faltam", texto: "quais contas faltam pagar?" }, ...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]
    : [...(botaoDe("meta") ? [botaoDe("meta")!] : [])];
  return {
    cartao: {
      tipo: "extra", tag, tom: d1.tipo === "divida" || d1.tipo === "mes" ? "acento" : "bom", veredito,
      lados: outros.map((d, i) => ({ rotulo: d.rotulo, valor: d.valor, sub: d.sub, ...(i === 0 ? { forte: true } : {}) })),
      porque: porque.slice(0, 3),
      aviso: AVISO_PLANO,
    },
    botoes: comVerTudo(botoes),
    legenda: LEGENDA,
  };
}

// ───────── 4. reserva ─────────

/** "quanto tenho de reserva?": quantos meses de contas o guardado cobre e quando chega na meta. */
export function situacaoReserva(ctx: ContextoCoord): RespostaCoord {
  const tag = "Reserva";
  const aviso = "Reserva é dinheiro fácil de tirar, para imprevisto. A decisão é sua.";
  if (ctx.custoMes <= 0.004) {
    return {
      cartao: { tipo: "reserva", tag, tom: "bom", veredito: "Ainda não sei o custo do seu mês.", lados: [{ rotulo: "Guardado", valor: ctx.guardado, sub: ctx.guardadoDeOnde ?? "somando os meses" }], porque: ["Anote as contas fixas e os gastos deste mês: com eles eu calculo quantos meses a reserva cobre."], aviso },
      botoes: comVerTudo([...(botaoDe("repete") ? [botaoDe("repete")!] : [])]),
      legenda: "Quando anotar as contas, pergunte de novo.",
    };
  }
  const cobre = ctx.guardado / ctx.custoMes;
  const meta = Math.max(1, ctx.mesesReserva);
  const alvo = r2(meta * ctx.custoMes);
  const completa = ctx.guardado >= alvo - 0.004;
  // o ritmo de guardar: o que o plano separa por mês, menos o que as metas levam
  const ritmo = r2(soma([1, 2, 3].map((k) => { const m = mesDo(ctx, k); return Math.max(0, m.guardar - outrasMetas(ctx, m.key)); })) / 3);
  const porque: string[] = [];
  let quando: string | null = null;
  if (completa) porque.push(`Passou dos ${meta} meses que você quer ter. O que guardar a mais pode ir para uma meta.`);
  else if (ritmo >= 1) {
    const n = Math.ceil((alvo - ctx.guardado) / ritmo - 1e-9);
    quando = n <= 120 ? addMonths(ctx.atual, n) : null;
    porque.push(quando ? `Guardando ${money(Math.ceil(ritmo))} por mês, chega a ${meta} meses (${money(alvo)}) em ${monthName(quando).toLowerCase()} de ${quando.slice(0, 4)}.` : `No ritmo de hoje, os ${meta} meses demoram mais de dez anos. Qualquer valor por mês já ajuda.`);
  } else porque.push(`Hoje o plano não separa nada para guardar. Com ${money(piso50(ctx.custoMes / 10) || 50)} por mês, ela já começa a crescer.`);
  if (!completa && cobre < 1) porque.push("O primeiro passo é ter um mês de contas guardado.");
  const botoes: BotaoConversa[] = [];
  if (!completa && ritmo >= 50) botoes.push({ titulo: `Guardei ${money(Math.ceil(ritmo)).replace(/,00$/, "")}`.slice(0, 20), texto: `guardei ${Math.ceil(ritmo)}` });
  if (botaoDe("meta")) botoes.push(botaoDe("meta")!);
  return {
    cartao: {
      tipo: "reserva", tag, tom: completa || cobre >= 1 ? "bom" : "atencao",
      veredito: completa ? `Sua reserva está completa: ${emMeses(cobre)}.` : cobre < 0.05 ? "Você ainda não tem reserva." : `Sua reserva cobre ${emMeses(cobre)}.`,
      lados: [
        { rotulo: "Guardado", valor: ctx.guardado, sub: ctx.guardadoDeOnde ?? "somando os meses" },
        { rotulo: "Custo de um mês", valor: ctx.custoMes, sub: "média das contas" },
      ],
      barra: { de: Math.min(cobre, meta), ate: meta, rotulo: `De 0 a ${meta} ${meta === 1 ? "mês" : "meses"}, a sua meta de reserva` },
      porque: porque.slice(0, 2),
      aviso,
    },
    botoes: comVerTudo(botoes),
    legenda: completa ? LEGENDA : "Quando guardar, me conte.",
  };
}

/** O card em texto: vai na conversa do app (o app desenha o card) e no WhatsApp se a imagem falhar. */
export function textoDoCoordenador(k: Omit<CartaoCoordenador, "texto">): string {
  const lados = (k.lados ?? []).map((l) => `${l.rotulo}: *${money(l.valor)}* (${l.sub})`);
  const lista = (k.lista ?? []).map((l, i) => `${i + 1}. ${l.nome}: ${money(l.valor)} · ${l.sub}`);
  const agenda = k.agenda ? [`${k.agenda.titulo}:`, ...k.agenda.linhas.map((l) => `• ${l.quando}: ${l.nome}, ${l.valor == null ? "valor a confirmar" : `${l.entra ? "+" : "−"}${money(Math.abs(l.valor))}`}`)] : [];
  return [`*${k.veredito}*`, ...lados, ...agenda, ...lista, ...k.porque, `_${k.aviso}_`].filter(Boolean).join("\n");
}
