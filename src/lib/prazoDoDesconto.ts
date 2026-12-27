// "Espere até 5 de fevereiro e pague à vista" só serve se o desconto ainda existir nesse dia. O do IPVA, o do IPTU e o da
// matrícula têm data marcada: o app pergunta qual é, em vez de prometer.
import { fold } from "./text";

const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const COM_DATA = /\b(?:ipva|iptu|licenciamento|rematricula|matricula|anuidade|anualidade|imposto|taxa)\b/;
const ACABA = /\b(?:promocao|liquidacao|black friday|so hoje|desconto (?:so |vale |valendo |vai )*ate)\b/;
/** O desconto desta compra tem dia para acabar? O da loja no Pix, sem ninguém falar em prazo, não. */
export const descontoTemPrazo = (descricao: string, frase: string) => COM_DATA.test(fold(descricao)) || ACABA.test(fold(frase));

const DIA = String.raw`(?:dia )?(\d{1,2})(?:o|º)?(?: ?/ ?(\d{1,2})(?:/(?:20)?\d\d)?| de (${MESES.join("|")}))?`;
const FIM = String.raw`(?:o )?(?:fim|final) d(?:o mes|e (${MESES.join("|")}))`;
const COMECO = /^(?:(?:ate|o|a|desconto|do|da|ipva|iptu|vale|valendo|vai|e|eh|so|acho|que|la|pelo|para|pro|no|em|site|boleto|diz|acaba|termina|vence|uns)[ ,]+)*/;
const FINAL = /(?:[ ,]+(?:eu|acho|so|parece|ta|viu|mesmo|no maximo))*$/;

/** O próximo dia que tem esse número (e esse mês, se foi dito). null: o dia não existe. */
function proximo(dia: number, mes: number | null, hoje: string): string | null {
  const [a, m, d] = hoje.split("-").map(Number);
  const alvo = mes ?? (dia >= d ? m : (m % 12) + 1), ano = alvo < m || (alvo === m && dia < d) ? a + 1 : a;
  if (alvo < 1 || alvo > 12 || dia < 1 || dia > new Date(Date.UTC(ano, alvo, 0)).getUTCDate()) return null;
  return `${ano}-${String(alvo).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}
function fimDe(nome: string | undefined, hoje: string): string {
  const [a, m] = hoje.split("-").map(Number), alvo = nome ? MESES.indexOf(nome) + 1 : m, ano = alvo < m ? a + 1 : a;
  return `${ano}-${String(alvo).padStart(2, "0")}-${new Date(Date.UTC(ano, alvo, 0)).getUTCDate()}`;
}
const mesDito = (numero?: string, nome?: string) => (numero ? Number(numero) : nome ? MESES.indexOf(nome) + 1 : null);

/** A resposta a "até que dia ele vale?": a data, "acabou" ou "não sei". null: a mensagem é outra coisa. */
export function lerPrazo(texto: string, hoje: string): string | "acabou" | "nao sei" | null {
  const t = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  if (!t || t.length > 60 || t.includes("?")) return null;
  if (/^(?:ainda )?(?:nao sei|sei nao|sei la|nao faco ideia|nao (?:diz|fala))(?: (?:ainda|nao))?$/.test(t)) return "nao sei";
  if (/^(?:o desconto )?(?:ja )?(?:acabou|venceu|passou|nao vale mais|era ate ontem)$/.test(t)) return "acabou";
  const s = t.replace(FINAL, "").replace(COMECO, "");
  if (s === "hoje") return hoje;
  if (s === "amanha") return new Date(Date.parse(`${hoje}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const f = s.match(new RegExp(`^${FIM}$`));
  if (f) return fimDe(f[1], hoje);
  const m = s.match(new RegExp(`^${DIA}$`));
  return m ? proximo(Number(m[1]), mesDito(m[2], m[3]), hoje) : null;
}
/** "à vista com 3% até 20 de janeiro ou em 3x?": o prazo já veio na pergunta. "Até 3x" não é data. */
export function prazoNaFrase(frase: string, hoje: string): string | null {
  const m = fold(frase).replace(/\s+/g, " ").match(new RegExp(String.raw`\bate (?:o )?${DIA}(?! ?(?:x|vezes|parcelas|%|\d|[.,]\d))`));
  return m && (m[2] || m[3] || /\bate (?:o )?dia /.test(m[0])) ? proximo(Number(m[1]), mesDito(m[2], m[3]), hoje) : null;
}
