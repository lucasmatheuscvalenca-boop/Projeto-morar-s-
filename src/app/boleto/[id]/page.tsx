// O boleto de uma conta, aberto pelo aviso do dia do vencimento: o código para copiar e pagar no banco, e o "Já paguei".
import Link from "next/link";
import { toggleBillAction } from "@/app/actions";
import { Copiar } from "@/components/Copiar";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { daysInMonth, isoDate, parseISO, todayISO } from "@/lib/dates";
import { money } from "@/lib/money";
import { readDoc } from "@/lib/store";
import { linhaBonita } from "@/lib/boleto";

export const dynamic = "force-dynamic";

export default async function Boleto({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const doc = await readDoc();
  const b = Number.isInteger(id) ? doc.bills.find((x) => x.id === id) : undefined;
  const hoje = todayISO();
  if (!b || !b.codigo)
    return (
      <main className="wrap sub-largo">
        <TopBar titulo="Boleto" voltar="/agenda" />
        <p className="muted boleto-vazio">Não achei esse boleto. Ele pode ter sido apagado. As contas do mês estão na <Link href="/agenda">Agenda</Link>.</p>
      </main>
    );
  const { y, m } = parseISO(`${b.month}-01`);
  const vence = b.dia ? isoDate(y, m, Math.min(b.dia, daysInMonth(y, m))) : null;
  const quando = !vence ? "sem dia de vencimento" : vence === hoje ? "vence hoje" : vence < hoje ? `venceu em ${vence.slice(8, 10)}/${vence.slice(5, 7)}` : `vence em ${vence.slice(8, 10)}/${vence.slice(5, 7)}`;
  return (
    <main className="wrap sub-largo">
      <TopBar titulo="Boleto" voltar="/agenda" />
      <section className="boleto-pag">
        <span className="muted">{b.conta}</span>
        <b className="boleto-valor num"><Valor texto={money(b.valor)} /></b>
        <span className={vence && vence < hoje && !b.pago ? "neg" : "muted"}>{b.pago ? "Pago" : quando}</span>
        <div className="boleto-cx">
          <span className="muted small">Código do boleto</span>
          <code className="boleto-cod num">{linhaBonita(b.codigo)}</code>
          <div className="boleto-btns">
            <Copiar texto={b.codigo.replace(/\D/g, "")} rotulo="Copiar código" />
            {!b.pago && (
              <form action={toggleBillAction}>
                <input type="hidden" name="id" value={b.id} />
                <input type="hidden" name="pago" value="1" />
                <button className="btn small primary">Já paguei</button>
              </form>
            )}
          </div>
        </div>
        <p className="muted small">Cole o código no app do seu banco, em Pagar boleto. Depois de pagar, toque em Já paguei.</p>
      </section>
    </main>
  );
}
