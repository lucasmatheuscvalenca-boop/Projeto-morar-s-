import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud2-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ADMIN_NOME = "Admin";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-11-16";
const bill = (conta: string, valor: number, dia: number, extra: Record<string, unknown> = {}) =>
  ({ id: Math.floor(Math.random() * 1e9), month: "2026-11", conta, tipo: "Variável", dia, valor, pago: true, noCartao: false, origem: "app", createdAt: `2026-11-${String(dia).padStart(2, "0")}T15:00:00Z`, ...extra }) as any;

test("De sempre: os mais repetidos; valor de sempre anota direto, valor que muda deixa ajustar", async () => {
  const { deSempre } = await import("../src/lib/deSempre");
  const bs = [bill("Café", 8, 2), bill("Café", 8, 3), bill("Café", 8, 9), bill("Uber", 18.4, 3), bill("Uber", 22.1, 5), bill("Uber", 15, 9), bill("Tênis", 299, 4), bill("Tênis", 299, 6), bill("Livro", 40, 2)];
  const s = deSempre(bs, T);
  assert.deepEqual(s.map((x) => x.rotulo), ["Café 8", "Uber 18"]);
  assert.equal(s[0].fixo, true);
  assert.equal(s[1].fixo, false);
  const { parseMessage } = await import("../src/lib/parser");
  assert.equal(parseMessage(s[0].texto, T)[0].kind, "gasto");
});

test("Posso gastar: responde sem lançar nada", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  assert.deepEqual(parseMessage("posso gastar 200 num jantar?", T), [{ kind: "possoGastar", valor: 200, descricao: "Jantar" }]);
  assert.equal(parseMessage("dá pra gastar 150?", T)[0].kind, "possoGastar");
  assert.equal(parseMessage("gastei 200 no jantar", T)[0].kind, "gasto");
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const antes = (await readDoc()).bills.length;
  const r = await runText("posso gastar 200 num jantar?", { source: "app", today: T });
  assert.equal(r.changed, false);
  // sem nenhum ganho anotado, a resposta honesta é pedir quanto a pessoa ganha (com ganho: tests/chegada-2312)
  assert.match(r.reply, /^Ainda não consigo dizer se jantar \(R\$\s200,00\) cabe\./);
  assert.equal((await readDoc()).bills.length, antes);
});

test("Livre do mês: começa cheio e cai com os gastos; a série do Resumo termina no livre de hoje", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const { livreDoMes, serieLivre, diaADia } = await import("../src/lib/diaADia");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-11");
  ops.addIncome(d, { month: "2026-11", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null });
  d.bills.push(bill("Uber", 20, 3), bill("Uber", 25, 8), bill("Coxinha", 7, 8), bill("Mercado", 300, 10));
  const c = computeAll(datasetOf(d), T);
  const m = c.overview.atual!;
  const l = livreDoMes(m);
  assert.equal(l.inicial, 3000 - 900, "3000 menos os 30% de guardar");
  assert.equal(l.livre, 2100 - 352);
  const s = serieLivre(m, T);
  assert.equal(s.serie.length, 16);
  assert.equal(s.serie[s.serie.length - 1].livre, l.livre);
  const dd = diaADia(c, m, T);
  assert.equal(dd.vezes, 3, "o mercado de R$ 300 não é gasto pequeno");
  assert.equal(dd.grupos[0].nomes[0], "Uber");
});

test("Contas da casa: quem pagou, quanto cada um deve e o acerto", async () => {
  const { saldoCasa } = await import("../src/lib/casa");
  const casa = { itens: [
    { id: "1", descricao: "Mercado", valor: 300, pagou: "a", data: T, doOutro: 150, por: "a" },
    { id: "2", descricao: "Gás", valor: 100, pagou: "b", data: T, doOutro: 50, por: "b" },
    { id: "3", descricao: "Presente", valor: 80, pagou: "a", data: T, doOutro: 80, por: "a" },
  ], acertos: [] as any[] };
  assert.equal(saldoCasa(casa, "a", "b"), 180, "b deve 150 - 50 + 80 a a");
  casa.acertos.push({ id: "x", de: "b", para: "a", valor: 180, data: T, por: "b" });
  assert.equal(saldoCasa(casa, "a", "b"), 0);
});

test("Pagamento por aproximação: link pessoal e o valor como o iPhone manda", async () => {
  const { novoToken, valorDoAtalho, donoDoToken } = await import("../src/lib/atalho");
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  assert.equal(valorDoAtalho("R$ 12,50"), 12.5);
  assert.equal(valorDoAtalho("1.234,56"), 1234.56);
  assert.equal(valorDoAtalho("12.50"), 12.5);
  assert.equal(valorDoAtalho(-8), 8);
  assert.equal(valorDoAtalho("abc"), null);
  const t = novoToken(ADMIN);
  await mutateDe(ADMIN, (d) => { d.atalho = { token: t, criadoEm: T }; });
  assert.equal(await donoDoToken(t), ADMIN);
  assert.equal(await donoDoToken(t.slice(0, -2) + "xx"), null, "link adulterado não vale");
  assert.equal(await donoDoToken("qualquer"), null);
});

test("Extrato em arquivo: OFX e CSV viram linhas que o leitor entende", async () => {
  const { ofxParaTexto, csvParaTexto, pareceExtrato } = await import("../src/lib/extrato");
  const ofx = "<OFX><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261105120000<TRNAMT>-99.90<MEMO>NET INTERNET</STMTTRN><STMTTRN><DTPOSTED>20261105<TRNAMT>3200.00<NAME>SALARIO</STMTTRN></OFX>";
  assert.equal(ofxParaTexto(ofx), "05/11/2026 NET INTERNET -99,90\n05/11/2026 SALARIO +3200,00");
  const csv = "date,title,amount\n2026-11-05,Uber,18.40\n2026-11-06,Café,8.00";
  assert.equal(csvParaTexto(csv).split("\n")[1], "05/11/2026 Uber 18,40");
  assert.equal(pareceExtrato(Array(7).fill("05/11/2026 NET INTERNET -99,90").join("\n")), true);
});

test("Alarme dos lembretes: horas paradas sem contar a madrugada", async () => {
  const { horasParado } = await import("../src/lib/saude");
  // 21h a 9h do dia seguinte (Recife): 12 horas, mas 6 são de madrugada
  assert.equal(horasParado("2026-11-16T00:00:00Z", new Date("2026-11-16T12:00:00Z")), 6);
  assert.equal(horasParado(undefined), 0);
});
