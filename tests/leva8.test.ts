// Leva 8: saldo dia a dia, quem me deve, relatório, planilha .xlsx.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { deflateRawSync } from "node:zlib";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leva8-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-10";

async function pessoa(nome: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(nome, nome.toLowerCase(), `senha-${nome.toLowerCase()}-123`);
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

/** Um .xlsx mínimo (ZIP com os XMLs), como o Excel salva. */
function xlsx(arquivos: Record<string, string>): Buffer {
  const locais: Buffer[] = [];
  const centrais: Buffer[] = [];
  let pos = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const dados = deflateRawSync(Buffer.from(conteudo));
    const n = Buffer.from(nome);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(dados.length, 18); local.writeUInt32LE(Buffer.byteLength(conteudo), 22); local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10);
    central.writeUInt32LE(dados.length, 20); central.writeUInt32LE(Buffer.byteLength(conteudo), 24); central.writeUInt16LE(n.length, 28); central.writeUInt32LE(pos, 42);
    locais.push(local, n, dados);
    centrais.push(central, n);
    pos += 30 + n.length + dados.length;
  }
  const cd = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(Object.keys(arquivos).length, 8); fim.writeUInt16LE(Object.keys(arquivos).length, 10);
  fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(pos, 16);
  return Buffer.concat([...locais, cd, fim]);
}

test("Planilha .xlsx: textos, números e datas da primeira aba", async () => {
  const { xlsxParaLinhas, xlsxParaCsv } = await import("../src/lib/xlsx");
  const buf = xlsx({
    "xl/workbook.xml": '<workbook><sheets><sheet name="Extrato" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": '<sst><si><t>Data</t></si><si><t>Descrição</t></si><si><t>Valor</t></si><si><r><t>Mercado </t></r><r><t>Boa Vista &amp; Cia</t></r></si></sst>',
    "xl/styles.xml": '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>',
    "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" s="1"><v>46360</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>-87.399999999</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>05/12/2026</t></is></c><c r="C3"><v>1500</v></c></row></sheetData></worksheet>',
  });
  const linhas = xlsxParaLinhas(buf);
  assert.deepEqual(linhas[0], ["Data", "Descrição", "Valor"]);
  assert.deepEqual(linhas[1], ["04/12/2026", "Mercado Boa Vista & Cia", "-87.4"]);
  assert.deepEqual(linhas[2], ["05/12/2026", "", "1500"]);
  assert.match(xlsxParaCsv(buf), /^Data;Descrição;Valor\n04\/12\/2026;Mercado Boa Vista & Cia;-87\.4/);
  assert.throws(() => xlsxParaLinhas(Buffer.from("não é zip")));
});

test("Leitor: empréstimo, devolução, quem me deve, saldo até o fim do mês e relatório", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const um = (t: string) => parseMessage(t, T)[0];
  assert.deepEqual(um("emprestei 200 pra Ana, ela devolve dia 20"), { kind: "emprestimo", pessoa: "Ana", valor: 200, vence: "2026-12-20" });
  assert.deepEqual(um("emprestei 50 para o Rafael"), { kind: "emprestimo", pessoa: "Rafael", valor: 50, vence: null });
  assert.deepEqual(um("o Rafael me deve 450, paga dia 5"), { kind: "emprestimo", pessoa: "Rafael", valor: 450, vence: "2027-01-05" });
  assert.deepEqual(um("a Ana me devolveu 100"), { kind: "devolucao", pessoa: "Ana", valor: 100 });
  assert.deepEqual(um("Rafael acertou comigo"), { kind: "devolucao", pessoa: "Rafael", valor: null });
  assert.deepEqual(um("quem me deve?"), { kind: "quemDeve" });
  assert.deepEqual(um("como fica meu saldo até o fim do mês?"), { kind: "pergunta", tipo: "saldoDias" });
  assert.deepEqual(um("vou ficar no vermelho?"), { kind: "pergunta", tipo: "saldoDias" });
  assert.deepEqual(um("manda o relatório de novembro"), { kind: "pergunta", tipo: "relatorio", mes: "2026-11" });
  assert.equal(um("gastei 45 no mercado").kind, "gasto");
});

test("Pela conversa: empréstimo com baixa, não vira ganho, e o saldo dia a dia", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  await comUsuario(await pessoa("Lis"), async () => {
    await mutate((d) => {
      d.comecoFeito = T;
      d.settings.comecoEm = "2026-12-01";
      d.months = [{ key: "2026-12", guardado: null }];
      d.incomes.push({ id: 900, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Pendente", valorRecebido: null, obs: null, dia: 20 } as never);
      d.recurring.push({ id: 901, conta: "Aluguel", valor: 1200, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia: 15, ordem: 1 });
      d.bills.push({ id: 1, month: "2026-12", conta: "Mercado", valor: 200, dia: 3, tipo: "Variável", pago: true, noCartao: false, origem: "app", createdAt: "2026-12-03T12:00:00Z" });
    });
    const semSaldo = await runText("como fica meu saldo até o fim do mês?", { source: "app", today: T });
    assert.match(semSaldo.reply, /preciso do saldo do banco uma vez/);
    await runText("saldo 1000", { source: "app", today: T });
    const p = await runText("como fica meu saldo até o fim do mês?", { source: "app", today: T });
    // hoje 1000; dia 15 sai o aluguel (1200) antes de o salário cair, dia 20: até lá não sobra nada por dia na conta
    // (o aperto), e o livre do mês (3000 − 1200 − 200 − 900 de guardar = 700) se reparte do dia 20 em diante
    assert.match(p.reply, /15\/12: Aluguel −R\$\s?1\.200,00 → -R\$\s?200,00/);
    assert.match(p.reply, /20\/12: Salário \+R\$\s?3\.000,00 → R\$\s?2\.741,67/);
    assert.match(p.reply, /mesmo sem gastar mais nada, fica negativo no dia 15\/12, quando vencem contas antes de o dinheiro entrar. O mais apertado é 15\/12: -R\$\s?200,00/);

    const a = await runText("emprestei 200 pra Ana, ela devolve dia 20", { source: "app", today: T });
    assert.match(a.reply, /\*Ana\* te deve \*R\$\s?200,00\*, devolve dia 20\/12/);
    const b = await runText("recebi 50 da Ana", { source: "app", today: T });
    assert.match(b.reply, /Era do empréstimo: \*Ana\* devolveu R\$\s?50,00; ainda falta \*R\$\s?150,00\*/);
    const d1 = await readDoc();
    assert.equal(d1.incomes.filter((i) => /ana/i.test(i.descricao)).length, 0);
    const q = await runText("quem me deve?", { source: "app", today: T });
    assert.match(q.reply, /Quem te deve: R\$\s?150,00\*\nAna: \*R\$\s?150,00\* \(de R\$\s?200,00; já voltou R\$\s?50,00\) · devolve 20\/12/);
    const c = await runText("a Ana me devolveu", { source: "app", today: T });
    assert.match(c.reply, /devolveu R\$\s?150,00 e quitou/);
    const r = await runText("quero o relatório do mês", { source: "app", today: T });
    assert.match(r.reply, /\/relatorio\/2026-12/);
  });
});

test("Saldo dia a dia: o empréstimo conta no saldo esperado", async () => {
  const { conferirSaldo } = await import("../src/lib/saldo");
  const c = { months: [{ status: "atual", recebido: 1000, pago: 300, guardado: 0 }] } as never;
  const base = conferirSaldo({ saldos: [] }, c, 700, "2026-12").resultado;
  assert.equal(base.diferenca, 0);
  const comEmp = conferirSaldo({ saldos: [], emprestimos: [{ id: 1, pessoa: "Ana", valor: 200, data: "2026-12-05", devolvido: 50 }] }, c, 550, "2026-12").resultado;
  assert.equal(comEmp.diferenca, 0);
});
