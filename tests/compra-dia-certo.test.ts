// "posso comprar?" no dia em que a pessoa pergunta: a data que o app deu chega, o gasto do dia responde pelo que resta hoje,
// o cartão que vence no mesmo mês, quem tem sobra não ouve que está no vermelho, e R$ 5 a mais não viram o conselho. As contas
// estão refeitas à mão nos comentários. Dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dia-certo-")), "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

type D = any;
const liso = (t: string) => t.replace(/\u00a0/g, " ");
const CONTAS = [["Aluguel", 1300, 10], ["Internet", 100, 15], ["Luz", 180, 20], ["Academia", 90, 18], ["Netflix", 45, 22]] as const;
const QUE_VARIA = [
  { id: "f1", nome: "Comissão", dias: [20], de: 900, ate: 1350, em: "2026-10-01T00:00:00Z" },
  { id: "f2", nome: "Reembolso de combustível", dias: [10], de: 300, ate: 450, em: "2026-10-01T00:00:00Z" },
];

/** Uma pessoa inventada: salário dia 5, contas do mês, 30% para guardar e o cartão que fecha dia 26 e vence dia 3. */
async function cliente({ salario = 2800, contas = CONTAS as readonly (readonly [string, number, number])[], muda = (() => {}) as (d: D) => void } = {}): Promise<void> {
  const { mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  await mutate((d: D) => {
    for (const k of ["bills", "incomes", "months", "recurring", "recurringPaid", "fontes", "conversa", "actions", "metas"]) d[k] = [];
    for (const k of ["ultimaCompra", "esperando", "consultaPendente", "dividas", "esperas"]) delete d[k];
    d.dicas = { vistas: [], desligadas: true };
    d.zapVideo = "x";
    d.comecoFeito = d.settings.comecoEm = "2026-10-01";
    d.settings.metaGuardar = 0.3;
    d.settings.guardarEscolha = "x";
    for (const k of ["2026-10", "2026-11", "2026-12"]) {
      ops.ensureMonth(d, k);
      d.incomes = d.incomes.filter((i: D) => i.month !== k);
      if (salario) ops.addIncome(d, { month: k, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: salario, status: "Recebido", valorRecebido: null, obs: null, dia: 5 } as never);
    }
    contas.forEach(([conta, valor, dia], i) => d.recurring.push({ id: 101 + i, conta, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: i }));
    for (const month of ["2026-10", "2026-11"]) contas.forEach((_, i) => d.recurringPaid.push({ recurringId: 101 + i, month, pago: true }));
    d.settings.cartao = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
    muda(d);
  });
}
const gasto = (id: number, data: string, valor: number, conta = "Mercado", extra: D = {}) => ({ id, month: data.slice(0, 7), conta, tipo: "Variável", dia: Number(data.slice(8)), valor, pago: true, noCartao: false, origem: "app", createdAt: `${data}T12:00:00Z`, ...extra });
/** Dia a dia de 518 por mês: 500 em outubro, 536 em novembro e 184 até 10 de dezembro. */
const comDiaADia = (d: D) => d.bills.push(gasto(900, "2026-10-04", 500), gasto(901, "2026-11-04", 536), gasto(902, "2026-12-04", 184));
const diz = async (t: string, today = "2026-12-12") => {
  const { runText } = await import("../src/lib/commands");
  return liso((await runText(t, { source: "whatsapp", today, hora: 12 } as never)).reply);
};
const primeira = (r: string) => r.split("\n")[0];
const doc = async () => (await import("../src/lib/store")).readDoc() as Promise<D>;

describe("o gasto do dia responde pelo que resta hoje", () => {
  // a conta do site: entra 4.200, contas 1.218 e 1.260 para guardar. 1.722 livres em 20 dias são 86,10 por dia; já foram 42,00
  const SITE = [["Aluguel", 900, 10], ["Internet", 99, 15], ["Academia", 90, 18], ["Luz", 129, 20]] as const;
  const doSite = (hoje: number, antes = 0, dia = "2026-12-12", salario = 4200) => cliente({ salario, contas: SITE, muda: (d) => { if (antes) d.bills.push(gasto(899, "2026-12-03", antes)); if (hoje) d.bills.push(gasto(900, dia, hoje)); } });

  test("cabe no de hoje: diz quanto ainda sobra para hoje", async () => {
    await doSite(42);
    const r = await diz("dá pra pedir uma pizza de 40 hoje?");
    // 86,10 - 42 - 40
    assert.equal(primeira(r), "*Dá. Ainda sobram R$ 4,10 para hoje.*");
    assert.match(r, /Ainda dá hoje: \*R\$ 44,10\* \(de R\$ 86,10 para o dia\)/);
    assert.equal(primeira(await diz("posso pegar um uber de 44,10?")), "*Dá, e fecha o valor de hoje.*");
  });
  test("passa do de hoje e cabe no mês: diz as duas coisas, com o valor dos próximos dias", async () => {
    await doSite(42);
    for (const t of ["dá pra jantar fora por 120?", "posso gastar 120 hoje?", "posso comprar uma camiseta de 120?"]) {
      const r = await diz(t);
      assert.equal(primeira(r), "*Hoje não cabe: ainda dá R$ 44,10.*", t);
      // 1.680 - 120 = 1.560, nos 19 dias de amanhã até o fim
      assert.match(r, /Livre do mês: \*R\$ 1\.560,00\*/, t);
      assert.match(r, /Se for, os próximos dias ficam em R\$ 82,11\./, t);
    }
  });
  test("o de hoje já foi", async () => {
    await doSite(100);
    const r = await diz("dá pra pedir uma pizza de 40 hoje?");
    assert.equal(primeira(r), "*Hoje não cabe: o valor de hoje já foi.*");
    // (1.722 - 100 - 40) / 19
    assert.match(r, /ficam em R\$ 83,26\./);
  });
  test("passa do livre: cabe se guardar menos; com o livre já negativo, nada cabe: espera o dinheiro cair, no jantar e no tênis", async () => {
    // 1.680 livres e 1.260 para guardar: 1.700 leva 20 do que ela guardaria
    await doSite(42);
    assert.equal(primeira(await diz("posso gastar 1700 num jantar?")), "*Cabe, se você guardar menos.*");
    // o livre já foi (1.722 - 1.942 = -220), e ainda há 1.040 dos 1.260
    await doSite(42, 1900);
    for (const t of ["dá pra jantar fora por 120?", "posso comprar um tênis de 120?"]) {
      const r = await diz(t);
      assert.equal(primeira(r), "*Espere até 5 de janeiro e pague à vista.*", t);
      assert.match(r, /Hoje, só caberia tirando do que você separou para guardar\./, t);
    }
    // 1.100 já não sai nem do que ela separou: a mesma data, sem a linha
    for (const t of ["posso gastar 1100 num jantar?", "posso comprar um tênis de 1100?"]) {
      const r = await diz(t);
      assert.equal(primeira(r), "*Espere até 5 de janeiro e pague à vista.*", t);
      assert.doesNotMatch(r, /separou para guardar/, t);
    }
    await doSite(42, 0, "2026-12-12", 0);
    assert.match(await diz("dá pra jantar fora por 120?"), /^Ainda não consigo dizer se .* mande quanto você ganha/);
  });
  test("fim do mês: no último dia não há próximos dias, e na véspera é amanhã", async () => {
    // 1.722 - 1.500 - 42 = 180
    await doSite(42, 1500, "2026-12-31");
    assert.equal(primeira(await diz("dá pra jantar fora por 120?", "2026-12-31")), "*Dá. Ainda sobram R$ 60,00 para hoje.*");
    assert.equal(primeira(await diz("dá pra jantar fora por 200?", "2026-12-31")), "*Cabe, se você guardar menos.*");
    await doSite(42, 1500, "2026-12-30");
    const r = await diz("dá pra jantar fora por 120?", "2026-12-30");
    // (1.722 - 1.500) / 2 = 111, menos 42
    assert.equal(primeira(r), "*Hoje não cabe: ainda dá R$ 69,00.*");
    assert.match(r, /Se for, amanhã fica em R\$ 60,00\./);
  });
  test("compra maior segue no caminho das parcelas, com o número que cabe", async () => {
    await doSite(42);
    const r = await diz("dá pra comprar um tênis de 539,40?");
    assert.equal(primeira(r), "*Cabe: pode comprar à vista hoje.*");
    assert.match(r, /Se preferir parcelar sem juros, cabe em 2x de R\$ 269,70, a partir de janeiro\./);
    assert.match(await diz("dá pra comprar um tênis de 539,40 em 6x?"), /cabe em 6x de R\$ 89,90, a partir de janeiro\./);
  });
});

describe("a data que o app deu chega", () => {
  test("a compra pode sair do que ela guardaria hoje, como já podia nos meses que vêm", async () => {
    await cliente();
    // 5/1: 2.800 - 1.715 = 1.085. A TV de 300 leva os 245 livres e 55 do que é para guardar. Antes: "Espere até 5 de fevereiro"
    const r = await diz("posso comprar uma tv de 300?", "2027-01-05");
    assert.equal(primeira(r), "*Cabe, se você guardar menos.*");
    assert.match(r, /R\$ 245,00 saem do livre do mês\. Os outros R\$ 55,00 saem do que você guardaria\./);
    assert.match(r, /O salário cai hoje: confira se já está na conta\./);
  });
  test("perguntando de novo no dia, pode pagar: não empurra para o mês seguinte", async () => {
    for (const [preco, hoje] of [[300, "2027-01-04"], [700, "2027-01-05"], [1000, "2026-12-28"]] as const) {
      await cliente();
      const t = `posso comprar uma tv de ${preco}?`;
      const r = await diz(t, hoje);
      const ate = (await doc()).esperas?.[0]?.ate as string;
      assert.ok(ate > hoje, r);
      const noDia = await diz(t, ate);
      assert.equal(primeira(noDia), "*Chegou o dia: pode pagar à vista.*", `${preco}: ${noDia}`);
      // o mesmo com um preço melhor; outra compra não pega carona
      assert.equal(primeira(await diz(`posso comprar uma tv de ${preco - 50}?`, ate)).includes("Espere até"), false);
    }
  });
  test("a data vale um mês, e a compra que já passou dela volta para a conta de sempre", async () => {
    await cliente();
    await diz("posso comprar uma tv de 1000?", "2026-12-28");
    const ate = (await doc()).esperas[0].ate as string;
    const depois = new Date(Date.parse(`${ate}T12:00:00Z`) + 40 * 86_400_000).toISOString().slice(0, 10);
    assert.doesNotMatch(await diz("posso comprar uma tv de 1000?", depois), /Chegou o dia/);
  });
  test("quem já usava, sem a lista das datas, continua abrindo; recomeçar apaga a lista", async () => {
    await cliente();
    assert.equal((await doc()).esperas, undefined);
    assert.match(await diz("posso comprar uma tv de 1000?", "2026-12-28"), /Espere até|O melhor é em/);
    assert.equal((await doc()).esperas.length, 1);
  });
  test("esperar só quando tira menos do que ela guardaria", async () => {
    // 27/2, com 245 livres. Comprando a TV de 700 hoje, 455 saem dos 840 de guardar; em 5/3 saem só 205 dos 1.200 (restam 995)
    await cliente({ muda: (d) => { d.fontes = QUE_VARIA; comDiaADia(d); } });
    for (const p of [300, 700, 1000]) assert.equal(primeira(await diz(`posso comprar uma tv de ${p}?`, "2027-02-27")), "*Espere até 5 de março e pague à vista.*", String(p));
    // sem nada que varia, em 28/12 esperar tiraria mais do guardado que comprar a de 300 hoje
    await cliente();
    assert.equal(primeira(await diz("posso comprar uma tv de 300?", "2026-12-28")), "*Cabe, se você guardar menos.*");
  });
});

describe("em quantas vezes, para quem recebe comissão", () => {
  test("R$ 5 a mais no preço não viram o conselho", async () => {
    await cliente({ muda: (d) => { d.fontes = QUE_VARIA; comDiaADia(d); } });
    const vezes = async (p: number) => Number((await diz(`posso comprar uma tv de ${p} parcelado?`)).match(/Parcele em (\d+)x/)?.[1]);
    // até 40% dos 967 que sobram por mês com o dia a dia (387). Antes: 8, 10, 12, 8 e 10
    assert.deepEqual([await vezes(1800), await vezes(2450), await vezes(2940), await vezes(2945), await vezes(3500)], [5, 7, 8, 8, 10]);
    let antes = 0;
    for (let p = 2900; p <= 3000; p += 5) { const n = await vezes(p); assert.ok(n >= antes, `${p}: ${n}x depois de ${antes}x`); antes = n; }
  });
  test("não diz que só caberia com o que varia quando cabe sem ele", async () => {
    await cliente({ muda: (d) => { d.fontes = QUE_VARIA; comDiaADia(d); } });
    // 1.085 - 257,14 - 518 = 309,86
    const r = await diz("posso comprar uma tv de 1800 em 7x?");
    assert.doesNotMatch(r, /só caberiam/);
    assert.match(r, /sem contar com o dinheiro que varia/);
    assert.match(r, /ainda cabe: dá para guardar uns R\$ 300,00 em janeiro/);
  });
});

describe("o cartão que fecha e vence no mesmo mês", () => {
  const cartao2028 = (d: D) => { d.settings.cartao = { fechamento: 20, vencimento: 28, desde: "2026-10-01", nome: "Nubank" }; };
  test("a primeira parcela cai neste mês, e a última um mês antes", async () => {
    await cliente({ salario: 4000, muda: cartao2028 });
    const r = await diz("posso comprar uma tv de 1800 em 8x?");
    // compra em 12/12: a fatura fecha dia 20 e vence em 28/12. 8 parcelas: dezembro a julho. Antes: "até agosto"
    assert.match(r, /cabe em todos os meses até julho\. A primeira cai na fatura do Nubank, dia 28 de dezembro\./);
    assert.match(r, /Em 5x também cabe: R\$ 360,00 por mês, e acaba em abril\./);
  });
  test("o mês de hoje também é conferido", async () => {
    // 2.800 - 1.715 - 184 - 800 do conserto = 101 em dezembro: a parcela de 225 deixa 124 no vermelho. Antes: "cabe em todos os meses"
    await cliente({ muda: (d) => { cartao2028(d); d.fontes = QUE_VARIA; comDiaADia(d); d.bills.push(gasto(903, "2026-12-16", 800, "Conserto do carro", { pago: false, createdAt: "2026-12-12T12:00:00Z" })); } });
    const r = await diz("posso comprar uma tv de 1800 em 8x?");
    assert.match(r, /Em 8x agora: \*R\$ 225,00\* \(dezembro fica no vermelho\)/);
    assert.doesNotMatch(r, /Parcele em/);
  });
});

describe("quem tem sobra não ouve que está no vermelho", () => {
  test("salário 1.900: o tênis de 100 cabe guardando menos", async () => {
    await cliente({ salario: 1900 });
    // 1.900 - 1.715 = 185 por mês, e 33,33 da parcela deixam 151,67
    const r = await diz("posso comprar um tênis de 100 em 3x?");
    assert.doesNotMatch(r, /vermelho|Nem guardando/);
    assert.match(r, /Em 3x agora: \*R\$ 33,33\* \(por mês, só guardando menos\)/);
    // 185 - 50 - 100 de folga = 35. Antes: "Hoje não cabe no seu mês"
    assert.match(await diz("consigo assumir uma parcela de 50 por mês?"), /Cabe, se você guardar menos[\s\S]*Guardar por mês: \*R\$ 30,00\*/);
  });
  test("com o dia a dia de 518, não sobra mesmo: a frase continua", async () => {
    await cliente({ salario: 1900, muda: comDiaADia });
    const r = await diz("posso comprar uma tv de 1800?");
    assert.match(r, /todos os meses ficam no vermelho/);
    assert.match(r, /Nem guardando o que sobra dá para juntar esse valor em 12 meses\./);
  });
});

test("o que mais pesou no mês conta a parcela, e não o preço inteiro", async () => {
  // 1.200 em 12x são 100 em cada mês, menos que os 160 do mercado. Antes: "Compras, R$ 1.200,00"
  await cliente({ muda: (d) => d.bills.push(gasto(900, "2026-12-04", 160), gasto(901, "2026-12-10", 1200, "Tênis", { noCartao: true, pago: false, parcelas: 12 })) });
  const r = await diz("vou fechar o mês no azul?");
  assert.match(r, /o que mais pesou no mês foi Mercado, R\$ 160,00/);
  // o quadro de quem conversa diz o mesmo
  const { getComputed } = await import("../src/lib/repo"), { quadroDaPessoa } = await import("../src/lib/quadro");
  const { doc: d, ds, c } = await getComputed("2026-12-12");
  assert.match(liso(JSON.stringify(quadroDaPessoa(d, ds, c, "2026-12-12"))), /R\$ 1\.200,00 são compras parceladas, que só pesam R\$ 100,00 por mês/);
});
