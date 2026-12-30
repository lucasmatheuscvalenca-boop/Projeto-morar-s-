/** O que está fora do formato pedido (o pedaço de JSON Schema que a API usa), ou null se está certo. */
export function foraDoFormato(v: any, f: any, onde = ""): string | null {
  const em = onde ? ` em "${onde}"` : "";
  if (!f || typeof f !== "object") return null;
  if (f.anyOf) return f.anyOf.some((x: any) => !foraDoFormato(v, x, onde)) ? null : `valor que não serve${em}: ${JSON.stringify(v)}`;
  if (f.enum) return f.enum.includes(v) ? null : `valor que não serve${em}: ${JSON.stringify(v)}`;
  if ("const" in f) return f.const === v ? null : `valor que não serve${em}: ${JSON.stringify(v)}`;
  const tipo = v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
  const tipos: string[] = [f.type ?? []].flat();
  if (tipos.length && !tipos.includes(tipo) && !(tipos.includes("integer") && Number.isInteger(v))) return `tipo errado${em}: veio ${tipo}, era ${tipos.join(" ou ")}`;
  if (tipo === "array") { for (const [i, x] of v.entries()) { const e = foraDoFormato(x, f.items, `${onde}[${i}]`); if (e) return e; } return null; }
  if (tipo !== "object") return null;
  for (const k of f.required ?? []) if (!(k in v)) return `falta o campo "${k}"${em}`;
  for (const [k, x] of Object.entries(v)) {
    if (!f.properties?.[k]) { if (f.additionalProperties === false) return `campo que não existe${em}: "${k}"`; continue; }
    const e = foraDoFormato(x, f.properties[k], onde ? `${onde}.${k}` : k);
    if (e) return e;
  }
  return null;
}
