"use client";
import { useActionState, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { conversaAction, desfazerConversaAction, runQuickAction } from "@/app/actions";
import { IconEnviar } from "./icons";
import { ComValores } from "./Valor";

type Conversa = Awaited<ReturnType<typeof conversaAction>>;

const ATALHOS: [string, string][] = [
  ["Gastei", "gastei "],
  ["Paguei", "paguei "],
  ["Recebi", "recebi "],
  ["Guardei", "guardei "],
  ["No cartão", "comprei  no cartão"],
  ["Nada hoje", "nada hoje"],
  ["Resumo", "resumo"],
];

const hora = (iso: string) => {
  const d = new Date(iso);
  const dia = (x: Date) => x.toLocaleDateString("pt-BR", { timeZone: "America/Recife" });
  const h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Recife" });
  return dia(d) === dia(new Date()) ? h : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Recife" })} ${h}`;
};

/** Botão +: conversa com o banqueiro, do mesmo jeito que no WhatsApp. */
export function Lancar({ aberto }: { aberto: boolean }) {
  const [state, action, pending] = useActionState(runQuickAction, { reply: null as string | null, n: 0 });
  const [conversa, setConversa] = useState<Conversa | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [desfazendo, startUndo] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (aberto) conversaAction().then(setConversa).catch(() => setConversa({ mensagens: [], desfazer: null }));
  }, [aberto]);
  useEffect(() => {
    if (!state.n) return;
    form.current?.reset();
    conversaAction()
      .then((c) => {
        setConversa(c);
        setEnviando(null);
      })
      .catch(() => setEnviando(null));
    router.refresh();
  }, [state.n, router]);
  useLayoutEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [conversa, enviando, aberto]);

  function atalho(t: string) {
    const el = input.current;
    if (!el) return;
    el.value = t;
    el.focus();
    const pos = t.includes("  ") ? t.indexOf("  ") + 1 : t.length;
    el.setSelectionRange(pos, pos);
  }

  const msgs = conversa?.mensagens ?? [];
  return (
    <>
      <div className="chat" ref={lista} aria-live="polite">
        {conversa == null && <div className="chat-vazio">Carregando…</div>}
        {conversa && msgs.length === 0 && !enviando && (
          <div className="chat-vazio">Escreva como no WhatsApp: “almocei 32 no japa”, “paguei o telefone”, “recebi 900 do Dr. Silva”, “quanto gastei com mercado?”.</div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`bolha ${m.de === "voce" ? "eu" : "app"}`}>
            <div className="texto">{m.de === "voce" ? m.texto : <ComValores texto={m.texto.replace(/[*_]/g, "")} />}</div>
            <div className="meta">
              {hora(m.at)}
              {m.via === "whatsapp" ? " · WhatsApp" : ""}
              {m.de === "banqueiro" && m.claude ? " · Claude" : ""}
            </div>
          </div>
        ))}
        {enviando && (
          <>
            <div className="bolha eu"><div className="texto">{enviando}</div></div>
            <div className="bolha app digitando"><div className="texto">…</div></div>
          </>
        )}
      </div>

      <div className="atalhos">
        {ATALHOS.map(([rotulo, texto]) => (
          <button type="button" key={rotulo} onClick={() => atalho(texto)}>{rotulo}</button>
        ))}
      </div>
      <form
        ref={form}
        action={action}
        className="composer"
        onSubmit={() => setEnviando(input.current?.value.trim() || null)}
      >
        <input ref={input} className="input" name="texto" placeholder="Escreva como no WhatsApp" autoComplete="off" enterKeyHint="send" aria-label="Mensagem para o banqueiro" required />
        <button className="enviar" disabled={pending} aria-label={pending ? "Enviando" : "Enviar"}>
          <IconEnviar />
        </button>
      </form>
      <div className="conv-pe">
        {conversa?.desfazer ? (
          <button
            type="button"
            className="desfazer"
            disabled={desfazendo}
            onClick={() =>
              startUndo(async () => {
                setConversa(await desfazerConversaAction());
                router.refresh();
              })
            }
          >
            {desfazendo ? "Desfazendo…" : "Desfazer o último"}
          </button>
        ) : (
          <span />
        )}
        <Link href="/novo" className="linkbtn">Formulário completo</Link>
      </div>
    </>
  );
}
