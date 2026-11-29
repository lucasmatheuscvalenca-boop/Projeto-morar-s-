import Link from "next/link";
import { deleteRecurringAction, saveRecurringAction } from "@/app/actions";
import { Chip, M } from "@/components/ui";
import { addMonths, formatDate, monthDiff, monthKeyOf, monthShort, todayISO } from "@/lib/dates";
import type { Recurring } from "@/lib/finance";
import { getComputed } from "@/lib/repo";
import { TopBar } from "@/components/TopBar";
import { IconChevL } from "@/components/icons";
import { CategoriaSelect } from "@/components/forms";
import { categorizar } from "@/lib/categorias";

export const dynamic = "force-dynamic";

const fmt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

function Form({ r }: { r?: Recurring }) {
  return (
    <form action={saveRecurringAction} className="edit">
      {r && <input type="hidden" name="id" value={r.id} />}
      <div className="fields">
        <label className="field full"><span>Conta</span><input className="input" name="conta" defaultValue={r?.conta} required /></label>
        <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" defaultValue={fmt(r?.valor)} required /></label>
        <label className="field"><span>Mês de início</span><input className="input" type="month" name="inicio" defaultValue={r?.inicio.slice(0, 7) ?? monthKeyOf(todayISO())} required /></label>
        <label className="field"><span>Nº de parcelas</span><input className="input" name="parcelas" inputMode="numeric" defaultValue={r?.parcelas ?? ""} placeholder="vazio = fixa" /></label>
        <label className="field"><span>Dia do vencimento</span><input className="input" name="dia" inputMode="numeric" defaultValue={r?.dia ?? ""} placeholder="opcional" /></label>
        <CategoriaSelect atual={r?.categoria} auto={r ? categorizar(r.conta) : undefined} full />
      </div>
      <div className="btns">
        <button className="btn primary small">{r ? "Salvar" : "Adicionar"}</button>
        {r && <button className="btn small danger" formAction={deleteRecurringAction}>Excluir</button>}
      </div>
    </form>
  );
}

export default async function Contas() {
  const { ds } = await getComputed();
  const hoje = monthKeyOf(todayISO());
  const rows = ds.recurring.map((r) => {
    const k = monthDiff(r.inicio.slice(0, 7), hoje) + 1;
    const acabou = r.parcelas != null && k > r.parcelas;
    const fim = r.parcelas != null ? addMonths(r.inicio.slice(0, 7), r.parcelas - 1) : null;
    return { r, k, acabou, fim, futura: k < 1 };
  }).sort((x, y) => Number(x.acabou) - Number(y.acabou));
  return (
    <main className="wrap">
      <TopBar><Link href="/plano" className="mes-nav"><IconChevL /><span>Plano</span></Link></TopBar>
      <header className="a-head">
        <div>
          <h1>Contas fixas e parcelas</h1>
          <div className="sub">Cadastre uma vez e cada mês mostra a conta sozinho. Nº de parcelas em branco = conta fixa todo mês. O dia do vencimento liga os avisos no celular.</div>
        </div>
      </header>
      <div className="list">
        {rows.length === 0 && <div className="empty">Nenhuma conta cadastrada.</div>}
        {rows.map(({ r, k, acabou, fim, futura }) => (
          <details key={r.id}>
            <summary>
              <div className={`item ${acabou ? "done" : ""}`}>
                <div className="grow">
                  <div className="title ellipsis">{r.conta}</div>
                  <div className="meta">
                    desde {formatDate(r.inicio).slice(3)}
                    {fim ? ` · até ${monthShort(fim)}` : " · todo mês"}
                    {r.dia ? ` · vence dia ${r.dia}` : ""}
                  </div>
                </div>
                <div className="right">
                  <M v={r.valor} />
                  <div>
                    {acabou ? <Chip>Acabou</Chip> : futura ? <Chip>Começa depois</Chip> : r.parcelas ? <Chip tone="accent">{k}/{r.parcelas}</Chip> : <Chip>Fixa</Chip>}
                  </div>
                </div>
              </div>
            </summary>
            <Form r={r} />
          </details>
        ))}
        <details>
          <summary><div className="item"><span className="linkbtn">+ Nova conta fixa ou parcela</span></div></summary>
          <Form />
        </details>
      </div>
      <p className="tiny muted" style={{ margin: "10px 2px" }}>Dica: não apague as que já acabaram — elas somem sozinhas dos meses seguintes e continuam nos meses passados.</p>
    </main>
  );
}
