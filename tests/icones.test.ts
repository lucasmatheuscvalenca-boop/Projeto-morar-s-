// O símbolo de cada lançamento combina com o nome: telefone com celular, casa com casa, academia com haltere,
// a marca (NuCel é do Nubank) e o banco da fatura e do débito automático.
import { test } from "node:test";
import assert from "node:assert/strict";
import { iconeDoNome, operacaoDoBanco } from "../src/lib/icones";
import { marcaDe } from "../src/lib/marcas";
import { CAT_VISUAL, categorizar } from "../src/lib/categorias";
import { bancoDoCartao } from "../src/lib/cartaoBanco";
import { aPagarDaFatura, contaDoLimite } from "../src/lib/cartaoResumo";
import type { CartaoCfg } from "../src/lib/finance";

test("o desenho vem do que o nome diz", () => {
  const casos: [string, string | null][] = [
    ["Telefone", "telefone"],
    ["Celular novo", "telefone"],
    ["Parcela casa", "casa"],
    ["Aluguel", "casa"],
    ["Condomínio", "casa"],
    ["Academia", "haltere"],
    ["Mensalidade da academia", "haltere"],
    ["Internet", "wifi"],
    ["Conta de luz da casa", "raio"],
    ["Conta de água", "gota"],
    ["Gás", "chama"],
    ["Gasolina", "bomba"],
    ["Seguro da casa", "escudo"],
    ["Farmácia", "pilula"],
    ["Uni Espresso", "cafe"],
    ["Passagem SP", "aviao"],
    ["Óculos", "oculos"],
    ["Computador", "computador"],
    ["Ração do Thor", "pata"],
    ["Presente da mãe", "presente"],
    ["Hotel", "cama"],
    ["Ônibus", "onibus"],
    // o que não é: fica o da categoria
    ["Água de coco", null],
    ["Casamento da prima", null],
    ["Casacor", null],
    ["Mercado", null],
    ["", null],
  ];
  for (const [nome, esperado] of casos) assert.equal(iconeDoNome(nome), esperado, nome);
});

test("contas e assinaturas: um recibo, não mais o raio (o raio fica para a conta de luz)", () => {
  assert.equal(categorizar("Telefone"), "Contas e assinaturas");
  assert.equal(CAT_VISUAL["Contas e assinaturas"].icone, "recibo");
});

test("marcas: NuCel é do Nubank; as que já existiam continuam", () => {
  assert.equal(marcaDe("Plano de celular Nucel")?.logo, "nubank");
  assert.equal(marcaDe("NuCel")?.logo, "nubank");
  assert.equal(marcaDe("Nu Cel")?.logo, "nubank");
  assert.equal(marcaDe("Uber - NuPay")?.nome, "Uber");
  assert.equal(marcaDe("Smart Fit")?.nome, "Smart Fit");
  assert.equal(marcaDe("Nucleo de estudos"), null);
});

test("operação do banco: o símbolo é o do banco de onde veio", () => {
  for (const n of ["Débito automático em conta", "Tarifa", "Anuidade", "IOF de compra internacional", "Cartão de crédito", "Fatura"]) assert.equal(operacaoDoBanco(n), true, n);
  for (const n of ["Mercado", "Telefone", "Uber"]) assert.equal(operacaoDoBanco(n), false, n);
});

test("banco do cartão: pelo nome do cartão ou pelo arquivo da fatura", () => {
  const principal: CartaoCfg = { id: "principal", nome: "Cartão", fechamento: 26, vencimento: 1, limite: 700, desde: "2026-11-01" };
  const itau: CartaoCfg = { id: "c2", nome: "Itaú Platinum", fechamento: 20, vencimento: 27, limite: null, desde: "2026-11-01" };
  const cartoes = [principal, itau];
  assert.equal(bancoDoCartao(itau, cartoes, []), "Itaú");
  assert.equal(bancoDoCartao(principal, cartoes, []), null, "sem nome de banco e sem arquivo: não sabe");
  const compras = [
    { noCartao: true, cartaoId: null, banco: "Nubank", origem: "fatura" as const },
    { noCartao: true, cartaoId: "c2", banco: "Itaú", origem: "fatura" as const },
  ];
  assert.equal(bancoDoCartao(principal, cartoes, compras), "Nubank", "o arquivo da fatura do Nubank diz que o cartão é Nubank");
  assert.equal(bancoDoCartao({ ...principal, nome: "Nubank" }, cartoes, []), "Nubank");
});

test("fatura e limite em palavras: 881,60 de compras, 150 já pagos, limite 700", () => {
  assert.equal(aPagarDaFatura(881.6, 150), 731.6);
  assert.equal(aPagarDaFatura(100, 150), 0, "pagou mais que a fatura: nada a pagar");
  assert.equal(aPagarDaFatura(100, -5), 100);
  assert.deepEqual(contaDoLimite(731.6, 700), { livre: 0, passou: 31.6, fracao: 1 });
  assert.deepEqual(contaDoLimite(431.6, 700), { livre: 268.4, passou: 0, fracao: 431.6 / 700 });
  assert.deepEqual(contaDoLimite(100, null), { livre: 0, passou: 0, fracao: 0 });
});
