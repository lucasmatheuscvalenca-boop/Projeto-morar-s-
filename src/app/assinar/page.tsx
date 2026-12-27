// Escolher o plano e pagar: mensal, ou anual com desconto. O pagamento acontece na página do Asaas (Pix ou cartão).
import { redirect } from "next/navigation";
import { Logo } from "@/components/Marca";
import { TelaEscura } from "@/components/TelaEscura";
import { COR_ESCURO } from "@/lib/themes";
import { descontoAnualDe, diasRestantes, precoAnualDe, situacao, TOLERANCIA_DIAS, vendaDe } from "@/lib/acesso";
import { addDays, diaComAno, todayISO } from "@/lib/dates";
import { ADMIN, BLOQUEADO, readDocDe, usuarioAtual } from "@/lib/store";
import { precoTexto } from "@/lib/vitrine";
import { EsperaLiberacao } from "@/components/EsperaLiberacao";
import { conferirAssinatura, conferirPixAberto, faturaDoMes } from "@/lib/asaas";
import { registrarErro } from "@/lib/erros";
import { money } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { fraseDasMensalidades, voltouParaVoce } from "@/lib/voltou";
import { CancelarRenovacao, Planos } from "./Planos";
import "../site.css";

export const metadata = { title: "Continuar · Meu Banqueiro" };
export const viewport = { themeColor: COR_ESCURO };
export const dynamic = "force-dynamic";

export default async function Assinar({ searchParams }: { searchParams: Promise<{ volta?: string }> }) {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) redirect("/login");
  if (uid === ADMIN) redirect("/gestao");
  let admin = await readDocDe(ADMIN);
  let eu = (admin.usuarios ?? []).find((u) => u.id === uid);
  // renova sozinho e o período acabou sem a renovação aparecer: confere direto no Asaas (um aviso pode ter se perdido)
  if (eu?.acesso?.assinatura && eu.acesso.ate && eu.acesso.ate < todayISO()) {
    const mudou = await conferirAssinatura(uid).catch(async (e) => { await registrarErro("asaas: conferir assinatura", e); return false; });
    if (mudou) { admin = await readDocDe(ADMIN); eu = (admin.usuarios ?? []).find((u) => u.id === uid); }
  }
  // abriu o Pix que renova sozinho e ainda não consta pago: confere direto no Asaas (o aviso pode ter se perdido)
  if (eu && !eu.acesso?.assinatura && (admin.venda?.cobrancas ?? []).some((c) => c.uid === uid && c.pix && !c.pagoEm)) {
    const mudou = await conferirPixAberto(uid).catch(async (e) => { await registrarErro("asaas: conferir pix", e); return false; });
    if (mudou) { admin = await readDocDe(ADMIN); eu = (admin.usuarios ?? []).find((u) => u.id === uid); }
  }
  // quem foi criado à mão não paga por aqui
  if (!eu?.acesso || eu.acesso.status === "cortesia" || eu.acesso.status === "aguardando") redirect("/");
  const venda = vendaDe(admin);
  const hoje = todayISO();
  const liberado = situacao(eu, hoje) === "liberado";
  const voltou = (await searchParams).volta === "pago";
  const pagouAgora = eu.acesso.status === "ativa" && eu.acesso.pagoEm === hoje && liberado;
  const anual = precoAnualDe(venda);
  const desconto = descontoAnualDe(venda);
  const dias = diasRestantes(eu, hoje);
  // o Asaas avisou que o cartão não passou (ou é o último dia, e nada veio): aqui não pode dizer que está tudo certo
  const cartaoEmDia = liberado && !eu.acesso.assinatura?.recusou && dias !== -TOLERANCIA_DIAS;
  const abertoAte = liberado && eu.acesso.ate ? addDays(eu.acesso.ate, eu.acesso.status === "ativa" ? TOLERANCIA_DIAS : 0) : null;
  const nome = eu.nome.split(" ")[0];
  const novo = eu.acesso.status === "pagar";
  // o primeiro pagamento chegou: falta a conferência de quem cuida do app
  const conferindo = novo && Boolean(eu.acesso.pagou);
  const noPix = Boolean(eu.acesso.assinatura?.pix);
  // assina por Pix e a cobrança do mês está aberta (vencida ou vencendo em até 6 dias): mostra o link para pagar
  const fatura = noPix && !conferindo ? await faturaDoMes(uid) : null;
  // quem já assina continua no valor que assinou, mesmo se o preço para os novos mudar
  const mensalDele = venda.cobrancas?.find((c) => c.assinatura && c.assinatura === eu!.acesso?.assinatura?.id)?.valor ?? venda.preco;
  // quanto já voltou para a pessoa (o que ela confirmou no app), ao lado do preço; quem ainda não pagou não tem dados
  const voltouTotal = novo || voltou ? null : await getComputed().then(({ c, doc }) => voltouParaVoce(c, doc, hoje, mensalDele)).catch(() => null);
  const cartaoVoltou = voltouTotal && (
    <section className="s-voltou" aria-label="Quanto já voltou para você">
      <span>Já voltou para você</span>
      <strong className="s-num">{money(voltouTotal.total)}</strong>
      <ul>{voltouTotal.linhas.map((l) => <li key={l.rotulo}><span>{l.rotulo}</span><b className="s-num">{money(l.valor)}</b></li>)}</ul>
      <p>{fraseDasMensalidades(voltouTotal, mensalDele)} Só entra o que você confirmou no app.</p>
    </section>
  );
  return (
    <div className="site noite s-meio">
      <TelaEscura />
      <main className="s-cartao s-assinar">
        <Logo altura={28} />
        {conferindo ? (
          <>
            <h1>Pagamento recebido. Obrigado, {nome}!</h1>
            <p>Estamos conferindo e liberando o seu acesso, normalmente no mesmo dia. Avisamos você pelo WhatsApp assim que sair.</p>
            <EsperaLiberacao />
            <a href="/acesso" className="s-btn claro" style={{ marginTop: 24, width: "100%" }}>Já fui liberado? Atualizar</a>
          </>
        ) : voltou && pagouAgora ? (
          <>
            <h1>Pagamento recebido. Obrigado, {nome}!</h1>
            <p>Seu acesso está liberado até {eu.acesso.ate!.slice(8, 10)}/{eu.acesso.ate!.slice(5, 7)}/{eu.acesso.ate!.slice(0, 4)}.</p>
            <a href={eu.whatsapp ? "/" : "/bem-vindo"} className="s-btn cheio" style={{ marginTop: 24, width: "100%" }}>{eu.whatsapp ? "Abrir o app" : "Continuar"}</a>
          </>
        ) : voltou ? (
          <>
            <h1>Estamos conferindo o seu pagamento.</h1>
            <p>O Pix costuma confirmar em menos de um minuto. O cartão pode levar um pouco mais. {novo ? "Assim que cair, conferimos e liberamos o seu acesso." : "Assim que cair, seu acesso abre sozinho."}</p>
            <a href="/assinar?volta=pago" className="s-btn cheio" style={{ marginTop: 24, width: "100%" }}>Atualizar</a>
            <a href="/assinar" className="s-sair">Escolher de novo</a>
          </>
        ) : !venda.asaas?.chave ? (
          <>
            <h1>O pagamento pelo site ainda não abriu.</h1>
            <p>Fale com a gente pelo WhatsApp do Meu Banqueiro para continuar.</p>
            <a href="/acesso" className="s-btn claro" style={{ marginTop: 24, width: "100%" }}>Voltar</a>
          </>
        ) : noPix ? (
          <>
            <h1>{fatura ? `${nome}, o Pix deste mês está em aberto.` : `${nome}, seu plano renova por Pix.`}</h1>
            <p>{fatura ? "O Pix Automático não está ativo no seu banco, então o mês é pago por aqui. Ao pagar, você pode ativar o débito automático no app do banco e não precisar mais lembrar." : `Todo mês, R$\u00A0${precoTexto(mensalDele)} por Pix. Com o Pix Automático ativo no seu banco, você não precisa fazer nada.`}</p>
            {cartaoVoltou}
            {fatura && <a href={fatura} className="s-btn cheio" style={{ marginTop: 8, width: "100%" }}>Pagar o Pix deste mês</a>}
            <CancelarRenovacao />
          </>
        ) : eu.acesso.assinatura ? (
          <>
            <h1>{cartaoEmDia ? `${nome}, seu plano renova sozinho.` : eu.acesso.status === "ativa" || eu.acesso.assinatura.recusou ? `${nome}, a renovação não passou no cartão.` : `${nome}, sua renovação no cartão está ligada.`}</h1>
            <p>{cartaoEmDia ? `Todo mês, R$\u00A0${precoTexto(mensalDele)} no cartão que você cadastrou. Você não precisa fazer nada: o acesso segue aberto.` : abertoAte ? `Não conseguimos cobrar o seu plano no cartão. O seu acesso fica aberto ${abertoAte === hoje ? "só até hoje" : `até ${diaComAno(abertoAte, hoje)}`}. Confira o limite e a validade do cartão. Para pagar de outro jeito, cancele a renovação abaixo e escolha de novo.` : eu.acesso.status === "ativa" ? "Não conseguimos cobrar o seu plano no cartão. Para voltar com outro jeito de pagar, cancele a renovação abaixo e escolha de novo." : "Para escolher outro jeito de pagar, cancele a renovação abaixo e escolha de novo."}</p>
            {cartaoVoltou}
            <CancelarRenovacao />
          </>
        ) : (
          <>
            <h1>{novo ? `${nome}, escolha o seu plano.` : liberado ? `${nome}, escolha como continuar.` : `${nome}, escolha como voltar.`}</h1>
            <p>{liberado && dias != null && dias >= 0 ? `Seu acesso vai até ${diaComAno(eu.acesso.ate!, hoje)}. O que você pagar agora começa a contar depois disso.` : novo ? "Sua conta está criada. Depois do pagamento, conferimos e liberamos o seu acesso, normalmente no mesmo dia." : "Seus dados continuam guardados. É só escolher o plano."} Sem multa e sem fidelidade.</p>
            {cartaoVoltou}
            <Planos mensal={precoTexto(venda.preco)} anual={precoTexto(anual)} parcelaAnual={precoTexto(Math.floor((anual / 12) * 100) / 100)} desconto={desconto} novo={novo} sozinho={Boolean(venda.asaas.recorrente)} pix={Boolean(venda.asaas.pixAuto)} />
          </>
        )}
        <a href={liberado ? "/" : "/sair"} className="s-sair">{liberado ? "Agora não" : "Sair"}</a>
      </main>
    </div>
  );
}
