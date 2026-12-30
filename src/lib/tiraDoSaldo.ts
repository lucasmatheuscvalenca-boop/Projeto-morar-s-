// "Tira do saldo": ela marcou a conta, e o app não tirou o dinheiro porque ele já tinha faltado no último saldo. A resposta diz isso
// ("Não tirei o aluguel…"), e daqui sai a volta, para quando o dinheiro saiu depois. É uma leitura fechada: só estas frases, e só a
// conta que ficou de fora daquele saldo. Na dúvida não tira nada, e diz qual ficou de fora.
import { mesDito } from "./contasConversa";
import { comMaiuscula, fraseDasQueFicaram, fraseDasTiradas, fraseDoQueNaoSomou, fraseDoQueSomou, oNomeDela, quaisContas } from "./coordenador";
import { diaLocal, monthName } from "./dates";
import { computeAll, type Computed } from "./finance";
import { antesDoTeste } from "./modoTeste";
import { money } from "./money";
import type { Intent } from "./parser";
import { datasetOf } from "./repo";
import { ganhosNoSaldo, marcadasNoSaldo, type ContasTiradas } from "./saldo";
import type { ConferenciaSaldo, Doc, UndoOp } from "./store";
import { fold } from "./text";

type Marcada = { nome: string; mes: string; ref: string; /** marcada, e não saiu do saldo */ fora: boolean; aberta?: boolean };

const TIRAR = "(?:(?:re)?tir(?:a|e|ar)|descont(?:a|e|ar))";
/** "tira do saldo", "tira isso do saldo", "pode tirar o aluguel do saldo", "por favor, tira a fatura de dezembro do saldo"; e "tira Netflix do saldo", que é como o app escreve. */
const FRASE = new RegExp(`^(?:(?:por favor|pode|entao|sim|ok),? )*${TIRAR}(?: (?:isso|(?:[oa]s? )?(?!isso )([^?]+)))? do saldo(?:,? por favor)?$`);
/** "tira o aluguel", sem "do saldo": logo depois do aviso, não se sabe se é do saldo ou das contas de todo mês. */
const SEM_SALDO = new RegExp(`^(?:(?:por favor|pode|entao|sim|ok),? )*${TIRAR} (?:[oa]s? )?([^?]+)$`);
/** "tira 50 do saldo": é um valor, e não o nome de uma conta. */
const SO_VALOR = /^(?:r\$ ?)?[\d.,]+(?: ?(?:reais|real|contos?|pila|mil|k))?$/;
const LIGA = new Set(["a", "o", "as", "os", "da", "do", "de", "das", "dos"]);
const palavras = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((p) => p && !LIGA.has(p));

/** O nome e o mês de cada uma, para a frase: o mês uma vez só, se todas são do mesmo mês que passou; senão, junto da que não é deste. */
function naFrase(s: ConferenciaSaldo, contas: Marcada[], hoje: string): ContasTiradas {
  const antiga = (x: Marcada) => x.mes < hoje.slice(0, 7), um = contas.every((x) => antiga(x) && x.mes === contas[0].mes);
  return { mes: um ? contas[0].mes : "", nomes: contas.map((x) => (um || !antiga(x) ? x.nome : comMes(x))), saldo: s.saldo, em: diaLocal(s.em) };
}
const comMes = (x: Marcada) => `${x.nome} de ${monthName(x.mes).toLowerCase()}`;

/** As que acabaram de ser marcadas e não saíram do saldo: "Não tirei o aluguel de dezembro do saldo de R$ 800,00: …". */
export function fraseDoQueFicou(d: Doc, c: Computed, refs: string[], hoje: string): string {
  const s = d.saldos.at(-1), fora = (x: Marcada) => x.fora && refs.includes(x.ref), delas = marcadasNoSaldo(c, s).filter(fora), ganhos = ganhosNoSaldo(c, s).filter(fora);
  return !s ? "" : [delas.length && fraseDasQueFicaram(naFrase(s, delas, hoje)), ganhos.length && fraseDoQueNaoSomou(naFrase(s, ganhos, hoje))].filter(Boolean).join("\n\n");
}

/** "põe no saldo", "soma o salário no saldo", "pode colocar isso no saldo": o ganho que não somou, porque o dinheiro já estava lá. */
const POE = /^(?:(?:por favor|pode|entao|sim|ok),? )*(?:poe|por|bota|botar|coloca|colocar|soma|somar)(?: (?:isso|(?:[oa]s? )?(?!isso )([^?]+)))? (?:n?o|ao) saldo(?:,? por favor)?$/;
function lerPoeNoSaldo(frase: string, d: Doc, hoje: string): Extract<Intent, { kind: "tiraDoSaldo" }> | null {
  const m = POE.exec(fold(frase).replace(/\s+/g, " ").trim()), s = d.saldos.at(-1);
  if (!m || (m[1] && SO_VALOR.test(m[1])) || !s) return null;
  const ganhos: Marcada[] = ganhosNoSaldo(computeAll(datasetOf(d), hoje), s), fora = ganhos.filter((x) => x.fora), ditos = m[1] ? comONome(m[1], ganhos, hoje) : ganhos, dela = ditos.filter((x) => x.fora);
  const diz = (texto: string) => ({ kind: "tiraDoSaldo" as const, refs: [], diz: texto }), noSaldo = `saldo de ${money(s.saldo)}`;
  if (dela.length === 1 || (dela.length && !m[1] && dela.every((x) => x.nome === dela[0].nome))) return { kind: "tiraDoSaldo", refs: dela.map((x) => x.ref) };
  if (fora.length) return diz(`Não mexi no ${noSaldo}. O que não somou nele: ${quaisContas(naFrase(s, fora, hoje)).replace(/,$/, "")}. Se é isso, manda *põe ${oNomeDela(fora[0].nome)} no saldo*.`);
  return ditos.length ? diz(`${comMaiuscula(quaisContas(naFrase(s, ditos, hoje)))} já somou no ${noSaldo}. Não mexi em nada.`) : m[1] ? null : diz(`Não mexi no ${noSaldo}: nenhum ganho ficou de fora dele.`);
}

/** As contas da última "Não tirei … do saldo", desde o último saldo (e desde o modo teste, se ele abriu depois). null: não houve. */
function oferecidas(d: Doc, s: ConferenciaSaldo, contas: Marcada[]): Marcada[] | null {
  const ditas = d.conversa.filter((m) => m.de === "banqueiro" && m.at >= s.em && !antesDoTeste(d, m.at)).flatMap((m) => { const x = /Não tirei (.+?) do saldo de -?R\$[^:]*: o dinheiro já tinha saído quando você me mandou/.exec(m.texto); return x ? [[x[1], diaLocal(m.at)]] : []; });
  if (!ditas.length) return null;
  // a frase é escrita por naFrase, no dia em que foi dita: com o mês no fim, depois da vírgula, é de todas; e o nome maior vem antes ("a água da loja", "a água")
  const [dita, dia] = ditas.at(-1)!, fim = /, de ([a-zç]+),$/.exec(dita), nome = (x: Marcada) => oNomeDela(x.mes < dia.slice(0, 7) && !fim ? comMes(x) : x.nome);
  let resta = `, ${fim ? dita.slice(0, fim.index) : dita}, `;
  return [...contas].filter((x) => !fim || monthName(x.mes).toLowerCase() === fim[1]).sort((a, b) => nome(b).length - nome(a).length).filter((x) => {
    const acha = [", ", " e "].flatMap((ini) => [", ", " e "].map((dps) => ini + nome(x) + dps)).find((t) => resta.includes(t));
    if (acha) resta = resta.replace(acha, ", , ");
    return Boolean(acha);
  });
}

/** As contas pagas com o nome dito, com o mês dito ou não. O nome inteiro vale mais que um pedaço dele ("fatura", da "Fatura Nubank"). */
function comONome(dito: string, contas: Marcada[], hoje: string): Marcada[] {
  const p = palavras(dito), inteiro = contas.filter((x) => palavras(x.nome).join(" ") === p.join(" ")), mes = mesDito(dito, hoje);
  if (!p.length || inteiro.length) return inteiro;
  if (mes) return comONome(mes.nome, contas, hoje).filter((x) => x.mes === mes.key);
  return contas.filter((x) => p.every((q) => palavras(x.nome).includes(q)));
}

/** As outras contas deste mês e do que passou: as pagas, que o saldo já contou, e as que ainda estão em aberto. Os gastos do dia a dia não são conta. */
const asOutras = (c: Computed, contas: Marcada[], hoje: string): Marcada[] => c.months.filter((m) => m.key <= hoje.slice(0, 7)).slice(-2).flatMap((m) => [
  ...m.recorrentes.map((r) => ({ nome: r.recurring.conta, mes: m.key, ref: `rec:${r.recurring.id}:${m.key}`, fora: false, aberta: !r.pago })),
  ...m.avulsas.filter((b) => b.fatura || b.tipo !== "Variável").map((b) => ({ nome: b.conta, mes: m.key, ref: b.fatura ? `fatura:${m.key}${b.cartaoId && b.cartaoId !== "principal" ? `:${b.cartaoId}` : ""}` : `bill:${b.id}`, fora: false, aberta: !b.pago })),
]).filter((x) => !contas.some((y) => y.ref === x.ref));

/** O que fazer com a frase. null: não é uma destas, ou o nome não é de conta nenhuma e nada ficou de fora; segue como sempre. */
export function lerTiraDoSaldo(frase: string, d: Doc, hoje: string): Extract<Intent, { kind: "tiraDoSaldo" }> | null {
  const poe = lerPoeNoSaldo(frase, d, hoje);
  if (poe) return poe;
  const disse = d.conversa.filter((x) => x.de === "banqueiro").at(-1), perg = disse && !antesDoTeste(d, disse.at) ? /Tiro (.+?) do saldo ou das contas de todo mês\?/.exec(disse.texto) : null;
  // "do saldo", "das contas de todo mês" e "tira do saldo", respondendo à pergunta: é da conta de que ela fala
  if (perg && /^(?:(?:e|so|sim|ok|tira|tirar),? )*(?:d?as contas|d?a conta)(?: (?:de|do) todo mes| fixas?)?$/.test(frase.trim())) return { kind: "tiraDoSaldo", refs: [], diz: `Para tirar ${perg[1]} das contas de todo mês, manda *apaga a conta ${perg[1].replace(/^[oa]s? /i, "").toLowerCase()}*.` };
  if (perg && /^(?:(?:e|so|sim|ok|tira|tirar),? )*do saldo$/.test(frase.trim())) frase = `tira ${fold(perg[1])} do saldo`;
  const m = FRASE.exec(frase.replace(/\s+/g, " ").trim()), s = d.saldos.at(-1), so = !m && s && SEM_SALDO.exec(frase.trim());
  const ult = so && d.conversa.filter((x) => x.de === "banqueiro").at(-1);
  if (so && ult && /Não tirei .+ do saldo de|do saldo ou das contas de todo mês\?/.test(ult.texto) && !antesDoTeste(d, ult.at)) {
    const c = computeAll(datasetOf(d), hoje), dela = comONome(so[1], marcadasNoSaldo(c, s).filter((x) => x.fora), hoje)[0], n = dela && oNomeDela(dela.nome);
    // a fatura e a conta de um mês só não têm "todo mês" para apagar
    if (dela && !dela.ref.startsWith("rec:")) return { kind: "tiraDoSaldo", refs: [], diz: `Se é para tirar ${n} do saldo, manda *tira ${n} do saldo*.` };
    if (dela) return { kind: "tiraDoSaldo", refs: [], diz: `Tiro ${n} do saldo ou das contas de todo mês? Manda *tira ${n} do saldo* ou *apaga a conta ${dela.nome.toLowerCase()}*.` };
  }
  if (!m || (m[1] ? SO_VALOR.test(m[1]) : !s)) return null;
  const c = computeAll(datasetOf(d), hoje), contas: Marcada[] = marcadasNoSaldo(c, s), fora = contas.filter((x) => x.fora);
  const diz = (texto: string) => ({ kind: "tiraDoSaldo" as const, refs: [], diz: texto }), tira = (xs: Marcada[]) => ({ kind: "tiraDoSaldo" as const, refs: xs.map((x) => x.ref) });
  const delas = m[1] ? comONome(m[1], [...contas, ...asOutras(c, contas, hoje)], hoje) : [];
  if (!s) return delas.length ? diz("Não mexi em nada: você ainda não me mandou o saldo do banco.") : null;
  const noSaldo = `saldo de ${money(s.saldo)}`, repete = (x: Marcada) => fora.some((y) => y !== x && y.nome === x.nome), nenhuma = `Não mexi no ${noSaldo}: nenhuma conta ficou de fora dele.`;
  const oQueFicou = () => `O que não saiu dele: ${quaisContas(naFrase(s, fora, hoje)).replace(/,$/, "")}. Se é isso, manda *tira ${oNomeDela(repete(fora[0]) ? comMes(fora[0]) : fora[0].nome)} do saldo*.`;
  const jaSaiu = (xs: Marcada[]) => `${comMaiuscula(quaisContas(naFrase(s, xs, hoje)))} já ${xs.length > 1 ? "saíram" : "saiu"} do ${noSaldo}. Não mexi em nada.`;
  if (m[1]) {
    const ficou = delas.filter((x) => x.fora), pagas = delas.filter((x) => !x.aberta);
    // duas contas diferentes com esse pedaço de nome, ou a mesma em dois meses: ela diz qual
    if (ficou.length === 1 && delas.every((x) => x.nome === ficou[0].nome)) return tira(ficou);
    if (pagas.length && !ficou.length) return diz(jaSaiu(pagas));
    return fora.length ? diz(`Não mexi no ${noSaldo}. ${oQueFicou()}`) : delas.length ? diz(nenhuma) : null;
  }
  const oferta = oferecidas(d, s, contas), dela = oferta?.filter((x) => x.fora) ?? [];
  if (dela.length) return tira(dela);
  if (oferta?.length) return diz(`${jaSaiu(oferta)}${fora.length ? ` ${oQueFicou()}` : ""}`);
  if (fora.length === 1 && !antesDoTeste(d, s.em)) return tira(fora);
  return diz(fora.length ? `Não mexi no ${noSaldo}. ${oQueFicou()}` : contas.length ? jaSaiu(contas) : nenhuma);
}

/** Tira do último saldo as contas que tinham ficado de fora (ou soma nele os ganhos), uma vez só. O "desfazer" devolve só elas. */
export function tirarDoSaldo(d: Doc, c: Computed, refs: string[], hoje: string): { line: string; undo: UndoOp[]; quieto: string } | null {
  const s = d.saldos.at(-1), soma = refs.some((r) => r.startsWith("inc:")), delas: Marcada[] = (soma ? ganhosNoSaldo(c, s) : marcadasNoSaldo(c, s)).filter((x) => x.fora && refs.includes(x.ref));
  if (!s || !delas.length) return null;
  const era = Object.fromEntries(delas.map((x) => [x.ref, s.jaSem![x.ref]]));
  d.saldos = [...d.saldos.slice(0, -1), { ...s, jaSem: { ...s.jaSem, ...Object.fromEntries(Object.entries(era).map(([ref, v]) => [ref, -v])) } }];
  const x = naFrase(s, delas, hoje);
  return { line: soma ? fraseDoQueSomou(x) : fraseDasTiradas(x), undo: [{ op: "voltaNoSaldo", em: s.em, jaSem: era }], quieto: soma ? `somar ${quaisContas(x)} ao saldo de ${money(s.saldo)}` : `tirar ${quaisContas(x)} do saldo de ${money(s.saldo)}` };
}
