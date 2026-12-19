"use client";

// Ensina a pôr o app na tela do aparelho, do jeito certo para cada um (iPhone, iPad, Android, computador).
// Onde o navegador deixa, um botão instala com um toque; onde não deixa, mostra os passos com desenhos.
import { useEffect, useState } from "react";
import { ondeEstou, receita, type Desenho, type Receita } from "@/lib/aparelho";

/** guardado quando a pessoa toca em "Agora não" no cartão de pôr o app na tela */
export const GUARDA_INSTALAR = "mb:instalar-depois";
const GUARDA = GUARDA_INSTALAR;
type Pedido = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let pedido: Pedido | null = null;
const ouvintes = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    pedido = e as Pedido;
    ouvintes.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    pedido = null;
    ouvintes.forEach((f) => f());
  });
}

const naTela = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

function useInstalar() {
  const [estado, setEstado] = useState<{ pronto: boolean; instalado: boolean; r: Receita | null; pode: boolean }>({ pronto: false, instalado: false, r: null, pode: false });
  useEffect(() => {
    const ver = (instalou = false) =>
      setEstado((a) => ({ pronto: true, instalado: instalou || a.instalado || naTela(), r: receita(ondeEstou(navigator.userAgent, navigator.maxTouchPoints)), pode: Boolean(pedido) }));
    const f = () => ver();
    const feito = () => ver(true);
    ver();
    ouvintes.add(f);
    window.addEventListener("appinstalled", feito);
    return () => {
      ouvintes.delete(f);
      window.removeEventListener("appinstalled", feito);
    };
  }, []);
  const instalar = async () => {
    const p = pedido;
    if (!p) return;
    await p.prompt();
    const { outcome } = await p.userChoice.catch(() => ({ outcome: "" }));
    pedido = null;
    setEstado((a) => ({ ...a, pode: false, instalado: a.instalado || outcome === "accepted" }));
  };
  return { ...estado, instalar };
}

function Des({ d }: { d: Desenho }) {
  const p = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (d === "compartilhar") return <svg {...p}><path d="M12 15V3.5" /><path d="M8 7l4-4 4 4" /><path d="M8.5 10.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2h-1.5" /></svg>;
  if (d === "mais") return <svg {...p}><rect x="4" y="4" width="16" height="16" rx="4.5" /><path d="M12 8.5v7M8.5 12h7" /></svg>;
  if (d === "pontos") return <svg {...p} strokeWidth={3}><path d="M12 5h.01M12 12h.01M12 19h.01" /></svg>;
  if (d === "tracos") return <svg {...p}><path d="M5 7h14M5 12h14M5 17h14" /></svg>;
  if (d === "instalar") return <svg {...p}><rect x="3" y="4" width="18" height="13" rx="2.5" /><path d="M12 7.5v6M9.5 11l2.5 2.5 2.5-2.5M8.5 20.5h7" /></svg>;
  if (d === "abrir") return <svg {...p}><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></svg>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/icons/icon-192.png?v=4" alt="" width={30} height={30} style={{ borderRadius: 8 }} />;
}

/** Os passos (ou o botão) para o aparelho de quem está vendo. */
export function InstalarApp({ semTitulo = false }: { semTitulo?: boolean }) {
  const { pronto, instalado, r, pode, instalar } = useInstalar();
  if (!pronto || !r) return <div className="inst" aria-hidden style={{ minHeight: 120 }} />;
  if (instalado)
    return (
      <div className="inst">
        <p className="inst-ok">✓ O app já está na tela deste aparelho.</p>
      </div>
    );
  return (
    <div className="inst">
      {!semTitulo && <div className="inst-onde">{r.titulo}</div>}
      {pode && r.botao ? (
        <>
          <button type="button" className="inst-btn" onClick={instalar}>
            <Des d="instalar" /> Instalar o app
          </button>
          <p className="inst-nota">Um toque e o Meu Banqueiro ganha um ícone, igual aos outros aplicativos.</p>
        </>
      ) : (
        <ol className="inst-passos">
          {r.passos.map((x, i) => (
            <li key={i}>
              <span className="inst-des"><Des d={x.desenho} /></span>
              <span>{x.texto}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Na primeira tela do app, para quem ainda está no navegador: um convite curto, que abre os passos. */
export function InstalarAviso() {
  const { pronto, instalado } = useInstalar();
  const [aberto, setAberto] = useState(false);
  const [depois, setDepois] = useState(true);
  useEffect(() => {
    try {
      setDepois(localStorage.getItem(GUARDA) === "1");
    } catch {
      setDepois(false);
    }
  }, []);
  if (!pronto || instalado || depois) return null;
  const fechar = () => {
    try {
      localStorage.setItem(GUARDA, "1");
    } catch {}
    setDepois(true);
  };
  return (
    <section className="inst-aviso" aria-label="Colocar o app na tela">
      <div className="inst-aviso-topo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png?v=4" alt="" width={44} height={44} />
        <div>
          <b>Coloque o Meu Banqueiro na tela</b>
          <span>Abre com um toque, como um aplicativo, e os avisos chegam.</span>
        </div>
      </div>
      {aberto && <InstalarApp />}
      <div className="inst-aviso-botoes">
        {!aberto && <button type="button" className="inst-btn" onClick={() => setAberto(true)}>Ver como</button>}
        <button type="button" className="inst-depois" onClick={fechar}>{aberto ? "Fechar" : "Agora não"}</button>
      </div>
    </section>
  );
}
