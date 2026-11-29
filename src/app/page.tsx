import Link from "next/link";
import { createNextMonthAction } from "@/app/actions";
import { CabecalhoMes, Painel } from "@/components/Painel";
import { QuickInput } from "@/components/QuickInput";
import { TabelaContas, type LinhaConta } from "@/components/TabelaContas";
import { M, Section, StatusMesChip } from "@/components/ui";
import { money, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { TextBar } from "@/components/TextBar";
import { Valor } from "@/components/Valor";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const { ds, c } = await getComputed();
  const o = c.overview;
  const m = o.atual ?? c.months[c.months.length - 1];
  const ultimo = c.months[c.months.length - 1]?.key;

  const abertas: LinhaConta[] = [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ key: `r${r.recurring.id}`, conta: r.recurring.conta, parcela: r.parcela, valor: r.valor, status: r.status })),
    ...m.avulsas.filter((b) => !b.pago).map((b) => ({ key: `b${b.id}`, conta: b.conta, parcela: "—", valor: b.valor, status: b.status })),
  ];
  const recentes: LinhaConta[] = [...m.avulsas.filter((b) => b.pago), ...m.comprasCartao]
    .filter((b) => b.origem !== "planilha")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 3)
    .map((b) => ({ key: `g${b.id}`, conta: b.conta, parcela: "—", valor: b.valor, status: b.noCartao ? "Cartão" : b.status, whatsapp: b.origem === "whatsapp" }));
  const linhas = [...abertas.slice(0, 6), ...recentes];

  return (
    <main className="wrap">
      <CabecalhoMes m={m} />
      <Painel m={m} metaGuardar={ds.settings.metaGuardar} />

      <div className="card" style={{ marginTop: 12 }}>
        <div className="small muted" style={{ marginBottom: 8 }}>Anote do mesmo jeito que no WhatsApp</div>
        <QuickInput />
      </div>

      <Section title="Contas do mês" aside={<Link className="linkbtn" href={`/mes/${m.key}`}>abrir o mês</Link>}>
        <TabelaContas linhas={linhas} vazio="Tudo pago por aqui." />
      </Section>

      <div className="linha-barra">
        <span>Reserva de emergência</span>
        <TextBar r={o.reservaPct} n={16} sufixo={pct(o.reservaPct)} />
      </div>
      <div className="tiny muted" style={{ margin: "2px 2px 0", textAlign: "right" }}>
        Guardado {<Valor texto={money(o.totalGuardado)} />} de {<Valor texto={money(o.metaReserva)} />} (6 meses de contas)
      </div>

      <Section title="Meses" aside="toque para abrir">
        <div className="list">
          {c.months.map((v) => (
            <Link href={`/mes/${v.key}`} className="item" key={v.key}>
              <div className="grow">
                <div className="title">
                  {v.label}
                  {v.key === o.atual?.key && <span className="muted small"> · você está aqui</span>}
                </div>
                <div className="meta">Contas <M v={v.contas} /> · Guardado <M v={v.guardado} dash /></div>
              </div>
              <div className="right">
                <StatusMesChip s={v.status} />
                <div className="tiny muted" style={{ marginTop: 4 }}>Acum. <M v={v.guardadoAcumulado} /></div>
              </div>
            </Link>
          ))}
        </div>
        <form action={createNextMonthAction} style={{ marginTop: 10 }}>
          <input type="hidden" name="last" value={ultimo ?? ""} />
          <button className="btn block">Criar o próximo mês</button>
        </form>
      </Section>

      <div className="btns" style={{ marginTop: 16 }}>
        <Link className="btn" href="/contas">Contas fixas e parcelas</Link>
        <Link className="btn" href="/resumo">Resumo</Link>
      </div>
    </main>
  );
}
