// Quem lê a mensagem também se engana, com ou sem o Claude. O que a pessoa escreveu vale mais: um ganho de todo mês que já
// está anotado só troca de valor quando ela fala dele, e o que ainda vai acontecer não é gasto nem ganho de hoje.
import { nomeBeneficio } from "./beneficio";
import { fixoDeTodoMes, type MonthView } from "./finance";
import { mesmaFonte } from "./fontes";
import { numerosPorExtenso, type Intent } from "./parser";
import { numerosDitos } from "./quadro";
import { bestMatch, capitalize, fold } from "./text";

const limpa = (t: string) => fold(numerosPorExtenso(t)).replace(/\s+/g, " ").trim();

// ───────── o ganho que já está anotado ─────────

const DO_SALARIO = /\b(?:salari|ordenado|holerite|contra ?-?cheque|pagamento|pro ?-?labore)/;
/** Ela disse que o que ganha mudou ("agora ganho 3.200", "passei a receber", "tive aumento"). */
const MUDOU = /\b(?:aument|reajust|passei|passou|mudou|promo[cv]|renda|na verdade|errad|errei|corrig|subiu|baixou|diminui)|\b(?:meu|o|de|no) fixo\b|\b(?:novo|nova) (?:emprego|trabalho|cargo|valor|servico)|\b(?:emprego|trabalho|cargo|valor|servico) novo\b|\bagora (?:eu )?(?:(?:to|estou|vou|que) )?(?:ganh|receb|e\b|sao\b|sera\b)|\b(?:ganh|receb)\w*\b.*\bagora\b/;
/** "recebo 400 por fora", "ganho também 400": é outro dinheiro. */
const E_OUTRO = /\b(?:tambem|alem d\w*|por fora|a mais|extra)\b/;
const RECEBE = /\b(?:receb\w*|ganho|ganhando|pagam?|pagando|entram?|cai|caem|deposita\w*|passam?|mandam?|da|dao)\b/;
const NAO_E_PESSOA = /^(?:empresa|firma|patrao|patroa|chefe|loja|trabalho|servico|escola|prefeitura|governo|estado|banco|inss|rh|pessoal|gente|que)\b/;

interface Recente { conversa: { de: string; texto: string }[]; /** a pergunta "de quem são esses R$ 400?" está aberta */ perguntou: boolean }

function falouDele(texto: string, ja: { descricao: string; ganho: number }, { conversa, perguntou }: Recente): boolean {
  const f = limpa(texto), salario = /^salario\b/.test(fold(ja.descricao));
  const nome = salario ? DO_SALARIO : new RegExp(`\\b(?:${fold(ja.descricao).split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !/^(?:dos?|das?|dia|com|para?)$/.test(x)).join("|") || "salari"})`);
  if (nome.test(f) || DO_SALARIO.test(f) || (MUDOU.test(f) && !E_OUTRO.test(f)) || numerosDitos([texto]).some((v) => Math.abs(v - ja.ganho) < 0.5)) return true;
  // "3.200", logo depois de "quanto é o salário agora?": a resposta não repete o nome
  const antes = conversa.at(-1);
  if (perguntou || antes?.de !== "banqueiro") return false;
  const b = fold(antes.texto);
  return (!RECEBE.test(f) && (nome.test(b) || DO_SALARIO.test(b))) || (/\?\W*$/.test(b) && (DO_SALARIO.test(b) || /\b(?:voce|vc) (?:ganha|recebe)\b/.test(b)));
}

/** "a Ana me paga 400": o nome de quem paga, quando é uma pessoa. */
function quemPaga(texto: string, valor: number, pre: Intent[]): string | null {
  // "recebo 400 da Ana todo mês": o nome logo depois do "da"
  const lido = pre.find((i) => i.kind === "ganhoFixo" && Math.abs(i.valor - valor) < 0.5 && !/^salario\b/.test(fold(i.descricao)) && new RegExp(`\\bd[aeo]s? (?:minha |meu )?${fold(i.descricao).replace(/[^a-z0-9 ]/g, ".")}`).test(limpa(texto)));
  if (lido?.kind === "ganhoFixo") return lido.descricao;
  const m = texto.match(/(?:^|[\s,.;])(?:[oa]|minha|meu|dona|seu)\s+(\p{L}{2,20}(?:\s\p{L}{2,20})?)\s+(?:tamb[eé]m\s+|sempre\s+|ainda\s+)?me\s+(?:paga|passa|manda|deposita|transfere|d[aá])(?![\p{L}])/iu);
  return m && !NAO_E_PESSOA.test(fold(m[1])) ? capitalize(m[1]) : null;
}

type Dito = { nome: string; valor: number; dia: number | null };
type Duvida = { ja: { descricao: string; ganho: number }; valor: number; dia: number | null; dias: string };
const semData = (n: string) => n.replace(/\s*\(dia \d{1,2}\)$/i, "").trim();
const igual = (a: string, b: string) => fold(a).trim() === fold(b).trim();
const emDatas = (l: Dito[]) => l.map((p) => `${String(p.valor).replace(".", ",")}${p.dia ? ` dia ${p.dia}` : ""}`).join(" e ");
/** Os ganhos de todo mês que quem leu mandou cadastrar. */
const ditosFixos = (intents: Intent[]): Dito[] => intents.flatMap((i): Dito[] =>
  i.kind === "ganhoFixo" && !i.parcelas ? [{ nome: i.descricao, valor: i.valor, dia: i.dia ?? null }]
  : i.kind === "fontes" ? i.fontes.filter((x) => x.fixo && !x.acabou && x.de != null).map((x) => ({ nome: x.nome, valor: x.de!, dia: x.dias[0] ?? null })) : []);

/**
 * "recebo 1500 dia 5 e 1300 dia 20", sem dizer de quem: de quem tem um salário de 2.800, é ele em duas datas, e não mais
 * 2.800. O valor que já está anotado naquele dia é ele mesmo, e só o outro é novo. Se a soma não bate, é dúvida.
 */
function emVariasDatas(intents: Intent[], texto: string, fixos: MonthView["incomes"], recente: Recente): { intents: Intent[]; certos: Set<string>; duvida?: Duvida } | null {
  const f = limpa(texto), doMesmo = (a: Dito, b: Dito) => a.dia === b.dia && Math.abs(a.valor - b.valor) < 0.005;
  // sem um nome que ela tenha dito ("Salário" e "Pagamento do dia 5" são palpite de quem leu)
  const semNome = (x: Dito) => x.dia != null && !nomeBeneficio(x.nome) && !fold(semData(x.nome)).split(/[^a-z0-9]+/).some((p) => p.length > 2 && !/^(?:salario|pagamentos?|ordenado|parcela|parte|primeira|segunda|quinzena|dia|dos?|das?)$/.test(p) && f.includes(p));
  const todos = ditosFixos(intents).filter(semNome), partes = todos.filter((x, k) => todos.findIndex((y) => doMesmo(x, y)) === k).sort((a, b) => a.dia! - b.dia!);
  if (partes.length < 2 || new Set(partes.map((x) => x.dia)).size < partes.length) return null;
  const nomes: string[] = [], livres = [...fixos];
  const anotado = partes.map((p) => { const k = livres.findIndex((i) => Math.abs(i.ganho - p.valor) < 0.5 && (i.dia == null || i.dia === p.dia)); return k < 0 ? null : livres.splice(k, 1)[0].descricao; });
  const doDia = (p: Dito) => (fixos.some((i) => igual(i.descricao, p.nome)) || partes.some((x) => x !== p && igual(x.nome, p.nome)) ? `Pagamento do dia ${p.dia}` : p.nome);
  // o principal, com as datas que ele já tem
  const grupo = (i: MonthView["incomes"][number]) => fixos.filter((x) => igual(semData(x.descricao), semData(i.descricao))).sort((a, b) => (a.dia ?? 0) - (b.dia ?? 0));
  const total = (l: MonthView["incomes"]) => Math.round(l.reduce((a, i) => a + i.ganho, 0) * 100) / 100;
  const dela = fixos.filter((i) => !nomeBeneficio(i.descricao)).map(grupo).sort((a, b) => Number(/^salario\b/.test(fold(b[0].descricao))) - Number(/^salario\b/.test(fold(a[0].descricao))) || total(b) - total(a))[0];
  const soma = Math.round(partes.reduce((a, x) => a + x.valor, 0) * 100) / 100;
  if (anotado.some(Boolean)) nomes.push(...partes.map((p, k) => anotado[k] ?? doDia(p)));
  else if (!dela) nomes.push(...partes.map((p, k) => (k && partes.slice(0, k).some((x) => igual(x.nome, p.nome)) ? `${semData(p.nome)} (dia ${p.dia})` : p.nome)));
  else {
    const base = semData(dela[0].descricao), ja = { descricao: base, ganho: total(dela) };
    // "recebo 1200 dia 5 e 1200 dia 20", a quinzena: metade em cada data é o salário, mesmo que o total tenha mudado um pouco
    const perto = partes.every((x) => x.valor === partes[0].valor) ? Math.max(1, ja.ganho * 0.15) : 1;
    if (dela.length <= partes.length && (Math.abs(ja.ganho - soma) <= perto || falouDele(texto, ja, recente))) nomes.push(...partes.map((p, k) => dela[k]?.descricao ?? `${base} (dia ${p.dia})`));
    else return { intents: intents.flatMap((i): Intent[] => (i.kind === "ganhoFixo" && !i.parcelas && todos.some((x) => x.nome === i.descricao && x.valor === i.valor) ? [] : i.kind === "fontes" ? [{ ...i, fontes: i.fontes.filter((x) => !todos.some((y) => y.nome === x.nome && y.valor === x.de)) }] : [i])).filter((i) => i.kind !== "fontes" || i.fontes.length || i.sobre?.length), certos: new Set(), duvida: { ja, valor: soma, dia: null, dias: emDatas(partes) } };
  }
  // tudo num cadastro só: ele sabe quando o deste mês já caiu inteiro e a divisão começa no mês que vem (fontes.ts)
  const novas = partes.map((p, k) => ({ nome: nomes[k], dias: [p.dia!], fixo: true, de: p.valor, ate: p.valor }));
  const resto = intents.flatMap((i): Intent[] => {
    if (i.kind === "ganhoFixo" && !i.parcelas && todos.some((x) => x.nome === i.descricao && x.valor === i.valor)) return [];
    return i.kind === "fontes" ? [{ ...i, fontes: i.fontes.filter((x) => !(x.fixo && !x.acabou && todos.some((y) => y.nome === x.nome && y.valor === x.de))) }] : [i];
  });
  const k = resto.findIndex((i) => i.kind === "fontes"), com = resto[k];
  if (com?.kind === "fontes") resto[k] = { ...com, fontes: [...novas, ...com.fontes] };
  else resto.unshift({ kind: "fontes", fontes: novas });
  return { intents: resto, certos: new Set(nomes) };
}

/**
 * "me paga 400 todo mês", de quem tem um salário de 2.800: o salário não vira 400, seja quem for que leu assim. O que fica em
 * dúvida sai da lista e vira a pergunta de quem é; o resto da mensagem segue. Null: não havia nada a proteger.
 */
export function ganhoProtegido(intents: Intent[], texto: string, incomes: MonthView["incomes"], recente: Recente, pre: Intent[], outroNome: (nome: string, valor: number, dia: number | null) => string | null): Intent[] | null {
  const fixos = incomes.filter((i) => fixoDeTodoMes(i) && i.ganho > 0.004);
  const datas = emVariasDatas(intents, texto, fixos, recente);
  if (datas) intents = datas.intents;
  if (!fixos.length) return datas && intents;
  const daParte = (n: string) => /^salario(?: \(dia \d+\))?$/.test(fold(n).trim());
  const ditos: Dito[] = [...ditosFixos(intents), ...intents.flatMap((i): Dito[] => (i.kind === "corrigir" && i.alvo === "ganho" && i.descricao && i.valorNovo != null ? [{ nome: i.descricao, valor: i.valorNovo, dia: null }] : []))].filter((x) => !datas?.certos.has(x.nome));
  // o salário dito em dois dias é um valor só
  const partes = ditos.filter((x) => daParte(x.nome)), inteiro = Math.round(partes.reduce((a, x) => a + x.valor, 0) * 100) / 100;
  const duvida = new Map<string, Duvida>(datas?.duvida ? [["", datas.duvida]] : []), troca = new Map<string, string>();
  for (const x of ditos) {
    const parte = daParte(x.nome), valor = parte ? inteiro : x.valor;
    const maior = [...fixos].filter((i) => !nomeBeneficio(i.descricao)).sort((a, b) => b.ganho - a.ganho)[0];
    const ja = fixos.find((i) => fold(i.descricao).trim() === fold(x.nome).trim()) ?? fixos.find((i) => mesmaFonte(i.descricao, x.nome)) ?? (parte && maior && maior.ganho > valor ? maior : undefined);
    if (!ja || Math.abs(ja.ganho - valor) <= (partes.length > 1 && parte ? 1 : 0.5)) continue;
    if (parte && partes.length === 1 && outroNome(x.nome, x.valor, x.dia)) continue;
    const pessoa = parte && !DO_SALARIO.test(limpa(texto)) ? quemPaga(texto, x.valor, pre) : null;
    // "o Carrefour me paga 3.200", de quem tem 2.800: pode ser o próprio salário
    if (pessoa && valor < ja.ganho * 0.6) troca.set(x.nome, pessoa);
    else if (!falouDele(texto, ja, recente)) duvida.set(x.nome, { ja, valor, dia: x.dia, dias: parte && partes.length > 1 ? emDatas(partes) : "" });
  }
  if (!duvida.size && !troca.size) return datas && intents;
  const resto = intents.flatMap((i): Intent[] => {
    if (i.kind === "ganhoFixo" && !i.parcelas) return duvida.has(i.descricao) ? [] : [{ ...i, descricao: troca.get(i.descricao) ?? i.descricao }];
    if (i.kind === "corrigir" && i.alvo === "ganho" && i.descricao && i.valorNovo != null) return duvida.has(i.descricao) ? [] : troca.has(i.descricao) ? [{ kind: "ganhoFixo", descricao: troca.get(i.descricao)!, valor: i.valorNovo, dia: null }] : [i];
    if (i.kind !== "fontes") return [i];
    const fontes = i.fontes.filter((x) => !(x.fixo && !x.acabou && x.de != null && duvida.has(x.nome))).map((x) => (x.fixo && !x.acabou && x.de != null && troca.has(x.nome) ? { ...x, nome: troca.get(x.nome)!, semNome: undefined } : x));
    return fontes.length || i.sobre?.length ? [{ ...i, fontes }] : [];
  });
  const um = [...duvida.values()][0];
  return um ? [...resto, { kind: "deQuemGanho", nome: um.ja.descricao, era: um.ja.ganho, valor: um.valor, dia: um.dias ? null : um.dia, ...(um.dias ? { dias: um.dias } : {}) }] : resto;
}

// ───────── o que ainda vai acontecer ─────────

/** "tirei 50 da poupança pra pagar o uber", lido pela metade ou como dinheiro que entrou: sai do guardado e o gasto entra, uma vez cada. */
export function tirouParaPagar(intents: Intent[], pre: Intent[]): Intent[] | null {
  const tirou = pre.find((i) => i.kind === "guardar" && i.valor < 0), gasto = pre.find((i) => i.kind === "gasto" || i.kind === "pagar");
  if (pre.length !== 2 || tirou?.kind !== "guardar" || !gasto || !intents.length || !intents.every((i) => ["guardar", "gasto", "pagar", "recebimento"].includes(i.kind))) return null;
  const certo = intents.length === 2 && intents.some((i) => i.kind === "guardar" && Math.abs(i.valor - tirou.valor) < 0.005) && intents.some((i) => i.kind === "gasto" || i.kind === "pagar");
  return certo ? null : pre;
}

const N = String.raw`(?:(?:[oa]s?|uns|umas|meus|mais ou menos|quase|cerca de|em|de|por|r\$) ?)*(\d[\d.]*(?:,\d{1,2})?)(?!\d| ?(?:%|x\b|vezes\b))`;
const CONTA_VEM = new RegExp(String.raw`\b(?:vai|vao|deve|devem) (?:dar|vir|ser|ficar|chegar|cair) ${N}`, "g");
const VAI_DEVOLVER = new RegExp(String.raw`\b(?:vai|vao|deve|devem|ficou de|ficaram de|prometeu|combinou de) (?:me )?devolver ${N}`, "g");
const SAIU = /\b(?:gastei|paguei|comprei|dei|foi|foram|custou|almocei|jantei|abasteci)\b/, ENTROU = /\b(?:recebi|ganhei|caiu|entrou|pingou|vendi)\b/;
/** "emprestei 50 pro Bruno, ele vai me devolver sexta": o empréstimo é novo. "os 100 que emprestei" é o de antes. */
const EMPRESTOU = /(?<!\bque )(?<!\bque eu )\b(?:emprestei|paguei|gastei|mandei|passei|transferi|dei|dividi|rachei|adiantei)\b|\bme deve\b/;
const JA_FOI = /\bja (?:paguei|foi pag\w+|caiu|devolveu|recebi)\b/;

/**
 * "a luz vai dar 200 sexta" e "o João vai me devolver 100", lidos como gasto, conta paga ou dinheiro que caiu: voltam a ser o
 * que ela escreveu. Null: quem leu acertou, ou a frase não é dessas.
 */
export function aindaVai(intents: Intent[], texto: string, pre: Intent[], comando: string | undefined, hoje: string, contas: string[]): { intents: Intent[]; comando?: string } | null {
  const f = limpa(texto);
  if (JA_FOI.test(f)) return null;
  const valores = (re: RegExp) => [...f.matchAll(re)].map((m) => Number(m[1].replace(/\./g, "").replace(",", ".")));
  const vem = valores(CONTA_VEM), volta = valores(VAI_DEVOLVER);
  if (!vem.length && !volta.length) return null;
  // "gastei 200 no mercado, amanhã vai dar 200 na feira", "recebi 50 da Ana e o Bruno vai me devolver 50": o valor foi dito duas
  // vezes, e uma delas já aconteceu
  const vezes = (v: number) => [...f.matchAll(/(?<![\d.,])\d[\d.]*(?:,\d{1,2})?/g)].filter((m) => Math.abs(Number(m[0].replace(/[.]/g, "").replace(",", ".")) - v) < 0.005).length;
  const feito = (l: number[], v: number | null | undefined, verbo: RegExp) => v != null && verbo.test(f) && vezes(v) > l.filter((x) => Math.abs(x - v) < 0.005).length;
  const eh = (l: number[], v: number | null | undefined) => v != null && l.some((x) => Math.abs(x - v) < 0.005);
  let mudou = false;
  const certos = intents.map((i): Intent => {
    if ((i.kind === "gasto" || i.kind === "pagar") && feito([...vem, ...volta], i.valor, SAIU)) return i;
    if (i.kind === "recebimento" && feito([...vem, ...volta], i.valor, ENTROU)) return i;
    // "minha comissão vai dar 500 dia 20": a receber, uma vez, com o nome que ela disse
    if ((i.kind === "recebimento" || i.kind === "ganhoFixo" || i.kind === "gasto") && eh(vem, i.valor)) {
      const lida = pre.find((p) => p.kind === "ganhoFixo" && p.parcelas === 1 && p.valor === i.valor);
      if (lida || i.kind === "recebimento") { mudou = true; return lida ?? { kind: "ganhoFixo", descricao: i.kind === "recebimento" && i.de ? i.de : "Ganho a receber", valor: i.valor!, dia: null, parcelas: 1 }; }
    }
    if ((i.kind === "gasto" || i.kind === "pagar" || i.kind === "contaAvulsa") && eh(vem, i.valor)) {
      const lida = pre.find((p) => p.kind === "valorDaConta" && p.vem != null && p.valor === i.valor);
      const conta = lida?.kind === "valorDaConta" ? lida.conta : i.kind === "contaAvulsa" ? i.conta : i.descricao;
      // com o dia certo e sem conta fixa com esse nome, já fica previsto
      if (i.kind !== "pagar" && i.data > hoje && !bestMatch(conta, contas, (x) => x)) return i;
      mudou = true;
      return { kind: "valorDaConta", conta, valor: i.valor!, data: hoje, vem: i.data > hoje ? i.data : (lida?.kind === "valorDaConta" && lida.vem) || "" };
    }
    const deQuem = i.kind === "recebimento" ? i.de : i.kind === "ganhoFixo" || (i.kind === "gasto" && !/\b(?:gastei|paguei|comprei)\b/.test(f)) ? i.descricao : i.kind === "devolucao" && i.vai == null ? i.pessoa : null;
    if (deQuem != null && "valor" in i && eh(volta, i.valor)) {
      const lida = pre.find((p) => p.kind === "devolucao" && p.vai != null && p.valor === i.valor);
      // uma vez só, a receber: já é o que ainda não caiu ("a loja vai me devolver 80 do tênis")
      if (i.kind === "ganhoFixo" && i.parcelas === 1 && !lida) return i;
      mudou = true;
      return lida ?? { kind: "devolucao", pessoa: capitalize(deQuem.replace(/^(?:devolu[cç][aã]o|pagamento|empr[eé]stimo|reembolso)(?: d[aeo]s?)?\s*/i, "").trim()), valor: i.valor as number, vai: "" };
    }
    return i;
  });
  // "o João me devolveu 100", escolhida para quem ainda vai devolver
  const frases = comando?.split("; ") ?? [], certa = (c: string) => (/\bme devolveu\b/.test(c) ? /\bdevolveu\b/ : EMPRESTOU).test(f);
  const ficam = frases.filter((c) => !(/\bme (?:devolveu|deve)\b|^emprestei\b/.test(fold(c)) && !certa(fold(c)) && numerosDitos([c]).some((v) => eh(volta, v))));
  if (ficam.length < frases.length) {
    const lida = pre.find((p) => p.kind === "devolucao" && p.vai != null), quem = frases.find((c) => !ficam.includes(c))!;
    const pessoa = fold(quem).startsWith("emprestei") ? quem.replace(/^.*\bpara\s+(?:[oa]\s+)?/i, "") : quem.replace(/^(?:[oa]\s+)?(.+?)\s+me\s.*$/i, "$1");
    if (!certos.some((i) => i.kind === "devolucao")) certos.push(lida ?? { kind: "devolucao", pessoa: capitalize(pessoa.trim()), valor: volta[0], vai: "" });
    mudou = true;
  }
  return mudou ? { intents: certos, comando: ficam.join("; ") || undefined } : null;
}
