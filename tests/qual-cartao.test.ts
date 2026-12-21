// "Foi em qual cartão?": com mais de um cartão, a compra no cartão sem o nome dele fica no primeiro e o app
// pergunta (com botões). A resposta vem pelo botão ou escrita ("inter"). Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { acharCartao, chaveDoBanco, nomeParaCartao, rotuloCartao, visualDoCartao } from "../src/lib/cartoesVisual";
import type { CartaoCfg } from "../src/lib/finance";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qual-cartao-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const T = "2026-12-12";
let n = 0;
async function comPessoa<R>(prep: (d: any) => void, fn: () => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `pessoa${n}`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-12", guardado: null }, { key: "2027-01", guardado: null }];
      prep(d);
    });
    return fn();
  });
}

const doisCartoes = (d: any) => {
  d.settings.cartao = { nome: "Nubank", banco: "nubank", modelo: "Ultravioleta", fechamento: 26, vencimento: 1, limite: 1000, desde: "2026-11-01" };
  d.settings.cartoes = [{ id: "cinter", nome: "Inter", banco: "inter", fechamento: 3, vencimento: 10, limite: 2000, desde: "2026-11-01" }];
};

const cfg = (id: string, nome: string, extra: Partial<CartaoCfg> = {}): CartaoCfg => ({ id, nome, fechamento: 5, vencimento: 12, limite: null, desde: "2026-01-01", ...extra });

test("o banco e o modelo saem do nome quando não foram escolhidos", () => {
  assert.equal(chaveDoBanco("Nubank"), "nubank");
  assert.equal(chaveDoBanco("Itaú Platinum"), "itau");
  assert.equal(chaveDoBanco("Ourocard"), "bb");
  assert.equal(chaveDoBanco("Cartão da loja"), null);
  const v = visualDoCartao(cfg("principal", "Itaú Platinum"));
  assert.equal(v.banco.chave, "itau");
  assert.equal(v.modelo.nome, "Platinum");
  assert.equal(visualDoCartao(cfg("x", "Loja")).banco.chave, "outro");
  // o final só vale com 4 números
  assert.equal(visualDoCartao(cfg("x", "Inter", { final: "12" })).final, null);
});

test("achar o cartão pelo que a pessoa escreveu", () => {
  const cs = [cfg("principal", "Nubank", { banco: "nubank", modelo: "Ultravioleta" }), cfg("c1", "Inter", { banco: "inter" }), cfg("c2", "C6", { banco: "c6" })];
  assert.equal(acharCartao("inter", cs)?.id, "c1");
  assert.equal(acharCartao("foi no nubank", cs)?.id, "principal");
  assert.equal(acharCartao("o ultravioleta", cs)?.id, "principal");
  assert.equal(acharCartao("no c6", cs)?.id, "c2");
  assert.equal(acharCartao("nu", cs)?.id, "principal");
  // outra coisa: não é resposta
  assert.equal(acharCartao("gastei 50", cs), null);
  assert.equal(acharCartao("bom dia", cs), null);
  assert.equal(acharCartao("itau", cs), null);
  // dois do mesmo banco: só com o modelo
  const dois = [cfg("principal", "Itaú", { banco: "itau", modelo: "Click" }), cfg("c1", "Itaú Black", { banco: "itau", modelo: "Black" })];
  assert.equal(acharCartao("itau", dois), null);
  assert.equal(acharCartao("itau black", dois)?.id, "c1");
  assert.equal(acharCartao("o click", dois)?.id, "principal");
});

test("o nome de um cartão novo: o do banco, com o modelo quando já tem um igual", () => {
  assert.equal(nomeParaCartao("inter", "Black", []), "Inter");
  assert.equal(nomeParaCartao("inter", "Black", [{ nome: "Inter" }]), "Inter Black");
  assert.equal(nomeParaCartao("outro", "Cartão", []), "Cartão");
  assert.equal(nomeParaCartao("inter", "Black", [], "Meu cartão"), "Meu cartão");
  const cs = [cfg("principal", "Nubank", { modelo: "Roxinho", banco: "nubank" }), cfg("c1", "Nubank", { modelo: "Ultravioleta", banco: "nubank" })];
  assert.equal(rotuloCartao(cs[1], cs), "Nubank Ultravioleta");
});

test("gasto no cartão sem dizer qual, com dois cartões: fica no primeiro e pergunta com um botão para cada", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(doisCartoes, async () => {
    const r = await runText("gastei 50 no rappi no cartão", { source: "whatsapp", today: T });
    assert.match(r.reply, /Foi em qual cartão\? Por enquanto deixei no \*Nubank\*/);
    assert.deepEqual(r.botoes?.map((b) => b.titulo), ["Nubank", "Inter"]);
    const d = await readDoc();
    const b = d.bills.find((x) => x.conta.toLowerCase().includes("rappi"))!;
    assert.ok(b.noCartao);
    assert.ok(!b.cartaoId, "fica no primeiro por enquanto");
    assert.deepEqual(d.perguntaCartao?.ids, [b.id]);
    // o toque no botão do Inter (volta como mensagem)
    const t = await runText(r.botoes![1].texto, { source: "whatsapp", today: T });
    assert.match(t.reply, /foi para o cartão \*Inter\*/);
    assert.match(t.reply, /fatura de janeiro/);
    const d2 = await readDoc();
    assert.equal(d2.bills.find((x) => x.id === b.id)!.cartaoId, "cinter");
    assert.equal(d2.perguntaCartao, undefined);
    // a conversa mostra o nome do cartão, não o comando
    assert.equal(d2.conversa.at(-2)?.texto, "💳 Inter");
    // desfazer volta para o primeiro
    await runText("desfazer", { source: "whatsapp", today: T });
    assert.ok(!(await readDoc()).bills.find((x) => x.id === b.id)!.cartaoId);
  });
});

test("a resposta escrita logo depois da pergunta também vale", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(doisCartoes, async () => {
    await runText("gastei 80 na farmácia no crédito", { source: "app", today: T });
    const r = await runText("foi no inter", { source: "app", today: T });
    assert.match(r.reply, /Inter/);
    const d = await readDoc();
    assert.equal(d.bills.find((x) => /farm/i.test(x.conta))!.cartaoId, "cinter");
    // sem pergunta de pé, "inter" não mexe em nada
    const n0 = d.bills.length;
    await runText("inter", { source: "app", today: T });
    const d2 = await readDoc();
    assert.equal(d2.bills.length, n0);
    assert.equal(d2.bills.find((x) => /farm/i.test(x.conta))!.cartaoId, "cinter");
  });
});

test("dizendo o cartão (ou o banco), não pergunta; com um cartão só, também não", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(doisCartoes, async () => {
    const r = await runText("gastei 30 no uber no cartão do inter", { source: "app", today: T });
    assert.doesNotMatch(r.reply, /qual cartão/);
    assert.match(r.reply, /cartão Inter/);
    assert.equal((await readDoc()).bills.find((x) => /uber/i.test(x.conta))!.cartaoId, "cinter");
    const r2 = await runText("gastei 40 no ifood no nubank no crédito", { source: "app", today: T });
    assert.doesNotMatch(r2.reply, /qual cartão/);
    assert.ok(!(await readDoc()).bills.find((x) => /ifood/i.test(x.conta))!.cartaoId);
  });
  await comPessoa((d: any) => {
    d.settings.cartao = { nome: "Nubank", fechamento: 26, vencimento: 1, limite: null, desde: "2026-11-01" };
  }, async () => {
    const r = await runText("gastei 25 na padaria no cartão", { source: "app", today: T });
    assert.doesNotMatch(r.reply, /qual cartão/);
    assert.equal(r.botoes, undefined);
  });
});

test("cartão cadastrado pelo app: banco, modelo, bandeira e final; o primeiro vira o principal", async () => {
  const { camposDoCartao, salvarCartaoNoDoc } = await import("../src/lib/cadastroCartao");
  const { mutate, readDoc } = await import("../src/lib/store");
  const salvar = (o: Record<string, string>) => {
    const c = camposDoCartao((k) => (k in o ? o[k] : null));
    if ("erro" in c) return Promise.resolve(c);
    return mutate((d) => salvarCartaoNoDoc(d, c, T));
  };
  await comPessoa(() => undefined, async () => {
    const a = await salvar({ id: "novo", banco: "nubank", modelo: "Ultravioleta", bandeira: "mastercard", final: "4821", fechamento: "26", vencimento: "1", limite: "1.000,00" });
    assert.deepEqual(a, { id: "principal" });
    const b = await salvar({ id: "novo", banco: "nubank", modelo: "Roxinho", bandeira: "visa", final: "12", fechamento: "3", vencimento: "10" });
    assert.ok("id" in b && b.id.startsWith("c"));
    const d = await readDoc();
    assert.equal(d.settings.cartao?.nome, "Nubank");
    assert.equal(d.settings.cartao?.final, "4821");
    assert.equal(d.settings.cartao?.limite, 1000);
    const outro = d.settings.cartoes![0];
    assert.equal(outro.nome, "Nubank Roxinho");
    assert.equal(outro.bandeira, "visa");
    assert.equal(outro.final, undefined, "final com menos de 4 números não fica");
    // dia errado: não salva e diz o que falta
    const e = await salvar({ id: "novo", banco: "inter", fechamento: "0", vencimento: "40" });
    assert.ok("erro" in e);
    // editar sem trocar o banco: o nome fica; trocar o modelo tira o final antigo só se vier outro
    await salvar({ id: outro.id, banco: "nubank", modelo: "Ultravioleta", fechamento: "4", vencimento: "11" });
    const d1 = await readDoc();
    assert.equal(d1.settings.cartoes![0].nome, "Nubank Roxinho");
    assert.equal(d1.settings.cartoes![0].modelo, "Ultravioleta");
    assert.equal(d1.settings.cartoes![0].fechamento, 4);
    // tirar o principal: o outro vira o principal, com as compras e as faturas pagas dele
    await mutate((x) => {
      x.bills.push({ id: 900, month: "2026-12", conta: "Livro", tipo: "Variável", dia: 5, valor: 40, pago: true, noCartao: true, origem: "app", createdAt: "2026-12-05T12:00:00.000Z", cartaoId: outro.id });
      x.faturasPagas[`2027-01:${outro.id}`] = true;
      x.faturasPagas["2027-01"] = true;
    });
    await salvar({ id: "principal", desligar: "1" });
    const d2 = await readDoc();
    assert.equal(d2.settings.cartao?.nome, "Nubank Roxinho");
    assert.equal(d2.settings.cartoes?.length, 0);
    assert.equal(d2.bills.find((x) => x.id === 900)!.cartaoId, null);
    assert.deepEqual(d2.faturasPagas, { "2027-01": true });
  });
});
