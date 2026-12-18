import { deleteRecurringAction, saveRecurringAction } from "@/app/actions";
import { Chip, M } from "@/components/ui";
import { monthKeyOf, monthName, monthShort, todayISO } from "@/lib/dates";
import { DIAS_SEMANA, vezesNoMes, type Recurring } from "@/lib/finance";
import { getComputed } from "@/lib/repo";
import { TopBar } from "@/components/TopBar";
import { MarcaIcon } from "@/components/CatIcon";
import { Grande } from "@/components/Grande";
import { BarrasEmpilhadas } from "@/components/Graficos";
import { AbrirConversa } from "@/components/Gestos";
import { CategoriaSelect } from "@/components/forms";
import { categorizarCom, catsDe, type CatsDaPessoa } from "@/lib/categorias";
import { linhasDasContas, pesoNoGanho, projecaoContas, textoDoPeso, type LinhaConta } from "@/lib/contasFixas";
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
function Linha({ x, cats, mesHoje }: { x: LinhaConta<Recurring>; cats: CatsDaPessoa; mesHoje: string }) {
  const { r, k, estado, fim } = x;
  const parcela = r.parcelas != null;
  const feitas = parcela ? Math.min(Math.max(k, 0), r.parcelas!) : 0;
  const vezes = r.semana != null ? vezesNoMes(r.semana, mesHoje, r.inicio) : null;
  const partes: string[] = [];
  if (estado === "acabou") partes.push(fim ? `acabou em ${curto(fim)}` : "acabou");
  else if (estado === "futura") {
    partes.push(`começa em ${curto(r.inicio.slice(0, 7))}`);
    if (parcela) partes.push(`${r.parcelas} ${r.parcelas === 1 ? "parcela" : "parcelas"}`);
  } else if (parcela) {
    partes.push(`${feitas} de ${r.parcelas}`);
    if (fim) partes.push(feitas === r.parcelas ? "esta é a última" : `acaba em ${curto(fim)}`);
  }
  if (r.semana != null) {
    partes.push(`toda ${DIAS_SEMANA[r.semana]}`);
    if (estado === "ativa" && vezes != null) partes.push(`${vezes} ${vezes === 1 ? "vez" : "vezes"} em ${monthName(mesHoje).toLowerCase()}`);
  } else if (r.dia) partes.push(parcela || estado !== "ativa" ? `dia ${r.dia}` : `vence dia ${r.dia}`);
  else if (!parcela && estado === "ativa") partes.push("todo mês");
  if (!parcela && estado !== "acabou" && fim) partes.push(`até ${curto(fim)}`);
  return (
    <details className={`cf-l ${estado}`}>
      <summary>
        <span className="cf-ic"><MarcaIcon nome={r.conta} cat={r.categoria ?? categorizarCom(r.conta, cats.regras)} size={34} /></span>
        <span className="cf-nome">
          <b>{r.conta}</b>
          <small>{partes.join(" · ")}</small>
          {parcela && estado === "ativa" && <span className="cf-barra" role="img" aria-label={`${feitas} de ${r.parcelas} parcelas`}><i style={{ width: `${(feitas / r.parcelas!) * 100}%` }} /></span>}
        </span>
        <span className="cf-v">
          <M v={estado === "ativa" ? x.noMes : r.valor} />
          {estado === "futura" && <Chip>Começa depois</Chip>}
          {estado === "ativa" && vezes != null && vezes !== 1 && <small><M v={r.valor} /> cada</small>}
        </span>
      </summary>
      <Form r={r} cats={cats} />
    </details>
  );
}

/** Contas fixas: o que sai todo mês e quando acaba cada parcela. */
export default async function Contas() {
  const { ds, doc, c } = await getComputed();
  const cats = catsDe(doc);
  const mesHoje = monthKeyOf(todayISO());
  const linhas = linhasDasContas(ds.recurring, mesHoje);
  const vivas = linhas.filter((x) => x.estado !== "acabou");
  const todoMes = vivas.filter((x) => x.grupo === "todoMes");
  const parcelas = vivas.filter((x) => x.grupo === "parcela");
  const acabaram = linhas.filter((x) => x.estado === "acabou");
  const soma = (ls: typeof linhas) => ls.reduce((a, x) => a + x.noMes, 0);
  const porMes = soma(vivas);
  const nTodo = todoMes.filter((x) => x.estado === "ativa").length;
  const nParc = parcelas.filter((x) => x.estado === "ativa").length;

  // quanto pesa: sobre o ganho previsto do mês de hoje (o que já entrou mais o que falta entrar, sem o que veio do mês anterior)
  const atual = c.months.find((m) => m.key === mesHoje);
  const ganho = atual ? atual.ganhos - atual.saldoRepassado : 0;
  const peso = pesoNoGanho(porMes, ganho);
  const nomeMes = monthName(mesHoje).toLowerCase();

  const proj = projecaoContas(ds.recurring, mesHoje, 12);
  // o número em cima da barra: no primeiro mês e onde o total muda de patamar (a conta de toda semana oscila sozinha e não conta)
  const semSemana = projecaoContas(ds.recurring.filter((r) => r.semana == null), mesHoje, 12).meses;
  const marcar = proj.meses.map((_, i) => i).filter((i) => i === 0 || Math.abs(semSemana[i].total - semSemana[i - 1].total) > 0.004);
  const doAno = vivas.filter((x) => x.estado === "ativa" || x.estado === "futura")
    .map((x) => ({ x, ano: proj.meses.reduce((a, m) => a + projecaoContas([x.r], m.key, 1).meses[0].total, 0) }))
    .filter((y) => y.ano > 0.004).sort((a, b) => b.ano - a.ano);
  const maiorAno = Math.max(1, ...doAno.map((y) => y.ano));
  const vazio = linhas.length === 0;
  // tela larga: as linhas respiram para a lista chegar ao fim do cartão; isto é o que o resto do cartão ocupa (px)
  const menos = 20 + (peso != null ? 89 : 62) + 45 * (Number(todoMes.length > 0) + Number(parcelas.length > 0)) + 52 + (acabaram.length ? 49 : 0);
  const subTopo = peso != null ? `${textoDoPeso(peso)} do que você ganha em ${nomeMes}` : `${nTodo} todo mês${nParc ? ` · ${nParc} ${nParc === 1 ? "parcela" : "parcelas"}` : ""}`;

  return (
    <main className="wrap sub-largo cf-tela">
      <div className="faixa">
        <TopBar titulo="Contas fixas" voltar="/plano" />
        {/* celular: o total do mês mora na faixa (no computador ele fica no topo da lista) */}
        <section className="destaque cel-so" aria-label="Saem todo mês">
          <div className="d-rot">Saem todo mês</div>
          <div className="d-num num"><Grande v={porMes} /></div>
          <div className="d-sub">{vazio ? "Nenhuma conta fixa ainda" : subTopo}</div>
        </section>
      </div>

      {vazio ? (
        <section className="cf-convite" aria-label="Nenhuma conta fixa ainda">
          <b>Anote uma vez e a conta entra sozinha todo mês</b>
          <p>Serve para o que se repete, como aluguel, luz e internet, e para as compras parceladas, com o mês em que cada uma acaba. Elas já entram no que dá para gastar e na Agenda.</p>
          <ul className="cf-exemplos" aria-label="Exemplos">
            <li><span><b>Aluguel</b><small>exemplo · todo mês · vence dia 10</small></span><span className="num">R$ 1.300,00</span></li>
            <li><span><b>Celular</b><small>exemplo · 10 parcelas · acaba em set/27</small></span><span className="num">R$ 189,00</span></li>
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
                  {proj.fins.length > 0 && (
                    <ul className="cf-fins">
                      {proj.fins.map((f, i) => (
                        <li key={f.id}><b>{curto(f.mes)}</b><span>{f.conta} acaba. Depois {i === 0 ? "sobram" : "sobram mais"} <b className="num"><M v={f.valor} /></b> por mês.</span></li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <>
                  <h2>Em 12 meses</h2>
                  <p className="cf-sub">De {curto(proj.meses[0].key)} a {curto(proj.meses[11].key)}, se nada mudar</p>
                  <div className="cf-ano num"><M v={proj.totalPeriodo} /></div>
                  <ul className="cf-anos">
                    {doAno.map(({ x, ano }) => (
                      <li key={x.r.id}>
                        <span className="cf-ano-n">{x.r.conta}</span>
                        <span className="cf-ano-v num"><M v={ano} /></span>
                        <span className="cf-ano-b" aria-hidden="true"><i style={{ width: `${Math.max(1.5, (ano / maiorAno) * 100)}%` }} /></span>
                      </li>
                    ))}
                  </ul>
                  <p className="cf-nota">Nenhuma parcela acaba nesse período: todo mês sai o mesmo.</p>
                </>
              )}
            </section>

            <section className="cf-card cf-lista" aria-label="As contas" style={{ "--n": Math.max(1, vivas.length), "--cf-menos": `${menos}px` } as React.CSSProperties}>
              <header className="cf-topo">
                <div><span>Saem todo mês</span><b className="num"><M v={porMes} /></b></div>
                {peso != null && <p><b>{textoDoPeso(peso)}</b> do que você ganha no mês <span>(ganho de {nomeMes}: <M v={ganho} />)</span></p>}
              </header>
              {todoMes.length > 0 && (
                <>
                  <h2 className="cf-h"><span>Todo mês</span><span className="num"><M v={soma(todoMes)} /></span></h2>
                  <div className="cf-rows">{todoMes.map((x) => <Linha key={x.r.id} x={x} cats={cats} mesHoje={mesHoje} />)}</div>
                </>
              )}
              {parcelas.length > 0 && (
                <>
                  <h2 className="cf-h"><span>Parcelas que acabam</span><span className="num"><M v={soma(parcelas)} /></span></h2>
                  <div className="cf-rows">{parcelas.map((x) => <Linha key={x.r.id} x={x} cats={cats} mesHoje={mesHoje} />)}</div>
                </>
              )}
              <details className="cf-nova">
                <summary><span className="linkbtn">+ Nova conta fixa ou parcela</span></summary>
                <Form cats={cats} />
              </details>
              {acabaram.length > 0 && (
                <details className="cf-acabaram">
                  <summary><span>Já acabaram</span><span className="num">{acabaram.length}</span></summary>
                  <div className="cf-rows">{acabaram.map((x) => <Linha key={x.r.id} x={x} cats={cats} mesHoje={mesHoje} />)}</div>
                </details>
              )}
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
