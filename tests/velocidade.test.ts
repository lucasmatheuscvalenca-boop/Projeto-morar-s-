// Velocidade: as leituras repetidas de uma mesma mensagem valem uma só, a leitura do Blob faz os dois pedidos
// ao mesmo tempo e o aviso de limite não grava quando não há aviso novo.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "velocidade-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-10";

async function pessoa(nome: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(nome, nome.toLowerCase(), `senha-${nome.toLowerCase()}-123`);
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

class NaoAchou extends Error {}
const corpo = (t: string) => new Response(t).body;

test("Blob: os dois pedidos saem juntos; arquivo que não existe; leitura atrasada tenta de novo", async () => {
  const { lerDoBlob } = await import("../src/lib/store");
  const agora = new Date("2026-12-10T12:00:00Z");
  // juntos: o get começa antes de o head responder
  const ordem: string[] = [];
  const juntos = await lerDoBlob(
    {
      BlobNotFoundError: NaoAchou,
      head: async () => { ordem.push("head começou"); await new Promise((r) => setTimeout(r, 20)); ordem.push("head voltou"); return { etag: "e1", uploadedAt: agora }; },
      get: async () => { ordem.push("get começou"); return { statusCode: 200, stream: corpo('{"rev":1}'), blob: { uploadedAt: agora } }; },
    },
    "x.json",
  );
  assert.deepEqual(juntos, { text: '{"rev":1}', etag: "e1" });
  assert.deepEqual(ordem, ["head começou", "get começou", "head voltou"]);
  // não existe: pelo head, pelo get que recusa, ou pelo get vazio
  const some = async () => { throw new NaoAchou(); };
  assert.deepEqual(await lerDoBlob({ BlobNotFoundError: NaoAchou, head: some, get: async () => null }, "x"), { text: null, etag: null });
  assert.deepEqual(await lerDoBlob({ BlobNotFoundError: NaoAchou, head: async () => ({ etag: "e", uploadedAt: agora }), get: some }, "x"), { text: null, etag: null });
  assert.deepEqual(await lerDoBlob({ BlobNotFoundError: NaoAchou, head: async () => ({ etag: "e", uploadedAt: agora }), get: async () => null }, "x"), { text: null, etag: null });
  // outro erro não vira "não existe"
  await assert.rejects(lerDoBlob({ BlobNotFoundError: NaoAchou, head: async () => { throw new Error("rede"); }, get: async () => null }, "x"), /rede/);
  // conteúdo mais velho que a etag: lê de novo até vir o certo
  let n = 0;
  const esperas: number[] = [];
  const atrasada = await lerDoBlob(
    {
      BlobNotFoundError: NaoAchou,
      head: async () => ({ etag: "e2", uploadedAt: agora }),
      get: async () => (++n < 3
        ? { statusCode: 200, stream: corpo("velho"), blob: { uploadedAt: new Date(agora.getTime() - 5000) } }
        : { statusCode: 200, stream: corpo("novo"), blob: { uploadedAt: agora } }),
    },
    "x",
    async (ms) => { esperas.push(ms); },
  );
  assert.deepEqual(atrasada, { text: "novo", etag: "e2" });
  assert.deepEqual(esperas, [300, 600]);
});

test("Leituras juntas: uma ida por documento, a gravação já serve de leitura, e nada passa de um pedido para outro", async () => {
  const { comUsuario, juntarLeituras, readDoc, readDocDe, mutate, idasAoArmazenamento: n, ADMIN } = await import("../src/lib/store");
  const a = await pessoa("Ada");
  const b = await pessoa("Bel");
  await comUsuario(a, () => mutate((d) => { d.apelido = "Ada"; }));
  await comUsuario(b, () => mutate((d) => { d.apelido = "Bel"; }));

  // fora de um pedido: cada leitura vai ao armazenamento (como sempre foi)
  n.leituras = 0;
  await comUsuario(a, async () => { await readDoc(); await readDoc(); });
  assert.equal(n.leituras, 2);

  // dentro: três leituras do mesmo documento, uma ida; outra pessoa é outra ida, com os dados dela
  n.leituras = 0;
  await juntarLeituras(async () => {
    const [x, y, z] = await Promise.all([readDocDe(a), readDocDe(a), readDocDe(a)]);
    assert.deepEqual([x.apelido, y.apelido, z.apelido], ["Ada", "Ada", "Ada"]);
    assert.notEqual(x, y); // cada um recebe a sua cópia: mexer numa não mexe na outra
    assert.equal((await readDocDe(b)).apelido, "Bel");
    await readDocDe(ADMIN);
    await readDocDe(ADMIN);
  });
  assert.equal(n.leituras, 3);

  // gravou no meio: a leitura seguinte já vê o que foi gravado, sem ir de novo ao armazenamento
  n.leituras = 0; n.gravacoes = 0;
  await comUsuario(a, () => juntarLeituras(async () => {
    assert.equal((await readDoc()).apelido, "Ada");
    await mutate((d) => { d.apelido = "Ada Maria"; });
    assert.equal((await readDoc()).apelido, "Ada Maria");
    assert.equal((await readDoc()).apelido, "Ada Maria");
  }));
  assert.deepEqual([n.leituras, n.gravacoes], [2, 1]); // a primeira leitura e a de dentro da gravação

  // outro pedido não herda nada: lê de novo e vê o dado atual
  await comUsuario(a, () => mutate((d) => { d.apelido = "Ada de novo"; }));
  n.leituras = 0;
  await comUsuario(a, () => juntarLeituras(async () => assert.equal((await readDoc()).apelido, "Ada de novo")));
  assert.equal(n.leituras, 1);
});

test("Conversa e limites: menos idas ao armazenamento e nenhuma gravação à toa", async () => {
  const { comUsuario, mutate, readDoc, idasAoArmazenamento: n } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { avisarLimites } = await import("../src/lib/limites");
  await comUsuario(await pessoa("Cora"), async () => {
    await mutate((d) => { d.comecoFeito = T; d.settings.comecoEm = "2026-12-01"; d.limites = { Transporte: 100 }; });
    // a primeira mensagem de uma conta nova também cria o mês; a medida é da segunda em diante
    await runText("café 5", { source: "app", today: T });
    n.leituras = 0; n.gravacoes = 0;
    const r = await runText("uber 20", { source: "app", today: T });
    assert.match(r.reply, /Anotado: \*R\$\s?20,00\*/);
    assert.ok(n.gravacoes <= 2, `gravações: ${n.gravacoes}`);
    assert.ok(n.leituras <= 4, `leituras: ${n.leituras}`);
    // sem aviso novo de limite: não grava
    n.gravacoes = 0;
    assert.deepEqual(await avisarLimites("2026-12", T, false), []);
    assert.equal(n.gravacoes, 0);
    // chegou em 80%: avisa uma vez e grava; da segunda vez, nada
    await runText("uber 60", { source: "app", today: T });
    assert.ok((await readDoc()).sent.includes("limite:2026-12:Transporte:80"));
    n.gravacoes = 0;
    assert.deepEqual(await avisarLimites("2026-12", T, false), []);
    assert.equal(n.gravacoes, 0);
  });
});
