import { Fragment } from "react";
import { deleteRecurringAction, responderAssinaturaAction, saveRecurringAction } from "@/app/actions";
import { painelDeAssinaturas, type AssinaturaDoPainel } from "@/lib/assinaturas";
import { Chip, M } from "@/components/ui";
import { monthKeyOf, monthName, monthShort, todayISO } from "@/lib/dates";
import { comoEra, DIAS_SEMANA, listaCartoes, vezesNoMes, type Recurring } from "@/lib/finance";
import { getComputed } from "@/lib/repo";
import { bancoDoCartao } from "@/lib/cartaoBanco";
import { TopBar } from "@/components/TopBar";
import { MarcaIcon } from "@/components/CatIcon";
import { Grande } from "@/components/Grande";
import { BarrasEmpilhadas, Rosca } from "@/components/Graficos";
import { AbrirConversa } from "@/components/Gestos";
import { CategoriaSelect } from "@/components/forms";
import { categoriaDe, categorizarCom, catsDe, type CatsDaPessoa } from "@/lib/categorias";
import { contasDoAno, linhasDasContas, pesoNoGanho, projecaoContas, textoDoPeso, type ContaDoAno, type LinhaConta } from "@/lib/contasFixas";
import "../contas-fixas.css";

export const dynamic = "force-dynamic";

const fmt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
const curto = (k: string) => monthShort(k).toLowerCase();

function Form({ r, cats }: { r?: Recurring; cats?: CatsDaPessoa }) {
  return (
    <form action={saveRecurringAction} className="edit">
      {r && <input type="hidden" name="id" value={r.id} />}
      <div className="fields">
        <label className="field full"><span>Conta</span><input className="input" name="conta" defaultValue={r?.conta} required /></label>
        <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" defaultValue={fmt(r?.valor)} required /></label>
        <label className="field"><span>Mês de início</span><input className="input" type="month" name="inicio" defaultValue={r?.inicio.slice(0, 7) ?? monthKeyOf(todayISO())} required /></label>
        <label className="field"><span>Nº de parcelas</span><input className="input" name="parcelas" inputMode="numeric" defaultValue={r?.parcelas ?? ""} placeholder="vazio = fixa" /></label>
        <label className="field"><span>Dia do vencimento</span><input className="input" name="dia" inputMode="numeric" defaultValue={r?.dia ?? ""} placeholder="opcional" /></label>
        <label className="field"><span>Repete</span>
          <select key={String(r?.semana ?? "")} className="input" name="semana" defaultValue={r?.semana != null ? String(r.semana) : ""}>
            <option value="">Todo mês</option>
            {DIAS_SEMANA.map((n, i) => <option key={n} value={i}>Toda {n} (valor de cada vez)</option>)}
          </select>
        </label>
        <CategoriaSelect atual={r?.categoria} auto={r ? categorizarCom(r.conta, cats?.regras) : undefined} proprias={cats?.proprias} full />
      </div>
      <div className="btns">
        <button className="btn primary small">{r ? "Salvar" : "Adicionar"}</button>
        {r && <button className="btn small danger" formAction={deleteRecurringAction}>Excluir</button>}
      </div>
    </form>
  );
}

/** Uma conta: toca e abre para corrigir ou excluir. */
function Linha({ x, cats, mesHoje, banco }: { x: LinhaConta<Recurring>; cats: CatsDaPessoa; mesHoje: string; banco?: string | null }) {
  const { r, k, estado, fim } = x;
  const parcela = r.parcelas != null;
  const feitas = parcela ? Math.min(Math.max(k, 0), r.parcelas!) : 0;
  // (o mês já pago conta como ela era: a que passou de 300 por mês para 100 por semana)
  const era = comoEra(r, mesHoje), vezes = era.semana != null ? vezesNoMes(era.semana, mesHoje, era.inicio) : null;
  const partes: string[] = [];
  if (estado === "acabou") partes.push(fim ? `acabou em ${curto(fim)}` : "acabou");
  else if (estado === "futura") {
    partes.push(`começa em ${curto(r.inicio.slice(0, 7))}`);
    if (parcela) partes.push(`${r.parcelas} ${r.parcelas === 1 ? "parcela" : "parcelas"}`);
  } else if (parcela && fim) partes.push(feitas === r.parcelas ? "esta é a última" : `acaba em ${curto(fim)}`);
  if (r.semana != null) {
    partes.push(`toda ${DIAS_SEMANA[r.semana]}`);
    if (estado === "ativa" && vezes) partes.push(`${vezes} ${vezes === 1 ? "vez" : "vezes"} em ${monthName(mesHoje).toLowerCase()}`);
  } else if (r.dia) partes.push(parcela || estado !== "ativa" ? `dia ${r.dia}` : `vence dia ${r.dia}`);
  else if (!parcela && estado === "ativa") partes.push("todo mês");
  if (!parcela && estado !== "acabou" && fim) partes.push(`até ${curto(fim)}`);
  return (
    <details className={`cf-l ${estado}`}>
      <summary>
        <span className="cf-ic"><MarcaIcon nome={r.conta} cat={categoriaDe(r, cats.regras)} banco={banco} size={34} /></span>
        <span className="cf-nome">
          <b>{r.conta}</b>
          <small>{partes.map((x) => x.replace(/ /g, "\u00a0")).join(" · ")}</small>
          {parcela && estado === "ativa" && (
            <span className="cf-and">
              <span className="cf-barra" aria-hidden="true"><i style={{ width: `${(feitas / r.parcelas!) * 100}%` }} /></span>
              <small className="num">{feitas} de {r.parcelas}</small>
            </span>
          )}
        </span>
        <span className="cf-v">
          <M v={estado === "ativa" ? x.noMes : r.valor} />
          {estado === "futura" && <Chip>Começa depois</Chip>}
          {estado === "ativa" && vezes != null && vezes !== 1 && <small><M v={era.valor} /> cada</small>}
        </span>
      </summary>
      <Form r={r} cats={cats} />
    </details>
  );
}

const MESES_DO_ANO = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));

/** A conta de uma vez por ano: o mês do ano em vez do mês de início (ela cai sempre no mesmo mês). */
function FormAnual({ r, cats, mesHoje }: { r?: Recurring; cats?: CatsDaPessoa; mesHoje: string }) {
  return (
    <form action={saveRecurringAction} className="edit">
      {r && <input type="hidden" name="id" value={r.id} />}
      <input type="hidden" name="anual" value="1" />
      <div className="fields">
        <label className="field full"><span>Conta</span><input className="input" name="conta" defaultValue={r?.conta} placeholder="IPVA, IPTU, seguro do carro, anuidade" required /></label>
        <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" defaultValue={fmt(r?.valor)} required /></label>
        <label className="field"><span>Mês em que vence</span>
          <select className="input" name="mes" defaultValue={String(Number((r?.inicio ?? mesHoje).slice(5, 7)))}>
            {MESES_DO_ANO.map((mm) => <option key={mm} value={Number(mm)}>{monthName(`2026-${mm}`)}</option>)}
          </select>
        </label>
        <label className="field"><span>Dia do vencimento</span><input className="input" name="dia" inputMode="numeric" defaultValue={r?.dia ?? ""} placeholder="opcional" /></label>
        <CategoriaSelect atual={r?.categoria} auto={r ? categorizarCom(r.conta, cats?.regras) : undefined} proprias={cats?.proprias} />
      </div>
      <div className="btns">
        <button className="btn primary small">{r ? "Salvar" : "Adicionar"}</button>
        {r && <button className="btn small danger" formAction={deleteRecurringAction}>Excluir</button>}
      </div>
    </form>
  );
}

function LinhaAnual({ x, cats, mesHoje, banco, paga }: { x: ContaDoAno<Recurring>; cats: CatsDaPessoa; mesHoje: string; banco?: string | null; paga: boolean }) {
  const { r, mes, faltam, guardarAteLa } = x;
  const quando = paga ? "já paga" : faltam === 0 ? "é este mês" : faltam === 1 ? "mês que vem" : `faltam ${faltam} meses`;
  const partes = [`${curto(mes)}${r.dia ? ` dia ${r.dia}` : ""}`, quando];
  return (
    <details className="cf-l ativa">
      <summary>
        <span className="cf-ic"><MarcaIcon nome={r.conta} cat={categoriaDe(r, cats.regras)} banco={banco} size={34} /></span>
        <span className="cf-nome">
          <b>{r.conta}</b>
          <small>{partes.map((p) => p.replace(/ /g, "\u00a0")).join(" · ")}</small>
        </span>
        <span className="cf-v">
          <M v={r.valor} />
          {faltam > 1 && !paga && <small>guarde <M v={guardarAteLa} />/mês</small>}
        </span>
      </summary>
      <FormAnual r={r} cats={cats} mesHoje={mesHoje} />
    </details>
  );
}

/** Uma assinatura: o valor por mês e, ao tocar, "ainda uso" ou "cancelei". */
function LinhaAssinatura({ a }: { a: AssinaturaDoPainel }) {
  const partes = [
    a.origem === "fixa" ? (a.anual ? "conta do ano" : "conta fixa") : "no cartão",
    a.repetida ? "veio 2 vezes este mês" : "",
    a.antes != null ? "o preço subiu" : "",
    a.status === "uso" ? "você usa" : "",
  ].filter(Boolean);
  return (
    <details className="cf-l ativa">
      <summary>
        <span className="cf-ic"><MarcaIcon nome={a.nome} cat={a.cat} size={34} /></span>
        <span className="cf-nome">
          <b>{a.nome}</b>
          <small>{partes.map((p) => p.replace(/ /g, "\u00a0")).join(" · ")}</small>
        </span>
        <span className="cf-v">
          <M v={a.valor} />
          {a.antes != null ? <small>antes <M v={a.antes} /></small> : <small><M v={a.valor * 12} /> no ano</small>}
        </span>
      </summary>
      <div className="edit cf-assin-bt">
        <p className="small muted">{a.origem === "fixa" ? "Cancelou? Tirando daqui, ela deixa de entrar nas contas dos próximos meses." : "Cancelou? Ela some daqui; se voltar a aparecer na fatura, eu aviso."}</p>
        <div className="btns">
          {a.origem === "cartao" && (
            <form action={responderAssinaturaAction}><input type="hidden" name="chave" value={a.chave} /><input type="hidden" name="status" value="uso" /><button className="btn small">Ainda uso</button></form>
          )}
          {a.origem === "fixa" && a.recurringId ? (
            <form action={deleteRecurringAction}><input type="hidden" name="id" value={a.recurringId} /><button className="btn small danger">Cancelei</button></form>
          ) : (
            <form action={responderAssinaturaAction}><input type="hidden" name="chave" value={a.chave} /><input type="hidden" name="status" value="cancelei" /><input type="hidden" name="valor" value={a.valor} /><button className="btn small danger">Cancelei</button></form>
          )}
        </div>
      </div>
    </details>
  );
}

/** Contas fixas: o que sai todo mês e quando acaba cada parcela. */
export default async function Contas() {
  const { ds, doc, c } = await getComputed();
  const cats = catsDe(doc);
  // a conta fixa da fatura ("Cartão de crédito") aparece com o símbolo do banco do cartão
  const cartoesCfg = listaCartoes(ds.settings);
  const bancoCartao = cartoesCfg[0] ? bancoDoCartao(cartoesCfg[0], cartoesCfg, ds.bills) : null;
  const mesHoje = monthKeyOf(todayISO());
  const linhas = linhasDasContas(ds.recurring, mesHoje);
  // as de uma vez por ano ficam à parte: não entram no "sai todo mês" nem no gráfico dos meses
  const mensais = ds.recurring.filter((r) => !r.anual);
  const vivas = linhas.filter((x) => x.estado !== "acabou" && x.grupo !== "anual");
  const anuais = contasDoAno(ds.recurring, mesHoje);
  const assinaturas = painelDeAssinaturas(c, ds.recurring, doc.assinaturas ?? {});
  const totalAno = anuais.reduce((a, x) => a + x.r.valor, 0);
  const todoMes = vivas.filter((x) => x.grupo === "todoMes");
  const parcelas = vivas.filter((x) => x.grupo === "parcela");
  const acabaram = linhas.filter((x) => x.estado === "acabou");
  const soma = (ls: typeof linhas) => ls.reduce((a, x) => a + x.noMes, 0);
  // quem explicou como separa vê as contas nos grupos dela; o que não é de nenhum fica no fim
  const doGrupo = (x: (typeof linhas)[number]) => doc.separa?.grupos.find((g) => g === categoriaDe(x.r, cats.regras)) ?? null;
  const nosGrupos = [...(doc.separa?.grupos ?? []), null].map((g) => ({ nome: g ?? "O resto", l: [...todoMes, ...parcelas].filter((x) => doGrupo(x) === g) })).filter((g) => g.l.length);
  const temGrupos = nosGrupos.some((g) => g.nome !== "O resto");
  const porMes = soma(vivas);
  const nTodo = todoMes.filter((x) => x.estado === "ativa").length;
  const nParc = parcelas.filter((x) => x.estado === "ativa").length;

  // quanto pesa: sobre o ganho previsto do mês de hoje (o que já entrou mais o que falta entrar, sem o que veio do mês anterior)
  const atual = c.months.find((m) => m.key === mesHoje);
  const ganho = atual ? atual.ganhos - atual.saldoRepassado : 0;
  const peso = pesoNoGanho(porMes, ganho);
  const nomeMes = monthName(mesHoje).toLowerCase();

  const proj = projecaoContas(mensais, mesHoje, 12);
  // o número em cima da barra: no primeiro mês e onde o total muda de patamar (a conta de toda semana oscila sozinha e não conta)
  const semSemana = projecaoContas(mensais.filter((r) => r.semana == null), mesHoje, 12).meses;
  const marcar = proj.meses.map((_, i) => i).filter((i) => i === 0 || Math.abs(semSemana[i].total - semSemana[i - 1].total) > 0.004);
  const doAno = vivas.filter((x) => x.estado === "ativa" || x.estado === "futura")
    .map((x) => ({ x, ano: proj.meses.reduce((a, m) => a + projecaoContas([x.r], m.key, 1).meses[0].total, 0) }))
    .filter((y) => y.ano > 0.004).sort((a, b) => b.ano - a.ano);
  const maiorAno = Math.max(1, ...doAno.map((y) => y.ano));
  const vazio = linhas.length === 0;
  // tela larga: as linhas respiram para a lista chegar ao fim do cartão; isto é o que o resto do cartão ocupa (px)
  const somaTodo = soma(todoMes), somaParc = soma(parcelas);
  // a barra do topo: o ganho inteiro (ou as contas, se passam dele)
  const base = Math.max(ganho, porMes, 1);
  const menos = 20 + (peso != null ? 89 + 46 : 62) + 45 * ((temGrupos ? nosGrupos.length : Number(todoMes.length > 0) + Number(parcelas.length > 0)) + Number(anuais.length > 0) + Number(assinaturas.lista.length > 0)) + (anuais.length ? 40 : 0) + (assinaturas.lista.length ? 40 : 0) + 86 + 58 + (acabaram.length ? 49 : 0);
  // as frases embaixo do gráfico: o que acaba (e quanto sobra depois) e o que começa, na ordem dos meses
  const eventos = [
    ...proj.comecos.map((x) => ({ ...x, tipo: "comeco" as const, n: 0 })),
    ...proj.fins.map((x, n) => ({ ...x, tipo: "fim" as const, n })),
  ].sort((a, b) => a.mes.localeCompare(b.mes) || (a.tipo === b.tipo ? 0 : a.tipo === "comeco" ? -1 : 1));
  // sem degrau: só pode haver conta que acaba no último mês do período (antes dele seria degrau)
  const notaDoAno = `${proj.fins.length ? `${proj.fins.map((f) => f.conta).join(" e ")} ${proj.fins.length > 1 ? "acabam" : "acaba"} em ${curto(proj.fins[0].mes)}. Até lá, todo mês sai o mesmo` : "Nenhuma conta acaba nem começa nesse período: todo mês sai o mesmo"}${vivas.some((x) => x.r.semana != null) ? ", menos a de toda semana, que muda um pouco conforme as semanas de cada mês." : "."}`;
  const notaAnuais = anuais.length ? <>Fora isso, {anuais.length === 1 ? "a conta" : `as ${anuais.length} contas`} de uma vez por ano {anuais.length === 1 ? "leva" : "levam"} <M v={totalAno} /> ({anuais.slice(0, 3).map((x) => `${x.r.conta} em ${curto(x.mes)}`).join(", ")}{anuais.length > 3 ? "…" : ""}).</> : null;
  const contagem = `${nTodo} todo mês${nParc ? ` · ${nParc} ${nParc === 1 ? "parcela" : "parcelas"}` : ""}`;

  return (
    <main className="wrap sub-largo cf-tela">
      <div className="faixa">
        <TopBar titulo="Contas fixas" voltar="/plano" />
        {/* celular: o total do mês mora na faixa (no computador ele fica no topo da lista) */}
        <section className="destaque cel-so" aria-label="Saem todo mês">
          <div className="d-rot">Saem todo mês</div>
          <div className="d-num num"><Grande v={porMes} /></div>
          <div className="d-sub">{vazio ? "Nenhuma conta fixa ainda" : peso != null ? <>{textoDoPeso(peso)} dos <M v={ganho} /> que você ganha em {nomeMes}</> : contagem}</div>
        </section>
      </div>

      {vazio ? (
        <section className="cf-convite" aria-label="Nenhuma conta fixa ainda">
          <b>Anote uma vez e a conta entra sozinha todo mês</b>
          <p>Serve para o que se repete, como aluguel, luz e internet, e para as compras parceladas, com o mês em que cada uma acaba. Elas já entram no que dá para gastar e na Agenda.</p>
          <ul className="cf-exemplos" aria-label="Exemplos">
            <li><span><b>Aluguel</b><small>exemplo · todo mês · vence dia 10</small></span><span className="num">R$ 1.300,00</span></li>
            <li><span><b>Celular</b><small>exemplo · 10 parcelas · acaba em set/27</small></span><span className="num">R$ 189,00</span></li>
          </ul>
          <details className="cf-nova primeira">
            <summary><span className="btn primary">Adicionar a primeira conta</span></summary>
            <Form cats={cats} />
          </details>
          <p className="cf-diga">Ou diga ao banqueiro: <AbrirConversa className="cf-frase" texto="aluguel 1300 todo dia 10">“aluguel 1300 todo dia 10”</AbrirConversa></p>
        </section>
      ) : (
        <div className="cf">
          <div className="cf-dois">
            <section className="cf-card cf-graf" aria-label={proj.temDegrau ? "Os próximos 12 meses" : "Em 12 meses"}>
              {proj.temDegrau ? (
                <>
                  <h2>Os próximos 12 meses</h2>
                  <p className="cf-sub">Quanto sai de conta fixa em cada mês</p>
                  <BarrasEmpilhadas
                    rotulo="Contas fixas nos próximos 12 meses"
                    legA="todo mês"
                    legB="parcelas"
                    marcar={marcar}
                    dados={proj.meses.map((m) => ({ rotulo: monthName(m.key).slice(0, 3).toLowerCase(), nome: curto(m.key), a: m.todoMes, b: m.parcelas }))}
                  />
                  {eventos.length > 0 && (
                    <ul className="cf-fins">
                      {eventos.map((e) => (
                        <li key={`${e.tipo}${e.id}`}>
                          <b>{curto(e.mes)}</b>
                          {e.tipo === "fim" ? (
                            <span>{e.conta} acaba. Depois {e.n === 0 ? "sobram" : "sobram mais"} <b className="num"><M v={e.valor} /></b> por mês.</span>
                          ) : (
                            <span>{e.conta} começa. Saem mais <b className="num"><M v={e.valor} /></b> por mês.</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {notaAnuais && <p className="cf-nota">{notaAnuais}</p>}
                </>
              ) : (
                <>
                  <h2>Em 12 meses</h2>
                  <p className="cf-sub">De {curto(proj.meses[0].key)} a {curto(proj.meses[11].key)}, se nada mudar</p>
                  <div className="cf-ano num"><M v={proj.totalPeriodo} /></div>
                  {/* tela larga: a rosca mostra quanto cada conta pesa no ano (as 4 maiores e o resto, como no Resumo) */}
                  <div className="cf-anel">
                    <Rosca partes={[...doAno.slice(0, 4).map((y) => y.ano), doAno.slice(4).reduce((a, y) => a + y.ano, 0)]} rotulo="Quanto cada conta leva em 12 meses" size={200} grossura={26} />
                    <div className="cf-anel-miolo"><span>em 12 meses</span><b className="num"><M v={proj.totalPeriodo} /></b></div>
                  </div>
                  <ul className="cf-anos">
                    {doAno.map(({ x, ano }, i) => (
                      <li key={x.r.id}>
                        <i className="cf-ano-cor" style={{ background: `var(--rosca-${Math.min(i, 4) + 1})` }} aria-hidden="true" />
                        <span className="cf-ano-n">{x.r.conta}</span>
                        <span className="cf-ano-v num"><M v={ano} /></span>
                        <span className="cf-ano-b" aria-hidden="true"><i style={{ width: `${Math.max(1.5, (ano / maiorAno) * 100)}%` }} /></span>
                      </li>
                    ))}
                  </ul>
                  <p className="cf-nota">{notaDoAno}{notaAnuais && <> {notaAnuais}</>}</p>
                </>
              )}
            </section>

            <section className="cf-card cf-lista" aria-label="As contas" style={{ "--n": Math.max(1, vivas.length + anuais.length + assinaturas.lista.length), "--cf-menos": `${menos}px` } as React.CSSProperties}>
              <header className="cf-topo">
                <div><span>Saem todo mês</span><b className="num"><M v={porMes} /></b></div>
                {peso != null && (
                  <>
                    <p><b>{textoDoPeso(peso)}</b> do que você ganha no mês <span>(ganho de {nomeMes}: <M v={ganho} />)</span></p>
                    <div className="cf-peso" aria-hidden="true">
                      <i className="a" style={{ width: `${(somaTodo / base) * 100}%` }} />
                      <i className="b" style={{ width: `${(somaParc / base) * 100}%` }} />
                    </div>
                    <p className="cf-peso-leg">
                      {somaTodo > 0.004 && <span><i className="a" />todo mês <M v={somaTodo} /></span>}
                      {somaParc > 0.004 && <span><i className="b" />parcelas <M v={somaParc} /></span>}
                      {ganho - porMes > 0.004 && <span><i />o resto do ganho <M v={ganho - porMes} /></span>}
                    </p>
                  </>
                )}
              </header>
              {temGrupos && nosGrupos.map((g) => (
                <Fragment key={g.nome}>
                  <h2 className="cf-h"><span>{g.nome}</span>{soma(g.l) > 0.004 ? <span className="num"><M v={soma(g.l)} /></span> : null}</h2>
                  <div className="cf-rows">{g.l.map((x) => <Linha key={x.r.id} x={x} cats={cats} mesHoje={mesHoje} banco={bancoCartao} />)}</div>
                </Fragment>
              ))}
              {!temGrupos && todoMes.length > 0 && (
                <>
                  <h2 className="cf-h"><span>Todo mês</span>{somaTodo > 0.004 ? <span className="num"><M v={somaTodo} /></span> : null}</h2>
                  <div className="cf-rows">{todoMes.map((x) => <Linha key={x.r.id} x={x} cats={cats} mesHoje={mesHoje} banco={bancoCartao} />)}</div>
                </>
              )}
              {!temGrupos && parcelas.length > 0 && (
                <>
                  <h2 className="cf-h"><span>Parcelas que acabam</span>{somaParc > 0.004 ? <span className="num"><M v={somaParc} /></span> : null}</h2>
                  <div className="cf-rows">{parcelas.map((x) => <Linha key={x.r.id} x={x} cats={cats} mesHoje={mesHoje} banco={bancoCartao} />)}</div>
                </>
              )}
              {anuais.length > 0 && (
                <>
                  <h2 className="cf-h"><span>Uma vez por ano</span><span className="num"><M v={totalAno} /></span></h2>
                  <p className="cf-ano-guardar">Separando <b className="num"><M v={totalAno / 12} /></b> por mês, o ano todo fica coberto.</p>
                  <div className="cf-rows">{anuais.map((x) => <LinhaAnual key={x.r.id} x={x} cats={cats} mesHoje={mesHoje} banco={bancoCartao} paga={ds.recurringPaid.some((p) => p.recurringId === x.r.id && p.month === x.mes && p.pago)} />)}</div>
                </>
              )}
              {assinaturas.lista.length > 0 && (
                <>
                  <h2 className="cf-h"><span>Assinaturas</span><span className="num"><M v={assinaturas.porMes} /> por mês</span></h2>
                  <p className="cf-ano-guardar">No ano dá <b className="num"><M v={assinaturas.porAno} /></b>. Toque numa para dizer se ainda usa.</p>
                  <div className="cf-rows">{assinaturas.lista.map((a) => <LinhaAssinatura key={a.chave} a={a} />)}</div>
                </>
              )}
              {/* tela larga: o que sobra de altura vira o convite para a próxima conta (no celular é só a linha) */}
              <div className="cf-nova-caixa">
                <details className="cf-nova">
                  <summary><span className="linkbtn">+ Nova conta fixa ou parcela</span><small>Aluguel, escola, academia ou as parcelas de uma compra</small></summary>
                  <Form cats={cats} />
                </details>
                <details className="cf-nova">
                  <summary><span className="linkbtn">+ Conta de uma vez por ano</span><small>IPVA, IPTU, seguro do carro, anuidade</small></summary>
                  <FormAnual cats={cats} mesHoje={mesHoje} />
                </details>
              </div>
              {acabaram.length > 0 && (
                <details className="cf-acabaram">
                  <summary><span>Já acabaram</span><span className="num">{acabaram.length}</span></summary>
                  <div className="cf-rows">{acabaram.map((x) => <Linha key={x.r.id} x={x} cats={cats} mesHoje={mesHoje} banco={bancoCartao} />)}</div>
                </details>
              )}
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
