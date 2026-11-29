"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, makeSession, MAX_AGE, passwordOk } from "@/lib/auth";
import { runText } from "@/lib/commands";
import { addMonths, isMonthKey, monthKeyOf, parseISO, todayISO } from "@/lib/dates";
import { STATUS_GANHO, TIPOS_GANHO, type StatusGanho, type TipoGanho } from "@/lib/finance";
import { parseValorCampo } from "@/lib/money";
import {
  addBill, addHoliday, addIncome, deleteBill, deleteHoliday, deleteIncome, deleteRecurring, ensureMonth,
  importBackup, loadSettings, logAction, saveRecurring, saveSettings, setGuardado, setRecurringPaid, undoLast,
  updateBill, updateIncome,
} from "@/lib/repo";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => {
  const s = str(f, k);
  if (!s) return null;
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
};
const done = () => revalidatePath("/", "layout");

// ───────── login ─────────

export async function loginAction(_: { erro?: string } | undefined, f: FormData) {
  const ok = await passwordOk(str(f, "senha"));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 700));
    return { erro: "Senha incorreta." };
  }
  (await cookies()).set(COOKIE, await makeSession(), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: MAX_AGE, path: "/" });
  const volta = str(f, "volta");
  redirect(volta.startsWith("/") && !volta.startsWith("//") ? volta : "/");
}

export async function logoutAction() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

// ───────── lançamento rápido (igual ao WhatsApp) ─────────

export async function runQuickAction(prev: { reply: string | null; n: number }, f: FormData) {
  const texto = str(f, "texto");
  if (!texto) return prev;
  const r = await runText(texto, { source: "app" });
  done();
  return { reply: r.reply, n: prev.n + 1 };
}

export async function undoAction() {
  await undoLast();
  done();
}

// ───────── gastos e contas avulsas ─────────

export async function addBillAction(f: FormData) {
  const valor = parseValorCampo(f.get("valor"));
  const conta = str(f, "conta");
  if (!valor || !conta) return;
  const data = str(f, "data");
  const month = isMonthKey(str(f, "month")) ? str(f, "month") : /^\d{4}-\d{2}-\d{2}$/.test(data) ? monthKeyOf(data) : monthKeyOf(todayISO());
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(data) ? parseISO(data).d : int(f, "dia");
  const { undo } = await addBill({
    month, conta, valor, dia,
    tipo: str(f, "tipo") === "Fixa" ? "Fixa" : "Variável",
    pago: f.get("pago") === "on",
    noCartao: f.get("noCartao") === "on",
    origem: "app",
  });
  await logAction("app", `Lançado: ${conta} ${valor}`, undo);
  done();
  if (str(f, "volta")) redirect(str(f, "volta"));
}

export async function saveBillAction(f: FormData) {
  const id = int(f, "id");
  const valor = parseValorCampo(f.get("valor"));
  if (!id || valor == null) return;
  await updateBill(id, {
    conta: str(f, "conta") || "Conta",
    valor,
    dia: int(f, "dia"),
    tipo: str(f, "tipo") === "Fixa" ? "Fixa" : "Variável",
    pago: f.get("pago") === "on",
    noCartao: f.get("noCartao") === "on",
  });
  done();
}

export async function toggleBillAction(f: FormData) {
  const id = int(f, "id");
  if (!id) return;
  await updateBill(id, { pago: str(f, "pago") === "1" });
  done();
}

export async function deleteBillAction(f: FormData) {
  const id = int(f, "id");
  if (!id) return;
  const undo = await deleteBill(id);
  await logAction("app", "Conta apagada", undo);
  done();
}

// ───────── parcelas e contas fixas ─────────

export async function toggleRecurringAction(f: FormData) {
  const id = int(f, "id");
  const month = str(f, "month");
  if (!id || !isMonthKey(month)) return;
  await setRecurringPaid(id, month, str(f, "pago") === "1");
  done();
}

export async function saveRecurringAction(f: FormData) {
  const valor = parseValorCampo(f.get("valor"));
  const conta = str(f, "conta");
  const inicio = str(f, "inicio");
  if (!conta || valor == null || !/^\d{4}-\d{2}/.test(inicio)) return;
  const parcelas = int(f, "parcelas");
  await saveRecurring({
    id: int(f, "id") ?? undefined,
    conta,
    valor,
    inicio: inicio.length === 7 ? `${inicio}-01` : inicio,
    parcelas: parcelas && parcelas > 0 ? parcelas : null,
    tipo: parcelas && parcelas > 0 ? "Parcela" : "Fixa",
    dia: int(f, "dia"),
  });
  done();
}

export async function deleteRecurringAction(f: FormData) {
  const id = int(f, "id");
  if (id) await deleteRecurring(id);
  done();
}

// ───────── ganhos ─────────

function incomeFields(f: FormData) {
  const tipo = (TIPOS_GANHO as readonly string[]).includes(str(f, "tipo")) ? (str(f, "tipo") as TipoGanho) : "Outro";
  const status = (STATUS_GANHO as readonly string[]).includes(str(f, "status")) ? (str(f, "status") as StatusGanho) : "Pendente";
  return {
    descricao: str(f, "descricao") || "Ganho",
    tipo,
    valorSistema: parseValorCampo(f.get("valorSistema")),
    ganhoManual: parseValorCampo(f.get("ganhoManual")),
    status,
    valorRecebido: status === "Parcial" ? parseValorCampo(f.get("valorRecebido")) : null,
    obs: str(f, "obs") || null,
  };
}

export async function saveIncomeAction(f: FormData) {
  const id = int(f, "id");
  const month = str(f, "month");
  const fields = incomeFields(f);
  if (id) {
    const patch: Parameters<typeof updateIncome>[1] = { ...fields };
    if (f.get("auto") === "1") {
      // linha automática: só status, valor recebido e observação
      delete patch.descricao; delete patch.tipo; delete patch.valorSistema; delete patch.ganhoManual;
    }
    await updateIncome(id, patch);
  } else if (isMonthKey(month)) {
    const { undo } = await addIncome({ month, ...fields });
    await logAction("app", `Ganho: ${fields.descricao}`, undo);
  }
  done();
}

export async function receiveIncomeAction(f: FormData) {
  const id = int(f, "id");
  if (!id) return;
  const undo = await updateIncome(id, { status: "Recebido", valorRecebido: null });
  await logAction("app", "Ganho recebido", undo);
  done();
}

export async function deleteIncomeAction(f: FormData) {
  const id = int(f, "id");
  if (!id) return;
  const undo = await deleteIncome(id);
  await logAction("app", "Ganho apagado", undo);
  done();
}

// ───────── guardado, meses ─────────

export async function saveGuardadoAction(f: FormData) {
  const month = str(f, "month");
  if (!isMonthKey(month)) return;
  const undo = await setGuardado(month, parseValorCampo(f.get("guardado")));
  await logAction("app", "Guardado atualizado", undo);
  done();
}

export async function createNextMonthAction(f: FormData) {
  const last = str(f, "last");
  const key = isMonthKey(last) ? addMonths(last, 1) : monthKeyOf(todayISO());
  await ensureMonth(key);
  done();
  redirect(`/mes/${key}`);
}

// ───────── ajustes ─────────

export async function saveSettingsAction(f: FormData) {
  const s = await loadSettings();
  const pctField = (k: string, atual: number) => {
    const v = parseValorCampo(f.get(k));
    return v == null ? atual : v / 100;
  };
  await saveSettings({
    taxaComissao: pctField("taxaComissao", s.taxaComissao),
    metaGuardar: Math.min(0.95, pctField("metaGuardar", s.metaGuardar)),
    mesesReserva: int(f, "mesesReserva") ?? s.mesesReserva,
    diaSaldoAnterior: Math.min(28, Math.max(1, int(f, "diaSaldoAnterior") ?? s.diaSaldoAnterior)),
  });
  done();
}

export async function addHolidayAction(f: FormData) {
  const date = str(f, "date");
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) await addHoliday(date, str(f, "nome") || "Feriado");
  done();
}

export async function deleteHolidayAction(f: FormData) {
  const date = str(f, "date");
  if (date) await deleteHoliday(date);
  done();
}

export async function importAction(_: { msg?: string; erro?: string } | undefined, f: FormData) {
  try {
    const file = f.get("arquivo");
    let text = str(f, "json");
    if (file && typeof file === "object" && "text" in file && (file as File).size > 0) text = await (file as File).text();
    if (!text) return { erro: "Escolha o arquivo de backup (.json)." };
    await importBackup(JSON.parse(text));
    done();
    return { msg: "Dados importados com sucesso." };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não consegui importar." };
  }
}
