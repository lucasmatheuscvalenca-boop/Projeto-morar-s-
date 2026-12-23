import Link from "next/link";
import "../plano-novo.css";
import { acertarCasaAction, anotarCasaAction, apagarCasaAction, salvarCasalAction } from "@/app/actions";
import { AnelPartes } from "@/components/Anel";
import { Folha } from "@/components/Folha";
import { Grande } from "@/components/Grande";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { verCasa, type VisaoCasa } from "@/lib/casa";
import { CORES_CASAL, nomeDoAdmin, verMetaCasal, type VisaoCasal } from "@/lib/casal";
import { addMonths, monthKeyOf, monthLabel, monthShort, todayISO } from "@/lib/dates";
import { money, pct } from "@/lib/money";
import { dividirMetas } from "@/lib/planoTela";
import { ADMIN, readDoc } from "@/lib/store";
import type { ChavePix } from "@/lib/cobrar";
import { BotoesCobrar, PagarComPix } from "@/components/CobrarPix";

export const dynamic = "force-dynamic";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const fmt = (v: number | null) => (v == null ? "" : String(v).replace(".", ","));

/** O formulário de anotar uma conta da casa (abre numa folha). */
function AnotarCasa({ outro }: { outro: string }) {
  return (
    <form action={anotarCasaAction} className="edit">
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
      <button className="btn primary">Anotar</button>
    </form>
  );
}

/** Metade da casa: quem deve a quem, o botão de acertar, as últimas contas e o botão de anotar.
 *  Sozinha (sem meta juntos), em tela larga ganha também quanto cada um pagou neste mês. */
function MetadeCasa({ v, sozinha, meuPix }: { v: VisaoCasa; sozinha: boolean; meuPix: ChavePix | null }) {
  const nome = (uid: string) => (uid === v.eu ? "você" : v.nomes[uid] ?? "a outra pessoa");
  const Nome = (uid: string) => (uid === v.eu ? "Você" : v.nomes[uid] ?? "A outra pessoa");
  // "deve a Bia", "deve a você", e sem nome conhecido "deve à outra pessoa" (nunca "a a outra pessoa")
  const aQuem = (uid: string) => (uid === v.eu ? "a você" : v.nomes[uid] ? `a ${v.nomes[uid]}` : "à outra pessoa");
  const ultimoAcerto = v.acertos[0];
  const outro = v.nomes[v.outro] ?? "a outra pessoa";
  const vazia = v.itens.length === 0 && v.acertos.length === 0;
  const itens = dividirMetas(v.itens, 6);
  const linha = (i: VisaoCasa["itens"][number]) => (
    <div className="pn-row pn-casa-l" key={i.id}>
      <span className="pn-nome">{i.descricao}<small>{ddmm(i.data)} · {nome(i.pagou)} pagou · {i.doOutro >= i.valor - 0.005 ? "era tudo do outro" : "meio a meio"}</small></span>
      <b className="pn-v num"><Valor texto={money(i.valor)} /></b>
      {i.por === v.eu ? (
        <form action={apagarCasaAction}><input type="hidden" name="id" value={i.id} /><button className="pn-x" aria-label={`Apagar ${i.descricao}`}>×</button></form>
      ) : <span className="pn-x-vago" />}
    </div>
  );

  if (vazia) {
    return (
      <section className="pn-card pn-convite" aria-label="Contas da casa">
        <h2>Contas da casa</h2>
        <div className="pn-convite-corpo">
          <b className="t">Tudo acertado</b>
          <p>Aqui entra só o que é de vocês dois: mercado, luz, aluguel. Cada um anota o que pagou e o app mostra quem deve quanto.</p>
          <p className="ex">Por exemplo: Mercado, R$ 240, você pagou, meio a meio. {Nome(v.outro)} fica devendo R$ 120.</p>
          <Folha titulo="Anotar uma conta da casa" className="btn primary" gatilho="Anotar a primeira conta"><AnotarCasa outro={outro} /></Folha>
        </div>
      </section>
    );
  }

  return (
    <section className="pn-card pn-casa" aria-label="Contas da casa">
      <h2>Contas da casa{v.totalMes > 0 && <span>este mês: <Valor texto={money(v.totalMes)} /></span>}</h2>
      {v.deve ? (
        <div className="pn-saldo">
          <div className="pn-rot">{Nome(v.deve.de)} deve {aQuem(v.deve.para)}</div>
          <div className="pn-big num"><Grande v={v.deve.valor} /></div>
          {/* quem tem a receber cobra (a mensagem sai do WhatsApp dela); quem deve copia o Pix da outra pessoa */}
          {v.deve.para === v.eu ? (
            <BotoesCobrar para={v.nomes[v.outro] ?? ""} valor={v.deve.valor} motivo="casa" pix={meuPix} emCasa />
          ) : v.pixOutro ? (
            <PagarComPix pix={v.pixOutro} valor={v.deve.valor} />
          ) : null}
          <form action={acertarCasaAction} className="pn-acerto">
            <button className={`btn small ${v.deve.para === v.eu || v.pixOutro ? "" : "primary"}`}>Acertado</button>
            <label className="check"><input type="checkbox" name="meus" value="1" defaultChecked /> Anotar o acerto {v.deve.de === v.eu ? "nos meus gastos" : "nos meus ganhos"}</label>
          </form>
        </div>
      ) : (
        <div className="pn-saldo">
          <div className="pn-rot">Ninguém deve nada a ninguém</div>
          <div className="pn-big txt">Tudo acertado</div>
        </div>
      )}
      {sozinha && (
        <div className="pn-casa-mes">
          <div className="pn-rot">Neste mês</div>
          <div className="pn-rows estica" style={{ ["--n" as string]: ultimoAcerto ? 3 : 2 }}>
            <div className="pn-row"><span className="pn-nome">Você pagou</span><b className="pn-v num"><Valor texto={money(v.pagoMes[v.eu] ?? 0)} /></b></div>
            <div className="pn-row"><span className="pn-nome">{Nome(v.outro)} pagou</span><b className="pn-v num"><Valor texto={money(v.pagoMes[v.outro] ?? 0)} /></b></div>
            {ultimoAcerto && (
              <div className="pn-row"><span className="pn-nome">Último acerto<small>{ddmm(ultimoAcerto.data)} · {nome(ultimoAcerto.de)} pagou {nome(ultimoAcerto.para)}</small></span><b className="pn-v num muted"><Valor texto={money(ultimoAcerto.valor)} /></b></div>
            )}
          </div>
        </div>
      )}
      <div className="pn-lista">
      <div className="pn-rows estica borda" style={{ ["--n" as string]: itens.visiveis.length + Math.min(3, v.acertos.length) }}>
        {itens.visiveis.map(linha)}
        {itens.resto.length === 0 && v.acertos.slice(0, 3).map((a) => (
          <div className="pn-row pn-casa-l" key={a.id}>
            <span className="pn-nome">Acerto<small>{ddmm(a.data)} · {nome(a.de)} pagou {nome(a.para)}</small></span>
            <b className="pn-v num muted"><Valor texto={money(a.valor)} /></b>
            <span className="pn-x-vago" />
          </div>
        ))}
      </div>
      {itens.resto.length > 0 && (
        <details className="pn-mais">
          <summary>Ver todas as contas ({v.itens.length})</summary>
          <div className="pn-rows">
            {itens.resto.map(linha)}
            {v.acertos.slice(0, 3).map((a) => (
              <div className="pn-row pn-casa-l" key={a.id}>
                <span className="pn-nome">Acerto<small>{ddmm(a.data)} · {nome(a.de)} pagou {nome(a.para)}</small></span>
                <b className="pn-v num muted"><Valor texto={money(a.valor)} /></b>
                <span className="pn-x-vago" />
              </div>
            ))}
          </div>
        </details>
      )}
      </div>
      <div className="pn-fim"><Folha titulo="Anotar uma conta da casa" className="pn-btn cheio" gatilho="+ Anotar uma conta da casa"><AnotarCasa outro={outro} /></Folha></div>
    </section>
  );
}

/** Metade da meta juntos: o anel, o que falta na sua parte, quanto guardar por mês e o ritmo dos dois. */
function MetadeMeta({ v }: { v: VisaoCasal }) {
  const { meta, eu, aneis } = v;
  const outros = aneis.filter((a) => !a.eu);
  const euUid = aneis.find((a) => a.eu)!.uid;
  const atual = monthKeyOf(todayISO());
  const prazos = Array.from({ length: 36 }, (_, i) => addMonths(atual, i + 1));
  const ate = monthShort(meta.prazo).toLowerCase();
  // quem cuida do app e ainda não disse como quer aparecer para a outra pessoa
  const semNome = euUid === ADMIN && !meta.pessoas.find((p) => p.uid === ADMIN)?.nome && nomeDoAdmin() === "Administrador";

  return (
    <section className="pn-card pn-juntos" aria-label={meta.nome}>
      <h2>{meta.nome}<span>{money(meta.alvo)} até {ate}</span></h2>
      <div className="pn-anel-topo">
        <AnelPartes
          size={104}
          grossura={12}
          rotulo={`Juntos: ${pct(v.pct)} da meta`}
          partes={[...aneis].sort((a, b) => Number(b.eu) - Number(a.eu)).map((a) => ({ pct: a.pct, cor: a.eu ? CORES_CASAL.eu : CORES_CASAL.outro }))}
        >
          <b className="num casal-pct">{pct(v.pct)}</b>
          <span className="casal-juntos">juntos</span>
        </AnelPartes>
        <div className="casal-pessoas">
          <div className="casal-pessoa">
            <span className="ponto" style={{ background: CORES_CASAL.eu }} aria-hidden="true" />
            <span className="grow">
              <b>Você</b>
              <span className="sub">{pct(Math.min(1, eu.total / eu.alvo))} da sua parte</span>
            </span>
            <b className="num"><Valor texto={money(eu.total)} /></b>
          </div>
          {outros.map((o) => (
            <div className="casal-pessoa" key={o.uid}>
              <span className="ponto" style={{ background: CORES_CASAL.outro }} aria-hidden="true" />
              <span className="grow">
                <b>{o.nome}</b>
                <span className="sub">guardando no próprio ritmo</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {semNome && (
        <form action={salvarCasalAction} className="pn-pedido">
          <b>Como você aparece na meta?</b>
          <span className="sub">Hoje o seu nome ainda não aparece para quem divide a meta com você.</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input grow" name="nome" placeholder="Seu nome" maxLength={30} aria-label="Seu nome na meta" required />
            <button className="btn primary">Salvar</button>
          </div>
        </form>
      )}

      {eu.inicial == null && (
        <form action={salvarCasalAction} className="pn-pedido">
          <b>Quanto você já tem guardado?</b>
          <span className="sub">É o seu ponto de partida na meta, e só você vê. Depois, o que você anotar como guardado em cada mês entra sozinho.</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input grow" name="inicial" inputMode="decimal" placeholder="0,00" aria-label="Quanto você já tem guardado" required />
            <button className="btn primary">Salvar</button>
          </div>
        </form>
      )}

      <div className="pn-rows estica borda" style={{ ["--n" as string]: 3 + (eu.ritmo != null ? 1 : 0) }}>
        <div className="pn-row"><span className="pn-nome">Falta na sua parte<small>de {money(eu.alvo)} para cada um</small></span><b className="pn-v num"><Valor texto={money(Math.max(0, eu.alvo - eu.total))} /></b></div>
        <div className="pn-row"><span className="pn-nome">Guardar por mês até {ate}</span><b className="pn-v num"><Valor texto={money(eu.porMes)} /></b></div>
        {eu.ritmo != null && (
          <div className="pn-row"><span className="pn-nome">Sua previsão por mês{eu.ritmoEscolhido ? "" : <small>a sua parte de guardar</small>}</span><b className="pn-v num"><Valor texto={money(eu.ritmo)} /></b></div>
        )}
        <div className="pn-row">
          <span className="pn-nome">No ritmo dos dois, em {ate}<small>{v.meses} {v.meses === 1 ? "mês" : "meses"}, {monthShort(v.primeiroMes).toLowerCase()} a {ate}</small></span>
          <b className="pn-v num">{v.projecaoPct == null ? "—" : v.projecaoPct >= 1 ? "meta batida" : pct(v.projecaoPct)}</b>
        </div>
      </div>

      <div className="pn-fim">
        {eu.projecao != null && (
          <p className="pn-aviso">
            No seu ritmo, você chega a <b>{money(eu.projecao)}</b> em {monthLabel(meta.prazo).toLowerCase()}:{" "}
            {eu.projecao >= eu.alvo - 0.005 ? "a sua parte fecha." : `${pct(eu.projecao / eu.alvo)} da sua parte.`}
          </p>
        )}
        <p className="pn-sub solto">
          {outros.map((o) => (o.nome === "A outra pessoa" ? "A outra pessoa não vê o seu valor, e você não vê o dela" : `${o.nome} não vê o seu valor, e você não vê o de ${o.nome}`)).join(". ")}: só a fatia de cada um no anel.
        </p>
        <div className="pn-acoes">
          <Folha titulo="Meus números" className="pn-btn" gatilho="Mudar meus números">
            <p className="pn-folha-sub">Só você vê estes números.</p>
            <form action={salvarCasalAction} className="edit">
              <div className="fields">
                <label className="field"><span>Já tinha guardado</span><input className="input" name="inicial" inputMode="decimal" defaultValue={fmt(eu.inicial)} placeholder="0,00" /></label>
                <label className="field"><span>Previsão por mês</span><input className="input" name="ritmo" inputMode="decimal" defaultValue={eu.ritmoEscolhido ? fmt(eu.ritmo) : ""} placeholder="a sua parte do mês" /></label>
              </div>
              <button className="btn primary">Salvar</button>
            </form>
          </Folha>
          <Folha titulo="Mudar a meta" className="pn-btn" gatilho="Mudar a meta">
            <p className="pn-folha-sub">O valor e o prazo valem para os dois.</p>
            <form action={salvarCasalAction} className="edit">
              <div className="fields">
                <label className="field"><span>Valor da meta</span><input className="input" name="alvo" inputMode="decimal" defaultValue={fmt(meta.alvo)} /></label>
                <label className="field"><span>Até</span>
                  <select key={meta.prazo} className="input" name="prazo" defaultValue={meta.prazo}>
                    {(prazos.includes(meta.prazo) ? prazos : [meta.prazo, ...prazos]).map((k) => <option key={k} value={k}>{monthShort(k)}</option>)}
                  </select>
                </label>
              </div>
              <button className="btn primary">Salvar a meta</button>
            </form>
          </Folha>
        </div>
      </div>
    </section>
  );
}

/** A dois: as contas da casa de um lado e a meta juntos do outro. Cada metade só aparece para quem participa dela. */
export default async function ADoisPage() {
  const casa = await verCasa(monthKeyOf(todayISO()));
  const casal = await verMetaCasal();
  const meuPix = casa ? (await readDoc()).pix ?? null : null;

  return (
    <main className="wrap largo">
      <TopBar titulo="A dois" voltar="/plano" />
      <div className="pn">
        {!casa && !casal ? (
          <section className="pn-card pn-convite pn-tela-vazia" aria-label="A dois">
            <b className="t">Nada a dois por aqui</b>
            <p>Esta tela mostra as contas da casa divididas e a meta que duas pessoas juntam. Ela aparece para quem divide a casa com alguém no app.</p>
            <Link href="/plano" className="btn primary">Voltar para o Plano</Link>
          </section>
        ) : (
          <div className={`pn-grade ${casa && casal ? "duas iguais" : "uma"}`}>
            {casa && <MetadeCasa v={casa} sozinha={!casal} meuPix={meuPix} />}
            {casal && <MetadeMeta v={casal} />}
          </div>
        )}
      </div>
    </main>
  );
}
