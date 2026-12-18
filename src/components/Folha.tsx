"use client";
import { useRef, type ReactNode } from "react";

/**
 * Folha que sobe de baixo. O gatilho é a própria linha da tabela; o conteúdo
 * (formulários com server actions) vem pronto do servidor. Fecha ao salvar.
 */
export function Folha({
  titulo,
  gatilho,
  className,
  children,
  rotulo,
  classeFolha,
}: {
  titulo: string;
  gatilho: ReactNode;
  className?: string;
  children: ReactNode;
  rotulo?: string;
  /** uma classe a mais na folha (a explicação de um número usa "explica": letra de texto, não a do número) */
  classeFolha?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()} aria-label={rotulo}>
        {gatilho}
      </button>
      <dialog
        ref={ref}
        className={classeFolha ? `folha ${classeFolha}` : "folha"}
        aria-label={titulo}
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
        onSubmit={(e) => {
          // formulários que mostram o resultado na própria folha (ex.: conferir o saldo) mantêm ela aberta
          if ((e.target as HTMLElement).closest("[data-manter]")) return;
          setTimeout(() => ref.current?.close(), 0);
        }}
      >
        <div className="folha-corpo">
          <div className="folha-grab" />
          <div className="folha-topo">
            <b>{titulo}</b>
            <button type="button" className="folha-x" onClick={() => ref.current?.close()} aria-label="Fechar">
              ×
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
