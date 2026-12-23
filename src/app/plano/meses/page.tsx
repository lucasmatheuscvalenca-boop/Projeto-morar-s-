import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { livreDoMes } from "@/lib/diaADia";
import { monthKeyOf, monthLabel } from "@/lib/dates";
import { fixoDeTodoMes, recurringForMonth } from "@/lib/finance";
import { numBR } from "@/lib/money";
import { ehCLT } from "@/lib/perfil";
import { computePlano } from "@/lib/plano";
import { getComputed } from "@/lib/repo";

export const dynamic = "force-dynamic";

const MES = (k: string) => monthLabel(k).split(" ")[0];
const n = (v: number | null) => (v == null || Math.abs(v) < 0.005 ? "—" : numBR(v));

interface Coluna {
  key: string;
  atual: boolean;
  entra: number;
  ganhos: Map<string, number>;
  contas: number;
  fixas: Map<string, { valor: number; parcela: string }>;
  fatura: number;
  outras: number;
  guardar: number;
  livre: number;
}

/** Os meses lado a lado, conta por conta: o mês de agora e os próximos 6, como numa planilha. */
export default async function MesesLadoALado() {
  const { doc, ds, c } = await getComputed();
  const p = computePlano(ds, c, doc.metas, 6);
  const clt = await ehCLT(ds.settings);
  const comMedia = !clt && p.media != null;
  const hojeKey = monthKeyOf(c.today);
  const atual = c.months.find((m) => m.key === hojeKey);

  const fixasDe = (key: string) => {
    const mapa = new Map<string, { valor: number; parcela: string }>();
    for (const r of recurringForMonth(ds, key, c.today)) mapa.set(r.recurring.conta, { valor: r.valor, parcela: r.parcela === "—" ? "" : r.parcela });
    return mapa;
  };
  // os ganhos de um mês: os lançados nele; se o mês ainda não existe, os fixos do último mês montado
  const ganhosDe = (key: string) => {
    const mapa = new Map<string, number>();
    const view = c.months.find((m) => m.key === key);
    const modelo = view ?? [...c.months].reverse().find((m) => m.key < key && m.incomes.some(fixoDeTodoMes));
    for (const i of modelo?.incomes ?? []) if (!i.auto && i.ganho > 0.004 && (view || fixoDeTodoMes(i))) mapa.set(i.descricao, (mapa.get(i.descricao) ?? 0) + i.ganho);
    return mapa;
  };

  const colunas: Coluna[] = [];
  if (atual) {
    const fixas = fixasDe(atual.key);
    const somaFixas = [...fixas.values()].reduce((a, x) => a + x.valor, 0);
    const fatura = atual.fatura?.valor ?? 0;
    colunas.push({
      key: atual.key, atual: true, entra: atual.ganhos, ganhos: ganhosDe(atual.key), contas: atual.contas, fixas, fatura,
      outras: Math.max(0, atual.contas - somaFixas - fatura),
      guardar: atual.comeco ? atual.guardado ?? 0 : Math.max(atual.guardado ?? 0, atual.guardadoPrevisto),
      livre: livreDoMes(atual).livre,
    });
  }
  for (const pm of p.meses) {
    const view = c.months.find((m) => m.key === pm.key);
    const fixas = fixasDe(pm.key);
    const somaFixas = [...fixas.values()].reduce((a, x) => a + x.valor, 0);
    const fatura = view?.fatura?.valor ?? 0;
    colunas.push({
      key: pm.key, atual: false,
      entra: comMedia ? pm.entraMedia ?? pm.entraFixo : pm.entraFixo,
      ganhos: ganhosDe(pm.key), contas: pm.contas, fixas, fatura,
      outras: Math.max(0, pm.contas - somaFixas - fatura),
      guardar: comMedia ? pm.guardarMedia ?? pm.guardarFixo : pm.guardarFixo,
      livre: comMedia ? pm.sobraMedia ?? pm.sobraFixo : pm.sobraFixo,
    });
  }

  const nomesGanhos = [...new Set(colunas.flatMap((col) => [...col.ganhos.keys()]))];
  const nomesFixas = [...new Set(colunas.flatMap((col) => [...col.fixas.keys()]))];
  const temFatura = colunas.some((col) => col.fatura > 0.004);
  const temOutras = colunas.some((col) => col.outras > 0.004);
  const cls = (col: Coluna, extra = "") => `${col.atual ? "atual" : ""} ${extra}`.trim() || undefined;
  const V = ({ v }: { v: number }) => <Valor simbolo={false} texto={n(v)} />;

  return (
    <main className="wrap largo">
      <TopBar titulo="Conta por conta" voltar="/plano" />
      <div className="mlado">
        <table>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">O quê</span></th>
              {colunas.map((col) => (
                <th scope="col" key={col.key} className={cls(col)}>
                  <Link href={col.atual ? "/" : `/mes/${col.key}`}>{MES(col.key)}</Link>
                  <small>{col.atual ? "este mês" : "previsto"}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="ml-grupo">
              <th scope="row">Entra</th>
              {colunas.map((col) => <td key={col.key} className={cls(col)}><V v={col.entra} /></td>)}
            </tr>
            {nomesGanhos.map((nome) => (
              <tr className="ml-item" key={`g-${nome}`}>
                <th scope="row">{nome}</th>
                {colunas.map((col) => <td key={col.key} className={cls(col, col.ganhos.has(nome) ? "" : "vazio")}><V v={col.ganhos.get(nome) ?? 0} /></td>)}
              </tr>
            ))}
            <tr className="ml-grupo">
              <th scope="row">Contas</th>
              {colunas.map((col) => <td key={col.key} className={cls(col)}><V v={col.contas} /></td>)}
            </tr>
            {nomesFixas.map((nome) => (
              <tr className="ml-item" key={`f-${nome}`}>
                <th scope="row">{nome}</th>
                {colunas.map((col) => {
                  const f = col.fixas.get(nome);
                  return <td key={col.key} className={cls(col, f ? "" : "vazio")}>{f ? <>{f.parcela && <small className="muted">{f.parcela} · </small>}<V v={f.valor} /></> : "—"}</td>;
                })}
              </tr>
            ))}
            {temFatura && (
              <tr className="ml-item">
                <th scope="row">Fatura do cartão</th>
                {colunas.map((col) => <td key={col.key} className={cls(col, col.fatura > 0.004 ? "" : "vazio")}><V v={col.fatura} /></td>)}
              </tr>
            )}
            {temOutras && (
              <tr className="ml-item">
                <th scope="row">Gastos e outras contas</th>
                {colunas.map((col) => <td key={col.key} className={cls(col, col.outras > 0.004 ? "" : "vazio")}><V v={col.outras} /></td>)}
              </tr>
            )}
            {(ds.settings.metaGuardar > 0 || colunas.some((col) => col.guardar > 0.004)) && (
              <tr className="ml-grupo">
                <th scope="row">{ds.settings.metaGuardar > 0 ? `Guardar ${Math.round(ds.settings.metaGuardar * 100)}%` : "Guardado"}</th>
                {colunas.map((col) => <td key={col.key} className={cls(col)}><V v={col.guardar} /></td>)}
              </tr>
            )}
            <tr className="ml-fim">
              <th scope="row">Livre / sobra</th>
              {colunas.map((col) => <td key={col.key} className={cls(col, col.livre < 0 ? "neg" : "")}><Valor simbolo={false} texto={numBR(col.livre)} /></td>)}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mlado-nota">
        {atual ? `${MES(atual.key)} mostra o livre de agora, depois dos gastos do dia a dia. ` : ""}Os outros meses mostram a sobra prevista depois das contas{ds.settings.metaGuardar > 0 ? ` e dos ${Math.round(ds.settings.metaGuardar * 100)}%` : ""}{comMedia ? ", com a média dos ganhos" : ""}. Toque no mês para abrir.
      </p>
    </main>
  );
}
