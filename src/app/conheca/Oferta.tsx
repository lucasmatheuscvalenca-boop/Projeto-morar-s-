"use client";
// O bloco do preço no site: o anual em destaque, o mensal sem fidelidade e a garantia de 7 dias.
import Link from "next/link";
import { useState } from "react";

type P = { mensal: string; anual: string; porMes: string; desconto: number; chamar: string };

const INCLUI = ["WhatsApp por texto, áudio e foto", "App no celular e no computador", "Cartões, parcelas e contas do mês", "Boleto com aviso no dia", "À vista ou parcelado, com a sua conta", "Pix pronto para cobrar quem te deve", "Agenda com lembretes por áudio", "Leitura do extrato do banco", "Sem anúncio e sem venda de dados"];

function Fim({ chamar }: { chamar: string }) {
  return (
    <>
      <ul className="s-inclui">{INCLUI.map((t) => <li key={t}>{t}</li>)}</ul>
      <Link href="/comecar" className="s-btn cheio">{chamar}</Link>
      <p className="s-garantia">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.700-7-5.500-7-10V6l7-3zM9 12l2 2 4-4" /></svg>
        <span><b>Garantia de 7 dias.</b> Não gostou, devolvemos o dinheiro.</span>
      </p>
    </>
  );
}

export function Oferta({ mensal, anual, porMes, desconto, chamar }: P) {
  const [plano, setPlano] = useState<"anual" | "mensal">("anual");
  return (
    <div className="s-cartao-preco s-oferta" data-ver>
      <div className="s-troca" role="group" aria-label="Plano">
        <button type="button" aria-pressed={plano === "anual"} onClick={() => setPlano("anual")}>Anual <em>{desconto}% de desconto</em></button>
        <button type="button" aria-pressed={plano === "mensal"} onClick={() => setPlano("mensal")}>Mensal</button>
      </div>
      {plano === "anual" ? (
        <>
          <strong className="s-num">R$&nbsp;{anual}<small> por ano</small></strong>
          <span className="s-sub">Dá <b>R$&nbsp;{porMes} por mês</b>. Em até 12x no cartão ou à vista no Pix.</span>
        </>
      ) : (
        <>
          <strong className="s-num">R$&nbsp;{mensal}<small> por mês</small></strong>
          <span className="s-sub"><b>Sem fidelidade:</b> você cancela quando quiser.</span>
        </>
      )}
      <Fim chamar={chamar} />
    </div>
  );
}
