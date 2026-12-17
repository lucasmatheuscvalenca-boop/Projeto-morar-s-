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
  { rota: "/resumo", alvo: ".menu-btn:not(.ajuda-btn), .side-pe > a:not(.ajuda-lado)", titulo: "O resto do app", texto: "Aqui ficam os lançamentos, as contas fixas, os planos, os ajustes e o suporte." },
  { rota: "/", alvo: ".ajuda-btn, .ajuda-lado", titulo: "Esqueceu alguma coisa?", texto: "Toque no “?” e este passo a passo repete." },
];

const visivel = (e: Element) => (e as HTMLElement).offsetParent !== null || getComputedStyle(e).position === "fixed";

export function Passeio({ primeiraVez }: { primeiraVez: boolean }) {
  const path = usePathname() || "/";
  const router = useRouter();
  const [passo, setPasso] = useState<number | null>(null);
  const jaAbriu = useRef(false);
  const botao = useRef<HTMLButtonElement>(null);

  const ir = useCallback((n: number) => {
    setPasso(n);
    if (PASSOS[n].rota !== window.location.pathname) router.push(PASSOS[n].rota);
  }, [router]);
  const encerrar = useCallback((voltar: boolean) => {
    setPasso(null);
    passeioVistoAction().catch(() => {});
    if (voltar && window.location.pathname !== "/") router.push("/");
  }, [router]);

  // primeira entrada: começa sozinho quando a pessoa chega na tela do Mês
  useEffect(() => {
    if (!primeiraVez || jaAbriu.current || path !== "/") return;
    const t = setTimeout(() => {
      // se a conversa ou outra folha já está aberta, espera a pessoa fechar
      if (document.querySelector("dialog[open]")) return;
      jaAbriu.current = true;
      setPasso(0);
    }, 900);
    return () => clearTimeout(t);
  }, [primeiraVez, path]);
  // o "?" do topo repete
  useEffect(() => {
    const repetir = () => { jaAbriu.current = true; ir(0); };
    window.addEventListener("mb:passeio", repetir);
    return () => window.removeEventListener("mb:passeio", repetir);
  }, [ir]);
  // acende a parte da tela de que o cartão fala
  useEffect(() => {
    if (passo == null) return;
    const acender = () => [...document.querySelectorAll(PASSOS[passo].alvo)].filter(visivel);
    let alvos = acender();
    alvos.forEach((e) => e.classList.add("g-alvo"));
    // a tela nova pode chegar um instante depois: tenta de novo
    const t = setTimeout(() => {
      alvos.forEach((e) => e.classList.remove("g-alvo"));
      alvos = acender();
      alvos.forEach((e) => e.classList.add("g-alvo"));
    }, 450);
    botao.current?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") encerrar(false); };
    window.addEventListener("keydown", tecla);
    return () => {
      clearTimeout(t);
      alvos.forEach((e) => e.classList.remove("g-alvo"));
      window.removeEventListener("keydown", tecla);
    };
  }, [passo, path, encerrar]);

  if (passo == null) return null;
  const p = PASSOS[passo];
  const ultimo = passo === PASSOS.length - 1;
  return (
    <div className="g-passeio" role="dialog" aria-label="Passo a passo do app" aria-live="polite">
      <b>{p.titulo}</b>
      <p>{p.texto}</p>
      <div className="g-pe">
        <span className="g-pontos" aria-label={`Passo ${passo + 1} de ${PASSOS.length}`}>{PASSOS.map((_, i) => <i key={i} className={i === passo ? "on" : ""} />)}</span>
        <span>
          {!ultimo && <button type="button" className="g-pular" onClick={() => encerrar(false)}>Pular</button>}
          <button ref={botao} type="button" className="g-prox" onClick={() => (ultimo ? encerrar(true) : ir(passo + 1))}>{ultimo ? "Começar" : "Próximo"}</button>
        </span>
      </div>
    </div>
  );
}
