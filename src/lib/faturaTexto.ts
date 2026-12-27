// "quanto tá a fatura?", "minha fatura", "qual o limite do meu cartão?": a mesma conta da tela do cartão, em texto.
import { contaDoLimite, datasDaFatura, resumoDoCartao } from "./cartaoResumo";
import { addMonths, formatDay, monthKeyOf, monthName } from "./dates";
import { faturaPedida, mesMaisPerto } from "./faturaPedida";
import { listaCartoes, type Bill, type Settings } from "./finance";
import { money, r2 } from "./money";
import { fold } from "./text";

const PERGUNTA = /^(?:(?:e|a|as|o|minha|minhas|meu|meus|oi|banqueiro|me (?:diz|fala|mostra|manda)|mostra|ver|quero ver|qual|quais|quanto|como|cade|quando|to|tou|estou|devo)\s+)+/;
const TEM_FATURA = /\b(?:faturas?)\b/;
const TEM_LIMITE = /\blimites? (?:d[oae]s? |no |tenho )?(?:meus? )?(?:cartao|cartoes|credito)\b|\bquanto (?:eu )?(?:ainda )?tenho de limite\b|\b(?:qual|quanto) (?:e |o |meu |que |sobra )*(?:de )?limite(?: livre)?$|\blimite (?:d[oa] )?\w+$/;
const DEVENDO = /\b(?:devendo|devo) (?:quanto )?(?:n[oa]s?|d[oa]s?) cart(?:ao|oes)\b|\b(?:quanto) (?:eu )?(?:to |tou |estou )?dev(?:o|endo) (?:n[oa]s?|d[oa]s?) cart(?:ao|oes)\b/;
/** "quando fecha meu cartão?", "que dia vence o cartão do Inter?" */
const QUANDO = /\b(?:quando|que dia|qual (?:e )?o? ?dia)\b.*\b(?:fecha|vence|vira)\b.*\b(?:cart(?:ao|oes)|faturas?)\b|\b(?:cart(?:ao|oes)|faturas?)\b.*\b(?:fecha|vence|vira)\b.*\b(?:quando|que dia)\b/;
/** Quer outra coisa: o que gastou, cadastrar, pagar, mudar, o limite do dia ou de uma categoria. */
const OUTRA_COISA = /\b(gastei|gasto|gastos|gastar|comprei|compras?|paguei|pagar|pago|adiantei|categoria|hoje|dia|semana|apaga|tira|muda|errad[oa]|por que|porque|pdf|csv|arquivo|mandar|enviar|parcelar|parcelada|minimo)\b/;

/** `f`: a mensagem sem acento e em minúsculas, sem número. */
export function lerPerguntaDaFatura(f: string): { limite: boolean; texto: string; proxima?: true } | null {
  const t = f.replace(/[?!.,;:]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 80 || /\d|\n/.test(f)) return null;
  if (QUANDO.test(t)) return { limite: false, texto: t.replace(/\b(?:quando|que|qual|dia|e|o|a|do|da|meu|minha|cart(?:ao|oes)|faturas?|fecha|vence|vira)\b/g, " ").replace(/\s+/g, " ").trim() };
  if (OUTRA_COISA.test(t)) return null;
  if (TEM_LIMITE.test(t) && /\b(?:limite|limites)\b/.test(t)) return { limite: true, texto: t.replace(/\b(?:limites?|livre|ainda|tenho|sobra|qual|quanto|que|e|meu|meus)\b/g, " ").replace(/\s+/g, " ").trim() };
  if (DEVENDO.test(t)) return { limite: false, texto: "" };
  if (/^limites?$/.test(t)) return { limite: true, texto: "" };
  if (/^(?:meus? )?(?:cartao|cartoes)$|^(?:e |como |cade )?(?:ta|esta|estao|tao|anda|vai|vao)? ?(?:o |os )?(?:meus? )?(?:cartao|cartoes)$/.test(t)) return { limite: false, texto: "" };
  // "quando vence a fatura?" já tem a resposta dela (paga, em aberto, o dia)
  if (!TEM_FATURA.test(t) || /\bvence[mu]?\b/.test(t)) return null;
  // "fatura", "minha fatura do Inter", "quanto falta da fatura?", "quando vence a fatura?"
  if (!PERGUNTA.test(t) && !/^faturas?\b/.test(t) && !/\bquanto$/.test(t) && !/^(?:veio|deu|ficou|fechou|vai vir) quanto\b/.test(t)) return null;
  const texto = t.replace(/\b(?:quanto|qual|quais|quando|como|cade|falta|faltam|valor|esta|ta|to|tou|tenho|devo|devendo|vence|vencem|fecha|fecham|veio|deu|ficou|vai|vir|vira|ser|dar|proximo|outro|mes|que vem|me|diz|fala|mostra|manda|ver|quero|minha|minhas|meu|e|que|ja|ainda|aberta|atual|agora|mesmo|proxima|oi|banqueiro|pra|para|pagar)\b/g, " ").replace(/\s+/g, " ").trim();
  return { limite: false, texto, ...(/\b(?:mes que vem|proximo mes|outro mes|proxima fatura|que vem)\b/.test(t) ? { proxima: true as const } : {}) };
}

type Dados = { settings: Settings; bills: readonly Bill[]; faturasPagas?: Record<string, boolean>; faturasParciais?: Record<string, number> };

export function faturaTexto(d: Dados, hoje: string, pedido: { limite?: boolean; texto?: string; proxima?: boolean }): string {
  const cartoes = listaCartoes(d.settings);
  if (!cartoes.length) return "Você ainda não tem cartão cadastrado. Para cadastrar, mande: *meu cartão fecha dia 26 e vence dia 3*.";
  const quer = faturaPedida(pedido.texto ?? "", cartoes);
  const deste = quer.cartoes ? cartoes.filter((c) => quer.cartoes!.includes(c.id)) : cartoes;
  const mesHoje = monthKeyOf(hoje);
  const mes = quer.mes ? mesMaisPerto(quer.mes, mesHoje) : pedido.proxima ? addMonths(mesHoje, 1) : mesHoje;
  const nome = (n?: string | null) => (n ? ` do ${n}` : " do cartão");
  let total = 0;
  const blocos = deste.map((cart) => {
    const r = resumoDoCartao(cart, cartoes, d.bills, { faturasPagas: d.faturasPagas ?? {}, faturasParciais: d.faturasParciais }, hoje, mes);
    const l = contaDoLimite(r.limiteUsado, cart.limite);
    const limite = cart.limite
      ? l.passou > 0.004 ? `Limite: passou *${money(l.passou)}* dos ${money(cart.limite)}.` : `Limite: *${money(l.livre)}* livres de ${money(cart.limite)}.`
      : pedido.limite ? `Ainda não sei o limite${nome(cart.nome)}. Para contar com ele, toque no cartão na tela do Mês e em Editar.` : "";
    if (pedido.limite) return limite.replace(/^Limite/, `*Limite${nome(cart.nome)}*`);
    // o que ela ainda vai comprar já está no valor, mas não é compra
    const nela = r.fats.get(r.chaveF) ?? [], falta = nela.filter((i) => i.aindaVem);
    const n = nela.length - falta.length, previsto = falta.length ? `, contando ${money(falta.reduce((s, i) => s + i.valor, 0))} que você ainda vai gastar` : "";
    const cab = `*Fatura${nome(cart.nome)}* · ${monthName(r.chaveF).toLowerCase()}`;
    if (r.valorF < 0.005) {
      if (quer.mes || pedido.proxima) return `${cab}\nNenhuma compra anotada nela. Vence dia ${formatDay(r.venceF)}.`;
      // sem compra nenhuma, a que interessa é a que ainda recebe compras (antes dizia o vencimento que já tinha passado)
      let k = addMonths(mesHoje, -1);
      while (hoje >= datasDaFatura(cart, k).fecha) k = addMonths(k, 1);
      const { fecha, vence } = datasDaFatura(cart, k);
      return [`*Fatura${nome(cart.nome)}* · ${monthName(k).toLowerCase()}`, `Nenhuma compra anotada nela. Fecha dia ${formatDay(fecha)} e vence dia ${formatDay(vence)}.`, limite].filter(Boolean).join("\n");
    }
    total = r2(total + r.aPagarF);
    const quanto = r.pagaF ? `Paga: ${money(r.valorF)}.` : r.jaPagoF > 0.004 ? `Faltam *${money(r.aPagarF)}* (de ${money(r.valorF)}; ${money(r.jaPagoF)} já pagos).` : n ? `*${money(r.valorF)}* em ${n} ${n === 1 ? "compra" : "compras"}${previsto}.` : `*${money(r.valorF)}*${previsto}.`;
    const datas = r.pagaF ? "" : r.estadoF === "aberta" ? `Ainda aberta: fecha dia ${formatDay(r.fechaF)} e vence dia ${formatDay(r.venceF)}.` : r.venceF < hoje ? `Venceu dia ${formatDay(r.venceF)} e está em aberto. Se já pagou, mande *paguei a fatura${cart.nome ? ` do ${cart.nome}` : ""}*.` : `Já fechou. Vence ${r.venceF === hoje ? "hoje" : `dia ${formatDay(r.venceF)}`}.`;
    return [cab, quanto, datas, limite].filter(Boolean).join("\n");
  });
  if (!pedido.limite && deste.length > 1 && total > 0.004) blocos.push(`Somando tudo: *${money(total)}* a pagar.`);
  return blocos.join("\n\n");
}

/** "fatura da Claro": o nome não é de nenhum cartão daqui. */
export const faturaDeOutraConta = (s: Settings, texto: string): boolean => {
  const cartoes = listaCartoes(s);
  return Boolean(cartoes.length && fold(texto).trim() && faturaPedida(texto, cartoes).outra);
};
