"use server";
// O botão "Liberar" do Separado (no Mês e no Plano): o mesmo que mandar "libera o da viagem" na conversa.
import { revalidatePath } from "next/cache";
import { monthKeyOf, todayISO } from "@/lib/dates";
import { chaveDoDono, separados } from "@/lib/dinheiroComDono";
import { liberar } from "@/lib/donoConversa";
import { computeAll } from "@/lib/finance";
import { money } from "@/lib/money";
import { datasetOf, ops } from "@/lib/repo";
import { BLOQUEADO, mutate, usuarioAtual } from "@/lib/store";

/**
 * Devolve um separado inteiro ao livre deste mês. Só o de quem está com a sessão aberta, só o que tem este nome mesmo (na
 * conversa, um nome parecido também serve) e só se ainda for o valor que ela viu: o segundo toque, e o de uma tela aberta
 * desde ontem, não liberam nada. O "desfazer" da conversa volta atrás.
 */
export async function liberarSeparadoAction(f: FormData): Promise<void> {
  if ((await usuarioAtual()) === BLOQUEADO) throw new Error("Entre de novo.");
  const para = String(f.get("para") ?? "").trim(), visto = Number(f.get("valor"));
  if (!para || para.length > 200 || !(visto > 0)) return;
  const hoje = todayISO(), mes = monthKeyOf(hoje);
  await mutate((d) => {
    ops.ensureMonth(d, mes);
    const c = computeAll(datasetOf(d), hoje), x = separados(c).find((s) => chaveDoDono(s.para) === chaveDoDono(para));
    if (!x || Math.abs(x.valor - visto) > 0.004) return;
    const { undo } = liberar(d, c, mes, { de: x.para, valor: null });
    if (undo.length) ops.log(d, "app", `Liberou o separado: ${x.para} (${money(x.valor)})`, undo);
  });
  revalidatePath("/", "layout");
}
