import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "casal-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ADMIN_NOME = "Nome do admin";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

test("meta do casal: R$ 45 mil até agosto, metade cada; cada um vê só o próprio valor", async () => {
  const { calcularCasal } = await import("../src/lib/casal");
  const meta = {
    nome: "Meta do casal", alvo: 45000, prazo: "2027-08", inicio: "2026-12", criadaEm: "",
    pessoas: [
      { uid: "a", nome: null, inicial: 3000, ritmo: null },
      { uid: "b", nome: null, inicial: 4000, ritmo: null },
    ],
  };
  const dados = { a: { meses: [{ key: "2026-11", guardado: 2500 }], previsto: 2700 }, b: { meses: [], previsto: 2100 } };
  const v = calcularCasal(meta, dados, { a: "A", b: "B" }, "a", "2026-11-30");
  assert.equal(v.meses, 9, "dezembro a agosto");
  assert.equal(v.eu.total, 3000, "o guardado de novembro já está nos R$ 3.000");
  assert.equal(v.eu.alvo, 22500);
  assert.equal(v.eu.ritmo, 2700, "sem previsão escolhida, usa os 30% do mês");
  assert.equal(v.eu.projecao, 3000 + 2700 * 9);
  assert.equal(v.pct, 0.16, "(3.000 + 4.000) / 45.000, arredondado");
  assert.deepEqual(v.aneis.map((x) => [x.nome, x.pct, x.eu]), [["A", 0.07, true], ["B", 0.09, false]]);
  // o valor da outra pessoa não sai da função
  assert.doesNotMatch(JSON.stringify(v), /4000|4\.000/);
  assert.equal(v.projecaoPct, Math.round(((3000 + 2700 * 9 + 4000 + 2100 * 9) / 45000) * 100) / 100);

  // em janeiro, com dezembro anotado; depois do prazo não conta
  const j = calcularCasal(meta, { a: { meses: [{ key: "2026-12", guardado: 3000 }], previsto: 2700 }, b: { meses: [{ key: "2026-12", guardado: 2200 }, { key: "2027-09", guardado: 999 }], previsto: 2100 } }, { a: "A", b: "B" }, "b", "2027-01-10");
  assert.equal(j.eu.total, 6200);
  assert.equal(j.meses, 8);
});

test("a meta é criada uma vez (R$ 45 mil, R$ 3.000 do administrador); só quem participa vê", async () => {
  const { ADMIN, comUsuario, mutateDe, readDocDe } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { verMetaCasal } = await import("../src/lib/casal");
  const r = await criarUsuario("Bia", "bia", "senha-da-bia");
  assert.ok(r.usuario, r.erro);
  const bia = r.usuario!.id;
  await mutateDe(ADMIN, (d) => {
    d.months.push({ key: "2026-12", guardado: 2800 } as any);
  });
  const doAdmin = await verMetaCasal("2026-12-20");
  assert.ok(doAdmin);
  assert.equal(doAdmin!.meta.alvo, 45000);
  assert.equal(doAdmin!.eu.total, 5800);
  const dela = await comUsuario(bia, () => verMetaCasal("2026-12-20"));
  assert.ok(dela, "ela vê a meta");
  assert.equal(dela!.eu.inicial, null, "ela ainda precisa informar o que já tem");
  assert.equal(dela!.aneis.find((a) => !a.eu)!.nome, "Nome do admin", "o nome do administrador vem da configuração");
  assert.doesNotMatch(JSON.stringify(dela), /5800|5\.800/, "ela não recebe o valor dele");
  assert.equal((await readDocDe(ADMIN)).migracoes!.filter((m) => m === "2026-11-meta-casal").length, 1);
  const r2 = await criarUsuario("Caio", "caio", "senha-do-caio");
  assert.equal(await comUsuario(r2.usuario!.id, () => verMetaCasal("2026-12-20")), null);
});

test("meta criada antes com R$ 50 mil passa a R$ 45 mil e a previsão volta para os 30%", async () => {
  const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
  const { lerMetaCasal } = await import("../src/lib/casal");
  await mutateDe(ADMIN, (d) => {
    d.metaCasal!.alvo = 50000;
    d.metaCasal!.pessoas[0].ritmo = 2750;
    d.metaCasal!.pessoas[1].ritmo = 2200;
    d.migracoes = (d.migracoes ?? []).filter((m) => m !== "2026-11-meta-casal-45mil");
  });
  const m = await lerMetaCasal();
  assert.equal(m!.alvo, 45000);
  assert.deepEqual(m!.pessoas.map((p) => p.ritmo), [null, null]);
  assert.equal(m!.pessoas[0].inicial, 3000);
  assert.ok((await readDocDe(ADMIN)).migracoes!.includes("2026-11-meta-casal-45mil"));
});
