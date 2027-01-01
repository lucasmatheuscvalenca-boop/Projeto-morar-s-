import { faltaComDono } from "./dinheiroComDono";
import { contaNovaNoFixo, voltarSeparacao } from "./separar";
import { donoDeTodoMes } from "./destinoDoDono";
import { docFromBackup, docToBackup, validarBackup, type Backup } from "./backup";
import { addMonths, diaLocal, isMonthKey, mesNoAlcance, monthKeyOf, monthName, TIMEZONE, todayISO } from "./dates";
import { r2 } from "./money";
import { caiuAgora, conferirSaldo, faturaDoSaldo, horaDepoisDoSaldo, mesmoDinheiro, saiuAgora } from "./saldo";
import { comoEra, valorNoMes, computeAll, faturasDaPrevisao, fixoDeTodoMes, guardarDeFabrica, pagasNaSemana, recurringForMonth, type Bill, type Computed, type Dataset, type FaturaInformada, type Income, type Recurring, type Settings } from "./finance";
import { ADMIN, mutate, nextId, readDoc, trimTail, usuarioAtual, type Doc, type UndoOp } from "./store";
import { aplicarMigracoes, temMigracaoPendente } from "./migracoes";
import { nomeBeneficio } from "./beneficio";
import { corrigirVr, temVrErrado } from "./vr";
import { avisosDeFabrica } from "./meuJeito";
import { acertaADivida, contaDesmarcada, contaPaga, fechouPeloPreco, parteDaFixa, somaDasPartes } from "./parcelaPaga";
import { fold } from "./text";
import { refDoGanho } from "./ganhosDeAntes";

export type { UndoOp } from "./store";
export type { Backup } from "./backup";

// ───────────────────────── leitura ─────────────────────────

/** O primeiro mês que conta: o mês em que a pessoa começou (o administrador não tem, conta tudo). */
export function mesDoComeco(d: Pick<Doc, "settings">): string | null {
  const c = d.settings.comecoEm;
  return c && /^\d{4}-\d{2}/.test(c) ? c.slice(0, 7) : null;
}

/** O mês já tinha acabado naquele dia? O que ela marca depois disso responde à pergunta da virada, e não diz que ela costuma marcar. */
const jaAcabou = (mes: string, em = todayISO()): boolean => mes < monthKeyOf(em);
/** O `marcou` do ganho que passou de `antes` (null: anotado agora) para `depois`. Mudar o valor do que já caiu não é marcar. */
function marcaDoGanho(antes: Income | null, depois: Pick<Income, "month" | "status" | "marcou">): boolean | undefined {
  if (depois.status === "Pendente" || (antes?.status === "Recebido" && antes.marcou == null)) return undefined;
  if (antes && antes.status !== "Pendente" && antes.marcou != null) return antes.marcou;
  return jaAcabou((antes ?? depois).month) ? false : antes ? true : undefined;
}

/** As contas fixas pagas em partes, com o valor inteiro de cada mês (o que falta mais o que já saiu), para a tela Contas fixas e a previsão. */
function comAInteira(d: Doc): Recurring[] {
  return d.recurring.map((r) => {
    const partes = d.bills.filter((b) => b.daSemana?.rec === r.id || parteDaFixa(d, b, r)), fechou = r.semana == null ? [] : d.recurringPaid.filter((p) => p.recurringId === r.id && p.pago && p.valor != null).map((p) => p.month);
    if (!partes.length && !fechou.length) return r;
    const meses = new Set([...partes.map((b) => b.month), ...fechou]);
    return { ...r, inteira: Object.fromEntries([...meses].map((k) => [k, r2(partes.reduce((s, b) => (b.month === k ? s + b.valor : s), recurringForMonth({ ...d, recurring: [r] }, k, `${k}-01`)[0]?.valor ?? 0))])) };
  });
}

export function datasetOf(d: Doc): Dataset {
  // meses de antes de a pessoa começar no app não contam (o dinheiro daquele mês não está aqui)
  const desde = mesDoComeco(d), saldo = d.saldos?.at(-1)?.em;
  const conta = (k: string) => !desde || k >= desde;
  return {
    months: d.months.filter((m) => conta(m.key)).map((m) => ({ key: m.key, guardado: m.guardado ?? null })),
    // dinheiro de passagem (entrou e saiu para outra pessoa) não conta em nada: nem ganho, nem 30%, nem gasto
    incomes: d.incomes.filter((i) => conta(i.month) && !i.repasse),
    recurring: comAInteira(d),
    recurringPaid: d.recurringPaid.map((p) => ({ recurringId: p.recurringId, month: p.month, pago: p.pago, ...(p.valor != null ? { valor: p.valor } : {}), ...(p.noCartao != null ? { noCartao: p.noCartao } : {}), ...(p.pago && p.paidAt && jaAcabou(p.month, diaLocal(p.paidAt)) ? { depois: true as const } : {}), ...(p.pago && (p.soubeEm ?? p.paidAt) ? { soubeEm: p.soubeEm ?? p.paidAt! } : {}) })),
    // compra no cartão de antes do começo entra (só) na fatura que vence depois dele
    bills: d.bills.filter((b) => (conta(b.month) || b.noCartao) && !b.repasse),
    holidays: d.holidays,
    settings: d.settings,
    faturasPagas: d.faturasPagas,
    ...(d.faturasDepois ? { faturasDepois: d.faturasDepois } : {}),
    faturasParciais: d.faturasParciais ?? {},
    ...(d.testeN ? { teste: true as const } : {}),
    faturasInformadas: d.faturasInformadas ?? {},
    regras: d.regrasCategoria ?? [],
    ...(d.separa ? { separa: d.separa } : {}),
    ...(d.aindaDevo ? { aindaDevo: d.aindaDevo } : {}),
    ...(saldo ? { saldoEm: diaLocal(saldo) } : {}),
  };
}

/** Garante que o mês de hoje existe e devolve tudo calculado. */
export async function getComputed(today: string = todayISO()): Promise<{ doc: Doc; ds: Dataset; c: Computed }> {
  const key = monthKeyOf(today);
  let doc = await readDoc();
  // correções pedidas pelo administrador rodam uma vez, nos dados dele
  const admin = (await usuarioAtual()) === ADMIN;
  const migrar = temMigracaoPendente(doc, today) && admin;
  // VR/VA que ficou como conta fixa ou gasto vira ganho (e o app confirma com a pessoa na conversa)
  const vr = temVrErrado(doc);
  // o dia em que a pessoa começou (só para as outras pessoas: os meses do administrador não mudam)
  const comeco = !admin && !doc.settings.comecoEm;
  // quem chega escolhe se quer guardar: até responder, nada é separado do livre
  const guardar = guardarDeFabrica(doc.settings);
  if (!doc.months.some((m) => m.key === key) || migrar || vr || comeco || guardar) {
    doc = await mutate((d) => {
      ops.ensureMonth(d, key);
      if (migrar) aplicarMigracoes(d, today);
      if (temVrErrado(d)) corrigirVr(d, today);
      if (!admin && !d.settings.comecoEm) {
        d.settings.comecoEm = diaDoComeco(d, today);
        // quem chega começa com 4 avisos por dia (pedido do Lucas em 26/12); quem já usava segue como estava
        if (d.lembretes.modo === "2h" && avisosDeFabrica(d.settings) === "3x") d.lembretes = { ...d.lembretes, modo: "3x" };
      }
      if (guardarDeFabrica(d.settings)) d.settings.metaGuardar = 0;
      return d;
    });
  }
  const ds = datasetOf(doc);
  return { doc, ds, c: computeAll(ds, today) };
}

/** O dia em que a pessoa começou: o dia em que o primeiro mês dela foi criado no app (ou hoje). */
export function diaDoComeco(d: Doc, today: string): string {
  const primeiro = [...d.months].sort((a, b) => a.key.localeCompare(b.key))[0];
  const dia = primeiro?.createdAt ? new Date(primeiro.createdAt).toLocaleDateString("sv-SE", { timeZone: TIMEZONE }) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(dia) && dia <= today ? dia : today;
}

export async function loadDataset(): Promise<Dataset> {
  return datasetOf(await readDoc());
}

export async function loadSettings(): Promise<Settings> {
  return (await readDoc()).settings;
}

// ───────────────────────── operações no documento ─────────────────────────

export interface NewBill {
  /** a primeira parcela que ela cobre aqui (finance.ts: Bill.parcelaDe) */
  parcelaDe?: number;
  month: string;
  conta: string;
  tipo?: "Fixa" | "Variável";
  dia?: number | null;
  valor: number;
  /** o pagamento de uma conta de toda semana (finance.ts: Bill.daSemana) */
  daSemana?: Bill["daSemana"];
  /** o pagamento de uma dívida (parcelaPaga.ts) */
  abateu?: Bill["abateu"];
  /** o previsto que é uma conta, e não um gasto */
  aPagar?: true;
  pago?: boolean;
  noCartao?: boolean;
  origem?: string;
  categoria?: string | null;
  parcelas?: number | null;
  /** de qual banco veio (extrato) */
  banco?: string | null;
  /** como pagou */
  forma?: import("./finance").Forma | null;
  /** de qual cartão (vazio = o principal) */
  cartaoId?: string | null;
  /** boleto: a linha digitável */
  codigo?: string | null;
  /** dinheiro de passagem: não conta */
  repasse?: boolean;
  /** gasto previsto / conta avulsa: já separado do livre */
  previsto?: boolean;
  /** o previsto vai ser no cartão (finance.ts: Bill.vaiNoCartao) */
  vaiNoCartao?: boolean;
  /** a parte já paga de uma conta que continua em aberto (finance.ts: Bill.parteDe) */
  parteDe?: string;
  /** o valor que a pessoa disse da fatura deste mês (AAAA-MM) */
  ajusteFatura?: string;
  /** veio do arquivo da fatura do banco: a fatura (AAAA-MM) em que o banco pôs a compra */
  faturaDoBanco?: string;
}

const byId = <T extends { id: number }>(xs: T[], id: number) => xs.findIndex((x) => x.id === id);

const somaDe = (porMes: Record<string, number> | undefined) => Object.values(porMes ?? {}).reduce((a, v) => a + v, 0);
/** O que resta numa meta do dinheiro que já veio com ela de dono: o que caiu, menos o que ela liberou e gastou com aquilo. */
/** O que este ganho pôs numa meta e ainda está lá (menos o que ela já gastou ou liberou). */
export const postoNaMeta = (d: Doc, dono: Income["dono"]): number => (dono?.separa && dono.meta != null ? Math.max(0, r2(Math.min((dono.guardado ?? 0) - somaDe(dono.liberou), restaNaMeta(d, dono.meta)))) : 0);
const restaNaMeta = (d: Doc, meta: number) => r2(d.incomes.reduce((a, x) => a + (x.dono?.separa && x.dono.meta === meta ? (x.dono.guardado ?? 0) - somaDe(x.dono.liberou) : 0), 0) - d.bills.reduce((a, b) => a + (b.doDono?.meta === meta ? b.doDono.valor : 0), 0));

/** Um mês que o app não abre: quem pediu veio com a data errada, e nada é gravado. */
export class MesForaDoAlcance extends Error {
  constructor(readonly mes: string) { super(`O mês ${mes} está fora do que o app anota.`); }
}

export const ops = {
  /**
   * Cria o mês (e os que faltam até ele) usando o último mês como modelo. Todo mês novo nasce aqui, e por isso a trava é
   * aqui: "31/12/9999" criava 95 mil meses. O mês que já existe (um backup antigo) não passa por ela.
   */
  ensureMonth(d: Doc, key: string): void {
    if (d.months.some((m) => m.key === key)) return;
    if (!mesNoAlcance(key)) throw new MesForaDoAlcance(key);
    // (um mês perdido lá atrás, de antes da trava, não puxa todos os do meio)
    const anteriores = d.months.filter((m) => m.key < key && mesNoAlcance(m.key)).map((m) => m.key).sort();
    const start = anteriores.length ? addMonths(anteriores[anteriores.length - 1], 1) : key;
    for (let k = start; k <= key; k = addMonths(k, 1)) {
      if (d.months.some((m) => m.key === k)) continue;
      const modelo = d.months.filter((m) => m.key < k).map((m) => m.key).sort().pop();
      d.months.push({ key: k, guardado: null, createdAt: new Date().toISOString() });
      d.incomes.push({
        id: nextId(d, "income"), month: k, descricao: "Saldo do mês anterior", tipo: "Saldo anterior", valorSistema: null,
        ganhoManual: null, status: "Pendente", valorRecebido: null, auto: true, ordem: 0,
        obs: `Automático: o que ficar a receber em ${monthName(addMonths(k, -1)).toLowerCase()} depois do dia ${d.settings.diaSaldoAnterior}.`,
      });
      if (modelo) {
        // só o que se repete: o ganho que veio de outro mês ("Cai em janeiro") não se copia
        for (const i of d.incomes.filter((x) => x.month === modelo && fixoDeTodoMes(x))) {
          // o que ficou separado foi o daquele mês; o deste nasce com o mesmo dono, se ela ainda diz que é para lá
          const { dono, marcou: _marcou, adiou: _adiou, ...resto } = i, segue = dono && donoDeTodoMes(d.separa, i);
          d.incomes.push({ ...resto, id: nextId(d, "income"), month: k, status: "Pendente", valorRecebido: null, obs: null, ...(segue ? { dono: { para: dono.para, separa: true as const, ...(dono.guardado != null ? { guardado: 0 } : {}), ...(dono.meta != null ? { meta: dono.meta } : {}) } } : {}) });
        }
      }
    }
    d.months.sort((a, b) => a.key.localeCompare(b.key));
  },

  /** Cadastra uma conta fixa (todo mês) ou parcelada. */
  addRecurring(d: Doc, r: Omit<Recurring, "id" | "ordem">): { id: number; undo: UndoOp[] } {
    const id = nextId(d, "recurring");
    const ordem = d.recurring.reduce((m, x) => Math.max(m, x.ordem), 0) + 1;
    d.recurring.push({ ...r, id, ordem });
    contaNovaNoFixo(d, r.conta);
    return { id, undo: [{ op: "deleteRecurring", id }] };
  },

  addBill(d: Doc, b: NewBill): UndoOp[] {
    ops.ensureMonth(d, b.month);
    const id = nextId(d, "bill");
    d.bills.push({
      id, month: b.month, conta: b.conta, tipo: b.tipo ?? "Variável", dia: b.dia ?? null, valor: b.valor,
      pago: b.pago ?? false, noCartao: b.noCartao ?? false, origem: b.origem ?? "app", createdAt: new Date().toISOString(),
      ...(b.pago && b.tipo === "Fixa" && jaAcabou(b.month) ? { pagoDepois: true as const } : {}),
      ...(b.categoria ? { categoria: b.categoria } : {}),
      ...(b.noCartao && b.parcelas && b.parcelas > 1 ? { parcelas: Math.min(48, Math.round(b.parcelas)) } : {}),
      ...(b.banco ? { banco: b.banco } : {}),
      ...(b.forma ? { forma: b.forma } : {}),
      ...(b.cartaoId ? { cartaoId: b.cartaoId } : {}),
      ...(b.repasse ? { repasse: true } : {}),
      ...(b.previsto ? { previsto: true } : {}),
      ...(b.daSemana ? { daSemana: b.daSemana } : {}),
      ...(b.abateu ? { abateu: b.abateu } : {}),
      ...(b.aPagar ? { aPagar: true } : {}),
      ...(b.parteDe ? { parteDe: b.parteDe } : {}),
      ...(b.vaiNoCartao && b.noCartao ? { vaiNoCartao: true } : {}),
      ...(b.ajusteFatura ? { ajusteFatura: b.ajusteFatura } : {}),
      ...(b.noCartao && b.faturaDoBanco ? { faturaDoBanco: b.faturaDoBanco } : {}),
      ...(b.noCartao && b.parcelaDe && b.parcelaDe > 1 ? { parcelaDe: b.parcelaDe } : {}),
      ...(b.codigo ? { codigo: b.codigo.slice(0, 64) } : {}),
    });
    return [{ op: "deleteBill", id }];
  },

  updateBill(d: Doc, id: number, patch: Partial<Omit<Bill, "id" | "createdAt">>): UndoOp[] {
    const i = byId(d.bills, id);
    if (i < 0) return [];
    const prev = { ...d.bills[i] };
    if (patch.month && patch.month !== prev.month) ops.ensureMonth(d, patch.month);
    d.bills[i] = { ...prev, ...patch };
    if (!d.bills[i].pago) delete d.bills[i].pagoDepois;
    else if (!prev.pago && jaAcabou(prev.month)) d.bills[i].pagoDepois = true;
    // estava em aberto, e agora está paga: a hora, para o saldo do banco (a compra no cartão que vira Pix já tinha saído)
    if (!d.bills[i].pago) delete d.bills[i].pagaEm;
    else if (!prev.pago && (!prev.noCartao || prev.vaiNoCartao)) saiuAgora(d, d.bills[i]);
    // a compra do arquivo da fatura que mudou de dia, de cartão ou saiu do cartão: a fatura volta a ser a das datas do app
    const mudou = (k: "month" | "dia" | "cartaoId" | "noCartao" | "parcelas") => k in patch && (patch[k] ?? null) !== (prev[k] ?? null);
    if (prev.faturaDoBanco && !("faturaDoBanco" in patch) && (["month", "dia", "cartaoId", "noCartao", "parcelas"] as const).some(mudou)) delete d.bills[i].faturaDoBanco;
    // a parte paga de uma dívida, corrigida ou desmarcada: a dívida acompanha
    return [{ op: "restoreBill", row: prev }, ...acertaADivida(d, prev, d.bills[i])];
  },

  deleteBill(d: Doc, id: number): UndoOp[] {
    const i = byId(d.bills, id);
    if (i < 0) return [];
    const [prev] = d.bills.splice(i, 1);
    // era a conta do mês paga no crédito: sem a compra na fatura, ela volta a ficar em aberto (senão o dinheiro sumia)
    const dona = d.recurringPaid.find((p) => p.pago && p.noCartao === id);
    // o que tinha saído de uma meta dela volta para a meta
    return [...(dona ? ops.setRecurringPaid(d, dona.recurringId, dona.month, false) : []), { op: "restoreBill", row: prev }, ...acertaADivida(d, prev, null), ...(prev.doDono?.meta != null ? ops.somarNaMeta(d, prev.doDono.meta, prev.doDono.valor) : [])];
  },

  /**
   * Muda o valor de uma conta fixa deste mês em diante: os meses que já passaram ficam com o valor de antes
   * (o que foi pago naqueles meses não muda, e a conferência com o banco continua batendo).
   */
  mudarValorFixa(d: Doc, id: number, valor: number, mesAtual: string): UndoOp[] {
    const i = byId(d.recurring, id);
    if (i < 0) return [];
    const r = d.recurring[i];
    // já havia uma mudança marcada para mais adiante ("a partir de janeiro é 1.400"): a de agora entra no lugar dela
    const adiante = (r.valoresAntes ?? []).some((v) => v.ate >= mesAtual);
    if (Math.abs(r.valor - valor) < 0.005 && !adiante) return [];
    const prev = { ...r };
    const ultimoPassado = addMonths(mesAtual, -1);
    const passado = valorNoMes({ valor: r.valor, valoresAntes: r.valoresAntes }, ultimoPassado);
    if (adiante) r.valoresAntes = r.valoresAntes!.filter((v) => v.ate < mesAtual);
    if (monthKeyOf(r.inicio) <= ultimoPassado && !(r.valoresAntes ?? []).some((v) => v.ate >= ultimoPassado))
      r.valoresAntes = [...(r.valoresAntes ?? []), { ate: ultimoPassado, valor: passado }];
    r.valor = valor;
    return [{ op: "restoreRecurring", row: prev }];
  },

  /** O preço novo, com uma parte da conta deste mês já paga: falta o preço novo menos a parte. Se a parte já paga tudo, a conta fecha. */
  precoComParte(d: Doc, id: number, valor: number, mes: string): UndoOp[] {
    const r = d.recurring.find((x) => x.id === id), ja = r ? somaDasPartes(d, r, mes) : 0, p = d.recurringPaid.find((x) => x.recurringId === id && x.month === mes && x.pago), reabre = fechouPeloPreco(d, id, mes);
    // já paga de verdade: não muda, mas se ela desmarcar vale o preço novo
    if (r && p?.cheia != null && !reabre) { p.cheia = valor; return []; }
    if (!r || !ja || (p && !reabre)) return [];
    const undo: UndoOp[] = [{ op: "restoreRecurring", row: { ...r, valoresMes: { ...r.valoresMes } } }, ...(reabre ? ops.setRecurringPaid(d, id, mes, false) : [])], resta = Math.max(0, r2(valor - ja));
    r.valoresMes = { ...r.valoresMes, [mes]: resta };
    return resta > 0.004 ? undo : [...undo, ...ops.setRecurringPaid(d, id, mes, true, undefined, valor)];
  },

  /**
   * A tela não entra no Desfazer: mudou o preço (ou o dia, ou o nome) de uma conta com partes, e desfazer a parte trazia a conta de antes, com
   * o preço velho junto. O que o Desfazer das partes guarda passa a ser a conta de agora; `muda`: quanto ela ficou mais cara neste mês.
   */
  telaNoDesfazer(d: Doc, id: number, mes: string, muda: number): void {
    const r = d.recurring.find((x) => x.id === id)!, vivas = d.actions.filter((a) => !a.undone && a.undo), daConta = (a: (typeof vivas)[number]) => a.undo!.some((u) => u.op === "restoreRecurring" && u.row.id === id);
    const nome = fold(r.conta).trim(), eram = vivas.filter(daConta).flatMap((a) => { const antes = a.undo!.find((u) => u.op === "restoreRecurring" && u.row.id === id) as { row: Recurring }; return a.undo!.flatMap((u) => (u.op === "restoreBill" && parteDaFixa(d, u.row, antes.row) ? [u.row.id] : [])); });
    const partes = new Set([...eram, ...d.bills.filter((b) => b.month === mes && parteDaFixa(d, b, r)).map((b) => b.id)]);
    for (const a of vivas.filter(daConta)) if (a.undo!.some((u) => (u.op === "deleteBill" && partes.has(u.id)) || (u.op === "restoreBill" && partes.has(u.row.id)))) a.undo = a.undo!.map((u) => {
      if (u.op === "restoreBill" && partes.has(u.row.id) && fold(u.row.conta).trim() !== nome && !u.row.conta.startsWith("Dívida: ")) return { ...u, row: { ...u.row, conta: r.conta } };
      if (u.op !== "restoreRecurring" || u.row.id !== id) return u;
      const { valoresMes, fim, ordem } = u.row, era = valoresMes?.[mes];
      return { ...u, row: { ...r, fim, ordem, valoresMes: era == null || Math.abs(era) < 0.005 ? valoresMes : { ...valoresMes, [mes]: r2(era + muda) } } };
    });
  },

  /** A conta mudou de nome: as partes já pagas dela vão junto, porque é pelo nome que o app as acha. */
  partesComONome(d: Doc, id: number, nome: string): UndoOp[] {
    const r = d.recurring.find((x) => x.id === id), partes = r && r.conta !== nome ? d.bills.filter((b) => fold(b.conta).trim() === fold(r.conta).trim() && parteDaFixa(d, b, r)) : [];
    const undo: UndoOp[] = partes.map((b) => ({ op: "restoreBill", row: { ...b } }));
    for (const b of partes) b.conta = nome;
    return undo;
  },

  /** A conta passa a cair de outro jeito a partir de `mes` (toda semana, todo mês): até o mês anterior, fica como era. */
  mudarJeito(d: Doc, id: number, mes: string, novo: Pick<Recurring, "valor" | "dia" | "semana">): void {
    const r = d.recurring.find((x) => x.id === id), ate = addMonths(mes, -1);
    if (!r) return;
    const { valor, inicio, parcelas, tipo, dia, semana, anual, valoresAntes } = comoEra(r, ate);
    // (o jeito que ia até este mês ou depois sai: ela mudou de novo antes de pagar)
    r.jeitosAntes = [...(r.jeitosAntes ?? []).filter((x) => x.ate < ate), ...(monthKeyOf(inicio) <= ate ? [{ ate, valor, inicio, parcelas, tipo, dia, semana, anual, valoresAntes }] : [])];
    if (!r.jeitosAntes.length) delete r.jeitosAntes;
    // o valor marcado para um mês da frente era do jeito de antes
    if (r.valoresMes) r.valoresMes = Object.fromEntries(Object.entries(r.valoresMes).filter(([k]) => k < mes));
    delete r.valoresAntes;
    delete r.anual;
    Object.assign(r, { parcelas: null, tipo: "Fixa" }, novo);
  },

  /** Muda o valor deste mês até a próxima mudança já marcada, que continua valendo. */
  mudarValorAte(d: Doc, id: number, valor: number, mesAtual: string): UndoOp[] {
    const r = d.recurring.find((x) => x.id === id);
    const marcada = [...(r?.valoresAntes ?? [])].sort((a, b) => a.ate.localeCompare(b.ate)).find((v) => v.ate >= mesAtual);
    if (!r || !marcada) return [];
    const prev = { ...r }, passado = addMonths(mesAtual, -1);
    const semEla = r.valoresAntes!.filter((v) => v !== marcada);
    r.valoresAntes = [...semEla, ...(monthKeyOf(r.inicio) <= passado && !semEla.some((v) => v.ate === passado) ? [{ ate: passado, valor: marcada.valor }] : []), { ate: marcada.ate, valor }];
    return [{ op: "restoreRecurring", row: prev }];
  },

  /** O primeiro mês, de `mes` em diante, que ela ainda não pagou desta conta. */
  mesSemPagar(d: Doc, id: number, mes: string): string {
    while (d.recurringPaid.some((p) => p.recurringId === id && p.month === mes && p.pago)) mes = addMonths(mes, 1);
    return mes;
  },

  /**
   * Tira uma conta fixa. Se ela já foi paga (neste mês ou antes), ela acaba no último mês que conta — este, se
   * já foi paga nele; senão, o mês passado — e o histórico e a conferência com o banco não mudam.
   * Se nunca foi paga, sai de vez (foi cadastrada por engano).
   */
  encerrarFixa(d: Doc, id: number, mesAtual: string, ultimoMes?: string): UndoOp[] {
    const i = byId(d.recurring, id);
    if (i < 0) return [];
    const r = d.recurring[i];
    const pagos = d.recurringPaid.filter((p) => p.recurringId === id && p.pago && p.month <= mesAtual);
    // ultimoMes: o último mês em que ela ainda vale (outra coisa passa a cobrir os meses seguintes). O que ela adiantou também foi pago
    const ate = ultimoMes ?? addMonths(ops.mesSemPagar(d, id, mesAtual), -1);
    const fim = (ultimoMes || pagos.length) && monthKeyOf(r.inicio) <= ate ? (r.fim && r.fim < ate ? r.fim : ate) : null;
    const sai = d.recurringPaid.filter((p) => p.recurringId === id && (!fim || p.month > fim));
    const undo: UndoOp[] = [{ op: "restoreRecurring", row: { ...r } }, ...sai.filter((p) => p.pago).map((p) => ({ op: "setRecurringPaid" as const, recurringId: id, month: p.month, pago: true, em: p.paidAt, ...(p.soubeEm ? { soubeEm: p.soubeEm } : {}), ...(p.valor != null ? { valor: p.valor } : {}), ...(p.cheia != null ? { cheia: p.cheia } : {}), ...(p.noCartao != null ? { noCartao: p.noCartao } : {}) }))];
    d.recurringPaid = d.recurringPaid.filter((p) => !sai.includes(p));
    if (fim) r.fim = fim;
    else d.recurring.splice(i, 1);
    return undo;
  },

  /**
   * Pagou uma conta de um mês que ainda não foi montado (o aluguel de 1/1 pago em 31/12, pelo aviso): o mês passa a
   * existir, para o pagamento entrar no saldo da conta no dia em que saiu (e não só quando o mês chegar).
   */
  mesDoPagamento(d: Doc, month: string): void {
    if (mesNoAlcance(month) && !d.months.some((m) => m.key === month) && d.months.some((m) => m.key < month)) ops.ensureMonth(d, month);
  },

  /** Guarda se ela só marcou esta fatura (inteira ou em parte) depois do mês. `ja`: antes disto ela já estava marcada, e vale a primeira vez. */
  faturaDepois(d: Doc, chave: string, ja: boolean): void {
    const { [chave]: era, ...outras } = d.faturasDepois ?? {}, marcada = Boolean(d.faturasPagas?.[chave] || d.faturasParciais?.[chave]);
    const novas = marcada && (ja ? era : jaAcabou(chave.slice(0, 7))) ? { ...outras, [chave]: true as const } : outras;
    if (Object.keys(novas).length) d.faturasDepois = novas; else delete d.faturasDepois;
  },
  /** Desfazer: a fatura volta a ser a de antes, marcada dentro do mês ou só depois dele. */
  voltaFaturaDepois(d: Doc, chave: string, depois: boolean): void {
    const { [chave]: _agora, ...outras } = d.faturasDepois ?? {}, novas = depois ? { ...outras, [chave]: true as const } : outras;
    if (Object.keys(novas).length) d.faturasDepois = novas; else delete d.faturasDepois;
  },
  /** Fatura de um cartão paga (ou não) num mês: a chave é a de chaveFaturaPaga. */
  setFaturaPaga(d: Doc, chave: string, pago: boolean): UndoOp[] {
    d.faturasPagas ??= {};
    const prev = d.faturasPagas[chave] ?? false, depois = Boolean(d.faturasDepois?.[chave]);
    if (pago) ops.mesDoPagamento(d, chave.slice(0, 7));
    if (pago) d.faturasPagas[chave] = true;
    else delete d.faturasPagas[chave];
    ops.faturaDepois(d, chave, prev || Boolean(d.faturasParciais?.[chave]));
    // "não paguei a fatura": o último saldo do banco deixa de contar com ela como paga antes dele. Quando ela pagar, aí sai
    const noSaldo = pago ? undefined : faturaDoSaldo(d, chave, false);
    return [{ op: "setFaturaPaga", chave, pago: prev, depois, ...(noSaldo ? { noSaldo } : {}) }];
  },
  /** O quanto já foi pago de uma fatura que ainda não foi paga toda (0 apaga). */
  setFaturaParcial(d: Doc, chave: string, valor: number): UndoOp[] {
    d.faturasParciais ??= {};
    const prev = d.faturasParciais[chave] ?? 0, depois = Boolean(d.faturasDepois?.[chave]);
    if (valor > 0.004) ops.mesDoPagamento(d, chave.slice(0, 7));
    if (valor > 0.004) d.faturasParciais[chave] = Math.round(valor * 100) / 100;
    else delete d.faturasParciais[chave];
    ops.faturaDepois(d, chave, prev > 0 || Boolean(d.faturasPagas?.[chave]));
    return [{ op: "setFaturaParcial", chave, valor: prev, depois }];
  },
  /** O total que a pessoa informou de uma fatura (nulo apaga a marca). */
  setFaturaInformada(d: Doc, chave: string, valor: FaturaInformada | null): UndoOp[] {
    d.faturasInformadas ??= {};
    const prev = d.faturasInformadas[chave] ?? null;
    if (valor) d.faturasInformadas[chave] = { valor: Math.round(valor.valor * 100) / 100, em: valor.em, ...(valor.dia ? { dia: valor.dia } : {}) };
    else delete d.faturasInformadas[chave];
    return [{ op: "setFaturaInformada", chave, valor: prev }];
  },

  /**
   * O "pago" de uma conta fixa na tela. A previsão da fatura ("Cartão de crédito 650") com a fatura de verdade em aberto
   * no mês: quem fica paga é a fatura (marcar só a previsão deixaria a fatura a pagar, e o mês contaria as duas).
   */
  pagarFixa(d: Doc, recurringId: number, month: string, pago: boolean): UndoOp[] {
    const faturas = pago ? faturasDaPrevisao(datasetOf(d), recurringId, month) : [];
    if (faturas.length) return faturas.flatMap((chave) => ops.setFaturaPaga(d, chave, true));
    return ops.setRecurringPaid(d, recurringId, month, pago);
  },
  /** `valor`: só na conta de toda semana, o que saiu ao fechar o mês. Sem ele, é o que faltava. `inteira`: a de todo mês paga em partes, quanto ela é. */
  setRecurringPaid(d: Doc, recurringId: number, month: string, pago: boolean, valor?: number, inteira?: number, /** a compra que foi para a fatura */ noCartao?: number): UndoOp[] {
    if (pago) ops.mesDoPagamento(d, month);
    // com semanas já pagas, fica guardado quanto faltava: apagar uma delas depois não muda este pagamento
    const falta = pago && valor == null && pagasNaSemana(d.bills, recurringId, month).length ? recurringForMonth(d, month, `${month}-01`).find((r) => r.recurring.id === recurringId && !r.pago)?.valor : undefined, saiu = pago ? valor ?? falta : undefined;
    const i = d.recurringPaid.findIndex((p) => p.recurringId === recurringId && p.month === month);
    const prev = i >= 0 ? d.recurringPaid[i].pago : false, em = i >= 0 ? d.recurringPaid[i].paidAt : null, era = i >= 0 ? d.recurringPaid[i].valor : undefined;
    const rec = d.recurring.find((x) => x.id === recurringId), partes = rec ? somaDasPartes(d, rec, month) : 0, eraCheia = i >= 0 ? d.recurringPaid[i].cheia : undefined, undo: UndoOp[] = [];
    const cheia = pago ? inteira ?? (partes ? r2(rec!.valoresMes![month] + partes) : undefined) : undefined;
    // desmarcou a que foi paga em partes: falta a conta inteira menos as partes que ainda existem, e não só o último pagamento
    if (!pago && prev && eraCheia != null && rec?.valoresMes?.[month] != null && Math.abs(rec.valoresMes[month] + partes - eraCheia) > 0.004) {
      const { [month]: _ultimo, ...outros } = rec.valoresMes, resta = Math.max(0, r2(eraCheia - partes));
      undo.push({ op: "restoreRecurring", row: { ...rec, valoresMes: { ...rec.valoresMes } } });
      rec.valoresMes = !partes && Math.abs(valorNoMes({ ...rec, valoresMes: undefined }, month) - resta) < 0.005 ? outros : { ...outros, [month]: resta };
    }
    const compra = i >= 0 ? d.recurringPaid[i].noCartao : undefined;
    // (a hora para o saldo do banco é sempre depois dele. Se já estava paga, e só o valor mudou, mesmoDinheiro volta a de antes)
    const agora = new Date().toISOString(), noBanco = pago ? horaDepoisDoSaldo(d) : undefined, soube = noBanco && noBanco > agora ? noBanco : undefined, eraSoube = i >= 0 ? d.recurringPaid[i].soubeEm : undefined;
    const row = { recurringId, month, pago, ...(pago && noCartao != null ? { noCartao } : {}), paidAt: pago ? agora : null, ...(soube ? { soubeEm: soube } : {}), ...(saiu != null ? { valor: saiu } : {}), ...(cheia != null ? { cheia } : {}) };
    if (i >= 0) d.recurringPaid[i] = row;
    else d.recurringPaid.push(row);
    // desmarcou a que foi paga no crédito: a compra sai da fatura junto, e não conta duas vezes
    if (compra != null && compra !== noCartao) undo.push(...ops.deleteBill(d, compra));
    // a parcela de uma dívida: pagar a conta é pagar a dívida, e desmarcar devolve
    if (pago && !prev) contaPaga(d, recurringId, month);
    else if (!pago && prev) contaDesmarcada(d, recurringId, month);
    return [...undo, { op: "setRecurringPaid", recurringId, month, pago: prev, em, ...(eraSoube ? { soubeEm: eraSoube } : {}), ...(era != null ? { valor: era } : {}), ...(eraCheia != null ? { cheia: eraCheia } : {}), ...(compra != null ? { noCartao: compra } : {}) }];
  },

  addIncome(d: Doc, i: Omit<Income, "id" | "ordem" | "auto"> & { auto?: boolean }): UndoOp[] {
    ops.ensureMonth(d, i.month);
    const id = nextId(d, "income");
    const ordem = d.incomes.filter((x) => x.month === i.month).reduce((m, x) => Math.max(m, x.ordem), 0) + 1;
    const { marcou: _marcou, ...ganho } = i, marcou = marcaDoGanho(null, i);
    d.incomes.push({ ...ganho, id, ordem, auto: i.auto ?? false, ...(marcou == null ? {} : { marcou }) });
    return [{ op: "deleteIncome", id }];
  },

  /**
   * Passa um ganho para o mês em que o dinheiro cai. Se já recebeu uma parte, essa parte fica
   * no mês de origem (como recebida) e só o restante vai para o outro mês, como a receber.
   */
  moverGanho(d: Doc, id: number, para: string): UndoOp[] {
    const i = d.incomes.find((x) => x.id === id);
    if (!i || i.auto || !mesNoAlcance(para) || i.month === para) return [];
    ops.ensureMonth(d, para);
    const ordem = d.incomes.filter((x) => x.month === para).reduce((m, x) => Math.max(m, x.ordem), 0) + 1;
    const recebido = i.status === "Parcial" ? i.valorRecebido ?? 0 : 0;
    if (recebido > 0.004) {
      const ganho = i.ganhoManual ?? (i.tipo === "Comissão" && i.valorSistema != null ? r2(i.valorSistema * d.settings.taxaComissao) : 0);
      const falta = r2(ganho - recebido);
      if (falta <= 0.004) return [];
      // o que era da viagem continua da viagem: só a parte do dono que ainda não caiu
      const resta = i.dono?.separa ? faltaComDono({ dono: i.dono, ganho, recebido }) : 0, dono = resta > 0.004 ? { para: i.dono!.para, separa: true as const, so: resta, ...(i.dono!.meta != null ? { meta: i.dono!.meta } : {}), ...(i.dono!.guardado != null ? { guardado: 0 } : {}) } : undefined;
      const nota = `O restante (${falta.toFixed(2).replace(".", ",")}) passou para ${monthName(para).toLowerCase()}.`;
      const undo = ops.updateIncome(d, id, { status: "Recebido", valorRecebido: null, ganhoManual: recebido, obs: i.obs ? `${i.obs} ${nota}` : nota });
      undo.push(...ops.addIncome(d, { month: para, descricao: `${i.descricao} (restante)`, tipo: i.tipo, valorSistema: null, ganhoManual: falta, status: "Pendente", valorRecebido: null, obs: `Restante de ${monthName(i.month).toLowerCase()}.`, movidoDe: i.month, ...(dono ? { dono } : {}) }));
      return undo;
    }
    // voltando para o mês de origem, volta a ser o ganho de todo mês
    const movidoDe = i.movidoDe === para ? undefined : i.movidoDe ?? i.month;
    return ops.updateIncome(d, id, { month: para, ordem, movidoDe });
  },

  /** VR/VA anotado por engano como conta fixa ou como gasto: vira ganho fixo, do mês dele (ou deste) em diante. */
  beneficioParaGanho(d: Doc, de: { tipo: "rec" | "bill"; id: number }, hoje: string): UndoOp[] {
    const undo: UndoOp[] = [];
    // começa neste mês se o dia do VR ainda não passou; senão, no próximo
    const desde = (dia: number | null) => (dia && dia < Number(hoje.slice(8, 10)) ? addMonths(monthKeyOf(hoje), 1) : monthKeyOf(hoje));
    let valor: number, dia: number | null, inicio: string, nome: string | null;
    if (de.tipo === "rec") {
      const i = byId(d.recurring, de.id);
      if (i < 0) return [];
      const r = d.recurring[i];
      nome = nomeBeneficio(r.conta);
      if (!nome) return [];
      valor = r.valor;
      dia = r.dia;
      inicio = monthKeyOf(r.inicio) > desde(r.dia) ? monthKeyOf(r.inicio) : desde(r.dia);
      d.recurring.splice(i, 1);
      undo.push({ op: "restoreRecurring", row: r });
    } else {
      const b = d.bills.find((x) => x.id === de.id);
      if (!b) return [];
      nome = nomeBeneficio(b.conta);
      if (!nome) return [];
      valor = b.valor;
      dia = b.dia;
      inicio = b.month > desde(b.dia) ? b.month : desde(b.dia);
      undo.push(...ops.deleteBill(d, b.id));
    }
    const meses = [inicio, ...d.months.map((m) => m.key).filter((k) => k > inicio)];
    for (const k of meses) {
      if (d.incomes.some((x) => x.month === k && x.tipo === "Fixo" && !x.auto && fold(x.descricao) === fold(nome!))) continue;
      undo.push(...ops.addIncome(d, { month: k, descricao: nome, tipo: "Fixo", valorSistema: null, ganhoManual: valor, status: "Pendente", valorRecebido: null, obs: null, ...(dia ? { dia: Math.min(31, dia) } : {}) }));
    }
    return undo;
  },

  /**
   * O ganho fixo mudou (valor, nome, dia), saiu ou é novo: os meses seguintes que já estavam montados acompanham, como
   * aconteceria se ainda não estivessem (antes, o salário novo de dezembro não chegava em janeiro). Só o que está
   * pendente e igual ao de antes muda. `antes`: null quando é novo; `depois`: null quando saiu.
   */
  fixoAdiante(d: Doc, antes: Income | null, depois: Income | null, hoje = todayISO()): UndoOp[] {
    const base = antes ?? depois;
    if (!base || !fixoDeTodoMes(base) || (depois && !fixoDeTodoMes(depois)) || base.month < monthKeyOf(hoje)) return [];
    const nome = (x: Pick<Income, "descricao">) => fold(x.descricao).trim();
    const undo: UndoOp[] = [];
    // saiu de vez: os meses de trás guardam o que caiu, mas não servem mais de modelo (a previsão ia buscar lá o salário apagado)
    if (antes && !depois) for (const x of d.incomes.filter((x) => x.month < base.month && fixoDeTodoMes(x) && nome(x) === nome(antes))) undo.push(...ops.updateIncome(d, x.id, { acabou: true }));
    for (const { key } of d.months.filter((m) => m.key > base.month)) {
      const la = d.incomes.filter((x) => x.month === key && fixoDeTodoMes(x));
      if (!antes) {
        if (!la.some((x) => nome(x) === nome(depois!))) undo.push(...ops.addIncome(d, { ...depois!, month: key, status: "Pendente", valorRecebido: null, obs: null }));
        continue;
      }
      const igual = la.find((x) => x.status === "Pendente" && nome(x) === nome(antes) && (x.ganhoManual ?? 0) === (antes.ganhoManual ?? 0) && (x.valorSistema ?? 0) === (antes.valorSistema ?? 0));
      if (!igual) continue;
      if (!depois) undo.push(...ops.deleteIncome(d, igual.id));
      else undo.push(...ops.updateIncome(d, igual.id, { descricao: depois.descricao, ganhoManual: depois.ganhoManual, valorSistema: depois.valorSistema, ...(depois.dia !== undefined ? { dia: depois.dia } : {}) }));
    }
    return undo;
  },

  /**
   * "Não recebo mais o salário": o que já caiu fica, o que ainda ia cair sai (deste mês e dos seguintes), e nada mais se
   * repete. `tirou`: quanto saiu deste mês.
   */
  fixoAcabou(d: Doc, i: Income, hoje = todayISO()): { undo: UndoOp[]; tirou: number } {
    const mes = monthKeyOf(hoje);
    const nome = (x: Pick<Income, "descricao">) => fold(x.descricao).trim();
    const undo: UndoOp[] = [];
    let tirou = 0;
    for (const x of d.incomes.filter((x) => fixoDeTodoMes(x) && nome(x) === nome(i))) {
      if (x.month >= mes && x.status === "Pendente") {
        if (x.month === mes) tirou += x.ganhoManual ?? x.valorSistema ?? 0;
        undo.push(...ops.deleteIncome(d, x.id));
      } else undo.push(...ops.updateIncome(d, x.id, { acabou: true }));
    }
    return { undo, tirou };
  },

  /**
   * O ganho marcado como recebido na Agenda de um mês que ainda não abriu: abre o mês, e o ganho é o daquele nome. Com dois do
   * mesmo nome (o salário do dia 5 e o do dia 20), é o do dia e do valor tocados.
   */
  receberAdiante(d: Doc, mes: string, nome: string, hoje: string, dia?: number | null, valor?: number | null): UndoOp[] {
    const agora = monthKeyOf(hoje);
    if (!isMonthKey(mes) || mes <= agora || mes > addMonths(agora, 11)) return [];
    ops.ensureMonth(d, mes);
    const l = d.incomes.filter((x) => x.month === mes && !x.auto && x.descricao === nome && x.status !== "Recebido" && (dia === undefined || (x.dia ?? null) === dia));
    const i = l.find((x) => Math.abs((x.ganhoManual ?? x.valorSistema ?? 0) - (valor ?? 0)) < 0.005) ?? l[0];
    return i ? ops.updateIncome(d, i.id, { status: "Recebido", valorRecebido: null }) : [];
  },

  /** O desfazer de uma mudança neste ganho: ele como está agora, e se ela disse que ainda não caiu. */
  voltaGanho(d: Doc, row: Income): Extract<UndoOp, { op: "restoreIncome" }> {
    const disse = d.aindaDevo?.[refDoGanho(row.id)];
    return { op: "restoreIncome", row, ...(disse == null ? {} : { disse }) };
  },
  /** O "ainda não caiu" dela acabou. */
  esqueceQueNaoCaiu(d: Doc, id: number): void {
    const { [refDoGanho(id)]: era, ...outros } = d.aindaDevo ?? {};
    if (era == null) return;
    if (Object.keys(outros).length) d.aindaDevo = outros; else delete d.aindaDevo;
  },
  updateIncome(d: Doc, id: number, patch: Partial<Omit<Income, "id">>): UndoOp[] {
    const i = byId(d.incomes, id);
    if (i < 0) return [];
    const prev = { ...d.incomes[i] };
    const { marcou: _marcou, ...novo } = { ...prev, ...patch }, marcou = "marcou" in patch ? patch.marcou : prev.auto ? undefined : marcaDoGanho(prev, novo);
    const adiou = !prev.auto && prev.status === "Pendente" && novo.status === "Pendente" && novo.month === prev.month && prev.dia != null && (novo.dia ?? 0) > prev.dia;
    d.incomes[i] = { ...novo, ...(marcou == null ? {} : { marcou }), ...(adiou ? { adiou } : {}) };
    // estava sem cair, e agora caiu (inteiro ou uma parte): a hora, para o saldo do banco
    if (novo.status === "Pendente") delete d.incomes[i].caiuEm;
    else if (prev.status === "Pendente") caiuAgora(d, d.incomes[i]);
    const volta = ops.voltaGanho(d, prev);
    // "ainda não caiu" valia para o dia de antes: com o dia novo, o mês novo ou a marca de que caiu, vale a regra de sempre (projecao.ts)
    if ((novo.dia ?? null) !== (prev.dia ?? null) || novo.month !== prev.month || (novo.status !== prev.status && novo.status !== "Pendente")) ops.esqueceQueNaoCaiu(d, id);
    return [volta];
  },

  deleteIncome(d: Doc, id: number): UndoOp[] {
    const i = byId(d.incomes, id);
    if (i < 0) return [];
    const { dono, id: _id } = d.incomes[i];
    // o que tinha ido deste ganho para uma meta sai dela (menos o que ela já gastou ou liberou)
    const daMeta = postoNaMeta(d, dono);
    const [prev] = d.incomes.splice(i, 1), volta = ops.voltaGanho(d, prev);
    ops.esqueceQueNaoCaiu(d, id);
    return [volta, ...(daMeta > 0.004 ? ops.somarNaMeta(d, dono!.meta!, -daMeta) : [])];
  },

  /** Põe (ou tira) dinheiro numa meta dela. */
  somarNaMeta(d: Doc, id: number, valor: number): UndoOp[] {
    const m = d.metas.find((x) => x.id === id);
    if (!m) return [];
    const undo: UndoOp[] = [{ op: "setMetaAtual", id, value: m.atual }];
    m.atual = Math.max(0, r2(m.atual + valor));
    return undo;
  },

  setGuardado(d: Doc, month: string, value: number | null): UndoOp[] {
    ops.ensureMonth(d, month);
    const m = d.months.find((x) => x.key === month)!;
    const prev = m.guardado ?? null;
    m.guardado = value;
    return [{ op: "setGuardado", month, value: prev }];
  },

  /** Começar do zero: apaga o que é financeiro (contas, ganhos, gastos, extratos lidos, conversa) e mantém o login, os avisos e o Face ID. */
  recomecar(d: Doc, hoje: string = todayISO()): void {
    d.months = [];
    d.incomes = [];
    d.recurring = [];
    d.recurringPaid = [];
    d.bills = [];
    d.metas = [];
    d.limites = {};
    d.saldos = [];
    d.actions = [];
    d.conversa = [];
    d.faturasPagas = {};
    d.faturasParciais = {};
    d.faturasInformadas = {};
    d.sugestoesIgnoradas = [];
    d.atividade = { dias: {} };
    d.settings.cartao = null;
    delete d.settings.diaFixo;
    delete d.extrato;
    delete d.revisaoExtrato;
    delete d.duvidasExtrato;
    delete d.cartaoPendente;
    delete d.confirmarVR;
    delete d.confirmaCartao;
    delete d.faturaPendente;
    delete d.pagamentosFatura;
    delete d.retrato;
    delete d.aindaDevo;
    delete d.historico;
    delete d.fontes;
    delete d.sobre;
    // como ela separa era sobre a vida de antes; as categorias e regras que ela criou à mão ficam
    if (d.separa) { d.regrasCategoria = (d.regrasCategoria ?? []).filter((r) => !r.auto && !r.nome); delete d.separa; }
    // o foco era sobre os números de antes; a aparência é do aparelho e fica
    if (d.jeito?.tema) d.jeito = { tema: d.jeito.tema };
    else delete d.jeito;
    delete d.perguntouSepara;
    delete d.retornos;
    delete d.esperando;
    delete d.ultimaCompra;
    delete d.esperas;
    delete d.pixDaCompra;
    delete d.mesesAntigos;
    delete d.perguntouMeses;
    // o começo guiado também recomeça: extratos, cartão, saldo e a escolha de guardar
    delete d.comecoFeito;
    delete d.semCartao;
    delete d.comecoPerguntou;
    delete d.mesesDoExtrato;
    delete d.semMaisExtratos;
    delete d.contasDepois;
    delete d.saldosLidos;
    delete d.perguntaSobra;
    delete d.lendoArquivos;
    delete d.entradasLidas;
    delete d.settings.guardarEscolha;
    delete d.settings.guardarDesde;
    // começou de novo hoje: se for depois do dia 15, este mês conta o que guardar de fato e os 30% valem a partir do próximo
    d.settings.comecoEm = hoje;
  },

  applyUndo(d: Doc, op: UndoOp): void {
    switch (op.op) {
      case "deleteBill": {
        const i = byId(d.bills, op.id);
        if (i >= 0) d.bills.splice(i, 1);
        return;
      }
      case "restoreBill": {
        const i = byId(d.bills, op.row.id);
        if (i >= 0) d.bills[i] = op.row;
        else d.bills.push(op.row);
        return;
      }
      case "deleteIncome": {
        const i = byId(d.incomes, op.id);
        if (i >= 0) d.incomes.splice(i, 1);
        return;
      }
      case "restoreIncome": {
        const i = byId(d.incomes, op.row.id);
        if (i >= 0) d.incomes[i] = op.row;
        else d.incomes.push(op.row);
        if (op.disse != null) d.aindaDevo = { ...d.aindaDevo, [refDoGanho(op.row.id)]: op.disse };
        return;
      }
      case "setRecurringPaid":
        ops.setRecurringPaid(d, op.recurringId, op.month, op.pago, op.valor, op.cheia, op.noCartao);
        // paga em dezembro e desmarcada por engano em janeiro: volta com o dia em que ela marcou, e não com o de hoje
        // (sem a hora em que ela marcou, para o saldo do banco ela é de antes dele)
        if (op.pago) { const soube = op.soubeEm ?? (op.em || !d.saldos.at(-1)?.jaEra ? undefined : d.saldos.at(-1)!.em); d.recurringPaid = d.recurringPaid.map((p) => { if (p.recurringId !== op.recurringId || p.month !== op.month) return p; const { soubeEm: _, ...resto } = p; return { ...resto, ...(op.em ? { paidAt: op.em } : {}), ...(soube ? { soubeEm: soube } : {}) }; }); }
        return;
      case "setGuardado": {
        const m = d.months.find((x) => x.key === op.month);
        if (m) m.guardado = op.value;
        return;
      }
      case "setMetaAtual": {
        const m = d.metas.find((x) => x.id === op.id);
        if (m) m.atual = op.value;
        return;
      }
      case "deleteRecurring": {
        d.recurring = d.recurring.filter((r) => r.id !== op.id);
        d.recurringPaid = d.recurringPaid.filter((p) => p.recurringId !== op.id);
        return;
      }
      case "restoreRecurring": {
        const i = byId(d.recurring, op.row.id);
        if (i >= 0) d.recurring[i] = op.row;
        else d.recurring.push(op.row);
        return;
      }
      case "setCartao": {
        d.settings.cartao = op.value ?? null;
        return;
      }
      case "setCartoes": {
        d.settings.cartoes = op.value;
        return;
      }
      case "setEmprestimos": {
        d.emprestimos = op.value;
        return;
      }
      case "setCompromissos": {
        d.compromissos = op.value;
        return;
      }
      case "setAindaDevo": {
        d.aindaDevo = op.value;
        return;
      }
      case "setFaturaPaga":
        ops.setFaturaPaga(d, op.chave, op.pago);
        if (op.noSaldo) faturaDoSaldo(d, op.chave, true, op.noSaldo);
        if (op.depois != null) ops.voltaFaturaDepois(d, op.chave, op.depois);
        return;
      case "setFaturaParcial":
        ops.setFaturaParcial(d, op.chave, op.valor);
        if (op.depois != null) ops.voltaFaturaDepois(d, op.chave, op.depois);
        return;
      case "setFaturaInformada":
        ops.setFaturaInformada(d, op.chave, op.valor);
        return;
      case "setMetaGuardar":
        d.settings = { ...d.settings, metaGuardar: op.value, guardarDesde: op.desde };
        if (!op.desde) delete d.settings.guardarDesde;
        return;
      case "setFontes":
        d.fontes = op.value;
        if (op.sobre) d.sobre = op.sobre;
        if (op.guardadoBase === null) delete d.settings.guardadoBase;
        else if (op.guardadoBase !== undefined) d.settings.guardadoBase = op.guardadoBase;
        return;
      case "setDividas":
        d.dividas = op.value;
        d.dividasPagas = op.pagas;
        return;
      case "setRetornos":
        d.retornos = op.value;
        return;
      case "setSepara":
        voltarSeparacao(d, op.antes);
        return;
      case "setJeito": {
        // cada aparelho aplica a aparência uma vez: desfazer também é um pedido novo
        const tema = d.theme !== op.theme ? { tema: { id: op.theme as "auto" | "claro" | "escuro", em: new Date().toISOString() } } : {};
        const j = { ...(op.value ?? {}), ...tema };
        if (Object.keys(j).length) d.jeito = j;
        else delete d.jeito;
        d.lembretes = { ...d.lembretes, modo: op.modo };
        d.theme = op.theme;
        return;
      }
      case "voltaNoSaldo":
        d.saldos = d.saldos.map((s) => (s.em === op.em ? { ...s, jaSem: { ...s.jaSem, ...op.jaSem } } : s));
        return;
      case "setSaldos": {
        d.saldos = op.value;
        // a pergunta do começo era sobre a conferência que saiu
        delete d.perguntaSobra;
        return;
      }
      case "setDiaFixo": {
        if (op.value == null) delete d.settings.diaFixo;
        else d.settings.diaFixo = op.value;
        return;
      }
    }
  },

  log(d: Doc, source: string, summary: string, undo: UndoOp[]): void {
    ops.atividade(d);
    mesmoDinheiro(d, undo);
    d.actions.push({ id: nextId(d, "action"), source, summary: summary.slice(0, 500), undo: undo.length ? undo : null, undone: false, createdAt: new Date().toISOString() });
    d.actions = trimTail(d.actions, 300);
    // "Foi quando?" ainda sem resposta, e outra coisa anotada (pode ser a mesma, já com o dia): a pergunta acaba, para nada entrar duas vezes
    if (d.esperando?.refaz) delete d.esperando;
  },

  /** Conta uma atualização no dia (lançou, pagou, recebeu, guardou ou mandou "nada hoje"). */
  atividade(d: Doc): void {
    const hoje = todayISO();
    d.atividade.dias[hoje] = (d.atividade.dias[hoje] ?? 0) + 1;
    d.atividade.ultima = new Date().toISOString();
    const chaves = Object.keys(d.atividade.dias).sort();
    for (const k of chaves.slice(0, Math.max(0, chaves.length - 60))) delete d.atividade.dias[k];
  },

  /** `junto`: só desfaz se o próximo ainda é daquela mensagem (o registro sem nada para desfazer não conta). `soTira`: o que ele tinha refeito não volta. */
  undoLast(d: Doc, junto?: string, soTira = false): string | null {
    const a = [...d.actions].reverse().find((x) => !x.undone && x.undo);
    if (!a || (junto && a.junto !== junto)) return null;
    const peloPreco = () => (d.recurringPaid ?? []).filter((p) => fechouPeloPreco(d, p.recurringId, p.month)), tinha = peloPreco();
    for (const op of [...(a.undo ?? [])].reverse()) ops.applyUndo(d, op);
    // "não foi no cartão, foi no débito", desfeito: a compra no cartão volta a valer
    if (a.refez && !soTira) {
      for (const op of [...a.refez.volta].reverse()) ops.applyUndo(d, op);
      for (const x of d.actions) if (a.refez.ids.includes(x.id)) x.undone = false;
    }
    // a conta que tinha fechado só porque o preço já estava todo pago: o que falta é o preço de agora menos as partes que ficaram
    for (const { recurringId, month } of new Set([...tinha, ...peloPreco()])) {
      const r = d.recurring.find((x) => x.id === recurringId);
      if (!r || !d.recurringPaid.some((p) => p.recurringId === recurringId && p.month === month && p.pago)) continue;
      const partes = somaDasPartes(d, r, month), resta = r2(valorNoMes({ ...r, valoresMes: undefined }, month) - partes), { [month]: _era, ...outros } = r.valoresMes ?? {};
      if (resta > 0.004) ops.setRecurringPaid(d, recurringId, month, false);
      r.valoresMes = partes ? { ...outros, [month]: Math.max(0, resta) } : outros;
    }
    a.undone = true;
    return a.summary;
  },

  /**
   * "apaga o último" logo depois de corrigir ("mercado 230" e "não, era 203"): a pessoa quer o gasto fora, e não a
   * correção de volta para 230. Volta pelas correções seguidas do mesmo lançamento até o registro que o criou e desfaz
   * tudo. Devolve o que saiu; null quando o último registro não é uma correção (aí vale o desfazer de sempre).
   */
  apagarCorrigido(d: Doc): { nome: string; valor: number } | null {
    const vivas = d.actions.filter((x) => !x.undone && x.undo?.length).reverse();
    const corrige = (a: (typeof vivas)[number], id: number) =>
      a.undo!.length > 0 && a.undo!.every((u) => {
        if (u.op !== "restoreBill" || u.row.id !== id) return false;
        const b = d.bills.find((x) => x.id === id);
        return Boolean(b && b.pago === u.row.pago);
      });
    const alvo = vivas[0]?.undo?.[0];
    if (alvo?.op !== "restoreBill") return null;
    const id = alvo.row.id;
    const nova = vivas.findIndex((a) => !corrige(a, id));
    if (nova < 1 || !vivas[nova].undo!.some((u) => u.op === "deleteBill" && u.id === id)) return null;
    const { conta, valor } = d.bills.find((x) => x.id === id)!;
    for (let i = 0; i <= nova; i++) ops.undoLast(d, undefined, true);
    return { nome: conta, valor };
  },
};

// ───────────────────────── atalhos assíncronos ─────────────────────────

/** Faz uma alteração e registra em "Últimas alterações" (com desfazer). */
export async function act(source: string, summary: string, fn: (d: Doc) => UndoOp[]): Promise<UndoOp[]> {
  return mutate((d) => {
    const undo = fn(d);
    if (undo.length) ops.log(d, source, summary, undo);
    return undo;
  });
}

export const ensureMonth = (key: string) => mutate((d) => ops.ensureMonth(d, key));
export const undoLast = () => mutate((d) => ops.undoLast(d));

export async function recentActions(limit = 15) {
  const d = await readDoc();
  return [...d.actions].reverse().slice(0, limit);
}

export async function saveRecurring(r: Omit<Recurring, "id" | "ordem"> & { id?: number }): Promise<void> {
  await mutate((d) => {
    if (r.id) {
      const i = byId(d.recurring, r.id);
      if (i >= 0) {
        // o valor novo vale deste mês em diante (os meses que passaram ficam com o de antes)
        const mesmoComeco = monthKeyOf(d.recurring[i].inicio) === monthKeyOf(r.inicio), mudou = Math.abs(d.recurring[i].valor - r.valor) > 0.004, este = monthKeyOf(todayISO()), antes = d.recurring[i];
        // quanto ela era neste mês, com as partes
        const era = d.recurringPaid.find((p) => p.recurringId === r.id && p.month === este && p.pago)?.cheia ?? r2(valorNoMes(antes, este) + somaDasPartes(d, antes, este));
        if (mesmoComeco) ops.mudarValorFixa(d, r.id, r.valor, monthKeyOf(todayISO()));
        if (mesmoComeco && mudou) ops.precoComParte(d, r.id, r.valor, monthKeyOf(todayISO()));
        ops.partesComONome(d, r.id, r.conta);
        d.recurring[i] = { ...d.recurring[i], ...r, id: r.id, ...(mesmoComeco ? { valoresAntes: d.recurring[i].valoresAntes } : {}) };
        if (mesmoComeco && r.semana == null) ops.telaNoDesfazer(d, r.id, este, mudou ? r2(r.valor - era) : 0);
      }
    } else {
      const ordem = d.recurring.reduce((m, x) => Math.max(m, x.ordem), 0) + 1;
      d.recurring.push({ ...r, id: nextId(d, "recurring"), ordem } as Recurring);
    }
  });
}

export async function deleteRecurring(id: number): Promise<void> {
  await mutate((d) => {
    ops.encerrarFixa(d, id, monthKeyOf(todayISO()));
  });
}

export async function saveSettings(s: Partial<Settings>): Promise<void> {
  await mutate((d) => {
    // junta com o que já existe (o cartão e outros ajustes ficam)
    d.settings = { ...d.settings, ...s };
  });
}

export async function addHoliday(date: string, nome: string): Promise<void> {
  await mutate((d) => {
    d.holidays = [...d.holidays.filter((h) => h.date !== date), { date, nome }].sort((a, b) => a.date.localeCompare(b.date));
  });
}

export async function deleteHoliday(date: string): Promise<void> {
  await mutate((d) => {
    d.holidays = d.holidays.filter((h) => h.date !== date);
  });
}

export async function exportBackup(): Promise<Backup> {
  return docToBackup(await readDoc());
}

export async function importBackup(b: Backup): Promise<void> {
  const ok = validarBackup(b); // antes de qualquer gravação
  await mutate((d) => {
    docFromBackup(ok, d);
    // arquivo acertado com o saldo do banco: a conferência recomeça dali, com os dados do arquivo (as antigas
    // contavam com os dados de antes e mostrariam como diferença o que foi só corrigido)
    if (ok.saldoDoBanco) {
      const c = computeAll(datasetOf(d), todayISO());
      const { registro } = conferirSaldo(d, c, ok.saldoDoBanco.valor, mesDoComeco(d));
      // (a hora é a do arquivo, e não a de agora: o que já tinha acontecido nela não dá para saber)
      const { jaEra: _, ...semEla } = registro;
      d.saldos = [...d.saldos, { ...semEla, em: new Date(ok.saldoDoBanco.em).toISOString(), diferenca: null }].slice(-24);
    }
    ops.log(d, "app", "Dados importados de um backup", []);
  });
}
