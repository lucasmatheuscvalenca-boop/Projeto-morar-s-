// O limite de erros de senha de cada conta: quem tenta a senha de outra pessoa não escapa entrando na própria conta.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "login-limite-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];

test("Login: a conta trava depois de 10 erros, mesmo com logins certos de outra conta no meio", async () => {
  const U = await import("../src/lib/usuarios");
  const L = await import("../src/lib/login");
  await U.criarUsuario("Diego Teste", "diego", "senha-certa-do-diego");
  await U.criarUsuario("Elisa Teste", "elisa", "senha-teste-123");
  const ip = "ip-ficticio";
  const contaDiego = await U.chaveDaConta("diego");
  assert.equal(await U.chaveDaConta(" Diego "), contaDiego, "o mesmo login escrito de outro jeito cai na mesma chave");
  let chutes = 0;
  // a mesma sequência do loginAction: confere a conta e o aparelho, conta a tentativa, e no erro soma na conta
  const tentar = async (usuario: string, senha: string) => {
    const conta = await U.chaveDaConta(usuario);
    if ((await L.checarBloqueio(conta)).erro) return "travada";
    if ((await L.checarBloqueio(ip)).erro || (await L.contarTentativa(ip)) > L.MAX_ERROS) return "aparelho";
    if (!(await U.entrarComSenha(usuario, senha))) { await L.registrarFalha(conta, Date.now(), L.MAX_ERROS_CONTA); return "errou"; }
    await L.limparFalhas(ip);
    await L.limparFalhas(conta);
    return "entrou";
  };
  let travou = false;
  for (let rodada = 0; rodada < 6 && !travou; rodada++) {
    for (let i = 0; i < 4; i++) {
      const r = await tentar("diego", `chute-${rodada}-${i}`);
      if (r === "travada") { travou = true; break; }
      chutes++;
    }
    assert.equal(await tentar("elisa", "senha-teste-123"), "entrou", "a outra conta segue entrando");
  }
  assert.ok(travou, "a conta do diego travou");
  assert.ok(chutes <= L.MAX_ERROS_CONTA, `no máximo ${L.MAX_ERROS_CONTA} chutes (${chutes})`);
  // a senha certa também espera os 15 min (quem atacava não sabe quando destrava)
  assert.equal(await tentar("diego", "senha-certa-do-diego"), "travada");
});
