import type { MonthView } from "@/lib/finance";
import { money, pct } from "@/lib/money";
import { TextBar } from "./TextBar";
import { StatusMesChip } from "./ui";

const MES_CAPS = (label: string) => label.split(" ")[0].toUpperCase();

/** Cabeçalho do mês: NOVEMBRO '26 · dias úteis · status (como a aba da planilha). */
export function CabecalhoMes({ m }: { m: MonthView }) {
  const ano = m.key.slice(2, 4);
  return (
    <header className="mhead">
      <div>
        <div className="mtitle">
          <span>{MES_CAPS(m.label)}</span>
          <small>&apos;{ano}</small>
        </div>
        <div className="msub">
          {m.diasUteis} dias úteis{m.status === "aberto" ? ` · ${m.diasUteisRestantes} ${m.diasUteisRestantes === 1 ? "restante" : "restantes"}` : ""}
        </div>
      </div>
      <StatusMesChip s={m.status} caps />
    </header>
  );
}

/** Quadro de números do mês + barra do guardado. */
export function Painel({ m, metaGuardar }: { m: MonthView; metaGuardar: number }) {
  const guardado = m.guardado ?? 0;
  const guardadoOk = m.guardadoPct != null && m.guardadoPct >= 1;
  return (
    <>
      <div className="kpi">
        <div className="kpi-cell span2">
          <div className="lbl">Gaste como quiser</div>
          <div className={`val num ${m.gasteComoQuiser < 0 ? "txt-bad" : ""}`}>{money(m.gasteComoQuiser)}</div>
          <div className="sub">restante {money(m.restante)} − guardado {money(m.guardado, { dash: true })}</div>
        </div>
        <div className={`kpi-cell ${m.metaBatida ? "is-good" : ""}`}><div className="lbl">Ganhos do mês</div><div className="val num">{money(m.ganhos)}</div></div>
        <div className={`kpi-cell ${m.metaBatida ? "is-good" : ""}`}><div className="lbl">Preciso ganhar</div><div className="val num">{money(m.precisoGanhar)}</div></div>
        <div className="kpi-cell"><div className="lbl">Recebido</div><div className="val num">{money(m.recebido, { dash: true })}</div></div>
        <div className="kpi-cell"><div className="lbl">A receber</div><div className="val num">{money(m.aReceber, { dash: true })}</div></div>
        <div className="kpi-cell"><div className="lbl">Pago</div><div className="val num">{money(m.pago, { dash: true })}</div></div>
        <div className="kpi-cell"><div className="lbl">A pagar</div><div className={`val num ${m.aPagar > 0.004 ? "txt-bad" : ""}`}>{money(m.aPagar, { dash: true })}</div></div>
      </div>
      <div className={`barra ${guardadoOk ? "is-good" : guardado > 0 || m.status !== "futuro" ? "is-bad" : ""}`}>
        <div className="row between small"><span>Guardado este mês {money(m.guardado, { dash: true })}</span><span>meta {pct(metaGuardar)} · {money(m.guardadoPrevisto)}</span></div>
        <div style={{ marginTop: 4 }}><TextBar r={m.guardadoPct} meta sufixo={pct(m.guardadoPct)} /></div>
      </div>
    </>
  );
}
