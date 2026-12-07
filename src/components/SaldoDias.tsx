"use client";
// Saldo na conta dia a dia até o fim do mês: uma linha, o dia mais apertado marcado e, ao passar o dedo, o dia.
// O desenho tem a largura real da tela (medida na hora): as letras ficam sempre do mesmo tamanho, no celular,
// no iPad e no computador. Os valores de hoje e do fim e as datas ficam fora do desenho, em texto normal.
import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/money";
import { ComValores } from "./Valor";
import type { Projecao } from "@/lib/projecao";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function SaldoDias({ p }: { p: Projecao }) {
  const [sel, setSel] = useState<number | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(340);
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => {
      const w = Math.round(el.clientWidth);
      if (w > 0) setW(w);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 120, ml = 6, mr = 6, mt = 22, mb = 10;
  const vals = p.dias.map((d) => d.saldo);
  const max = Math.max(...vals, 0);
  const min = Math.min(...vals, 0);
  const n = p.dias.length;
  const x = (i: number) => ml + (n === 1 ? 0.5 : i / (n - 1)) * (W - ml - mr);
  const y = (v: number) => mt + (1 - (v - min) / Math.max(1, max - min)) * (H - mt - mb);
  const linha = p.dias.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.saldo).toFixed(1)}`).join(" ");
  const iMenor = p.dias.indexOf(p.menor);
  // o dia mais apertado só ganha rótulo no meio do mês (no começo e no fim, o valor já está em cima)
  const rotMenor = iMenor > 0 && iMenor < n - 1;
  const atual = sel != null ? p.dias[sel] : null;
  const mover = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - ml) / (W - ml - mr)) * (n - 1));
    setSel(Math.max(0, Math.min(n - 1, i)));
  };
  const gastando = p.porDia <= 0 ? "sem gastar mais nada" : p.aperto ? `gastando só o de cada dia (${money(p.porDia)} por dia até o dinheiro cair, dia ${p.aperto.entra})` : `gastando só o livre (${money(p.porDia)} por dia)`;
  return (
    <figure className="grafico-livre saldo-dias" aria-label={`Saldo na conta até o fim do mês: termina com ${money(p.fim.saldo)}; o dia mais apertado é ${ddmm(p.menor.data)} com ${money(p.menor.saldo)}`}>
      <div className="sd-topo num">
        <span className={p.dias[0].saldo < 0 ? "neg" : ""}>{money(p.dias[0].saldo)}<small>hoje</small></span>
        <span className={p.fim.saldo < 0 ? "neg" : ""}>{money(p.fim.saldo)}<small>no fim do mês</small></span>
      </div>
      <div ref={caixa} className="sd-caixa">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setSel(null)}>
          {min < 0 && <line x1={ml} x2={W - mr} y1={y(0)} y2={y(0)} className="sd-zero" />}
          <path d={linha} className="gl-linha" />
          <circle cx={x(iMenor)} cy={y(p.menor.saldo)} r={4} className={`gl-ponto ${p.menor.saldo < 0 ? "neg" : ""}`} />
          {rotMenor && (
            <text x={Math.min(Math.max(x(iMenor), 46), W - 46)} y={Math.max(13, y(p.menor.saldo) - 10)} className="sd-rot" textAnchor="middle">{money(p.menor.saldo)}</text>
          )}
          {atual && (
            <>
              <line x1={x(sel!)} x2={x(sel!)} y1={mt - 6} y2={H - mb} className="sd-mira" />
              <circle cx={x(sel!)} cy={y(atual.saldo)} r={4} className="gl-ponto" />
            </>
          )}
        </svg>
      </div>
      <div className="sd-datas num"><span>{ddmm(p.dias[0].data)}</span><span>{ddmm(p.fim.data)}</span></div>
      <figcaption className="sd-dica" aria-live="polite">
        {atual ? (
          <>
            <b>{ddmm(atual.data)}: <ComValores texto={money(atual.saldo)} /></b>
            {atual.eventos.length ? <> · <ComValores texto={atual.eventos.map((e) => `${e.nome} ${e.valor > 0 ? "+" : "−"}${money(Math.abs(e.valor))}`).join(", ")} /></> : ""}
          </>
        ) : p.negativoEm ? (
          <>Fica negativo no dia {ddmm(p.negativoEm.data)}, mesmo {gastando}.{p.negativoEm.eventos.some((e) => e.valor < 0) ? " Vencem contas antes de o dinheiro entrar." : ""}</>
        ) : (
          <>{gastando[0].toUpperCase() + gastando.slice(1)}. Passe o dedo para ver cada dia.</>
        )}
      </figcaption>
    </figure>
  );
}
