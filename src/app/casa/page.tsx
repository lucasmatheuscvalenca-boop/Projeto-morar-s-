import { acertarCasaAction, anotarCasaAction, apagarCasaAction } from "@/app/actions";
import { Grande } from "@/components/Grande";
import { Secao } from "@/components/Secao";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { verCasa } from "@/lib/casa";
import { monthKeyOf, todayISO } from "@/lib/dates";
import { money } from "@/lib/money";
import { MarcaIcon } from "@/components/CatIcon";
import { categorizar } from "@/lib/categorias";

export const dynamic = "force-dynamic";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Contas da casa: só o que é dos dois. Quem deve quanto no topo, anotar e as últimas embaixo. */
export default async function CasaPage() {
  const v = await verCasa(monthKeyOf(todayISO()));
  if (!v) {
    return (
      <main className="wrap">
        <TopBar titulo="Contas da casa" voltar="/plano" />
        <div className="empty">Aparece quando houver duas pessoas no app.</div>
      </main>
    );
  }
  const nome = (uid: string) => (uid === v.eu ? "você" : v.nomes[uid] ?? "a outra pessoa");
  const Nome = (uid: string) => (uid === v.eu ? "Você" : v.nomes[uid] ?? "A outra pessoa");
  const outro = v.nomes[v.outro] ?? "a outra pessoa";
  // quem deve quanto: no computador fica na coluna; no celular, dentro da faixa do topo
  const saldo = v.deve ? (
    <>
      <div className="d-rot">{Nome(v.deve.de)} deve a {nome(v.deve.para)}</div>
      <div className="d-num num"><Grande v={v.deve.valor} /></div>
      <form action={acertarCasaAction} className="casa-acerto">
        <label className="check"><input type="checkbox" name="meus" value="1" defaultChecked /> Anotar o acerto {v.deve.de === v.eu ? "nos meus gastos" : "nos meus ganhos"}</label>
        <button className="btn primary small">Acertado</button>
      </form>
    </>
  ) : (
    <>
      <div className="d-rot">Ninguém deve nada a ninguém</div>
      <div className="d-num">Tudo acertado</div>
    </>
  );
  return (
    <main className="wrap sub-largo">
      <div className="faixa">
        <TopBar titulo="Contas da casa" voltar="/plano" />
        <section className="destaque casa-saldo cel-so" aria-label="Quem deve">{saldo}</section>
      </div>
      <div className="sub-2col">
      <div>
      <section className="destaque casa-saldo casa-pc" aria-label="Quem deve">{saldo}</section>

      <div className="secoes">
        <Secao id="casa:anotar" titulo="Anotar uma conta da casa" sub="só o que é dos dois" fixaNoPc>
          <form action={anotarCasaAction} className="stack">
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
        </Secao>
      </div>
      </div>

      <section className="a-sec">
        <div className="a-h">Últimas {v.totalMes > 0 && <span>este mês: <Valor texto={money(v.totalMes)} /></span>}</div>
        <div className="casa-lista">
          {v.itens.length ? v.itens.map((i) => (
            <div className="sl casa-l" key={i.id}>
              <span className="casa-ic2 cel-so"><MarcaIcon nome={i.descricao} cat={categorizar(i.descricao)} size={36} /></span>
              <span className="sl-n">{i.descricao}<small>{ddmm(i.data)} · {nome(i.pagou)} pagou · {i.doOutro >= i.valor - 0.005 ? "era tudo do outro" : "meio a meio"}</small></span>
              <b className="sl-v num"><Valor texto={money(i.valor)} /></b>
              {i.por === v.eu ? (
                <form action={apagarCasaAction}><input type="hidden" name="id" value={i.id} /><button className="casa-x" aria-label={`Apagar ${i.descricao}`}>×</button></form>
              ) : <span />}
            </div>
          )) : <div className="sl"><span className="sl-n muted">Nada anotado ainda.</span></div>}
          {v.acertos.slice(0, 3).map((a) => (
            <div className="sl casa-l" key={a.id}>
              <span className="casa-ic2 acerto cel-so" aria-hidden="true">✓</span>
              <span className="sl-n">Acerto<small>{ddmm(a.data)} · {nome(a.de)} pagou {nome(a.para)}</small></span>
              <b className="sl-v num muted"><Valor texto={money(a.valor)} /></b>
              <span />
            </div>
          ))}
        </div>
      </section>
      </div>
    </main>
  );
}
