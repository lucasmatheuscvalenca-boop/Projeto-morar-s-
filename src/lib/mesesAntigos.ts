// Os meses de antes do app, na conversa: o que cada arquivo trouxe, se bate com o banco, e a pergunta "quer ver todos os
// meses ou só a média?". As contas ficam em historico.ts; aqui, só as palavras.
import type { BotaoConversa } from "./cartaoConversa";
import { addMonths, monthDiff, monthKeyOf, monthName } from "./dates";
import { anoPassado, lancamentosDoHistorico, mesesDoHistorico, mesesEmPalavras, mesPassado, type HistoricoGuardado, type MesPassado } from "./historico";
import { money, r2 } from "./money";
import type { Doc } from "./store";
import { fold } from "./text";

type DocMeses = Partial<Pick<Doc, "historico" | "mesesAntigos" | "mesesDoExtrato">>;

const nome = (m: string, hoje: string) => `*${monthName(m).toLowerCase()}*${m.slice(0, 4) !== hoje.slice(0, 4) ? ` de ${m.slice(0, 4)}` : ""}`;
const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : xs[0] ?? "");

/** Como ficou a conferência com o banco, numa frase ou duas. */
function conferencia(ms: MesPassado[], hoje: string): string {
  const batem = ms.filter((m) => m.estado === "bate");
  const faltam = ms.filter((m) => m.estado === "falta");
  const parte = ms.filter((m) => m.estado === "parte");
  const sem = ms.filter((m) => m.estado === "sem");
  if (sem.length === ms.length) return "Esse extrato não mostra o saldo da conta, então não deu para conferir com o banco.";
  const out: string[] = [];
  if (batem.length === ms.length) return `Conferi com o saldo do banco: ${ms.length === 1 ? "bate certinho" : "todos batem certinho"}.`;
  if (batem.length) out.push(`Conferi com o saldo do banco: ${batem.length === 1 ? `${nome(batem[0].mes, hoje)} bate` : `${batem.length} de ${ms.length} meses batem`} certinho.`);
  for (const m of faltam.slice(0, 3)) {
    const dif = r2(m.bancos.filter((b) => b.estado === "falta").reduce((s, b) => s + b.dif, 0));
    out.push(`Em ${nome(m.mes, hoje)} ficou uma diferença de *${money(Math.abs(dif))}*: se tiver, mande o extrato desse mês sozinho, que eu confiro de novo.`);
  }
  if (faltam.length > 3) out.push(`Outros ${faltam.length - 3} meses também não fecharam. Eles aparecem marcados no app.`);
  if (parte.length) out.push(parte.length === 1 ? `Em ${nome(parte[0].mes, hoje)} faltam dias no extrato.` : `Faltam dias nos extratos de ${lista(parte.slice(0, 4).map((m) => nome(m.mes, hoje)))}.`);
  return out.join(" ");
}

/** "De março a novembro: entraram R$ X e saíram R$ Y. Conferi com o saldo do banco: todos batem certinho." */
export function linhaDosMeses(h: HistoricoGuardado | undefined, meses: string[], banco: string, hoje: string): string {
  if (!h || !meses.length) return "";
  const chave = fold(banco).trim();
  const todos = lancamentosDoHistorico(h).filter((l) => fold(l.banco).trim() === chave);
  const ms = meses.flatMap((m) => {
    const x = mesPassado(h, m, todos);
    if (!x) return [];
    const bancos = x.bancos.filter((b) => fold(b.banco).trim() === chave);
    return [{ ...x, bancos, estado: bancos[0]?.estado ?? ("sem" as const) }];
  });
  if (!ms.length) return "";
  const entrou = r2(ms.reduce((s, m) => s + m.entrou, 0));
  const saiu = r2(ms.reduce((s, m) => s + m.saiu, 0));
  const quando = mesesEmPalavras(ms.map((m) => m.mes), hoje);
  const seguidos = ms.length >= 4 && monthDiff(ms[0].mes, ms[ms.length - 1].mes) === ms.length - 1;
  return `${seguidos ? "De" : "Em"} ${quando}: entraram *${money(entrou)}* e saíram *${money(saiu)}*. ${conferencia(ms, hoje)}`;
}

/** Já há meses de antes do app guardados e a pessoa ainda não disse como quer ver? */
export const faltaEscolherMeses = (d: DocMeses): boolean => !d.mesesAntigos && mesesDoHistorico(d.historico).length > 0;

/** Uma pergunta sem resposta vale por 3 dias: depois disso, ficam todos à mostra e o começo segue. */
export const esperaEscolha = (d: DocMeses, agora = Date.now()): boolean => faltaEscolherMeses(d) && agora - Date.parse(d.historico!.atualizadoEm) < 3 * 86_400_000;

export const BOTOES_DOS_MESES: BotaoConversa[] = [{ titulo: "Ver todos os meses", texto: "ver todos os meses" }, { titulo: "Só a média", texto: "só a média" }];

/** "Achei 11 meses nos seus extratos: janeiro a novembro. Quer que o app mostre todos, ou só a média?" */
export function perguntaDosMeses(d: DocMeses, hoje: string): { marca: string; texto: string; botoes: BotaoConversa[] } {
  const guardados = mesesDoHistorico(d.historico);
  const agora = monthKeyOf(hoje);
  const todos = [...new Set([...guardados, ...(d.mesesDoExtrato ?? []).filter((m) => m <= agora)])].sort();
  const a = anoPassado(d.historico);
  const buracos: string[] = [];
  for (let k = todos[0]; k && k < todos[todos.length - 1]; k = addMonths(k, 1)) if (!todos.includes(k)) buracos.push(k);
  const n = guardados.length;
  return {
    marca: `meses:${todos.join(",")}`,
    texto: [
      `Li *${todos.length} ${todos.length === 1 ? "mês" : "meses"}* dos seus extratos: ${mesesEmPalavras(todos, hoje)}.${buracos.length ? ` No meio ${buracos.length === 1 ? "falta" : "faltam"} ${mesesEmPalavras(buracos, hoje)}: se tiver, é só mandar.` : ""}`,
      a && n > 1 ? `Nos meses que já fecharam, entram *${money(a.mediaEntra)}* e saem *${money(a.mediaSai)}* por mês, em média.` : "",
      `Como você quer ver no app?\n• *Todos os meses*: cada um separado, com o que entrou, o que saiu e a conferência com o banco.\n• *Só a média*: o app começa em ${nome(agora, hoje)} e usa os outros meses para calcular a sua média.`,
    ].filter(Boolean).join("\n\n"),
    botoes: BOTOES_DOS_MESES,
  };
}

const TODOS = /^(?:(?:eu )?(?:quero|prefiro|pode)(?: que)? )?(?:(?:o app )?(?:ver|mostra(?:r)?|mostre|deixa(?:r)?) )?todos(?: (?:os|esses|eles|os outros))?(?: meses)?(?: separados)?$/;
const MEDIA = /^(?:(?:eu )?(?:quero|prefiro|pode)(?: que)? )?(?:(?:o app )?(?:ver|mostra(?:r)?|mostre|tira(?:r)?|usa(?:r)?|faz(?:er)?|deixa(?:r)?) )?(?:so |apenas |somente )?(?:a |uma |pela )?media(?: (?:dos|desses|de todos os) meses)?$/;
const SO_O_ATUAL = /^(?:(?:eu )?(?:quero|prefiro) )?(?:ver |mostra(?:r)? )?(?:so|apenas|somente) (?:o |do |esse |este )?(?:mes )?(?:atual|de agora|esse mes|este mes)(?: e a media)?$/;

/** A escolha escrita ou tocada, a qualquer hora. `aberta`: a pergunta está de pé ("todos" sozinho já vale). */
export function escolhaDosMeses(text: string, aberta: boolean): "todos" | "media" | null {
  const f = fold(text).replace(/\s+/g, " ").trim().replace(/[\s.!?]+$/, "");
  if (!f || f.length > 60) return null;
  if (TODOS.test(f)) return aberta || /meses/.test(f) ? "todos" : null;
  if (MEDIA.test(f)) return aberta || /\bso\b|apenas|somente|meses/.test(f) ? "media" : null;
  return SO_O_ATUAL.test(f) && aberta ? "media" : null;
}

/** O que o banqueiro responde depois da escolha. */
export function respostaDosMeses(d: DocMeses, escolha: "todos" | "media", hoje: string): string {
  const guardados = mesesDoHistorico(d.historico);
  const a = anoPassado(d.historico);
  if (!a) return "Ainda não tenho meses antigos seus. Mande os extratos do banco, em PDF ou CSV, que eu monto mês por mês.";
  const um = guardados.length === 1;
  if (escolha === "media")
    return `Combinado: o app começa em ${nome(monthKeyOf(hoje), hoje)}. ${um ? "No mês" : `Na média de ${guardados.length} meses`} que eu li, ${um ? "entraram" : "entram"} *${money(a.mediaEntra)}* e ${um ? "saíram" : "saem"} *${money(a.mediaSai)}*${um ? "" : " por mês"}: está no *Resumo*.\n\nSe mudar de ideia, mande *ver todos os meses*.`;
  const fontes = a.fontes.slice(0, 3).map((f) => `${f.nome} (${money(f.total)})`);
  return [
    `Pronto: ${um ? `${nome(guardados[0], hoje)} já está` : `os meses de ${mesesEmPalavras(guardados, hoje)} já estão`} no app. No *Mês*, volte para ${um ? "ele" : "cada um"}; no *Resumo*, estão todos juntos.`,
    `${um ? "Nele" : "No total"}, entraram *${money(a.entrou)}* e saíram *${money(a.saiu)}*.${a.melhor && a.pior && a.melhor.mes !== a.pior.mes ? ` O mês em que mais entrou foi ${nome(a.melhor.mes, hoje)} (${money(a.melhor.entrou)}); o mais fraco, ${nome(a.pior.mes, hoje)} (${money(a.pior.entrou)}).` : ""}`,
    fontes.length > 1 ? `De onde mais veio: ${lista(fontes)}.` : "",
    "Esses meses são só para você ver: não mexem no que está livre agora.",
  ].filter(Boolean).join("\n\n");
}
