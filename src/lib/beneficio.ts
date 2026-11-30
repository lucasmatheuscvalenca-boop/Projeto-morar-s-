// VR e VA (vale-refeição e vale-alimentação). Quando vêm em dinheiro, são ganho fixo como o salário:
// dinheiro que entra todo mês, nunca conta nem gasto.
import { fold } from "./text";

export const NOME_VR = "VR (vale-refeição)";
export const NOME_VA = "VA (vale-alimentação)";

const VR = /\b(vr|vale[\s-]*refeicao|vale[\s-]*refeicoes|auxilio[\s-]*refeicao|ticket[\s-]*refeicao)\b/;
const VA = /\b(va|vale[\s-]*alimentacao|auxilio[\s-]*alimentacao|ticket[\s-]*alimentacao|cesta[\s-]*basica)\b/;

/** Numa linha da conversa: "vr 800", "VR: 800", "vale refeição 750 cai dia 1". "va" e "vr" sozinhos só contam antes de um valor. */
export const BENEFICIO_NA_LINHA =
  /\b(vr|va)\b(?=[\s:,-]*(?:em dinheiro[\s:,-]*)?(?:r\$\s*)?\d)|\b(vale|auxilio|ticket)[\s-]*(refeicao|refeicoes|alimentacao)\b/;

/** O nome do benefício ("VR (vale-refeição)"), ou null se o texto não fala de VR/VA. */
export function nomeBeneficio(texto: string): string | null {
  const f = fold(texto);
  if (VR.test(f)) return NOME_VR;
  if (VA.test(f)) return NOME_VA;
  return null;
}

/** "VR (vale-refeição)" -> "VR"; "Salário" -> "salário" (para frases como "Hoje cai o VR"). */
export function nomeCurto(descricao: string): string {
  const s = descricao.replace(/\s*\(.*\)\s*$/, "").trim();
  return /^[A-Z]{2,4}$/.test(s) ? s : s.toLowerCase();
}
