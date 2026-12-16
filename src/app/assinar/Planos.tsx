"use client";
// A escolha do plano: o anual em destaque, com o preço cheio riscado em cima.
import { useActionState, useState } from "react";
import { cancelarRenovacaoAction, pagarAction } from "@/app/acesso-actions";

export function Planos({ mensal, anual, parcelaAnual, desconto, novo, sozinho }: { mensal: string; anual: string; parcelaAnual: string; desconto: number; novo?: boolean; sozinho?: boolean }) {
  const [state, action, pending] = useActionState(pagarAction, undefined);
  const [plano, setPlano] = useState<"anual" | "mensal">("anual");
  const [modo, setModo] = useState<"sozinho" | "avulso">("sozinho");
  const auto = Boolean(sozinho) && plano === "mensal" && modo === "sozinho";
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
        <span>{sozinho ? "renova sozinho no cartão, ou Pix mês a mês" : "vale por 30 dias"}</span>
      </label>
      {sozinho && plano === "mensal" && (
        <fieldset className="s-modos">
          <legend>Como pagar o mensal</legend>
          <label className={modo === "sozinho" ? "s-modo escolhido" : "s-modo"}>
            <input type="radio" name="modo" value="sozinho" checked={modo === "sozinho"} onChange={() => setModo("sozinho")} />
            <span><b>Cartão, renova sozinho</b><small>R$ {mensal} todo mês, sem precisar lembrar. Cancele quando quiser, aqui mesmo.</small></span>
          </label>
          <label className={modo === "avulso" ? "s-modo escolhido" : "s-modo"}>
            <input type="radio" name="modo" value="avulso" checked={modo === "avulso"} onChange={() => setModo("avulso")} />
            <span><b>Pix ou cartão, só este mês</b><small>Vale por 30 dias. No mês que vem você paga de novo.</small></span>
          </label>
        </fieldset>
      )}
      {state?.erro && <div className="s-erro" role="alert">{state.erro}</div>}
      <button className="s-btn cheio" disabled={pending} style={{ width: "100%" }}>{pending ? "Abrindo o pagamento…" : plano === "anual" ? `Pagar o anual · R$ ${anual}` : auto ? `Assinar · R$ ${mensal} por mês` : `Pagar o mensal · R$ ${mensal}`}</button>
      <p className="miudo">{auto ? "Cartão de crédito, numa página segura do Asaas. " : "Pix ou cartão, numa página segura do Asaas. "}{novo ? "Depois do pagamento, conferimos e liberamos o seu acesso." : "Assim que o pagamento cai, seu acesso abre sozinho."}</p>
    </form>
  );
}

/** Quem já renova sozinho no cartão: o botão de cancelar a renovação (pede para confirmar antes). */
export function CancelarRenovacao() {
  const [state, action, pending] = useActionState(cancelarRenovacaoAction, undefined);
  const [certeza, setCerteza] = useState(false);
  if (state?.msg) return <div className="s-ok" role="status">{state.msg}</div>;
  return (
    <form action={action} className="s-planos">
      {state?.erro && <div className="s-erro" role="alert">{state.erro}</div>}
      {certeza ? (
        <>
          <p className="miudo">Você não será mais cobrado e o seu acesso segue até o fim do período já pago. Confirma?</p>
          <button className="s-btn cheio" disabled={pending} style={{ width: "100%" }}>{pending ? "Cancelando…" : "Sim, cancelar a renovação"}</button>
          <button type="button" className="s-btn claro" onClick={() => setCerteza(false)} style={{ width: "100%" }}>Manter como está</button>
        </>
      ) : (
        <button type="button" className="s-btn claro" onClick={() => setCerteza(true)} style={{ width: "100%" }}>Cancelar a renovação automática</button>
      )}
    </form>
  );
}
