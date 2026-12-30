// "O resto só cai dia 10, a comissão não", com o cérebro escolhendo "o que falta receber passa…": o app pergunta em vez de levar a
// comissão junto. Achado do revisor em 30/12. Pessoa e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { acao, base, com, dir, ganho, pessoa, type Fala } from "./rev-lib";
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const HOJE = "2026-12-29", TUDO = { comando: "o que falta receber passa para 10 de janeiro" };
const mes = async (f: Fala, k: string): Promise<string[]> => (await f.ler()).incomes.filter((i: any) => i.month === k && !i.auto && i.descricao !== "Salário").map((i: any) => i.descricao).sort();

test("um citado no meio do tudo: pergunta, não muda nada, e cada botão faz o que diz", async () => {
  for (const t of ["tudo salvo a comissão só cai dia 10 de janeiro", "sem ser a comissão, tudo só cai dia 10 de janeiro", "sem contar a comissão, o que falta só cai dia 10 de janeiro", "só não a comissão, o resto só cai dia 10 de janeiro", "a comissão eu recebo amanhã, o resto só cai dia 10 de janeiro", "o que falta receber só cai dia 10 de janeiro, a comissão não"])
    await pessoa(HOJE, base, async (f) => {
      const antes = await f.estado(), r = await f.diz(t, TUDO);
      assert.match(r, /Comissão fica de fora\? Ainda não mudei nada/, `${t}: ${r}`); assert.equal(await f.estado(), antes, t);
      await f.diz(r.match(/Fica de fora=([^|\]]+?) *(?:\||\])/)![1]);
      assert.deepEqual(await mes(f, "2027-01"), ["Aula particular", "Freela do Bruno"], t); assert.equal(await f.livre(), 2200);
    });
  await pessoa(HOJE, base, async (f) => { const r = await f.diz("a comissão e o que mais falta só cai dia 10 de janeiro", TUDO); await f.diz(r.match(/É tudo=([^|\]]+?) *(?:\||\])/)![1]); assert.equal((await mes(f, "2027-01")).length, 3); assert.equal(await f.livre(), 1400); });
  await pessoa(HOJE, base, async (f) => { const r = await f.diz("a comissão só cai dia 10 de janeiro", TUDO); await f.diz(r.match(/Só esse muda=([^|\]]+?) *(?:\||\])/)![1]); assert.deepEqual(await mes(f, "2027-01"), ["Comissão"]); });
});
test("sem citar ninguém, ou citando todos, vai direto; o nome do ganho parecido com \"recebimento\" não atrapalha", async () => {
  const LUCAS = "todos os recebimentos que eu tenho pendente, eu só vou receber em janeiro. Coloque que eu vou receber até o dia 10 de janeiro";
  await pessoa(HOJE, base, async (f) => { await f.diz(LUCAS, TUDO); assert.equal((await mes(f, "2027-01")).length, 3); });
  await pessoa(HOJE, com((d) => { d.incomes.push(ganho(9, "2026-12", "Recebimento de dezembro", 200, 30, "Pendente"), ganho(12, "2026-12", "Pagamento pendente da Ana", 100, 30, "Pendente")); }), async (f) => { const r = await f.diz(LUCAS, TUDO); assert.equal((await mes(f, "2027-01")).length, 5, r); });
  await pessoa(HOJE, base, async (f) => { const r = await f.diz("a comissão, o freela e a aula só caem dia 10 de janeiro", TUDO); assert.equal((await mes(f, "2027-01")).length, 3, r); });
  await pessoa(HOJE, base, async (f) => { const r = await f.diz("tudo que falta receber só cai dia 10 de janeiro, e nesse dia ainda recebo mais uma aula de 300", { ...TUDO, acoes: [acao("ganho_fixo", "Aula particular", 300, { dia: 10, parcelas: 1, data: "2027-01-01" })] }); assert.equal((await mes(f, "2027-01")).filter((x) => x.startsWith("Aula")).length, 2, r); });
});
