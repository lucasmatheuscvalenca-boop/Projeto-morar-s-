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
  // a mesma sequência do loginAction: confere a conta e o aparelho, conta a tentativa nos dois antes de olhar a senha
  const tentar = async (usuario: string, senha: string) => {
    const conta = await U.chaveDaConta(usuario);
    if ((await L.checarBloqueio(conta)).erro) return "travada";
    if ((await L.checarBloqueio(ip)).erro || (await L.contarTentativa(ip)) > L.MAX_ERROS) return "aparelho";
    if ((await L.contarTentativa(conta, Date.now(), L.MAX_ERROS_CONTA)) > L.MAX_ERROS_CONTA) return "travada";
    if (!(await U.entrarComSenha(usuario, senha))) return "errou";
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

test("Login: 30 chutes no mesmo instante, cada um de um aparelho, não passam do limite da conta", async () => {
  const L = await import("../src/lib/login");
  const vistos = await Promise.all(Array.from({ length: 30 }, () => L.contarTentativa("conta:juntos", Date.now(), L.MAX_ERROS_CONTA)));
  assert.equal(vistos.filter((n) => n <= L.MAX_ERROS_CONTA).length, L.MAX_ERROS_CONTA);
  assert.ok((await L.checarBloqueio("conta:juntos")).erro);
});

test("Senha de quem administra: a escolhida em Ajustes vale no lugar da Vercel, e trocar a da Vercel é a saída de quem esqueceu", async () => {
  const U = await import("../src/lib/usuarios");
  const S = await import("../src/lib/store");
  assert.equal(await U.senhaDoAdminConfere("senha-do-admin"), true, "sem troca, vale a da Vercel");
  assert.equal(await U.definirSenhaDoAdmin("onze-letras"), null, "menos de 12 letras não entra");
  const antes = await S.versaoDoAdmin(true);
  const v = await U.definirSenhaDoAdmin("girafa telhado sopa");
  assert.equal(v, antes + 1, "os outros aparelhos saem");
  assert.equal(await U.senhaDoAdminConfere("girafa telhado sopa"), true);
  assert.equal(await U.senhaDoAdminConfere("senha-do-admin"), false, "a antiga deixa de entrar");
  assert.equal(await U.senhaDoAdminConfere(""), false);
  const guardada = JSON.stringify((await S.readDocDe(S.ADMIN)).adminSenha);
  assert.ok(!guardada.includes("girafa"), "a senha nunca fica escrita");
  assert.equal(await U.senhaDoAdminCurta(), false);
  // esqueceu a do app: trocar a da Vercel cancela a escolhida
  process.env.APP_PASSWORD = "outra-na-vercel";
  assert.equal(await U.senhaDoAdminConfere("girafa telhado sopa"), false);
  assert.equal(await U.senhaDoAdminConfere("outra-na-vercel"), true);
  process.env.APP_PASSWORD = "curta";
  assert.equal(await U.senhaDoAdminCurta(), true);
  // sem senha nenhuma na Vercel, ninguém entra
  delete process.env.APP_PASSWORD;
  assert.equal(await U.senhaDoAdminConfere(""), false);
  assert.equal(await U.senhaDoAdminConfere("undefined"), false);
  process.env.APP_PASSWORD = "senha-do-admin";
});
