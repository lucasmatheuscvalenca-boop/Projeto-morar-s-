"use client";
import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

/**
 * Folha que sobe de baixo. O gatilho é a própria linha da tabela; o conteúdo
 * (formulários com server actions) vem pronto do servidor. Fecha ao salvar.
 * O conteúdo só é montado no primeiro toque: com 100 lançamentos eram 100 formulários escondidos pesando na tela.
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
  const [montada, setMontada] = useState(false);
  const abrir = () => {
    // já com o conteúdo dentro, para a altura da animação sair certa
    if (!montada) flushSync(() => setMontada(true));
    ref.current?.showModal();
  };
  return (
    <>
      <button type="button" className={className} onClick={abrir} aria-label={rotulo}>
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
          {montada && children}
        </div>
      </dialog>
    </>
  );
}
