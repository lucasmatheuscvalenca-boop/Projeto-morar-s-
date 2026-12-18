"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { desfazerConversaAction, fotoConversaAction, runQuickAction } from "@/app/actions";
import { reduzirFoto } from "@/components/reduzirFoto";

type Recebido = { arquivo: File | null; nota: string; previa: string | null };
type Fase = "lendo" | "vazio" | "contando" | "nota" | "anotando" | "pronto" | "desfeito" | "erro";

const SEGUNDOS = 3;

/** O que o service worker guardou (e apaga em seguida, para não anotar duas vezes). */
async function pegarDoAparelho(): Promise<Recebido | null> {
  if (!("caches" in window)) return null;
  const c = await caches.open("mb-compartilhado");
  const r = await c.match("/compartilhado/arquivo");
  if (!r) return null;
  await c.delete("/compartilhado/arquivo");
  const nota = decodeURIComponent(r.headers.get("X-Nota") ?? "");
  const nome = decodeURIComponent(r.headers.get("X-Nome") ?? "") || "comprovante";
  const tipo = r.headers.get("Content-Type") ?? "";
  const blob = await r.blob();
  const arquivo = blob.size > 0 && tipo !== "text/plain" ? new File([blob], nome, { type: tipo }) : null;
  return { arquivo, nota, previa: arquivo && tipo.startsWith("image/") ? URL.createObjectURL(arquivo) : null };
}

export function Compartilhado() {
  const [fase, setFase] = useState<Fase>("lendo");
  const [rec, setRec] = useState<Recebido | null>(null);
  const [falta, setFalta] = useState(SEGUNDOS);
  const [nota, setNota] = useState("");
  const [resposta, setResposta] = useState<string | null>(null);
  const [desfazer, setDesfazer] = useState<number | null>(null);
  const foi = useRef(false);

  useEffect(() => {
    pegarDoAparelho()
      .then((r) => {
        if (!r || (!r.arquivo && !r.nota)) return setFase("vazio");
        setRec(r);
        setFase("contando");
      })
      .catch(() => setFase("vazio"));
  }, []);

  useEffect(() => {
    if (fase !== "contando") return;
    if (falta <= 0) {
      anotar();
      return;
    }
    const t = setTimeout(() => setFalta((n) => n - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, falta]);

  async function anotar() {
    if (!rec || foi.current) return;
    foi.current = true;
    setFase("anotando");
    const legenda = [nota.trim(), rec.nota.trim()].filter(Boolean).join(" · ").slice(0, 300);
    try {
      let st;
      if (rec.arquivo) {
        const fd = new FormData();
        const leve = await reduzirFoto(rec.arquivo);
        fd.append("foto", leve, rec.arquivo.type.startsWith("image/") ? "comprovante.jpg" : rec.arquivo.name);
        if (legenda) fd.append("legenda", legenda);
        st = await fotoConversaAction(fd);
      } else {
        const fd = new FormData();
        fd.append("texto", legenda);
        await runQuickAction({ reply: null, n: 0 }, fd);
        st = null;
      }
      const ultima = st ? [...st.mensagens].reverse().find((m) => m.de === "banqueiro") : null;
      setResposta(ultima?.texto ?? null);
      setDesfazer(st?.desfazerAcao ?? null);
      setFase("pronto");
    } catch {
      setFase("erro");
    }
  }

  async function desfazerAgora() {
    if (desfazer == null) return;
    await desfazerConversaAction(desfazer).catch(() => null);
    setFase("desfeito");
  }

  if (fase === "lendo") return <p className="muted comp-msg">Abrindo o comprovante…</p>;
  if (fase === "vazio")
    return (
      <div className="comp-tela">
      <section className="comp-cx comp-vazio">
        <p className="comp-tit">Não chegou nenhum comprovante.</p>
        <p className="muted small">É assim que ele chega, direto do app do banco:</p>
        <ol className="comp-jeitos">
          <li><b>Android</b><span className="muted small">Abra o comprovante, toque em <b>Compartilhar</b> e escolha <b>Meu Banqueiro</b>. Se ele não aparece na lista, coloque o app na tela de início pelo Chrome.</span></li>
          <li><b>iPhone</b><span className="muted small">Toque em <b>Compartilhar</b> e escolha <b>Mandar comprovante</b>. Para ligar: <Link href="/ajustes#comprovante">Ajustes → Mandar comprovante</Link>.</span></li>
          <li><b>Computador</b><span className="muted small">Mande a foto ou o PDF na conversa com o seu banqueiro.</span></li>
        </ol>
        <Link href="/" className="btn">Voltar para o Mês</Link>
      </section>
      </div>
    );
  return (
    <section className="comp-cx" aria-live="polite">
      {rec?.previa ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="comp-previa" src={rec.previa} alt="O comprovante compartilhado" />
      ) : rec?.arquivo ? (
        <div className="comp-pdf"><b>PDF</b><span className="muted small">{rec.arquivo.name}</span></div>
      ) : (
        <blockquote className="comp-texto">{rec?.nota}</blockquote>
      )}
      {fase === "contando" && (
        <>
          <p className="comp-conta"><b>Anotando em {falta}…</b></p>
          <div className="comp-btns">
            <button type="button" className="btn" onClick={() => setFase("nota")}>Escrever uma nota</button>
            <button type="button" className="btn primary" onClick={anotar}>Anotar agora</button>
          </div>
          <Link href="/" className="linkbtn small">Cancelar</Link>
        </>
      )}
      {fase === "nota" && (
        <form
          className="comp-nota"
          onSubmit={(e) => {
            e.preventDefault();
            anotar();
          }}
        >
          <label className="field">
            <span>Nota (opcional)</span>
            <input className="input" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="ex.: presente da Ana, dividir com o Bruno" maxLength={200} autoFocus />
          </label>
          <div className="comp-btns">
            <button className="btn primary">Anotar</button>
            <Link href="/" className="btn">Cancelar</Link>
          </div>
        </form>
      )}
      {fase === "anotando" && <p className="muted comp-conta">Lendo o comprovante…</p>}
      {fase === "pronto" && (
        <>
          <div className="reply comp-resp">{(resposta ?? "Anotado.").replace(/[*_]/g, "")}</div>
          <div className="comp-btns">
            <Link href="/" className="btn primary">Ver no Mês</Link>
            {desfazer != null && <button type="button" className="btn" onClick={desfazerAgora}>Desfazer</button>}
          </div>
        </>
      )}
      {fase === "desfeito" && (
        <>
          <p>Desfeito. Nada ficou anotado.</p>
          <Link href="/" className="btn">Voltar para o Mês</Link>
        </>
      )}
      {fase === "erro" && (
        <>
          <p>Não consegui anotar agora. Tente compartilhar de novo daqui a pouco.</p>
          <Link href="/" className="btn">Voltar para o Mês</Link>
        </>
      )}
    </section>
  );
}
