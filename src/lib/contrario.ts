// O contrário de um passo de "desfazer": com ele, o que foi desfeito pode voltar.
import { ops } from "./repo";
import { noModoTeste, type ActionLog, type Doc, type UndoOp } from "./store";

/** O valor e o preço cheio com que a conta fechou (paga em partes). */
const comoFechou = (p?: Doc["recurringPaid"][number]) => ({ ...(p?.valor != null ? { valor: p.valor } : {}), ...(p?.cheia != null ? { cheia: p.cheia } : {}) });

/** O que desfaz esta volta (com o documento ainda como está). Null: não dá para guardar. */
export function contrario(d: Doc, op: UndoOp): UndoOp[] | null {
  const linha = <T extends { id: number }>(l: T[], id: number) => { const x = l.find((k) => k.id === id); return x && structuredClone(x); };
  // (o cartão e os grupos, por ora só no modo teste: para os outros, "não foi no cartão, foi no débito" e "desfazer" seguem como sempre)
  if (["setCartao", "setCartoes", "setSepara"].includes(op.op) && !noModoTeste()) return null;
  switch (op.op) {
    case "deleteBill": case "restoreBill": { const id = op.op === "deleteBill" ? op.id : op.row.id, row = linha(d.bills, id); return [row ? { op: "restoreBill", row } : { op: "deleteBill", id }]; }
    case "deleteIncome": case "restoreIncome": { const id = op.op === "deleteIncome" ? op.id : op.row.id, row = linha(d.incomes, id); return [...("disse" in op && op.disse != null ? [{ op: "setAindaDevo" as const, value: structuredClone(d.aindaDevo) }] : []), row ? { op: "restoreIncome", row } : { op: "deleteIncome", id }]; }
    case "deleteRecurring": case "restoreRecurring": {
      const id = op.op === "deleteRecurring" ? op.id : op.row.id, row = linha(d.recurring, id);
      // (a conta que sai leva os "pago" dela: voltam depois dela. Os passos são aplicados do fim para o começo)
      return row ? [...(op.op === "deleteRecurring" ? d.recurringPaid.filter((p) => p.recurringId === id && p.pago).map((p): UndoOp => ({ op: "setRecurringPaid", recurringId: id, month: p.month, pago: true, em: p.paidAt, ...comoFechou(p) })) : []), { op: "restoreRecurring", row }] : [{ op: "deleteRecurring", id }];
    }
    case "setRecurringPaid": { const p = d.recurringPaid.find((x) => x.recurringId === op.recurringId && x.month === op.month); return [{ op: "setRecurringPaid", recurringId: op.recurringId, month: op.month, pago: Boolean(p?.pago), em: p?.paidAt, ...comoFechou(p) }]; }
    case "setGuardado": { const m = d.months.find((x) => x.key === op.month); return m ? [{ op: "setGuardado", month: op.month, value: m.guardado }] : []; }
    case "setMetaAtual": { const m = d.metas.find((x) => x.id === op.id); return m ? [{ op: "setMetaAtual", id: op.id, value: m.atual }] : []; }
    case "setEmprestimos": return [{ op: "setEmprestimos", value: structuredClone(d.emprestimos ?? []) }];
    case "setCompromissos": return [{ op: "setCompromissos", value: structuredClone(d.compromissos ?? []) }];
    case "setAindaDevo": return [{ op: "setAindaDevo", value: structuredClone(d.aindaDevo) }];
    case "setSaldos": case "voltaNoSaldo": return [{ op: "setSaldos", value: structuredClone(d.saldos) }];
    case "setCartao": return [{ op: "setCartao", value: structuredClone(d.settings.cartao) }];
    case "setCartoes": return [{ op: "setCartoes", value: structuredClone(d.settings.cartoes ?? []) }];
    // (o grupo novo que nasceu com um gasto: gastosPlano.ts)
    case "setSepara": { const era = (l: { id: number; categoria?: string | null }[], ids: [number, string | null][]) => ids.map(([id]): [number, string | null] => [id, l.find((x) => x.id === id)?.categoria ?? null]); return [{ op: "setSepara", antes: { separa: d.separa ? structuredClone(d.separa) : null, regras: [...(d.regrasCategoria ?? [])], proprias: [...(d.categoriasProprias ?? [])], bills: era(d.bills, op.antes.bills), recs: era(d.recurring, op.antes.recs) } }]; }
    case "setFaturaPaga": case "setFaturaParcial": case "setFaturaInformada": { const x = structuredClone(d); return op.op === "setFaturaPaga" ? ops.setFaturaPaga(x, op.chave, op.pago) : op.op === "setFaturaParcial" ? ops.setFaturaParcial(x, op.chave, op.valor) : ops.setFaturaInformada(x, op.chave, op.valor); }
    default: return null;
  }
}

/**
 * "Não foi no cartão, foi no débito": tira as últimas anotações deste gasto, para anotar de novo do jeito certo, e guarda como elas eram. Sem isso,
 * o "desfazer" tirava a nova e a de antes não voltava: o dinheiro sumia dos dois lugares.
 */
export function tirarParaRefazer(d: Doc, voltas: number): ActionLog["refez"] {
  const ids: number[] = [], volta: UndoOp[] = [];
  let guarda = true;
  for (let i = 0; i < voltas; i++) {
    const a = d.actions.findLast((x) => !x.undone && x.undo);
    if (!a) break;
    const copia = structuredClone(d);
    for (const op of structuredClone(a.undo!).reverse()) { const c = contrario(copia, op); if (c) volta.push(...c); else guarda = false; ops.applyUndo(copia, structuredClone(op)); }
    ids.push(a.id);
    ops.undoLast(d, undefined, true);
  }
  return guarda && ids.length ? { ids, volta } : undefined;
}
