// O ano de extratos: o PDF comprido lido em partes, a cópia de segurança com os meses antigos, a correção "isto não é
// ganho" e a categoria de cada conta. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { anoInventado, HOJE_ANO, leituraDe, MESES_DO_ANO, type Conta } from "./apoio-ano";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ano-guardado-")), "dados.json");
process.env.AUTH_SECRET = "teste";
for (const k of ["ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];

async function historicoDe(contas: Conta[]) {
  const { lerLinha, montarExtrato } = await import("../src/lib/extratoLinhas");
  const { guardarNoHistorico } = await import("../src/lib/historico");
  type L = { banco: string; saldo_inicial: number; saldo_final: number; saldo_data: string; periodo_de: string; periodo_ate: string; meses: { mes: string; linhas: string[] }[] };
  let h: Parameters<typeof guardarNoHistorico>[0];
  for (const c of contas) for (const mes of MESES_DO_ANO.slice(0, 11)) {
    const l = leituraDe(c, [mes]) as L;
    const p = { banco: l.banco, lancs: l.meses[0].linhas.flatMap((x) => lerLinha(x, mes) ?? []), inicial: l.saldo_inicial, final: { valor: l.saldo_final, data: l.saldo_data }, meio: [], de: l.periodo_de, ate: l.periodo_ate };
    for (const y of montarExtrato([p], HOJE_ANO).lidos) h = guardarNoHistorico(h, y, "2026-12", "2026-12-23T12:00:00.000Z").h;
  }
  return h!;
}

test("PDF comprido: vai em partes de 5 páginas, cada uma com a última página da anterior", async () => {
  const { PDFDocument } = await import("pdf-lib");
  const { partirPdf, MAX_PARTES } = await import("../src/lib/pdfPartes");
  const pdf = async (n: number) => { const d = await PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([200 + i, 300]); return Buffer.from(await d.save()).toString("base64"); };
  // a largura de cada página diz qual ela é
  const larguras = async (b64: string) => (await PDFDocument.load(Buffer.from(b64, "base64"))).getPages().map((p) => Math.round(p.getWidth()) - 199);
  assert.equal(await partirPdf(await pdf(5)), null, "pequeno vai inteiro");
  const doze = (await partirPdf(await pdf(12)))!;
  assert.equal(doze.paginas, 12);
  assert.deepEqual(doze.partes.map((p) => [p.de, p.ate, p.repete]), [[1, 5, false], [6, 10, true], [11, 12, true]]);
  assert.deepEqual(await Promise.all(doze.partes.map((p) => larguras(p.base64))), [[1, 2, 3, 4, 5], [5, 6, 7, 8, 9, 10], [10, 11, 12]]);
  assert.deepEqual(await larguras(doze.comeco), [1, 2]);
  const enorme = (await partirPdf(await pdf(MAX_PARTES * 5 + 3)))!;
  assert.equal(enorme.partes.length, MAX_PARTES);
  assert.equal(enorme.partes.at(-1)!.ate, MAX_PARTES * 5, "o app sabe a partir de que página ficou de fora");
  assert.equal(await partirPdf(Buffer.from("isto não é um PDF").toString("base64")), null);
});

test("cópia de segurança: os meses antigos e a escolha vão e voltam iguais", async () => {
  const { fixture } = await import("./fixture");
  const { importBackup, exportBackup } = await import("../src/lib/repo");
  const { mutate, readDoc } = await import("../src/lib/store");
  const { anoPassado } = await import("../src/lib/historico");
  const { azul, verde } = anoInventado(7);
  await importBackup({ app: "controle-financeiro", versao: 1, ...fixture() });
  const historico = await historicoDe([azul, verde]);
  await mutate((d) => { d.historico = historico; d.mesesAntigos = "media"; });
  const antes = anoPassado((await readDoc()).historico)!;
  const arquivo = JSON.parse(JSON.stringify(await exportBackup()));
  await mutate((d) => { delete d.historico; delete d.mesesAntigos; });
  await importBackup(arquivo);
  const d = await readDoc();
  assert.equal(d.mesesAntigos, "media");
  assert.deepEqual(anoPassado(d.historico), antes);
  assert.equal(antes.meses.length, 11);
  assert.equal(antes.batem, 11);
});

test("isto não é ganho: sai de todos os meses, a conferência com o banco continua batendo e dá para voltar", async () => {
  const { anoPassado, chavesDaFonte, corrigirNoHistorico, mesPassado } = await import("../src/lib/historico");
  const { azul, verde } = anoInventado(7);
  const h = await historicoDe([azul, verde]);
  const antes = anoPassado(h)!;
  const marina = antes.fontes.find((f) => f.nome === "Marina Lopes")!;
  const chaves = MESES_DO_ANO.flatMap((m) => mesPassado(h, m)?.fontes.filter((f) => f.nome === "Marina Lopes").slice(0, 1) ?? []).flatMap(chavesDaFonte).slice(0, 1);
  const depois = anoPassado(corrigirNoHistorico(h, chaves, "proprio"))!;
  assert.ok(!depois.fontes.some((f) => f.nome === "Marina Lopes"), "um toque num mês vale para todos");
  assert.equal(Math.round((antes.entrou - depois.entrou) * 100), Math.round(marina.total * 100));
  assert.equal(depois.saiu, antes.saiu);
  assert.equal(depois.batem, 11);
  assert.deepEqual(anoPassado(corrigirNoHistorico(corrigirNoHistorico(h, chaves, "proprio"), chaves, null)), antes);
});

test("categoria: conta sem categoria boa nunca cai em Outros", async () => {
  const { lerLinha } = await import("../src/lib/extratoLinhas");
  const cat = (l: string) => lerLinha(l, "2026-10")!.categoria;
  assert.equal(cat("08|-900.00|conta|Moradia|Imobiliária Sol"), "Casa");
  assert.equal(cat("08|-900.00|conta||Energia do Norte"), "Casa");
  assert.equal(cat("08|-64.00|conta|Outros|Associação XYZ"), "Contas e assinaturas");
  assert.equal(cat("08|-64.00|compra||Loja XPTO"), "Compras");
  assert.equal(cat("08|-64.00|compra||XPTO"), undefined);
  assert.equal(cat("08|-64.00|pix|Casa|Lucia Mota"), undefined);
});
