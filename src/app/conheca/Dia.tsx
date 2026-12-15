"use client";
// "Um dia com o Meu Banqueiro": a pessoa escolhe um momento do dia e vê a conversa daquele momento.
// Passa sozinho até alguém tocar; com "reduzir movimento" ligado, fica parado no primeiro. Tudo inventado.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Anel } from "@/components/Marca";

type Momento = { hora: string; titulo: string; sub: string; conversa: ReactNode };

const Certo = ({ children }: { children: ReactNode }) => <span className="certo">✓ {children}</span>;

const MOMENTOS: Momento[] = [
  {
    hora: "07:40", titulo: "Começar o dia sabendo", sub: "O número do dia, antes do primeiro gasto.",
    conversa: (
      <>
        <div className="s-bolha eu">quanto dá pra gastar hoje?</div>
        <div className="s-bolha ele">Bom dia! Hoje dá <b>R$ 84</b>.<br />Até o salário, dia 5, são <b>R$ 1.680</b> livres.</div>
        <div className="s-bolha ele">As contas do mês já estão separadas, e os <b>R$ 590</b> de guardar também.</div>
      </>
    ),
  },
  {
    hora: "12:30", titulo: "Anotar escrevendo", sub: "Uma frase curta já basta.",
    conversa: (
      <>
        <div className="s-bolha eu">gastei 42 no mercado</div>
        <div className="s-bolha ele"><Certo>Anotado</Certo><br />Mercado · <b>R$ 42,00</b><br />Hoje ainda dá <b>R$ 42</b></div>
      </>
    ),
  },
  {
    hora: "14:10", titulo: "Anotar falando", sub: "Um áudio no meio da correria.",
    conversa: (
      <>
        <div className="s-bolha eu audio"><span className="tri" /><span className="s-onda">{Array.from({ length: 18 }, (_, i) => <i key={i} />)}</span>0:04</div>
        <div className="s-bolha ele">Ouvi: “uber, dezoito reais”<br /><Certo>Anotado</Certo><br />Uber · <b>R$ 18,00</b><br />Hoje ainda dá <b>R$ 24</b></div>
      </>
    ),
  },
  {
    hora: "18:20", titulo: "Mandar a foto", sub: "O comprovante vira lançamento.",
    conversa: (
      <>
        <div className="s-bolha eu foto"><div className="s-nota">FARMÁCIA BOA<u />1x dipirona 9,90<br />1x soro 9,90<u /><b><span>TOTAL</span><span>19,80</span></b></div></div>
        <div className="s-bolha ele"><Certo>Anotado</Certo><br />Farmácia · <b>R$ 19,80</b><br />Hoje ainda dá <b>R$ 4,20</b></div>
      </>
    ),
  },
  {
    hora: "21:00", titulo: "Fechar o dia", sub: "O que sobrou já entra na conta de amanhã.",
    conversa: (
      <>
        <div className="s-bolha eu">e amanhã?</div>
        <div className="s-bolha ele">Amanhã dá <b>R$ 84,22</b>.<br />O que sobrou hoje foi dividido pelos dias que faltam.</div>
        <div className="s-bolha ele">Lembrete: a internet vence amanhã, <b>R$ 99,90</b>.</div>
      </>
    ),
  },
];

export function Dia() {
  const [i, setI] = useState(0);
  const [sozinho, setSozinho] = useState(true);
  const caixa = useRef<HTMLDivElement>(null);
  const visivel = useRef(false);

  useEffect(() => {
    if (!sozinho || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = caixa.current;
    if (!el) return;
    const ob = new IntersectionObserver(([e]) => (visivel.current = e.isIntersecting), { threshold: 0.35 });
    ob.observe(el);
    const t = setInterval(() => {
      if (visivel.current && !document.hidden) setI((x) => (x + 1) % MOMENTOS.length);
    }, 5200);
    return () => {
      clearInterval(t);
      ob.disconnect();
    };
  }, [sozinho]);

  const escolher = (n: number) => {
    setSozinho(false);
    setI((n + MOMENTOS.length) % MOMENTOS.length);
    // no celular a fila desliza: o escolhido vem para o meio
    caixa.current?.querySelector<HTMLElement>(`#dia-${n}`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  };
  const m = MOMENTOS[i];
  return (
    <div className="s-dia" ref={caixa}>
      <div className="s-dia-lista" role="tablist" aria-label="Momentos do dia" aria-orientation="vertical"
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          const n = (i + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1) + MOMENTOS.length) % MOMENTOS.length;
          escolher(n);
          (e.currentTarget.children[n] as HTMLElement | undefined)?.focus();
        }}>
        {MOMENTOS.map((x, n) => (
          <button key={x.hora} type="button" role="tab" id={`dia-${n}`} aria-selected={n === i} aria-controls="dia-conversa" tabIndex={n === i ? 0 : -1} className={n === i ? "ligado" : undefined} onClick={() => escolher(n)}>
            <time className="s-num">{x.hora}</time>
            <b>{x.titulo}</b>
            <span>{x.sub}</span>
          </button>
        ))}
      </div>
      <div className="s-fone" id="dia-conversa" role="tabpanel" aria-labelledby={`dia-${i}`}>
        <div className="tela">
          <div className="s-chat">
            <div className="cab"><Anel tamanho={26} /><div>Meu Banqueiro<small>online</small></div><time className="s-num">{m.hora}</time></div>
            <div className="msgs" key={i}>{m.conversa}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
