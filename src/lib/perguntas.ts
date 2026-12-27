// Perguntas prontas pela conversa: os maiores gastos, comparar com o mês passado, quanto já está
// comprometido num mês que vem, uma categoria mês a mês e quanto foi no pix, no débito ou num cartão.
import { addMonths, monthKeyOf, monthName, parseISO } from "./dates";
import { cartaoDaCompra, computeAll, fixoDeTodoMes, listaCartoes, NOME_FORMA, type BillView, type Computed, type Dataset, type Forma, type MonthView } from "./finance";
import { categoriaDaPergunta, categorizar, temNoNome, type RegraCat } from "./categorias";
import { livreDoMes, naoDaParaSegurar } from "./diaADia";
import { money, pct, r2 } from "./money";
import { bestMatch, fold } from "./text";

type Pessoa = { categoriasProprias?: string[]; regrasCategoria?: RegraCat[] };

const nomeMes = (k: string) => monthName(k).toLowerCase();
const soma = (xs: { valor: number }[]) => r2(xs.reduce((a, x) => a + x.valor, 0));
/**
 * Os gastos de um mês: o dia a dia, as contas avulsas e as compras no cartão (sem a linha da fatura nem as contas fixas).
 * Sem cartão cadastrado, "paguei 650 da fatura" vira uma conta paga: com as compras no cartão anotadas, ela as contaria
 * de novo, então fica de fora (valem as compras, cada uma no seu dia).
 */
export const gastosDoMes = (m: MonthView): BillView[] => [...m.avulsas.filter((b) => !b.fatura && !(m.comprasCartao.length && b.cat === "Fatura do cartão")), ...m.comprasCartao];

/** Já aconteceu: foi pago ou passou no cartão. O previsto para um dia que ainda não chegou não é gasto. */
const jaFoi = (b: BillView) => b.pago || b.noCartao;

/** Quanto a compra pesa no mês dela: a parcelada no cartão, só uma parcela (1.200 em 12x são R$ 100,00, e não 1.200). */
export const pesaNoMes = (b: BillView) => (b.noCartao && (b.parcelas ?? 1) > 1 ? r2(b.valor / b.parcelas!) : b.valor);

/**
 * Onde dá para segurar: a categoria do dia a dia em que mais saiu dinheiro neste mês, só com o que já aconteceu. As contas
 * de todo mês, a casa, a saúde e a escola ficam de fora, mesmo dentro de um grupo que a pessoa criou.
 */
export function ondeSegurar(m: MonthView): { categoria: string; total: number } | null {
  const soma = new Map<string, number>();
  for (const b of gastosDoMes(m)) {
    if (!jaFoi(b) || b.cat === "Outros" || naoDaParaSegurar(b.cat) || naoDaParaSegurar(categorizar(b.conta))) continue;
    soma.set(b.cat, r2((soma.get(b.cat) ?? 0) + pesaNoMes(b)));
  }
  const [maior] = [...soma].sort((a, b) => b[1] - a[1]);
  return maior && maior[1] > 0.004 ? { categoria: maior[0], total: maior[1] } : null;
}

const barra = (r: number) => {
  const n = Math.max(0, Math.min(10, Math.round(r * 10)));
  return "▓".repeat(n) + "░".repeat(10 - n);
};

/** Os dados com aquele mês aberto, sem gravar nada (como estão, se ele já existe). */
export function comOMes(ds: Dataset, key: string): Dataset {
  if (ds.months.some((m) => m.key === key)) return ds;
  const months = [...ds.months, { key, guardado: null }].sort((a, b) => a.key.localeCompare(b.key));
  // como o app faz quando o mês chega: os ganhos fixos do último mês montado vêm junto
  const modelo = ds.months.map((m) => m.key).filter((k) => k < key).sort().pop();
  const copias = modelo
    ? ds.incomes.filter((i) => i.month === modelo && fixoDeTodoMes(i)).map((i, n) => ({ ...i, id: -(n + 1), month: key, status: "Pendente" as const, valorRecebido: null, obs: null }))
    : [];
  return { ...ds, months, incomes: [...ds.incomes, ...copias] };
}

/** O mês que a pessoa quer (mesmo um que ainda não foi aberto no app): calcula sem gravar nada. */
export function mesCalculado(c: Computed, ds: Dataset, key: string, today: string): MonthView | null {
  return c.months.find((m) => m.key === key) ?? computeAll(comOMes(ds, key), today).months.find((m) => m.key === key) ?? null;
}

export function maioresGastos(c: Computed, key: string, n = 3): string {
  const m = c.months.find((v) => v.key === key);
  const nome = nomeMes(key);
  if (!m) return `Ainda não tenho ${nome} aqui.`;
  const anotados = gastosDoMes(m), todos = anotados.filter(jaFoi);
  if (!todos.length) return `Nenhum gasto anotado em ${nome} ainda.${anotados.length ? " O que está previsto só entra aqui quando você pagar." : ""}`;
  const top = [...todos].sort((a, b) => b.valor - a.valor).slice(0, Math.max(1, Math.min(10, n)));
  const total = soma(todos);
  const linhas = top.map((x, i) => `${i + 1}. ${x.conta} · *${money(x.valor)}* · ${x.cat}${x.dia ? ` · dia ${x.dia}` : ""}${x.noCartao ? " (cartão)" : ""}`);
  const titulo = top.length === 1 ? `*O maior gasto de ${nome}*` : `*Os ${top.length} maiores gastos de ${nome}*`;
  return `${titulo}\n${linhas.join("\n")}\n\nJuntos: ${money(soma(top))}, ${pct(soma(top) / total)} dos ${money(total)} em gastos do mês (as contas fixas ficam de fora).`;
}

/** Este mês até hoje contra o mês passado até o mesmo dia (e as categorias que mais mudaram). */
export function compararComPassado(c: Computed, today: string): string {
  const atual = monthKeyOf(today);
  const ant = addMonths(atual, -1);
  const ma = c.months.find((m) => m.key === atual);
  const mp = c.months.find((m) => m.key === ant);
  if (!ma) return "Ainda não tenho o mês de hoje aqui.";
  if (!mp) return `Ainda não tenho ${nomeMes(ant)} anotado para comparar. No mês que vem eu já consigo.`;
  const dia = parseISO(today).d;
  const ate = (m: MonthView) => gastosDoMes(m).filter((b) => (b.dia ?? 1) <= dia);
  const agora = ate(ma);
  const antes = ate(mp);
  const tA = soma(agora);
  const tP = soma(antes);
  const porCat = (xs: BillView[]) => {
    const mapa = new Map<string, number>();
    for (const b of xs) mapa.set(b.cat, r2((mapa.get(b.cat) ?? 0) + b.valor));
    return mapa;
  };
  const cA = porCat(agora);
  const cP = porCat(antes);
  const difs = [...new Set([...cA.keys(), ...cP.keys()])]
    .map((cat) => ({ cat, d: r2((cA.get(cat) ?? 0) - (cP.get(cat) ?? 0)) }))
    .filter((x) => Math.abs(x.d) >= 1);
  const mais = difs.filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 3);
  const menos = difs.filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 3);
  const nA = monthName(atual);
  const nP = nomeMes(ant);
  const variacao = tP > 0 ? ` (${tA >= tP ? "+" : "−"}${pct(Math.abs(tA / tP - 1))})` : "";
  const linhas = [
    `*${nA} até o dia ${dia} × ${nP} até o dia ${dia}*`,
    `Gastos: *${money(tA)}* agora, ${money(tP)} no mesmo ponto de ${nP}${variacao}.`,
  ];
  if (mais.length) linhas.push(`Mais que em ${nP}: ${mais.map((x) => `${x.cat} +${money(x.d)}`).join(" · ")}`);
  if (menos.length) linhas.push(`Menos: ${menos.map((x) => `${x.cat} −${money(-x.d)}`).join(" · ")}`);
  const fixasA = soma(ma.recorrentes);
  const fixasP = soma(mp.recorrentes);
  const antInteiro = soma(gastosDoMes(mp));
  // mês em que só as contas foram anotadas: "R$ 0,00 em gastos" parecia que ela não gastou nada
  linhas.push(antInteiro < 0.01 && fixasP > 0 ? `Em ${nP} só as contas fixas estão anotadas: ${money(fixasP)}. Os gastos do dia a dia, não.` : `${monthName(ant)} inteiro: ${money(antInteiro)} em gastos.${Math.abs(fixasA - fixasP) >= 1 ? ` Contas fixas: ${money(fixasA)} agora, ${money(fixasP)} em ${nP}.` : ""}`);
  return linhas.join("\n");
}

/** Quanto de um mês que vem já está comprometido: contas fixas, parcelas, faturas e contas avulsas. */
export function comprometido(m: MonthView, metaGuardar: number): string {
  const nome = nomeMes(m.key);
  const fixas = m.recorrentes.filter((r) => r.parcela === "—");
  const parcelas = m.recorrentes.filter((r) => r.parcela !== "—");
  const faturas = m.avulsas.filter((b) => b.fatura);
  const avulsas = m.avulsas.filter((b) => !b.fatura);
  const total = r2(soma(fixas) + soma(parcelas) + soma(faturas) + soma(avulsas));
  const partes = [
    fixas.length ? `contas fixas ${money(soma(fixas))}` : "",
    parcelas.length ? `${parcelas.length === 1 ? "1 parcela" : `${parcelas.length} parcelas`} ${money(soma(parcelas))}` : "",
    faturas.some((f) => f.valor > 0) ? `${faturas.length > 1 ? "faturas" : "fatura do cartão"} ${money(soma(faturas))}` : "",
    avulsas.length ? `contas avulsas ${money(soma(avulsas))}` : "",
  ].filter(Boolean);
  const linhas = [`*${monthName(m.key)} já tem ${money(total)} comprometidos*`];
  if (partes.length) linhas.push(partes.join(" · "));
  if (m.ganhos > 0) {
    const { livre } = livreDoMes(m), jaTemDono = (m.comDono ?? 0) > 0.004 ? ` e ${money(m.comDono!)} que você já disse para onde vão` : "";
    linhas.push(`Entra previsto: ${money(m.ganhos)}. ${metaGuardar > 0 ? `Separando ${pct(metaGuardar)} para guardar${jaTemDono}, ficam` : `Tirando isso${jaTemDono}, ficam`} *${money(livre)}* para o dia a dia de ${nome}${total > 0 ? ` (${pct((total + Math.max(0, m.comDono ?? 0)) / m.ganhos)} do que entra já tem destino)` : ""}.`);
  } else linhas.push(`Ainda não tem ganho previsto para ${nome}.`);
  if (parcelas.length) {
    const fim = parcelas.filter((r) => r.parcela.split("/")[0] === r.parcela.split("/")[1]).map((r) => r.recurring.conta);
    if (fim.length) linhas.push(`Última parcela em ${nome}: ${fim.join(", ")}.`);
  }
  return linhas.join("\n");
}

/** Uma categoria (ou um nome de gasto) mês a mês. */
export function categoriaMesAMes(c: Computed, filtro: string, n: number, today: string, d: Pessoa): string {
  const atual = monthKeyOf(today);
  const meses = c.months.filter((m) => m.key <= atual).slice(-Math.max(2, Math.min(12, n)));
  if (!meses.length) return "Ainda não tenho meses anotados para comparar.";
  const f = fold(filtro).trim();
  const cat = categoriaDaPergunta(filtro, meses.flatMap((m) => m.porCategoria.flatMap((g) => g.itens.map((i) => i.nome))), d);
  const valorDo = (m: MonthView) =>
    cat
      ? (m.porCategoria.find((g) => g.categoria === cat)?.total ?? 0)
      : soma(m.porCategoria.flatMap((g) => g.itens).filter((i) => temNoNome(i.nome, f)));
  const vals = meses.map((m) => ({ k: m.key, v: r2(valorDo(m)) }));
  const max = Math.max(...vals.map((x) => x.v), 0.01);
  const rotulo = cat ?? `“${filtro}”`;
  const linhas = vals.map((x) => `${monthName(x.k).slice(0, 3).toLowerCase()}${x.k === atual ? "*" : " "} ${barra(x.v / max)} ${money(x.v)}`);
  const fechados = vals.filter((x) => x.k < atual);
  const media = fechados.length ? r2(soma(fechados.map((x) => ({ valor: x.v }))) / fechados.length) : null;
  const agora = vals.find((x) => x.k === atual);
  let pe = media != null ? `Média dos meses fechados: ${money(media)}.` : "";
  if (media != null && agora) pe += agora.v > media ? ` ${monthName(atual)} já passou da média em ${money(agora.v - media)}.` : ` Em ${nomeMes(atual)} ainda cabem ${money(media - agora.v)} para ficar na média.`;
  return `*${rotulo} · ${vals.length === 1 ? "este mês" : `últimos ${vals.length} meses`}*\n${linhas.join("\n")}\n(* o mês de hoje, até agora)${pe ? `\n${pe}` : ""}`;
}

/** "forma:pix", "cartao:Itaú", "banco:Nubank" */
export function porForma(c: Computed, key: string, filtro: string, settings: Parameters<typeof listaCartoes>[0]): string {
  const m = c.months.find((v) => v.key === key);
  const nome = nomeMes(key);
  if (!m) return `Ainda não tenho ${nome} aqui.`;
  const [tipo, valor] = [filtro.split(":")[0], filtro.slice(filtro.indexOf(":") + 1)];
  const todos = gastosDoMes(m);
  let xs: BillView[] = [];
  let rotulo = "";
  if (tipo === "forma") {
    const forma = valor as Forma;
    xs = todos.filter((b) => b.forma === forma || (forma === "credito" && b.noCartao));
    rotulo = forma === "credito" ? "no crédito" : forma === "dinheiro" ? "em dinheiro" : `no ${NOME_FORMA[forma] ?? valor}`;
  } else if (tipo === "cartao") {
    const cartoes = listaCartoes(settings);
    const cart = bestMatch(valor, cartoes, (x) => x.nome);
    if (!cart) return cartoes.length ? `Não achei o cartão ${valor}. Os cadastrados: ${cartoes.map((x) => x.nome).join(", ")}.` : "Ainda não tem cartão cadastrado. Mande, por exemplo: *meu cartão fecha dia 5 e vence dia 12*.";
    xs = todos.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === cart.id);
    rotulo = `no cartão ${cart.nome}`;
  } else {
    // "no Nubank": o que foi pago por ele e as compras no cartão dele
    const cartoes = listaCartoes(settings);
    const doBanco = cartoes.filter((x) => fold(x.nome).includes(fold(valor)) || (x.banco && fold(x.banco) === fold(valor))).map((x) => x.id);
    xs = todos.filter((b) => (b.banco && fold(b.banco) === fold(valor)) || (b.noCartao && doBanco.includes(cartaoDaCompra(b, cartoes) ?? "")));
    rotulo = `no ${valor}`;
  }
  const semForma = todos.filter((b) => !b.forma && !b.noCartao).length;
  if (!xs.length && filtro === "forma:credito") return `Nenhuma compra no cartão anotada em ${nome}. Para anotar, mande: *mercado 80 no cartão*.`;
  if (!xs.length) return `Nada ${rotulo} em ${nome}. Eu só sei como foi pago quando você diz: *mercado 80 no pix*.`;
  const top = [...xs].sort((a, b) => b.valor - a.valor).slice(0, 5).map((x) => `${x.conta}: ${money(x.valor)}${x.dia ? ` (dia ${x.dia})` : ""}`);
  return `*${rotulo.charAt(0).toUpperCase()}${rotulo.slice(1)} · ${nome}*: ${money(soma(xs))} em ${xs.length} ${xs.length === 1 ? "lançamento" : "lançamentos"}.\n\n${top.join("\n")}${xs.length > 5 ? `\n… e mais ${xs.length - 5}` : ""}${semForma && tipo === "forma" ? `\n\n${semForma} ${semForma === 1 ? "gasto está" : "gastos estão"} sem a forma anotada.` : ""}`;
}
