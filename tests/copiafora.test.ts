// A cópia de segurança fora da Vercel: pacote trancado com senha; a rota só entrega com a senha do agendamento
// e com a COPIA_SENHA configurada. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "copiafora-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.CRON_SECRET = "senha-do-agendamento-de-teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "COPIA_SENHA"]) delete process.env[k];

const pedir = async (auth?: string) => {
  const { POST } = await import("../src/app/api/cron/copia/route");
  const { NextRequest } = await import("next/server");
  return POST(new NextRequest("https://exemplo.test/api/cron/copia", { method: "POST", headers: auth ? { authorization: auth } : {} }));
};

test("tranca e destranca; senha errada e arquivo mexido não abrem", async () => {
  const { trancar, destrancar } = await import("../src/lib/copiaFora");
  const p = trancar({ a: 1, texto: "Aluguel ção" }, "uma-senha-bem-comprida");
  assert.deepEqual(destrancar(p, "uma-senha-bem-comprida"), { a: 1, texto: "Aluguel ção" });
  assert.ok(!p.toString("latin1").includes("Aluguel"));
  assert.throws(() => destrancar(p, "outra-senha-comprida"), /Senha errada/);
  const mexido = Buffer.from(p); mexido[mexido.length - 1] ^= 1;
  assert.throws(() => destrancar(mexido, "uma-senha-bem-comprida"), /Senha errada/);
  assert.throws(() => destrancar(Buffer.from("qualquer coisa que não é cópia, bem comprida para passar do tamanho"), "x"), /não é uma cópia/);
});

test("a rota: sem a senha do agendamento não entrega; sem COPIA_SENHA fica desligada; com as duas, entrega todo mundo trancado", async () => {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDocDe, ADMIN } = await import("../src/lib/store");
  const { destrancar } = await import("../src/lib/copiaFora");
  const u = (await criarUsuario("Pessoa Copiada", "copiada", "senha-copia-123")).usuario!;
  await comUsuario(u.id, () => mutate((d) => { d.apelido = "Marcador-da-Copia"; }));

  assert.equal((await pedir()).status, 401);
  assert.equal((await pedir("Bearer errada")).status, 401);
  assert.equal((await pedir(`Bearer ${process.env.CRON_SECRET}`)).status, 503);
  process.env.COPIA_SENHA = "curta";
  assert.equal((await pedir(`Bearer ${process.env.CRON_SECRET}`)).status, 503, "senha curta não vale");
  process.env.COPIA_SENHA = "senha-da-copia-de-teste-123";
  const r = await pedir(`Bearer ${process.env.CRON_SECRET}`);
  assert.equal(r.status, 200);
  const pacote = Buffer.from(await r.arrayBuffer());
  assert.equal(pacote.subarray(0, 4).toString(), "MBC1");
  assert.ok(!pacote.toString("latin1").includes("Marcador-da-Copia"), "nada legível no pacote");
  const aberto = destrancar(pacote, process.env.COPIA_SENHA) as { pessoas: Record<string, { apelido?: string }> };
  assert.equal(aberto.pessoas[u.id].apelido, "Marcador-da-Copia");
  assert.ok(aberto.pessoas[ADMIN]);
  assert.ok((await readDocDe(ADMIN)).saude?.copiaGithubEm);

  // o programa de abrir (o que o dono usa) lê o mesmo pacote
  const arq = path.join(dir, "copia.mbc"), saida = path.join(dir, "saida.json");
  fs.writeFileSync(arq, pacote);
  execFileSync("node", ["scripts/abrir-copia.mjs", arq, saida], { env: { ...process.env, COPIA_SENHA: process.env.COPIA_SENHA } });
  assert.equal(JSON.parse(fs.readFileSync(saida, "utf8")).pessoas[u.id].apelido, "Marcador-da-Copia");
  assert.throws(() => execFileSync("node", ["scripts/abrir-copia.mjs", arq, saida], { env: { ...process.env, COPIA_SENHA: "senha-errada-bem-comprida" }, stdio: "pipe" }));
});
