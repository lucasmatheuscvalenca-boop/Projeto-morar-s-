"use client";
/** Abre a janela de imprimir do aparelho: no iPhone e no Mac, "Salvar em PDF" fica nela. */
export function Imprimir({ children }: { children: React.ReactNode }) {
  return (
    <button type="button" className="btn primary" onClick={() => window.print()}>
      {children}
    </button>
  );
}
