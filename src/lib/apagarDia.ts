// "apaga tudo que anotei hoje", "apaga os gastos de hoje": o app diz o que é, pergunta, e só o "sim" dela apaga. Sai o que
// ela anotou hoje e é de hoje; conta fixa, o que estava previsto, os outros dias e o que veio do extrato ficam, e a resposta diz
// o que ficou e a frase que tira. Um "desfazer" volta tudo.
import { PERGUNTA_DE_HOJE, VALE_O_SIM } from "./cancelarApp";
import { mudarCompra } from "./compraNaFatura";
import { addDays, monthKeyOf, monthName, parseISO, TIMEZONE } from "./dates";
import { diaDoGasto } from "./diaDoGasto";
import { aindaVem, type Bill, type Income } from "./finance";
import { money } from "./money";
import { ops } from "./repo";
import { ADMIN, mutate, readDocDe, type Doc } from "./store";
import { fold } from "./text";

/** Os botões dizem tudo: tocado depois, "Sim" nunca vira a resposta a outra coisa. */
export const SIM_HOJE = "sim, apaga o que anotei hoje", NAO_HOJE = "não, deixa o que anotei hoje";

const APAGA = "(?:pode |quero )?(?:apag\\w+|tir\\w+|exclu\\w+|remov\\w+|delet\\w+|risc\\w+|limp\\w+|zer\\w+)";
const ANOTEI = "(?:anotei|botei|coloquei|pus|lancei|registrei|escrevi|mandei|foi anotado|esta anotado|ta anotado)";
const TUDO = new RegExp(`^${APAGA} (?:(?:tudo|todas as coisas|as coisas|o)(?: o)? que (?:eu )?(?:ja )?${ANOTEI}(?: aqui)?(?: de)? hoje|tudo (?:(?:de|do dia de) )?hoje|o (?:meu )?dia de hoje)$|^(?:zer|limp)\\w+ (?:o |meu )?dia$`);
const GASTOS = new RegExp(`^(?:${APAGA}|esquec\\w+) (?:tod[oa]s )?(?:os |as )?(?:meus |minhas )?(?:gastos?|lancamentos?|compras|anotacoes) (?:de |do dia de )?hoje$`);
const limpo = (t: string) => fold(t).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().replace(/ (?:por favor|pf|pfv)$/, "");

/** O que ela pediu para apagar de hoje. "De ontem" segue como era: o app mostra e ela diz qual. */
export function pedeApagarHoje(texto: string): "tudo" | "gastos" | null {
  const f = limpo(texto);
  return TUDO.test(f) ? "tudo" : GASTOS.test(f) ? "gastos" : null;
}

const DIZ_SIM = /^(?:(?:sim|s|ss|claro|isso|pode|quero|confirmo)(?: (?:sim|pode|quero|isso|mesmo|apag(?:a|ar|ue)|todas|todos|tudo|as \d+))*|apag(?:a|ar|ue)(?: (?:sim|todas|todos|tudo|mesmo|as \d+))*|todas|tudo)$/;
const DIZ_NAO = /^(?:nao|n|deixa|melhor nao|mudei de ideia|nenhuma?)(?: (?:nao|apag(?:a|ar|ue)|precisa|quero|deixa|assim|quieto|pra la|para la|como (?:esta|ta)|obrigad[oa]|todas|tudo))*$/;

interface DeHoje { gastos: Bill[]; ganhos: Income[] }

/** Os dias que são "hoje" (de madrugada, a noite de ontem ainda é), e o que foi feito nele: o que ela anotou antes e aconteceu hoje não é de agora. */
function deHoje(d: Doc, o: Quando) {
  const dias = o.hora < 5 ? [o.today, addDays(o.today, -1)] : [o.today], desde = dias[dias.length - 1];
  const deAgora = (em: string | undefined) => Boolean(em) && new Date(em!).toLocaleDateString("sv-SE", { timeZone: TIMEZONE }) >= desde;
  return { dias, deAgora, feito: d.actions.filter((a) => !a.undone && deAgora(a.createdAt)).flatMap((a) => a.undo ?? []) };
}
/** Veio do banco, e não da mão dela: não sai junto, nem o gasto nem o ganho. */
const doBanco = (x: Bill | Income): "do extrato" | "da fatura" | null => ("conta" in x ? (x.origem === "extrato" ? "do extrato" : x.origem === "fatura" ? "da fatura" : null) : x.obs === "Do extrato" ? "do extrato" : null);

/** O que foi anotado hoje e é de hoje. */
function anotadoHoje(d: Doc, o: Quando, oque: "tudo" | "gastos"): DeHoje {
  const { dias, deAgora, feito } = deHoje(d, o);
  const gastos = d.bills.filter((b) => (b.pago || (b.noCartao && !aindaVem(b))) && b.tipo !== "Fixa" && !b.previsto && !b.repasse && !b.ajusteFatura && b.origem !== "planilha" && !doBanco(b) && dias.includes(diaDoGasto(b)) && deAgora(b.createdAt));
  if (oque === "gastos") return { gastos, ganhos: [] };
  // o ganho não guarda quando foi anotado: quem sabe é o registro do que ela fez
  const novos = new Set(feito.flatMap((u) => (u.op === "deleteIncome" ? [u.id] : [])));
  const ganhos = d.incomes.filter((i) => novos.has(i.id) && i.status === "Recebido" && i.tipo !== "Fixo" && !i.auto && !i.repasse && !i.jaNaConta && !doBanco(i) && dias.some((k) => i.month === monthKeyOf(k) && (i.dia == null || i.dia === parseISO(k).d)));
  return { gastos, ganhos };
}

const junta = (l: string[], fim = "e") => (l.length > 1 ? `${l.slice(0, -1).join(", ")} ${fim} ${l[l.length - 1]}` : l[0]);
/** "mercado, uber (2) e padaria" */
function nomes({ gastos, ganhos }: DeHoje): string {
  const vezes = new Map<string, number>();
  for (const x of [...gastos.map((b) => b.conta), ...ganhos.map((i) => i.descricao)]) { const k = x.toLowerCase(); vezes.set(k, (vezes.get(k) ?? 0) + 1); }
  const l = [...vezes].map(([k, v]) => (v > 1 ? `${k} (${v})` : k)), cabem = l.length > 15 ? [...l.slice(0, 14), `mais ${l.length - 14}`] : l;
  return junta(cabem);
}

/**
 * O que ela também fez hoje e não sai junto: o de outro dia, o que veio do extrato, a conta que ela pagou e o que guardou. Diz o
 * que é e uma frase de cada tipo, das que a conversa já entende. Null: não ficou nada.
 */
function ficouDeFora(d: Doc, o: Quando, oque: "tudo" | "gastos", x: DeHoje): string | null {
  const { dias, feito } = deHoje(d, o), novos = (op: "deleteBill" | "deleteIncome") => new Set(feito.flatMap((u) => (u.op === op ? [u.id] : []))), mes = monthKeyOf(o.today), tudo = oque === "tudo";
  const quais: string[] = [], frases = new Map<string, string>(), emReais = (v: number) => v.toFixed(2).replace(".", ",").replace(",00", "");
  const banco = new Set<string>();
  let outroMes = false;
  const poe = (nome: string | null, tipo: string, frase: string) => { if (nome) quais.push(nome); if (!frases.has(tipo)) frases.set(tipo, `*${frase}*`); };
  const anotacao = (y: Bill | Income, nome: string, valor: number | null, dia: string, porque: string) => {
    const doMes = dia.slice(0, 7) === mes, quando = dias.includes(dia) ? porque : dia === addDays(o.today, -1) ? "de ontem" : doMes ? `dia ${parseISO(dia).d}` : `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
    const veio = doBanco(y);
    if (veio) banco.add(veio);
    else quais.push(`${nome}${quando ? ` (${quando})` : ""}`);
    // a conversa só acha pelo nome o que é deste mês
    if (doMes) poe(null, "apaga", `apaga ${nome}${valor == null ? "" : ` ${emReais(valor)}`}`);
    else outroMes = true;
  };
  const gastos = novos("deleteBill"), ganhos = novos("deleteIncome");
  for (const b of d.bills) if (gastos.has(b.id) && !b.ajusteFatura && !x.gastos.includes(b)) anotacao(b, b.conta.toLowerCase(), b.valor, diaDoGasto(b), b.tipo === "Fixa" ? "conta do mês" : b.pago ? "" : "falta pagar");
  if (tudo) for (const i of d.incomes) if (ganhos.has(i.id) && !i.auto && !x.ganhos.includes(i)) anotacao(i, i.descricao.toLowerCase(), i.valorRecebido ?? i.ganhoManual, i.dia == null ? (i.month === mes ? o.today : `${i.month}-01`) : `${i.month}-${String(i.dia).padStart(2, "0")}`, i.status === "Recebido" ? "" : "a receber");
  if (banco.size) quais.push(`o que veio ${junta([...banco])}`);
  const pagas = new Map<string, string>();
  for (const u of feito) {
    if (u.op === "setRecurringPaid" && !u.pago && d.recurringPaid.some((p) => p.recurringId === u.recurringId && p.month === u.month && p.pago)) {
      const nome = d.recurring.find((r) => r.id === u.recurringId)?.conta.toLowerCase();
      if (nome) pagas.set(`${nome} (conta paga)`, `não paguei ${nome}${u.month === mes ? "" : ` de ${monthName(u.month).toLowerCase()}`}`);
    } else if (u.op === "restoreBill" && u.row.tipo === "Fixa" && !u.row.pago && d.bills.some((b) => b.id === u.row.id && b.pago)) pagas.set(`${u.row.conta.toLowerCase()} (conta paga)`, `não paguei ${u.row.conta.toLowerCase()}`);
    else if (u.op === "setFaturaPaga" && !u.pago && d.faturasPagas[u.chave]) pagas.set("a fatura (paga)", "não paguei a fatura");
  }
  for (const [nome, frase] of pagas) poe(nome, "conta", frase);
  // quanto o guardado do mês subiu hoje
  const era = feito.find((u) => u.op === "setGuardado" && u.month === mes), guardou = era?.op === "setGuardado" ? (d.months.find((m) => m.key === mes)?.guardado ?? 0) - (era.value ?? 0) : 0;
  if (tudo && guardou > 0.004) poe(`${money(guardou)} que você guardou`, "guardado", `tira ${emReais(guardou)} do guardado`);
  if (!quais.length) return null;
  const lista = junta(quais.length > 4 ? [...quais.slice(0, 3), `mais ${quais.length - 3}`] : quais);
  const tira = [frases.size ? `Para tirar, mande ${quais.length > frases.size || banco.size ? "assim: " : ""}${junta([...frases.values()], "ou")}.` : "", outroMes ? "O que é de outro mês você apaga no app, em *Mês*." : ""].filter(Boolean).join(" ");
  return `${lista}. ${tira}`;
}

export interface Quando { today: string; hora: number; agora: Date }
export interface SobreHoje { texto: string; botoes?: { texto: string; titulo: string }[]; grava?: (d: Doc) => void; apagou?: true }

/** A pergunta, com os nomes. O que ela confirma fica guardado: o que for anotado depois não entra. */
export function perguntarDeHoje(d: Doc, oque: "tudo" | "gastos", o: Quando): SobreHoje {
  const x = anotadoHoje(d, o, oque), n = x.gastos.length + x.ganhos.length, fora = ficouDeFora(d, o, oque, x);
  if (!n && fora) return { texto: `Você não anotou nenhum gasto${oque === "tudo" ? " nem ganho" : ""} de hoje. Só tem ${fora}` };
  if (!n) return { texto: oque === "gastos" && (anotadoHoje(d, o, "tudo").ganhos.length || ficouDeFora(d, o, "tudo", x)) ? "Hoje não tem nenhum gasto anotado." : "Hoje não tem nada anotado." };
  return {
    texto: `${n === 1 ? `Você anotou uma coisa hoje: ${nomes(x)}. Apago?` : `Você anotou ${n} coisas hoje: ${nomes(x)}. Apago todas?`}${fora ? `\nFica de fora: ${fora}` : ""}`,
    botoes: [{ texto: SIM_HOJE, titulo: "Sim" }, { texto: NAO_HOJE, titulo: "Não" }],
    grava: (doc) => { doc.apagaHoje = { em: new Date().toISOString(), dia: o.today, oque, gastos: x.gastos.map((b) => b.id), ganhos: x.ganhos.map((i) => i.id) }; },
  };
}

/**
 * A resposta dela à pergunta, no botão ou escrita logo depois (15 minutos, e se o app não falou de outra coisa). Null: não é
 * resposta a isto. Só pode ser chamada com o que ela mesma escreveu ou tocou.
 */
export async function respostaDeHoje(uid: string, texto: string, d: Doc, o: Quando, fonte: string): Promise<SobreHoje | null> {
  const f = limpo(texto), e = (x: string) => texto.trim().toLowerCase() === x, botao = e(SIM_HOJE) || e(NAO_HOJE);
  const ult = d.conversa[d.conversa.length - 1], naTela = ult?.de === "banqueiro" && PERGUNTA_DE_HOJE.test(ult.texto);
  const sim = e(SIM_HOJE) || DIZ_SIM.test(f), nao = e(NAO_HOJE) || DIZ_NAO.test(f), p = d.apagaHoje;
  if (!botao && !(naTela && (sim || nao))) return null;
  if (nao) { await mutate((doc) => { delete doc.apagaHoje; }); return { texto: "Tudo bem, não apaguei nada." }; }
  const falouDepois = !botao && ((await readDocDe(ADMIN)).usuarios?.find((x) => x.id === uid)?.disseEm ?? "") > ult.at;
  if (!p || p.dia !== o.today || falouDepois || (!botao && o.agora.getTime() - Date.parse(p.em) > VALE_O_SIM)) return perguntarDeHoje(d, p?.oque ?? "tudo", o);
  return mutate((doc): SobreHoje => {
    delete doc.apagaHoje;
    const x: DeHoje = { gastos: doc.bills.filter((b) => p.gastos.includes(b.id)), ganhos: doc.incomes.filter((i) => p.ganhos.includes(i.id)) };
    const n = x.gastos.length + x.ganhos.length;
    if (!n) return perguntarDeHoje(doc, p.oque, o);
    const quais = nomes(x), feito = [
      // do último para o primeiro: o desfazer devolve na ordem em que estavam
      ...x.gastos.reverse().map((b) => mudarCompra(doc, b.id, null)),
      ...x.ganhos.reverse().map((i) => ({ undo: ops.deleteIncome(doc, i.id), mantidas: [] })),
    ];
    ops.log(doc, fonte, `Apagou o que foi anotado hoje: ${quais}`, feito.flatMap((r) => r.undo));
    return { texto: `Pronto, apaguei ${n === 1 ? quais : `as ${n} coisas de hoje: ${quais}`}.${feito.some((r) => r.mantidas.length) ? " A fatura que você informou não mudou: a diferença passou para *Outras compras no cartão*." : ""}\nSe foi engano, mande *desfazer*${n === 1 ? "" : ", que volta tudo"}.`, apagou: true };
  });
}
