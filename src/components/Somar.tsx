"use client";
// Somar selecionados: liga o modo, toca nos lançamentos e a soma aparece embaixo (nada muda nos dados).
import { useCallback, useEffect, useState } from "react";
import { money } from "@/lib/money";

type Soma = { n: number; gastos: number; ganhos: number };
const ZERO: Soma = { n: 0, gastos: 0, ganhos: 0 };

export function Somar({ alvo, item, rotulo = "Somar" }: { /** onde estão os lançamentos */ alvo: string; /** cada lançamento (com data-v e data-tipo) */ item: string; /** o que vai escrito no botão */ rotulo?: string }) {
  const [on, setOn] = useState(false);
  const [soma, setSoma] = useState<Soma>(ZERO);

  const caixa = useCallback(() => document.querySelector<HTMLElement>(alvo), [alvo]);
  const recalcular = useCallback(() => {
    const box = caixa();
    if (!box) return;
    const s = { ...ZERO };
    box.querySelectorAll<HTMLElement>(`${item}.somado`).forEach((el) => {
      const v = Number(el.dataset.v);
      if (!Number.isFinite(v)) return;
      s.n += 1;
      if (el.dataset.tipo === "ganho") s.ganhos += v;
      else s.gastos += v;
    });
    setSoma(s);
  }, [caixa, item]);
  const limpar = useCallback(() => {
    caixa()?.querySelectorAll(".somado").forEach((el) => el.classList.remove("somado"));
    setSoma(ZERO);
  }, [caixa]);

  useEffect(() => {
    const box = caixa();
    if (!box) return;
    box.classList.toggle("somando", on);
    if (!on) {
      limpar();
      return;
    }
    // no modo de somar, o toque escolhe o lançamento (não abre, não marca como pago)
    const clique = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>(item);
      if (!el || !box.contains(el) || el.dataset.v == null) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.toggle("somado");
      recalcular();
    };
    box.addEventListener("click", clique, true);
    return () => box.removeEventListener("click", clique, true);
  }, [on, caixa, item, limpar, recalcular]);

  return (
    <>
      <button type="button" className={`btn-somar ${on ? "on" : ""}`} onClick={() => setOn((v) => !v)} aria-pressed={on}>
        {on ? "Somando" : rotulo}
      </button>
      {on && (
        <div className="somar-barra" role="status">
          <span className="somar-t">
            {soma.n ? (
              <>
                <b>{soma.n} {soma.n === 1 ? "item" : "itens"}</b>
                {soma.gastos > 0 && <span className="num"> · {money(soma.gastos)}</span>}
                {soma.ganhos > 0 && <span className="num pos"> · +{money(soma.ganhos)}</span>}
              </>
            ) : (
              "Toque nos lançamentos para somar"
            )}
          </span>
          {soma.n > 0 && <button type="button" className="linkbtn" onClick={limpar}>Limpar</button>}
          <button type="button" className="btn small primary" onClick={() => setOn(false)}>Pronto</button>
        </div>
      )}
    </>
  );
}
