"use client";

// "Ligar tudo" num toque: os avisos no celular e, no iPhone, o atalho de mandar comprovante pelo Compartilhar.
// A Apple pede duas confirmações que nenhum app pode pular: o "Permitir" dos avisos e o "Adicionar atalho".
// O resto é feito aqui: o código pessoal vai copiado e o atalho o guarda sozinho na primeira vez que é usado.
// No Android, com o app instalado, o Meu Banqueiro já aparece no Compartilhar (não precisa de atalho).
import { useEffect, useState } from "react";
import { prepararAtalhoAction } from "@/app/actions";
import { IconSino } from "./icons";
import { GUARDA_INSTALAR } from "./InstalarApp";
import { usePush } from "./PushManager";

const FEITO = "mb:atalho-comprovante";

function useLigarTudo(publicKey: string | null, linkAtalho: string | null) {
  const push = usePush(publicKey);
  const [ios, setIos] = useState(false);
  const [atalho, setAtalho] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    try {
      setAtalho(localStorage.getItem(FEITO) === "1");
    } catch {}
  }, []);
  const precisaAtalho = ios && Boolean(linkAtalho) && !atalho;
  const precisaAvisos = push.state === "desligado";

  function ligarTudo() {
    setAviso(null);
    // os dois pedidos saem no mesmo toque (o iPhone só aceita pedir permissão e copiar logo depois do toque)
    const permissao = precisaAvisos && "Notification" in window ? Notification.requestPermission() : null;
    const copiou =
      precisaAtalho && typeof ClipboardItem !== "undefined"
        ? navigator.clipboard
            .write([new ClipboardItem({ "text/plain": prepararAtalhoAction().then((t) => new Blob([t ?? ""], { type: "text/plain" })) })])
            .then(() => true)
            .catch(() => false)
        : null;
    setOcupado(true);
    (async () => {
      if (permissao) await push.ligar(permissao);
      if (copiou) {
        let ok = await copiou;
        if (!ok) {
          // sem o ClipboardItem: tenta do jeito simples
          const t = await prepararAtalhoAction();
          ok = await navigator.clipboard.writeText(t ?? "").then(() => true).catch(() => false);
        }
        try {
          localStorage.setItem(FEITO, "1");
        } catch {}
        setAtalho(true);
        if (!ok) setAviso("Não consegui copiar o seu código. Abra Ajustes → Mandar comprovante e toque em Copiar o código.");
        // abre o atalho: falta só o "Adicionar atalho" da Apple
        window.location.href = linkAtalho!;
      }
      setOcupado(false);
    })().catch(() => setOcupado(false));
  }
  return { push, ios, atalho, precisaAtalho, precisaAvisos, ligarTudo, ocupado, aviso };
}

/** No Mês, primeira linha do "Pede atenção" (depois das contas, para quem ainda tem o "Seu começo"), enquanto falta ligar alguma coisa neste aparelho. */
export function LigarTudoLinha({ publicKey, linkAtalho }: { publicKey: string | null; linkAtalho: string | null }) {
  const t = useLigarTudo(publicKey, linkAtalho);
  const [escondido, setEscondido] = useState(false);
  // o cartão "Coloque o Meu Banqueiro na tela" ainda aparece no Mês (a pessoa não tocou em "Agora não")
  const [cartaoInstalar, setCartaoInstalar] = useState(true);
  useEffect(() => {
    try {
      if (Number(localStorage.getItem("mb:avisos-depois") ?? 0) > Date.now()) setEscondido(true);
      setCartaoInstalar(localStorage.getItem(GUARDA_INSTALAR) !== "1");
    } catch {
      setCartaoInstalar(false);
    }
  }, []);
  const st = t.push.state;
  if (!publicKey || escondido || st === "carregando") return null;
  // no iPhone fora da tela de início, o cartão de cima já pede isso: a linha só volta se a pessoa fechar o cartão
  if (st === "instalar-ios" && cartaoInstalar) return null;
  const faltaAvisos = st === "desligado" || st === "instalar-ios" || st === "negado";
  if (!faltaAvisos && !t.precisaAtalho) return null;
  const depois = () => {
    try {
      localStorage.setItem("mb:avisos-depois", String(Date.now() + 24 * 3600_000));
    } catch {}
    setEscondido(true);
  };
  // dentro do "Pede atenção", como primeira linha: título, o porquê e um botão cheio (é de configurar, não de pagar)
  const [titulo, porque] =
    st === "instalar-ios" ? ["Ligue os avisos", "abra o app pela Tela de\u00a0Início"]
      : t.precisaAtalho && t.precisaAvisos ? ["Ligue os avisos e o comprovante", "um toque deixa os dois\u00a0prontos"]
      : t.precisaAtalho ? ["Comprovante pelo Compartilhar", "um toque deixa pronto neste\u00a0iPhone"]
      : st === "negado" ? ["Libere os avisos", "estão bloqueados neste\u00a0aparelho"]
      : ["Ligue os avisos", "para lembrar das contas e de\u00a0anotar"];
  const pode = st === "desligado" || (t.precisaAtalho && st !== "instalar-ios");
  return (
    <div className="at-l at-cfg" role="region" aria-label="Ligar os avisos">
      <span className="at-ic at-ic-cfg" aria-hidden="true"><IconSino /></span>
      <span className="at-t"><b>{titulo}</b><small>{t.aviso ?? t.push.msg ?? porque}</small></span>
      <span className="at-cfg-dir">
        {pode ? (
          <button type="button" className="at-cfg-btn" onClick={t.ligarTudo} disabled={t.ocupado || t.push.busy}>{t.ocupado ? "Ligando…" : "Ligar"}</button>
        ) : (
          <a className="at-cfg-btn" href="/ajustes#avisos">Como?</a>
        )}
        <button type="button" className="at-x" onClick={depois} aria-label="Agora não">×</button>
      </span>
    </div>
  );
}

/** Em Ajustes: o que está ligado neste aparelho e o botão de ligar tudo. */
export function LigarTudoCartao({ publicKey, linkAtalho, codigo }: { publicKey: string | null; linkAtalho: string | null; codigo: string | null }) {
  const t = useLigarTudo(publicKey, linkAtalho);
  const st = t.push.state;
  const avisosOk = st === "ligado";
  return (
    <div className="card stack small ligar-tudo">
      <ul className="lt-lista">
        <li className={avisosOk ? "feito" : ""}><span aria-hidden="true">{avisosOk ? "✓" : "1"}</span>Avisos das contas no celular{st === "instalar-ios" ? " (abra o app pela Tela de Início)" : st === "negado" ? " (bloqueados nos ajustes do aparelho)" : ""}</li>
        {t.ios ? (
          <li className={t.atalho ? "feito" : ""}><span aria-hidden="true">{t.atalho ? "✓" : "2"}</span>{linkAtalho ? "Mandar comprovante pelo Compartilhar (foto ou PDF)" : "Mandar comprovante pelo Compartilhar: em breve no iPhone. Por enquanto, encaminhe para o WhatsApp do banqueiro."}</li>
        ) : (
          <li className="feito"><span aria-hidden="true">✓</span>No Android, com o app na tela de início, o Meu Banqueiro já aparece quando você toca em Compartilhar num comprovante.</li>
        )}
      </ul>
      {(t.precisaAvisos || t.precisaAtalho) && st !== "instalar-ios" ? (
        <button type="button" className="btn primary" onClick={t.ligarTudo} disabled={t.ocupado || t.push.busy}>{t.ocupado ? "Ligando…" : "Ligar tudo com um toque"}</button>
      ) : null}
      {t.precisaAtalho && <p className="muted">O iPhone vai pedir duas confirmações dele: <b>Permitir</b> os avisos e <b>Adicionar atalho</b>. O seu código pessoal já vai copiado e o atalho guarda sozinho.</p>}
      {t.aviso && <p className="notice">{t.aviso}</p>}
      {t.push.msg && <p className="muted">{t.push.msg}</p>}
      {t.ios && linkAtalho && t.atalho && codigo && (
        <details>
          <summary className="linkbtn">O atalho pediu o código?</summary>
          <p className="muted">Copie e cole no atalho. Ele vale só para você; se trocar o código em Pagamento por aproximação, cole o novo.</p>
          <button type="button" className="btn small" onClick={() => navigator.clipboard.writeText(codigo).catch(() => {})}>Copiar o código</button>
        </details>
      )}
    </div>
  );
}

/** No cadastro (bem-vindo): com o app já na tela de início, um toque liga os avisos e o atalho do comprovante. */
export function LigarTudoPasso({ publicKey, linkAtalho }: { publicKey: string | null; linkAtalho: string | null }) {
  const t = useLigarTudo(publicKey, linkAtalho);
  const st = t.push.state;
  if (!publicKey || st === "carregando") return null;
  if (st === "ligado" && !t.precisaAtalho) return <p className="lt-pronto">✓ Avisos ligados neste aparelho{t.atalho ? " e comprovante pelo Compartilhar" : ""}.</p>;
  if (st === "instalar-ios" || st === "sem-suporte") return <p>Depois, abra o app pela tela de início e toque em <b>Ligar</b>: os avisos e o Compartilhar ficam prontos de uma vez.</p>;
  if (st === "negado" && !t.precisaAtalho) return <p>Os avisos estão bloqueados nos ajustes do aparelho. Dá para liberar depois.</p>;
  return (
    <>
      <button type="button" className="s-btn cheio" onClick={t.ligarTudo} disabled={t.ocupado || t.push.busy}>{t.ocupado ? "Ligando…" : "Ligar tudo com um toque"}</button>
      <p style={{ fontSize: 14 }}>{t.precisaAtalho ? "Liga os avisos das contas e o envio de comprovante pelo Compartilhar. O iPhone pede só Permitir e Adicionar atalho." : "Liga os avisos das contas e dos lembretes neste aparelho."}</p>
      {(t.aviso || t.push.msg) && <p style={{ fontSize: 14 }}>{t.aviso ?? t.push.msg}</p>}
    </>
  );
}
