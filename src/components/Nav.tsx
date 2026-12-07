"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SairLink } from "./Sair";
import { IconAgenda, IconAjustes, IconBusca, IconCasa, IconChat, IconChevR, IconContas, IconFechar, IconMes, IconMorar, IconPlano, IconResumo, IconSair } from "./icons";
import { marcarTela } from "./TopoBotoes";
import { Lancar } from "./Lancar";
import { Anel, Logo } from "./Marca";
import { MODELO_CADASTRO } from "@/lib/modelo";

type Item = { href: string; label: string; icon: ReactNode; match: (p: string) => boolean };

/** No computador: a barra lateral e a conversa podem ficar fechadas (o app lembra neste aparelho). */
export const PAINEL_COOKIES = { lateral: "mb_lateral", conversa: "mb_conversa" } as const;
function guardarPainel(qual: keyof typeof PAINEL_COOKIES, fechada: boolean) {
  const html = document.documentElement;
  if (fechada) html.dataset[qual] = "fechada";
  else delete html.dataset[qual];
  const seguro = location.protocol === "https:" ? "; secure" : "";
  // o menu lembra quando foi recolhido; a conversa lembra quando foi aberta (fechada é o normal)
  const guardar = qual === "conversa" ? !fechada : fechada;
  const valor = qual === "conversa" ? "aberta" : "fechada";
  document.cookie = `${PAINEL_COOKIES[qual]}=${guardar ? valor : ""}; path=/; max-age=${guardar ? 31536000 : 0}; samesite=lax${seguro}`;
}
const conversaFechada = () => document.documentElement.dataset.conversa === "fechada";

const ABAS: Item[] = [
  { href: "/", label: "Mês", icon: <IconMes />, match: (p) => p === "/" || p.startsWith("/mes") || p.startsWith("/novo") },
  { href: "/plano", label: "Plano", icon: <IconPlano />, match: (p) => p.startsWith("/plano") || p.startsWith("/morar") },
  { href: "/resumo", label: "Resumo", icon: <IconResumo />, match: (p) => p.startsWith("/resumo") },
];
/** A agenda também fica na barra de baixo (contas, compromissos e lembretes). */
const AGENDA: Item = { href: "/agenda", label: "Agenda", icon: <IconAgenda />, match: (p) => p.startsWith("/agenda") };
/** O resto do app: no "⋯" do topo (celular) e no menu lateral (telas grandes). */
const MAIS: Item[] = [
  { href: "/agenda", label: "Agenda", icon: <IconAgenda />, match: (p) => p.startsWith("/agenda") },
  { href: "/extrato", label: "Lançamentos", icon: <IconBusca />, match: (p) => p.startsWith("/extrato") },
  { href: "/contas", label: "Contas fixas", icon: <IconContas />, match: (p) => p.startsWith("/contas") },
  { href: "/planos", label: "Planos", icon: <IconMorar />, match: (p) => p.startsWith("/planos") || p.startsWith("/morar") },
  { href: "/casa", label: "Contas da casa", icon: <IconCasa />, match: (p) => p.startsWith("/casa") && !p.startsWith("/casal") },
  { href: "/ajustes", label: "Ajustes", icon: <IconAjustes />, match: (p) => p.startsWith("/ajustes") },
];

/** Computador (tela larga e mouse): a conversa fica aberta ao lado. No iPad ela abre por cima, pelo Anotar. */
const CONVERSA_AO_LADO = "(min-width: 1101px) and (hover: hover) and (pointer: fine)";

const semMenu = (p: string) => p.startsWith("/login") || p.startsWith("/privacidade");

/** Cabeçalho da conversa (na folha do celular e na coluna fixa das telas grandes). */
function ConversaTopo({ fechar, whatsapp = true }: { fechar?: () => void; whatsapp?: boolean }) {
  return (
    <div className="conv-topo">
      <span className="av" aria-hidden="true"><Anel tamanho={22} /></span>
      <div className="grow">
        <b>Seu banqueiro</b>
        <span>{whatsapp ? "no WhatsApp e aqui no app" : "aqui no app"}</span>
      </div>
      {fechar && (
        <button type="button" className="ib" onClick={fechar} aria-label="Fechar a conversa">
          <IconFechar />
        </button>
      )}
    </div>
  );
}

/** Depois de abrir a conversa, o foco vai para a caixa de texto (o showModal põe no botão Fechar e o teclado do iPhone não abria). */
function focarCaixa(d: HTMLDialogElement | null) {
  d?.querySelector<HTMLTextAreaElement>(".composer .input")?.focus();
}

/**
 * Navegação do app. Celular em pé: abas embaixo. Celular deitado: abas na lateral.
 * iPad deitado e computador: menu lateral. A conversa abre numa folha (ou fica fixa à direita nas telas largas).
 */
export function Nav({ whatsapp = true, casa = false }: { whatsapp?: boolean; /** mostra "Contas da casa" (quando há duas pessoas) */ casa?: boolean }) {
  const path = usePathname() || "/";
  const dlg = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(false);
  const mais = MAIS.filter((it) => casa || it.href !== "/casa");
  // cada troca de tela conta para a seta de voltar; e o menu "⋯" fecha ao trocar
  useEffect(() => {
    marcarTela();
    menu.current?.close();
  }, [path]);
  useEffect(() => {
    const f = () => menu.current?.showModal();
    window.addEventListener("mb:menu", f);
    return () => window.removeEventListener("mb:menu", f);
  }, []);
  // "Anotar gasto" e outros botões pedem a conversa por um evento
  useEffect(() => {
    const f = () => {
      if (window.matchMedia(CONVERSA_AO_LADO).matches) {
        // a conversa estava fechada no computador: abre de novo ao lado
        if (conversaFechada()) guardarPainel("conversa", false);
        window.setTimeout(() => document.querySelector<HTMLTextAreaElement>(".rail .composer .input")?.focus(), 60);
        return;
      }
      if (!dlg.current?.open) dlg.current?.showModal();
      focarCaixa(dlg.current);
      setAberto(true);
    };
    window.addEventListener("mb:conversa", f);
    return () => window.removeEventListener("mb:conversa", f);
  }, []);
  // aviso "vamos começar" (/?comecar=1): abre a conversa com o modelo de cadastro
  useEffect(() => {
    const u = new URL(window.location.href);
    const comecar = u.searchParams.get("comecar") === "1";
    const conversa = u.searchParams.get("conversa") === "1";
    if (!comecar && !conversa) return;
    u.searchParams.delete("comecar");
    u.searchParams.delete("conversa");
    window.history.replaceState(null, "", u.pathname + (u.search || ""));
    // "conversa": só abre a conversa (depois de começar do zero, ela recarrega limpa)
    window.dispatchEvent(new CustomEvent("mb:conversa-recarregar"));
    const t = window.setTimeout(() => window.dispatchEvent(new CustomEvent("mb:conversa", { detail: comecar ? { texto: MODELO_CADASTRO } : undefined })), 400);
    return () => window.clearTimeout(t);
  }, [path]);
  if (semMenu(path)) return null;

  const abrir = () => {
    if (window.matchMedia(CONVERSA_AO_LADO).matches) {
      window.dispatchEvent(new CustomEvent("mb:conversa"));
      return;
    }
    dlg.current?.showModal();
    focarCaixa(dlg.current);
    setAberto(true);
  };
  const link = (it: Item) => (
    <Link key={it.href} href={it.href} className={it.match(path) ? "on" : ""} aria-current={it.match(path) ? "page" : undefined}>
      {it.icon}
      <span>{it.label}</span>
    </Link>
  );

  return (
    <>
      <aside className="side" aria-label="Menu">
        <div className="side-topo">
          <Link href="/" className="marca" aria-label="Meu Banqueiro, início">
            <Logo altura={30} />
          </Link>
          <button type="button" className="side-recolher" onClick={() => guardarPainel("lateral", document.documentElement.dataset.lateral !== "fechada")} aria-label="Recolher ou abrir o menu" title="Recolher ou abrir o menu">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9.5 4.5v15" /></svg>
          </button>
        </div>
        <nav className="side-nav">
          {ABAS.map(link)}
          {mais.map(link)}
          {/* <a> comum (não Link): o Link carrega a página antes do toque e isso já encerraria a sessão */}
          <SairLink className="side-sair"><IconSair /><span>Sair</span></SairLink>
          <button type="button" className="side-conv" onClick={abrir}>
            <IconChat />
            <span>Banqueiro</span>
          </button>
        </nav>
      </aside>

      <nav className="tabbar" aria-label="Abas">
        {[ABAS[0], AGENDA].map(link)}
        {/* Anotar: o botão verde no centro (abre a conversa com o banqueiro) */}
        <button type="button" className="anotar" onClick={abrir} aria-label="Anotar um gasto na conversa">
          <span className="mais" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </span>
          <span>Anotar</span>
        </button>
        {ABAS.slice(1).map(link)}
      </nav>

      <dialog
        ref={menu}
        className="folha menu"
        aria-label="Mais opções"
        onClick={(e) => {
          if (e.target === menu.current) menu.current?.close();
        }}
      >
        <div className="folha-corpo">
          <div className="folha-grab" />
          <nav className="menu-lista" aria-label="Mais opções">
            {mais.map((it) => (
              <Link key={it.href} href={it.href} className={it.match(path) ? "on" : ""} onClick={() => menu.current?.close()}>
                {it.icon}
                <span>{it.label}</span>
                <IconChevR />
              </Link>
            ))}
          </nav>
          <nav className="menu-lista menu-sair" aria-label="Sair">
            <SairLink><IconSair /><span>Sair</span><span /></SairLink>
          </nav>
        </div>
      </dialog>

      <dialog
        ref={dlg}
        className="folha conversa"
        aria-label="Conversa com o banqueiro"
        onClose={() => setAberto(false)}
        onClick={(e) => {
          if (e.target === dlg.current) dlg.current?.close();
        }}
      >
        <div className="folha-corpo">
          <ConversaTopo fechar={() => dlg.current?.close()} whatsapp={whatsapp} />
          <div className="conv">
            <Lancar aberto={aberto} />
          </div>
        </div>
      </dialog>
    </>
  );
}

/** Conversa sempre aberta à direita, só nas telas largas (iPad deitado e computador). */
export function Rail({ whatsapp = true }: { whatsapp?: boolean }) {
  const path = usePathname() || "/";
  const [largo, setLargo] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(CONVERSA_AO_LADO);
    const f = () => setLargo(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  if (semMenu(path)) return null;
  return (
    <aside className="rail" aria-label="Conversa com o banqueiro">
      <ConversaTopo whatsapp={whatsapp} fechar={() => guardarPainel("conversa", true)} />
      <div className="conv">{largo && <Lancar aberto />}</div>
    </aside>
  );
}
