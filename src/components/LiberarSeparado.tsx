"use client";
import { useFormStatus } from "react-dom";
import { liberarSeparadoAction } from "@/app/separado-actions";
import { IconCheck } from "./icons";

/** Quando a linha some, o "Liberar" de baixo sobe para o mesmo lugar: o segundo toque seguido não pode cair nele. */
const FOLGA_MS = 1000;
let ultimo = -FOLGA_MS;

function Botao({ para }: { para: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      className={`paguei ${pending ? "on" : ""}`}
      data-reage="alivio"
      aria-label={`Liberar o dinheiro de ${para}`}
      aria-busy={pending || undefined}
      disabled={pending}
      onClick={(e) => {
        const agora = performance.now();
        if (agora - ultimo < FOLGA_MS) return e.preventDefault();
        ultimo = agora;
        navigator.vibrate?.(14);
      }}
    >
      {pending ? <><IconCheck /> Liberado</> : "Liberar"}
    </button>
  );
}
/** O "Liberar" de um separado: marca na hora e fica travado enquanto grava, como o "Paguei". */
export function LiberarSeparado({ para, valor }: { para: string; /** o que ela está vendo: se já mudou, a tela só se atualiza */ valor: number }) {
  return (
    <form action={liberarSeparadoAction}>
      <input type="hidden" name="para" value={para} />
      <input type="hidden" name="valor" value={valor} />
      <Botao para={para} />
    </form>
  );
}
