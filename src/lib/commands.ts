// Executa o que a mensagem pediu (do WhatsApp ou do campo rápido do app) e monta a resposta.

import { aiConfigured, aiParse } from "./ai";
import { addMonths, formatDay, monthKeyOf, parseISO, todayISO } from "./dates";
import { computeAll, type Computed, type IncomeView, type MonthView } from "./finance";
import { money, pct, r2 } from "./money";
import { parseMessage, type Intent } from "./parser";
import {
  addBill, addIncome, ensureMonth, loadDataset, logAction, setGuardado, setRecurringPaid, undoLast,
  updateBill, updateIncome, type UndoOp,
} from "./repo";
import { bestMatch, plain } from "./text";

export const AJUDA = `Oi! Eu anoto tudo no seu controle financeiro. Exemplos:

💸 *Gastos*
• gastei 45,90 no mercado
• uber 23 ontem
• comprei tênis 299 no cartão _(vai para a fatura, não soma 2x)_

📌 *Contas*
• paguei o telefone
• paguei 670 do cartão

💰 *Ganhos*
• recebi 900 do Dr. Silva
• fechei contrato de 15 mil com Dr. Fulano
• guardei 1000

🔎 *Consultas*
• resumo · contas · a receber · gastos

↩️ *desfazer* apaga o último lançamento.`;

export interface RunResult {
  reply: string;
  changed: boolean;
  /** Linha curta para a notificação no celular. */
  headline: string;
  intents: Intent[];
}

function monthOf(c: Computed, key: string): MonthView | undefined {
  return c.months.find((m) => m.key === key);
}

function footer(m: MonthView | undefined): string {
  if (!m) return "";
  return `\n💸 Gaste como quiser: *${money(m.gasteComoQuiser)}*\n📌 A pagar: ${money(m.aPagar)} · A receber: ${money(m.aReceber)}`;
}

export function resumoTexto(m: MonthView): string {
  const st = m.status === "finalizado" ? "finalizado" : `${m.diasUteisRestantes} ${m.diasUteisRestantes === 1 ? "dia útil restante" : "dias úteis restantes"}`;
  const meta = m.metaBatida ? "✅ meta batida" : `faltam ${money(m.precisoGanhar - m.ganhos)}`;
  return [
    `📊 *${m.label}* (${st})`,
    `Ganhos do mês: *${money(m.ganhos)}* · preciso ${money(m.precisoGanhar)} (${meta})`,
    `Recebido: ${money(m.recebido)} · A receber: ${money(m.aReceber)}`,
    `Contas: ${money(m.contas)} · Pago: ${money(m.pago)} · A pagar: ${money(m.aPagar)}`,
    m.totalCartao ? `Compras no cartão: ${money(m.totalCartao)} _(vão para a fatura)_` : null,
    `Guardado: ${money(m.guardado ?? 0)} de ${money(m.guardadoPrevisto)} (${pct(m.guardadoPct)})`,
    `💸 Gaste como quiser: *${money(m.gasteComoQuiser)}*`,
  ].filter(Boolean).join("\n");
}

function contasTexto(m: MonthView): string {
  const abertas = [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: `${r.recurring.conta}${r.parcela !== "—" ? ` (${r.parcela})` : ""}`, valor: r.valor, status: r.status })),
    ...m.avulsas.filter((b) => !b.pago).map((b) => ({ nome: b.conta, valor: b.valor, status: b.status })),
  ];
  if (!abertas.length) return `✅ Todas as contas de ${m.label.toLowerCase()} estão pagas.`;
  const linhas = abertas.map((a) => `• ${a.nome}: ${money(a.valor)}${a.status === "Vencida" ? " ⚠️ vencida" : ""}`);
  return `📌 *Contas em aberto · ${m.label}*\n${linhas.join("\n")}\nTotal: *${money(m.aPagar)}*\n_Mande "paguei <conta>" quando pagar._`;
}

function receberTexto(m: MonthView): string {
  const pend = m.incomes.filter((i) => i.falta > 0.004);
  if (!pend.length) return `✅ Nada a receber em ${m.label.toLowerCase()}.`;
  const linhas = pend.map((i) => `• ${i.descricao}: ${money(i.falta)}${i.status === "Parcial" ? " (parcial)" : ""}`);
  return `💰 *A receber · ${m.label}*\n${linhas.join("\n")}\nTotal: *${money(m.aReceber)}*`;
}

function gastosTexto(m: MonthView): string {
  const todos = [...m.avulsas, ...m.comprasCartao].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
  if (!todos.length) return `Nenhum gasto lançado em ${m.label.toLowerCase()} ainda.`;
  const linhas = todos.map((b) => `• ${b.dia ? `${String(b.dia).padStart(2, "0")} · ` : ""}${b.conta}: ${money(b.valor)}${b.noCartao ? " 💳" : ""}`);
  return `🧾 *Últimos lançamentos · ${m.label}*\n${linhas.join("\n")}`;
}

interface Step {
  line: string;
  undo: UndoOp[];
  month?: string;
}

async function receive(i: IncomeView, valor: number | null): Promise<{ undo: UndoOp[]; texto: string }> {
  const ja = i.recebido;
  let patch: Parameters<typeof updateIncome>[1];
  let texto: string;
  if (valor == null) {
    patch = { status: "Recebido", valorRecebido: null };
    texto = `${money(i.falta)} — agora *Recebido*`;
  } else {
    const total = r2(ja + valor);
    if (total >= i.ganho - 0.005) {
      patch = { status: "Recebido", valorRecebido: null };
      if (total > i.ganho + 0.005 && !i.auto) patch.ganhoManual = total;
      texto = `${money(valor)} — agora *Recebido*${patch.ganhoManual ? ` (ganho ajustado para ${money(total)})` : ""}`;
    } else {
      patch = { status: "Parcial", valorRecebido: total };
      texto = `${money(valor)} — *Parcial*, faltam ${money(i.ganho - total)}`;
    }
  }
  return { undo: await updateIncome(i.id, patch), texto };
}

async function execute(it: Intent, c: Computed, cur: MonthView, source: string, today: string, taxa: number): Promise<Step | string> {
  switch (it.kind) {
    case "ajuda":
      return AJUDA;
    case "desconhecido":
      return `Não entendi 🤔\nTente algo como *gastei 50 no mercado*, *paguei o telefone* ou *resumo*. Mande *ajuda* para ver tudo.`;
    case "consulta":
      if (it.tipo === "contas") return contasTexto(cur);
      if (it.tipo === "receber") return receberTexto(cur);
      if (it.tipo === "gastos") return gastosTexto(cur);
      return resumoTexto(cur);
    case "desfazer": {
      const s = await undoLast();
      return s ? `↩️ Desfeito: ${s}` : "Não há nada para desfazer.";
    }
    case "gasto": {
      const month = monthKeyOf(it.data);
      const { undo } = await addBill({
        month, conta: it.descricao, tipo: "Variável", dia: parseISO(it.data).d, valor: it.valor,
        pago: true, noCartao: it.noCartao, origem: source,
      });
      const quando = it.data === today ? "" : ` (${formatDay(it.data)})`;
      return {
        line: `✅ Gasto anotado: *${money(it.valor)}* — ${it.descricao}${quando}${it.noCartao ? "\n💳 No cartão: entra na fatura, não soma duas vezes." : ""}`,
        undo,
        month,
      };
    }
    case "pagar": {
      const month = monthKeyOf(it.data) === cur.key ? cur.key : monthKeyOf(it.data);
      const m = monthOf(c, month) ?? cur;
      type Cand = { nome: string; rec?: (typeof m.recorrentes)[number]; bill?: (typeof m.avulsas)[number] };
      const abertas: Cand[] = [
        ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: r.recurring.conta, rec: r })),
        ...m.avulsas.filter((b) => !b.pago).map((b) => ({ nome: b.conta, bill: b })),
      ];
      const hit = bestMatch(it.descricao, abertas, (x) => x.nome);
      if (hit?.rec) {
        const undo = await setRecurringPaid(hit.rec.recurring.id, m.key, true);
        const dif = it.valor != null && Math.abs(it.valor - hit.rec.valor) > 0.005 ? `\n_O valor cadastrado é ${money(hit.rec.valor)}; para mudar, edite em Contas fixas e parcelas._` : "";
        return { line: `✅ Paga: *${hit.rec.recurring.conta}*${hit.rec.parcela !== "—" ? ` (${hit.rec.parcela})` : ""} — ${money(hit.rec.valor)}${dif}`, undo, month: m.key };
      }
      if (hit?.bill) {
        const novoValor = it.valor ?? hit.bill.valor;
        const undo = await updateBill(hit.bill.id, { pago: true, valor: novoValor });
        const ajuste = Math.abs(novoValor - hit.bill.valor) > 0.005 ? ` (era ${money(hit.bill.valor)})` : "";
        return { line: `✅ Paga: *${hit.bill.conta}* — ${money(novoValor)}${ajuste}`, undo, month: m.key };
      }
      const jaPaga = bestMatch(it.descricao, [...m.recorrentes.filter((r) => r.pago).map((r) => r.recurring.conta), ...m.avulsas.filter((b) => b.pago && b.origem !== "whatsapp").map((b) => b.conta)], (x) => x);
      if (jaPaga && it.valor == null) return `ℹ️ *${jaPaga}* já estava paga em ${m.label.toLowerCase()}.`;
      if (it.valor != null) {
        const { undo } = await addBill({ month: monthKeyOf(it.data), conta: it.descricao || "Pagamento", dia: parseISO(it.data).d, valor: it.valor, pago: true, origem: source });
        return { line: `✅ Gasto anotado: *${money(it.valor)}* — ${it.descricao || "Pagamento"}`, undo, month: monthKeyOf(it.data) };
      }
      return `Não achei a conta “${it.descricao}” em aberto.\n\n${contasTexto(m)}`;
    }
    case "recebimento": {
      const hit = it.de ? bestMatch(it.de, cur.incomes, (i) => i.descricao) : null;
      if (hit) {
        if (hit.falta <= 0.004 && it.valor == null) return `ℹ️ *${hit.descricao}* já está como recebido.`;
        const r = await receive(hit, it.valor);
        return { line: `✅ Recebido de *${hit.descricao}*: ${r.texto}`, undo: r.undo, month: cur.key };
      }
      // Era de um mês anterior? Abate do "Saldo do mês anterior".
      const prev = monthOf(c, addMonths(cur.key, -1));
      const prevHit = prev && it.de ? bestMatch(it.de, prev.incomes.filter((i) => i.falta > 0.004), (i) => i.descricao) : null;
      if (prev && prevHit) {
        const saldo = cur.incomes.find((i) => i.auto && i.ganho > 0.004);
        const alvo = saldo ?? prevHit;
        const r = await receive(alvo, it.valor ?? prevHit.falta);
        const onde = saldo ? `abati do *Saldo do mês anterior*` : `anotei em ${prev.label.toLowerCase()}`;
        return { line: `✅ Recebido de *${prevHit.descricao}* (de ${prev.label.toLowerCase()}): ${onde} — ${r.texto}`, undo: r.undo, month: saldo ? cur.key : prev.key };
      }
      if (it.valor != null) {
        const descricao = it.de || "Recebimento";
        const { undo } = await addIncome({ month: cur.key, descricao, tipo: "Outro", valorSistema: null, ganhoManual: it.valor, status: "Recebido", valorRecebido: null, obs: `Lançado pelo ${source === "whatsapp" ? "WhatsApp" : "app"}` });
        return { line: `✅ Novo ganho anotado: *${money(it.valor)}* — ${descricao} (Recebido)`, undo, month: cur.key };
      }
      return `Não achei “${it.de}” nos ganhos de ${cur.label.toLowerCase()}.\n\n${receberTexto(cur)}`;
    }
    case "guardar": {
      const novo = r2((cur.guardado ?? 0) + it.valor);
      const undo = await setGuardado(cur.key, novo);
      const p = cur.guardadoPrevisto ? ` · ${pct(novo / cur.guardadoPrevisto)} da meta de ${money(cur.guardadoPrevisto)}` : "";
      return { line: `🐷 Guardado: *${money(it.valor)}*. Total no mês: ${money(novo)}${p}`, undo, month: cur.key };
    }
    case "contrato": {
      const { undo } = await addIncome({ month: cur.key, descricao: it.cliente, tipo: "Comissão", valorSistema: it.valor, ganhoManual: null, status: "Pendente", valorRecebido: null, obs: null });
      return { line: `🤝 Contrato anotado: *${it.cliente}* — ${money(it.valor)} (comissão prevista ${money(r2(it.valor * taxa))})`, undo, month: cur.key };
    }
  }
}

/** Interpreta e executa uma mensagem. */
export async function runText(text: string, opts: { source: "whatsapp" | "app"; today?: string } = { source: "app" }): Promise<RunResult> {
  const today = opts.today ?? todayISO();
  await ensureMonth(monthKeyOf(today));
  let ds = await loadDataset();
  let c = computeAll(ds, today);
  let cur = c.overview.atual ?? c.months[c.months.length - 1];

  let intents: Intent[] | null = null;
  if (aiConfigured()) {
    try {
      intents = await aiParse(text, {
        today,
        contasEmAberto: [
          ...cur.recorrentes.filter((r) => !r.pago).map((r) => r.recurring.conta),
          ...cur.avulsas.filter((b) => !b.pago).map((b) => b.conta),
        ],
        ganhos: cur.incomes.map((i) => i.descricao),
      });
    } catch (e) {
      console.error("[ai] falhou, usando parser local:", e instanceof Error ? e.message : e);
    }
  }
  if (!intents) intents = parseMessage(text, today);

  const lines: string[] = [];
  const undo: UndoOp[] = [];
  let touched: string | undefined;
  for (const it of intents) {
    const r = await execute(it, c, cur, opts.source, today, ds.settings.taxaComissao);
    if (typeof r === "string") lines.push(r);
    else {
      lines.push(r.line);
      undo.push(...r.undo);
      touched = r.month ?? touched;
      // recalcula para o próximo passo enxergar a mudança
      ds = await loadDataset();
      c = computeAll(ds, today);
      cur = c.overview.atual ?? cur;
    }
  }

  const changed = undo.length > 0;
  const desfez = intents.some((i) => i.kind === "desfazer");
  if (changed) {
    await logAction(opts.source, lines.map(plain).join(" | ").slice(0, 500), undo);
  }
  let reply = lines.join("\n\n");
  if (changed || desfez) {
    if (desfez) {
      ds = await loadDataset();
      c = computeAll(ds, today);
    }
    reply += footer(monthOf(c, touched ?? cur.key) ?? c.overview.atual ?? undefined);
    if (changed && opts.source === "whatsapp") reply += `\n_Errou? Mande "desfazer"._`;
  }
  return { reply, changed: changed || desfez, headline: plain(lines[0] ?? "").split("\n")[0], intents };
}
