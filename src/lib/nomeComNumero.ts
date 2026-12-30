// "Recebi a semana 5", "paguei a parcela 3 do sofá": o número é do nome, e não o valor (contador, 30/12). O app manda escrever o nome como
// ele está anotado, e lia R$ 5,00. Aqui o nome inteiro de um ganho ou de uma conta dela vira uma palavra sem número, a frase é lida pelo
// leitor de sempre, e o nome volta. O valor que ela diz fora do nome continua valendo ("recebi 5 da semana 5").
// Funções puras (sem servidor).
import { valoresDaFrase } from "./anotacaoClara";
import { lerAdiarConta, mesDito } from "./contasConversa";
import { nomeCurto } from "./coordenador";
import { addMonths, monthKeyOf } from "./dates";
import { computeAll, passaAdiante } from "./finance";
import type { Intent } from "./parser";
import { parseMessage } from "./parser";
import { datasetOf } from "./repo";
import type { Doc } from "./store";
import { fold } from "./text";

type Nomes = Pick<Doc, "incomes" | "recurring" | "bills">;
/** Palavras que ninguém escreve, uma para cada nome da frase (parecidas entre si, uma seria lida pela outra). */
const SEM_NUMERO = ["zorvitu", "quemblafi", "drispeco", "flombagu", "tranzulme", "vesquibro"];
const NEGA = /\b(?:nao|n|nunca|nem|se|quando|acho|metade|parte|menos|errad[oa])\b/;
const MEXEU = /\b(?:receb\w+|ca(?:iu|iram)|entr(?:ou|aram)|pag(?:uei|amos|ar|o)|quitei|adiantei)\b/;
/**
 * "Salário (dia 20)": o dia de quem recebe em duas datas não é do nome, e tem leitura própria (caiuQual.ts). E de um nome que é só número
 * ("99", o aplicativo), não dá para saber: em "recebi 99 da Uber", é o valor.
 */
const temNumero = (n: string) => { const s = n.replace(/\(dia \d+\)/gi, ""); return /\d/.test(s) && /[a-zº°ª]/i.test(s); };

/** Os nomes com número que podem estar na frase: os ganhos do mês passado, deste, do que vem e dos que passaram, e as contas. Os mais compridos primeiro. */
function nomesDela(d: Nomes, hoje: string): string[] {
  const mes = monthKeyOf(hoje), conta = (m: string) => m <= addMonths(mes, 1) && (m >= addMonths(mes, -1) || passaAdiante(m, hoje));
  const todos = [...d.incomes.filter((i) => !i.auto && conta(i.month)).map((i) => i.descricao), ...d.recurring.map((r) => r.conta), ...d.bills.filter((b) => conta(b.month) && (!b.pago || b.tipo === "Fixa")).map((b) => b.conta)];
  return [...new Set(todos)].filter(temNumero).sort((a, b) => b.length - a.length);
}
/**
 * O número do fim do nome é o começo de um valor? "Comissão 2.500", "2,50", "2 mil", "2 reais", "2 e 500", "2x", "2%", "2 dias": aí ele não é do
 * nome, e quem lê é a leitura de sempre (com a "Comissão 2", "recebi comissão 2.500" anotava R$ 500,00: revisor, 30/12).
 */
const SEGUE = String.raw`(?![.,/:]\d| ?(?:mil|k|r\$|reais|real|centavos?|contos?|pilas?|paus?|mangos?|x|vezes|parcelas|%|por cento|milh(?:ao|oes)|horas|dias|semanas|meses)(?![a-z])| e (?:mei[oa]|\d{2,3})(?![\d.,]*\d)(?! d[aeo]s? [a-z]))`;
/** O nome na frase, inteiro (ou cortado como o app escreve nos botões), do jeito que ela digitar o "º". */
const naFrase = (nome: string) => new RegExp(`(?<![a-z0-9]|\\d[.,]|r\\$ ?)(?:${[...new Set([nome, nomeCurto(nome)])].filter(temNumero).map((n) => fold(n).trim().replace(/[^a-z0-9ºª° ]/g, ".").replace(/[ºª°]/g, "[ºª°oa]") + (/\d$/.test(n.trim()) ? SEGUE : "")).join("|")})(?![a-z0-9])`, "g");

/** A frase sem os números dos nomes, e quais nomes saíram. Null: nenhum nome com número nela. */
function semOsNomes(texto: string, d: Nomes, hoje: string): { frase: string; nomes: Map<string, string> } | null {
  if (!/\d/.test(texto)) return null;
  const nomes = new Map<string, string>();
  let frase = texto;
  for (const nome of nomesDela(d, hoje)) {
    const palavra = SEM_NUMERO[nomes.size], onde = [...fold(frase).matchAll(naFrase(nome))].reverse();
    if (!onde.length || !palavra) continue;
    for (const m of onde) frase = frase.slice(0, m.index) + palavra + frase.slice(m.index + m[0].length);
    nomes.set(palavra, nome);
  }
  return nomes.size ? { frase, nomes } : null;
}
const comOsNomes = (i: Intent, nomes: Map<string, string>): Intent =>
  Object.fromEntries(Object.entries(i).map(([k, v]) => [k, typeof v === "string" ? [...nomes].reduce((t, [palavra, nome]) => t.replace(new RegExp(palavra, "gi"), nome), v) : v])) as Intent;

/** Uma frase só de receber, pagar, adiar ou perguntar da conta que tem número no nome: os pedidos. Null: é outra coisa, e segue a leitura de sempre. */
export function lerComONome(texto: string, d: Doc, hoje: string): Intent[] | null {
  const s = /\n/.test(texto) ? null : semOsNomes(texto, d, hoje);
  if (!s) return null;
  const troca = (n: string) => [...s.nomes].find(([, nome]) => nome === n)?.[0] ?? n;
  const semNumero: Doc = { ...d, incomes: d.incomes.map((i) => ({ ...i, descricao: troca(i.descricao) })), recurring: d.recurring.map((r) => ({ ...r, conta: troca(r.conta) })), bills: d.bills.map((b) => ({ ...b, conta: troca(b.conta) })) };
  const adia = lerAdiarConta(s.frase, computeAll(datasetOf(semNumero), hoje), hoje), lidos = adia ? [adia] : parseMessage(s.frase, hoje);
  // só o nome inteiro, com ou sem o mês: em "a semana 5 ainda não caiu" sobra coisa, e quem lê é a leitura de sempre
  const dela = (i: Intent) => { const n = i.kind === "recebimento" ? i.de : i.kind === "pagar" ? i.descricao : i.kind === "contaStatus" ? i.conta : null; return n != null && s.nomes.has(fold(mesDito(n, hoje)?.nome ?? n).trim()); };
  const daConta = lidos.every((i) => i.kind === "contaStatus"), certo = daConta || (lidos.every((i) => i.kind === "recebimento" || i.kind === "pagar") && !/\?/.test(texto) && !NEGA.test(fold(s.frase)));
  return certo && lidos.some(dela) ? lidos.map((i) => comOsNomes(i, s.nomes)) : null;
}

/** "Recebi a semana 5 e gastei 30 no mercado", já lida (por quem conversa ou pelo app): o valor que só existe dentro do nome sai. */
export function semValorDoNome(intents: Intent[], texto: string, d: Nomes, hoje: string): Intent[] {
  const s = MEXEU.test(fold(texto)) ? semOsNomes(texto, d, hoje) : null;
  if (!s) return intents;
  const ditos = valoresDaFrase(s.frase), doNome = (v: number | null | undefined) => v == null ? undefined : [...s.nomes.values()].find((n) => !ditos.includes(v) && (n.match(/\d+/g) ?? []).some((x) => Number(x) === v));
  // "vou receber a comissão apê 302 dia 10" virava um ganho novo de R$ 302,00
  if (intents.some((i) => i.kind === "ganhoFixo" && doNome(i.valor))) return parseMessage(s.frase, hoje).map((i) => comOsNomes(i, s.nomes));
  return intents.map((i): Intent => {
    const nome = i.kind === "recebimento" || i.kind === "pagar" ? doNome(i.valor) : undefined;
    if (!nome) return i;
    const certo = (dito: string | null) => (!dito || fold(nome).includes(fold(dito)) || fold(dito).includes(fold(nome)) ? nome : dito);
    return i.kind === "recebimento" ? { ...i, valor: null, de: certo(i.de) } : i.kind === "pagar" ? { ...i, valor: null, descricao: certo(i.descricao) } : i;
  });
}
