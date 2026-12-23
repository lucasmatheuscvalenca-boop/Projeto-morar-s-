// Gestão · quem trouxe quem: cada pessoa que deu presentes, quantas entraram por ela e como cada uma está hoje.
// Tocar na pessoa abre o caminho do presente dela (abriram, criaram a conta, usando, pagando) e quem entrou.
import { redirect } from "next/navigation";
import { Folha } from "@/components/Folha";
import { TopBar } from "@/components/TopBar";
import { deQuemVeio, DO_INSTAGRAM, garantirLinksSemNome, limiteDoCupom, presentesDoMes, vendaDe } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { ESTADO_DE_UMA, fraseDoCaminho, fraseSemCupom, quemTrouxeQuem, rotuloDoEstado, type Caminho, type Estado, type QuemTrouxe } from "@/lib/quemTrouxe";
import { ADMIN, readDocDe, usuarioAtual } from "@/lib/store";
import "../../quadros.css";

export const metadata = { title: "Quem trouxe quem · Meu Banqueiro" };
export const dynamic = "force-dynamic";

const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const primeiro = (nome: string) => nome.split(" ")[0];
const TOM: Record<Estado, string> = { pagando: "good", usando: "accent", nova: "", venceu: "warn", parou: "" };

/** O caminho do presente em barras: o número fica fora da barra, à direita. */
function Funil({ c }: { c: Caminho }) {
  const linhas: [string, number, string][] = [["Abriram o link", c.abriram, ""], ["Criaram a conta", c.criaram, ""], ["Estão usando", c.usando, "v"], ["Pagando", c.pagando, "v"]];
  return (
    <div className="qt-funil">
      {linhas.map(([rotulo, n, tom]) => (
        <div key={rotulo} className="qt-f">
          <span>{rotulo}</span>
          <span className="qt-trilho"><i className={tom} style={{ width: `${c.abriram ? Math.max(n ? 4 : 0, Math.round((n / c.abriram) * 100)) : 0}%` }} /></span>
          <b>{n}</b>
        </div>
      ))}
    </div>
  );
}

export default async function QuemTrouxePagina() {
  if ((await usuarioAtual()) !== ADMIN) redirect("/");
  const doc = await garantirLinksSemNome(await readDocDe(ADMIN));
  const hoje = todayISO();
  const usuarios = doc.usuarios ?? [];
  const cupons = vendaDe(doc).cupons ?? [];
  // a última anotação de quem entrou por presente (só para saber se segue usando)
  const trazidas = usuarios.filter((u) => deQuemVeio(u, cupons));
  const ultimas: Record<string, string | undefined> = Object.fromEntries(
    await Promise.all(trazidas.map(async (u) => [u.id, (await readDocDe(u.id).catch(() => null))?.atividade?.ultima] as const)),
  );
  const p = quemTrouxeQuem(usuarios, cupons, ultimas, hoje);
  const noMes = presentesDoMes(cupons, hoje).length;
  const sub = (q: QuemTrouxe) => {
    if (q.id === DO_INSTAGRAM) return `${noMes} ${noMes === 1 ? "presente dado" : "presentes dados"} neste mês`;
    const partes = [
      q.veioDe ? (q.veioDe === ADMIN ? "veio pelo seu presente" : q.veioDe === DO_INSTAGRAM ? "veio do Instagram" : `veio pelo presente de ${primeiro(p.nomeDe(q.veioDe))}`) : "",
      q.cupom ? `${q.cupom.usos.length} de ${limiteDoCupom(q.cupom)} presentes usados` : q.id === ADMIN ? "" : "sem cupom agora",
    ].filter(Boolean);
    return partes.join(" · ");
  };

  const titulo = (q: QuemTrouxe) => (q.id === ADMIN ? "Os seus presentes" : q.id === DO_INSTAGRAM ? "Presentes do Instagram" : `Presentes de ${q.nome}`);
  /** O caminho do presente e quem entrou: na folha (toque na pessoa) e, no computador, aberto embaixo da lista. */
  const detalhe = (q: QuemTrouxe) => (
    <div className="qt-detalhe">
      <div className="qt-bloco">
        <b>O caminho do presente</b>
        <Funil c={q.caminho} />
        <p className="qd-nota">{fraseDoCaminho(q.caminho)}{q.caminho.contadoDesde ? ` As aberturas do link são contadas desde ${dia(q.caminho.contadoDesde)}.` : ""}</p>
      </div>
      <div className="qt-bloco">
        <b>Quem entrou</b>
        <ul className="qt-quem-entrou">
          {q.trazidas.map((t) => (
            <li key={t.u.id}>
              <span><b>{t.u.nome}</b><small>entrou em {dia(t.u.criadoEm)}{t.trouxe ? ` · trouxe ${t.trouxe}` : ""}</small></span>
              <span className={`chip ${TOM[t.estado]}`}>{ESTADO_DE_UMA[t.estado]}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  return (
    <main className="wrap qd-tela">
      <div className="faixa">
        <TopBar titulo="Quem trouxe quem" voltar="/gestao" />
        <section className="gs-nums qt-nums qd-so-cel" aria-label="Os números dos presentes">
          <div><small>Por presente</small><b>{p.porCupom}</b></div>
          <div><small>Usando</small><b>{p.todos.usando}</b></div>
          <div><small>Pagando</small><b>{p.todos.pagando}</b></div>
          <div><small>Sem presente</small><b>{p.semCupom.total}</b></div>
        </section>
      </div>
      <div className="gs qd-enche">
        <div className="gs-col">
          <section className={`qd-grupo ${p.quem.length ? "" : "gs-estica"}`}>
            <h2 className="qd-tit">Quem trouxe · {p.porCupom === 1 ? "1 pessoa" : `${p.porCupom} pessoas`} por presente</h2>
            <div className="qd-cartao gs-lista qt-lista">
              {p.quem.length === 0 && (
                <div className="qt-vazio"><b>Ninguém entrou por presente ainda</b><span>Quando alguém criar a conta pelo link de um presente, aparece aqui quem trouxe.</span></div>
              )}
              {p.quem.map((q) => (
                <div key={q.id} className="gs-pessoa">
                  <Folha
                    titulo={titulo(q)}
                    className="gs-quem qt-quem"
                    gatilho={<>
                      <span className="qt-av" aria-hidden>{q.nome.trim().charAt(0).toUpperCase() || "·"}</span>
                      <span className="g-quem qt-meio">
                        <b>{q.nome}</b>
                        {sub(q) && <small>{sub(q)}</small>}
                        <span className="qt-chips">{q.contas.map((c) => <span key={c.estado} className={`chip ${TOM[c.estado]}`}>{rotuloDoEstado(c.estado, c.n)}</span>)}</span>
                      </span>
                      <span className="qt-n"><b>{q.trazidas.length}</b><small>trouxe</small></span>
                    </>}
                  >
                    {detalhe(q)}
                  </Folha>
                </div>
              ))}
              <div className="gs-pessoa qt-sem">
                <span className="qt-av" aria-hidden>·</span>
                <span className="g-quem qt-meio"><b>Sem presente</b><small>{fraseSemCupom(p.semCupom)}</small></span>
                <span className="qt-n"><b>{p.semCupom.total}</b><small>{p.semCupom.total === 1 ? "pessoa" : "pessoas"}</small></span>
              </div>
            </div>
          </section>
          {/* no computador, o caminho de cada presente já fica aberto embaixo da lista */}
          {p.quem.map((q, i) => (
            <section key={q.id} className={`qd-grupo qd-so-pc ${i === p.quem.length - 1 ? "gs-estica" : ""}`}>
              <h2 className="qd-tit">{titulo(q)}</h2>
              <div className="qd-cartao solto qt-aberto">{detalhe(q)}</div>
            </section>
          ))}
        </div>

        <div className="gs-col">
          <section className="qd-grupo">
            <h2 className="qd-tit">Todos os presentes</h2>
            <div className="qd-cartao solto">
              <Funil c={p.todos} />
              <p className="qd-nota">{fraseDoCaminho(p.todos)}{p.todos.contadoDesde ? ` As aberturas do link são contadas desde ${dia(p.todos.contadoDesde)}.` : ""}</p>
            </div>
          </section>
          <section className="qd-grupo gs-estica">
            <h2 className="qd-tit">Como ler</h2>
            <div className="qd-cartao solto qt-ler">
              <p><b>Abriram o link</b> conta uma vez por aparelho, sem saber quem abriu. A prévia que o WhatsApp monta sozinho não conta.</p>
              <p><b>Usando</b> é quem anotou alguma coisa nos últimos 7 dias.</p>
              <p><b>Quem trouxe</b> fica gravado na conta de quem entrou. Se o cupom for apagado, o registro continua.</p>
              <p>A própria pessoa vê só quantas entraram pelo presente dela, sem os nomes.</p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
