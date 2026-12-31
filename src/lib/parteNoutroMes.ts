// O ganho de um mês que passou, de que caiu só uma parte: ela entrou no mês em que caiu, como outro ganho (receberDeAntes.ts), e o resto
// ficou no mês dele. Para quem fala com o app é um ganho só ("o plantão não pagou nada"). Aqui os dois viram um para o plano do cérebro
// (mudancas.ts) ler, conferir e contar como se a parte tivesse caído nele, e cada parte continua no dia e no mês em que entrou.
// Funções puras (sem servidor). Por enquanto só no modo teste.
import { acharItem, type ItemDela } from "./itens";
import { parseValor, r2 } from "./money";
import type { OndeEstava, Mudanca, PedidoDePlano, Plano } from "./mudancas";
import { aParteCaiu, pelaMetade } from "./parteQueCaiu";
import type { Income } from "./finance";
import type { Doc } from "./store";
import { fold } from "./text";

/** As partes que entraram noutro mês: quanto cada uma valia, e quanto vale agora (0: não caiu). `propria`: a que caiu no mês dele. */
export interface PartesDeFora { partes: { id: number; em: string; era: number; valor: number }[]; propria: number; mudouPropria: boolean }

const cita = (m: Mudanca, x: ItemDela) => m.itens.some((i) => acharItem(i, [x])), nega = (m: Mudanca) => m.faz === "mudar" && m.campo === "feito" && fold(m.para).trim() === "nao";
const citar = (x: ItemDela) => `${x.codigo} ${x.nome}`, tirar = (m: Mudanca, eles: ItemDela[]): Mudanca[] => { const itens = m.itens.filter((i) => !acharItem(i, eles)); return itens.length ? [{ ...m, itens }] : []; };

/**
 * "O plantão não pagou nada", e o cérebro citou só o que falta dele: a parte que entrou noutro mês entra na dúvida também. Se ele citou a
 * parte, e a frase é do que falta ("o resto não caiu"), quem não caiu é o ganho.
 */
export function comAsPartes(plano: Plano, itens: ItemDela[], p: Pick<PedidoDePlano, "texto" | "parte">): { plano: Plano; parte?: PedidoDePlano["parte"] } {
  const parte = { ...p.parte }, mudancas = plano.mudancas.flatMap((m) => {
    if (!nega(m)) return [m];
    const deles = new Map<string, ItemDela>();
    for (const i of m.itens) {
      const x = acharItem(i, itens), partes = x ? itens.filter((y) => y.resto && (y === x || y.resto.codigo === x.codigo)) : [];
      if (!x || !partes.length) { deles.set(i, x!); continue; }
      const duvida = partes.filter((y) => aParteCaiu({ ...p, parte }, y, itens) !== "caiu"), dono = x.resto ? itens.find((o) => o.codigo === x.resto!.codigo)! : x;
      // (o cérebro apontou a parte, e não o que falta: na dúvida, o app pergunta)
      if (x.resto && !duvida.length && !parte[x.codigo] && !/\b(?:rest\w+|mais nada)\b/.test(fold(p.texto))) { parte[x.codigo] = "pergunta"; duvida.push(x); }
      if (!duvida.length || (!x.resto && pelaMetade(x))) deles.set(citar(dono), dono);
      for (const y of duvida) deles.set(citar(y), y);
    }
    return [{ ...m, itens: [...deles.keys()] }];
  });
  return { plano: { ...plano, mudancas }, ...(Object.keys(parte).length ? { parte } : {}) };
}

const CAIDA = /\s(?:caiu|hoje)\s*$/;
/**
 * O plano com cada parte de fora dentro do ganho de onde saiu, e o ganho inteiro: "não caiu", ou caíram ao todo tanto. O que ela ainda não
 * respondeu vai em `naDuvida`. `somas`: os valores que são conta do app, e não dela.
 */
export function numGanhoSo(plano: Plano, itens: ItemDela[], p: PedidoDePlano): { plano: Plano; itens: ItemDela[]; p: PedidoDePlano; fora: Record<string, PartesDeFora>; naDuvida: ItemDela[]; somas: number[] } {
  const out = { plano, itens, p, fora: {} as Record<string, PartesDeFora>, naDuvida: [] as ItemDela[], somas: [] as number[] };
  const deFora = itens.filter((y) => y.resto && plano.mudancas.some((m) => nega(m) && cita(m, y)) && aParteCaiu(p, y, itens) !== "caiu");
  for (const codigo of new Set(deFora.map((y) => y.resto!.codigo))) {
    const x = itens.find((i) => i.codigo === codigo)!, ys = deFora.filter((y) => y.resto!.codigo === codigo), { mudancas } = out.plano;
    const caida = (m: Mudanca) => m.faz === "dividir" && CAIDA.test(m.para.split(";")[0]), linha = (i: ItemDela) => mudancas.find((m) => caida(m) && cita(m, i)), quanto = (i: ItemDela) => parseValor(linha(i)?.para.split(";")[0].replace(CAIDA, "") ?? "") ?? 0;
    const dela = pelaMetade(x) && mudancas.some((m) => nega(m) && cita(m, x)) ? aParteCaiu(p, x, itens) : "caiu", propria = dela === "caiu" ? r2(x.total - x.falta) : quanto(x);
    const partes = ys.map((y) => ({ id: y.id as number, em: `${y.mes}-${String(y.dia ?? 1).padStart(2, "0")}`, era: y.total, valor: quanto(y) })), ao = r2(propria + partes.reduce((s, f) => s + f.valor, 0));
    const resto = [x, ...ys].flatMap((i) => linha(i)?.para.split(";").slice(1).join(";").trim() || []).find((t) => t !== "resto") ?? "resto", base = { itens: [citar(x)], vale: "" as const, desde: "" };
    out.plano = { ...out.plano, mudancas: [{ ...base, faz: "mudar", campo: "feito", para: "nao" }, ...(ao > 0.004 ? [{ ...base, faz: "dividir" as const, campo: "" as const, para: `${ao} caiu; ${resto}` }] : []), ...mudancas.flatMap((m) => (nega(m) || caida(m) ? tirar(m, [x, ...ys]) : [m]))] };
    out.itens = out.itens.filter((i) => !ys.includes(i)).map((i) => (i === x ? { ...x, total: r2(x.total + ys.reduce((s, y) => s + y.total, 0)) } : i));
    out.p = { ...out.p, vistos: { ...out.p.vistos, [codigo]: x.marca }, parte: { ...out.p.parte, [codigo]: "nao" } };
    out.fora[codigo] = { partes, propria, mudouPropria: dela !== "caiu" };
    out.naDuvida.push(...(dela === "pergunta" ? [x] : []), ...ys.filter((y) => aParteCaiu(p, y, itens) === "pergunta"));
    out.somas.push(ao);
  }
  return out;
}

/** O que a conferência precisa saber: o ganho, as partes de fora mexidas agora, e a que volta a estar recebida (`lugar`). */
export interface DeFora { de: number; fora?: PartesDeFora; volta?: { lugar: OndeEstava; valor: number } }
/** As partes de fora na linha do ganho, como se tivessem caído nele: com isto a soma, a data e a frase são as mesmas de sempre. */
export function numaLinhaSo(d: Doc, deles: DeFora[]): Doc {
  const x = structuredClone(d);
  for (const { de, fora, volta } of deles) {
    const dono = x.incomes.find((i) => i.id === de);
    if (!dono) continue;
    for (const id of [...(fora?.partes.map((f) => f.id) ?? []), ...(volta?.lugar.id != null ? [volta.lugar.id] : [])]) {
      const y = x.incomes.find((i) => i.id === id);
      if (!y) continue;
      const valor = y.ganhoManual ?? 0, ja = dono.status === "Parcial" ? dono.valorRecebido ?? 0 : 0;
      Object.assign(dono, { ganhoManual: r2((dono.ganhoManual ?? 0) + valor), status: "Parcial", valorRecebido: r2(ja + valor) });
      x.incomes = x.incomes.filter((i) => i !== y);
    }
    if (dono.status === "Parcial") dono.marcou = false;
  }
  return x;
}
/** Cada parte ficou no dia e no mês em que estava, com o valor certo, e a que caiu no mês dele só mudou se ela falou dela? */
export function ficouNoLugar(base: Doc, feita: Doc, { de, fora, volta }: DeFora): boolean {
  const linha = (d: Doc, id: number) => d.incomes.find((i) => i.id === id), dono = linha(base, de), agora = linha(feita, de), sua = (i?: Income) => JSON.stringify([i?.status, i?.valorRecebido, dono?.marcou == null || i?.marcou]);
  const certa = (id: number, em: string, valor: number) => { const y = linha(feita, id); return valor <= 0.004 ? !y : Boolean(y && y.status === "Recebido" && y.month === em.slice(0, 7) && y.dia === Number(em.slice(8)) && y.movidoDe === dono?.month && Math.abs((y.ganhoManual ?? 0) - valor) < 0.005); };
  if (volta?.lugar.em && volta.lugar.id != null && !certa(volta.lugar.id, volta.lugar.em, volta.valor)) return false;
  return !fora || (fora.partes.every((f) => certa(f.id, f.em, f.valor)) && (fora.mudouPropria ? Math.abs((agora?.status === "Parcial" ? agora.valorRecebido ?? 0 : 0) - fora.propria) < 0.005 : sua(dono) === sua(agora)));
}
