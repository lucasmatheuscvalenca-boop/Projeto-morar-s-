// Entrar e criar conta com o Google: o bilhete assinado, a identidade conferida e a conta ligada. Dados inventados;
// o "Google" aqui é de mentira (nada sai para a internet).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "google-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "APP_URL", "VERCEL_PROJECT_PRODUCTION_URL"]) delete process.env[k];

const token = (p: object) => `x.${Buffer.from(JSON.stringify(p)).toString("base64url")}.y`;

test("sem as chaves, o Google fica desligado; o bilhete só abre inteiro e dentro da validade", async () => {
  const g = await import("../src/lib/google");
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  assert.equal(g.googleLigado(), false);
  process.env.GOOGLE_CLIENT_ID = "app-de-teste";
  assert.equal(g.googleLigado(), false, "falta o segredo");
  process.env.GOOGLE_CLIENT_SECRET = "segredo-de-teste";
  assert.equal(g.googleLigado(), true);
  const b = g.selar({ estado: "abc", modo: "criar" }, 10, 1_000_000);
  assert.equal(g.abrir(b, 1_000_000 + 9 * 60_000)?.estado, "abc");
  assert.equal(g.abrir(b, 1_000_000 + 11 * 60_000), null, "venceu");
  assert.equal(g.abrir(b.slice(0, -2) + "zz", 1_000_001), null, "assinatura mexida");
  const [corpo, sig] = b.split(".");
  const outro = Buffer.from(JSON.stringify({ estado: "abc", modo: "ligar", ate: "9999999999999" })).toString("base64url");
  assert.equal(g.abrir(`${outro}.${sig}`, 1_000_001), null, "conteúdo trocado");
  assert.ok(corpo);
  assert.equal(g.abrir("", 1), null);
});

test("o endereço de volta é o do app (com ou sem www), nunca um de fora", async () => {
  const g = await import("../src/lib/google");
  assert.equal(g.baseDoPedido("meubanqueiro.com"), "https://meubanqueiro.com");
  assert.equal(g.baseDoPedido("www.meubanqueiro.com"), "https://www.meubanqueiro.com");
  assert.equal(g.baseDoPedido("site-falso.example"), "https://meubanqueiro.com");
  assert.equal(g.baseDoPedido(null), "https://meubanqueiro.com");
  const ida = new URL(g.urlDeIda("https://meubanqueiro.com", "estado1"));
  assert.equal(ida.host, "accounts.google.com");
  assert.equal(ida.searchParams.get("redirect_uri"), "https://meubanqueiro.com/api/google/volta");
  assert.equal(ida.searchParams.get("scope"), "openid profile", "não pede o e-mail");
  assert.equal(ida.searchParams.get("state"), "estado1");
});

test("identidade: aceita só a resposta feita para o nosso app, do Google e dentro da validade", async () => {
  const g = await import("../src/lib/google");
  const antes = globalThis.fetch;
  let resposta: object = {};
  let status = 200;
  let pedido = "";
  globalThis.fetch = (async (url: unknown, init: { body: URLSearchParams }) => {
    pedido = `${String(url)} ${init.body.toString()}`;
    return new Response(JSON.stringify(resposta), { status });
  }) as typeof fetch;
  try {
    const agora = 1_800_000_000_000;
    const bom = { sub: "1234567890123", aud: "app-de-teste", iss: "https://accounts.google.com", exp: agora / 1000 + 600, name: "Carla  <b>Souza</b>" };
    resposta = { id_token: token(bom) };
    assert.deepEqual(await g.identidade("codigo1", "https://meubanqueiro.com", agora), { sub: "1234567890123", nome: "Carla bSouza/b" });
    assert.match(pedido, /^https:\/\/oauth2\.googleapis\.com\/token /);
    assert.match(pedido, /code=codigo1/);
    resposta = { id_token: token({ ...bom, aud: "outro-app" }) };
    assert.equal(await g.identidade("c", "https://meubanqueiro.com", agora), null, "feita para outro app");
    resposta = { id_token: token({ ...bom, iss: "https://falso.example" }) };
    assert.equal(await g.identidade("c", "https://meubanqueiro.com", agora), null, "não veio do Google");
    resposta = { id_token: token({ ...bom, exp: agora / 1000 - 3600 }) };
    assert.equal(await g.identidade("c", "https://meubanqueiro.com", agora), null, "vencida");
    resposta = { id_token: token({ ...bom, sub: "../admin" }) };
    assert.equal(await g.identidade("c", "https://meubanqueiro.com", agora), null, "identificador estranho");
    resposta = { error: "invalid_grant" };
    status = 400;
    assert.equal(await g.identidade("c", "https://meubanqueiro.com", agora), null, "código recusado");
  } finally {
    globalThis.fetch = antes;
  }
});

test("conta criada pelo Google entra pelo Google; a mesma conta do Google não serve para duas pessoas", async () => {
  const { ADMIN, mutateDe, listarUsuarios } = await import("../src/lib/store");
  const { cadastrar, acharPorGoogle, ligarGoogle, desligarGoogle, criarUsuario, entrarComSenha } = await import("../src/lib/usuarios");
  await mutateDe(ADMIN, (d) => { d.venda = { ...(d.venda ?? {}), modo: "automatico" } as typeof d.venda; });
  const a = await cadastrar({ nome: "Carla Souza", whatsapp: "(81) 98888-1111", senha: "sorteada-pelo-servidor-123", google: "111112222233333" }, "2026-12-17");
  assert.ok(a.usuario, a.erro);
  assert.equal(a.usuario!.acesso?.status, "pagar", "sem cupom, paga antes de usar, igual ao cadastro comum");
  assert.equal((await acharPorGoogle("111112222233333"))?.id, a.usuario!.id);
  assert.equal(await acharPorGoogle("999990000011111"), null);
  assert.equal(await acharPorGoogle(""), null);
  // a mesma conta do Google num segundo cadastro
  const b = await cadastrar({ nome: "Outra Pessoa", whatsapp: "(81) 98888-2222", senha: "sorteada-pelo-servidor-456", google: "111112222233333" }, "2026-12-17");
  assert.match(b.erro ?? "", /Google já tem cadastro/);
  // o mesmo número com outro Google
  const c = await cadastrar({ nome: "Carla de novo", whatsapp: "81 98888-1111", senha: "sorteada-pelo-servidor-789", google: "444445555566666" }, "2026-12-17");
  assert.match(c.erro ?? "", /já tem conta/);
  // quem já tinha conta com senha liga o Google depois, e desliga
  const d = await criarUsuario("Diego", "diego", "senha-diego-123");
  assert.ok(d.usuario);
  assert.match((await ligarGoogle(d.usuario!.id, "111112222233333")) ?? "", /outra conta/);
  assert.equal(await ligarGoogle(d.usuario!.id, "777778888899999"), null);
  assert.equal((await acharPorGoogle("777778888899999"))?.id, d.usuario!.id);
  assert.ok(await entrarComSenha("diego", "senha-diego-123"), "a senha continua valendo");
  await desligarGoogle(d.usuario!.id);
  assert.equal(await acharPorGoogle("777778888899999"), null);
  // o e-mail não é guardado em lugar nenhum
  assert.ok(!JSON.stringify(await listarUsuarios(true)).includes("@"));
});

test("Google: o botão some no navegador de dentro de outro app", async () => {
  const { navegadorEmbutido } = await import("../src/lib/google");
  assert.equal(navegadorEmbutido("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0"), true);
  assert.equal(navegadorEmbutido("Mozilla/5.0 (Linux; Android 14; SM-A155M Build/UP1A; wv) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36"), true);
  assert.equal(navegadorEmbutido("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"), false);
  assert.equal(navegadorEmbutido("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"), false);
  assert.equal(navegadorEmbutido(null), false);
});
