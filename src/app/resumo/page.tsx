import Link from "next/link";
import { BarrasDuplas } from "@/components/Graficos";
import { SecaoLink } from "@/components/Secao";
import { ParaOndeVai } from "@/components/ParaOndeVai";
import { paraOnde } from "@/lib/paraOnde";
import { catsPorMesGuardado } from "@/lib/retrato";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { computeResumo } from "@/lib/finance";
import { emDoTexto, formatoDaTabela } from "@/lib/larguraNum";
import { money, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { monthKeyOf, monthName, todayISO } from "@/lib/dates";
import { contaVazia } from "@/lib/comeco";
import { AbrirConversa } from "@/components/Gestos";
import { economiaDoAno } from "@/lib/economia";

export const dynamic = "force-dynamic";

const V = ({ v }: { v: number | null }) => <Valor texto={money(v, { dash: true })} />;

/** Aba Resumo: o que já aconteceu. Para onde vai o dinheiro de um lado; o que ficou guardado, cada mês e o relatório do outro. */
export default async function ResumoPage() {
  const { doc, ds, c } = await getComputed();
  const hoje = todayISO();
  const atual = c.overview.atual;
  const r = computeResumo(c.months, ds.settings);
  const linhas = r.linhas.filter((l) => l.status !== "futuro");
  const soma = (f: (l: (typeof linhas)[number]) => number) => linhas.reduce((a, l) => a + f(l), 0);
  const total = {
    ganhos: soma((l) => l.ganhos) - soma((l) => l.saldoRepassado),
    contas: soma((l) => l.contas),
    guardado: soma((l) => l.guardado),
  };
  const bateram = r.linhas.filter((l) => l.bateu === true).length;
  const comMeta = r.comMeta;
  const meta = ds.settings.metaGuardar;
  // para onde vai o dinheiro: os meses do app e, antes deles, os meses passados que o extrato mostrou
  const mesHoje = monthKeyOf(hoje);
  const doApp = c.months.filter((m) => m.key <= mesHoje).map((m) => ({ key: m.key, cats: Object.fromEntries(m.porCategoria.map((g) => [g.categoria, g.total])), aberto: m.key === mesHoje }));
  const primeiro = doApp[0]?.key ?? mesHoje;
  const doExtrato = Object.entries(catsPorMesGuardado(doc.retrato)).filter(([k]) => k < primeiro).map(([key, cats]) => ({ key, cats }));
  const po = paraOnde([...doExtrato, ...doApp]);
  const periodo = linhas.length ? `${linhas[0].short.split("/")[0].toLowerCase()} a ${linhas[linhas.length - 1].short.split("/")[0].toLowerCase()}` : "";

  const vazia = contaVazia(ds);
  // a economia achada no ano: juros, multa, tarifa, anuidade e IOF dos gastos, e as assinaturas canceladas
  const eco = economiaDoAno(c, hoje, doc.assinaturas ?? {});
  const ecoMax = eco ? Math.max(...eco.porMes.map((x) => x.valor)) : 0;
  // a tabela de cada mês: com valores de seis dígitos ou mais, sem centavos; e a letra diminui só o quanto precisa
  // para o número mais comprido caber na coluna (--em: a largura dele em "em"; o CSS faz a conta com a largura da tabela)
  const todosDaTabela = [...linhas.flatMap((l) => [l.ganhos, l.contas, l.guardado]), total.ganhos, total.contas, total.guardado];
  const nt = formatoDaTabela(todosDaTabela);
  const emTabela = Math.max(4, ...todosDaTabela.map((v) => emDoTexto(nt(v)))).toFixed(2);

  return (
    <main className="wrap largo">
      <TopBar titulo="Resumo" />

      {/* quem acabou de entrar e ainda não anotou nada: o convite para o primeiro ganho */}
      {vazia && (
        <div className="cz-tela-wrap">
          <section className="convite-vazio cz-tela" aria-label="Comece pelo primeiro ganho">
            <b>Seu resumo começa aqui</b>
            <p>Quando você anotar o primeiro ganho, eu mostro quanto entrou, quanto saiu e para onde vai o seu dinheiro.</p>
            <AbrirConversa className="btn primary" texto="recebi ">Anotar meu primeiro ganho</AbrirConversa>
            <p className="cz-ex">Pode ser do seu jeito, por exemplo: “recebi 2.500 de salário”.</p>
          </section>
        </div>
      )}

      {/* o gráfico de para onde vai de um lado; o que ficou guardado e a história dos meses do outro.
          Em tela estreita (celular, iPad em pé) um embaixo do outro, na mesma ordem. */}
      {!vazia && (
        <div className="rs3">
          <div className={`rs3-grade ${po ? "" : "so"}`}>
            {po && <div className="rs3-col"><ParaOndeVai visoes={po.visoes} inicial={po.inicial} /></div>}
            <div className="rs3-col">
              <section className="rs3-card" aria-label="O que você guardou">
                <h2>O que você guardou</h2>
                <p className="rs3-sub">{periodo ? `de ${periodo}` : "desde o começo"}</p>
                {/* o guardado em destaque numa linha só e, embaixo, as duas medidas lado a lado: nenhum número divide espaço com outro */}
                <div className="rs3-tres">
                  <div className="rs3-g"><span>Guardado</span><b className="num"><V v={r.acumulado} /></b></div>
                  <div className="rs3-dois">
                    <div><span>Da renda</span><b className="num">{pct(r.pctRenda, 1)}</b></div>
                    <div><span>Meses nos {pct(meta)}</span><b className="num">{comMeta > 0 ? `${bateram} de ${comMeta}` : "—"}</b></div>
                  </div>
                </div>
              </section>
              {eco && (
                <section className="rs3-card eco-ano" aria-label="Economia achada no ano">
                  <h2>Economia achada em {eco.ano}</h2>
                  <p className="rs3-sub">juros, tarifas e assinaturas que dá para não pagar</p>
                  <b className="eco-total num"><V v={eco.total} /></b>
                  <div className="eco-barras" role="img" aria-label={`Mês a mês: ${eco.porMes.filter((x) => x.valor > 0).map((x) => `${monthName(x.mes)} ${money(x.valor)}`).join(", ")}`}>
                    {eco.porMes.map((x) => (
                      <span key={x.mes} className={x.mes > mesHoje ? "fut" : ""}>
                        <i style={{ height: `${ecoMax > 0 ? Math.max(x.valor > 0 ? 8 : 2, (x.valor / ecoMax) * 100) : 2}%` }} />
                        <small>{monthName(x.mes).charAt(0)}</small>
                      </span>
                    ))}
                  </div>
                  <div className="eco-fontes">
                    {eco.fontes.map((f) => (
                      <div key={f.rotulo}>
                        <span>{f.rotulo}<small>{f.meses} {f.meses === 1 ? "mês" : "meses"}</small></span>
                        <b className="num"><V v={f.valor} /></b>
                      </div>
                    ))}
                  </div>
                </section>
              )}
              {linhas.length > 0 && (
                <section className="rs3-card rs3-meses" aria-label="Como foi cada mês">
                  <h2>Como foi cada mês</h2>
                  <p className="rs3-sub">{periodo || "ganhos, contas e guardado"}</p>
                  <BarrasDuplas rotulo="Ganhos e contas por mês" legA="Ganhos" legB="Contas" dados={linhas.map((l) => ({ rotulo: l.short.split("/")[0], a: l.ganhos - l.saldoRepassado, b: l.contas, href: `/mes/${l.key}` }))} />
                  <div className="a-tbl num rs3-tbl" style={{ ["--em" as string]: emTabela }}>
                    <div className="a-tr h cr"><span>Mês</span><span className="r">Ganhos</span><span className="r">Contas</span><span className="r">Guardado</span></div>
                    {linhas.map((l) => (
                      <Link href={`/mes/${l.key}`} className="a-tr cr" key={l.key}>
                        <span>{l.short.split("/")[0]}{l.status === "aberto" && <span className="sub">aberto</span>}</span>
                        <span className="r"><Valor simbolo={false} texto={nt(l.ganhos)} /></span>
                        <span className="r"><Valor simbolo={false} texto={nt(l.contas)} /></span>
                        <span className="r">
                          <Valor simbolo={false} texto={nt(l.guardado)} />
                          {l.guardado > 0 && <span className={`sub ${l.bateu === false ? "neg" : ""}`}>{pct(l.pct, 1)}</span>}
                        </span>
                      </Link>
                    ))}
                    <div className="a-tr t cr">
                      <span>Total</span>
                      <span className="r"><Valor simbolo={false} texto={nt(total.ganhos)} /></span>
                      <span className="r"><Valor simbolo={false} texto={nt(total.contas)} /></span>
                      <span className="r"><Valor simbolo={false} texto={nt(total.guardado)} /></span>
                    </div>
                  </div>
                </section>
              )}
              {(atual || linhas.length > 0) && (
                <div className="secoes rs3-rel"><SecaoLink href={`/relatorio/${atual?.key ?? linhas[linhas.length - 1]?.key ?? ""}`} titulo="Relatório do mês" sub="para salvar em PDF ou baixar a planilha" /></div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
