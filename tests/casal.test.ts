import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "casal-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

test("meta do casal: R$ 50 mil até agosto, R$ 25 mil cada; conta o que já tinha + o guardado de cada mês", async () => {
  const { calcularCasal } = await import("../src/lib/casal");
  const meta = {
    nome: "Meta do casal", alvo: 50000, prazo: "2027-08", inicio: "2026-12", criadaEm: "",
    pessoas: [
      { uid: "a", nome: null, inicial: 3000, ritmo: 2750 },
      { uid: "b", nome: null, inicial: null, ritmo: 2200 },
    ],
  };
  // 30/11: ainda nada guardado de dezembro em diante
  const v = calcularCasal(meta, { a: [{ key: "2026-11", guardado: 2500 }], b: [] }, { a: "A", b: "B" }, "b", "2026-11-30");
  assert.equal(v.meses, 9, "dezembro a agosto");
  assert.equal(v.total, 3000, "o guardado de novembro já está nos R$ 3.000");
  assert.equal(v.partes[0].alvo, 25000);
  assert.equal(v.porMesJuntos, Math.round((47000 / 9) * 100) / 100);
  assert.equal(v.projecao, 3000 + 2750 * 9 + 2200 * 9);
  assert.equal(v.partes[1].eu, true);

  // em janeiro, com dezembro anotado pelos dois e o que ela já tinha
  meta.pessoas[1].inicial = 4000;
  const j = calcularCasal(meta, { a: [{ key: "2026-12", guardado: 3000 }], b: [{ key: "2026-12", guardado: 2200 }, { key: "2027-09", guardado: 999 }] }, { a: "A", b: "B" }, "a", "2027-01-10");
  assert.equal(j.total, 3000 + 3000 + 4000 + 2200, "depois do prazo não conta");
  assert.equal(j.meses, 8);
  assert.equal(j.partes[1].total, 6200);
});

test("a meta é criada uma vez, com a outra pessoa; só quem participa vê", async () => {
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
  assert.equal(doAdmin!.partes.find((p) => p.uid === ADMIN)!.total, 5800);
  const dela = await comUsuario(bia, () => verMetaCasal("2026-12-20"));
  assert.ok(dela, "ela vê a meta");
  assert.equal(dela!.partes.find((p) => p.uid === ADMIN)!.total, 5800, "e o total dele na meta");
  assert.equal(dela!.partes.find((p) => p.eu)!.inicial, null, "ela ainda precisa informar o que já tem");
  assert.equal((await readDocDe(ADMIN)).migracoes!.filter((m) => m === "2026-11-meta-casal").length, 1);
  // outra pessoa, fora da meta, não vê nada
  const r2 = await criarUsuario("Caio", "caio", "senha-do-caio");
  const fora = await comUsuario(r2.usuario!.id, () => verMetaCasal("2026-12-20"));
  assert.equal(fora, null);
});
