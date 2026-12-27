// "esquece que eu gastei 25 no uber" e "esquece o uber de 25": com o valor, ela fala do que anotou, e não do que o app sabe
// dela. Quem acha qual é e pergunta antes de apagar é o commands.ts. Sem o valor ("esquece o uber"), é o sobreMim.ts.
import { fold } from "./text";

const VALOR = /(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: ?(?:reais|real|contos?|pila))?(?![\d%]| ?(?:x|vezes|parcelas|por cento|h|horas?)\b)/;
const PONTA = /^(?:d[eoa]s?|n[oa]s?|em|com|[oa]s?|um|uma|meu|minha|aquel[ea]s?|ess[ea]s?|gastos?|lancamentos?|compras?|anotac(?:ao|oes)|uns|umas|valor|hoje|ontem|agora) | (?:d[eoa]s?|n[oa]s?|em|com|uns|umas|hoje|ontem|agora|ali|la|tambem|ta|viu)$/;

/** `certo`: ela disse que gastou, então é mesmo um gasto. Null: a mensagem é outra coisa. */
export function lerEsqueceGasto(texto: string): { nome: string; valor: number; certo: boolean } | null {
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.!?]+$/, "").trim();
  const m = f.length <= 90 ? f.match(/^(?:(?:pode|por favor|oi|nao|ah|opa)[ ,]+)*esquec(?:e|a|er) (?:de )?(?:(que (?:eu )?(?:ja )?(?:gastei|paguei|comprei|anotei)) )?(.+)$/) : null;
  if (!m || (!m[1] && /^que\b/.test(m[2]))) return null;
  const v = m[2].match(VALOR), valor = v ? Number(v[1].replace(/\.(?=\d{3})/g, "").replace(",", ".")) : 0;
  let nome = v ? m[2].replace(v[0], " ").replace(/\s+/g, " ").trim() : "";
  // outro número, vírgula ou "que": a frase conta mais do que um gasto
  if (!valor || /[\d,;:]|\bque\b/.test(nome)) return null;
  for (let antes = ""; antes !== nome; ) { antes = nome; nome = nome.replace(PONTA, "").trim(); }
  if (nome.length < 2) return null;
  // com o acento que ela pôs: o fold não muda o tamanho
  const i = fold(texto).indexOf(nome);
  return { nome: i < 0 ? nome : texto.slice(i, i + nome.length).toLowerCase(), valor, certo: Boolean(m[1]) };
}
