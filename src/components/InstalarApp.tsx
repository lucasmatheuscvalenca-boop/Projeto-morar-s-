"use client";

// Ensina a pôr o app na tela do aparelho, do jeito certo para cada um (iPhone, iPad, Android, computador).
// Onde o navegador deixa, um botão instala com um toque. No iPhone, no iPad e no Safari do Mac a Apple não deixa
// o site se instalar sozinho: o botão escurece a tela e uma seta aponta onde tocar, com os passos num balão.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { guiaApple, ondeEstou, receita, type Desenho, type Guia, type Lugar, type Onde, type Receita } from "@/lib/aparelho";

/** guardado quando a pessoa toca em "Agora não" no cartão de pôr o app na tela */
export const GUARDA_INSTALAR = "mb:instalar-depois";
/** o lugar da seta que a pessoa achou certo no aparelho dela ("Mostrar outro lugar"), para a próxima vez já abrir nele */
const GUARDA_LUGAR = "mb:instalar-lugar";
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

type Estado = { pronto: boolean; instalado: boolean; r: Receita | null; pode: boolean; o: Onde | null; ua: string; apple: Guia | null };

function useInstalar() {
  const [estado, setEstado] = useState<Estado>({ pronto: false, instalado: false, r: null, pode: false, o: null, ua: "", apple: null });
  useEffect(() => {
    const ver = (instalou = false) =>
      setEstado((a) => {
        const ua = navigator.userAgent;
        const o = ondeEstou(ua, navigator.maxTouchPoints);
        return { pronto: true, instalado: instalou || a.instalado || naTela(), r: receita(o), pode: Boolean(pedido), o, ua, apple: guiaApple(o, ua) };
      });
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
  return <img src="/icons/icon-192.png?v=6" alt="" width={30} height={30} style={{ borderRadius: 8 }} />;
}

/** O que dizer em cada lugar da seta. */
function falaDoLugar(l: Lugar, o: Onde): { titulo: ReactNode; passos: string[]; nota?: string } {
  // o desenho vem antes da palavra e os dois não se separam, para a vírgula nunca começar uma linha
  const compartilhar = (
    <span className="gi-nb">
      <span className="gi-ico">
        <Des d="compartilhar" />
      </span>{" "}
      Compartilhar
    </span>
  );
  const fim = ["Role e toque em “Adicionar à Tela de Início”.", "Toque em “Adicionar”. Pronto!"];
  const sumiu = "Se a barra sumiu, toque no fim da tela que ela volta.";
  if (l === "menu-alto")
    return {
      titulo: "Clique em Arquivo, na barra lá no alto da tela",
      passos: ["Clique em “Adicionar ao Dock…”.", "Clique em “Adicionar”. O Meu Banqueiro fica no Dock, como um aplicativo."],
      nota: "Também dá pelo botão Compartilhar do Safari.",
    };
  if (l === "pontos-baixo")
    return {
      titulo: <>Toque nos três pontinhos <b>⋯</b>{o.navegador === "safari" ? " do Safari" : ""}, aqui embaixo, à&nbsp;direita</>,
      passos: ["Depois, toque em Compartilhar.", ...fim],
      nota: sumiu,
    };
  if (l === "compartilhar-baixo") return { titulo: <>Toque em {compartilhar}, no meio da barra de baixo do Safari</>, passos: fim, nota: sumiu };
  if (o.navegador === "chrome") return { titulo: <>Toque em {compartilhar}, no alto, ao lado do endereço</>, passos: fim };
  // no alto: fala da barra do Safari, para ninguém tocar nos três pontinhos do próprio app, que ficam ali embaixo da seta
  return {
    titulo: <>Toque em {compartilhar}, na barra do Safari lá no alto, à&nbsp;direita</>,
    passos: fim,
    nota: "Se não aparecer, toque antes nos três pontinhos ⋯ do Safari, ao lado do endereço.",
  };
}

/** A tela escurecida com a seta pulando em cima do botão do navegador e um balão com os passos. */
function SetaInstalar({ guia, o, fechar }: { guia: Guia; o: Onde; fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(() => {
    try {
      const salvo = localStorage.getItem(GUARDA_LUGAR) as Lugar | null;
      const k = salvo ? guia.lugares.indexOf(salvo) : -1;
      return k >= 0 ? k : 0;
    } catch {
      return 0;
    }
  });
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const lugar = guia.lugares[i];
  const fala = falaDoLugar(lugar, o);
  const outro = () => {
    const k = (i + 1) % guia.lugares.length;
    setI(k);
    try {
      localStorage.setItem(GUARDA_LUGAR, guia.lugares[k]);
    } catch {}
  };
  return (
    <dialog
      ref={ref}
      className="gi"
      data-lugar={lugar}
      aria-label="Onde tocar para instalar"
      style={{ ["--gi-dir" as string]: `${guia.direita}px` }}
      onClose={fechar}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <svg className="gi-seta" viewBox="0 0 40 52" width="40" height="52" aria-hidden>
        <path d="M20 3v38M6 29l14 17 14-17" fill="none" stroke="rgba(0,0,0,.35)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M20 3v38M6 29l14 17 14-17" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="gi-bal" role="document">
        <b className="gi-tit">{fala.titulo}</b>
        <ol>
          {fala.passos.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
        {fala.nota && <p className="gi-nota">{fala.nota}</p>}
        <div className="gi-botoes">
          {guia.lugares.length > 1 && (
            <button type="button" className="gi-outro" onClick={outro}>
              Não achou aí? Mostrar outro lugar
            </button>
          )}
          <button type="button" className="gi-ok" onClick={() => ref.current?.close()}>
            Entendi
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Abre a seta (no iPhone, conta se o aparelho está deitado na hora do toque). */
function useSeta(o: Onde | null, ua: string) {
  const [guia, setGuia] = useState<Guia | null>(null);
  const abrir = () => {
    if (!o) return;
    const deitado = o.aparelho === "iphone" && window.matchMedia("(orientation: landscape)").matches;
    setGuia(guiaApple(o, ua, deitado));
  };
  const el = guia && o ? <SetaInstalar guia={guia} o={o} fechar={() => setGuia(null)} /> : null;
  return { abrir, el };
}

/** Os passos (ou o botão) para o aparelho de quem está vendo. `semBotao`: o botão já está à mostra do lado de fora. */
export function InstalarApp({ semTitulo = false, semBotao = false }: { semTitulo?: boolean; semBotao?: boolean }) {
  const { pronto, instalado, r, pode, instalar, o, ua, apple } = useInstalar();
  const seta = useSeta(o, ua);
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
          {!semBotao && (
            <button type="button" className="inst-btn" onClick={instalar}>
              <Des d="instalar" /> Instalar o app
            </button>
          )}
          <p className="inst-nota">Um toque e o Meu Banqueiro ganha um ícone, igual aos outros aplicativos.</p>
        </>
      ) : apple ? (
        <>
          <button type="button" className="inst-btn" onClick={seta.abrir}>
            <Des d="instalar" /> {apple.botao}
          </button>
          <p className="inst-nota">{o?.mac ? "Um clique e eu mostro onde clicar. São só mais dois." : "Um toque e eu mostro onde tocar. São só mais três."}</p>
          {seta.el}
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

/**
 * O botão principal: instala de verdade onde o navegador deixa (Android, computador), mostra a seta no iPhone, iPad e
 * Mac, e nos outros abre os passos (seNao). Antes de saber o aparelho, mostra "Ver como" (o mesmo do servidor).
 * `curto`: numa linha só ("Instalar", sem o desenho); o leitor de tela continua ouvindo o nome inteiro.
 */
export function BotaoInstalar({ className = "inst-btn", seNao, curto = false, aberto, controla }: { className?: string; seNao: () => void; curto?: boolean; /** os passos estão abertos (e em qual id) */ aberto?: boolean; controla?: string }) {
  const { pronto, r, pode, instalar, o, ua, apple } = useInstalar();
  const seta = useSeta(o, ua);
  if (pronto && pode && r?.botao)
    return (
      <button type="button" className={className} onClick={instalar} aria-label={curto ? "Instalar o app" : undefined}>
        {curto ? "Instalar" : <><Des d="instalar" /> Instalar o app</>}
      </button>
    );
  if (pronto && apple)
    return (
      <>
        <button type="button" className={className} onClick={seta.abrir} aria-label={curto ? apple.botao : undefined}>
          {curto ? apple.botao.replace(/ o app$/, "") : <><Des d="instalar" /> {apple.botao}</>}
        </button>
        {seta.el}
      </>
    );
  return (
    <button type="button" className={className} onClick={seNao} aria-label={curto ? "Ver como pôr o app na tela" : undefined} aria-expanded={aberto} aria-controls={controla}>
      Ver como
    </button>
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
        <img src="/icons/icon-192.png?v=6" alt="" width={44} height={44} />
        <div>
          <b>Coloque o Meu Banqueiro na tela</b>
          <span>Abre com um toque, como um aplicativo, e os avisos chegam.</span>
        </div>
      </div>
      {aberto && <InstalarApp />}
      <div className="inst-aviso-botoes">
        {/* onde dá, o botão já instala (Android, computador) ou mostra a seta (Apple); nos outros, "Ver como" abre os passos */}
        {!aberto && <BotaoInstalar seNao={() => setAberto(true)} />}
        <button type="button" className="inst-depois" onClick={fechar}>{aberto ? "Fechar" : "Agora não"}</button>
      </div>
    </section>
  );
}
