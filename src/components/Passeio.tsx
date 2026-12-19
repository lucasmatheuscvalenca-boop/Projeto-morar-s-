"use client";
// O passo a passo do app: um cartão flutuante passeia pelas abas e conta o que tem em cada uma.
// Aparece sozinho só na primeira entrada; o "?" do topo repete quando a pessoa quiser.
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { passeioVistoAction } from "@/app/suporte-actions";

type Passo = { rota: string; /** o que acende: o link da aba, ou um botão */ alvo: string; titulo: string; texto: string };
const PASSOS: Passo[] = [
  { rota: "/", alvo: '.side-nav a[href="/"], .tabbar a[href="/"]', titulo: "Mês", texto: "Tudo do mês numa tela: o que entrou, as contas a pagar e quanto dá para gastar por dia. Toque na bolinha da conta quando pagar." },
  { rota: "/agenda", alvo: 'a[href="/agenda"]', titulo: "Agenda", texto: "O mês com o que tem para pagar, para receber e os seus compromissos, cada um na sua cor. Eu aviso antes." },
  { rota: "/agenda", alvo: ".anotar, .side-ask", titulo: "Anotar", texto: "Este botão abre a conversa: escreva, fale ou mande a foto do comprovante. Pelo WhatsApp funciona igual." },
  { rota: "/plano", alvo: 'a[href="/plano"]', titulo: "Plano", texto: "Os próximos meses: as parcelas que acabam, as suas metas e quanto vai sobrar em cada mês." },
  { rota: "/resumo", alvo: 'a[href="/resumo"]', titulo: "Resumo", texto: "Para onde o dinheiro foi, por categoria, sem você classificar nada." },
  { rota: "/resumo", alvo: ".menu-btn:not(.ajuda-btn), .side-pe > a:not(.ajuda-lado)", titulo: "O resto do app", texto: "Aqui ficam os lançamentos, as contas fixas, os ajustes e o suporte." },
  { rota: "/", alvo: ".ajuda-btn, .ajuda-lado", titulo: "Esqueceu alguma coisa?", texto: "Toque no “?” e este passo a passo repete." },
];

const visivel = (e: Element) => (e as HTMLElement).offsetParent !== null || getComputedStyle(e).position === "fixed";
/** Se a troca de tela não chegar (internet ruim), o passo fica guardado e a página abre do jeito comum. */
const GUARDADO = "mb:passeio-passo";
const ROTAS = [...new Set(PASSOS.map((p) => p.rota))];

export function Passeio({ primeiraVez }: { primeiraVez: boolean }) {
  const path = usePathname() || "/";
  const router = useRouter();
  const [passo, setPasso] = useState<number | null>(null);
  /** a tela que o passo pediu e ainda não abriu: o cartão espera por ela antes de deixar seguir */
  const [indo, setIndo] = useState<string | null>(null);
  const jaAbriu = useRef(false);
  const botao = useRef<HTMLButtonElement>(null);

  const ir = useCallback((n: number) => {
    setPasso(n);
    const rota = PASSOS[n].rota;
    // já deixa a tela seguinte carregada, para o próximo toque abrir na hora
    const seguinte = PASSOS[n + 1]?.rota;
    if (seguinte && seguinte !== rota) router.prefetch(seguinte);
    if (rota === window.location.pathname) return setIndo(null);
    setIndo(rota);
    router.push(rota, { scroll: true });
  }, [router]);
  const encerrar = useCallback(() => {
    setPasso(null);
    setIndo(null);
    // acaba onde começou: no Início (a troca de tela vai antes do aviso de visto, para não ficar atrás dele)
    if (window.location.pathname !== "/") router.push("/");
    passeioVistoAction().catch(() => {});
  }, [router]);

  // chegou na tela que o passo pediu
  useEffect(() => {
    if (indo && path === indo) setIndo(null);
  }, [indo, path]);
  // a tela não chegou: pede de novo; se ainda assim não vier, abre a página do jeito comum e continua de onde parou
  useEffect(() => {
    if (!indo || passo == null) return;
    const denovo = setTimeout(() => router.push(indo), 4000);
    const comum = setTimeout(() => {
      try { sessionStorage.setItem(GUARDADO, String(passo)); } catch {}
      window.location.assign(indo);
    }, 10000);
    return () => { clearTimeout(denovo); clearTimeout(comum); };
  }, [indo, passo, router]);
  // voltou de uma página aberta do jeito comum: continua o passo guardado
  useEffect(() => {
    let n: number | null = null;
    try {
      const v = sessionStorage.getItem(GUARDADO);
      sessionStorage.removeItem(GUARDADO);
      if (v != null && PASSOS[Number(v)]) n = Number(v);
    } catch {}
    if (n != null) { jaAbriu.current = true; ir(n); }
  }, [ir]);

  // primeira entrada: começa sozinho quando a pessoa chega na tela do Mês
  useEffect(() => {
    if (!primeiraVez || jaAbriu.current || path !== "/") return;
    const t = setTimeout(() => {
      // se a conversa ou outra folha já está aberta, espera a pessoa fechar
      if (document.querySelector("dialog[open]")) return;
      jaAbriu.current = true;
      ROTAS.forEach((r) => router.prefetch(r));
      setPasso(0);
    }, 900);
    return () => clearTimeout(t);
  }, [primeiraVez, path, router]);
  // o "?" do topo repete (de qualquer tela: o primeiro passo leva ao Início)
  useEffect(() => {
    const repetir = () => {
      jaAbriu.current = true;
      ROTAS.forEach((r) => router.prefetch(r));
      ir(0);
    };
    window.addEventListener("mb:passeio", repetir);
    return () => window.removeEventListener("mb:passeio", repetir);
  }, [ir, router]);
  // acende a parte da tela de que o cartão fala (só depois que a tela certa abriu)
  useEffect(() => {
    if (passo == null || indo) return;
    const acender = () => [...document.querySelectorAll(PASSOS[passo].alvo)].filter(visivel);
    let alvos = acender();
    alvos.forEach((e) => e.classList.add("g-alvo"));
    // a tela nova pode terminar de entrar um instante depois: tenta de novo
    const t = setTimeout(() => {
      alvos.forEach((e) => e.classList.remove("g-alvo"));
      alvos = acender();
      alvos.forEach((e) => e.classList.add("g-alvo"));
    }, 450);
    botao.current?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") encerrar(); };
    window.addEventListener("keydown", tecla);
    return () => {
      clearTimeout(t);
      alvos.forEach((e) => e.classList.remove("g-alvo"));
      window.removeEventListener("keydown", tecla);
    };
  }, [passo, path, indo, encerrar]);

  if (passo == null) return null;
  const p = PASSOS[passo];
  const ultimo = passo === PASSOS.length - 1;
  return (
    <div className="g-passeio" role="dialog" aria-label="Passo a passo do app" aria-live="polite" aria-busy={indo ? true : undefined} data-indo={indo ? "" : undefined}>
      <b>{p.titulo}</b>
      <p>{p.texto}</p>
      <div className="g-pe">
        <span className="g-pontos" aria-label={`Passo ${passo + 1} de ${PASSOS.length}`}>{PASSOS.map((_, i) => <i key={i} className={i === passo ? "on" : ""} />)}</span>
        <span>
          {!ultimo && <button type="button" className="g-pular" onClick={encerrar}>Pular</button>}
          {/* enquanto a tela do passo abre, o botão espera (não dá para pular a tela) */}
          <button ref={botao} type="button" className="g-prox" disabled={Boolean(indo)} onClick={() => (ultimo ? encerrar() : ir(passo + 1))}>{indo ? "Abrindo…" : ultimo ? "Começar" : "Próximo"}</button>
        </span>
      </div>
    </div>
  );
}
