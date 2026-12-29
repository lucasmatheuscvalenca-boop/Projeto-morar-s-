// Voltar depois de parar: quem ficou dias sem anotar acha primeiro para onde foi o dinheiro (o extrato, a foto do
// caderno ou os maiores gastos que lembrar) e só no fim confere com o banco. O saldo sozinho mostra quanto tem, não
// com o que gastou: por isso ele vem por último, e a resposta diz quanto ainda falta explicar.
import { addDays, formatDay } from "./dates";
import type { Computed } from "./finance";
import { money } from "./money";
import { conferirSaldo, perguntadas } from "./saldo";
import type { Doc } from "./store";
import { fold } from "./text";

/** A partir de quantos dias sem anotar o app ajuda a achar o que faltou. */
export const DIAS_PARA_VOLTAR = 3;

const INICIO = String.raw`^(?:(?:oi+|ola|opa|bom dia|boa tarde|boa noite|eu|entao)[,!. ]+)*`;
const FIM = String.raw`(?: (?:os gastos|meus gastos|nada|tudo|aqui|no app|esses dias|estes dias|essa semana|esta semana|a semana|esse mes|este mes|uns dias|por uns dias|ha (?:uns )?\d* ?dias|faz (?:uns )?\d* ?dias))*[!. ]*$`;
const PEDE = [
  String.raw`(?:voltei|estou de volta|to de volta|tou de volta)(?: a (?:anotar|usar))?`,
  String.raw`(?:quero|queria|vou|preciso|como(?: eu)?(?: faco para| faco pra)?) (?:voltar|recomecar|retomar)(?: a (?:anotar|usar))?`,
  String.raw`(?:parei|esqueci|deixei) de (?:anotar|marcar|usar)`,
  String.raw`(?:fiquei|passei|estou|to|tou) (?:(?:uns |\d+ |varios |alguns )?dias |a semana |um tempo |muito tempo )?sem (?:anotar|marcar|usar)`,
  String.raw`(?:por )?onde (?:eu )?(?:recomeco|recomecar|volto)`,
  String.raw`como (?:eu )?(?:recomeco|volto)(?: a (?:anotar|usar))?`,
].map((p) => new RegExp(`${INICIO}${p}${FIM}`));

/** "voltei", "parei de anotar", "fiquei 5 dias sem anotar", "como recomeço?" (nunca com um valor no meio: aí é um gasto). */
export function querVoltar(texto: string): boolean {
  if (/\n/.test(texto.trim())) return false;
  const f = fold(texto).replace(/[?]/g, "").replace(/\s+/g, " ").trim();
  return f.length <= 90 && PEDE.some((re) => re.test(f));
}

/** O que a pessoa costuma gastar (3 vezes ou mais nos 60 dias antes) e não apareceu nos dias parados. */
export function costumaTer(bills: Doc["bills"], de: string, ate: string): string[] {
  const inicio = addDays(de, -60);
  const grupos = new Map<string, { nome: string; n: number }>();
  const nosDias = new Set<string>();
  for (const b of bills) {
    if (b.dia == null || b.previsto || b.ajusteFatura || !b.valor || /nao anotado|outras compras/.test(fold(b.conta))) continue;
    const dia = `${b.month}-${String(b.dia).padStart(2, "0")}`;
    const k = fold(b.conta).trim();
    if (dia >= de && dia <= ate) nosDias.add(k);
    else if (dia >= inicio && dia < de) {
      const g = grupos.get(k);
      if (g) g.n++;
      else grupos.set(k, { nome: b.conta, n: 1 });
    }
  }
  return [...grupos].filter(([k, g]) => g.n >= 3 && !nosDias.has(k)).sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([, g]) => g.nome);
}

const juntar = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** A resposta de quem voltou: o caminho mais rápido para achar o que faltou. */
export function mensagemDeVolta(doc: Pick<Doc, "bills">, sem: number, hoje: string): string {
  const de = addDays(hoje, -sem);
  const ate = addDays(hoje, -1);
  const abre = sem < 1 ? "Que bom que você voltou! Aqui não ficou nenhum dia em branco." : `Que bom que você voltou! ${sem === 1 ? `Ontem (${formatDay(de)}) ficou` : `Ficaram *${sem} dias* sem anotar, de ${formatDay(de)} a ${formatDay(ate)}`}${sem === 1 ? " sem anotar" : ""}.`;
  const comuns = sem < 1 ? [] : costumaTer(doc.bills, de, ate);
  return [
    `${abre} Vamos achar para onde foi o dinheiro:`,
    "*1. Tem o extrato?* Mande o arquivo, o print ou a foto do caderno. Eu anoto tudo de uma vez, sem repetir o que já está aqui.",
    `*2. Não tem?* Mande só os maiores que lembrar, por exemplo: *mercado 180, gasolina 90 na terça*.${comuns.length ? ` Você costuma ter ${juntar(comuns.map((x) => `*${x}*`))}: teve ${comuns.length === 1 ? "esse" : "algum desses"}?` : ""}`,
    "*3. No fim*, mande quanto o banco mostra, por exemplo *saldo 1090*. Eu digo quanto ainda falta explicar.",
  ].join("\n\n");
}

/**
 * Depois de conferir com o banco e faltar explicar um pedaço: cada gasto anotado diminui o que falta, e a resposta conta.
 * null: não há diferença aberta de hoje (ou de ontem), ou ela não mudou.
 */
export function faltaExplicar(d: Pick<Doc, "saldos" | "emprestimos">, c: Computed, comeco: string | null, antes: number | null): string | null {
  const agora = diferencaAberta(d, c, comeco);
  if (antes == null || agora == null || antes >= 0 || Math.abs(agora - antes) < 0.01) return null;
  if (Math.abs(agora) < 1) return "Fechou com o banco: agora está tudo explicado.";
  // o que falta é a conta de que a resposta do saldo perguntou: não manda lançar
  if (agora < 0 && perguntadas(d, c).length) return null;
  if (agora < 0) return `Ainda faltam *${money(-agora)}* para explicar a diferença com o banco. Lembrou de mais algum? Se não, mande *lançar diferença*.`;
  return `Com esse, o anotado passou *${money(agora)}* do que saiu do banco: veja se algum gasto entrou duas vezes.`;
}

/** A diferença com o banco que ainda não foi explicada nem lançada (negativa: saiu mais do que o anotado). */
export function diferencaAberta(d: Pick<Doc, "saldos" | "emprestimos">, c: Computed, comeco: string | null, agora = Date.now()): number | null {
  const ult = d.saldos[d.saldos.length - 1];
  if (!ult || ult.lancada || ult.diferenca == null || Math.abs(ult.diferenca) < 1) return null;
  if (agora - Date.parse(ult.em) > 36 * 3600e3) return null;
  return conferirSaldo(d, c, ult.saldo, comeco).resultado.diferenca;
}
