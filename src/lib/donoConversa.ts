// O dinheiro com dono, na conversa: o que dizer (e marcar) quando cai o ganho que ela já disse para onde vai, quando ela gasta
// com aquilo e quando pede de volta. A conta que já está no mês não é descontada duas vezes: aí é só explicar. O cálculo fica
// em dinheiroComDono.ts. Testado em tests/dinheiro-com-dono.test.ts.
import { nomeBeneficio } from "./beneficio";
import { CATEGORIAS } from "./categorias";
import { feminino } from "./coordenador";
import { chaveDoDono, restaDoGanho, separados, type Separado } from "./dinheiroComDono";
import type { Bill, Computed, Income, MonthView } from "./finance";
import { money, parseValor, r2 } from "./money";
import { destinoDoGanho } from "./separar";
import type { Doc } from "./store";
import { bestMatch, fold } from "./text";

/** "Reserva", "poupança", "guardar para a viagem": conta como guardado, do jeito que "guardei 500" já conta. */
const GUARDAR = /^(?:guardar|guardado|poupar|poupanca|juntar|reserva|investimentos?|investir|cofrinho|caixinha|porquinho|futuro)\b(?: (?:de emergencia|financeira))?(?: para (.+))?/;
/** "Para mim", "para gastar", "para o dia a dia": é o próprio livre. */
const E_LIVRE = /^(?:mim|eu|gastar|gastos?|usar|viver|(?:gastos? (?:do|com o) )?dia a dia|besteiras?|bobeiras?|bobagens?|bobagem|tudo|resto|o que .*|sobrar?|qualquer coisa)$/;
const TODAS = /^(?:contas?(?: .*)?|boletos?|despesas(?: fixas| da casa| do mes)?)$/;
const FATURA = /^(?:cartao|cartoes|faturas?)\b/;
const DIVIDA = /^dividas?$/, E_DIVIDA = /\b(?:emprestimo|financiamento|consignado|credito pessoal|acordo|renegociacao|divida)\b/;

const plural = (n: string) => /s$/.test(fold(n)) && !/^(?:onibus|lapis|tenis|mes)$/.test(fold(n));
const femininoDe = (n: string) => (plural(n) ? /(?:as|gens|coes|soes|dades)$/.test(fold(n).split(" ")[0]) : feminino(n));
/** "a viagem", "o aluguel", "as contas", "os remédios" */
const comArtigo = (n: string) => `${femininoDe(n) ? "a" : "o"}${plural(n) ? "s" : ""} *${n}*`;
const dela = (n: string) => `del${femininoDe(n) ? "a" : "e"}${plural(n) ? "s" : ""}`;
/** "da viagem", "dos remédios" */
const doDono = (n: string) => `d${femininoDe(n) ? "a" : "o"}${plural(n) ? "s" : ""}`;
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Aluguel" → "aluguel"; "IPTU" fica */
const nomeDaConta = (n: string) => (/^.[A-ZÀ-Ý]/.test(n) ? n : n.charAt(0).toLowerCase() + n.slice(1));

interface ContasDoDestino { nome: string; /** o que ainda falta pagar dela, ou delas */ falta: number; /** existe no mês, mas está paga */ paga: boolean; /** é aquela conta (o que passar é livre), e não um grupo que também tem outros gastos (o que passar fica separado) */ certa: boolean }

/** As contas deste mês que o destino é: o aluguel, a fatura, "as contas", ou as do grupo ("filha" com a escola dela). */
function contasDoDestino(para: string, m: MonthView, d: Pick<Doc, "separa" | "categoriasProprias" | "dividas">): ContasDoDestino | null {
  const f = chaveDoDono(para);
  const todas = [
    ...m.recorrentes.map((r) => ({ nome: r.recurring.conta, cat: r.cat, falta: r.pago ? 0 : r.valor, fatura: r.previsaoFatura != null })),
    // o gasto previsto e a conta avulsa também já saíram do livre
    ...m.avulsas.filter((b) => !b.pago || b.fatura || b.tipo === "Fixa").map((b) => ({ nome: b.conta, cat: b.cat, falta: b.pago ? 0 : r2(b.valor - (b.pagoParcial ?? 0)), fatura: Boolean(b.fatura) })),
  ];
  const junta = (xs: typeof todas, nome: string, certa: boolean): ContasDoDestino | null => (xs.length ? { nome, falta: r2(xs.reduce((a, x) => a + x.falta, 0)), paga: xs.every((x) => x.falta < 0.005), certa } : null);
  if (TODAS.test(f)) return junta(todas, "contas", true);
  if (FATURA.test(f)) { const fs = todas.filter((x) => x.fatura), uma = fs.length > 1 ? bestMatch(para, fs, (x) => x.nome) : null; return junta(uma ? [uma] : fs, "fatura", true); }
  if (DIVIDA.test(f)) return junta(todas.filter((x) => E_DIVIDA.test(fold(x.nome)) || (d.dividas ?? []).some((y) => fold(x.nome).includes(fold(y.nome)))), "dívidas", false);
  const nome = (x: { nome: string }) => chaveDoDono(x.nome);
  // "luz" é a "Luz Enel"; "carro" não é o "Seguro do carro" inteiro
  const certas = todas.filter((x) => nome(x) === f || nome(x).startsWith(`${f} `));
  if (certas.length) return junta(certas, nomeDaConta(certas[0].nome), true);
  const grupo = [...(d.separa?.grupos ?? []), ...(d.categoriasProprias ?? []), ...CATEGORIAS].some((g) => chaveDoDono(g) === f);
  return junta(todas.filter((x) => (grupo && chaveDoDono(x.cat) === f) || ` ${nome(x)} `.includes(` ${f} `)), para, false);
}

/** O destino que fica separado do livre: não é conta do mês, nem guardado, nem o próprio livre. */
type Destino = { tipo: "contas"; contas: ContasDoDestino } | { tipo: "guardar"; destino?: string } | { tipo: "separa"; contas?: ContasDoDestino } | { tipo: "nada" };
function destinoDe(para: string, m: MonthView, d: Doc): Destino {
  const f = chaveDoDono(para);
  if (E_LIVRE.test(fold(para)) || !f) return { tipo: "nada" };
  const contas = contasDoDestino(para, m, d);
  if (contas?.certa) return { tipo: "contas", contas };
  const g = fold(para).match(GUARDAR), meta = bestMatch(g ? g[1] ?? "" : para, d.metas, (x) => x.nome);
  if (g || meta) return { tipo: "guardar", ...(meta ? { destino: meta.nome } : {}) };
  // "para o mercado e a gasolina": não dá para saber quanto é de cada um
  if (/,|\s(?:e|ou)\s/.test(para)) return { tipo: "nada" };
  return { tipo: "separa", ...(contas ? { contas } : {}) };
}

export interface ParaOndeFoi { texto: string; /** o app guarda este valor, como em "guardei 500" */ guardar?: { valor: number; destino?: string } }
/**
 * O ganho já está em `d`: marca nele para onde foi e devolve a linha da resposta. `m`: o mês do ganho, como estava antes dele.
 * `jaTinha`: quanto dele já tinha caído. `saldo`: caiu na linha "Saldo do mês anterior", que junta outros ganhos.
 */
export function paraOndeFoi(d: Doc, c: Computed, m: MonthView, x: { id: number; nome: string; valor: number; jaTinha?: number; saldo?: boolean }): ParaOndeFoi | null {
  const i = d.incomes.find((y) => y.id === x.id), para = destinoDoGanho(d.separa, x.nome);
  if (!i) return null;
  const era = i.dono;
  if (!para) { if (era?.separa && !era.liberou && !x.saldo) delete i.dono; return null; }
  // o vale-refeição já tem o lugar dele
  const destino: Destino = nomeBeneficio(x.nome) ? { tipo: "nada" } : destinoDe(para, m, d);
  if (destino.tipo === "nada") return { texto: `Você me disse que esse vai para: *${para}*.` };
  if (destino.tipo === "guardar") {
    if (x.saldo) return { texto: `Você me disse que esse vai para: *${para}*. Quando separar, mande *guardei* e o valor.` };
    i.dono = { para, guardado: r2((era?.guardado ?? 0) + x.valor) };
    return { texto: "Contei como guardado, como você me disse.", guardar: { valor: x.valor, ...(destino.destino ? { destino: destino.destino } : {}) } };
  }
  // o que outros ganhos deste mês já mandaram para as mesmas contas
  const k = chaveDoDono(para), ja = r2(d.incomes.filter((y) => y.month === i.month && y.dono && chaveDoDono(y.dono.para) === k).reduce((a, y) => a + (y.dono!.contas ?? 0), 0));
  const contas = destino.contas, falta = contas && !contas.paga ? r2(Math.max(0, contas.falta - ja)) : 0, vai = r2(Math.min(x.valor, falta)), sobra = r2(x.valor - vai);
  if (destino.tipo === "contas") {
    const n = destino.contas.nome, o = comArtigo(n), verbo = plural(n) ? "estão" : "está", s = plural(n) ? "s" : "";
    if (!x.saldo) i.dono = { para, contas: r2((era?.contas ?? 0) + vai) };
    if (destino.contas.paga) return { texto: `${maiuscula(o)} deste mês já ${verbo} pag${femininoDe(n) ? "a" : "o"}${s}, então este dinheiro fica no livre.` };
    if (vai < 0.005) return { texto: `O que você já recebeu cobre ${o} deste mês, então este dinheiro fica no livre.` };
    const porque = `${femininoDe(n) ? "Ela" : "Ele"}${s} já tinha${plural(n) ? "m" : ""} saído do livre, por isso o livre sobe.`;
    const resta = r2(falta - vai);
    return { texto: resta > 0.004 ? `Foi para ${o}. Faltam *${money(resta)}* ${dela(n)}. ${porque}` : `Foi para ${o}, e não falta mais nada ${dela(n)}.${sobra > 0.004 ? ` ${money(sobra)} ${sobra < 1.995 ? "fica" : "ficam"} no livre.` : ""} ${porque}` };
  }
  if (x.saldo && era && chaveDoDono(era.para) !== k) return { texto: `Você me disse que esse vai para: *${para}*.` };
  const jaTinha = r2(x.jaTinha ?? 0);
  i.dono = {
    para: era?.separa && chaveDoDono(era.para) === k ? era.para : para, separa: true,
    ...(r2((era?.contas ?? 0) + vai) > 0.004 ? { contas: r2((era?.contas ?? 0) + vai) } : {}),
    // o que caiu antes de ela dizer para onde vai já estava no livre, e continua
    ...(era?.separa ? (era.antes ? { antes: era.antes } : {}) : jaTinha > 0.004 && !x.saldo ? { antes: jaTinha } : {}),
    ...(x.saldo ? { so: r2((era?.so ?? 0) + x.valor) } : {}),
    ...(era?.liberou ? { liberou: era.liberou } : {}),
  };
  if (sobra < 0.005) return { texto: `Foi para ${comArtigo(para)}: ${money(vai)} das contas deste mês, que já tinham saído do livre.` };
  const antes = separados(c).find((s) => chaveDoDono(s.para) === k)?.valor ?? 0;
  const parte = vai > 0.004 ? `${money(vai)} vão para as contas ${doDono(para)} *${para}* deste mês, que já tinham saído do livre. Os outros ${money(sobra)} eu separei` : `Separei para ${comArtigo(para)}, como você me disse`;
  return { texto: `${parte}: ${vai > 0.004 || antes < 0.005 ? "não entra no livre" : `já são *${money(r2(antes + sobra))}*, fora do livre`}. Se quiser usar em outra coisa, mande *libera o ${doDono(para)} ${para}*.` };
}

/** O ganho que ainda vai cair, anotado depois de ela dizer para onde ele vai: já nasce fora do livre. */
export function vaiSerSeparado(d: Doc, c: Computed, m: MonthView, ids: number[], nome: string): string {
  const para = nomeBeneficio(nome) ? null : destinoDoGanho(d.separa, nome), destino = para ? destinoDe(para, m, d) : null;
  if (!para || destino?.tipo !== "separa" || destino.contas) return "";
  const novos = d.incomes.filter((i) => ids.includes(i.id) && !i.dono);
  for (const i of novos) i.dono = { para, separa: true };
  if (!novos.length) return "";
  return ` Quando cair, eu separo para ${comArtigo(para)}, como você me disse: não conta no livre.`;
}

/** De qual separado este gasto é: pelo nome ("viagem", "mala de viagem") ou pelo grupo ("hotel" é Viagem). */
function doSeparado(xs: Separado[], conta: string, cat: string): Separado | null {
  const n = ` ${fold(conta).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).map(chaveDoDono).join(" ")} `;
  return xs.find((x) => n.includes(` ${chaveDoDono(x.para)} `)) ?? xs.find((x) => chaveDoDono(x.para) === chaveDoDono(cat)) ?? null;
}
/** O gasto acabou de entrar em `d`: se ela tinha dinheiro separado para isso, sai de lá primeiro. "" quando não é o caso. */
export function tirarDoSeparado(d: Doc, c: Computed, id: number, cat: string): string {
  const b = d.bills.find((x) => x.id === id);
  // no cartão sem fatura no app, o gasto só pesa quando ela paga a fatura
  if (!b || b.doDono || (b.noCartao && !d.settings.cartao && !d.settings.cartoes?.length)) return "";
  const x = doSeparado(separados(c, b.month), b.conta, cat);
  if (!x) return "";
  const v = r2(Math.min(b.valor, x.valor)), resta = r2(x.valor - v), passou = r2(b.valor - v);
  // o que veio do separado não come o valor de hoje; o gasto que já era previsto continua como estava
  Object.assign(b, { doDono: { para: x.para, valor: v }, ...(b.previsto ? {} : { previsto: true, previstoValor: v }) } satisfies Partial<Bill>);
  if (passou > 0.004) return `\n${money(v)} ${v < 1.995 ? "saiu" : "saíram"} do separado ${doDono(x.para)} *${x.para}*, que acabou. Os outros ${money(passou)} saem do livre.`;
  return `\nSaiu do separado ${doDono(x.para)} *${x.para}*${resta > 0.004 ? `: restam *${money(resta)}*` : ", que acabou"}. O livre não muda.`;
}

/** Corrigiu o valor ou o nome: a marca do separado sai, para `tirarDoSeparado` fazer a conta de novo. Falso: não tinha. */
export function semSeparado(d: Doc, id: number): boolean {
  const b = d.bills.find((x) => x.id === id);
  if (!b?.doDono) return false;
  if (b.previstoValor === b.doDono.valor) { delete b.previsto; delete b.previstoValor; }
  delete b.doDono;
  return true;
}

/** "Separado: viagem R$ 500,00", para o "dá pra gastar?". */
export function separadoEmLinha(c: Pick<Computed, "months">): string {
  const xs = separados(c);
  return xs.length ? `Separado: ${xs.map((x) => `${x.para} *${money(x.valor)}*`).join(" · ")}` : "";
}
/** "Posso gastar 300 na viagem?", com dinheiro separado para isso. Null: não é o caso. */
export function cabeNoSeparado(c: Pick<Computed, "months">, conta: string, cat: string, valor: number): string | null {
  const x = doSeparado(separados(c), conta, cat);
  if (!x || valor > x.valor + 0.004) return null;
  const resta = r2(x.valor - valor);
  return `Dá sim. Você separou *${money(x.valor)}* para ${comArtigo(x.para)}: ${resta > 0.004 ? `ficam ${money(resta)}` : "usa tudo"}, e o seu livre não muda.`;
}

const N = String.raw`(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais| conto| contos)?`;
const LIBERA = new RegExp(String.raw`^(?:(?:pode|quero|vou|preciso|vou precisar) )?(?:libera|liberar|libere|solta|soltar|usa|usar|use)(?: tudo)? (?:${N} )?(d?o )?((?:dinheiro|valor|separado|que (?:ta|esta|estava|eu|voce)) )?((?:separad[oa]|separei|separou|reservado|guardado) )?(?:(d[aeo]s?)|pr[ao]s?|para(?: [ao]s?)?) (?:meus? |minhas? )?([a-z][a-z ]{1,28}?)(?: (?:pro|no|para o|de volta pro|de volta para o) livre| de volta)?$`);
/** "libera o da viagem", "usa 100 do da viagem", "pode usar o dinheiro da viagem". Null: não é isso. */
export function lerLiberar(texto: string): { de: string; valor: number | null } | null {
  const f = fold(texto).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  if (f.length > 80 || /\?/.test(f)) return null;
  const m = f.match(LIBERA);
  if (!m) return null;
  const [, v, o, dinheiro, separado, da, de] = m, valor = v ? parseValor(v) : null;
  // "usa 100 da gasolina" não diz que é o dinheiro separado: precisa do "o da" ou do "libera"; e o "para a", do "separado"
  if (v ? !valor || (!o && !dinheiro && !/liber|solt/.test(f)) : !o && !dinheiro) return null;
  return da || separado || dinheiro?.startsWith("separado") ? { de: de.trim(), valor } : null;
}

/** Devolve ao livre deste mês o que estava separado. `mudou`: os ganhos como eram, para o desfazer. */
export function liberar(d: Doc, c: Computed, mes: string, pedido: { de: string; valor: number | null }): { texto: string; mudou: Income[] } {
  const xs = separados(c), x = xs.find((s) => chaveDoDono(s.para) === chaveDoDono(pedido.de)) ?? bestMatch(pedido.de, xs, (s) => s.para);
  // a reserva está no guardado, que já tem o jeito dela de sair
  if (!x && GUARDAR.test(fold(pedido.de))) return { texto: `O ${doDono(pedido.de)} *${pedido.de}* fica no guardado. Para usar, mande *tirei* e o valor.`, mudou: [] };
  if (!x) return { texto: `Não tenho nada separado para ${comArtigo(pedido.de)}.${xs.length ? `\n${separadoEmLinha(c)}` : ""}`, mudou: [] };
  const v = r2(Math.min(pedido.valor ?? x.valor, x.valor)), mudou: Income[] = [];
  let falta = v;
  // do que caiu por último para trás; a soma dos ganhos passa do que resta quando ela já gastou uma parte
  for (const i of c.months.flatMap((m) => m.incomes).filter((y) => y.dono?.separa && chaveDoDono(y.dono.para) === chaveDoDono(x.para)).reverse()) {
    const row = d.incomes.find((y) => y.id === i.id), sai = r2(Math.min(falta, restaDoGanho(i)));
    if (!row?.dono || sai < 0.005) continue;
    mudou.push(structuredClone(row));
    row.dono = { ...row.dono, liberou: { ...row.dono.liberou, [mes]: r2((row.dono.liberou?.[mes] ?? 0) + sai) } };
    falta = r2(falta - sai);
  }
  const resta = r2(x.valor - v), aMais = pedido.valor != null && pedido.valor > x.valor + 0.004 ? ` Só havia isso ${doDono(x.para)} *${x.para}*.` : "";
  return { texto: `Pronto: *${money(v)}* ${v < 1.995 ? "voltou" : "voltaram"} para o livre.${aMais || (resta > 0.004 ? ` Continuam separados ${money(resta)} para ${comArtigo(x.para)}.` : ` Não há mais nada separado para ${comArtigo(x.para)}.`)}`, mudou };
}

/** "guardei 500", depois de o app já ter contado os mesmos 500 quando a comissão caiu: é o mesmo dinheiro. Uma vez só. */
export function jaGuardou(d: Doc, mes: string, valor: number): string | null {
  const i = d.incomes.find((x) => x.month === mes && x.dono?.guardado && Math.abs(x.dono.guardado - valor) < 0.005);
  if (!i) return null;
  delete i.dono;
  return `Esses *${money(valor)}* já estão no guardado: contei quando ${comArtigo(i.descricao).replace(/\*/g, "")} caiu, e não somei de novo. Se você guardou mais ${money(valor)}, mande *guardei mais ${String(valor).replace(".", ",")}*.`;
}
