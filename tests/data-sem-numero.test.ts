// "A comissão atrasou pra segunda": ela não disse o número, o cérebro escreve "14 de dezembro" e o app confere fazendo a mesma conta.
// Achado da prova de entendimento de 30/12: o app barrava e pedia "outras palavras". Pessoa e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { base, com, dir, ganho, pessoa, type Fala } from "./rev-lib";
import { datasSemNumero } from "../src/lib/adiado";
import { comandoValido } from "../src/lib/comandos";
import { feiraPorExtenso } from "../src/lib/falado";
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const SAB = "2026-12-12"; // sábado
const dia = async (f: Fala, nome: string) => { const i = (await f.ler()).incomes.find((x: any) => x.descricao === nome); return `${i.month} ${i.dia}`; };

test("as datas ditas sem número, com o mês e o ano virando", () => {
  for (const [t, certo] of [["atrasou pra segunda", ["2026-12-14"]], ["só sexta-feira", ["2026-12-18"]], ["só sábado", ["2026-12-19"]], ["amanhã", ["2026-12-13"]], ["depois de amanhã", ["2026-12-14"]], ["daqui a três dias", ["2026-12-15"]],
    ["daqui a 2 semanas", ["2026-12-26"]], ["no fim do mês", ["2026-12-31"]], ["segunda que vem", ["2026-12-14", "2026-12-21"]], ["quando der", []], ["segunda parcela", []], ["vai atrasar mais 2 dias", []], ["só no último dia do mês", ["2026-12-31"]], ["a segunda via do boleto", []],
    ["era segunda, ficou pra sexta", ["2026-12-18"]], ["cai sexta em vez de segunda", ["2026-12-18"]], ["não é mais na quinta, é na terça", ["2026-12-15"]], ["no fim do mês que vem", ["2027-01-31"]], ["final do próximo mês", ["2027-01-31"]]] as [string, string[]][]) assert.deepEqual(datasSemNumero(t, SAB), certo, t);
  assert.deepEqual(datasSemNumero("só sexta", "2026-12-30"), ["2027-01-01"]); assert.deepEqual(datasSemNumero("daqui a dez dias", "2026-12-30"), ["2027-01-09"]);
  assert.deepEqual(datasSemNumero("no final do mês", "2027-02-10"), ["2027-02-28"]);
});

test("o app aceita o dia que o cérebro calculou, e só ele", () => {
  const vale = (frase: string, mensagem: string) => comandoValido(frase, { mensagem, conversa: "", aberto: "", quadro: "", contextos: [], hoje: SAB });
  assert.ok(vale("a comissão passa para 14 de dezembro", "a comissão atrasou pra segunda"));
  assert.ok(vale("a comissão e a aula particular passam para 18 de dezembro", "a comissão e a aula só caem sexta"));
  for (const [f, m] of [["a comissão passa para 15 de dezembro", "a comissão atrasou pra segunda"], ["a comissão passa para 14 de janeiro", "a comissão atrasou pra segunda"], ["a comissão passa para 14 de dezembro", "a comissão atrasou"], ["a comissão passa para 14 de dezembro", "a comissão era segunda, ficou pra sexta"], ["a comissão de 900 passa para 14 de dezembro", "a comissão atrasou pra segunda"]]) assert.equal(vale(f, m), null, `${f} / ${m}`);
});

test("muda o dia de verdade, e desfazer devolve", async () => {
  await pessoa(SAB, base, async (f) => {
    const antes = await f.estado(), r = await f.diz("a comissão atrasou pra segunda que vem, dia de feira", { comando: "a comissão passa para 21 de dezembro" });
    assert.match(r, /Passei para \*?21 de dezembro/, r); assert.equal(await dia(f, "Comissão"), "2026-12 21");
    await f.diz("desfazer"); assert.equal(await f.estado(), antes);
  });
  await pessoa("2026-12-30", base, async (f) => { await f.diz("a comissão só na sexta", { comando: "a comissão passa para 1 de janeiro" }); assert.equal((await f.ler()).incomes.find((i: any) => /Comissão/.test(i.descricao) && i.month === "2027-01")?.dia, 1); });
});

test("nome com º: \"o 13º passa para 21 de dezembro\" acha o 13º que falta, e não o que já caiu", async () => {
  await pessoa(SAB, com((d) => { d.incomes.push(ganho(8, "2026-12", "13º, primeira parcela", 1400, 1), ganho(9, "2026-12", "13º, segunda parcela", 1450, 18, "Pendente")); }), async (f) => {
    const r = await f.diz("o 13 cai dia 18 mesmo ou é 21? pera, é 21, o rh confirmou", { comando: "o 13º passa para 21 de dezembro" });
    assert.equal(await dia(f, "13º, segunda parcela"), "2026-12 21", r); assert.equal(await dia(f, "13º, primeira parcela"), "2026-12 1");
  });
});

test("\"2ª\" é segunda-feira, e não um ganho de R$ 2,00 (achado do CEO em 30/12)", async () => {
  for (const [t, certo] of [["a comissão ficou pra 2ª", "a comissão ficou pra segunda"], ["só vem 6ª feira", "só vem sexta-feira"], ["só vem 6a-feira", "só vem sexta-feira"], ["trabalho de 2ª a 6ª", "trabalho de segunda a sexta"], ["cai na 5ª que vem", "cai na quinta que vem"],
    ["paguei a 2ª parcela", "paguei a 2ª parcela"], ["recebi a 2ª parte de 300", "recebi a 2ª parte de 300"], ["manda a 2ª via", "manda a 2ª via"], ["gastei 2 na feira", "gastei 2 na feira"], ["paguei 12a feira 30", "paguei 12a feira 30"]]) assert.equal(feiraPorExtenso(t), certo, t);
  for (const t of ["a comissão ficou pra 2ª", "a comissão só vem 6ª feira", "a comissão atrasou, só 3ª"]) await pessoa(SAB, base, async (f) => {
    const antes = (await f.ler()).incomes.filter((i: any) => !i.auto).length, r = await f.diz(t);
    assert.equal((await f.ler()).incomes.filter((i: any) => !i.auto).length, antes, `${t}: ${r}`); assert.equal((await f.ler()).bills.length, 0, `${t}: ${r}`); assert.doesNotMatch(r, /R\$ [2-6],00/, r);
  });
  await pessoa(SAB, base, async (f) => { const r = await f.diz("a comissão ficou pra 2ª", { comando: "a comissão passa para 14 de dezembro" }); assert.equal(await dia(f, "Comissão"), "2026-12 14", r); });
});
