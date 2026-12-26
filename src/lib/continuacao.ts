// A frase que só se entende com o que veio antes ("outro de 18", "ele me devolveu 50", "aliás foi ontem") ou com o que já
// está anotado ("o aluguel aumentou 100"): vira a frase inteira, e quem lê é o leitor de sempre.
// Função pura (sem servidor), testada em tests/continuacao.test.ts.
import { abertos } from "./emprestimos";
import { parseValor } from "./money";
import type { Doc } from "./store";
import { bestMatch, fold } from "./text";

const RECENTE = 2 * 3600_000;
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
  return mudouAConta(t, f, d.recurring);
}

/** "o aluguel aumentou 100", "a internet ficou mais barata, agora é 79": a conta de todo mês, com o valor novo. */
function mudouAConta(t: string, f: string, contas: Doc["recurring"]): string | null {
  const N = String.raw`(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)`;
  const agora = f.match(new RegExp(String.raw`^(?:o |a )?(?:meu |minha )?([a-z][a-z ]{1,30}?) (?:ficou|ta|esta|veio) mais (?:barat[oa]|car[oa])[, ]+(?:e )?(?:agora )?(?:e|ta|esta|ficou|custa|vai ser|foi (?:pra|para))(?: de| em| por)? ${N}(?: reais)?(?: por mes)?$`));
  const delta = agora ? null : f.match(new RegExp(String.raw`^(?:o |a )?(?:meu |minha )?([a-z][a-z ]{1,30}?) (?:ja )?(aumentou|subiu|encareceu|baixou|abaixou|diminuiu|caiu|barateou)(?: em| mais)? ${N}(?:(%| por cento)| reais)?$`));
  const m = agora ?? delta;
  if (!m) return null;
  const vivas = contas.filter((r) => r.parcelas == null && !r.fim);
  const conta = vivas.find((r) => fold(r.conta) === m[1]) ?? bestMatch(m[1], vivas, (r) => r.conta);
  if (!conta) return null;
  if (agora) return `${conta.conta} agora é ${agora[2]}`;
  const v = parseValor(delta![3]) ?? 0, sobe = /^(?:aumentou|subiu|encareceu)$/.test(delta![2]);
  // "o aluguel aumentou 1.400" é o valor novo ou a diferença? Só a diferença pequena é certa
  const soma = delta![4] ? (conta.valor * v) / 100 : v;
  if (!(soma > 0) || soma > conta.valor * 0.6) return null;
  return `${conta.conta} agora é ${emReais(conta.valor + (sobe ? soma : -soma))}`;
}
