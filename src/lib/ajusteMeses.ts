// Ajuste dos meses: o dinheiro passa a contar no mês em que cai na conta.
// O fixo de um mês cai dia 1 do mês seguinte e as comissões das vendas caem dia 15 do mês seguinte,
// e as contas são pagas com esse dinheiro. Então o que estava em outubro (vindo da planilha) é de novembro,
// o de novembro é de dezembro, e assim por diante. Uma função só: a mesma faz a prévia (numa cópia) e aplica.
import { addMonths, diaLocal, monthDiff, monthKeyOf } from "./dates";
import { categorizar } from "./categorias";
import type { Bill, Income, Recurring } from "./finance";
import { money } from "./money";
import type { Doc } from "./store";
import { fold } from "./text";

/** Até quando vai a parcela do telefone. */
export const FIM_TELEFONE = "2027-02";
export const VALOR_TELEFONE = 1000;
export const VALOR_CASA = 205;
export const DIA_CARTAO = 1;
export const DIA_CASA = 15;
export const DIA_CONTAS = 3;

export interface ItemMovido { nome: string; valor: number; fixo?: boolean }
export interface MesMovido { de: string; para: string; ganhos: ItemMovido[]; contas: ItemMovido[]; guardado: number | null }
export interface Alteracao { nome: string; antes: string; depois: string }

export interface RelatorioAjuste {
  meses: MesMovido[];
  fixas: Alteracao[];
  telefone: Alteracao | null;
  casa: Alteracao[];
  cartao: Alteracao[];
  avisos: string[];
}

export interface AjusteMesesInfo {
  aplicadoEm?: string;
  desfeitoEm?: string;
  /** Cópia do que mudou, para poder desfazer. */
  antes?: Pick<Doc, "months" | "incomes" | "recurring" | "recurringPaid" | "bills" | "actions"> & { cartao: Doc["settings"]["cartao"] };
}

const curto = (key: string) => {
  const nomes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const [y, m] = key.split("-");
  return `${nomes[Number(m) - 1]}/${y.slice(2)}`;
};

const ganhoDe = (i: Income, taxa: number) => (i.ganhoManual != null ? i.ganhoManual : i.valorSistema != null ? Math.round(i.valorSistema * taxa * 100) / 100 : 0);
const ehCartao = (x: { conta: string; categoria?: string | null }) => x.categoria === "Fatura do cartão" || categorizar(x.conta) === "Fatura do cartão";
const ehTelefone = (conta: string) => {
  const f = fold(conta);
  return /\b(telefone|celular|iphone|aparelho)\b/.test(f) && !/\b(chip|plano|internet|conta)\b/.test(f);
};
const perto = (v: number, alvo: number) => Math.abs(v - alvo) < 0.995;
const fimParcela = (r: Recurring) => (r.parcelas != null ? addMonths(r.inicio.slice(0, 7), r.parcelas - 1) : null);
const descParcela = (r: Recurring) => `${money(r.valor)}${r.parcelas != null ? ` · ${r.parcelas}x, até ${curto(fimParcela(r) as string)}` : " · todo mês"}`;
const descDia = (dia: number | null) => (dia ? `dia ${dia}` : "sem dia");

/** Conta da planilha (ou lançada para outro mês) que segue o mês da planilha e por isso também anda um mês. */
function contaDaPlanilha(b: Bill): boolean {
  if (b.origem === "planilha") return true;
  if (!b.createdAt) return false;
  // lançada pelo app para um mês diferente do dia em que foi lançada (ex.: preencher outubro em novembro)
  return b.month !== monthKeyOf(diaLocal(b.createdAt));
}

/** Aplica o ajuste no documento (use numa cópia para a prévia) e devolve o relatório do que mudou. */
export function aplicarAjusteMeses(d: Doc): RelatorioAjuste {
  const taxa = d.settings.taxaComissao;
  const rel: RelatorioAjuste = { meses: [], fixas: [], telefone: null, casa: [], cartao: [], avisos: [] };
  const porMes = new Map<string, MesMovido>();
  const mes = (k: string) => {
    let m = porMes.get(k);
    if (!m) {
      m = { de: k, para: addMonths(k, 1), ganhos: [], contas: [], guardado: null };
      porMes.set(k, m);
    }
    return m;
  };

  // 1) Meses (com o guardado) e ganhos: tudo anda um mês
  for (const row of d.months) {
    if (row.guardado != null && row.guardado > 0) mes(row.key).guardado = row.guardado;
    row.key = addMonths(row.key, 1);
  }
  for (const i of d.incomes) {
    if (!i.auto) {
      const v = ganhoDe(i, taxa);
      if (v > 0) mes(i.month).ganhos.push({ nome: i.descricao, valor: v, fixo: i.tipo === "Fixo" });
    }
    i.month = addMonths(i.month, 1);
  }

  // 2) Contas da planilha andam um mês; gastos lançados no dia a dia ficam onde estão
  const movidas: Bill[] = [];
  for (const b of d.bills) {
    if (!contaDaPlanilha(b)) continue;
    mes(b.month).contas.push({ nome: b.conta, valor: b.valor });
    b.month = addMonths(b.month, 1);
    movidas.push(b);
  }

  // a parcela do telefone, descrita como estava antes de andar o mês
  const tels = d.recurring.filter((r) => ehTelefone(r.conta));
  const tel = tels.find((r) => r.parcelas != null || r.tipo === "Parcela") ?? tels[0];
  const telAntes = tel ? descParcela(tel) : "";

  // 3) Contas fixas e parcelas: começam um mês depois; o "pago" anda junto
  for (const r of d.recurring) {
    const antes = r.inicio;
    r.inicio = `${addMonths(antes.slice(0, 7), 1)}${antes.slice(7) || "-01"}`;
  }
  for (const p of d.recurringPaid) p.month = addMonths(p.month, 1);

  // 4) Vencimentos: cartão dia 1, casa do Ano Novo dia 15, o resto até dia 3
  const casaRec = d.recurring.filter((r) => perto(r.valor, VALOR_CASA));
  // contas da planilha de R$ 205, ou lançadas no app com "casa" no nome
  const casaBills = [...movidas.filter((b) => perto(b.valor, VALOR_CASA)), ...d.bills.filter((b) => !movidas.includes(b) && perto(b.valor, VALOR_CASA) && fold(b.conta).includes("casa"))];
  const preferCasa = <T extends { conta: string }>(l: T[]) => (l.some((x) => fold(x.conta).includes("casa")) ? l.filter((x) => fold(x.conta).includes("casa")) : l);
  const casas = new Set<object>([...preferCasa(casaRec), ...preferCasa(casaBills)]);

  for (const r of d.recurring) {
    const diaAntes = r.dia;
    if (casas.has(r)) {
      r.dia = DIA_CASA;
      const catAntes = r.categoria ?? categorizar(r.conta);
      r.categoria = "Viagem";
      rel.casa.push({ nome: r.conta, antes: `${descDia(diaAntes)} · ${catAntes}`, depois: `dia ${DIA_CASA} · Viagem` });
    } else if (ehCartao(r)) {
      r.dia = DIA_CARTAO;
      rel.cartao.push({ nome: r.conta, antes: descDia(diaAntes), depois: `dia ${DIA_CARTAO}` });
    } else {
      r.dia = DIA_CONTAS;
      if (diaAntes !== DIA_CONTAS) rel.fixas.push({ nome: r.conta, antes: descDia(diaAntes), depois: `dia ${DIA_CONTAS}` });
    }
  }
  let casaContas = 0;
  let cartaoContas = 0;
  for (const b of casaBills) {
    if (!casas.has(b)) continue;
    b.dia = DIA_CASA;
    b.categoria = "Viagem";
    casaContas++;
  }
  for (const b of movidas) {
    if (casas.has(b)) continue;
    if (ehCartao(b)) {
      b.dia = DIA_CARTAO;
      cartaoContas++;
    } else b.dia = DIA_CONTAS;
  }
  if (casaContas) rel.casa.push({ nome: `${casaContas} ${casaContas === 1 ? "lançamento" : "lançamentos"} de ${money(VALOR_CASA)}`, antes: "", depois: `dia ${DIA_CASA} · Viagem` });
  if (cartaoContas) rel.cartao.push({ nome: `${cartaoContas} ${cartaoContas === 1 ? "lançamento do cartão" : "lançamentos do cartão"}`, antes: "", depois: `dia ${DIA_CARTAO}` });
  if (!rel.casa.length) rel.avisos.push(`Não achei a conta de ${money(VALOR_CASA)} da casa do Ano Novo. Ajuste em Contas fixas: dia ${DIA_CASA}, categoria Viagem.`);
  if (d.settings.cartao && d.settings.cartao.vencimento !== DIA_CARTAO) {
    rel.cartao.push({ nome: "Fatura do cartão (Ajustes)", antes: `vence dia ${d.settings.cartao.vencimento}`, depois: `vence dia ${DIA_CARTAO}` });
    d.settings.cartao.vencimento = DIA_CARTAO;
  }

  // 5) Parcela do telefone: R$ 1.000 e termina em fevereiro
  if (tel) {
    const antes = telAntes;
    const ini = tel.inicio.slice(0, 7);
    const n = monthDiff(ini, FIM_TELEFONE) + 1;
    tel.valor = VALOR_TELEFONE;
    if (n >= 1) {
      tel.parcelas = n;
      tel.tipo = "Parcela";
    }
    rel.telefone = { nome: tel.conta, antes, depois: descParcela(tel) };
  } else {
    rel.avisos.push(`Não achei a parcela do telefone nas contas fixas e parcelas. Ajuste lá: ${money(VALOR_TELEFONE)} até ${curto(FIM_TELEFONE)}.`);
  }

  // 6) O "desfazer" dos lançamentos antigos apontava para os meses de antes
  for (const a of d.actions) a.undo = null;

  rel.meses = [...porMes.values()].sort((a, b) => a.de.localeCompare(b.de)).filter((m) => m.ganhos.length || m.contas.length || m.guardado);
  return rel;
}

/** Prévia: roda o ajuste numa cópia e não muda nada. */
export function previaAjusteMeses(doc: Doc): RelatorioAjuste {
  return aplicarAjusteMeses(structuredClone(doc));
}

/** Guarda o que vai mudar, para poder desfazer. */
export function copiaAntes(d: Doc): NonNullable<AjusteMesesInfo["antes"]> {
  return structuredClone({
    months: d.months, incomes: d.incomes, recurring: d.recurring, recurringPaid: d.recurringPaid, bills: d.bills, actions: d.actions,
    cartao: d.settings.cartao ?? null,
  });
}

/** Volta para antes do ajuste, sem perder o que foi lançado depois dele. */
export function desfazerAjusteMeses(d: Doc): boolean {
  const a = d.ajusteMeses?.antes;
  if (!a) return false;
  const novos = <T extends { id: number }>(atual: T[], velho: T[]) => {
    const ids = new Set(velho.map((x) => x.id));
    return atual.filter((x) => !ids.has(x.id));
  };
  const mesesVelhos = new Set(a.months.map((m) => m.key));
  d.incomes = [...a.incomes, ...novos(d.incomes, a.incomes)];
  d.recurring = [...a.recurring, ...novos(d.recurring, a.recurring)];
  d.bills = [...a.bills, ...novos(d.bills, a.bills)];
  d.actions = [...a.actions, ...novos(d.actions, a.actions)];
  d.recurringPaid = a.recurringPaid;
  d.months = [...a.months, ...d.months.filter((m) => !mesesVelhos.has(m.key))];
  if (d.settings.cartao && a.cartao) d.settings.cartao.vencimento = a.cartao.vencimento;
  d.ajusteMeses = { desfeitoEm: new Date().toISOString() };
  return true;
}

/** Mostra o aviso para revisar o ajuste? Só para quem já tem dados de antes da regra nova. */
export function precisaAjuste(d: Doc): boolean {
  return !d.ajusteMeses?.aplicadoEm && !d.ajusteMeses?.desfeitoEm && d.incomes.some((i) => !i.auto);
}
