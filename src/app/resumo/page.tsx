import Link from "next/link";
import { BarrasDuplas } from "@/components/Graficos";
import { Grande } from "@/components/Grande";
import { Secao, SecaoLink } from "@/components/Secao";
import { ParaOndeVai } from "@/components/ParaOndeVai";
import { paraOnde } from "@/lib/paraOnde";
import { catsPorMesGuardado } from "@/lib/retrato";
import { TopBar } from "@/components/TopBar";
import { Chip } from "@/components/ui";
import { Valor } from "@/components/Valor";
import { computeResumo } from "@/lib/finance";
import { money, numBR, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { DiaADiaLista } from "@/components/DiaADia";
import { diaADia } from "@/lib/diaADia";
import { monthKeyOf, monthName, todayISO } from "@/lib/dates";
import { contaVazia } from "@/lib/comeco";
import { AbrirConversa } from "@/components/Gestos";

export const dynamic = "force-dynamic";

const V = ({ v }: { v: number | null }) => <Valor texto={money(v, { dash: true })} />;

/** Aba Resumo: o que já aconteceu. Para onde vai o dinheiro no topo e o resto em linhas que abrem no lugar. */
export default async function ResumoPage() {
  const { doc, ds, c } = await getComputed();
  const hoje = todayISO();
  const atual = c.overview.atual;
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
  const comMeta = r.comMeta;
  const meta = ds.settings.metaGuardar;
  const nomeAtual = atual ? monthName(atual.key).toLowerCase() : "";
  // para onde vai o dinheiro: os meses do app e, antes deles, os meses passados que o extrato mostrou
  const mesHoje = monthKeyOf(hoje);
  const doApp = c.months.filter((m) => m.key <= mesHoje).map((m) => ({ key: m.key, cats: Object.fromEntries(m.porCategoria.map((g) => [g.categoria, g.total])), aberto: m.key === mesHoje }));
  const primeiro = doApp[0]?.key ?? mesHoje;
  const doExtrato = Object.entries(catsPorMesGuardado(doc.retrato)).filter(([k]) => k < primeiro).map(([key, cats]) => ({ key, cats }));
  const po = paraOnde([...doExtrato, ...doApp]);
  const periodo = linhas.length ? `${linhas[0].short.split("/")[0].toLowerCase()} a ${linhas[linhas.length - 1].short.split("/")[0].toLowerCase()}` : "";

  return (
    <main className="wrap largo">
      <TopBar titulo="Resumo" />

      {/* quem acabou de entrar e ainda não anotou nada: o convite para o primeiro ganho */}
      {contaVazia(ds) && (
        <section className="convite-vazio" aria-label="Comece pelo primeiro ganho">
          <b>Seu resumo começa aqui</b>
          <p>Quando você anotar o primeiro ganho, eu mostro quanto entrou, quanto saiu e para onde vai o seu dinheiro.</p>
          <AbrirConversa className="btn primary" texto="recebi ">Anotar meu primeiro ganho</AbrirConversa>
          <p className="cz-ex">Pode ser do seu jeito, por exemplo: “recebi 2.500 de salário”.</p>
        </section>
      )}

      {/* celular e iPad em pé: o que entrou, saiu e ficou guardado, e a rosca de para onde foi */}
      {atual && (
        <div className="rs-cel">
          <section className="esg" aria-label={`Entradas, saídas e guardado em ${nomeAtual}`}>
            <div className="esg-tit">Em {nomeAtual}</div>
            <div className="esg-l"><span className="esg-ic entra" aria-hidden="true">↑</span><span className="esg-n">Entradas</span><b className="num"><V v={atual.ganhos} /></b></div>
            <div className="esg-l"><span className="esg-ic sai" aria-hidden="true">↓</span><span className="esg-n">Saídas</span><b className="num"><V v={atual.contas} /></b></div>
            <div className="esg-l"><span className="esg-ic guarda" aria-hidden="true">✓</span><span className="esg-n">Guardado</span><b className="num"><V v={atual.guardado ?? 0} /></b></div>
          </section>
          {po && <ParaOndeVai visoes={po.visoes} inicial={po.inicial} />}
        </div>
      )}

      {/* computador e iPad deitado: para onde vai o dinheiro abre a tela */}
      {po ? (
        <div className="po-pc"><ParaOndeVai visoes={po.visoes} inicial={po.inicial} /></div>
      ) : !atual ? (
        <section className="destaque" aria-label="Guardado">
          <div className="d-rot">Guardado até agora</div>
          <div className="d-num num"><Grande v={r.acumulado} /></div>
        </section>
      ) : null}

      <div className="secoes painel-secoes">
        {atual && dd && dd.grupos.length > 0 && (
          <div className="pcol pcol-a">
          <Secao id="resumo:diaadia" fixaNoPc titulo="Dia a dia" sub={dd.grupos.flatMap((g) => g.nomes).slice(0, 3).join(", ") || "gastos pequenos"} valor={<V v={dd.total} />}>
            <DiaADiaLista dados={dd} />
          </Secao>
          </div>
        )}

        <div className="pcol pcol-b">
        <Secao id="resumo:medias" fixaNoPc titulo="Médias" sub={n ? (n === 1 ? "do mês fechado" : `dos ${n} meses fechados`) : "aparecem quando o primeiro mês fechar"} valor={r.pctRenda != null ? `${pct(r.pctRenda, 1)} guardado` : undefined}>
          <div className="sl"><span className="sl-n">Ganhos por mês</span><b className="sl-v num"><V v={r.mediaGanhos} /></b></div>
          <div className="sl"><span className="sl-n">Contas por mês</span><b className="sl-v num"><V v={r.mediaContas} /></b></div>
          <div className="sl"><span className="sl-n">Guardado por mês</span><b className="sl-v num"><V v={r.mediaGuardado} /></b></div>
          <div className="sl"><span className="sl-n">Da renda guardado</span><b className="sl-v num">{pct(r.pctRenda, 1)}</b></div>
          <div className="sl">
            <span className="sl-n">Meses que guardaram {pct(meta)}<small>{comMeta > 0 ? `${bateram} de ${comMeta}${comMeta < n ? " · o primeiro mês não conta" : ""}` : n > 0 ? "o primeiro mês não conta" : `${bateram} de ${comMeta}`}</small></span>
            {comMeta > 0 ? <Chip tone={bateram === comMeta ? "good" : "warn"}>{bateram === comMeta ? "Todos" : `${comMeta - bateram} abaixo`}</Chip> : <span />}
          </div>
          <div className="sl"><span className="sl-n">Guardado até agora</span><b className="sl-v num"><V v={r.acumulado} /></b></div>
          {n >= 2 && <div className="sl"><span className="sl-n">Ganhos, do primeiro ao último mês</span><b className="sl-v num">{pct(r.receitaVar, 1, true)}</b></div>}
          {n >= 2 && <div className="sl"><span className="sl-n">Contas, do primeiro ao último mês</span><b className="sl-v num">{pct(r.custosVar, 1, true)}</b></div>}
        </Secao>

        </div>

        <div className="pcol pcol-c">
        <SecaoLink href={`/relatorio/${atual?.key ?? linhas[linhas.length - 1]?.key ?? ""}`} titulo="Relatório do mês" sub="para salvar em PDF ou baixar a planilha" />
        <Secao id="resumo:meses" fixaNoPc titulo="Como foi cada mês" sub={periodo || "ganhos, contas e guardado"} valor={<V v={total.guardado} />}>
          <BarrasDuplas rotulo="Ganhos e contas por mês" legA="Ganhos" legB="Contas" dados={linhas.map((l) => ({ rotulo: l.short.split("/")[0], a: l.ganhos - l.saldoRepassado, b: l.contas, href: `/mes/${l.key}` }))} />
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
        </Secao>
        </div>
      </div>
    </main>
  );
}
