// Quem está nos 4 avisos por dia recebe no máximo 4 notificações automáticas, com as contas no resumo das 8h. Quem já
// usava segue como era, com as contas vencidas num aviso só. Pessoas e valores inventados, sem rede.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "quatro-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET",
  "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

// o serviço de notificação de mentira: guarda o que chegaria no celular
type Aviso = { hora: number; title: string; body: string; url: string; ref?: string; acoes?: { acao: string }[] };
const pedir = createRequire(__filename);
const chaves = pedir("web-push/src/vapid-helper.js").generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = chaves.publicKey;
process.env.VAPID_PRIVATE_KEY = chaves.privateKey;
let chegou: Aviso[] = [], agora = 0, fora = false;
pedir("web-push/src/web-push-lib.js").WebPushLib.prototype.sendNotification = async (_s: unknown, corpo: string) => {
  if (fora) throw Object.assign(new Error("fora do ar"), { statusCode: 500 });
  chegou.push({ hora: agora, ...JSON.parse(corpo.replace(/\u00a0/g, " ")) });
};

const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const salario = { id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4200, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 };
const SEIS = [conta(10, "Aluguel", 1200, 10), conta(11, "Internet", 100, 15), conta(12, "Luz", 180, 20), conta(13, "Notebook", 250, 23), conta(14, "Academia", 90, 28), conta(15, "Condomínio", 300, 30)];

let n = 0;
/** Uma pessoa pronta em 26/12 (sexta seria 25; 26 é sábado). `antiga`: começou antes, com os avisos de 2 em 2 horas. */
async function pessoa(prep: (d: any) => void, fn: (eu: any) => Promise<void>, antiga = false) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { getComputed } = await import("../src/lib/repo");
  const r = await criarUsuario(`Pessoa ${++n}`, `quatro${n}`, `senha-quatro-${n}-123`);
  assert.ok(r.usuario, r.erro);
  const eu = { ...r.usuario!, criadoEm: antiga ? "2026-10-01T12:00:00.000Z" : "2026-12-26T12:00:00.000Z" };
  await comUsuario(eu.id, async () => {
    if (antiga) await mutate((d: any) => { d.settings.comecoEm = "2026-10-01"; d.comecoFeito = "2026-10-01"; });
    await getComputed("2026-12-26");
    await mutate((d: any) => {
      d.settings.metaGuardar = 0;
      d.push = [{ endpoint: "https://push.falso/a", p256dh: "x", auth: "y", userAgent: "Android", createdAt: "2026-12-26T12:00:00.000Z" }];
      prep(d);
    });
    await fn(eu);
  });
}
/** O dia inteiro, na ordem das rotinas de verdade (a das 8h e a de hora em hora). Devolve o que chegou no celular. */
async function dia(eu: any, hoje: string, no: { [hora: number]: () => Promise<unknown> } = {}, acesso: any = null): Promise<Aviso[]> {
  const { runDaily } = await import("../src/lib/notify");
  const { rodarCobrancaDoComeco, rodarLembretes } = await import("../src/lib/lembretes");
  const { rodarIniciativa } = await import("../src/lib/rodarIniciativa");
  const { rodarResumoZap } = await import("../src/lib/resumoZap");
  const { rodarRetro } = await import("../src/lib/retro");
  chegou = [];
  for (let h = 6; h <= 23; h++) {
    agora = h;
    await no[h]?.();
    if (h === 8) await runDaily(hoje);
    await rodarResumoZap({ hoje, hora: h });
    await rodarRetro({ hoje, hora: h });
    await rodarCobrancaDoComeco(eu, { hoje, hora: h });
    await rodarIniciativa({ hoje, hora: h, agora: new Date(`${hoje}T${String(h).padStart(2, "0")}:05:00-03:00`) });
    await rodarLembretes({ hoje, hora: h, acesso } as any);
  }
  return chegou;
}
const as8 = (l: Aviso[]) => l.filter((a) => a.hora === 8);
const mostra = (l: Aviso[]) => l.map((a) => `${a.hora}h ${a.title} :: ${a.body}`).join("\n");
const anotou = (hoje: string, vezes = 2) => async () => {
  const { mutate } = await import("../src/lib/store");
  await mutate((d: any) => { d.atividade = { ...d.atividade, dias: { ...d.atividade.dias, [hoje]: vezes } }; });
};
const { addDays } = require("../src/lib/dates") as typeof import("../src/lib/dates");

describe("4 por dia", () => {
  test("4 contas vencidas e 2 por vencer: nunca passa de 4, uma só às 8h, e a conta não volta ao meio-dia nem às 18h", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = SEIS; }, async (eu) => {
      for (let k = 1; k <= 9; k++) {
        const hoje = addDays("2026-12-26", k);
        const l = await dia(eu, hoje);
        assert.ok(l.length <= 4, `${hoje}: ${l.length}\n${mostra(l)}`);
        assert.equal(as8(l).length, 1, `${hoje}\n${mostra(l)}`);
        for (const a of l.filter((x) => x.hora > 8 && x.hora < 22)) assert.doesNotMatch(`${a.title} ${a.body}`, /Aluguel|Internet|Luz|Notebook|Academia|Condomínio/, mostra(l));
      }
    });
  });

  test("as 8h dizem todas: vence hoje, em aberto, amanhã e em 3 dias, logo depois do número", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = [...SEIS, conta(16, "Água", 60, 27)]; }, async (eu) => {
      const [a] = as8(await dia(eu, "2026-12-27"));
      assert.equal(a.title, "Abertura do dia: Água vence hoje");
      assert.match(a.body, /^Hoje você pode gastar até R\$ [\d.,]+\. Para pagar hoje: Água \(R\$ 60,00\)\. Ainda em aberto: Notebook \(R\$ 250,00, dia 23\), Luz \(R\$ 180,00, dia 20\), Internet \(R\$ 100,00, dia 15\) e Aluguel \(R\$ 1\.200,00, dia 10\)\. /);
      assert.match(a.body, /Amanhã: Academia \(R\$ 90,00\)\. Daqui a 3 dias: Condomínio \(R\$ 300,00\)\./);
      assert.equal(a.acoes, undefined, "com cinco contas, o botão não saberia qual");
    });
  });

  test("uma conta só para hoje: a notificação das 8h leva os botões dela, e o boleto abre o código", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = [conta(12, "Luz", 180, 28)]; }, async (eu) => {
      const [a] = as8(await dia(eu, "2026-12-28"));
      assert.deepEqual([a.title, a.ref, a.acoes?.map((x) => x.acao)], ["Abertura do dia: Luz vence hoje", "rec:12:2026-12", ["paguei", "amanha"]]);
      assert.match(a.body, /Já pagou\? Toque em "Paguei" ou mande "paguei luz"\./);
      // vencida, sozinha: também
      const [b] = as8(await dia(eu, "2026-12-29"));
      assert.deepEqual([b.title, b.ref], ["Abertura do dia: Luz venceu dia 28/12", "rec:12:2026-12"]);
    });
    await pessoa((d) => { d.incomes = [salario]; d.bills = [{ id: 40, month: "2026-12", conta: "Escola", valor: 500, forma: null, pago: false, isFatura: false, obs: null, ordem: 1, dia: 28, codigo: "1".repeat(47), createdAt: "2026-12-20T12:00:00Z" }]; d.recurring = [conta(9, "Plano", 50, 5)]; d.recurringPaid = [{ recurringId: 9, month: "2026-12", pago: true }]; }, async (eu) => {
      const [a] = as8(await dia(eu, "2026-12-28"));
      assert.equal(a.url, "/boleto/40");
      assert.match(a.body, /Toque para copiar o código do boleto/);
    });
  });

  test("“Amanhã” foi pedido: no dia seguinte sai o aviso dela, com botões, e o resumo não repete", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = [conta(12, "Luz", 180, 28)]; }, async (eu) => {
      const { adiarPorRef } = await import("../src/lib/contaPorRef");
      const l1 = await dia(eu, "2026-12-28", { 9: () => adiarPorRef("rec:12:2026-12", "2026-12-28") });
      assert.ok(l1.length <= 4);
      const l2 = await dia(eu, "2026-12-29");
      assert.deepEqual(l2.filter((a) => /Luz/.test(a.title + a.body)).map((a) => [a.hora, a.title, a.ref]), [[8, "Lembrete: Luz", "rec:12:2026-12"]], mostra(l2));
      assert.ok(l2.length <= 5, "os 4 e o que ela pediu");
    });
  });

  test("a notificação das 8h não chegou: a conta sai ao meio-dia, com os botões", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = [conta(12, "Luz", 180, 28)]; }, async (eu) => {
      fora = true;
      const l = await dia(eu, "2026-12-28", { 14: async () => { fora = false; } }).finally(() => { fora = false; });
      assert.ok(l.some((a) => a.ref === "rec:12:2026-12"), mostra(l));
    });
  });

  test("resumo da manhã pausado: as contas das 8h vêm num aviso só, e o dia tem no máximo 4", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = SEIS; d.lembretes.semResumo = true; }, async (eu) => {
      const l = await dia(eu, "2026-12-27");
      assert.ok(l.length <= 4, mostra(l));
      assert.equal(as8(l).length, 1);
      assert.match(as8(l)[0].body, /Notebook.*Luz.*Internet.*Aluguel.*Amanhã: Academia/);
      // a rotina das 8h rodou de novo: nada repete
      const { runDaily } = await import("../src/lib/notify");
      chegou = [];
      await runDaily("2026-12-27");
      assert.equal(chegou.length, 0);
      // no dia seguinte não repete as vencidas: só a que vence hoje, com os botões
      const [b] = as8(await dia(eu, "2026-12-28"));
      assert.deepEqual([b.title, b.ref], ["Academia vence hoje", "rec:14:2026-12"]);
      assert.doesNotMatch(b.body, /Aluguel/);
    });
  });

  test("dia 1º cheio: o mês que fechou, o mês novo, o dinheiro que cai e quem ficou de devolver cabem nos quatro, sem sumir", async () => {
    await pessoa((d) => {
      d.incomes = [salario, { ...salario, id: 2, month: "2027-01", status: "Pendente", dia: 1 }];
      d.months = [{ key: "2026-12", guardado: null }, { key: "2027-01", guardado: null }];
      d.recurring = SEIS;
      d.recurringPaid = SEIS.map((r) => ({ recurringId: r.id, month: "2026-12", pago: true }));
      d.emprestimos = [{ id: 1, pessoa: "João", valor: 200, devolvido: 0, data: "2026-12-20", vence: "2027-01-01" }];
    }, async (eu) => {
      for (const quantas of [0, 2]) {
        const { mutate } = await import("../src/lib/store");
        await mutate((d: any) => { d.sent = []; d.atividade = { dias: {} }; });
        const l = await dia(eu, "2027-01-01", quantas ? { 11: anotou("2027-01-01") } : {});
        const tudo = mostra(l);
        assert.ok(l.length <= 4, tudo);
        for (const re of [/João ficou de devolver hoje/, /Como foi dezembro/, /Janeiro 2027 começou/, /Hoje cai/]) assert.equal(tudo.match(new RegExp(re, "g"))?.length, 1, `${re}\n${tudo}`);
      }
    });
  });

  test("mês no vermelho, IPVA e limite da categoria: nada some e nada vira quinto aviso", async () => {
    await pessoa((d) => {
      d.incomes = [salario];
      d.recurring = [conta(10, "Aluguel", 4500, 10), { ...conta(20, "IPVA", 900, 20), inicio: "2027-01-01", anual: true }];
      d.recurringPaid = [{ recurringId: 10, month: "2026-12", pago: true }];
      d.limites = { Transporte: 100 };
      d.bills = [{ id: 30, month: "2026-12", conta: "Uber", valor: 130, forma: null, pago: true, isFatura: false, obs: null, ordem: 1, dia: 26, categoria: "Transporte", createdAt: "2026-12-26T12:00:00Z" }];
    }, async (eu) => {
      const l = await dia(eu, "2026-12-28");
      assert.ok(l.length <= 4, mostra(l));
      assert.match(as8(l)[0].body, /passam do que entra/);
      assert.equal(mostra([...l, ...(await dia(eu, "2026-12-29"))]).match(/IPVA chega em 20\/01: R\$ 900,00/g)?.length, 1, mostra(l));
      assert.doesNotMatch(mostra(l), /Mês no vermelho/, "a abertura já disse");
      assert.equal(mostra(l).match(/Transporte: passou do limite/g)?.length, 1, mostra(l));
    });
  });

  test("anotar pela conversa: o limite e o ritmo aparecem na resposta, sem notificação à parte", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = [conta(10, "Aluguel", 1200, 10)]; d.limites = { Transporte: 100 }; d.comecoFeito = "2026-12-26"; }, async () => {
      const { runText } = await import("../src/lib/commands");
      chegou = [];
      const r = await runText("uber 900", { source: "app", today: "2026-12-27", hora: 12 });
      assert.match(r.reply, /Transporte: passou do limite/);
      assert.match(r.reply, /Hoje já saíram/);
      assert.deepEqual(chegou.map((a) => a.title), []);
    });
  });

  test("o passo do começo e a pergunta do dia ocupam a vez do meio-dia ou das 18h", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = [conta(10, "Aluguel", 1200, 30)]; }, async (eu) => {
      const l = await dia(eu, "2026-12-27");
      assert.deepEqual(l.map((a) => a.hora), [8, 12, 18, 22], mostra(l));
      assert.match(l[1].title, /Falta/);
    });
    await pessoa((d) => { d.incomes = [salario]; d.recurring = [conta(10, "Aluguel", 1200, 30)]; d.comecoFeito = "2026-12-26"; d.retornos = [{ id: "r1", data: "2026-12-29", pergunta: "Conseguiu renegociar o aluguel?", em: "2026-12-27T12:00:00Z" }]; }, async (eu) => {
      const l = await dia(eu, "2026-12-29");
      assert.deepEqual(l.map((a) => a.hora), [8, 12, 18, 22], mostra(l));
      assert.equal(l[1].title, "Como foi?");
    });
  });

  test("sexta: a semana vai dentro do fechamento das 22h; o ano que acabou toma a vez do meio-dia", async () => {
    const gasto = (id: number, dia: number, month = "2027-01") => ({ id, month, conta: "Mercado", valor: 50, forma: null, pago: true, isFatura: false, obs: null, ordem: id, dia, createdAt: `${month}-${String(dia).padStart(2, "0")}T12:00:00Z` });
    await pessoa((d) => {
      d.months = ["2026-10", "2026-11", "2026-12", "2027-01"].map((key) => ({ key, guardado: null }));
      d.incomes = ["2026-10", "2026-11", "2026-12", "2027-01"].map((month, i) => ({ ...salario, id: i + 1, month }));
      d.bills = [gasto(30, 5, "2026-10"), gasto(31, 5, "2026-11"), gasto(32, 6), gasto(33, 7)];
      d.settings.comecoEm = "2026-10-01"; d.comecoFeito = "2026-12-26";
    }, async (eu) => {
      const l = await dia(eu, "2027-01-08", { 11: anotou("2027-01-08") });
      assert.ok(l.length <= 4, mostra(l));
      assert.match(l.at(-1)!.body, /Na semana, de 02\/01 a 08\/01: R\$ 100,00 em 2 gastos/);
      assert.ok(l.some((a) => a.hora === 12 && /Seu 2026/.test(a.title)), mostra(l));
      const s = await dia(eu, "2027-01-09");
      assert.doesNotMatch(mostra(s), /Na semana/, "não repete no sábado");
    });
  });

  test("o acesso acabando entra no aviso das 8h, uma vez", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = SEIS; }, async (eu) => {
      const { avisoDeVencimento } = await import("../src/lib/acesso");
      const u = { ...eu, acesso: { status: "teste", desde: "2026-12-26", ate: "2026-12-31" } };
      const l = [...(await dia(eu, "2026-12-28", {}, avisoDeVencimento(u, "2026-12-28"))), ...(await dia(eu, "2026-12-29", {}, avisoDeVencimento(u, "2026-12-29")))];
      assert.deepEqual(l.filter((a) => /dias grátis/.test(a.body)).map((a) => a.hora), [8], mostra(l));
    });
  });
});

test("pelas rotinas de verdade: o acesso acabando não é notificação à parte de quem recebe 4; de quem já usava, é", async () => {
  const { GET: diario } = await import("../src/app/api/cron/diario/route");
  const { GET: lembretes } = await import("../src/app/api/cron/lembretes/route");
  const { NextRequest } = await import("next/server");
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  const { todayISO } = await import("../src/lib/dates");
  const hoje = todayISO(), ate = addDays(hoje, 2);
  process.env.CRON_SECRET = "segredo-do-teste";
  const ids: string[] = [];
  const prep = (d: any) => { d.months = [...new Set([...d.months.map((m: any) => m.key), hoje.slice(0, 7)])].map((key) => ({ key, guardado: null })); d.incomes = [{ ...salario, month: hoje.slice(0, 7) }]; };
  for (const antiga of [false, true]) await pessoa(prep, async (eu) => { ids.push(eu.id); }, antiga);
  await mutateDe(ADMIN, (d: any) => { for (const u of d.usuarios) if (ids.includes(u.id)) u.acesso = { status: "teste", desde: hoje, ate }; });
  const pede = (url: string) => new NextRequest(`http://local${url}`, { headers: { authorization: "Bearer segredo-do-teste" } });
  chegou = [];
  await diario(pede("/api/cron/diario"));
  const doAcesso = (id: string) => (chegou as any[]).filter((a) => a.dono === id && /dias grátis/.test(a.title + a.body)).map((a) => a.title);
  assert.deepEqual(ids.map(doAcesso), [[], ["Seus dias grátis acabam em 2 dias"]]);
  await lembretes(pede(`/api/cron/lembretes?hoje=${hoje}&hora=8`));
  await lembretes(pede(`/api/cron/lembretes?hoje=${hoje}&hora=22`));
  delete process.env.CRON_SECRET;
  assert.equal(doAcesso(ids[0]).length, 1);
  assert.match(doAcesso(ids[0])[0], /^Abertura do dia/);
  assert.equal(doAcesso(ids[1]).length, 1);
});

describe("os outros modos", () => {
  test("duas ou mais vencidas viram um aviso só, com a lista; o resto do dia continua igual", async () => {
    await pessoa((d) => { d.incomes = [{ ...salario }]; d.recurring = SEIS; }, async () => {
      const { runDaily } = await import("../src/lib/notify");
      const { readDoc } = await import("../src/lib/store");
      assert.equal((await readDoc()).lembretes.modo, "2h");
      chegou = [];
      await runDaily("2026-12-27");
      assert.deepEqual(chegou.map((a) => a.title), ["Academia vence amanhã", "Condomínio vence em 3 dias", "4 contas vencidas"]);
      assert.equal(chegou[2].body, 'Aluguel R$ 1.200,00 (dia 10/12) · Internet R$ 100,00 (dia 15/12) · Luz R$ 180,00 (dia 20/12) · Notebook R$ 250,00 (dia 23/12). Já pagou alguma? Mande "paguei aluguel".');
      // rodou de novo: nada repete; no dia em que uma nova vence sem pagar, ela sai sozinha, com os botões
      chegou = [];
      await runDaily("2026-12-27");
      assert.equal(chegou.length, 0);
      await runDaily("2026-12-29");
      assert.deepEqual(chegou.map((a) => [a.title, a.ref ?? null]), [["Condomínio vence amanhã", "rec:15:2026-12"], ["Conta vencida", "rec:14:2026-12"]]);
    }, true);
  });

  test("não chegou em nenhum aparelho: a lista tenta de novo no dia seguinte", async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = SEIS.slice(0, 2); }, async () => {
      const { runDaily } = await import("../src/lib/notify");
      fora = true;
      await runDaily("2026-12-26").finally(() => { fora = false; });
      chegou = [];
      await runDaily("2026-12-27");
      assert.deepEqual(chegou.map((a) => a.title), ["2 contas vencidas"]);
    }, true);
  });
});

describe("o texto das 8h depois de um dia sem anotar", () => {
  for (const antiga of [false, true]) test(`um ou dois dias: o número primeiro e o convite no fim (${antiga ? "2 em 2 horas" : "4 por dia"})`, async () => {
    await pessoa((d) => { d.incomes = [salario]; d.recurring = [conta(12, "Luz", 180, 28)]; d.atividade = { dias: { "2026-12-26": 3 } }; }, async (eu) => {
      const abertura = (l: Aviso[]) => as8(l).find((a) => /Abertura do dia/.test(a.title))!;
      const a = abertura(await dia(eu, "2026-12-28"));
      assert.doesNotMatch(a.title, /falta/);
      assert.match(a.body, /^Hoje você pode gastar até R\$ [\d.,]+, pelo que está anotado\./);
      assert.match(a.body, /Se lembrar de algum gasto de ontem, mande na conversa do app\.$/);
      assert.doesNotMatch(a.body, /Não consigo/);
      const l = await dia(eu, "2026-12-29");
      assert.match(abertura(l).body, /gasto de ontem ou de anteontem, mande/);
      assert.doesNotMatch(mostra(l.filter((x) => x.hora === 12)), /não consigo te dizer/, "o meio-dia não desmente a manhã");
      // a partir de 3 dias parados, fica como estava
      const v = abertura(await dia(eu, "2026-12-30"));
      assert.match(`${v.title} ${v.body}`, /3 dias sem você.*Vamos achar para onde foi o dinheiro desses dias/);
    }, antiga);
  });

  test("sem ganho anotado fica como estava", async () => {
    await pessoa((d) => { d.recurring = [conta(12, "Luz", 180, 20)]; d.atividade = { dias: { "2026-12-26": 3 } }; }, async (eu) => {
      const [a] = as8(await dia(eu, "2026-12-28")).filter((x) => /Não consigo te dizer quanto você tem para gastar hoje: ontem ficou sem anotar/.test(x.body));
      assert.ok(a);
    });
  });
});

test("os textos: a ajuda diz que são 4 e como mudar; as boas-vindas do WhatsApp chamam para perguntar antes de gastar", async () => {
  const { textoBoasVindas } = await import("../src/lib/zapUi");
  const { lerMeuJeito } = await import("../src/lib/meuJeito");
  const { explicar } = await import("../src/lib/ajuda");
  const r = explicar("os avisos");
  assert.match(r, /\*4 avisos por dia\*: às 8h, ao meio-dia, às 18h e às 22h/);
  for (const f of ["me avisa mais", "me avisa menos", "desliga os avisos"]) {
    assert.ok(r.includes(`*${f}*`), f);
    assert.equal(lerMeuJeito(f)?.tipo, "avisos", "a frase que ensina tem de funcionar");
  }
  const t = textoBoasVindas("Bia");
  assert.match(t, /me pergunta antes de gastar/);
  assert.equal(t.split("\n").length, 4, "uma linha a mais, não mais que isso");
});

test("anotou pelo WhatsApp: quem recebe 4 já viu o recibo lá e não ganha notificação do mesmo gasto; nos outros modos, continua", async () => {
  // o que a rota deixa para depois da resposta roda aqui, na hora
  const servidor = pedir("next/server");
  const depois: (() => Promise<unknown>)[] = [], afterDeAntes = servidor.after, redeDeAntes = globalThis.fetch;
  servidor.after = (f: () => Promise<unknown>) => { depois.push(f); };
  Object.assign(process.env, { WHATSAPP_TOKEN: "token-de-teste", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_ALLOWED_NUMBER: "5581900000009" });
  const respostas: string[] = [];
  globalThis.fetch = (async (_u: unknown, i: { body?: unknown }) => {
    if (typeof i?.body === "string") respostas.push(i.body);
    return new Response(JSON.stringify({ id: "midia-1", messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const { POST } = await import("../src/app/api/whatsapp/route");
    const { NextRequest } = await import("next/server");
    const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
    const casos: [string, string, string[]][] = [["3x", "5581900000001", []], ["2h", "5581900000002", ["whatsapp"]], ["off", "5581900000003", ["whatsapp"]]];
    for (const [modo, numero, esperado] of casos) {
      let id = "";
      await pessoa((d) => { d.comecoFeito = "2026-12-26"; d.incomes = [salario]; d.recurring = SEIS; d.lembretes.modo = modo; }, async (eu) => { id = eu.id; });
      await mutateDe(ADMIN, (d: any) => { d.usuarios.find((u: any) => u.id === id).whatsapp = numero; });
      chegou = [];
      respostas.length = 0;
      const corpo = { entry: [{ changes: [{ value: { messages: [{ from: numero, id: `wamid.${modo}`, type: "text", timestamp: String(Math.floor(Date.now() / 1000)), text: { body: "uber 25" } }] } }] }] };
      await POST(new NextRequest("http://local/api/whatsapp", { method: "POST", body: JSON.stringify(corpo) }));
      for (const f of depois.splice(0)) await f();
      assert.equal((await readDocDe(id)).bills.length, 1, `${modo}: anotou`);
      assert.ok(respostas.some((r) => r.includes(numero)), `${modo}: o recibo foi pelo WhatsApp`);
      assert.deepEqual((chegou as any[]).map((a) => a.tag), esperado, modo);
    }
  } finally {
    servidor.after = afterDeAntes;
    globalThis.fetch = redeDeAntes;
    for (const k of ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER"]) delete process.env[k];
  }
});

describe("“Amanhã” em quem já usava: um aviso só da conta no dia seguinte", () => {
  for (const modo of ["2h", "off"]) test(modo, async () => {
    // três contas em aberto: a Luz, que vence no dia em que ela toca; outra vencida; e uma que vence no dia seguinte
    await pessoa((d) => { d.incomes = [salario]; d.recurring = [conta(12, "Luz", 180, 28), conta(10, "Aluguel", 1200, 10), conta(17, "Plano", 50, 29)]; d.lembretes.modo = modo; }, async (eu) => {
      const { adiarPorRef } = await import("../src/lib/contaPorRef");
      await dia(eu, "2026-12-28", { 9: () => adiarPorRef("rec:12:2026-12", "2026-12-28") });
      const l = await dia(eu, "2026-12-29");
      const daLuz = l.filter((a) => /Luz/.test(a.title + a.body));
      assert.deepEqual(daLuz.map((a) => [a.hora, a.title, a.ref, a.acoes?.length]), [[8, "Lembrete: Luz", "rec:12:2026-12", 2]], mostra(l));
      assert.ok(l.some((a) => /Plano/.test(a.title)), `as outras contas continuam avisando\n${mostra(l)}`);
      // sem pagar, no outro dia a conta não some: volta como vencida
      assert.ok((await dia(eu, "2026-12-30")).some((a) => /Luz/.test(a.title + a.body)));
    }, true);
  });
});

describe("“como funcionam os avisos?”", () => {
  const PERGUNTAS = ["Como funcionam os avisos?", "como funciona o aviso", "quantos avisos eu recebo?", "quantos avisos você manda por dia?", "que horas você me avisa?", "a que horas chegam os avisos?", "como funcionam as notificações?", "quantas vezes você me avisa por dia?"];
  const diz = async (f: string) => {
    const { runText } = await import("../src/lib/commands");
    const r = await runText(f, { source: "app", today: "2026-12-27" });
    assert.ok(!r.changed, `${f}: só responde, não muda nada`);
    return r.reply;
  };
  // quantos, a que horas e como mudar, em até 3 linhas curtas
  const casos: [string, (d: any) => void, RegExp[], RegExp | null][] = [
    ["4 por dia", () => {}, [/até \*4 avisos por dia\*/, /\*8h\*.*\*12h\*.*\*18h\*.*\*22h\*/, /Para mudar: \*me avisa mais\*, \*desliga os avisos\*/], /2 em 2 horas|Falta ligar/],
    ["4 por dia, com o resumo às 6h30", (d) => { d.lembretes.abertura = { h: 6, m: 30 }; }, [/\*6h30\*: quanto dá para gastar/], /\*8h\*/],
    ["4 por dia, com o resumo pausado", (d) => { d.lembretes.semResumo = true; }, [/\*8h\*: só se tiver conta/, /\*volta o resumo\*/], /quanto dá para gastar/],
    ["de 2 em 2 horas", (d) => { d.lembretes.modo = "2h"; }, [/\*de 2 em 2 horas\*, das 6h às 22h/, /8h, 12h, 18h e 22h/, /Para mudar: \*me avisa menos\*.*\*desliga os avisos\*/], /até \*4 avisos/],
    ["de 2 em 2 horas, com o resumo pausado", (d) => { d.lembretes.modo = "2h"; d.lembretes.semResumo = true; }, [/ficam 12h, 18h e 22h/, /só 22h/], /ficam 8h/],
    ["desligados", (d) => { d.lembretes.modo = "off"; }, [/\*desligados\*/, /conta vence \(às 8h\)/, /Para ligar: .*\*liga os avisos\*/], /até \*4 avisos/],
    ["sem aparelho", (d) => { d.push = []; }, [/^Falta ligar a notificação.*\*Ajustes → Notificações\*/, /até \*4 avisos por dia\*/], null],
    ["desligados e sem aparelho", (d) => { d.push = []; d.lembretes.modo = "off"; }, [/^Falta ligar a notificação/, /\*desligados\*/], null],
  ];
  for (const [nome, prep, tem, naoTem] of casos) test(`${nome}: diz quantos, a que horas e como mudar, em até 3 linhas`, async () => {
    await pessoa((d) => { d.comecoFeito = "2026-12-26"; d.incomes = [salario]; d.recurring = SEIS; prep(d); }, async () => {
      const primeira = await diz(PERGUNTAS[0]);
      const linhas = primeira.split("\n");
      assert.ok(linhas.length <= 3 && primeira.length <= 420, `${linhas.length} linhas, ${primeira.length} letras\n${primeira}`);
      assert.doesNotMatch(primeira, /push|modo|janela|configura|administrador/i);
      for (const re of tem) assert.match(primeira, re);
      if (naoTem) assert.doesNotMatch(primeira, naoTem);
      // toda frase que ele ensina a mandar, o app entende
      const { lerMeuJeito } = await import("../src/lib/meuJeito");
      const { parseMessage } = await import("../src/lib/parser");
      const frases = [...linhas.at(-1)!.matchAll(/\*([^*]+)\*/g)].map((m) => m[1]);
      assert.ok(frases.length >= 2);
      for (const f of frases) assert.ok(lerMeuJeito(f)?.tipo === "avisos" || parseMessage(f, "2026-12-27")[0].kind === "resumoHora", f);
      for (const f of PERGUNTAS.slice(1)) assert.equal(await diz(f), primeira, f);
    });
  });

  test("o que ele diz bate com o que chega: 4 por dia nas horas ditas", async () => {
    const { janelasDoDia } = await import("../src/lib/lembretes");
    assert.deepEqual([janelasDoDia("3x", 0, false), janelasDoDia("2h", 0, false).length, janelasDoDia("2h", 1, false), janelasDoDia("2h", 2, false), janelasDoDia("2h", 0, true)], [[8, 12, 18, 22], 9, [8, 12, 18, 22], [8, 22], [8, 22]]);
  });

  test("não toma o lugar de outra pergunta nem de um pedido; e as frases que ele ensina funcionam", async () => {
    const { lerMeuJeito } = await import("../src/lib/meuJeito");
    const { parseMessage } = await import("../src/lib/parser");
    for (const f of ["quantas vezes eu recebo?", "quantas vezes recebi esse mês?", "que horas você me avisa do dentista?", "me avisa que horas é a reunião amanhã", "quando eu recebo?", "como funciona o cartão?", "me lembra de ligar pro João às 15h", "quanto recebo?"])
      assert.equal(lerMeuJeito(f), null, f);
    assert.deepEqual(["me avisa mais", "liga os avisos", "me avisa menos", "desliga os avisos"].map((f) => (lerMeuJeito(f) as any)?.modo), ["2h", "2h", "3x", "off"]);
    assert.equal(parseMessage("manda o resumo às 7h30", "2026-12-27")[0].kind, "resumoHora");
  });
});
