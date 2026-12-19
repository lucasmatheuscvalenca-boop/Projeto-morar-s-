// Uma economia achada por mês: com o que a pessoa já anotou (ou mandou de extrato), o app acha o dinheiro que
// escapou sem precisar: juros, multa e atraso, tarifa do banco, anuidade e IOF. No começo do mês, um cartão no Mês
// mostra o achado do mês anterior com o "como evitar"; o Resumo soma o ano, junto com as assinaturas canceladas;
// e o fechamento da primeira sexta do mês no WhatsApp ganha uma linha.
import { addMonths, monthName } from "./dates";
import type { BillView, Computed } from "./finance";
import { money, r2 } from "./money";
import { fold } from "./text";

export type TipoAchado = "juros" | "multa" | "tarifa" | "anuidade" | "iof";

export const ROTULO_ACHADO: Record<TipoAchado, string> = {
  juros: "Juros",
  multa: "Multa e atraso",
  tarifa: "Tarifa do banco",
  anuidade: "Anuidade do cartão",
  iof: "IOF",
};

/** Duas linhas, sem jargão: o que fazer para não pagar de novo. */
export const COMO_EVITAR: Record<TipoAchado, string> = {
  juros: "Pagar a fatura inteira até o vencimento evita os juros do cartão, os mais caros do mercado. Se não der, compare antes de parcelar: o app mostra quanto sai cada jeito.",
  multa: "O app avisa no dia do vencimento, com o código do boleto pronto para copiar. Débito automático nas contas de todo mês também evita atraso.",
  tarifa: "Todo banco é obrigado a oferecer os serviços essenciais da conta sem tarifa (regra do Banco Central). É só pedir para trocar o pacote.",
  anuidade: "Peça a isenção: muitos bancos tiram a anuidade quando você pede ou quando gasta um mínimo no mês. Também há cartões sem anuidade.",
  iof: "O IOF vem de compra em outra moeda e dos juros do cartão. Pagando a fatura inteira, some a parte dos juros.",
};

// a ordem importa: "juros de atraso" é multa; "IOF do rotativo" é IOF
const REGRAS: [TipoAchado, RegExp][] = [
  ["anuidade", /\banuidade\b/],
  ["iof", /\biof\b/],
  ["multa", /\b(multa|mora|juros? (de |por )?atraso|encargos? (de |por )?atraso)\b/],
  ["juros", /\b(juros?|rotativo|encargos?|financiamento (da |de )?fatura)\b/],
  ["tarifa", /\b(tarifas?|tar|cesta (de )?servicos?|pacote (de )?servicos?|manutencao (da |de )?conta|taxa (de )?manutencao)\b/],
];
/** Parecem, mas não são dinheiro que escapou do banco: multa de trânsito, rescisão, rendimento, estorno. */
const FORA = /\b(transito|detran|infracao|radar|rescis\w*|recebid\w*|rendimentos?|estorno|devolucao|cashback|reembolso)\b/;

/** O tipo do achado pelo nome do gasto (ou null). */
export function tipoDoAchado(nome: string): TipoAchado | null {
  const t = fold(nome).replace(/[*.\-_/]/g, " ");
  if (FORA.test(t)) return null;
  for (const [tipo, re] of REGRAS) if (re.test(t)) return tipo;
  return null;
}

export interface Achado {
  tipo: TipoAchado;
  nome: string;
  valor: number;
}

export interface GrupoAchado {
  tipo: TipoAchado;
  rotulo: string;
  valor: number;
  quantos: number;
}

export interface EconomiaDoMes {
  mes: string;
  total: number;
  grupos: GrupoAchado[];
}

const gastosDoMes = (c: Computed, mes: string): BillView[] => {
  const m = c.months.find((x) => x.key === mes);
  if (!m) return [];
  return [...m.avulsas.filter((b) => !b.fatura && !b.repasse), ...m.comprasCartao.filter((b) => !b.repasse)];
};

/** Os achados de um mês: cada gasto que é juros, multa, tarifa, anuidade ou IOF. */
export function achadosDoMes(c: Computed, mes: string): Achado[] {
  const out: Achado[] = [];
  for (const b of gastosDoMes(c, mes)) {
    if (!(b.valor > 0.004)) continue;
    const tipo = tipoDoAchado(b.conta);
    if (tipo) out.push({ tipo, nome: b.conta, valor: b.valor });
  }
  return out;
}

/** O achado do mês, juntado por tipo (o maior primeiro); null quando não achou nada. */
export function economiaDoMes(c: Computed, mes: string): EconomiaDoMes | null {
  const lista = achadosDoMes(c, mes);
  if (!lista.length) return null;
  const por = new Map<TipoAchado, GrupoAchado>();
  for (const a of lista) {
    const g = por.get(a.tipo) ?? { tipo: a.tipo, rotulo: ROTULO_ACHADO[a.tipo], valor: 0, quantos: 0 };
    g.valor = r2(g.valor + a.valor);
    g.quantos += 1;
    por.set(a.tipo, g);
  }
  const grupos = [...por.values()].sort((a, b) => b.valor - a.valor);
  return { mes, total: r2(grupos.reduce((s, g) => s + g.valor, 0)), grupos };
}

/** "Juros R$ 62,40 e tarifa do banco R$ 24,00" */
export function fraseDoAchado(e: EconomiaDoMes): string {
  const partes = e.grupos.map((g, i) => `${i === 0 ? g.rotulo : g.rotulo.charAt(0).toLowerCase() + g.rotulo.slice(1)} ${money(g.valor)}`);
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}` : partes[0];
}

/** O cartão do Mês: só nos primeiros 10 dias, com o achado do mês anterior que a pessoa ainda não dispensou. */
export function achadoParaMostrar(c: Computed, hoje: string, dispensados: readonly string[]): EconomiaDoMes | null {
  if (Number(hoje.slice(8, 10)) > 10) return null;
  const anterior = addMonths(hoje.slice(0, 7), -1);
  if (dispensados.includes(chaveDoAchado(anterior))) return null;
  return economiaDoMes(c, anterior);
}

export const chaveDoAchado = (mes: string) => `economia:${mes}`;

/** A linha do fechamento da semana no WhatsApp (na primeira sexta do mês). */
export function linhaDoAchado(e: EconomiaDoMes): string {
  const g = e.grupos[0];
  const dica = COMO_EVITAR[g.tipo].split(". ")[0].replace(/\.$/, "");
  return `🔎 Dinheiro que escapou em ${monthName(e.mes).toLowerCase()}: *${money(e.total)}* (${fraseDoAchado(e).replace(/^./, (x) => x.toLowerCase())}). ${dica}.`;
}

export interface Cancelada {
  status: "uso" | "cancelei";
  em: string;
  valor?: number;
}

/** No Resumo, as fontes juntam o que é parecido (tarifa e anuidade, como no extrato do banco). */
const FONTE: Record<TipoAchado, string> = {
  juros: "Juros e atraso",
  multa: "Juros e atraso",
  tarifa: "Tarifas e anuidade",
  anuidade: "Tarifas e anuidade",
  iof: "IOF",
};

export interface FonteDoAno {
  rotulo: string;
  valor: number;
  meses: number;
  /** o tipo que mais pesou (para o "como evitar") */
  tipo: TipoAchado;
  /** os maiores gastos achados, para a pessoa ver o que foi */
  itens: { nome: string; mes: string; valor: number }[];
}

export interface EconomiaDoAno {
  ano: string;
  /** o dinheiro que escapou no ano (juros, multa, tarifa, anuidade, IOF) */
  total: number;
  /** de janeiro a dezembro (os meses que ainda não chegaram ficam em 0) */
  porMes: { mes: string; valor: number }[];
  /** de onde escapou, o maior primeiro */
  fontes: FonteDoAno[];
  /** as assinaturas canceladas pelo app: o que deixou de sair (essa, sim, é economia) */
  canceladas: { valor: number; meses: number } | null;
}

/**
 * O ano até o mês de hoje: o dinheiro que escapou em cada mês e, à parte, das assinaturas canceladas pelo app, o valor
 * de cada mês depois de cancelar (o dinheiro que deixou de sair). No Resumo, "Dinheiro que escapou" (escolha de 19/12:
 * "Economia achada" com o número verde parecia dinheiro guardado).
 */
export function economiaDoAno(c: Computed, hoje: string, respostas: Record<string, Cancelada> = {}): EconomiaDoAno | null {
  const ano = hoje.slice(0, 4);
  const mesHoje = hoje.slice(0, 7);
  const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, "0")}`);
  const porMes = meses.map((mes) => ({ mes, valor: 0 }));
  type Junta = { rotulo: string; valor: number; meses: Set<string>; porTipo: Map<TipoAchado, number>; itens: { nome: string; mes: string; valor: number }[] };
  const fontes = new Map<string, Junta>();
  for (const mes of meses) {
    if (mes > mesHoje) break;
    for (const a of achadosDoMes(c, mes)) {
      const rotulo = FONTE[a.tipo];
      const f: Junta = fontes.get(rotulo) ?? { rotulo, valor: 0, meses: new Set<string>(), porTipo: new Map(), itens: [] };
      f.valor = r2(f.valor + a.valor);
      f.meses.add(mes);
      f.porTipo.set(a.tipo, r2((f.porTipo.get(a.tipo) ?? 0) + a.valor));
      f.itens.push({ nome: a.nome, mes, valor: a.valor });
      fontes.set(rotulo, f);
      const pm = porMes.find((x) => x.mes === mes)!;
      pm.valor = r2(pm.valor + a.valor);
    }
  }
  let cancelado = 0;
  const mesesCancelados = new Set<string>();
  for (const [chave, r] of Object.entries(respostas)) {
    if (!chave.startsWith("a:") || r.status !== "cancelei" || !(Number(r.valor) > 0)) continue;
    const desde = r.em.slice(0, 7);
    for (const mes of meses) {
      if (mes > desde && mes <= mesHoje) {
        cancelado = r2(cancelado + Number(r.valor));
        mesesCancelados.add(mes);
      }
    }
  }
  const lista: FonteDoAno[] = [...fontes.values()]
    .map((f) => ({
      rotulo: f.rotulo,
      valor: f.valor,
      meses: f.meses.size,
      tipo: [...f.porTipo.entries()].sort((a, b) => b[1] - a[1])[0][0],
      itens: f.itens.sort((a, b) => b.valor - a.valor).slice(0, 3),
    }))
    .sort((a, b) => b.valor - a.valor);
  const total = r2(lista.reduce((s, f) => s + f.valor, 0));
  const canceladas = cancelado > 0.004 ? { valor: cancelado, meses: mesesCancelados.size } : null;
  return total > 0.004 || canceladas ? { ano, total, porMes, fontes: lista, canceladas } : null;
}
