// O que vem antes da lista de contas ("anota aí", "já separa", "tenho pra pagar", "as contas do mês são") ficava no nome da primeira, e ela entrava como paga no mês
// passado, ou a lista inteira virava uma conta só (31/12). Sem o Claude, que é quando o app lê sozinho. Dados inventados.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, pessoa } from "./pendente-base";

const COMECOS = ["", "tenho que pagar ", "preciso pagar ", "falta pagar ", "falta ", "ainda falta pagar ", "vou ter que pagar ", "tenho pra pagar ", "contas de janeiro: ", "minhas contas são ", "as contas do mês são ", "esse mês tenho ", "este mês: ", "bom dia! ", "oi, tenho que pagar ", "anota aí: ", "anota ", "seguem minhas contas:\n", "tem que pagar ", "já separa ", "olha, esse mês é ", "de conta eu tenho ", "vou pagar em janeiro ", "a gente paga ", "aqui em casa é "];
const LISTAS: [string, number, number][][] = [[["aluguel", 913, 5], ["escola", 707, 7]], [["escola", 707, 7], ["natação", 151, 9]], [["aluguel", 913, 5], ["balé", 161, 6], ["condomínio", 421, 10], ["gás", 113, 8]]];
const dela = () => base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(conta(31, "Aluguel", 900, 5, { inicio: "2026-12-01" })); } });

describe("o que vem antes da lista de contas", () => {
  for (const comeco of COMECOS) it(`"${comeco.trim() || "(nada)"}": nenhuma some, e nenhuma entra como paga`, async () => {
    for (const [i, l] of LISTAS.entries()) await pessoa(dela(), "2026-12-08", async (f) => {
      await f.dia("2027-01-01", 12);
      const frase = comeco + l.map(([n, v, d]) => `${n} ${v} dia ${d}`).join(i % 2 ? "\n" : ", "), r = await f.diz(frase, null), d = await f.ler(), tudo = JSON.stringify([d.recurring, d.bills]);
      for (const [n, v] of l) {
        assert.ok(tudo.includes(`:${v}`) || r.includes(`${v},00`), `${n} sumiu em "${frase}": ${r}`);
        assert.ok(!d.bills.some((b) => b.valor === v && b.pago), `${n} entrou como paga em "${frase}": ${r}`);
      }
      assert.equal(d.conversa.filter((m) => m.de === "voce").at(-1)?.texto, frase, "a conversa guarda o que ela escreveu");
    });
  });

  it("de outro mês, não vira a lista de janeiro", async () => {
    for (const comeco of ["contas de dezembro: ", "em fevereiro: ", "mês que vem: "]) await pessoa(dela(), "2026-12-08", async (f) => {
      await f.dia("2027-01-01", 12);
      const r = await f.diz(`${comeco}aluguel 913 dia 5, escola 707 dia 7`, null);
      assert.doesNotMatch(r, /são contas de todo mês, ou só desta vez/, `${comeco}: ${r}`);
    });
  });

  it("gasto de verdade depois de \"anota\" continua gasto", async () => pessoa(dela(), "2026-12-08", async (f) => {
    await f.dia("2027-01-04", 12);
    await f.diz("anota mercado 53 e padaria 17", null);
    assert.deepEqual((await f.ler()).bills.filter((b) => b.pago && b.month === "2027-01").map((b) => `${b.conta} ${b.valor}`).sort(), ["Mercado 53", "Padaria 17"]);
  }));
});
