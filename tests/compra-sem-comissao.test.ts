// "posso comprar?" e "consigo assumir X por mês?" de quem tem um dinheiro que varia (comissão, reembolso): a conta do mês em
// que ele não vem, a data que só dá certo com ele e a contagem dos pagamentos. As contas de cada número estão refeitas à mão
// nos comentários. Dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sem-comissao-")), "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

import type { Movimento } from "../src/lib/agendaDinheiro";
import type { ContextoCoord, MesCoord } from "../src/lib/coordenador";
import { linhasAte, possoComprar } from "../src/lib/possoComprar";

const liso = (t: string) => t.replace(/\u00a0/g, " ");
type D = any;
const COMISSAO = { id: "f1", nome: "Comissão", dias: [20], de: 900, ate: 1350, em: "2026-12-01T00:00:00Z" };
const REEMBOLSO = { id: "f2", nome: "Reembolso de combustível", dias: [10], de: 300, ate: 450, em: "2026-12-01T00:00:00Z" };

/** Salário 2.800 dia 5, contas de 1.715 (aluguel 1.300, internet 100, academia 90, luz 180, Netflix 45), 30% para guardar. */
async function cliente(muda: (d: D) => void, ultimo = "2026-12"): Promise<void> {
  const { mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  await mutate((d: D) => {
    d.dicas = { vistas: [], desligadas: true };
    d.zapVideo = "x";
    d.comecoFeito = d.settings.comecoEm = "2026-10-01";
    d.settings.metaGuardar = 0.3;
    d.settings.guardarEscolha = "x";
    delete d.settings.recebe;
    for (const k of ["bills", "incomes", "months", "recurring", "recurringPaid", "fontes", "conversa", "actions"]) d[k] = [];
    for (const k of ["ultimaCompra", "esperando", "consultaPendente", "dividas"]) delete d[k];
    for (const k of ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02"].filter((x) => x <= ultimo)) {
      ops.ensureMonth(d, k);
      d.incomes = d.incomes.filter((i: D) => i.month !== k);
      ops.addIncome(d, { month: k, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, dia: 5 } as never);
    }
    const contas = [["Aluguel", 1300, 10], ["Internet", 100, 15], ["Luz", 180, 20], ["Academia", 90, 18], ["Netflix", 45, 22]] as const;
    contas.forEach(([conta, valor, dia], i) => d.recurring.push({ id: 101 + i, conta, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: i }));
    for (const month of ["2026-10", "2026-11"]) for (const recurringId of [101, 102, 103, 104, 105]) d.recurringPaid.push({ recurringId, month, pago: true });
    d.settings.cartao = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
    muda(d);
  });
}
/** Dia a dia de 518 por mês (500 em outubro e 536 em novembro), e 184 já gastos em dezembro. */
const comDiaADia = (d: D) => [["2026-10", 500], ["2026-11", 536], ["2026-12", 184]].forEach(([month, valor], i) =>
  d.bills.push({ id: 900 + i, month, conta: "Mercado", tipo: "Variável", dia: 4, valor, pago: true, noCartao: false, origem: "app", createdAt: `${month}-04T12:00:00Z` }));
const diz = async (t: string, today = "2026-12-12") => {
  const { runText } = await import("../src/lib/commands");
  return liso((await runText(t, { source: "whatsapp", today, hora: 12 } as never)).reply);
};

describe("o mês sem a comissão", () => {
  beforeEach(() => cliente((d) => { d.fontes = [COMISSAO]; }));

  test("quem não recebe a comissão também não guarda a parte dela", async () => {
    // 2.800 - 1.715 - 840 (30% de 2.800) - 100 = 145. Antes: 875 - 100 - 900 = -125, "fica no vermelho"
    const r = await diz("consigo assumir uma parcela de 100 por mês?");
    assert.match(r, /Cabe: R\$ 100,00 por mês/);
    assert.match(r, /Sem a comissão, janeiro ainda fecha: sobram R\$ 145,00\./);
    assert.doesNotMatch(r, /vermelho/);
  });
  test("a parcela que sai do que iria para guardar não é vermelho, e o quanto sobra para guardar é dito", async () => {
    // 2.800 - 1.715 - 300 = 785; com a folga de 280 do próprio app, 505 para guardar, e não 840
    const r = await diz("consigo assumir uma parcela de 300 por mês?");
    assert.match(r, /Conta com a comissão: num mês sem ela, só daria para guardar uns R\$ 500,00 em janeiro\./);
    assert.doesNotMatch(r, /vermelho/);
  });
  test("o número de vezes é o que cabe só com o ganho certo, e a explicação fala dele", async () => {
    await diz("não vou receber a comissão este mês");
    const r = await diz("posso comprar uma tv de 1800?");
    // sobram 875 por mês com ela: 300 são até 40% disso (350), 360 passam. Só com o salário, 1.085 - 300 = 785: paga a folga
    // de 280 e ainda dá para guardar 505. (Até 26/12 eram 8x: a parcela não podia encostar nos 840 de guardar)
    assert.match(r, /Parcele em 6x/);
    assert.match(r, /Em 6x agora: \*R\$ 300,00\* \(por mês, sem contar com a comissão\)/);
    assert.match(r, /Em 5x, R\$ 360,00 pesariam em janeiro/);
    assert.match(r, /Sem a comissão, ainda cabe: dá para guardar uns R\$ 500,00 em janeiro\./);
    // era falso: sem a comissão, 257,14 também cabem
    assert.doesNotMatch(r, /só caberiam/);
  });
  test("o dia a dia entra na conta do mês sem a comissão", async () => {
    await cliente((d) => { d.fontes = [COMISSAO, REEMBOLSO]; comDiaADia(d); });
    // 1.085 - 360 - 518 do dia a dia = 207 para guardar num mês sem nada que varia
    const r = await diz("posso comprar uma tv de 1800?");
    assert.match(r, /Parcele em 5x/);
    assert.match(r, /Sem a comissão e o reembolso de combustível, ainda cabe: dá para guardar uns R\$ 200,00 em janeiro\./);
    // 245 - 225 = 20, e o dia a dia é 518: 498 saem dos 840 de guardar, e o mês fecha (840 + 20 - 518 = 342)
    assert.match(await diz("posso comprar uma tv de 1800 em 8x?"), /sobram R\$ 20,00 em janeiro: o resto do seu dia a dia sai do que você guardaria\./);
    // 2.800 - 1.715 - 518 - 300 = 267
    assert.match(await diz("consigo assumir uma parcela de 300 por mês?"), /só daria para guardar uns R\$ 260,00 em janeiro/);
  });
  test("sem nada para guardar, o dia a dia que não cabe é vermelho de verdade, e o número de vezes foge dele", async () => {
    await cliente((d) => { d.settings.metaGuardar = 0; d.fontes = [{ ...COMISSAO, dias: [28] }]; comDiaADia(d); });
    // só com o salário sobram 1.085. Em 3x, 1.085 - 600 = 485, menos que os 518 do dia a dia; em 4x sobrariam 117, menos que a
    // folga de 140 (5% de 2.800); em 5x, 1.085 - 360 - 518 = 207
    assert.match(await diz("posso comprar uma tv de 1800?"), /Em 5x agora: \*R\$ 360,00\*/);
    // 1.085 - 600 - 518 = -33
    assert.match(await diz("consigo assumir uma parcela de 600 por mês?"), /num mês sem ela, janeiro fica no vermelho/);
  });
  test("quem marcou que recebe de comissão: a média já traz a comissão, e o aviso vale igual", async () => {
    await cliente((d) => { d.settings.recebe = "comissao"; d.fontes = [COMISSAO]; });
    // antes: "cabe com folga", sem dizer que a conta tinha a comissão dentro
    assert.match(await diz("consigo assumir uma parcela de 100 por mês?"), /Sem a comissão, janeiro ainda fecha: sobram R\$ 145,00\./);
  });
  test("sem dinheiro que varia, nada muda", async () => {
    await cliente(() => {});
    const r = await diz("consigo assumir uma parcela de 100 por mês?");
    assert.doesNotMatch(r, /comissão|Conta com|Sem /);
  });
});

describe("a data que conta com o que varia", () => {
  test("diz com o que conta, e até quando esperar se não vier", async () => {
    await cliente((d) => { d.fontes = [COMISSAO]; });
    // folga do app sem dia a dia conhecido: 370 por mês (10% de 3.700). Comprando em 5/1, o ponto mais baixo é 19/1:
    // 1.960 - 1.715 + 900 + 2.800 - 1.490 - 38 x 12,33 = 1.986,33, e restam 186,33. Sem a de 20/12, faltam 713,67; sem a de
    // 20/1, em 4/2 ficam 1.564, e faltam 236.
    // Só com o salário, 5/2 dá 1.403,67 (4/3); com uma das duas, 2.303,67, que paga 1.800 e deixa 503,67. (Até 26/12 dizia 5 de
    // março: tirava as duas, e todas as que viriam depois)
    const r = await diz("posso comprar uma tv de 1800?");
    assert.match(r, /Espere até 5 de janeiro e pague à vista/);
    assert.match(r, /restam R\$ 186,33/);
    assert.match(r, /O salário cai no dia 5\. Com isso, as contas ficam pagas e a TV cabe\.\nConta com a comissão de 20\/12 e de 20\/1, perto de R\$ 900,00 cada\. Se uma não vier, espere até 5 de fevereiro\./);
  });
  test("a data é o próprio dia da comissão", async () => {
    // o dia a dia dos três meses fechados é 240 (536, 184 e 0): 8 por dia
    await cliente((d) => { d.fontes = [COMISSAO, REEMBOLSO]; comDiaADia(d); d.incomes.forEach((i: D) => { if (i.month === "2027-02") i.status = "Pendente"; }); }, "2027-02");
    const r = await diz("posso comprar uma tv de 1800?", "2027-02-27");
    assert.match(r, /Espere até 20 de março/);
    assert.match(r, /A comissão cai perto do dia 20: contei só R\$ 900,00, o valor dos meses fracos\. Com isso, as contas ficam pagas e a TV cabe\.\nSe a comissão não vier, espere até 5 de abril\./);
    // sem a de 20/3, só com o salário 5/4 dá 1.887 (4/5); com os reembolsos de 10/3 e 10/4 e a comissão de 20/4, 3.387
    // 5 contas de fevereiro (1.715) e 3 de março (aluguel, internet e academia: 1.490)
    assert.match(r, /hoje a 18\/3: 8 pagamentos, −R\$ 3\.205,00/);
  });
});

// ───────── a conta sozinha, sem a conversa ─────────

const T = "2026-12-12";
const ROT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const mes = (over: Partial<MesCoord>) => ROT.map((rotulo, i): MesCoord => ({ key: `2027-${String(i + 1).padStart(2, "0")}`, rotulo, renda: 3700, guardar: 1110, sobra: 875, parcelas: 0, certo: { renda: 2800, guardar: 840, sobra: 245 }, ...over }));
const mov = (data: string, nome: string, valor: number, varia = false): Movimento => ({ data, nome, valor, ...(varia ? { varia: true as const } : {}) });
const MOVS = [
  mov("2026-12-20", "Comissão", 900, true), mov("2027-01-05", "Salário", 2800), mov("2027-01-10", "Aluguel", -1715), mov("2027-02-05", "Salário", 2800), mov("2027-02-10", "Aluguel", -1715),
  mov("2027-03-05", "Salário", 2800), mov("2027-03-10", "Aluguel", -1715), mov("2027-04-05", "Salário", 2800), mov("2027-04-10", "Aluguel", -1715), mov("2027-05-05", "Salário", 2800), mov("2027-05-10", "Aluguel", -1715),
];
const ctx = (over: Partial<ContextoCoord> = {}, movimentos = MOVS): ContextoCoord => ({
  atual: "2026-12", meses: mes({}), livreHoje: 100, rendaAtual: 3700, diasAteFim: 20, guardado: 0, custoMes: 1715, mesesReserva: 6, metas: [], dividas: [], parceladas: [], cdiAno: 0.14,
  jurosRecentes: false, rendaIrregular: false, queVariam: ["Comissão"], agenda: { hoje: T, base: 100, movimentos, ate: "2027-03-31", longe: "2027-05-31", diaADia: 300, fatura: null }, ...over,
});
const tv = { preco: 1200, descricao: "TV", vezes: null, consumo: false };
const porque = (p: Partial<Parameters<typeof possoComprar>[0]>, c: ContextoCoord) => liso(possoComprar({ ...tv, ...p }, c).cartao.porque.join("\n"));

describe("os textos, com o que a pessoa tem", () => {
  test("uma vez só: o dia, o valor e a data só com o certo", () => {
    // só com o certo: em 5/2, 100 + 2 x 1.085 - 84 x 10 = 1.430 em 4/3, e sobram 230
    assert.match(porque({}, ctx()), /Conta com a comissão do dia 20, perto de R\$ 900,00\. Se ela não vier, espere até 5 de fevereiro\./);
  });
  test("quando cabe mesmo sem ela, não assusta à toa", () => {
    // de 5/1 a 4/2: 100 + 1.085 - 540 = 645 só com o certo, e a compra é de 400
    const m = [mov("2027-01-08", "Comissão", 100, true), ...MOVS.slice(1)].sort((a, b) => a.data.localeCompare(b.data));
    const r = possoComprar({ ...tv, preco: 400 }, ctx({}, m));
    assert.equal(r.cartao.veredito, "Espere até 5 de janeiro e pague à vista.");
    assert.doesNotMatch(liso(r.cartao.porque.join("\n")), /Conta com|não vier/);
  });
  test("o aviso não some quando há mais coisa para dizer", () => {
    const cheio = porque({ preco: 1700, jaTem: 500, teto: { categoria: "Casa", limite: 100, ja: 0 }, oferta: undefined }, ctx({ livreHoje: -50, guardarHoje: 840 }));
    assert.match(cheio, /Contei os R\$ 500,00/);
    assert.match(cheio, /Conta com a comissão do dia 20/);
    const divida = { id: "a", nome: "Cartão Nubank", saldo: 1500, juros: 0.12, em: "2026-12-01" };
    assert.match(porque({}, ctx({ dividas: [divida] })), /Se for comprar mesmo assim: espere até 5 de janeiro e pague à vista\.\nConta com a comissão do dia 20/);
  });
  test("cabe no mês e não na conta: a data de esperar também diz com o que conta", () => {
    const caixa = { disponivel: 200, porDia: 10, dias: 24, quando: "até o dinheiro cair, dia 5 do mês que vem" };
    assert.match(porque({}, ctx({ livreHoje: 1300, caixa })), /O melhor é esperar até 5 de janeiro: aí cabe sem apertar nenhuma conta\.\nConta com a comissão do dia 20, perto de R\$ 900,00\. Se ela não vier, espere até 5 de fevereiro\./);
  });
  test("nenhuma faz falta sozinha, mas juntas sim; e o nome masculino", () => {
    const dois = [mov("2026-12-20", "Bônus", 500, true), mov("2027-01-20", "Bônus", 500, true), ...MOVS.slice(1)].sort((a, b) => a.data.localeCompare(b.data));
    // comprando em 5/1: sem o de dezembro, 805 (19/1); sem o de janeiro, 1.145 (4/2); sem os dois, 645. A compra é de 800
    assert.match(porque({ preco: 800 }, ctx({ queVariam: ["Bônus"] }, dois)), /Conta com o bônus de 20\/12 e de 20\/1, perto de R\$ 500,00 cada\. Se nenhum vier, espere até 5 de fevereiro\./);
  });
  test("sem data à vista só com o que é certo, não inventa uma", () => {
    // sem salário depois de janeiro: só a comissão paga
    const m = [mov("2026-12-20", "Comissão", 3000, true), mov("2027-01-05", "Salário", 900)];
    assert.match(porque({ preco: 2000 }, ctx({}, m)), /Se a comissão não vier, à vista ainda não dá\./);
  });
  test("o mês de pagar à vista também diz quando conta com a comissão", () => {
    // dá para separar 1.110 + 875 - 370 = 1.615 por mês com ela, e 840 + 245 - 280 - 20 (dia a dia além da folga) = 785 sem:
    // os 6.900 que faltam levam 5 ou 9 meses
    const r = possoComprar({ ...tv, preco: 7000 }, ctx());
    assert.equal(r.cartao.veredito, "Agora aperta. O melhor é em maio, à vista.");
    assert.match(liso(r.cartao.porque.join("\n")), /Conta com a comissão: sem ela, só em setembro\./);
  });
  test("num mês que hoje já passou do que entra, a falta também sai do mês sem a comissão", () => {
    // faltam 100 neste mês: 245 - 100 - 100 = 45
    assert.match(porque({ preco: 100, mensal: true }, ctx({ livreHoje: -100, guardarHoje: 0, agenda: null })), /Sem a comissão, janeiro ainda fecha: sobram R\$ 45,00\./);
  });
});

test("a linha conta os pagamentos, e não os nomes diferentes", () => {
  const meses = ["2026-12", "2027-01"].flatMap((k) => ["Aluguel", "Luz", "Internet"].map((n, i) => mov(`${k}-${15 + i}`, n, -100)));
  assert.deepEqual(linhasAte(meses, T, "2027-01-31").map((l) => [l.nome, l.valor]), [["6 pagamentos", -600]]);
  assert.deepEqual(linhasAte(meses, T, "2026-12-31").map((l) => [l.nome, l.valor]), [["3 contas", -300]]);
});
