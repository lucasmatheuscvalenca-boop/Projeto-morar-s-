// O que o consultor sabe da pessoa: os próximos 12 meses do plano dela (o livre de cada um, a conta grande que aperta,
// as parcelas que já correm), o dinheiro guardado, se pagou juros do cartão há pouco e se viaja. Sem servidor.
import { proximosMovimentos } from "./agendaDinheiro";
import { addMonths, monthDiff, monthKeyOf, monthShort } from "./dates";
import { livreDoMes } from "./diaADia";
import { recurringForMonth, type Computed, type Dataset } from "./finance";
import { r2 } from "./money";
import { computePlano } from "./plano";
import { categorizar } from "./categorias";
import { ehDaFonte, rendaDasFontes } from "./fontes";
import type { Doc } from "./store";
import { fold } from "./text";
import { CDI_PADRAO, type Contexto, type MesDoPlano } from "./consultor";

const JUROS = /\b(juros|rotativo|encargos?|multa|mora|iof|cheque especial|limite da conta)\b/;
const VIAGEM = /\b(passagens?|aereas?|latam|gol linhas|azul linhas|hotel|hoteis|pousada|airbnb|booking|decolar|smiles|livelo|esfera|tudoazul|milhas)\b/;

/** "TV", "Geladeira": compra durável; "mercado", "ifood", "jantar": dia a dia, não se parcela. */
export function ehConsumo(descricao: string): boolean {
  const f = fold(descricao);
  if (!f) return false;
  if (/\b(mercado|supermercado|feira|ifood|delivery|restaurante|jantar|almoco|lanche|padaria|bar|cerveja|pizza|acougue|hortifruti|rancho|compras do mes)\b/.test(f)) return true;
  const cat = categorizar(descricao);
  return cat === "Mercado" || cat === "Alimentação";
}

/** Renda que varia (comissão, variável, ou sem ganho fixo): o plano usa a média dos meses fechados. */
export function rendaIrregular(d: Doc, fixo: number): boolean {
  return d.settings.recebe === "comissao" || d.settings.recebe === "variavel" || fixo <= 0;
}

/** Os próximos 12 meses do plano: o livre (já sem o que guardar), o que guardar, a renda, as parcelas e a conta grande. */
export function mesesDoPlano(d: Doc, ds: Dataset, c: Computed, hoje: string): { meses: (MesDoPlano & { guardar: number; certo?: { renda: number; guardar: number; sobra: number } })[]; irregular: boolean; contasDoMes: number } {
  const plano = computePlano(ds, c, [], 12);
  const irregular = rendaIrregular(d, plano.fixo);
  // "a comissão é para a viagem": o que ainda vai cair com dono não paga conta nem sobra, e também sai da média dos meses
  // que fecharam antes de ela contar (o que já caiu separado o Plano não conta)
  const vem = d.separa?.ganhos?.length && d.fontes?.length ? proximosMovimentos(d, ds, c, hoje, 13).filter((m) => m.varia) : [], comDono = vem.filter((m) => m.comDono);
  const nomes = [...new Set(comDono.map((m) => m.nome))], soma = (xs: typeof vem) => xs.reduce((a, m) => a + m.valor, 0), fechados = c.months.filter((m) => m.status === "finalizado");
  const deles = nomes.length ? fechados.flatMap((m) => m.incomes).filter((i) => !i.auto && !i.dono?.separa && nomes.some((n) => ehDaFonte(i.tipo === "Comissão" ? i.tipo : i.descricao, { nome: n }))).reduce((a, i) => a + i.ganho, 0) : 0;
  const naMedia = deles ? (deles / fechados.length) * (soma(comDono) / (soma(vem.filter((m) => nomes.includes(m.nome))) || 1)) : 0;
  const meses = plano.meses.map((m) => {
    const media = irregular && m.entraMedia != null, base = media ? r2(Math.max(m.entraFixo, m.entraMedia! - naMedia)) : m.entraFixo;
    const menos = media ? m.entraMedia! - base : 0;
    // o que cai em data certa com valor que muda (comissão, participação, reembolso): pelo valor cauteloso, e só o que
    // ainda não está na conta (a média de quem vive de comissão já traz a maior parte)
    const varia = r2(Math.max(0, m.entraFixo + rendaDasFontes(d.fontes, d, m.key, hoje) - soma(comDono.filter((x) => x.data.startsWith(m.key))) - base));
    const parte = r2(varia * ds.settings.metaGuardar);
    const renda = r2(base + varia);
    const folga = r2((irregular && m.sobraMedia != null ? m.sobraMedia : m.sobraFixo) + varia - parte - menos * (1 - ds.settings.metaGuardar));
    const guardar = r2((irregular && m.guardarMedia != null ? m.guardarMedia : m.guardarFixo) + parte - menos * ds.settings.metaGuardar);
    const recs = recurringForMonth(ds, m.key, hoje);
    const parcelas = r2(recs.filter((r) => r.recurring.parcelas != null).reduce((a, r) => a + r.valor, 0));
    // a conta grande do mês (só de uma vez, ou a de todo ano): é ela que aperta
    const avulsas = ds.bills.filter((b) => b.month === m.key && !b.noCartao).map((b) => ({ nome: b.conta, valor: b.valor }));
    const anuais = recs.filter((r) => r.recurring.anual).map((r) => ({ nome: r.recurring.conta, valor: r.valor }));
    const grande = [...avulsas, ...anuais].sort((a, b) => b.valor - a.valor)[0];
    const motivo = grande && grande.valor >= Math.max(200, 0.08 * renda) ? grande.nome : undefined;
    // "jan", "fev": só o mês (os 12 meses do plano nunca repetem o nome)
    // o mesmo mês só com o ganho certo: sem a comissão, também não há a parte dela para guardar. Quem não tem ganho certo
    // nenhum vive do que varia: aí não há o que comparar
    const certo = m.entraFixo > 0.004 && renda - m.entraFixo > 0.004 ? { certo: { renda: m.entraFixo, guardar: m.guardarFixo, sobra: m.sobraFixo } } : {};
    return { key: m.key, rotulo: monthShort(m.key).slice(0, 3).toLowerCase(), folga: r2(folga), renda: r2(renda), guardar: r2(guardar), ...certo, parcelas, ...(motivo ? { motivo } : {}) };
  });
  return { meses, irregular, contasDoMes: r2(Math.max(0, plano.meses[0]?.contas ?? 0)) };
}

/** Pagou juros, multa ou rotativo do cartão nos últimos 3 meses. */
export function pagouJurosRecentes(ds: Dataset, atual: string): boolean {
  const tresMeses = addMonths(atual, -3);
  return ds.bills.some((b) => b.month >= tresMeses && b.month <= atual && JUROS.test(fold(b.conta)));
}

export function contextoDoConsultor(d: Doc, ds: Dataset, c: Computed, hoje: string, descricao: string, taxas?: { cdi: number; em: string } | null): Contexto {
  const atual = monthKeyOf(hoje);
  const { meses: comGuardar, irregular, contasDoMes } = mesesDoPlano(d, ds, c, hoje);
  const meses: MesDoPlano[] = comGuardar.map(({ guardar: _g, certo: _c, ...m }) => m);
  const cur = c.overview.atual ?? c.months.find((m) => m.key === atual);
  const livreHoje = cur ? Math.max(0, livreDoMes(cur).livre) : 0;
  const jurosRecentes = pagouJurosRecentes(ds, atual);
  const seisMeses = addMonths(atual, -6);
  const viagens = ds.bills.filter((b) => b.month >= seisMeses && (b.categoria === "Viagem" || VIAGEM.test(fold(b.conta)))).length;
  const comprasParceladas = ds.recurring.filter((r) => r.parcelas != null && r.inicio && monthDiff(r.inicio.slice(0, 7), atual) + 1 < (r.parcelas as number) && !(r.fim && r.fim < atual)).length;
  return {
    cdiAno: taxas?.cdi ?? CDI_PADRAO,
    dataTaxa: taxas?.em ?? null,
    meses,
    disponivel: r2(Math.max(0, c.overview.totalGuardado) + livreHoje),
    reservaMinima: contasDoMes,
    comprasParceladas,
    rendaIrregular: irregular,
    jurosRecentes,
    viaja: Boolean(d.viajaMilhas) || viagens >= 2,
    consumo: ehConsumo(descricao),
  };
}
