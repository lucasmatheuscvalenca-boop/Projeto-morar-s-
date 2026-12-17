import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "contato-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";

test("contato do site: usa o guardado fora do código quando a Gestão está vazia", async () => {
  process.env.CONTATO_EMAIL = " contato@exemplo.test ";
  const { vitrine } = await import("../src/lib/vitrine");
  const v = await vitrine();
  assert.equal(v.contato, "contato@exemplo.test");
});
