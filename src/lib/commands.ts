// Executa o que a mensagem pediu (do WhatsApp ou do campo rápido do app) e monta a resposta.

import { aiParse, recordUsage } from "./ai";
import { aiState } from "./config";
import { addMonths, formatDay, monthKeyOf, parseISO, todayISO } from "./dates";
import { computeAll, type Computed, type IncomeView, type MonthView } from "./finance";
import { money, pct, r2 } from "./money";
import { parseMessage, type Intent } from "./parser";
import { datasetOf, getComputed, ops } from "./repo";
import { mutate, readDoc, type Doc, type UndoOp, trimTail } from "./store";
import { bestMatch, plain } from "./text";
import { categorizar } from "./categorias";
import { avisarLimites } from "./limites";

export const AJUDA = `Eu sou o seu banqueiro: anoto tudo no seu controle. Exemplos:

*Gastos*
gastei 45,90 no mercado
uber 23 ontem
comprei tênis 299 no cartão (vai para a fatura)

*Contas*
paguei o telefone
paguei 670 do cartão

*Ganhos*
recebi 900 do Dr. Silva
fechei contrato de 15 mil com Dr. Fulano
guardei 1000

*Consultas*
resumo · contas · a receber · gastos

*nada hoje* avisa que não gastou nada (e os lembretes param por hoje).
*desfazer* apaga o último lançamento.`;

export interface RunResult {
  reply: string;
  changed: boolean;
  /** Linha curta para a notificação no celular. */
  headline: string;
  intents: Intent[];
  /** true quando quem entendeu a mensagem foi o Claude (e não o leitor próprio). */
  claude: boolean;
}

function footer(m: MonthView | undefined): string {
  if (!m) return "";
  return `\n\nGaste como quiser: *${money(m.gasteComoQuiser)}*\nA pagar ${money(m.aPagar)} · A receber ${money(m.aReceber)}`;
}

export function resumoTexto(m: MonthView): string {
  const st = m.status === "finalizado" ? "finalizado" : `${m.diasUteisRestantes} ${m.diasUteisRestantes === 1 ? "dia útil restante" : "dias úteis restantes"}`;
  const meta = m.metaBatida ? "meta batida" : `faltam ${money(m.precisoGanhar - m.ganhos)}`;
  return [
    `*${m.label}* · ${st}`,
    ``,
    `Ganhos ${money(m.ganhos)} · preciso ${money(m.precisoGanhar)} (${meta})`,
    `Recebido ${money(m.recebido)} · A receber ${money(m.aReceber)}`,
    `Contas ${money(m.contas)} · Pago ${money(m.pago)} · A pagar ${money(m.aPagar)}`,
    m.totalCartao ? `No cartão (vai para a fatura) ${money(m.totalCartao)}` : null,
    `Guardado ${money(m.guardado ?? 0)} de ${money(m.guardadoPrevisto)} (${pct(m.guardadoPct)})`,
    ``,
    `Gaste como quiser: *${money(m.gasteComoQuiser)}*`,
  ].filter((x) => x !== null).join("\n");
}

function contasTexto(m: MonthView): string {
  const abertas = [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: `${r.recurring.conta}${r.parcela !== "—" ? ` (${r.parcela})` : ""}`, valor: r.valor, status: r.status })),
    ...m.avulsas.filter((b) => !b.pago).map((b) => ({ nome: b.conta, valor: b.valor, status: b.status })),
  ];
  if (!abertas.length) return `Todas as contas de ${m.label.toLowerCase()} estão pagas.`;
  const linhas = abertas.map((a) => `${a.nome}: ${money(a.valor)}${a.status === "Vencida" ? " · vencida" : ""}`);
  return `*Contas em aberto · ${m.label}*\n${linhas.join("\n")}\nTotal *${money(m.aPagar)}*\n\nQuando pagar, mande "paguei" e o nome da conta.`;
}

function receberTexto(m: MonthView): string {
  const pend = m.incomes.filter((i) => i.falta > 0.004);
  if (!pend.length) return `Nada a receber em ${m.label.toLowerCase()}.`;
  const linhas = pend.map((i) => `${i.descricao}: ${money(i.falta)}${i.status === "Parcial" ? " (parcial)" : ""}`);
  return `*A receber · ${m.label}*\n${linhas.join("\n")}\nTotal *${money(m.aReceber)}*`;
}

function gastosTexto(m: MonthView): string {
  const todos = [...m.avulsas, ...m.comprasCartao].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
  if (!todos.length) return `Nenhum gasto lançado em ${m.label.toLowerCase()} ainda.`;
  const linhas = todos.map((b) => `${b.dia ? `${String(b.dia).padStart(2, "0")} · ` : ""}${b.conta}: ${money(b.valor)}${b.noCartao ? " (cartão)" : ""}`);
  return `*Últimos lançamentos · ${m.label}*\n${linhas.join("\n")}`;
}

interface Step {
  line: string;
  undo: UndoOp[];
  month?: string;
}

function receive(d: Doc, i: IncomeView, valor: number | null): { undo: UndoOp[]; texto: string } {
  const ja = i.recebido;
  let patch: Parameters<typeof ops.updateIncome>[2];
  let texto: string;
  if (valor == null) {
    patch = { status: "Recebido", valorRecebido: null };
    texto = `${money(i.falta)}, agora *recebido*`;
  } else {
    const total = r2(ja + valor);
    if (total >= i.ganho - 0.005) {
      patch = { status: "Recebido", valorRecebido: null };
      if (total > i.ganho + 0.005 && !i.auto) patch.ganhoManual = total;
      texto = `${money(valor)}, agora *recebido*${patch.ganhoManual ? ` (ganho ajustado para ${money(total)})` : ""}`;
    } else {
      patch = { status: "Parcial", valorRecebido: total };
      texto = `${money(valor)}, *parcial* (faltam ${money(i.ganho - total)})`;
    }
  }
  return { undo: ops.updateIncome(d, i.id, patch), texto };
}

const MUDA = new Set(["gasto", "pagar", "recebimento", "guardar", "contrato", "desfazer", "nada"]);

function execute(it: Intent, d: Doc, c: Computed, cur: MonthView, source: string, today: string): Step | string {
  const taxa = d.settings.taxaComissao;
  switch (it.kind) {
    case "ajuda":
      return AJUDA;
    case "desconhecido":
      return `Não entendi. Tente algo como *gastei 50 no mercado*, *paguei o telefone* ou *resumo*. Mande *ajuda* para ver os exemplos.`;
    case "consulta":
      if (it.tipo === "contas") return contasTexto(cur);
      if (it.tipo === "receber") return receberTexto(cur);
      if (it.tipo === "gastos") return gastosTexto(cur);
      return resumoTexto(cur);
    case "nada": {
      ops.atividade(d);
      d.atividade.nadaEm = today;
      return "Certo: hoje sem gastos. Hoje não cobro mais você; amanhã eu volto a perguntar.";
    }
    case "desfazer": {
      const s = ops.undoLast(d);
      return s ? `Desfeito: ${s}` : "Não há nada para desfazer.";
    }
    case "gasto": {
      const month = monthKeyOf(it.data);
      const undo = ops.addBill(d, { month, conta: it.descricao, tipo: "Variável", dia: parseISO(it.data).d, valor: it.valor, pago: true, noCartao: it.noCartao, origem: source });
      const quando = it.data === today ? "" : ` (${formatDay(it.data)})`;
      return { line: `Anotado: *${money(it.valor)}* · ${it.descricao} (${categorizar(it.descricao)})${quando}${it.noCartao ? "\nNo cartão: entra na fatura, não soma duas vezes." : ""}`, undo, month };
    }
    case "pagar": {
      const month = monthKeyOf(it.data);
      const m = c.months.find((v) => v.key === month) ?? cur;
      type Cand = { nome: string; rec?: MonthView["recorrentes"][number]; bill?: MonthView["avulsas"][number] };
      const abertas: Cand[] = [
        ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: r.recurring.conta, rec: r })),
        ...m.avulsas.filter((b) => !b.pago).map((b) => ({ nome: b.conta, bill: b })),
      ];
      const hit = bestMatch(it.descricao, abertas, (x) => x.nome);
      if (hit?.rec) {
        const undo = ops.setRecurringPaid(d, hit.rec.recurring.id, m.key, true);
        const dif = it.valor != null && Math.abs(it.valor - hit.rec.valor) > 0.005 ? `\nO valor cadastrado é ${money(hit.rec.valor)}; para mudar, edite em Contas fixas e parcelas.` : "";
        return { line: `Paga: *${hit.rec.recurring.conta}*${hit.rec.parcela !== "—" ? ` (${hit.rec.parcela})` : ""} · ${money(hit.rec.valor)}${dif}`, undo, month: m.key };
      }
      if (hit?.bill) {
        const novoValor = it.valor ?? hit.bill.valor;
        const undo = ops.updateBill(d, hit.bill.id, { pago: true, valor: novoValor });
        const ajuste = Math.abs(novoValor - hit.bill.valor) > 0.005 ? ` (era ${money(hit.bill.valor)})` : "";
        return { line: `Paga: *${hit.bill.conta}* · ${money(novoValor)}${ajuste}`, undo, month: m.key };
      }
      const jaPaga = bestMatch(it.descricao, [...m.recorrentes.filter((r) => r.pago).map((r) => r.recurring.conta), ...m.avulsas.filter((b) => b.pago && b.origem === "planilha").map((b) => b.conta)], (x) => x);
      if (jaPaga && it.valor == null) return `*${jaPaga}* já estava paga em ${m.label.toLowerCase()}.`;
      if (it.valor != null) {
        const undo = ops.addBill(d, { month, conta: it.descricao || "Pagamento", dia: parseISO(it.data).d, valor: it.valor, pago: true, origem: source });
        return { line: `Anotado: *${money(it.valor)}* · ${it.descricao || "Pagamento"}`, undo, month };
      }
      return `Não achei a conta “${it.descricao}” em aberto.\n\n${contasTexto(m)}`;
    }
    case "recebimento": {
      const hit = it.de ? bestMatch(it.de, cur.incomes, (i) => i.descricao) : null;
      if (hit) {
        if (hit.falta <= 0.004 && it.valor == null) return `*${hit.descricao}* já está como recebido.`;
        const r = receive(d, hit, it.valor);
        return { line: `Recebido de *${hit.descricao}*: ${r.texto}`, undo: r.undo, month: cur.key };
      }
      // Era de um mês anterior? Abate do "Saldo do mês anterior".
      const prev = c.months.find((v) => v.key === addMonths(cur.key, -1));
      const prevHit = prev && it.de ? bestMatch(it.de, prev.incomes.filter((i) => i.falta > 0.004), (i) => i.descricao) : null;
      if (prev && prevHit) {
        const saldo = cur.incomes.find((i) => i.auto && i.ganho > 0.004);
        const r = receive(d, saldo ?? prevHit, it.valor ?? prevHit.falta);
        const onde = saldo ? "abati do *saldo do mês anterior*" : `anotei em ${prev.label.toLowerCase()}`;
        return { line: `Recebido de *${prevHit.descricao}* (de ${prev.label.toLowerCase()}): ${onde}, ${r.texto}`, undo: r.undo, month: saldo ? cur.key : prev.key };
      }
      if (it.valor != null) {
        const descricao = it.de || "Recebimento";
        const undo = ops.addIncome(d, { month: cur.key, descricao, tipo: "Outro", valorSistema: null, ganhoManual: it.valor, status: "Recebido", valorRecebido: null, obs: `Lançado pelo ${source === "whatsapp" ? "WhatsApp" : "app"}` });
        return { line: `Novo ganho: *${money(it.valor)}* · ${descricao} (recebido)`, undo, month: cur.key };
      }
      return `Não achei “${it.de}” nos ganhos de ${cur.label.toLowerCase()}.\n\n${receberTexto(cur)}`;
    }
    case "guardar": {
      const novo = r2((cur.guardado ?? 0) + it.valor);
      const undo = ops.setGuardado(d, cur.key, novo);
      const p = cur.guardadoPrevisto ? ` · ${pct(novo / cur.guardadoPrevisto)} da meta de ${money(cur.guardadoPrevisto)}` : "";
      return { line: `Guardado: *${money(it.valor)}*. Total no mês ${money(novo)}${p}`, undo, month: cur.key };
    }
    case "contrato": {
      const undo = ops.addIncome(d, { month: cur.key, descricao: it.cliente, tipo: "Comissão", valorSistema: it.valor, ganhoManual: null, status: "Pendente", valorRecebido: null, obs: null });
      return { line: `Contrato: *${it.cliente}* · ${money(it.valor)} (comissão prevista ${money(r2(it.valor * taxa))})`, undo, month: cur.key };
    }
  }
}

/** Interpreta e executa uma mensagem. */
export async function runText(text: string, opts: { source: "whatsapp" | "app"; today?: string } = { source: "app" }): Promise<RunResult> {
  const today = opts.today ?? todayISO();
  const { doc, c: c0 } = await getComputed(today);
  const cur0 = c0.overview.atual ?? c0.months[c0.months.length - 1];

  let intents: Intent[] | null = null;
  let viaClaude = false;
  const pre = parseMessage(text, today);
  if (pre.length === 1 && (pre[0].kind === "nada" || pre[0].kind === "desfazer")) intents = pre;
  const ai = aiState(doc, today);
  if (!intents && ai.ligado && ai.key) {
    try {
      const r = await aiParse(
        text,
        {
          today,
          contasEmAberto: [...cur0.recorrentes.filter((r) => !r.pago).map((r) => r.recurring.conta), ...cur0.avulsas.filter((b) => !b.pago).map((b) => b.conta)],
          ganhos: cur0.incomes.map((i) => i.descricao),
        },
        { apiKey: ai.key, model: ai.model },
      );
      intents = r.intents;
      viaClaude = true;
      await recordUsage(r.costUsd, today);
    } catch (e: any) {
      if (e?.costUsd) await recordUsage(e.costUsd, today).catch(() => {});
      console.error("[ai] falhou, usando o leitor próprio:", e instanceof Error ? e.message : e);
    }
  }
  if (!intents) intents = parseMessage(text, today);
  const lista = intents;

  const run = (d: Doc) => {
    const lines: string[] = [];
    const undo: UndoOp[] = [];
    let touched: string | undefined;
    for (const it of lista) {
      const c = computeAll(datasetOf(d), today);
      const cur = c.overview.atual ?? c.months[c.months.length - 1];
      const r = execute(it, d, c, cur, opts.source, today);
      if (typeof r === "string") lines.push(r);
      else {
        lines.push(r.line);
        undo.push(...r.undo);
        touched = r.month ?? touched;
      }
    }
    if (undo.length) ops.log(d, opts.source, lines.map(plain).join(" | "), undo);
    const cf = computeAll(datasetOf(d), today);
    const fm = cf.months.find((v) => v.key === (touched ?? monthKeyOf(today))) ?? cf.overview.atual ?? undefined;
    return { lines, changed: undo.length > 0, fm };
  };

  const muda = lista.some((i) => MUDA.has(i.kind));
  const out = muda ? await mutate(run) : run(await readDoc());

  const desfez = lista.some((i) => i.kind === "desfazer");
  if (out.changed && out.fm) {
    const avisos = await avisarLimites(out.fm.key, today).catch(() => []);
    for (const av of avisos) out.lines.push(`Atenção: ${av.texto}`);
  }
  let reply = out.lines.join("\n\n");
  if (out.changed || desfez) {
    reply += footer(out.fm);
    if (out.changed && opts.source === "whatsapp") reply += `\n\nErrou? Mande "desfazer".`;
  }
  const agora = new Date().toISOString();
  await mutate((d) => {
    d.conversa = trimTail([...d.conversa, { de: "voce", texto: text.slice(0, 1000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply.slice(0, 3000), at: agora, via: opts.source, claude: viaClaude }], 120);
  }).catch(() => {});
  return { reply, changed: out.changed || desfez, headline: plain(out.lines[0] ?? "").split("\n")[0], intents: lista, claude: viaClaude };
}
