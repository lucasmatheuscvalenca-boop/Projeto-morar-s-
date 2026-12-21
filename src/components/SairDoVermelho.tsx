import { apagarDividaAction, quitarDividaAction, salvarDividaAction } from "@/app/actions";
import { Folha } from "@/components/Folha";
import { IconChevR } from "@/components/icons";
import { Valor } from "@/components/Valor";
import { andamentoDasDividas, mesLongo, minusc, pctMes, planoDeSaida, type ContextoCoord, type Divida, type DividaPaga } from "@/lib/coordenador";
import { money, pct } from "@/lib/money";

const campo = (n?: number) => (n == null ? "" : String(Math.round(n * 100) / 100).replace(".", ","));
const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;

/** Depois de tantos dias sem mexer, o quanto falta já é outro: o cartão pede para atualizar. */
const DIAS_VELHA = 30;

function FormDivida({ d }: { d?: Divida }) {
  return (
    <form action={salvarDividaAction} className="edit">
      {d && <input type="hidden" name="id" value={d.id} />}
      <div className="fields">
        {!d && <label className="field full"><span>Qual é a dívida</span><input className="input" name="nome" maxLength={40} placeholder="Empréstimo, cartão, cheque especial…" required /></label>}
        <label className="field"><span>Quanto falta hoje</span><input className="input" name="saldo" inputMode="decimal" defaultValue={campo(d?.saldo)} placeholder="4.000" required /></label>
        <label className="field"><span>Juros ao mês (%)</span><input className="input" name="juros" inputMode="decimal" defaultValue={d ? campo(d.juros * 100) : ""} placeholder="3" required /></label>
        <label className="field full"><span>Parcela por mês, se tiver</span><input className="input" name="parcela" inputMode="decimal" defaultValue={campo(d?.parcela)} placeholder="400" /></label>
      </div>
      <button className="btn primary">{d ? "Salvar" : "Anotar a dívida"}</button>
    </form>
  );
}

/** Aba Plano: o mês em que as dívidas acabam, quanto já saiu e a próxima da fila. Só aparece para quem tem dívida anotada. */
export function SairDoVermelho({ ctx, pagas, agora }: { ctx: ContextoCoord; pagas?: DividaPaga[]; agora: number }) {
  const p = planoDeSaida(ctx);
  if (!p) return null;
  const anda = andamentoDasDividas(p.ordem, pagas);
  const primeira = p.ordem[0];
  const velha = (d: Divida) => agora - Date.parse(d.em) > DIAS_VELHA * 864e5;
  return (
    <section className="pn-card pn-divida" aria-label="Sair do vermelho">
      <h2>Sair do vermelho<span>faltam <V v={p.total} /></span></h2>
      {p.fim && <p className="pn-dv-fim"><span>Sem dívidas em </span><b>{mesLongo(ctx.atual, p.fim)}</b></p>}
      {anda && (
        <>
          <div className="pn-dv-barra" role="img" aria-label={`${pct(anda.parte)} já saiu`}><i style={{ width: `${Math.max(2, Math.min(100, anda.parte * 100))}%` }} /></div>
          <p className="pn-dv-anda">{pct(anda.parte)} já saiu{anda.quitadas > 0 && `, ${anda.quitadas} ${anda.quitadas === 1 ? "dívida quitada" : "dívidas quitadas"}`}</p>
        </>
      )}
      <div className="pn-rows">
        {p.ordem.map((d, i) => (
          <Folha
            key={d.id}
            titulo={d.nome}
            className="pn-row pn-meta pn-dv"
            gatilho={
              <>
                <span className={`pn-dv-n num${i === 0 ? " on" : ""}`} aria-hidden="true">{i + 1}</span>
                <span className="pn-nome">{d.nome}<small><span className="pn-nq">{pctMes(d.juros)} ao mês</span>{d.acaba && <><span className="pn-sep"> · </span><span className="pn-q">acaba em {mesLongo(ctx.atual, d.acaba)}</span></>}</small>{velha(d) && <small className="pn-dv-velha">atualize quanto falta</small>}</span>
                <span className="pn-v"><b className="num"><V v={d.saldo} /></b></span>
                <IconChevR />
              </>
            }
          >
            <FormDivida d={d} />
            <div className="btns pn-dv-btns">
              <form action={quitarDividaAction}><input type="hidden" name="id" value={d.id} /><button className="btn">Já quitei</button></form>
              <form action={apagarDividaAction}><input type="hidden" name="id" value={d.id} /><button className="btn danger">Apagar</button></form>
            </div>
          </Folha>
        ))}
      </div>
      {p.extra >= 50 ? (
        <p className="pn-aviso">Ponha <b><V v={p.extra} /></b>{primeira.parcela ? " a mais" : ""} por mês em <b>{minusc(primeira.nome)}</b>, a primeira da fila. Quando ela acabar, o valor vai para a próxima.</p>
      ) : primeira.parcela ? (
        <p className="pn-aviso">Hoje não sobra para adiantar: siga as parcelas em dia. O dinheiro extra que entrar vai primeiro para <b>{minusc(primeira.nome)}</b>.</p>
      ) : (
        <p className="pn-aviso">Só de juros, <b>{minusc(primeira.nome)}</b> cresce <b><V v={Math.round(primeira.saldo * primeira.juros * 100) / 100} /></b> por mês, e hoje não sobra para pagar mais. Vale negociar uma parcela que caiba no seu mês.</p>
      )}
      <div className="pn-acoes"><Folha titulo="Anotar uma dívida" className="pn-btn" gatilho="Anotar outra dívida"><FormDivida /></Folha></div>
    </section>
  );
}
