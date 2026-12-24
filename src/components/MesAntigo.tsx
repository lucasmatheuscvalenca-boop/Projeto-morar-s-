// Um mês de antes do app, montado pelos extratos: quanto entrou, quanto saiu, se bate com o banco, de onde veio e para
// onde foi. É só para ver: nada daqui mexe no livre nem no saldo de hoje.
import { mesAntigoTipoAction } from "@/app/actions";
import { formatDay, monthName } from "@/lib/dates";
import { CAT_VOLTOU, chavesDaFonte, type Conferencia, type Fonte, type LancHist, type MesPassado } from "@/lib/historico";
import { money, r2 } from "@/lib/money";
import { visualDe } from "@/lib/categorias";
import { IconCheck } from "./icons";
import { Valor } from "./Valor";

const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;

/** Os lançamentos de uma linha, do primeiro ao último dia. */
function Itens({ itens, nomes }: { itens: LancHist[]; nomes: boolean }) {
  return (
    <ul className="ma-itens">
      {[...itens].sort((a, b) => a.data.localeCompare(b.data)).map((l, i) => (
        <li key={i}>
          <span>{nomes ? l.nome : formatDay(l.data)}{nomes && <small>{formatDay(l.data)}{l.banco ? ` · ${l.banco}` : ""}</small>}{!nomes && l.banco && <small>{l.banco}</small>}</span>
          <b className="num"><V v={l.valor} /></b>
        </li>
      ))}
    </ul>
  );
}

function Banco({ b, nome }: { b: Conferencia; nome: string }) {
  const frase = b.estado === "bate" ? "Bate com o banco"
    : b.estado === "falta" ? <>Diferença de <V v={Math.abs(b.dif)} />. Mande o extrato de {nome} sozinho, que eu confiro de novo.</>
    : b.estado === "parte" ? "Faltam dias no extrato. Mande o mês inteiro para eu conferir."
    : "Este extrato não mostra o saldo para conferir.";
  return (
    <li className={b.estado}>
      <i aria-hidden="true">{b.estado === "bate" ? <IconCheck /> : b.estado === "sem" ? "·" : "!"}</i>
      <div>
        <b>{b.banco || "Sua conta"}</b>
        <small>{frase}</small>
        {b.estado === "bate" && b.ini != null && b.fim != null && <small className="num">começou com <V v={b.ini} /> <span>e terminou com <V v={b.fim} /></span></small>}
      </div>
    </li>
  );
}

function Linha({ f, sub, cor, parte, nomes, acao }: { f: Fonte; sub?: string; cor?: string; parte?: number; nomes: boolean; acao?: { tipo: string; texto: string } }) {
  return (
    <details className="dobra ma-linha">
      <summary>
        <span>{f.nome}{sub && <small>{sub}</small>}{parte != null && <i className="ma-barra" aria-hidden="true"><i style={{ width: `${Math.max(2, Math.round(parte * 100))}%`, background: cor }} /></i>}</span>
        <b className="num"><V v={Math.abs(f.total)} /><i className="seta" aria-hidden="true">›</i></b>
      </summary>
      <Itens itens={f.itens} nomes={nomes} />
      {acao && (
        <form action={mesAntigoTipoAction} className="ma-acao">
          <input type="hidden" name="chaves" value={JSON.stringify(chavesDaFonte(f))} />
          <input type="hidden" name="tipo" value={acao.tipo} />
          <button className="btn small">{acao.texto}</button>
          <small>Vale para {f.nome} em todos os meses.</small>
        </form>
      )}
    </details>
  );
}

const vezes = (f: Fonte) => (f.itens.length === 1 ? formatDay(f.itens[0].data) : `${f.itens.length} vezes`);

export function MesAntigo({ m, corrigidas }: { m: MesPassado; /** o que a pessoa já corrigiu: dá para voltar atrás */ corrigidas: Set<string> }) {
  const nome = monthName(m.mes).toLowerCase();
  const gastos = m.cats.filter((c) => c.nome !== CAT_VOLTOU && c.total > 0.004);
  const voltou = m.cats.find((c) => c.nome === CAT_VOLTOU);
  const maior = Math.max(1, ...gastos.map((c) => c.total));
  return (
    <div className="rs3 ma">
      <div className="rs3-grade">
        <div className="rs3-col">
          <section className="rs3-card" aria-label="De onde veio">
            <h2>De onde veio</h2>
            <p className="rs3-sub">{m.fontes.length ? `${m.fontes.length === 1 ? "1 pessoa ou lugar" : `${m.fontes.length} pessoas e lugares`} em ${nome}` : `nada entrou em ${nome}`}</p>
            {m.fontes.map((f) => <Linha key={f.chave} f={f} sub={vezes(f)} nomes={false} acao={{ tipo: "proprio", texto: "Isto não é ganho" }} />)}
          </section>
          <section className="rs3-card" aria-label="Confere com o banco">
            <h2>Confere com o banco</h2>
            <ul className="ma-bancos">{m.bancos.map((b) => <Banco key={b.banco} b={b} nome={nome} />)}</ul>
          </section>
          {m.fora.length > 0 && (
            <section className="rs3-card" aria-label="Não é ganho nem gasto">
              <h2>Não é ganho nem gasto</h2>
              <p className="rs3-sub">dinheiro entre contas suas, guardado ou resgatado</p>
              {m.fora.map((f) => {
                const minha = chavesDaFonte(f).some((k) => corrigidas.has(k));
                const lado = (e: boolean) => r2(f.itens.filter((i) => i.entrada === e).reduce((s, i) => s + i.valor, 0));
                const [veio, foi] = [lado(true), lado(false)];
                const entrou = !foi;
                // o mesmo dinheiro saiu de um banco e entrou no outro: mostra o que andou, não a soma zerada
                const sub = veio && foi ? (veio === foi ? "saiu de um banco e entrou no outro" : `entrou ${money(veio)} e saiu ${money(foi)}`) : `${vezes(f)} · ${entrou ? "entrou" : "saiu"}`;
                return <Linha key={f.chave + f.nome} f={veio && foi === veio ? { ...f, total: veio } : f} sub={sub} nomes={false} acao={minha ? { tipo: "", texto: "Voltar como estava" } : entrou ? { tipo: "ganho", texto: "Isto é ganho" } : undefined} />;
              })}
            </section>
          )}
        </div>
        <div className="rs3-col">
          <section className="rs3-card ma-cresce" aria-label="Para onde foi">
            <h2>Para onde foi</h2>
            <p className="rs3-sub">{gastos.length ? `${gastos.reduce((s, c) => s + c.itens.length, 0)} gastos em ${nome}` : `nada saiu em ${nome}`}</p>
            {gastos.map((c) => <Linha key={c.chave} f={c} nomes cor={`var(--cat-${visualDe(c.nome).cor})`} parte={c.total / maior} />)}
            {voltou && <Linha f={{ ...voltou, nome: "Voltou para você", total: r2(-voltou.total) }} sub="estornos: já descontei do que saiu" nomes />}
          </section>
        </div>
      </div>
    </div>
  );
}
