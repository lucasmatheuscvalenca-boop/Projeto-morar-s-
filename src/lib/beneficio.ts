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

export const TREZE = "13º salário";
const DE_UMA_VEZ: [RegExp, string][] = [
  [/(?<![\d/]|\bdia )13 ?(?:o\b|[º°])|(?<![\d/]|\bdia )13[. ]+sal(?:ario)?\b|\bdecimo\b(?! (?:dia|andar))|\bgratificacao natalina\b/, TREZE],
  [/\bferias\b/, "Férias"], [/\b(?:plr|ppr|participacao)\b/, "Participação"], [/\brescis(?:ao|oria|orias)\b/, "Rescisão"], [/\babono\b(?! (?:de )?(?:tarifa|anuidade|juros|iof))/, "Abono"],
];
/** O 13º, as férias, a PLR, a rescisão e o abono caem uma vez e não são o salário do mês, mesmo com "salário" no nome. Null: não é um deles. */
export const ganhoDeUmaVez = (texto: string): string | null => DE_UMA_VEZ.find(([re]) => re.test(fold(texto)))?.[1] ?? null;

const UMA_POR_MES = /\b(?:salario|ordenado|pro[- ]?labore|aposentadoria|pensao|bolsa familia|bolsa de estudos?|bpc|loas|inss|alugue(?:l|is))\b/;
/** A renda que, pelo nome, cai uma vez no mês: o mesmo valor dito de novo pode ser o mesmo dinheiro. A faxina, a comissão e o bico, não. */
export const umaVezPorMes = (nome: string): boolean => UMA_POR_MES.test(fold(nome)) || nomeBeneficio(nome) != null || ganhoDeUmaVez(nome) != null;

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
