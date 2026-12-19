// Gestão: quanto entra por mês e só o que precisa de uma ação. O resto fica recolhido.
// O quadro "O app" (vale para todo mundo) abre cada parte numa folha, aqui mesmo: /gestao#saude abre a Saúde.
import Link from "next/link";
import { redirect } from "next/navigation";
import { apagarPessoaAction, ativarPessoaAction } from "@/app/actions";
import { conferiPagamentoAction, cortesiaPessoaAction, liberarPessoaAction, pagamentoPessoaAction } from "@/app/acesso-actions";
import { NovaPessoaForm, SenhaPessoaForm, WhatsappPessoaForm } from "@/app/ajustes/forms";
import { TopBar } from "@/components/TopBar";
import { CUPOM_DIAS, deQuemVeio, diasRestantes, garantirLinksSemNome, numerosDoPainel, ordemDoPainel, resumoDoAcesso, situacao, vendaDe } from "@/lib/acesso";
import { tetoPorPessoa, urlDoApp, usoDaPessoa } from "@/lib/config";
import { addDays, todayISO } from "@/lib/dates";
import { ADMIN, readDocDe, usuarioAtual, type Usuario } from "@/lib/store";
import { pedidosAbertos, ROTULO_MOTIVO } from "@/lib/suporte";
import { estadoDoApp } from "@/lib/appGeral";
import { AjIc } from "@/components/AjIc";
import { Folha } from "@/components/Folha";
import { Recolhe } from "@/components/Recolhe";
import { LinhaAjuste } from "@/app/ajustes/LinhaAjuste";
import { conteudoDoApp } from "./OApp";
import "../quadros.css";

export const metadata = { title: "Gestão · Meu Banqueiro" };
export const dynamic = "force-dynamic";

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: n % 1 ? 2 : 0 });
const primeiro = (nome: string) => nome.split(" ")[0];
/** O título da folha de cada parte do app (a linha usa o nome curto). */
const TITULO_DO_APP = { whatsapp: "WhatsApp do app", claude: "Claude (entende as mensagens)", audio: "Áudio (mensagem de voz)", backup: "Cópias de segurança", saude: "Saúde do app" } as const;
const zap = (numero: string | undefined, texto: string) => (numero ? `https://wa.me/${numero.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}` : null);

export default async function Gestao() {
  if ((await usuarioAtual()) !== ADMIN) redirect("/");
  // os links de presente antigos levavam o nome de quem deu: a troca acontece aqui também (uma vez só)
  const doc = await garantirLinksSemNome(await readDocDe(ADMIN));
  const hoje = todayISO();
  const base = urlDoApp();
  const venda = vendaDe(doc);
  const todas = ordemDoPainel(doc.usuarios ?? [], hoje);
  const n = numerosDoPainel(todas, hoje, venda.preco);
  const pedidos = pedidosAbertos(doc);
  const teto = tetoPorPessoa(doc);
  const vivas = todas.filter((u) => u.ativo);
  // pagou pelo site e espera você conferir se o dinheiro caiu
  const pagaram = vivas.filter((u) => u.acesso?.status === "pagar" && u.acesso.pagou);
  const semPagar = vivas.filter((u) => u.acesso?.status === "pagar" && !u.acesso.pagou);
  const diasDe = (u: Usuario) => (u.acesso?.origem === "cupom" ? Math.max(CUPOM_DIAS, venda.diasGratis) : venda.diasGratis);
  const esperando = vivas.filter((u) => u.acesso?.status === "aguardando");
  const venceu = vivas.filter((u) => u.acesso && u.acesso.status !== "pagar" && u.acesso.status !== "aguardando" && situacao(u, hoje) === "vencido");
  const estaSemana = vivas.filter((u) => {
    const d = diasRestantes(u, hoje);
    return (u.acesso?.status === "teste" || u.acesso?.status === "ativa") && situacao(u, hoje) === "liberado" && d != null && d <= 7;
  });
  // liberadas por você nos últimos 3 dias que ainda não ligaram o WhatsApp: falta avisar
  const avisar = vivas.filter((u) => u.acesso?.liberadoEm && u.acesso.liberadoEm >= addDays(hoje, -3) && !u.whatsapp && u.zapPedido && situacao(u, hoje) === "liberado");
  const urgentes = new Set([...avisar, ...pagaram, ...semPagar, ...esperando, ...venceu, ...estaSemana].map((u) => u.id));
  const certo = todas.filter((u) => !urgentes.has(u.id));
  // o app em si (WhatsApp, Claude, áudio, cópias, saúde): o que estiver com problema também espera por você
  const app = estadoDoApp(doc);
  const problemas = app.filter((i) => i.problema);
  const dentroDoApp = await conteudoDoApp(doc, todas, base);
  const precisa = pedidos.length + avisar.length + pagaram.length + esperando.length + venceu.length + semPagar.length + problemas.length;
  // dia sem pendência: quem é o próximo a vencer
  const proximo = vivas.filter((u) => u.acesso?.ate && u.acesso.ate >= hoje && (u.acesso.status === "teste" || u.acesso.status === "ativa" || u.acesso.status === "cancelada")).sort((a, b) => (a.acesso!.ate! < b.acesso!.ate! ? -1 : 1))[0];
  const nomes = (l: Usuario[]) => { const p = l.map((u) => primeiro(u.nome)); return p.length <= 1 ? p.join("") : p.length <= 5 ? `${p.slice(0, -1).join(", ")} e ${p[p.length - 1]}` : `${p.slice(0, 4).join(", ")} e mais ${p.length - 4}`; };
  const usouMuito = (u: Usuario) => teto > 0 && usoDaPessoa(doc, u.id, hoje) >= teto;
  // quem trouxe cada pessoa (gravado na conta dela; para quem entrou antes, pelo cupom)
  const cupons = venda.cupons ?? [];
  const veioDe = (u: Usuario) => deQuemVeio(u, cupons);
  const porCupom = todas.filter((u) => veioDe(u)).length;
  const nomeDoDono = (id: string) => (id === ADMIN ? "seu presente" : `presente de ${primeiro((doc.usuarios ?? []).find((x) => x.id === id)?.nome ?? "alguém")}`);

  /** As ações de uma pessoa: só as que fazem sentido para a situação dela. O que é raro fica em "Mais opções". */
  const acoes = (p: Usuario, jaTemBotao: boolean) => {
    const st = p.acesso?.status;
    const emDia = Boolean(p.acesso) && situacao(p, hoje) === "liberado";
    // o botão da linha já faz a liberação: aqui não repete
    const conferir = st === "pagar" && Boolean(p.acesso?.pagou);
    const liberar = st === "aguardando";
    const darGratis = Boolean(st) && !conferir && !liberar && st !== "cortesia" && !(st === "ativa" && emDia);
    const pagou = Boolean(st) && !conferir && !liberar && st !== "cortesia";
    const cortesia = Boolean(st) && !conferir && st !== "cortesia";
    return (
      <div className="g-acoes">
        <div className="muted">Entra com {p.login}{veioDe(p) ? ` · veio pelo ${nomeDoDono(veioDe(p)!)}` : ""} · desde {new Date(p.criadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })}{p.zapPedido && !p.whatsapp ? " · WhatsApp ainda não ligado" : ""}</div>
        {p.acesso && (
          <div className="g-botoes">
            {conferir && !jaTemBotao && <form action={conferiPagamentoAction}><input type="hidden" name="id" value={p.id} /><button className="btn small">Conferi o pagamento, liberar</button></form>}
            {liberar && !jaTemBotao && <form action={liberarPessoaAction}><input type="hidden" name="id" value={p.id} /><button className="btn small">Liberar com {diasDe(p)} dias grátis</button></form>}
            {darGratis && <form action={liberarPessoaAction}><input type="hidden" name="id" value={p.id} /><button className="btn small">Dar {venda.diasGratis} dias grátis</button></form>}
            {pagou && <form action={pagamentoPessoaAction}><input type="hidden" name="id" value={p.id} /><button className="btn small">Pagou por fora: mais 30 dias</button></form>}
            {cortesia && <form action={cortesiaPessoaAction}><input type="hidden" name="id" value={p.id} /><button className="btn small">Sem prazo (cortesia)</button></form>}
          </div>
        )}
        <details className="g-avancado">
          <summary>Mais opções: senha, WhatsApp, desativar, apagar</summary>
          <div className="stack" style={{ gap: 14, marginTop: 10 }}>
            <div data-manter><SenhaPessoaForm id={p.id} /></div>
            <div data-manter><WhatsappPessoaForm id={p.id} numero={p.whatsapp ?? ""} /></div>
            <form action={ativarPessoaAction}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="ativo" value={p.ativo ? "0" : "1"} />
              <button className="btn small">{p.ativo ? "Desativar (não entra mais)" : "Ativar de novo"}</button>
            </form>
            <form action={apagarPessoaAction} className="stack" style={{ gap: 6 }}>
              <input type="hidden" name="id" value={p.id} />
              <label className="field"><span>Para apagar a pessoa e todos os dados dela, digite APAGAR</span><input className="input" name="confirma" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} required pattern="\s*[Aa][Pp][Aa][Gg][Aa][Rr]\s*" title="Escreva APAGAR para confirmar" /></label>
              <button className="btn small danger" style={{ justifySelf: "start" }}>Apagar para sempre</button>
            </form>
          </div>
        </details>
      </div>
    );
  };
  /** Uma pessoa numa linha: o nome, a situação e (quando cabe) o botão pronto. Tocar no nome abre as ações dela numa folha. */
  const linha = (p: Usuario, botao?: React.ReactNode) => (
    <div key={p.id} className="gs-pessoa">
      <Folha titulo={p.nome} className="gs-quem" gatilho={<>
        <span className="g-quem"><b>{p.nome}</b><small>{p.acesso ? resumoDoAcesso(p, hoje) : "sem prazo"}{p.ativo ? "" : " · desativada"}{usouMuito(p) ? " · usou muito o assistente" : ""}{avisar.includes(p) ? " · liberada, falta avisar" : ""}</small></span>
        {!botao && <i className="g-seta" aria-hidden>›</i>}
      </>}>
        {acoes(p, Boolean(botao))}
      </Folha>
      {botao}
    </div>
  );
  const cobrar = (p: Usuario, rotulo: string, texto: string) => {
    const link = zap(p.whatsapp ?? p.zapPedido, texto);
    return link ? <a className="g-chip" href={link} target="_blank" rel="noreferrer">{rotulo}</a> : undefined;
  };

  return (
    <main className="wrap qd-tela">
      <div className="faixa">
        <TopBar titulo="Gestão" voltar="/" />
        <section className="gs-nums qd-so-cel" aria-label="Os números do negócio">
          <div><small>Por mês</small><b className="num">{reais(n.porMes)}</b></div>
          <div><small>Pagando</small><b>{n.pagando}</b></div>
          <div><small>Grátis</small><b>{n.noGratis}</b></div>
          <div><small>Sem pagar</small><b>{semPagar.length}</b></div>
        </section>
      </div>
      <div className="gs qd-enche">
        <div className="gs-col">
          {precisa > 0 && (
            <section className="qd-grupo">
              <h2 className="qd-tit ruim">Precisa de você · {precisa}</h2>
              <div className="qd-cartao gs-lista">
                {pedidos.map((p) => (
                  <Link key={p.id} href={`/gestao/suporte/${p.id}`} className="gs-pessoa">
                    <span className="g-quem"><b>{p.nome}</b><small>suporte: {ROTULO_MOTIVO[p.motivo].toLowerCase()}</small></span>
                    <span className="g-chip">Responder</span>
                  </Link>
                ))}
                {avisar.map((p) => linha(p, cobrar(p, "Avisar no WhatsApp", `Oi, ${primeiro(p.nome)}! Aqui é do Meu Banqueiro. O seu acesso foi liberado. É só entrar para começar: ${base}/login`)))}
                {pagaram.map((p) => linha(p, <form action={conferiPagamentoAction}><input type="hidden" name="id" value={p.id} /><button className="g-chip">Conferi, liberar</button></form>))}
                {esperando.map((p) => linha(p, <form action={liberarPessoaAction}><input type="hidden" name="id" value={p.id} /><button className="g-chip">Liberar {diasDe(p)} dias</button></form>))}
                {venceu.map((p) => linha(p, cobrar(p, "Cobrar no WhatsApp", `Oi, ${primeiro(p.nome)}! Aqui é do Meu Banqueiro. O seu acesso venceu. Para continuar anotando é só renovar por aqui: ${base}/assinar`)))}
                {semPagar.map((p) => linha(p, cobrar(p, "Lembrar", `Oi, ${primeiro(p.nome)}! Aqui é do Meu Banqueiro. A sua conta está criada, falta só escolher o plano para começar: ${base}/assinar`)))}
                {/* <a> comum: a âncora abre a folha da parte do app, no quadro "O app" desta tela */}
                {problemas.map((i) => (
                  <a key={i.id} href={`#${i.id}`} className="gs-pessoa">
                    <span className="g-quem"><b>O app</b><small>{i.problema}</small></span>
                    <span className="g-chip">Ver</span>
                  </a>
                ))}
              </div>
            </section>
          )}

          {precisa === 0 && (
            <section className="qd-grupo gs-estica">
              <h2 className="qd-tit">Precisa de você</h2>
              <div className="qd-cartao solto gs-calmo">
                <b>Ninguém precisa de você agora</b>
                <span>{estaSemana.length > 0 ? `${estaSemana.length === 1 ? "Uma pessoa vence" : `${estaSemana.length} pessoas vencem`} nesta semana (logo abaixo).` : proximo ? `Próximo vencimento: ${primeiro(proximo.nome)}, em ${proximo.acesso!.ate!.slice(8, 10)}/${proximo.acesso!.ate!.slice(5, 7)}.` : "Ninguém com vencimento marcado."}</span>
              </div>
            </section>
          )}

          {estaSemana.length > 0 && (
            <section className="qd-grupo">
              <h2 className="qd-tit aviso">Vence esta semana · {estaSemana.length}</h2>
              <div className="qd-cartao gs-lista">{estaSemana.map((p) => linha(p))}</div>
            </section>
          )}

          {certo.length > 0 && (
            <section className={`qd-grupo ${precisa > 0 ? "gs-estica" : ""}`}>
              <h2 className="qd-tit">Tudo certo · {certo.length}</h2>
              <div className="qd-cartao gs-lista">
                <Recolhe resumo={nomes(certo)}>{certo.map((p) => linha(p))}</Recolhe>
              </div>
            </section>
          )}
        </div>

        <div className="gs-col">
          <section className="qd-grupo">
            <h2 className="qd-tit">O negócio</h2>
            <div className="qd-cartao">
              <div className="gs-negocio" aria-label="Quanto entra por mês">
                <p className="g-num num">{reais(n.porMes)}<span> por mês</span></p>
                <div className="gs-tres">
                  <div><b>{n.pagando}</b><span>pagando</span></div>
                  <div><b>{n.noGratis}</b><span>no grátis</span></div>
                  <div><b>{semPagar.length}</b><span>sem pagar</span></div>
                </div>
              </div>
              <Link href="/gestao/ajustes" className="qd-linha"><span className="qd-n"><b>Preço e cupons</b></span><span className="qd-d"><span>{reais(venda.preco)}</span></span></Link>
              <Link href="/gestao/quem-trouxe" className="qd-linha"><span className="qd-n"><b>Quem trouxe quem</b></span><span className="qd-d"><span>{porCupom === 0 ? "ninguém ainda" : `${porCupom} por presente`}</span></span></Link>
              <Folha titulo="Criar uma pessoa à mão" className="qd-linha" gatilho={<><span className="qd-n"><b>Criar uma pessoa à mão</b></span><span className="qd-d" /></>}>
                <div data-manter><NovaPessoaForm /></div>
              </Folha>
            </div>
          </section>
          <section className="qd-grupo gs-estica">
            <h2 className="qd-tit">O app (vale para todo mundo)</h2>
            <div className="qd-cartao gs-app">
              {app.map((i) => (
                <LinhaAjuste key={i.id} id={i.id} icone={<AjIc n={i.id} />} nome={i.nome} desc={i.uso} descSempre estado={<span className={`chip ${i.tom}`}>{i.estado}</span>} titulo={TITULO_DO_APP[i.id]}>
                  {dentroDoApp[i.id]}
                </LinhaAjuste>
              ))}
              <LinhaAjuste id="apagar-mes" icone={<AjIc n="apagar-mes" />} nome="Apagar um mês de teste" desc="Só nos seus lançamentos, pede confirmação" descSempre>
                {dentroDoApp["apagar-mes"]}
              </LinhaAjuste>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
