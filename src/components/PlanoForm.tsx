"use client";
import { useState } from "react";
import { deleteMetaAction, saveMetaAction } from "@/app/actions";
import { addMonths, monthShort } from "@/lib/dates";
import { money, parseValorCampo } from "@/lib/money";

const fmt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

/** Criar ou editar um plano: quanto quer ter, em quantos meses e quanto já tem. Mostra na hora quanto guardar por mês. */
export function PlanoForm({ plano, mesAtual }: { plano?: { id: number; nome: string; alvo: number; atual: number; meses: number }; mesAtual: string }) {
  const [alvo, setAlvo] = useState(fmt(plano?.alvo));
  const [meses, setMeses] = useState(String(plano?.meses ?? 6));
  const [atual, setAtual] = useState(fmt(plano?.atual));
  const a = parseValorCampo(alvo) ?? 0;
  const j = parseValorCampo(atual) ?? 0;
  const n = Math.max(1, Math.min(120, Number(meses) || 0));
  const porMes = Math.max(0, a - j) / n;
  return (
    <form action={saveMetaAction} className="edit">
      {plano && <input type="hidden" name="id" value={plano.id} />}
      <div className="fields">
        <label className="field full"><span>Nome do plano</span><input className="input" name="nome" defaultValue={plano?.nome} placeholder="Morar só, viagem, reserva…" required /></label>
        <label className="field"><span>Quanto quer ter</span><input className="input" name="alvo" inputMode="decimal" value={alvo} onChange={(e) => setAlvo(e.target.value)} placeholder="20.000" required /></label>
        <label className="field"><span>Em quantos meses</span><input className="input" name="meses" inputMode="numeric" value={meses} onChange={(e) => setMeses(e.target.value.replace(/\D/g, ""))} placeholder="6" required /></label>
        <label className="field full"><span>Quanto já tem guardado para ele</span><input className="input" name="atual" inputMode="decimal" value={atual} onChange={(e) => setAtual(e.target.value)} placeholder="0,00" /></label>
      </div>
      {a > 0 && (
        <div className="plano-calc num">
          {porMes > 0.004 ? <>Guardar <b>{money(porMes)}</b> por mês, até {monthShort(addMonths(mesAtual, n)).toLowerCase()}.</> : <>Já tem o valor todo.</>}
        </div>
      )}
      <div className="btns">
        <button className="btn primary">{plano ? "Salvar" : "Criar plano"}</button>
        {plano && <button className="btn danger" formAction={deleteMetaAction}>Apagar plano</button>}
      </div>
    </form>
  );
}
