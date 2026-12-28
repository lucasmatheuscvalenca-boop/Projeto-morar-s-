// O dinheiro com dono, na conversa: o que dizer (e marcar) quando cai o ganho que ela já disse para onde vai, quando ela gasta
// com aquilo e quando pede de volta. A conta que já está no mês não é descontada duas vezes: aí é só explicar. O cálculo fica
// em dinheiroComDono.ts. Testado em tests/dinheiro-com-dono.test.ts.
import { valoresDaFrase } from "./anotacaoClara";
import { ganhoDeUmaVez, nomeBeneficio } from "./beneficio";
import { categorizarCom } from "./categorias";
import { feminino } from "./coordenador";
import { monthKeyOf } from "./dates";
import { chaveDoDono, ganhosDe, guardadosPorFora, nomeDoDono, partesDoDono, restaDoGanho, separados, type ComDono, type Separado } from "./dinheiroComDono";
import { destinoDaRegra, destinoDe, GUARDAR, metaDoDestino, type Destino } from "./destinoDoDono";
import { naoTiraDoSalario } from "./ganhoComDestino";
import { computeAll, type Bill, type Computed, type Income, type IncomeView, type MonthView } from "./finance";
import { money, parseValor, pct, r2 } from "./money";
import { datasetOf, ops } from "./repo";
import type { Intent } from "./parser";
import { destinoDoGanho } from "./separar";
import type { Doc, UndoOp } from "./store";
import { bestMatch, fold } from "./text";

const varios = (n: string) => partesDoDono(n).length > 1;
const plural = (n: string) => varios(n) || (/s$/.test(fold(n)) && !/^(?:onibus|lapis|tenis|mes)$/.test(fold(n)));
const femininoDe = (n: string): boolean => (varios(n) ? partesDoDono(n).every(femininoDe) : plural(n) ? /(?:as|gens|coes|soes|dades)$/.test(fold(n).split(" ")[0]) : feminino(n));
/** "a viagem", "o aluguel", "as contas", "os remédios"; "mercado e gasolina" vai sem artigo */
const comArtigo = (n: string) => (varios(n) ? `*${n}*` : `${femininoDe(n) ? "a" : "o"}${plural(n) ? "s" : ""} *${n}*`);
const dela = (n: string) => `del${femininoDe(n) ? "a" : "e"}${plural(n) ? "s" : ""}`;
/** "da viagem", "dos remédios", "do mercado e gasolina" */
const doDono = (n: string): string => (varios(n) ? doDono(partesDoDono(n)[0]) : `d${femininoDe(n) ? "a" : "o"}${plural(n) ? "s" : ""}`);
const maiuscula = (s: string) => s.replace(/^(\*?)(.)/, (_, x: string, y: string) => x + y.toUpperCase());
/** "na reserva", "no cofrinho", "na meta Viagem" */
function ondeGuarda(d: Doc, para: string, meta?: number): string {
  const nome = meta != null ? d.metas.find((x) => x.id === meta)?.nome : undefined, dita = fold(para).match(/^(?:(?:[ao]s?|meus?|minhas?) )*(poupanca|cofrinho|caixinha|porquinho|investimentos?)\b/);
  if (nome) return `na meta *${nome}*`;
  const n = dita ? para.slice(dita[0].length - dita[1].length, dita[0].length) : "reserva";
  return `n${femininoDe(n) ? "a" : "o"}${plural(n) ? "s" : ""} *${n}*`;
}

export interface ParaOndeFoi {
  texto: string;
  /** o que mudou além do próprio ganho (a meta), para o desfazer */
  undo: UndoOp[];
  /** o que saiu do livre, para o aviso do extrato */
  saiu?: { valor: number; onde: string };
}
/** O ganho principal: o salário, ou o maior fixo do mês. O 13º e as férias, não. */
const eOPrincipal = (d: Doc, i: Income): boolean => !i.auto && !ganhoDeUmaVez(i.descricao) && (/^(?:salario|ordenado)\b|^pagamento(?: do dia \d+)?$/.test(fold(i.descricao))
  || (i.tipo === "Fixo" && !d.incomes.some((y) => y.month === i.month && !y.auto && y.tipo === "Fixo" && (y.ganhoManual ?? 0) > (i.ganhoManual ?? 0) + 0.004)));
/**
 * O ganho já está em `d`: marca nele para onde foi e devolve a linha da resposta. `m`: o mês do ganho, como estava antes dele.
 * `jaTinha`: quanto dele já tinha caído. `saldo`: caiu na linha "Saldo do mês anterior", que junta outros ganhos.
 * `para`: o destino que ela disse junto, só deste dinheiro. `quer`: disse que quer guardar.
 */
export function paraOndeFoi(d: Doc, c: Computed, m: MonthView, x: { id: number; nome: string; valor: number; jaTinha?: number; saldo?: boolean; para?: string; quer?: true }): ParaOndeFoi | null {
  const i = d.incomes.find((y) => y.id === x.id), regra = destinoDoGanho(d.separa, x.nome);
  if (!i) return null;
  // muita gente recebe na própria poupança: por uma palavra dessas, o salário não sai inteiro do livre
  const disse = x.para && !x.quer && naoTiraDoSalario(x.para) && eOPrincipal(d, i) ? undefined : x.para, dito = disse ?? regra, para = dito && nomeDoDono(dito);
  let era = i.dono;
  const jaTinha = r2(x.jaTinha ?? 0);
  // o resto do ganho caiu sem destino: a parte que já estava separada continua, e só ela
  if (!para) { if (era?.separa && !x.saldo) { if (jaTinha > 0.004) i.dono = { ...era, so: era.so ?? jaTinha }; else delete i.dono; } return null; }
  // a parte deste ganho que já entrou no guardado continua lá, e o resto vai para o mesmo lugar
  const mesmo = era?.separa && (era.guardado ?? 0) > 0.004 && chaveDoDono(era.para) === chaveDoDono(para) ? era : undefined;
  // (o vale-refeição já tem o lugar dele)
  const destino: Destino = nomeBeneficio(x.nome) ? { tipo: "nada" } : mesmo ? { tipo: "guardar", ...(mesmo.meta != null ? { meta: mesmo.meta } : {}) } : destinoDaRegra(x.nome, para, m, d), so = (texto: string): ParaOndeFoi => ({ texto, undo: [] });
  if (destino.tipo === "nada") return so(`Você me disse que esse vai para: *${para}*.`);
  // o que outros ganhos deste mês já mandaram para as mesmas contas
  const k = chaveDoDono(para), ja = r2(d.incomes.filter((y) => y.month === i.month && y.dono && chaveDoDono(y.dono.para) === k).reduce((a, y) => a + (y.dono!.contas ?? 0), 0));
  const contas = destino.tipo === "guardar" ? undefined : destino.contas, falta = contas && !contas.paga ? r2(Math.max(0, contas.falta - ja)) : 0, vai = r2(Math.min(x.valor, falta)), sobra = r2(x.valor - vai);
  if (destino.tipo === "contas") {
    const n = destino.contas.nome, o = comArtigo(n), verbo = plural(n) ? "estão" : "está", s = plural(n) ? "s" : "";
    // (a parte dele que já estava separada para outra coisa continua)
    if (!x.saldo) i.dono = era?.separa && jaTinha > 0.004 ? { ...era, so: era.so ?? jaTinha } : { para, contas: r2((era?.contas ?? 0) + vai) };
    if (destino.contas.paga) return so(`${maiuscula(o)} deste mês já ${verbo} pag${femininoDe(n) ? "a" : "o"}${s}, então este dinheiro fica no livre.`);
    if (vai < 0.005) return so(`O que você já recebeu cobre ${o} deste mês, então este dinheiro fica no livre.`);
    const porque = `${maiuscula(dela(n).slice(1))} já tinha${plural(n) ? "m" : ""} saído do livre, por isso o livre sobe.`;
    const resta = r2(falta - vai);
    return so(resta > 0.004 ? `Foi para ${o}. Faltam *${money(resta)}* ${dela(n)}. ${porque}` : `Foi para ${o}, e não falta mais nada ${dela(n)}.${sobra > 0.004 ? ` ${money(sobra)} ${sobra < 1.995 ? "fica" : "ficam"} no livre.` : ""} ${porque}`);
  }
  if (x.saldo && era && chaveDoDono(era.para) !== k) return so(`Você me disse que esse vai para: *${para}*.`);
  // o mesmo ganho em partes, cada uma para um lugar ("400 é pra viagem", e depois "600 é pra reforma"): um separado só, com os dois
  // nomes. O que já foi para a reserva ou para uma meta não se junta: fica como está, e a parte de agora fica no livre
  const outro = era?.separa && !x.saldo && chaveDoDono(era.para) !== k && (disse != null || era.so != null) ? era : undefined, junta = outro && outro.guardado == null && destino.tipo !== "guardar" && (jaTinha > 0.004 || i.status !== "Recebido");
  if (outro && !junta) {
    if (jaTinha > 0.004) { i.dono = { ...outro, so: outro.so ?? jaTinha }; return so(`Uma parte deste ganho já foi para ${comArtigo(outro.para)}, e cada ganho só vai para um lugar. Estes *${money(x.valor)}* ficaram no livre.`); }
    era = undefined;
  }
  // "caiu 400 de comissão, é pra viagem", de uma prevista de 1.000: só os 400 são da viagem. Com a regra dela, é o ganho inteiro
  const soEste = !x.saldo && (era?.separa ? era.so != null : disse != null && i.status !== "Recebido" && (!regra || chaveDoDono(regra) !== k));
  i.dono = {
    para: junta ? [...new Set([outro.para, para].flatMap(partesDoDono))].reduce((a, y) => nomeDoDono(`${a} e ${y}`)) : era?.separa && chaveDoDono(era.para) === k ? era.para : para, separa: true,
    ...(r2((era?.contas ?? 0) + vai) > 0.004 ? { contas: r2((era?.contas ?? 0) + vai) } : {}),
    // o que caiu antes de ela dizer para onde vai já estava no livre, e continua
    ...(era?.separa ? (era.antes ? { antes: era.antes } : {}) : jaTinha - (era?.contas ?? 0) > 0.004 && !x.saldo ? { antes: r2(jaTinha - (era?.contas ?? 0)) } : {}),
    ...(x.saldo || soEste ? { so: r2((era?.so ?? (x.saldo ? 0 : jaTinha)) + x.valor) } : {}),
    ...(destino.tipo === "guardar" ? { guardado: r2((era?.guardado ?? 0) + x.valor), ...(destino.meta != null ? { meta: destino.meta } : {}) } : {}),
    ...(era?.liberou ? { liberou: era.liberou } : {}),
  };
  if (destino.tipo === "guardar") {
    const undo = destino.meta != null ? ops.somarNaMeta(d, destino.meta, x.valor) : [], meta = d.metas.find((y) => y.id === destino.meta), onde = ondeGuarda(d, para, destino.meta);
    const nosTrinta = m.metaGuardar > 0 && !m.comeco ? ` Se é para valer nos seus ${pct(m.metaGuardar)} deste mês, mande *conta nos ${pct(m.metaGuardar)}*.` : "";
    return { texto: `Guardei ${onde}, como você me disse${meta ? `: agora ${money(meta.atual)} de ${money(meta.alvo)}` : ""}. ${m.incomes.some((y) => y.id === x.id && y.falta > 0.004 && !y.dono?.separa) ? "Não entra no livre" : "O livre não muda"}.${nosTrinta}`, undo, saiu: { valor: x.valor, onde } };
  }
  if (sobra < 0.005) return so(`Foi para ${comArtigo(para)}: ${money(vai)} das contas deste mês, que já tinham saído do livre.`);
  const antes = separados(c).find((s) => chaveDoDono(s.para) === k)?.valor ?? 0;
  const parte = vai > 0.004 ? `${money(vai)} vão para as contas ${doDono(para)} *${para}* deste mês, que já tinham saído do livre. Os outros ${money(sobra)} eu separei` : `Separei para ${comArtigo(para)}, como você me disse`;
  return { texto: `${parte}: ${vai > 0.004 || antes < 0.005 ? "não entra no livre" : `já são *${money(r2(antes + sobra))}*, fora do livre`}. Se quiser usar em outra coisa, mande *libera o ${doDono(para)} ${para}*.`, undo: [], saiu: { valor: sobra, onde: `para ${comArtigo(para)}` } };
}

/** O ganho que ainda vai cair, anotado depois de ela dizer para onde ele vai: já nasce fora do livre. */
export function vaiSerSeparado(d: Doc, m: MonthView, ids: number[], nome: string): string {
  const dito = nomeBeneficio(nome) ? null : destinoDoGanho(d.separa, nome), para = dito && nomeDoDono(dito), destino = para ? destinoDaRegra(nome, para, m, d) : null;
  if (!para || !destino || !(destino.tipo === "guardar" || (destino.tipo === "separa" && !destino.contas))) return "";
  const novos = d.incomes.filter((i) => ids.includes(i.id) && !i.dono), guarda: Partial<ComDono> = destino.tipo === "guardar" ? { guardado: 0, ...(destino.meta != null ? { meta: destino.meta } : {}) } : {};
  for (const i of novos) i.dono = { para, separa: true, ...guarda };
  if (!novos.length) return "";
  return ` Quando cair, eu ${destino.tipo === "guardar" ? `guardo ${ondeGuarda(d, para, destino.meta)}` : `separo para ${comArtigo(para)}`}, como você me disse: não conta no livre.`;
}

/** O fim de "Para onde vai cada ganho": a mesma decisão de `paraOndeFoi`. O que tem conta no mês é lembrado; o resto, separado. */
export function quandoCair(d: Doc, m: MonthView, ganhos: { nome: string; para: string }[]): string {
  const separa = ganhos.filter((g) => !nomeBeneficio(g.nome) && ["guardar", "separa"].includes(destinoDe(nomeDoDono(g.para), m, d).tipo)), lembra = ganhos.filter((g) => !separa.includes(g));
  const quem = ganhos.length > 1 ? "um deles" : feminino(ganhos[0].nome) ? "ela" : "ele", de = (xs: typeof ganhos) => [...new Set(xs.map((x) => x.para))].join(", ");
  return `Quando você me contar que ${quem} caiu, eu ${!separa.length ? "te lembro" : !lembra.length ? "separo" : `separo (${de(separa)}) ou te lembro (${de(lembra)})`}.`;
}

/** De qual separado este gasto é: pelo nome ("viagem", "mala de viagem") ou pelo grupo ("hotel" é Viagem). */
function doSeparado(xs: Separado[], conta: string, cat: string): Separado | null {
  const n = ` ${fold(conta).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).map(chaveDoDono).join(" ")} `;
  // "mercado e gasolina": serve para um e para o outro
  const nomes = xs.flatMap((x) => [x.para, ...(varios(x.para) ? partesDoDono(x.para) : [])].map((y) => ({ x, nome: chaveDoDono(y) })));
  return (nomes.find((y) => n.includes(` ${y.nome} `)) ?? nomes.find((y) => y.nome === chaveDoDono(cat)))?.x ?? null;
}
/**
 * O gasto acabou de entrar em `d`: se ela tinha dinheiro separado para isso, sai de lá primeiro. "" quando não é o caso.
 * `undo`: ganha o que muda na meta. Da reserva não sai sozinho: para isso ela diz "tirei 100 da reserva".
 * `de`: o separado de que ele já era, quando não é para achar pelo nome.
 */
export function tirarDoSeparado(d: Doc, c: Computed, id: number, cat: string, undo: UndoOp[], de?: string): string {
  const b = d.bills.find((x) => x.id === id);
  // no cartão sem fatura no app, o gasto só pesa quando ela paga a fatura
  if (!b || b.doDono || (b.noCartao && !d.settings.cartao && !d.settings.cartoes?.length)) return "";
  const x = doSeparado([...separados(c, b.month), ...guardadosPorFora(c).filter((y) => y.meta != null)], de ?? b.conta, cat);
  if (!x) return "";
  const v = r2(Math.min(b.valor, x.valor)), resta = r2(x.valor - v), passou = r2(b.valor - v);
  // o que veio do separado não come o valor de hoje; o gasto que já era previsto continua como estava
  Object.assign(b, { doDono: { para: x.para, valor: v, ...(x.meta != null ? { meta: x.meta } : {}) }, ...(b.previsto ? {} : { previsto: true, previstoValor: v }) } satisfies Partial<Bill>);
  const outros = passou > 0.004 ? ` Os outros ${money(passou)} saem do livre.` : "", verbo = v < 1.995 ? "saiu" : "saíram";
  if (x.meta != null) {
    undo.push(...ops.somarNaMeta(d, x.meta, -v));
    const meta = d.metas.find((y) => y.id === x.meta);
    return `\n${money(v)} ${verbo} da meta *${meta?.nome ?? x.para}*${meta ? `: agora ${money(meta.atual)} de ${money(meta.alvo)}` : ""}.${outros || " O livre não muda."}`;
  }
  if (outros) return `\n${money(v)} ${verbo} do separado ${doDono(x.para)} *${x.para}*, que acabou.${outros}`;
  return `\nSaiu do separado ${doDono(x.para)} *${x.para}*${resta > 0.004 ? `: restam *${money(resta)}*` : ", que acabou"}. O livre não muda.`;
}
/** Corrigiu o valor ou o nome do gasto que tinha saído do separado: devolve e faz a conta de novo. `undo`: o da correção. */
export function refazSeparado(d: Doc, hoje: string, id: number, undo: UndoOp[]): string {
  const b = d.bills.find((x) => x.id === id);
  if (!b?.doDono) return "";
  if (b.doDono.meta != null) undo.push(...ops.somarNaMeta(d, b.doDono.meta, b.doDono.valor));
  if (b.previstoValor === b.doDono.valor) { delete b.previsto; delete b.previstoValor; }
  delete b.doDono;
  return tirarDoSeparado(d, computeAll(datasetOf(d), hoje), id, b.categoria ?? categorizarCom(b.conta, d.regrasCategoria), undo);
}

/** "Separado: viagem R$ 500,00", para o "dá pra gastar?". */
export function separadoEmLinha(c: Pick<Computed, "months">): string {
  const xs = separados(c);
  return xs.length ? `Separado: ${xs.map((x) => `${x.para} *${money(x.valor)}*`).join(" · ")}` : "";
}
/** O que foi neste mês para a reserva por fora dos 30%: sem isto, a soma do resumo não fecha. */
export function guardadoEmLinha(m: Pick<MonthView, "guardouPorFora" | "metaGuardar">): string {
  return (m.guardouPorFora ?? 0) > 0.004 ? `Guardado${m.metaGuardar > 0 ? ` por fora dos ${pct(m.metaGuardar)}` : ""}: *${money(m.guardouPorFora!)}*` : "";
}
/** O separado de que "posso gastar 300 na viagem?" fala. Sem dizer com o quê ("posso gastar 700?"), nenhum. */
export const separadoPara = (c: Pick<Computed, "months">, conta: string, cat: string): Separado | null => (conta.trim() ? doSeparado(separados(c), conta, cat) : null);
/** A resposta quando a compra cabe toda no separado. Null: não é o caso. */
export function cabeNoSeparado(c: Pick<Computed, "months">, conta: string, cat: string, valor: number): string | null {
  const x = separadoPara(c, conta, cat);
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

/** Tira `valor` de um separado (ou da reserva, ou da meta) e devolve ao livre do mês `mes`. */
export function devolverAoLivre(d: Doc, c: Computed, mes: string, x: Separado, valor: number): UndoOp[] {
  const undo: UndoOp[] = [];
  let falta = valor;
  // do que caiu por último para trás; a soma dos ganhos passa do que resta quando ela já gastou uma parte
  for (const i of ganhosDe(c, x)) {
    const row = d.incomes.find((y) => y.id === i.id), sai = r2(Math.min(falta, restaDoGanho(i)));
    if (!row?.dono || sai < 0.005) continue;
    undo.push({ op: "restoreIncome", row: structuredClone(row) });
    row.dono = { ...row.dono, liberou: { ...row.dono.liberou, [mes]: r2((row.dono.liberou?.[mes] ?? 0) + sai) } };
    falta = r2(falta - sai);
  }
  if (x.meta != null) undo.push(...ops.somarNaMeta(d, x.meta, -valor));
  return undo;
}
/** "libera o da viagem": devolve ao livre deste mês o que estava separado, ou o que foi para a reserva por fora dos 30%. */
export function liberar(d: Doc, c: Computed, mes: string, pedido: { de: string; valor: number | null }): { texto: string; undo: UndoOp[] } {
  const xs = separados(c), fora = guardadosPorFora(c), k = chaveDoDono(pedido.de), reserva = GUARDAR.test(fold(pedido.de)), meta = reserva ? metaDoDestino(pedido.de, d.metas) : bestMatch(pedido.de, d.metas, (y) => y.nome);
  const x = xs.find((s) => chaveDoDono(s.para) === k) ?? (reserva ? fora.find((s) => s.meta == null) : undefined) ?? (meta ? fora.find((s) => s.meta === meta.id) : undefined) ?? bestMatch(pedido.de, xs, (s) => s.para);
  // a reserva de antes, ou a que conta nos 30%, já tem o jeito dela de sair
  if (!x && reserva) return { texto: `O ${doDono(pedido.de)} *${pedido.de}* fica no guardado. Para usar, mande *tirei* e o valor.`, undo: [] };
  if (!x) return { texto: `Não tenho nada separado para ${comArtigo(pedido.de)}.${xs.length ? `\n${separadoEmLinha(c)}` : ""}`, undo: [] };
  const v = r2(Math.min(pedido.valor ?? x.valor, x.valor)), undo = devolverAoLivre(d, c, mes, x, v), resta = r2(x.valor - v), aMais = pedido.valor != null && pedido.valor > x.valor + 0.004;
  if (x.guardado) return { texto: `Pronto: *${money(v)}* ${v < 1.995 ? "saiu" : "saíram"} ${ondeGuarda(d, x.para, x.meta).replace(/^n/, "d")} e ${v < 1.995 ? "voltou" : "voltaram"} para o livre.`, undo };
  return { texto: `Pronto: *${money(v)}* ${v < 1.995 ? "voltou" : "voltaram"} para o livre.${aMais ? ` Só havia isso ${doDono(x.para)} *${x.para}*.` : resta > 0.004 ? ` Continuam separados ${money(resta)} para ${comArtigo(x.para)}.` : ` Não há mais nada separado para ${comArtigo(x.para)}.`}`, undo };
}

/** "conta nos 30%": o que foi para a reserva neste mês passa a valer para a meta de guardar do mês. */
export const pedeContarNaMeta = (texto: string): boolean => /^(?:(?:pode|sim|quero que|e para|esse e para) )?(?:conta|contar|conte|vale|valer|valha)(?: (?:isso|ele|esse dinheiro))? (?:n|para )?os (?:meus )?\d{1,2} ?(?:%|por cento)(?: d[eo]ss?te? ?mes| do mes)?$/.test(fold(texto).replace(/[.!]+$/, "").trim());
export function contarNaMeta(d: Doc, c: Computed, m: MonthView): { valor: number; undo: UndoOp[] } {
  const fora = guardadosPorFora(c), undo: UndoOp[] = [];
  let valor = 0;
  for (const x of fora) {
    let falta = x.valor;
    for (const i of ganhosDe(c, x).filter((y) => m.incomes.some((z) => z.id === y.id))) {
      const row = d.incomes.find((y) => y.id === i.id), v = r2(Math.min(falta, restaDoGanho(i)));
      if (!row?.dono || v < 0.005) continue;
      undo.push({ op: "restoreIncome", row: structuredClone(row) });
      row.dono = { para: row.dono.para, guardado: v, ...(row.dono.meta != null ? { meta: row.dono.meta } : {}), ...(row.dono.avisou ? { avisou: true as const } : {}) };
      valor = r2(valor + v);
      falta = r2(falta - v);
    }
  }
  if (valor > 0.004) undo.push(...ops.setGuardado(d, m.key, r2((m.guardado ?? 0) + valor)));
  return { valor, undo };
}

/** "guardei 500", depois de o app já ter guardado os mesmos 500 quando a comissão caiu: é o mesmo dinheiro. Uma vez só. */
export function jaGuardou(d: Doc, mes: string, valor: number): string | null {
  const xs = d.incomes.filter((x) => x.month === mes && x.dono?.guardado && !x.dono.avisou), igual = (v: number) => Math.abs(v - valor) < 0.005;
  const um = xs.find((x) => igual(x.dono!.guardado!)), sao = um ? [um] : xs.length > 1 && igual(r2(xs.reduce((a, x) => a + x.dono!.guardado!, 0))) ? xs : [];
  if (!sao.length) return null;
  for (const x of sao) x.dono = { ...x.dono!, avisou: true };
  return `Esses *${money(valor)}* já estão no guardado: contei quando ${sao.length > 1 ? "o dinheiro" : comArtigo(sao[0].descricao).replace(/\*/g, "")} caiu, e não somei de novo. Se você guardou mais ${money(valor)}, mande *guardei mais ${String(valor).replace(".", ",")}*.`;
}

/** A frase inteira é "não guardei os 100", ou "guardei 100", e mais nada. */
const SO_GUARDEI = /^(?:(?:ops|opa|epa|eita|putz|na verdade|eu|ja|hoje|nao|acabei|guardei|guardando|os|aqueles|esses|reais|r\$|esse|este|nesse|neste|mes)\s+)+$/;
/**
 * Quem leu só conversou ("tirei os 100", "boa, 100 guardados!"), e nada mudou: o que ela disse do guardado. O "não guardei" só tira o
 * que está anotado neste mês com esse valor. Null: a frase é outra coisa, ou não há o que mudar.
 */
export function guardouOuNao(texto: string, d: Doc, mes: string): Intent[] | null {
  const f = fold(texto).replace(/[.!,]+(?=\s|$)/g, " ").replace(/\s+/g, " ").trim(), [valor, ...mais] = valoresDaFrase(f), tem = d.months.find((m) => m.key === mes)?.guardado ?? 0;
  if (!valor || mais.length || !SO_GUARDEI.test(`${f.replace(/\d[\d.,]*/, "").replace(/\s+/g, " ").trim()} `)) return null;
  if (!/\bnao\b/.test(f)) return /\bguardei\b/.test(f) ? [{ kind: "guardar", valor }] : null;
  const nota = d.actions.find((a) => !a.undone && a.undo?.some((u) => u.op === "setGuardado" && u.month === mes) && a.summary.replace(/\*/g, "").split("\n")[0].match(/^Guardado(?: no plano .+?)?: (R\$\s[\d.,]*\d)/)?.[1] === money(valor));
  if (tem < valor - 0.005 || (!nota && Math.abs(tem - valor) > 0.005)) return null;
  const plano = nota?.summary.replace(/\*/g, "").match(/^Guardado no plano (.+?): /)?.[1];
  return [{ kind: "guardar", valor: -valor, comGasto: true, ...(plano ? { destino: plano } : {}) }];
}

/** Quanto deste ganho já caiu. */
const caiuDe = (i: Income): number => (i.status === "Recebido" ? i.ganhoManual ?? 0 : i.status === "Parcial" ? i.valorRecebido ?? 0 : 0);
/** "A comissão é para a viagem" vale para a comissão de qualquer cliente. */
export const nomeDoTipo = (i: Pick<IncomeView, "tipo" | "descricao">) => (i.tipo === "Comissão" ? "Comissão" : i.descricao);
/**
 * O que chegou pela tela ou pelo extrato segue a regra da conversa, quando o nome bate. Só o que é deste mês: a comissão de
 * março num extrato de um ano já foi gasta. `undo`: o da gravação (diz o que entrou, e ganha o que mudar na meta).
 * `gastos`: outros gastos que acabaram de entrar. Devolve as linhas do aviso, ou "".
 */
export function mesmaRegra(d: Doc, hoje: string, undo: UndoOp[], gastos: number[] = []): string {
  const mes = monthKeyOf(hoje), recalcula = () => computeAll(datasetOf(d), hoje), linhas: string[] = [];
  const doMes = (c: Computed, key: string) => c.months.find((x) => x.key === key);
  for (const u of d.separa?.ganhos?.length ? [...undo] : []) {
    const era = u.op === "restoreIncome" ? u.row : null, i = u.op === "deleteIncome" || era ? d.incomes.find((x) => x.id === (era ? era.id : (u as { id: number }).id)) : undefined;
    if (!i || i.auto || i.month < mes || i.repasse || !destinoDoGanho(d.separa, nomeDoTipo(i))) continue;
    const c = recalcula(), v = c.months.flatMap((x) => x.incomes).find((x) => x.id === i.id), m = doMes(c, i.month), antes = era ? (era.tipo === "Comissão" && era.ganhoManual == null ? (era.status === "Recebido" ? v?.recebido ?? 0 : era.valorRecebido ?? 0) : caiuDe(era)) : 0;
    if (!v || !m) continue;
    const valor = r2(v.recebido - antes);
    if (v.recebido < 0.005) { if (!era) vaiSerSeparado(d, m, [i.id], nomeDoTipo(i)); continue; }
    // o que já tinha caído antes de ela contar para onde vai (ou antes desta regra) continua no livre, mesmo corrigido
    if (i.month !== mes || (era?.status === "Recebido" && !i.dono)) continue;
    if (valor < 0.005) {
      // corrigiu para menos: a meta e o "já guardei" acompanham (o separado se ajusta sozinho)
      if (valor < -0.004 && i.dono?.separa && i.dono.guardado) undo.push(...menosGuardado(d, i, -valor));
      continue;
    }
    const r = paraOndeFoi(d, c, m, { id: i.id, nome: nomeDoTipo(i), valor, jaTinha: antes });
    if (!r) continue;
    undo.push(...r.undo);
    if (r.saiu) linhas.push(`${i.descricao}: ${r.saiu.onde.startsWith("n") ? "guardei" : "separei"} ${money(r.saiu.valor)} ${r.saiu.onde}, fora do livre.`);
  }
  const ids = [...new Set([...undo.flatMap((u) => (u.op === "deleteBill" ? [u.id] : [])), ...gastos])];
  if (ids.length && d.incomes.some((i) => i.dono?.separa)) {
    let c = recalcula();
    for (const id of ids) {
      const b = d.bills.find((x) => x.id === id);
      if (!b || b.month !== mes || b.repasse) continue;
      const t = tirarDoSeparado(d, c, id, b.categoria ?? categorizarCom(b.conta, d.regrasCategoria), undo);
      if (!t) continue;
      linhas.push(`${b.conta} (${money(b.valor)}): ${t.trim().replace(/^S/, "s")}`);
      c = recalcula();
    }
  }
  return linhas.join("\n");
}
/**
 * As compras que a fatura do cartão acabou de pôr seguem a mesma regra. `de`: a compra entrou no lugar de uma que ela tinha
 * anotado e que já era do separado; continua dele, com o valor do banco. Devolve as linhas do aviso, ou "".
 */
export function regraDaFatura(d: Doc, hoje: string, undo: UndoOp[], compras: { id: number; de?: string }[]): string {
  for (const x of compras) if (x.de) tirarDoSeparado(d, computeAll(datasetOf(d), hoje), x.id, "", undo, x.de);
  const meta: UndoOp[] = [], linhas = mesmaRegra(d, hoje, meta, compras.map((x) => x.id));
  undo.push(...meta);
  return linhas;
}
/** O aviso com o que foi separado, ou "". */
export const avisoDaRegra = (linhas: string): string => (linhas ? `Do que você já me disse para onde vai:\n${linhas.split("\n").map((l) => `• ${l}`).join("\n")}` : "");
/** O ganho que foi para a reserva ou para a meta diminuiu: tira de lá a diferença. */
function menosGuardado(d: Doc, i: Income, menos: number): UndoOp[] {
  const tira = r2(Math.min(menos, i.dono?.guardado ?? 0));
  i.dono = { ...i.dono!, guardado: r2(i.dono!.guardado! - tira) };
  return i.dono.meta != null ? ops.somarNaMeta(d, i.dono.meta, -tira) : [];
}
