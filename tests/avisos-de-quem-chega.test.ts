// Quem chega começa com 4 avisos por dia (pedido do Lucas em 26/12); quem já usava fica como estava. Dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "chega-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];

import { janelasDoDia } from "../src/lib/lembretes";
import { estadoDoJeito, linhasDoJeito } from "../src/lib/meuJeito";
import { getComputed } from "../src/lib/repo";
import { comUsuario, mutateDe, readDocDe } from "../src/lib/store";

const nova = "unnnnnnnnnnnnnnnn", antiga = "uaaaaaaaaaaaaaaaa", escolheu = "ueeeeeeeeeeeeeeee", antesDoDia = "uddddddddddddddddd".slice(0, 17);

test("pessoa nova: 4 avisos (8h, 12h, 18h e 22h), e isso não aparece como mudança dela", async () => {
  await comUsuario(nova, () => getComputed("2026-12-27"));
  const d = await readDocDe(nova);
  assert.ok((d.settings.comecoEm ?? "") >= "2026-12-26");
  assert.equal(d.lembretes.modo, "3x");
  assert.deepEqual(janelasDoDia(d.lembretes.modo, 0, false), [8, 12, 18, 22]);
  assert.ok(!linhasDoJeito(estadoDoJeito(d)).some((l) => /aviso/i.test(l)));
});

test("ela pode aumentar depois, e o app não volta para 4", async () => {
  await mutateDe(nova, (d) => { d.lembretes = { ...d.lembretes, modo: "2h" }; });
  await comUsuario(nova, () => getComputed("2026-12-28"));
  const d = await readDocDe(nova);
  assert.equal(d.lembretes.modo, "2h");
  assert.ok(linhasDoJeito(estadoDoJeito(d)).some((l) => /aviso/i.test(l)));
});

test("quem já usava, quem começou antes de 26/12 e quem já escolheu não mudam", async () => {
  await mutateDe(antiga, (d) => { d.settings.comecoEm = "2026-12-10"; });
  await comUsuario(antiga, () => getComputed("2026-12-27"));
  assert.equal((await readDocDe(antiga)).lembretes.modo, "2h");
  assert.ok(!linhasDoJeito(estadoDoJeito(await readDocDe(antiga))).some((l) => /aviso/i.test(l)));

  await comUsuario(antesDoDia, () => getComputed("2026-12-25"));
  assert.equal((await readDocDe(antesDoDia)).lembretes.modo, "2h");

  await mutateDe(escolheu, (d) => { d.lembretes = { ...d.lembretes, modo: "off" }; });
  await comUsuario(escolheu, () => getComputed("2026-12-27"));
  assert.equal((await readDocDe(escolheu)).lembretes.modo, "off");
});
