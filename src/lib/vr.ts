// VR/VA anotado como conta fixa ou gasto vira ganho sozinho, e o app confirma com a pessoa
// (o valor, o dia e se ela recebe em dinheiro ou prefere o VR separado do dinheiro do mês).
import { NOME_VR, nomeBeneficio } from "./beneficio";
import { addMonths, monthKeyOf, parseISO } from "./dates";
import { money } from "./money";
import { ops } from "./repo";
import { trimTail, type Doc, type UndoOp } from "./store";
import { fold } from "./text";

/** Gasto cujo nome começa com o benefício ("Vr e cai", "VR 800"): foi o leitor antigo que errou. */
const COMECA = /^(vr|va|vale[\s-]*(refeicao|refeicoes|alimentacao)|auxilio[\s-]*(refeicao|alimentacao))\b/;

const contasVr = (d: Doc) => d.recurring.filter((r) => nomeBeneficio(r.conta) && !r.fim);
const gastosVr = (d: Doc) => d.bills.filter((b) => !b.noCartao && b.forma !== "vr" && COMECA.test(fold(b.conta)));

/** Tem VR como conta fixa ou como gasto? */
export const temVrErrado = (d: Doc) => contasVr(d).length > 0 || gastosVr(d).length > 0;

/** Os ganhos de VR/VA deste mês em diante (sem os já recebidos). */
const ganhosVr = (d: Doc, mes: string) => d.incomes.filter((i) => i.tipo === "Fixo" && !i.auto && i.month >= mes && nomeBeneficio(i.descricao) && i.status !== "Recebido");

/** O VR como está agora (o do mês que vem primeiro). */
export function vrAtual(d: Doc, hoje: string): { nome: string; valor: number; dia: number | null } | null {
  const i = ganhosVr(d, monthKeyOf(hoje)).sort((a, b) => a.month.localeCompare(b.month))[0];
  return i ? { nome: i.descricao, valor: i.ganhoManual ?? 0, dia: i.dia ?? null } : null;
}

/** Passa o VR que está como conta ou gasto para Ganhos, registra (dá para desfazer) e pergunta na conversa. */
export function corrigirVr(d: Doc, hoje: string): boolean {
  const undo: UndoOp[] = [];
  for (const r of contasVr(d)) undo.push(...ops.beneficioParaGanho(d, { tipo: "rec", id: r.id }, hoje));
  for (const b of gastosVr(d)) undo.push(...ops.beneficioParaGanho(d, { tipo: "bill", id: b.id }, hoje));
  if (!undo.length) return false;
  ops.log(d, "app", "VR passou de conta para Ganhos", undo);
  d.confirmarVR = true;
  const vr = vrAtual(d, hoje);
  const agora = new Date().toISOString();
  d.conversa = trimTail(
    [
      ...d.conversa,
      {
        de: "banqueiro" as const,
        via: "app" as const,
        at: agora,
        texto:
          `Sobre o seu VR: ele estava como conta fixa, mas VR recebido em dinheiro é dinheiro que entra. Passei para Ganhos${vr ? `: *${money(vr.valor)}*${vr.dia ? `, caindo dia *${vr.dia}*` : ""}` : ""}.\n\n` +
          `Me confirma duas coisas:\n` +
          `1. Você vai receber o VR em dinheiro? Se preferir deixar ele separado do dinheiro do mês, mande *VR separado*.\n` +
          `2. O valor e o dia estão certos? Se não, mande, por exemplo, *VR 700, cai dia 3*.`,
      },
    ],
    120,
  );
  return true;
}

/** Confirma o VR em dinheiro: valor e dia deste mês em diante. */
export function confirmarVr(d: Doc, valor: number, dia: number | null, hoje: string): UndoOp[] {
  const undo: UndoOp[] = [];
  for (const i of ganhosVr(d, monthKeyOf(hoje))) undo.push(...ops.updateIncome(d, i.id, { ganhoManual: valor, ...(dia ? { dia: Math.min(31, dia) } : {}) }));
  d.confirmarVR = false;
  return undo;
}

/** O VR fica separado do dinheiro do mês: sai dos ganhos (deste mês em diante). */
export function separarVr(d: Doc, hoje: string): UndoOp[] {
  const undo: UndoOp[] = [];
  for (const i of ganhosVr(d, monthKeyOf(hoje))) undo.push(...ops.deleteIncome(d, i.id));
  d.confirmarVR = false;
  return undo;
}

/** "VR separado", "vr no cartão", "deixa o VR separado". */
export const PEDE_VR_SEPARADO = /\b(vr|va|vale[\s-]*(refeicao|alimentacao))\b.*\b(separad[oa]|no cartao|cartao do vr|aba)\b|\bseparad[oa]\b.*\b(vr|va)\b/;

/** Mês em que o VR passa a contar: o atual, se o dia dele ainda não passou; senão o próximo. */
export function mesDeInicioVr(hoje: string, dia: number | null): string {
  const mes = monthKeyOf(hoje);
  return dia && dia < parseISO(hoje).d ? addMonths(mes, 1) : mes;
}

export { NOME_VR };
