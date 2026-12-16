// Gestão: quanto entra por mês e só o que precisa de uma ação. O resto fica recolhido.
import Link from "next/link";
import { redirect } from "next/navigation";
import { apagarPessoaAction, ativarPessoaAction } from "@/app/actions";
import { conferiPagamentoAction, cortesiaPessoaAction, liberarPessoaAction, pagamentoPessoaAction } from "@/app/acesso-actions";
import { NovaPessoaForm, SenhaPessoaForm, WhatsappPessoaForm } from "@/app/ajustes/forms";
import { TopBar } from "@/components/TopBar";
import { CUPOM_DIAS, diasRestantes, numerosDoPainel, ordemDoPainel, resumoDoAcesso, situacao, vendaDe } from "@/lib/acesso";
import { tetoPorPessoa, urlDoApp, usoDaPessoa } from "@/lib/config";
import { addDays, todayISO } from "@/lib/dates";
import { ADMIN, readDocDe, usuarioAtual, type Usuario } from "@/lib/store";
import { pedidosAbertos, ROTULO_MOTIVO } from "@/lib/suporte";

export const metadata = { title: "Gestão · Meu Banqueiro" };
export const dynamic = "force-dynamic";

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: n % 1 ? 2 : 0 });
const primeiro = (nome: string) => nome.split(" ")[0];
const zap = (numero: string | undefined, texto: string) => (numero ? `https://wa.me/${numero.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}` : null);

export default async function Gestao() {
  if ((await usuarioAtual()) !== ADMIN) redirect("/");
  const doc = await readDocDe(ADMIN);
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
  const precisa = pedidos.length + avisar.length + pagaram.length + esperando.length + venceu.length + semPagar.length;
  const usouMuito = (u: Usuario) => teto > 0 && usoDaPessoa(doc, u.id, hoje) >= teto;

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
        <div className="muted">Entra com {p.login}{p.cupom ? ` · veio pelo cupom ${p.cupom}` : ""} · desde {new Date(p.criadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })}{p.zapPedido && !p.whatsapp ? " · WhatsApp ainda não ligado" : ""}</div>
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
            <SenhaPessoaForm id={p.id} />
            <WhatsappPessoaForm id={p.id} numero={p.whatsapp ?? ""} />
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
  /** Uma pessoa numa linha: o nome, a situação e (quando cabe) o botão pronto. Tocar abre as ações dela. */
  const linha = (p: Usuario, botao?: React.ReactNode) => (
    <details key={p.id} className="g-linha">
      <summary>
        <span className="g-quem"><b>{p.nome}</b><small>{p.acesso ? resumoDoAcesso(p, hoje) : "sem prazo"}{p.ativo ? "" : " · desativada"}{usouMuito(p) ? " · usou muito o assistente" : ""}{avisar.includes(p) ? " · liberada, falta avisar" : ""}</small></span>
        {botao ?? <i className="g-seta" aria-hidden>›</i>}
      </summary>
      {acoes(p, Boolean(botao))}
    </details>
  );
  const cobrar = (p: Usuario, rotulo: string, texto: string) => {
    const link = zap(p.whatsapp ?? p.zapPedido, texto);
    return link ? <a className="g-chip" href={link} target="_blank" rel="noreferrer">{rotulo}</a> : undefined;
  };

  return (
    <main className="wrap g-tela">
      <TopBar titulo="Gestão" voltar="/ajustes" />
      <section className="g-topo" aria-label="Quanto entra por mês">
        <p className="g-num num">{reais(n.porMes)}<span> por mês</span></p>
        <p className="g-sub">{n.pagando} pagando · {n.noGratis} no grátis · {semPagar.length} sem pagar</p>
        <Link href="/gestao/ajustes" className="g-chip claro g-preco">Preço e cupons</Link>
      </section>

      {precisa > 0 && (
        <section className="g-grupo">
          <h2 className="ruim">Precisa de você · {precisa}</h2>
          {pedidos.map((p) => (
            <Link key={p.id} href={`/gestao/suporte/${p.id}`} className="g-linha g-link">
              <span className="g-quem"><b>{p.nome}</b><small>suporte: {ROTULO_MOTIVO[p.motivo].toLowerCase()}</small></span>
              <span className="g-chip">Responder</span>
            </Link>
          ))}
          {avisar.map((p) => linha(p, cobrar(p, "Avisar no WhatsApp", `Oi, ${primeiro(p.nome)}! Aqui é do Meu Banqueiro. O seu acesso foi liberado. É só entrar para começar: ${base}/login`)))}
          {pagaram.map((p) => linha(p, <form action={conferiPagamentoAction}><input type="hidden" name="id" value={p.id} /><button className="g-chip">Conferi, liberar</button></form>))}
          {esperando.map((p) => linha(p, <form action={liberarPessoaAction}><input type="hidden" name="id" value={p.id} /><button className="g-chip">Liberar {diasDe(p)} dias</button></form>))}
          {venceu.map((p) => linha(p, cobrar(p, "Cobrar no WhatsApp", `Oi, ${primeiro(p.nome)}! Aqui é do Meu Banqueiro. O seu acesso venceu. Para continuar anotando é só renovar por aqui: ${base}/assinar`)))}
          {semPagar.map((p) => linha(p, cobrar(p, "Lembrar", `Oi, ${primeiro(p.nome)}! Aqui é do Meu Banqueiro. A sua conta está criada, falta só escolher o plano para começar: ${base}/assinar`)))}
        </section>
      )}

      {estaSemana.length > 0 && (
        <section className="g-grupo">
          <h2 className="aviso">Vence esta semana · {estaSemana.length}</h2>
          {estaSemana.map((p) => linha(p))}
        </section>
      )}

      {precisa === 0 && estaSemana.length === 0 && <p className="g-vazio">Nada pendente. Ninguém vence nos próximos 7 dias.</p>}

      {certo.length > 0 && (
        <details className="g-grupo g-certo">
          <summary><h2>Tudo certo · {certo.length}</h2><span>ver</span></summary>
          {certo.map((p) => linha(p))}
        </details>
      )}

      <details className="g-grupo g-certo">
        <summary><h2>Criar uma pessoa à mão</h2><span>abrir</span></summary>
        <div className="g-acoes"><NovaPessoaForm /></div>
      </details>
    </main>
  );
}
