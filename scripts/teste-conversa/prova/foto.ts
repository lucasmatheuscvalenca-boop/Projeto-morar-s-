// A conta de uma pessoa em linhas simples (o que entra, o que sai, os gastos, quem deve, as metas), para comparar o antes e o
// depois de cada pedido, e a leitura do que era para mudar (o campo "muda" dos pedidos; ver ../LEIAME.md).
type D = Record<string, any>;
export interface Linha {
  mes: string; lado: string; nome: string; valor: number;
  /** o dia do mês; de quem deve e de lembrete, a data ("18/12" ou "sem") */
  dia: string; sit: string;
  /** a parte já paga ou recebida */
  parte?: number; voltou?: number; alvo?: number; prazo?: string;
  /** como pagou: débito, pix, dinheiro (o gasto, quando ela disse) */
  forma?: string;
  /** o mesmo lançamento antes e depois (só para mostrar) */
  id?: string;
}
export interface Foto {
  linhas: Linha[];
  grupos: Record<string, { nome: string; valor: number; cat: string }>;
  ajustes: Record<string, string>;
  totais: Record<string, { livre: number; receber: number; pagar: number; gastos: number }>;
}
export const HOJE = "2026-12-12";
const MESES = ["2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"];
const SIGLA = ["nov", "dez", "jan", "fev", "mar", "abr", "mai", "jun"];
const NOME_MES = ["novembro", "dezembro", "janeiro", "fevereiro", "março", "abril", "maio", "junho"];
const sigla = (k: string) => SIGLA[MESES.indexOf(k)] ?? k;
const r2 = (n: number) => Math.round(n * 100) / 100;
export const reais = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const ddmm = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "sem");

/** O que muda sozinho a cada mensagem, ou só guarda a conversa: não é dinheiro dela. */
const NAO_CONTA = new Set(["v", "rev", "seq", "months", "incomes", "recurring", "recurringPaid", "bills", "emprestimos", "dividas", "dividasPagas", "metas", "compromissos", "retornos", "seqCompromisso", "faturasPagas", "faturasParciais", "faturasInformadas", "actions", "conversa", "atividade", "aiUsage", "dicas", "videos", "waSeen", "sent", "push", "secrets", "whatsapp", "ai", "saude", "loginFalhas", "passkeys", "processados", "zapVideo", "zapBoasVindas", "zapVideoFalhas", "stt", "morar", "esperando", "perguntas", "ultimaCompra", "consultaPendente", "listaPendente", "perguntasLivres", "perguntaCartao", "apagaHoje", "comecoPerguntou", "perguntouMeses", "perguntouSepara"]);

const MARCA = "ainda falta: ";
const donoDaMarca = (d: D, ref: string): string | null => { const [tipo, id] = ref.split(":"), n = Number(id); return tipo === "inc" ? d.incomes.find((i: D) => i.id === n)?.descricao ?? ref : tipo === "bill" ? d.bills.find((b: D) => b.id === n)?.conta ?? ref : tipo === "rec" ? d.recurring.find((r: D) => r.id === n)?.conta ?? ref : tipo === "fatura" ? "Fatura do cartão" : null; };

export async function fotografar(doc: D): Promise<Foto> {
  const { ops, datasetOf } = await import("../../../src/lib/repo");
  const { computeAll } = await import("../../../src/lib/finance");
  const d: any = structuredClone(doc);
  const daPessoa = new Set((doc.incomes ?? []).map((i: D) => i.id));
  // os meses que ainda não existem nascem aqui como nasceriam no app: "todo mês" aparece em todos
  ops.ensureMonth(d, MESES.at(-1)!);
  const c = computeAll(datasetOf(d), HOJE);
  // o dia novo caiu em outro mês, e a conta continua somada neste: a linha fica onde o app soma, com a data inteira (e não serve como "foi para janeiro")
  const quando = (x: D, dia: unknown) => (x.vence ? ddmm(x.vence) : String(dia ?? "sem"));
  const linhas: Linha[] = [], totais: Foto["totais"] = {}, grupos: Foto["grupos"] = {};
  for (const m of c.months) {
    if (!MESES.includes(m.key)) continue;
    const mes = sigla(m.key), passou = m.key < "2026-12";
    if (mes === "dez" || mes === "jan") totais[mes] = { livre: m.restantePrevisto, receber: m.aReceber, pagar: m.aPagar, gastos: r2(m.avulsas.filter((b) => b.pago && !b.fatura && !b.previsto && b.tipo !== "Fixa").reduce((s, b) => s + b.valor, 0)) };
    if (m.guardado) linhas.push({ mes, lado: "guardado", nome: "Guardado no mês", valor: m.guardado, dia: "", sit: "" });
    for (const i of m.incomes) {
      if (i.auto && i.ganho < 0.005) continue;
      const dono = i.dono?.separa ? `, para ${i.dono.para}` : "";
      linhas.push({ mes, lado: "receber", nome: i.descricao, valor: i.ganho, dia: String(i.dia ?? "sem"), sit: (i.status === "Recebido" ? "caiu" : "falta") + dono, parte: i.status === "Parcial" ? i.recebido : 0, id: daPessoa.has(i.id) ? `g${i.id}` : undefined });
    }
    // a fatura de verdade e a previsão dela são uma linha só para quem olha
    const fatura = [...m.recorrentes.filter((r) => /fatura|cart[aã]o/i.test(r.recurring.conta) && r.recurring.parcelas == null).map((r) => ({ valor: r.valor, dia: quando(r, r.recurring.dia), pago: r.pago, parte: 0 })), ...m.avulsas.filter((b) => b.fatura).map((b) => ({ valor: b.valor, dia: quando(b, b.dia), pago: b.pago, parte: b.pagoParcial ?? 0 }))];
    if (fatura.length) linhas.push({ mes, lado: "pagar", nome: "Fatura do cartão", valor: r2(fatura.reduce((s, f) => s + f.valor, 0)), dia: passou ? "" : fatura[0].dia, sit: fatura.every((f) => f.pago) ? "paga" : "aberta", parte: r2(fatura.reduce((s, f) => s + (f.pago && !fatura.every((x) => x.pago) ? f.valor : f.parte), 0)), id: `fatura:${mes}` });
    for (const r of m.recorrentes) {
      if (/fatura|cart[aã]o/i.test(r.recurring.conta) && r.recurring.parcelas == null) continue;
      // no mês que passou, só importa quanto foi e se foi pago (o dia novo da conta aparece nele também)
      linhas.push({ mes, lado: "pagar", nome: r.recurring.conta, valor: r.valor, dia: passou ? "" : quando(r, r.recurring.dia), sit: r.pago ? "paga" : "aberta", parte: (r as D).pagoParcial ?? 0, id: `c${r.recurring.id}:${mes}` });
      if (mes === "dez") grupos[`c${r.recurring.id}`] = { nome: r.recurring.conta, valor: r.valor, cat: r.cat };
    }
    for (const b of m.avulsas) {
      if (b.fatura) continue;
      const conta = !b.pago || b.previsto || b.tipo === "Fixa";
      linhas.push({ mes, lado: conta ? "pagar" : "gasto", nome: b.conta, valor: b.valor, dia: quando(b, b.dia), sit: conta ? (b.pago ? "paga" : "aberta") : "", parte: b.pagoParcial ?? 0, ...(!conta && b.forma ? { forma: b.forma } : {}), id: `b${b.id}` });
      if (mes === "dez") grupos[`b${b.id}`] = { nome: b.conta, valor: b.valor, cat: b.cat };
    }
  }
  for (const b of doc.bills ?? []) if (b.noCartao && !b.ajusteFatura) linhas.push({ mes: sigla(b.month), lado: "cartao", nome: b.conta, valor: b.valor, dia: String(b.dia ?? "sem"), sit: b.parcelas ? `${b.parcelas}x` : "à vista", id: `b${b.id}` });
  for (const x of [...(doc.bills ?? []), ...(doc.incomes ?? [])]) if (x.repasse) linhas.push({ mes: sigla(x.month), lado: "passagem", nome: x.conta ?? x.descricao, valor: x.valor ?? x.ganhoManual ?? 0, dia: String(x.dia ?? "sem"), sit: "", id: `r${x.id}` });
  // (o que ela deu por perdido inteiro fica guardado com valor 0, só para o saldo: ninguém deve mais, é como se não estivesse)
  for (const e of (doc.emprestimos ?? []).filter((x: D) => x.valor > 0.004 || x.devolvido > 0.004)) { const falta = r2(e.valor - e.devolvido); linhas.push({ mes: "", lado: "deve", nome: e.pessoa, valor: falta, dia: ddmm(e.vence), sit: falta < 0.005 ? "pagou" : "falta", voltou: e.devolvido, id: `e${e.id}` }); }
  for (const x of doc.dividas ?? []) linhas.push({ mes: "", lado: "divida", nome: x.nome, valor: x.saldo, dia: "", sit: "", id: x.id });
  for (const x of doc.dividasPagas ?? []) linhas.push({ mes: "", lado: "divida", nome: x.nome, valor: 0, dia: "", sit: "paga" });
  for (const x of doc.metas ?? []) linhas.push({ mes: "", lado: "meta", nome: x.nome, valor: x.atual, dia: "", sit: "", alvo: x.alvo, prazo: x.prazo, id: `m${x.id}` });
  for (const x of doc.compromissos ?? []) linhas.push({ mes: "", lado: "lembrete", nome: x.titulo, valor: 0, dia: ddmm(x.data), sit: x.hora ?? "", id: `l${x.id}` });
  for (const x of doc.retornos ?? []) linhas.push({ mes: "", lado: "lembrete", nome: x.assunto ?? x.texto ?? x.pergunta ?? JSON.stringify(x).slice(0, 80), valor: 0, dia: ddmm(x.data ?? x.dia ?? x.em), sit: "vai perguntar" });
  const ajustes: Foto["ajustes"] = {};
  for (const [k, v] of Object.entries(doc)) if (!NAO_CONTA.has(k) && v != null && (typeof v !== "object" || Object.keys(v as D).length)) {
    // "esta ainda falta", item por item: a do que ela pediu é certa, a de outro não
    if (k === "aindaDevo") { for (const [ref, quando] of Object.entries(v as D)) { const nome = donoDaMarca(d, ref); if (nome) ajustes[`${MARCA}${nome}`] = String(quando || "sem data"); } }
    else if (k === "separa") ajustes[k] = JSON.stringify({ grupos: (v as D).grupos, ganhos: (v as D).ganhos });
    else ajustes[k] = JSON.stringify(v);
  }
  return { linhas, grupos, ajustes, totais };
}

// ───────── o que mudou ─────────

export interface Mudou {
  /** as linhas que existiam e não existem mais, e as que apareceram (a que mudou está nas duas) */
  sai: Linha[]; entra: Linha[];
  grupos: { nome: string; valor: number; de: string; para: string }[];
  ajustes: { nome: string; de: string; para: string }[];
}
const cara = (l: Linha) => JSON.stringify([l.mes, l.lado, l.nome, l.valor, l.dia, l.sit, l.parte ?? 0, l.voltou ?? 0, l.alvo ?? 0, l.prazo ?? "", l.forma ?? ""]);
export function comparar(a: Foto, b: Foto): Mudou {
  const entra = [...b.linhas], sai: Linha[] = [];
  for (const l of a.linhas) { const i = entra.findIndex((x) => cara(x) === cara(l)); if (i >= 0) entra.splice(i, 1); else sai.push(l); }
  const grupos = Object.keys(a.grupos).filter((k) => b.grupos[k] && b.grupos[k].cat !== a.grupos[k].cat).map((k) => ({ nome: a.grupos[k].nome, valor: a.grupos[k].valor, de: a.grupos[k].cat, para: b.grupos[k].cat }));
  const ajustes = [...new Set([...Object.keys(a.ajustes), ...Object.keys(b.ajustes)])].filter((k) => a.ajustes[k] !== b.ajustes[k]).map((nome) => ({ nome, de: a.ajustes[nome] ?? "", para: b.ajustes[nome] ?? "" }));
  return { sai, entra, grupos, ajustes };
}
export const nadaMudou = (m: Mudou) => !m.sai.length && !m.entra.length && !m.grupos.length && !m.ajustes.length;

const LADO: Record<string, string> = { receber: "a receber", pagar: "conta", gasto: "gasto", cartao: "compra no cartão", deve: "me deve", divida: "eu devo", meta: "meta", lembrete: "lembrete", guardado: "guardado", passagem: "dinheiro de passagem" };
const mesDe = (s: string) => NOME_MES[SIGLA.indexOf(s)] ?? s;
const comeco = (l: Linha) => `${l.mes ? `${mesDe(l.mes)}, ` : ""}${LADO[l.lado] ?? l.lado}: ${l.nome}`;
const CAMPOS: [keyof Linha, string, (l: Linha) => string][] = [
  ["nome", "nome", (l) => `“${l.nome}”`], ["mes", "mês", (l) => mesDe(l.mes)], ["valor", "", (l) => `R$ ${reais(l.valor)}`],
  ["dia", "", (l) => (l.dia === "sem" || !l.dia ? "sem dia" : `dia ${l.dia}`)], ["sit", "", (l) => l.sit || "—"],
  ["parte", "já pago", (l) => reais(l.parte ?? 0)], ["voltou", "já devolveu", (l) => reais(l.voltou ?? 0)], ["alvo", "alvo", (l) => reais(l.alvo ?? 0)], ["prazo", "prazo", (l) => l.prazo ?? "—"], ["forma", "pago no", (l) => l.forma || "—"],
];
export const umaLinha = (l: Linha) => `${comeco(l)}, R$ ${reais(l.valor)}${l.dia ? (l.dia === "sem" ? ", sem dia" : `, dia ${l.dia}`) : ""}${l.sit ? `, ${l.sit}` : ""}${l.parte ? `, já pago ${reais(l.parte)}` : ""}${l.voltou ? `, já devolveu ${reais(l.voltou)}` : ""}${l.forma ? `, ${l.forma}` : ""}`;
/** O que mudou, para uma pessoa ler: de quanto para quanto, com o nome do item. */
export function porExtenso(m: Mudou): string[] {
  const entra = [...m.entra];
  const pares: { a: Linha; b: Linha }[] = [], sai: Linha[] = [];
  const tira = (f: (x: Linha) => boolean) => { const i = entra.findIndex(f); return i >= 0 ? entra.splice(i, 1)[0] : null; };
  for (const a of m.sai) {
    const b = (a.id && tira((x) => x.id === a.id)) || tira((x) => x.lado === a.lado && x.mes === a.mes && x.nome === a.nome) || tira((x) => x.lado === a.lado && x.nome === a.nome && x.mes >= a.mes);
    if (b) pares.push({ a, b }); else sai.push(a);
  }
  const out: { mes: string; antes: string; depois: string }[] = [];
  for (const { a, b } of pares) {
    const campos = CAMPOS.filter(([k]) => (a[k] ?? "") !== (b[k] ?? "") && !(["parte", "voltou"].includes(k) && !a[k] && !b[k]));
    out.push({ mes: a.mes, antes: "mudou ", depois: `${LADO[a.lado] ?? a.lado}: ${a.nome}: ${campos.map(([, r, f]) => `${r ? `${r} ` : ""}de ${f(a)} para ${f(b)}`).join("; ")}` });
  }
  for (const [l, antes] of [[sai, "saiu "], [entra, "entrou "]] as const) for (const x of l) out.push({ mes: x.mes, antes, depois: umaLinha({ ...x, mes: "" }) });
  // a mesma mudança em vários meses é uma linha só
  const juntas = new Map<string, string[]>();
  for (const x of out) { const k = `${x.antes}\u0001${x.depois}`; juntas.set(k, [...(juntas.get(k) ?? []), x.mes]); }
  return [
    ...[...juntas].map(([k, ms]) => { const [antes, depois] = k.split("\u0001"), i = SIGLA.indexOf(ms[0]); const quando = !ms[0] ? "" : ms.length > 3 && ms.at(-1) === "jun" ? `${mesDe(ms[0])} em diante, ` : `${ms.map(mesDe).join(", ")}, `; return i >= 0 || !ms[0] ? `${antes}${quando}${depois}` : `${antes}${ms.join(", ")}, ${depois}`; }),
    ...m.grupos.map((g) => `grupo de ${g.nome} (${reais(g.valor)}): de ${g.de} para ${g.para}`),
    ...m.ajustes.map((a) => `guardou em "${a.nome}": ${a.para.slice(0, 200) || "(apagou)"}`),
  ];
}

// ───────── o que era para mudar ─────────
// Uma linha de "muda": [?][+|-]mês[+] lado nome[: o que muda]
//   dez receber ape 302: dia 15>23        a linha muda só nisso
//   -dez+ pagar academia                  sai, de dezembro em diante
//   +dez gasto esmalte: 35 d12            aparece uma nova
//   ?dez receber tiago: dia 15>20         pode mudar ou não
//   grupo uber 25: Lazer>trab|transp      muda de grupo
// O nome é um pedaço do nome, sem acento (ou | outro). "*" é qualquer um, "~" é um trecho.
interface Regra { bruta: string; livre: boolean; tipo: "muda" | "sai" | "entra" | "grupo"; mes: string; lado: string; nome: RegExp; campos: { campo: string; de?: string; para: string }[]; valor?: number }
const COM_MES = new Set(["receber", "pagar", "gasto", "cartao", "guardado", "passagem"]);
function ler(linha: string): Regra[] {
  let t = linha.trim();
  const livre = t.startsWith("?");
  if (livre) t = t.slice(1);
  const sinal = t[0] === "+" || t[0] === "-" ? t[0] : "";
  if (sinal) t = t.slice(1);
  const dois = t.indexOf(": ");
  const cabeca = (dois >= 0 ? t.slice(0, dois) : t).split(" "), resto = dois >= 0 ? t.slice(dois + 2) : "";
  const base = { bruta: linha, livre };
  if (cabeca[0] === "grupo") {
    const v = Number(cabeca.at(-1)), nome = cabeca.slice(1, Number.isFinite(v) ? -1 : undefined).join(" "), [de, para] = resto.split(">");
    return [{ ...base, tipo: "grupo", mes: "", lado: "grupo", nome: new RegExp(nome), campos: [{ campo: "cat", de, para }], ...(Number.isFinite(v) ? { valor: v } : {}) }];
  }
  let meses = [""];
  if (!COM_MES.has(cabeca[0]) && COM_MES.has(cabeca[1])) { const m = cabeca.shift()!, i = SIGLA.indexOf(m.replace("+", "")); if (i < 0) throw new Error(`mês que não existe em "${linha}"`); meses = m.endsWith("+") ? SIGLA.slice(i) : [m]; }
  const lado = cabeca.shift()!, nome = new RegExp(cabeca.join(" "));
  const campos: Regra["campos"] = [];
  if (sinal) for (const x of resto.split(" ").filter(Boolean)) campos.push(/^d(\d+|\*)$/.test(x) ? { campo: "dia", para: x.slice(1) } : /^\d+\/\d+$/.test(x) ? { campo: "dia", para: x } : /^[\d.]+$/.test(x) ? { campo: "valor", para: x } : /^(?:debito|pix|dinheiro|credito|boleto|vr)$/.test(x) ? { campo: "forma", para: x } : { campo: "sit", para: x });
  else for (const x of resto.split(", ").filter(Boolean)) { const [, campo, r] = x.match(/^(\S+) (.*)$/)!, [de, para] = r.includes(">") ? r.split(">") : [undefined, r]; campos.push({ campo: campo === "data" ? "dia" : campo, de: de || undefined, para }); }
  return meses.map((mes) => ({ ...base, tipo: sinal === "+" ? "entra" : sinal === "-" ? "sai" : "muda", mes, lado, nome, campos }));
}
const bate = (tem: unknown, quer: string | undefined): boolean => {
  if (quer === undefined || quer === "*") return true;
  if (quer.startsWith("~")) return new RegExp(quer.slice(1)).test(semAcento(String(tem ?? "")));
  return typeof tem === "number" ? Math.abs(tem - Number(quer)) < 0.005 : semAcento(String(tem ?? "")) === semAcento(quer);
};
const doItem = (l: Linha, r: Regra) => l.lado === r.lado && l.mes === r.mes && r.nome.test(semAcento(l.nome));
const servemNovo = (x: Linha, r: Regra) => r.campos.every((c) => (c.campo === "nome" ? c.para === "*" || new RegExp(c.para).test(semAcento(x.nome)) : bate((x as D)[c.campo] ?? 0, c.para)));
function virou(a: Linha, b: Linha, r: Regra): boolean {
  if (a.lado !== b.lado || !servemNovo(b, r)) return false;
  const dito = new Set(r.campos.map((c) => c.campo));
  if (!dito.has("nome") && !r.nome.test(semAcento(b.nome))) return false;
  if (!dito.has("mes") && a.mes !== b.mes) return false;
  return (["valor", "dia", "sit", "parte", "voltou", "alvo", "prazo", "forma"] as const).every((k) => dito.has(k) || (a[k] ?? 0) === (b[k] ?? 0));
}
export interface Conferido {
  /** mudou exatamente o que devia */
  certo: boolean;
  /** as regras que aconteceram e as que faltaram, na alternativa que mais se parece */
  fez: string[]; faltou: string[];
  /** mudanças em coisa que o pedido não tocava */
  fora: string[];
  /** o item certo, mas de outro jeito */
  diferente: string[];
  /** a mudança certa também foi para os meses seguintes */
  outrosMeses: boolean;
  /** entrou uma linha nova e a que ela devia mudar ou trocar continua lá */
  emDobro: boolean;
  /** uma parte da mudança passa dinheiro de um lugar para outro ("142 vira 74, e 68 pagos"), e só um dos lados aconteceu: o resto sumiu, ou contou duas vezes */
  furo: boolean;
  /** só o dia do que já caiu ou já foi pago ficou diferente */
  soODia?: true;
  /** o que passou a valer, para ver se a resposta contou */
  novos: { a?: Linha; b: Linha; campos: string[] }[];
}
/** `dela`: o que ela disse, e o que o app tinha feito antes. A marca de "ainda falta" no próprio item pedido não é erro. */
export function conferir(tudo: Mudou, alternativas: string[][], dela?: { frases: string[]; antesDeu?: string[][] }): Conferido {
  const citados = [...alternativas, ...(dela?.antesDeu ?? [])].flat().flatMap(ler), falou = new Set((dela?.frases ?? []).flatMap((f) => semAcento(f).split(/[^a-z0-9]+/)).filter((w) => w.length > 2 && !/^(?:dos?|das?|por|com|que|nao|para|pra)$/.test(w)));
  const doPedido = (nome: string) => citados.some((r) => r.nome.test(nome)) || nome.split(/[^a-z0-9]+/).some((w) => falou.has(w));
  const m: Mudou = { ...tudo, ajustes: tudo.ajustes.filter((a) => !(a.nome.startsWith(MARCA) && doPedido(semAcento(a.nome.slice(MARCA.length))))) };
  const x = comparado(m, alternativas);
  if (x.certo) return x;
  // "caiu ontem" anotado com a data de hoje: o dinheiro está certo, o dia não
  const solto = comparado(m, alternativas.map((a) => a.map((l) => (/>(?:caiu|paga)/.test(l) ? l.replace(/dia \S+>\d+/, "dia *") : l))));
  return solto.certo ? { ...solto, soODia: true } : x;
}
/** Quanto a regra põe (ou tira) da soma. Null: tira um valor que não está escrito. */
const soma = (r: Regra): number | null => {
  const v = r.campos.find((c) => c.campo === "valor");
  if (r.tipo === "grupo" || !["pagar", "gasto", "cartao"].includes(r.lado)) return 0;
  if (r.tipo === "sai") return v ? -Number(v.para) : null;
  return r.tipo === "entra" ? Number(v?.para ?? 0) : v?.de ? Number(v.para) - Number(v.de) : 0;
};
/** Esta alternativa só troca o dinheiro de lugar (o que sai de uma linha entra em outra), e uma parte aconteceu sem a outra. */
function temFuro(usadas: Regra[], faltou: Regra[]): boolean {
  const todas = [...usadas, ...faltou].filter((r) => !r.livre), v = todas.map(soma), sabidas = r2(v.reduce<number>((s, x) => s + (x ?? 0), 0)), semValor = v.filter((x) => x == null).length;
  const troca = v.filter((x) => x !== 0).length > 1 && (semValor ? semValor === 1 && sabidas > 0.004 : Math.abs(sabidas) < 0.011);
  return troca && usadas.some((r) => !r.livre && soma(r) !== 0) && faltou.some((r) => soma(r) !== 0);
}
function comparado(m: Mudou, todasAsAlternativas: string[][]): Conferido {
  // "não mudar nada e perguntar" só serve a quem não mudou nada: com alguma mudança, a comparação é com o que era para mudar
  const fazem = todasAsAlternativas.filter((a) => a.some((l) => !l.trim().startsWith("?"))), alternativas = fazem.length && !nadaMudou(m) ? fazem : todasAsAlternativas;
  let melhor: { usadas: Regra[]; faltou: Regra[]; R: Linha[]; A: Linha[]; G: Mudou["grupos"]; novos: Conferido["novos"] } | null = null;
  const nota = (x: NonNullable<typeof melhor>) => x.faltou.length * 100 + x.R.length + x.A.length + x.G.length - x.usadas.length;
  for (const alt of alternativas) {
    const regras = alt.flatMap(ler).sort((a, b) => Number(a.livre) - Number(b.livre));
    let voltas = 0;
    const tentar = (i: number, e: NonNullable<typeof melhor>) => {
      if (++voltas > 20_000) return;
      if (i === regras.length) { if (!melhor || nota(e) < nota(melhor)) melhor = e; return; }
      const r = regras[i], sem = <T,>(l: T[], x: T) => l.filter((y) => y !== x);
      let achou = false;
      if (r.tipo === "grupo") {
        const g = e.G.find((x) => r.nome.test(semAcento(x.nome)) && (r.valor == null || Math.abs(x.valor - r.valor) < 0.005) && new RegExp(r.campos[0].para).test(semAcento(x.para)));
        if (g) { achou = true; tentar(i + 1, { ...e, usadas: [...e.usadas, r], G: sem(e.G, g) }); }
      } else if (r.tipo === "entra") {
        for (const b of e.A.filter((x) => doItem(x, r) && servemNovo(x, r))) { achou = true; tentar(i + 1, { ...e, usadas: [...e.usadas, r], A: sem(e.A, b), novos: [...e.novos, { b, campos: r.campos.filter((c) => c.campo !== "sit" && c.para !== "*" && !(c.campo === "dia" && c.para === "12")).map((c) => c.campo) }] }); }
      } else if (r.tipo === "sai") {
        for (const a of e.R.filter((x) => doItem(x, r) && servemNovo(x, r))) { achou = true; tentar(i + 1, { ...e, usadas: [...e.usadas, r], R: sem(e.R, a) }); }
      } else {
        for (const a of e.R.filter((x) => doItem(x, r) && r.campos.every((c) => c.campo === "nome" || bate((x as D)[c.campo] ?? 0, c.de)))) for (const b of e.A.filter((x) => virou(a, x, r))) { achou = true; tentar(i + 1, { ...e, usadas: [...e.usadas, r], R: sem(e.R, a), A: sem(e.A, b), novos: [...e.novos, { a, b, campos: r.campos.filter((c) => c.para !== "*" && !(c.campo === "dia" && r.campos.some((k) => k.campo === "sit"))).map((c) => c.campo) }] }); }
      }
      if (!achou) tentar(i + 1, r.livre ? e : { ...e, faltou: [...e.faltou, r] });
    };
    tentar(0, { usadas: [], faltou: [], R: m.sai, A: m.entra, G: m.grupos, novos: [] });
  }
  const x = melhor!;
  const todas = alternativas.flat().flatMap(ler), porGrupo = todas.some((r) => r.tipo === "grupo");
  // do pedido é a linha do mesmo lado com o nome de alguma regra (o nome novo também conta)
  const doPedido = (l: Linha) => todas.some((r) => r.lado === l.lado && (r.nome.test(semAcento(l.nome)) || r.campos.some((c) => c.campo === "nome" && c.para !== "*" && new RegExp(c.para).test(semAcento(l.nome)))));
  const ultimoMes = (l: Linha) => Math.max(...todas.filter((r) => r.lado === l.lado && r.nome.test(semAcento(l.nome))).flatMap((r) => [r.mes, ...r.campos.filter((c) => c.campo === "mes").map((c) => c.para)]).map((k) => SIGLA.indexOf(k)));
  // o grupo que mudou por causa do nome novo não é erro; o que ele guardou da vida dela ("sobre") também não
  const G = porGrupo ? x.G : [], J = m.ajustes.filter((a) => a.nome !== "sobre" && !(porGrupo && ["separa", "categoriasProprias", "regrasCategoria"].includes(a.nome)));
  const sobraFora = { sai: x.R.filter((l) => !doPedido(l)), entra: x.A.filter((l) => !doPedido(l)), grupos: G.filter((g) => !todas.some((r) => r.tipo === "grupo" && r.nome.test(semAcento(g.nome)))), ajustes: J };
  const sobraDele = { sai: x.R.filter(doPedido), entra: x.A.filter(doPedido), grupos: G.filter((g) => !sobraFora.grupos.includes(g)), ajustes: [] };
  const certo = !x.faltou.length && nadaMudou(sobraFora) && nadaMudou(sobraDele);
  return {
    certo, fez: [...new Set(x.usadas.map((r) => r.bruta))], faltou: [...new Set(x.faltou.map((r) => r.bruta))],
    fora: porExtenso(sobraFora), diferente: porExtenso(sobraDele),
    outrosMeses: !x.faltou.length && nadaMudou(sobraFora) && !nadaMudou(sobraDele) && [...sobraDele.sai, ...sobraDele.entra].every((l) => l.mes && SIGLA.indexOf(l.mes) > ultimoMes(l)),
    emDobro: x.faltou.some((r) => (r.tipo === "sai" || r.tipo === "muda") && (sobraDele.entra.some((l) => l.lado === r.lado) || x.usadas.some((u) => u.tipo === "entra" && u.lado === r.lado))) && !sobraDele.sai.length,
    furo: !certo && temFuro(x.usadas, x.faltou),
    novos: x.novos,
  };
}
/** As linhas da conta para onde cada regra aponta: tem de ser uma só (nenhuma ou várias é erro da prova). */
export function aponta(foto: Foto, regra: string): { regra: string; mes: string; achou: string[] }[] {
  return ler(regra).filter((r) => r.tipo !== "entra").map((r) => ({
    regra, mes: r.mes,
    achou: r.tipo === "grupo"
      ? Object.values(foto.grupos).filter((g) => r.nome.test(semAcento(g.nome)) && (r.valor == null || r.valor === g.valor) && (!r.campos[0].de || new RegExp(semAcento(r.campos[0].de)).test(semAcento(g.cat)))).map((g) => `${g.nome} ${reais(g.valor)} (${g.cat})`)
      : foto.linhas.filter((l) => doItem(l, r) && (r.tipo === "sai" ? servemNovo(l, r) : r.campos.every((c) => c.campo === "nome" || bate((l as D)[c.campo] ?? 0, c.de)))).map((l) => umaLinha(l)),
  }));
}
/** As regras de um pedido foram escritas direito? (erro de digitação na prova aparece logo, e não como falha do app) */
export const validar = (alternativas: string[][]) => { alternativas.flat().forEach(ler); };
