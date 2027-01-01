// "aluguel 900 dia 5 / luz 180 dia 10 paga / escola 450 dia 12", de quem ainda não tem a Luz cadastrada: o aluguel e a escola viram contas de todo mês, e a luz
// entra só como paga. A resposta diz isso, e a frase que põe a luz todo mês. Ela vale a partir do mês seguinte ao pagamento: a deste mês já saiu, e a conta
// cadastrada desde agora ficaria em aberto com o dinheiro dela já gasto.
import { comArtigo } from "./coordenador";
import { emReais } from "./conversaLivre";
import { addMonths, monthKeyOf, monthName } from "./dates";
import type { Recurring } from "./finance";
import type { Intent } from "./parser";
import { fold } from "./text";

const PAGA = /\b(?:pag[ao]s?|paguei|quitad[ao]s?)\b|[✅✔]/;
const nomeDoMes = (k: string) => monthName(k).split(" ")[0].toLowerCase();

export function soComoPaga(texto: string, intents: Intent[], contas: Pick<Recurring, "conta">[], hoje: string): string {
  const novas = intents.flatMap((i) => (i.kind === "contaFixa" ? [fold(i.conta).trim()] : []));
  if (!novas.length) return "";
  const mesDeHoje = monthKeyOf(hoje), linhas = texto.split("\n").map(fold), nomes = intents.flatMap((i) => (i.kind === "contaFixa" ? [i.conta] : i.kind === "gasto" || i.kind === "pagar" ? [i.descricao] : [])).map((n) => fold(n).trim());
  const onde = (l: string, nome: string) => l.search(new RegExp(`\\b${nome.replace(/[^a-z0-9 ]/g, ".")}\\b`));
  /** o pedaço da linha que fala dela: com as contas separadas por vírgula, vai até o nome da próxima */
  const pedaco = (l: string, nome: string) => {
    const em = onde(l, nome), outras = nomes.filter((n) => n !== nome).map((n) => onde(l, n)).filter((x) => x >= 0);
    return em < 0 ? "" : outras.length ? l.slice(em, Math.min(...outras.filter((x) => x > em), l.length)) : l;
  };
  const soltas = intents.flatMap((i) => {
    if ((i.kind !== "gasto" && i.kind !== "pagar") || i.valor == null || !i.data) return [];
    const nome = fold(i.descricao).trim(), dela = linhas.map((l) => pedaco(l, nome)).find((l) => PAGA.test(l));
    if (!dela || novas.includes(nome) || contas.some((c) => fold(c.conta).trim() === nome)) return [];
    // "contas de janeiro:", em cima: a de janeiro já saiu, mesmo que o dia 10 tenha caído em dezembro
    const dia = Number(dela.match(/\bdia (\d{1,2})\b/)?.[1]), mes = monthKeyOf(i.data), desde = addMonths(linhas.some((l) => l.includes(fold(nomeDoMes(mesDeHoje)))) ? mesDeHoje : mes, 1);
    return [{ nome: i.descricao, mes, frase: `${nome} ${emReais(i.valor)} ${dia >= 1 && dia <= 31 ? `todo dia ${dia}` : "todo mês"}${desde > mesDeHoje ? ` a partir de ${nomeDoMes(desde)}` : ""}` }];
  });
  if (!soltas.length) return "";
  const [um] = soltas, varias = soltas.length > 1, deOutro = !varias && um.mes !== mesDeHoje ? `, em ${nomeDoMes(um.mes)}` : "";
  const comNome = (x: string) => comArtigo(x).replace(/^([ao]s?) .*/, (_, a: string) => `${a} *${x}*`), ditas = soltas.map((x) => comNome(x.nome)), quais = varias ? `${ditas.slice(0, -1).join(", ")} e ${ditas.at(-1)}` : ditas[0];
  return `${quais.charAt(0).toUpperCase()}${quais.slice(1)} ${varias ? "entraram só como pagas" : "entrou só como paga"}${deOutro}. Para ${varias ? "contarem" : "contar"} todo mês, mande${varias ? ", por exemplo," : ""} *${um.frase}*.`;
}
