"use client";
// O bloco do preço no site: o anual em destaque, o mensal sem fidelidade e a garantia de 7 dias.
import Link from "next/link";
import { useState } from "react";

type P = { mensal: string; anual: string; porMes: string; desconto: number; /** o mensal pode renovar sozinho, para quem escolhe */ renova: boolean };

const INCLUI = ["Conversa no WhatsApp", "App no celular e no\u00a0computador", "Cartões, parcelas e contas", "Boleto com aviso no dia", "Leitura do extrato do banco", "Agenda com lembretes"];

export function Oferta({ mensal, anual, porMes, desconto, renova }: P) {
  const [plano, setPlano] = useState<"anual" | "mensal">("anual");
  return (
    <div className="bq-cartao bq-oferta" data-ver>
      <div className="troca" role="group" aria-label="Plano">
        <button type="button" aria-pressed={plano === "anual"} onClick={() => setPlano("anual")}>Anual <em>{desconto}% de desconto</em></button>
        <button type="button" aria-pressed={plano === "mensal"} onClick={() => setPlano("mensal")}>Mensal</button>
      </div>
      {plano === "anual" ? (
        <>
          <strong className="valor">R$&nbsp;{anual} <small>por&nbsp;ano</small></strong>
          <p>Dá <b>R$&nbsp;{porMes} por mês</b>. Em até 12x no cartão ou à vista no&nbsp;Pix.</p>
        </>
      ) : (
        <>
          <strong className="valor longo">R$&nbsp;{mensal} <small>por&nbsp;mês</small></strong>
          <p>Sem fidelidade: você cancela quando quiser.{renova && <> Renovar sozinho é uma escolha&nbsp;sua.</>}</p>
        </>
      )}
      <ul>{INCLUI.map((t) => <li key={t}>{t}</li>)}</ul>
      <Link href="/comecar" className="bq-bt" data-criar>Criar minha conta</Link>
      <p className="garantia"><b className="bq-junto">Garantia de 7 dias.</b> <span className="bq-junto">Não gostou, devolvemos o dinheiro.</span></p>
    </div>
  );
}
