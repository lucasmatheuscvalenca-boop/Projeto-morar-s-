import type { ReactNode } from "react";
import type { StatusConta, StatusGanho, StatusMes, TipoGanho } from "@/lib/finance";
import { money } from "@/lib/money";
import { Valor } from "./Valor";

export function M({ v, dash = false, className = "" }: { v: number | null | undefined; dash?: boolean; className?: string }) {
  return <span className={`num ${className}`}><Valor texto={money(v, { dash })} /></span>;
}

type Tone = "good" | "warn" | "bad" | "accent" | "purple" | "";
export function Chip({ tone = "", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`chip ${tone}`}>{children}</span>;
}

export function StatusGanhoChip({ s }: { s: StatusGanho }) {
  return <Chip tone={s === "Recebido" ? "good" : s === "Parcial" ? "warn" : ""}>{s}</Chip>;
}
export function StatusContaChip({ s }: { s: StatusConta }) {
  return <Chip tone={s === "Paga" ? "good" : s === "Vencida" ? "bad" : ""}>{s}</Chip>;
}
export function TipoGanhoChip({ t }: { t: TipoGanho }) {
  const tone: Record<string, Tone> = { Comissão: "accent", Bônus: "good", "Saldo anterior": "purple", Fixo: "", Outro: "" };
  return <Chip tone={tone[t] ?? ""}>{t}</Chip>;
}
export function StatusMesChip({ s, caps = false }: { s: StatusMes; caps?: boolean }) {
  if (s === "finalizado") return <Chip tone="good">{caps ? "MÊS FINALIZADO" : "Finalizado"}</Chip>;
  if (s === "aberto") return <Chip tone="warn">{caps ? "MÊS EM ABERTO" : "Em aberto"}</Chip>;
  return <Chip>{caps ? "A COMEÇAR" : "A começar"}</Chip>;
}

export function Bar({ value, tone = "", mark }: { value: number | null; tone?: "good" | "warn" | ""; mark?: number }) {
  const v = Math.max(0, Math.min(1, value ?? 0));
  return (
    <div className={`bar ${tone}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <span style={{ width: `${v * 100}%` }} />
      {mark != null && <i className="mark" style={{ left: `${Math.min(100, mark * 100)}%` }} />}
    </div>
  );
}

export function Stat({ label, children, hint, tone }: { label: string; children: ReactNode; hint?: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className={`card stat ${tone ?? ""}`}>
      <div className="label">{label}</div>
      <div className="value">{children}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export function Section({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <h2>
        <span>{title}</span>
        {aside && <span className="muted">{aside}</span>}
      </h2>
      {children}
    </section>
  );
}
