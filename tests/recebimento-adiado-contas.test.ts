// Conta refeita por fora, para "o que falta receber só vem em janeiro". Cada teste traz a conta feita à mão. Pessoas inventadas.
// Com RAIZ=<outra cópia> roda contra ela; COMO=tela passa o ganho pelo botão da tela (ops.moverGanho), e não pela conversa.
import { after, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const RAIZ = process.env.RAIZ ?? path.join(__dirname, ".."), TELA = process.env.COMO === "tela", L = `${RAIZ}/src/lib`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cont-adiado-"));
process.env.DATA_FILE = path.join(dir, "dados.json"); process.env.APP_PASSWORD = "senha-do-admin"; process.env.AUTH_SECRET = "teste"; process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
globalThis.fetch = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-29T15:00:00.000Z") });
after(() => { mock.timers.reset(); fs.rmSync(dir, { recursive: true, force: true }); });

const HOJE = "2026-12-29";
const ganho = (id: number, month: string, descricao: string, valor: number, dia: number, status = "Recebido", mais = {}) => ({ id, month, descricao, tipo: descricao === "Salário" ? "Fixo" : "Outro", valorSistema: null, ganhoManual: valor, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia, ...mais });
let n = 0;
async function pessoa(incomes: any[], settings: object, fn: (f: { diz: (t: string) => Promise<string>; livre: (k: string) => Promise<number>; tela: (k: string) => Promise<number>; adia: (id: number, t: string) => Promise<string> }) => Promise<void>) {
  const { criarUsuario } = await import(`${L}/usuarios`), { comUsuario, mutate } = await import(`${L}/store`), { runText } = await import(`${L}/commands`), { getComputed, ops } = await import(`${L}/repo`);
  const { livreDoMes } = await import(`${L}/diaADia`), { mesCalculado } = await import(`${L}/perguntas`), { computePlano } = await import(`${L}/plano`), { viveDeSalario } = await import(`${L}/finance`);
  const id = (await criarUsuario(`Pessoa ${++n}`, `contadiado${n}`, `senha-cont-${n}-123`)).usuario!.id;
  await comUsuario(id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-09-01T12:00:00Z"; d.settings.comecoEm = "2026-09-01T12:00:00Z"; d.settings.metaGuardar = 0; d.settings.semDicas = true; Object.assign(d.settings, settings);
      d.months = ["2026-09", "2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null })); d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      d.incomes = incomes; d.recurring = [{ id: 10, conta: "Aluguel", valor: 1300, inicio: "2026-09-01", parcelas: null, tipo: "Fixa", dia: 30, ordem: 1 }, { id: 11, conta: "Internet", valor: 100, inicio: "2026-09-01", parcelas: null, tipo: "Fixa", dia: 15, ordem: 2 }];
    });
    const livre = async (k: string) => { const { c, ds } = await getComputed(HOJE); return livreDoMes(mesCalculado(c, ds, k, HOJE)!).livre; };
    const diz = async (t: string) => String((await runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date() })).reply).replace(/\u00a0/g, " ").replace(/\*/g, "");
    await fn({
      diz, livre,
      // o número grande da aba Mês (MesView.tsx): com o mês já aberto, o livre; sem ele, a sobra do plano
      tela: async (k) => { const { c, ds, doc } = await getComputed(HOJE), p = computePlano(ds, c, doc.metas, 12).meses.find((x: any) => x.key === k)!; return c.months.some((m: any) => m.key === k) || viveDeSalario(ds.settings) ? livre(k) : p.sobraMedia ?? p.sobraFixo; },
      adia: async (i, t) => { if (!TELA) return diz(t); await mutate((d: any) => { ops.moverGanho(d, i, "2027-01"); }); return "(pela tela)"; },
    });
  });
}
const fixos = [ganho(1, "2026-12", "Salário", 2800, 5)];

// Dezembro: 2.800 + 400 (comissão do dia 8, já caiu) - 1.400 = 1.800. Os 800 foram para janeiro e caíram ainda em dezembro: 2.600.
test("a comissão adiada que cai ainda em dezembro conta, mesmo com outra comissão já recebida no mês", async () => {
  await pessoa([...fixos, ganho(2, "2026-12", "Comissão", 400, 8), ganho(3, "2026-12", "Comissão", 800, 20, "Pendente")], {}, async (f) => {
    await f.adia(3, "a comissão só vem dia 10 de janeiro");
    assert.equal(await f.livre("2026-12"), 1800); assert.equal(await f.livre("2027-01"), 2200, "2.800 + 800 - 1.400");
    const r = await f.diz("recebi a comissão");
    assert.deepEqual([await f.livre("2026-12"), await f.livre("2027-01")], [2600, 1400], r);
  });
});
// Recebeu 300 de 800. Dezembro sem os 500: 2.800 + 300 - 1.400 = 1.700. Os 500 caem em 29/12: 2.200, e janeiro volta a 1.400.
test("o resto da comissão recebida em parte, adiado, que cai ainda em dezembro conta", async () => {
  for (const t of ["recebi a comissão", "recebi o restante da comissão"]) await pessoa([...fixos, ganho(3, "2026-12", "Comissão", 800, 20, "Parcial", { valorRecebido: 300 })], {}, async (f) => {
    await f.adia(3, "a comissão só vem dia 10 de janeiro");
    assert.equal(await f.livre("2026-12"), 1700);
    const r = await f.diz(t);
    assert.deepEqual([await f.livre("2026-12"), await f.livre("2027-01")], [2200, 1400], `${t}: ${r}`);
  });
});
// "A comissão é para a viagem", 300 de 800 já caíram e estão separados: os 800 estão fora do livre. Dezembro 2.800 - 1.400 = 1.400, e
// janeiro também 1.400. Mudar a data dos 500 que faltam não cria dinheiro livre: continua 1.400 e 1.400.
test("o resto do que já tem dono continua fora do livre ao mudar de mês", async () => {
  await pessoa([...fixos, ganho(3, "2026-12", "Comissão", 800, 20, "Pendente")], {}, async (f) => {
    await f.diz("a comissão é para a viagem"); await f.diz("recebi 300 de comissão");
    assert.deepEqual([await f.livre("2026-12"), await f.livre("2027-01")], [1400, 1400], "antes");
    const r = await f.adia(3, "a comissão só vem dia 10 de janeiro");
    assert.deepEqual([await f.livre("2026-12"), await f.livre("2027-01")], [1400, 1400], r);
  });
});
// Quem vive de comissão, com 2.100, 2.600 e 1.900 nos meses fechados: média 2.200, e a aba Mês diz "Previsto para janeiro" 2.200 - 1.400 = 800.
// A resposta calculava "era -1.400", que ela nunca viu. Dezembro: 1.500 - 1.400 = 100 (era 900); janeiro só com o anotado daria -600: a resposta não diz esse número.
const comissionada = [ganho(1, "2026-09", "Comissão", 2100, 10), ganho(2, "2026-10", "Comissão", 2600, 10), ganho(3, "2026-11", "Comissão", 1900, 10), ganho(4, "2026-12", "Venda da loja", 1500, 8), ganho(5, "2026-12", "Comissão", 800, 20, "Pendente")];
test("quem vive de comissão: a resposta não diz um \"era\" de janeiro que a tela não mostrava, nem um previsto negativo que não é verdade", async () => {
  await pessoa(comissionada, { perfil: "comissao" }, async (f) => {
    assert.equal(await f.tela("2027-01"), 800);
    const r = await f.diz("a comissão só vem dia 10 de janeiro");
    assert.match(r, /Livre em dezembro: R\$ 100,00 \(era R\$ 900,00\)\.\nEm janeiro, ele soma com o que você ainda ganhar no mês\.$/m, r);
  });
});
