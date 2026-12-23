// Gestão · Instagram: o atendimento automático dos comentários e do direct. Mostra o que espera o ok, como ele
// trabalha (desligado, teste, ensaio, sozinho), os presentes do mês e um lugar para experimentar sem mandar nada.
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Copiar } from "@/components/Copiar";
import { Folha } from "@/components/Folha";
import { TopBar } from "@/components/TopBar";
import { desconectarInstaAction } from "@/app/instagram-actions";
import { presentesDoMes, vendaDe } from "@/lib/acesso";
import { quando } from "@/lib/appGeral";
import { urlDoApp } from "@/lib/config";
import { formatDate, monthName, todayISO } from "@/lib/dates";
import { configDe, INSTA, estadoDe, tetoInsta } from "@/lib/instagram";
import { NOME_TIPO } from "@/lib/instaRegras";
import { ADMIN, readDocDe, usuarioAtual, type ItemInsta, type ModoInsta } from "@/lib/store";
import { ConectarForm, ModoForm, OlharAgora, ResponderForm, Simulador, TetoForm } from "./Forms";
import "../../quadros.css";
import "./instagram.css";

export const metadata = { title: "Instagram · Meu Banqueiro" };
export const dynamic = "force-dynamic";

const NOME_MODO: Record<ModoInsta, string> = { desligado: "Desligado", teste: "Teste", ensaio: "Ensaio", sozinho: "Sozinho" };
const SITUACAO: Record<ItemInsta["estado"], [string, string]> = { espera: ["Espera você", "warn"], mandando: ["Saindo", ""], respondido: ["Respondido", "good"], calado: ["Sem resposta", ""], ignorado: ["Sem resposta", ""], falhou: ["Não saiu", "warn"] };

export default async function InstagramPagina() {
  if ((await usuarioAtual()) !== ADMIN) redirect("/");
  const [doc, docInsta] = await Promise.all([readDocDe(ADMIN), readDocDe(INSTA)]);
  const hoje = todayISO();
  const cfg = configDe(doc);
  const e = estadoDe(docInsta);
  const conectado = Boolean(doc.secrets.igToken && cfg.contaId);
  const teto = tetoInsta(cfg);
  const dados = presentesDoMes(vendaDe(doc).cupons, hoje);
  const abriram = dados.filter((c) => (c.abertos?.n ?? 0) > 0 || c.usos.length > 0).length;
  const entraram = dados.filter((c) => c.usos.length > 0).length;
  // um "saindo" de mais de dois minutos não voltou: quem cuida do app confere
  const preso = (i: ItemInsta) => i.estado === "mandando" && Date.now() - Date.parse(i.feitoEm ?? i.em) > 120_000;
  const fila = e.itens.filter((i) => i.estado === "espera" || i.estado === "falhou").sort((a, b) => (a.em < b.em ? -1 : 1));
  const resto = e.itens.filter((i) => !fila.includes(i)).slice(-40).reverse();
  const respondidasHoje = e.itens.filter((i) => i.estado === "respondido" && i.feitoEm && todayISO(new Date(i.feitoEm)) === hoje).length;
  const nome = (i: ItemInsta) => (i.arroba ? `@${i.arroba.replace(/([._])/g, "$1\u200b")}` : i.onde === "direct" ? "Mensagem no direct" : "Comentário");
  const sub = (i: ItemInsta) => `${i.onde === "direct" ? "no direct" : "comentou"} · ${quando(i.em).replace(" ", "\u00a0")}`;
  const base = urlDoApp();

  const linha = (i: ItemInsta, conteudo: ReactNode) => {
    const [rot, tom] = preso(i) ? ["Confira", "warn"] : SITUACAO[i.estado];
    return (
      <div key={i.id} className="gs-pessoa">
        <Folha titulo={nome(i)} className="gs-quem ig-quem" gatilho={<>
          <span className="g-quem qt-meio"><b>{nome(i)}</b><small className="ig-texto">{i.texto || "Foto ou áudio"}</small></span>
          <span className={`chip ${tom}`}>{rot}</span>
        </>}>
          <div className="cp-folha" data-manter="">
            <div className="ig-fala">
              <p className="ig-disse">{i.texto || "Foto ou áudio"}</p>
              {i.estado !== "espera" && i.estado !== "falhou" && i.publico && <p className="ig-resp"><small>No comentário</small>{i.publico}</p>}
              {i.estado !== "espera" && i.estado !== "falhou" && i.privado && <p className="ig-resp"><small>No direct</small>{i.privado}</p>}
              <p className="qd-nota">{NOME_TIPO[i.tipo]} · {sub(i)}{i.ok ? " · com o seu ok" : ""}</p>
              {preso(i) && <p className="qd-nota">A Meta não confirmou se saiu. Confira no{"\u00a0"}Instagram.</p>}
              {i.porque && <p className="qd-nota">{i.porque.charAt(0).toUpperCase()}{i.porque.slice(1)}.</p>}
            </div>
            {conteudo}
          </div>
        </Folha>
      </div>
    );
  };

  return (
    <main className="wrap qd-tela">
      <div className="faixa">
        <TopBar titulo="Instagram" voltar="/gestao" />
        <section className="gs-nums qd-so-cel" aria-label="Os números do atendimento">
          <div><small>Modo</small><b>{NOME_MODO[cfg.modo]}</b></div>
          <div><small>Hoje</small><b>{respondidasHoje}</b></div>
          <div><small>Esperam</small><b>{fila.length}</b></div>
          <div><small>Presentes</small><b>{dados.length}</b></div>
        </section>
      </div>
      <div className="gs qd-enche">
        <div className="gs-col">
          {cfg.problema && <div className="notice">{cfg.problema.charAt(0).toUpperCase()}{cfg.problema.slice(1)}.</div>}
          <section className="qd-grupo">
            <h2 className="qd-tit">{fila.length ? `Esperam o seu ok · ${fila.length}` : "Esperam o seu ok"}</h2>
            <div className="qd-cartao gs-lista">
              {fila.length === 0 && <div className="qt-vazio"><b>Nada esperando</b><span>{cfg.modo === "desligado" ? "Com o atendimento ligado, o que pedir o seu olhar aparece\u00a0aqui." : "Quando uma resposta precisar de você, ela aparece\u00a0aqui."}</span></div>}
              {fila.map((i) => linha(i, <ResponderForm id={i.id} onde={i.onde} publico={i.publico ?? ""} privado={i.privado ?? ""} presente={Boolean(i.presente)} podeDirect={!e.pessoas[i.quem]?.parou} />))}
            </div>
          </section>
          <section className="qd-grupo gs-estica">
            <h2 className="qd-tit">Últimas conversas</h2>
            <div className="qd-cartao gs-lista">
              {resto.length === 0 && <div className="qt-vazio"><b>Nenhuma ainda</b><span>Comentários e mensagens ficam aqui por 30{"\u00a0"}dias.</span></div>}
              {resto.map((i) => linha(i, null))}
            </div>
          </section>
        </div>

        <div className="gs-col">
          <section className="qd-grupo">
            <h2 className="qd-tit">Como ele trabalha</h2>
            <div className="qd-cartao solto">
              <ModoForm key={cfg.modo + (cfg.soEste ?? "")} modo={cfg.modo} soEste={cfg.soEste ?? ""} conectado={conectado} />
              {conectado && cfg.modo !== "desligado" && <OlharAgora />}
            </div>
          </section>
          <section className="qd-grupo">
            <h2 className="qd-tit">Experimente</h2>
            <div className="qd-cartao solto">
              <p className="qd-nota">Escreva como se fosse alguém. Nada é{"\u00a0"}mandado.</p>
              <Simulador />
            </div>
          </section>
          <section className="qd-grupo gs-estica">
            <h2 className="qd-tit">Presentes e conexão</h2>
            <div className="qd-cartao">
              <Folha titulo="Presentes do Instagram" className="qd-linha" gatilho={<><span className="qd-n"><b>Presentes de {monthName(hoje.slice(0, 7)).toLowerCase()}</b><small>{dados.length === 0 ? "30 dias grátis, um por perfil" : `${abriram} abriram · ${entraram} entraram`}</small></span><span className="qd-d"><span>{dados.length} de {teto}</span></span></>}>
                <div className="cp-folha" data-manter="">
                  <p className="cp-texto">Cada pessoa ganha um link só dela, com 7 dias para abrir. Chegou no limite, ele avisa que no mês que vem tem{"\u00a0"}mais.</p>
                  <TetoForm teto={teto} />
                </div>
              </Folha>
              <Folha titulo="Conectar o Instagram" className="qd-linha" gatilho={<><span className="qd-n"><b>Conexão</b><small>{conectado ? `@${cfg.usuario}` : "falta ligar na Meta"}</small></span><span className="qd-d"><span className={`chip ${conectado && !cfg.problema ? "good" : ""}`}>{conectado ? (cfg.problema ? "olhar" : "ligada") : "desligada"}</span></span></>}>
                <div className="cp-folha" data-manter="">
                  <ol className="passos-atalho">
                    <li>No Instagram, deixe o perfil como <b>Profissional</b>.</li>
                    <li>Em <b>developers.facebook.com</b>, abra o aplicativo que já usa no WhatsApp e adicione o caso de uso <b>Gerenciar mensagens e conteúdo no{"\u00a0"}Instagram</b>.</li>
                    <li>Em <b>Configuração da API com login do Instagram</b>, copie a <b>chave secreta do aplicativo do{"\u00a0"}Instagram</b>.</li>
                    <li>Em <b>Gerar tokens de acesso</b>, adicione o perfil, entre com ele e copie a chave de{"\u00a0"}acesso.</li>
                    <li>Cole as duas{"\u00a0"}aqui:</li>
                  </ol>
                  <ConectarForm conectado={conectado} />
                  {conectado && cfg.tokenAte && <p className="qd-nota">A chave vale até {formatDate(cfg.tokenAte).slice(0, 5)} e se renova{"\u00a0"}sozinha.</p>}
                  {conectado && (
                    <>
                      <div className="qt-bloco">
                        <b>Último passo na Meta</b>
                        <p className="cp-texto">Em <b>Configurar webhooks</b>, cole o endereço e o código abaixo e marque <b>comments</b> e{"\u00a0"}<b>messages</b>.</p>
                        <div className="cp-botoes">
                          <Copiar texto={`${base}/api/instagram`} rotulo="Copiar o endereço" />
                          {cfg.verifyToken && <Copiar texto={cfg.verifyToken} rotulo="Copiar o código" />}
                        </div>
                      </div>
                      <form action={desconectarInstaAction} className="cp-apagar"><button className="btn small danger">Desconectar</button></form>
                    </>
                  )}
                </div>
              </Folha>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
