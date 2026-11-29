"use client";
import { useEffect, useRef, useState } from "react";
import { fold } from "@/lib/text";

/** Busca e filtros do extrato: esconde as linhas que não batem (a lista vem pronta do servidor). */
export function ExtratoFiltro({ meses, categorias }: { meses: { key: string; nome: string }[]; categorias: string[] }) {
  const [q, setQ] = useState("");
  const [mes, setMes] = useState("");
  const [cat, setCat] = useState("");
  const [tipo, setTipo] = useState<"" | "gasto" | "ganho">("");
  const [info, setInfo] = useState("");
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const termo = fold(q.trim());
    let n = 0;
    let entra = 0;
    let sai = 0;
    document.querySelectorAll<HTMLElement>(".ext-grupo").forEach((g) => {
      let vis = 0;
      g.querySelectorAll<HTMLElement>(".ext-item").forEach((it) => {
        const ok =
          (!termo || (it.dataset.q ?? "").includes(termo)) &&
          (!mes || it.dataset.mes === mes) &&
          (!cat || it.dataset.cat === cat) &&
          (!tipo || it.dataset.tipo === tipo);
        it.hidden = !ok;
        if (ok) {
          vis++;
          n++;
          if (it.dataset.tipo === "ganho") entra += Number(it.dataset.v ?? 0);
          else sai += Number(it.dataset.v ?? 0);
        }
      });
      g.hidden = vis === 0;
    });
    const vazio = document.querySelector<HTMLElement>(".ext-vazio");
    if (vazio) vazio.hidden = n > 0;
    const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    setInfo(`${n} ${n === 1 ? "lançamento" : "lançamentos"}${sai ? ` · gastos ${brl(sai)}` : ""}${entra ? ` · ganhos ${brl(entra)}` : ""}`);
  }, [q, mes, cat, tipo]);

  return (
    <div className="ext-filtro" ref={raiz}>
      <input className="input busca" type="search" placeholder="Buscar: uber, farmácia, Dr. Silva…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar nos lançamentos" />
      <div className="ext-chips">
        <select className="input" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês">
          <option value="">Todos os meses</option>
          {meses.map((m) => <option key={m.key} value={m.key}>{m.nome}</option>)}
        </select>
        <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria">
          <option value="">Todas as categorias</option>
          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <div className="seg-tipo" role="group" aria-label="Tipo">
          {([["", "Tudo"], ["gasto", "Gastos"], ["ganho", "Ganhos"]] as const).map(([v, r]) => (
            <button key={v} type="button" aria-pressed={tipo === v} onClick={() => setTipo(v)}>{r}</button>
          ))}
        </div>
      </div>
      <div className="a-note" aria-live="polite">{info}</div>
    </div>
  );
}
