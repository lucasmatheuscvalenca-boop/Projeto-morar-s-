"use client";

// As boas-vindas em trilho: um passo por tela, na ordem certa. Primeiro o app na tela (sem ele, nenhum aviso chega no
// iPhone), depois os avisos e por último o WhatsApp. Todo passo tem "Fazer depois": nada trava. Quem põe o app na tela
// e abre pelo ícone volta para cá e continua do passo seguinte.
import { useEffect, useState } from "react";
import { naTelaAction, pularPassoAction, terminarBoasVindasAction } from "@/app/acesso-actions";
import { InstalarApp } from "@/components/InstalarApp";
import { usePush } from "@/components/PushManager";
import { ondeEstou, type Aparelho } from "@/lib/aparelho";
import type { LigacaoDoZap } from "@/lib/acesso";
import { TrocarNumero } from "./TrocarNumero";

const NOME_DO_APARELHO: Record<Aparelho, string> = { iphone: "do iPhone", ipad: "do iPad", android: "do celular", computador: "do celular" };

/** O que os avisos trazem, no passo de ligar: quem chega começa com 4 por dia, o primeiro na hora do resumo da manhã dela; os outros, o texto geral. */
export const oQueChega = (manha: string | null): string =>
  `${manha ? `São até 4 por dia, às ${manha}, 12h, 18h e\u00a022h: quanto dá para gastar, as contas que vencem e como fechou o\u00a0dia.` : "As contas que vencem e o resumo da semana chegam neste aparelho."} Nada\u00a0de\u00a0propaganda.`;

export function Trilho(p: { nome: string; gratis: string; inicio: number; naTela: boolean; ligado: boolean; zap: LigacaoDoZap | null; publicKey: string | null; qr: string | null; /** com os 4 avisos por dia (todo mundo que chega desde 26/12), a hora do primeiro ("8h"); null: outro modo, ou o resumo da manhã pausado */ manha: string | null }) {
  const push = usePush(p.publicKey);
  const [inicio, setInicio] = useState(Math.min(Math.max(p.inicio, 1), 4));
  const [standalone, setStandalone] = useState(false);
  const [instalou, setInstalou] = useState(false);
  const [aparelho, setAparelho] = useState<Aparelho | null>(null);
  const [indo, setIndo] = useState(false);

  useEffect(() => {
    const s = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setStandalone(s);
    setAparelho(ondeEstou(navigator.userAgent, navigator.maxTouchPoints).aparelho);
    if (s && !p.naTela) void naTelaAction().catch(() => undefined);
    const f = () => {
      setInstalou(true);
      void naTelaAction().catch(() => undefined);
    };
    window.addEventListener("appinstalled", f);
    return () => window.removeEventListener("appinstalled", f);
  }, [p.naTela]);

  // de volta do WhatsApp (o código foi mandado lá): confere de novo se ligou
  useEffect(() => {
    if (p.ligado) return;
    const f = () => {
      if (document.visibilityState === "visible" && sessionStorage.getItem("mb:foi-ao-zap") === "1") {
        sessionStorage.removeItem("mb:foi-ao-zap");
        window.location.reload();
      }
    };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [p.ligado]);

  const st = push.state;
  const telaFeita = p.naTela || standalone || instalou;
  const feito = [telaFeita, !p.publicKey || st === "ligado", p.ligado];
  // até saber dos avisos deste aparelho, não escolhe o passo (senão a tela pula de um para o outro)
  const sabendo = !aparelho || (Boolean(p.publicKey) && st === "carregando");
  const atual = sabendo ? 0 : ([1, 2, 3].find((n) => n >= inicio && !feito[n - 1]) ?? 4);

  async function depois(n: number) {
    setIndo(true);
    await pularPassoAction(n).catch(() => undefined);
    setInicio(n + 1);
    setIndo(false);
    window.scrollTo({ top: 0 });
  }
  async function abrirApp() {
    setIndo(true);
    await terminarBoasVindasAction().catch(() => undefined);
    // <a> comum: o app abre por inteiro, com o menu e a barra de baixo
    window.location.assign("/");
  }

  const barra = (n: number) => (
    <div className="tr-topo">
      <div className="tr-barra" aria-hidden="true">
        {[1, 2, 3].map((i) => <i key={i} className={i <= n ? "cheia" : ""} />)}
      </div>
      <span className="tr-conta">Passo {n} de 3</span>
    </div>
  );
  const pular = (n: number, rotulo = "Fazer depois") => (
    <button type="button" className="tr-pular" onClick={() => depois(n)} disabled={indo}>{rotulo}</button>
  );

  if (atual === 0) return <div className="tr-passo" aria-busy="true" style={{ minHeight: 320 }} />;

  if (atual === 1) {
    const ondeTitulo = NOME_DO_APARELHO[aparelho ?? "iphone"];
    const computador = aparelho === "computador";
    return (
      <section className="tr-passo" aria-label="Passo 1 de 3">
        {barra(1)}
        <h1>{inicio === 1 && p.inicio === 1 ? `${p.nome}, boas-vindas! ` : ""}Ponha o app na tela {ondeTitulo}</h1>
        <p className="tr-txt">{p.gratis}Assim ele abre com um toque, como um aplicativo, e os avisos das contas chegam.</p>
        {computador ? (
          <div className="tr-qr">
            {p.qr && <span className="tr-qr-img" dangerouslySetInnerHTML={{ __html: p.qr }} />}
            <p>Aponte a câmera do celular para este quadrado: o Meu Banqueiro abre lá, você entra com a sua senha e põe na{"\u00a0"}tela.</p>
          </div>
        ) : (
          <>
            <InstalarApp semTitulo />
            <p className="tr-nota">{instalou ? "Pronto! Agora abra pelo ícone do Meu Banqueiro." : "Depois, abra pelo ícone novo do Meu Banqueiro: você continua daqui."}</p>
          </>
        )}
        {pular(1)}
      </section>
    );
  }

  if (atual === 2) {
    return (
      <section className="tr-passo" aria-label="Passo 2 de 3">
        {barra(2)}
        <h1>{standalone ? "Pronto, está na tela. Agora os avisos" : "Ligue os avisos"}</h1>
        <p className="tr-txt">{oQueChega(p.manha)}</p>
        {st === "desligado" ? (
          <button type="button" className="s-btn cheio tr-acao" onClick={() => void push.ligar()} disabled={push.busy}>{push.busy ? "Ligando…" : "Ligar os avisos"}</button>
        ) : st === "instalar-ios" ? (
          <>
            <p className="tr-nota">No {aparelho === "ipad" ? "iPad" : "iPhone"}, os avisos só chegam com o app na tela.</p>
            <button type="button" className="s-btn claro tr-acao" onClick={() => setInicio(1)}>Ver como pôr na tela</button>
          </>
        ) : st === "negado" ? (
          <p className="tr-nota">Os avisos estão bloqueados nos ajustes do aparelho. Dá para liberar depois.</p>
        ) : (
          <p className="tr-nota">Este navegador não mostra avisos. Abra pelo app na tela para ligar.</p>
        )}
        {push.msg && <p className="tr-nota">{push.msg}</p>}
        {st === "desligado" || st === "instalar-ios" ? pular(2) : <button type="button" className="s-btn cheio tr-acao" onClick={() => depois(2)} disabled={indo}>Continuar</button>}
      </section>
    );
  }

  if (atual === 3) {
    return (
      <section className="tr-passo" aria-label="Passo 3 de 3">
        {barra(3)}
        <h1>Ligue o seu WhatsApp</h1>
        {p.zap ? (
          <>
            <p className="tr-txt">Toque no botão e envie a mensagem que já vem pronta, pelo número <b>{p.zap.numero ?? "do cadastro"}</b>. Ela leva este código:</p>
            <span className="s-codigo s-num tr-codigo" aria-label={`Seu código: ${p.zap.codigo}`}>{p.zap.codigo}</span>
            <a href={p.zap.link} className="s-btn cheio tr-acao" rel="noopener noreferrer" onClick={() => sessionStorage.setItem("mb:foi-ao-zap", "1")}>Abrir o WhatsApp</a>
            <p className="tr-nota">O código vale por 24 horas. <button type="button" className="tr-link" onClick={() => window.location.reload()}>Já mandei</button></p>
            <TrocarNumero />
          </>
        ) : (
          <p className="tr-txt">O WhatsApp do Meu Banqueiro ainda está sendo preparado. Enquanto isso, você já pode usar o app.</p>
        )}
        {pular(3)}
      </section>
    );
  }

  // o fim: o que ficou feito e o que ficou para depois
  const itens: [string, boolean][] = [["App na tela", telaFeita], ["Avisos", feito[1]], ["WhatsApp", p.ligado]];
  return (
    <section className="tr-passo" aria-label="Tudo pronto">
      <h1>{itens.every(([, ok]) => ok) ? `Tudo pronto, ${p.nome}!` : `Pronto para começar, ${p.nome}`}</h1>
      <ul className="tr-fim">
        {itens.map(([nome, ok]) => (
          <li key={nome} className={ok ? "tr-ok" : undefined}><i aria-hidden="true">{ok ? "✓" : ""}</i><b>{nome}</b><span>{ok ? "feito" : "fica na lista do Início"}</span></li>
        ))}
      </ul>
      <p className="tr-txt">Para começar, mande o extrato do banco dos 3 últimos meses, pelo WhatsApp ou pelo app. Se quiser, pode ser do ano inteiro. Se tiver as faturas do cartão, mande junto. Com eles o banqueiro acha sozinho o que entra e o que sai todo mês.</p>
      <button type="button" className="s-btn cheio tr-acao" onClick={abrirApp} disabled={indo}>{indo ? "Abrindo…" : "Abrir o app"}</button>
    </section>
  );
}
