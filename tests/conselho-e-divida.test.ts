// O que a loja oferece dito junto da pergunta (desconto no Pix, "em até 12x"), "qual o melhor jeito de comprar" e o
// pagamento de uma dívida já contada. Tudo com dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "conselho-")), "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

import { runText } from "../src/lib/commands";
import { daDividaDela, lerPedidoCoordenador } from "../src/lib/coordenadorPedido";
import { addMonths, todayISO } from "../src/lib/dates";
import { ops } from "../src/lib/repo";
import { mutate, readDoc } from "../src/lib/store";

const HOJE = todayISO(), MES = HOJE.slice(0, 7);
const le = (t: string): any => lerPedidoCoordenador(t, "2026-12-12");

describe("o que a loja oferece, na mesma frase", () => {
  test("desconto no Pix ou à vista: a conta é com o preço menor, e o parcelado com o cheio", () => {
    for (const t of ["posso comprar uma tv de 2000, no pix tem 10% de desconto?", "posso comprar uma tv de 2.000 com 10% de desconto no pix?", "posso comprar uma tv de 2.000? à vista sai por 1.800", "tv custa 2.000, com 10% à vista"]) {
      const p = le(t);
      assert.deepEqual([p?.tipo, p?.preco, p?.cheio, p?.descricao, p?.doDesconto], ["comprar", 1800, 2000, "TV", true], t);
    }
  });
  test("“em até 12x” é o máximo da loja, e não o número da pessoa", () => {
    assert.deepEqual([le("posso comprar uma tv de 2000 em até 12x?")?.ate, le("posso comprar uma tv de 2000 em até 12x?")?.vezes], [12, null]);
    const p = le("quero parcelar um sofá de 2200 em até 12x");
    assert.deepEqual([p?.preco, p?.descricao, p?.ate, p?.parcelado], [2200, "Sofá", 12, true]);
    const g = le("geladeira custa 3600, com 10% de desconto à vista, ou em até 12x");
    assert.deepEqual([g?.preco, g?.cheio, g?.ate], [3240, 3600, 12]);
  });
  test("“qual o melhor jeito de comprar” é a mesma pergunta; conta a pagar não é compra", () => {
    for (const [t, preco, nome] of [["qual o melhor jeito de comprar um celular de 1500?", 1500, "Celular"], ["qual a melhor forma de pagar uma tv de 2.000?", 2000, "TV"], ["como posso comprar um ps5 de 3.500?", 3500, "PS5"]] as const)
      assert.deepEqual([le(t)?.tipo, le(t)?.preco, le(t)?.descricao], ["comprar", preco, nome], t);
    for (const t of ["qual o melhor jeito de pagar a fatura de 800?", "qual a melhor forma de pagar 500 de luz?", "como faço pra parcelar a fatura de 1.200?", "comprei uma tv de 2000 com 10% de desconto no pix", "qual o melhor jeito de guardar 500?"]) assert.notEqual(le(t)?.tipo, "comprar", t);
  });
});

describe("a dívida que ela já contou", () => {
  test("só vale para o nome de uma dívida dela, e nunca para o cartão", () => {
    assert.equal(daDividaDela("paguei 500 do empréstimo", ["Empréstimo"]), "paguei 500 da dívida do Empréstimo");
    assert.equal(daDividaDela("agora devo só 1.200 no empréstimo", ["Empréstimo do banco"]), "agora devo só 1.200 da dívida do Empréstimo do banco");
    for (const t of ["paguei 500 do cartão", "paguei 500 da fatura", "paguei 500 de luz", "paguei o empréstimo", "recebi 500 do empréstimo"]) assert.equal(daDividaDela(t, ["Empréstimo", "Cartão"]), null, t);
  });
  const manda = async (t: string) => (await runText(t, { source: "whatsapp" })).reply.replace(/\u00a0/g, " ");
  beforeEach(async () => {
    await mutate((d) => {
      ops.recomecar(d, HOJE);
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z";
      d.dividas = []; d.dividasPagas = [];
      for (const m of [MES, addMonths(MES, 1), addMonths(MES, 2)]) ops.ensureMonth(d, m);
      d.incomes = [MES, addMonths(MES, 1), addMonths(MES, 2)].map((month, i) => ({ id: i + 1, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: i ? "Previsto" : "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 })) as never;
    });
  });
  test("pagar abate o saldo, dizer quanto falta atualiza, e o desfazer devolve", async () => {
    const saldo = async () => (await readDoc()).dividas?.map((x) => x.saldo);
    await manda("empréstimo de 2.000 a 3% ao mês");
    assert.match(await manda("paguei 500 do empréstimo"), /Faltam \*R\$ 1\.500,00\*/);
    assert.deepEqual([await saldo(), (await readDoc()).bills.map((b) => b.valor)], [[1500], [500]]);
    await manda("agora devo só 1.200 no empréstimo");
    assert.deepEqual(await saldo(), [1200]);
    await manda("desfazer");
    await manda("desfazer");
    assert.deepEqual([await saldo(), (await readDoc()).bills.length], [[2000], 0]);
  });
  test("com desconto no Pix, “comprei” e “paguei no pix” anotam o preço com o desconto", async () => {
    await manda("posso comprar uma tv de 2000, no pix tem 10% de desconto?");
    await manda("comprei");
    await manda("paguei no pix");
    assert.deepEqual((await readDoc()).bills.map((b) => [b.conta, b.valor]), [["TV", 1800]]);
  });
  test("o desconto é só do Pix: a parcela é a do preço cheio, caiba ou não", async () => {
    await mutate((d) => { ops.addRecurring(d, { conta: "Aluguel", tipo: "Fixo", dia: 5, valor: 1700, inicio: MES, fim: null } as never); });
    for (const t of ["posso comprar uma tv de 2000 em 12x, à vista tem 10% de desconto", "posso comprar uma tv de 2000 em 12x, 10% de desconto à vista?"]) {
      const r = await manda(t);
      assert.match(r, /R\$ 1\.800,00/, t);
      // o número de vezes é o melhor para ela, até as 12 da loja, e a soma das parcelas é o preço cheio
      const m = r.match(/(\d+)x de R\$ ([\d.,]+) dá R\$ 2\.000,00/);
      assert.ok(m && Number(m[1]) <= 12, r);
    }
    await mutate((d) => { d.incomes.forEach((x) => { x.ganhoManual = 600; }); });
    const r = await manda("posso comprar uma tv de 2000, 10% no pix ou em até 12x?");
    assert.match(r, /R\$ 166,67/);
    assert.doesNotMatch(r, /R\$ 150,00/);
  });
  test("quanto falta do empréstimo, e a dívida contada com juros", async () => {
    await manda("devo 3000 de empréstimo a 3% ao mês");
    await manda("paguei 500 do empréstimo");
    for (const t of ["quanto falta do empréstimo?", "quanto ainda devo?", "quanto falta pagar da dívida do empréstimo"]) assert.match(await manda(t), /^Faltam \*R\$ 2\.500,00 de R\$ 3\.000,00\* · Empréstimo/, t);
    await manda("devo 1.200 no cheque especial a 8% ao mês");
    assert.match(await manda("quanto eu devo?"), /Total: \*R\$ 3\.700,00\*/);
    for (const t of ["quanto falta?", "quanto falta do cartão?", "quanto falta para o dia 5?"]) assert.doesNotMatch(await manda(t), /Empréstimo/, t);
  });
  test("partes, lembrete e dois trabalhos não viram gasto, conta paga nem compromisso", async () => {
    await mutate((d) => { ops.addRecurring(d, { conta: "Luz", tipo: "Fixo", dia: 20, valor: 180, inicio: MES, fim: null } as never); });
    for (const t of ["divide a conta do restaurante em 4", "cria um lembrete pra pagar a luz", "tenho dois trabalhos: o que ganho na loja é das contas e o do fim de semana é pra guardar"]) await manda(t);
    const d = await readDoc();
    assert.deepEqual([d.bills.length, d.recurringPaid.filter((x) => x.pago).length, (d.compromissos ?? []).length], [0, 0, 0]);
    assert.match(await manda("faz uma categoria só pra faculdade"), /Categoria \*Faculdade\* criada/);
  });
});
