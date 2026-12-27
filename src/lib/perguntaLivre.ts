// A resposta da pergunta livre. O pedido de conta vem do leitor do app (perguntaLer.ts) ou, quando a pergunta é mais
// solta ("quanto gastei no Natal?"), do Claude (ai.ts), que só traduz a pergunta. Todo número daqui é somado do que
// está anotado: nada é estimado nem inventado, e a resposta sempre diz de quando a quando contou.
import { categoriaDaPergunta, falaDeEntrega, temNoNome, type RegraCat } from "./categorias";
import { addDays, addMonths, daysInMonth, isoDate, monthFirst, monthKeyOf, monthLast, monthName, parseISO, weekday } from "./dates";
import { guardadoNoMes, listaCartoes, type Computed, type Settings } from "./finance";
import { money, pct, r2 } from "./money";
import type { Periodo, PlanoPergunta } from "./perguntaLer";
import { capitalize, fold } from "./text";

/** Quantas perguntas livres por mês o Claude traduz para cada pessoa (as que o app entende sozinho não contam). */
export const PERGUNTAS_POR_MES = 40;

interface Pessoa {
  categoriasProprias?: string[];
  regrasCategoria?: RegraCat[];
  settings: Settings;
}

interface Item {
  nome: string;
  cat: string;
  valor: number;
  mes: string;
  /** o dia certo, quando se sabe (o que veio só com o mês não entra nas contas por dia) */
  dia: string | null;
  /** conta fixa do mês (aluguel, luz): fica à parte do dia a dia */
  fixa: boolean;
  /** a parte da fatura sem as compras anotadas: é dinheiro, mas não é um gasto de um lugar */
  semDetalhe: boolean;
  cartao: boolean;
  forma?: string | null;
  banco?: string | null;
}

const DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const nomeMes = (k: string) => monthName(k).toLowerCase();
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const diaDito = (iso: string, today: string) => `${dm(iso)}${iso.slice(0, 4) !== today.slice(0, 4) && iso < addDays(today, -330) ? `/${iso.slice(0, 4)}` : ""}`;
const soma = (xs: { valor: number }[]) => r2(xs.reduce((a, x) => a + x.valor, 0));
const vezes = (n: number) => `${n} ${n === 1 ? "vez" : "vezes"}`;
const barra = (r: number) => {
  const n = Math.max(0, Math.min(10, Math.round(r * 10)));
  return "▓".repeat(n) + "░".repeat(10 - n);
};
const diaNoMes = (key: string, d: number | null | undefined) => {
  if (d == null) return null;
  const { y, m } = parseISO(`${key}-01`);
  return isoDate(y, m, Math.min(Math.max(1, d), daysInMonth(y, m)));
};

/** Tudo o que saiu, mês a mês. Mês fechado: como o app mostra; mês de hoje: só o que já saiu. */
function itensGastos(c: Computed, today: string): Item[] {
  const atual = monthKeyOf(today);
  const out: Item[] = [];
  for (const m of c.months) {
    if (m.key > atual) continue;
    const fechado = m.key < atual;
    const temCompras = m.comprasCartao.length > 0;
    for (const b of m.avulsas) {
      // "paguei 650 da fatura" com as compras anotadas contaria as compras de novo
      if (b.fatura || (!fechado && !b.pago) || (temCompras && b.cat === "Fatura do cartão")) continue;
      const criado = b.dia == null && b.origem !== "planilha" && b.createdAt?.slice(0, 7) === m.key ? b.createdAt.slice(0, 10) : null;
      out.push({ nome: b.conta, cat: b.cat, valor: b.valor, mes: m.key, dia: diaNoMes(m.key, b.dia) ?? criado, fixa: false, semDetalhe: Boolean(b.ajusteFatura), cartao: false, forma: b.forma, banco: b.banco });
    }
    for (const b of m.comprasCartao) {
      const dia = diaNoMes(m.key, b.dia);
      if (!fechado && dia && dia > today) continue;
      out.push({ nome: b.conta, cat: b.cat, valor: b.valor, mes: m.key, dia: b.ajusteFatura ? null : dia, fixa: false, semDetalhe: Boolean(b.ajusteFatura), cartao: true, forma: "credito", banco: b.banco ?? nomeDoCartao(c, b.cartaoId) });
    }
    for (const r of m.recorrentes) {
      if ((!fechado && !r.pago) || (temCompras && r.cat === "Fatura do cartão")) continue;
      if (r.valor > 0.004) out.push({ nome: r.recurring.conta, cat: r.cat, valor: r.valor, mes: m.key, dia: diaNoMes(m.key, r.recurring.semana != null ? null : r.recurring.dia), fixa: true, semDetalhe: false, cartao: false });
    }
  }
  return out;
}
const nomeDoCartao = (c: Computed, id: string | null | undefined): string | null => {
  const cartoes = c.ds ? listaCartoes(c.ds.settings) : [];
  return (cartoes.find((x) => x.id === id) ?? cartoes[0])?.nome ?? null;
};

/** O dinheiro que entrou de fato (sem o saldo e a sobra do mês anterior, que já eram da pessoa). */
function itensGanhos(c: Computed, today: string): Item[] {
  const atual = monthKeyOf(today);
  return c.months
    .filter((m) => m.key <= atual)
    .flatMap((m) =>
      m.incomes
        .filter((i) => !i.auto && !i.jaNaConta && i.recebido > 0.004)
        .map((i) => ({ nome: i.descricao, cat: "", valor: i.recebido, mes: m.key, dia: diaNoMes(m.key, i.dia), fixa: false, semDetalhe: false, cartao: false })),
    );
}

const comeca = (nome: string, f: string) => new RegExp(`(^|[^a-z0-9])${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(fold(nome));
const FORMAS: Record<string, string> = { pix: "no Pix", debito: "no débito", dinheiro: "em dinheiro", boleto: "no boleto", vr: "no VR", vale: "no VR", credito: "no cartão", cartao: "no cartão", "cartao de credito": "no cartão" };

interface Achado {
  itens: Item[];
  /** como dizer: "com Uber", "no Pix", "da Ana" */
  com: string;
  nome: string;
}

/** Os lançamentos de que a pessoa fala: forma de pagar, categoria, nome do gasto (ou dois: "mercado e farmácia"), banco. */
function achar(itens: Item[], filtro: string | undefined, d: Pessoa, ganhos: boolean): Achado {
  if (!filtro) return { itens, com: "", nome: "" };
  const liga = ganhos ? "de" : "com";
  const f = fold(filtro).trim();
  if (!ganhos && FORMAS[f]) {
    const forma = f.startsWith("cartao") ? "credito" : f === "vale" ? "vr" : f;
    return { itens: itens.filter((i) => (forma === "credito" ? i.cartao : i.forma === forma)), com: FORMAS[f], nome: capitalize(FORMAS[f].replace(/^(no|em) /, "")) };
  }
  const um = (q: string): Achado | null => {
    const cat = ganhos ? null : categoriaDaPergunta(q, itens.map((i) => i.nome), d);
    if (cat) return { itens: itens.filter((i) => i.cat === cat), com: `com ${cat}`, nome: cat };
    const tenta = (x: string) => {
      const certos = itens.filter((i) => (x.length <= 3 || falaDeEntrega(x) ? temNoNome(i.nome, x) : comeca(i.nome, x)));
      return certos.length ? certos : itens.filter((i) => x.length >= 5 && fold(i.nome).includes(x));
    };
    let xs = tenta(q);
    if (!xs.length && q.length >= 5 && q.endsWith("s")) xs = tenta(q.slice(0, -1));
    if (xs.length) {
      // o nome como está escrito nos lançamentos ("ifood" → "iFood", "bom preco" → "Bom Preço")
      const igual = xs.find((i) => fold(i.nome) === q)?.nome ?? xs.map((i) => ({ n: i.nome, em: fold(i.nome).indexOf(q) })).filter((x) => x.em >= 0).map((x) => x.n.slice(x.em, x.em + q.length))[0];
      const nome = capitalize(igual && igual !== igual.toUpperCase() ? igual : q).replace(/^IFood/, "iFood");
      return { itens: xs, com: `${liga} ${nome}`, nome };
    }
    const semCartao = q.replace(/^cartao (?:do |da |de )?/, "");
    const banco = ganhos ? [] : itens.filter((i) => i.banco && fold(i.banco).includes(semCartao));
    if (banco.length) return { itens: banco, com: `${q !== semCartao ? "no cartão " : "no "}${banco[0].banco}`, nome: banco[0].banco! };
    return null;
  };
  // "mercado e farmácia" são duas coisas, a não ser que um gasto se chame assim ("Pão e Cia")
  const juntos = /\s(e|mais)\s|,/.test(f) && !itens.some((i) => fold(i.nome).includes(f));
  const inteiro = juntos ? null : um(f);
  if (inteiro) return inteiro;
  const partes = f.split(/\s+(?:e|mais)\s+(?:com |no |na |de )?|\s*,\s*/).filter(Boolean);
  if (partes.length > 1) {
    const cada = partes.map(um);
    if (cada.every(Boolean)) {
      const nomes = cada.map((x) => x!.nome);
      const nome = `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
      return { itens: [...new Set(cada.flatMap((x) => x!.itens))], com: `${liga} ${nome}`, nome };
    }
  }
  return { itens: [], com: `${liga} ${capitalize(filtro.trim())}`, nome: capitalize(filtro.trim()) };
}

/** Cai no período? Sem o dia certo, só quando o mês inteiro (até hoje) está dentro. */
function noPeriodo(i: Item, p: Periodo, today: string): boolean {
  if (i.dia) return i.dia >= p.de && i.dia <= p.ate;
  const fim = monthLast(i.mes);
  return monthFirst(i.mes) >= p.de && (fim <= p.ate || (i.mes === monthKeyOf(today) && p.ate >= today));
}

const mesesDe = (p: Periodo): string[] => {
  const out: string[] = [];
  for (let k = monthKeyOf(p.de); k <= monthKeyOf(p.ate) && out.length < 120; k = addMonths(k, 1)) out.push(k);
  return out;
};

/** A conta pedida, em texto (WhatsApp e app). */
export function responderPergunta(plano: PlanoPergunta, c: Computed, d: Pessoa, today: string): string {
  const atual = monthKeyOf(today);
  const ganhos = plano.fonte === "ganhos";
  if (plano.fonte === "guardado") return guardadoNoPeriodo(plano, c, today);
  const tudo = (ganhos ? itensGanhos(c, today) : itensGastos(c, today)).sort((a, b) => (a.dia ?? `${a.mes}-00`).localeCompare(b.dia ?? `${b.mes}-00`));
  const verbo = ganhos ? "recebeu" : "gastou";
  if (!tudo.length) return ganhos ? "Ainda não tenho nenhum recebimento anotado. Mande, por exemplo: *recebi 3.500 de salário*." : "Ainda não tenho gastos anotados para fazer essa conta. Mande o primeiro: *mercado 80*.";
  const primeiro = tudo.reduce((a, i) => (i.mes < a ? i.mes : a), tudo[0].mes);

  // o período: o da pergunta, ou o de sempre de cada tipo de pergunta (e a resposta diz qual)
  const ultimos = (n: number): Periodo => {
    const k = addMonths(atual, -(n - 1));
    const de = k < primeiro ? primeiro : k;
    return de === atual ? { de: monthFirst(atual), ate: today, rotulo: "neste mês" } : { de: monthFirst(de), ate: today, rotulo: `desde ${nomeMes(de)}` };
  };
  const padrao: Record<PlanoPergunta["medida"], Periodo> = {
    total: ultimos(1), vezes: ultimos(1), maiores: ultimos(1), dia_maior: ultimos(1),
    ultima: { de: monthFirst(primeiro), ate: today, rotulo: "" },
    dias: ultimos(3), lugares: ultimos(3), categorias: ultimos(3), comparar: ultimos(3), cortar: ultimos(4), media: ultimos(7), meses: ultimos(12),
  };
  let p = plano.periodo ?? padrao[plano.medida];
  // antes da primeira anotação não há o que contar: diz de quando em diante
  let nota = "";
  if (plano.periodo && monthKeyOf(p.ate) >= primeiro && p.de < monthFirst(primeiro)) {
    const doComeco = p.de.startsWith("2000");
    p = { ...p, de: monthFirst(primeiro), rotulo: doComeco ? `desde ${nomeMes(primeiro)}${primeiro.slice(0, 4) !== today.slice(0, 4) ? ` de ${primeiro.slice(0, 4)}` : ""}` : p.rotulo };
    if (!doComeco) nota = `As suas anotações aqui começam em ${nomeMes(primeiro)}${primeiro.slice(0, 4) !== today.slice(0, 4) ? ` de ${primeiro.slice(0, 4)}` : ""}.`;
  }
  if (plano.periodo && monthKeyOf(p.ate) < primeiro) nota = `As suas anotações aqui começam em ${nomeMes(primeiro)}${primeiro.slice(0, 4) !== today.slice(0, 4) ? ` de ${primeiro.slice(0, 4)}` : ""}.`;
  const fds = plano.fimDeSemana ? (i: Item) => i.dia != null && !i.semDetalhe && !i.fixa && [0, 6].includes(weekday(i.dia)) : () => true;
  const rotFds = plano.fimDeSemana ? " nos fins de semana" : "";
  const fim = (linhas: (string | false | null | undefined)[]) => [...linhas.filter(Boolean), nota].filter(Boolean).join("\n");
  const quando = (x: Periodo) => (x.rotulo ? ` ${x.rotulo}` : "");

  if (plano.medida === "comparar") return fim([compararDois(plano, tudo, p, d, ganhos, verbo, today)]);

  const a = achar(tudo, plano.filtro, d, ganhos);
  let com = a.com ? ` ${a.com}` : "";
  if (plano.menos) {
    const sai = achar(tudo, plano.menos, d, ganhos);
    const tirar = new Set(sai.itens);
    a.itens = a.itens.filter((i) => !tirar.has(i));
    com += `, sem ${sai.nome}`;
  }
  // sem um nome, "gastos" é o dia a dia e o cartão; as contas fixas aparecem à parte, como no resto do app
  const doPeriodo = a.itens.filter((i) => noPeriodo(i, p, today) && fds(i));
  const xs = plano.filtro || ganhos ? doPeriodo : doPeriodo.filter((i) => !i.fixa);
  const vazio = () =>
    plano.filtro && a.itens.length
      ? fim([`Nada${com}${rotFds}${quando(p)}. O último que tenho é de ${quandoFoi(a.itens[a.itens.length - 1], today)} (${money(a.itens[a.itens.length - 1].valor)}).`])
      : fim([`Não achei ${ganhos ? "nenhum recebimento" : "nenhum gasto"}${com}${rotFds}${quando(p)}.${plano.filtro ? " Se está anotado com outro nome, pergunte com ele." : ""}`]);

  if (plano.medida === "ultima") {
    const certos = a.itens.filter((i) => !i.semDetalhe && (i.dia ?? monthFirst(i.mes)) <= today && noPeriodo(i, p, today) && fds(i));
    if (!certos.length) return vazio();
    const u = certos[certos.length - 1];
    const ha = u.dia ? Math.round((Date.parse(today) - Date.parse(u.dia)) / 86_400_000) : null;
    const antes = certos.slice(-4, -1).reverse();
    return fim([
      `*A última vez${com} foi ${u.dia ? `${ha === 0 ? "hoje" : ha === 1 ? "ontem" : DIA[weekday(u.dia)]}, ${diaDito(u.dia, today)}` : `em ${nomeMes(u.mes)}`}*: ${money(u.valor)}${a.nome && fold(u.nome) !== fold(a.nome) ? ` (${u.nome})` : ""}.`,
      ha != null && ha > 1 && `Faz ${ha} dias.`,
      antes.length > 0 && `Antes: ${antes.map((i) => `${quandoFoi(i, today)} (${money(i.valor)})`).join(", ")}.`,
    ]);
  }

  if (plano.medida === "cortar") {
    const fechados = mesesDe(ultimos(4)).filter((k) => k < atual);
    const base = fechados.length ? fechados : [atual];
    const porMes = r2(soma(a.itens.filter((i) => base.includes(i.mes))) / base.length);
    if (porMes <= 0.004) return vazio();
    const parte = plano.parte && plano.parte > 0 && plano.parte < 1 ? plano.parte : 1;
    const corta = r2(porMes * parte);
    const quanto = parte === 1 ? `Sem ${a.nome}` : parte === 0.5 ? `Cortando pela metade o que vai em ${a.nome}` : `Cortando ${pct(parte)} do que vai em ${a.nome}`;
    return fim([
      `*${quanto}, ficam ${money(corta)} por mês com você.*`,
      fechados.length
        ? `${base.length === 1 ? `Em ${nomeMes(base[0])}` : `Na média de ${nomeMes(base[0])} a ${nomeMes(base[base.length - 1])}`}, você gastou ${money(porMes)}${base.length === 1 ? "" : " por mês"}${com}.`
        : `Neste mês, até agora, você gastou ${money(porMes)}${com}.`,
      `Em um ano, são *${money(corta * 12)}*.`,
    ]);
  }

  if (!xs.length) return vazio();
  const total = soma(xs);
  const meses = mesesDe(p);
  const porMes = meses.map((k) => ({ k, v: soma(xs.filter((i) => i.mes === k)), n: xs.filter((i) => i.mes === k).length }));
  const linhasDosMeses = (vals = porMes) => {
    const max = Math.max(...vals.map((x) => x.v), 0.01);
    const anos = new Set(vals.map((x) => x.k.slice(0, 4))).size > 1;
    return vals.slice(-12).map((x) => `${monthName(x.k).slice(0, 3).toLowerCase()}${anos ? `/${x.k.slice(2, 4)}` : ""} ${barra(x.v / max)} ${money(x.v)}`);
  };
  const inteiros = porMes.filter((x) => x.k < atual && monthFirst(x.k) >= p.de && monthLast(x.k) <= p.ate);

  switch (plano.medida) {
    case "vezes": {
      const cada = xs.filter((i) => !i.semDetalhe);
      return fim([
        `*${vezes(cada.length)}${com}${rotFds}${quando(p)}*: ${money(total)}${cada.length > 1 ? ` no total, ${money(total / cada.length)} por vez` : ""}.`,
        meses.length > 1 && meses.length <= 12 && porMes.map((x) => `${monthName(x.k).slice(0, 3).toLowerCase()}: ${vezes(x.n)} · ${money(x.v)}`).join("\n"),
        meses.length === 1 && cada.length > 1 && cada.length <= 8 && cada.map((i) => `${quandoFoi(i, today)}: ${money(i.valor)}`).join("\n"),
      ]);
    }
    case "media": {
      if (plano.por === "vez") {
        const cada = xs.filter((i) => !i.semDetalhe);
        const maior = [...cada].sort((x, y) => y.valor - x.valor)[0];
        return cada.length ? fim([`*Em média, ${money(soma(cada) / cada.length)} por vez${com}${quando(p)}* (${vezes(cada.length)}, ${money(soma(cada))} no total).`, cada.length > 1 && `A maior foi ${money(maior.valor)}, em ${quandoFoi(maior, today)}.`]) : vazio();
      }
      if (plano.por === "semana" || plano.por === "dia") {
        const dias = Math.max(1, Math.round((Date.parse(p.ate) - Date.parse(p.de)) / 86_400_000) + 1);
        const v = plano.por === "dia" ? total / dias : (total / dias) * 7;
        return fim([`*Em média, você ${verbo} ${money(v)} por ${plano.por}${com}${quando(p)}*: ${money(total)} em ${dias} dias.`]);
      }
      if (!inteiros.length) return fim([`Ainda não tenho um mês fechado para tirar a média. ${capitalize(p.rotulo.trim() || "neste mês")}, você ${verbo} *${money(total)}*${com}${rotFds}.`]);
      const agora = porMes.find((x) => x.k === atual);
      const media = r2(inteiros.reduce((s, x) => s + x.v, 0) / inteiros.length);
      return fim([
        `*Em média, você ${verbo} ${money(media)} por mês${com}${rotFds}*${inteiros.length === 1 ? ` (só ${nomeMes(inteiros[0].k)} está fechado)` : ` (${nomeMes(inteiros[0].k)} a ${nomeMes(inteiros[inteiros.length - 1].k)})`}.`,
        linhasDosMeses().join("\n"),
        agora && `${monthName(atual)} ainda está aberto e não entra na média.`,
      ]);
    }
    case "maiores": {
      const top = xs.filter((i) => !i.semDetalhe).sort((x, y) => y.valor - x.valor).slice(0, plano.n ?? 5);
      if (!top.length) return vazio();
      return fim([
        top.length === 1 ? `*O maior ${ganhos ? "recebimento" : "gasto"}${com}${rotFds}${quando(p)}*` : `*Os ${top.length} maiores ${ganhos ? "recebimentos" : "gastos"}${com}${rotFds}${quando(p)}*`,
        top.map((i, n) => `${n + 1}. ${i.nome} · *${money(i.valor)}* · ${quandoFoi(i, today)}${i.cartao ? " (cartão)" : ""}`).join("\n"),
        top.length > 1 && total > 0 && `Juntos: ${money(soma(top))}, ${pct(soma(top) / total)} do total.`,
      ]);
    }
    case "dias": {
      const comDia = xs.filter((i) => i.dia && !i.semDetalhe && !i.fixa);
      if (!comDia.length) return vazio();
      const vals = [1, 2, 3, 4, 5, 6, 0].map((w) => ({ w, v: soma(comDia.filter((i) => weekday(i.dia!) === w)), n: comDia.filter((i) => weekday(i.dia!) === w).length }));
      const max = vals.reduce((m, x) => (x.v > m.v ? x : m), vals[0]);
      const t = soma(comDia);
      return fim([
        `*Você gasta mais ${max.w === 0 || max.w === 6 ? "no" : "na"} ${DIA[max.w]}${com}*${quando(p)}: ${money(max.v)}, ${pct(max.v / t)} do total.`,
        vals.map((x) => `${DIA[x.w].slice(0, 3)} ${barra(x.v / max.v)} ${money(x.v)}`).join("\n"),
        plano.filtro ? null : "Só o dia a dia e o cartão: as contas fixas ficam de fora.",
      ]);
    }
    case "dia_maior": {
      const mapa = new Map<string, Item[]>();
      for (const i of xs) if (i.dia && !i.semDetalhe && !i.fixa) mapa.set(i.dia, [...(mapa.get(i.dia) ?? []), i]);
      const ord = [...mapa.entries()].map(([dia, is]) => ({ dia, is, v: soma(is) })).sort((x, y) => y.v - x.v);
      if (!ord.length) return vazio();
      const m = ord[0];
      return fim([
        `*O dia em que mais saiu dinheiro${com}${quando(p)} foi ${DIA[weekday(m.dia)]}, ${diaDito(m.dia, today)}*: ${money(m.v)}.`,
        [...m.is].sort((x, y) => y.valor - x.valor).slice(0, 5).map((i) => `${i.nome}: ${money(i.valor)}${i.cartao ? " (cartão)" : ""}`).join("\n"),
        ord[1] && `Depois vem ${diaDito(ord[1].dia, today)}, com ${money(ord[1].v)}.`,
      ]);
    }
    case "lugares":
    case "categorias": {
      const mapa = new Map<string, { nome: string; v: number; n: number }>();
      for (const i of xs) {
        if (i.semDetalhe) continue;
        const k = plano.medida === "categorias" ? i.cat : fold(i.nome).trim();
        const g = mapa.get(k) ?? { nome: plano.medida === "categorias" ? i.cat : i.nome, v: 0, n: 0 };
        mapa.set(k, { ...g, v: r2(g.v + i.valor), n: g.n + 1 });
      }
      const ord = [...mapa.values()].sort((x, y) => y.v - x.v);
      if (!ord.length) return vazio();
      const top = ord.slice(0, plano.n ?? 5);
      return fim([
        ganhos ? `*Quem mais te pagou${quando(p)}*` : `*Onde mais foi o dinheiro${com}${rotFds}${quando(p)}*`,
        top.map((g, n) => `${n + 1}. ${g.nome} · *${money(g.v)}* · ${plano.medida === "categorias" ? pct(g.v / total) : vezes(g.n)}`).join("\n"),
        `Total do período: ${money(total)}${plano.filtro || ganhos ? "" : ", sem as contas fixas"}.`,
      ]);
    }
    case "meses": {
      const m = porMes.reduce((x, y) => (y.v > x.v ? y : x), porMes[0]);
      return fim([
        `*O mês em que você mais ${verbo}${com} foi ${nomeMes(m.k)}${m.k.slice(0, 4) !== today.slice(0, 4) ? ` de ${m.k.slice(0, 4)}` : ""}*: ${money(m.v)}.`,
        porMes.length > 1 && linhasDosMeses().join("\n"),
        porMes.some((x) => x.k === atual) && porMes.length > 1 && `${monthName(atual)} ainda está aberto.`,
      ]);
    }
    default: {
      const n = xs.filter((i) => !i.semDetalhe).length;
      const oque = ganhos ? `Você recebeu${com}` : plano.filtro ? `Gastos${com}` : "Gastos";
      const fixas = !plano.filtro && !ganhos && !plano.fimDeSemana ? soma(doPeriodo.filter((i) => i.fixa)) : 0;
      const cats = new Map<string, number>();
      if (!plano.filtro && !ganhos) for (const i of xs) cats.set(i.cat, (cats.get(i.cat) ?? 0) + i.valor);
      const topCats = [...cats.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
      const doDiaADia = plano.fimDeSemana && !plano.filtro ? soma(tudo.filter((i) => !i.fixa && noPeriodo(i, p, today))) : 0;
      return fim([
        `*${oque}${rotFds}${quando(p)}: ${money(total)}*${n ? ` em ${n} ${n === 1 ? (ganhos ? "recebimento" : "lançamento") : ganhos ? "recebimentos" : "lançamentos"}` : ""}.`,
        meses.length > 1 && linhasDosMeses().join("\n"),
        meses.length === 1 && xs.length > 1 && [...xs].sort((x, y) => y.valor - x.valor).slice(0, 6).map((i) => `${i.nome}: ${money(i.valor)}${i.dia ? ` · ${dm(i.dia)}` : ""}`).join("\n") + (xs.length > 6 ? `\n… e mais ${xs.length - 6}` : ""),
        plano.filtro && !ganhos && inteiros.length > 1 && inteiros.filter((x) => x.v > 0.004).length > 1 && `Nos meses fechados, a média é ${money(inteiros.reduce((s, x) => s + x.v, 0) / inteiros.length)} por mês.`,
        topCats.length > 1 && meses.length > 1 && `Foi mais em ${topCats.map(([cat, v]) => `${cat} (${money(v)})`).join(", ")}.`,
        fixas > 0.004 && `As contas fixas do mesmo período somam mais ${money(fixas)}.`,
        doDiaADia > total && `É ${pct(total / doDiaADia)} do que saiu no período.`,
      ]);
    }
  }
}

const quandoFoi = (i: Item, today: string) => (i.dia ? diaDito(i.dia, today) : nomeMes(i.mes));

function compararDois(plano: PlanoPergunta, tudo: Item[], p: Periodo, d: Pessoa, ganhos: boolean, verbo: string, today: string): string {
  const fds = plano.fimDeSemana ? (i: Item) => i.dia != null && [0, 6].includes(weekday(i.dia)) : () => true;
  const conta = (a: Achado, x: Periodo) => soma(a.itens.filter((i) => noPeriodo(i, x, today) && fds(i) && (plano.filtro || ganhos || !i.fixa)));
  const aberto = (x: Periodo) => (x.ate === today && monthKeyOf(x.de) === monthKeyOf(today) ? " (até hoje)" : "");
  const dif = (a: number, b: number) => (Math.min(a, b) > 0.004 ? ` (${pct(Math.abs(Math.max(a, b) / Math.min(a, b) - 1))} a mais)` : "");
  if (plano.filtroB) {
    const a = achar(tudo, plano.filtro, d, ganhos);
    const b = achar(tudo, plano.filtroB, d, ganhos);
    const [va, vb] = [conta(a, p), conta(b, p)];
    if (va + vb <= 0.004) return `Não achei nada ${a.com} nem ${b.com} ${p.rotulo}.`;
    if (Math.abs(va - vb) < 0.005) return `*Deu igual ${p.rotulo}*: ${money(va)} ${a.com} e ${money(vb)} ${b.com}.`;
    const [g, vg, o, vo] = va > vb ? [a, va, b, vb] : [b, vb, a, va];
    return `*Você ${verbo} mais ${g.com} ${p.rotulo}*: ${money(vg)}, contra ${money(vo)} ${o.com}${dif(vg, vo)}.`;
  }
  const a = achar(tudo, plano.filtro, d, ganhos);
  const pb = plano.periodoB ?? p;
  const com = a.com ? ` ${a.com}` : "";
  const [va, vb] = [conta(a, p), conta(a, pb)];
  if (va + vb <= 0.004) return `Não achei nada${com} ${p.rotulo} nem ${pb.rotulo}.`;
  if (Math.abs(va - vb) < 0.005) return `*Deu igual${com}*: ${money(va)} ${p.rotulo} e ${pb.rotulo}.`;
  const [g, vg, o, vo] = va > vb ? [p, va, pb, vb] : [pb, vb, p, va];
  return `*Você ${verbo} mais${com} ${g.rotulo}*${aberto(g)}: ${money(vg)}, contra ${money(vo)} ${o.rotulo}${aberto(o)}${dif(vg, vo)}.${plano.filtro || ganhos ? "" : "\nSó o dia a dia e o cartão: as contas fixas ficam de fora."}`;
}

function guardadoNoPeriodo(plano: PlanoPergunta, c: Computed, today: string): string {
  const atual = monthKeyOf(today);
  const p = plano.periodo ?? { de: monthFirst(atual), ate: today, rotulo: "neste mês" };
  const ms = c.months.filter((m) => m.key >= monthKeyOf(p.de) && m.key <= monthKeyOf(p.ate) && m.key <= atual);
  const vals = ms.map((m) => ({ k: m.key, v: guardadoNoMes(m) }));
  const total = r2(vals.reduce((s, x) => s + x.v, 0));
  const rotulo = p.de.startsWith("2000") ? "desde o começo" : p.rotulo;
  if (Math.abs(total) <= 0.004) return `Nada guardado ${rotulo} ainda. Quando guardar, me avise: *guardei 200*.`;
  const max = Math.max(...vals.map((x) => x.v), 0.01);
  return [`*Você guardou ${money(total)} ${rotulo}.*`, vals.length > 1 && vals.slice(-12).map((x) => `${monthName(x.k).slice(0, 3).toLowerCase()} ${barra(Math.max(0, x.v) / max)} ${money(x.v)}`).join("\n")].filter(Boolean).join("\n");
}
