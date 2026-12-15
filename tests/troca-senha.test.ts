// "Esqueci minha senha" pelo WhatsApp: pede pelo número da conta, confirma os dados, recebe um link de uso único.
// Tudo com dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "troca-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const HOJE = "2026-12-15";
const AGORA = Date.parse("2026-12-15T15:00:00Z");
let seq = 0;
const numero = () => `1190001${String(1000 + ++seq)}`;

async function libs() {
  const [u, a, s, t] = await Promise.all([import("../src/lib/usuarios"), import("../src/lib/acesso"), import("../src/lib/store"), import("../src/lib/trocaSenha")]);
  return { ...u, ...a, ...s, ...t };
}
async function conta(nome: string) {
  const L = await libs();
  await L.mutateDe(L.ADMIN, (d) => {
    d.venda = { ...L.vendaDe(d), modo: "automatico" };
  });
  const n = numero();
  const r = await L.cadastrar({ nome, whatsapp: n, senha: "senha-antiga-123" }, HOJE);
  assert.ok(r.usuario, r.erro);
  return { L, n: `55${n}`, u: r.usuario! };
}

describe("esqueci minha senha", () => {
  test("entende o pedido e não confunde com um gasto", async () => {
    const { pedeSenha, respostaDaTroca } = await libs();
    for (const t of ["Esqueci minha senha", "esqueci a senha", "perdi a senha", "quero trocar a senha", "não lembro minha senha", "senha nova"]) assert.equal(pedeSenha(t), true, t);
    for (const t of ["gastei 30 para trocar a senha do cofre", "oi", "quanto posso gastar hoje?", "senha"]) assert.equal(pedeSenha(t), false, t);
    assert.equal(respostaDaTroca("Sim, sou eu"), "sim");
    assert.equal(respostaDaTroca("senha nao fui eu"), "nao");
    assert.equal(respostaDaTroca("gastei 10"), null);
    // o toque nos botões não pode parecer um pedido novo
    for (const t of ["senha sou eu", "senha nao fui eu"]) assert.equal(pedeSenha(t), false, t);
    assert.equal(respostaDaTroca("senha sou eu"), "sim");
  });

  test("o caminho inteiro: pede, confirma, troca, e o link só serve uma vez", async () => {
    const { L, n, u } = await conta("Bia Teste");
    const p = await L.pedirTroca(n, "msg-1", AGORA);
    assert.equal(p.tipo, "confirmar");
    if (p.tipo === "confirmar") {
      assert.equal(p.nome, "Bia Teste");
      assert.equal(p.final, n.slice(-4));
    }
    assert.equal(L.trocaEsperando(await L.listarUsuarios(true), n, AGORA + 1000), true);
    // a Meta entrega a mesma mensagem de novo: não conta outra vez
    assert.equal((await L.pedirTroca(n, "msg-1", AGORA + 500)).tipo, "repetida");
    const token = await L.confirmarTroca(n, AGORA + 2000);
    assert.ok(token);
    // o link em si não fica guardado em lugar nenhum
    assert.equal(JSON.stringify(await L.readDocDe(L.ADMIN)).includes(token!), false);
    assert.deepEqual(await L.linkDaTroca(token!, AGORA + 3000), { nome: "Bia" });
    assert.match((await L.trocarSenhaPeloLink(token!, "curta", AGORA + 3000)).erro ?? "", /pelo menos/);
    const r = await L.trocarSenhaPeloLink(token!, "senha-nova-456", AGORA + 4000);
    assert.ok(r.usuario, r.erro);
    assert.equal(r.usuario!.versao, u.versao + 1);
    assert.equal(await L.entrarComSenha(n, "senha-antiga-123"), null);
    assert.equal((await L.entrarComSenha(n, "senha-nova-456"))?.id, u.id);
    // segunda vez: não vale mais
    assert.equal(await L.linkDaTroca(token!, AGORA + 5000), null);
    assert.match((await L.trocarSenhaPeloLink(token!, "outra-senha-789", AGORA + 5000)).erro ?? "", /já foi usado/);
  });

  test("sem confirmar não sai link; demorou demais, também não", async () => {
    const { L, n } = await conta("Caio Teste");
    assert.equal(await L.confirmarTroca(n, AGORA), null);
    await L.pedirTroca(n, "msg-2", AGORA);
    assert.equal(await L.confirmarTroca(n, AGORA + (L.TROCA_CONFIRMA_MIN + 1) * 60_000), null);
  });

  test("o link vence", async () => {
    const { L, n } = await conta("Duda Teste");
    await L.pedirTroca(n, "msg-3", AGORA);
    const token = await L.confirmarTroca(n, AGORA + 1000);
    assert.ok(token);
    assert.equal(await L.linkDaTroca(token!, AGORA + (L.TROCA_LINK_MIN + 1) * 60_000), null);
    assert.match((await L.trocarSenhaPeloLink(token!, "senha-nova-456", AGORA + (L.TROCA_LINK_MIN + 1) * 60_000)).erro ?? "", /venceu/);
  });

  test("\"não fui eu\" cancela, e há um teto de pedidos por dia", async () => {
    const { L, n } = await conta("Eva Teste");
    await L.pedirTroca(n, "m1", AGORA);
    assert.equal(await L.negarTroca(n), true);
    assert.equal(await L.confirmarTroca(n, AGORA + 1000), null);
    await L.pedirTroca(n, "m2", AGORA + 2000);
    await L.pedirTroca(n, "m3", AGORA + 3000);
    assert.equal((await L.pedirTroca(n, "m4", AGORA + 4000)).tipo, "limite");
  });

  test("número sem conta não troca nada, e um número só digitado (e depois trocado) não vale", async () => {
    const { L, n, u } = await conta("Fabi Teste");
    assert.equal((await L.pedirTroca("5511900019999", "x1", AGORA)).tipo, "semconta");
    // a Fabi corrigiu o número antes de ligar o WhatsApp: o antigo (que pode ser de outra pessoa) não abre a conta dela
    const outro = `55${numero()}`;
    assert.equal(await L.trocarZapPedido(u.id, outro), null);
    assert.equal((await L.pedirTroca(n, "x2", AGORA)).tipo, "semconta");
  });

  test("com o WhatsApp ligado, vale o número ligado (com ou sem o 9)", async () => {
    const { L, n, u } = await conta("Gabi Teste");
    await L.mutateDe(L.ADMIN, (d) => {
      d.usuarios!.find((x) => x.id === u.id)!.whatsapp = n;
    });
    const sem9 = `${n.slice(0, 4)}${n.slice(5)}`;
    assert.equal((await L.pedirTroca(sem9, "y1", AGORA)).tipo, "confirmar");
  });
});
