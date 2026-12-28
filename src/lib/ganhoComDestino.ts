// "Caiu 700 de comissão, é pra viagem": o dinheiro e o destino dele na mesma mensagem. Aqui só se lê; quem separa é
// `paraOndeFoi` (donoConversa.ts). Funções puras, testadas em tests/pedaco-27-12.test.ts.
import { ganhoDeUmaVez, umaVezPorMes } from "./beneficio";
import { CATEGORIAS } from "./categorias";
import { chaveDoDono, partesDoDono } from "./dinheiroComDono";
import { COISAS, GUARDAR, metaDoDestino } from "./destinoDoDono";
import { parseValor } from "./money";
import type { Intent } from "./parser";
import { destinoDoGanho, type PedidoSeparar } from "./separar";
import type { Doc } from "./store";
import { fold } from "./text";

const BANCO = "nu(?:bank|conta)?|itau|bradesco|santander|inter|caixa(?! de)|picpay|mercado pago|c6|neon|next|pagbank|sicoob|sicredi";
const DESTINO = String.raw`(?<para>(?:(?:meus?|minhas?) )?[a-z]{3,}(?: [a-z]+){0,3})`;
const QUANDO = String.raw`(?: (?:aqui|hoje|ontem|anteontem|agora|cedo|na conta|dia \d{1,2}|(?:n[ao] )?(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?: feira)?))*`;
/** "é pra viagem", "quero guardar pra viagem", e "é da reforma", que quase sempre diz de onde veio. */
const FRASE = new RegExp(String.raw`^(?<ganho>(?:(?:oi|hoje|ontem|oba|eba|agora|ja|eu|acabei de|acabou de) )*(?:caiu|cairam|cair|recebi|receber|entrou|entraram|entrar|ganhei)${QUANDO} (?:os |uns )?(?:r\$ ?)?(?<valor>\d[\d.,]*?)(?<mil> mil)?(?: reais| conto| contos)?(?: d[aeo]s? (?:minha |meu )?(?<de>13[oº°]?(?: salario)?|[a-z]{3,}(?: [a-z]+){0,2}?(?: d[aeo]s? [a-z]+(?: [a-z]+){0,2}?)?))?${QUANDO})(?:,| e|\.)* (?:(?:(?:isso|ele|ela|esse dinheiro) )?(?:(?:e|eh|sao|vai|vao) (?:tudo )?|(?:quero|vou|queria) (?:guardar|separar|deixar)(?: tudo| isso| ele)? )(?:pra|para|pro|pras|pros)(?: [ao]s?)? ${DESTINO}|(?:e|eh|sao) (?:tudo )?d[ao]s? (?:(?:minha|nossa) )?(?<origem>[a-z]{3,}(?: d[aeo] [a-z]+)?))$`);
/**
 * As coisas para as quais se junta dinheiro: só estas valem como destino sem a pessoa ter falado delas antes. Conta do dia a dia,
 * banco, cartão, mês e pessoa nunca entram aqui: "recebi 2800 de salário, é pro Nubank" tirava o salário inteiro do livre.
 */
const JUNTA = new RegExp(String.raw`^(?:(?:meus?|minhas?) )?(?:${COISAS})(?: (?:nov[oa]s?|(?:d[aeo]s?|n[ao]s?|em|pr[ao]|com|para) .+))?$`);
/** "É pra reserva", "pra caixinha do Nubank": guardar também é destino, e o app já sabe onde pôr. "Caixinha de som" não é. */
const RESERVA = new RegExp(String.raw`^(?:contas? (?:de )?(?=(?:poupanca|investimentos?)\b))?(?:reserva(?: (?:de )?emergencias?| financeira)?|emergencias?|poupanca|cofrinho|caixinha|porquinho|investimentos?|investir)(?: (?:d[ao]|n[ao]) (?:banco|${BANCO}))?$`);
/** O dinheiro vai para lá sem ela ter falado disso antes. */
const vaiSozinho = (para: string): boolean => partesDoDono(para).every((x) => JUNTA.test(fold(x)) || RESERVA.test(fold(x)));
/** Não é um lugar para o dinheiro: é o banco, o cartão, o mês, ou o próprio dia a dia. Nem vindo de quem leu a mensagem. */
const NAO_E = new RegExp(String.raw`^(?:(?:[ao]s?|meus?|minhas?|ess[ea]|est[ea]|proxim[oa]|tod[oa]s?|outr[oa]) )*(?:bancos?|${BANCO}|cart(?:ao|oes)|credito|debito|faturas?|conta(?= (?:d[oa] (?:banco|nubank|itau|bradesco|santander|inter|caixa)|corrente|digital|bancaria)|$)|mes(?:es)?|semanas?|ano(?! novo)|hoje|amanha|depois|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|despesas?|gastos?|gast(?:ar|inhos)|usar|pagar|viver|sobreviver|comer|comida|bolso|carteira(?! de)|dia a dia|mim|nos|gente|voce|tudo|resto|la)\b`);
export const naoEDestino = (para: string): boolean => NAO_E.test(fold(para).trim());
/** O que o salário paga no mês, ou de quem ele cuida. */
const DIA_A_DIA = /^(?:(?:[ao]s?|meus?|minhas?|noss[oa]s?) )*(?:casa|lar|familia|filh[oa]s?|criancas?|marido|mulher|espos[oa]|mae|pais?|carro|feira|supermercado|contas?|boletos?|dividas?|aluguel|condominio|prestac(?:ao|oes)|parcelas?|financiamento|emprestimo|luz|energia|agua|gas|internet|telefone|celular|escola|creche|remedios?|farmacia|gasolina|combustivel|onibus|uber|roupas?|cachorr[oa]|gat[oa]|pets?)\b/;
/** Uma palavra que também é onde o salário cai ("poupança") ou o dia a dia ("casa", "mercado"), mesmo com uma meta desse nome. */
export const naoTiraDoSalario = (para: string): boolean => partesDoDono(para).map((x) => fold(x)).some((x) => !JUNTA.test(x) && (GUARDAR.test(x) || NAO_E.test(x) || DIA_A_DIA.test(x) || CATEGORIAS.some((c) => fold(c) === x)));
/** Ela já pôs o dinheiro lá ("investi tudo", "mandei pra poupança"): conta como guardado, venha de que ganho vier. */
const JA_GUARDOU = /\b(?:guardei|separei|juntei|poupei|coloquei|botei|pus|mandei|transferi|passei|depositei|deixei|investi|apliquei)\b/;
/** Ela diz que quer guardar, ou que guardou: não é só onde o dinheiro caiu. */
const QUER_GUARDAR = new RegExp(String.raw`${JA_GUARDOU.source}|\b(?:guard|separ|junt|poup)(?:ar|o)\b`);
/** "É pra poupança", "vai tudo pra poupança", "caiu na poupança": pode ser só onde o dinheiro caiu. */
const ONDE_CAIU = /\b(?:e|eh|sao|vai|vao) (?:tudo |direto )?(?:pra|para|pro|pras|pros)\b|\bcai(?:u|ram)? (?:tudo |direto )?n[ao]s?\b/;
/** Ela está ensinando para onde vai sempre, e não falando só deste dinheiro. */
const ENSINA = /\b(?:sempre|tod[oa]s? (?:mes|vez|[ao]s?)|cada|quando (?:cai|cair|entra|entrar|recebo|receber))\b/;

export interface GanhoComDestino { valor: number; de: string; para: string; /** a frase sem o destino: "recebi 700 de comissão ontem" */ ganho: string; /** é uma coisa para a qual se junta dinheiro: vale. Senão, só se já existir para ela (`jaTemEsse`) */ certo: boolean; /** "é da reforma": é de onde veio, a não ser que já exista para ela */ origem?: true; /** "quero guardar pra emergência" */ quer?: true }
/** A frase inteira é o ganho e o destino dele. Null: é outra coisa. */
export function lerGanhoComDestino(texto: string): GanhoComDestino | null {
  const t = (texto ?? "").replace(/\s+/g, " ").replace(/[.! ]+$/, "").trim(), f = fold(t), m = f.length > 120 || f.length !== t.length ? null : f.match(FRASE)?.groups;
  const valor = m ? (parseValor(m.valor.replace(/[.,]$/, "")) ?? 0) * (m.mil ? 1000 : 1) : 0, para = m?.para ?? m?.origem ?? "";
  if (!m || !(valor > 0)) return null;
  // com os acentos, como ela escreveu
  return {
    valor, de: m.de ? t.slice(f.indexOf(` ${m.de}`) + 1).slice(0, m.de.length) : "", para: t.slice(t.length - para.length).toLowerCase(), ganho: t.slice(0, m.ganho.length),
    certo: !m.origem && vaiSozinho(para), ...(m.origem ? { origem: true as const } : {}), ...(QUER_GUARDAR.test(f) ? { quer: true as const } : {}),
  };
}

/**
 * O destino já existe para ela? Só se for uma meta dela. O que ela disse de outro ganho ("a comissão é pra casa") não vale para este:
 * "recebi 2800 de salário, é pra casa" tirava o salário inteiro do livre.
 */
export const jaTemEsse = (d: { metas?: Doc["metas"] }, para: string): boolean => metaDoDestino(para, d.metas) != null;

/**
 * O que quem lê devolveu para um ganho com destino vira uma coisa só: o ganho, que já entra separado. Sem isto, o mesmo dinheiro
 * contava como ganho e como guardado, ou o destino virava regra para todo dinheiro sem nome. Quando ela disse o nome ("comissão") e
 * quem lê devolveu a regra, a regra fica, como sempre ficou. Banco, cartão, mês e dia a dia não são destino, venha de quem vier.
 */
export function juntarDestino(texto: string, lidos: Intent[], separou: PedidoSeparar | null): { intents: Intent[]; separa: PedidoSeparar | null; /** a regra só vale do próximo ganho em diante */ depois?: true } {
  const ganhos = lidos.filter((i) => i.kind === "recebimento"), g = ganhos[0], f = fold(texto);
  if (ganhos.length !== 1 || g.valor == null || (separou && (separou.tipo !== "separar" || separou.grupos.length))) return { intents: lidos, separa: separou };
  const mandouGuardar = JA_GUARDOU.test(f) || /\b(?:guard|poup|separ|junt)/.test(f), fora = (para: string | null | undefined) => Boolean(para && naoEDestino(para));
  const intents = lidos.filter((i) => !(i.kind === "guardar" && fora(i.destino) && !mandouGuardar && Math.abs(i.valor - g.valor!) < 0.005));
  const valem = separou?.tipo === "separar" ? separou.ganhos.filter((x) => ENSINA.test(f) || !fora(x.para)) : [], separa = separou?.tipo === "separar" ? (valem.length ? { ...separou, ganhos: valem } : null) : separou;
  const fica = { intents, separa }, regras = valem, uma = regras.length === 1 ? regras[0] : null;
  const vale = g.de ? destinoDoGanho({ grupos: [], ganhos: regras, em: "" }, g.de) : null, eOMesmo = (a: string, b: string) => chaveDoDono(a) === chaveDoDono(b);
  // "é pra família", "é pra casa", vindo de quem leu: não é uma coisa para a qual se junta, e o salário inteiro não sai do livre por isso
  const serve = (para: string) => mandouGuardar || vaiSozinho(para);
  const lido = lerGanhoComDestino(texto), dito = lido && Math.abs(lido.valor - g.valor) < 0.005 ? lido : null;
  // "e guardei 700" já aconteceu, e "guardar na reserva" já tem o lugar dela: contam como sempre contaram. "É pra reserva" é o destino
  const guardar = JA_GUARDOU.test(f) ? undefined : intents.filter((i) => i.kind === "guardar").find((i) => i.valor > 0 && (dito?.certo ? Math.abs(i.valor - g.valor!) < 0.005 : i.destino && !GUARDAR.test(fold(i.destino)) && !fora(i.destino) && serve(i.destino)));
  const semGuardar = intents.filter((i) => i !== guardar);
  // o destino no lugar do nome ("Reforma"): não é de onde veio
  const com = (para: string) => ({ ...g, de: eOMesmo(g.de, para) ? dito?.de ?? "" : g.de, para: para.toLowerCase(), ...(dito?.origem ? { origem: true as const } : {}), ...(dito?.quer ? { quer: true as const } : {}) });
  // "recebi 2800 de salário, vai pra poupança": pode ser só onde ele caiu. Não vira regra nem guardado; se este é mesmo o ganho principal,
  // quem sabe é o app, na hora de anotar (`paraOndeFoi`)
  const igual = (i: Intent) => i.kind === "guardar" && Math.abs(i.valor - g.valor!) < 0.005, palavra = dito?.para ?? vale ?? (intents.find(igual) as { destino?: string } | undefined)?.destino;
  if (palavra && umaVezPorMes(g.de) && !ganhoDeUmaVez(g.de) && naoTiraDoSalario(palavra) && ONDE_CAIU.test(f) && !QUER_GUARDAR.test(f))
    return { intents: intents.filter((i) => !igual(i)).map((i) => (i !== g ? i : vaiSozinho(palavra) ? com(palavra) : { ...g, talvez: com(palavra) })), separa: ENSINA.test(f) ? separa : null, depois: true };
  // "recebi 1000, 300 é pra viagem": só os 300, e não o ganho inteiro
  if (guardar && Math.abs(guardar.valor - g.valor) > 0.005) return vale && uma && eOMesmo(guardar.destino!, vale) ? { intents, separa: null } : fica;
  if (vale && serve(vale)) return guardar && (dito?.certo || eOMesmo(guardar.destino!, vale)) ? { intents: semGuardar, separa } : fica;
  if (!guardar && intents.some((i) => i.kind === "guardar")) return { ...fica, depois: true };
  // a regra de um nome que ela não disse é só deste dinheiro. "Recebi 500. A comissão é pro aluguel" são duas coisas
  const para = (dito?.certo ? dito.para : null) ?? guardar?.destino ?? (uma && serve(uma.para) && !f.includes(fold(uma.nome)) && (!g.de || eOMesmo(g.de, uma.para)) ? uma.para : null);
  if (para) return { intents: semGuardar.map((i) => (i === g ? com(para) : i)), separa: uma && eOMesmo(uma.para, para) ? null : separa };
  // fora da lista, vale o que quem leu devolveu. Se esse destino já existe para ela, quem sabe é o app, na hora de anotar
  return dito ? { intents: intents.map((i) => (i === g ? { ...g, talvez: com(dito.para) } : i)), separa, depois: true } : { ...fica, depois: true };
}
