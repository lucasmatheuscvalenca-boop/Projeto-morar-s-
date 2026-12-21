"use client";
// A escolha do plano: o anual em destaque, com o preço cheio riscado em cima.
import { useActionState, useState } from "react";
import { cancelarRenovacaoAction, pagarAction } from "@/app/acesso-actions";

export function Planos({ mensal, anual, parcelaAnual, desconto, novo, sozinho, pix }: { mensal: string; anual: string; parcelaAnual: string; desconto: number; novo?: boolean; sozinho?: boolean; pix?: boolean }) {
  const [state, action, pending] = useActionState(pagarAction, undefined);
  const [plano, setPlano] = useState<"anual" | "mensal">("anual");
  const [modo, setModo] = useState<"pix" | "sozinho" | "avulso">(pix ? "pix" : "sozinho");
  const auto = Boolean(sozinho) && plano === "mensal" && modo === "sozinho";
  const noPix = Boolean(pix) && plano === "mensal" && modo === "pix";
  return (
    <form action={action} className="s-planos">
      {/* a escolha vai em campos escondidos: depois de um erro o navegador desmarca as bolinhas, e a segunda tentativa não pode trocar de plano */}
      <input type="hidden" name="plano" value={plano} />
      <input type="hidden" name="modo" value={noPix ? "pix" : auto ? "sozinho" : "avulso"} />
      <label className={plano === "anual" ? "s-plano escolhido" : "s-plano"}>
        <input type="radio" name="plano_v" value="anual" checked={plano === "anual"} onChange={() => setPlano("anual")} />
        {desconto > 0 && <em>{desconto}% de desconto</em>}
        <b>Anual</b>
        <s>12x de R$&nbsp;{mensal}</s>
        <strong className="s-num">12x de R$&nbsp;{parcelaAnual}</strong>
        <span>ou R$&nbsp;{anual} à vista no Pix</span>
      </label>
      <label className={plano === "mensal" ? "s-plano escolhido" : "s-plano"}>
        <input type="radio" name="plano_v" value="mensal" checked={plano === "mensal"} onChange={() => setPlano("mensal")} />
        <b>Mensal</b>
        <strong className="s-num">R$&nbsp;{mensal}</strong>
        <span>{pix ? "renova sozinho no Pix" + (sozinho ? " ou no cartão" : "") : sozinho ? "renova sozinho no cartão, ou Pix mês a mês" : "vale por 30 dias"}</span>
      </label>
      {(sozinho || pix) && plano === "mensal" && (
        <fieldset className="s-modos">
          <legend>Como pagar o mensal</legend>
          {pix && (
            <label className={modo === "pix" ? "s-modo escolhido" : "s-modo"}>
              <input type="radio" name="modo_v" value="pix" checked={modo === "pix"} onChange={() => setModo("pix")} />
              <span><b>Pix, renova sozinho</b><small>Pague o primeiro mês por Pix e ative o Pix Automático no app do seu banco. Cancele quando quiser.</small></span>
            </label>
          )}
          {sozinho && (
          <label className={modo === "sozinho" ? "s-modo escolhido" : "s-modo"}>
            <input type="radio" name="modo_v" value="sozinho" checked={modo === "sozinho"} onChange={() => setModo("sozinho")} />
            <span><b>Cartão, renova sozinho</b><small>R$&nbsp;{mensal} todo mês, sem precisar lembrar. Cancele quando quiser, aqui mesmo.</small></span>
          </label>
          )}
          <label className={modo === "avulso" ? "s-modo escolhido" : "s-modo"}>
            <input type="radio" name="modo_v" value="avulso" checked={modo === "avulso"} onChange={() => setModo("avulso")} />
            <span><b>Pix ou cartão, só este mês</b><small>Vale por 30 dias. No mês que vem você paga de novo.</small></span>
          </label>
        </fieldset>
      )}
      {noPix && (
        <label className="s-campo" style={{ marginTop: 4 }}>
          Seu CPF
          <input name="cpf" inputMode="numeric" autoComplete="off" required minLength={11} maxLength={14} placeholder="000.000.000-00" />
          <small>O banco exige para o Pix Automático. Vai só para o Asaas; o app não guarda.</small>
        </label>
      )}
      {state?.erro && <div className="s-erro" role="alert">{state.erro}</div>}
      <button className="s-btn cheio" disabled={pending} style={{ width: "100%" }}>{pending ? "Abrindo o pagamento…" : plano === "anual" ? `Pagar o anual · R$\u00A0${anual}` : noPix ? `Assinar por Pix · R$\u00A0${mensal}` : auto ? `Assinar · R$\u00A0${mensal} por mês` : `Pagar o mensal · R$\u00A0${mensal}`}</button>
      <p className="miudo">{noPix ? "Pix, numa página segura do Asaas. " : auto ? "Cartão de crédito, numa página segura do Asaas. " : "Pix ou cartão, numa página segura do Asaas. "}{novo ? "Depois do pagamento, conferimos e liberamos o seu acesso." : "Assim que o pagamento cai, seu acesso abre sozinho."}</p>
    </form>
  );
}

/** Quem já renova sozinho: o botão de cancelar a renovação (pede para confirmar antes). */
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
