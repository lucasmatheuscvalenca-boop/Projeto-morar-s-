// "O salário ainda não caiu", dito sem o app perguntar (revisor, 30/12): para de contar na hora, igual à resposta da pergunta. A pessoa é a de
// pendente-base.ts, que nunca marcou recebimento: salário de 3.000 no dia 5, luz de 200 e internet de 100. O livre de janeiro é 2.700.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

const nunca = (mexe: (d: Doc) => void = () => {}) => base({ tudo: true, semComissao: true, mexe: (d) => { for (const i of d.incomes) i.status = "Pendente"; mexe(d); } });
const comJoao = nunca((d) => { d.incomes.push(ganho(20, "2027-01", "Aluguel do João", 300, 4, "Pendente")); });
const HOJE = "quanto posso gastar hoje?", CONTEI = /(?<!Não c|c)Contei [^\n]*o salário/, NAO = /Não contei [^\n]*o salário/;
const em = (dia: string, fn: (f: Pessoa) => Promise<void>, ini = nunca()) => pessoa(ini, "2026-12-31", async (f) => { await f.dia(dia); await fn(f); });
const LEU = { resposta: "Poxa, vamos com calma até ele cair." };

describe("para de contar na hora", () => {
  it("cada jeito de dizer, com e sem quem lê: o por dia cai, a resposta seguinte diz \"Não contei\", e desfazer volta", async () => {
    for (const fala of ["o salário ainda não caiu", "Meu salário atrasou", "meu salário ainda não caiu!", "caiu nada", "não caiu nada ainda", "ainda não recebi", "não recebi o salário ainda", "ainda não me pagaram", "nada ainda do salário", "a empresa ainda não depositou"])
      for (const leu of [null, LEU]) await em("2027-01-06", async (f) => {
        assert.equal((await f.foto()).porDia, 103.85); assert.match(await f.diz(HOJE), CONTEI); // 2.700 ÷ 26
        const r = await f.diz(fala, leu); assert.match(r, leu ? /^Poxa, vamos com calma até ele cair\.$/ : /segura até ele cair|^Tudo bem\. Quando cair, é só me contar\.$/, `${fala}: ${r}`);
        assert.equal((await f.foto()).porDia, 0, fala); const h = await f.diz(HOJE); assert.match(h, NAO, h); assert.doesNotMatch(h, CONTEI, h); assert.match(await f.quadro(), /Salário R\$ 3\.000,00, dia 5\/1\. Não conte/);
        await f.diz("desfazer"); assert.equal((await f.foto()).porDia, 103.85, `desfazer, ${fala}`); assert.match(await f.diz(HOJE), CONTEI);
      });
  });
  it("e quando cai, volta", async () => {
    await em("2027-01-06", async (f) => { await f.diz("o salário ainda não caiu"); await f.dia("2027-01-08"); assert.equal((await f.foto()).porDia, 0); await f.diz("recebi o salário"); const h = await f.diz(HOJE); assert.doesNotMatch(h, /[Cc]ontei/, h); assert.equal((await f.ler()).incomes.find((i) => i.month === "2027-01" && i.descricao === "Salário")!.status, "Recebido"); });
  });
  it("\"o João ainda não me pagou\": só o dele", async () => {
    for (const leu of [null, LEU]) await em("2027-01-06", async (f) => {
      assert.equal((await f.foto()).porDia, 115.38); await f.diz("o João ainda não me pagou", leu); assert.equal((await f.foto()).porDia, 103.85); // 3.000 ÷ 26, e sem os 300
      const h = await f.diz(HOJE); assert.match(h, /Contei o salário/); assert.match(h, /Não contei o aluguel do João/);
    }, comJoao);
  });
  it("com pergunta junto, a resposta já é a do número novo", async () => {
    await em("2027-01-06", async (f) => { const r = await f.diz("o salário ainda não caiu, quanto posso gastar hoje?"); assert.match(r, NAO, r); assert.doesNotMatch(r, /103,85/, r); });
  });
  it("quem leu respondeu com o por dia de antes: sai a resposta do app, sem esse número", async () => {
    for (const resposta of ["Poxa. Mesmo assim, hoje dá R$ 103,85.", "Calma: são R$ 103,85 por dia até o fim do mês."]) await em("2027-01-06", async (f) => {
      const r = await f.diz("o salário ainda não caiu", { resposta }); assert.match(r, /segura até ele cair/, r); assert.doesNotMatch(r, /103,85/, r); assert.equal((await f.foto()).porDia, 0);
    });
  });
  it("no próprio dia 5, e \"vai atrasar\" dito antes dele", async () => {
    await em("2027-01-05", async (f) => { await f.diz("o salário ainda não caiu"); assert.equal((await f.foto()).porDia, 0); assert.match(await f.diz(HOJE), NAO); assert.match(await f.quadro(), /Salário R\$ 3\.000,00, dia 5\/1\. Não conte/); });
    await em("2027-01-04", async (f) => { await f.diz("o salário vai atrasar"); await f.dia("2027-01-06"); assert.equal((await f.foto()).porDia, 0); assert.match(await f.diz(HOJE), NAO); });
  });
});

it("o que não é o dinheiro dela, agora, não mexe em nada", async () => {
  for (const fala of ["o salário já caiu?", "o salário não caiu, né?", "será que o salário não caiu", "o salário do meu marido não caiu", "o salário de novembro não caiu", "o salário não atrasou", "não caiu tudo", "a luz ainda não veio", "o Bruno não me pagou", "minha encomenda atrasou", "não recebi o cartão novo", "se o salário não caiu eu ligo lá", "todo mês o salário atrasa", "gastei 50 no mercado"])
    for (const leu of [null, LEU]) await em("2027-01-06", async (f) => { await f.diz(fala, leu); assert.equal((await f.ler()).aindaDevo, undefined, fala); });
});
