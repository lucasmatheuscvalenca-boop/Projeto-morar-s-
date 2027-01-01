// Jeitos de falar que o app resolve na hora, sem depender de ninguém: o que ela já tem guardado, quanto vendeu, a conta
// que paga todo mês, o gasto sem valor, o acerto do que acabou de anotar. Só o que está claro; o resto segue adiante.
// Funções puras, testadas em tests/frases-do-dia.test.ts.
import { fold } from "./text";
import { parseValor } from "./money";
import type { Intent } from "./parser";

const N = String.raw`(?:r\$ ?)?(\d[\d.,]*)( ?(?:mil|k)\b)?(?: reais| conto| contos)?`;
const valor = (a: string, mil?: string): number | null => {
  const v = parseValor(a.replace(/[.,]+$/, ""));
  return v == null ? null : Math.round(v * (mil ? 1000 : 1) * 100) / 100;
};
const limpa = (t: string) => fold(t ?? "").replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "tenho 900 guardado na poupança": é o que ela já tinha, não um dinheiro guardado agora. */
export function guardadoDito(texto: string): { valor: number; onde: string } | null {
  const m = limpa(texto).match(new RegExp(String.raw`^(?:(?:oi|eu|olha|ah|e|hoje|mas)[ ,]+)*(?:eu )?(?:ja )?(?:tenho|to com|estou com|tem) (?:uns |umas |mais ou menos )?${N},? (?:ja )?(?:(?:guardad|juntad|aplicad|investid|separad)[oa]s?(?: (?:na|no|em|numa|num) (?:minha |meu |uma |um )?([a-z][a-z ]{2,24}))?|(?:na|no|em|de) (?:minha |meu |uma |um )?(poupanca|reserva|caixinha|cofrinho|porquinho|cdb|tesouro|investimento|investimentos|cofre)(?: [a-z]{2,15}){0,2})$`));
  const v = m ? valor(m[1], m[2]) : null;
  return m && v && v >= 10 ? { valor: v, onde: (m[3] ?? m[4] ?? "").trim() } : null;
}

/** "vendi 8 mil esse mês": sem dizer o que foi vendido. Para quem recebe comissão, é o total de vendas ou o que caiu? */
export function vendasDoPeriodo(texto: string): number | null {
  const m = limpa(texto).match(new RegExp(String.raw`^(?:(?:oi|eu|ja|hoje|olha)[ ,]+)*vendi (?:uns |umas |quase |mais de )?${N}(?: (?:em vendas|no total|ao todo|(?:n?esse|n?este|no) mes|hoje|(?:n?essa|n?esta|na) semana|ate agora))*$`));
  const v = m ? valor(m[1], m[2]) : null;
  return v && v >= 10 ? v : null;
}

/** "gastei um dinheirão hoje", "torrei uma grana no shopping": gastou, e falta dizer quanto. */
export function gastoSemValor(texto: string): boolean {
  const f = limpa(texto);
  return !/\d|\?/.test(f) && f.length < 80 && /^(?:(?:oi|eu|ja|hoje|ontem|nossa|eita|ai|acho que)[ ,]+)*(?:gastei|torrei|deixei|estourei) (?:um |uma )?(?:dinheirao|dinheirama|grana|grana preta|nota|nota preta|fortuna|absurdo|monte|bocado|dinheiro|horrores|muito|demais|bastante|mais do que devia|mais do que podia|alem da conta)\b/.test(f);
}

const CONTA = String.raw`([a-z][a-z ]{1,28}?)`;
/** "pago 250 de escola dia 20", "pago 800 de aluguel dia 20 e 120 de internet dia 25": contas de todo mês. */
export function contasQuePago(texto: string): Intent[] | null {
  const orig = (texto ?? "").replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  const f = fold(orig);
  if (f.length !== orig.length || !/^(?:(?:eu|e|todo mes|todo mes eu)[ ,]+)*(?:pago|pagamos)\b/.test(f) || /\?|\b(?:hoje|ontem|amanha|n?esse mes|n?este mes|se|que|quem|quando|nao|ele|ela)\b/.test(f)) return null;
  const partes = orig.replace(/^(?:(?:eu|e|todo m[eê]s|todo m[eê]s eu)[ ,]+)*(?:pago|pagamos)\s+/i, "").split(/\s*(?:,|;)\s*(?:e\s+)?|\s+e\s+(?=(?:pago\s+)?(?:r\$ ?)?\d|(?:o |a )?[a-zà-ú ]{2,25} (?:r\$ ?)?\d)/i).map((p) => p.replace(/^pago\s+/i, "").trim()).filter(Boolean);
  const out: Intent[] = [];
  for (const p of partes) {
    const x = fold(p);
    const quando = String.raw`(?:(?: (?:no|todo|cada|sempre no))? dia (\d{1,2})| todo mes| por mes| ao mes| mensal)+`;
    const a = x.match(new RegExp(String.raw`^${N} (?:de|do|da|dos|das|pel[oa]|com|n[oa]) ${CONTA}${quando}$`));
    const b = a ? null : x.match(new RegExp(String.raw`^(?:o |a |de )?${CONTA} (?:de )?${N}${quando}$`));
    const v = a ? valor(a[1], a[2]) : b ? valor(b[2], b[3]) : null;
    const nome = a?.[3] ?? b?.[1], dia = Number(a?.[4] ?? b?.[4] ?? 0);
    if (!v || !nome || dia > 31) return null;
    const i = x.indexOf(nome);
    out.push({ kind: "contaFixa", conta: maiuscula(p.slice(i, i + nome.length).trim()), valor: v, dia: dia || null, parcelas: null } as Intent);
  }
  return out.length ? out : null;
}

/** Logo depois de anotar um gasto: "foi no pix", "não, foi à vista" (o jeito de pagar), "no mercado" (onde foi). */
export function acertoDoUltimo(texto: string): { forma: "pix" | "debito" | "dinheiro" | "avista" } | { onde: string } | null {
  const orig = (texto ?? "").replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  const f = fold(orig);
  if (f.length > 45 || /\d|\?/.test(f)) return null;
  const forma = f.match(/^(?:(?:nao|ah|e|opa|na verdade|foi mal|desculpa)[ ,]+)*(?:(?:foi|paguei|era|passei) )?(?:tudo )?(?:(?:no|em|com|de|pelo|por) )?(pix|debito|dinheiro|especie|a vista|avista)$/);
  if (forma) return { forma: forma[1] === "pix" ? "pix" : forma[1] === "debito" ? "debito" : /vista/.test(forma[1]) ? "avista" : "dinheiro" };
  const onde = f.match(/^(?:(?:foi|era|ah|e)[ ,]+)*(?:no|na|nos|nas|com|de|em|pro|pra) (?:o |a )?([a-z][a-z ]{2,24})$/);
  if (!onde || /\b(?:cartao|credito|conta|mes|semana|vezes|hoje|ontem|dia|verdade|outro|outra|eu|voce|isso|que|nada|nao|banco)\b/.test(onde[1])) return null;
  const i = f.lastIndexOf(onde[1]);
  return { onde: maiuscula(f.length === orig.length ? orig.slice(i, i + onde[1].length) : onde[1]) };
}

/**
 * "Errado! foi ontem", "não foi isso, foi 38": a queixa do começo não é nome de gasto (virava o gasto "Foi isso,", de 38). Sem ela sobra o "não, foi 38",
 * que o app já lê como acerto do que acabou de anotar. Null: não tem queixa, ou o que vem depois não é um acerto (e a mensagem segue como veio).
 */
export function semQueixa(texto: string): string | null {
  const t = (texto ?? "").trim(), f = fold(t);
  if (t.length > 160 || f.length !== t.length || /[\n?]/.test(t)) return null;
  const q = f.match(/^(?:(?:nao|opa|ei|ih|ah|epa)[ ,.!]+){0,3}(?:(?:isso |ai )?(?:(?:ta|esta|ficou|saiu) )?errad[oa]|(?:voce|vc|ce) (?:errou|se enganou|(?:anotou|entendeu|colocou|botou) errado)|errou|(?:nao|n) (?:e|eh|foi|era) (?:bem )?(?:isso|assim)(?: (?:nao|ai))?)(?: ?[,.!:;]+ ?| )/);
  const resto = q ? t.slice(q[0].length).trim() : "", r = fold(resto);
  const acerta = /^(?!(?:que|quanto|quem|como|quando|qual|por|porque)\b)(?:(?:na verdade|o certo)[ ,]+)?(?:(?:nao )?(?:foi|foram|era|eram|e|eh|sao|custou|deu|no|em) \S|(?:paguei|passei) (?:(?:(?:no|pelo|com o|em|de) (?:meu )?(?:cartao|credito|debito|pix|dinheiro|especie|\d)|ontem|anteontem|(?:no )?dia \d))|(?:r\$ ?)?\d|(?:(?:o|a|os|as|meu|minha) )?[a-z][a-z ]{1,30}? (?:foi|foram|era|eram|custou|deu) )/;
  // "errado, paguei 38", "errado, deu 38": é o valor. "Errado, paguei a luz no cartão" já vale sozinho, e o "não, " na frente fazia o cartão se perder.
  // Com nome e valor ("não foi isso, gastei 50 no uber") não é acerto: segue como veio, e não vira o gasto "Não e no uber"
  const so = r.match(/^(?:paguei|gastei|custou|deu) (?:r\$ ?)?(\d+(?:\.\d{3})*(?:,\d{1,2})?)(?: reais)?[.!]*$/);
  if (so) return `não, foi ${so[1]}`;
  if (/^(?:paguei|passei) (?:o|a|os|as|meu|minha) [^\d]+$/.test(r)) return resto;
  // "errado! apaga isso": o pedido já vale sozinho
  return /^(?:nao|apag\w+|desfa\w+|tira|exclui|cancela)\b/.test(r) ? resto : acerta.test(r) ? `não, ${resto}` : null;
}
/** "(Não,) o almoço foi no crédito", "passei o uber de 25 no pix": o nome do gasto (e o valor, se ela disse) e o que acertar nele, como se fosse o último. `novo`: horas depois, "paguei o uber de 25 no cartão" é a corrida da volta, e não um acerto. */
export function acertoDoCitado(texto: string): { nome: string; valor: number | null; acerto: string; novo: boolean } | null {
  const f = limpa(texto).replace(/^(?:(?:nao|ah|opa|ops|mas|na verdade)[ ,]+)+/, "");
  if (f.length > 80 || f.includes("?")) return null;
  const COMO = String.raw`((?:no|pelo|com o|em|com|de) (?:meu )?(?:pix|debito|dinheiro|especie|cartao|credito|\d{1,2} ?(?:x|vezes))\b.*)`, NOME = String.raw`(?:(?:o|a|os|as|meu|minha|esse|essa|aquele|aquela) )?([a-z][a-z ]{1,30}?)(?: de (?:r\$ ?)?(\d+(?:,\d{1,2})?)(?: reais)?)?`;
  const m = f.match(new RegExp(`^${NOME} (?:eu )?(?:foi|foram|passei|paguei) ${COMO}$`)) ?? f.match(new RegExp(`^(?:eu )?(?:passei|paguei) ${NOME} ${COMO}$`));
  return m && { nome: m[1], valor: m[2] ? Number(m[2].replace(",", ".")) : null, acerto: `foi ${m[3]}`, novo: /\b(?:passei|paguei) /.test(f) && !/^(?:nao|na verdade|mas)\b/.test(limpa(texto)) };
}

/** "apaga isso", "apaga", "tira isso", "exclui": desfaz o último. */
export const apagaOUltimo = (texto: string): boolean => /^(?:(?:nao|ah|opa|por favor)[ ,]+)*(?:apaga|apague|apagar|exclui|excluir|tira|remove|deleta|deletar)(?: (?:isso|esse|essa|este|esta|ai|esse ai|isso ai|esse gasto|esse ultimo|por favor|pf|pfv))*$/.test(limpa(texto));

/** "meu benefício mudou pro dia 10", sem nenhum benefício guardado: a renda e o dia. O que falta é o valor. */
export function rendaNovaNoDia(texto: string): { nome: string; dia: number } | null {
  const m = limpa(texto).match(/^(?:(?:o|a|meu|minha|agora) )*(beneficio|salario|pagamento|aposentadoria|pensao|bolsa familia|bolsa|auxilio|vale|adiantamento)(?: (?:agora|mudou|passou|vai ser|vai cair|cai|foi|esta|ta|ser|e|eh|vem))+ (?:(?:pro|pra o|para o|pra|para|no|todo|a ser no)(?: todo)? )?dia (\d{1,2})$/);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 31) return null;
  const NOMES: Record<string, string> = { beneficio: "Benefício", salario: "Salário", pensao: "Pensão", auxilio: "Auxílio", comissao: "Comissão" };
  return { nome: NOMES[m[1]] ?? maiuscula(m[1]), dia: Number(m[2]) };
}

/** Palavras de quem está contando uma história: não são o nome da coisa que ela quer comprar. */
const HISTORIA = /\b(?:gastei|gastar|paguei|vou|preciso|precisa|precisam|precisando|quer|quero|queria|quebrou|queimou|estragou|pifou|contar|contando|tenho|fazer|fiz|sem|cabe|posso|muito|recebi|ganhei|conta que|acho|to|estou|esta|ta)\b/;
/** "Meu filho precisa" → "Tênis"; "Vou fazer um" → "Pix"; "Já gastei" → "" (vira "a compra"). */
export function nomeDaCompra(nome: string, frase: string): string {
  if (!HISTORIA.test(fold(nome))) return nome;
  const orig = (frase ?? "").replace(/\s+/g, " ").trim(), f = fold(orig);
  if (f.length !== orig.length) return "";
  const m = [...f.matchAll(/\b(?:comprar|pegar|levar|cabe|trocar de|trocar o|trocar a|precisa de|precisam de|precisando de|preciso de|precisar de|quer|fazer|mandar|pagar)\s+(?:(?:um|uma|o|a|uns|umas|meu|minha|outro|outra|mais|novo|nova)\s+)*([a-z][a-z ]{1,24}?)(?=\s+(?:de|por|que|custa|custando|pra|para|no|na|a)\b|\s+(?:r\$ ?)?\d|\s*[,.?!]|$)/g)].at(-1);
  if (!m || HISTORIA.test(m[1]) || /^(?:mais|isso|ele|ela|esse|essa|pagar|comprar)$/.test(m[1])) return "";
  const i = m.index! + m[0].lastIndexOf(m[1]);
  return maiuscula(orig.slice(i, i + m[1].length));
}

const DE_ONDE = "comissao|comissoes|participacao(?: nos lucros)?|plr|reembolso(?: d[aeo] [a-z]+)?|combustivel|gasolina|bonus|premiacao|plantao|plantoes|adiantamento|gorjetas?|horas? extras?|freela|bico|ajuda de custo|diarias?|salario|vendas?|aluguel";
/** "veio 1.150 de comissão e 380 do combustível": dois ganhos, e não dois gastos. O primeiro precisa ser um nome de ganho. */
export function ganhosQueVieram(texto: string): Intent[] | null {
  const f = fold(texto).replace(/\s+/g, " ").trim().replace(/[!.\s]+$/, "");
  const VAL = "(?:r\\$ ?)?(\\d[\\d.]*(?:,\\d{1,2})?(?: ?mil)?)";
  const m = f.match(new RegExp(`^(?:(?:hoje|ontem|esse mes|este mes)[, ]+)?(?:ja )?(?:veio|vieram|entrou|entraram|caiu|cairam|pingou|recebi|ganhei)(?: (?:hoje|ontem|esse mes|este mes))? (?:uns )?${VAL}(?: reais)? (?:d[aeo]|pel[ao]) (${DE_ONDE})(?:,| e) (?:mais )?(?:uns )?${VAL}(?: reais)? (?:d[aeo]|pel[ao]) (${DE_ONDE})(?:(?:,| e) (?:mais )?(?:uns )?${VAL}(?: reais)? (?:d[aeo]|pel[ao]) (${DE_ONDE}))?$`));
  if (!m || /^(?:combustivel|gasolina)$/.test(m[2])) return null;
  const nome = (x: string) => (/^(?:combustivel|gasolina)$/.test(x) ? "Reembolso de combustível" : maiuscula(x.replace("comissao", "comissão").replace("participacao", "participação").replace("premiacao", "premiação").replace("plantao", "plantão").replace("bonus", "bônus").replace("salario", "salário").replace("diaria", "diária").replace("combustivel", "combustível")));
  const out: Intent[] = [];
  for (const [v, q] of [[m[1], m[2]], [m[3], m[4]], [m[5], m[6]]] as [string | undefined, string | undefined][]) {
    const valor = v ? parseValor(v) : null;
    if (valor && q) out.push({ kind: "recebimento", de: nome(q), valor });
  }
  return out.length > 1 ? out : null;
}
