// De que banco é o cartão: para a fatura aparecer com o símbolo do banco (Nubank, Itaú…) e não com um cartão genérico.
import { bancoConhecido, nomeBanco } from "./bancos";
import { cartaoDaCompra, type Bill, type CartaoCfg } from "./finance";

/**
 * O banco do cartão: o nome que a pessoa deu ao cartão ("Nubank", "Itaú Platinum"), ou o do arquivo da fatura que ela
 * mandou (o arquivo do Nubank diz que é Nubank). Null quando não dá para saber.
 */
export function bancoDoCartao(
  cart: Pick<CartaoCfg, "id" | "nome">,
  cartoes: readonly CartaoCfg[],
  bills: readonly Pick<Bill, "noCartao" | "cartaoId" | "banco" | "origem">[],
): string | null {
  if (cart.nome && bancoConhecido(cart.nome)) return nomeBanco(cart.nome);
  for (let i = bills.length - 1; i >= 0; i--) {
    const b = bills[i];
    if (b.noCartao && b.origem === "fatura" && b.banco?.trim() && cartaoDaCompra(b, [...cartoes]) === cart.id) return nomeBanco(b.banco);
  }
  return null;
}
