"use client";

// "Seu começo" numa linha só (opção 2, escolhida pelo Lucas em 26/12): o anel com o ícone do passo de agora, quanto já foi
// feito, o nome do passo e o botão que leva direto a ele. Assim a primeira conta do "Pede atenção" aparece já na primeira
// tela. Tocou no texto, abre ali mesmo: os passos todos, a explicação e o "Fazer depois". Some quando tudo fica feito.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { pularComecoAction } from "@/app/actions";
import { naTelaAction } from "@/app/acesso-actions";
import type { LigacaoDoZap } from "@/lib/acesso";
import { ondeEstou } from "@/lib/aparelho";
import { AbrirConversa } from "./Gestos";
import { BotaoInstalar, InstalarApp } from "./InstalarApp";

export type ChaveDaChegada = "tela" | "whatsapp" | "extratos" | "repetidos" | "cartao" | "saldo" | "guardar";
export interface BolinhaDoComeco {
  chave: ChaveDaChegada;
  ok: boolean;
  modelo: string;
}

const NOME: Record<ChaveDaChegada, string> = { tela: "Na tela", whatsapp: "WhatsApp", extratos: "Extratos", repetidos: "O que se repete", cartao: "Cartão", saldo: "Bancos", guardar: "Guardar" };
const AGORA: Record<ChaveDaChegada, string> = {
  tela: "pôr o app na tela",
  whatsapp: "ligar o WhatsApp",
  extratos: "mandar os extratos",
  repetidos: "conferir o que se repete",
  cartao: "contar do cartão",
  saldo: "quanto tem em cada banco",
  guardar: "guardar todo mês, ou não",
};
const NOTA: Record<ChaveDaChegada, string> = {
  tela: "30 segundos. Abre com um toque e os avisos chegam.",
  whatsapp: "1 minuto: é só mandar o código que aparece.",
  extratos: "Os 3 últimos meses, ou o ano\u00a0inteiro.",
  repetidos: "Responda à pergunta na conversa.",
  cartao: "As datas da fatura, iguais às do app do banco.",
  saldo: "Eu confiro se fecha com o que anotei.",
  guardar: "Você escolhe: 30%, outro valor ou nada.",
};
/** O botão da linha: uma palavra na tela e o nome inteiro para o leitor de tela (o de pôr na tela muda com o aparelho). */
const BOTAO: Record<Exclude<ChaveDaChegada, "tela">, [curto: string, inteiro: string]> = {
  whatsapp: ["Ligar", "Ligar o WhatsApp"],
  extratos: ["Mandar", "Mandar os extratos"],
  repetidos: ["Conferir", "Conferir o que se repete"],
  cartao: ["Contar", "Contar do cartão"],
  saldo: ["Mandar", "Mandar quanto tem em cada banco"],
  guardar: ["Escolher", "Escolher se quer guardar todo mês"],
};

const s = { viewBox: "0 0 24 24", "aria-hidden": true as const };
const ICONE: Record<ChaveDaChegada | "ok", ReactNode> = {
  ok: <svg {...s}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  tela: <svg {...s}><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>,
  whatsapp: <svg {...s}><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" /></svg>,
  extratos: <svg {...s}><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h5" /></svg>,
  repetidos: <svg {...s}><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" /></svg>,
  cartao: <svg {...s}><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M3 10.5h18M7 15h4" /></svg>,
  saldo: <svg {...s}><path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18" /></svg>,
  guardar: <svg {...s}><path d="M4 9h16v11H4z" /><path d="M4 9l2-4h12l2 4M10 13h4" /></svg>,
};

/** Quanto já foi feito, num anel em volta do ícone do passo de agora. */
function Anel({ feitos, total, children }: { feitos: number; total: number; children: ReactNode }) {
  return (
    <span className="chg-anel" aria-hidden="true">
      <svg className="chg-arco" viewBox="0 0 36 36">
        <circle cx="18" cy="18" r="16" />
        {/* sem nada feito, a ponta redonda deixaria um pingo */}
        {feitos > 0 && <circle className="f" cx="18" cy="18" r="16" pathLength={total} strokeDasharray={`${feitos} ${total}`} transform="rotate(-90 18 18)" />}
      </svg>
      {children}
    </span>
  );
}

/** Os passos do aparelho deixados para depois neste aparelho (o resto do cartão segue). */
const GUARDA = "mb:comeco-depois";

export function ComecoCartao({ passos, zap = null }: { passos: BolinhaDoComeco[]; zap?: LigacaoDoZap | null }) {
  const router = useRouter();
  const [computador, setComputador] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [depois, setDepois] = useState<string[]>([]);
  const [aberto, setAberto] = useState(false);
  /** onde o navegador não instala sozinho, o "Ver como" abre a linha com o passo a passo do aparelho */
  const [verComo, setVerComo] = useState(false);
  const linha = useRef<HTMLButtonElement>(null);
  const det = useId();

  useEffect(() => {
    const st = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setStandalone(st);
    if (st && passos.some((p) => p.chave === "tela" && !p.ok)) void naTelaAction().catch(() => undefined);
    try {
      setDepois(JSON.parse(localStorage.getItem(GUARDA) ?? "[]") as string[]);
    } catch {
      /* sem memória do aparelho: mostra tudo */
    }
  }, [passos]);

  // de volta do WhatsApp (o código foi mandado lá): o cartão já passa para os extratos
  const faltaZap = passos.some((p) => p.chave === "whatsapp" && !p.ok);
  useEffect(() => {
    setComputador(ondeEstou(navigator.userAgent, navigator.maxTouchPoints).aparelho === "computador");
    if (!faltaZap) return;
    const voltou = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, [faltaZap, router]);

  const lista = passos.map((p) => (p.chave === "tela" && standalone ? { ...p, ok: true } : p));
  const feitos = lista.filter((p) => p.ok).length;
  if (feitos === lista.length) return null;
  const atual = lista.find((p) => !p.ok && !depois.includes(p.chave)) ?? lista.find((p) => !p.ok)!;
  // com o número do cadastro à mão, o toque vai direto para o WhatsApp; sem ele, passa pela tela que pergunta o número
  const direto = atual.chave === "whatsapp" && zap?.numero ? zap : null;
  const doAparelho = atual.chave === "tela" || atual.chave === "whatsapp";

  const comPassos = aberto && verComo && atual.chave === "tela";
  const alternar = () => {
    setAberto(!aberto);
    setVerComo(false);
  };
  const mostrarComo = () => {
    setAberto(!comPassos);
    setVerComo(!comPassos);
  };
  const deixar = () => {
    const novo = [...depois.filter((c) => c !== atual.chave), atual.chave];
    setDepois(novo);
    setAberto(false);
    setVerComo(false);
    // o "Fazer depois" some com a linha fechada: quem usa teclado ou leitor de tela continua daqui
    linha.current?.focus({ preventScroll: true });
    try {
      localStorage.setItem(GUARDA, JSON.stringify(novo));
    } catch {
      /* sem memória: só nesta visita */
    }
  };

  // a seta anda junto com a última palavra do nome: nenhuma das duas fica sozinha na linha
  const nome = AGORA[atual.chave], corte = nome.lastIndexOf(" ") + 1;
  const nota = <p className="chg-nota">{direto ? <>O código já vai escrito: é só enviar, pelo número <span className="num">{direto.numero}</span>.</> : NOTA[atual.chave]}</p>;

  return (
    <section className="chg" aria-label="Seu começo">
      <button ref={linha} type="button" className="chg-abre" aria-expanded={aberto} aria-controls={det} onClick={alternar}>
        <Anel feitos={feitos} total={lista.length}>{ICONE[atual.chave]}</Anel>
        <span className="chg-t">
          <b>Seu começo</b> <span className="chg-n">{feitos} de {lista.length}</span>
          <small>{nome.slice(0, corte)}<span className="chg-fim">{nome.slice(corte)}<svg className="chg-seta" {...s}><path d="M5 9l7 7 7-7" /></svg></span></small>
        </span>
      </button>
      {atual.chave === "tela" ? (
        <BotaoInstalar curto className="chg-btn" seNao={mostrarComo} aberto={comPassos} controla={det} />
      ) : direto ? (
        <a className="chg-btn" href={direto.link} rel="noopener noreferrer" target={computador ? "_blank" : undefined} aria-label={BOTAO.whatsapp[1]}>{BOTAO.whatsapp[0]}</a>
      ) : atual.chave === "whatsapp" ? (
        // <a> comum: as boas-vindas abrem sem a barra do app
        <a className="chg-btn" href="/bem-vindo?passo=3" aria-label={BOTAO.whatsapp[1]}>{BOTAO.whatsapp[0]}</a>
      ) : atual.chave === "cartao" ? (
        // o passo do cartão tem tela própria: "Tem cartão de crédito?", com o banco e as datas (e mais de um)
        <Link className="chg-btn" href="/cartoes/novo?comeco=1" aria-label={BOTAO.cartao[1]}>{BOTAO.cartao[0]}</Link>
      ) : (
        <AbrirConversa className="chg-btn" texto={atual.modelo || undefined} rotulo={BOTAO[atual.chave][1]}>{BOTAO[atual.chave][0]}</AbrirConversa>
      )}
      <div className="chg-det" id={det} hidden={!aberto}>
        <ol className="chg-dots">
          {lista.map((p) => (
            <li key={p.chave} className={p.ok ? "f" : p === atual ? "a" : undefined} aria-label={`${NOME[p.chave]}: ${p.ok ? "feito" : p === atual ? "agora" : "falta"}`} title={NOME[p.chave]}>
              <i>{p.ok ? ICONE.ok : ICONE[p.chave]}</i>
            </li>
          ))}
        </ol>
        {direto && <p className="chg-codigo"><span>Seu código</span><b>{direto.codigo}</b></p>}
        {direto && nota}
        {comPassos && <InstalarApp semTitulo semBotao />}
        <div className="chg-pe">
          {!direto && !comPassos && nota}
          {direto && <a className="chg-link" href="/bem-vindo?passo=3">Trocar o número</a>}
          {doAparelho ? (
            <button type="button" className="chg-link" onClick={deixar}>Fazer depois</button>
          ) : (
            <form action={pularComecoAction}><button className="chg-link">Já sei usar</button></form>
          )}
        </div>
      </div>
    </section>
  );
}
