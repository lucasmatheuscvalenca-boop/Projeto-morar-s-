// Segunda revisão (30/12), "tudo que falta receber muda de data". Falham aqui e passam no p3f. Pessoa e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { acao, base, com, dir, ganho, pessoa, type Fala, type Saida } from "./rev-lib";
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const HOJE = "2026-12-29", fala = (resposta: string): Saida => ({ resposta });
const mes = async (f: Fala, k: string): Promise<string[]> => (await f.ler()).incomes.filter((i: any) => i.month === k && !i.auto).map((i: any) => `${i.descricao} ${i.ganhoManual} dia ${i.dia} ${i.status}`).sort();
const DEZ = ["Aula particular 300 dia 30 Pendente", "Comissão 800 dia 20 Pendente", "Freela do Bruno 500 dia 28 Pendente", "Salário 2800 dia 5 Recebido"];

test("1. \"o dinheiro só entra dia 5\" é o salário do dia 5: não leva os 1.600 de dezembro, nem troca a resposta de quem leu", async () => {
  for (const [t, s] of [["o dinheiro só entra dia 5", fala("Certo: até lá são sete dias, com R$ 3.000,00 livres no mês.")], ["o dinheiro só cai dia 5 de janeiro", fala("Certo. Até lá são sete dias.")], ["o dinheiro só entra dia 5", null]] as [string, Saida][])
    await pessoa(HOJE, base, async (f) => { const r = await f.diz(t, s); assert.deepEqual(await mes(f, "2026-12"), DEZ, `${t}: ${r}`); assert.equal(await f.livre(), 3000); });
  await pessoa(HOJE, com((d) => { for (const i of d.incomes) i.status = "Recebido"; }), async (f) => assert.doesNotMatch(await f.diz("o dinheiro só entra dia 5", fala("Certo, até lá segura.")), /Não tem nada para receber/));
  await pessoa("2027-01-02", com((d) => { for (const i of d.incomes) i.status = "Recebido"; d.incomes.push(ganho(5, "2027-01", "Salário", 2800, 5, "Pendente"), ganho(6, "2027-01", "Freela da Ana", 400, 25, "Pendente")); }), async (f) => { const r = await f.diz("o dinheiro só cai dia 5", fala("Certo, no dia 5.")); assert.ok((await mes(f, "2027-01")).includes("Freela da Ana 400 dia 25 Pendente"), r); });
});
test("2. a aula da agenda mudou de dia: muda a agenda, e não o dinheiro", async () => {
  await pessoa(HOJE, base, async (f) => {
    await f.diz("me lembra da aula particular dia 30");
    const r = await f.diz("a aula particular ficou pro dia 10");
    assert.match(r, /Mudei na sua agenda/, r); assert.deepEqual(await mes(f, "2026-12"), DEZ);
  });
});
test("3. o aluguel que ela paga não é o aluguel que ela recebe", async () => {
  await pessoa(HOJE, com((d) => { d.incomes.push(ganho(9, "2026-12", "Aluguel da casa", 900, 30, "Pendente")); }), async (f) => { const r = await f.diz("o aluguel só cai dia 10 de janeiro", fala("Certo, então dá tempo de juntar para pagar.")); assert.ok((await mes(f, "2026-12")).includes("Aluguel da casa 900 dia 30 Pendente"), r); });
});
test("4. mais uma aula de 300 no mesmo dia não some calada", async () => {
  await pessoa(HOJE, base, async (f) => { const r = await f.diz("tudo que falta receber só cai dia 10 de janeiro, e nesse dia ainda recebo mais uma aula de 300", { comando: "o que falta receber passa para 10 de janeiro", acoes: [acao("ganho_fixo", "Aula particular", 300, { dia: 10, parcelas: 1, data: "2027-01-01" })] }); assert.equal([...(await mes(f, "2026-12")), ...(await mes(f, "2027-01"))].filter((x) => x.startsWith("Aula")).length, 2, r); });
});
