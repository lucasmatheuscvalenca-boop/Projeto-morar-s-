import { larguraDaColuna } from "@/lib/larguraNum";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { Imprimir } from "@/components/Imprimir";
import { CatIcon } from "@/components/CatIcon";
import { addMonths, isMonthKey, monthKeyOf, monthName, todayISO } from "@/lib/dates";
import { NOME_FORMA } from "@/lib/finance";
import { livreDoMes } from "@/lib/diaADia";
import { money, pct, r2 } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { abertos, emAberto } from "@/lib/emprestimos";

export const dynamic = "force-dynamic";

const ddmm = (key: string, dia: number | null | undefined) => (dia ? `${String(dia).padStart(2, "0")}/${key.slice(5, 7)}` : "—");

/** O relatório de um mês, pronto para salvar em PDF (imprimir) ou baixar em planilha. */
export default async function Relatorio({ params }: { params: Promise<{ mes: string }> }) {
  const { mes } = await params;
  if (!isMonthKey(mes)) notFound();
  const { c, doc } = await getComputed();
  const m = c.months.find((x) => x.key === mes);
  if (!m) notFound();
  const hoje = todayISO();
  const atual = monthKeyOf(hoje);
  const nome = monthName(mes);
  const ano = mes.slice(0, 4);
  const gastos = [...m.avulsas.filter((b) => !b.fatura), ...m.comprasCartao].sort((a, b) => (a.dia ?? 0) - (b.dia ?? 0));
  // a coluna "Como" só aparece se algum gasto disser como foi pago (vazia, ela só empurra o valor para a borda)
  const temComo = gastos.some((b) => b.noCartao || b.forma || b.banco);
  const contas = [...m.recorrentes.filter((r) => r.noCartao == null).map((r) => ({ nome: r.recurring.conta, sub: r.parcela !== "—" ? `parcela ${r.parcela}` : "conta fixa", dia: r.recurring.dia, valor: r.valor, pago: r.pago })), ...m.avulsas.filter((b) => b.fatura).map((b) => ({ nome: b.conta, sub: "fatura", dia: b.dia, valor: b.valor, pago: b.pago }))].sort((a, b) => (a.dia ?? 99) - (b.dia ?? 99));
  const totalGastos = r2(gastos.reduce((a, b) => a + b.valor, 0));
  const totalContas = r2(contas.reduce((a, b) => a + b.valor, 0));
  const totalCats = m.porCategoria.reduce((a, g) => a + g.total, 0);
  // mês que já passou: o que sobrou de verdade (com o que foi guardado de fato), igual à tela do mês
  const livre = mes < monthKeyOf(hoje) ? m.gasteComoQuiser : livreDoMes(m).livre;
  const devendo = abertos(doc);
  const anterior = c.months.find((x) => x.key === addMonths(mes, -1));
  const seguinte = c.months.find((x) => x.key === addMonths(mes, 1) && x.key <= atual);
  const rotuloLivre = mes === atual ? "Livre no mês" : mes < atual ? "Sobrou" : "Previsto";

  return (
    <main className="wrap sub-largo relatorio">
      <div className="so-tela"><TopBar titulo="Relatório" voltar="/resumo" /></div>
      <header className="rel-cab">
        <div>
          <div className="rel-marca">Meu Banqueiro</div>
          <h1>{nome} de {ano}</h1>
          <div className="muted small">Gerado em {hoje.slice(8, 10)}/{hoje.slice(5, 7)}/{hoje.slice(0, 4)}{mes === atual ? " · o mês ainda está em andamento" : ""}</div>
        </div>
        <div className="rel-acoes so-tela">
          <Imprimir>Salvar em PDF</Imprimir>
          <a className="btn" href={`/api/exportar?formato=csv&mes=${mes}`}>Baixar planilha</a>
        </div>
      </header>
      <nav className="rel-nav so-tela">
        {anterior ? <Link href={`/relatorio/${anterior.key}`}>← {monthName(anterior.key)}</Link> : <span />}
        {seguinte ? <Link href={`/relatorio/${seguinte.key}`}>{monthName(seguinte.key)} →</Link> : <span />}
      </nav>

      <section className="rel-totais num" style={{ ["--rt-min" as string]: `${larguraDaColuna([m.ganhos, totalContas, totalGastos, m.guardado ?? 0, livre].map((v) => money(v)), 18, 120) + 26}px` }}>
        <div><span>{m.ganhos - m.recebido > 0.004 ? "Ganhos" : "Entrou"}</span><b>{money(m.ganhos)}</b>{m.ganhos - m.recebido > 0.004 ? <small>recebido {money(m.recebido)}</small> : null}</div>
        <div><span>Contas</span><b>{money(totalContas)}</b></div>
        <div><span>Gastos</span><b>{money(totalGastos)}</b></div>
        <div><span>Guardou</span><b>{money(m.guardado ?? 0)}</b></div>
        <div className={livre < 0 ? "neg" : ""}><span>{rotuloLivre}</span><b>{money(livre)}</b></div>
      </section>

      <section className="rel-bloco">
        <h2>Para onde vai</h2>
        <table className="rel-tab num">
          <thead><tr><th>Categoria</th><th className="r">Total</th><th className="r">Do total</th><th className="r">Limite</th></tr></thead>
          <tbody>
            {m.porCategoria.map((g) => {
              const lim = doc.limites[g.categoria];
              return (
                <tr key={g.categoria}>
                  <td><span className="rel-cat"><CatIcon cat={g.categoria} size={20} />{g.categoria}</span></td>
                  <td className="r">{money(g.total)}</td>
                  <td className="r">{totalCats > 0 ? pct(g.total / totalCats) : "—"}</td>
                  <td className={`r ${lim && g.total > lim ? "neg" : ""}`}>{lim ? `${money(lim)} (${pct(g.total / lim)})` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="rel-bloco">
        <h2>Contas · {money(totalContas)}</h2>
        <table className="rel-tab num">
          <thead><tr><th>Dia</th><th>Conta</th><th className="r">Valor</th><th className="r">Situação</th></tr></thead>
          <tbody>
            {contas.map((x, i) => (
              <tr key={i}><td>{ddmm(mes, x.dia)}</td><td>{x.nome} <span className="muted">· {x.sub}</span></td><td className="r">{money(x.valor)}</td><td className={`r ${x.pago ? "" : "neg"}`}>{x.pago ? "paga" : "a pagar"}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="rel-bloco">
        <h2>Gastos · {money(totalGastos)}</h2>
        <table className="rel-tab num">
          <thead><tr><th>Dia</th><th>Gasto</th><th>Categoria</th>{temComo && <th className="rel-como">Como</th>}<th className="r">Valor</th></tr></thead>
          <tbody>
            {gastos.map((b) => {
              const como = `${b.noCartao ? `crédito${b.parcelas && b.parcelas > 1 ? ` ${b.parcelas}x` : ""}` : b.forma ? NOME_FORMA[b.forma] : ""}${b.banco ? ` · ${b.banco}` : ""}`;
              // no celular o "Como" desce para baixo do nome: como coluna, ele empurrava o valor para fora do cartão
              return (
                <tr key={b.id}><td>{ddmm(mes, b.dia)}</td><td>{b.conta}{temComo && como && <small className="rel-como-sub">{como}</small>}</td><td>{b.cat}</td>{temComo && <td className="rel-como">{como}</td>}<td className="r">{money(b.valor)}</td></tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="rel-bloco">
        <h2>Ganhos · {money(m.ganhos)}</h2>
        <table className="rel-tab num">
          <thead><tr><th>Ganho</th><th>Tipo</th><th className="r">Valor</th><th className="r">Situação</th></tr></thead>
          <tbody>
            {m.incomes.filter((i) => i.ganho > 0.004).map((i) => (
              <tr key={i.id}><td>{i.descricao}</td><td>{i.tipo}</td><td className="r">{money(i.ganho)}</td><td className="r">{i.falta > 0.004 ? `falta ${money(i.falta)}` : "recebido"}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      {mes === atual && devendo.length > 0 && (
        <section className="rel-bloco">
          <h2>Quem me deve · {money(devendo.reduce((a, e) => a + emAberto(e), 0))}</h2>
          <table className="rel-tab num">
            <tbody>
              {devendo.map((e) => <tr key={e.id}><td>{e.pessoa}</td><td>{e.vence ? `devolve ${e.vence.slice(8, 10)}/${e.vence.slice(5, 7)}` : ""}</td><td className="r">{money(emAberto(e))}</td></tr>)}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}
