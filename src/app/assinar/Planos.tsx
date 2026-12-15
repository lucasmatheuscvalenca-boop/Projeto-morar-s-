"use client";
// A escolha do plano: o anual em destaque, com o preço cheio riscado em cima.
import { useActionState, useState } from "react";
import { pagarAction } from "@/app/acesso-actions";

export function Planos({ mensal, anual, parcelaAnual, desconto, novo }: { mensal: string; anual: string; parcelaAnual: string; desconto: number; novo?: boolean }) {
  const [state, action, pending] = useActionState(pagarAction, undefined);
  const [plano, setPlano] = useState<"anual" | "mensal">("anual");
  return (
    <form action={action} className="s-planos">
      <label className={plano === "anual" ? "s-plano escolhido" : "s-plano"}>
        <input type="radio" name="plano" value="anual" checked={plano === "anual"} onChange={() => setPlano("anual")} />
        {desconto > 0 && <em>{desconto}% de desconto</em>}
        <b>Anual</b>
        <s>12x de R$ {mensal}</s>
        <strong className="s-num">12x de R$ {parcelaAnual}</strong>
        <span>ou R$ {anual} à vista no Pix</span>
      </label>
      <label className={plano === "mensal" ? "s-plano escolhido" : "s-plano"}>
        <input type="radio" name="plano" value="mensal" checked={plano === "mensal"} onChange={() => setPlano("mensal")} />
        <b>Mensal</b>
        <strong className="s-num">R$ {mensal}</strong>
        <span>vale por 30 dias</span>
      </label>
      {state?.erro && <div className="s-erro" role="alert">{state.erro}</div>}
      <button className="s-btn cheio" disabled={pending} style={{ width: "100%" }}>{pending ? "Abrindo o pagamento…" : plano === "anual" ? `Pagar o anual · R$ ${anual}` : `Pagar o mensal · R$ ${mensal}`}</button>
      <p className="miudo">Pix ou cartão, numa página segura do Asaas. {novo ? "Depois do pagamento, conferimos e liberamos o seu acesso." : "Assim que o pagamento cai, seu acesso abre sozinho."}</p>
    </form>
  );
}
