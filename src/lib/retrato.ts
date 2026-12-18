// O retrato da pessoa: a média do que ela gasta por categoria, tirada dos meses passados que o extrato mostrou.
// Os meses passados não viram meses do app (o Livre, o saldo e a meta do mês atual não mudam): fica guardado só
// o total de cada categoria em cada mês, por banco, para as médias.
import { monthShort } from "./dates";
import { r2 } from "./money";
import { categorizarCom, type RegraCat } from "./categorias";
import type { GrupoExtrato } from "./extrato";
import { fold } from "./text";

export type ClasseRetrato = "gasto" | "entrada" | "fatura_cartao" | "pix_pessoa";
/** Um pedaço do que o extrato mostrou num mês: a classe, a categoria (nos gastos) e os valores, um por lançamento. */
export interface ParcelaRetrato {
  mes: string;
  classe: ClasseRetrato;
  categoria?: string;
  valores: number[];
}
export interface RetratoGuardado {
  /** "banco|AAAA-MM": o total de cada categoria, o que entrou e quantos lançamentos foram lidos */
  fontes: Record<string, { cats: Record<string, number>; entra: number; n: number }>;
  atualizadoEm: string;
}
export interface RetratoDados {
  /** os meses que entram na média (AAAA-MM), em ordem */
  meses: string[];
  /** as 4 maiores e "O resto", em reais inteiros */
  fatias: { nome: string; valor: number; resto?: boolean }[];
  sai: number;
  entra: number;
  sobra: number;
  /** quanto da média é fatura do cartão (o extrato não mostra o que tem dentro) */
  fatura: number;
}

export const CAT_FATURA = "Fatura do cartão";
export const CAT_PIX = "Pix para pessoas";
const MES = /^\d{4}-\d{2}$/;
const MAX_MESES = 3;

/** Sem o Claude: o mesmo resumo tirado dos grupos que o leitor próprio montou (ele lê todos os lançamentos). */
export function parcelasDosGrupos(grupos: GrupoExtrato[], regras?: readonly RegraCat[] | null): ParcelaRetrato[] {
  const mapa = new Map<string, ParcelaRetrato>();
  for (const g of grupos) {
    if (g.natureza === "transferencia_propria" || g.natureza === "investimento") continue;
    const classe: ClasseRetrato = g.natureza === "fatura_cartao" ? "fatura_cartao" : g.tipo === "entrada" ? "entrada" : "gasto";
    const categoria = classe === "gasto" ? categorizarCom(g.nome, regras) : undefined;
    for (const o of g.ocorrencias) {
      const mes = o.data.slice(0, 7);
      if (!MES.test(mes) || !(o.valor > 0)) continue;
      const k = `${mes}|${classe}|${categoria ?? ""}`;
      const p = mapa.get(k) ?? { mes, classe, ...(categoria ? { categoria } : {}), valores: [] };
      p.valores.push(o.valor);
      mapa.set(k, p);
    }
  }
  return [...mapa.values()];
}

/** Guarda o que este extrato mostrou. O mesmo banco e mês mandado de novo troca o que havia (não soma em dobro). */
export function guardarRetrato(atual: RetratoGuardado | undefined, parcelas: ParcelaRetrato[], banco: string | null, agora: string): RetratoGuardado {
  const fontes = { ...(atual?.fontes ?? {}) };
  const novos = new Map<string, { cats: Record<string, number>; entra: number; n: number }>();
  for (const p of parcelas) {
    if (!MES.test(p.mes)) continue;
    const vs = p.valores.filter((v) => Number.isFinite(v) && v > 0);
    if (!vs.length) continue;
    const f = novos.get(p.mes) ?? { cats: {}, entra: 0, n: 0 };
    const total = r2(vs.reduce((s, v) => s + v, 0));
    if (p.classe === "entrada") f.entra = r2(f.entra + total);
    else {
      const cat = p.classe === "fatura_cartao" ? CAT_FATURA : p.classe === "pix_pessoa" ? CAT_PIX : p.categoria?.trim() || "Outros";
      f.cats[cat] = r2((f.cats[cat] ?? 0) + total);
    }
    f.n += vs.length;
    novos.set(p.mes, f);
  }
  const b = fold(banco ?? "").trim();
  for (const [mes, f] of novos) {
    const k = `${b}|${mes}`;
    // um extrato só dos últimos dias não apaga o mês inteiro que já foi lido
    if (!fontes[k] || f.n >= fontes[k].n) fontes[k] = f;
  }
  // só os 12 meses mais novos ficam guardados
  const meses = [...new Set(Object.keys(fontes).map((k) => k.split("|")[1]))].sort().slice(-12);
  for (const k of Object.keys(fontes)) if (!meses.includes(k.split("|")[1])) delete fontes[k];
  return { fontes, atualizadoEm: agora };
}

/** A média dos meses passados (até 3, os mais novos). null enquanto não há um mês passado lido. */
export function retratoDe(g: RetratoGuardado | undefined, hoje: string): RetratoDados | null {
  if (!g) return null;
  const mesHoje = hoje.slice(0, 7);
  const porMes = new Map<string, { cats: Record<string, number>; entra: number; n: number }>();
  for (const [k, f] of Object.entries(g.fontes)) {
    const mes = k.split("|")[1];
    if (!MES.test(mes) || mes >= mesHoje) continue;
    const m = porMes.get(mes) ?? { cats: {}, entra: 0, n: 0 };
    for (const [c, v] of Object.entries(f.cats)) m.cats[c] = (m.cats[c] ?? 0) + v;
    m.entra += f.entra;
    m.n += f.n;
    porMes.set(mes, m);
  }
  let meses = [...porMes.keys()].sort().slice(-MAX_MESES);
  // um mês que veio pela metade (poucos lançamentos perto dos outros) puxaria a média para baixo
  const maior = Math.max(0, ...meses.map((m) => porMes.get(m)!.n));
  if (meses.length > 1) meses = meses.filter((m) => porMes.get(m)!.n >= maior * 0.3);
  if (!meses.length) return null;
  const soma: Record<string, number> = {};
  let entra = 0;
  for (const m of meses) {
    const x = porMes.get(m)!;
    for (const [c, v] of Object.entries(x.cats)) soma[c] = (soma[c] ?? 0) + v;
    entra += x.entra;
  }
  const media = (v: number) => Math.round(v / meses.length);
  const todas = Object.entries(soma).map(([nome, v]) => ({ nome, valor: media(v) })).filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor);
  if (!todas.length) return null;
  // "Outros" não diz para onde o dinheiro foi: vai sempre para "O resto"
  const nomeadas = todas.filter((x) => x.nome !== "Outros");
  const top = nomeadas.slice(0, 4);
  const resto = todas.filter((x) => !top.includes(x)).reduce((s, x) => s + x.valor, 0);
  const fatias = [...top, ...(resto > 0 ? [{ nome: "O resto", valor: resto, resto: true }] : [])];
  const sai = fatias.reduce((s, x) => s + x.valor, 0);
  const entraMedia = media(entra);
  return { meses, fatias, sai, entra: entraMedia, sobra: entraMedia - sai, fatura: todas.find((x) => x.nome === CAT_FATURA)?.valor ?? 0 };
}

export const reais = (v: number) => `R$ ${Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;

/** "out e nov" */
export function mesesDoRetrato(r: RetratoDados): string {
  const n = r.meses.map((m) => monthShort(m).split("/")[0].toLowerCase());
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}` : n[0] ?? "";
}

export const NOTA_FATURA = "A fatura do cartão entra inteira: o extrato do banco não mostra o que tem dentro dela.";

/** A linha que vai junto do card no WhatsApp. */
export function legendaRetrato(r: RetratoDados): string {
  const maiores = r.fatias.filter((f) => !f.resto).slice(0, 2).map((f) => f.nome.toLowerCase());
  return [
    `*Seu retrato* (média de ${mesesDoRetrato(r)}): você gasta uns *${reais(r.sai)}* por mês${maiores.length ? `, a maior parte com ${maiores.join(" e ")}` : ""}.`,
    r.fatura ? NOTA_FATURA : "",
    "Fica guardado: quando quiser ver de novo, mande *meu retrato*.",
  ].filter(Boolean).join("\n");
}

/** O retrato em texto (na conversa do app, ou quando a imagem não vai). */
export function retratoTexto(r: RetratoDados): string {
  return [
    `*Seu retrato* (média de ${mesesDoRetrato(r)})`,
    `Você gasta em média *${reais(r.sai)}* por mês:`,
    ...r.fatias.map((f) => `• ${f.nome} ${reais(f.valor)}`),
    r.entra ? `Entra ${reais(r.entra)} · Sai ${reais(r.sai)} · ${r.sobra >= 0 ? "Sobra" : "Falta"} ${reais(r.sobra)}` : "",
    r.fatura ? NOTA_FATURA : "",
  ].filter(Boolean).join("\n");
}

/** O total de cada categoria em cada mês que o extrato mostrou (para a aba Resumo). */
export function catsPorMesGuardado(g: RetratoGuardado | undefined): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const [k, f] of Object.entries(g?.fontes ?? {})) {
    const mes = k.split("|")[1];
    if (!MES.test(mes)) continue;
    out[mes] ??= {};
    for (const [c, v] of Object.entries(f.cats)) out[mes][c] = r2((out[mes][c] ?? 0) + v);
  }
  return out;
}
