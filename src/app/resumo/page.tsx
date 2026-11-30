import Link from "next/link";
import { BarrasDuplas } from "@/components/Graficos";
import { TopBar } from "@/components/TopBar";
import { Chip, M } from "@/components/ui";
import { Valor } from "@/components/Valor";
import { computeResumo } from "@/lib/finance";
import { money, numBR, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { DiaADiaCartao, GraficoLivre } from "@/components/DiaADia";
import { diaADia, livreDoMes, serieLivre } from "@/lib/diaADia";
import { monthName, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** Aba Resumo: só o que já aconteceu (meses fechados e o mês aberto). O que vem pela frente fica no Plano. */
export default async function ResumoPage() {
  const { doc, ds, c } = await getComputed();
  const hoje = todayISO();
  const atual = c.overview.atual;
  const livre = atual ? serieLivre(atual, hoje) : null;
  const dd = atual ? diaADia(c, atual, hoje, doc.limites ?? {}) : null;
  const r = computeResumo(c.months, ds.settings);
  const linhas = r.linhas.filter((l) => l.status !== "futuro");
  const n = r.finalizados;
  const soma = (f: (l: (typeof linhas)[number]) => number) => linhas.reduce((a, l) => a + f(l), 0);
  const total = {
    ganhos: soma((l) => l.ganhos) - soma((l) => l.saldoRepassado),
    contas: soma((l) => l.contas),
    guardado: soma((l) => l.guardado),
  };
  const bateram = r.linhas.filter((l) => l.bateu === true).length;
  const meta = ds.settings.metaGuardar;

  return (
    <main className="wrap">
      <TopBar>{linhas.length ? <span>{linhas[0].short} a {linhas[linhas.length - 1].short}</span> : null}</TopBar>
      <header className="a-head">
        <div>
          <h1>Resumo</h1>
          <div className="sub">Médias só dos meses fechados ({n}).</div>
        </div>
      </header>

      {atual && livre && livre.serie.length > 1 && (
        <section className="a-sec">
          <div className="a-h">Livre no mês <span>{monthName(atual.key).toLowerCase()}, dia a dia</span></div>
          <div className="card"><GraficoLivre serie={livre.serie} dias={livre.dias} inicial={livreDoMes(atual).inicial} /></div>
        </section>
      )}
      {atual && dd && <DiaADiaCartao dados={dd} mes={monthName(atual.key).toLowerCase()} />}

      <section className="painel">
        <div className="kpis num">
          <div><span className="l">Média de ganhos</span><span className="v"><Valor texto={money(r.mediaGanhos)} /></span></div>
          <div><span className="l">Média de contas</span><span className="v"><Valor texto={money(r.mediaContas)} /></span></div>
          <div><span className="l">Média guardada</span><span className="v"><Valor texto={money(r.mediaGuardado)} /></span></div>
          <div><span className="l">Da renda guardado</span><span className="v">{pct(r.pctRenda, 1)}</span></div>
        </div>
        <div className="grupo num">
          <div className="a-line">
            <span>Meses que guardaram {pct(meta)}</span>
            <span className="row" style={{ gap: 8 }}>
              <span>{bateram} de {n}</span>
              {n > 0 && <Chip tone={bateram === n ? "good" : "warn"}>{bateram === n ? "Todos" : `${n - bateram} abaixo`}</Chip>}
            </span>
          </div>
          <div className="a-line"><span>Guardado até agora</span><M v={r.acumulado} /></div>
        </div>
      </section>

      <section className="a-sec">
        <div className="a-h">Ganhos e contas <span>toque num mês</span></div>
        <BarrasDuplas rotulo="Ganhos e contas por mês" legA="Ganhos" legB="Contas" dados={linhas.map((l) => ({ rotulo: l.short.split("/")[0], a: l.ganhos - l.saldoRepassado, b: l.contas, href: `/mes/${l.key}` }))} />
      </section>

      <section className="a-sec">
        <div className="a-h">Mês a mês <span>em R$ · toque para abrir</span></div>
        <div className="a-tbl num">
          <div className="a-tr h cr"><span>Mês</span><span className="r">Ganhos</span><span className="r">Contas</span><span className="r">Guardado</span></div>
          {linhas.map((l) => (
            <Link href={`/mes/${l.key}`} className="a-tr cr" key={l.key}>
              <span>{l.short.split("/")[0]}{l.status === "aberto" && <span className="sub">aberto</span>}</span>
              <span className="r"><Valor simbolo={false} texto={numBR(l.ganhos)} /></span>
              <span className="r"><Valor simbolo={false} texto={numBR(l.contas)} /></span>
              <span className="r">
                <Valor simbolo={false} texto={numBR(l.guardado)} />
                {l.guardado > 0 && <span className={`sub ${l.bateu === false ? "neg" : ""}`}>{pct(l.pct, 1)}</span>}
              </span>
            </Link>
          ))}
          <div className="a-tr t cr">
            <span>Total</span>
            <span className="r"><Valor simbolo={false} texto={numBR(total.ganhos)} /></span>
            <span className="r"><Valor simbolo={false} texto={numBR(total.contas)} /></span>
            <span className="r"><Valor simbolo={false} texto={numBR(total.guardado)} /></span>
          </div>
        </div>
        <div className="a-note">O total de ganhos desconta o saldo que passa de um mês para o outro, para não contar duas vezes.</div>
      </section>

      {n >= 2 && (
        <section className="a-sec">
          <div className="a-h">Do primeiro ao último mês fechado</div>
          <div className="a-tbl num">
            <div className="a-tr ci"><span>Ganhos</span><span className="r">{pct(r.receitaVar, 1, true)}</span></div>
            <div className="a-tr ci"><span>Contas</span><span className="r">{pct(r.custosVar, 1, true)}</span></div>
          </div>
        </section>
      )}
    </main>
  );
}
