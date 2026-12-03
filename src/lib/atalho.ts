// Pagamento por aproximação anotado sozinho: uma automação do iPhone (Atalhos → Automação → Carteira) manda
// o valor e o lugar de cada pagamento com o iPhone ou o relógio para o app, com o link pessoal de cada pessoa.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { ADMIN, listarUsuarios, readDocDe, type Doc } from "./store";

/** O link pessoal: "mb_<pessoa>_<segredo>". Trocar o link invalida o antigo. */
export function novoToken(uid: string): string {
  return `mb_${uid}_${randomBytes(24).toString("base64url")}`;
}

const igual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** De quem é este link (ou null). */
export async function donoDoToken(token: string): Promise<string | null> {
  const m = /^mb_([A-Za-z0-9]+)_[A-Za-z0-9_-]{20,}$/.exec(token.trim());
  if (!m) return null;
  const uid = m[1];
  const validos = [ADMIN, ...(await listarUsuarios()).filter((u) => u.ativo).map((u) => u.id)];
  if (!validos.includes(uid)) return null;
  const d: Doc = await readDocDe(uid);
  return d.atalho?.token && igual(d.atalho.token, token.trim()) ? uid : null;
}

/** "R$ 12,50", "12.50", "-12,50" ou 12.5 → 12.5 */
export function valorDoAtalho(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v !== 0 ? Math.round(Math.abs(v) * 100) / 100 : null;
  if (typeof v !== "string") return null;
  let t = v.replace(/[^\d,.-]/g, "");
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  // "1.090" e "12.500" são milhar (jeito brasileiro); "12.50" é centavo
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  else t = t.replace(/,/g, "");
  const n = Math.abs(Number(t));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}
