// O que o banqueiro sabe antes de conversar: quanto está separado para guardar, a fatura, quem deve, e o que ainda não saiu.
// E as contas simples que ele pode fazer na resposta. Pessoa e valores inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { respostaSegura } from "../src/lib/quadro";
import { exemplosDosComandos } from "../src/lib/comandos";
import { perguntaDePrivacidade } from "../src/lib/conversaLivre";

const apertado = `Livre até o fim de dezembro: -R$ 569,00 para 20 dias (R$ 0,00 por dia).
Separado para guardar neste mês: R$ 570,00 (ainda não guardou), já descontado do livre. Se não guardar nada, pagas todas as contas sobram R$ 1,00.
Vai entrar: 5/1 Salário R$ 1.900,00.
Vai sair: atrasada desde 10/12: Aluguel R$ 1.300,00; 15/12 Internet R$ 100,00; 20/12 Luz R$ 180,00. Tudo isso já está descontado do livre.
Ainda falta pagar neste mês: R$ 1.580,00 (3 contas).`;
const folgado = `Livre até o fim de dezembro: R$ 134,60 para 20 dias (R$ 6,73 por dia).
Separado para guardar neste mês: R$ 840,00 (ainda não guardou), já descontado do livre. Se não guardar nada, pagas todas as contas sobram R$ 974,60.
Vai entrar: 5/1 Salário R$ 2.800,00.`;
const passa = (quadro: string, r: string, mensagem = "vou conseguir fechar o mês?") => respostaSegura(r, { quadro, mensagem, hoje: "2026-12-12" }) !== null;

test("não assusta quem tem dinheiro: o que falta para guardar não é falta para pagar as contas", () => {
  assert.equal(passa(apertado, "Faltam R$ 569,00 para dezembro fechar."), false);
  assert.equal(passa(apertado, "Você está R$ 569,00 no vermelho este mês."), false);
  assert.equal(passa(apertado, "As contas cabem: pagando tudo, sobram R$ 1,00. Só não dá para guardar os R$ 570,00 que você separa."), true);
  assert.equal(passa(apertado, "Fecha no justo. O livre está em -R$ 569,00 porque conta os R$ 570,00 de guardar."), true);
});

test("o que sobra sem guardar nada só pode ser dito com o que está separado", () => {
  assert.equal(passa(folgado, "Fecha. Pagando tudo, sobram R$ 974,60. Desses, R$ 840,00 são para guardar, e ficam R$ 134,60 livres."), true);
  assert.equal(passa(folgado, "Você pode gastar R$ 974,60 até o fim do mês."), false);
  assert.equal(passa(folgado, "Sobram R$ 974,60 para você gastar."), false);
});

test("até o Natal: o valor por dia vezes os dias, sem passar do livre", () => {
  const p = "qto eu ainda posso gasta ate o natal?";
  assert.equal(passa(folgado, "Uns R$ 94,22 até o Natal: são 14 dias a R$ 6,73.", p), true);
  assert.equal(passa(folgado, "Faltam 13 dias para o Natal, dia 25. Dá R$ 87,49 no total, R$ 6,73 por dia.", p), true);
  assert.equal(passa(folgado, "Até o Natal você pode gastar R$ 300,00.", p), false);
  assert.equal(passa(folgado, "Uns R$ 112,00 até o Natal: são 14 dias a R$ 6,73.", p), false);
});

test("porcentagem e multiplicação do que ela disse", () => {
  assert.equal(passa(folgado, "Dá R$ 48,00.", "qnt é 15% de 320"), true);
  assert.equal(passa(folgado, "Guardando R$ 200,00 por mês, em 7 meses você junta R$ 1.400,00.", "e se eu guardar so 200 por mes?"), true);
  assert.equal(passa(folgado, "Guardando R$ 200,00 por mês, em 7 meses você junta R$ 1.700,00.", "e se eu guardar so 200 por mes?"), false);
});

test("quem vê o que eu falo: a resposta é a do app, com o que é verdade", () => {
  assert.ok(exemplosDosComandos().some((x) => x.frase === "quem vê o que eu falo?"));
  assert.equal(perguntaDePrivacidade("quem vê o que eu falo?"), true);
});
