"use client";
// "Um dia com o Meu Banqueiro": a conversa de um dia inteiro passa sozinha, como um vídeo, e recomeça no fim.
// Só anda com a seção na tela; com "reduzir movimento" ligado, fica parada na primeira conversa. Tudo inventado.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Simbolo } from "@/components/Marca";

// "fazendo": o que ele mostra que está fazendo antes de responder (no lugar dos três pontinhos)
type Fala = { de: "eu" | "ele"; tipo?: string; fazendo?: string[]; corpo: ReactNode };
type Momento = { hora: string; titulo: string; sub: string; falas: Fala[] };

const Certo = ({ children }: { children: ReactNode }) => <span className="certo">✓ {children}</span>;

// a mesma conta do resto do site: 1.722 livres em 20 dias, menos o que sai no dia (conferida em tests/site-conta.test.ts)
export const MOMENTOS: Momento[] = [
  {
    hora: "07:40", titulo: "Começar o dia sabendo", sub: "O número do dia, antes do primeiro gasto.",
    falas: [
      { de: "eu", corpo: "quanto dá pra gastar hoje?" },
      { de: "ele", corpo: <>Bom dia! Hoje dá <b>R$ 86,10</b>.<br />Até o fim do mês são <b>R$ 1.722</b> livres.</> },
      { de: "ele", corpo: <>As contas do mês já estão separadas, e os <b>R$ 1.260</b> de guardar{"\u00a0"}também.</> },
    ],
  },
  {
    hora: "12:30", titulo: "Anotar escrevendo", sub: "Uma frase curta já basta.",
    falas: [
      { de: "eu", corpo: "gastei 42 no mercado" },
      { de: "ele", corpo: <><Certo>Anotado</Certo><br />Mercado · <b>R$ 42,00</b><br />Hoje ainda dá <b>R$ 44,10</b></> },
    ],
  },
  {
    hora: "14:10", titulo: "Anotar falando", sub: "Um áudio no meio da correria.",
    falas: [
      { de: "eu", tipo: "audio", corpo: <><span className="tri" /><span className="s-onda">{Array.from({ length: 18 }, (_, i) => <i key={i} />)}</span>0:04</> },
      { de: "ele", fazendo: ["Ouvindo o áudio…", "Anotando…"], corpo: <>Ouvi: “uber, dezoito reais”<br /><Certo>Anotado</Certo><br />Uber · <b>R$ 18,00</b><br />Hoje ainda dá <b>R$ 26,10</b></> },
    ],
  },
  {
    hora: "18:20", titulo: "Mandar a foto", sub: "O comprovante vira lançamento.",
    falas: [
      { de: "eu", tipo: "foto", corpo: <div className="s-nota">FARMÁCIA BOA<u />1x dipirona 9,90<br />1x soro 9,90<u /><b><span>TOTAL</span><span>19,80</span></b></div> },
      { de: "ele", fazendo: ["Lendo a foto…", "Anotando…"], corpo: <><Certo>Anotado</Certo><br />Farmácia · <b>R$ 19,80</b><br />Hoje ainda dá <b>R$ 6,30</b></> },
    ],
  },
  {
    hora: "21:00", titulo: "Fechar o dia", sub: "O que sobrou já entra na conta de amanhã.",
    falas: [
      { de: "eu", corpo: "e amanhã?" },
      { de: "ele", corpo: <>Amanhã dá <b>R$ 86,43</b>.<br />O que sobrou hoje foi dividido pelos dias que faltam.</> },
      { de: "ele", corpo: <>Lembrete: a internet vence amanhã, <b>R$ 99,90</b>.</> },
    ],
  },
];

// O roteiro: cada passo diz quantas falas do momento já apareceram, se ele está "digitando" e quanto dura.
type Passo = { cena: number; falas: number; digitando: boolean; fazendo?: string; dura: number };
const ROTEIRO: Passo[] = MOMENTOS.flatMap((m, cena) => {
  const passos: Passo[] = [{ cena, falas: 0, digitando: false, dura: 650 }];
  m.falas.forEach((f, n) => {
    if (f.de === "ele" && f.fazendo) f.fazendo.forEach((fazendo) => passos.push({ cena, falas: n, digitando: true, fazendo, dura: 950 }));
    else if (f.de === "ele") passos.push({ cena, falas: n, digitando: true, dura: 1050 });
    passos.push({ cena, falas: n + 1, digitando: false, dura: n === m.falas.length - 1 ? 2700 : f.de === "eu" ? 750 : 500 });
  });
  return passos;
});
const PARADO = ROTEIRO.findIndex((p) => p.cena === 0 && p.falas === MOMENTOS[0].falas.length);

export function Dia({ children }: { children?: ReactNode }) {
  const [n, setN] = useState(PARADO);
  const [volta, setVolta] = useState(0);
  const [anda, setAnda] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  // só passa com a seção na tela e a aba aberta
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = caixa.current;
    if (!el) return;
    let naTela = false, comecou = false;
    const ver = () => {
      const liga = naTela && !document.hidden;
      if (liga && !comecou) { comecou = true; setN(0); }
      setAnda(liga);
    };
    const ob = new IntersectionObserver(([e]) => { naTela = e.isIntersecting; ver(); }, { threshold: 0.35 });
    ob.observe(el);
    document.addEventListener("visibilitychange", ver);
    return () => { ob.disconnect(); document.removeEventListener("visibilitychange", ver); };
  }, []);

  useEffect(() => {
    if (!anda) return;
    const t = setTimeout(() => {
      if (n + 1 >= ROTEIRO.length) { setVolta((v) => v + 1); setN(0); } else setN(n + 1);
    }, ROTEIRO[n].dura);
    return () => clearTimeout(t);
  }, [n, anda]);

  const p = ROTEIRO[n];
  const m = MOMENTOS[p.cena];
  return (
    <div className="s-dia" ref={caixa}>
      <div className="s-dia-agora">
        {children}
        <div className="s-dia-texto" key={p.cena} aria-hidden="true">
          <time className="s-num">{m.hora}</time>
          <b>{m.titulo}</b>
          <span>{m.sub}</span>
        </div>
        <div className="s-dia-passo" aria-hidden="true">
          {MOMENTOS.map((x, c) => <i key={x.hora} className={c < p.cena ? "foi" : c === p.cena ? "agora" : undefined} />)}
        </div>
        {/* para quem usa leitor de tela, o dia inteiro em texto, sem depender do movimento */}
        <ul className="s-so-leitor">
          {MOMENTOS.map((x) => <li key={x.hora}>{x.hora}: {x.titulo}. {x.sub}</li>)}
        </ul>
      </div>
      {/* os três aparelhos: o computador e o iPad com o app parado, o celular na frente com a conversa passando */}
      <div className="s-apar" aria-hidden="true">
      <div className="s-note"><div className="tela"><img src="/lp/pc-escuro.jpg" alt="" loading="lazy" decoding="async" /></div></div>
      <div className="s-tab"><img src="/lp/ipad-escuro.jpg" alt="" loading="lazy" decoding="async" /></div>
      <div className="s-fone" aria-hidden="true">
        <div className="tela">
          <div className="s-chat">
            <div className="cab"><Simbolo tamanho={26} /><div>Meu Banqueiro<small>{p.digitando ? "digitando…" : "online"}</small></div><time className="s-num">{m.hora}</time></div>
            <div className="msgs" key={volta}>
              {MOMENTOS.slice(0, p.cena + 1).map((x, c) => (
                <div className="s-cena-dia" key={x.hora}>
                  <div className="s-hora s-num">{x.hora}</div>
                  {x.falas.slice(0, c < p.cena ? x.falas.length : p.falas).map((f, k) => (
                    <div key={k} className={`s-bolha ${f.de}${f.tipo ? " " + f.tipo : ""}`}>{f.corpo}</div>
                  ))}
                  {c === p.cena && p.digitando && (p.fazendo
                    ? <div className="s-bolha ele s-fazendo" key={p.fazendo}>{p.fazendo}</div>
                    : <div className="s-bolha ele s-digita"><i /><i /><i /></div>)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
