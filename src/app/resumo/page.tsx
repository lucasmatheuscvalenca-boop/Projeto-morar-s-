import Link from "next/link";
import { BarrasDuplas } from "@/components/Graficos";
import { SecaoLink } from "@/components/Secao";
import { ParaOndeVai } from "@/components/ParaOndeVai";
import { mesParaOnde, paraOnde } from "@/lib/paraOnde";
import { catsPorMesGuardado } from "@/lib/retrato";
import { MesesAntigos } from "@/components/MesesAntigos";
import { anoPassado, catsDoHistorico } from "@/lib/historico";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { computeResumo } from "@/lib/finance";
import { emDoTexto, formatoDaTabela } from "@/lib/larguraNum";
import { money, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { monthKeyOf, monthName, todayISO } from "@/lib/dates";
import { contaVazia } from "@/lib/comeco";
import { AbrirConversa } from "@/components/Gestos";
import { IconChevR } from "@/components/icons";
import { COMO_EVITAR, economiaDoAno } from "@/lib/economia";
import { vendaDe } from "@/lib/acesso";
import { ADMIN, readDocDe, usuarioAtual } from "@/lib/store";
import { fraseDasMensalidades, pertoDeRenovar, voltouParaVoce } from "@/lib/voltou";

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
  // cada mês com a parte do dia a dia e o quanto dele as anotações cobrem (a média acompanha os dias)
  const mesesDoApp = c.months.filter((m) => m.key <= mesHoje);
  const primeiroComGasto = mesesDoApp.find((m) => m.porCategoria.some((g) => g.total > 0.004))?.key;
  const doApp = mesesDoApp.map((m) => mesParaOnde(m, hoje, m.key === primeiroComGasto));
  const primeiro = doApp[0]?.key ?? mesHoje;
  // os meses com extrato guardado usam os mesmos números da tela de cada mês
  const doExtrato = Object.entries({ ...catsPorMesGuardado(doc.retrato), ...catsDoHistorico(doc.historico) }).filter(([k]) => k < primeiro).map(([key, cats]) => ({ key, cats }));
  const po = paraOnde([...doExtrato, ...doApp]);
  const periodo = linhas.length ? `${linhas[0].short.split("/")[0].toLowerCase()} a ${linhas[linhas.length - 1].short.split("/")[0].toLowerCase()}` : "";

  const antigos = anoPassado(doc.historico);
  const vazia = contaVazia(ds) && !antigos;
  // o dinheiro que escapou no ano (juros, multa, tarifa, anuidade e IOF dos gastos) e, à parte, as assinaturas canceladas
  // perto de renovar o plano: quanto a pessoa confirmou que já voltou, ao lado do preço (quem não paga não vê)
  const uid = await usuarioAtual();
  const admin = uid === ADMIN ? null : await readDocDe(ADMIN);
  const mensal = admin ? vendaDe(admin).preco : 0;
  const voltou = admin && pertoDeRenovar((admin.usuarios ?? []).find((u) => u.id === uid), hoje) ? voltouParaVoce(c, doc, hoje, mensal) : null;
  const eco = economiaDoAno(c, hoje, doc.assinaturas ?? {});
  const ecoMax = eco ? Math.max(...eco.porMes.map((x) => x.valor)) : 0;
  const ecoComValor = eco ? eco.porMes.filter((x) => x.valor > 0.004).length : 0;
  // a tabela de cada mês: com valores de seis dígitos ou mais, sem centavos; e a letra diminui só o quanto precisa
  // para o número mais comprido caber na coluna (--em: a largura dele em "em"; o CSS faz a conta com a largura da tabela)
  const todosDaTabela = [...linhas.flatMap((l) => [l.ganhos, l.contas, l.guardado]), total.ganhos, total.contas, total.guardado];
  // quem não guarda (e nunca guardou) não vê a coluna do guardado
  const semGuardado = !(meta > 0) && linhas.every((l) => Math.abs(l.guardado) < 0.005);
  const nt = formatoDaTabela(todosDaTabela);
  const emTabela = Math.max(4, ...todosDaTabela.map((v) => emDoTexto(nt(v)))).toFixed(2);

  // o dinheiro que escapou fica embaixo do "para onde vai" (é gasto também): as duas colunas ficam de alturas parecidas
  const ecoCartao = eco && (
    <>
      {eco && eco.total > 0.004 && (
        <section className="rs3-card eco-ano" aria-label={`Dinheiro que escapou em ${eco.ano}`}>
          <h2>Dinheiro que escapou em {eco.ano}</h2>
          <p className="rs3-sub">juros, multas e tarifas que saíram sem precisar</p>
          <b className="eco-total num"><V v={eco.total} /></b>
          {/* as barras só com dois meses ou mais: com um mês só, seriam onze barras vazias */}
          {ecoComValor >= 2 && (
            <div className="eco-barras" role="img" aria-label={`Mês a mês: ${eco.porMes.filter((x) => x.valor > 0).map((x) => `${monthName(x.mes)} ${money(x.valor)}`).join(", ")}`}>
              {eco.porMes.map((x) => (
                <span key={x.mes} className={x.mes > mesHoje ? "fut" : ""}>
                  <i style={{ height: `${ecoMax > 0 ? Math.max(x.valor > 0 ? 8 : 2, (x.valor / ecoMax) * 100) : 2}%` }} />
                  <small>{monthName(x.mes).charAt(0)}</small>
                </span>
              ))}
            </div>
          )}
          {/* cada fonte abre e mostra o que foi achado (o nome do gasto, o mês e o valor) */}
          <div className="eco-fontes">
            {eco.fontes.map((f) => (
              <details key={f.rotulo} className="dobra">
                <summary>
                  <span>{f.rotulo}<small>{f.meses === 1 && f.itens[0] ? `em ${monthName(f.itens[0].mes).toLowerCase()}` : `em ${f.meses} meses`}</small></span>
                  <b className="num"><V v={f.valor} /><i className="seta" aria-hidden="true">›</i></b>
                </summary>
                <ul className="eco-itens">
                  {f.itens.map((it, i) => (
                    <li key={i}>
                      <span>{it.nome}<small>{monthName(it.mes).toLowerCase()}</small></span>
                      <b className="num"><V v={it.valor} /></b>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
          {eco.fontes[0] && (
            <p className="eco-evitar"><b>Como evitar:</b> {COMO_EVITAR[eco.fontes[0].tipo]}</p>
          )}
          {eco.canceladas && !voltou && (
            <div className="eco-cancel">
              <span>Assinaturas que você cancelou<small>deixou de sair em {eco.canceladas.meses} {eco.canceladas.meses === 1 ? "mês" : "meses"}</small></span>
              <b className="num"><V v={eco.canceladas.valor} /></b>
            </div>
          )}
        </section>
      )}
      {/* só as assinaturas canceladas (nada escapou): um cartão pequeno e verde (perto de renovar, elas já estão em "Quanto já voltou") */}
      {eco && eco.total <= 0.004 && eco.canceladas && !voltou && (
        <section className="rs3-card eco-so-cancel" aria-label="Assinaturas que você cancelou">
          <div className="eco-cancel">
            <span>Assinaturas que você cancelou em {eco.ano}<small>deixou de sair em {eco.canceladas.meses} {eco.canceladas.meses === 1 ? "mês" : "meses"}</small></span>
            <b className="num"><V v={eco.canceladas.valor} /></b>
          </div>
        </section>
      )}
    </>
  );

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
            {po && <div className="rs3-col"><ParaOndeVai visoes={po.visoes} inicial={po.inicial} />{ecoCartao}</div>}
            <div className="rs3-col">
              {voltou && (
                <section className="rs3-card vt" aria-label="Quanto já voltou para você">
                  <h2>Quanto já voltou para você</h2>
                  <p className="rs3-sub">só o que você confirmou no app</p>
                  <b className="eco-total num"><V v={voltou.total} /></b>
                  {voltou.linhas.map((l) => (
                    <div className="eco-cancel" key={l.rotulo}>
                      <span>{l.rotulo}<small>{l.detalhe}</small></span>
                      <b className="num"><V v={l.valor} /></b>
                    </div>
                  ))}
                  <p className="eco-evitar">{fraseDasMensalidades(voltou, mensal)}</p>
                </section>
              )}
              {(meta > 0 || r.acumulado > 0.004) && <section className="rs3-card" aria-label="O que você guardou">
                <h2>O que você guardou</h2>
                <p className="rs3-sub">{periodo ? `de ${periodo}` : "desde o começo"}</p>
                {/* o guardado em destaque numa linha só e, embaixo, as duas medidas lado a lado: nenhum número divide espaço com outro */}
                <div className="rs3-tres">
                  <div className="rs3-g"><span>Guardado</span><b className="num"><V v={r.acumulado} /></b></div>
                  <div className="rs3-dois">
                    <div><span>Da renda</span><b className="num">{pct(r.pctRenda, 1)}</b></div>
                    {meta > 0 && <div><span>Meses nos {pct(meta)}</span><b className="num">{comMeta > 0 ? `${bateram} de ${comMeta}` : "—"}</b></div>}
                  </div>
                </div>
              </section>}
              {!po && ecoCartao}
              {linhas.length > 0 && (
                <section className="rs3-card rs3-meses" aria-label="Como foi cada mês">
                  <h2>Como foi cada mês</h2>
                  <p className="rs3-sub">{periodo || (semGuardado ? "ganhos e contas" : "ganhos, contas e guardado")}</p>
                  <BarrasDuplas rotulo="Ganhos e contas por mês" legA="Ganhos" legB="Contas" dados={linhas.map((l) => ({ rotulo: l.short.split("/")[0], a: l.ganhos - l.saldoRepassado, b: l.contas, href: `/mes/${l.key}` }))} />
                  <div className={`a-tbl num rs3-tbl${semGuardado ? " sem-g" : ""}`} style={{ ["--em" as string]: emTabela }}>
                    <div className="a-tr h cr"><span>Mês</span><span className="r">Ganhos</span><span className="r">Contas</span>{!semGuardado && <span className="r">Guardado</span>}</div>
                    {linhas.map((l) => (
                      <Link href={`/mes/${l.key}`} className="a-tr cr" key={l.key}>
                        <span>{l.short.split("/")[0]}{l.status === "aberto" && <span className="sub">aberto</span>}</span>
                        <span className="r"><Valor simbolo={false} texto={nt(l.ganhos)} /></span>
                        <span className="r"><Valor simbolo={false} texto={nt(l.contas)} /></span>
                        {!semGuardado && <span className="r">
                          <Valor simbolo={false} texto={nt(l.guardado)} />
                          {l.guardado > 0 && <span className={`sub ${l.bateu === false ? "neg" : ""}`}>{pct(l.pct, 1)}</span>}
                        </span>}
                      </Link>
                    ))}
                    <div className="a-tr t cr">
                      <span>Total</span>
                      <span className="r"><Valor simbolo={false} texto={nt(total.ganhos)} /></span>
                      <span className="r"><Valor simbolo={false} texto={nt(total.contas)} /></span>
                      {!semGuardado && <span className="r"><Valor simbolo={false} texto={nt(total.guardado)} /></span>}
                    </div>
                  </div>
                  {/* o relatório do mês fica no fim deste cartão (antes era uma caixa sozinha embaixo) */}
                  <Link href="/semana" className="rs3-rel-link">
                    <span><b>Minha semana</b><small>o cartão para compartilhar, com ou sem os valores</small></span>
                    <IconChevR />
                  </Link>
                  <Link href={`/relatorio/${atual?.key ?? linhas[linhas.length - 1]?.key ?? ""}`} className="rs3-rel-link">
                    <span><b>Relatório do mês</b><small>para salvar em PDF ou baixar a planilha</small></span>
                    <IconChevR />
                  </Link>
                </section>
              )}
              {atual && linhas.length === 0 && (
                <div className="secoes rs3-rel"><SecaoLink href="/semana" titulo="Minha semana" sub="o cartão para compartilhar, com ou sem os valores" /><SecaoLink href={`/relatorio/${atual.key}`} titulo="Relatório do mês" sub="para salvar em PDF ou baixar a planilha" /></div>
              )}
            </div>
          </div>
          {antigos && <MesesAntigos a={antigos} media={doc.mesesAntigos === "media"} hoje={hoje} />}
        </div>
      )}
    </main>
  );
}
