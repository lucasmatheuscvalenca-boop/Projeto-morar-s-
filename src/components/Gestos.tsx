"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

const semMovimento = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Deslizar o dedo para o lado troca de mês. */
export function SwipeMes({ prev, next, children }: { prev: string; next: string; children: ReactNode }) {
  const router = useRouter();
  const ini = useRef<{ x: number; y: number; t: number } | null>(null);
  const [saindo, setSaindo] = useState<"esq" | "dir" | null>(null);
  useEffect(() => {
    router.prefetch(prev);
    router.prefetch(next);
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
      }}
    >
      {children}
    </div>
  );
}

/** O número grande sobe (ou desce) contando quando muda. */
export function ContaNumero({ valor, chave, children }: { valor: number; chave: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(".inteiro");
    if (!el) return;
    let antes: number | null = null;
    try {
      const s = sessionStorage.getItem(chave);
      antes = s == null ? null : Number(s);
      sessionStorage.setItem(chave, String(valor));
    } catch {}
    if (antes == null || antes === valor || semMovimento()) return;
    const fim = Math.trunc(valor);
    const comeco = Math.trunc(antes);
    const t0 = performance.now();
    const fmt = (n: number) => n.toLocaleString("pt-BR");
    let raf = 0;
    const passo = (t: number) => {
      const p = Math.min(1, (t - t0) / 650);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(Math.round(comeco + (fim - comeco) * e));
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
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
export function AbrirConversa({ children, className, texto }: { children: ReactNode; className?: string; /** já deixa escrito na caixa de mensagem */ texto?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new CustomEvent("mb:conversa", { detail: texto ? { texto } : undefined }))}>
      {children}
    </button>
  );
}
