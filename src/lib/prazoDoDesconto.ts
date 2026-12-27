// "Espere até 5 de fevereiro e pague à vista" só serve se o desconto ainda existir nesse dia. O do IPVA, o do IPTU e o da
// matrícula têm data marcada: o app pergunta qual é, em vez de prometer.
import { fold } from "./text";

const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const COM_DATA = /\b(?:ipva|iptu|licenciamento|rematricula|matricula|anuidade|anualidade|imposto|taxa)\b/;
const ACABA = /\b(?:promocao|liquidacao|black friday|so hoje|desconto (?:so |vale |valendo |vai )*ate)\b/;
/** O desconto desta compra tem dia para acabar? O da loja no Pix, sem ninguém falar em prazo, não. */
export const descontoTemPrazo = (descricao: string, frase: string) => COM_DATA.test(fold(descricao)) || ACABA.test(fold(frase));

const MES_RE = MESES.join("|");
const DIA = String.raw`(?:dia )?(\d{1,2})(?:o|º)?(?: ?/ ?(\d{1,2})(?:/((?:20)?\d\d))?| de (${MES_RE}))?`;
const FIM = String.raw`(?:o )?(?:fim|final) d(?:o mes|este mes|esse mes|e (${MES_RE}))`;
const SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"], SEMANA_RE = String.raw`(${SEMANA.join("|")})(?:[- ]feira)?`;
const COMECO = /^(?:(?:ate|o|a|desconto|do|da|ipva|iptu|vale|valendo|vai|e|eh|so|acho|que|la|pelo|para|pro|no|em|site|boleto|diz|acaba|termina|vence|uns|foi|era)[ ,]+)*/;
const FINAL = /(?:[ ,]+(?:eu|acho|so|parece|ta|viu|mesmo|no maximo))*$/;
const maisDias = (hoje: string, n: number) => new Date(Date.parse(`${hoje}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * O dia de que ela fala. Só o número: o próximo dia com ele. Com o mês: o mais perto, que pode já ter passado ("10/12", dito em
 * 14/12, acabou; "10/02", dito em dezembro, é o que vem). Null: o dia não existe.
 */
function dataDita(dia: number, mes: number | null, hoje: string, anoDito?: string): string | null {
  const [a, m, d] = hoje.split("-").map(Number), alvo = mes ?? (dia >= d ? m : (m % 12) + 1);
  const ano = anoDito ? Number(anoDito) % 100 + 2000 : mes == null ? (alvo < m ? a + 1 : a) : m - alvo >= 6 ? a + 1 : alvo - m >= 10 ? a - 1 : a;
  if (alvo < 1 || alvo > 12 || dia < 1 || dia > new Date(Date.UTC(ano, alvo, 0)).getUTCDate()) return null;
  return `${ano}-${String(alvo).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}
function fimDe(nome: string | undefined, hoje: string): string {
  const [a, m] = hoje.split("-").map(Number), alvo = nome ? MESES.indexOf(nome) + 1 : m, ano = m - alvo >= 6 ? a + 1 : a;
  return `${ano}-${String(alvo).padStart(2, "0")}-${new Date(Date.UTC(ano, alvo, 0)).getUTCDate()}`;
}
const mesDito = (numero?: string, nome?: string) => (numero ? Number(numero) : nome ? MESES.indexOf(nome) + 1 : null);
const proximoDaSemana = (nome: string, hoje: string) => maisDias(hoje, (SEMANA.indexOf(nome) - new Date(`${hoje}T12:00:00Z`).getUTCDay() + 7) % 7);

/** A resposta a "até que dia ele vale?": a data (que pode já ter passado), "acabou" ou "não sei". null: a mensagem é outra coisa. */
export function lerPrazo(texto: string, hoje: string): string | "acabou" | "nao sei" | null {
  const t = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  if (!t || t.length > 60 || t.includes("?")) return null;
  if (/^(?:ainda )?(?:nao sei|sei nao|sei la|nao faco ideia|nao (?:diz|fala))(?: (?:ainda|nao))?$/.test(t)) return "nao sei";
  if (/^(?:o desconto )?(?:ja )?(?:acabou|venceu|passou|nao vale mais|era ate ontem)(?: o desconto)?$/.test(t)) return "acabou";
  const s = t.replace(FINAL, "").replace(COMECO, "");
  if (s === "hoje") return hoje;
  if (s === "amanha") return maisDias(hoje, 1);
  if (s === "ontem") return maisDias(hoje, -1);
  // "30 dias", "mais 10 dias", "daqui a 10 dias"
  const n = s.match(/^(?:mais |daqui a |tenho )?(\d{1,3}) dias$/);
  if (n) return maisDias(hoje, Number(n[1]));
  const f = s.match(new RegExp(`^${FIM}$`)), w = s.match(new RegExp(`^${SEMANA_RE}$`));
  if (f) return fimDe(f[1], hoje);
  if (w) return proximoDaSemana(w[1], hoje);
  const m = s.match(new RegExp(`^${DIA}$`));
  return m ? dataDita(Number(m[1]), mesDito(m[2], m[4]), hoje, m[3]) : null;
}

/** O app perguntou o prazo agora? Um dia solto ("dia 10") só é dele logo em seguida; "o desconto vale até 10/02" é sempre. */
export const PERGUNTA_DO_PRAZO = /Até que dia ele vale\?|mande \*o desconto vale até /;
export const falaDoDesconto = (texto: string) => /\b(?:desconto|promocao)\b/.test(fold(texto));

/** O pedaço da pergunta que é o prazo: "até 20 de janeiro", "até o fim do mês", "só hoje", "só até amanhã". "Até 3x" não é. */
const PRAZO = new RegExp(String.raw`,? *\b(?:(?:so |valendo |vale |valido )*ate (?:o )?(?:(?:${FIM})|(hoje|amanha)|${SEMANA_RE}|${DIA}(?! ?(?:x|vezes|parcelas|%|\d|[.,]\d)))|(so hoje|somente hoje|apenas hoje))\b`);
function acharPrazo(frase: string): RegExpMatchArray | null {
  const m = fold(frase).match(PRAZO);
  // "até 20" solto pode ser outra coisa: o número precisa do "dia" ou do mês
  return m && (m[4] == null || m[5] || m[7] || /\bdia /.test(m[0])) ? m : null;
}
/** "à vista com 3% até 20 de janeiro ou em 3x?": o prazo já veio na pergunta. */
export function prazoNaFrase(frase: string, hoje: string): string | null {
  const m = acharPrazo(frase);
  if (!m) return null;
  if (m[8] || m[2] === "hoje") return hoje;
  if (m[2]) return maisDias(hoje, 1);
  if (m[3]) return proximoDaSemana(m[3], hoje);
  return m[4] ? dataDita(Number(m[4]), mesDito(m[5], m[7]), hoje, m[6]) : fimDe(m[1], hoje);
}
/** A pergunta sem o prazo, para ele não virar nome da compra ("IPVA fim"). O `fold` não muda o tamanho do texto. */
export function semPrazo(frase: string): string {
  const m = acharPrazo(frase);
  return m ? frase.slice(0, m.index) + frase.slice(m.index! + m[0].length) : frase;
}
