// A frase que só se entende com o que veio antes ("outro de 18", "ele me devolveu 50", "aliás foi ontem") ou com o que já
// está anotado ("o aluguel aumentou 100"): vira a frase inteira, e quem lê é o leitor de sempre.
// Função pura (sem servidor), testada em tests/continuacao.test.ts.
import { abertos } from "./emprestimos";
import { money, parseValor } from "./money";
import type { Doc } from "./store";
import { addMonths, monthDiff, monthName } from "./dates";
import { eOutraConta, nomeDito } from "./mesmaConta";
import { quantoE } from "./quantoE";
import { bestMatch, capitalize, fold } from "./text";

const RECENTE = 2 * 3600_000;
/** O que ela recebe, e não o que paga: quem lê é o ganho. */
const GANHO = /^(?:meu |minha )?(?:salario|pagamento|renda|vale|vr|va|aposentadoria|pensao|bolsa|adiantamento)\b/;
const diaDe = (agora: Date) => agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const emReais = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

/** A mesma frase, inteira. Null: já está inteira, ou não dá para saber. */
export function fraseInteira(texto: string, d: Pick<Doc, "bills" | "recurring" | "emprestimos">, agora: Date, hoje = diaDe(agora)): string | null {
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
  const r = mudouAConta(t, f, d.recurring, hoje);
  return typeof r === "string" ? r : null;
}

const MUDAR = "(?:aumentou|subiu|encareceu|baixou|abaixou|diminuiu|caiu|barateou|mudou|passou|reajustou|foi reajustad[oa]|(?:teve|sofreu) (?:um )?(?:aumento|reajuste))";
const EH = "(?:(?:eu )?(?:e|eh|ta|esta|ficou|fica|custa|virou|vai ser|passou a ser|foi (?:pra|para)|pago|to pagando|tou pagando|estou pagando))";
const VAI = "(?:(?:vai (?:subir |aumentar |passar |mudar |baixar |cair )?|sobe |aumenta |passa |muda |baixa |cai |reajusta )(?:pra|para)|passa a ser|vai passar a ser)";
const QUAL_MES = "(?:mes de )?((?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de 20\\d\\d)?|mes que vem|proximo mes|ano que vem|proximo ano)";
/** "em janeiro o aluguel é 1400", "mês que vem a escola vai ser 900": sem o "a partir de", só o que está por vir. */
const SERA = `(?:${VAI}|e|eh|sera|custa|fica|vai (?:ser|custar|ficar|estar))`;
const DELA = "(?:(?:o|a|meu|minha|o meu|a minha) )?(?:(?:preco|valor) d[aeo] )?(?:conta d[aeo] )?";
const NOME = "([a-z][a-z ]{1,30}?)";
const QUANTO = String.raw`(?:de |em |por |uns )?(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?(?: (?:por|ao|todo) mes)?`;
const DE_AGORA: RegExp[] = [
  // "a internet aumentou, agora é 125", "o aluguel subiu de 1300 pra 1400", "aumentaram a internet pra 130"
  new RegExp(`^${DELA}${NOME} (?:ja )?${MUDAR}(?: de (?:preco|valor))?(?:[,. ]+(?:e )?agora(?: ${EH})?|[,. ]+(?:e )?${EH}) ${QUANTO}$`),
  new RegExp(String.raw`^${DELA}${NOME} (?:ja )?${MUDAR} de (?:r\$ ?)?[\d.,]+ (?:pra|para|a) ${QUANTO}$`),
  new RegExp(`^${DELA}${NOME} (?:aumentou|subiu|baixou|abaixou|diminuiu|caiu|mudou|passou) (?:pra|para) ${QUANTO}$`),
  new RegExp(`^(?:aumentou|subiu|aumentaram|subiram|baixou|baixaram|abaixaram|reajustaram|reajustou|mudaram|mudou) ${DELA}${NOME}(?:[,. ]+(?:e )?agora(?: ${EH})?|[,. ]+(?:e )?${EH}| (?:pra|para)) ${QUANTO}$`),
  // "agora o aluguel custa 1520", "daqui pra frente a academia é 99"
  new RegExp(`^(?:agora|daqui (?:pra|para) (?:a )?frente|de agora em diante|a partir de agora|a partir d(?:esse|este) mes)[, ]+${DELA}${NOME} (?:${EH}|${VAI}|sai(?: por)?) ${QUANTO}$`),
];
/** "agora pago 1420 de aluguel": o valor vem antes do nome. */
const PAGO_AGORA = new RegExp(`^(?:agora|daqui (?:pra|para) (?:a )?frente) (?:eu )?(?:pago|vou pagar|to pagando|tou pagando|estou pagando) ${QUANTO} (?:de|d[ao]|n[ao]|pel[ao]) ${DELA}${NOME}$`);
/** "aumento no aluguel, 1420". */
const TEVE_AUMENTO = new RegExp(`^(?:teve |houve |deu |veio )?(?:um )?(?:aumento|reajuste) (?:n|d)[ao] ${NOME}[, ]+(?:agora |foi |ficou |vai )?(?:e |pra |para |em )?${QUANTO}$`);
/** "a partir do dia 20 a internet é 130". */
const DO_DIA = new RegExp(`^(?:ja )?a partir d[eo] dia \\d{1,2}[, ]+${DELA}${NOME} (?:${EH}|${SERA}) ${QUANTO}$`);
/** "a partir de janeiro o aluguel é 1400", "mês que vem a internet é 130", "o aluguel sobe pra 1400 em janeiro". O último: disse "a partir de"? */
const DE_OUTRO_MES: [RegExp, number, number, number, boolean][] = [
  [new RegExp(`^(?:ja )?a partir d[eo] ${QUAL_MES}[, ]+${DELA}${NOME} (?:${EH}|${SERA}) ${QUANTO}$`), 1, 2, 3, true],
  [new RegExp(`^${DELA}${NOME} a partir d[eo] ${QUAL_MES}[, ]+(?:${EH}|${SERA}) ${QUANTO}$`), 2, 1, 3, true],
  [new RegExp(`^${DELA}${NOME} (?:agora )?(?:${EH}|${SERA}) ${QUANTO},? (?:ja )?a partir d[eo] ${QUAL_MES}$`), 3, 1, 2, true],
  [new RegExp(`^(?:(?:em|no|n?o) )?${QUAL_MES}[, ]+${DELA}${NOME} ${SERA} ${QUANTO}$`), 1, 2, 3, false],
  [new RegExp(`^${DELA}${NOME} (?:em |no |n?o )?${QUAL_MES}[, ]+${SERA} ${QUANTO}$`), 2, 1, 3, false],
  [new RegExp(`^${DELA}${NOME} ${SERA} ${QUANTO},? (?:(?:em|no|n?o) )?${QUAL_MES}$`), 3, 1, 2, false],
];
const NAO_E_CONTA = /^(?:(?:minha |meu )?(?:fatura|cartao|limite|teto|meta|livre|minimo|salario minimo|total|conta|contas)|(?:isso|isto|ele|ela|eles|elas|tudo|eu|nos|a gente|dia|hora|preco|valor|partir|comecar|depois|antes|mais|menos|agora|ja|so|ate|com|sem|que|quem|se|quando|quanto|qual|nao|nem|em|no|na|de|do|da|para|pra|por|e|eh|hoje|ontem|amanha)\b.*)$/;
const COTACAO = /^(?:dolar|euro|bitcoin|ouro|selic|cdi|inflacao|ipca)$/;
const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export interface PerguntaDaMudanca { texto: string; botoes: { texto: string; titulo: string }[] }
const DEIXA = { texto: "deixa como está", titulo: "Só comentei" };

/** A conta que mudou é parecida com uma dela ("o aluguel do carro"), ou ainda não está aqui: pergunta, com as respostas em botão. */
export function perguntaDaMudanca(texto: string, d: Pick<Doc, "recurring">, hoje: string): PerguntaDaMudanca | null {
  const t = texto.replace(/\s+/g, " ").trim().replace(/[.!]+$/, ""), f = fold(t);
  if (f.length !== t.length || f.length > 90 || /\n|\?/.test(texto.trim())) return null;
  const r = mudouAConta(t, f, d.recurring, hoje);
  return r && typeof r === "object" ? r : null;
}

/** "o aluguel aumentou 100", "a internet ficou mais barata, agora é 79": a conta de todo mês, com o valor novo. */
function mudouAConta(tudo: string, dobrado: string, contas: Doc["recurring"], hoje: string): string | PerguntaDaMudanca | null {
  // "…porque negociei": o motivo não muda a conta
  const f = dobrado.replace(/,? (?:porque|pq|pois|por causa d[aeo]) .*$/, ""), t = tudo.slice(0, f.length);
  const vivas = contas.filter((r) => !r.fim);
  const fixas = vivas.filter((r) => r.parcelas == null);
  const daConta = (nome: string) => fixas.find((r) => fold(r.conta) === nome) ?? bestMatch(nome, fixas, (r) => r.conta);
  // o nome do cadastro, se quem lê a frase inteira sabe ler esse nome
  const chamar = (r: { conta: string }, dito: string) => (/^[a-z][a-z ]{1,40}$/.test(fold(r.conta)) ? r.conta : dito);
  /** o nome como ela escreveu, com os acentos */
  const comAcento = (nome: string) => { const i = f.indexOf(nome); return i < 0 ? nome : t.slice(i, i + nome.length); };
  const escrito = (nome: string) => { const i = f.indexOf(nome); return nomeDito(i < 0 ? nome : t.slice(i, i + nome.length)); };
  const reais = (v: string) => money(parseValor(v) ?? 0);
  /** o "aluguel do carro" é o Aluguel? `quando`: " a partir de janeiro" */
  const qual = (nome: string, conta: Doc["recurring"][number], v: string, quando = ""): PerguntaDaMudanca => ({
    texto: `*${capitalize(escrito(nome))}* é a sua conta *${conta.conta}* (${money(conta.valor)}) ou é outra? Ainda não mudei nada.`,
    botoes: [{ texto: `${conta.conta.toLowerCase()} agora é ${v}${quando}`, titulo: "É essa conta" }, { texto: `${escrito(nome)} ${v} todo mês${quando}`, titulo: "É outra conta" }, DEIXA],
  });
  /** a conta que ainda não está aqui */
  const nova = (nome: string, v: string, quando = "", mes = ""): PerguntaDaMudanca => ({
    texto: `*${capitalize(escrito(nome))}*, ${reais(v)}${quando}: não achei nas suas contas. É de todo mês, ou só desta vez? Ainda não anotei nada.`,
    botoes: [{ texto: `${escrito(nome)} ${v} todo mês${quando}`, titulo: "Todo mês" }, mes ? { texto: `vou pagar ${v} de ${escrito(nome)} em ${mes}`, titulo: "Só desta vez" } : { texto: `gastei ${v} com ${escrito(nome)}`, titulo: "Já gastei" }, DEIXA],
  });
  const esteMes = hoje.slice(0, 7);
  for (const [re, iMes, iNome, iValor, daliEmDiante] of DE_OUTRO_MES) {
    const m = f.match(re);
    if (!m) continue;
    const nome = m[iNome], v = m[iValor], dito = m[iMes];
    if (NAO_E_CONTA.test(nome) || COTACAO.test(nome)) return null;
    const ano = dito.match(/20\d\d/)?.[0], n = MESES.indexOf(dito.replace(/ de 20\d\d$/, ""));
    let chave = /ano/.test(dito) ? `${Number(esteMes.slice(0, 4)) + 1}-01` : n < 0 ? addMonths(esteMes, 1) : `${ano ?? esteMes.slice(0, 4)}-${String(n + 1).padStart(2, "0")}`;
    if (!ano && chave < esteMes) chave = addMonths(chave, 12);
    const falta = monthDiff(esteMes, chave), nomeMes = monthName(chave).toLowerCase();
    // "a partir de novembro", dito em dezembro, é de novembro para cá: já vale. E "em novembro a luz é 200" não diz de quando em diante
    const jaPassou = !ano && !/ano/.test(dito) && falta > 6;
    if (jaPassou && !daliEmDiante) {
      const c = daConta(nome);
      return c && !eOutraConta(nome, c.conta) ? { texto: `*${c.conta}*, ${reais(v)}: é o valor de agora em diante? Ainda não mudei nada.`, botoes: [{ texto: `${c.conta.toLowerCase()} agora é ${v}`, titulo: "Sim, daqui pra frente" }, DEIXA] } : null;
    }
    if (falta < 0) return null;
    const quando = falta === 0 || jaPassou ? "" : ` a partir de ${nomeMes}${/ano/.test(dito) || ano ? ` de ${chave.slice(0, 4)}` : ""}`;
    if (GANHO.test(nome)) return `meu ${comAcento(nome)} agora é ${v}${quando}`;
    const conta = daConta(nome);
    // "em dezembro a luz é 200", dito em dezembro: é o valor deste mês
    if (conta && !eOutraConta(nome, conta.conta)) return falta === 0 && !daliEmDiante ? `${chamar(conta, nome)} é ${v}` : `${chamar(conta, nome)} agora é ${v}${quando}`;
    if (conta) return qual(nome, conta, v, quando);
    return falta === 0 ? null : nova(nome, v, quando, quando ? nomeMes : "");
  }
  const doDia = f.match(DO_DIA);
  if (doDia && !NAO_E_CONTA.test(doDia[1]) && !GANHO.test(doDia[1])) {
    const c = daConta(doDia[1]), v = doDia[2], prox = monthName(addMonths(esteMes, 1)).toLowerCase();
    if (!c) return nova(doDia[1], v);
    if (eOutraConta(doDia[1], c.conta)) return qual(doDia[1], c, v);
    return { texto: `*${c.conta}* muda para *${reais(v)}* já na conta deste mês, ou só na de ${prox}?`, botoes: [{ texto: `${c.conta.toLowerCase()} agora é ${v}`, titulo: "Já neste mês" }, { texto: `${c.conta.toLowerCase()} agora é ${v} a partir de ${prox}`, titulo: `Só em ${prox}` }, { texto: "deixa como está", titulo: "Deixa como está" }] };
  }
  const pago = f.match(PAGO_AGORA), teve = f.match(TEVE_AUMENTO);
  const ditas: [string, string][] = [];
  if (pago) ditas.push([pago[2], pago[1]]);
  if (teve) {
    // "aumento no aluguel, 100" é a diferença, e não o valor novo
    const c = daConta(teve[1]), v = parseValor(teve[2]) ?? 0;
    if (c && v > c.valor * 0.7) ditas.push([teve[1], teve[2]]);
  }
  for (const re of DE_AGORA) { const m = f.match(re); if (m && !NAO_E_CONTA.test(m[1])) { ditas.push([m[1], m[2]]); break; } }
  if (ditas.length) {
    const [nome, v] = ditas[0];
    if (NAO_E_CONTA.test(nome)) return null;
    if (/^saldo\b/.test(nome)) return `meu saldo é ${v}`;
    if (GANHO.test(nome)) return `meu ${comAcento(nome)} agora é ${v}`;
    if (COTACAO.test(nome)) return { texto: "Entendi, é a cotação: não anotei nada. Se quer saber se uma compra cabe, me diga o que é e quanto custa.", botoes: [] };
    const conta = daConta(nome);
    if (conta) return eOutraConta(nome, conta.conta) ? qual(nome, conta, v) : `${chamar(conta, nome)} agora é ${v}`;
    // a conta parcelada ("a parcela do carro"): o valor de cada parcela
    const parcelada = bestMatch(nome, vivas.filter((r) => r.parcelas != null), (r) => r.conta);
    if (parcelada) return { texto: `*${parcelada.conta}* está com ${money(parcelada.valor)} por mês, em parcelas. Para mudar o valor de cada uma para *${reais(v)}*, abra ⋯ → Contas fixas e toque nela. Ainda não mudei nada.`, botoes: [] };
    // não é uma conta dela: diz quanto é, e quem lê isso pergunta em vez de anotar um gasto
    const i = f.indexOf(nome), solta = `${t.slice(i, i + nome.length)} é ${v}`;
    return quantoE(solta) ? solta : nova(nome, v);
  }
  const N = String.raw`(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)`;
  const agora = f.match(new RegExp(String.raw`^(?:o |a )?(?:meu |minha )?([a-z][a-z ]{1,30}?) (?:ficou|ta|esta|veio) mais (?:barat[oa]|car[oa])[, ]+(?:e )?(?:agora )?(?:e|ta|esta|ficou|custa|vai ser|foi (?:pra|para))(?: de| em| por)? ${N}(?: reais)?(?: por mes)?$`));
  const delta = agora ? null : f.match(new RegExp(String.raw`^(?:o |a )?(?:meu |minha )?([a-z][a-z ]{1,30}?) (?:ja )?(aumentou|subiu|encareceu|baixou|abaixou|diminuiu|caiu|barateou)(?: em| mais)? ${N}(?:(%| por cento)| reais)?$`));
  const m = agora ?? delta;
  if (!m) return null;
  const conta = daConta(m[1]);
  if (!conta) return null;
  if (eOutraConta(m[1], conta.conta)) return agora ? qual(m[1], conta, agora[2]) : {
    texto: `*${capitalize(escrito(m[1]))}* é a sua conta *${conta.conta}* (${money(conta.valor)}) ou é outra? Ainda não mudei nada.`,
    botoes: [{ texto: f.replace(m[1], fold(conta.conta)), titulo: "É essa conta" }, { texto: "deixa como está", titulo: "É outra" }],
  };
  if (agora) return `${conta.conta} agora é ${agora[2]}`;
  const v = parseValor(delta![3]) ?? 0, sobe = /^(?:aumentou|subiu|encareceu)$/.test(delta![2]);
  // "o aluguel aumentou 1.400" é o valor novo ou a diferença? Só a diferença pequena é certa
  const soma = delta![4] ? (conta.valor * v) / 100 : v;
  if (!(soma > 0) || soma > conta.valor * 0.6) return null;
  return `${conta.conta} agora é ${emReais(conta.valor + (sobe ? soma : -soma))}`;
}
