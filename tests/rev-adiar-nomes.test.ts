// Revisão de 30/12. O nome que ela deu ("Consultoria de novembro") some ao adiar, e o "recebi" cai no ganho errado. Só existe na
// versão nova (no ar a frase não faz nada), então aqui a comparação é com a conta certa, feita à mão.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { com, dir, ganho, pessoa } from "./rev-lib";
after(() => fs.rmSync(dir, { recursive: true, force: true }));
test("7. três consultorias de meses diferentes viram três 'Consultoria', e o recebi muda o total", async () => {
  await pessoa("2026-12-29", com((d) => { d.incomes = [d.incomes[0], ganho(2, "2026-12", "Consultoria de outubro", 500, 20, "Pendente"), ganho(3, "2026-12", "Consultoria de novembro", 600, 20, "Pendente"), ganho(4, "2026-12", "Consultoria de dezembro", 700, 20, "Pendente")]; }), async (f) => {
    await f.diz("tudo que falta receber só vem dia 10 de janeiro");
    const nomes = (await f.ler()).incomes.filter((i: any) => i.month === "2027-01" && /^Consultoria/.test(i.descricao)).map((i: any) => i.descricao);
    // 2.800 - 1.400 + 500 + 600 + 700 = 3.200
    assert.equal(await f.livre("2027-01"), 3200);
    await f.diz("recebi 700 da consultoria de dezembro", null, "2027-01-10");
    const d = await f.ler(), pago = d.incomes.filter((i: any) => /^Consultoria/.test(i.descricao) && i.status === "Recebido").map((i: any) => i.id);
    assert.deepEqual([nomes.length, new Set(nomes).size, pago, await f.livre("2027-01")], [3, 3, [4], 3200]);
  });
});
