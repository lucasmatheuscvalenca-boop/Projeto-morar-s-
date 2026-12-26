"use client";
import { nomeNaBarra } from "@/lib/nomeNaBarra";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FocusEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { SairLink } from "./Sair";
import { IconAgenda, IconAjustes, IconBusca, IconCamera, IconChevL, IconChevR, IconContas, IconFechar, IconGestao, IconSuporte, IconMes, IconPlano, IconPontos, IconResumo, IconSair, IconAjuda } from "./icons";
import { marcarTela } from "./TopoBotoes";
import { Lancar } from "./Lancar";
import { Logo } from "./Marca";
import { Carinha } from "./Carinha";
import { MODELO_CADASTRO } from "@/lib/modelo";
import { encaixeNoTeclado, TABLET_TOQUE } from "@/lib/conversaTeclado";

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
  { href: "/plano", label: "Plano", icon: <IconPlano />, match: (p) => p.startsWith("/plano") || p.startsWith("/morar") || p.startsWith("/casa") || p.startsWith("/a-dois") },
  { href: "/resumo", label: "Resumo", icon: <IconResumo />, match: (p) => p.startsWith("/resumo") },
];
/** A agenda também fica na barra de baixo (contas, compromissos e lembretes). */
/** As abas de baixo que ficam sempre carregadas (AbasProntas): trocar entre elas é na hora. */
export const ABAS_CARREGADAS = new Set(["/", "/agenda", "/plano", "/resumo"]);
const AGENDA: Item = { href: "/agenda", label: "Agenda", icon: <IconAgenda />, match: (p) => p.startsWith("/agenda") };
/** O resto do app: no "⋯" do topo (celular) e no menu lateral (telas grandes).
 *  As metas moram no Plano; as contas da casa e a meta juntos, na tela A dois (que abre pelo Plano). */
const MAIS: Item[] = [
  { href: "/agenda", label: "Agenda", icon: <IconAgenda />, match: (p) => p.startsWith("/agenda") },
  { href: "/extrato", label: "Lançamentos", icon: <IconBusca />, match: (p) => p.startsWith("/extrato") },
  { href: "/contas", label: "Contas fixas", icon: <IconContas />, match: (p) => p.startsWith("/contas") },
  { href: "/ajustes", label: "Ajustes", icon: <IconAjustes />, match: (p) => p.startsWith("/ajustes") },
];

const AJUSTES = MAIS[MAIS.length - 1];

/** O link para a foto do perfil: se já está nos Ajustes, só abre o bloco (sem recarregar a tela). */
function irParaPerfil(e: { preventDefault: () => void }) {
  if (location.pathname !== "/ajustes") return;
  e.preventDefault();
  history.replaceState(null, "", "/ajustes#perfil");
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** Quem está usando: o nome (ou apelido) e a foto do perfil, se tiver. */
export type Perfil = { nome: string; foto: string | null };

/** A foto do perfil, ou a inicial do nome numa bolinha verde-água. */
function Avatar({ perfil, tamanho = 34 }: { perfil: Perfil; tamanho?: number }) {
  if (perfil.foto)
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="avatar" src={perfil.foto} alt="" width={tamanho} height={tamanho} style={{ width: tamanho, height: tamanho }} />;
  return (
    <span className="avatar ini" style={{ width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.42) }} aria-hidden="true">
      {(perfil.nome.trim()[0] || "?").toUpperCase()}
    </span>
  );
}

/** Computador (tela larga e mouse): a conversa fica aberta ao lado. No iPad ela abre por cima, pelo Anotar. */
const CONVERSA_AO_LADO = "(min-width: 1101px) and (hover: hover) and (pointer: fine)";

const semMenu = (p: string) => p.startsWith("/login") || p.startsWith("/privacidade");

/** Cabeçalho da conversa (na folha do celular e na coluna fixa das telas grandes). */
function ConversaTopo({ fechar, whatsapp = true }: { fechar?: () => void; whatsapp?: boolean }) {
  return (
    <div className="conv-topo">
      <Carinha tamanho={42} className="av-carinha" />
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

/** Depois de abrir a conversa, o foco vai para a caixa de texto (o showModal põe no botão Fechar e o teclado do iPhone não abria).
 *  No iPad não: lá a folha abre no meio da tela e o teclado, subindo sozinho, empurrava tudo para cima e de volta.
 *  O teclado sobe quando a pessoa toca na caixa (ou num atalho); com teclado físico, é só começar a escrever. */
function focarCaixa(d: HTMLDialogElement | null) {
  if (window.matchMedia(TABLET_TOQUE).matches) return;
  d?.querySelector<HTMLTextAreaElement>(".composer .input")?.focus();
}

/**
 * Navegação do app. Celular em pé: abas embaixo. Celular deitado: abas na lateral.
 * iPad deitado e computador: menu lateral. A conversa abre numa folha (ou fica fixa à direita nas telas largas).
 */
export function Nav({ whatsapp = true, perfil = { nome: "Você", foto: null }, papel = null, aviso = 0 }: { /** admin vê "Gestão"; quem usa o app vê "Suporte" */ papel?: "admin" | "pessoa" | null; /** quantos itens esperam por ela ali (a bolinha) */ aviso?: number; whatsapp?: boolean; /** não é mais usado no menu (Contas da casa mora no Plano) */ casa?: boolean; perfil?: Perfil }) {
  const path = usePathname() || "/";
  const dlg = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const perfilMenu = useRef<HTMLDetailsElement>(null);
  const lado = useRef<HTMLElement>(null);
  const [aberto, setAberto] = useState(false);
  // o atalho da conversa no teclado: ⌘J no Mac, Ctrl J no resto (só aparece depois de saber o aparelho)
  const [atalho, setAtalho] = useState<string | null>(null);
  // o nome de cada item quando o menu está recolhido (só os ícones): aparece ao lado, ao passar o mouse
  const [dica, setDica] = useState<{ texto: string; top: number } | null>(null);
  const extra: Item | null =
    papel === "admin" ? { href: "/gestao", label: "Gestão", icon: <IconGestao />, match: (p) => p.startsWith("/gestao") }
    : papel === "pessoa" ? { href: "/suporte", label: "Suporte", icon: <IconSuporte />, match: (p) => p.startsWith("/suporte") }
    : null;
  const bola = (it: Item) => (extra && it.href === extra.href && aviso > 0 ? <b className="g-bola" aria-label={`${aviso} esperando`}>{aviso}</b> : null);
  const mais = [...MAIS.filter((it) => it.href !== AJUSTES.href), ...(extra ? [extra] : []), AJUSTES];
  const organizar = mais.filter((it) => it.href !== AJUSTES.href);
  // cada troca de tela conta para a seta de voltar; e o menu "⋯" fecha ao trocar
  useEffect(() => {
    marcarTela();
    menu.current?.close();
    if (perfilMenu.current) perfilMenu.current.open = false;
    setDica(null);
  }, [path]);
  useEffect(() => {
    setAtalho(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘J" : "Ctrl J");
    // ⌘J (ou Ctrl J): abre a conversa com o banqueiro, de qualquer tela
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("mb:conversa"));
      }
    };
    // o menu do perfil fecha ao clicar fora dele ou com Esc
    const fora = (e: PointerEvent) => {
      const d = perfilMenu.current;
      if (d?.open && !d.contains(e.target as Node)) d.open = false;
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && perfilMenu.current?.open) perfilMenu.current.open = false;
    };
    window.addEventListener("keydown", tecla);
    window.addEventListener("keydown", esc);
    window.addEventListener("pointerdown", fora);
    return () => {
      window.removeEventListener("keydown", tecla);
      window.removeEventListener("keydown", esc);
      window.removeEventListener("pointerdown", fora);
    };
  }, []);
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
  // iPad com o teclado na tela: a folha se encaixa no que sobrou acima dele (e volta ao meio quando o teclado some)
  useEffect(() => {
    const d = dlg.current;
    const vv = window.visualViewport;
    if (!aberto || !d || !vv) return;
    const tablet = window.matchMedia(TABLET_TOQUE);
    const f = () => {
      const e = tablet.matches ? encaixeNoTeclado({ alturaTela: window.innerHeight, alturaVisivel: vv.height, deslocamento: vv.offsetTop, zoom: vv.scale }) : null;
      if (!e) {
        delete d.dataset.teclado;
        return;
      }
      d.style.setProperty("--conv-topo", `${e.topo}px`);
      d.style.setProperty("--conv-altura", `${e.altura}px`);
      d.dataset.teclado = "1";
    };
    f();
    vv.addEventListener("resize", f);
    vv.addEventListener("scroll", f);
    return () => {
      vv.removeEventListener("resize", f);
      vv.removeEventListener("scroll", f);
      delete d.dataset.teclado;
    };
  }, [aberto]);
  // aviso "vamos começar" (/?comecar=1): abre a conversa com o modelo de cadastro
  useEffect(() => {
    const u = new URL(window.location.href);
    const comecar = u.searchParams.get("comecar") === "1";
    // o aviso do passo que falta (/?comecar=passo): só abre a conversa, que já mostra o passo de agora
    const conversa = u.searchParams.get("conversa") === "1" || u.searchParams.get("comecar") === "passo";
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
  // no computador, a carinha do menu abre e fecha a conversa ao lado
  const alternarConversa = () => {
    if (window.matchMedia(CONVERSA_AO_LADO).matches && !conversaFechada()) guardarPainel("conversa", true);
    else abrir();
  };
  const recolhido = () => document.documentElement.dataset.lateral === "fechada";
  const mostrarDica = (e: ReactPointerEvent | FocusEvent) => {
    const alvo = (e.target as HTMLElement).closest<HTMLElement>("[data-dica]");
    if (!alvo || !recolhido() || !lado.current?.contains(alvo)) return setDica(null);
    const r = alvo.getBoundingClientRect();
    setDica({ texto: alvo.dataset.dica ?? "", top: r.top + r.height / 2 });
  };
  // as quatro abas principais já ficam carregadas: o toque abre na hora (os números valem por 30 s; ao voltar para o app, renovam)
  const link = (it: Item) => (
    <Link key={it.href} href={it.href} prefetch={ABAS_CARREGADAS.has(it.href) ? true : undefined} className={it.match(path) ? "on" : ""} aria-current={it.match(path) ? "page" : undefined} data-dica={it.label}>
      {it.icon}
      <span className="rot">{it.label}{bola(it)}</span>
    </Link>
  );

  return (
    <>
      <aside className="side" aria-label="Menu" ref={lado} onPointerOver={mostrarDica} onPointerLeave={() => setDica(null)} onFocus={mostrarDica} onBlur={() => setDica(null)}>
        <div className="side-topo">
          <Link href="/" className="marca" aria-label="Meu Banqueiro, início">
            <Logo altura={26} />
          </Link>
          <button
            type="button"
            className="side-recolher"
            onClick={() => {
              setDica(null);
              guardarPainel("lateral", !recolhido());
            }}
            aria-label="Recolher ou abrir o menu"
            data-dica="Abrir o menu"
          >
            <IconChevL />
          </button>
        </div>
        <button type="button" className="side-ask" onClick={alternarConversa} data-dica={atalho ? `Pergunte ao banqueiro (${atalho})` : "Pergunte ao banqueiro"}>
          <Carinha tamanho={36} />
          <span className="rot ask-txt">
            <b>Seu banqueiro</b>
            <small>pergunte ou anote</small>
          </span>
          {atalho && <kbd className="rot">{atalho}</kbd>}
        </button>
        <nav className="side-nav" aria-label="Telas">
          <span className="side-tit">Dinheiro</span>
          {ABAS.map(link)}
          <span className="side-tit">Organizar</span>
          {organizar.map(link)}
        </nav>
        <div className="side-pe">
          <a href="#como-usar" role="button" className="ajuda-lado" data-dica="Como usar" onClick={(e) => { e.preventDefault(); window.dispatchEvent(new Event("mb:passeio")); }}>
            <IconAjuda />
            <span className="rot">Como usar</span>
          </a>
          {link(AJUSTES)}
          <details className="side-perfil" ref={perfilMenu}>
            <summary data-dica={perfil.nome} aria-label={`${perfil.nome}: perfil e sair`}>
              <Avatar perfil={perfil} />
              <span className="rot pf-nome">
                <b>{nomeNaBarra(perfil.nome)}</b>
                <small>Perfil e foto</small>
              </span>
              <span className="rot pf-mais" aria-hidden="true"><IconPontos /></span>
            </summary>
            <div className="pf-menu">
              <Link
                href="/ajustes#perfil"
                onClick={(e) => {
                  irParaPerfil(e);
                  if (perfilMenu.current) perfilMenu.current.open = false;
                }}
              >
                <IconCamera /><span>{perfil.foto ? "Trocar a foto" : "Pôr uma foto"}</span></Link>
              <Link href="/ajustes"><IconAjustes /><span>Ajustes</span></Link>
              {/* <a> comum (não Link): o Link carrega a página antes do toque e isso já encerraria a sessão */}
              <SairLink className="pf-sair"><IconSair /><span>Sair</span></SairLink>
            </div>
          </details>
        </div>
        {dica && (
          <span className="side-dica" style={{ top: dica.top }} role="tooltip">
            {dica.texto}
          </span>
        )}
      </aside>

      <nav className="tabbar" aria-label="Abas">
        {[ABAS[0], AGENDA].map(link)}
        {/* Anotar: o botão verde no centro (abre a conversa com o banqueiro) */}
        <button type="button" className="anotar" onClick={abrir} aria-label="Anotar um gasto na conversa">
          <span className="mais" aria-hidden="true">
            <Carinha tamanho={46} />
            <i className="anotar-mais">
              <svg className="am-mais" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M12 6v12M6 12h12" /></svg>
              <svg className="am-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5.5 12.5l4.2 4.2L18.5 8" /></svg>
            </i>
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
          <Link
            href="/ajustes#perfil"
            className="menu-perfil"
            onClick={(e) => {
              irParaPerfil(e);
              menu.current?.close();
            }}
          >
            <Avatar perfil={perfil} tamanho={44} />
            <span className="grow">
              <b>{perfil.nome}</b>
              <small>{perfil.foto ? "Trocar a foto" : "Pôr uma foto no perfil"}</small>
            </span>
            <IconChevR />
          </Link>
          <nav className="menu-lista" aria-label="Mais opções">
            {/* no celular a Agenda já está na barra de baixo */}
            {mais.filter((it) => it.href !== AGENDA.href).map((it) => (
              <Link key={it.href} href={it.href} className={it.match(path) ? "on" : ""} onClick={() => menu.current?.close()}>
                {it.icon}
                <span>{it.label}{bola(it)}</span>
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
        onKeyDown={(e) => {
          // teclado físico (iPad): começou a escrever fora da caixa, a letra já cai nela
          if (e.key.length !== 1 || e.key === " " || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
          dlg.current?.querySelector<HTMLTextAreaElement>(".composer .input")?.focus();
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
