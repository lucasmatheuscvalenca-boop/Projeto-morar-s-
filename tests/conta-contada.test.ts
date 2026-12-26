// Quinta rodada do testador (26/12): a conta que ela conta sem o dia, a troca de academia, "2 mil" depois da pergunta do
// empréstimo e o que, sem o cérebro, virava o contrário do que a pessoa disse. Pessoas e valores de mentira.
import assert from "node:assert/strict";
import { test } from "node:test";
import { contaContada, respostaDaContaDita } from "../src/lib/contaContada";
import { contaUmaSituacao } from "../src/lib/conversaLivre";
import { lerPedidoCoordenador } from "../src/lib/coordenadorPedido";
import { numerosFalados } from "../src/lib/falado";
import { lerFontesInteiro } from "../src/lib/fontes";
import { fraseCompletada } from "../src/lib/iniciativa";
import { parseMessage } from "../src/lib/parser";

const HOJE = "2026-12-12";

test("a conta dela, contada sem o dia, não é compra nem gasto de hoje", () => {
  assert.deepEqual(contaContada("minha internet custa 120"), { nome: "internet", valor: 120, jeito: "contou" });
  assert.deepEqual(contaContada("Meu aluguel é R$ 1.350,00 por mês."), { nome: "aluguel", valor: 1350, jeito: "contou" });
  assert.deepEqual(contaContada("troquei de academia, agora é 110"), { nome: "academia", valor: 110, jeito: "trocou" });
  assert.deepEqual(contaContada("mudei de plano de celular, agora pago 60"), { nome: "plano de celular", valor: 60, jeito: "trocou" });
  assert.deepEqual(contaContada("quero mudar de academia, a nova é 70, compensa?"), { nome: "academia", valor: 70, jeito: "pensando" });
  // o aparelho, a conta com o dia, a do mês e a compra são de outros leitores
  for (const t of ["meu celular custa 1.200", "minha internet é 99 dia 20", "minha luz veio 210", "paguei minha academia 90", "troquei de academia", "quero trocar de celular, o novo é 1.800", "a internet custa 120?"]) assert.equal(contaContada(t), null, t);
});

test("a conta que já está anotada só muda com o ok, e a que não está pede o dia", () => {
  const tem = { nome: "Academia", valor: 90 };
  const contou = respostaDaContaDita({ nome: "academia", valor: 110, jeito: "contou" }, tem);
  assert.match(contou.responda!, /90,00 por mês\. Mudou para \*R\$ 110,00\*\?/);
  assert.equal(contou.sim, "academia mudou para 110");
  // o "sim" e o botão mudam a conta fixa
  for (const v of [110, 1350, 89.9]) {
    const r = respostaDaContaDita({ nome: "academia", valor: v, jeito: "trocou" }, tem);
    const [i] = parseMessage(r.leia!, HOJE);
    assert.ok(i.kind === "corrigir" && i.alvo === "conta_fixa" && i.valorNovo === v, r.leia);
  }
  const pensa = respostaDaContaDita({ nome: "academia", valor: 70, jeito: "pensando" }, tem);
  assert.match(pensa.responda!, /R\$ 20,00 a menos por mês\*, R\$ 240,00 em um ano/);
  assert.equal(pensa.leia ?? pensa.sim, undefined);
  assert.match(respostaDaContaDita({ nome: "academia", valor: 90, jeito: "contou" }, tem).responda!, /já está anotado/);
  const nova = respostaDaContaDita({ nome: "internet", valor: 120, jeito: "contou" }, null);
  assert.match(nova.responda!, /Em que dia vence/);
  const [c] = parseMessage(nova.frase!.replace("{dia}", "20"), HOJE);
  assert.ok(c.kind === "contaFixa" && c.valor === 120 && c.dia === 20, JSON.stringify(c));
});

test("'2 mil' completa a pergunta do empréstimo, e 'mil reais' depois do algarismo é dele", () => {
  const e = { nome: "Empréstimo", entrada: false, em: "2026-12-12T12:00:00.000Z", frase: "posso pegar um empréstimo de {v}?" };
  const agora = new Date("2026-12-12T12:01:00.000Z");
  for (const [t, v] of [["2 mil", 2000], ["de 2 mil", 2000], ["2 mil reais", 2000], ["2.000", 2000], ["mil e quinhentos", 1500]] as const) assert.equal(fraseCompletada(t, e, [], agora), `posso pegar um empréstimo de ${v}?`, t);
  assert.equal(fraseCompletada("2", e, [], agora), null);
  for (const [t, v] of [["gastei 2 mil reais no conserto do carro", 2000], ["gastei 3 mil reais na reforma", 3000], ["gastei mil reais na reforma", 1000]] as const) {
    const [i, ...resto] = parseMessage(t, HOJE);
    assert.ok(i.kind === "gasto" && i.valor === v && !resto.length, `${t}: ${JSON.stringify(i)}`);
  }
});

test("os minutos da hora falada não viram valor", () => {
  assert.equal(numerosFalados("almocei às duas e cinquenta, gastei 33"), "almocei às duas e cinquenta, gastei 33");
  assert.equal(numerosFalados("gastei trinta e cinco no almoço"), "gastei 35 no almoço");
});

test("quem recebe por semana e tem outra renda: a da semana vira a do mês", () => {
  const f = lerFontesInteiro("sou motorista de app, tiro uns 600 por semana, tenho pensão de 450 dia 10");
  assert.ok(f?.completo);
  const semana = f!.fontes.find((x) => !x.dias.length)!;
  assert.deepEqual([semana.de, semana.ate, semana.fixo], [2400, 2400, false]);
  assert.equal(f!.fontes.find((x) => x.dias.includes(10))!.de, 450);
});

test("'fechar no positivo' é conversa, e não o 'fecha o mês'", () => {
  assert.ok(!parseMessage("como faço pra fechar dezembro no positivo?", HOJE).some((i) => i.kind === "explicar" || i.kind === "fecharMes"));
  assert.ok(parseMessage("como faço pra fechar o mês?", HOJE).some((i) => i.kind === "explicar"));
});

test("sem o cérebro, o que mexe na reserva, volta pro cartão ou só é plano vira pergunta", () => {
  for (const t of ["gastei 70 que tava guardado, foi no dentista", "gastei 50 da reserva com remedio", "devolvi o casaco e voltou 150 pro cartão", "troquei a netflix pela disney, 28 por mes", "vou guardar 90"]) assert.ok(contaUmaSituacao(t), t);
  for (const t of ["guardei 90", "gastei 50 no remédio", "recebi 150 do casaco", "tirei 70 da reserva"]) assert.ok(!contaUmaSituacao(t), t);
});

test("'ops, o lanche custou 26' corrige o lanche; 'com a reserva' não é o nome da compra", () => {
  const [i] = parseMessage("ops, o lanche custou 26", HOJE);
  assert.ok(i.kind === "corrigir" && i.valorNovo === 26 && i.alvo === "gasto");
  const p = lerPedidoCoordenador("dá pra comprar um sofá de 1.500 com o que guardei?", HOJE);
  assert.ok(p?.tipo === "comprar" && p.preco === 1500 && !/guard/i.test(p.descricao), JSON.stringify(p));
});
