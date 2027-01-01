// O contrário de um passo de "desfazer": com ele, o que foi desfeito pode voltar.
import { ops } from "./repo";
import type { ActionLog, Doc, UndoOp } from "./store";

/** O valor e o preço cheio com que a conta fechou (paga em partes). */
const comoFechou = (p?: Doc["recurringPaid"][number]) => ({ ...(p?.soubeEm ? { soubeEm: p.soubeEm } : {}), ...(p?.valor != null ? { valor: p.valor } : {}), ...(p?.cheia != null ? { cheia: p.cheia } : {}), ...(p?.noCartao != null ? { noCartao: p.noCartao } : {}) });

/** O que desfaz esta volta (com o documento ainda como está). Null: não dá para guardar. */
export function contrario(d: Doc, op: UndoOp): UndoOp[] | null {
  const linha = <T extends { id: number }>(l: T[], id: number) => { const x = l.find((k) => k.id === id); return x && structuredClone(x); };
  switch (op.op) {
    case "deleteBill": case "restoreBill": { const id = op.op === "deleteBill" ? op.id : op.row.id, row = linha(d.bills, id); return [row ? { op: "restoreBill", row } : { op: "deleteBill", id }]; }
    case "deleteIncome": case "restoreIncome": { const id = op.op === "deleteIncome" ? op.id : op.row.id, row = linha(d.incomes, id); return [...("disse" in op && op.disse != null ? [{ op: "setAindaDevo" as const, value: structuredClone(d.aindaDevo) }] : []), row ? { op: "restoreIncome", row } : { op: "deleteIncome", id }]; }
    case "deleteRecurring": case "restoreRecurring": {
      const id = op.op === "deleteRecurring" ? op.id : op.row.id, row = linha(d.recurring, id);
      // (a conta que sai leva os "pago" dela: voltam depois dela. Os passos são aplicados do fim para o começo)
      return row ? [...(op.op === "deleteRecurring" ? d.recurringPaid.filter((p) => p.recurringId === id && p.pago).map((p): UndoOp => ({ op: "setRecurringPaid", recurringId: id, month: p.month, pago: true, em: p.paidAt, ...comoFechou(p) })) : []), { op: "restoreRecurring", row }] : [{ op: "deleteRecurring", id }];
    }
    case "setRecurringPaid": { const p = d.recurringPaid.find((x) => x.recurringId === op.recurringId && x.month === op.month); // (a que foi paga no cartão leva a compra dela: as duas voltam juntas)
      const compra = p?.pago && p.noCartao != null && p.noCartao !== op.noCartao ? linha(d.bills, p.noCartao) : undefined;
      return [{ op: "setRecurringPaid", recurringId: op.recurringId, month: op.month, pago: Boolean(p?.pago), em: p?.paidAt, ...comoFechou(p) }, ...(compra ? [{ op: "restoreBill" as const, row: compra }] : [])]; }
    case "setGuardado": { const m = d.months.find((x) => x.key === op.month); return m ? [{ op: "setGuardado", month: op.month, value: m.guardado }] : []; }
    case "setMetaAtual": { const m = d.metas.find((x) => x.id === op.id); return m ? [{ op: "setMetaAtual", id: op.id, value: m.atual }] : []; }
    case "setEmprestimos": return [{ op: "setEmprestimos", value: structuredClone(d.emprestimos ?? []) }];
    // (o pagamento de uma dívida, refeito com "foi no pix": sem isto, ela voltava a subir)
    case "setDividas": return [{ op: "setDividas", value: structuredClone(d.dividas ?? []), pagas: structuredClone(d.dividasPagas ?? []) }];
    case "setCompromissos": return [{ op: "setCompromissos", value: structuredClone(d.compromissos ?? []) }];
    case "setAindaDevo": return [{ op: "setAindaDevo", value: structuredClone(d.aindaDevo) }];
    case "setSaldos": case "voltaNoSaldo": return [{ op: "setSaldos", value: structuredClone(d.saldos) }];
    case "setCartao": return [{ op: "setCartao", value: structuredClone(d.settings.cartao) }];
    case "setCartoes": return [{ op: "setCartoes", value: structuredClone(d.settings.cartoes ?? []) }];
    // (o grupo novo que nasceu com um gasto: gastosPlano.ts)
    case "setSepara": { const era = (l: { id: number; categoria?: string | null }[], ids: [number, string | null][]) => ids.map(([id]): [number, string | null] => [id, l.find((x) => x.id === id)?.categoria ?? null]); return [{ op: "setSepara", antes: { separa: d.separa ? structuredClone(d.separa) : null, regras: [...(d.regrasCategoria ?? [])], proprias: [...(d.categoriasProprias ?? [])], bills: era(d.bills, op.antes.bills), recs: era(d.recurring, op.antes.recs) } }]; }
    case "setFaturaPaga": case "setFaturaParcial": case "setFaturaInformada": { const x = structuredClone(d); return op.op === "setFaturaPaga" ? ops.setFaturaPaga(x, op.chave, op.pago) : op.op === "setFaturaParcial" ? ops.setFaturaParcial(x, op.chave, op.valor) : ops.setFaturaInformada(x, op.chave, op.valor); }
    case "setFontes": return [{ op: "setFontes", value: structuredClone(d.fontes ?? []), sobre: [...(d.sobre ?? [])], guardadoBase: d.settings.guardadoBase ?? null }];
    case "setDiaFixo": return [{ op: "setDiaFixo", value: d.settings.diaFixo }];
    case "setMetaGuardar": return [{ op: "setMetaGuardar", value: d.settings.metaGuardar, ...(d.settings.guardarDesde ? { desde: d.settings.guardarDesde } : {}) }];
    default: return null;
  }
}

/** O que fica quando só este gasto sai. A meta de onde ele tinha saído volta a ter o dinheiro; o saldo só fica se ela o mandou junto (sem nada do gasto). */
function semOGasto(d: Doc, op: UndoOp, g: Doc["bills"][number], conta?: number): UndoOp | null {
  // a compra era a conta do mês paga no cartão (ou uma parte dela): a conta volta a ficar em aberto, para ser paga do jeito certo
  if (conta != null && ((op.op === "setRecurringPaid" && op.recurringId === conta) || (op.op === "restoreRecurring" && op.row.id === conta) || op.op === "setDividas")) return null;
  if ((op.op === "restoreBill" && op.row.id === g.id) || (op.op === "deleteBill" && op.id === g.id)) return null;
  if (op.op === "setMetaAtual" && g.doDono?.meta === op.id) return { ...op, value: Math.round((op.value + g.doDono.valor) * 100) / 100 };
  if (op.op === "setSaldos") {
    if (op.value.at(-1)?.em === d.saldos.at(-1)?.em) return null;
    return { ...op, value: op.value.map((s) => { const { [`bill:${g.id}`]: dele, ...jaSem } = s.jaSem ?? {}; return dele == null ? s : { ...s, jaSem }; }) };
  }
  return op;
}

/**
 * "Não foi no cartão, foi no débito": tira as últimas anotações deste gasto, para anotar de novo do jeito certo, e guarda como elas eram. Sem isso,
 * o "desfazer" tirava a nova e a de antes não voltava: o dinheiro sumia dos dois lugares.
 * `gasto`: o que está sendo refeito. Só ele sai: "recebi 500 da Ana e gastei 32 na padaria" e "foi no cartão" levava embora os 500 (e o grupo novo, o
 * cartão cadastrado, a luz paga) da mesma mensagem. `conta`: a conta de todo mês que ele pagou no cartão, que sai junto.
 */
export function tirarParaRefazer(d: Doc, voltas: number, gasto?: number, conta?: number): ActionLog["refez"] {
  const ids: number[] = [], volta: UndoOp[] = [], era = d.bills.find((b) => b.id === gasto);
  let guarda = true;
  for (let i = 0; i < voltas; i++) {
    const a = d.actions.findLast((x) => !x.undone && x.undo);
    if (!a) break;
    const copia = structuredClone(d);
    for (const op of structuredClone(a.undo!).reverse()) { const c = contrario(copia, op); if (c) volta.push(...c); else guarda = false; ops.applyUndo(copia, structuredClone(op)); }
    ids.push(a.id);
    ops.undoLast(d, undefined, true);
  }
  // (a parte de uma conta mexe na conta junto: essa sai inteira, como sempre)
  if (era && !era.parteDe) for (const op of structuredClone(volta).reverse()) { const fica = semOGasto(d, op, era, conta); if (fica) ops.applyUndo(d, fica); }
  return guarda && ids.length ? { ids, volta } : undefined;
}
