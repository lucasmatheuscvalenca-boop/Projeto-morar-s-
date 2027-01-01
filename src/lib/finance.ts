// Motor de cálculo: reproduz as fórmulas da planilha "Controle Financeiro".
// Função pura (sem banco), para poder testar com os números da planilha.

import { bancoConhecido } from "./bancos";
import { nomeBeneficio } from "./beneficio";
import {
  addMonths, daysInMonth, isoDate, monthDiff, monthFirst, monthKeyOf, monthLabel, monthLast, monthName,
  monthShort, nationalHolidays, networkDays, parseISO,
} from "./dates";
import { categoriaDe, categorizar, type RegraCat } from "./categorias";
import { comDonoPorMes, faltaComDono, somaCoberto, type Coberto, type ComDono, type DoDono } from "./dinheiroComDono";
import { r2 } from "./money";
import type { Separa } from "./separar";
import { fold } from "./text";

/** O nome que o app dá ao dinheiro de gasto que voltou ("Estorno (Uber)", "Reembolso", "Cashback"). */
export const DEVOLVIDO = /^(Estorno|Reembolso|Cashback|Devolução|Dinheiro que)\b/i;

/** O ajuste que a pessoa lança ao acertar o livre do mês ("Ajuste do livre de dezembro"): corrige a conta do app,
 *  não é dinheiro que entrou ou saiu. Não entra na meta de guardar nem na conferência com o banco. */
export const AJUSTE_LIVRE = /^Ajuste do livre\b/i;

export const TIPOS_GANHO = ["Fixo", "Comissão", "Bônus", "Saldo anterior", "Outro"] as const;
export const STATUS_GANHO = ["Recebido", "Parcial", "Pendente"] as const;
export type TipoGanho = (typeof TIPOS_GANHO)[number];
export type StatusGanho = (typeof STATUS_GANHO)[number];
export type TipoRecorrente = "Parcela" | "Fixa";
export type TipoAvulsa = "Fixa" | "Variável";
export type StatusConta = "Paga" | "Vencida" | "A vencer";
export type StatusMes = "finalizado" | "aberto" | "futuro";

export interface Income {
  id: number;
  month: string;
  descricao: string;
  tipo: TipoGanho;
  valorSistema: number | null;
  ganhoManual: number | null;
  status: StatusGanho;
  valorRecebido: number | null;
  obs: string | null;
  /** Linha "Saldo do mês anterior": valor calculado sozinho. */
  auto: boolean;
  ordem: number;
  /** Ganho fixo: dia em que cai (o VR pode cair num dia e o salário em outro). Vazio = o dia do fixo em Ajustes. */
  dia?: number | null;
  /** Dinheiro de passagem: entrou mas não é da pessoa (vai para outra); não conta como ganho nem nos 30%. */
  repasse?: boolean;
  /** Ganho de outro mês que caiu neste ("Cai em janeiro"): vale só aqui, não vira modelo dos meses seguintes. */
  movidoDe?: string;
  /** "Não recebo mais": o que já caiu fica como está, mas não serve mais de modelo para os meses seguintes. */
  acabou?: true;
  /** O livre que sobrou no mês anterior e passou para este ("Sobra de novembro"): o dinheiro já estava na conta,
   *  então não mexe na conferência do saldo. */
  jaNaConta?: boolean;
  /** "A comissão é para a viagem": para onde ela disse que este dinheiro vai (dinheiroComDono.ts). */
  dono?: ComDono;
  /** Já estava esperado, e ela marcou que caiu: dentro do mês dele (true) ou depois que ele acabou (false). Sem isto, foi anotado
   *  já recebido ("recebi 100 de freela"), ou é de antes de 30/12/2026. Diz se ela costuma marcar o que recebe (ganhosDeAntes.ts). */
  marcou?: boolean;
  /** O mesmo de `pagaEm` (em Bill), para o dinheiro que ela disse que não tinha caído, e depois caiu (saldo.ts). */
  caiuEm?: string;
  /** Ainda sem cair, ela passou ele para um dia mais tarde, no mesmo mês: é dizer que no dia de antes ele não caiu (projecao.ts). */
  adiou?: true;
}

/** Ganho fixo que se repete todo mês (o que os meses novos copiam). */
/** Quem vive de salário fixo: o salário que ficou sem marcar não passa para o "Saldo do mês anterior". */
export const viveDeSalario = (s: Pick<Settings, "perfil" | "comecoEm">) => (s.perfil ?? (s.comecoEm ? "clt" : "comissao")) === "clt";
export const fixoDeTodoMes = (i: Pick<Income, "tipo" | "auto" | "movidoDe" | "acabou">) => i.tipo === "Fixo" && !i.auto && !i.movidoDe && !i.acabou;

export interface Recurring {
  id: number;
  conta: string;
  valor: number;
  inicio: string; // AAAA-MM-DD
  parcelas: number | null; // vazio = conta fixa todo mês
  tipo: TipoRecorrente;
  dia: number | null;
  ordem: number;
  /** Escolhida à mão; vazio = automática pelo nome. */
  categoria?: string | null;
  /** Conta de toda semana: o dia da semana (0 = domingo … 6 = sábado). O valor é de cada vez; no mês soma as vezes. */
  semana?: number | null;
  /** Último mês em que a conta vale (AAAA-MM): a conta que acabou continua nos meses em que existiu. */
  fim?: string | null;
  /** Valores de antes: até o mês `ate` (inclusive), valia `valor`. Mudar o valor não reescreve os meses que passaram. */
  valoresAntes?: { ate: string; valor: number }[];
  /** O valor só de um mês (AAAA-MM → valor): "a fatura de janeiro vai ser 1.800" muda janeiro e deixa os outros meses. */
  valoresMes?: Record<string, number>;
  /** só no cálculo (repo.datasetOf), nunca guardado: quanto ela é no mês pago em partes, com o que já saiu. O `valoresMes` guarda só o que falta */
  inteira?: Record<string, number>;
  /** Os meses (AAAA-MM) em que ela não cai: foi para outro mês, ou ela não paga neste (contasPlano.ts). */
  pula?: string[];
  /** Conta de todo ano (IPVA, seguro, anuidade): cai só no mês do começo, um ano depois do outro. */
  anual?: boolean;
  /** Como ela era até o mês `ate` (inclusive), quando deixou de ser de toda semana, de todo mês ou de todo ano. */
  jeitosAntes?: ({ ate: string } & JeitoDaConta)[];
}
/** O que diz em que meses a conta cai, e quanto leva em cada um. */
type JeitoDaConta = Pick<Recurring, "valor" | "inicio" | "parcelas" | "tipo" | "dia" | "semana" | "anual" | "valoresAntes">;

/** A conta como ela era naquele mês: a faxina de 300 por mês, já paga, não vira 300 por semana quando ela muda o jeito de pagar. */
export function comoEra<T extends Partial<Recurring>>(r: T, key: string): T {
  const era = r.jeitosAntes?.filter((x) => key <= x.ate).reduce<({ ate: string } & JeitoDaConta) | null>((a, x) => (a && a.ate <= x.ate ? a : x), null);
  if (!era) return r;
  const { ate: _ate, ...jeito } = era;
  return { ...r, semana: undefined, anual: undefined, valoresAntes: undefined, ...jeito };
}

/** O valor de uma conta fixa num mês (o de antes, nos meses que já passaram quando ela mudou; o só daquele mês, se tem). */
export function valorNoMes(agora: Pick<Recurring, "valor" | "valoresAntes" | "valoresMes" | "jeitosAntes">, key: string): number {
  const r = comoEra(agora, key), doMes = r.valoresMes?.[key];
  if (doMes != null && Number.isFinite(doMes)) return doMes;
  let melhor: { ate: string; valor: number } | null = null;
  for (const v of r.valoresAntes ?? []) if (key <= v.ate && (!melhor || v.ate < melhor.ate)) melhor = v;
  return melhor ? melhor.valor : r.valor;
}

/** A conta fixa vale neste mês? (depois do começo, dentro das parcelas e antes do fim) */
export function contaNoMes(agora: Pick<Recurring, "inicio" | "parcelas" | "fim" | "anual" | "jeitosAntes" | "pula">, key: string): boolean {
  const r = comoEra(agora, key);
  if (!r.inicio || r.pula?.includes(key)) return false;
  const k = monthDiff(r.inicio.slice(0, 7), key) + 1;
  return k >= 1 && (r.parcelas == null || k <= r.parcelas) && !(r.fim && key > r.fim) && (!r.anual || (k - 1) % 12 === 0);
}

export interface RecurringPaid {
  recurringId: number;
  month: string;
  pago: boolean;
  /** ela só marcou depois que o mês da conta acabou */
  depois?: true;
  /** quando o app soube que ela pagou (AAAA-MM-DDTHH…): o saldo do banco compara com a hora dele (saldo.ts) */
  soubeEm?: string;
  /** conta de toda semana: quanto saiu ao fechar o mês, sem o que ela já tinha pago semana a semana. Vazio: as vezes do mês */
  valor?: number;
  /** conta de todo mês paga em partes: quanto ela é neste mês, com as partes. Desmarcada, falta isso menos as partes que ainda existem */
  cheia?: number;
  /** paga no crédito: a compra que foi para a fatura (o id dela em bills). O `valor` é 0, e o dinheiro só sai com a fatura */
  noCartao?: number;
}

export interface Bill {
  id: number;
  month: string;
  conta: string;
  tipo: TipoAvulsa;
  dia: number | null;
  valor: number;
  pago: boolean;
  /** paga, mas ela só marcou depois que o mês da conta acabou */
  pagoDepois?: true;
  /** Estava paga antes do último saldo do banco, ela disse que não, e depois pagou: quando. Este pagamento sai dele, e o de antes não (saldo.ts). */
  pagaEm?: string;
  /** Compra no cartão de crédito: entra na fatura, então não soma de novo nas contas. */
  noCartao: boolean;
  origem: string; // app | whatsapp | planilha
  createdAt: string;
  /** Escolhida à mão; vazio = automática pelo nome. */
  categoria?: string | null;
  /** Compra no cartão parcelada: em quantas faturas ela se divide. */
  parcelas?: number | null;
  /** De qual banco veio (extrato, ou dito na conversa: "no débito do Nubank"). */
  banco?: string | null;
  /** Como pagou: pix, débito, crédito, dinheiro, VR ou boleto. */
  forma?: Forma | null;
  /** Compra no cartão: de qual cartão (vazio = o cartão principal). */
  cartaoId?: string | null;
  /** Dinheiro de passagem: saiu para outra pessoa e não era da pessoa; não conta em nada. */
  repasse?: boolean;
  /** Gasto previsto ("quarta vou gastar 200 no mercado") ou conta avulsa: já estava separado do livre, então
   *  quando é pago não entra no gasto do dia (não come o valor de hoje). */
  previsto?: boolean;
  /** O previsto que vai ser no cartão ("sexta vou gastar 200 no cartão"): até acontecer, ainda não é compra. O gasto marcado
   *  "Compra no cartão" pela tela, sem esta marca, já é. */
  vaiNoCartao?: boolean;
  /** A parte já paga de uma conta que continua em aberto: a referência dela ("rec:4:2026-12", "bill:7"), a mesma dos avisos. */
  parteDe?: string;
  /** O valor que estava previsto, quando saiu diferente (a diferença é gasto do dia: a mais tira, a menos devolve). */
  previstoValor?: number;
  /** O pagamento de uma conta de toda semana ("paguei a faxina 100"): de qual conta, quantas vezes ele cobriu, e quanto ainda falta
   *  delas (50 de uma faxina de 100: uma vez, faltam 50; negativo, pagou o que faltava de antes). Apagou o pagamento, a vez volta. */
  daSemana?: { rec: number; vezes: number; falta?: number };
  /** Pagou uma dívida: qual, e quanto saiu dela. Corrigido, desmarcado ou apagado, a dívida acompanha (parcelaPaga.ts). */
  abateu?: { divida: string; valor: number; /** foi a parcela inteira deste mês (AAAA-MM) */ parcela?: string };
  /** O previsto que é uma conta ("dia 22 tenho que pagar 360 do oculista"), e não um gasto que ela ia fazer ("vou gastar 200 no mercado"). */
  aPagar?: true;
  /** Saiu do que ela tinha separado para isto ("gastei 300 na viagem"): o livre não cai de novo (dinheiroComDono.ts). */
  doDono?: DoDono;
  /** O valor que a pessoa disse da fatura de um mês (AAAA-MM): no cartão, é a parte da fatura que não foi anotada
   *  compra a compra (a data é só para cair na fatura certa, não é gasto daquele dia); sem cartão, é a conta da fatura. */
  ajusteFatura?: string;
  /** Boleto: a linha digitável (para copiar e pagar no banco). */
  codigo?: string;
  /** Compra no cartão que veio do arquivo da fatura do banco: a fatura (AAAA-MM) em que o banco pôs a compra. Vale
   *  mais que o dia de fechamento do app (o banco é quem sabe), e entra mesmo antes de `desde`. */
  faturaDoBanco?: string;
  /** Compra parcelada que chegou pela fatura no meio do caminho ("parcela 3 de 10"): 3. As de antes foram pagas fora do
   *  app: `valor` e `parcelas` são só do que falta, a partir da fatura em que ela entrou. */
  parcelaDe?: number;
}

export interface MonthRow {
  key: string;
  guardado: number | null;
}

export interface Settings {
  taxaComissao: number; // 10%
  metaGuardar: number; // 30%
  /** Quem começou depois de 23/12: o dia em que a pessoa respondeu se quer guardar todo mês (sem isto, o app pergunta). */
  guardarEscolha?: string;
  /** O primeiro mês em que a meta de guardar vale (AAAA-MM): quem decide no meio do mês, sem sobra para isso, começa no próximo. */
  guardarDesde?: string;
  mesesReserva: number; // 6 meses de contas
  diaSaldoAnterior: number; // depois do dia 15 o que ficou a receber passa para o mês seguinte
  /** Dia em que o fixo cai na conta (o fixo de um mês cai no mês seguinte). */
  diaFixo?: number;
  /** quanto o app já tinha guardado quando a pessoa contou o que tem ("tenho 800 guardado"): o que vier depois soma */
  guardadoBase?: number;
  /** Dia em que as comissões caem na conta (as vendas de um mês caem no mês seguinte). */
  diaComissao?: number;
  /** Outros cartões além do principal, cada um com a sua fatura. */
  cartoes?: (CartaoConfig & { id: string; nome: string })[];
  /** Cartão de crédito: com isto, as compras no cartão viram a fatura certa sozinhas. */
  cartao?: CartaoConfig | null;
  /** Como a pessoa recebe: só salário (CLT) ou salário e comissões. Vazio: administrador = comissões, outras pessoas = CLT. */
  perfil?: "clt" | "comissao";
  /** O que a pessoa respondeu no começo sobre como recebe (quem não tem valor fixo usa as regras do salário, sem salário cadastrado). */
  recebe?: "fixo" | "comissao" | "variavel";
  /** Dia em que a pessoa começou a usar o app (ou começou do zero), AAAA-MM-DD. */
  comecoEm?: string;
}

/**
 * Quem começa a usar o app depois deste dia já gastou quase todo o mês antes de chegar.
 * Nesse primeiro mês o app conta o que a pessoa guardou de fato, sem descontar dos 30% que já não dava para guardar.
 */
export const DIA_COMECO_TARDE = 15;

export const FORMAS = ["pix", "debito", "credito", "dinheiro", "vr", "boleto"] as const;
export type Forma = (typeof FORMAS)[number];
export const NOME_FORMA: Record<Forma, string> = { pix: "pix", debito: "débito", credito: "crédito", dinheiro: "dinheiro", vr: "VR", boleto: "boleto" };

export interface CartaoConfig {
  /** Como a pessoa chama o cartão ("Nubank", "Itaú"). */
  nome?: string;
  /** Dia em que a fatura fecha (compras a partir dele vão para a próxima). */
  fechamento: number;
  /** Dia em que a fatura vence. */
  vencimento: number;
  limite: number | null;
  /** Só as compras a partir desta data entram na fatura automática (AAAA-MM-DD). */
  desde: string;
  /** De que banco é ("nubank", "itau"…; cartoesVisual.ts): o símbolo e as cores do cartão. */
  banco?: string;
  /** O modelo ("Ultravioleta", "Black"). */
  modelo?: string;
  /** Os 4 últimos números, para a pessoa reconhecer o cartão (nunca o número inteiro). */
  final?: string;
  /** mastercard, visa, elo ou amex */
  bandeira?: string;
}

/**
 * Quem começa deste dia em diante escolhe se quer guardar uma parte do que entra (antes, todos começavam com 30%).
 * Enquanto não responde, nada é separado: tudo que sobra aparece como livre.
 */
export const GUARDAR_DESDE = "2026-12-23";
const META_DE_FABRICA = 0.3;
export const escolheGuardar = (s: Pick<Settings, "comecoEm">) => Boolean(s.comecoEm && s.comecoEm >= GUARDAR_DESDE);
/** Falta perguntar se a pessoa quer guardar todo mês. */
export const faltaEscolherGuardar = (s: Pick<Settings, "comecoEm" | "guardarEscolha" | "metaGuardar">): boolean =>
  escolheGuardar(s) && !s.guardarEscolha && !(s.metaGuardar > 0 && s.metaGuardar !== META_DE_FABRICA);
/** Tudo o que ela guardou no mês: o que conta nos 30% e o que já veio com esse dono ("a comissão é para a reserva"). */
export const guardadoNoMes = (m: Pick<MonthView, "guardado" | "guardouPorFora">): number => r2((m.guardado ?? 0) + (m.guardouPorFora ?? 0));
/** Não separa nada e não guardou nada: o mês não mostra a parte de guardar. */
export const semGuardar = (m: Pick<MonthView, "metaGuardar" | "guardado">): boolean => m.metaGuardar === 0 && !(m.guardado && m.guardado > 0.004);
/** Os 30% de fábrica que a pessoa ainda não escolheu: saem até ela responder. */
export const guardarDeFabrica = (s: Pick<Settings, "comecoEm" | "guardarEscolha" | "metaGuardar">): boolean => faltaEscolherGuardar(s) && s.metaGuardar === META_DE_FABRICA;
/** A meta de guardar que vale num mês (0: nada é separado). */
export const metaDoMes = (s: Pick<Settings, "metaGuardar" | "guardarDesde">, mes: string): number => (s.guardarDesde && mes < s.guardarDesde ? 0 : s.metaGuardar);

export const DEFAULT_SETTINGS: Settings = {
  taxaComissao: 0.1,
  metaGuardar: 0.3,
  mesesReserva: 6,
  diaSaldoAnterior: 15,
  diaFixo: 1,
  diaComissao: 15,
};

export interface Dataset {
  months: MonthRow[];
  incomes: Income[];
  recurring: Recurring[];
  recurringPaid: RecurringPaid[];
  bills: Bill[];
  holidays: { date: string; nome: string }[];
  settings: Settings;
  /** Faturas do cartão já pagas, pelo mês do vencimento. */
  faturasPagas?: Record<string, boolean>;
  /** As que ela só marcou depois que o mês do vencimento acabou, pela mesma chave. */
  faturasDepois?: Record<string, true>;
  /** Parte já paga das faturas que ainda não foram pagas todas. */
  faturasParciais?: Record<string, number>;
  /** a conta de mentira (modoTeste.ts): por ora só nela a fatura que ainda não fechou, já coberta pelo que ela adiantou, não conta como paga */
  teste?: true;
  /** Faturas cujo total a pessoa informou, pela mesma chave. */
  faturasInformadas?: Record<string, FaturaInformada>;
  /** As regras de categoria da pessoa ("padaria" → Mercado). */
  regras?: RegraCat[];
  /** Para onde ela disse que vai cada ganho: o Plano usa nos meses que ainda não chegaram. */
  separa?: Separa;
  /** As contas que ela disse que ainda não pagou, e o dia em que vai pagar (contasAbertas.ts). */
  aindaDevo?: Record<string, string>;
  /** O dia do último saldo que ela mandou (AAAA-MM-DD): a conta que venceu até ele já pode ter saído dele (contasAbertas.ts). */
  saldoEm?: string;
}

export interface IncomeView extends Income {
  ganho: number;
  recebido: number;
  falta: number;
}

export interface RecurringItemView {
  recurring: Recurring;
  parcela: string; // "2/3" ou "—"
  valor: number;
  /** conta de toda semana: quantas vezes cai neste mês (sem as já pagas) */
  vezes?: number;
  /** conta de toda semana paga semana a semana: quanto já saiu, quantas vezes, e o que falta de uma paga em parte (e qual delas) */
  jaSaiu?: { valor: number; vezes: number; falta: number; qual: number };
  /** paga no crédito: quanto foi para a fatura (o `valor` daqui é 0) */
  noCartao?: number;
  /** ela disse que paga em outro mês: o dia (AAAA-MM-DD) */
  vence?: string;
  pago: boolean;
  /** paga, mas ela só marcou depois que o mês acabou */
  pagoDepois?: true;
  status: StatusConta;
  cat: string;
  /** a conta fixa da fatura ("Cartão de crédito"), com cartão cadastrado: é a previsão (este é o valor dela); `valor` é
   *  o que ainda falta dela além da fatura de verdade */
  previsaoFatura?: number;
}

export interface BillView extends Bill {
  status: StatusConta;
  cat: string;
  /** ela disse que paga em outro mês: o dia (AAAA-MM-DD) */
  vence?: string;
  /** Linha criada pelo app (a fatura do cartão), não um lançamento. */
  fatura?: boolean;
  /** Na fatura ainda em aberto: a parte que já foi paga ("paguei 300 da fatura"). Falta valor − pagoParcial. */
  pagoParcial?: number;
  /** A fatura ainda não fechou, e o que ela adiantou já cobre as compras: por ora não falta nada, mas ela não está paga. */
  adiantada?: true;
  /** Na fatura ainda em aberto: a parte do valor que ela ia comprar e não confirmou. Não é do banco, e não entra no que ela paga. */
  porVir?: number;
  /** quanto desta conta (ou das compras desta fatura) sai do dinheiro que ela tinha separado (dinheiroComDono.ts) */
  coberto?: Coberto;
}

export interface FaturaItem {
  conta: string;
  valor: number;
  /** "2/3" quando é parcela de uma compra parcelada. */
  parcela: string | null;
  data: string;
  cat: string;
  billId: number;
  /** ainda vai ser comprado: está na fatura, reservado, mas o banco não sabe dele */
  aindaVem?: true;
  coberto?: Coberto;
}

export interface FaturaView {
  /** Mês em que a fatura vence. */
  month: string;
  valor: number;
  itens: FaturaItem[];
  pago: boolean;
  fecha: string;
  vence: string;
  /** Ainda recebe compras (não fechou). */
  aberta: boolean;
  /** A parte já paga, quando ainda não foi paga toda. */
  pagoParcial?: number;
}

export interface CategoriaMes {
  categoria: string;
  total: number;
  /** fixa: vale o mês inteiro (conta fixa, conta avulsa, gasto previsto, parte da fatura sem as compras);
   *  as outras são do dia a dia (gastos e compras no cartão), do dia `dia`. */
  itens: { nome: string; valor: number; cartao: boolean; fixa?: boolean; dia?: number | null }[];
}

export interface Comparacao {
  antes: number;
  agora: number;
  variacao: number | null;
}

export interface MonthView {
  key: string;
  label: string;
  short: string;
  first: string;
  last: string;
  status: StatusMes;
  diasUteis: number;
  diasUteisRestantes: number;

  incomes: IncomeView[];
  recorrentes: RecurringItemView[];
  avulsas: BillView[]; // contas avulsas e gastos (fora do cartão)
  comprasCartao: BillView[];
  /** "sexta vou gastar 200 no cartão": já está na fatura em que vai cair, e só vira compra quando acontece */
  previstosNoCartao?: BillView[];
  totalCartao: number;

  ganhos: number; // B8
  precisoGanhar: number; // B12 = contas / 0,7
  aPagar: number; // B16
  pago: number; // B20
  contas: number; // D20
  guardado: number | null; // B23
  guardadoPrevisto: number; // D23
  /** a parte do que entra que a pessoa quer guardar neste mês (0: não separa nada, e o "guardar" some das telas) */
  metaGuardar: number;
  /** Primeiro mês, começado depois do dia 15: o livre conta o que foi guardado de fato, e os 30% valem a partir do mês seguinte. */
  comeco: boolean;
  guardadoPct: number | null; // D24
  recebido: number; // B27
  aReceber: number; // D27
  restante: number; // B30
  gasteComoQuiser: number; // D30
  guardadoAcumulado: number; // B33
  restantePrevisto: number; // D33
  /** o dinheiro que ela já disse para onde vai: o que sai do livre deste mês (já fora de `restantePrevisto`) e o que está
   *  na conta com dono, somando os meses. Só existe para quem tem algo separado */
  comDono?: number;
  comDonoNaConta?: number;
  /** dos ganhos deste mês, o que veio com dono: o previsto e o que já caiu (ver `entraSemDono`) */
  donoEntrou?: number;
  donoCaiu?: number;
  /** o que foi neste mês para a reserva e para as metas por fora da meta de guardar, menos o que ela tirou de lá */
  guardouPorFora?: number;
  ganhoPorDiaUtil: number | null; // B36
  metaBatida: boolean;
  precisoPorDiaUtil: number | null; // D36 (null = "Meta batida")
  contratosFechados: number; // B39
  reservaPct: number | null; // D39
  contratos: { descricao: string; valorSistema: number; ganho: number }[];
  comparativo: { ganhos: Comparacao; contas: Comparacao; guardado: Comparacao } | null;
  mesesComGuardado: number; // AE62
  mediaGuardada: number | null; // G63
  projecao6: number | null; // J63
  saldoRepassado: number; // o que veio do mês anterior
  /** Contas, gastos e compras no cartão do mês, por categoria (maior primeiro). */
  porCategoria: CategoriaMes[];
  /** Fatura do cartão que vence neste mês (o primeiro cartão, quando há cartão configurado). */
  fatura: FaturaView | null;
  /** As faturas dos outros cartões que vencem neste mês. */
  faturasExtras: (FaturaView & { cartaoId: string; nome: string })[];
}

export interface Overview {
  /** Cartão: soma das faturas ainda não pagas (para o limite usado). */
  cartaoEmAberto: number;
  totalGuardado: number;
  mediaContas: number;
  metaReserva: number;
  reservaPct: number | null;
  atual: MonthView | null;
}

export interface Computed {
  /** os dados de onde saiu (para montar um mês que ainda não existe, como o mês que vem) */
  ds?: Dataset;
  today: string;
  months: MonthView[];
  overview: Overview;
  holidays: Set<string>;
}

function sum(ns: number[]): number {
  return r2(ns.reduce((a, b) => a + b, 0));
}

function byOrder<T extends { ordem: number; id: number }>(a: T, b: T) {
  return a.ordem - b.ordem || a.id - b.id;
}

export function billStatus(pago: boolean, dia: number | null, key: string, today: string): StatusConta {
  if (pago) return "Paga";
  if (dia == null) return today > monthLast(key) ? "Vencida" : "A vencer";
  const { y, m } = parseISO(key);
  const due = isoDate(y, m, Math.min(Math.max(1, dia), daysInMonth(y, m)));
  return today > due ? "Vencida" : "A vencer";
}

export function monthStatus(key: string, today: string): StatusMes {
  if (today > monthLast(key)) return "finalizado";
  if (today >= monthFirst(key)) return "aberto";
  return "futuro";
}

export function holidaySet(ds: Pick<Dataset, "holidays" | "months">, today: string): Set<string> {
  const years = new Set<number>([parseISO(today).y, parseISO(today).y + 1]);
  for (const m of ds.months) years.add(parseISO(m.key).y);
  const set = new Set<string>();
  for (const y of years) for (const h of nationalHolidays(y)) set.add(h.date);
  for (const h of ds.holidays) set.add(h.date);
  return set;
}

/** Parcelas e contas fixas que aparecem no mês (aba "Contas fixas e parcelas"). */
export const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Quantas vezes o dia da semana cai no mês (contando só a partir do dia de início, se for o mesmo mês). */
export function vezesNoMes(semana: number, key: string, inicio: string): number {
  const { y, m } = parseISO(key);
  const desde = inicio.slice(0, 7) === key ? Number(inicio.slice(8, 10)) || 1 : 1;
  let n = 0;
  for (let d = desde; d <= daysInMonth(y, m); d++) if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === semana) n++;
  return n;
}

/** As datas (AAAA-MM-DD) em que uma conta de toda semana cai no mês. */
export function datasNoMes(semana: number, key: string, inicio: string): string[] {
  const { y, m } = parseISO(key);
  const desde = inicio.slice(0, 7) === key ? Number(inicio.slice(8, 10)) || 1 : 1;
  const out: string[] = [];
  for (let d = desde; d <= daysInMonth(y, m); d++) if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === semana) out.push(isoDate(y, m, d));
  return out;
}

/** Os pagamentos do mês de uma conta de toda semana, uma semana de cada vez. O desmarcado na tela fica a pagar sozinho, e não volta para ela. */
export const pagasNaSemana = (bills: Bill[] | undefined, rec: number, key: string): Bill[] => (bills ?? []).filter((b) => b.daSemana?.rec === rec && b.month === key);

/** Os dias em que a conta de toda semana ainda cai no mês, e quanto sai em cada um. As semanas já pagas saem, da mais antiga para a mais nova. */
export function quedasDaSemana(rv: Pick<RecurringItemView, "recurring" | "valor" | "jaSaiu">, key: string): { data: string; valor: number }[] {
  const datas = datasNoMes(rv.recurring.semana as number, key, rv.recurring.inicio), ja = rv.jaSaiu;
  if (!ja) return datas.map((data) => ({ data, valor: rv.valor / Math.max(1, datas.length) }));
  const abertas = datas.slice(ja.vezes), dela = datas[Math.min(ja.qual, datas.length) - 1] ?? datas[0], cada = abertas.length ? (rv.valor - ja.falta) / abertas.length : 0;
  return [...(Math.abs(ja.falta) > 0.004 && dela ? [{ data: dela, valor: abertas.length ? ja.falta : rv.valor }] : []), ...abertas.map((data) => ({ data, valor: cada }))];
}

/** "Cartão de crédito", "Cartão", "Fatura", "Fatura do cartão": o nome não diz de qual cartão é. */
const PREVISAO_SEM_NOME = /^(?:fatura(?: (?:do|de|da))?(?: cartao(?: de credito)?)?|cartao(?: de credito)?)$/;
const limpaNome = (s: string) => fold(s).trim().replace(/\s+/g, " ");
const semNomeProprio = (c: CartaoCfg) => limpaNome(c.nome) === "cartao";

/**
 * De qual cartão é a conta fixa que prevê a fatura: "*" quando o nome não diz ("Cartão de crédito 650"), o id do cartão
 * quando o nome traz o nome dele ("Fatura Nubank" com o cartão Nubank cadastrado), ou null quando não é previsão de
 * fatura ("Fatura da Claro" é o celular; "Cartão Riachuelo" sem esse cartão cadastrado é outro cartão).
 */
export function cartaoDaPrevisao(nome: string, cartoes: CartaoCfg[]): string | null {
  const n = limpaNome(nome);
  if (!n || !cartoes.length) return null;
  if (PREVISAO_SEM_NOME.test(n)) return "*";
  const falaDeFatura = /\b(fatura|cartao)\b/.test(n);
  for (const c of cartoes) {
    if (semNomeProprio(c)) continue;
    const cn = limpaNome(c.nome);
    if (!cn) continue;
    const temNome = new RegExp(`(^|[^a-z0-9])${cn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(n);
    if (n === cn || (temNome && falaDeFatura)) return c.id;
  }
  // um cartão sem nome: "Fatura Nubank" ou "Cartão Itaú" (o nome de um banco) é a fatura dele
  const semNome = cartoes.filter(semNomeProprio);
  const banco = n.match(/^(?:fatura|cartao)(?: de credito)?(?: (?:do|da|de))? (.+)$/);
  if (semNome.length === 1 && banco && bancoConhecido(banco[1])) return semNome[0].id;
  return null;
}

/** Sem cartão cadastrado: o nome é de uma conta de fatura de cartão ("Cartão de crédito", "Fatura", "Fatura Nubank"; "Fatura da Claro" não). */
export function ehNomeDeFatura(nome: string): boolean {
  const n = limpaNome(nome);
  if (!n) return false;
  if (PREVISAO_SEM_NOME.test(n)) return true;
  const banco = n.match(/^(?:fatura|cartao)(?: de credito)?(?: (?:do|da|de))?(?: cartao(?: de credito)?)?(?: (?:do|da|de))? (.+)$/);
  return Boolean(banco && bancoConhecido(banco[1]));
}

/** A conta fixa que é a fatura do cartão ("Cartão de crédito", "Fatura do cartão", "Fatura Nubank"), com os cartões de agora. */
export const ehContaDaFatura = (nome: string, cartoes: CartaoCfg[]) => cartaoDaPrevisao(nome, cartoes) != null;

/**
 * Os cartões que cada previsão cobre (null quando não é previsão): a que diz o cartão cobre só ele; a sem nome cobre os
 * cartões que não têm previsão própria (ou todos, se cada um já tem a sua).
 */
function cartoesDasPrevisoes(nomes: (string | null)[], cartoes: CartaoCfg[]): (string[] | null)[] {
  const alvo = nomes.map((nome) => (nome == null ? null : cartaoDaPrevisao(nome, cartoes)));
  const comPropria = new Set(alvo.filter((a): a is string => a != null && a !== "*"));
  const resto = cartoes.filter((c) => !comPropria.has(c.id)).map((c) => c.id);
  return alvo.map((a) => (a == null ? null : a === "*" ? (resto.length ? resto : cartoes.map((c) => c.id)) : [a]));
}

type DsContas = Pick<Dataset, "recurring" | "recurringPaid" | "regras"> & Partial<Pick<Dataset, "settings" | "bills" | "faturasPagas" | "faturasParciais" | "teste">>;

/** A fatura do cartão no mês está paga: marcada como paga, ou paga em partes até cobrir tudo. */
function faturaPaga(ds: Pick<DsContas, "faturasPagas" | "faturasParciais">, key: string, cartaoId: string, valor: number): boolean {
  const chave = chaveFaturaPaga(key, cartaoId);
  return (ds.faturasPagas?.[chave] ?? false) || cobreAFatura(ds.faturasParciais?.[chave], valor);
}
/** O que ela já pagou cobre todas as compras da fatura. Antes de fechar, isso é adiantamento: ela ainda não está paga. */
const cobreAFatura = (parcial: number | undefined, valor: number) => valor > 0.004 && (parcial ?? 0) >= valor - 0.005;

/**
 * Com cartão cadastrado, a conta fixa da fatura ("Cartão de crédito 650") é só a previsão: a fatura de verdade (as compras
 * anotadas no cartão) toma o lugar dela, senão o mês contaria as duas. Enquanto a fatura está aberta, a previsão conta só
 * o que falta para chegar nela (o mês fica com o maior dos dois); paga, ou fechada com compras, a fatura já é o valor
 * certo e a previsão sai. No primeiro mês de fatura que o app conhece, a fatura pode ter só parte das compras (as de antes de o
 * cartão ser cadastrado não estão nela): ali a previsão continua valendo até a fatura ser paga.
 * Com mais de um cartão, a previsão que diz o cartão ("Fatura Inter") é comparada só com a fatura dele.
 */
function semFaturaDupla(ds: DsContas, key: string, today: string, itens: RecurringItemView[]): RecurringItemView[] {
  if (!ds.settings || !ds.bills) return itens;
  const cartoes = listaCartoes(ds.settings);
  if (!cartoes.length) return itens;
  const cobre = cartoesDasPrevisoes(itens.map((r) => (r.recurring.parcelas == null ? r.recurring.conta : null)), cartoes);
  if (!cobre.some(Boolean)) return itens;
  const valorDe = faturaDoMesPorCartao({ bills: ds.bills, settings: ds.settings, regras: ds.regras }, key);
  const paga = (c: CartaoCfg) => faturaPaga(ds, key, c.id, valorDe.get(c.id) ?? 0) && (!ds.teste || fechada(c) || Boolean(ds.faturasPagas?.[chaveFaturaPaga(key, c.id)]));
  // o arquivo da fatura do banco chegou (as compras dele estão no app): a fatura de verdade é conhecida e a previsão sai.
  // Antes a previsão ficava com o total do dia do arquivo e, quando uma compra anotada em dobro era apagada depois, ela
  // cobria a diferença: a fatura diminuía e o mês continuava contando o total velho.
  const doBanco = new Set(ds.bills.filter((b) => b.noCartao && b.faturaDoBanco === key).map((b) => cartaoDaCompra(b, cartoes)));
  const conhecida = (c: CartaoCfg) => paga(c) || doBanco.has(c.id);
  const fechada = (c: CartaoCfg) => {
    const pf = parseISO(c.vencimento > c.fechamento ? key : addMonths(key, -1));
    return today >= isoDate(pf.y, pf.m, Math.min(c.fechamento, daysInMonth(pf.y, pf.m)));
  };
  // o que ainda sobra da fatura de cada grupo de cartões para abater das previsões dele
  const restos = new Map<string, number>();
  const out: RecurringItemView[] = [];
  itens.forEach((r, i) => {
    const ids = cobre[i];
    // a que já foi marcada como paga fica como está (foi um pagamento de verdade)
    if (!ids || r.pago) {
      out.push(r);
      return;
    }
    const grupo = cartoes.filter((c) => ids.includes(c.id));
    const primeiro = grupo.map((c) => mesDaFatura(c.desde, c)).sort()[0];
    // antes de o cartão valer, é conta fixa comum
    if (key < primeiro) {
      out.push(r);
      return;
    }
    // (o que ela adiantou antes de fechar abate da previsão, mesmo passando do que já comprou)
    const total = r2(grupo.reduce((s, c) => { const v = valorDe.get(c.id) ?? 0; return s + (paga(c) || fechada(c) ? v : Math.max(v, v > 0.004 ? ds.faturasParciais?.[chaveFaturaPaga(key, c.id)] ?? 0 : 0)); }, 0));
    const g = ids.join(",");
    const resto = restos.get(g) ?? total;
    // fechada sem nenhuma compra anotada nela, o app não sabe se ela veio vazia ou se as compras não foram anotadas: a
    // previsão fica (melhor sobrar do que faltar)
    const final = grupo.every(conhecida) || (key > primeiro && total > 0.004 && grupo.every((c) => conhecida(c) || fechada(c)));
    const valor = final ? 0 : r2(Math.max(0, r.valor - resto));
    restos.set(g, Math.max(0, resto - r.valor));
    if (valor > 0.004) out.push({ ...r, valor, previsaoFatura: r.valor });
  });
  return out;
}

/**
 * As faturas (as chaves de faturasPagas) que uma previsão representa no mês: as dos cartões dela com compras e ainda não
 * pagas. Marcar a previsão como paga é pagar essas faturas (vazio: não há fatura de verdade, marca a previsão mesmo).
 */
export function faturasDaPrevisao(ds: DsContas, recurringId: number, key: string): string[] {
  if (!ds.settings || !ds.bills) return [];
  const r = ds.recurring.find((x) => x.id === recurringId);
  if (!r || r.parcelas != null) return [];
  const cartoes = listaCartoes(ds.settings);
  const ativas = ds.recurring.filter((x) => x.parcelas == null && !(x.fim && key > x.fim) && x.inicio && x.inicio.slice(0, 7) <= key);
  const cobre = cartoesDasPrevisoes(ativas.map((x) => x.conta), cartoes)[ativas.indexOf(r)];
  if (!cobre) return [];
  const valorDe = faturaDoMesPorCartao({ bills: ds.bills, settings: ds.settings, regras: ds.regras }, key);
  return cobre.filter((id) => (valorDe.get(id) ?? 0) > 0.004 && !(ds.teste ? ds.faturasPagas?.[chaveFaturaPaga(key, id)] : faturaPaga(ds, key, id, valorDe.get(id) ?? 0))).map((id) => chaveFaturaPaga(key, id));
}

export function recurringForMonth(ds: DsContas, key: string, today: string): RecurringItemView[] {
  const regras = ds.regras;
  const paid = new Map(ds.recurringPaid.map((p) => [`${p.recurringId}:${p.month}`, p.pago]));
  const depois = new Set(ds.recurringPaid.filter((p) => p.pago && p.depois).map((p) => `${p.recurringId}:${p.month}`)), fechou = new Map(ds.recurringPaid.filter((p) => p.pago && p.valor != null).map((p) => [`${p.recurringId}:${p.month}`, p.valor!]));
  const noCredito = new Map(ds.recurringPaid.flatMap((p) => { const b = p.pago && p.noCartao != null ? ds.bills?.find((x) => x.id === p.noCartao) : undefined; return b ? [[`${p.recurringId}:${p.month}`, b.valor] as const] : []; }));
  const semanas = (ds.bills ?? []).filter((b) => b.daSemana && b.month === key), out: RecurringItemView[] = [];
  for (const agora of [...ds.recurring].sort(byOrder)) {
    const r = comoEra(agora, key);
    if (!r.conta || !r.inicio) continue;
    const k = monthDiff(r.inicio.slice(0, 7), key) + 1;
    if (k < 1) continue;
    if (r.parcelas != null && k > r.parcelas) continue;
    if ((r.fim && key > r.fim) || r.pula?.includes(key)) continue;
    if (r.anual && (k - 1) % 12 !== 0) continue;
    const pago = paid.get(`${r.id}:${key}`) ?? false;
    // toda semana: o valor de cada vez vezes quantas vezes o dia cai no mês (a partir do começo)
    const vezes = r.semana != null ? vezesNoMes(r.semana, key, r.inicio) : undefined;
    if (vezes === 0) continue;
    // menos o que ela já pagou, semana a semana: cada pagamento é um lançamento, e aqui fica só o que falta (também se, no meio do mês, ela
    // passou a cair uma vez por mês)
    const pagas = pagasNaSemana(semanas, r.id, key), jaSaiu = pagas.length ? { valor: 0, vezes: 0, falta: 0, qual: 0 } : undefined;
    for (const b of jaSaiu ? pagas : []) {
      const { vezes: n, falta = 0 } = b.daSemana!;
      Object.assign(jaSaiu!, { valor: r2(jaSaiu!.valor + (b.pago ? b.valor : 0)), vezes: jaSaiu!.vezes + n, falta: r2(jaSaiu!.falta + falta), ...(falta > 0 ? { qual: jaSaiu!.vezes + n } : {}) });
    }
    const valor = valorNoMes(r, key), abertas = vezes != null ? Math.max(0, vezes - (jaSaiu?.vezes ?? 0)) : undefined;
    const noMes = fechou.get(`${r.id}:${key}`) ?? (abertas != null ? Math.max(0, r2(valor * abertas + (jaSaiu?.falta ?? 0))) : jaSaiu ? Math.max(0, r2(valor - pagas.reduce((s, b) => s + b.valor, 0))) : valor);
    if (jaSaiu && noMes < 0.005) continue;
    out.push({
      recurring: r,
      parcela: r.parcelas == null ? "—" : `${k}/${r.parcelas}`,
      valor: noMes,
      ...(abertas != null ? { vezes: abertas } : {}),
      ...(jaSaiu && abertas != null ? { jaSaiu } : {}),
      pago,
      ...(noCredito.has(`${r.id}:${key}`) ? { noCartao: noCredito.get(`${r.id}:${key}`)! } : {}),
      ...(depois.has(`${r.id}:${key}`) ? { pagoDepois: true as const } : {}),
      status: billStatus(pago, r.dia, key, today),
      cat: categoriaDe(r, regras),
    });
  }
  return semFaturaDupla(ds, key, today, out);
}

function comparar(antes: number, agora: number): Comparacao {
  return { antes, agora, variacao: antes === 0 || agora === 0 ? null : agora / antes - 1 };
}

/** Conta que vale o mês inteiro (não é um gasto de um dia): conta avulsa, gasto previsto, a parte da fatura sem as compras. */
const valeOMes = (b: Bill) => b.tipo === "Fixa" || Boolean(b.previsto) || Boolean(b.ajusteFatura);

/**
 * Contas do mês anotadas como gasto pago ("paguei o aluguel 1500", "paguei a fatura 900"), sem estarem nas contas
 * fixas: valem o mês inteiro na média do "Para onde vai" (senão o aluguel do dia 5 pesa como se fosse de 5 dias).
 * É a fatura paga fora do cartão cadastrado, ou o mesmo nome uma vez só neste mês e uma só no anterior (ou no seguinte),
 * com valor parecido (até 25% de diferença). O mercado de toda semana aparece várias vezes e continua sendo do dia a dia.
 */
function contasAnotadasComoGasto(bills: Bill[], key: string, regras?: RegraCat[]): Set<number> {
  const anterior = addMonths(key, -1);
  const porNome = (k: string) => {
    const m = new Map<string, Bill[]>();
    for (const b of bills) {
      if (b.month !== k || b.noCartao || !b.pago || b.tipo === "Fixa" || b.previsto || b.ajusteFatura) continue;
      const n = fold(b.conta).trim();
      if (n) m.set(n, [...(m.get(n) ?? []), b]);
    }
    return m;
  };
  const agora = porNome(key);
  const vizinhos = [porNome(anterior), porNome(addMonths(key, 1))];
  const parecido = (a: number, z: number) => a > 0 && z > 0 && Math.abs(a - z) <= 0.25 * Math.max(a, z);
  const out = new Set<number>();
  for (const [n, xs] of agora) {
    for (const b of xs) if (categoriaDe(b, regras) === "Fatura do cartão") out.add(b.id);
    if (xs.length !== 1) continue;
    // o primeiro mês não tem o anterior: vale o seguinte
    if (vizinhos.some((v) => v.get(n)?.length === 1 && parecido(xs[0].valor, v.get(n)![0].valor))) out.add(xs[0].id);
  }
  return out;
}

function agruparCategorias(xs: { cat: string; nome: string; valor: number; cartao: boolean; fixa: boolean; dia?: number | null }[]): CategoriaMes[] {
  const map = new Map<string, CategoriaMes>();
  for (const x of xs) {
    const g = map.get(x.cat) ?? { categoria: x.cat, total: 0, itens: [] };
    g.total = r2(g.total + x.valor);
    g.itens.push({ nome: x.nome, valor: x.valor, cartao: x.cartao, fixa: x.fixa, dia: x.dia ?? null });
    map.set(x.cat, g);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/** Data da compra no cartão (o dia do lançamento, ou o dia 1 do mês). */
export function dataDaCompra(b: Pick<Bill, "month" | "dia">): string {
  const { y, m } = parseISO(b.month);
  return isoDate(y, m, Math.min(Math.max(1, b.dia ?? 1), daysInMonth(y, m)));
}

export interface CartaoCfg extends CartaoConfig {
  id: string;
  nome: string;
}

/** Os cartões configurados: o principal (id "principal") e os outros. */
export function listaCartoes(s: Pick<Settings, "cartao" | "cartoes">): CartaoCfg[] {
  const ok = (c: CartaoConfig | null | undefined) => Boolean(c && c.fechamento && c.vencimento);
  const out: CartaoCfg[] = [];
  if (ok(s.cartao)) out.push({ ...s.cartao!, id: "principal", nome: s.cartao!.nome?.trim() || "Cartão" });
  for (const c of s.cartoes ?? []) if (ok(c)) out.push(c);
  return out;
}

/** De qual cartão é uma compra: o que ela diz, se existe; senão o primeiro. */
export function cartaoDaCompra(b: Pick<Bill, "cartaoId">, cartoes: CartaoCfg[]): string | null {
  if (b.cartaoId && cartoes.some((c) => c.id === b.cartaoId)) return b.cartaoId;
  return cartoes[0]?.id ?? null;
}

/** Quanto vence de fatura num mês em cada cartão (id do cartão → valor; também num mês que ainda não foi montado). */
export function faturaDoMesPorCartao(ds: Pick<Dataset, "bills" | "settings" | "regras">, key: string): Map<string, number> {
  const cartoes = listaCartoes(ds.settings);
  const out = new Map<string, number>();
  for (const cart of cartoes) {
    const mapa = faturasDoCartao(ds.bills.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === cart.id), cart, ds.regras);
    out.set(cart.id, r2((mapa.get(key) ?? []).reduce((s, i) => s + i.valor, 0)));
  }
  return out;
}

/** Quanto vence de fatura num mês, somando todos os cartões (também num mês que ainda não foi montado). */
export function faturasDoMes(ds: Pick<Dataset, "bills" | "settings" | "regras">, key: string): number {
  return r2([...faturaDoMesPorCartao(ds, key).values()].reduce((s, v) => s + v, 0));
}

/** A marca de fatura paga: o principal usa só o mês (como sempre foi); os outros, mês e cartão. */
export const chaveFaturaPaga = (mes: string, cartaoId: string) => (cartaoId === "principal" ? mes : `${mes}:${cartaoId}`);

/** Quantos dias depois de fechar a fatura vence (fecha 26 e vence 2: uns 7; fecha 3 e vence 2: uns 29). */
export function diasFechaVence(c: Pick<CartaoConfig, "fechamento" | "vencimento">): number {
  return c.vencimento > c.fechamento ? c.vencimento - c.fechamento : c.vencimento + 30 - c.fechamento;
}

/** Fecha e vence com mais de 20 dias entre um e outro: quase sempre uma das datas está errada (os bancos dão 7 a 10). */
export const datasDoCartaoEstranhas = (c: Pick<CartaoConfig, "fechamento" | "vencimento">) => diasFechaVence(c) > 20;

/** Mês em que vence a fatura de uma compra feita em `data`. */
export function mesDaFatura(data: string, cfg: Pick<CartaoConfig, "fechamento" | "vencimento">): string {
  const { y, m, d } = parseISO(data);
  // fecha dia 30 em fevereiro fecha no dia 28: a compra do dia em que fecha já vai para a próxima (como nos outros meses)
  const fechaNoMes = Math.min(cfg.fechamento, daysInMonth(y, m));
  const fecha = d < fechaNoMes ? monthKeyOf(data) : addMonths(monthKeyOf(data), 1);
  return cfg.vencimento > cfg.fechamento ? fecha : addMonths(fecha, 1);
}

/**
 * Em qual fatura (ou faturas, se parcelada) uma compra no cartão é paga: o mês em que vence a primeira
 * parcela e o da última. Nulo quando não é do cartão ou fica fora da fatura automática (antes de `desde`).
 * Compra feita depois de a fatura fechar é paga no mês seguinte: apagar ou mudar uma compra de novembro
 * pode mexer na fatura (e no livre) de dezembro.
 */
export function faturaDaCompra(
  b: Pick<Bill, "noCartao" | "month" | "dia" | "parcelas" | "cartaoId" | "faturaDoBanco">,
  cartoes: CartaoCfg[],
): { primeira: string; ultima: string } | null {
  if (!b.noCartao) return null;
  const id = cartaoDaCompra(b, cartoes);
  const cart = cartoes.find((c) => c.id === id);
  if (!cart) return null;
  const data = dataDaCompra(b);
  if (!b.faturaDoBanco && data < cart.desde) return null;
  const n = Math.max(1, Math.min(48, Math.round(b.parcelas ?? 1)));
  const primeira = b.faturaDoBanco ?? mesDaFatura(data, cart);
  return { primeira, ultima: addMonths(primeira, n - 1) };
}

/** Fatura cujo total a pessoa informou ("fatura de dezembro 1500"): o valor dito e quando (ISO). Pela chave de chaveFaturaPaga. */
export type FaturaInformada = { valor: number; em: string; /** o dia em que ela disse (AAAA-MM-DD) */ dia?: string };

/** As compras de uma fatura. A que ela já pagou não leva o que ia comprar e não confirmou: o banco cobrou sem ele. */
export const itensDaFatura = (itens: FaturaItem[] | undefined, paga: boolean): FaturaItem[] => (paga ? (itens ?? []).filter((i) => !i.aindaVem) : itens ?? []);

/** Vai ser no cartão, e ainda não aconteceu: está na fatura em que vai cair, mas não é compra, e o banco ainda não sabe dela. */
export const aindaVem = (b: Pick<Bill, "noCartao" | "previsto" | "pago" | "vaiNoCartao">): boolean => Boolean(b.vaiNoCartao && b.noCartao && b.previsto && !b.pago);

/**
 * As faturas desta compra cujo total a pessoa informou depois de anotá-la ("fatura de dezembro 1500"): o total é o
 * do banco, e a parte que não foi anotada compra a compra está em "Outras compras no cartão". Nelas, apagar ou mudar
 * a compra não muda a fatura nem o livre: a diferença passa para "Outras compras no cartão" (compraNaFatura).
 * Compra anotada depois de a fatura ser informada fica fora: ela entrou somando, e apagar só desfaz a soma.
 * A marca fica em `marcas` (desde 20/12); as de antes só tinham a linha "Outras compras", que some quando o valor
 * informado bate com as compras, e por isso valem só enquanto ela existe.
 */
export function faturasInformadas(
  b: Pick<Bill, "id" | "noCartao" | "month" | "dia" | "parcelas" | "cartaoId" | "createdAt" | "ajusteFatura" | "faturaDoBanco" | "previsto" | "pago" | "vaiNoCartao">,
  bills: Bill[],
  cartoes: CartaoCfg[],
  marcas?: Record<string, FaturaInformada>,
): { mes: string; chave: string; em: string; outras: Bill | null }[] {
  if (b.ajusteFatura || aindaVem(b)) return [];
  const f = faturaDaCompra(b, cartoes);
  const cart = cartaoDaCompra(b, cartoes);
  if (!f || !cart) return [];
  const out: { mes: string; chave: string; em: string; outras: Bill | null }[] = [];
  for (let k = f.primeira; k <= f.ultima; k = addMonths(k, 1)) {
    const chave = chaveFaturaPaga(k, cart);
    const outras = bills.find((x) => x.id !== b.id && x.noCartao && x.ajusteFatura === k && cartaoDaCompra(x, cartoes) === cart) ?? null;
    const em = marcas?.[chave]?.em ?? outras?.createdAt;
    if (em != null && em >= (b.createdAt ?? "")) out.push({ mes: k, chave, em, outras });
  }
  return out;
}

/** "fatura de dezembro" ou, parcelada, "faturas de dezembro a março". */
export function textoDaFatura(f: { primeira: string; ultima: string }): string {
  const nome = (k: string) => monthName(k).toLowerCase();
  return f.primeira === f.ultima ? `fatura de ${nome(f.primeira)}` : `faturas de ${nome(f.primeira)} a ${nome(f.ultima)}`;
}

/** Distribui as compras no cartão (a partir de `desde`) pelas faturas, já com as parcelas. */
export function faturasDoCartao(bills: Bill[], cfg: CartaoConfig, regras?: RegraCat[]): Map<string, FaturaItem[]> {
  const out = new Map<string, FaturaItem[]>();
  for (const b of bills) {
    if (!b.noCartao) continue;
    const data = dataDaCompra(b);
    if (!b.faturaDoBanco && data < cfg.desde) continue;
    const n = Math.max(1, Math.min(48, Math.round(b.parcelas ?? 1)));
    const base = Math.floor((b.valor / n) * 100) / 100;
    const primeira = b.faturaDoBanco ?? mesDaFatura(data, cfg);
    const p1 = b.parcelaDe ?? 1;
    for (let i = 0; i < n; i++) {
      const valor = i === n - 1 ? r2(b.valor - base * (n - 1)) : base;
      const k = addMonths(primeira, i);
      const xs = out.get(k) ?? [];
      xs.push({ conta: b.conta, valor, parcela: n > 1 || p1 > 1 ? `${i + p1}/${n + p1 - 1}` : null, data, cat: categoriaDe(b, regras), billId: b.id, ...(aindaVem(b) ? { aindaVem: true as const } : {}) });
      out.set(k, xs);
    }
  }
  return out;
}

/** Os meses com os pedidos que ainda não existem, calculados como vão ficar (contas fixas, parcelas e faturas). */
export function comOsMeses(ds: Dataset, c: Computed, keys: string[]): Computed {
  const faltam = keys.filter((k) => !c.months.some((m) => m.key === k));
  return faltam.length ? computeAll({ ...ds, months: [...ds.months, ...faltam.map((key) => ({ key, guardado: null }))] }, c.today) : c;
}

/** "Vou pagar só dia 10": o dia da conta em aberto é o que ela disse. No mesmo mês, é o dia dela; em outro (`vence`), ela continua nas contas do mês de onde é. */
function comODiaDela(m: MonthView, disse: Dataset["aindaDevo"], today: string): void {
  if (!disse) return;
  const novo = (ref: string): { data: string; dia: number | null } | null => { const data = disse[ref]; return data ? { data, dia: monthKeyOf(data) === m.key ? parseISO(data).d : null } : null; };
  const status = (data: string): StatusConta => (today > data ? "Vencida" : "A vencer");
  for (const r of m.recorrentes) {
    const n = r.pago ? null : novo(`rec:${r.recurring.id}:${m.key}`);
    if (n) { r.status = status(n.data); if (n.dia) r.recurring = { ...r.recurring, dia: n.dia }; else r.vence = n.data; }
  }
  for (const b of m.avulsas) {
    const n = b.pago ? null : novo(b.fatura ? `fatura:${chaveFaturaPaga(m.key, b.cartaoId ?? "principal")}` : `bill:${b.id}`);
    if (n) { b.status = status(n.data); if (n.dia) b.dia = n.dia; else b.vence = n.data; }
  }
}

/**
 * O primeiro mês cujo pendente (conta sem pagar, recebimento sem cair) passa para os meses seguintes até ela responder (30/12/2026). O dos
 * meses de antes já tinha saído da frente dela pela regra antiga, e não volta em lugar nenhum. Também por isso, depois dele o que ficou a
 * receber não vira mais ganho do mês seguinte sozinho ("Saldo do mês anterior"): contava nos dois, e como dinheiro que ela já tem.
 */
const PRIMEIRO_MES_QUE_PASSA = "2026-12";
/** O pendente deste mês passou para o de hoje? */
export const passaAdiante = (mes: string, hoje: string): boolean => mes >= PRIMEIRO_MES_QUE_PASSA && mes < monthKeyOf(hoje);

export function computeAll(ds: Dataset, today: string): Computed {
  const s = ds.settings;
  const holidays = holidaySet(ds, today);
  const months = [...ds.months].sort((a, b) => a.key.localeCompare(b.key));
  const views: MonthView[] = [];
  const byKey = new Map<string, MonthView>();
  const cartoes = listaCartoes(s);
  // sem escolha feita: quem tem "dia em que começou" é uma pessoa convidada, que por padrão vive de salário fixo
  const salarioFixo = viveDeSalario(s);
  // as compras de cada cartão viram as faturas daquele cartão
  const porCartao = cartoes.map((cart) => ({ cart, mapa: faturasDoCartao(ds.bills.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === cart.id), cart, ds.regras) }));

  const porDono = comDonoPorMes(ds);

  for (const m of months) {
    const key = m.key;
    const first = monthFirst(key);
    const last = monthLast(key);
    const { y, m: mo } = parseISO(key);
    const status = monthStatus(key, today);
    const diasUteis = networkDays(first, last, holidays);
    const diasUteisRestantes = today > last ? 0 : networkDays(today > first ? today : first, last, holidays);
    const prevCal = byKey.get(addMonths(key, -1)) ?? null;
    const prevSeq = views.length ? views[views.length - 1] : null;

    // Ganhos
    const saldoAtivo = today > isoDate(y, mo, Math.min(s.diaSaldoAnterior, daysInMonth(y, mo)));
    const incomes: IncomeView[] = ds.incomes
      .filter((i) => i.month === key)
      .sort(byOrder)
      .map((i) => {
        let ganho: number;
        // quem vive de salário fixo: o salário não marcado como recebido não entra de novo no mês seguinte (só o que não é fixo passa)
        // de janeiro de 2027 em diante nada passa sozinho: o que não caiu continua no mês dele até ela dizer (ganhosDeAntes.ts)
        if (i.auto && i.status === "Pendente" && key > PRIMEIRO_MES_QUE_PASSA) ganho = 0;
        else if (i.auto) ganho = !saldoAtivo || !prevCal ? 0 : salarioFixo ? r2(prevCal.incomes.filter((p) => p.auto || p.tipo !== "Fixo").reduce((t, p) => t + p.falta - faltaComDono(p), 0)) : r2(prevCal.aReceber - prevCal.incomes.reduce((t, p) => t + faltaComDono(p), 0));
        else if (i.ganhoManual != null) ganho = i.ganhoManual;
        else if (i.tipo === "Comissão" && i.valorSistema != null) ganho = r2(i.valorSistema * s.taxaComissao);
        else ganho = 0;
        const recebido = i.status === "Recebido" ? ganho : i.status === "Parcial" ? i.valorRecebido ?? 0 : 0;
        return { ...i, ganho, recebido, falta: r2(Math.max(0, ganho - recebido)) };
      });

    // Contas
    const recorrentes = recurringForMonth(ds, key, today);
    // gasto pago com o VR, quando o VR não entra como dinheiro do mês (VR separado): não sai do dinheiro do mês
    const vrNoMes = incomes.some((i) => !i.auto && nomeBeneficio(i.descricao) != null);
    const billsMonth = ds.bills
      .filter((b) => b.month === key && (b.forma !== "vr" || vrNoMes))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)
      .map((b) => ({ ...b, status: billStatus(b.pago, b.dia, key, today), cat: categoriaDe(b, ds.regras) }));
    // sem cartão cadastrado (o jeito da planilha), a compra no cartão conta quando a fatura é paga ("paguei 650 da fatura")
    const avulsas: BillView[] = billsMonth.filter((b) => !b.noCartao);
    const contasDoMes = contasAnotadasComoGasto(ds.bills, key, ds.regras);
    const comprasCartao = billsMonth.filter((b) => b.noCartao && !aindaVem(b)), previstosNoCartao = billsMonth.filter(aindaVem);

    // Fatura de cada cartão que vence neste mês: entra como uma conta a pagar
    let fatura: FaturaView | null = null;
    const faturasExtras: MonthView["faturasExtras"] = [];
    porCartao.forEach(({ cart, mapa }, idx) => {
      const itens = itensDaFatura(mapa.get(key), Boolean(ds.faturasPagas?.[chaveFaturaPaga(key, cart.id)]));
      const vence = isoDate(y, mo, Math.min(cart.vencimento, daysInMonth(y, mo)));
      const mesFecha = cart.vencimento > cart.fechamento ? key : addMonths(key, -1);
      const pf = parseISO(mesFecha);
      const fecha = isoDate(pf.y, pf.m, Math.min(cart.fechamento, daysInMonth(pf.y, pf.m)));
      const chaveF = chaveFaturaPaga(key, cart.id);
      const compradoF = sum(itens.map((i) => i.valor));
      // pagou uma parte ("paguei 300 da fatura"): o resto continua a pagar; se a parte já cobre tudo, não falta nada
      const parcialF = ds.faturasParciais?.[chaveF] ?? 0;
      const pagoF = (ds.faturasPagas?.[chaveF] ?? false) || cobreAFatura(parcialF, compradoF);
      // antes de fechar, é adiantamento: conta o que saiu, mesmo passando do que já foi comprado, e a compra nova volta a ficar a pagar
      const adiantou = Boolean(ds.teste) && pagoF && !ds.faturasPagas?.[chaveF] && today < fecha, valorF = adiantou ? r2(Math.max(compradoF, parcialF)) : compradoF;
      const parcial = pagoF ? 0 : r2(Math.min(parcialF, valorF));
      const fv: FaturaView = { month: key, valor: valorF, itens, pago: pagoF, fecha, vence, aberta: today < fecha, ...(parcial > 0.004 ? { pagoParcial: parcial } : {}) };
      if (idx === 0) fatura = fv;
      else faturasExtras.push({ ...fv, cartaoId: cart.id, nome: cart.nome });
      if (fv.valor > 0) {
        const { y: fy, m: fm } = parseISO(vence);
        avulsas.push({
          id: idx === 0 ? -(fy * 100 + fm) : -((fy * 100 + fm) * 100 + idx), month: key,
          conta: cartoes.length > 1 || cart.nome !== "Cartão" ? `Fatura ${cart.nome}` : "Fatura do cartão", tipo: "Fixa", dia: cart.vencimento, valor: fv.valor,
          pago: pagoF, noCartao: false, origem: "cartao", createdAt: "", categoria: "Fatura do cartão", cartaoId: cart.id,
          status: billStatus(pagoF, cart.vencimento, key, today), cat: "Fatura do cartão", fatura: true,
          ...(!pagoF && itens.some((i) => i.aindaVem) ? { porVir: sum(itens.filter((i) => i.aindaVem).map((i) => i.valor)) } : {}),
          ...(parcial > 0.004 ? { pagoParcial: parcial } : {}), ...(ds.faturasDepois?.[chaveF] ? { pagoDepois: true as const } : {}), ...(adiantou ? { adiantada: true as const } : {}),
        });
      }
    });

    const ganhos = sum(incomes.map((i) => i.ganho));
    const contas = sum([...recorrentes.map((r) => r.valor), ...avulsas.map((b) => b.valor)]);
    const pago = sum([...recorrentes.filter((r) => r.pago).map((r) => r.valor), ...avulsas.map((b) => (b.pago ? b.valor : b.pagoParcial ?? 0))]);
    const guardado = m.guardado;
    const guardadoN = guardado ?? 0;
    // estorno, reembolso e cashback é dinheiro de gasto que voltou, não ganho: não entra na meta de guardar
    // (senão 30% dele iria para a meta e o livre não voltaria inteiro)
    // o ajuste do livre também não: ele tem que mudar o livre exatamente no valor do ajuste
    const devolvido = sum(incomes.filter((i) => !i.auto && (DEVOLVIDO.test(i.descricao) || AJUSTE_LIVRE.test(i.descricao))).map((i) => i.ganho));
    const meta = metaDoMes(s, key);
    // o dinheiro com dono sai do livre inteiro: também não paga os 30% (senão sairiam 500 da viagem e mais 150 de guardar)
    const noCartao = porDono ? porCartao.flatMap(({ cart, mapa }) => (mapa.get(key) ?? []).map((i) => ({ ...i, cartao: cart.id }))) : [];
    const comDono = porDono?.(key, incomes, avulsas, noCartao);
    if (comDono) for (const b of avulsas) if (b.fatura) {
      const coberto = somaCoberto(noCartao.filter((i) => i.cartao === b.cartaoId).map((i) => i.coberto));
      if (coberto.total > 0.004) b.coberto = coberto;
    }
    const guardadoPrevisto = r2(Math.max(0, ganhos - devolvido - (comDono?.entrou ?? 0)) * meta);
    const comeco = Boolean(s.comecoEm && s.comecoEm.slice(0, 7) === key && Number(s.comecoEm.slice(8, 10)) > DIA_COMECO_TARDE);
    const recebido = sum(incomes.map((i) => i.recebido));
    const aReceber = r2(ganhos - recebido);
    const restante = r2(recebido - pago);
    // o que ela separou não paga as contas nem os 30%, e o que ela gastou do separado não precisa ser ganho de novo
    const precisoGanhar = comDono ? Math.max(0, contas - r2(comDono.entrou - comDono.liquido)) / (1 - meta) + comDono.entrou : contas / (1 - meta);
    const metaBatida = ganhos >= precisoGanhar;
    // a reserva e as metas também recebem o dinheiro que já veio com esse dono, por fora da meta de guardar do mês
    const guardadoTodo = r2(guardadoN + (comDono?.guardou ?? 0));
    const guardadoAcumulado = r2((prevSeq?.guardadoAcumulado ?? 0) + guardadoTodo);
    const mesesComGuardado = (prevSeq?.mesesComGuardado ?? 0) + (guardadoTodo > 0 ? 1 : 0);
    const mediaGuardada = mesesComGuardado === 0 ? null : guardadoAcumulado / mesesComGuardado;
    const contratos = incomes
      .filter((i) => i.tipo === "Comissão" && i.valorSistema != null)
      .map((i) => ({ descricao: i.descricao, valorSistema: i.valorSistema as number, ganho: i.ganho }));

    const view: MonthView = {
      key,
      label: monthLabel(key),
      short: monthShort(key),
      first,
      last,
      status,
      diasUteis,
      diasUteisRestantes,
      incomes,
      recorrentes,
      avulsas,
      comprasCartao,
      ...(previstosNoCartao.length ? { previstosNoCartao } : {}),
      totalCartao: sum(comprasCartao.map((b) => b.valor)),
      ganhos,
      precisoGanhar,
      aPagar: r2(contas - pago),
      pago,
      contas,
      guardado,
      guardadoPrevisto,
      metaGuardar: meta,
      comeco,
      guardadoPct: guardadoPrevisto === 0 ? null : guardadoN / guardadoPrevisto,
      recebido,
      aReceber,
      restante,
      gasteComoQuiser: r2(restante - guardadoN - (comDono?.liquidoCaiu ?? 0)),
      guardadoAcumulado,
      restantePrevisto: r2(ganhos - contas - (comDono?.liquido ?? 0)),
      ...(comDono ? { comDono: comDono.liquido, comDonoNaConta: comDono.naConta, donoEntrou: comDono.entrou, donoCaiu: comDono.caiu, guardouPorFora: comDono.guardou } : {}),
      ganhoPorDiaUtil: diasUteis === 0 ? null : ganhos / diasUteis,
      metaBatida,
      precisoPorDiaUtil: metaBatida ? null : (precisoGanhar - ganhos) / Math.max(1, diasUteisRestantes),
      contratosFechados: sum(incomes.map((i) => i.valorSistema ?? 0)),
      reservaPct: null,
      contratos,
      comparativo: prevCal
        ? {
            ganhos: comparar(prevCal.ganhos, ganhos),
            contas: comparar(prevCal.contas, contas),
            guardado: comparar(guardadoNoMes(prevCal), guardadoTodo),
          }
        : null,
      mesesComGuardado,
      mediaGuardada,
      projecao6: mediaGuardada == null ? null : guardadoAcumulado + mediaGuardada * 6,
      saldoRepassado: sum(incomes.filter((i) => i.auto).map((i) => i.ganho)),
      porCategoria: agruparCategorias([
        // (a que foi paga no cartão entra uma vez só, pela compra)
        ...recorrentes.filter((r) => r.noCartao == null || r.valor > 0.004).map((r) => ({ cat: r.cat, nome: r.recurring.conta, valor: r.valor, cartao: false, fixa: true })),
        ...avulsas.filter((b) => !b.fatura).map((b) => ({ cat: b.cat, nome: b.conta, valor: b.valor, cartao: false, fixa: valeOMes(b) || contasDoMes.has(b.id), dia: b.dia })),
        ...comprasCartao.map((b) => ({ cat: b.cat, nome: b.conta, valor: b.valor, cartao: true, fixa: valeOMes(b), dia: b.dia })),
      ]),
      fatura,
      faturasExtras,
    };
    views.push(view);
    byKey.set(key, view);
  }

  for (const v of views) comODiaDela(v, ds.aindaDevo, today);

  // Início: reserva de emergência = 6 × média das contas dos meses já começados
  const totalGuardado = views.length ? views[views.length - 1].guardadoAcumulado : 0;
  const comecados = views.filter((v) => v.status !== "futuro");
  const mediaContas = comecados.length ? comecados.reduce((a, v) => a + v.contas, 0) / comecados.length : 0;
  const metaReserva = r2(s.mesesReserva * mediaContas);
  for (const v of views) v.reservaPct = metaReserva === 0 ? null : Math.min(1, v.guardadoAcumulado / metaReserva);

  return {
    ds,
    today,
    months: views,
    holidays,
    overview: {
      cartaoEmAberto: sum(views.flatMap((v) => [...(v.fatura ? [v.fatura] : []), ...v.faturasExtras]).filter((f) => !f.pago).map((f) => f.valor - (f.pagoParcial ?? 0))),
      totalGuardado,
      mediaContas,
      metaReserva,
      reservaPct: metaReserva === 0 ? null : Math.min(1, totalGuardado / metaReserva),
      atual: byKey.get(monthKeyOf(today)) ?? null,
    },
  };
}

export interface ResumoLinha {
  key: string;
  short: string;
  ganhos: number;
  contas: number;
  guardado: number;
  meta: number;
  pct: number | null;
  bateu: boolean | null;
  status: StatusMes;
  acumulado: number;
  saldoRepassado: number;
  /** o que já estava na conta e passou de um mês para o outro (o saldo repassado e a "Sobra de novembro"): não é ganho novo */
  trazido: number;
}

export interface Resumo {
  linhas: ResumoLinha[];
  total: { ganhos: number; contas: number; guardado: number; meta: number; pct: number | null; bateu: string; acumulado: number; saldoRepassado: number };
  mediaGanhos: number | null;
  mediaContas: number | null;
  mediaGuardado: number | null;
  pctRenda: number | null;
  acumulado: number;
  projecao6: number | null;
  receitaVar: number | null;
  custosVar: number | null;
  mesesBateram: string;
  finalizados: number;
  /** Meses fechados que contam para "guardou os 30%" (o primeiro mês começado no fim não conta). */
  comMeta: number;
}

/** O que entra no mês sem o que já veio com dono ("a comissão é para a viagem"): é por este valor que se divide. */
export const entraSemDono = (m: Pick<MonthView, "ganhos" | "donoEntrou">): number => r2(m.ganhos - (m.donoEntrou ?? 0));

/** Aba "Resumo": totais e médias (as médias só contam meses finalizados). */
export function computeResumo(views: MonthView[], s: Settings): Resumo {
  const linhas: ResumoLinha[] = views.map((v) => {
    const g = guardadoNoMes(v);
    return {
      key: v.key,
      short: v.short,
      ganhos: v.ganhos,
      contas: v.contas,
      guardado: g,
      meta: v.guardadoPrevisto,
      pct: v.ganhos === 0 ? null : g / v.ganhos,
      // o primeiro mês, começado no fim, não conta para "bateu os 30%"
      // sem meta de guardar (a pessoa não quis), não tem o que bater
      bateu: v.status !== "finalizado" || v.comeco || (s.metaGuardar === 0 && v.guardadoPrevisto < 0.005) ? null : (v.guardado ?? 0) >= v.guardadoPrevisto,
      status: v.status,
      acumulado: v.guardadoAcumulado,
      saldoRepassado: v.saldoRepassado,
      trazido: r2(v.saldoRepassado + v.incomes.filter((i) => !i.auto && i.jaNaConta).reduce((a, i) => a + i.ganho, 0)),
    };
  });
  const tot = (f: (l: ResumoLinha) => number, ls = linhas) => r2(ls.reduce((a, l) => a + f(l), 0));
  const saldo = tot((l) => l.saldoRepassado);
  const ganhos = r2(tot((l) => l.ganhos) - tot((l) => l.trazido));
  const guardado = tot((l) => l.guardado);
  const fin = linhas.filter((l) => l.status === "finalizado");
  const n = fin.length;
  const sim = linhas.filter((l) => l.bateu === true).length;
  const comMeta = fin.filter((l) => l.bateu !== null).length;
  const ganhosFin = tot((l) => l.ganhos, fin) - tot((l) => l.trazido, fin);
  const mediaGuardado = n ? tot((l) => l.guardado, fin) / n : null;
  const acumulado = linhas.length ? linhas[linhas.length - 1].acumulado : 0;
  const lastFin = n ? fin[n - 1] : null;
  return {
    linhas,
    total: {
      ganhos,
      contas: tot((l) => l.contas),
      guardado,
      meta: r2(tot((l) => l.meta) - saldo * s.metaGuardar),
      pct: ganhos === 0 ? null : guardado / ganhos,
      bateu: `${sim} de ${comMeta}`,
      acumulado,
      saldoRepassado: saldo,
    },
    mediaGanhos: n ? ganhosFin / n : null,
    mediaContas: n ? tot((l) => l.contas, fin) / n : null,
    mediaGuardado,
    pctRenda: n && ganhosFin ? tot((l) => l.guardado, fin) / ganhosFin : null,
    acumulado,
    projecao6: mediaGuardado == null ? null : acumulado + mediaGuardado * 6,
    receitaVar: lastFin && linhas[0].ganhos ? lastFin.ganhos / linhas[0].ganhos - 1 : null,
    custosVar: lastFin && linhas[0].contas ? lastFin.contas / linhas[0].contas - 1 : null,
    mesesBateram: `${sim} de ${comMeta}`,
    finalizados: n,
    comMeta,
  };
}
