// "e amanhã?", "e no fim de semana?" e "e se eu não gastar mais nada hoje?": o número de amanhã é o mesmo que o app vai
// dizer amanhã, também na virada do mês e do ano. Pessoas e valores inventados.
import { after, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "amanha-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-12T15:00:00Z") });

const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
async function comClaude<R>(saida: Record<string, unknown>, fn: () => Promise<R>): Promise<R> {
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  globalThis.fetch = (async () => new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify(saida) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
  try { return await fn(); } finally { globalThis.fetch = semRede; delete process.env.ANTHROPIC_API_KEY; }
}

const limpo = (t: unknown) => String(t).replace(/\u00a0/g, " ");
interface Perfil { salario?: { valor: number; dia: number; recebido: boolean }; contas?: { conta: string; valor: number; dia: number; pago?: boolean }[]; guardar?: number }
let n = 0;
/** Uma pessoa que começou em outubro; `mes` é o mês de hoje, já aberto no app. */
async function comPessoa<R>(mes: string, p: Perfil, fn: (diz: (hoje: string, t: string) => Promise<string>, uid: string) => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = (await criarUsuario(`Pessoa ${++n}`, `amanha${n}`, `senha-amanha-${n}-123`)).usuario!;
  return comUsuario(u.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2025-10-01T12:00:00Z"; d.settings.comecoEm = "2025-10-01T12:00:00Z"; d.settings.metaGuardar = p.guardar ?? 0; d.settings.guardarEscolha = "2025-10-01";
      d.dicas = { vistas: [], desligadas: true };
      d.months = [{ key: mes, guardado: null }];
      if (p.salario) d.incomes = [{ id: 1, month: mes, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: p.salario.valor, status: p.salario.recebido ? "Recebido" : "Pendente", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: p.salario.dia }];
      d.recurring = (p.contas ?? []).map((c, i) => ({ id: 10 + i, conta: c.conta, tipo: "Fixa", dia: c.dia, valor: c.valor, inicio: `${mes}-01`, parcelas: null, fim: null, ordem: i }));
      d.recurringPaid = (p.contas ?? []).flatMap((c, i) => (c.pago ? [{ recurringId: 10 + i, month: mes, pago: true }] : []));
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
    });
    let k = 0;
    return fn(async (hoje, t) => limpo((await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date(Date.parse(`${hoje}T15:00:00Z`) + ++k * 60_000) })).reply), u.id);
  });
}
const site: Perfil = { salario: { valor: 4200, dia: 1, recebido: true }, contas: [{ conta: "Aluguel", valor: 1118, dia: 5, pago: true }, { conta: "Internet", valor: 100, dia: 13 }], guardar: 0.3 };
const primeira = (t: string) => t.split("\n")[0];

test("o dia do site: amanhã dá 86,43, o que sobra hoje entra na conta e a internet já está separada", async () => {
  await comPessoa("2026-12", site, async (diz) => {
    for (const t of ["gastei 42 no mercado", "uber 18", "farmácia 19,80"]) await diz("2026-12-12", t);
    const esperado = "Amanhã dá *R$ 86,43*, se hoje não sair mais nada: o que sobra hoje entra na conta.\nAmanhã vence a internet, R$ 100,00, que já está separada.";
    for (const t of ["e amanhã?", "E amanhã", "amanhã?", "quanto dá pra gastar amanhã?", "quanto dá amanhã?", "amanhã dá quanto?", "quanto posso gastar amanhã?", "e aí, posso gastar quanto amanhã?", "quanto vou ter pra gastar amanhã?", "como fica amanhã?", "qual o valor de amanhã?"])
      assert.equal(await diz("2026-12-12", t), esperado, t);
    for (const t of ["e se eu não gastar mais nada hoje?", "se eu não gastar mais nada hoje, quanto dá amanhã?", "e se hoje não sair mais nada?", "e se eu parar de gastar hoje?"])
      assert.equal(primeira(await diz("2026-12-12", t)), "Aí amanhã dá *R$ 86,43*: os *R$ 6,30* que sobram hoje entram na conta.", t);
  });
});

test("fim de semana: a soma do sábado e do domingo que vêm; no sábado, o que resta hoje mais amanhã", async () => {
  await comPessoa("2026-12", site, async (diz) => {
    // sexta 11/12: 1.722 em 20 dias a partir de amanhã
    for (const t of ["e no fim de semana?", "quanto dá pro fim de semana?", "e no fds?", "quanto posso gastar no final de semana?", "e sábado e domingo?"])
      assert.equal(primeira(await diz("2026-12-11", t)), "No fim de semana (12/12 e 13/12) dá *R$ 172,20*: R$ 86,10 por dia, se hoje não sair mais nada.", t);
    // terça 15/12: 1.722 em 16 dias, a partir de amanhã, dá 107,63 por dia; o fim de semana são dois deles
    assert.equal(await diz("2026-12-15", "e no fim de semana?"), "No fim de semana (19/12 e 20/12) dá *R$ 215,26*: R$ 107,63 por dia, gastando até lá só o de cada dia.");
    await diz("2026-12-12", "gastei 79,80 no mercado");
    assert.equal(await diz("2026-12-12", "e no fim de semana?"), "Neste fim de semana ainda dá *R$ 92,40*: R$ 6,30 hoje e R$ 86,10 amanhã.\nAmanhã vence a internet, R$ 100,00, que já está separada.");
    assert.match(primeira(await diz("2026-12-12", "e no fim de semana que vem?")), /^No fim de semana \(19\/12 e 20\/12\) dá /);
  });
});

test("um dia só: \"e no sábado?\", com a data, e a véspera é o \"amanhã\"", async () => {
  await comPessoa("2026-12", site, async (diz) => {
    for (const t of ["e no sábado?", "e sábado?", "quanto dá pra gastar no sábado?", "e nesse sábado?"]) assert.equal(await diz("2026-12-15", t), "No sábado (19/12) dá *R$ 107,63*, gastando até lá só o de cada dia.", t);
    assert.match(await diz("2026-12-10", "quanto posso gastar no domingo?"), /^No domingo \(13\/12\) dá \*R\$ [\d,]+\*, gastando até lá só o de cada dia\.\nNesse dia vence a internet, R\$ 100,00, que já está separada\.$/);
    assert.match(await diz("2026-12-18", "e sábado?"), /^Amanhã dá \*/);
    for (const t of ["e na sexta?", "quanto dá pra gastar na sexta?", "e na próxima sexta?"]) assert.match(await diz("2026-12-15", t), /^Na sexta \(18\/12\) dá \*R\$ 107,63\*, gastando até lá só o de cada dia\.$/, t);
    assert.match(await diz("2026-12-12", "e no sábado?"), /^No sábado \(19\/12\) dá /);
    assert.match(await diz("2026-12-29", "e sexta?"), /^Na sexta \(01\/01\) dá \*R\$ 55,55\*, já no mês de janeiro, pelo que está previsto\.$/);
  });
});

test("o número de amanhã é o que o app diz amanhã: meio do mês, virada do mês e do ano, fevereiro e o dia do salário", async () => {
  const { mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  const { addDays } = await import("../src/lib/dates");
  const contas = [{ conta: "Aluguel", valor: 900, dia: 5 }, { conta: "Luz", valor: 160, dia: 2 }, { conta: "Internet", valor: 100, dia: 28 }];
  const perfis: [string, Perfil][] = [
    ["salário dia 1", site], ["salário dia 5, já caiu", { salario: { valor: 3000, dia: 5, recebido: true }, contas }],
    ["salário dia 20, ainda vai cair", { salario: { valor: 3000, dia: 20, recebido: false }, contas, guardar: 0.1 }],
    ["apertado", { salario: { valor: 1300, dia: 5, recebido: true }, contas }],
  ];
  let viradas = 0;
  for (const [nome, perfil] of perfis) for (const hoje of ["2026-12-12", "2026-12-19", "2026-12-20", "2026-12-30", "2026-12-31", "2027-01-30", "2027-01-31", "2027-02-27", "2027-02-28", "2028-02-28", "2028-02-29", "2027-04-30"])
    await comPessoa(hoje.slice(0, 7), perfil, async (diz) => {
      await diz(hoje, "gastei 37,50 no mercado");
      const r = primeira(await diz(hoje, "e amanhã?")), amanha = addDays(hoje, 1);
      // o dia seguinte de verdade: o mês novo é aberto como o app abre
      await mutate((d) => ops.ensureMonth(d, amanha.slice(0, 7)));
      const depois = await diz(amanha, "quanto dá para gastar hoje?");
      const dia = depois.match(/Para hoje dá \*(R\$ [\d.,]+)\*/)?.[1] ?? null;
      assert.equal(r.match(/dá \*(R\$ [\d.,]+)\*/)?.[1] ?? null, dia, `${nome}, ${hoje}: "${r}" / "${primeira(depois)}"`);
      if (!dia) assert.match(r, /não tem folga/, `${nome}, ${hoje}`);
      if (amanha.endsWith("-01")) { viradas++; assert.match(r, /^Amanhã já é (?:janeiro|fevereiro|março|maio)/, r); }
    });
  assert.equal(viradas, 20);
});

test("a virada do ano: diz que é o previsto de janeiro; sem ganho para o mês novo, não inventa", async () => {
  await comPessoa("2026-12", site, async (diz) => {
    // janeiro: 4.200 - 1.218 - 1.260 = 1.722 em 31 dias
    assert.equal(await diz("2026-12-31", "e amanhã?"), "Amanhã já é janeiro: dá *R$ 55,55* por dia, pelo que está previsto para o mês.");
    // sexta 1/1 e o fim de semana de 2 e 3/1, perguntado na quinta 31/12
    assert.match(primeira(await diz("2026-12-31", "e no fim de semana?")), /^No fim de semana \(02\/01 e 03\/01\) dá \*R\$ 111,1\d\*: R\$ 55,5\d por dia, já no mês de janeiro, pelo que está previsto\.$/);
  });
  const diarista: Perfil = {};
  await comPessoa("2026-12", diarista, async (diz) => {
    await diz("2026-12-31", "recebi 300 da faxina");
    assert.match(await diz("2026-12-31", "e amanhã?"), /^Amanhã já é janeiro, e ainda não tem ganho de janeiro anotado\.\nPara eu dizer quanto ainda dá para gastar, mande quanto você ganha\./);
  });
});

test("o dinheiro que cai amanhã é dito; sem ganho anotado e mês no vermelho, a verdade", async () => {
  await comPessoa("2026-12", { salario: { valor: 3000, dia: 20, recebido: false } }, async (diz) => {
    await diz("2026-12-19", "recebi 100 de um bico");
    assert.match(primeira(await diz("2026-12-19", "e amanhã?")), /^Amanhã dá \*R\$ 2\d\d,\d\d\*, já contando com o salário, que cai amanhã\.$/);
  });
  await comPessoa("2026-12", {}, async (diz) => {
    for (const t of ["e amanhã?", "e no fim de semana?", "e se eu não gastar mais nada hoje?"]) assert.match(await diz("2026-12-12", t), /^Para eu dizer quanto ainda dá para gastar, mande quanto você ganha\./, t);
  });
  await comPessoa("2026-12", { salario: { valor: 1000, dia: 1, recebido: true }, contas: [{ conta: "Aluguel", valor: 1400, dia: 13 }] }, async (diz) => {
    assert.equal(await diz("2026-12-12", "e amanhã?"), "Amanhã não tem folga: este mês está no vermelho, faltam *R$ 400,00* para pagar tudo.\nAmanhã vence o aluguel, R$ 1.400,00.");
    assert.match(await diz("2026-12-12", "e no fim de semana que vem?"), /^No fim de semana \(19\/12 e 20\/12\) não tem folga: este mês está no vermelho/);
  });
});

test("o que não é a pergunta continua igual: gasto, compromisso, conta que vence e \"não gastei nada hoje\"", async () => {
  const { lerDaPraGastar } = await import("../src/lib/daPraGastar");
  const { fold } = await import("../src/lib/text");
  for (const t of ["amanhã", "amanhã vou gastar", "não vou gastar nada amanhã", "o que vence amanhã?", "amanhã eu trabalho?", "e amanhã eu recebo?", "me lembra amanhã", "quanto gastei no fim de semana?", "vou viajar no fim de semana", "não gastei nada hoje", "nada hoje", "quanto vence amanhã?", "e se eu não gastar mais nada esse mês?", "sábado e domingo", "sexta", "sexta eu recebo?", "vou viajar sexta", "quanto gastei no sábado?", "e a sexta passada?"])
    assert.equal(lerDaPraGastar(fold(t))?.vem, undefined, t);
  assert.deepEqual(lerDaPraGastar(fold("quanto dá pra gastar hoje?")), { tipo: "hoje" });
  await comPessoa("2026-12", site, async (diz) => {
    assert.match(await diz("2026-12-12", "o que vence amanhã?"), /^\*Vence amanhã\*\nInternet/);
    assert.match(await diz("2026-12-12", "amanhã vou gastar 200 no mercado"), /previsto/);
  });
});

test("quem lê a mensagem escolhe a frase, e o número de amanhã passa na conferência; um inventado, não", async () => {
  await comPessoa("2026-12", site, async (_diz) => {
    const { runText } = await import("../src/lib/commands");
    const manda = async (t: string) => limpo((await runText(t, { source: "whatsapp", today: "2026-12-12", hora: 12, agora: new Date("2026-12-12T15:30:00Z") })).reply);
    await manda("gastei 79,80 no mercado");
    assert.match(await comClaude({ ...nada, comando: "quanto dá pra gastar amanhã?" }, () => manda("e no dia de amanhã, como que eu fico de grana?")), /^Amanhã dá \*R\$ 86,43\*/);
    assert.match(await comClaude({ ...nada, comando: "quanto dá pra gastar no fim de semana?" }, () => manda("tô pensando em ir pra praia sábado, tenho quanto?")), /^Neste fim de semana ainda dá \*R\$ 92,40\*/);
    const { quadroDaPessoa } = await import("../src/lib/quadro");
    const { readDoc } = await import("../src/lib/store");
    const { datasetOf } = await import("../src/lib/repo");
    const { computeAll } = await import("../src/lib/finance");
    const d = await readDoc(), ds = datasetOf(d);
    assert.match(limpo(quadroDaPessoa(d, ds, computeAll(ds, "2026-12-12"), "2026-12-12")), /\nAmanhã dá R\$ 86,43, se hoje não sair mais nada[^\n]*\. Neste fim de semana ainda dá R\$ 92,40: R\$ 6,30 hoje e R\$ 86,10 amanhã\.\n/);
    assert.match(await comClaude({ ...nada, resposta: "Amanhã dá R$ 86,43, fica tranquila." }, () => manda("e amanhã, banqueiro, como que fica?")), /86,43, fica tranquila/);
    assert.doesNotMatch(await comClaude({ ...nada, resposta: "Amanhã dá R$ 97,15." }, () => manda("e amanhã, banqueiro, como que fica?")), /97,15/);
  });
});
