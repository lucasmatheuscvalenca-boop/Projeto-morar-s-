// "posso comprar um PS5 de 3.500?": em vez de só dizer se cabe, aponta o melhor jeito para aquela pessoa, com o que
// ela tem a receber e a pagar, em que datas, e com o que ela costuma gastar no dia a dia:
// - à vista hoje, se sobra para as contas e para o dia a dia;
// - esperar até o dia em que o dinheiro cai, se falta pouco (e o que fazer se não der para esperar);
// - com o guardado, se a reserva continua boa; parcelado, se a parcela cabe com folga em todos os meses;
// - em que mês dá à vista, guardando; ou que ainda não cabe, e até quanto caberia.
// Também responde "consigo assumir 600 por mês?" (parcela de carro, curso, plano).
// Nunca indica loja, banco nem produto: mostra a conta, e a decisão é da pessoa. Função pura, testada em
// tests/posso-comprar.test.ts.
import type { BotaoConversa, CartaoCoordenador } from "./cartaoConversa";
import { VEZES_SEM_PERGUNTAR, melhorParcelamento, porQueEssasVezes, testarParcelas, vezesCertas, type Contexto, type OpcaoParcelas } from "./consultor";
import {
  AVISO_PLANO, LEGENDA, art, capacidade, comMaiuscula, distribuir, emMeses, feminino, margem, mesDo, mesLongo, minusc,
  nomeCurto, pctMes, pedidoCriarMeta, reais, type AgendaCoord, type ContextoCoord, type Divida, type MesCoord, type RespostaCoord,
} from "./coordenador";
import type { Movimento } from "./agendaDinheiro";
import { addDays, addMonths, daysBetween, daysInMonth, monthDiff, monthKeyOf, monthLast, monthName, monthShort, weekday } from "./dates";
import { botaoDe, comVerTudo } from "./descobrir";
import { money, r2 } from "./money";
import { fold } from "./text";

export interface PedidoCompra {
  preco: number;
  descricao: string;
  /** a frase dela: "meu chuveiro queimou, o novo é 130" diz que não dá para adiar */
  frase?: string;
  /** a pessoa disse em quantas vezes */
  vezes: number | null;
  /** "e parcelado?": quer em vezes, sem dizer quantas. O app escolhe */
  parcelado?: boolean;
  /** "e à vista?": quer saber quando dá para pagar de uma vez */
  soVista?: boolean;
  /** é gasto do dia a dia (mercado, delivery, restaurante): não se planeja nem se parcela */
  consumo: boolean;
  /** o preço é por mês: parcela, curso, plano */
  mensal?: boolean;
  /** o que ela disse que já tem para isso ("tenho 1.000 guardado") */
  jaTem?: number;
  /** o preço à vista da coisa, quando `preco` é a parcela */
  custa?: number;
  /** a loja deu os dois preços: `preco` é o à vista, e isto é o parcelado, que sai mais caro */
  oferta?: { n: number; parcela: number };
  /** "em até 12x": o máximo da loja. Quem escolhe o número é o app */
  ate?: number;
  /** o preço sem o desconto do Pix, quando `preco` é o com desconto: é ele que se divide, em qualquer número */
  cheio?: number;
  /** chegou o dia que o app deu para esta compra ("espere até 5 de janeiro"): quanto do preço contava com o que sobrasse dos meses antes, e o que ela já guardou neste mês */
  combinada?: { antes: number; guardou: number };
  /** o teto da categoria, se a pessoa tem um */
  teto?: { categoria: string; limite: number; ja: number } | null;
}

const AVISO_MES = "Conta feita com o seu mês de hoje. A decisão é sua.";
/** Os juros do mês a partir dos quais a dívida vem antes da compra (cartão, cheque especial). */
const JUROS_CAROS = 0.05;

/** O que não dá para adiar: saúde, e o que a casa precisa para funcionar. O conselho mostra de onde tirar, não "compre depois". */
const SAUDE = /\b(?:remedios?|medicamentos?|farmacia|medic[oa]s?|consulta|exames?|dentista|dente|oculos|lente|vacina|cirurgia|fisioterapia|psicolog\w+|terapia|hospital|insulina|fralda|fraldas|leite)\b/;
const DA_CASA = /\b(?:geladeira|fogao|botijao|gas|chuveiro|colchao|cama|maquina de lavar|conserto|consertar|encanador|eletricista|material escolar|uniforme|pneus?|freio|bateria)\b/;
/** Quebrou, dói, está ruim: na história, é o que diz que a coisa é mesmo uma necessidade. */
const PRECISA_JA = /\b(?:quebr\w+|queim\w+|pif\w+|estrag\w+|parou|vaz\w+|fur\w+|entup\w+|ruim|doi|doendo|dor|arrancar|extrair|tratamento|canal|inflam\w+|urgente|emergencia|receitou|conserto|consertar|arrumar)\b/;
export function necessidade(descricao: string, frase = ""): "saude" | "casa" | null {
  const d = fold(descricao), f = fold(frase);
  if (SAUDE.test(d)) return "saude";
  if (DA_CASA.test(d)) return "casa";
  if (!f || !PRECISA_JA.test(f)) return null;
  return SAUDE.test(f) ? "saude" : DA_CASA.test(f) ? "casa" : null;
}
/** "Quebrou", "foi roubado", "preciso agora", "não dá para esperar": seja o que for, é para comprar já. */
const PRESSA = /\b(?:(?:quebr|queim|pif|estrag|enguic)(?:ou|aram|ad[oa]s?)|parou de (?:funcionar|ligar)|morreu|deu pau|(?:roub|furt)(?:aram|ad[oa]s?)|urgen(?:te|cia)|emergencia|(?:preciso|precisando)(?! (?:saber|decidir|responder|resolver|ver)\b)(?: [a-z]+){0,4} (?:agora|ja|hoje)|nao (?:da|posso|consigo|tem como|pode)(?: (?:pra|para|mais|eu|ficar))* (?:esperar|esperando)|nao (?:da|posso|consigo|tem como)(?: (?:pra|para))? ficar sem)\b/g;
const QUEBROU = /\b(?:quebr|queim|pif|estrag|enguic)(?:ou|aram|ad[oa]s?)\b|\bparou de (?:funcionar|ligar)\b/;
/** O que quebrou, foi roubado ou parou: "a geladeira", em "a geladeira quebrou". O resto da pressa ("é urgente", "preciso agora") é da compra. */
const ACONTECEU = /^(?:quebr|queim|pif|estrag|enguic|parou|morreu|deu pau|roub|furt)/;
/** "Quebrou ano passado", "já foi consertada": não é mais pressa. */
const JA_PASSOU = /\b(?:(?:ano|mes) passado|(?:anos?|mes(?:es)?|tempos?) atras|(?:faz|ha) (?:\w+ )?(?:anos?|mes(?:es)?|tempos?)|em 20\d\d|(?:foi|esta|ta|ja) (?:consert|arrum|resolv)\w+|(?:consertei|arrumei|consertaram|arrumaram|voltou a funcionar|ja (?:troquei|comprei)))\b/;
const BICHO_OU_GENTE = /\b(?:cachorr\w*|dog|gat[oa]s?|pets?|peixes?|passar\w*|papagaio|hamster|coelh[oa]|caval[oa]|pai|mae|avos?|av[oa]|ti[oa]|prim[oa]|irma[o]?|amig[oa]|vizinh[oa]|sogr[oa]|marido|mulher|espos[oa]|filh[oa]s?)\b/;
const IGUAIS = [/^(?:celular|telefone|smartphone|iphone|aparelho)$/, /^(?:tv|televisao|televisor|smart)$/, /^(?:notebook|computador|laptop|pc|macbook)$/];
const nomes = (x: string) => fold(x).split(/[^a-z0-9]+/).filter((p) => p.length > 1 && !/^(?:um|uma|uns|umas|os|as|meu|minha|meus|minhas|de|da|do|das|dos|na|no|em|que|ja|foi|esta|ta|hoje|ontem|agora|aqui|tudo|muito|novo|nova|outro|outra|me|eu|ele|ela|e|so|mas|porque|entao|tambem|ai|oi|la|casa)$/.test(p)).map((p) => p.replace(/s$/, ""));
/** O que quebrou é o que ela quer comprar? "Meu carro quebrou, posso comprar um tênis?" não é. "Uma de 3.500", "outra": é a mesma coisa. */
function eAMesmaCoisa(f: string, onde: number, compra: string): boolean {
  const pedacos = f.split(/[,.;!?]\s*|\s(?=(?:e |mas |ai )?(?:posso|da (?:pra|para)|quero|queria|preciso|vale a pena|cabe|compro)\b)/);
  let i = 0, pedaco = f;
  for (const p of pedacos) { const c = f.indexOf(p, i); i = c + p.length; if (onde >= c && onde <= i) { pedaco = p; break; } }
  if (/\bmorreu\b/.test(pedaco) && BICHO_OU_GENTE.test(pedaco)) return false;
  const dela = nomes(compra), quebrou = nomes(pedaco).filter((p) => !/^(?:quebr|queim|pif|estrag|enguic|parou|morreu|deu|pau|roubar|roubad|furt|funcionar|ligar)/.test(p));
  if (!dela.length || !quebrou.length || dela.some((x) => quebrou.includes(x) || IGUAIS.some((re) => re.test(x) && quebrou.some((q) => re.test(q))))) return true;
  // o nome da compra não está na frase: ela disse "uma de 3.500", "outra", "um novo"
  return !dela.some((x) => nomes(f).includes(x));
}
export function naoPodeEsperar(frase = "", compra = ""): boolean {
  const f = fold(frase).replace(/\s+/g, " ");
  // "quebrou, mas dá para esperar", "sem pressa"
  if (/(?<!\bnao )\b(?:da|posso|consigo|pode) (?:pra |para )?esperar\b|\bsem pressa\b/.test(f)) return false;
  // "não quebrou", "não é urgente", "não tenho urgência"
  return [...f.matchAll(PRESSA)].some((m) => !(ACONTECEU.test(m[0]) && (JA_PASSOU.test(f) || !eAMesmaCoisa(f, m.index, compra))) && !/\b(?:nao|nem|sem|nunca)(?: (?:e|eh|esta|ta|foi|era|tem|tenho|ha|muit[oa]|tao|nada|nenhuma|mais|ainda|me))*,? $/.test(f.slice(0, m.index)));
}
/** "2 cadeiras" não tem artigo: no meio da frase vira "a compra". */
const temNome = (descricao: string) => Boolean(descricao) && !/^\d/.test(descricao);

/** "5 de janeiro"; "hoje". */
export function diaLongo(iso: string, hoje?: string): string {
  if (iso === hoje) return "hoje";
  const d = Number(iso.slice(8, 10));
  return `${d === 1 ? "1º" : d} de ${monthName(iso.slice(0, 7)).toLowerCase()}`;
}
const diaCurto = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/** O dia a dia que ainda sai no mês: o de costume, ou só o dos dias que faltam no mês de hoje. */
const diaADiaDo = (ctx: ContextoCoord, m: MesCoord) => m.diaADia ?? ctx.agenda?.diaADia ?? 0;

/** `comGuardar`: a parcela pode sair do que ela guardaria. No mês de hoje pode sempre: ali só o ganho certo está na conta. */
function paraOConsultor(ctx: ContextoCoord, comGuardar = false): Contexto {
  // o dia a dia que passa da folga de costume também precisa caber
  const folga = (m: MesCoord) => r2(m.sobra + (comGuardar || m.diaADia != null ? m.guardar : 0) - Math.max(0, diaADiaDo(ctx, m) - margem(m)));
  return {
    cdiAno: ctx.cdiAno,
    dataTaxa: null,
    meses: ctx.meses.map((m) => ({ key: m.key, rotulo: m.rotulo, folga: folga(m), renda: m.renda, parcelas: m.parcelas, ...(m.motivo ? { motivo: m.motivo } : {}) })),
    disponivel: r2(Math.max(0, ctx.guardado + ctx.livreHoje)),
    reservaMinima: ctx.custoMes,
    comprasParceladas: ctx.parceladas.length,
    rendaIrregular: ctx.rendaIrregular,
    jurosRecentes: ctx.jurosRecentes,
    viaja: false,
    consumo: false,
  };
}

/** Quanto precisa sobrar no mês depois da compra: o dia a dia de costume, ou uma folga. */
const reservaDoMes = (ctx: ContextoCoord, m: MesCoord) => Math.max(margem(m), diaADiaDo(ctx, m));
/** A folga que toda resposta tem de deixar, depois das contas e do dia a dia: 5% do que entra, e pelo menos R$ 100. */
const folgaMinima = (m: { renda: number }) => Math.max(100, 0.05 * m.renda);
/** O mês de hoje, para a compra que ainda cai na fatura dele. */
function mesDeHoje(ctx: ContextoCoord): MesCoord {
  const { renda, parcelas, certo } = mesDo(ctx, 1);
  return {
    key: ctx.atual, rotulo: monthShort(ctx.atual).slice(0, 3).toLowerCase(), renda: certo?.renda ?? renda, guardar: ctx.guardarHoje ?? 0, sobra: ctx.livreHoje, parcelas,
    diaADia: r2(((ctx.agenda?.diaADia ?? 0) / 30) * Math.min(30, ctx.diasAteFim)),
  };
}

type DiaDeComprar = { data: string; livre: number; entrada: Movimento | null };

/** Quanto dá para gastar de uma vez num dia sem faltar para nenhuma conta nos 35 dias seguintes, já tirando o dia a dia. */
function livreNoDia(ctx: ContextoCoord, a: AgendaCoord): (dia: string) => number {
  const porDia = (a.diaADia ?? margem({ renda: ctx.rendaAtual })) / 30;
  const saldoEm = new Map<string, number>();
  let saldo = a.base;
  const dias: string[] = [];
  for (let t = a.hoje; t <= a.ate; t = addDays(t, 1)) {
    for (const m of a.movimentos) if (m.data === t) saldo += m.valor;
    if (t > a.hoje) saldo -= porDia;
    saldoEm.set(t, saldo);
    dias.push(t);
  }
  return (d) => {
    const fim = addDays(d, 35);
    return r2(Math.min(...dias.filter((t) => t >= d && t <= fim).map((t) => saldoEm.get(t)!)));
  };
}

/**
 * Pagando hoje com o guardado, falta para alguma conta antes de o dinheiro cair? Na mão há o guardado e o que está na conta (o que já tem
 * dono fica de fora). O que ainda não caiu só entra no dia em que cai: o salário do dia 20 não paga o aluguel do dia 15. Null: não falta.
 */
function faltaAntesDeCair(ctx: ContextoCoord, preco: number): { porque: string | null } | null {
  const a = ctx.agenda, falta = (v: number) => v < -0.004;
  // sem as datas do que ela ganha: o que está na conta já vem sem as contas de antes do próximo dinheiro (e, sem aperto, sobra). Com o
  // livre no zero nem isso se sabe, e o guardado tem de pagar sozinho um mês de contas (o que vem, se ela começou há pouco e a média é baixa)
  const vemDepois = ctx.meses[0], umMes = Math.max(ctx.custoMes, vemDepois ? vemDepois.renda - vemDepois.guardar - vemDepois.sobra : 0);
  if (!a) return (ctx.caixa || ctx.livreHoje <= 0.004) && falta(ctx.guardado - preco + (ctx.caixa ? ctx.caixa.disponivel : -umMes)) ? { porque: null } : null;
  const entradas = a.movimentos.filter((m) => m.valor > 0), certas = entradas.some((m) => !m.varia) ? entradas.filter((m) => !m.varia) : entradas;
  // o de hoje (ou o atrasado) ainda não está na mão. O dinheiro que se espera é o maior que vem: a mesada do dia 14 não é o salário do dia 20
  const naoCaiu = certas.find((m) => m.data === a.hoje), vem = certas.filter((m) => m.data > a.hoje && m.data <= addDays(a.hoje, 35)), maior = vem.length ? vem.reduce((x, m) => (m.valor > x.valor ? m : x)) : undefined;
  // (em 1/1, o que sobrou de dezembro ainda está na conta: o mês novo não sabe, e o que há "até o dinheiro cair" sabe. Com o salário atrasado ele para no zero, e não mede)
  const antes = a.movimentos.filter((m) => m.valor < 0 && vem.length && m.data < vem[0].data).reduce((x, m) => x + m.valor, 0), pelaCaixa = ctx.caixa && vem.length && !naoCaiu?.atrasada ? ctx.caixa.disponivel - antes : -Infinity;
  // a conta que ficou do mês passado sai uma vez só: o que o saldo do banco (ou o "até o dinheiro cair") já tirou não sai de novo
  const deAntes = ctx.deAntes ?? 0, peloMes = a.base + (a.semGuardar ?? 0) - Math.max(0, deAntes - (a.tirou ?? 0)), naCaixa = pelaCaixa - Math.max(0, deAntes - (ctx.naCaixa ?? 0));
  let mao = r2(ctx.guardado + Math.max(peloMes, naCaixa) - preco);
  const nemACompra = falta(mao);
  const conta = a.movimentos.filter((m) => m.data < (maior?.data ?? addDays(a.hoje, 36)) && (m.valor < 0 || vem.includes(m))).find((m) => { mao = r2(mao + m.valor); return m.valor < 0 && falta(mao); });
  if (!conta && !nemACompra) return null;
  const nome = (m: Movimento) => `${art(m.nome)} ${minusc(nomeCurto(m.nome, 26))}`, quando = (dt: string, perto = ctx.atual) => (dt.startsWith(perto) ? String(Number(dt.slice(8, 10))) : diaLongo(dt));
  const vence = !conta ? "" : conta.atrasada ? `${nome(conta)} venceu no dia ${quando(conta.atrasada)}` : `${conta.data === a.hoje ? "hoje" : `no dia ${quando(conta.data)}`} vence ${nome(conta)}`;
  const cai = naoCaiu ?? (conta ? vem.find((m) => m.data > conta.data) : maior), falaDoQueCai = !cai ? "" : `${nome(cai)} ${naoCaiu ? "ainda não caiu" : `só cai dia ${quando(cai.data, conta?.data.slice(0, 7))}`}`;
  return { porque: vence || falaDoQueCai ? `Com o guardado, hoje não dá: ${[vence, falaDoQueCai].filter(Boolean).join(" e ")}.` : null };
}

/** Quanto do preço (com a folga) conta com o que sobrar antes do mês da compra: no dia, o app só vai saber do dinheiro do mês dele. */
function contaComAntes(ctx: ContextoCoord, precisa: number, dia: string): number {
  const a = ctx.agenda!, mes = monthKeyOf(dia);
  if (mes === ctx.atual) return 0;
  // a lista não chega 35 dias depois dele: vale o mesmo dia do mês anterior
  if (addDays(dia, 35) > (a.longe ?? a.ate)) return contaComAntes(ctx, precisa, `${addMonths(mes, -1)}-${dia.slice(8, 10) > "28" ? "28" : dia.slice(8, 10)}`);
  const soDoMes = livreNoDia(ctx, { ...a, hoje: `${mes}-01`, base: 0, movimentos: a.movimentos.filter((m) => m.data >= mes), ate: a.longe ?? a.ate })(dia);
  return r2(Math.max(0, precisa - soDoMes));
}

/** Os dias em que entra dinheiro (e hoje), com quanto dá para gastar de uma vez em cada um. */
export function livreEm(ctx: ContextoCoord): DiaDeComprar[] {
  const a = ctx.agenda;
  if (!a) return [];
  const livre = livreNoDia(ctx, a);
  // a comissão que costuma cair hoje ainda não foi anotada, e o salário já passou do dia sem ela dizer que caiu: só conta depois que cair
  const deHoje = r2(a.movimentos.filter((m) => m.data === a.hoje && (m.varia || m.atrasada) && m.valor > 0).reduce((x, m) => x + m.valor, 0));
  const entradas = a.movimentos.filter((m) => m.valor > 0 && (m.data > a.hoje || (m.varia && m.data === a.hoje)) && addDays(m.data, 35) <= a.ate);
  const datas = [...new Set(entradas.map((m) => m.data))];
  return [
    { data: a.hoje, livre: r2(livre(a.hoje) - deHoje), entrada: null },
    ...datas.map((data) => ({ data, livre: livre(data), entrada: entradas.filter((m) => m.data === data).sort((x, y) => y.valor - x.valor)[0] })),
  ];
}

/** O que entra e o que sai até um dia, em até 6 linhas: as saídas entre duas entradas viram uma linha só. */
export function linhasAte(movs: Movimento[], hoje: string, ate: string): NonNullable<CartaoCoordenador["agenda"]>["linhas"] {
  const quando = (a: string, b: string) => (a === b ? (a === hoje ? "hoje" : diaCurto(a)) : `${a === hoje ? "hoje" : diaCurto(a)} a ${diaCurto(b)}`);
  const linhas: { de: string; ate: string; nomes: string[]; valor: number; semValor: boolean; entra: boolean }[] = [];
  for (const m of movs.filter((x) => x.data <= ate)) {
    const entra = m.valor > 0 || Boolean(m.semValor);
    const u = linhas.at(-1);
    if (u && u.entra === entra && (!entra || (u.ate === m.data && !m.semValor && !u.semValor))) {
      u.ate = m.data;
      u.nomes.push(m.nome);
      u.valor = r2(u.valor + m.valor);
    } else linhas.push({ de: m.data, ate: m.data, nomes: [m.nome], valor: m.valor, semValor: Boolean(m.semValor), entra });
  }
  // muita coisa: junta as mais antigas até caber em 6
  while (linhas.length > 6) {
    const i = linhas.findIndex((l, k) => k > 0 && linhas.slice(k + 1).some((x) => x.entra === l.entra));
    const k = linhas.findIndex((x, n) => n > i && x.entra === linhas[i].entra);
    if (i < 0 || k < 0) break;
    const [fora] = linhas.splice(k, 1);
    linhas[i] = { ...linhas[i], ate: fora.ate, nomes: [...linhas[i].nomes, ...fora.nomes], valor: r2(linhas[i].valor + fora.valor), semValor: linhas[i].semValor && fora.semValor };
  }
  return linhas.map((l) => {
    const nomes = [...new Set(l.nomes)], n = l.nomes.length;
    return {
      quando: quando(l.de, l.ate),
      nome: nomes.length === 1 ? nomeCurto(nomes[0], 24) : nomes.length === 2 ? `${nomeCurto(nomes[0], 14)} e ${minusc(nomeCurto(nomes[1], 14))}` : l.entra ? `${n} entradas` : `${n} ${n > nomes.length ? "pagamentos" : "contas"}`,
      valor: l.semValor && l.valor === 0 ? null : l.valor,
      entra: l.entra,
    };
  });
}

/** O dinheiro que varia no meio da frase: "a comissão", "a comissão e o reembolso". `curto` é para onde cabe pouco. */
function comoChamar(nomes: string[]): { nome: string; curto: string; ela: string } {
  const [um, dois] = nomes.map((n) => `${art(n)} ${minusc(nomeCurto(n, 26))}`);
  const todos = "o dinheiro que varia";
  return nomes.length === 1 ? { nome: um, curto: um, ela: feminino(nomes[0]) ? "ela" : "ele" } : { nome: nomes.length === 2 ? `${um} e ${dois}` : todos, curto: todos, ela: "isso" };
}

interface MesSemOQueVaria {
  /**
   * 1: a parcela cabe, com pouca sobra. 2: ela só cabe tirando do que iria para guardar. 3: nem sem guardar nada dá para
   * as contas, a parcela e o dia a dia
   */
  aperto: 1 | 2 | 3;
  /** o que sobra no mês depois da parcela, ainda com o que é para guardar separado */
  livre: number;
  frase: string;
  /** a mesma frase para a parcela que cabe mesmo assim, só guardando menos */
  aindaCabe: string;
  nome: string;
  curto: string;
}

/**
 * Um mês só com o ganho certo, já com a parcela: o pior dos próximos. Quem não recebe a comissão também não guarda a
 * parte dela. Null: cabe com folga mesmo assim, ou nada varia.
 */
function semOQueVaria(ctx: ContextoCoord, parcela: number, n: number): MesSemOQueVaria | null {
  if (!ctx.queVariam?.length) return null;
  const { nome, curto, ela } = comoChamar(ctx.queVariam);
  const dd = ctx.agenda?.diaADia ?? 0;
  let pior: MesSemOQueVaria | null = null;
  for (let k = 1; k <= Math.min(n, 12); k++) {
    const m = mesDo(ctx, k), c = m.certo;
    if (!c) continue;
    const livre = r2(c.sobra - parcela), precisa = Math.max(margem(c), dd);
    const aperto = livre + c.guardar < dd ? 3 : livre < 0 ? 2 : livre < precisa ? 1 : 0;
    if (!aperto || (pior && (aperto < pior.aperto || (aperto === pior.aperto && livre >= pior.livre)))) continue;
    const mes = mesLongo(ctx.atual, m.key), guardaria = Math.floor((livre + c.guardar - precisa) / 10) * 10;
    const frase: string = aperto === 3 ? `Conta com ${nome}: num mês sem ${ela}, ${mes} fica no vermelho.`
      : aperto === 2 ? `Conta com ${nome}: num mês sem ${ela}, ${guardaria >= 10 ? `só daria para guardar uns ${money(guardaria)}` : "não sobraria nada para guardar"} em ${mes}.`
      : livre < dd ? `Sem ${nome}, sobram ${money(livre)} em ${mes}: o resto do seu dia\u00a0a\u00a0dia sai do que você guardaria.`
      : `Sem ${nome}, ${mes} ainda fecha: sobram ${money(livre)}.`;
    const aindaCabe: string = aperto === 2 ? `Sem ${nome}, ainda cabe${guardaria >= 10 ? `: dá para guardar uns ${money(guardaria)}` : ", mas não sobra nada para guardar"} em ${mes}.` : frase;
    pior = { aperto, livre, frase, aindaCabe, nome, curto };
  }
  return pior;
}
/** A parcela só cabe contando com o dinheiro que pode não vir: sem ele, nem deixando de guardar. */
const soComOQueVaria = (ctx: ContextoCoord, o: { parcela: number; n: number }): string | null => {
  const s = semOQueVaria(ctx, o.parcela, o.n);
  return s?.aperto === 3 ? s.curto : null;
};
/** Só com o ganho certo, todo mês da parcela paga as contas e o dia a dia e ainda deixa folga (guardando menos, se precisar). */
const cabeSemOQueVaria = (ctx: ContextoCoord, o: { parcela: number; n: number }): boolean => !ctx.queVariam?.length || Array.from({ length: Math.min(o.n, 12) }, (_, k) => mesDo(ctx, k + 1).certo)
  .every((c) => !c || c.sobra + c.guardar - o.parcela - Math.max(margem(c), ctx.agenda?.diaADia ?? 0) >= folgaMinima(c) - 0.004);
/** Os meses só com o ganho certo. */
const soOCerto = (ctx: ContextoCoord): ContextoCoord => ({ ...ctx, meses: ctx.meses.map((m) => (m.certo ? { ...m, ...m.certo } : m)) });

/**
 * A data de comprar só dá certo com um dinheiro que varia e ainda não caiu? Diz qual, quanto, e até quando esperar se ele
 * não vier: a primeira data que dá certo só com o que é certo. `soDaEntrada`: quando ele é o próprio dinheiro da data, que
 * a explicação já apresentou.
 */
function seNaoVier(ctx: ContextoCoord, preco: number, folga: number, dia: DiaDeComprar): { frase: string; soDaEntrada: string | null } | null {
  const a = ctx.agenda!;
  const livreSem = (fora: Movimento[]) => livreNoDia(ctx, { ...a, movimentos: a.movimentos.filter((m) => !fora.includes(m)) })(dia.data);
  const contam = a.movimentos.filter((m) => m.varia && m.valor > 0 && m.data <= addDays(dia.data, 35));
  if (!contam.length || livreSem(contam) >= preco) return null;
  // o que faz falta sozinho; se nenhum faz, os que faltando juntos já derrubam a data
  const sozinhos = contam.filter((m) => livreSem([m]) < preco);
  const falta = sozinhos.length ? sozinhos : [...contam].sort((x, y) => x.valor - y.valor).reduce((fica, m) => {
    const resto = fica.filter((x) => x !== m);
    return resto.length && livreSem(resto) < preco ? resto : fica;
  }, contam);
  // só o que falta sai da conta: um cai, o outro não. "Se uma não vier" vale para a pior das que fazem falta
  const semEstes = (fora: Movimento[]) => livreEm({ ...ctx, agenda: { ...a, movimentos: a.movimentos.filter((m) => !fora.includes(m)), ate: a.longe ?? a.ate } }).slice(1).find((t) => t.data > dia.data && t.livre - preco >= folga)?.data ?? "nunca";
  const certa = (sozinhos.length ? sozinhos.map((m) => semEstes([m])) : [semEstes(falta)]).sort().at(-1)!;
  const nomes = [...new Set(falta.map((m) => m.nome))], { nome, ela } = comoChamar(nomes), so = falta.length === 1, uma = ela === "ela" ? "uma" : "um";
  const total = r2(falta.reduce((x, m) => x + m.valor, 0));
  const dasDuas = nomes.length === 1 && falta.length === 2 && falta[0].valor === falta[1].valor;
  const qual = so ? `${nome} ${falta[0].data.startsWith(ctx.atual) ? `do dia ${Number(falta[0].data.slice(8, 10))}` : `de ${diaLongo(falta[0].data)}`}, perto de ${money(total)}`
    : dasDuas ? `${nome} de ${diaCurto(falta[0].data)} e de ${diaCurto(falta[1].data)}, perto de ${money(falta[0].valor)} cada`
    : `${nome}, perto de ${money(total)} no total`;
  const ate = certa !== "nunca" ? `espere até ${diaLongo(certa)}` : "à vista ainda não dá";
  const se = `Se ${so ? `${ela} não vier` : dasDuas ? (sozinhos.length ? `${uma} não vier` : `nenh${uma} vier`) : sozinhos.length ? "faltar uma parte" : "não vier nada disso"}, ${ate}.`;
  return { frase: `Conta com ${qual}. ${se}`, soDaEntrada: so && falta[0] === dia.entrada ? `Se ${nome} não vier, ${ate}.` : null };
}

/** Até `max` linhas do porquê, sem perder a que avisa do que a resposta depende. */
const caber = (linhas: string[], max: number, essencial?: string): string[] => {
  const cabem = linhas.slice(0, max);
  return !essencial || cabem.includes(essencial) ? cabem : [...cabem.slice(0, max - 1), essencial];
};
type Resposta = RespostaCoord & { essencial?: string };

/**
 * O número de vezes desta pessoa para um preço: o menor em que a parcela fica leve e que ainda deixa folga num mês sem o
 * dinheiro que pode não vir. Se só cabe tirando do que iria para guardar, vale a mesma escolha contando com ele: assim ela
 * volta a guardar logo. É a única conta das vezes: o "posso comprar?" e o "parcelo ou à vista?" respondem o mesmo número.
 */
function escolherVezes(preco: number, ate: number, ctx: ContextoCoord, cc: Contexto): { certas: ReturnType<typeof vezesCertas>; melhor: OpcaoParcelas | null } {
  const certas = vezesCertas(preco, ate, cc, (o) => !cabeSemOQueVaria(ctx, o));
  // nenhum deixa folga sem o que varia: fica o de menor parcela. O de menos vezes fazia R$ 5 a mais no preço virar 12x em 8x
  const m = certas.melhor && !cabeSemOQueVaria(ctx, certas.melhor) ? certas.todas.filter((o) => o.folgado && !o.pesado).at(-1)! : certas.melhor;
  if (!(m?.folgado && !m.pesado) && ctx.meses.some((x) => x.guardar > 0.004)) {
    const r = vezesCertas(preco, ate, paraOConsultor(ctx, true)).melhor;
    if (r?.folgado && !r.pesado) return { certas, melhor: testarParcelas(preco, r.n, cc) };
  }
  return { certas, melhor: m };
}
/** Até quantas vezes olhar: o que a loja faz (sem dizer, 12), sem parcela de menos de uns 30 reais. */
const limiteDeVezes = (preco: number, ate?: number) => Math.min(24, Math.max(2, Math.min(ate ?? VEZES_SEM_PERGUNTAR, Math.floor(preco / 30))));

const dividaCara = (ctx: ContextoCoord): Divida | null => [...ctx.dividas].filter((d) => d.juros >= JUROS_CAROS && d.saldo > 50).sort((a, b) => b.juros - a.juros)[0] ?? null;

/**
 * O mês de hoje já passou do que entra: o que falta sai primeiro do que sobraria nos próximos meses. Sem isto, a conta
 * dizia que uma parcela "cabe com folga" para quem ainda está devendo ao próprio mês.
 */
function cobreOMes(ctx: ContextoCoord): ContextoCoord {
  // o que o plano queria guardar e não vai dar não é dívida com o mês que vem
  let falta = -(ctx.livreHoje + (ctx.guardarHoje ?? 0));
  if (falta <= 0.004) return ctx;
  const meses = ctx.meses.map((m) => {
    const t = Math.min(falta, Math.max(0, m.sobra));
    falta = r2(falta - t);
    return t > 0 ? { ...m, sobra: r2(m.sobra - t), ...(m.certo ? { certo: { ...m.certo, sobra: r2(m.certo.sobra - t) } } : {}) } : m;
  });
  return { ...ctx, meses };
}

/** "A comissão do dia 30 é para a viagem: não contei com ela." Só a próxima, para não encher a resposta. `soEla`: é tudo o que entra. */
export function doDono(ctx: ContextoCoord, soEla?: true): string | null {
  const x = ctx.comDono?.[0];
  if (!x) return null;
  const { nome, ela } = comoChamar([x.nome]), dia = x.semDia ? "" : x.data.startsWith(ctx.atual) ? ` do dia ${Number(x.data.slice(8, 10))}` : ` de ${diaLongo(x.data)}`;
  const vai = x.guarda ? "é para guardar" : `é para ${/,| e /.test(x.para) ? x.para : `${art(x.para)} ${minusc(x.para)}`}`;
  if (soEla) return `${comMaiuscula(nome)}${dia} ${vai}: espere ${ela} cair para ver o que sobra.`;
  return x.conta ? `${comMaiuscula(nome)}${dia} ${vai}: contei só os ${money(x.conta)} que pagam conta.` : `${comMaiuscula(nome)}${dia} ${vai}: não contei com ${ela}.`;
}

/** "Uma pizza de 80 no sábado?", "amanhã", "dia 5": o dia que ela disse, quando não é hoje. */
function outroDia(frase: string, hoje: string): string | null {
  const f = fold(frase), n = Number(f.match(/\bdia (\d{1,2})\b/)?.[1] ?? 0), d = Number(hoje.slice(8, 10));
  if (/\b(?:hoje|agora|receb\w+|cai|cair|salario)\b/.test(f)) return null;
  if (/\bamanha\b/.test(f)) return addDays(hoje, /\bdepois de amanha\b/.test(f) ? 2 : 1);
  const s = f.match(/\b(?:n[oa]|n?ess[ea]|n?est[ea]|proxim[oa]|pr[oa]) (domingo|segunda|terca|quarta|quinta|sexta|sabado|fim de semana|fds)\b(?! (?:parcela|vez|via))/)?.[1];
  if (s) {
    const falta = (["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"].indexOf(s.startsWith("f") ? "sabado" : s) - weekday(hoje) + 7) % 7;
    return falta ? addDays(hoje, falta) : null;
  }
  return n >= 1 && n <= 31 && n !== d ? `${n > d ? hoje.slice(0, 7) : addMonths(hoje.slice(0, 7), 1)}-${String(n).padStart(2, "0")}` : null;
}
/** O gasto do dia a dia num dia de outro mês: a conta é a do mês dele, e não a de hoje. */
function noOutroMes(p: PedidoCompra, ctx: ContextoCoord, dia: string, tag: string): Resposta {
  const mes = monthKeyOf(dia), m = mesDo(ctx, monthDiff(ctx.atual, mes)), nome = mesLongo(ctx.atual, mes), depois = r2(m.sobra - p.preco), dias = daysInMonth(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)));
  return {
    cartao: {
      tipo: "comprar", tag, tom: depois >= 0 ? "bom" : "atencao", veredito: depois >= 0 ? `Dá, no livre de ${nome}.` : `Não cabe no livre de ${nome}.`,
      lados: [
        { rotulo: `Livre de ${nome}`, valor: Math.max(0, m.sobra), sub: `${money(Math.max(0, m.sobra) / dias)} por dia` },
        depois >= 0 ? { rotulo: "Depois desse gasto", valor: depois, sub: `${money(depois / dias)} por dia`, forte: true } : { rotulo: "Passaria", valor: r2(-depois), sub: `do livre de ${nome}` },
      ],
      porque: [`Dia ${Number(dia.slice(8, 10))} já é ${nome}: a conta é com o que ${nome} deve ter, e não com o valor de hoje.`],
      aviso: "A decisão é sua.",
    },
    botoes: comVerTudo([{ titulo: "Quanto dá hoje?", texto: "quanto dá para gastar hoje?" }]),
    legenda: LEGENDA,
  };
}

export function possoComprar(p: PedidoCompra, contexto: ContextoCoord): Resposta {
  // "tenho 1.000 guardado, posso comprar um sofá de 1.600?": a conta é do que falta
  if (p.jaTem && p.jaTem > 0 && !p.mensal) return comOQueTem(p, contexto);
  const ctx = cobreOMes(contexto);
  const r0: Resposta = p.mensal ? possoAssumir(p, ctx) : compra(p, ctx), pressa = !p.mensal && !p.consumo && naoPodeEsperar(p.frase, p.descricao);
  const extra = [
    contexto.livreHoje >= -0.004 ? null
      : contexto.livreHoje + (contexto.guardarHoje ?? 0) < -0.004 ? `Este mês já passa ${money(r2(-contexto.livreHoje - (contexto.guardarHoje ?? 0)))} do que entra${pressa ? "." : ": primeiro isso se acerta."}`
      : `Este mês já está todo usado: faltam ${money(r2(-contexto.livreHoje))} para guardar o que o seu plano pede.`,
    // o jantar de quem tem livre não pergunta pela comissão; o tênis, e o jantar de quem espera ela cair, sim
    !p.consumo || contexto.livreHoje < -0.004 ? doDono(contexto) : null,
    contexto.semContas ? "Ainda não sei as suas contas fixas: me conte quais são, e a resposta fica certa." : null,
  ].filter((x): x is string => Boolean(x));
  // quem não pode esperar ouve primeiro como comprar, e depois o resto
  const linhas = pressa ? [r0.cartao.porque[0], ...extra, ...r0.cartao.porque.slice(1)] : [...extra, ...r0.cartao.porque];
  const r = extra.length ? { ...r0, cartao: { ...r0.cartao, porque: caber(linhas, 3, r0.essencial) } } : r0;
  if (p.mensal) return r;
  // a dívida com juros altos vem antes da compra que pode esperar
  const cara = !p.consumo && !pressa && p.preco >= 300 && r.cartao.tom !== "atencao" ? dividaCara(ctx) : null;
  if (!cara || Math.max(0, ctx.livreHoje) + ctx.guardado - p.preco >= cara.saldo) return r;
  const nome = minusc(nomeCurto(cara.nome));
  const depois = r.cartao.lados?.find((l) => l.forte) ?? r.cartao.lados?.[0];
  return {
    ...r,
    cartao: {
      ...r.cartao,
      tom: "atencao",
      veredito: `Primeiro ${art(cara.nome)} ${nome}, depois ${temNome(p.descricao) ? `${art(p.descricao)} ${minusc(nomeCurto(p.descricao))}` : "a compra"}.`,
      lados: [
        { rotulo: "Juros por mês", valor: r2(cara.saldo * cara.juros), sub: `${pctMes(cara.juros)} de ${money(cara.saldo)}`, forte: true },
        ...(depois ? [{ ...depois, forte: undefined }] : []),
      ],
      porque: [
        `Enquanto ${art(cara.nome)} ${nome} está em aberto, ${money(r2(cara.saldo * cara.juros))} vão embora todo mês só de juros.`,
        `Se for comprar mesmo assim: ${r.cartao.veredito.charAt(0).toLowerCase()}${r.cartao.veredito.slice(1)}`,
        ...(r.essencial ? [r.essencial] : []),
      ],
    },
    botoes: comVerTudo([{ titulo: "Sair das dívidas", texto: "como saio das dívidas?" }, ...r.botoes.slice(0, 1)]),
  };
}

/** A compra de quem já separou uma parte: o conselho vale para o que falta (e, se já tem tudo, diz o que sobra). */
function comOQueTem(p: PedidoCompra, contexto: ContextoCoord): Resposta {
  const { jaTem: tem = 0, ...resto } = p;
  const anotar = { titulo: "Anotar a compra", texto: `gastei ${reais(p.preco)} ${p.descricao ? minusc(p.descricao) : ""}`.trim() };
  if (tem >= p.preco) {
    const fica = r2(tem - p.preco), umMes = contexto.custoMes;
    const curto = umMes > 0 && Math.max(fica, contexto.guardado - p.preco) < umMes;
    return {
      cartao: {
        tipo: "comprar", tag: `Posso comprar?${p.descricao ? ` · ${nomeCurto(p.descricao)}` : ""}`, tom: curto ? "atencao" : "bom",
        veredito: curto ? "Dá, mas a sua reserva fica curta." : "Dá para pagar com o que você já tem.",
        lados: [
          { rotulo: "À vista agora", valor: p.preco, sub: "do que você já tem", forte: true },
          { rotulo: "Fica guardado", valor: fica, sub: umMes > 0 ? `${emMeses(fica / umMes)} de contas` : "depois da compra" },
        ],
        porque: [curto ? `Um mês das suas contas custa ${money(umMes)}: o ideal é ter pelo menos isso guardado antes.` : "Pagando à vista, peça desconto: se vier, melhor ainda."],
        aviso: AVISO_MES,
      },
      botoes: comVerTudo([anotar]),
      legenda: LEGENDA,
    };
  }
  const falta = r2(p.preco - tem);
  // o guardado que ela contou é o mesmo que o app já sabe: não entra duas vezes
  const r = possoComprar({ ...resto, preco: falta }, { ...contexto, guardado: r2(Math.max(0, contexto.guardado - tem)) });
  return {
    ...r,
    cartao: { ...r.cartao, porque: caber([`Contei os ${money(tem)} que você já tem: faltam ${money(falta)} dos ${money(p.preco)}.`, ...r.cartao.porque], 3, r.essencial) },
    botoes: r.botoes.map((b) => (b.titulo === "Anotar a compra" ? anotar : b)),
  };
}

function compra(p: PedidoCompra, ctx: ContextoCoord): Resposta {
  const pressa = !p.consumo && naoPodeEsperar(p.frase, p.descricao), urgente = necessidade(p.descricao, p.frase) ?? (pressa ? "casa" : null);
  // "a geladeira quebrou", "o conserto da pia": não dá para ficar sem. Trocar uma geladeira que funciona pode esperar
  const jaPrecisa = urgente === "saude" || (urgente === "casa" && (pressa || PRECISA_JA.test(fold(`${p.descricao} ${p.frase ?? ""}`))));
  const coisa = p.descricao || "Compra";
  const oNome = temNome(p.descricao) ? `${art(coisa)} ${minusc(nomeCurto(coisa))}` : "a compra";
  const tag = `Posso comprar?${p.descricao ? ` · ${nomeCurto(p.descricao)}` : ""}`;
  const dias = Math.max(1, ctx.diasAteFim);
  const livre = r2(ctx.livreHoje);
  const depois = r2(livre - p.preco);
  // com o livre já negativo, nada cabe hoje: a resposta é a data em que o dinheiro cai, a mesma para o tênis e para o jantar
  const negativo = livre < -0.004;
  const a = ctx.agenda ?? null;
  const dd = a?.diaADia ?? null;
  const anotar: BotaoConversa = { titulo: "Anotar a compra", texto: `gastei ${reais(p.preco)} ${p.descricao ? minusc(p.descricao) : ""}`.trim() };
  const consultor: BotaoConversa = { titulo: "Tem desconto à vista?", texto: `${p.descricao ? minusc(p.descricao) : "compra"} de ${reais(p.preco)}: parcelo ou à vista?` };
  const linhaTeto = p.teto && p.teto.ja + p.preco > p.teto.limite ? `Passaria do teto de ${p.teto.categoria} (${money(p.teto.limite)}): já foram ${money(p.teto.ja)}.` : null;
  const linhaDia = dd ? `Já separei uns ${money(Math.round(dd / 10) * 10)} por mês para o seu dia\u00a0a\u00a0dia, que é o que você costuma gastar.` : null;

  // ── a data em que dá para pagar à vista sem faltar para nada ──
  const folga = folgaMinima({ renda: ctx.rendaAtual });
  // nas datas dos meses que vêm, a compra pode sair do que ela guardaria no mês. Hoje, e nas datas deste mês, também: senão
  // o "espere até 5 de janeiro" contava com o que ia guardar em janeiro, no dia 5 isso ficava de fora, e a data nunca chegava
  const pendente = Math.max(0, ctx.guardarHoje ?? 0);
  const semGuardar = a ? { ...ctx, agenda: { ...a, base: r2(a.base + (a.semGuardar ?? 0)) } } : null;
  const certoDesteMes = (t: DiaDeComprar) => Boolean(t.entrada && !t.entrada.varia && t.data.startsWith(ctx.atual));
  // (no dia combinado da comissão que ainda não caiu, falta só ela)
  const comAntes = p.combinada ? (a?.semGuardar ?? 0) + p.combinada.guardou + p.combinada.antes : 0;
  const tempo = p.consumo && !negativo ? [] : livreEm(ctx).map((t) => ({ ...t, livre: r2(t.livre + (certoDesteMes(t) ? a!.semGuardar ?? 0 : t.entrada && t.data === a!.hoje ? comAntes : 0)) }));
  const livreHojeMesmo = tempo[0]?.livre ?? null;
  const dia = tempo.slice(1).find((t) => t.livre - p.preco >= folga) ?? null;
  const semEle = dia ? seNaoVier(certoDesteMes(dia) ? semGuardar! : ctx, p.preco, folga, dia) : null;
  // pagando hoje, quanto ela ainda guardaria neste mês, sem faltar para o dia a dia até o dinheiro cair
  const ddResto = ((dd ?? margem({ renda: ctx.rendaAtual })) / 30) * Math.min(30, Math.max(dias, ctx.caixa?.dias ?? 0));
  const guardaria = Math.min(pendente, Math.max(0, Math.floor((livre + pendente - p.preco - ddResto) / 10) * 10));
  const deHoje = semGuardar ? { ...semGuardar, agenda: { ...semGuardar.agenda, movimentos: semGuardar.agenda.movimentos.filter((m) => !m.varia || m.data > semGuardar.agenda.hoje) } } : null;
  const soCerto = deHoje ? { ...deHoje.agenda, movimentos: deHoje.agenda.movimentos.filter((m) => !m.varia) } : null;
  // (se guardar não muda, a compra sai só do livre, e não é "guardando menos": dizia "R$ 1.200,00 em vez de R$ 1.200,00")
  const podeHoje = soCerto && (a?.semGuardar ?? 0) > 0.004 && !(pendente > 0.004 && guardaria >= pendente - 0.004) && p.preco <= (ctx.caixa ? ctx.caixa.disponivel + a!.semGuardar! : Infinity) ? livreNoDia(ctx, soCerto)(soCerto.hoje) - p.preco >= (dd == null ? 0 : folga) : false;

  // cabe no mês, mas a conta não aguenta até o dinheiro cair (o app já mostrava um valor do dia bem menor que o daqui)
  const caixa = ctx.caixa ?? null;
  const naConta = !caixa || p.preco <= caixa.disponivel + 0.004;
  const soQuandoCair = depois >= 0 && caixa && !naConta ? (): Resposta => ({
    cartao: {
      tipo: "comprar", tag, tom: "atencao", veredito: "Cabe no mês, mas não na conta agora.",
      lados: [
        { rotulo: "Na conta, sem destino", valor: Math.max(0, r2(caixa.disponivel)), sub: caixa.quando },
        { rotulo: "Livre do mês", valor: livre, sub: "contando o que ainda vai cair" },
      ],
      porque: [
        linhaTeto ?? (dia && a && dia.data > a.hoje ? `O melhor é esperar até ${diaLongo(dia.data)}: aí cabe sem apertar nenhuma conta.` : "Se der, espere o dinheiro cair: aí cabe sem apertar nenhuma conta."),
        ...(!linhaTeto && semEle ? [semEle.frase] : []),
      ],
      aviso: AVISO_MES,
    },
    botoes: comVerTudo([{ titulo: "Quanto dá hoje?", texto: "quanto dá para gastar hoje?" }]),
    legenda: LEGENDA,
    ...(!linhaTeto && dia && a && dia.data > a.hoje ? { espere: { ate: dia.data, antes: contaComAntes(ctx, p.preco + folga, dia.data) } } : {}),
  }) : null;
  if (soQuandoCair && !pressa) return soQuandoCair();

  // ── a régua, uma só: o mesmo dinheiro tem a mesma decisão para o tênis e para o jantar, e o que muda é a sugestão (jantar
  // não se parcela nem se espera). Cabe no livre do mês, com folga ou dentro do valor de hoje; se não, cabe guardando menos
  // (`podeHoje`); se nem assim, hoje não. O jantar pulava o segundo degrau, e ouvia "não cabe" onde o tênis ouvia "cabe" ──
  const porDiaCom = (v: number, naConta: number) => r2(Math.min(v / dias, caixa ? Math.max(0, naConta) / Math.max(1, caixa.dias) : Infinity));
  const porDia = porDiaCom(depois, (caixa?.disponivel ?? 0) - p.preco);
  // (o mesmo número do "quanto dá hoje", em qualquer dia: no dia 31, o livre inteiro ainda tem de durar até o dinheiro cair)
  const restaHoje = ctx.hoje ? r2(ctx.hoje.resta) : 0;
  const cabeHoje = depois >= 0 && p.preco <= restaHoje + 0.004;
  const cabeNoMes = depois >= 0 && naConta && (cabeHoje || depois >= (jaPrecisa ? 0 : Math.min(margem({ renda: ctx.rendaAtual }), livre * 0.25)));
  // cabe, mas o que sobra é bem menos do que a pessoa costuma gastar por dia: se o dinheiro cai logo, vale esperar
  const apertaODia = !cabeHoje && dd != null && porDia < (dd / 30) * 0.6;
  // a compra de hoje pode cair só na fatura do outro mês (a deste já fechou), ou ainda na deste: as parcelas começam lá
  const adiante = a?.fatura?.vence ? monthDiff(ctx.atual, monthKeyOf(a.fatura.vence)) - 1 : 0;
  const cp: ContextoCoord = adiante ? { ...ctx, atual: addMonths(ctx.atual, adiante), meses: adiante < 0 ? [mesDeHoje(ctx), ...ctx.meses] : ctx.meses.slice(adiante) } : ctx;
  const cc = paraOConsultor(cp);
  // o gasto do dia (comida, bar, corrida, passeio, coisa pequena) responde pelo que resta hoje, o número que a pessoa vê o dia
  // todo. Só olhar o mês dizia "cabe" para um jantar de 120 com R$ 44,10 para hoje
  const miudo = !p.vezes && !p.parcelado && !p.oferta && !p.combinada && !jaPrecisa && (p.consumo || (p.preco <= folga && !apertaODia));
  // "no sábado": o valor de hoje não é o daquele dia. Num outro mês, nem o livre é
  const outro = miudo && p.frase ? outroDia(p.frase, addDays(monthLast(ctx.atual), 1 - ctx.diasAteFim)) : null, doDia = miudo && !outro;
  if (outro && monthKeyOf(outro) > ctx.atual && ctx.meses.length) return noOutroMes(p, ctx, outro, tag);
  const maisCaro = p.oferta ? r2(p.oferta.n * p.oferta.parcela - p.preco) : 0;
  // a loja deu os dois preços: quanto custa parcelar, com todas as letras
  const linhaOferta = p.oferta && maisCaro > 0.5 ? `${p.oferta.n}x de ${money(p.oferta.parcela)} dá ${money(r2(p.oferta.n * p.oferta.parcela))}: à vista você economiza ${money(maisCaro)}.` : null;
  // chegou o dia combinado: o mês dele, mais o que já se contava que sobrasse antes, paga? Então é hoje, e não daqui a um mês
  const mesPaga = deHoje ? livreNoDia(ctx, deHoje.agenda)(deHoje.agenda.hoje) : 0;
  const chegou = p.combinada && deHoje && mesPaga + p.combinada.guardou + p.combinada.antes >= p.preco - 0.004 ? p.combinada : null;
  const guardaLa = !dia ? 0 : certoDesteMes(dia) ? pendente : ctx.meses.find((m) => m.key === monthKeyOf(dia.data))?.guardar ?? 0;
  // esperar só compensa se tirar menos do que ela guardaria (o que ela só acha que vem chega igual, comprando hoje ou depois)
  const palpite = dia ? r2(a!.movimentos.filter((m) => m.previsto && m.data > a!.hoje && m.data <= dia.data).reduce((x, m) => x + m.valor, 0)) : 0;
  const esperarNaoPoupa = !dia || guardaLa - (dia.livre - palpite - p.preco) >= Math.max(0.01, pendente - guardaria);
  const pagarHoje = (emVezes: NonNullable<CartaoCoordenador["lados"]>[number] | null = null): Resposta => {
    const deAntes = chegou ? r2(Math.max(0, p.preco - Math.max(0, mesPaga))) : 0;
    const doGuardar = r2(p.preco - Math.max(0, livre));
    const conta = chegou && deHoje ? seNaoVier(deHoje, p.preco, folga, { data: deHoje.agenda.hoje, livre: mesPaga, entrada: null })?.frase : undefined;
    const caiHoje = a!.movimentos.find((m) => m.data === a!.hoje && m.valor > 0 && !m.varia);
    const guardar = `guardando ${money(guardaria)} neste mês, e não ${money(pendente)}`;
    return {
      cartao: {
        tipo: "comprar", tag, tom: chegou ? "bom" : "acento", veredito: chegou ? "Chegou o dia: pode pagar à vista." : "Cabe, se você guardar menos.",
        lados: emVezes || deAntes > 0.004 || pendente <= 0.004
          ? [{ rotulo: "À vista hoje", valor: p.preco, sub: deAntes > 0.004 ? "com o que sobrou antes" : pendente > 0.004 ? guardar : "sem faltar para as contas", forte: true }, emVezes ?? { rotulo: "Este mês paga", valor: r2(Math.max(0, mesPaga)), sub: "já tirando as contas e o seu dia a dia" }]
          : [{ rotulo: "Livre agora", valor: Math.max(0, livre), sub: "sem mexer no que vai guardar" }, { rotulo: "Guardar neste mês", valor: guardaria, sub: `em vez de ${money(pendente)}`, forte: true }],
        porque: caber([
          linhaTeto,
          linhaOferta,
          deAntes > 0.004 ? `${mesPaga > 0.004 ? `Este mês paga ${money(mesPaga)}. Os outros ${money(deAntes)}` : `Os ${money(deAntes)}`} são do que sobrou ou você guardou antes: confira se ainda estão na conta.`
            : pendente <= 0.004 ? null
            : livre <= 0.004 ? "O livre do mês já foi: a compra sai do que você guardaria."
            : doGuardar > 0.004 ? `${money(livre)} saem do livre do mês. Os outros ${money(doGuardar)} saem do que você guardaria.` : "O livre do mês paga, e uma parte do seu dia\u00a0a\u00a0dia sai do que você guardaria.",
          caiHoje ? `${comMaiuscula(art(caiHoje.nome))} ${minusc(nomeCurto(caiHoje.nome, 26))} cai hoje: confira se já está na conta.` : null,
          conta ?? null,
          linhaDia,
        ].filter((x): x is string => Boolean(x)), 3, conta),
        aviso: AVISO_MES,
      },
      ...(conta ? { essencial: conta } : {}),
      botoes: comVerTudo([anotar, ...(!p.consumo && p.preco >= 300 ? [consultor] : [])]),
      legenda: LEGENDA,
    };
  };
  if (p.consumo && podeHoje && !negativo && !(cabeNoMes && !apertaODia)) return pagarHoje();
  // sem ter de onde tirar, o jantar que cabe sem folga ainda cabe: a resposta diz quanto fica para os outros dias
  const cabeNoLivre = cabeNoMes || (p.consumo && depois >= 0);
  if (cabeNoLivre && doDia && ctx.hoje) {
    const resta = restaHoje, fica = r2(resta - p.preco);
    // de amanhã em diante: o que sobra do mês (ou da conta, até o dinheiro cair) pelos dias que faltam sem hoje
    const doMes = depois / Math.max(1, dias - 1), daConta = caixa && caixa.dias > 1 ? Math.max(0, caixa.disponivel - p.preco) / (caixa.dias - 1) : Infinity;
    const seguintes = r2(Math.min(doMes, daConta));
    return {
      cartao: {
        tipo: "comprar", tag, tom: linhaTeto || !cabeHoje ? "atencao" : "bom",
        veredito: cabeHoje ? fica > 0.004 ? `Dá. Ainda sobram ${money(fica)} para hoje.` : "Dá, e fecha o valor de hoje." : resta > 0.004 ? `Hoje não cabe: ainda dá ${money(resta)}.` : "Hoje não cabe: o valor de hoje já foi.",
        lados: [
          { rotulo: "Ainda dá hoje", valor: Math.max(0, resta), sub: `de ${money(Math.max(ctx.hoje.limite, resta))} para o dia` },
          { rotulo: "Livre do mês", valor: depois, sub: "depois desse gasto", forte: true },
        ],
        porque: [
          ...(linhaTeto ? [linhaTeto] : []),
          ...(cabeHoje ? [] : [(cabeNoMes && !apertaODia ? "No mês cabe. " : "") + (seguintes < 1 ? "Se for, não sobra quase nada para os próximos dias." : `Se for, ${dias === 2 ? "amanhã fica" : "os próximos dias ficam"} em ${money(seguintes)}${daConta < doMes ? ` ${caixa!.quando}` : ""}.`)]),
        ],
        aviso: AVISO_MES,
      },
      botoes: comVerTudo([anotar]),
      legenda: LEGENDA,
    };
  }
  if (cabeNoLivre && !(apertaODia && !jaPrecisa && dia && daysBetween(a!.hoje, dia.data) <= 31)) {
    const ateQuando = caixa ? comMaiuscula(caixa.quando) : "Até o fim do mês";
    // dá para pagar hoje, e em quantas vezes também caberia
    const emVezes = p.consumo || p.soVista || p.oferta || p.cheio || p.preco < 300 ? null : p.vezes && p.vezes >= 2 ? testarParcelas(p.preco, Math.min(24, p.vezes), cc) : escolherVezes(p.preco, limiteDeVezes(p.preco, p.ate), cp, cc).melhor;
    return {
      cartao: {
        tipo: "comprar", tag, tom: linhaTeto || apertaODia || porDia < 1 ? "atencao" : "bom",
        veredito: apertaODia || porDia < 1 ? jaPrecisa ? "Pode pagar: cabe no livre do mês." : "Cabe, mas o mês fica curto." : p.consumo || p.preco < 300 ? "Cabe no livre do mês." : "Cabe: pode comprar à vista hoje.",
        lados: [
          { rotulo: "Livre agora", valor: livre, sub: `${money(porDiaCom(livre, caixa?.disponivel ?? 0))} por dia` },
          { rotulo: "Depois da compra", valor: depois, sub: `${money(porDia)} por dia`, forte: true },
        ],
        porque: [
          linhaTeto ?? (porDia < 1 ? "Não sobra folga até o próximo dinheiro cair: segure o que puder esperar." : `${ateQuando}, dá ${money(porDia)} por dia depois ${temNome(p.descricao) ? `${feminino(coisa) ? "da" : "do"} ${minusc(nomeCurto(coisa))}` : "dela"}.`),
          ...(dd && !p.consumo ? [apertaODia ? `Você costuma gastar uns ${money(Math.round(dd / 30))} por dia: vai precisar segurar.` : `Você costuma gastar uns ${money(Math.round(dd / 30))} por dia: continua cabendo.`] : []),
          ...(emVezes?.folgado && !emVezes.pesado ? [`Se preferir parcelar sem juros, cabe em ${emVezes.n}x de ${money(emVezes.parcela)}, a partir de ${mesLongo(ctx.atual, addMonths(cp.atual, 1))}.`] : []),
        ],
        aviso: AVISO_MES,
      },
      botoes: comVerTudo([anotar, ...(!p.consumo && p.preco >= 300 ? [consultor] : [])]),
      legenda: LEGENDA,
    };
  }
  // o remédio e a consulta não esperam: compra, e o app diz quanto segurar no resto
  const soTirando = negativo && podeHoje ? "Hoje, só caberia tirando do que você separou para guardar." : null;
  if ((p.consumo && !(negativo && dia)) || (urgente === "saude" && p.preco <= Math.max(300, 0.1 * ctx.rendaAtual))) {
    // o dinheiro que varia não está no livre: se ainda cai este mês, vale dizer
    const vemAi = a?.movimentos.find((m) => m.varia && m.valor > 0 && m.data > a.hoje && m.data.startsWith(ctx.atual));
    return {
      cartao: {
        tipo: "comprar", tag, tom: "atencao", veredito: urgente === "saude" ? "Passa do livre, mas saúde vem primeiro." : "Não cabe no livre do mês.",
        lados: [
          { rotulo: "Livre agora", valor: Math.max(0, livre), sub: "até o fim do mês" },
          { rotulo: "Passaria", valor: r2(-depois), sub: "do livre do mês" },
        ],
        porque: [linhaTeto ?? (vemAi ? `${comMaiuscula(art(vemAi.nome))} ${minusc(nomeCurto(vemAi.nome, 26))} costuma cair perto do dia ${Number(vemAi.data.slice(8, 10))}: aí fica mais folgado.` : urgente === "saude" ? `Compre, e segure ${money(r2(Math.min(p.preco, -depois)))} no resto até o fim do mês: delivery, passeio e o que puder esperar.` : soTirando ?? "Dá para esperar o mês que vem, ou tirar do guardado se for importante.")],
        aviso: AVISO_MES,
      },
      botoes: comVerTudo([{ titulo: "Quanto dá hoje?", texto: "quanto dá para gastar hoje?" }]),
      legenda: LEGENDA,
    };
  }

  // ── os outros jeitos: com o guardado, parcelado, guardando até um mês ──
  // a reserva depois da compra é uma subtração que ela confere: o guardado menos o preço. O livre e o que ainda ia guardar nunca são
  // reserva; sai dela só o que falta para as contas, as deste mês e a do mês passado que ficou sem pagar
  const reservaFica = r2(ctx.guardado + Math.min(0, livre + pendente) - (ctx.deAntes ?? 0) - p.preco);
  const reservaBoa = ctx.custoMes > 0 && reservaFica >= ctx.custoMes, faltaAntes = faltaAntesDeCair(ctx, p.preco);
  const comGuardado = reservaBoa && !faltaAntes;
  const cheia = reservaBoa && reservaFica >= ctx.custoMes * ctx.mesesReserva, reservaCheia = cheia && comGuardado;

  // o livre de hoje pode até cobrir, só que sem folga: aí não falta separar nada
  const precisa = r2(Math.max(0, p.preco - Math.max(0, livre)));
  const juntarCom = (c: ContextoCoord, folgaDo: (m: MesCoord) => number): { w: number; plano: number[] | null } => {
    for (let k = 1; k <= 12; k++) {
      const caps = Array.from({ length: k }, (_, j) => { const m = mesDo(c, j + 1), f = folgaDo(m); return Math.max(0, r2(capacidade(c, m, undefined, f) - Math.max(0, (dd ?? 0) - f))); });
      const d = distribuir(precisa, caps);
      if (d) return { w: k, plano: d };
    }
    return { w: 0, plano: null };
  };
  // com a folga de costume não dá em 12 meses: com a menor, pode dar. "Nunca" é só para quem não tem mesmo de onde tirar
  const juntar = (c: ContextoCoord) => { const j = juntarCom(c, margem); return j.w ? j : juntarCom(c, folgaMinima); };
  const { w, plano } = juntar(ctx);
  const mesW = w ? addMonths(ctx.atual, w) : null;
  const nomeW = mesW ? mesLongo(ctx.atual, mesW) : "";
  // o mês de pagar à vista também pode depender do que varia
  const wCerto = w && ctx.queVariam?.length ? juntar(soOCerto(ctx)).w : w;
  const varia = wCerto !== w ? comoChamar(ctx.queVariam!) : null;
  // os meses não aguentam o mesmo: a média é o que ela precisa ter na cabeça (o maior mês parecia ser todos)
  const porMes = plano && w ? r2(precisa / w) : 0;
  const desigual = Boolean(plano && plano.some((v) => Math.abs(v - porMes) > Math.max(5, porMes * 0.05)));

  // com desconto no Pix, o que se divide é o preço cheio: o número sai da mesma conta de sempre
  if (p.cheio && !p.oferta && p.cheio > p.preco + 0.5) {
    // sem nenhuma vez que caiba, a conta mostrada ainda é a do preço cheio: o desconto é só do Pix
    const n = escolherVezes(p.cheio, limiteDeVezes(p.cheio, p.ate), cp, cc).melhor?.n ?? limiteDeVezes(p.cheio, p.ate);
    const { cheio, ...resto } = p;
    return compra({ ...resto, oferta: { n, parcela: cheio / n } }, ctx);
  }
  // sem a pessoa dizer: o que a loja faz, ou até 12 vezes
  const vezes = p.oferta?.n ?? p.vezes ? Math.min(24, Math.max(2, p.oferta?.n ?? p.vezes!)) : limiteDeVezes(p.preco, p.ate);
  // a pessoa disse em quantas vezes: a conta é com as vezes dela, se couber
  const dela = p.oferta ? testarParcelas(r2(p.oferta.n * p.oferta.parcela), vezes, cc, p.oferta.parcela) : p.vezes && p.vezes >= 2 ? testarParcelas(p.preco, vezes, cc) : null;
  const doApp = p.oferta ? null : escolherVezes(p.preco, vezes, cp, cc);
  const certas = doApp?.certas ?? null;
  const nasDela = dela?.folgado && !dela.pesado ? dela : p.oferta ? null : p.vezes ? melhorParcelamento(p.preco, vezes, cc).melhor : doApp!.melhor;
  // "e em 5x?", quando 10x caberia: diz que nas vezes dela aperta, e em quantas cabe
  const mais = p.vezes && p.vezes >= 2 && p.vezes < 12 && !(nasDela?.folgado && !nasDela.pesado) ? vezesCertas(p.preco, 12, cc).melhor : null;
  const emMais = mais?.folgado && !mais.pesado && mais.n > vezes ? mais : null;
  const melhor = emMais ?? nasDela;
  // a saúde que não cabe folgada vai na parcela menor
  let opcao = melhor ?? (urgente === "saude" && !p.vezes && !p.oferta ? testarParcelas(p.preco, 12, cc) : null) ?? dela ?? testarParcelas(p.preco, vezes, cc);
  const cabemAsParcelas = Boolean(melhor?.folgado && !melhor.pesado);
  // nenhum número de vezes deixa folga num mês sem o que varia: se dá para pagar à vista logo, é melhor que parcelar no limite
  const semFolga = cabemAsParcelas && !p.vezes && !p.oferta && !cabeSemOQueVaria(cp, opcao);
  // parcelado mais caro: só vale se não der para juntar logo (ou se a coisa não pode esperar)
  const parcelaCabe = cabemAsParcelas && ((maisCaro <= 0.5 && !semFolga) || jaPrecisa || !w || w > 3);
  // no plano, uma parte do que entra já é para guardar: a parcela pode sair dela. Vermelho é só o mês que nem assim paga as
  // contas, a parcela e o dia a dia; nos outros, a barra mostra o que sobra com o que iria para a reserva
  const mesesCom = (o: OpcaoParcelas) => Array.from({ length: Math.min(o.n, 12) }, (_, k) => {
    const m = mesDo(cp, k + 1), l = r2(m.sobra - o.parcela), tudo = r2(l + m.guardar), dia = diaADiaDo(cp, m);
    const cabe = l >= reservaDoMes(cp, m), fecha = cabe || (m.guardar > 0.004 && tudo >= dia);
    return { key: m.key, rotulo: m.rotulo, guarda: m.guardar, livre: cabe || m.guardar <= 0.004 ? l : fecha || tudo < 0 ? tudo : r2(tudo - dia), apertado: !cabe, fecha };
  });
  // quem não pode esperar, e a parcela não cabe com folga: o menor número de vezes que fecha todos os meses guardando menos, ou que
  // ainda deixa alguma folga neles. Se nenhum deixa, o de menor parcela
  if (pressa && !p.oferta && !cabemAsParcelas && !mesesCom(opcao).every((m) => m.fecha)) {
    const todas = Array.from({ length: limiteDeVezes(p.preco, Math.min(p.ate ?? VEZES_SEM_PERGUNTAR, VEZES_SEM_PERGUNTAR)) - 1 }, (_, k) => testarParcelas(p.preco, k + 2, cc));
    const deixa = (fecha: boolean) => todas.find((o) => mesesCom(o).every((m) => m.livre >= folga && (m.fecha || !fecha)));
    opcao = deixa(true) ?? todas.at(-1)!;
  }
  const mesesDela = mesesCom(opcao);
  /** "janeiro fica com só R$ 35,00": o mês mais fraco com a parcela. */
  const comoFicaOPior = (o: OpcaoParcelas) => { const m = mesesCom(o).reduce((x, y) => (y.livre < x.livre ? y : x)); return `${mesLongo(ctx.atual, m.key)} fica ${m.livre < 0 ? `${money(-m.livre)} no vermelho` : `com só ${money(m.livre)}`}`; };
  const guardando = !cabemAsParcelas && mesesDela.every((m) => m.fecha);
  // a parcela só sai do que ela guardaria se for menor que isso. Maior, ela deixa de guardar, e o que sobra é o do mês mais fraco
  const saiDoGuardado = mesesDela.every((m) => opcao.parcela <= m.guarda + 0.004), sobraNoPior = Math.min(...mesesDela.map((m) => m.livre));
  // "por mês" só quando é assim em todos: um mês apertado (o do seguro do carro) é dito pelo nome
  const seNaoGuardar = () => (mesesDela.every((m) => m.livre - sobraNoPior < 0.01) ? `você deixaria de guardar, e ainda sobrariam só ${money(sobraNoPior)} por mês.` : `você deixaria de guardar, e ${comoFicaOPior(opcao)}.`);
  const mesesBarras = mesesDela.map(({ rotulo, livre, apertado }) => ({ rotulo, livre, apertado }));
  const emVermelho = mesesDela.filter((m) => m.livre < 0), vermelhos = emVermelho.length;
  const pior = vermelhos ? mesLongo(ctx.atual, emVermelho.reduce((x, y) => (y.livre < x.livre ? y : x)).key) : opcao.pior.key ? mesLongo(ctx.atual, opcao.pior.key) : "";
  const depende = parcelaCabe || semFolga || pressa ? semOQueVaria(cp, opcao.parcela, opcao.n) : null;
  const soComEle = depende?.aperto === 3;
  const subParcela = maisCaro > 0.5 && cabemAsParcelas ? `por mês: sai ${money(maisCaro)} mais caro`
    : parcelaCabe || semFolga ? depende ? `por mês, ${soComEle ? "contando" : "sem contar"} com ${depende.curto}` : "por mês: cabe com folga"
    : guardando ? (saiDoGuardado ? "por mês, só guardando menos" : "por mês, sem guardar")
    : vermelhos > 1 ? (vermelhos === mesesBarras.length ? "todos os meses ficam no vermelho" : `${vermelhos} meses ficam no vermelho`)
    : `${pior} fica ${vermelhos ? "no vermelho" : "apertado"}`;

  // ── esperar o dinheiro cair: perto o bastante para valer mais que parcelar ou mexer na reserva ──
  const espera = dia && a ? daysBetween(a.hoje, dia.data) : null;
  const querParcelar = Boolean(p.vezes || p.parcelado);
  const limiteEspera = maisCaro > 0.5 ? 62 : querParcelar && parcelaCabe ? 15 : parcelaCabe || comGuardado ? 35 : 62;
  const naoEspera = pressa || !p.consumo && ((parcelaCabe && (maisCaro > 0.5 ? jaPrecisa && (espera ?? 99) > 10 : Boolean(urgente))) || (urgente === "saude" && (espera ?? 99) > 10));
  // até a primeira parcela (ou até o próximo dinheiro cair): o que entra e o que sai, com a data de cada um
  const ateOnde = a ? [a.fatura?.vence ?? null, a.movimentos.find((m) => m.valor > 0 && !m.varia && m.data > a.hoje)?.data ?? null, a.movimentos.find((m) => m.valor > 0 && m.data > a.hoje)?.data ?? null]
    .filter((x): x is string => x != null && daysBetween(a.hoje, x) <= 45).sort().at(-1) ?? null : null;
  const agendaAte = a && ateOnde ? { agenda: { titulo: `O que entra e sai até ${diaLongo(ateOnde)}`, linhas: linhasAte(a.movimentos, a.hoje, ateOnde) } } : {};
  const hojeOuEmVezes = () => pagarHoje(querParcelar ? { rotulo: `Em ${opcao.n}x agora`, valor: opcao.parcela, sub: subParcela } : null);
  if (chegou) return hojeOuEmVezes();
  // a data só existe por causa do dinheiro que pode não vir, e guardando um pouco por mês ela compra antes: vale o mês. (Com um
  // "acho que vem uns 700" aparecia uma data em fevereiro no lugar de "em janeiro": um palpite não piora a resposta)
  const pelaIncerteza = Boolean(!p.consumo && dia && a && mesW && monthKeyOf(dia.data) > mesW && !livreEm({ ...ctx, agenda: { ...a, movimentos: a.movimentos.filter((m) => !m.varia) } }).slice(1).some((t) => t.livre + (certoDesteMes(t) ? a.semGuardar ?? 0 : 0) - p.preco >= folga));
  if (!naoEspera && !pelaIncerteza && dia && a && espera != null && (negativo || (espera <= limiteEspera && !reservaCheia))) {
    if (podeHoje && esperarNaoPoupa && !negativo) return hojeOuEmVezes();
    const jaHoje = dia.data === a.hoje;
    const quando = jaHoje ? "quando cair" : diaLongo(dia.data);
    const alt = !p.consumo && (parcelaCabe || (linhaOferta && cabemAsParcelas) || querParcelar)
      ? { rotulo: `Em ${opcao.n}x agora`, valor: opcao.parcela, sub: linhaOferta || !parcelaCabe ? subParcela : "por mês, se não der para esperar" }
      : podeHoje
        ? { rotulo: "Hoje, guardando menos", valor: p.preco, sub: `${money(guardaria)} neste mês, e não ${money(pendente)}` }
      : comGuardado
        ? { rotulo: "Hoje, com o guardado", valor: p.preco, sub: `a reserva fica com ${emMeses(reservaFica / ctx.custoMes)}` }
        : { rotulo: "Sobra até lá", valor: Math.max(0, livreHojeMesmo ?? 0), sub: "já tirando as contas e o seu dia a dia" };
    const ent = dia.entrada;
    const guarda = guardaLa, naMao = cheia || (espera > 35 && ctx.guardado >= p.preco) ? faltaAntes?.porque : null;
    const sobraLa = r2(dia.livre - p.preco);
    const essencial = semEle ? semEle.soDaEntrada ?? semEle.frase : undefined;
    const porque = [
      linhaTeto,
      linhaOferta,
      soTirando,
      naMao,
      ent ? `${comMaiuscula(art(ent.nome))} ${minusc(nomeCurto(ent.nome, 26))} ${jaHoje ? "costuma cair hoje" : `cai ${ent.varia ? "perto do" : "no"} dia ${Number(ent.data.slice(8, 10))}`}${ent.varia ? `: contei só ${money(ent.valor)}${ent.previsto ? ", como você disse" : /13|d[eé]cimo/i.test(ent.nome) ? "" : ", o valor dos meses fracos"}` : ""}. Com isso, as contas ficam pagas e ${oNome} cabe.` : null,
      essencial,
      guarda > 0.004 && sobraLa < guarda ? `Nesse mês, uma parte do que você guardaria (${money(guarda)}) vai para a compra.` : null,
      linhaDia,
    ].filter((x): x is string => Boolean(x));
    return {
      cartao: {
        tipo: "comprar", tag, tom: "acento",
        veredito: jaHoje && ent ? `Espere ${art(ent.nome)} ${minusc(nomeCurto(ent.nome, 26))} cair e pague à vista.` : `Espere até ${quando} e pague à vista.`,
        lados: [{ rotulo: jaHoje ? "À vista, quando cair" : `À vista em ${quando}`, valor: p.preco, sub: guarda > 0.004 ? `restam ${money(sobraLa)}, com o que é para guardar` : `ainda sobram ${money(sobraLa)}`, forte: true }, alt],
        ...(jaHoje ? {} : { agenda: { titulo: "O que entra e sai até lá", linhas: linhasAte(a.movimentos, a.hoje, dia.data) } }),
        porque: caber(porque, 3, essencial),
        aviso: "Conta feita com as datas do seu plano. A decisão é sua.",
      },
      essencial,
      ...(jaHoje ? {} : { espere: { ate: dia.data, antes: contaComAntes(ctx, p.preco + folga, dia.data) } }),
      botoes: comVerTudo([...(jaHoje ? [] : [{ titulo: "Me lembre no dia", texto: `me lembre de comprar ${temNome(p.descricao) || !p.descricao ? oNome : p.descricao} dia ${Number(dia.data.slice(8, 10))} de ${monthName(dia.data.slice(0, 7)).toLowerCase()}` }]), ...(p.consumo ? [] : [consultor])]),
      legenda: LEGENDA,
    };
  }

  // ── com o guardado: só se a reserva estiver cheia, ou se a parcela não couber ──
  const usaOGuardado = (reserva: boolean) => reserva && (cheia || !parcelaCabe) && !(negativo && !urgente && (parcelaCabe || mesW));
  if (usaOGuardado(comGuardado)) {
    return {
      cartao: {
        tipo: "comprar", tag, tom: "bom", veredito: "Compre à vista, com o guardado.",
        lados: [
          { rotulo: "À vista agora", valor: p.preco, sub: "sai do guardado", forte: true },
          { rotulo: "Reserva depois", valor: reservaFica, sub: `${emMeses(reservaFica / ctx.custoMes)} de contas` },
        ],
        porque: [
          reservaCheia ? "Sua reserva continua completa depois da compra." : "Sua reserva continua acima de um mês de contas.",
          ...(!parcelaCabe && pior ? [`Parcelando em ${opcao.n}x, ${pior} fica apertado.`] : []),
          "Peça desconto por pagar à vista: se vier, melhor ainda.",
        ],
        aviso: AVISO_PLANO,
      },
      botoes: comVerTudo([consultor, anotar]),
      legenda: LEGENDA,
    };
  }

  if (podeHoje && !negativo && (!parcelaCabe || p.soVista)) return pagarHoje();

  const porque: string[] = [];
  if (linhaTeto) porque.push(linhaTeto);
  if (linhaOferta) porque.push(linhaOferta);
  const ultimo = mesLongo(ctx.atual, addMonths(cp.atual, opcao.n));
  let veredito: string;
  let teto = 0;
  // sem poder esperar e sem parcela que caiba, o guardado ainda paga, mesmo deixando a reserva curta
  const quaseSoGuardado = pressa && !parcelaCabe && vermelhos > 0 && reservaFica >= 0, soGuardado = quaseSoGuardado && !faltaAntes;
  // nada paga agora, mas cabe no livre do mês: o dinheiro ainda vai cair, e é por ele que se espera
  if (soQuandoCair && vermelhos > 0 && !soGuardado) return soQuandoCair();
  // era com o guardado, e só não é porque falta para uma conta antes de o dinheiro cair
  const naMao = faltaAntes && (usaOGuardado(reservaBoa) || quaseSoGuardado) ? faltaAntes.porque : null;
  // "e à vista?": a resposta é quando dá, mesmo que a parcela caiba
  const soVista = Boolean(p.soVista && mesW);
  let essencial: string | undefined;
  if (soVista) {
    veredito = `À vista, dá em ${nomeW}.`;
    porque.push(precisa <= 0.004 ? "O livre de hoje já cobre, mas fica sem folga para o dia\u00a0a\u00a0dia: virando o mês, pesa menos." : `${w === 1 ? `Falta separar ${money(porMes)}` : `Separando ${desigual ? "em média " : ""}${money(porMes)} por mês`}, e você paga sem parcela.`);
  } else if (parcelaCabe) {
    // com o livre negativo, primeiro o dinheiro cai (o que não pode esperar vai na parcela agora)
    const cai = negativo ? a?.movimentos.find((m) => m.valor > 0 && !m.varia && m.data > a.hoje)?.data : undefined;
    veredito = negativo && !urgente ? `Espere ${cai ? `até ${diaLongo(cai)}` : "o dinheiro cair"} e parcele em ${opcao.n}x.`
      : negativo && p.oferta ? `Vá de ${opcao.n}x de ${money(opcao.parcela)}.`
      : emMais && p.vezes ? `Em ${p.vezes}x aperta. Em ${opcao.n}x cabe, se for sem juros.` : p.oferta ? `Vá de ${opcao.n}x de ${money(opcao.parcela)}: cabe.` : `Parcele em ${opcao.n}x, se for sem juros.`;
    porque.push(`A parcela de ${money(opcao.parcela)} cabe em todos os meses até ${ultimo}.${a?.fatura ? ` A primeira cai na fatura do ${a.fatura.cartao}, dia ${diaLongo(a.fatura.vence)}.` : ""}`);
    const fimEm = (n: number) => mesLongo(ctx.atual, addMonths(cp.atual, n));
    if (certas && !p.vezes) {
      const linha = porQueEssasVezes(opcao, certas.todas, fimEm, soComEle ? undefined : (o) => soComOQueVaria(cp, o));
      if (linha) porque.push(linha);
    } else if (doApp?.melhor?.folgado && doApp.melhor.n < opcao.n && !emMais) porque.push(`Em ${doApp.melhor.n}x também cabe: ${money(doApp.melhor.parcela)} por mês, e acaba em ${fimEm(doApp.melhor.n)}.`);
    if (depende) porque.push(essencial = soComEle ? `Num mês sem ${depende.nome}, ela aperta: guarde um pouco nos meses bons.` : depende.aindaCabe);
    if (!p.oferta && !pressa) porque.push(comGuardado ? "Assim você não mexe na sua reserva." : mesW ? `Com juros não compensa: aí guarde até ${nomeW} e pague à vista.` : "Com juros não compensa: aí é melhor esperar.");
  } else if (urgente === "saude") {
    // dente, óculos, exame: não é para deixar para depois. O jeito que pesa menos, e onde segurar
    veredito = "Saúde vem primeiro: vá na menor parcela.";
    porque.push(`Em ${opcao.n}x sem juros são ${money(opcao.parcela)} por mês: ${comoFicaOPior(opcao)}, e é aí que você precisa segurar.`);
    porque.push("Vale perguntar o preço em mais de um lugar e pedir desconto à vista.");
  } else if (pressa) {
    // quebrou, foi roubado, é urgente: como comprar já, e o que aperta
    const m = mesesDela.reduce((x, y) => (y.livre < x.livre ? y : x)), mes = mesLongo(ctx.atual, m.key);
    const emVezes = `Em ${opcao.n}x${maisCaro > 0.5 ? "" : " sem juros"} são ${money(opcao.parcela)} por mês`, nasVezesDela = p.vezes && !p.oferta && p.vezes !== opcao.n ? `Em ${p.vezes}x não dá. ` : "";
    if (m.livre < 0) {
      veredito = soGuardado ? "Parcelado não cabe. O que cobre agora é o guardado." : `Agora não cabe, nem em ${opcao.n}x.`;
      porque.push(`${emVezes}, e a conta não fecha: em ${mes}, ${-m.livre < 1.995 ? "falta" : "faltam"} ${money(-m.livre)}.`);
      porque.push(soGuardado ? `Pagando à vista, a reserva fica com ${money(reservaFica)}: menos de um mês de contas.` : QUEBROU.test(fold(p.frase ?? "")) ? "Compare o conserto antes: costuma sair bem menos que uma nova." : "Vale procurar um preço menor, ou um usado.");
    } else {
      // guardando menos cabe, mas o mês mais fraco pode ficar sem folga nenhuma: aí aperta, igual para quem não guarda
      const cabeGuardando = guardando && m.livre >= folga;
      veredito = nasVezesDela + (cabeGuardando ? `Compre em ${opcao.n}x: cabe, se você ${saiDoGuardado ? "guardar menos" : "deixar de guardar"}.` : `Compre em ${opcao.n}x, mas aperta.`);
      porque.push(cabeGuardando ? saiDoGuardado ? `${emVezes}: você guardaria isso a menos, até ${ultimo}.` : `${emVezes}: até ${ultimo}, ${seNaoGuardar()}` : `${emVezes}: ${guardando ? "mesmo sem guardar nada, " : ""}${comoFicaOPior(opcao)}, e é aí que você precisa segurar.`);
      if (depende) porque.push(essencial = depende.aindaCabe);
    }
  } else if (mesW) {
    veredito = `Agora aperta. O melhor é em ${nomeW}, à vista.`;
    if (semFolga && depende) porque.push(`Em ${opcao.n}x são ${money(opcao.parcela)}: num mês sem ${depende.nome}, não sobra folga nenhuma.`);
    else if (guardando) porque.push(sobraNoPior < folga ? `Em ${opcao.n}x aperta: mesmo sem guardar nada, ${comoFicaOPior(opcao)}.` : saiDoGuardado ? `Em ${opcao.n}x também dá, mas você guardaria ${money(opcao.parcela)} a menos por mês até ${ultimo}.` : `Em ${opcao.n}x também dá, mas até ${ultimo} ${seNaoGuardar()}`);
    else if (vermelhos > 1) porque.push(`Com a parcela de ${money(opcao.parcela)}, ${vermelhos === mesesBarras.length ? "todos os meses ficam" : `${vermelhos} meses ficam`} no vermelho.`);
    else if (opcao.pior.motivo) porque.push(`${comMaiuscula(pior)} já tem ${opcao.pior.motivo}.`);
    porque.push(precisa <= 0.004 ? `O livre de hoje já cobre, mas fica sem folga para o dia\u00a0a\u00a0dia: em ${nomeW}, pesa menos.` : `Separando ${desigual ? "em média " : ""}${money(porMes)} por mês, você compra em ${nomeW} sem parcela e sem juros.`);
  } else {
    veredito = "Agora não cabe, nem parcelado.";
    // até quanto caberia em 10 vezes, com folga em todos os meses
    teto = Math.floor(Math.min(...Array.from({ length: 10 }, (_, k) => { const m = mesDo(ctx, k + 1); return m.sobra - reservaDoMes(ctx, m); })) / 10) * 100;
    porque.push("Nem guardando o que sobra dá para juntar esse valor em 12 meses.");
    porque.push(teto >= 100 ? `Hoje caberia algo de até uns ${money(teto)}, em 10x sem juros.` : ctx.meses.some((m, k) => k > 0 && m.parcelas < ctx.meses[k - 1].parcelas - 0.5) ? "Vale esperar uma parcela acabar ou procurar um preço menor." : "Vale procurar um preço menor ou esperar uma promoção.");
    // a casa precisa: em vez de "não", o jeito que pesa menos
    if (urgente) {
      const maior = testarParcelas(p.preco, VEZES_SEM_PERGUNTAR, cc);
      veredito = "Aperta. Se não dá para ficar sem, vá na menor parcela.";
      porque.splice(0, porque.length, `Em 12x sem juros são ${money(maior.parcela)} por mês: ${comoFicaOPior(maior)}, e é aí que você precisa segurar.`, "Compare o conserto antes: costuma sair bem menos que uma nova.");
    }
  }
  if (varia && (soVista || (!parcelaCabe && !pressa && urgente !== "saude"))) porque.push(essencial = `Conta com ${varia.nome}: sem ${varia.ela}, ${wCerto ? `só em ${mesLongo(ctx.atual, addMonths(ctx.atual, wCerto))}` : "não dá para juntar em 12 meses"}.`);
  if (linhaDia && !pressa) porque.push(linhaDia);
  // e, por último, quando daria à vista, só com o dinheiro que é certo
  const naData = dia && !semEle && (!wCerto || monthKeyOf(dia.data) <= addMonths(ctx.atual, wCerto)) ? diaLongo(dia.data) : wCerto ? mesLongo(ctx.atual, addMonths(ctx.atual, wCerto)) : null;
  const seDer = pressa && !soVista && naData ? `Se der para esperar, à vista em ${naData}.` : null, fim = naMao ?? seDer, cabem = "agenda" in agendaAte && !essencial && !naMao ? 2 : 3;
  const parcelaJa = !soVista && (parcelaCabe || urgente === "saude" || (pressa && !vermelhos));
  const lados = soGuardado ? [
    { rotulo: "À vista agora", valor: p.preco, sub: "sai do guardado", forte: true },
    { rotulo: `Em ${opcao.n}x agora`, valor: opcao.parcela, sub: subParcela },
  ] : [
    ...(mesW ? [{ rotulo: `À vista em ${nomeW}`, valor: p.preco, sub: precisa <= 0.004 ? "com o que já está livre" : `${w === 1 ? `separando ${money(porMes)}` : `guardando ${desigual ? "em média " : ""}${money(porMes)} por mês`}${varia && parcelaJa ? `, contando com ${varia.curto}` : ""}`, forte: !parcelaJa }] : []),
    { rotulo: `Em ${opcao.n}x${negativo && !urgente && parcelaCabe ? "" : " agora"}`, valor: opcao.parcela, sub: subParcela, ...(parcelaJa ? { forte: true } : {}) },
  ];
  if (parcelaJa) lados.reverse();
  // o mês de pagar à vista também é uma data combinada: vale a partir do dia em que o dinheiro dele cai
  const diaDoMesW = mesW && !parcelaJa ? a?.movimentos.find((m) => m.valor > 0 && !m.varia && m.data.startsWith(mesW))?.data : null;
  const botoes: BotaoConversa[] = [];
  if (parcelaJa) {
    botoes.push({ titulo: `Parcelei em ${opcao.n}x`, texto: `comprei ${p.descricao ? minusc(p.descricao) : "compra"} ${reais(r2(p.preco + maisCaro))} em ${opcao.n}x no cartão` });
  } else if (mesW && w > 1) {
    // já no mês que vem: o livre de hoje quase paga, não precisa de meta
    const t = `Guardar até ${monthName(mesW).toLowerCase()}`;
    botoes.push({ titulo: t.length <= 20 ? t : `Meta até ${monthName(mesW).toLowerCase()}`, texto: pedidoCriarMeta(coisa, p.preco, mesW, ctx.atual) });
  } else if (botaoDe("meta")) botoes.push(botaoDe("meta")!);
  botoes.push(consultor);
  return {
    cartao: {
      tipo: "comprar", tag, tom: parcelaCabe ? "bom" : pressa && vermelhos ? "atencao" : mesW || pressa ? "acento" : "atencao", veredito,
      lados,
      ...agendaAte,
      meses: mesesBarras,
      mesesRotulo: `Livre nos próximos meses, em ${opcao.n}x${guardando ? ", guardando menos" : " com a compra"}`,
      porque: fim ? [...caber(porque, cabem - 1, essencial), fim] : caber(porque, cabem, essencial),
      aviso: AVISO_PLANO,
    },
    botoes: comVerTudo(botoes),
    legenda: LEGENDA,
    essencial: essencial ?? naMao ?? undefined,
    ...(diaDoMesW ? { espere: { ate: diaDoMesW, antes: contaComAntes(ctx, p.preco + folga, diaDoMesW) } } : {}),
  };
}

/** "dá para assumir uma parcela de 600 de carro?", "consigo pagar um curso de 250 por mês?": o valor é de todo mês. */
function possoAssumir(p: PedidoCompra, ctx: ContextoCoord): Resposta {
  const n = p.vezes ?? 12;
  const olha = Math.min(12, n);
  const dd = ctx.agenda?.diaADia ?? null;
  const ms = Array.from({ length: olha }, (_, k) => mesDo(ctx, k + 1));
  const depois = ms.map((m) => ({ m, livre: r2(m.sobra - p.preco), precisa: reservaDoMes(ctx, m) }));
  const ruins = depois.filter((x) => x.livre < 0);
  const apertados = depois.filter((x) => x.livre < x.precisa);
  const pior = depois.reduce((a, b) => (b.livre - b.precisa < a.livre - a.precisa ? b : a), depois[0]);
  // a renda de um mês comum: o mês do 13º ou da participação não serve de medida
  const renda = Math.max(1, ms.map((m) => m.renda).sort((x, y) => x - y)[Math.floor((ms.length - 1) / 2)] ?? 0);
  const emParcelas = Math.max(...ms.map((m) => m.parcelas)) + p.preco;
  const pesa = emParcelas / renda > 0.3;
  // até quanto caberia por mês, com folga em todos os meses
  // com o que o plano separa para guardar, cabe? A pessoa escolhe guardar menos
  // (com a folga de costume não dá, com a menor pode dar: "não cabe" é só quando nem assim)
  const comFolga = (f: (x: (typeof depois)[number]) => number) => Math.floor(Math.min(...depois.map((x) => x.livre + x.m.guardar - f(x))) / 10) * 10;
  const guardaria = comFolga((x) => x.precisa) >= 0 ? comFolga((x) => x.precisa) : comFolga((x) => Math.max(folgaMinima(x.m), dd ?? 0));
  const guardarHoje = Math.min(...ms.map((m) => m.guardar));
  const menos = apertados.length > 0 && !pesa && guardarHoje > 0.004 && guardaria >= 0;
  const cabeAte = Math.max(0, Math.floor(Math.min(...depois.map((x) => x.m.sobra - x.precisa)) / 10) * 10);
  const tag = `Cabe por mês?${p.descricao ? ` · ${nomeCurto(p.descricao)}` : ""}`;
  const nomePior = pior ? mesLongo(ctx.atual, pior.m.key) : "";
  const veredito = !apertados.length && !pesa ? `Cabe: ${money(p.preco)} por mês.`
    : !apertados.length ? "Cabe, mas pesa na sua renda."
    : menos ? "Cabe, se você guardar menos."
    : ruins.length ? (ruins.length > olha / 2 ? "Hoje não cabe no seu mês." : `Não cabe em ${nomePior}.`)
    : apertados.length > olha / 2 ? "Fica apertado quase todo mês." : `Cabe, mas ${nomePior} fica apertado.`;
  const porque: string[] = [];
  if (pesa) porque.push(`Com ela, as parcelas levariam ${Math.round((emParcelas / renda) * 100)}% do que você ganha. O saudável é até 30%.`);
  if (menos) porque.push(`Hoje o plano separa ${money(guardarHoje)} por mês para guardar. Com essa conta, ${guardaria >= 10 ? `daria para guardar uns ${money(guardaria)}` : "não sobraria nada para guardar"}.`);
  else if (apertados.length) porque.push(cabeAte >= 50 ? `Com folga em todos os meses, caberia até uns ${money(cabeAte)} por mês.` : `Hoje não sobra espaço para uma conta nova.${ctx.meses.some((m, k) => k > 0 && m.parcelas < ctx.meses[k - 1].parcelas - 0.5) ? " Vale esperar uma parcela acabar." : ""}`);
  if (pior?.m.motivo && apertados.length) porque.push(`${comMaiuscula(nomePior)} já tem ${pior.m.motivo}.`);
  const essencial = apertados.length && !menos ? undefined : semOQueVaria(ctx, p.preco, olha)?.frase;
  if (essencial) porque.push(essencial);
  // financiamento longo: o que mais pesa é o total, e ninguém soma
  if (p.vezes && p.vezes >= 13) porque.splice(Math.min(1, porque.length), 0, `No fim, ${p.vezes}x de ${money(p.preco)} são ${money(r2(p.vezes * p.preco))}${p.custa && p.vezes * p.preco > p.custa * 1.02 ? `: ${money(r2(p.vezes * p.preco - p.custa))} a mais que o preço à vista` : ""}.`);
  if (dd) porque.push(`Já contei uns ${money(Math.round(dd / 10) * 10)} por mês do seu dia a dia.`);
  if (!porque.length) porque.push("Cabe em todos os meses que eu consigo ver, com folga.");
  if (porque.length < 3 && /\b(?:carro|moto|veiculo|apartamento|ap|casa)\b/i.test(p.descricao)) porque.push("Some também o que vem junto: seguro, imposto e manutenção.");
  const minha = pior ?? { m: ms[0], livre: 0, precisa: 0 };
  return {
    cartao: {
      tipo: "comprar", tag, tom: !apertados.length && !pesa ? "bom" : menos ? "acento" : "atencao", veredito,
      lados: [
        { rotulo: `Livre em ${nomePior}`, valor: r2(minha.m.sobra), sub: "o mês mais apertado" },
        menos ? { rotulo: "Guardar por mês", valor: Math.max(0, guardaria), sub: `em vez de ${money(guardarHoje)}`, forte: true } : { rotulo: "Com essa conta", valor: minha.livre, sub: "é o que sobra nele", forte: true },
      ],
      ...(menos ? {} : { meses: depois.map((x) => ({ rotulo: x.m.rotulo, livre: x.livre, apertado: x.livre < x.precisa })), mesesRotulo: `Livre nos próximos meses, pagando mais ${money(p.preco)}` }),
      porque: caber(porque, 3, essencial),
      aviso: AVISO_PLANO,
    },
    essencial,
    botoes: comVerTudo([{ titulo: "Anotar essa conta", texto: `${p.descricao ? minusc(p.descricao) : "parcela"} ${reais(p.preco)} todo dia 10` }]),
    legenda: LEGENDA,
  };
}
