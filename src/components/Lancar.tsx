"use client";
import { useActionState, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { audioConversaAction, conversaAction, desfazerConversaAction, enviarFilaAction, fotoConversaAction, runQuickAction } from "@/app/actions";
import { comTravaDaFila, gravarFila, lerFila, novoIdFila, type ItemFila } from "./SemInternet";
import { IconCamera, IconEnviar, IconMic, IconParar } from "./icons";
import { ComValores } from "./Valor";
import { MODELO_CADASTRO } from "@/lib/modelo";
import { EVENTO_ANEL } from "./AnelAnimado";
import { MarcaIcon } from "./CatIcon";
import { PEDIDOS } from "@/lib/ajuda";
import { money } from "@/lib/money";
import { fold } from "@/lib/text";
import { detalheRecibo, ROTULO_RECIBO, semLinhasDoRecibo } from "@/lib/reciboTexto";

/** Texto da resposta com os valores escondíveis e os links do próprio app clicáveis. */
function ComLinks({ texto }: { texto: string }) {
  const partes = texto.split(/(https?:\/\/[^\s]+)/g);
  return (
    <>
      {partes.map((p, i) => {
        if (!/^https?:\/\//.test(p)) return <ComValores key={i} texto={p} />;
        let href = p;
        try {
          const u = new URL(p);
          if (u.pathname.startsWith("/relatorio/")) href = u.pathname;
        } catch {}
        return <a key={i} href={href} className="link-conv">{href.startsWith("/") ? "Abrir o relatório" : p}</a>;
      })}
    </>
  );
}

/** Com o cartão na tela, as linhas "Anotado: …", "Paga: …" do texto ficam repetidas: saem da bolha. */
const semAnotado = semLinhasDoRecibo;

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

/** Diminui a foto antes de mandar (o comprovante continua legível e a conta fica mais barata). */
async function reduzirFoto(f: File): Promise<Blob> {
  if (!f.type.startsWith("image/") || f.type === "image/gif") return f;
  try {
    const bmp = await createImageBitmap(f);
    const esc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * esc);
    c.height = Math.round(bmp.height * esc);
    c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok) => c.toBlob((b) => ok(b ?? f), "image/jpeg", 0.85));
  } catch {
    return f;
  }
}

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
  const [, startMidia] = useTransition();
  const [temTexto, setTemTexto] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pedir, setPedir] = useState(false);
  const [busca, setBusca] = useState("");
  const router = useRouter();
  // anotado sem internet: fica guardado no celular e vai sozinho quando a conexão voltar
  const [fila, setFila] = useState<ItemFila[]>([]);
  useEffect(() => {
    setFila(lerFila());
    // uma de cada vez, e só sai da fila depois que o servidor confirmou (se cair no meio, a próxima tentativa não repete)
    const mandar = async () => {
      if (!lerFila().length || !navigator.onLine) return;
      await comTravaDaFila(async () => {
        let c: Conversa | null = null;
        for (let i = 0; i < 200; i++) {
          const item = lerFila()[0];
          if (!item || !navigator.onLine) break;
          try {
            c = await enviarFilaAction({ id: item.id, texto: item.texto });
          } catch {
            break;
          }
          const resto = lerFila().filter((x) => x.id !== item.id);
          gravarFila(resto);
          setFila(resto);
        }
        if (c) {
          setConversa(c);
          router.refresh();
        }
      }).catch(() => {});
    };
    mandar();
    window.addEventListener("online", mandar);
    return () => window.removeEventListener("online", mandar);
  }, [router]);
  const gravador = useRef<MediaRecorder | null>(null);
  const pedacos = useRef<Blob[]>([]);
  const foto = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  // no celular o Enter pula linha (como no WhatsApp); no computador, Enter manda
  const [toque, setToque] = useState(false);
  const lista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (aberto) conversaAction().then(setConversa).catch(() => setConversa({ mensagens: [], desfazer: null, novo: false, clt: false, exemplo: "recebi o salário", deSempre: [], guia: null }));
  }, [aberto]);
  // começou do zero (ou outra tela pediu): busca a conversa de novo
  useEffect(() => {
    const f = () => conversaAction().then(setConversa).catch(() => {});
    window.addEventListener("mb:conversa-recarregar", f);
    return () => window.removeEventListener("mb:conversa-recarregar", f);
  }, []);
  useEffect(() => {
    setToque(window.matchMedia("(pointer: coarse)").matches);
    const f = (e: Event) => {
      // no computador a conversa estava escondida ao lado: ao aparecer, vai para a última mensagem
      window.setTimeout(() => {
        const el = lista.current;
        if (el) el.scrollTop = el.scrollHeight;
      }, 60);
      const texto = (e as CustomEvent<{ texto?: string } | undefined>).detail?.texto;
      if (texto) {
        escrever(texto, false);
        // a conversa pode estar abrindo agora: mede a caixa de novo quando ela aparecer
        window.setTimeout(crescer, 120);
        window.setTimeout(crescer, 450);
      }
    };
    window.addEventListener("mb:conversa", f);
    return () => window.removeEventListener("mb:conversa", f);
  }, []);
  useEffect(() => {
    if (!state.n) return;
    // guardou dinheiro: o anel da marca se completa
    if (state.reply && /^\*?guardad|guardei/i.test(state.reply.trim())) window.dispatchEvent(new CustomEvent(EVENTO_ANEL, { detail: { texto: "Guardado" } }));
    form.current?.reset();
    crescer();
    conversaAction()
      .then((c) => {
        setConversa(c);
        setEnviando(null);
      })
      .catch(() => setEnviando(null));
    router.refresh();
  }, [state.n, router]);
  useEffect(() => {
    if (aberto) requestAnimationFrame(() => crescer());
  }, [aberto]);
  useLayoutEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [conversa, enviando, aberto]);

  function enviarFoto(f: File | undefined) {
    if (!f) return;
    setAviso(null);
    setEnviando(f.type === "application/pdf" ? "PDF" : "Foto");
    startMidia(async () => {
      const fd = new FormData();
      // extrato em arquivo (CSV ou OFX do banco): vai como está
      if (/\.(csv|ofx|txt)$/i.test(f.name) || /^text\//.test(f.type) || /ofx/i.test(f.type)) fd.append("foto", f);
      else {
        const b = await reduzirFoto(f);
        fd.append("foto", new File([b], f.type === "application/pdf" ? "comprovante.pdf" : "comprovante.jpg", { type: f.type === "application/pdf" ? "application/pdf" : b.type || "image/jpeg" }));
      }
      try {
        setConversa(await fotoConversaAction(fd));
        router.refresh();
      } catch {
        setAviso("Não consegui mandar a foto. Tente de novo.");
      }
      setEnviando(null);
      if (foto.current) foto.current.value = "";
    });
  }

  async function microfone() {
    setAviso(null);
    if (gravando) {
      gravador.current?.stop();
      return;
    }
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setAviso("Este navegador não grava áudio. Use o microfone do teclado.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported?.(t)) ?? "";
      const rec = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined);
      pedacos.current = [];
      rec.ondataavailable = (e) => e.data.size && pedacos.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setGravando(false);
        const mime = rec.mimeType || "audio/webm";
        const blob = new Blob(pedacos.current, { type: mime });
        if (blob.size < 800) return;
        setEnviando("Áudio");
        startMidia(async () => {
          const fd = new FormData();
          fd.append("audio", new File([blob], mime.includes("mp4") ? "audio.m4a" : "audio.webm", { type: mime }));
          try {
            const r = await audioConversaAction(fd);
            setConversa((c) => ({ mensagens: r.mensagens, desfazer: r.desfazer, novo: c?.novo ?? false, clt: c?.clt ?? false, exemplo: c?.exemplo ?? "recebi o salário", deSempre: c?.deSempre ?? [], guia: c?.guia ?? null }));
            if (r.erro) setAviso(r.erro);
            router.refresh();
          } catch {
            setAviso("Não consegui mandar o áudio. Tente de novo.");
          }
          setEnviando(null);
        });
      };
      gravador.current = rec;
      rec.start();
      setGravando(true);
    } catch {
      setAviso("Sem acesso ao microfone. Libere nas permissões do navegador.");
    }
  }

  /** A caixa cresce com o texto (até umas 5 linhas) e volta ao tamanho de uma linha depois de mandar. */
  function crescer() {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.value) el.style.height = `${Math.min(el.scrollHeight + 2, 140)}px`;
  }

  function escrever(t: string, focar = true) {
    const el = input.current;
    if (!el) return;
    el.value = t;
    setTemTexto(Boolean(t.trim()));
    crescer();
    if (focar) el.focus();
    const pos = t.includes("  ") ? t.indexOf("  ") + 1 : t.length;
    el.setSelectionRange(pos, pos);
  }
  const atalho = (t: string) => escrever(t);
  // "De sempre": valor de sempre já anota; valor que muda abre a escrita com o número selecionado
  function deSempre(t: string, fixo: boolean) {
    if (fixo) {
      escrever(t, false);
      form.current?.requestSubmit();
      return;
    }
    escrever(t);
    const el = input.current;
    const m = el ? /\d[\d,.]*/.exec(t) : null;
    if (el && m) el.setSelectionRange(m.index, m.index + m[0].length);
  }

  const msgs = conversa?.mensagens ?? [];
  return (
    <>
      {conversa?.guia && (
        <div className="guia" role="status">
          <div className="guia-t"><b>Começo · passo {conversa.guia.n} de {conversa.guia.total}</b><span>{conversa.guia.texto}</span></div>
          <div className="passos-barra"><i style={{ width: `${((conversa.guia.n - 1) / conversa.guia.total) * 100}%` }} /></div>
        </div>
      )}
      <div className="chat" ref={lista} aria-live="polite">
        {conversa == null && <div className="chat-vazio">Carregando…</div>}
        {conversa && msgs.length === 0 && !enviando && !conversa.novo && (
          <div className="chat-vazio">Escreva do seu jeito: “almocei 32 no japa”, “paguei o telefone”, “{conversa.exemplo}”, “quanto gastei com mercado?”.</div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`bolha ${m.de === "voce" ? "eu" : "app"} ${m.recibos?.length ? "com-recibo" : ""}`}>
            {m.recibos?.length ? (
              <div className="recibos">
                {m.recibos.map((r, j) => (
                  <div className={`recibo rc-${r.tipo ?? "gasto"}`} key={j}>
                    {r.tipo === "recebido" ? <span className="cat-ic rc-ic" aria-hidden="true">+</span>
                      : r.tipo === "guardado" ? <span className="cat-ic rc-ic" aria-hidden="true">↑</span>
                      : <MarcaIcon nome={r.conta} cat={r.cat} size={36} />}
                    <div className="rc-meio">
                      <small className="rc-tipo">{ROTULO_RECIBO[r.tipo ?? "gasto"]}</small>
                      <b>{r.conta}</b>
                      <span>{detalheRecibo(r)}</span>
                    </div>
                    <div className="rc-valor num"><ComValores texto={`${r.tipo === "recebido" ? "+" : ""}${money(r.valor)}`} /></div>
                  </div>
                ))}
              </div>
            ) : null}
            {(() => {
              const t = m.de === "voce" ? m.texto : (m.recibos?.length ? semAnotado(m.texto.replace(/[*_]/g, "")) : m.texto.replace(/[*_]/g, ""));
              return t ? <div className="texto">{m.de === "voce" ? t : <ComLinks texto={t} />}</div> : null;
            })()}
            <div className="meta">
              {hora(m.at)}
              {m.via === "whatsapp" ? " · WhatsApp" : ""}
            </div>
          </div>
        ))}
        {conversa?.novo && !enviando && (
          <div className="bolha app boas-vindas">
            <div className="texto">
              <b>Vamos começar?</b> São 4 passos: os extratos, conferir o que se repete, o cartão e quanto tem em cada banco. O primeiro: mande os extratos dos últimos 3 meses de cada banco (PDF ou print) pelo botão da câmera aqui embaixo. Eu leio, monto o que entra e o que sai todo mês e confiro com você.
              {temTexto ? (
                <span className="modelo-dica">Troque os valores do modelo aí embaixo pelos seus e toque na seta. Parcela: “celular 10x de 300” ou “carro 800, faltam 12”. VR em dinheiro: “VR 700 cai dia 3”, com o seu valor e o seu dia.</span>
              ) : (
                <span className="modelo-dica">Se preferir escrever, fale do seu jeito, sem formato: “meu salário é 1.800 e cai dia 5”, “a fatura do cartão tá 650, fecha dia 5 e vence dia 12”.</span>
              )}
            </div>
            {!temTexto && <button type="button" className="usar-modelo" onClick={() => escrever(MODELO_CADASTRO)}>Prefiro uma lista para preencher</button>}
          </div>
        )}
        {fila.map((f, i) => (
          <div key={`fila-${f.id}`} className="bolha eu pendente">
            <div className="texto">{f.texto}</div>
            <div className="meta">sem internet · vai quando a conexão voltar</div>
          </div>
        ))}
        {enviando && (
          <>
            <div className="bolha eu"><div className="texto">{enviando}</div></div>
            <div className="bolha app digitando"><div className="texto">…</div></div>
          </>
        )}
      </div>

      {(conversa?.deSempre?.length ?? 0) > 0 && (
        <div className="atalhos sempre" aria-label="De sempre: anotar com um toque">
          {conversa!.deSempre.map((s) => (
            <button type="button" key={s.rotulo} onClick={() => deSempre(s.texto, s.fixo)} disabled={pending}>{s.rotulo}</button>
          ))}
        </div>
      )}
      <div className="atalhos">
        {ATALHOS.map(([rotulo, texto]) => (
          <button type="button" key={rotulo} onClick={() => atalho(texto)}>{rotulo}</button>
        ))}
      </div>
      {pedir && (
        <div className="pedir" role="dialog" aria-label="O que posso pedir">
          <div className="pedir-topo">
            <input className="input" type="search" placeholder="Buscar: cartão, pix, categoria…" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
            <button type="button" className="linkbtn" onClick={() => { setPedir(false); setBusca(""); }}>Fechar</button>
          </div>
          <div className="pedir-lista">
            {(() => {
              const q = fold(busca).trim();
              const grupos = PEDIDOS.map((g) => ({ ...g, itens: q ? g.itens.filter((x) => fold(x).includes(q) || fold(g.grupo).includes(q)) : g.itens })).filter((g) => g.itens.length);
              if (!grupos.length) return <div className="muted pedir-vazio">Nada com “{busca}”. Escreva do seu jeito: eu tento entender.</div>;
              return grupos.map((g) => (
                <div key={g.grupo} className="pedir-grupo">
                  <div className="pedir-rot">{g.grupo}</div>
                  {g.itens.map((x) => (
                    <button type="button" key={x} onClick={() => { setPedir(false); setBusca(""); escrever(x); }}>{x}</button>
                  ))}
                </div>
              ));
            })()}
          </div>
        </div>
      )}
      {aviso && <div className="notice conv-aviso">{aviso}</div>}
      <form
        ref={form}
        action={action}
        className="composer"
        onSubmit={(e) => {
          const t = input.current?.value.trim() || "";
          if (t && typeof navigator !== "undefined" && !navigator.onLine) {
            e.preventDefault();
            const nova = [...lerFila(), { id: novoIdFila(), texto: t, em: new Date().toISOString() }];
            gravarFila(nova);
            setFila(nova);
            form.current?.reset();
            setTemTexto(false);
            crescer();
            return;
          }
          setEnviando(t || null);
          setTemTexto(false);
        }}
      >
        <button type="button" className="anexar" onClick={() => foto.current?.click()} aria-label="Mandar foto do comprovante" disabled={pending || gravando}>
          <IconCamera />
        </button>
        <input ref={foto} type="file" accept="image/*,application/pdf,.csv,.ofx,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(e) => enviarFoto(e.target.files?.[0])} />
        <textarea
          ref={input}
          className="input"
          name="texto"
          rows={1}
          placeholder={gravando ? "Gravando… toque para parar" : "Escreva do seu jeito"}
          autoComplete="off"
          enterKeyHint={toque ? "enter" : "send"}
          aria-label="Mensagem para o banqueiro"
          required
          maxLength={60000}
          onInput={(e) => {
            setTemTexto(Boolean(e.currentTarget.value.trim()));
            crescer();
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || toque || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (e.currentTarget.value.trim() && !pending) form.current?.requestSubmit();
          }}
          disabled={gravando}
        />
        {temTexto ? (
          <button className="enviar" disabled={pending} aria-label={pending ? "Enviando" : "Enviar"}>
            <IconEnviar />
          </button>
        ) : (
          <button type="button" className={`enviar ${gravando ? "gravando" : ""}`} onClick={microfone} aria-label={gravando ? "Parar e mandar o áudio" : "Gravar áudio"}>
            {gravando ? <IconParar /> : <IconMic />}
          </button>
        )}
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
        <span className="conv-pe-dir">
          <button type="button" className="linkbtn" onClick={() => setPedir((v) => !v)} aria-expanded={pedir}>O que posso pedir</button>
          <Link href="/novo" className="linkbtn">Formulário</Link>
        </span>
      </div>
    </>
  );
}
