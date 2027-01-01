// As coisas dela, cada uma com um código ("G12 Comissão"), para o cérebro dizer em qual mexer sem o app ter de adivinhar pelo nome.
// Aqui ficam a lista que vai no pedido e o jeito de achar o item de volta: vale o código E o nome, e se os dois não batem não vale
// nada. O que dá para mudar em cada tipo está em mudancas.ts. Função pura, testada em tests/mudancas.test.ts.
import { addMonths, monthKeyOf, monthShort } from "./dates";
import { emAberto } from "./emprestimos";
import type { Computed, Income, IncomeView } from "./finance";
import { aindaVale } from "./fontes";
import { entraAgora } from "./ganhosDeAntes";
import type { Doc } from "./store";
import { cortar, fold } from "./text";

/** Não dá para fazer. `formato`: o cérebro errou o código ou a forma, e ganha uma segunda chance. */
export class Recusa extends Error { constructor(m: string, readonly formato = false) { super(m); } }

/** G: o que ela recebe. R: a renda que varia, sem valor certo. E: o que devem a ela. As contas dela (contasPlano.ts): C, a de todo mês ou parcela; V, a mesma, de um mês que passou; A, a avulsa; F, a fatura. P: o que ela já gastou (gastosPlano.ts). D: o que ela deve (dividasPlano.ts). */
export type Tipo = "G" | "R" | "E" | "C" | "V" | "A" | "F" | "P" | "D";
/** É o que ela paga? (o resto é o que ela recebe) */
export const ehConta = (x: { tipo: Tipo }): boolean => "CVAF".includes(x.tipo);
export interface ItemDela {
  codigo: string;
  tipo: Tipo;
  /** o número (ou o código da fonte) que ele já tem no documento */
  id: number | string;
  nome: string;
  mes: string | null;
  dia: number | null;
  /** o valor inteiro, e o que ainda não caiu */
  total: number;
  falta: number;
  /** se repete todo mês */
  fixo: boolean;
  /** era de um mês que passou e varia: quando cair, entra no mês de agora (ganhosDeAntes.ts) */
  entraAgora?: true;
  /** é só a parte que caiu e entrou noutro mês (receberDeAntes.ts): o ganho de onde ela saiu, e o que ele ainda espera */
  resto?: { codigo: string; id: number; falta: number; /** já tinha caído outra parte dele */ outras?: true };
  /** na conta: a linha do mês (a mesma referência dos avisos), e o que limita o que dá para mudar nela */
  ref?: string;
  semana?: true;
  aberta?: true;
  divida?: true;
  /** como estava quando a lista foi montada: se mudar uma vírgula, a mudança não vale mais */
  marca: string;
  linha: string;
}

const MAX_LINHAS = 90, MAX_CONTAS = 60;
/** As que cabem no pedido: só destas o cérebro sabe o código. */
function cabem<T extends Pick<ItemDela, "codigo">>(itens: T[]): T[] {
  const conta = (i: T) => ehConta({ tipo: i.codigo[0] as Tipo });
  return [...itens.filter((i) => !conta(i)).slice(0, MAX_LINHAS), ...itens.filter(conta).slice(0, MAX_CONTAS)];
}
/** O nome vem de fora (extrato, Pix): vai curto, numa linha só e sem o que parece formato. É dado, e não instrução. */
export const nomeLimpo = (t: string): string => cortar(t.replace(/[|;*_~`<>{}[\]\n\r"“”]+/g, " ").replace(/\s+/g, " ").trim(), 60);
export const numero = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2)).replace(".", ",");

/** O ganho de onde saiu a parte que entrou noutro mês: o que mudou na mesma vez em que ela nasceu. Ele mesmo: caiu inteiro, não é parte. Undefined: o registro não diz. */
export function ganhoDaParte(actions: Doc["actions"] | undefined, y: Pick<Income, "id" | "descricao" | "movidoDe">): number | undefined {
  if (actions?.some((a) => !a.undone && a.undo?.some((u) => u.op === "restoreIncome" && u.row.id === y.id && u.row.month === y.movidoDe))) return y.id;
  const vez = [...(actions ?? [])].reverse().find((a) => !a.undone && a.undo?.some((u) => u.op === "deleteIncome" && u.id === y.id));
  const eram = new Set(vez?.undo!.flatMap((u) => (u.op === "restoreIncome" && u.row.month === y.movidoDe && fold(u.row.descricao) === fold(y.descricao) ? [u.row.id] : [])));
  return eram.size === 1 ? [...eram][0] : undefined;
}
/** Tudo que ela ainda tem a receber, de qualquer mês, e o que já caiu neste mês e no passado. O automático e o saldo do mês anterior nunca entram. */
export function itensDela(d: Doc, c: Computed, hoje: string): ItemDela[] {
  const desde = addMonths(monthKeyOf(hoje), -1), itens: ItemDela[] = [], dela = c.months.flatMap((m) => m.incomes).filter((i) => !i.auto && i.tipo !== "Saldo anterior");
  // de qual ganho a parte saiu. Com dois de mesmo nome, quem diz é o registro do que foi feito; sem ele, o app não adivinha, e não liga a nenhum
  const donos = new Map(dela.filter((y) => y.movidoDe && y.falta <= 0.004).map((y) => {
    const servem = dela.filter((x) => x.falta > 0.004 && y.movidoDe === x.month && y.month > x.month && y.id > x.id && fold(y.descricao) === fold(x.descricao)), de = servem.length ? ganhoDaParte(d.actions, y) : undefined;
    return [y, de != null ? servem.find((x) => x.id === de) : servem.length === 1 ? servem[0] : undefined] as const;
  }));
  for (const i of dela) {
    const de = donos.get(i);
    if (i.falta <= 0.004 && i.month < desde && !de) continue;
    const fixo = i.tipo === "Fixo" && !i.movidoDe && !i.acabou, falta = i.falta > 0.004 ? i.falta : 0;
    itens.push({
      codigo: `G${i.id}`, tipo: "G", id: i.id, nome: nomeLimpo(i.descricao), mes: i.month, dia: i.dia ?? null, total: i.ganho, falta, fixo, ...(falta && entraAgora(i, hoje) ? { entraAgora: true as const } : {}),
      ...(de ? { resto: { codigo: `G${de.id}`, id: de.id, falta: de.falta, ...(de.recebido > 0.004 || dela.some((y) => y !== i && donos.get(y) === de) ? { outras: true as const } : {}) } } : {}),
      marca: JSON.stringify([i.descricao, i.month, i.dia ?? null, i.ganhoManual, i.valorSistema, i.status, i.valorRecebido, ...(de ? [de.id, de.falta] : [])]),
      linha: [falta ? (i.recebido > 0.004 ? `a receber ${numero(falta)} de ${numero(i.ganho)}` : `a receber | ${numero(i.ganho)}`) : `já caiu | ${numero(i.ganho)}`, monthShort(i.month), i.dia ? `dia ${i.dia}` : "sem dia", ...(fixo ? ["todo mês"] : [])].join(" | "),
    });
  }
  for (const e of d.emprestimos ?? []) {
    const aberto = emAberto(e), falta = aberto > 0.004 ? aberto : 0;
    // quem pagou tudo hoje ainda está na lista: "foi engano, o Rui não pagou"
    if (!falta && (e.quitadoEm !== hoje || e.devolvido <= 0.004)) continue;
    itens.push({
      codigo: `E${e.id}`, tipo: "E", id: e.id, nome: nomeLimpo(e.pessoa), mes: e.vence?.slice(0, 7) ?? null, dia: e.vence ? Number(e.vence.slice(8, 10)) : null, total: e.valor, falta, fixo: false,
      marca: JSON.stringify([e.pessoa, e.valor, e.devolvido, e.vence ?? null]),
      linha: [!falta ? `já pagou hoje | ${numero(e.valor)}` : `deve a ela ${falta < e.valor - 0.004 ? `${numero(falta)} de ${numero(e.valor)}` : `| ${numero(e.valor)}`}`, ...(e.vence ? [monthShort(e.vence), `dia ${Number(e.vence.slice(8, 10))}`] : ["sem data"])].join(" | "),
    });
  }
  (d.fontes ?? []).forEach((f, n) => {
    if (!aindaVale(f, hoje)) return;
    const { em: _em, ...como } = f;
    itens.push({ codigo: `R${n + 1}`, tipo: "R", id: f.id, nome: nomeLimpo(f.nome), mes: monthKeyOf(hoje), dia: f.dias[0] ?? null, total: 0, falta: 0, fixo: false, marca: JSON.stringify(como), linha: ["varia, sem valor certo", ...(f.dias.length ? [`dia ${f.dias.join(" e ")}`] : [])].join(" | ") });
  });
  // primeiro o que está em aberto, do mais próximo ao mais longe
  const quando = (i: ItemDela) => `${i.falta || i.tipo === "R" ? 0 : 1}${i.mes ?? "9999-99"}-${String(i.dia ?? 99).padStart(2, "0")}`;
  return itens.sort((a, b) => quando(a).localeCompare(quando(b)));
}

/** A lista como vai no pedido. O que não coube é dito: quem lê não pode achar que viu tudo. */
export function listaDeItens(itens: ItemDela[]): string {
  const vao = cabem(itens), fora = itens.length - vao.length;
  return [...vao.map((i) => `${i.codigo} ${i.nome} | ${i.linha}`), ...(fora > 0 ? [`e mais ${fora} fora da lista`] : [])].join("\n") || "nenhum";
}

const soLetras = (t: string) => fold(t).replace(/[^a-z0-9]+/g, "");
/** "G12 Comissão": o item da lista, se o código e o nome são do mesmo. */
export function acharItem<T extends Pick<ItemDela, "codigo" | "nome">>(dito: string, itens: T[]): T | null {
  const m = dito.split("|")[0].match(/^\s*([A-Z])\s?(\d+)\b[\s:.-]*(.+)$/);
  const i = m && cabem(itens).find((x) => x.codigo === `${m[1]}${m[2]}`);
  return i && soLetras(i.nome) === soLetras(m[3]) ? i : null;
}
