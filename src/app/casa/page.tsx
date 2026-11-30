import Link from "next/link";
import { acertarCasaAction, anotarCasaAction, apagarCasaAction } from "@/app/actions";
import { IconChevL } from "@/components/icons";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { verCasa } from "@/lib/casa";
import { monthKeyOf, todayISO } from "@/lib/dates";
import { money } from "@/lib/money";

export const dynamic = "force-dynamic";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export default async function CasaPage() {
  const v = await verCasa(monthKeyOf(todayISO()));
  const voltar = <TopBar><Link href="/plano" className="mes-nav"><IconChevL /><span>Plano</span></Link></TopBar>;
  if (!v) {
    return (
      <main className="wrap">
        {voltar}
        <header className="a-head"><div><h1>Contas da casa</h1><div className="sub">Aparece quando houver duas pessoas no app.</div></div></header>
      </main>
    );
  }
  const nome = (uid: string) => (uid === v.eu ? "você" : v.nomes[uid] ?? "a outra pessoa");
  const Nome = (uid: string) => (uid === v.eu ? "Você" : v.nomes[uid] ?? "A outra pessoa");
  const outro = v.nomes[v.outro] ?? "a outra pessoa";
  return (
    <main className="wrap">
      {voltar}
      <header className="a-head">
        <div>
          <h1>Contas da casa</h1>
          <div className="sub">Só o que é dos dois. O resto continua separado.</div>
        </div>
      </header>

      <section className="mc-card casa-saldo">
        {v.deve ? (
          <>
            <span className="cs-txt">{Nome(v.deve.de)} deve a {nome(v.deve.para)}</span>
            <b className="cs-num num"><Valor texto={money(v.deve.valor)} /></b>
            <form action={acertarCasaAction} className="stack" style={{ gap: 8 }}>
              <label className="check"><input type="checkbox" name="meus" value="1" defaultChecked /> Anotar o acerto {v.deve.de === v.eu ? "nos meus gastos" : "nos meus ganhos"}</label>
              <button className="btn primary">Acertado</button>
            </form>
          </>
        ) : (
          <>
            <span className="cs-txt">Tudo acertado</span>
            <span className="muted">Ninguém deve nada a ninguém.</span>
          </>
        )}
      </section>

      <section className="mc">
        <div className="mc-tit">Anotar uma conta da casa</div>
        <form action={anotarCasaAction} className="mc-card stack">
          <div className="fields">
            <label className="field full"><span>O que foi</span><input className="input" name="descricao" placeholder="Mercado" required maxLength={60} /></label>
            <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" placeholder="0,00" required /></label>
            <label className="field"><span>Quem pagou</span>
              <select className="input" name="pagou" defaultValue="eu"><option value="eu">Eu</option><option value="outro">{outro}</option></select>
            </label>
            <label className="field full"><span>Como divide</span>
              <select className="input" name="divisao" defaultValue="meio"><option value="meio">Meio a meio</option><option value="tudo">Era tudo de quem não pagou</option></select>
            </label>
          </div>
          <label className="check"><input type="checkbox" name="meus" value="1" defaultChecked /> Se fui eu que paguei, anotar também nos meus gastos</label>
          <button className="btn primary" style={{ justifySelf: "start" }}>Anotar</button>
        </form>
      </section>

      <section className="mc">
        <div className="mc-tit">Últimas {v.totalMes > 0 && <span>este mês: <Valor texto={money(v.totalMes)} /></span>}</div>
        <div className="mc-card linhas2">
          {v.itens.length ? v.itens.map((i) => (
            <div className="l2 casa-l" key={i.id}>
              <span>{i.descricao}<small>{ddmm(i.data)} · {nome(i.pagou)} pagou · {i.doOutro >= i.valor - 0.005 ? "era tudo do outro" : "meio a meio"}</small></span>
              <b className="num"><Valor texto={money(i.valor)} /></b>
              {i.por === v.eu ? (
                <form action={apagarCasaAction}><input type="hidden" name="id" value={i.id} /><button className="casa-x" aria-label={`Apagar ${i.descricao}`}>×</button></form>
              ) : <span />}
            </div>
          )) : <span className="l2 vazio">Nada anotado ainda.</span>}
          {v.acertos.slice(0, 3).map((a) => (
            <div className="l2 casa-l" key={a.id}>
              <span>Acerto<small>{ddmm(a.data)} · {nome(a.de)} pagou {nome(a.para)}</small></span>
              <b className="num muted"><Valor texto={money(a.valor)} /></b>
              <span />
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
