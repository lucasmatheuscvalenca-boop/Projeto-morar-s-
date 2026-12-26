// "Pode gastar", "sobra", "por dia" e "salário" na resposta escrita na hora: o número certo no lugar errado não sai.
// Pessoa e valores inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { respostaSegura } from "../src/lib/quadro";

const quadro = `Livre até o fim de dezembro: R$ 61,00 para 20 dias (R$ 3,05 por dia).
Vai entrar: 20/12 Comissão R$ 900,00 (valor que varia: esta é a previsão pelos meses fracos); 5/1 Salário R$ 2.800,00; 10/1 Reembolso de combustível R$ 300,00.
Vai sair: atrasada desde 10/12: Aluguel R$ 1.300,00; 15/12 Internet R$ 100,00; 20/12 Luz R$ 180,00. Tudo isso já está descontado do livre.
Ainda falta pagar neste mês: R$ 1.580,00 (3 contas).
Costuma gastar R$ 518,00 por mês no dia a dia.
Guardado: nada anotado.
Depois das contas e do que separa para guardar, deve sobrar: janeiro R$ 1.085,00; fevereiro R$ 1.085,00; março R$ 1.085,00.
Recebe também, com valor que varia: Comissão: dia 20, de R$ 900,00 a R$ 1.350,00.`;
const passa = (r: string, mensagem = "e aí, como eu tô?") => respostaSegura(r, { quadro, mensagem, hoje: "2026-12-12" }) !== null;

test("número certo no lugar errado: a resposta não sai", () => {
  for (const r of [
    "Você pode gastar R$ 2.800,00 até o fim do mês.",
    "Você pode gastar R$ 900,00 até o fim do mês.",
    "Dá para gastar R$ 900,00 por dia.",
    "Pode gastar R$ 100,00 por dia tranquilo.",
    "Sobram R$ 1.300,00 para gastar.",
    "Hoje sobram R$ 1.085,00 para você.",
    "Seu salário é de R$ 900,00.",
    "O salário cai dia 20.",
    "Você tem R$ 900,00 livres.",
    "Quem cuida disso é o administrador.",
  ]) assert.equal(passa(r), false, r);
  assert.equal(passa("Pode sim, dá para gastar R$ 900,00 nisso.", "posso gastar 900 num celular?"), false);
});

test("número certo no lugar certo: a resposta sai", () => {
  for (const r of [
    "Você tem R$ 61,00 livres até o fim de dezembro, R$ 3,05 por dia.",
    "Dá para gastar R$ 61,00 até o fim do mês.",
    "Dá para gastar R$ 3,05 por dia.",
    "Seu salário de R$ 2.800,00 cai dia 5.",
    "Em janeiro deve sobrar R$ 1.085,00.",
    "Em janeiro dá para gastar até R$ 1.085,00.",
    "Depois das contas, sobram R$ 1.085,00 por mês.",
    "Quando a comissão cair, dia 20, você pode gastar até R$ 900,00.",
    "A comissão costuma cair dia 20, perto de R$ 900,00.",
    "Não dá para gastar R$ 900,00 agora.",
    "Falta pagar R$ 1.580,00 neste mês: aluguel, internet e luz.",
  ]) assert.equal(passa(r), true, r);
  assert.equal(passa("Pode, sim. Gastando R$ 50,00, sobram R$ 11,00 até o fim do mês.", "posso gastar 50 hoje?"), true);
});

test("o mesmo erro dito de outro jeito também não sai", () => {
  for (const r of [
    "Ainda dá para você gastar R$ 1.350,00 até o fim do mês.",
    "Você tem R$ 2.800,00 disponíveis para este mês.",
    "Cabe gastar até R$ 900,00 sem susto.",
    "Você tem R$ 2.800,00 na conta.",
    "Hoje você tem R$ 900,00 para gastar.",
    "Seu saldo é R$ 2.800,00.",
    "Gaste no máximo R$ 900,00 até o fim do mês.",
    "Seu limite do mês é R$ 900,00.",
    "Você está com R$ 1.300,00 em conta.",
    "Tem folga de R$ 900,00 neste mês.",
    "Cabe um gasto de até R$ 900,00.",
    "A luz é R$ 1.300,00 e vence dia 15.",
    "O aluguel é R$ 180,00.",
    "Aluguel: R$ 100,00.",
  ]) assert.equal(passa(r), false, r);
});

test("o certo, dito desses outros jeitos, sai", () => {
  for (const r of [
    "Ainda dá para você gastar R$ 61,00 até o fim do mês.",
    "Você tem R$ 61,00 disponíveis para este mês.",
    "Em janeiro deve ter folga de R$ 1.085,00.",
    "O aluguel de R$ 1.300,00 está atrasado desde o dia 10.",
    "A luz é R$ 180,00 e a internet, R$ 100,00.",
    "São R$ 100,00 da internet mais R$ 180,00 da luz: R$ 280,00.",
    "A comissão pode ir até R$ 1.350,00.",
    "Se você gastar R$ 900,00 agora, o mês fecha no vermelho.",
    "Caem R$ 2.800,00 na conta dia 5.",
    "O reembolso de combustível de R$ 300,00 cai dia 10.",
  ]) assert.equal(passa(r), true, r);
  assert.equal(passa("Com esses R$ 1.090,00 na conta, dá para pagar a luz.", "tenho 1.090 no banco"), true);
});
