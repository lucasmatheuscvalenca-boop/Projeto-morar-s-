"use client";

/**
 * O "Excluir" das folhas de edição. Com `aviso`, pergunta antes de apagar: é o caso da compra no cartão
 * paga na fatura de outro mês, que, apagada, muda o livre daquele mês (e não o do mês em que se está olhando).
 */
export function BotaoExcluir({ formAction, aviso }: { formAction: (fd: FormData) => void | Promise<void>; aviso?: string | null }) {
  return (
    <button
      className="btn danger"
      data-reage="pisca"
      formAction={formAction}
      onClick={(e) => {
        if (aviso && !window.confirm(aviso)) e.preventDefault();
      }}
    >
      Excluir
    </button>
  );
}
