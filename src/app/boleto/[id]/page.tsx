// O boleto de uma conta, aberto pelo aviso do dia do vencimento: o código para copiar e pagar no banco, e o "Já paguei".
import Link from "next/link";
import { toggleBillAction } from "@/app/actions";
import { Copiar } from "@/components/Copiar";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { CodigoDeBarras } from "@/components/CodigoDeBarras";
import { lerBoleto } from "@/lib/boleto";
import { daysInMonth, isoDate, monthName, parseISO, todayISO } from "@/lib/dates";
import { money } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import type { MonthView } from "@/lib/finance";
import { CodigoBoleto } from "@/components/CodigoBoleto";

export const dynamic = "force-dynamic";

const MOSTRA = 7;

/** O que falta pagar no mês (já que a pessoa vai abrir o banco): contas fixas e avulsas, sem o gasto previsto. */
function faltamNoMes(mm: MonthView | undefined, semId?: number) {
  if (!mm) return [];
  return [
    ...mm.recorrentes.filter((r) => !r.pago && r.recurring.semana == null && r.valor > 0.004).map((r) => ({ chave: `r${r.recurring.id}`, nome: r.recurring.conta, valor: r.valor, dia: r.recurring.dia ?? null, boleto: null as number | null })),
    ...mm.avulsas
      .filter((x) => !x.pago && x.id !== semId && !(x.previsto && x.tipo === "Variável"))
      .map((x) => ({ chave: `b${x.id}`, nome: x.conta, valor: x.pagoParcial ? x.valor - x.pagoParcial : x.valor, dia: x.dia ?? null, boleto: x.codigo ? x.id : null })),
  ].sort((a, z) => (a.dia ?? 99) - (z.dia ?? 99) || a.nome.localeCompare(z.nome));
}

/** "08/12" do dia de uma conta no mês (dia 31 em mês de 30 vira 30) */
function ddmmDe(mes: string) {
  const { y, m } = parseISO(`${mes}-01`);
  return (dia: number | null) => (dia ? `${String(Math.min(dia, daysInMonth(y, m))).padStart(2, "0")}/${String(m).padStart(2, "0")}` : "sem dia");
}

function ListaDoMes({ lista, ddmm }: { lista: ReturnType<typeof faltamNoMes>; ddmm: (dia: number | null) => string }) {
  return (
    <ul className="boleto-outras">
      {lista.slice(0, MOSTRA).map((o) => (
        <li key={o.chave}>
          <span className="bo-n">{o.nome}</span>
          <span className="bo-d muted">{o.boleto ? <Link href={`/boleto/${o.boleto}`}>boleto · {ddmm(o.dia)}</Link> : ddmm(o.dia)}</span>
          <b className="bo-v num"><Valor texto={money(o.valor)} /></b>
        </li>
      ))}
    </ul>
  );
}

export default async function Boleto({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const hoje = todayISO();
  const { c, doc } = await getComputed(hoje);
  const b = Number.isInteger(id) ? doc.bills.find((x) => x.id === id) : undefined;
  if (!b || !b.codigo) {
    // boleto apagado (ou link velho): em vez de uma linha solta, o que ainda falta pagar no mês, num cartão (18/12)
    const mes = hoje.slice(0, 7);
    const lista = faltamNoMes(c.months.find((v) => v.key === mes));
    const total = lista.reduce((t, o) => t + o.valor, 0);
    const nomeMes = monthName(mes).toLowerCase();
    return (
      <main className="wrap sub-largo">
        <TopBar titulo="Boleto" voltar="/agenda" />
        <div className="boleto-tela boleto-so">
          <section className="boleto-lado boleto-nao">
            <h2>Não achei esse boleto</h2>
            <p className="muted">Ele pode ter sido apagado ou trocado por outro.</p>
            {lista.length ? (
              <>
                <h3>Ainda faltam em {nomeMes}</h3>
                <ListaDoMes lista={lista} ddmm={ddmmDe(mes)} />
                <p className="boleto-falta">
                  {lista.length > MOSTRA && <>E mais {lista.length - MOSTRA} na Agenda. </>}
                  Faltam <b className="num"><Valor texto={money(total)} /></b> para pagar em {nomeMes}.
                </p>
              </>
            ) : (
              <p className="boleto-falta">Tudo pago em {nomeMes}.</p>
            )}
            <Link href="/agenda" className="btn">Abrir a Agenda</Link>
          </section>
        </div>
      </main>
    );
  }
  const { y, m } = parseISO(`${b.month}-01`);
  const vence = b.dia ? isoDate(y, m, Math.min(b.dia, daysInMonth(y, m))) : null;
  const quando = !vence ? "sem dia de vencimento" : vence === hoje ? "vence hoje" : vence < hoje ? `venceu em ${vence.slice(8, 10)}/${vence.slice(5, 7)}` : `vence em ${vence.slice(8, 10)}/${vence.slice(5, 7)}`;
  const ddmm = ddmmDe(b.month);
  const outras = faltamNoMes(c.months.find((v) => v.key === b.month), b.id);
  const falta = outras.reduce((t, o) => t + o.valor, 0) + (b.pago ? 0 : b.valor);
  // o código de barras só com os dígitos conferidos (um número errado não seria lido pelo banco)
  const lido = lerBoleto(b.codigo, hoje);
  const barras = lido && lido.confere ? lido.barras : null;
  return (
    <main className="wrap sub-largo">
      <TopBar titulo="Boleto" voltar="/agenda" />
      <div className="boleto-tela">
        <section className="boleto-pag">
          <span className="muted">{b.conta}</span>
          <b className="boleto-valor num"><Valor texto={money(b.valor)} /></b>
          <span className={vence && vence < hoje && !b.pago ? "neg" : "muted"}>{b.pago ? "Pago" : quando}</span>
          <div className="boleto-cx">
            <span className="muted small">Código do boleto</span>
            <CodigoBoleto codigo={b.codigo} />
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
          {barras && (
            <div className="boleto-barras">
              <CodigoDeBarras barras={barras} />
              <span className="muted small">Ou pague pelo celular: no app do banco, em Pagar boleto, aponte a câmera para o código de barras.</span>
            </div>
          )}
        </section>
        <section className="boleto-lado" aria-label={`Também vencem em ${monthName(b.month).toLowerCase()}`}>
          <h2>Também vencem em {monthName(b.month).toLowerCase()}</h2>
          {outras.length ? (
            <ListaDoMes lista={outras} ddmm={ddmm} />
          ) : (
            <p className="muted">Nenhuma outra conta para pagar este mês.</p>
          )}
          <p className="boleto-falta">
            {outras.length > MOSTRA && <>E mais {outras.length - MOSTRA} na <Link href="/agenda">Agenda</Link>. </>}
            {falta > 0.004 ? <>{b.pago ? "Faltam" : "Com este, faltam"} <b className="num"><Valor texto={money(falta)} /></b> para pagar em {monthName(b.month).toLowerCase()}.</> : <>Tudo pago em {monthName(b.month).toLowerCase()}.</>}
          </p>
        </section>
      </div>
    </main>
  );
}
