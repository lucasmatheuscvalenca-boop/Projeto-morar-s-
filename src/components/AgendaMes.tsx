"use client";
// A agenda do mês: no celular, o mês com um ponto de cada cor no dia; no iPad e no computador, o mês cheio com os
// nomes dentro de cada dia. Tocar num dia abre o que tem nele. As linhas do dia vêm prontas da página.
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

export type TipoAgenda = "sai" | "entra" | "comp" | "lemb";
export type MarcaAgenda = { t: TipoAgenda; rot: string };

const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];
const NOMES: Record<TipoAgenda, [string, string]> = { sai: ["conta para pagar", "contas para pagar"], entra: ["valor a receber", "valores a receber"], comp: ["compromisso", "compromissos"], lemb: ["lembrete", "lembretes"] };
const ORDEM: TipoAgenda[] = ["sai", "entra", "comp", "lemb"];

export function AgendaMes(p: {
  /** AAAA-MM */
  mes: string;
  rotuloMes: string;
  hoje: string;
  anterior: string | null;
  proximo: string | null;
  inicial: string;
  marcas: Record<string, MarcaAgenda[]>;
  linhas: Record<string, ReactNode>;
  rotulos: Record<string, string>;
  marcar: ReactNode;
}) {
  const [sel, setSel] = useState(p.inicial);
  // "Marcar" já abre no dia tocado (o que passou fica em hoje)
  const marcar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const campo = marcar.current?.querySelector<HTMLInputElement>('input[name="data"]');
    if (campo) campo.value = sel >= p.hoje ? sel : p.hoje;
  }, [sel, p.hoje]);
  const [y, m] = p.mes.split("-").map(Number);
  const vazios = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const iso = (d: number) => `${p.mes}-${String(d).padStart(2, "0")}`;
  const sobra = (7 - ((vazios + total) % 7)) % 7;
  const oQue = (ms: MarcaAgenda[]) => ORDEM.map((t) => [t, ms.filter((x) => x.t === t).length] as const).filter(([, n]) => n).map(([t, n]) => `${n} ${NOMES[t][n === 1 ? 0 : 1]}`).join(", ");
  return (
    <div className="agm">
      <section className="agm-cal" aria-label={`Agenda de ${p.rotuloMes.toLowerCase()}`}>
        <div className="agm-topo">
          <div className="agm-nav">
            {p.anterior ? <Link href={`/agenda?mes=${p.anterior}`} aria-label="Mês anterior" scroll={false}>‹</Link> : <span aria-hidden="true" className="off">‹</span>}
            <b>{p.rotuloMes}</b>
            {p.proximo ? <Link href={`/agenda?mes=${p.proximo}`} aria-label="Próximo mês" scroll={false}>›</Link> : <span aria-hidden="true" className="off">›</span>}
          </div>
          <div className="agm-leg" aria-hidden="true">
            <span className="sai"><i />pagar</span><span className="entra"><i />receber</span><span className="comp"><i />compromisso</span><span className="lemb"><i />lembrete</span>
          </div>
        </div>
        <div className="agm-grade">
          {SEMANA.map((d, i) => <span className="agm-sem" key={`s${i}`} aria-hidden="true">{d}</span>)}
          {Array.from({ length: vazios }, (_, i) => <span className="agm-c vazio" key={`v${i}`} aria-hidden="true" />)}
          {Array.from({ length: total }, (_, i) => {
            const d = i + 1, dia = iso(d), ms = p.marcas[dia] ?? [];
            const tipos = ORDEM.filter((t) => ms.some((x) => x.t === t));
            return (
              <button type="button" key={dia} className={`agm-c ${dia === p.hoje ? "hoje" : ""} ${dia < p.hoje ? "passou" : ""} ${dia === sel ? "sel" : ""}`} aria-pressed={dia === sel} aria-current={dia === p.hoje ? "date" : undefined}
                aria-label={`Dia ${d}${dia === p.hoje ? ", hoje" : ""}: ${ms.length ? oQue(ms) : "nada marcado"}`} onClick={() => setSel(dia)}>
                <b>{d}</b>
                <span className="agm-pts" aria-hidden="true">{tipos.map((t) => <i key={t} className={t} />)}</span>
                <span className="agm-nomes" aria-hidden="true">
                  {ms.slice(0, ms.length > 3 ? 2 : 3).map((x, k) => <span key={k} className={x.t}>{x.rot}</span>)}
                  {ms.length > 3 && <em>mais {ms.length - 2}</em>}
                </span>
              </button>
            );
          })}
          {Array.from({ length: sobra }, (_, i) => <span className="agm-c vazio" key={`f${i}`} aria-hidden="true" />)}
        </div>
      </section>
      <section className="agm-dia" aria-live="polite">
        <div className="a-h">{p.rotulos[sel] ?? ""}</div>
        {p.linhas[sel] ? <div className="a-tbl num">{p.linhas[sel]}</div> : <div className="agm-nada">Nada marcado neste dia.</div>}
        <div ref={marcar}>{p.marcar}</div>
      </section>
    </div>
  );
}
