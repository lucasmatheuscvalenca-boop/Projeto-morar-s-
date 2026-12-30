// Revisão de 30/12 da mudança "tudo que falta receber só vem dia 10 de janeiro". Cada teste aqui falha nesta cópia e passa no que
// está no ar (p1): são os erros sérios novos. Pessoa e valores inventados. Apoio em rev-lib.ts.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { acao, base, com, dir, ganho, pessoa, type Fala, type Saida } from "./rev-lib";
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const HOJE = "2026-12-29", JAN1 = "2027-01-01";
const fala = (resposta: string): Saida => ({ resposta });
/** "Comissão 800 Pendente" de um mês, sem a linha automática */
const mes = async (f: Fala, k: string): Promise<string[]> => (await f.ler()).incomes.filter((i: any) => i.month === k && !i.auto).map((i: any) => `${i.descricao} ${i.ganhoManual} ${i.status}`).sort();
const DEZ = ["Aula particular 300 Pendente", "Comissão 800 Pendente", "Freela do Bruno 500 Pendente", "Salário 2800 Recebido"];
/** nenhuma destas frases pede para passar tudo: roda todas, e mostra as que mexeram */
async function ninguemMexe(casos: [string, Saida][], ini = base, dez = DEZ): Promise<void> {
  const erradas: string[] = [];
  for (const [t, s] of casos) await pessoa(HOJE, ini, async (f) => {
    const r = await f.diz(t, s), ficou = await mes(f, "2026-12");
    if (JSON.stringify(ficou) !== JSON.stringify(dez)) erradas.push(`${s ? "[com o cérebro] " : "[sem o cérebro] "}"${t}" → dezembro ficou com ${ficou.join(", ")} · ${r.replace(/\n+/g, " / ").slice(0, 90)}`);
  });
  assert.deepEqual(erradas, []);
}

test("1. a negativa faz o contrário do que ela disse", () => ninguemMexe([
  ["a comissão não ficou pra janeiro", null], ["não joga a comissão pra janeiro", null], ["não é em janeiro que eu vou receber tudo", null], ["a comissão não vai cair só em janeiro", null],
  // quem lê entendeu, e o app passa por cima
  ["a comissão não ficou pra janeiro", fala("Certo, a comissão continua em dezembro.")], ["não coloca a comissão em janeiro", fala("Certo, fica em dezembro.")], ["a comissão não vem em janeiro, só em dezembro", fala("Certo, em dezembro.")],
  ["não passa nada pra janeiro", fala("Certo, não mudei nada.")], ["nada passou para janeiro", fala("Certo.")], ["deixa tudo em dezembro, nada vai pra janeiro", fala("Combinado.")], ["não coloca mais nada até janeiro", fala("Combinado.")],
]));

test("2. 'tudo', sem falar de receber: mexe nos ganhos, mesmo falando das contas", async () => {
  await ninguemMexe([
    ["deixa tudo para janeiro", null], ["passa tudo pra janeiro", null],
    ["passa tudo pra janeiro", fala("O que você quer passar para janeiro: as contas ou o que tem a receber?")], ["vamos deixar tudo para janeiro", fala("Tudo bem, a gente vê isso em janeiro.")], ["o que eu tenho fica pra janeiro", fala("Boa ideia, guardar para janeiro ajuda.")], ["tudo só chega dia 10 de janeiro", fala("Combinado.")],
  ]);
  await pessoa(HOJE, base, async (f) => { await f.diz("quais contas faltam?"); const r = await f.diz("passa tudo pro dia 10 de janeiro", fala("Quer mudar o dia do aluguel e da internet para o dia 10?")); assert.deepEqual(await mes(f, "2026-12"), DEZ, r); });
});

test("3. dois ganhos na frase, um fica: leva o que devia ficar", async () => {
  const erradas: string[] = [];
  for (const [t, s, fica] of [
    ["a comissão ficou para janeiro, o freela cai esse mês mesmo", null, "Freela do Bruno 500"], ["a comissão ficou para janeiro, o freela cai esse mês mesmo", fala("Certo: a comissão em janeiro e o freela em dezembro."), "Freela do Bruno 500"],
    ["a comissão só cai dia 10 de janeiro, o freela já caiu", null, "Freela do Bruno 500"],
    ["só a comissão que cai em dezembro, o resto só em janeiro", null, "Comissão 800"], ["só a comissão que cai em dezembro, o resto só em janeiro", fala("Certo: a comissão em dezembro, e o freela e a aula em janeiro."), "Comissão 800"],
    ["caiu a comissão, o resto só vem dia 10 de janeiro", null, "Comissão 800"],
  ] as [string, Saida, string][]) await pessoa(HOJE, base, async (f) => { const r = await f.diz(t, s), d = await mes(f, "2026-12"); if (!d.some((x) => x.startsWith(fica))) erradas.push(`${s ? "[com o cérebro] " : ""}"${t}": ${fica} saiu de dezembro · ${r.replace(/\n+/g, " / ").slice(0, 90)}`); });
  assert.deepEqual(erradas, []);
});

test("4. com o cérebro: o segundo pedido da mensagem some calado", async () => {
  await pessoa(HOJE, base, async (f) => { const r = await f.diz("a comissão de dezembro só cai dia 10 de janeiro, e a de janeiro, de 900, cai dia 20", { comando: "a comissão passa para 10 de janeiro", acoes: [acao("ganho_fixo", "Comissão", 900, { dia: 20, parcelas: 1, data: JAN1 })] }); assert.ok((await mes(f, "2027-01")).some((x) => / 900 Pendente$/.test(x)), `os 900 sumiram: ${r}`); });
  await pessoa(HOJE, base, async (f) => { const r = await f.diz("a comissão só cai dia 10 de janeiro e vai ser 900 em vez de 800", { comando: "a comissão passa para 10 de janeiro", acoes: [acao("corrigir", "Comissão", 800, { alvo: "ganho", valor_novo: 900 })] }); const d = await f.ler(); assert.equal(d.incomes.find((i: any) => /^Comissão/.test(i.descricao)).ganhoManual, 900, `continuou 800: ${r}`); });
});

test("5. com o cérebro: um ganho novo de janeiro, do mesmo valor, tira o de dezembro (300 a menos no total)", async () => {
  for (const [t, nome, v] of [["fechei uma aula de 300 em janeiro, só recebo dia 10", "Aula particular", 300], ["a comissão de janeiro vai cair só dia 10, 800 reais", "Comissão", 800]] as [string, string, number][])
    await pessoa(HOJE, base, async (f) => { const r = await f.diz(t, { acoes: [acao("ganho_fixo", nome, v, { dia: 10, parcelas: 1, data: JAN1 })] }); assert.deepEqual(await mes(f, "2026-12"), DEZ, `${t}: ${r}`); });
});

test("6. dois de mesmo nome, e ela disse o valor ou o mês: leva os dois", async () => {
  const duas = com((d) => { d.incomes.push(ganho(5, "2026-12", "Comissão", 400, 22, "Pendente")); });
  for (const s of [null, { comando: "a comissão passa para 10 de janeiro" }] as Saida[]) await pessoa(HOJE, duas, async (f) => { const r = await f.diz("a comissão de 400 só cai dia 10 de janeiro", s); assert.ok((await mes(f, "2026-12")).includes("Comissão 800 Pendente"), `a de 800 foi junto: ${r}`); });
  const doMes = com((d) => { d.incomes = [d.incomes[0], ganho(2, "2026-12", "Freela de novembro", 500, 20, "Pendente"), ganho(3, "2026-12", "Freela de dezembro", 900, 20, "Pendente")]; });
  await pessoa(HOJE, doMes, async (f) => { const r = await f.diz("o freela de dezembro só vem dia 10 de janeiro"); assert.ok((await mes(f, "2026-12")).includes("Freela de novembro 500 Pendente"), `o de novembro foi junto: ${r}`); });
});

test("8. passado de mês pela tela (sem a frase nova): a comissão que varia passa a ser esperada duas vezes", async () => {
  const { ops } = await import("../src/lib/repo"), { mutate } = await import("../src/lib/store");
  await pessoa(HOJE, (d) => { d.incomes = [ganho(4, "2026-12", "Comissão", 800, 20, "Pendente"), ganho(5, "2026-12", "Salário", 2800, 5)]; d.fontes = [{ id: "f1", nome: "Comissão", dias: [20], de: 700, ate: 900, em: "2026-09-01T12:00:00Z" }]; }, async (f) => {
    await mutate((d: any) => { ops.moverGanho(d, 4, "2027-01"); });
    await f.diz("recebi 800 de comissão", null, "2027-01-10");
    const r = await f.diz("o que tenho a receber?");
    assert.doesNotMatch(r, /Comissão/, `já caiu, e o app ainda espera outra: ${r}`);
  });
});
