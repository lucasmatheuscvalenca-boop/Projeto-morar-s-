"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { contarNumero } from "./Movimento";

const semMovimento = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Deslizar o dedo para o lado troca de mês. */
export function SwipeMes({ prev, next, children }: { prev: string; next: string; children: ReactNode }) {
  const router = useRouter();
  const ini = useRef<{ x: number; y: number; t: number } | null>(null);
  const [saindo, setSaindo] = useState<"esq" | "dir" | null>(null);
  // o mês de antes e o de depois ficam prontos para o deslizar, mas só depois que a tela assentou e o aparelho
  // está folgado (na abertura, montar os dois junto com as abas segurava o toque no Android mais simples)
  useEffect(() => {
    let id = 0;
    const pedir = () => {
      if (document.visibilityState !== "visible") return;
      router.prefetch(prev);
      router.prefetch(next);
    };
    const t = window.setTimeout(() => {
      id = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(pedir, { timeout: 4000 }) : window.setTimeout(pedir, 0);
    }, 2500);
    return () => {
      window.clearTimeout(t);
      if (id) (typeof window.cancelIdleCallback === "function" ? window.cancelIdleCallback : window.clearTimeout)(id);
    };
  }, [router, prev, next]);
  return (
    <div
      className={`swipe-mes ${saindo ? `sai-${saindo}` : ""}`}
      onTouchStart={(e) => {
        const t = e.touches[0];
        const alvo = e.target as HTMLElement;
        // não atrapalha quem está rolando uma lista ou deslizando uma conta
        ini.current = alvo.closest("input, textarea, select, .atalhos, .swipe-row, dialog") ? null : { x: t.clientX, y: t.clientY, t: Date.now() };
      }}
      onTouchEnd={(e) => {
        const s = ini.current;
        ini.current = null;
        if (!s) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - s.x;
        const dy = t.clientY - s.y;
        if (Math.abs(dx) < 70 || Math.abs(dy) > 45 || Date.now() - s.t > 700) return;
        const destino = dx < 0 ? next : prev;
        if (semMovimento()) return router.push(destino);
        setSaindo(dx < 0 ? "esq" : "dir");
        setTimeout(() => router.push(destino), 140);
        // se o mês novo demorar (internet ruim), a tela volta ao normal em vez de ficar apagada
        setTimeout(() => setSaindo(null), 2500);
      }}
    >
      {children}
    </div>
  );
}

/**
 * O número grande conta quando muda. Com a tela aberta, quem conta é o Movimento (e ele espera a folha fechar);
 * aqui fica só a volta para a tela: anotou em outra aba, o número conta do valor de antes até o novo.
 */
export function ContaNumero({ valor, chave, children }: { valor: number; chave: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const montou = useRef(false);
  useEffect(() => {
    let antes: number | null = null;
    try {
      const s = sessionStorage.getItem(chave);
      antes = s == null ? null : Number(s);
      sessionStorage.setItem(chave, String(valor));
    } catch {}
    const primeira = !montou.current;
    montou.current = true;
    if (!primeira || antes == null || !Number.isFinite(antes) || antes === valor) return;
    // na abertura do dia o número já conta de zero
    if (document.documentElement.hasAttribute("data-abrindo")) return;
    contarNumero(ref.current?.querySelector<HTMLElement>(".v-on"), antes, valor);
  }, [valor, chave]);
  return <span ref={ref}>{children}</span>;
}

/** Linha que desliza para a esquerda e mostra "Apagar" (só para gastos lançados à mão). */
export function SwipeRow({ children, acao }: { children: ReactNode; acao: ReactNode }) {
  const [x, setX] = useState(0);
  const ini = useRef<{ x: number; y: number; base: number; horiz: boolean | null } | null>(null);
  return (
    <div className="swipe-row">
      <div className="swipe-acao">{acao}</div>
      <div
        className="swipe-frente"
        style={{ transform: x ? `translateX(${x}px)` : undefined }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          ini.current = { x: t.clientX, y: t.clientY, base: x, horiz: null };
        }}
        onTouchMove={(e) => {
          const s = ini.current;
          if (!s) return;
          const t = e.touches[0];
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (s.horiz == null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) s.horiz = Math.abs(dx) > Math.abs(dy);
          if (s.horiz) setX(Math.max(-96, Math.min(0, s.base + dx)));
        }}
        onTouchEnd={() => {
          if (ini.current?.horiz) setX((v) => (v < -48 ? -88 : 0));
          ini.current = null;
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Abre a conversa com o banqueiro (na folha do celular ou na coluna da direita). */
export function AbrirConversa({ children, className, texto, rotulo }: { children: ReactNode; className?: string; /** já deixa escrito na caixa de mensagem */ texto?: string; /** o nome inteiro para o leitor de tela, quando o botão é curto */ rotulo?: string }) {
  return (
    <button type="button" className={className} aria-label={rotulo} onClick={() => window.dispatchEvent(new CustomEvent("mb:conversa", { detail: texto ? { texto } : undefined }))}>
      {children}
    </button>
  );
}
