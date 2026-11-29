/** Barra de texto como na planilha (███░░░│), com a parte vazia mais clara. */
export function TextBar({ r, n = 20, meta = false, sufixo }: { r: number | null | undefined; n?: number; meta?: boolean; sufixo?: string }) {
  const x = Math.max(0, r ?? 0);
  const f = Math.round(Math.min(meta ? 1.25 : 1, x) * n);
  return (
    <span className="mono tb">
      <span>{"█".repeat(Math.min(f, n))}</span>
      <span className="tb-vazio">{"░".repeat(Math.max(0, n - f))}</span>
      {meta && <span>│{"█".repeat(Math.max(0, f - n))}</span>}
      {sufixo && <span className="tb-suf"> {sufixo}</span>}
    </span>
  );
}
