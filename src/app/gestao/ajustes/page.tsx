// Gestão · preço, pagamento, cupons e convites (o que antes ficava dentro dos Ajustes).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { apagarConviteAction, apagarCupomAction, criarConviteAction } from "@/app/acesso-actions";
import { AsaasForm, CupomForm, PixAutoForm, RenovacaoForm, VendaForm } from "@/app/ajustes/forms";
import { Copiar } from "@/components/Copiar";
import { TopBar } from "@/components/TopBar";
import { CUPOM_DIAS, limiteDoCupom, nomeDoPresente, precoAnualDe, vendaDe } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { ADMIN, readDocDe, usuarioAtual } from "@/lib/store";

export const metadata = { title: "Preço e cupons · Meu Banqueiro" };
export const dynamic = "force-dynamic";

export default async function GestaoAjustes() {
  if ((await usuarioAtual()) !== ADMIN) redirect("/");
  const doc = await readDocDe(ADMIN);
  const h = await headers();
  const origem = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? h.get("x-forwarded-host") ?? h.get("host") ?? "meubanqueiro.com"}`;
  const hojeISO = todayISO();
  const venda = vendaDe(doc);
  const pessoas = doc.usuarios ?? [];
  const cupons = venda.cupons ?? [];
  const semCupom = [{ id: "admin", nome: doc.apelido || "Eu" }, ...pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))].filter((x) => !cupons.some((c) => c.de === x.id));
  const convites = (venda.convites ?? []).filter((c) => !c.usadoPor && c.ate >= hojeISO);
  const textoDoPresente = (codigo: string) => `Te dei 1 mês grátis do Meu Banqueiro, o app que eu uso para cuidar do dinheiro pelo WhatsApp. É só abrir: ${origem}/presente/${codigo}`;
  return (
    <main className="wrap g-tela">
      <TopBar titulo="Preço e cupons" voltar="/gestao" />
      <div className="g-acoes g-cfg" id="entrada">
            <b>Quem chega pelo site</b>
            <div className="muted">Quem ainda não tem conta vê o site do Meu Banqueiro e cria a conta com o próprio WhatsApp. Sem cupom, ela paga pelo site e você confere e libera na Gestão. Com cupom, ela espera você liberar e ganha o mês grátis. Com um convite seu, entra na hora com os dias grátis.</div>
            <VendaForm modo={venda.modo} preco={venda.preco} precoAnual={precoAnualDe(venda)} diasGratis={venda.diasGratis} contato={venda.contato ?? ""} />
            <b>Pagamento pelo site (Asaas)</b>
            <div className="muted">{venda.asaas?.chave ? "Ligado: a pessoa escolhe mensal ou anual e paga por Pix ou cartão. Você recebe um aviso, confere se caiu e libera o primeiro acesso. As renovações abrem sozinhas." : "Desligado. Com a chave do Asaas, a pessoa paga pelo site e o acesso abre sozinho."}</div>
            {venda.asaas?.chave ? (
              <details className="g-avancado">
                <summary>Avançado: trocar a chave, aviso do Asaas, desligar</summary>
                <div className="stack" style={{ gap: 12, marginTop: 10 }}>
            <AsaasForm ligado={Boolean(venda.asaas?.chave)} />
            {venda.asaas?.token && (
              <div className="stack" style={{ gap: 6 }}>
                <div className="muted">No Asaas, em Integrações → Webhooks, crie um aviso com o endereço e o token abaixo. Marque o evento de checkout pago e, em Cobranças, os de estorno e de chargeback (para devolução e contestação aparecerem aqui).</div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <Copiar texto={`${origem}/api/asaas`} rotulo="Copiar o endereço" />
                  <Copiar texto={venda.asaas.token} rotulo="Copiar o token" />
                </div>
              </div>
            )}
                </div>
              </details>
            ) : (
              <>
            <AsaasForm ligado={Boolean(venda.asaas?.chave)} />
            {venda.asaas?.token && (
              <div className="stack" style={{ gap: 6 }}>
                <div className="muted">No Asaas, em Integrações → Webhooks, crie um aviso com o endereço e o token abaixo. Marque o evento de checkout pago e, em Cobranças, os de estorno e de chargeback (para devolução e contestação aparecerem aqui).</div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <Copiar texto={`${origem}/api/asaas`} rotulo="Copiar o endereço" />
                  <Copiar texto={venda.asaas.token} rotulo="Copiar o token" />
                </div>
              </div>
            )}
              </>
            )}
            {venda.asaas?.chave && (
              <>
                <b>Mensal que renova sozinho (cartão)</b>
                <div className="muted">{venda.asaas.recorrente ? "Ligado: quem escolhe o mensal pode pagar no cartão com renovação automática (ou por Pix, mês a mês). Cada renovação abre o acesso sozinha e você recebe um aviso. A pessoa cancela quando quiser, pelo app." : "Desligado: o mensal é pago mês a mês. Ao ligar, quem escolher o mensal pode cadastrar o cartão uma vez e o Asaas cobra todo mês sozinho. O app marca no Asaas os avisos que faltam; você não precisa mexer lá."}</div>
                <RenovacaoForm ligado={Boolean(venda.asaas.recorrente)} />
                <b>Mensal que renova sozinho (Pix Automático)</b>
                <div className="muted">{venda.asaas.pixAuto ? "Ligado: quem escolhe o mensal pode pagar por Pix e autorizar, no app do banco, o débito automático dos próximos meses. Quem não autorizar recebe o Pix de cada mês para pagar pelo app." : "Desligado. Ao ligar, quem escolher o mensal informa o CPF (vai só para o Asaas, o app não guarda), paga o primeiro mês por Pix e o banco oferece o débito automático dos próximos. Sua conta no Asaas precisa ter chave Pix cadastrada e o Pix Automático liberado; sem isso, a pessoa paga o Pix mês a mês."}</div>
                <PixAutoForm ligado={Boolean(venda.asaas.pixAuto)} />
              </>
            )}
            <b id="cupons">Cupons de presente</b>
            <div className="muted">Cada cupom leva o nome de quem dá. Quem abre o link vê um cartão-presente, cria a conta e, quando você libera, ganha {Math.max(CUPOM_DIAS, venda.diasGratis)} dias grátis. Só existe cupom de quem você escolher aqui. O de cada pessoa vale para 3 presentes (o seu, para 30), e ela acha o dela em Ajustes → Meu cupom de presente.</div>
            {cupons.map((c) => (
              <div key={c.codigo} className="stack" style={{ gap: 6 }}>
                <div><b>{nomeDoPresente(c, pessoas)}</b> <span className="muted">· {c.usos.length} de {limiteDoCupom(c)} usados</span></div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <Copiar texto={`${origem}/presente/${c.codigo}`} rotulo="Copiar o link" />
                  <a className="btn small" href={`https://wa.me/?text=${encodeURIComponent(textoDoPresente(c.codigo))}`} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
                  <a className="btn small" href={`/presente/${c.codigo}`} target="_blank" rel="noreferrer">Ver como fica</a>
                  <form action={apagarCupomAction}><input type="hidden" name="codigo" value={c.codigo} /><button className="btn small">Apagar</button></form>
                </div>
              </div>
            ))}
            {semCupom.length > 0 && <CupomForm pessoas={semCupom} />}
            <b>Convites</b>
            {convites.length === 0 && <div className="muted">Nenhum convite aberto.</div>}
            {convites.map((c) => (
              <div key={c.codigo} className="stack" style={{ gap: 6 }}>
                <div>{c.nota ? <b>{c.nota}</b> : "Convite"} <span className="muted">· vale até {c.ate.slice(8, 10)}/{c.ate.slice(5, 7)}</span></div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <Copiar texto={`${origem}/comecar?convite=${c.codigo}`} rotulo="Copiar o link" />
                  <form action={apagarConviteAction}><input type="hidden" name="codigo" value={c.codigo} /><button className="btn small">Apagar</button></form>
                </div>
              </div>
            ))}
            <form action={criarConviteAction} className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "end" }}>
              <label className="field" style={{ flex: "1 1 160px" }}><span>Para quem é (só para você lembrar)</span><input className="input" name="nota" maxLength={40} autoComplete="off" placeholder="ex.: Ana" /></label>
              <button className="btn">Criar convite</button>
            </form>
          </div>
    </main>
  );
}
