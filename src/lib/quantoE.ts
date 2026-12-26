// "o aluguel é 1300", "a gasolina é 6 reais", "a luz é 180 e a água é 80": ela diz quanto é, e não que gastou. A conta do mês
// muda de valor, a que não está anotada ganha um dia, e o preço solto vira pergunta. Nada disso é anotado como pago.
// Funções puras, testadas em tests/quanto-e.test.ts.
import { respostaDaContaDita, type RespostaDaContaDita } from "./contaContada";
import { NOMES_DE_FONTE } from "./fontes";
import { money, parseValor } from "./money";
import { bestMatch, fold } from "./text";
import { cobrancaAParte, eOutraConta } from "./mesmaConta";

export interface Dito { nome: string; /** como ela escreveu ("PS5") */ escrito?: string; valor: number; /** "9 reais o quilo": é o preço, com certeza */ preco?: true }

const LETRA = "[a-zà-ú]";
const NUM = String.raw`(\d[\d.]*(?:,\d{1,2})?)(?: e (\d{2})(?!\d))?`;
const UM = new RegExp(
  String.raw`^(?:(?:oi|ola|olá|opa|olha|então|entao|ah|e|mas) )*(?:(?:o|a|os|as) )?((?:minha |meu )?${LETRA}[a-zà-ú0-9 .'-]{1,34}?) (?:agora |hoje |aqui |lá )?(?:é|eh|são|está|tá|ta|está a|tá a) (?:só |de |uns |umas |por |em |a )?(r\$ ?)?${NUM}(?: ?(?:reais|real|contos?|pila|paus?))?((?: (?:o|a|cada|por) (?:quilo|kg|litro|metro|d[uú]zia|unidade|pacote|caixa|saco|cada|um|uma|pessoa|hora|di[aá]ria|sess[aã]o|aula|noite|consulta|fatia|copo|prato|pe[cç]a))?)(?: (?:aqui |ali |l[aá] )?(?:n[oa]|em) (?!pix\b|cart|d[eé]bito|cr[eé]dito|dinheiro|boleto|nubank|dia\b|m[eê]s\b|total|m[eé]dia|\d)[a-zà-ú ]{3,25})?(?: (?:n?esse m[eê]s|n?este m[eê]s|agora|hoje|aqui|l[aá]|n[eé]|viu|t[aá]|por m[eê]s|todo m[eê]s|hoje em dia))*$`,
);
const OUTRA = new RegExp(String.raw`\s*(?:,(?!\d)|[;\n])\s*(?:e )?|\s+e (?=(?:o|a|os|as) ${LETRA}[^\d,;]{1,30}? (?:r\$ ?)?\d[\d.,]*(?: reais)?$)|\s+e (?=(?:(?:o|a|os|as) )?(?:minha |meu )?${LETRA}[^\d,;]{1,34}? (?:é|eh|são|está|tá) (?:de )?(?:r\$ ?)?\d)`);
/** "o cinema é 40 e a pipoca 25": depois do primeiro, o "é" some. */
const SEM_VERBO = new RegExp(String.raw`^(?:o|a|os|as) (${LETRA}[a-zà-ú .'-]{1,30}?) (?:r\$ ?)?${NUM}(?: reais)?$`);
/** Não é o nome de uma coisa que se paga: renda, saldo, limite, hora, medida, e o "isso é 30" que fala do que já foi dito. */
const FORA = /^(?:(?:minha |meu )?(?:saldo|salario|limite|teto|meta|guardado|banco|conta|contas|livre|renda|ganho|dinheiro|total|valor|preco|hora|data|dia|dias|mes|ano|idade|nota|media|senha|numero|final|codigo|placar|jogo|resultado|temperatura|peso|altura|tamanho|quantidade|juros?|taxa|certo|correto|resto|minimo|maximo|desconto|parcelas?|prestac(?:ao|oes)|vezes|troco|diferenca|entrada|dívida|divida|emprestimo)\b|(?:isso|isto|esse|essa|este|esta|ele|ela|eles|elas|eu|voce|vc|la|partir|daqui|agora|mes que vem|proximo|ano que vem|aqui|hoje|ontem|amanha|so|que|quem|quando|onde|como|quanto|qual|nao|nem|se|tudo|cada|ops|na verdade|no|na|em)\b)/;
const PAGOU = /\b(?:pag(?:uei|o|ou|ar|amos|a)|gast\w+|comprei|compr\w+|foi|deu|custou|receb\w+|ganh\w+|posso|devo|quero|vou|vai|venc\w+)\b|[?%]|\bdia \d|\d ?(?:x|h|hs|km|anos?|vezes|dias|horas?|graus)\b/;

/** Null: não é essa conversa (tem outra coisa na frase, ou é renda, saldo, hora). */
export function quantoE(texto: string): Dito[] | null {
  const orig = (texto ?? "").replace(/[^\S\n]+/g, " ").trim().replace(/[.!]+$/, "").trim(), t = orig.toLowerCase();
  if (!t || t.length > 160 || PAGOU.test(fold(t))) return null;
  const partes = t.split(OUTRA).filter(Boolean);
  if (partes.length > 6) return null;
  const out: Dito[] = [];
  for (const p of partes) {
    const curta = out.length ? p.trim().match(SEM_VERBO) : null;
    const m = p.trim().match(UM) ?? (curta ? [curta[0], curta[1], undefined, curta[2], curta[3], undefined] : null);
    if (!m?.[1] || !m[3]) return null;
    // "a conta de luz é 230": é da luz que ela fala
    const nome = m[1].trim(), f = fold(nome).replace(/^(?:minha |meu )?conta d[aeo] (?=(?:luz|energia|agua|gas|internet|telefone|celular|condominio|aluguel|academia|escola|faculdade|netflix)\b)/, "");
    const valor = m[4] ? parseValor(`${m[3]},${m[4]}`) : parseValor(m[3]);
    if (!valor || valor <= 0 || FORA.test(f) || (NOMES_DE_FONTE.some(([re]) => re.test(f)) && !/^(?:o )?(?:uber|99|combustivel|gasolina|bolsa|aluguel|(?:corrida|diaria)s?(?: .+)?)$/.test(f))) return null;
    const i = orig.length === t.length ? t.indexOf(nome) : -1, escrito = i >= 0 ? orig.slice(i, i + nome.length) : nome;
    out.push({ nome, ...(escrito !== nome ? { escrito } : {}), valor, ...(m[5]?.trim() ? { preco: true as const } : {}) });
  }
  return out.length ? out : null;
}

const CONTA_DE_TODO_MES = /^(?:(?:minha|meu) )?(?:conta (?:de |da |do ))?(?:aluguel|luz|energia|agua|gas|internet|condominio|escola|creche|faculdade|academia|telefone|netflix|spotify|streaming|terapia|pilates|van escolar|seguro(?: d[oa] (?:carro|moto|casa))?|plano(?: de saude| odontologico| d[eo] dentista| d[eo] celular| de internet)?|financiamento(?: d[aeo] [a-z]+)?)$/;
const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);
const paraReler = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ","));

export interface ContaDoMes { nome: string; valor: number; pago: boolean }
export interface OQueFazer {
  /** as contas em aberto cujo valor ela disse */
  valores: { conta: string; valor: number }[];
  /** o que precisa dela, ou o que não foi anotado */
  resposta?: string;
  botoes?: RespostaDaContaDita["botoes"];
  /** "eu recebi" ou "eu paguei", escrito em vez do botão */
  ou?: { entrou: string; saiu: string };
  /** o que o "sim" faz, ou a frase que o dia completa */
  sim?: string;
  frase?: string;
}

/** `contas`: as deste mês. `jaAnotou`: há um gasto com esse nome agora há pouco (aí é correção, e outro leitor cuida). */
export function oQueFazerCom(ditos: Dito[], contas: ContaDoMes[], mes: string, jaAnotou: (nome: string) => boolean): OQueFazer | null {
  const valores: OQueFazer["valores"] = [], notas: string[] = [];
  const um = ditos.length === 1;
  for (const x of ditos) {
    const curto = x.nome.replace(/^(?:minha|meu) /, "").replace(/^conta (?:de |da |do )/, ""), v = paraReler(x.valor);
    const parecida = bestMatch(curto, contas.filter((c) => !cobrancaAParte(curto, c.nome)), (c) => c.nome);
    // "a luz do salão é 90" não é a Luz de casa
    const tem = parecida && !eOutraConta(curto, parecida.nome) ? parecida : null;
    if (parecida && !tem && um) return { valores, resposta: `*${maiuscula(curto)}* é a sua conta *${parecida.nome}* (${money(parecida.valor)}) ou é outra? Ainda não anotei nada.`, botoes: [{ texto: `${parecida.nome.toLowerCase()} veio ${v}`, titulo: "É essa conta" }, { texto: `${curto} ${v} todo mês`, titulo: "É outra, todo mês" }, { texto: `gastei ${v} com ${curto}`, titulo: "Foi um gasto" }] };
    const nome = tem?.nome ?? maiuscula((x.escrito ?? x.nome).replace(/^(?:minha|meu) /i, "").replace(/^conta (?:de |da |do )/i, ""));
    if (x.preco) { notas.push(`Entendi, é o preço: não anotei nada. Quando comprar, me diga quanto gastou.`); continue; }
    if (tem && !tem.pago) { valores.push({ conta: tem.nome, valor: x.valor }); continue; }
    if (tem) {
      const igual = Math.abs(tem.valor - x.valor) < 0.005, certo = `a ${tem.nome.toLowerCase()} veio ${v}`;
      if (igual) notas.push(`*${nome}* de ${mes} já está paga, com ${money(tem.valor)}.`);
      else if (um) return { valores, resposta: `*${nome}* de ${mes} já está paga, com ${money(tem.valor)}. O valor certo é *${money(x.valor)}*?`, sim: certo, botoes: [{ texto: certo, titulo: "Sim, corrige" }, { texto: "deixa como está", titulo: "Não" }] };
      else notas.push(`*${nome}* de ${mes} já está paga, com ${money(tem.valor)}. Se o certo é ${money(x.valor)}, mande *${certo}*.`);
      continue;
    }
    if (/^(?:fatura|cartao)\b/.test(fold(curto))) {
      if (um) return null;
      notas.push(`*${nome}*, ${money(x.valor)}: se já pagou, mande *paguei a fatura ${v}*; se ainda vai pagar, *próxima fatura ${v}*.`);
      continue;
    }
    if (jaAnotou(curto)) { if (um) return null; notas.push(`*${nome}*: se é para corrigir o que você já anotou, mande *corrige ${curto} para ${v}*.`); continue; }
    if (CONTA_DE_TODO_MES.test(fold(curto))) {
      if (um) { const r = respostaDaContaDita({ nome: curto, valor: x.valor, jeito: "contou" }, null); return { valores, resposta: r.responda, frase: r.frase }; }
      notas.push(`*${nome}* (${money(x.valor)}) ainda não está nas suas contas. Em que dia vence? Mande assim: *${curto} ${v} todo dia 10*.`);
      continue;
    }
    const gastei = `gastei ${v} com ${curto}`;
    // "a diária é 150": tanto pode ser o que ela cobra quanto o que ela paga
    if (um && /^(?:diaria|corrida)s?$/.test(fold(curto))) return { valores, resposta: `*${nome}* de ${money(x.valor)}: é o que você recebe ou o que você paga? Ainda não anotei nada.`, ou: { entrou: `recebi ${v} de ${curto}`, saiu: gastei }, botoes: [{ texto: `recebi ${v} de ${curto}`, titulo: "Eu recebi" }, { texto: gastei, titulo: "Eu paguei" }, { texto: "deixa como está", titulo: "É só o preço" }] };
    if (um) return { valores, resposta: `*${nome}*, ${money(x.valor)}: você já gastou, ou é só o preço? Ainda não anotei nada.`, sim: gastei, botoes: [{ texto: gastei, titulo: "Já gastei" }, ...(x.valor >= 100 ? [{ texto: `posso comprar ${curto} de ${v}?`, titulo: "Cabe no mês?" }] : []), { texto: "deixa como está", titulo: "É só o preço" }] };
    notas.push(`*${nome}* (${money(x.valor)}) não anotei. Se você já gastou, mande *${gastei}*.`);
  }
  return { valores, ...(notas.length ? { resposta: [...new Set(notas)].join("\n") } : {}) };
}
