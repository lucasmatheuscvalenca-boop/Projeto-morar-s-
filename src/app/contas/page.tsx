import { deleteRecurringAction, saveRecurringAction } from "@/app/actions";
import { Chip, M } from "@/components/ui";
import { addMonths, formatDate, monthDiff, monthKeyOf, monthShort, todayISO } from "@/lib/dates";
import { DIAS_SEMANA, type Recurring } from "@/lib/finance";
import { getComputed } from "@/lib/repo";
import { TopBar } from "@/components/TopBar";
import { MarcaIcon } from "@/components/CatIcon";
import { Grande } from "@/components/Grande";
import { CategoriaSelect } from "@/components/forms";
import { categorizarCom, catsDe, type CatsDaPessoa } from "@/lib/categorias";

export const dynamic = "force-dynamic";

const fmt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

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

export default async function Contas() {
  const { ds, doc } = await getComputed();
  const cats = catsDe(doc);
  const hoje = monthKeyOf(todayISO());
  const rows = ds.recurring.map((r) => {
    const k = monthDiff(r.inicio.slice(0, 7), hoje) + 1;
    // tirada (acabou antes deste mês) ou parcelas que terminaram
    const acabou = (r.parcelas != null && k > r.parcelas) || Boolean(r.fim && r.fim < hoje);
    const fim = r.fim ?? (r.parcelas != null ? addMonths(r.inicio.slice(0, 7), r.parcelas - 1) : null);
    return { r, k, acabou, fim, futura: k < 1 };
  }).sort((x, y) => Number(x.acabou) - Number(y.acabou));
  const ativas = rows.filter((x) => !x.acabou && !x.futura);
  const porMes = ativas.reduce((a, x) => a + x.r.valor, 0);
  const parcelas = ativas.filter((x) => x.r.parcelas != null);
  return (
    <main className="wrap sub-largo">
      <div className="faixa">
        <TopBar titulo="Contas fixas" voltar="/plano" />
        {/* celular: o total do mês mora na faixa (no computador ele fica na coluna ao lado) */}
        <section className="destaque cel-so" aria-label="Saem todo mês">
          <div className="d-rot">Saem todo mês</div>
          <div className="d-num num"><Grande v={porMes} /></div>
          <div className="d-sub">{ativas.length - parcelas.length} todo mês{parcelas.length ? ` · ${parcelas.length} ${parcelas.length === 1 ? "parcela" : "parcelas"}` : ""}</div>
        </section>
      </div>
      <div className="sub-lados">
      <aside className="sub-lado contas-resumo" aria-label="Resumo das contas fixas">
        <div className="d-rot">Saem todo mês</div>
        <div className="d-num num"><M v={porMes} /></div>
        <dl className="saude-lista">
          <dt>Todo mês</dt><dd>{ativas.length - parcelas.length}</dd>
          <dt>Parcelas</dt><dd>{parcelas.length}</dd>
          {rows.some((x) => x.acabou) && <><dt>Já acabaram</dt><dd>{rows.filter((x) => x.acabou).length}</dd></>}
        </dl>
      </aside>
      <div className="list contas-tabela">
        <div className="contas-cab" aria-hidden="true"><span>Conta</span><span>Período</span><span>Valor</span></div>
        {rows.length === 0 && <div className="empty">Nenhuma conta cadastrada.</div>}
        {rows.map(({ r, k, acabou, fim, futura }) => (
          <details key={r.id}>
            <summary>
              <div className={`item ${acabou ? "done" : ""}`}>
                <span className="cf-ic cel-so"><MarcaIcon nome={r.conta} cat={r.categoria ?? categorizarCom(r.conta, cats.regras)} size={36} /></span>
                <div className="grow">
                  <div className="title ellipsis">{r.conta}</div>
                  <div className="meta">
                    <span className="pc-so">
                    desde {formatDate(r.inicio).slice(3)}
                    {r.semana != null ? ` · toda ${DIAS_SEMANA[r.semana]}` : fim ? ` · até ${monthShort(fim)}` : " · todo mês"}
                    {r.dia ? ` · vence dia ${r.dia}` : ""}
                    </span>
                    <span className="cel-so">
                      {r.semana != null ? `Toda ${DIAS_SEMANA[r.semana]}` : r.parcelas ? (futura ? `Começa em ${formatDate(r.inicio).slice(3)}` : `Parcela ${Math.min(k, r.parcelas)} de ${r.parcelas}${fim ? ` · até ${monthShort(fim).toLowerCase()}` : ""}`) : "Todo mês"}
                      {r.dia ? ` · vence dia ${r.dia}` : ""}
                    </span>
                  </div>
                </div>
                <div className="right">
                  <M v={r.valor} />
                  <div className={acabou || futura ? undefined : "cf-rotina"}>
                    {acabou ? <Chip>Acabou</Chip> : futura ? <Chip>Começa depois</Chip> : r.parcelas ? <Chip tone="accent">{k}/{r.parcelas}</Chip> : <Chip>Fixa</Chip>}
                  </div>
                </div>
              </div>
            </summary>
            <Form r={r} cats={cats} />
          </details>
        ))}
        <details>
          <summary><div className="item"><span className="linkbtn">+ Nova conta fixa ou parcela</span></div></summary>
          <Form cats={cats} />
        </details>
      </div>
      </div>
    </main>
  );
}
