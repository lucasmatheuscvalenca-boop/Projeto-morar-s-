// O que o consultor sabe da pessoa: os próximos 12 meses do plano dela (o livre de cada um, a conta grande que aperta,
// as parcelas que já correm), o dinheiro guardado, se pagou juros do cartão há pouco e se viaja. Sem servidor.
import { addMonths, monthDiff, monthKeyOf, monthShort } from "./dates";
import { livreDoMes } from "./diaADia";
import { recurringForMonth, type Computed, type Dataset } from "./finance";
import { r2 } from "./money";
import { computePlano } from "./plano";
import { categorizar } from "./categorias";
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

export function contextoDoConsultor(d: Doc, ds: Dataset, c: Computed, hoje: string, descricao: string, taxas?: { cdi: number; em: string } | null): Contexto {
  const atual = monthKeyOf(hoje);
  const plano = computePlano(ds, c, [], 12);
  const irregular = d.settings.recebe === "comissao" || d.settings.recebe === "variavel" || plano.fixo <= 0;
  const meses: MesDoPlano[] = plano.meses.map((m) => {
    const renda = irregular && m.entraMedia != null ? m.entraMedia : m.entraFixo;
    const folga = irregular && m.sobraMedia != null ? m.sobraMedia : m.sobraFixo;
    const recs = recurringForMonth(ds, m.key, hoje);
    const parcelas = r2(recs.filter((r) => r.recurring.parcelas != null).reduce((a, r) => a + r.valor, 0));
    // a conta grande do mês (só de uma vez, ou a de todo ano): é ela que aperta
    const avulsas = ds.bills.filter((b) => b.month === m.key && !b.noCartao).map((b) => ({ nome: b.conta, valor: b.valor }));
    const anuais = recs.filter((r) => r.recurring.anual).map((r) => ({ nome: r.recurring.conta, valor: r.valor }));
    const grande = [...avulsas, ...anuais].sort((a, b) => b.valor - a.valor)[0];
    const motivo = grande && grande.valor >= Math.max(200, 0.08 * renda) ? grande.nome : undefined;
    return { key: m.key, rotulo: monthShort(m.key).toLowerCase().replace(".", ""), folga: r2(folga), renda: r2(renda), parcelas, ...(motivo ? { motivo } : {}) };
  });
  const cur = c.overview.atual ?? c.months.find((m) => m.key === atual);
  const livreHoje = cur ? Math.max(0, livreDoMes(cur).livre) : 0;
  const tresMeses = addMonths(atual, -3);
  const jurosRecentes = ds.bills.some((b) => b.month >= tresMeses && b.month <= atual && JUROS.test(fold(b.conta)));
  const seisMeses = addMonths(atual, -6);
  const viagens = ds.bills.filter((b) => b.month >= seisMeses && (b.categoria === "Viagem" || VIAGEM.test(fold(b.conta)))).length;
  const comprasParceladas = ds.recurring.filter((r) => r.parcelas != null && r.inicio && monthDiff(r.inicio.slice(0, 7), atual) + 1 < (r.parcelas as number) && !(r.fim && r.fim < atual)).length;
  return {
    cdiAno: taxas?.cdi ?? CDI_PADRAO,
    dataTaxa: taxas?.em ?? null,
    meses,
    disponivel: r2(Math.max(0, c.overview.totalGuardado) + livreHoje),
    reservaMinima: r2(Math.max(0, plano.meses[0]?.contas ?? 0)),
    comprasParceladas,
    rendaIrregular: irregular,
    jurosRecentes,
    viaja: Boolean(d.viajaMilhas) || viagens >= 2,
    consumo: ehConsumo(descricao),
  };
}
