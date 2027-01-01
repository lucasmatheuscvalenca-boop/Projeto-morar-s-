// O que a resposta diz quando ela conta mais uma coisa de um pagamento que já está anotado: "foi no Pix", "foi no cartão", "não, foram 150". Não é outro
// pagamento: a frase diz o que mudou e, se for de uma dívida, quanto falta. Antes, "foi no Pix" respondia "Anotado: R$ 500,00", como se fosse mais um.
import { comArtigo, feminino, type Divida } from "./coordenador";
import { monthKeyOf, monthName } from "./dates";
import { money } from "./money";
import type { Intent } from "./parser";
import type { Doc } from "./store";

const DIVIDA = /^Dívida: /, daPessoa = (nome: string) => `d${feminino(nome) ? "a" : "o"} ${nome}`;

/** Quanto falta da dívida que mudou, e se a que tinha acabado voltou. "": nenhuma mudou. */
export function comoVoltouADivida(antes: Divida[] | undefined, d: Pick<Doc, "dividas">, falta = "Faltam"): string {
  const agora = d.dividas?.find((x) => antes?.find((y) => y.id === x.id)?.saldo !== x.saldo), era = agora && antes?.some((y) => y.id === agora.id);
  if (agora) return `${era ? falta : "A dívida voltou: faltam"} *${money(agora.saldo)}*.`;
  return antes?.some((y) => !d.dividas?.some((x) => x.id === y.id)) ? "Com isso, a dívida acabou." : "";
}

/** "Não, foram 150", depois de "paguei 200 da tia". Null: o gasto não é de uma dívida, ou ela não mudou. */
export function corrigiuADivida(antes: Divida[] | undefined, d: Pick<Doc, "dividas">, conta: string, era: number, agora: number): string | null {
  const como = DIVIDA.test(conta) ? comoVoltouADivida(antes, d) : "";
  return como && `Corrigi: você pagou *${money(agora)}* ${daPessoa(conta.replace(DIVIDA, ""))}, e não ${money(era)}. ${como}`;
}

/** "Foi no Pix", "foi no cartão", logo depois de pagar uma dívida ou uma conta: o que mudou. Null: é um gasto comum, que responde como sempre. */
export function disseComoPagou(it: Intent, d: Pick<Doc, "dividas">, hoje: string, eraNoCartao: boolean): string | null {
  const noCartao = it.kind === "gasto" ? it.noCartao || (it.parcelas ?? 1) > 1 : it.kind === "pagar" && Boolean(it.noCartao), forma = it.kind === "gasto" || it.kind === "pagar" ? it.forma : undefined, vezes = it.kind === "gasto" ? it.parcelas : it.kind === "pagar" ? it.noCartao?.parcelas : undefined;
  const onde = noCartao ? `no *cartão*${vezes && vezes > 1 ? `, em ${vezes}x` : ""}` : forma === "pix" ? "no *Pix*" : forma === "debito" ? "no *débito*" : forma === "dinheiro" ? "em *dinheiro*" : "";
  if (!onde) return null;
  if (it.kind === "gasto" && it.abateu && DIVIDA.test(it.descricao)) {
    const x = d.dividas?.find((y) => y.id === it.abateu!.divida), um = it.valor < 2;
    return `Certo, ${um ? "o" : "os"} *${money(it.valor)}* ${daPessoa(it.descricao.replace(DIVIDA, ""))} ${um ? "foi" : "foram"} ${onde}. ${x ? `Continuam faltando *${money(x.saldo)}*.` : "A dívida continua quitada."}`;
  }
  if (it.kind !== "pagar" || it.valor == null || noCartao === eraNoCartao) return null;
  const um = it.valor < 2, mes = it.mesCerto && it.mesCerto !== monthKeyOf(hoje) ? ` de ${monthName(it.mesCerto).split(" ")[0].toLowerCase()}` : "", nome = comArtigo(it.descricao), [artigo] = nome.split(" ", 1);
  const conta = /^[ao]s?$/.test(artigo) ? `${artigo} *${it.descricao}*` : `*${it.descricao}*`, foi = /s$/.test(artigo) ? "foram" : "foi";
  return `Certo, ${conta}${mes} ${foi} ${onde}: ${money(it.valor)} ${noCartao ? `${um ? "voltou" : "voltaram"} para a conta, e ${um ? "vai" : "vão"} para a fatura` : `${um ? "saiu" : "saíram"} da conta, e não ${um ? "vai" : "vão"} mais para a fatura`}.`;
}

/** O "desfazer" de uma anotação refeita ("foi no cartão"): da mensagem de antes, só o que voltou, e não o que ela tinha anotado junto. */
export function soOQueVoltou(resumo: string, nome: string | undefined): string {
  const partes = resumo.split(" | ").map((x) => x.split("\n")[0]), dela = nome ? partes.filter((x) => x.includes(nome)) : [];
  return (dela.length ? dela : partes).join(" | ").replace(/^Anotado: /, "");
}
