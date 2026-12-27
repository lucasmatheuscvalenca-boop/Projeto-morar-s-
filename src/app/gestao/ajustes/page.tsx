// Gestão · preço, pagamento, cupons e convites. No mesmo jeito da Gestão: uma lista curta, e tocar num item abre
// o cartão dele numa folha (o link, os botões, quem entrou, apagar). A explicação fica dentro da folha, em uma frase.
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { apagarConviteAction, apagarCupomAction, criarConviteAction, cupomSemLimiteAction, pausarDaBioAction } from "@/app/acesso-actions";
import { AsaasForm, CupomForm, PixAutoForm, PresenteSemCustoForm, RenovacaoForm, VendaForm } from "@/app/ajustes/forms";
import { Copiar } from "@/components/Copiar";
import { Folha } from "@/components/Folha";
import { TopBar } from "@/components/TopBar";
import { BIO_POR_MES, CUPOM_DIAS, deQuemVeio, garantirLinksSemNome, limiteNormal, nomeDoPresente, precoAnualDe, presentesDoMes, usoDoCupom, vendaDe } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { ADMIN, readDocDe, usuarioAtual, type Cupom } from "@/lib/store";
import "../../quadros.css";

export const metadata = { title: "Preço e cupons · Meu Banqueiro" };
export const dynamic = "force-dynamic";

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: n % 1 ? 2 : 0 });
const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const inicial = (nome: string) => nome.trim().charAt(0).toUpperCase() || "·";
/** a última palavra não fica sozinha na linha */
const junta = (s: string) => s.replace(/ (\S+)$/, "\u00a0$1");

export default async function GestaoAjustes() {
  if ((await usuarioAtual()) !== ADMIN) redirect("/");
  // os links antigos levavam o nome de quem deu: troca antes de mostrar (uma vez só)
  const doc = await garantirLinksSemNome(await readDocDe(ADMIN));
  const h = await headers();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? h.get("x-forwarded-host") ?? h.get("host") ?? "meubanqueiro.com";
  const origem = `https://${host}`;
  const hojeISO = todayISO();
  const venda = vendaDe(doc);
  const pessoas = doc.usuarios ?? [];
  const cupons = venda.cupons ?? [];
  const todas = [{ id: "admin", nome: doc.apelido || "Eu" }, ...pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))];
  const semCupom = todas.filter((x) => !cupons.some((c) => c.de === x.id && !c.semCusto));
  // os do Instagram são muitos (um por pessoa): aqui aparece só quantos saíram no mês
  const doMes = cupons.filter((c) => !c.semCusto && !c.insta);
  const doInsta = presentesDoMes(cupons, hojeISO).length;
  const semCusto = cupons.filter((c) => c.semCusto);
  const nomeDe = (id: string) => pessoas.find((p) => p.id === id)?.nome;
  const convites = (venda.convites ?? []).filter((c) => !c.usadoPor && c.ate >= hojeISO);
  const entraram = pessoas.filter((u) => deQuemVeio(u, cupons)).length;
  const dias = Math.max(CUPOM_DIAS, venda.diasGratis);
  const asaas = venda.asaas;
  const aberto = venda.modo !== "fechado";
  const textoDoPresente = (codigo: string) => `Te dei 1 mês grátis do Meu Banqueiro, o app que eu uso para cuidar do dinheiro pelo WhatsApp. É só abrir: ${origem}/presente/${codigo}`;
  const textoSemCusto = (codigo: string) => `Te dei de presente o Meu Banqueiro, o app que eu uso para cuidar do dinheiro pelo WhatsApp. Você não paga nada. É só abrir e criar a sua conta: ${origem}/presente/${codigo}`;
  const zap = (texto: string) => `https://wa.me/?text=${encodeURIComponent(texto)}`;

  /** Quem entrou por um cupom, com a data. */
  const quemEntrou = (c: Cupom) =>
    c.usos.length > 0 && (
      <div className="qt-bloco">
        <b>Quem entrou</b>
        <ul className="qt-quem-entrou">
          {c.usos.map((u) => (
            <li key={u.id + u.em}>
              <span><b>{nomeDe(u.id) ?? "Conta apagada"}</b><small>entrou em {dia(u.em)}</small></span>
            </li>
          ))}
        </ul>
      </div>
    );

  /** Uma linha da lista que abre a folha: a letra de quem, o nome, a situação e a seta. */
  const linha = (chave: string, titulo: string, letra: string, nome: string, sub: string, conteudo: ReactNode, manter = false) => (
    <div key={chave} className="gs-pessoa">
      <Folha titulo={titulo} className="gs-quem" gatilho={<>
        <span className="qt-av" aria-hidden>{letra}</span>
        <span className="g-quem qt-meio"><b>{nome}</b>{sub && <small>{junta(sub)}</small>}</span>
        <i className="g-seta" aria-hidden>›</i>
      </>}>
        {/* os formulários que mostram "Pronto" deixam a folha aberta; apagar fecha */}
        <div className="cp-folha" data-manter={manter ? "" : undefined}>{conteudo}</div>
      </Folha>
    </div>
  );

  /** Uma linha de ajuste (preço, pagamento): o nome à esquerda e como está à direita. */
  const ajuste = (titulo: string, nome: string, sub: string, estado: ReactNode, conteudo: ReactNode) => (
    <Folha titulo={titulo} className="qd-linha" gatilho={<>
      <span className="qd-n"><b>{nome}</b>{sub && <small>{sub}</small>}</span>
      <span className="qd-d"><span>{estado}</span></span>
    </>}>
      <div className="cp-folha" data-manter="">{conteudo}</div>
    </Folha>
  );
  const chip = (ligado: boolean, sim = "ligado", nao = "desligado") => <span className={`chip ${ligado ? "good" : ""}`}>{ligado ? sim : nao}</span>;

  return (
    <main className="wrap qd-tela">
      <div className="faixa">
        <TopBar titulo="Preço e cupons" voltar="/gestao" />
        <section className="gs-nums qd-so-cel" aria-label="Os números do preço e dos cupons">
          <div><small>Mensal</small><b className="num">{reais(venda.preco)}</b></div>
          <div><small>Cupons</small><b>{doMes.length}</b></div>
          <div><small>Entraram</small><b>{entraram}</b></div>
          <div><small>Convites</small><b>{convites.length}</b></div>
        </section>
      </div>
      <div className="gs qd-enche">
        <div className="gs-col">
          <section className="qd-grupo" id="cupons">
            <h2 className="qd-tit">Cupons de presente · {doMes.length}</h2>
            <div className="qd-cartao gs-lista">
              {doMes.map((c) => {
                if (c.bio) return linha(c.codigo, "Link da bio do Instagram", "@", "Link da bio do Instagram", usoDoCupom(c), <>
                  <p className="cp-link">{host}/insta</p>
                  <div className="cp-botoes">
                    <Copiar texto={`${origem}/insta`} rotulo="Copiar o link" />
                    <a className="btn small" href={`/presente/${c.codigo}`} target="_blank" rel="noreferrer">Ver como fica</a>
                  </div>
                  <form action={pausarDaBioAction} className="cp-limite">
                    <input type="hidden" name="pausar" value={c.bio.pausado ? "" : "1"} />
                    <p className="cp-texto">{c.bio.pausado ? <><b>Em pausa.</b> Quem abrir não ganha o{"\u00a0"}mês.</> : <>Quem abrir ganha {dias} dias grátis. Vale para {BIO_POR_MES} pessoas por{"\u00a0"}mês.</>}</p>
                    <button className="btn small">{c.bio.pausado ? "Voltar a dar" : "Pausar o link"}</button>
                  </form>
                  {quemEntrou(c)}
                </>);
                const nome = nomeDoPresente(c, pessoas);
                return linha(c.codigo, `Cupom de ${nome}`, inicial(nome), nome, usoDoCupom(c), <>
                  <p className="cp-link">{host}/presente/{c.codigo}</p>
                  <div className="cp-botoes">
                    <Copiar texto={`${origem}/presente/${c.codigo}`} rotulo="Copiar o link" />
                    <a className="btn small" href={zap(textoDoPresente(c.codigo))} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
                    <a className="btn small" href={`/presente/${c.codigo}`} target="_blank" rel="noreferrer">Ver como fica</a>
                  </div>
                  <form action={cupomSemLimiteAction} className="cp-limite">
                    <input type="hidden" name="codigo" value={c.codigo} />
                    <input type="hidden" name="sem" value={c.semLimite ? "" : "1"} />
                    <p className="cp-texto">{c.semLimite ? <><b>Sem limite.</b> Todo mundo que abrir ganha {dias} dias{"\u00a0"}grátis.</> : <>Vale para {limiteNormal(c)}{"\u00a0"}pessoas.</>}</p>
                    <button className="btn small">{c.semLimite ? `Voltar para ${limiteNormal(c)} pessoas` : "Deixar sem limite"}</button>
                  </form>
                  {quemEntrou(c)}
                  <form action={apagarCupomAction} className="cp-apagar"><input type="hidden" name="codigo" value={c.codigo} /><button className="btn small danger">Apagar o cupom</button></form>
                </>);
              })}
              {semCupom.length > 0 && linha("criar-cupom", "Criar cupom de presente", "+", "Criar cupom para alguém", "", <>
                <p className="cp-texto">Quem abrir o link ganha {dias} dias grátis. O cupom vale para 3 presentes (o seu, para 30), ou sem limite se você quiser depois. O link não leva o nome de{"\u00a0"}ninguém.</p>
                <CupomForm pessoas={semCupom} />
              </>, true)}
              {doInsta > 0 && (
                <Link href="/gestao/instagram" className="gs-pessoa cp-ir">
                  <span className="qt-av" aria-hidden>@</span>
                  <span className="g-quem qt-meio"><b>Presentes do Instagram</b><small>{doInsta === 1 ? "1 dado neste mês" : `${doInsta} dados neste mês`}</small></span>
                  <i className="g-seta" aria-hidden>›</i>
                </Link>
              )}
              <Link href="/gestao/quem-trouxe" className="gs-pessoa cp-ir">
                <span className="qt-av" aria-hidden>↗</span>
                <span className="g-quem qt-meio"><b>Quem trouxe quem</b><small>{entraram === 0 ? "ninguém entrou por presente ainda" : entraram === 1 ? "1 pessoa entrou por presente" : `${entraram} pessoas entraram por\u00a0presente`}</small></span>
                <i className="g-seta" aria-hidden>›</i>
              </Link>
            </div>
          </section>

          <section className="qd-grupo" id="sem-custo">
            <h2 className="qd-tit">Presentes sem custo · {semCusto.length}</h2>
            <div className="qd-cartao gs-lista">
              {semCusto.map((c) => {
                const nome = nomeDoPresente(c, pessoas);
                const usado = c.usos[0];
                const quem = usado ? nomeDe(usado.id)?.split(" ")[0] : undefined;
                return linha(c.codigo, c.para ? `Presente para ${c.para}` : `Presente de ${nome}`, inicial(nome), c.para ? `${nome} para ${c.para}` : nome, usado ? `usado${quem ? ` por ${quem}` : ""} em ${dia(usado.em)}` : "ainda não usado", <>
                  {usado ? (
                    <p className="cp-texto">Já foi usado{quem ? ` por ${quem}` : ""} em {dia(usado.em)}. O link não abre para mais{"\u00a0"}ninguém.</p>
                  ) : (
                    <>
                      <p className="cp-link">{host}/presente/{c.codigo}</p>
                      <div className="cp-botoes">
                        <Copiar texto={textoSemCusto(c.codigo)} rotulo="Copiar a mensagem" />
                        <Copiar texto={`${origem}/presente/${c.codigo}`} rotulo="Copiar o link" />
                        <a className="btn small" href={zap(textoSemCusto(c.codigo))} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
                        <a className="btn small" href={`/presente/${c.codigo}`} target="_blank" rel="noreferrer">Ver como fica</a>
                      </div>
                    </>
                  )}
                  <form action={apagarCupomAction} className="cp-apagar"><input type="hidden" name="codigo" value={c.codigo} /><button className="btn small danger">{usado ? "Tirar da lista" : "Apagar o presente"}</button></form>
                </>);
              })}
              {linha("dar-sem-custo", "Dar um presente sem custo", "+", "Dar um presente sem custo", "", <>
                <p className="cp-texto">Vale para uma pessoa só, que nunca paga. Depois de usado, o link não abre para mais{"\u00a0"}ninguém.</p>
                <PresenteSemCustoForm pessoas={todas} />
              </>, true)}
            </div>
          </section>
        </div>

        <div className="gs-col">
          <section className="qd-grupo" id="entrada">
            <h2 className="qd-tit">Preço e pagamento</h2>
            <div className="qd-cartao">
              {ajuste("Preço e cadastro", "Preço", `anual ${reais(precoAnualDe(venda))}${aberto ? "" : " · cadastro fechado"}`, `${reais(venda.preco)} por mês`, <>
                <p className="cp-texto">Sem cupom, a pessoa paga pelo site para usar. Com cupom ou convite, entra na hora com os dias{"\u00a0"}grátis.</p>
                <VendaForm modo={venda.modo} preco={venda.preco} precoAnual={precoAnualDe(venda)} diasGratis={venda.diasGratis} contato={venda.contato ?? ""} />
              </>)}
              {ajuste("Pagamento pelo site", "Pagamento pelo site", "Asaas", chip(Boolean(asaas?.chave)), <>
                <p className="cp-texto">{asaas?.chave ? "A pessoa escolhe mensal ou anual e paga por Pix ou cartão. O primeiro acesso você confere e libera; as renovações abrem sozinhas." : "Com a chave do Asaas, a pessoa paga pelo site e o acesso abre sozinho."}</p>
                <AsaasForm ligado={Boolean(asaas?.chave)} />
                {asaas?.token && (
                  <div className="qt-bloco">
                    <b>Aviso do Asaas</b>
                    <p className="cp-texto">No Asaas, em Integrações → Webhooks, crie um aviso com o endereço e o token abaixo. Marque o checkout pago e, em Cobranças, estorno e{"\u00a0"}chargeback.</p>
                    <div className="cp-botoes">
                      <Copiar texto={`${origem}/api/asaas`} rotulo="Copiar o endereço" />
                      <Copiar texto={asaas.token} rotulo="Copiar o token" />
                    </div>
                  </div>
                )}
              </>)}
              {asaas?.chave && ajuste("Renova sozinho no cartão", "Renova sozinho no cartão", "mensal", chip(Boolean(asaas.recorrente)), <>
                <p className="cp-texto">{asaas.recorrente ? "Quem escolhe o mensal cadastra o cartão uma vez e o Asaas cobra todo mês. A pessoa cancela quando quiser, pelo app." : "Hoje o mensal é pago mês a mês. Ligado, quem escolhe o mensal cadastra o cartão uma vez e o Asaas cobra todo mês."}</p>
                <RenovacaoForm ligado={Boolean(asaas.recorrente)} />
              </>)}
              {asaas?.chave && ajuste("Pix que renova sozinho", "Pix que renova sozinho", "mensal", chip(Boolean(asaas.pixAuto)), <>
                <p className="cp-texto">{asaas.pixAuto ? "Quem escolhe o mensal paga por Pix e pode autorizar no banco o débito dos próximos meses." : "Ligado, quem escolhe o mensal paga o primeiro mês por Pix e o banco oferece o débito dos próximos. O Asaas precisa ter chave Pix e o Pix Automático liberado."}</p>
                <PixAutoForm ligado={Boolean(asaas.pixAuto)} />
              </>)}
            </div>
          </section>

          <section className="qd-grupo">
            <h2 className="qd-tit">Convites · {convites.length}</h2>
            <div className="qd-cartao gs-lista">
              {convites.map((c) =>
                linha(c.codigo, c.nota ? `Convite para ${c.nota}` : "Convite", c.nota ? inicial(c.nota) : "·", c.nota || "Convite", `vale até ${dia(c.ate)}`, <>
                  <p className="cp-link">{host}/comecar?convite={c.codigo}</p>
                  <div className="cp-botoes"><Copiar texto={`${origem}/comecar?convite=${c.codigo}`} rotulo="Copiar o link" /></div>
                  <form action={apagarConviteAction} className="cp-apagar"><input type="hidden" name="codigo" value={c.codigo} /><button className="btn small danger">Apagar o convite</button></form>
                </>),
              )}
              {linha("criar-convite", "Criar convite", "+", "Criar convite", "", <>
                <p className="cp-texto">Quem entra pelo convite começa na hora, com {venda.diasGratis} dias{"\u00a0"}grátis.</p>
                <form action={criarConviteAction} className="stack">
                  <label className="field"><span>Para quem é (só você vê)</span><input className="input" name="nota" maxLength={40} autoComplete="off" placeholder="ex.: Ana" /></label>
                  <button className="btn" style={{ justifySelf: "start" }}>Criar convite</button>
                </form>
              </>)}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
