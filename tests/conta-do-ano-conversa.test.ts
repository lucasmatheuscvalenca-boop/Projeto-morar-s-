// A conversa inteira, sem o Claude: a conta do ano que já estava paga conta uma vez só, em qualquer ordem, e "corrige
// comissão" com mais de uma pergunta qual. Dados inventados.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ano-conversa-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as never;

type Doc = import("../src/lib/store").Doc;
type Ajudas = { diz: (t: string) => Promise<{ reply: string; botoes?: { titulo: string; texto: string }[] }>; doc: () => Promise<Doc>; livre: () => Promise<number> };
let n = 0;
async function pessoa(hoje: string, fn: (h: Ajudas) => Promise<void>, prepara?: (d: Doc) => void): Promise<void> {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const id = (await criarUsuario(`Pessoa ${++n}`, `anoconv${n}`, "senha-teste-123")).usuario!.id, mes = hoje.slice(0, 7);
  let k = 0;
  await comUsuario(id, async () => {
    await mutate((d) => {
      d.comecoFeito = d.settings.comecoEm = "2026-10-01T12:00:00Z";
      d.months = [{ key: mes, guardado: null }];
      d.incomes = [{ id: 1, month: mes, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as Doc["incomes"];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      prepara?.(d);
    });
    await fn({
      doc: readDoc,
      livre: async () => livreDoMes(computeAll(datasetOf(await readDoc()), hoje).months.find((m) => m.key === mes)!).livre,
      diz: async (t) => {
        const agora = new Date(Date.parse(`${hoje}T15:00:00Z`) + ++k * 60_000);
        mock.timers.reset();
        mock.timers.enable({ apis: ["Date"], now: agora });
        return runText(t, { source: "whatsapp", today: hoje, hora: 12, agora } as never) as never;
      },
    });
  });
}

test("paguei o IPVA e depois cadastrei o de todo ano: o livre não muda, e o Desfazer volta tudo", async () => {
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 1.200 de IPVA");
    const antes = await h.livre(), era = await h.doc();
    const r = await h.diz("IPVA 1.200 todo ano em janeiro");
    assert.match(r.reply, /A deste ano já está paga, com os R\$\s1\.200,00 que você anotou em 10\/01: não contei de novo/);
    assert.equal(await h.livre(), antes);
    assert.equal((await h.doc()).bills.length, 0);
    await h.diz("IPVA 1.200 todo ano em janeiro");
    assert.equal(await h.livre(), antes);
    assert.equal((await h.doc()).recurring.length, 1);
    await h.diz("desfazer");
    await h.diz("desfazer");
    const d = await h.doc();
    assert.deepEqual([d.bills, d.recurring], [era.bills, era.recurring]);
    assert.equal(await h.livre(), antes);
  });
});

test("na ordem contrária continua certo", async () => {
  await pessoa("2027-01-10", async (h) => {
    await h.diz("IPVA 1.200 todo ano em janeiro");
    const antes = await h.livre();
    await h.diz("paguei 1.200 de IPVA");
    assert.equal(await h.livre(), antes);
    assert.equal((await h.doc()).bills.length, 0);
  });
});

test("valor um pouco diferente: pergunta, e o sim faz o que perguntou", async () => {
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 1.200 de IPVA");
    const antes = await h.livre(), r = await h.diz("IPVA 1.250 todo ano em janeiro");
    assert.match(r.reply, /É a mesma conta\?/);
    assert.deepEqual(r.botoes?.map((b) => b.titulo), ["É o mesmo", "Foi uma parte", "É outro gasto"]);
    assert.equal((await h.doc()).recurring.length, 0);
    await h.diz("sim");
    assert.equal(await h.livre(), antes);
    assert.deepEqual((await h.doc()).recurring.map((x) => [x.conta, x.valor, x.valoresMes]), [["IPVA", 1250, { "2027-01": 1200 }]]);
  });
});

test("em 30/12, com a conta de janeiro já cadastrada: paga a de janeiro, e não um gasto a mais em dezembro", async () => {
  await pessoa("2026-12-30", async (h) => {
    await h.diz("IPVA 1.200 todo ano em janeiro");
    const r = await h.diz("paguei 1.200 de IPVA"), d = await h.doc();
    assert.match(r.reply, /^Paga: \*IPVA\* de janeiro/);
    assert.equal(d.bills.length, 0);
    assert.ok(d.recurringPaid.some((p) => p.month === "2027-01" && p.pago));
  });
});

test("corrige comissão, com a da Ana e a do Bruno: pergunta qual e não grava nada", async () => {
  await pessoa("2026-12-14", async (h) => {
    const r = await h.diz("corrige comissão para 400");
    assert.match(r.reply, /^Achei mais de um:\n1\. \*Comissão da Ana\*.*\n2\. \*Comissão do Bruno\*/);
    assert.match(r.reply, /\*corrige comissão da ana de 300 para 400\*/);
    assert.deepEqual((await h.doc()).incomes.map((i) => i.ganhoManual), [4000, 300, 500]);
    await h.diz("corrige comissão da ana de 300 para 400");
    assert.deepEqual((await h.doc()).incomes.map((i) => i.ganhoManual), [4000, 400, 500]);
    // a de quem não está anotado não muda a de outra pessoa
    assert.match((await h.diz("corrige comissão da Carla para 900")).reply, /^Não achei “comissão da Carla”/);
    assert.deepEqual((await h.doc()).incomes.map((i) => i.ganhoManual), [4000, 400, 500]);
  }, (d) => {
    for (const [id, descricao, v] of [[2, "Comissão da Ana", 300], [3, "Comissão do Bruno", 500]] as const) d.incomes.push({ id, month: "2026-12", descricao, tipo: "Extra", valorSistema: null, ganhoManual: v, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: id, dia: 20 } as never);
  });
});
