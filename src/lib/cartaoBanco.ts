// De que banco é o cartão: para a fatura aparecer com o símbolo do banco (Nubank, Itaú…) e não com um cartão genérico.
import { bancoConhecido, nomeBanco } from "./bancos";
import { cartaoDaCompra, type Bill, type CartaoCfg } from "./finance";

/**
 * O banco do cartão: o nome que a pessoa deu ao cartão ("Nubank", "Itaú Platinum"), ou o do arquivo da fatura que ela
 * mandou (o arquivo do Nubank diz que é Nubank). Null quando não dá para saber.
 */
/** O banco escolhido no cadastro do cartão (a chave de cartoesVisual.ts) pelo nome que as marcas conhecem. */
const NOME_DA_CHAVE: Record<string, string> = {
  nubank: "Nubank", itau: "Itaú", bradesco: "Bradesco", bb: "Banco do Brasil", santander: "Santander", caixa: "Caixa",
  inter: "Inter", c6: "C6", picpay: "PicPay", mercadopago: "Mercado Pago", xp: "XP",
};

export function bancoDoCartao(
  cart: Pick<CartaoCfg, "id" | "nome"> & { banco?: string },
  cartoes: readonly CartaoCfg[],
  bills: readonly Pick<Bill, "noCartao" | "cartaoId" | "banco" | "origem">[],
): string | null {
  if (cart.banco && NOME_DA_CHAVE[cart.banco]) return NOME_DA_CHAVE[cart.banco];
  if (cart.nome && bancoConhecido(cart.nome)) return nomeBanco(cart.nome);
  for (let i = bills.length - 1; i >= 0; i--) {
    const b = bills[i];
    if (b.noCartao && b.origem === "fatura" && b.banco?.trim() && cartaoDaCompra(b, [...cartoes]) === cart.id) return nomeBanco(b.banco);
  }
  return null;
}
