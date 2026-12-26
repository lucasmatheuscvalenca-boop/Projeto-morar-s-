// A frase que só se entende com o que veio antes ("outro de 18", "ele me devolveu 50", "aliás foi ontem") ou com o que já
// está anotado ("o aluguel aumentou 100"): vira a frase inteira, e quem lê é o leitor de sempre.
// Função pura (sem servidor), testada em tests/continuacao.test.ts.
import { abertos } from "./emprestimos";
import { parseValor } from "./money";
import type { Doc } from "./store";
import { quantoE } from "./quantoE";
import { bestMatch, fold } from "./text";

const RECENTE = 2 * 3600_000;
/** O que ela recebe, e não o que paga: quem lê é o ganho. */
const GANHO = /^(?:meu |minha )?(?:salario|pagamento|renda|vale|vr|va|aposentadoria|pensao|bolsa|adiantamento)\b/;
const emReais = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

/** A mesma frase, inteira. Null: já está inteira, ou não dá para saber. */
export function fraseInteira(texto: string, d: Pick<Doc, "bills" | "recurring" | "emprestimos">, agora: Date): string | null {
  const t = texto.replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  const f = fold(t);
  if (f.length !== t.length || f.length > 90 || /\n/.test(texto.trim())) return null;
  // "aliás foi ontem", "na verdade foi no débito"
  const correcao = t.match(/^(?:ali[aá]s|na verdade|ops|opa|ah|eita|pera(?:[ií])?|corrigindo|quer dizer)[,:]?\s+((?:foi|era)\s+(?:ontem|hoje|anteontem|(?:no\s+)?dia\s+\d{1,2}|n[oa]\s+(?:d[eé]bito|cr[eé]dito|cart[aã]o|pix|dinheiro|segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo)))$/i);
  if (correcao) return correcao[1];
  // "tenho 3 mil guardado posso comprar um celular de 2 mil?": falta a vírgula
  const semVirgula = f.match(/^(?:eu )?(?:ja )?tenho (?:uns )?(?:r\$ ?)?\d[\d.,]*(?: mil)?(?: reais)? (?:guardad[oa]s?|juntad[oa]s?|n[oa] (?:poupanca|reserva|caixinha)|de reserva)(?= (?:posso|da (?:pra|para)|consigo|vale a pena|compensa)\b)/);
  if (semVirgula) return `${t.slice(0, semVirgula[0].length)},${t.slice(semVirgula[0].length)}`;
  // "outro de 18", "mais um de 12", logo depois do uber de 25
  const outro = f.match(/^(?:e )?(?:(?:mais )?(?:um |uma )?outr[oa]|mais (?:um|uma))(?: igual)?(?:,| de| por| foi)? (?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?$/);
  if (outro) {
    const ult = [...d.bills].sort((a, b) => b.id - a.id).find((b) => !/^fatura\b/i.test(b.conta) && !b.repasse && (b.pago || b.noCartao) && b.origem !== "planilha");
    if (!ult?.createdAt || agora.getTime() - Date.parse(ult.createdAt) > RECENTE) return null;
    return `gastei ${outro[1]} com ${ult.conta.toLowerCase()}${ult.noCartao ? " no cartão" : ""}`;
  }
  // "ele me devolveu 50": de quem é o empréstimo em aberto
  const volta = f.match(/^(?:ele|ela)( ja)? (?:me )?(?:devolveu|pagou|passou)(?: (?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?| tudo| o que devia| de volta)?$/);
  if (volta) {
    const xs = abertos(d);
    const e = xs.length === 1 ? xs[0] : null;
    return e ? `${e.pessoa} me devolveu${volta[2] ? ` ${volta[2]}` : ""}` : null;
  }
  return mudouAConta(t, f, d.recurring, agora);
}

const MUDAR = "(?:aumentou|subiu|encareceu|baixou|abaixou|diminuiu|caiu|barateou|mudou|passou|reajustou|foi reajustad[oa]|(?:teve|sofreu) (?:um )?(?:aumento|reajuste))";
const EH = "(?:(?:eu )?(?:e|eh|ta|esta|ficou|fica|custa|virou|vai ser|passou a ser|foi (?:pra|para)|pago|to pagando|tou pagando|estou pagando))";
const VAI = "(?:(?:vai (?:subir |aumentar |passar |mudar |baixar |cair )?|sobe |aumenta |passa |muda |baixa |cai |reajusta )(?:pra|para)|passa a ser|vai passar a ser)";
const QUAL_MES = "(?:mes de )?((?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de 20\\d\\d)?|mes que vem|proximo mes|ano que vem|proximo ano)";
const DELA = "(?:(?:o|a|meu|minha|o meu|a minha) )?(?:(?:preco|valor) d[aeo] )?(?:conta d[aeo] )?";
const NOME = "([a-z][a-z ]{1,30}?)";
const QUANTO = String.raw`(?:de |em |por |uns )?(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?(?: (?:por|ao|todo) mes)?`;
const DE_AGORA: RegExp[] = [
  // "a internet aumentou, agora é 125", "o aluguel subiu de 1300 pra 1400", "aumentaram a internet pra 130"
  new RegExp(`^${DELA}${NOME} (?:ja )?${MUDAR}(?: de (?:preco|valor))?(?:[,. ]+(?:e )?agora(?: ${EH})?|[,. ]+(?:e )?${EH}) ${QUANTO}$`),
  new RegExp(String.raw`^${DELA}${NOME} (?:ja )?${MUDAR} de (?:r\$ ?)?[\d.,]+ (?:pra|para|a) ${QUANTO}$`),
  new RegExp(`^(?:aumentou|subiu|aumentaram|subiram|baixou|baixaram|abaixaram|reajustaram|reajustou|mudaram|mudou) ${DELA}${NOME}(?:[,. ]+(?:e )?agora(?: ${EH})?|[,. ]+(?:e )?${EH}| (?:pra|para)) ${QUANTO}$`),
  // "agora o aluguel custa 1520", "daqui pra frente a academia é 99"
  new RegExp(`^(?:agora|daqui (?:pra|para) (?:a )?frente|de agora em diante|a partir de agora|a partir d(?:esse|este) mes)[, ]+${DELA}${NOME} (?:${EH}|${VAI}|sai(?: por)?) ${QUANTO}$`),
];
/** "a partir de janeiro o aluguel é 1400", "mês que vem a internet vai pra 130", "o aluguel sobe pra 1400 em janeiro". */
const DE_OUTRO_MES: [RegExp, number, number, number][] = [
  [new RegExp(`^(?:ja )?a partir d[eo] ${QUAL_MES}[, ]+${DELA}${NOME} (?:${EH}|${VAI}|sera) ${QUANTO}$`), 1, 2, 3],
  [new RegExp(`^${DELA}${NOME} a partir d[eo] ${QUAL_MES}[, ]+(?:${EH}|${VAI}|sera) ${QUANTO}$`), 2, 1, 3],
  [new RegExp(`^${DELA}${NOME} (?:agora )?(?:${EH}|${VAI}|sera) ${QUANTO},? (?:ja )?a partir d[eo] ${QUAL_MES}$`), 3, 1, 2],
  [new RegExp(`^(?:(?:em|no) )?${QUAL_MES}[, ]+${DELA}${NOME} ${VAI} ${QUANTO}$`), 1, 2, 3],
  [new RegExp(`^${DELA}${NOME} ${VAI} ${QUANTO},? (?:(?:em|no|n?o) )?${QUAL_MES}$`), 3, 1, 2],
];
const NAO_E_CONTA = /^(?:(?:minha |meu )?(?:fatura|cartao|limite|teto|meta|saldo|livre|dolar|euro|minimo|salario minimo|total|conta|contas|parcela|prestacao)|(?:isso|isto|ele|ela|tudo|eu|nos|a gente)\b.*)$/;

/** "o aluguel aumentou 100", "a internet ficou mais barata, agora é 79": a conta de todo mês, com o valor novo. */
function mudouAConta(t: string, f: string, contas: Doc["recurring"], hoje: Date): string | null {
  const vivas = contas.filter((r) => r.parcelas == null && !r.fim);
  const daConta = (nome: string) => vivas.find((r) => fold(r.conta) === nome) ?? bestMatch(nome, vivas, (r) => r.conta);
  // o nome do cadastro, se quem lê a frase inteira sabe ler esse nome
  const chamar = (r: { conta: string }, dito: string) => (/^[a-z][a-z ]{1,40}$/.test(fold(r.conta)) ? r.conta : dito);
  for (const [re, iMes, iNome, iValor] of DE_OUTRO_MES) {
    const m = f.match(re);
    if (!m) continue;
    const nome = m[iNome], v = m[iValor], ano = Number(hoje.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 4));
    if (NAO_E_CONTA.test(nome) || GANHO.test(nome)) return null;
    const mes = /ano/.test(m[iMes]) ? `janeiro de ${ano + 1}` : m[iMes], conta = daConta(nome);
    return conta ? `${chamar(conta, nome)} agora é ${v} a partir de ${mes}` : null;
  }
  for (const re of DE_AGORA) {
    const m = f.match(re);
    if (!m || NAO_E_CONTA.test(m[1])) continue;
    if (GANHO.test(m[1])) return `meu ${m[1]} agora é ${m[2]}`;
    const conta = daConta(m[1]);
    if (conta) return `${chamar(conta, m[1])} agora é ${m[2]}`;
    // não é uma conta dela: diz quanto é, e quem lê isso pergunta em vez de anotar um gasto
    const i = f.indexOf(m[1]), solta = `${t.slice(i, i + m[1].length)} é ${m[2]}`;
    return quantoE(solta) ? solta : null;
  }
  const N = String.raw`(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)`;
  const agora = f.match(new RegExp(String.raw`^(?:o |a )?(?:meu |minha )?([a-z][a-z ]{1,30}?) (?:ficou|ta|esta|veio) mais (?:barat[oa]|car[oa])[, ]+(?:e )?(?:agora )?(?:e|ta|esta|ficou|custa|vai ser|foi (?:pra|para))(?: de| em| por)? ${N}(?: reais)?(?: por mes)?$`));
  const delta = agora ? null : f.match(new RegExp(String.raw`^(?:o |a )?(?:meu |minha )?([a-z][a-z ]{1,30}?) (?:ja )?(aumentou|subiu|encareceu|baixou|abaixou|diminuiu|caiu|barateou)(?: em| mais)? ${N}(?:(%| por cento)| reais)?$`));
  const m = agora ?? delta;
  if (!m) return null;
  const conta = daConta(m[1]);
  if (!conta) return null;
  if (agora) return `${conta.conta} agora é ${agora[2]}`;
  const v = parseValor(delta![3]) ?? 0, sobe = /^(?:aumentou|subiu|encareceu)$/.test(delta![2]);
  // "o aluguel aumentou 1.400" é o valor novo ou a diferença? Só a diferença pequena é certa
  const soma = delta![4] ? (conta.valor * v) / 100 : v;
  if (!(soma > 0) || soma > conta.valor * 0.6) return null;
  return `${conta.conta} agora é ${emReais(conta.valor + (sobe ? soma : -soma))}`;
}
