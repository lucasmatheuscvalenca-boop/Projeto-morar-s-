"use client";
import { reduzirFoto } from "./reduzirFoto";
import { useActionState, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { audioConversaAction, conversaAction, desfazerConversaAction, enviarFilaAction, fimDosArquivosAction, fotoConversaAction, runQuickAction } from "@/app/actions";
import { comTravaDaFila, gravarFila, lerFila, novoIdFila, type ItemFila } from "./SemInternet";
import { IconCamera, IconChevR, IconEnviar, IconMic, IconParar } from "./icons";
import { ComValores } from "./Valor";
import { MODELO_CADASTRO } from "@/lib/modelo";
import { EVENTO_COMEMORA } from "./Comemora";
import { PEDIDOS } from "@/lib/ajuda";
import { fold } from "@/lib/text";
import { partesDaResposta } from "@/lib/cartaoConversa";
import { apagarRascunho, guardarRascunho, jaChegou, lerRascunho } from "@/lib/rascunho";
import { reacaoDaResposta } from "@/lib/reacaoCarinha";
import { marcarEstado, reagir } from "./Carinha";
import { BotoesConversa, CartaoAnotados, CartaoComeco, CartaoDeGastar, CartaoDica, CartaoDoConsultor, CartaoDoCoordenador, CartaoDaCobranca, CartaoExplica, CartaoRitmo, ConviteConversa, LinhaLivre } from "./ConversaCartoes";
import { PEDE_TUDO } from "@/lib/descobrir";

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

type Conversa = Awaited<ReturnType<typeof conversaAction>>;

/** O dia (AAAA-MM-DD) no horário do app: o cartão dos gastos diz "hoje" e "ontem". */
const diaRecife = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Recife" });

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
const hora = (iso: string) => {
  const d = new Date(iso);
  const dia = (x: Date) => x.toLocaleDateString("pt-BR", { timeZone: "America/Recife" });
  const h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Recife" });
  return dia(d) === dia(new Date()) ? h : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Recife" })} ${h}`;
};

/** O que cabe num envio só (o servidor recusa acima de 4,5 MB). */
const LIMITE_ARQUIVO = 4.3 * 1024 * 1024;
/** Quantos arquivos o app manda ler ao mesmo tempo. */
const AO_MESMO_TEMPO = 5;

/** Botão +: conversa com o banqueiro, do mesmo jeito que no WhatsApp. */
export function Lancar({ aberto }: { aberto: boolean }) {
  const [state, action, pending] = useActionState(runQuickAction, { reply: null as string | null, n: 0 });
  const [conversa, setConversa] = useState<Conversa | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [desfazendo, startUndo] = useTransition();
  const [, startMidia] = useTransition();
  const [temTexto, setTemTexto] = useState(false);
  const [gravando, setGravando] = useState(false);
  // a carinha: atenta enquanto espera a resposta, lendo a foto, ouvindo o áudio; e reage ao que voltou
  const [lendo, setLendo] = useState(false);
  const pediu = useRef(false);
  const ultimaResposta = useRef<string | null | undefined>(undefined);
  useEffect(() => marcarEstado("ouvindo", gravando), [gravando]);
  useEffect(() => marcarEstado("lendo", lendo), [lendo]);
  useEffect(() => marcarEstado("atenta", Boolean(enviando) && !lendo), [enviando, lendo]);
  useEffect(
    () => () => {
      marcarEstado("ouvindo", false);
      marcarEstado("lendo", false);
      marcarEstado("atenta", false);
    },
    [],
  );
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
          pediu.current = true;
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
  /** Vai para a última mensagem. Conversa vazia (o convite, o começo): fica no topo, para o título aparecer em tela baixa. */
  function rolarAoFim() {
    const el = lista.current;
    if (el) el.scrollTop = el.querySelector(".cc-convite, .cc-comeco.sozinho") ? 0 : el.scrollHeight;
  }

  useEffect(() => {
    if (aberto) conversaAction().then(setConversa).catch(() => setConversa({ mensagens: [], desfazer: null, desfazerAcao: null, desfeitas: [], novo: false, clt: false, exemplo: "recebi o salário", deSempre: [], guia: null, mesesExtrato: "" }));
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
      window.setTimeout(rolarAoFim, 60);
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
  // a tela recarregou antes da resposta (versão nova do app, internet): o que foi mandado e não chegou volta para a caixa
  const devolvido = useRef(false);
  useEffect(() => {
    if (!conversa || devolvido.current) return;
    devolvido.current = true;
    const r = lerRascunho<string>("conversa");
    if (!r) return;
    apagarRascunho("conversa");
    if (typeof r.dados !== "string" || jaChegou(r.dados, r.em, conversa.mensagens) || input.current?.value.trim()) return;
    escrever(r.dados, false);
    setAviso("Sua mensagem não chegou. Ela está aqui embaixo: é só mandar de novo.");
  }, [conversa]);
  useEffect(() => {
    if (!state.n) return;
    apagarRascunho("conversa");
    // guardou dinheiro: o anel da marca se completa
    if (state.reply && /^\*?guardad|guardei/i.test(state.reply.trim())) window.dispatchEvent(new CustomEvent(EVENTO_COMEMORA, { detail: { texto: "Guardado" } }));
    form.current?.reset();
    crescer();
    conversaAction()
      .then((c) => {
        pediu.current = true;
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
    rolarAoFim();
  }, [conversa, enviando, aberto]);
  // chegou resposta nova para o que a pessoa mandou: a carinha reage (só a do que foi mandado agora, não a do histórico)
  useEffect(() => {
    if (!conversa) return;
    const ultima = [...conversa.mensagens].reverse().find((m) => m.de === "banqueiro");
    const at = ultima?.at ?? null;
    if (pediu.current && ultimaResposta.current !== undefined && ultima && at !== ultimaResposta.current) {
      const r = reacaoDaResposta(ultima);
      if (r) reagir(r);
    }
    pediu.current = false;
    ultimaResposta.current = at;
  }, [conversa]);
  // a fileira de atalhos rola para o lado: a borda que esconde mais atalhos fica esmaecida (o atalho cortado não fica
  // parecendo o fim); com o mouse, a rodinha rola a fileira
  const trilho = useRef<HTMLDivElement>(null);
  const nSempre = conversa?.deSempre?.length ?? 0;
  useEffect(() => {
    const el = trilho.current;
    if (!el) return;
    const marcar = () => {
      el.toggleAttribute("data-mais-esq", el.scrollLeft > 2);
      el.toggleAttribute("data-mais-dir", el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    const roda = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    };
    marcar();
    el.addEventListener("scroll", marcar, { passive: true });
    el.addEventListener("wheel", roda, { passive: false });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(marcar);
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", marcar);
      el.removeEventListener("wheel", roda);
      ro?.disconnect();
    };
  }, [nSempre, aberto]);

  /** O Desfazer do cartão: desfaz o que aquele cartão anotou (o servidor confere que ainda é o último). */
  const desfazerCartao = (acao: number) =>
    startUndo(async () => {
      setConversa(await desfazerConversaAction(acao));
      reagir("pisca");
      router.refresh();
    });

  /** Uma foto ou vários arquivos (os extratos do ano e a fatura): vários vão juntos, alguns ao mesmo tempo. */
  function enviarArquivos(lista: File[]) {
    if (!lista.length) return;
    setAviso(null);
    setLendo(true);
    startMidia(async () => {
      const falhou: string[] = [];
      const varios = lista.length > 1;
      let prontos = 0;
      const andamento = () => setEnviando(prontos ? `${lista.length} arquivos · ${prontos} ${prontos === 1 ? "pronto" : "prontos"}` : `${lista.length} arquivos`);
      const mandarUm = async (f: File) => {
        const pdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
        const imagem = f.type.startsWith("image/");
        if (!varios) setEnviando(pdf ? "PDF" : imagem ? "Foto" : "Arquivo");
        try {
          // PDF, planilha, CSV e OFX vão como estão; a foto vai menor
          const b = imagem ? await reduzirFoto(f) : f;
          // o servidor não recebe mais que isso de uma vez
          if (b.size > LIMITE_ARQUIVO) {
            falhou.push(`${varios ? f.name : "Este arquivo"} é grande demais para mandar por aqui (o limite é 4 MB). Mande pelo WhatsApp, ou um print das páginas.`);
            return;
          }
          const fd = new FormData();
          fd.append("foto", imagem ? new File([b], "comprovante.jpg", { type: b.type || "image/jpeg" }) : f);
          if (varios) {
            const r = await fetch("/api/arquivo", { method: "POST", body: fd });
            if (r.status === 403) { location.href = "/acesso"; return; }
            if (!r.ok) throw new Error(String(r.status));
            // cada resposta aparece assim que o arquivo dela termina
            await conversaAction().then(setConversa).catch(() => undefined);
          } else setConversa(await fotoConversaAction(fd));
          pediu.current = true;
        } catch {
          falhou.push(imagem ? "Não consegui mandar a foto. Tente de novo." : `Não consegui mandar ${varios ? f.name : "o arquivo"}. Tente de novo.`);
        }
        prontos++;
        if (varios) andamento();
      };
      if (varios) {
        andamento();
        const fila = [...lista];
        await Promise.all(Array.from({ length: Math.min(AO_MESMO_TEMPO, lista.length) }, async () => { for (let f = fila.shift(); f; f = fila.shift()) await mandarUm(f); }));
        // a próxima pergunta do começo sai depois do último
        await fimDosArquivosAction().then(setConversa).catch(() => undefined);
      } else await mandarUm(lista[0]);
      // deu certo ou não, a conversa sai do "lendo" (antes, uma foto que não abria deixava o "Foto…" parado)
      if (falhou.length) setAviso(falhou.join(" "));
      setLendo(false);
      setEnviando(null);
      if (foto.current) foto.current.value = "";
      router.refresh();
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
            pediu.current = true;
            setConversa((c) => ({ mensagens: r.mensagens, desfazer: r.desfazer, desfazerAcao: r.desfazerAcao, desfeitas: r.desfeitas, novo: c?.novo ?? false, clt: c?.clt ?? false, exemplo: c?.exemplo ?? "recebi o salário", deSempre: c?.deSempre ?? [], guia: c?.guia ?? null, mesesExtrato: c?.mesesExtrato ?? "" }));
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
  const agora = new Date();
  const hoje = diaRecife(agora);
  const ontem = diaRecife(new Date(agora.getTime() - 86_400_000));
  const meta = (m: (typeof msgs)[number]) => (
    <div className="meta">
      {hora(m.at)}
      {m.via === "whatsapp" ? " · WhatsApp" : ""}
    </div>
  );
  return (
    <>
      {conversa?.guia && (
        <div className="guia" role="status">
          <div className="guia-t"><b>Seu começo · {conversa.guia.feitos} de {conversa.guia.total}</b><span>Agora: {conversa.guia.texto.toLowerCase()}</span></div>
          <div className="passos-barra"><i style={{ width: `${(conversa.guia.feitos / conversa.guia.total) * 100}%` }} /></div>
        </div>
      )}
      <div className="chat" ref={lista} aria-live="polite">
        {conversa == null && <div className="chat-vazio">Carregando…</div>}
        {conversa && msgs.length === 0 && !enviando && !conversa.novo && !fila.length && (
          <ConviteConversa escrever={(t) => escrever(t)} foto={() => foto.current?.click()} />
        )}
        {msgs.map((m, i) => {
          if (m.de === "voce")
            return (
              <div key={i} className="bolha eu">
                <div className="texto">{m.texto}</div>
                {meta(m)}
              </div>
            );
          // a resposta do banqueiro: o que tem cartão vira cartão; o texto que sobra continua na bolha
          const p = partesDaResposta(m);
          const acao = p.acao;
          const desfazer =
            acao == null ? undefined
            : conversa?.desfeitas?.includes(acao) ? ({ estado: "feito" } as const)
            : conversa?.desfazerAcao === acao ? ({ estado: "pode", ocupado: desfazendo, fazer: () => desfazerCartao(acao) } as const)
            : undefined;
          // os botões de resposta rápida só valem na última mensagem
          // "Ver tudo que eu faço" abre a lista do "O que posso pedir"; os outros mandam o próprio texto
          const botoes = p.botoes?.length && i === msgs.length - 1 && !enviando ? <BotoesConversa botoes={p.botoes} ocupado={pending} tocar={(t) => { if (t === PEDE_TUDO) { setPedir(true); return; } escrever(t, false); form.current?.requestSubmit(); }} /> : null;
          if (p.explica)
            return (
              <div key={i} className="cc-msg">
                <CartaoExplica e={p.explica} escrever={(t) => escrever(t)} />
                {p.resto && <div className="bolha app"><div className="texto"><ComLinks texto={p.resto} /></div></div>}
                {botoes}
                {meta(m)}
              </div>
            );
          if (p.cobranca)
            return (
              <div key={i} className="cc-msg">
                {p.resto && <div className="bolha app"><div className="texto"><ComLinks texto={p.resto} /></div></div>}
                <CartaoDaCobranca k={p.cobranca} />
                {meta(m)}
              </div>
            );
          if (p.coordenador)
            return (
              <div key={i} className="cc-msg">
                {p.antes && <div className="bolha app"><div className="texto"><ComLinks texto={p.antes} /></div></div>}
                <CartaoDoCoordenador k={p.coordenador} />
                {p.resto && <div className="bolha app"><div className="texto"><ComLinks texto={p.resto} /></div></div>}
                {botoes}
                {meta(m)}
              </div>
            );
          if (p.consultor)
            return (
              <div key={i} className="cc-msg">
                <CartaoDoConsultor k={p.consultor} />
                {p.resto && <div className="bolha app"><div className="texto"><ComLinks texto={p.resto} /></div></div>}
                {botoes}
                {meta(m)}
              </div>
            );
          // a resposta com botões vai no jeito de cartão: o texto no balão e os botões embaixo dele, na largura toda
          if (!p.gastar && !p.recibos && !p.ritmo && !p.dica && !botoes)
            return (
              <div key={i} className="bolha app">
                {p.resto ? <div className="texto"><ComLinks texto={p.resto} /></div> : null}
                {p.livre && <LinhaLivre livre={p.livre} />}
                {desfazer?.estado === "pode" && (
                  <button type="button" className="cc-desf so-texto" onClick={desfazer.fazer} disabled={desfazer.ocupado}>
                    {desfazer.ocupado ? "Desfazendo…" : "Desfazer"}
                  </button>
                )}
                {meta(m)}
              </div>
            );
          return (
            <div key={i} className="cc-msg">
              {p.antes && <div className="bolha app"><div className="texto"><ComLinks texto={p.antes} /></div></div>}
              {p.gastar && <CartaoDeGastar c={p.gastar} />}
              {p.recibos && <CartaoAnotados recibos={p.recibos} livre={p.livre} hoje={hoje} ontem={ontem} desfazer={desfazer} dica={p.dica} />}
              {p.ritmo && <CartaoRitmo r={p.ritmo} />}
              {p.resto && <div className="bolha app"><div className="texto"><ComLinks texto={p.resto} /></div></div>}
              {!p.recibos && p.livre && <LinhaLivre livre={p.livre} />}
              {!p.recibos && p.dica && <CartaoDica d={p.dica} />}
              {botoes}
              {meta(m)}
            </div>
          );
        })}
        {conversa?.novo && !enviando && (
          <CartaoComeco sozinho={msgs.length === 0 && !fila.length}>
            <div className="texto">
              <b>Vamos começar?</b> Me envie o extrato do banco {conversa.mesesExtrato ? `de ${conversa.mesesExtrato}` : "dos 3 últimos meses"}. Se tiver as faturas do cartão desses mesmos meses, envie também. Se quiser, pode mandar até o ano inteiro: quanto mais meses, melhor. É pelo botão da câmera aqui embaixo: PDF, CSV ou print, tudo de uma vez. Eu leio, monto o seu mês e só confiro algumas coisas com você.
              {temTexto ? (
                <span className="modelo-dica">Troque os valores do modelo aí embaixo pelos seus e toque na seta. Parcela: “celular 10x de 300” ou “carro 800, faltam 12”. VR em dinheiro: “VR 700 cai dia 3”, com o seu valor e o seu dia.</span>
              ) : (
                <span className="modelo-dica">Se preferir escrever, fale do seu jeito, sem formato: “meu salário é 1.800 e cai dia 5”, “a fatura do cartão tá 650, fecha dia 5 e vence dia 12”.</span>
              )}
            </div>
            {!temTexto && <button type="button" className="usar-modelo" onClick={() => escrever(MODELO_CADASTRO)}>Prefiro uma lista para preencher</button>}
          </CartaoComeco>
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

      {/* uma fileira só, que rola para o lado: o que posso pedir, os de sempre, os atalhos e o formulário */}
      <div className="cc-atalhos-caixa">
      <div className="cc-atalhos" ref={trilho} role="group" aria-label="Atalhos">
        <button type="button" className="cc-chip outro" onClick={() => setPedir((v) => !v)} aria-expanded={pedir}>O que posso pedir</button>
        {(conversa?.deSempre ?? []).map((s) => (
          <button type="button" className="cc-chip sempre" key={s.rotulo} onClick={() => deSempre(s.texto, s.fixo)} disabled={pending} title="De sempre: anota com um toque">{s.rotulo}</button>
        ))}
        {ATALHOS.map(([rotulo, texto]) => (
          <button type="button" className="cc-chip" key={rotulo} onClick={() => atalho(texto)}>{rotulo}</button>
        ))}
        {/* na folha, fecha a conversa para o formulário aparecer */}
        <Link href="/novo" className="cc-chip outro" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>Formulário</Link>
      </div>
      {/* tem mais atalhos à direita: a seta mostra (e rola a fileira) */}
      <button type="button" className="cc-mais" aria-label="Mais atalhos" tabIndex={-1} onClick={() => trilho.current?.scrollBy({ left: trilho.current.clientWidth * 0.7, behavior: "smooth" })}>
        <IconChevR />
      </button>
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
          if (t) guardarRascunho("conversa", t);
          setAviso(null);
          setEnviando(t || null);
          setTemTexto(false);
        }}
      >
        <button type="button" className="anexar" onClick={() => foto.current?.click()} aria-label="Mandar foto do comprovante" disabled={pending || gravando}>
          <IconCamera />
        </button>
        <input ref={foto} type="file" accept="image/*,application/pdf,.csv,.ofx,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple hidden onChange={(e) => enviarArquivos([...(e.target.files ?? [])])} />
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
    </>
  );
}
