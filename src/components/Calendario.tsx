import { daysInMonth, isoDate, monthLabel, parseISO } from "@/lib/dates";

export type MarcaDoDia = { contas: number; compromissos: number; vencida?: boolean };

const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];
const plural = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;

/**
 * O mês em grade (Agenda, no celular): o dia de hoje em destaque e um ponto nos dias que têm
 * conta para pagar ou compromisso. Tocar num dia marcado leva para ele na lista de baixo.
 */
export function Calendario({ mes, hoje, marcas }: { mes: string; hoje: string; marcas: Record<string, MarcaDoDia> }) {
  const { y, m } = parseISO(mes);
  const vazios = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const dias = Array.from({ length: daysInMonth(y, m) }, (_, i) => i + 1);
  const nomeMes = monthLabel(mes).split(" ")[0].toLowerCase();
  return (
    <section className="cal" aria-label={`Calendário de ${monthLabel(mes).toLowerCase()}`}>
      <div className="cal-topo">
        <b>{monthLabel(mes)}</b>
        <span className="cal-leg" aria-hidden="true"><i className="pt conta" /> conta <i className="pt comp" /> compromisso</span>
      </div>
      <div className="cal-grade">
        {SEMANA.map((d, i) => <span className="cal-sem" key={`s${i}`} aria-hidden="true">{d}</span>)}
        {Array.from({ length: vazios }, (_, i) => <span key={`v${i}`} aria-hidden="true" />)}
        {dias.map((d) => {
          const iso = isoDate(y, m, d);
          const marca = marcas[iso];
          const classe = `cal-dia ${iso === hoje ? "hoje" : ""} ${iso < hoje ? "passou" : ""}`;
          const dentro = (
            <>
              <b>{d}</b>
              <span className="cal-pts" aria-hidden="true">
                {marca && marca.contas > 0 && <i className={`pt conta ${marca.vencida ? "venceu" : ""}`} />}
                {marca && marca.compromissos > 0 && <i className="pt comp" />}
              </span>
            </>
          );
          if (!marca) return <span className={classe} key={iso} aria-current={iso === hoje ? "date" : undefined}>{dentro}</span>;
          const oQue = [marca.contas ? plural(marca.contas, marca.vencida ? "conta vencida" : "conta", marca.vencida ? "contas vencidas" : "contas") : "", marca.compromissos ? plural(marca.compromissos, "compromisso", "compromissos") : ""].filter(Boolean).join(" e ");
          return (
            <a className={`${classe} tem`} key={iso} href={marca.vencida ? "#dia-vencidas" : `#dia-${iso}`} aria-current={iso === hoje ? "date" : undefined} aria-label={`${d} de ${nomeMes}: ${oQue}`}>
              {dentro}
            </a>
          );
        })}
      </div>
    </section>
  );
}
