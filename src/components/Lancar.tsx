"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { recentesAction, runQuickAction, undoQuickAction } from "@/app/actions";
import { ComValores } from "./Valor";

type Recente = Awaited<ReturnType<typeof recentesAction>>[number];

const ATALHOS: [string, string][] = [
  ["Gastei", "gastei "],
  ["Paguei", "paguei "],
  ["Recebi", "recebi "],
  ["Guardei", "guardei "],
  ["No cartão", "comprei  no cartão"],
  ["Nada hoje", "nada hoje"],
];

const quando = (iso: string) => {
  const d = new Date(iso);
  const dia = (x: Date) => x.toLocaleDateString("pt-BR", { timeZone: "America/Recife" });
  const mesmoDia = dia(d) === dia(new Date());
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Recife" });
  return mesmoDia ? `hoje, ${hora}` : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Recife" })}, ${hora}`;
};
const origem = (s: string) => (s === "whatsapp" ? "WhatsApp" : s === "app" ? "app" : s);

/** Conteúdo do botão +: anotar como no WhatsApp, atalhos e últimos lançamentos com desfazer. */
export function Lancar({ aberto }: { aberto: boolean }) {
  const [state, action, pending] = useActionState(runQuickAction, { reply: null as string | null, n: 0 });
  const [recentes, setRecentes] = useState<Recente[] | null>(null);
  const [desfazendo, startUndo] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (aberto) recentesAction().then(setRecentes).catch(() => setRecentes([]));
  }, [aberto, state.n]);
  useEffect(() => {
    if (state.n) {
      form.current?.reset();
      router.refresh();
    }
  }, [state.n, router]);

  function atalho(t: string) {
    const el = input.current;
    if (!el) return;
    el.value = t;
    el.focus();
    const pos = t.includes("  ") ? t.indexOf("  ") + 1 : t.length;
    el.setSelectionRange(pos, pos);
  }
  const ultimo = recentes?.find((r) => !r.undone && r.podeDesfazer);

  return (
    <>
      <form ref={form} action={action} className="stack" style={{ gap: 10 }}>
        <div className="row">
          <input ref={input} className="input grow" name="texto" placeholder="gastei 45,90 no mercado" autoComplete="off" enterKeyHint="send" aria-label="O que anotar" required />
          <button className="btn primary" disabled={pending}>{pending ? "…" : "Anotar"}</button>
        </div>
        <div className="atalhos">
          {ATALHOS.map(([rotulo, texto]) => (
            <button type="button" key={rotulo} onClick={() => atalho(texto)}>{rotulo}</button>
          ))}
        </div>
        {state.reply && <div className="reply"><ComValores texto={state.reply.replace(/[*_]/g, "")} /></div>}
      </form>

      <div className="a-h" style={{ marginTop: 4 }}>Últimos lançamentos</div>
      <div className="a-tbl recentes">
        {recentes == null && <div className="a-tr"><span className="a-note">Carregando…</span></div>}
        {recentes?.length === 0 && <div className="a-tr"><span className="a-note">Nada lançado ainda.</span></div>}
        {recentes?.map((r) => (
          <div className="a-tr" key={r.id}>
            <span className="nome" style={{ textDecoration: r.undone ? "line-through" : undefined }}>
              <ComValores texto={r.summary} />
              <span className="sub">{quando(r.at)} · {origem(r.source)}{r.undone ? " · desfeito" : ""}</span>
            </span>
            {ultimo?.id === r.id ? (
              <button
                type="button"
                className="desfazer"
                disabled={desfazendo}
                onClick={() =>
                  startUndo(async () => {
                    setRecentes(await undoQuickAction());
                    router.refresh();
                  })
                }
              >
                {desfazendo ? "…" : "Desfazer"}
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
      </div>
      <Link href="/novo" className="a-note" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>Formulário completo ›</Link>
    </>
  );
}
