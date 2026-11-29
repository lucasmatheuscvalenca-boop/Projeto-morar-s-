// Barras feitas de texto, iguais às da planilha: ███░░░│
export function barraMeta(r: number | null | undefined, n = 20, extra = 0.25): string {
  const x = Math.max(0, r ?? 0);
  const f = Math.round(Math.min(1 + extra, x) * n);
  return "█".repeat(Math.min(f, n)) + "░".repeat(Math.max(0, n - f)) + "│" + "█".repeat(Math.max(0, f - n));
}

export function barra(r: number | null | undefined, n = 16): string {
  const f = Math.round(Math.min(1, Math.max(0, r ?? 0)) * n);
  return "█".repeat(f) + "░".repeat(n - f);
}
