// O revisor dos documentos: depois da leitura, outro Claude recebe o mesmo documento, a lista que saiu dele e os pontos
// em que a conta não fecha com o saldo do banco. Ele devolve só as correções (por isso é rápido), e quem aplica e confere é
// o app: uma correção que afasta a conta do saldo do banco não entra. Aqui fica a parte sem Claude: o que ele recebe, o
// que o app aceita de volta e quando vale a pena chamar.
import { fold } from "./text";
import { juntarPedacos, lerLinha, type LancLido, type PedacoLido } from "./extratoLinhas";

const cent = (n: number) => Math.round(n * 100);
const comSinal = (l: { valor: number; entrada: boolean }) => (l.entrada ? cent(l.valor) : -cent(l.valor));
const DATA = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const reais = (c: number) => `R$ ${(Math.abs(c) / 100).toFixed(2).replace(".", ",")}`;
const diaBr = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Um trecho entre dois saldos impressos. `dif` em centavos: quanto falta (positivo) ou sobra (negativo) nos lançamentos. */
export interface TrechoConferido { de: string | null; ate: string; dif: number }

/** Confere cada trecho entre dois saldos que o extrato mostra. Lista vazia: não dá para provar nada (sem dois saldos). */
export function trechosConferidos(p: PedacoLido): TrechoConferido[] {
  if (!p.lancs.length) return [];
  const pontos = new Map<string, number>();
  for (const m of p.meio) pontos.set(m.d, cent(m.v));
  if (p.final) pontos.set(p.final.data, cent(p.final.valor));
  const datas = [...pontos.keys()].sort();
  const out: TrechoConferido[] = [];
  let antes: { d: string | null; v: number } | null = p.inicial != null ? { d: null, v: cent(p.inicial) } : null;
  for (const [i, d] of datas.entries()) {
    const v = pontos.get(d)!;
    if (antes) {
      const de = antes.d;
      const soma = p.lancs.filter((l) => l.data <= d && (de == null || l.data > de)).reduce((s, l) => s + comSinal(l), 0);
      const dif = v - antes.v - soma;
      // na emenda de dois pedaços o saldo pode ser do meio do dia: quem prova é o saldo seguinte
      if (dif && i < datas.length - 1 && p.emendas?.includes(d)) continue;
      out.push({ de, ate: d, dif });
    }
    antes = { d, v };
  }
  return out;
}

/** Quanto a leitura erra, em centavos, somando os trechos. Null: o extrato não mostra saldo que prove. */
export function erroDaLeitura(p: PedacoLido): number | null {
  const ts = trechosConferidos(p);
  return ts.length ? ts.reduce((s, t) => s + Math.abs(t.dif), 0) : null;
}

/** Lançamentos sem prova a partir dos quais vale conferir de novo (um print com três linhas não precisa). */
export const SEM_PROVA_MIN = 6;

/** Um pedaço do extrato (ou ele inteiro) com o que se sabe da leitura dele. */
export interface ParteLida { p: PedacoLido; /** linhas que vieram ilegíveis */ perdidas?: number; /** quem leu foi o reserva */ reserva?: boolean }
/** Os pedaços juntos, como o app monta a conta. */
export const contaDe = (ps: PedacoLido[]): PedacoLido => (ps.length > 1 ? { ...juntarPedacos(ps), inicial: ps[0].inicial } : ps[0]);

/**
 * Quais pedaços vão para o revisor: os que pegam um trecho em que a conta não fecha, os que vieram com linha ilegível ou
 * do reserva e, sem saldo nenhum que prove, todos. A conta é a do arquivo inteiro: a página vira no meio do dia, e um
 * pedaço sozinho parece errado sem estar.
 */
export function quemRevisar(ps: ParteLida[], soErros = false): { i: number; trechos: TrechoConferido[] }[] {
  const ts = trechosConferidos(contaDe(ps.map((x) => x.p)));
  const ruins = ts.filter((t) => t.dif);
  const lista = ps.flatMap((x, i) => {
    const ds = x.p.lancs.map((l) => l.data).sort();
    const meus = ruins.filter((t) => ds.length > 0 && ds[0] <= t.ate && (t.de == null || ds[ds.length - 1] > t.de));
    const suspeito = !soErros && Boolean(x.perdidas || x.reserva || (!ts.length && x.p.lancs.length >= SEM_PROVA_MIN));
    // fecha sozinho, do primeiro ao último lançamento: a diferença do trecho está em outro pedaço
    const meu = trechosConferidos(x.p);
    const fecha = meu.length > 0 && meu.every((t) => !t.dif) && ds[ds.length - 1] <= x.p.final!.data;
    return meus.length || suspeito ? [{ i, trechos: meus, inocente: fecha && !suspeito }] : [];
  });
  const culpados = lista.filter((x) => !x.inocente);
  return (culpados.length ? culpados : lista).map(({ i, trechos }) => ({ i, trechos }));
}

const linhaDe = (l: LancLido) =>
  `${l.data}|${(comSinal(l) / 100).toFixed(2)}|${l.tipo}|${l.categoria ?? ""}|${l.nome}${l.parcelasTotal ? `|${l.parcelaAtual}/${l.parcelasTotal}` : ""}`;

/** O que o revisor recebe: a leitura numerada, os saldos lidos e onde a conta não fecha. `pedaco`: é só parte do arquivo. */
export function paraRevisar({ p, perdidas = 0 }: ParteLida, ruins: TrechoConferido[], temProva: boolean, pedaco = false): string {
  return [
    "LEITURA A REVISAR (NÚMERO|DATA|VALOR|TIPO|CATEGORIA|NOME):",
    ...p.lancs.map((l, i) => `${i + 1}|${linhaDe(l)}`),
    "",
    `Saldo inicial lido: ${p.inicial == null ? "nenhum" : p.inicial.toFixed(2)}`,
    `Saldos lidos no meio: ${p.meio.length ? p.meio.map((m) => `${diaBr(m.d)} ${m.v.toFixed(2)}`).join("; ") : "nenhum"}`,
    `Saldo final lido: ${p.final ? `${p.final.valor.toFixed(2)} em ${diaBr(p.final.data)}` : "nenhum"}`,
    "",
    ruins.length
      ? `A CONTA NÃO FECHA:\n${ruins.map((t) => `- ${t.de ? `depois de ${diaBr(t.de)} até` : "do começo até"} ${diaBr(t.ate)}: os lançamentos ${t.dif > 0 ? "somam a menos" : "somam a mais"} ${reais(t.dif)} (falta ${t.dif > 0 ? "uma entrada, ou sobra uma saída" : "uma saída, ou sobra uma entrada"}, ou um valor, um sinal ou um saldo foi lido errado).`).join("\n")}${pedaco ? "\nO trecho pode continuar em outro pedaço do extrato, e a diferença pode estar lá: se aqui está tudo certo, devolva a lista vazia." : ""}`
      : temProva ? "A conta fecha com os saldos do extrato." : "O extrato não mostra saldo que prove a conta: compare linha por linha com o documento.",
    perdidas ? `${perdidas} ${perdidas === 1 ? "linha veio ilegível e ficou" : "linhas vieram ilegíveis e ficaram"} de fora desta lista.` : "",
  ].filter((x, i, xs) => x || xs[i - 1]).join("\n");
}

/** "2026-07-05|-87.40|compra|Mercado|Boa Vista" vira lançamento (as mesmas regras da leitura). */
function lancDe(campos: string[]): LancLido | null {
  const [data = "", ...resto] = campos;
  return DATA.test(data) ? lerLinha([data.slice(8), ...resto].join("|"), data.slice(0, 7)) : null;
}

/** Aplica o que o revisor devolveu. Linha que o app não entende é ignorada. */
export function aplicarCorrecoes(p: PedacoLido, linhas: string[]): { p: PedacoLido; feitas: number } {
  const lancs: (LancLido | null)[] = [...p.lancs];
  const novos: LancLido[] = [];
  let { inicial, final } = p;
  let meio = [...p.meio];
  let feitas = 0;
  for (const linha of linhas) {
    const [acao = "", ...c] = linha.split("|").map((x) => x.trim());
    const qual = fold(acao).replace(/[^a-z]/g, "");
    const n = Number(c[0]) - 1;
    if (qual === "tirar" && lancs[n]) { lancs[n] = null; feitas++; }
    else if (qual === "trocar" && lancs[n]) {
      const l = lancDe(c.slice(1));
      if (l && linhaDe(l) !== linhaDe(lancs[n]!)) { lancs[n] = l; feitas++; }
    } else if (qual === "faltou") {
      const l = lancDe(c);
      if (l) { novos.push(l); feitas++; }
    } else if (/^saldo(inicial|final|nomeio)$/.test(qual) && DATA.test(c[0] ?? "") && c[1] && Number.isFinite(Number(c[1]))) {
      const v = cent(Number(c[1])) / 100;
      if (qual === "saldoinicial") inicial = v;
      else if (qual === "saldofinal") final = { valor: v, data: c[0] };
      else meio = [...meio.filter((m) => m.d !== c[0]), { d: c[0], v }].sort((a, b) => a.d.localeCompare(b.d));
      feitas++;
    }
  }
  // a ordem do arquivo se mantém; o que faltou entra no fim do dia dele
  const out = lancs.filter((l): l is LancLido => l != null);
  for (const l of novos) {
    let i = out.length;
    while (i > 0 && out[i - 1].data > l.data) i--;
    out.splice(i, 0, l);
  }
  return { p: { ...p, lancs: out, inicial, final, meio }, feitas };
}

/** A revisão entra? Com prova, só se a conta não piorar; sem prova, só se não virar outra leitura (`linhas`: quantas tem o pedaço). */
export function revisaoVale(antes: PedacoLido, depois: PedacoLido, feitas: number, linhas = antes.lancs.length): boolean {
  if (!feitas) return false;
  const a = erroDaLeitura(antes), d = erroDaLeitura(depois);
  if (a != null) return d != null && d <= a;
  // sem saldo para provar: mexer em quase tudo é sinal de que o revisor se perdeu
  return d === 0 || feitas <= Math.max(4, Math.ceil(linhas * 0.3));
}

// ───────── o conjunto (muitos meses): o que é cada nome ─────────

/** Muitos meses ou um arquivo em partes: vale olhar tudo junto. */
export const precisaVerConjunto = (lancs: LancLido[], partes = 1): boolean => lancs.length >= 40 && (partes > 1 || new Set(lancs.map((l) => l.data.slice(0, 7))).size >= 3);

const MAX_NOMES_CONJUNTO = 350;
export interface NomeDoConjunto { chave: string; nome: string; entrada: boolean; tipo: string; categoria: string; vezes: number; meses: number; menor: number; maior: number; total: number }
const chaveDoNome = (l: LancLido) => `${l.entrada ? "e" : "s"}|${l.tipo}|${l.categoria ?? ""}|${fold(l.nome).trim()}`;

/** Cada nome do extrato uma vez só, com quantas vezes, em quantos meses e quanto. Os que mais pesam vêm primeiro se forem demais. */
export function nomesDoConjunto(lancs: LancLido[]): NomeDoConjunto[] {
  const m = new Map<string, NomeDoConjunto & { ms: Set<string> }>();
  for (const l of lancs) {
    const chave = chaveDoNome(l);
    const x = m.get(chave) ?? { chave, nome: l.nome, entrada: l.entrada, tipo: l.tipo, categoria: l.categoria ?? "", vezes: 0, meses: 0, menor: l.valor, maior: l.valor, total: 0, ms: new Set<string>() };
    x.vezes++;
    x.ms.add(l.data.slice(0, 7));
    x.meses = x.ms.size;
    x.menor = Math.min(x.menor, l.valor);
    x.maior = Math.max(x.maior, l.valor);
    x.total = Math.round((x.total + l.valor) * 100) / 100;
    m.set(chave, x);
  }
  return [...m.values()].sort((a, b) => b.total - a.total).slice(0, MAX_NOMES_CONJUNTO).sort((a, b) => fold(a.nome).localeCompare(fold(b.nome))).map(({ ms: _, ...x }) => x);
}
export const linhasDoConjunto = (ns: NomeDoConjunto[]): string =>
  ns.map((n, i) => `${i + 1}|${n.entrada ? "ENTROU" : "SAIU"}|${n.tipo}|${n.categoria}|${n.nome}|${n.vezes}x em ${n.meses} ${n.meses === 1 ? "mês" : "meses"}|${n.menor.toFixed(2)}${n.maior !== n.menor ? ` a ${n.maior.toFixed(2)}` : ""}`).join("\n");

/** Troca só o que é cada nome (tipo, categoria e nome). Data, valor e sinal nunca mudam aqui. */
export function aplicarNoConjunto(lancs: LancLido[], ns: NomeDoConjunto[], linhas: string[]): { lancs: LancLido[]; feitas: number } {
  const troca = new Map<string, [string, string, string]>();
  for (const linha of linhas) {
    const [n, tipo = "", cat = "", ...resto] = linha.split("|").map((x) => x.trim());
    const alvo = ns[Number(n) - 1];
    const nome = resto.join(" ").trim();
    if (alvo && nome && tipo) troca.set(alvo.chave, [tipo, cat, nome]);
  }
  let feitas = 0;
  const mudou = new Set<string>();
  const out = lancs.map((l) => {
    const t = troca.get(chaveDoNome(l));
    if (!t) return l;
    const novo = lancDe([l.data, (comSinal(l) / 100).toFixed(2), ...t, ...(l.parcelasTotal ? [`${l.parcelaAtual}/${l.parcelasTotal}`] : [])]);
    if (!novo || linhaDe(novo) === linhaDe(l)) return l;
    if (!mudou.has(chaveDoNome(l))) { mudou.add(chaveDoNome(l)); feitas++; }
    return novo;
  });
  return { lancs: out, feitas };
}

// ───────── o registro das leituras (só contas do app, sem dado de ninguém) ─────────

/** Uma leitura de documento, para saber quanto demora e quanto o revisor acerta. Nenhum nome, valor ou pessoa. */
export interface RegistroLeitura {
  em: string;
  tipo: "extrato" | "fatura" | "arquivo";
  paginas?: number;
  meses: number;
  lancamentos: number;
  segundos: number;
  /** o revisor entrou */
  revisou: boolean;
  /** quantas correções dele valeram */
  correcoes: number;
  /** a conta fechou com o saldo do banco no fim (null: o documento não mostra saldo) */
  fechou: boolean | null;
  /** o Opus não respondeu e o reserva leu alguma parte */
  reserva?: true;
}
export const LEITURAS_GUARDADAS = 40;

/** O resumo das últimas leituras, para a Gestão e para o registro. Null: ainda não houve nenhuma. */
export function resumoDasLeituras(xs: RegistroLeitura[] | undefined): { n: number; meio: number; maior: number; revisadas: number; corrigidas: number; fechou: number; comProva: number } | null {
  if (!xs?.length) return null;
  const t = xs.map((x) => x.segundos).sort((a, b) => a - b);
  return {
    n: xs.length, meio: t[Math.floor(t.length / 2)], maior: t[t.length - 1],
    revisadas: xs.filter((x) => x.revisou).length, corrigidas: xs.filter((x) => x.correcoes > 0).length,
    fechou: xs.filter((x) => x.fechou).length, comProva: xs.filter((x) => x.fechou != null).length,
  };
}
