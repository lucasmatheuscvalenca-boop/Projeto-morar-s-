import { NextResponse, type NextRequest } from "next/server";
import { todayISO } from "@/lib/dates";
import { computeAll, NOME_FORMA } from "@/lib/finance";
import { datasetOf, exportBackup } from "@/lib/repo";
import { mutate, readDoc } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const csvCell = (v: unknown) => {
  let s = v == null ? "" : typeof v === "number" ? String(v).replace(".", ",") : String(v);
  // um nome vindo do extrato que começa com "=" ou "@" rodaria como fórmula na planilha: vira texto
  if (typeof v === "string" && /^[=+@\t\r]|^-./.test(s)) s = `'${s}`;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: NextRequest) {
  const b = await exportBackup();
  const hoje = todayISO();
  if (req.nextUrl.searchParams.get("formato") === "csv") {
    const c = computeAll(datasetOf(await readDoc()), hoje);
    // um mês só (o relatório do mês) ou todos
    const mes = req.nextUrl.searchParams.get("mes");
    const meses = mes && /^\d{4}-\d{2}$/.test(mes) ? c.months.filter((m) => m.key === mes) : c.months;
    const rows: unknown[][] = [["Mês", "Grupo", "Descrição", "Parcela", "Tipo", "Dia", "Valor", "Situação", "Categoria", "Como pagou", "Origem"]];
    for (const m of meses) {
      for (const i of m.incomes) rows.push([m.key, "Ganho", i.descricao, "", i.tipo, i.dia ?? "", i.ganho, i.status, "", "", ""]);
      for (const r of m.recorrentes) rows.push([m.key, "Parcelas e contas fixas", r.recurring.conta, r.parcela, r.recurring.tipo, r.recurring.dia ?? "", r.valor, r.status, r.cat, "", ""]);
      for (const x of m.avulsas) rows.push([m.key, "Contas avulsas e gastos", x.conta, "", x.tipo, x.dia ?? "", x.valor, x.status, x.cat, x.forma ? NOME_FORMA[x.forma] : "", x.origem]);
      for (const x of m.comprasCartao) rows.push([m.key, "Compras no cartão", x.conta, x.parcelas && x.parcelas > 1 ? `${x.parcelas}x` : "", x.tipo, x.dia ?? "", x.valor, "Na fatura", x.cat, "crédito", x.origem]);
      if (m.guardado) rows.push([m.key, "Guardado", "Guardado este mês", "", "", "", m.guardado, "", "", "", ""]);
    }
    const csv = "\ufeff" + rows.map((r) => r.map(csvCell).join(";")).join("\n");
    const nome = meses.length === 1 ? `relatorio-${meses[0].key}` : `controle-financeiro-${hoje}`;
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}.csv"` } });
  }
  // a última cópia baixada (o lembrete mensal usa esta data)
  await mutate((d) => {
    d.saude = { ...(d.saude ?? {}), baixadoEm: new Date().toISOString() };
  }).catch(() => null);
  return new NextResponse(JSON.stringify(b, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="backup-controle-${hoje}.json"` },
  });
}
