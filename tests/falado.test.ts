// O valor falado por extenso vira algarismo antes de ler; o que não é dinheiro nem dia fica como veio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { numerosFalados } from "../src/lib/falado";

test("valores falados viram algarismo", () => {
  for (const [a, b] of [
    ["cento e trinta e cinco e cinquenta na feira", "135,50 na feira"],
    ["vinte e sete e noventa no lanche", "27,90 no lanche"],
    ["quarenta e dois e cinquenta de gasolina", "42,50 de gasolina"],
    ["vinte e cinquenta na padaria", "20,50 na padaria"],
    ["duzentos e cinquenta no mercado", "250 no mercado"],
    ["duzentos e cinquenta e cinco", "255"],
    ["meu fixo é mil e quinhentos dia dez e ganho mais uns quatrocentos de gorjeta", "meu fixo é 1500 dia 10 e ganho mais uns 400 de gorjeta"],
    ["ganho mil e duzentos dia cinco e uns trezentos de gorjeta", "ganho 1200 dia 5 e uns 300 de gorjeta"],
    ["dois mil e trezentos", "2300"],
    ["três mil e quinhentos e cinquenta", "3550"],
    ["vinte e cinco mil", "25000"],
    ["gastei mil no conserto", "gastei 1000 no conserto"],
    ["paguei dois e quinhentos no notebook", "paguei 2500 no notebook"],
    ["posso comprar uma tv de mil e novecentos em doze vezes?", "posso comprar uma tv de 1900 em 12 vezes?"],
    ["em três vezes", "em 3 vezes"],
    ["cinco reais de bala", "5 reais de bala"],
    ["vinte e poucos no estacionamento", "20 no estacionamento"],
    ["entre vinte e trinta", "entre 20 e 30"],
    ["recebo dia cinco e vinte", "recebo dia 5 e 20"],
    ["comissão dia dez e dia vinte e cinco", "comissão dia 10 e dia 25"],
  ] as const) assert.equal(numerosFalados(a), b, a);
});

test("o que não é valor fica como veio", () => {
  for (const f of ["e se for 2 mil?", "3 mil e quinhentos", "um celular de 2,5 mil", "comprei uma pizza e dois refrigerantes", "mil desculpas", "tenho mil coisas pra fazer", "mil e uma noites", "faz quinze anos", "vieram dez pessoas", "um dia eu guardo", "paguei as duas contas", "me lembra em cinco minutos", "são três amigos", "oi", ""]) assert.equal(numerosFalados(f), f, f);
});
