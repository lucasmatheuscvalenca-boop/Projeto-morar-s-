// "e amanhã?", "e no fim de semana?", "e se eu não gastar mais nada hoje?": quanto vai dar nos próximos dias. Não é uma
// conta nova: é a mesma de "quanto dá hoje?" (hojeDoMes), feita com a data de amanhã e o mês que o app vai ter lá.
// Função pura, testada em tests/amanha.test.ts.
import { contasAbertasDoMes, contasDoProximoMes, foraDaFatura, type ContaAberta } from "./contasAbertas";
import { art, fraseCurtaDasAntigas, fraseDoQueNaoCaiu, minusc } from "./coordenador";
import type { Vem } from "./daPraGastar";
import { addDays, formatDay, monthKeyOf, monthName, parseISO, weekday } from "./dates";
import { FALTA_GANHO, hojeDoMes, livreDoMes, semGanhoNoMes, sobraDoMes } from "./diaADia";
import { computeAll, type Computed, type Dataset, type MonthView } from "./finance";
import { money, r2 } from "./money";
import { comOMes } from "./perguntas";
import { apertoDoMes, diaDeCair, type Aperto } from "./projecao";
import type { Doc } from "./store";

type Pessoa = Pick<Doc, "saldos" | "settings" | "emprestimos">;
interface DiaAFrente { data: string; /** null: o mês desse dia ainda não tem ganho */ valor: number | null; m: MonthView; aperto: Aperto | null }

/** O dia, na conta de sempre ("quanto dá hoje?"). `c`: o que o app calcula nesse dia. */
function conta(d: Pessoa, c: Computed, dia: string): Omit<DiaAFrente, "valor"> & { limite: number; gasto: number } {
  const m = c.months.find((v) => v.key === monthKeyOf(dia))!;
  const aperto = apertoDoMes(c, m, d, dia), h = hojeDoMes(m, dia, undefined, aperto);
  return { data: dia, m, aperto, limite: h.limite, gasto: h.gasto };
}

/**
 * De amanhã até `ate`, gastando em cada dia só o de cada dia.
 * `hojeAinda`: o que ainda sai hoje.
 */
function andar(d: Pessoa, ds: Dataset, hoje: string, ate = addDays(hoje, 1), hojeAinda = 0): DiaAFrente[] {
  const out: DiaAFrente[] = [];
  let sim = ds, n = 0;
  const gastou = (dia: string, valor: number) => {
    if (valor > 0.004) sim = { ...sim, bills: [...sim.bills, { id: -1000 - n++, month: monthKeyOf(dia), conta: "", tipo: "Variável", dia: parseISO(dia).d, valor, pago: true, noCartao: false, origem: "app", createdAt: `${dia}T15:00:00.000Z` }] };
  };
  gastou(hoje, hojeAinda);
  for (let dia = addDays(hoje, 1); dia <= ate; dia = addDays(dia, 1)) {
    sim = comOMes(sim, monthKeyOf(dia));
    const x = conta(d, computeAll(sim, dia), dia), valor = semGanhoNoMes(x.m, dia) ? null : x.limite;
    out.push({ data: dia, valor, m: x.m, aperto: x.aperto });
    // no mesmo mês e sem dinheiro para cair no meio, gastando só o de cada dia ele não muda: não precisa andar
    const muda = virou(ate, dia) || (x.aperto && !x.aperto.proximoMes && x.aperto.entra <= parseISO(ate).d);
    if (!muda) {
      for (let k = addDays(dia, 1); k <= ate; k = addDays(k, 1)) out.push({ ...out[out.length - 1], data: k });
      break;
    }
    gastou(dia, valor ?? 0);
  }
  return out;
}

const mesDe = (dia: string) => monthName(monthKeyOf(dia)).toLowerCase();
const virou = (dia: string, hoje: string) => monthKeyOf(dia) !== monthKeyOf(hoje);

/** Por que não tem folga naquele dia, sem bronca. */
function semFolga(x: DiaAFrente, hoje: string): string {
  const mes = virou(x.data, hoje) ? mesDe(x.data) : "este mês", { livre } = livreDoMes(x.m), { sobra } = sobraDoMes(x.m);
  if (sobra < -0.004) return `${mes} está no vermelho, faltam *${money(-sobra)}* para pagar tudo.`;
  if (livre <= 0.004) return `o livre ${virou(x.data, hoje) ? `de ${mes}` : "deste mês"} acabou${sobra > 0.004 ? ", e o que sobra está separado para guardar" : ""}.`;
  // o que já passou do dia hoje (o que é para cair hoje ainda pode cair até lá)
  const fora = virou(x.data, hoje) ? [] : (x.aperto?.naoCaiu ?? []).filter((i) => i.dia < parseISO(hoje).d);
  if (fora.length) return minusc(fraseDoQueNaoCaiu(fora));
  return `o que está na conta já tem destino até o dinheiro cair${diaDeCair(x.aperto, x.data, hoje) ? `, dia ${diaDeCair(x.aperto, x.data, hoje)}` : ""}.`;
}

/** As contas de amanhã (ou do fim de semana): "Amanhã vence a internet, R$ 100,00, que já está separada." */
function contas(c: Computed, ds: Dataset, hoje: string, dias: string[], quando: string): string {
  const cur = c.months.find((m) => m.key === monthKeyOf(hoje));
  if (!cur) return "";
  const todas = [...contasAbertasDoMes(cur), ...contasDoProximoMes(c, ds, hoje, dias[dias.length - 1])].filter((a) => a.data != null && dias.includes(a.data));
  // no vermelho, o dinheiro delas não está separado: não diz que está
  const cobre = sobraDoMes(cur).sobra > -0.004;
  const linha = (l: ContaAberta[], um: string, varios: string) => {
    if (!l.length) return "";
    const nome = (a: ContaAberta) => `${art(a.nome)} ${minusc(a.nome)}`;
    // o que vai ser no cartão não saiu do livre: está na fatura
    if (l.length === 1) return `${quando} ${um} ${nome(l[0])}, ${money(l[0].valor)}${l[0].noCartao ? ", no cartão" : cobre ? `, que já está separad${art(l[0].nome)}` : ""}.${foraDaFatura(l)}`;
    const xs = [...l.slice(0, 3).map((a) => `${nome(a)} (${money(a.valor)})`), ...(l.length > 3 ? [`mais ${l.length - 3}`] : [])];
    return `${quando} ${varios} ${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}: ${money(r2(l.reduce((s, a) => s + a.valor, 0)))}${cobre && !l.some((a) => a.noCartao) ? ", já separados" : ""}.${foraDaFatura(l)}`;
  };
  return [linha(todas.filter((a) => !a.previsto), "vence", "vencem"), linha(todas.filter((a) => a.previsto), "tem previsto", "tem previstos")].filter(Boolean).join("\n");
}

function amanha(d: Pessoa, c: Computed, hoje: string, x: DiaAFrente, semGastar = false): string {
  const h = conta(d, c, hoje), novo = virou(x.data, hoje);
  if (x.valor == null) return novo ? `Amanhã já é ${mesDe(x.data)}, e ainda não tem ganho de ${mesDe(x.data)} anotado.\n${FALTA_GANHO}` : FALTA_GANHO;
  if (x.valor <= 0.004) return novo ? `Amanhã já é ${mesDe(x.data)}, e não tem folga: ${semFolga(x, hoje)}` : `Amanhã não tem folga: ${semFolga(x, hoje)}`;
  const v = `*${money(x.valor)}*`, resta = r2(h.limite - h.gasto);
  if (novo) return `Amanhã já é ${mesDe(x.data)}: dá ${v} por dia${diaDeCair(x.aperto, x.data, hoje) ? ` até o dinheiro cair, dia ${diaDeCair(x.aperto, x.data, hoje)}` : ", pelo que está previsto para o mês"}.`;
  // até ontem o dia vinha do que está na conta: o número de amanhã depende do dinheiro que cai lá
  const cai = h.aperto && !h.aperto.semData && h.aperto.dias === 1 && !h.aperto.proximoMes ? x.m.incomes.find((i) => i.falta > 0.005 && i.dia === parseISO(x.data).d) : undefined;
  if (cai) return `Amanhã dá ${v}, já contando com ${art(cai.descricao)} ${minusc(cai.descricao)}, que cai amanhã.`;
  if (semGastar && resta > 0.004) return `Aí amanhã dá ${v}: os *${money(resta)}* que sobram hoje entram na conta.`;
  return `Amanhã dá ${v}, se hoje não sair mais nada${resta > 0.004 ? ": o que sobra hoje entra na conta" : ""}.`;
}

/** O sábado e o domingo que vêm. No sábado, é este mesmo; no domingo, já é o próximo. */
function diasDoFimDeSemana(hoje: string, proximo: boolean): [string, string] {
  const wd = weekday(hoje), ate = wd === 6 ? (proximo ? 7 : 0) : 6 - wd;
  return [addDays(hoje, ate), addDays(hoje, ate + 1)];
}

function fimDeSemana(d: Pessoa, ds: Dataset, c: Computed, hoje: string, proximo = false, dias?: DiaAFrente[]): string {
  const [sab, dom] = diasDoFimDeSemana(hoje, proximo);
  if (sab === hoje) {
    const h = conta(d, c, hoje);
    if (semGanhoNoMes(h.m, hoje)) return FALTA_GANHO;
    const resta = r2(Math.max(0, h.limite - h.gasto)), [x] = andar(d, ds, hoje, dom, resta), nada = resta <= 0.004;
    if (x.valor == null) return `${nada ? "Hoje já foi." : `Hoje ainda dá *${money(resta)}*.`} Amanhã já é ${mesDe(dom)}, e ainda não tem ganho de ${mesDe(dom)} anotado.\n${FALTA_GANHO}`;
    if (nada && x.valor <= 0.004) return `Neste fim de semana não tem folga: ${semFolga(x, hoje)}`;
    return nada ? `Neste fim de semana ainda dá *${money(x.valor)}*, amanhã: o de hoje já foi.` : `Neste fim de semana ainda dá *${money(r2(resta + x.valor))}*: ${money(resta)} hoje e ${money(x.valor)} amanhã.`;
  }
  const [a, b] = (dias ?? andar(d, ds, hoje, dom)).slice(-2), quando = `No fim de semana (${formatDay(sab)} e ${formatDay(dom)})`;
  if (a.valor == null) return virou(sab, hoje) ? `${quando} já é ${mesDe(sab)}, e ainda não tem ganho de ${mesDe(sab)} anotado.\n${FALTA_GANHO}` : FALTA_GANHO;
  if (b.valor == null) return `No sábado (${formatDay(sab)}) dá *${money(a.valor)}*. O domingo já é ${mesDe(dom)}, e ainda não tem ganho de ${mesDe(dom)} anotado.\n${FALTA_GANHO}`;
  const total = r2(a.valor + b.valor);
  if (total <= 0.004) return `${quando} não tem folga: ${semFolga(b, hoje)}`;
  const iguais = Math.abs(a.valor - b.valor) < 0.03, ate = virou(sab, hoje) || virou(dom, hoje) ? `já no mês de ${mesDe(dom)}, pelo que está previsto` : addDays(hoje, 1) === sab ? "se hoje não sair mais nada" : "gastando até lá só o de cada dia";
  return `${quando} dá *${money(total)}*: ${iguais ? `${money(a.valor)} por dia` : `${money(a.valor)} no sábado e ${money(b.valor)} no domingo`}, ${ate}.`;
}

const NOMES = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
/** "e no sábado?": um dia só, o próximo com esse nome. */
function umDia(d: Pessoa, ds: Dataset, hoje: string, data: string): string {
  const x = andar(d, ds, hoje, data).pop()!, wd = weekday(data), quando = `${wd === 0 || wd === 6 ? "No" : "Na"} ${NOMES[wd]} (${formatDay(data)})`, novo = virou(data, hoje);
  if (x.valor == null) return novo ? `${quando} já é ${mesDe(data)}, e ainda não tem ganho de ${mesDe(data)} anotado.\n${FALTA_GANHO}` : FALTA_GANHO;
  if (x.valor <= 0.004) return `${quando} não tem folga: ${semFolga(x, hoje)}`;
  return `${quando} dá *${money(x.valor)}*, ${novo ? `já no mês de ${mesDe(data)}, pelo que está previsto` : "gastando até lá só o de cada dia"}.`;
}

/** A conta do mês passado que o valor desse dia já desconta: sem ela, um zero não se explica. */
function antigas(d: Pessoa, ds: Dataset, data: string): string {
  const a = conta(d, computeAll(comOMes(ds, monthKeyOf(data)), data), data).aperto?.antigas;
  return a ? fraseCurtaDasAntigas(a) : "";
}

/** A resposta de "e amanhã?", "e no sábado?", "e no fim de semana?" e "e se eu não gastar mais nada hoje?". */
export function amanhaTexto(vem: Vem, d: Pessoa, ds: Dataset, c: Computed, hoje: string): string {
  if (typeof vem === "number") {
    const data = addDays(hoje, (vem - weekday(hoje) + 7) % 7 || 7);
    if (data === addDays(hoje, 1)) return amanhaTexto("amanha", d, ds, c, hoje);
    const texto = umDia(d, ds, hoje, data);
    return texto.endsWith(FALTA_GANHO) ? texto : [texto, antigas(d, ds, data), contas(c, ds, hoje, [data], "Nesse dia")].filter(Boolean).join("\n");
  }
  const fds = vem === "fimDeSemana" || vem === "outroFimDeSemana";
  const texto = fds ? fimDeSemana(d, ds, c, hoje, vem === "outroFimDeSemana") : amanha(d, c, hoje, andar(d, ds, hoje)[0], vem === "semGastar");
  if (texto.endsWith(FALTA_GANHO)) return texto;
  const [sab, dom] = diasDoFimDeSemana(hoje, vem === "outroFimDeSemana");
  const dias = !fds ? [addDays(hoje, 1)] : sab === hoje ? [dom] : [sab, dom];
  return [texto, antigas(d, ds, dias[0]), contas(c, ds, hoje, dias, dias.length === 1 ? "Amanhã" : "Nesses dias")].filter(Boolean).join("\n");
}

/** Os dois números, para o quadro de quem conversa: sem eles, a conferência derruba uma resposta certa. */
export function amanhaNoQuadro(d: Pessoa, ds: Dataset, c: Computed, hoje: string): string {
  const [sab, dom] = diasDoFimDeSemana(hoje, false), dias = andar(d, ds, hoje, sab === hoje ? undefined : dom);
  return [amanha(d, c, hoje, dias[0]), fimDeSemana(d, ds, c, hoje, false, sab === hoje ? undefined : dias)].filter((t) => !t.endsWith(FALTA_GANHO)).join(" ").replace(/\*/g, "");
}
