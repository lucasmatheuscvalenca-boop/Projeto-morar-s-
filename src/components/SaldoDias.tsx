"use client";
// Saldo na conta dia a dia até o fim do mês: uma linha, o dia mais apertado marcado e, ao passar o dedo, o dia.
import { useState } from "react";
import { money } from "@/lib/money";
import type { Projecao } from "@/lib/projecao";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function SaldoDias({ p }: { p: Projecao }) {
  const [sel, setSel] = useState<number | null>(null);
  const W = 340, H = 150, ml = 8, mr = 8, mt = 24, mb = 22;
  const vals = p.dias.map((d) => d.saldo);
  const max = Math.max(...vals, 0);
  const min = Math.min(...vals, 0);
  const n = p.dias.length;
  const x = (i: number) => ml + (n === 1 ? 0.5 : i / (n - 1)) * (W - ml - mr);
  const y = (v: number) => mt + (1 - (v - min) / Math.max(1, max - min)) * (H - mt - mb);
  const linha = p.dias.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.saldo).toFixed(1)}`).join(" ");
  const iMenor = p.dias.indexOf(p.menor);
  const atual = sel != null ? p.dias[sel] : null;
  const mover = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - ml) / (W - ml - mr)) * (n - 1));
    setSel(Math.max(0, Math.min(n - 1, i)));
  };
  return (
    <figure className="grafico-livre saldo-dias" aria-label={`Saldo na conta até o fim do mês: termina com ${money(p.fim.saldo)}; o dia mais apertado é ${ddmm(p.menor.data)} com ${money(p.menor.saldo)}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setSel(null)}>
        {min < 0 && <line x1={ml} x2={W - mr} y1={y(0)} y2={y(0)} className="sd-zero" />}
        <path d={linha} className="gl-linha" />
        <circle cx={x(iMenor)} cy={y(p.menor.saldo)} r={4} className={`gl-ponto ${p.menor.saldo < 0 ? "neg" : ""}`} />
        <text x={Math.min(Math.max(x(iMenor), 40), W - 40)} y={Math.min(H - mb + 14, y(p.menor.saldo) + 18)} className="gl-txt forte" textAnchor="middle">{money(p.menor.saldo)}</text>
        <text x={ml} y={13} className="gl-txt">{money(p.dias[0].saldo)} hoje</text>
        <text x={W - mr} y={13} className="gl-txt" textAnchor="end">{money(p.fim.saldo)} no fim</text>
        <text x={x(0)} y={H - 5} className="gl-txt">{ddmm(p.dias[0].data)}</text>
        <text x={x(n - 1)} y={H - 5} className="gl-txt" textAnchor="end">{ddmm(p.fim.data)}</text>
        {atual && (
          <>
            <line x1={x(sel!)} x2={x(sel!)} y1={mt - 6} y2={H - mb} className="sd-mira" />
            <circle cx={x(sel!)} cy={y(atual.saldo)} r={4} className="gl-ponto" />
          </>
        )}
      </svg>
      <figcaption className="sd-dica" aria-live="polite">
        {atual ? (
          <>
            <b>{ddmm(atual.data)}: {money(atual.saldo)}</b>
            {atual.eventos.length ? ` · ${atual.eventos.map((e) => `${e.nome} ${e.valor > 0 ? "+" : "−"}${money(Math.abs(e.valor))}`).join(", ")}` : ""}
          </>
        ) : p.negativoEm ? (
          <>Fica negativo no dia {ddmm(p.negativoEm.data)} no ritmo de agora ({money(p.porDia)} por dia).</>
        ) : (
          <>No ritmo de agora ({money(p.porDia)} por dia). Passe o dedo para ver cada dia.</>
        )}
      </figcaption>
    </figure>
  );
}
