// Frases do dia a dia que pareciam gasto, compra ou salário e contam outra história: emprego novo, dois empregos, o gasto
// de outra pessoa, o empréstimo que ela pensa em pegar, o que ia gastar e não gastou. Cada leitor só responde quando tem
// certeza; na dúvida, devolve null e quem lê melhor cuida. Funções puras, testadas em tests/outra-historia.test.ts.
import { parseValor } from "./money";
import { fold } from "./text";

const VAL = String.raw`(?:r\$ ?)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)( ?mil\b| ?k\b)?(?: reais| conto| contos)?`;
const valorDe = (n: string | undefined, mil?: string): number | null => {
  const v = n ? parseValor(n) : null;
  return v == null ? null : Math.round(v * (mil ? 1000 : 1) * 100) / 100;
};
const limpo = (t: string) => fold(t ?? "").replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
const OI = String.raw`^(?:(?:oi|ola|opa|olha|gente|bom dia|boa tarde|boa noite|eu|hoje|agora|entao|meu banqueiro)[ ,!.]+)*`;
const DIA = String.raw`(?:(?:no |todo |cai |caindo |pago |pagando |recebo |pra |pro |para o |ate o |em )*dia (\d{1,2})|(?:no |todo )*(?:5o|5º|quinto|5) dia util)`;
const diaDito = (n: string | undefined): number => (n ? Number(n) : 7);

// ───────── o dinheiro que ela pensa em pegar ─────────

const EMPRESTIMO = /\b(?:emprestimos?|consignad[oa]s?|cheque especial|credito pessoal|agiota|saque[- ]aniversario)\b|\b(?:antecipar|adiantar|antecipo|sacar) (?:o |os |uns |umas )?(?:(?:r\$ ?)?[\d.,]+(?: mil)? (?:reais )?)?(?:d[oe] )?(?:meu )?fgts\b|\blimite do (?:banco|cheque)\b/;
const PEGAR_DE_ALGUEM = new RegExp(String.raw`\b(?:pegar|pego|pedir|peco) (?:uns |umas )?${VAL}(?: emprestad[oa]s?)? (?:com|pr[oa]|para|d[oa]) (?:o |a )?(?:meu|minha|um|uma|[a-z]+$|[a-z]+\?)`);
/**
 * "posso pegar um empréstimo de 2 mil?", "posso usar 500 do cheque especial?", "posso pegar 300 com meu cunhado?": é dinheiro
 * que volta, e não uma compra. Com as parcelas ditas ("3.000 em 12x de 320"), vem quanto custa.
 */
export function querEmprestimo(texto: string): { valor: number | null; de: "banco" | "cheque" | "fgts" | "alguem"; vezes?: number; parcela?: number } | null {
  const f = limpo(texto);
  if (f.length > 200 || /\b(?:emprestei|emprestar (?:pra|para|pro|ao)|empresto|(?:me )?(?:pediu|pediram|devolveu|deve)|devo (?:uns |mais de |quase )?(?:r\$ ?)?\d+|devendo|ja (?:tenho|peguei)|paguei|quitei|parcela do|pag(?:ar|asse|ando) .{1,20} a mais|pagar o|quitar|(?:adiantar|antecipar) (?:\d{1,2} |a |as |o |os |uma |duas |tres |umas |algumas )?(?:parcelas?|prestac\w+))\b|\b(?:da|na|minha) (?:reserva|poupanca|caixinha)\b|\b(?:do|no|meu) (?:guardado|cofrinho)\b/.test(f)) return null;
  const alguem = f.match(PEGAR_DE_ALGUEM), banco = EMPRESTIMO.test(f) || /\bemprestad[oa]s?\b/.test(f);
  if (!alguem && !banco) return null;
  const pergunta = /\?/.test(texto) || /\b(?:posso|consigo|da pra|da para|vale a pena|compensa|devo|deveria|sera que|e bom|e boa|cabe|quero|queria|to pensando|estou pensando|pensei em|penso em|preciso|vou)\b/.test(f);
  if (!pergunta) return null;
  const vz = f.match(new RegExp(String.raw`\b(?:em |de |sao )?(\d{1,3}) ?(?:x|vezes|parcelas|prestacoes)(?: de)? ${VAL}`));
  const semVezes = f.replace(/\b(?:em |de )?\d{1,3} ?(?:x|vezes|parcelas|prestacoes)(?: de)?(?: (?:r\$ ?)?[\d.,]+)?/g, " ").replace(/\bdias? \d{1,2}\b|[\d.,]+ ?%/g, " ");
  const v = semVezes.match(new RegExp(String.raw`(?<![a-z\d.,])${VAL}`));
  const valor = v ? valorDe(v[1], v[2]) : null, parcela = vz ? valorDe(vz[2], vz[3]) : null;
  const de = /\bfgts\b|saque[- ]aniversario/.test(f) ? "fgts" : /cheque especial|limite do/.test(f) ? "cheque" : banco && !alguem ? "banco" : /\b(?:banco|consignad|nubank|itau|bradesco|santander|caixa)\b/.test(f) ? "banco" : "alguem";
  return { valor, de, ...(vz && parcela ? { vezes: Number(vz[1]), parcela } : {}) };
}

// ───────── o que entra ─────────

/** `certo`: a frase é só isso, sem sobrar história */
export type EmpregoNovo = { tipo: "segundo" | "novo" | "avulso"; nome: string; valor: number; dia: number; certo: boolean };
/** Fala de dinheiro que sai: "tenho outro trabalho, gasto 200 de passagem dia 10". */
const SAI = /\b(?:gast\w+|pag(?:o|uei|ar|amos)|cust\w+|compr\w+|dev(?:o|endo)|conta|contas|boleto|passage\w*|aluguel|parcela\w*|descont\w*)\b/;
/** "consegui outro emprego, 1.500 dia 10", "comecei num emprego novo, 2.900 dia 5", "peguei um freela de 900 pro dia 22". */
export function empregoNovo(texto: string): EmpregoNovo | null {
  const f = limpo(texto);
  if (f.length > 120 || /[?\n]/.test(f) || /\b(?:nao|quase|se|talvez|perdi|sai d|quero|queria|procur\w+)\b/.test(f)) return null;
  const m = f.match(new RegExp(String.raw`${OI}(consegui|arrumei|arranjei|peguei|comecei(?: a trabalhar)?|entrei|fechei|to|tou|estou|passei|tenho)(?: com| em| n?um| n?uma)? ?(?:um |uma |o |num |numa )?(?:(segundo|segunda|outro|outra|novo|nova) )?(empreg(?:o|uinho)|trabalho|trampo|servico|firma|empresa|bico|free?la\w*|frila\w*|extra|plantao)( nov[oa])?\b(.*)$`));
  if (!m || SAI.test(m[5])) return null;
  // "arrumei emprego! 1.900 todo dia 5": quem arruma emprego começou um novo
  const avulso = /^(?:bico|fre|fri|extra|plantao)/.test(m[3]), qual = m[2] ? (/^nov/.test(m[2]) ? "novo" : "segundo") : m[4] || (/^(?:consegui|arrumei|arranjei|comecei|entrei)/.test(m[1]) && !/^(?:firma|empresa)/.test(m[3])) ? "novo" : null;
  if (!avulso && !qual) return null;
  const resto = m[5];
  const dias = [...resto.matchAll(new RegExp(DIA, "g"))];
  if (dias.length !== 1) return null;
  const semDia = resto.replace(dias[0][0], " ");
  const vs = [...semDia.matchAll(new RegExp(String.raw`(?<![a-z\d.,])${VAL}`, "g"))];
  if (vs.length !== 1 || /\b(?:por|cada|a) (?:dia|hora|semana|quinzena)\b|\d ?%/.test(semDia)) return null;
  const valor = valorDe(vs[0][1], vs[0][2]), dia = diaDito(dias[0][1]);
  // o resto só pode dizer onde, quando ou de quê ("de noite", "numa loja"), sem outra história
  const sobra = semDia.replace(vs[0][0], " ").replace(/\b(?:de|do|da|a|o|na|no|numa|num|uma|um|e|ganhando|ganho|recebendo|recebo|pagando|paga|pagam|cai|caindo|vou receber|vai ser|por mes|todo mes|mes|pra|pro|para|fim de semana|noite|tarde|manha|sabados?|domingos?|fixo|salario|com|como|em)\b/g, " ").replace(/[^a-z]+/g, " ").trim();
  if (!valor || valor < 20 || dia < 1 || dia > 31 || sobra.split(" ").length > 3) return null;
  const certo = sobra === "";
  if (avulso) return { tipo: "avulso", nome: /^(?:fre|fri)/.test(m[3]) ? "Freela" : m[3] === "plantao" ? "Plantão" : m[3] === "extra" ? "Extra" : "Bico", valor, dia, certo };
  return qual === "novo" ? { tipo: "novo", nome: "Salário", valor, dia, certo } : { tipo: "segundo", nome: "Segundo emprego", valor, dia, certo };
}

const LUGAR: Record<string, string> = { escolas: "Escola", colegios: "Colégio", empregos: "Emprego", trabalhos: "Trabalho", lugares: "Trabalho", empresas: "Empresa", lojas: "Loja", hospitais: "Hospital", clinicas: "Clínica", casas: "Casa", faculdades: "Faculdade", restaurantes: "Restaurante", salarios: "Salário", bares: "Bar", igrejas: "Igreja", academias: "Academia", trampos: "Trabalho" };
/** "sou professora em duas escolas, uma me paga 2.100 no 5º dia útil e a outra 1.300 dia 12": são dois ganhos certos. */
export function doisEmpregos(texto: string): { nome: string; valor: number; dia: number }[] | null {
  const f = limpo(texto);
  if (f.length > 220 || /[?\n]/.test(f) || SAI.test(f) || /\b(?:varia\w*|depende|as vezes|entre|ate)\b/.test(f)) return null;
  const m = f.match(new RegExp(String.raw`\b(?:duas|dois|2) (${Object.keys(LUGAR).join("|")})\b(.*?)\b(?:n?uma?|a primeira|o primeiro|a 1a|o 1o)\b(.*?)(?:,| e|;)+ ?(?:n?[ao]s? )?(?:outr[oa]|segund[oa])\b(.*)$`));
  if (!m || /\d/.test(m[2])) return null;
  const parte = (p: string) => {
    const dias = [...p.matchAll(new RegExp(DIA, "g"))];
    if (dias.length !== 1) return null;
    const vs = [...p.replace(dias[0][0], " ").matchAll(new RegExp(String.raw`(?<![a-z\d.,])${VAL}`, "g"))];
    const valor = vs.length === 1 ? valorDe(vs[0][1], vs[0][2]) : null, dia = diaDito(dias[0][1]);
    return valor && valor >= 20 && dia >= 1 && dia <= 31 ? { valor, dia } : null;
  };
  const a = parte(m[3]), b = parte(m[4]);
  // A e B, e não 1 e 2: com número no nome, "recebi hospital 1" virava R$ 1,00
  return a && b ? [{ nome: `${LUGAR[m[1]]} A`, ...a }, { nome: `${LUGAR[m[1]]} B`, ...b }] : null;
}

/** "esse mês meu salário veio com desconto, caiu 2.430": só o deste mês mudou. O nome do que veio menor, e quanto. */
export function veioComDesconto(texto: string): { nome: string; valor: number } | null {
  const f = limpo(texto);
  if (f.length > 130 || /[?\n%]/.test(f)) return null;
  const m = f.match(new RegExp(String.raw`${OI}(?:(?:n?esse|n?este) mes,? )?(?:o |a )?(?:meu |minha )?([a-z][a-z ]{2,30}?)(?: (?:d?esse|d?este) mes)? (?:veio|caiu|chegou|entrou) (?:com (?:um |uns )?(?:grande )?descontos?(?: (?:grande|enorme|alto|bem grande|do inss))?|menor|maior|diferente|a menos|mais baix[oa]|faltando|descontad[oa]|errad[oa])(?: (?:esse|este|nesse|neste) mes)?[, ]+(?:(?:e|so|caiu|veio|entrou|chegou|recebi|foi|deu|ficou em)[ ,]+)*${VAL}(?: (?:esse|este|nesse|neste) mes)?$`));
  const valor = m ? valorDe(m[2], m[3]) : null;
  return m && valor && valor >= 20 ? { nome: m[1].trim(), valor } : null;
}

/** "me pagaram os 150 que tavam me devendo", "minha prima pagou os 80 que me devia": o empréstimo voltou. */
export function voltouOQueDeviam(texto: string): { valor: number; quem: string | null } | null {
  const m = limpo(texto).match(new RegExp(String.raw`${OI}(?:(?:(?:a |o )?(?:minha|meu) )?([a-z]{2,14}) )?(?:ja )?(?:me )?(?:pagaram|devolveram|acertaram|pagou|devolveu|acertou) (?:aqueles |os |as )?${VAL} (?:que|d?o que) (?:(?:ele|ela|eles|elas|tava|tavam|estava|estavam|ta|tao|esta|estao)\s)*(?:me\s)?dev(?:endo|ia|iam|e|em)$`));
  const valor = m ? valorDe(m[2], m[3]) : null;
  return m && valor ? { valor, quem: m[1] && !/^(?:ele|ela|ja|me|hoje|ontem|gente)$/.test(m[1]) ? m[1] : null } : null;
}

// ───────── o que não é dela, ou não aconteceu ─────────

const FEITO: Record<string, string> = { gastou: "gastei", comprou: "comprei", pagou: "paguei", torrou: "gastei", parcelou: "comprei" };
/** "minha irmã gastou 400 no salão": saiu do bolso de quem? Devolve quem foi e como a frase fica se saiu do bolso dela. */
export function gastoDeOutraPessoa(texto: string): { quem: string; ela: boolean; valor: number; minha: string } | null {
  const orig = (texto ?? "").replace(/\s+/g, " ").trim(), f = fold(orig);
  if (f.length !== orig.length || f.length > 140 || /[?\n]/.test(f)) return null;
  const m = f.match(/^(?:(?:oi|olha|hoje|ontem|e|ai|gente)[ ,]+)*(?:(?:a|o) )?(minha|meu) (mae|pai|irma|irmao|filh[oa]|marido|esposa|esposo|mulher|namorad[oa]|noiv[oa]|sogr[oa]|cunhad[oa]|tia|tio|prim[oa]|avo|vo|amig[oa]|vizinh[oa]|chefe|colega|entead[oa]|net[oa]|sobrinh[oa]) (?:ja |hoje |ontem )?(gastou|comprou|pagou|torrou|parcelou) (.+)$/);
  if (!m || /\b(?:pra mim|para mim|me (?:deu|pagou|passou|mandou)|(?:no|do|com o|com) meu|minha conta|que eu|eu (?:gastei|paguei|dei)|pagou (?:me|o que))\b/.test(f)) return null;
  const v = m[4].match(new RegExp(String.raw`(?<![a-z\d.,])${VAL}`));
  const valor = v ? valorDe(v[1], v[2]) : null;
  if (!valor) return null;
  const i = f.indexOf(m[2], f.indexOf(m[1])), resto = orig.slice(f.length - m[4].length).replace(/\s*(?:k{2,}|rs+|haha\w*)[\s.!]*$/i, "").replace(/[.!]+$/, "");
  return { quem: `${m[1] === "minha" ? "sua" : "seu"} ${orig.slice(i, i + m[2].length).toLowerCase()}`, ela: m[1] === "minha", valor, minha: `${FEITO[m[3]]} ${resto}` };
}

/** "ia gastar 100 mas gastei 60 no mercado": vale o que aconteceu. */
export function oQueAconteceu(texto: string): string | null {
  const orig = (texto ?? "").replace(/\s+/g, " ").trim(), f = fold(orig);
  if (f.length !== orig.length || f.length > 160 || /[?\n]/.test(f)) return null;
  // "fui no bar, ia gastar 40 mas gastei 72": o lugar veio antes
  const lugar = f.match(/^(?:eu |hoje |ontem )*(?:fui|passei|sai) ((?:n[oa]|a[o]?|pr[oa]|para [oa]) [a-z ]{2,25}?)(?:,| e)+ (?=(?:eu )?(?:ia|queria|pretendia|era (?:pra|para)) )/);
  const resto = lugar ? f.slice(lugar[0].length) : f;
  const m = resto.match(/^(?:eu )?(?:ia|era (?:pra|para)(?: eu)?|pretendia|pensei em|queria) (?:so )?(?:gastar|comprar|pagar|pedir|pegar|levar)\b.*?(?:,| mas| so que| e)+ (?:(?:acabei|no fim|eu|so)[ ,]+)*((?:gastei|gastando|paguei|pagando|comprei|comprando|peguei|levei|pedi|foi|deu)\b.*\d.*)$/);
  if (!m) return null;
  const onde = lugar && /^(?:gastei|gastando|paguei|pagando|foi|deu) (?:r\$ ?)?[\d.,]+(?: reais)?[.!]*$/.test(m[1]) ? ` no ${orig.slice(orig.toLowerCase().indexOf(" ", f.indexOf(lugar[1])) + 1, f.indexOf(lugar[1]) + lugar[1].length).replace(/^[oa] /i, "")}` : "";
  return (orig.slice(f.length - m[1].length).replace(/[.!]+$/, "") + onde).replace(/^gastando\b/i, "gastei").replace(/^pagando\b/i, "paguei").replace(/^comprando\b/i, "comprei");
}
/** "ia almoçar fora mas comi em casa", "quase comprei, mas desisti": economizou. */
export function desistiuDeGastar(texto: string): boolean {
  const f = limpo(texto);
  if (/[\d?\n]/.test(f) || f.length > 120) return false;
  // "ia pagar o aluguel mas não caiu meu dinheiro", "queria viajar mas não tenho dinheiro": é aperto, e não economia
  if (/\b(?:pagar|ajudar|viajar|nao (?:tenho|tinha|tem|deu|da|posso|pude|consigo|consegui|caiu|sobrou|sobra|entrou|recebi)|falt\w+|sem dinheiro|sem grana|dinheiro|grana|saldo|cartao (?:nao|foi recusado|recusou)|triste|chorando)\b/.test(f)) return false;
  return /^(?:eu )?(?:quase|ia|era (?:pra|para) eu|pensei em|queria) .{3,60}?(?:,| mas| so que| e)+ (?:eu )?(?:acabei )?(?:nao (?:comprei|fui|pedi|gastei|peguei|levei|comprando|indo|pedindo)|desisti|deixei|comi em casa|fiz em casa|fiquei em casa|cozinhei|segurei|me segurei|levei marmita|voltei pra casa|fui (?:a pe|de onibus))/.test(f);
}

/**
 * "devolvi a blusa e me deram 80 de volta": o dinheiro da compra voltou. Null: outra coisa ("troquei o óleo do carro e deu
 * 180" é quanto custou, e "devolvi o carro alugado e deu 350" também).
 */
export function devolveuACompra(texto: string): { coisa: string; valor: number } | null {
  const orig = (texto ?? "").replace(/\s+/g, " ").trim(), f = fold(orig).replace(/[.!]+$/, "");
  const m = f.match(new RegExp(String.raw`${OI}(?:devolvi|troquei|cancelei) (?:o |a |os |as |um |uma )?([a-z][a-z ]{1,30}?)(?: (?:na|da|la na) loja)?(?:,| e)+ (?:(?:ja|eles|a loja) )*(?:me (?:deram|devolveram|voltaram|estornaram|deu|devolveu)|devolveram|estornaram|(?:recebi|voltou|voltaram|peguei)(?= .*de volta)) ${VAL}(?: (?:de volta|de troco|no pix|em dinheiro))*$`));
  const valor = m ? valorDe(m[2], m[3]) : null;
  if (!m || !valor || fold(orig).length !== orig.length) return null;
  const i = fold(orig).indexOf(m[1]);
  return { coisa: orig.slice(i, i + m[1].length), valor };
}
