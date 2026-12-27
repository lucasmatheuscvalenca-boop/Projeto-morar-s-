// O dinheiro que ela já disse para onde vai não aparece como livre (27/12): "a comissão é para a viagem", e a comissão cai.
// A conta que já está no mês não é descontada duas vezes; o resto fica separado até ela gastar com aquilo ou liberar. Pelos
// dois caminhos: com o cérebro (imitado) e só com o app. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "com-dono-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const HOJE = "2026-12-12", MES = "2026-12";
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [] as unknown[], ganhos: [] as unknown[] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada>;
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
/** o cérebro de mentira: devolve `saida`; sem ela, está fora do ar e quem lê é o app */
const cerebro = (saida: Saida | null) => {
  globalThis.fetch = (async () => saida
    ? new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...saida }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { headers: cabeca })
    : new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: 500, headers: cabeca })) as typeof fetch;
};
cerebro(null);
const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
interface Fala { diz: (t: string, saida?: Saida | null, hoje?: string) => Promise<string>; ultima: () => any; ler: () => Promise<any>; muda: (f: (d: any) => void) => Promise<unknown>; livre: (hoje?: string) => Promise<number>; porHoje: (hoje?: string) => Promise<number>; calc: (hoje?: string) => Promise<any> }
let n = 0;
/**
 * Salário de 2.800 já recebido, aluguel de 1.300 e luz de 180 em aberto, meta de guardar 30% (840): livre de 480.
 * `ini` muda o que for preciso.
 */
async function pessoa(fn: (f: Fala) => Promise<void>, ini?: (d: any) => void): Promise<void> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { hojeDoMes, livreDoMes } = await import("../src/lib/diaADia");
  const u = await criarUsuario(`Pessoa ${++n}`, `comdono${n}`, `senha-com-dono-${n}-123`);
  assert.ok(u.usuario, u.erro);
  await comUsuario(u.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3;
      d.months = ["2026-10", "2026-11", MES].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: MES, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [conta(10, "Aluguel", 1300, 15), conta(11, "Luz", 180, 20)];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50, action: 50 };
      ini?.(d);
    });
    let ultima: any;
    const calc = async (hoje = HOJE) => (await getComputed(hoje)).c;
    await fn({
      diz: async (t, saida = null, hoje = HOJE) => { cerebro(saida); try { ultima = await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() }); } finally { cerebro(null); } return String(ultima.reply).replace(/\u00a0/g, " ").replace(/\*/g, ""); },
      ultima: () => ultima, ler: readDoc, muda: (f) => mutate(f as never), calc,
      livre: async (hoje = HOJE) => livreDoMes((await calc(hoje)).overview.atual!).livre,
      porHoje: async (hoje = HOJE) => hojeDoMes((await calc(hoje)).overview.atual!, hoje).limite,
    });
  });
}
/** ela disse para onde vai cada ganho */
const vai = (ganhos: Record<string, string>) => (d: any) => { d.separa = { em: "2026-12-01T12:00:00Z", grupos: [], ganhos: Object.entries(ganhos).map(([nome, para]) => ({ nome, para })) }; };
const acao = (a: Record<string, unknown>) => ({ acoes: [{ tipo: "", descricao: "", valor: null, data: "", mes: "", dia: null, forma: "", banco: "", parcelas: null, no_cartao: false, cartao: "", destino: "", pessoas: null, categoria: "", ...a }] });
const caiu = (valor: number, descricao = "Comissão") => acao({ tipo: "recebimento", descricao, valor, data: HOJE });
const comprou = (descricao: string, valor: number) => acao({ tipo: "gasto", descricao, valor, data: HOJE });

test("1. a comissão é para a viagem: quando cai, não sobe o livre nem o de hoje, e o \"dá pra gastar?\" mostra o separado", async () => {
  for (const comCerebro of [false, true]) await pessoa(async ({ diz, livre, porHoje, ultima }) => {
    await diz("a comissão é para a viagem", comCerebro ? { separa: { dividiu: false, grupos: [], ganhos: [{ nome: "Comissão", para: "viagem" }] } } : null);
    assert.equal(await livre(), 480);
    const dia = await porHoje();
    const r = await diz("recebi 500 de comissão", comCerebro ? caiu(500) : null);
    assert.equal(await livre(), 480);
    assert.equal(await porHoje(), dia);
    assert.match(r, /Separei para a viagem, como você me disse: não entra no livre\. Se quiser usar em outra coisa, mande libera o da viagem\./);
    assert.match(r, /Livre no mês: R\$ 480,00/);
    assert.match(await diz("dá pra gastar?"), /\nSeparado: viagem R\$ 500,00$/m);
    assert.match(ultima().gastar.legenda.replace(/[\u00a0*]/g, (x: string) => (x === "*" ? "" : " ")), /Separado: viagem R\$ 500,00/);
    assert.match(await diz("resumo"), /Separado: viagem R\$ 500,00/);
    assert.match(ultima().whatsapp, /Separado: viagem/);
  });
});

test("2. a comissão é para o aluguel: a conta não muda, e a resposta diz quanto falta dele", async () => {
  for (const comCerebro of [false, true]) await pessoa(async ({ diz, livre }) => {
    const r = await diz("recebi 500 de comissão", comCerebro ? caiu(500) : null);
    // o aluguel já tinha saído do livre: entram os 500 menos os 30% de guardar
    assert.equal(await livre(), 830);
    assert.match(r, /Foi para o aluguel\. Faltam R\$ 800,00 dele\. Ele já tinha saído do livre, por isso o livre sobe\./);
    assert.doesNotMatch(await diz("dá pra gastar?"), /Separado:/);
    // a segunda parte: já soma o que a primeira mandou, e o que passa é livre
    const s = await diz("recebi 900 de comissão", comCerebro ? caiu(900) : null);
    assert.match(s, /Foi para o aluguel, e não falta mais nada dele\. R\$ 100,00 ficam no livre\./);
    assert.match(await diz("recebi 40 de comissão", comCerebro ? caiu(40) : null), /O que você já recebeu cobre o aluguel deste mês, então este dinheiro fica no livre\./);
  }, vai({ Comissão: "aluguel" }));
  await pessoa(async ({ diz, livre }) => {
    await diz("paguei o aluguel");
    assert.match(await diz("recebi 500 de comissão"), /O aluguel deste mês já está pago, então este dinheiro fica no livre\./);
    assert.equal(await livre(), 830);
  }, vai({ Comissão: "aluguel" }));
  await pessoa(async ({ diz }) => assert.match(await diz("recebi 500 de comissão"), /Foi para as contas\. Faltam R\$ 980,00 delas\. Elas já tinham saído do livre/), vai({ Comissão: "contas" }));
});

test("3. o grupo que tem conta no mês: a conta vem primeiro, e o resto fica separado", async () => {
  await pessoa(async ({ diz, livre }) => {
    const r = await diz("recebi 500 de comissão");
    assert.match(r, /R\$ 300,00 vão para as contas da filha deste mês, que já tinham saído do livre\. Os outros R\$ 200,00 eu separei: não entra no livre/);
    assert.match(await diz("dá pra gastar?"), /Separado: filha R\$ 200,00/);
    // 480 - 300 da escola; dos 500, 300 pagam a escola (sem os 30%) e 200 ficam de fora
    assert.equal(await livre(), 390);
  }, (d) => { vai({ Comissão: "filha" })(d); d.recurring.push(conta(12, "Escola da filha", 300, 18)); });
});

const guardadoDoMes = (d: any) => d.months.find((m: any) => m.key === MES).guardado;
test("4. reserva, poupança e guardar: sai inteiro do livre e dos 30%, soma no guardado, e a conta fecha", async () => {
  for (const [para, onde] of [["guardar", "reserva"], ["reserva de emergência", "reserva"], ["poupança", "poupança"]]) for (const comCerebro of [false, true]) await pessoa(async ({ diz, livre, porHoje, calc }) => {
    const dia = await porHoje();
    const r = await diz("recebi 500 de comissão", comCerebro ? caiu(500) : null);
    assert.ok(r.includes(`Guardei na ${onde}, como você me disse. O livre não muda. Se é para valer nos seus 30% deste mês, mande conta nos 30%.`), `${para}: ${r}`);
    const c = await calc(), m = c.overview.atual;
    assert.deepEqual([await livre(), await porHoje(), m.guardadoPrevisto, m.guardado ?? 0, c.overview.totalGuardado], [480, dia, 840, 0, 500], para);
    // 3.300 = 1.480 de contas + 840 dos 30% do salário + 500 na reserva + 480 livre
    assert.equal(m.ganhos, m.contas + m.guardadoPrevisto + m.guardouPorFora + 480, para);
    assert.match(await diz("resumo"), /Guardado por fora dos 30%: R\$ 500,00/);
    const g = await diz("quanto já guardei?");
    assert.match(g, /R\$ 0,00 de R\$ 840,00 \(0%\)\nGuardado por fora dos 30%: R\$ 500,00/);
    assert.match(g, /somando os meses: R\$ 500,00/);
    assert.doesNotMatch(await diz("dá pra gastar?"), /Separado:/);
  }, vai({ Comissão: para }));
});
test("4. o \"guardei 500\" que ela manda depois é o mesmo dinheiro, uma vez só; também quando caiu em duas vezes", async () => {
  await pessoa(async ({ diz, livre, ler }) => {
    await diz("recebi 500 de comissão");
    assert.match(await diz("guardei 500"), /já estão no guardado: contei quando a comissão caiu, e não somei de novo/);
    assert.equal(guardadoDoMes(await ler()), null);
    assert.equal(await livre(), 480);
    await diz("guardei 500");
    assert.equal(guardadoDoMes(await ler()), 500);
  }, vai({ Comissão: "reserva" }));
  await pessoa(async ({ diz, ler }) => {
    await diz("recebi 200 de comissão");
    await diz("recebi 300 de comissão");
    assert.match(await diz("guardei 500"), /já estão no guardado/);
    assert.equal(guardadoDoMes(await ler()), null);
  }, vai({ Comissão: "reserva" }));
});
test("4. \"conta nos 30%\": passa a valer para a meta do mês, e o desfazer volta", async () => {
  for (const comCerebro of [false, true]) await pessoa(async ({ diz, livre, ler, calc }) => {
    assert.match(await diz("conta nos 30%"), /Não tenho nada guardado por fora dos 30% neste mês/);
    await diz("recebi 500 de comissão");
    const r = await diz(comCerebro ? "esses da comissão podem valer pra minha meta" : "conta nos 30%", comCerebro ? { comando: "conta nos 30%" } : null);
    assert.match(r, /R\$ 500,00 agora contam nos seus 30% deste mês\. Guardado: R\$ 500,00 de R\$ 990,00\. O livre sobe, porque essa parte já estava fora dele\./);
    const c = await calc();
    assert.deepEqual([await livre(), guardadoDoMes(await ler()), c.overview.totalGuardado, c.overview.atual.guardouPorFora ?? 0], [830, 500, 500, 0]);
    assert.match(await diz("guardei 500"), /já estão no guardado/);
    await diz("desfazer"); // só a conversa de "já estão no guardado" não tem o que desfazer: volta o pedido
    assert.deepEqual([await livre(), guardadoDoMes(await ler())], [480, null]);
  }, vai({ Comissão: "reserva" }));
});
test("4. \"tirei 100 da reserva\" e \"libera o da reserva\" devolvem ao livre", async () => {
  await pessoa(async ({ diz, livre, calc }) => {
    await diz("guardei 50");
    await diz("recebi 500 de comissão");
    assert.match(await diz("tirei 100 da reserva"), /Tirei do guardado: R\$ 100,00\. Restam R\$ 450,00 guardados/);
    assert.equal(await livre(), 580);
    assert.match(await diz("libera o da reserva"), /R\$ 400,00 saíram da reserva e voltaram para o livre/);
    assert.deepEqual([await livre(), (await calc()).overview.totalGuardado], [980, 50]);
    await diz("desfazer");
    assert.equal(await livre(), 580);
    // passa do que foi por fora: o resto sai do guardado de sempre
    assert.match(await diz("tirei 430 da reserva"), /Tirei do guardado: R\$ 430,00\. Restam R\$ 20,00 guardados/);
    await diz("desfazer");
    assert.deepEqual([await livre(), (await calc()).overview.totalGuardado], [580, 450]);
  }, vai({ Comissão: "reserva" }));
});
test("4. a meta dela: soma na meta, o gasto com aquilo sai de lá, e desfazer ou apagar devolve", async () => {
  await pessoa(async ({ diz, livre, ler, calc }) => {
    const atual = async () => (await ler()).metas[0].atual;
    assert.match(await diz("recebi 500 de comissão"), /Guardei na meta Viagem, como você me disse: agora R\$ 700,00 de R\$ 3\.000,00\. O livre não muda\./);
    assert.deepEqual([await livre(), await atual(), (await calc()).overview.atual.guardadoPrevisto], [480, 700, 840]);
    assert.match(await diz("gastei 300 na viagem"), /R\$ 300,00 saíram da meta Viagem: agora R\$ 400,00 de R\$ 3\.000,00\. O livre não muda\./);
    assert.deepEqual([await livre(), await atual()], [480, 400]);
    await diz("corrige a viagem para 250");
    assert.deepEqual([await livre(), await atual()], [480, 450]);
    await diz("apaga a viagem");
    assert.deepEqual([await livre(), await atual()], [480, 700]);
    await diz("corrige a comissão para 400");
    assert.deepEqual([await livre(), await atual()], [480, 600]);
    await diz("desfazer");
    assert.deepEqual([await livre(), await atual()], [480, 700]);
    await diz("apaga a comissão");
    assert.deepEqual([await livre(), await atual(), (await ler()).incomes.length], [480, 200, 1]);
    await diz("desfazer");
    assert.match(await diz("libera 100 do da viagem"), /R\$ 100,00 saíram da meta Viagem e voltaram para o livre/);
    assert.deepEqual([await livre(), await atual()], [580, 600]);
  }, (d) => { vai({ Comissão: "viagem" })(d); d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, atual: 200, prazo: "2027-12" }]; });
});
test("4. o que vai cair já nasce para a reserva; a conferência com o banco e o mês seguinte sabem que saiu da conta", async () => {
  await pessoa(async ({ diz, livre, calc, ler }) => {
    const { saldoPeloAnotado } = await import("../src/lib/saldo");
    const antes = saldoPeloAnotado(await ler(), await calc());
    assert.match(await diz("vou receber 500 de comissão dia 20"), /Quando cair, eu guardo na reserva, como você me disse: não conta no livre\./);
    assert.equal((await calc()).overview.totalGuardado, 0);
    assert.equal(await livre(), 480);
    await diz("recebi 500 de comissão");
    assert.deepEqual([await livre(), (await calc()).overview.totalGuardado], [480, 500]);
    assert.equal(saldoPeloAnotado(await ler(), await calc()), antes);
    assert.equal((await calc("2027-01-10")).overview.totalGuardado, 500);
  }, vai({ Comissão: "reserva" }));
});

test("5. o separado não paga os 30% de guardar: o previsto de guardar é o mesmo", async () => {
  await pessoa(async ({ diz, calc }) => {
    await diz("recebi 500 de comissão");
    assert.equal((await calc()).overview.atual.guardadoPrevisto, 840);
  }, vai({ Comissão: "viagem" }));
});

test("6. gastou com aquilo: sai do separado primeiro, e só o que passa sai do livre", async () => {
  for (const comCerebro of [false, true]) await pessoa(async ({ diz, livre, porHoje }) => {
    await diz("recebi 500 de comissão");
    const dia = await porHoje();
    const r = await diz("gastei 300 na viagem", comCerebro ? comprou("Viagem", 300) : null);
    assert.match(r, /Saiu do separado da viagem: restam R\$ 200,00\. O livre não muda\./);
    assert.equal(await livre(), 480);
    assert.equal(await porHoje(), dia);
    const s = await diz("gastei 300 no hotel", comCerebro ? comprou("Hotel", 300) : null);
    assert.match(s, /R\$ 200,00 saíram do separado da viagem, que acabou\. Os outros R\$ 100,00 saem do livre\./);
    assert.equal(await livre(), 380);
    assert.doesNotMatch(await diz("dá pra gastar?"), /Separado:/);
    // acabou: o próximo é um gasto como outro qualquer
    assert.doesNotMatch(await diz("gastei 50 na viagem", comCerebro ? comprou("Viagem", 50) : null), /separado/);
    assert.equal(await livre(), 330);
  }, vai({ Comissão: "viagem" }));
  // o mercado não é da viagem; "paguei" também sai de lá
  await pessoa(async ({ diz, livre }) => {
    await diz("recebi 500 de comissão");
    assert.doesNotMatch(await diz("gastei 50 no mercado"), /separado/);
    assert.equal(await livre(), 430);
    assert.match(await diz("paguei 100 da viagem"), /Saiu do separado da viagem: restam R\$ 400,00/);
    assert.equal(await livre(), 430);
  }, vai({ Comissão: "viagem" }));
});

test("6. corrigir o valor, e o gasto que ainda vai acontecer, também saem do separado", async () => {
  await pessoa(async ({ diz, livre, porHoje }) => {
    await diz("recebi 500 de comissão");
    const dia = await porHoje();
    await diz("gastei 300 na viagem");
    assert.match(await diz("não, foi 400"), /Saiu do separado da viagem: restam R\$ 100,00/);
    assert.equal(await livre(), 480);
    assert.match(await diz("corrige a viagem para 600"), /R\$ 500,00 saíram do separado da viagem, que acabou\. Os outros R\$ 100,00 saem do livre/);
    assert.equal(await livre(), 380);
    await diz("corrige a viagem para 250");
    assert.equal(await livre(), 480);
    assert.equal(await porHoje(), dia);
    assert.match(await diz("quanto gastei hoje?"), /Viagem: R\$ 250,00 \(do separado\)[\s\S]*R\$ 250,00 vieram do que você tinha separado: não contam no de hoje\./);
    // "sexta vou gastar 200 na viagem": já sai do separado, e no dia não conta de novo
    assert.match(await diz("sexta vou gastar 200 na viagem"), /Saiu do separado da viagem: restam R\$ 50,00/);
    assert.equal(await livre(), 480);
    await diz("paguei viagem");
    assert.equal(await livre(), 480);
    assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 50,00/);
  }, vai({ Comissão: "viagem" }));
});

test("7. \"posso gastar 300 na viagem?\" olha o separado", async () => {
  for (const comCerebro of [false, true]) await pessoa(async ({ diz, livre }) => {
    await diz("recebi 500 de comissão");
    assert.match(await diz("posso gastar 300 na viagem?", comCerebro ? acao({ tipo: "posso_gastar", descricao: "Viagem", valor: 300 }) : null), /Dá sim\. Você separou R\$ 500,00 para a viagem: ficam R\$ 200,00, e o seu livre não muda\./);
    assert.equal(await livre(), 480);
  }, vai({ Comissão: "viagem" }));
});

test("8. cai em partes, e de duas fontes: soma no mesmo dono, e cada dono tem o seu", async () => {
  await pessoa(async ({ diz, livre }) => {
    await diz("recebi 200 de comissão");
    assert.match(await diz("recebi 300 de comissão"), /já são R\$ 500,00, fora do livre/);
    await diz("recebi 150 do freela");
    await diz("recebi 80 da rifa");
    assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 650,00 · filha R\$ 80,00/);
    assert.equal(await livre(), 480);
  }, vai({ Comissão: "viagem", Freela: "viagem", Rifa: "filha" }));
  // o de todo mês nasce separado, e o mês seguinte também
  await pessoa(async ({ diz, livre }) => {
    assert.match(await diz("recebo 400 de freela todo mês dia 20"), /Quando cair, eu separo para a viagem, como você me disse: não conta no livre\./);
    assert.equal(await livre(), 480);
    assert.match(await diz("quanto já tenho comprometido mês que vem?"), /e R\$ 400,00 que você já disse para onde vão, ficam/);
  }, vai({ Freela: "viagem" }));
  // a comissão que já estava prevista, em duas partes
  await pessoa(async ({ diz, livre, ler }) => {
    assert.match(await diz("vou receber 500 de comissão dia 20"), /Quando cair, eu separo para a viagem, como você me disse: não conta no livre\./);
    assert.equal(await livre(), 480);
    assert.doesNotMatch(await diz("dá pra gastar?"), /Separado:/);
    await diz("recebi 200 de comissão");
    assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 200,00/);
    await diz("recebi 300 de comissão");
    assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 500,00/);
    assert.equal((await ler()).incomes.filter((i: any) => i.dono).length, 1);
    assert.equal(await livre(), 480);
  }, vai({ Comissão: "viagem" }));
});

test("9. \"libera o da viagem\" e \"usa 100 do da viagem\" devolvem ao livre, com volta", async () => {
  for (const frase of ["libera o da viagem", "usa o da viagem", "pode usar o dinheiro da viagem", "libera o separado da viagem", "Libera o da viagem."]) await pessoa(async ({ diz, livre }) => {
    await diz("recebi 500 de comissão");
    assert.match(await diz(frase), /Pronto: R\$ 500,00 voltaram para o livre\. Não há mais nada separado para a viagem\./, frase);
    assert.equal(await livre(), 980, frase);
    await diz("desfazer");
    assert.equal(await livre(), 480, frase);
  }, vai({ Comissão: "viagem" }));
  await pessoa(async ({ diz, livre, ler }) => {
    await diz("recebi 300 de comissão");
    await diz("recebi 200 de comissão");
    assert.match(await diz("usa 250 do da viagem", { comando: "libera 250 do da viagem" }), /R\$ 250,00 voltaram para o livre\. Continuam separados R\$ 250,00 para a viagem\./);
    assert.equal(await livre(), 730);
    assert.match(await diz("libera 900 da viagem"), /R\$ 250,00 voltaram para o livre\. Só havia isso da viagem\./);
    assert.equal(await livre(), 980);
    assert.match(await diz("libera o da viagem"), /Não tenho nada separado para a viagem\./);
    assert.match(await diz("libera o da reserva"), /O da reserva fica no guardado\. Para usar, mande tirei e o valor\./);
    // nenhum gasto inventado no caminho
    assert.equal((await ler()).bills.length, 0);
  }, vai({ Comissão: "viagem" }));
});
test("9. o que parece \"usa o da viagem\" e não é continua como era", async () => {
  const { lerLiberar } = await import("../src/lib/donoConversa");
  for (const t of ["usei 100 da gasolina", "usei o cartão da Ana", "usa o app", "posso usar o dinheiro da viagem?", "gastei 100 na viagem", "libera a Ana", "tira 100 da reserva", "uso 100 de gasolina", "devolve 50 para o João", "libera 50 para o João", "usa 100 da gasolina"]) assert.equal(lerLiberar(t), null, t);
  for (const t of ["libera 100 da viagem", "libera 100 do da viagem", "pode usar 100 do dinheiro da viagem", "usa 100 do que está separado para a viagem", "usa 100 do que eu separei pra viagem", "libera o dinheiro da viagem de volta pro livre"]) assert.ok(lerLiberar(t)?.de === "viagem" && [100, null].includes(lerLiberar(t)!.valor), t);
});

test("10. no mês seguinte o separado continua, sem virar sobra; gastar lá não mexe no livre de lá", async () => {
  const JAN = "2027-01-10";
  const roda = async (para: Record<string, string>, fala: (f: Fala) => Promise<void>) => pessoa(fala, (d) => { vai(para)(d); });
  let semNada = 0;
  await roda({}, async ({ livre, muda }) => { await muda((d) => d.incomes.push({ id: 40, month: "2027-01", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 })); semNada = await livre(JAN); });
  await roda({ Comissão: "viagem" }, async ({ diz, livre, muda }) => {
    await muda((d) => d.incomes.push({ id: 40, month: "2027-01", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }));
    await diz("recebi 500 de comissão");
    assert.equal(await livre(JAN), semNada);
    assert.match(await diz("dá pra gastar?", null, JAN), /Separado: viagem R\$ 500,00/);
    assert.match(await diz("gastei 300 na viagem", null, JAN), /restam R\$ 200,00/);
    assert.equal(await livre(JAN), semNada);
    await diz("libera o da viagem", null, JAN);
    assert.equal(await livre(JAN), semNada + 200);
    // dezembro não muda com o que ela fez em janeiro
    assert.equal(await livre(), 480);
  });
});

test("11. desfazer e apagar: o separado acompanha o ganho e o gasto", async () => {
  await pessoa(async ({ diz, livre, ler }) => {
    await diz("recebi 500 de comissão");
    await diz("gastei 300 na viagem");
    await diz("desfazer");
    assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 500,00/);
    await diz("gastei 300 na viagem");
    await diz("apaga a viagem");
    assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 500,00/);
    await diz("gastei 300 na viagem");
    // o ganho foi apagado: não há mais de onde sair, e o gasto pesa no livre
    const { ops } = await import("../src/lib/repo");
    const { mutate } = await import("../src/lib/store");
    await mutate((d: any) => { ops.deleteIncome(d, d.incomes.find((i: any) => i.dono).id); });
    assert.equal(await livre(), 180);
    assert.doesNotMatch(await diz("dá pra gastar?"), /Separado:/);
    assert.equal((await ler()).incomes.length, 1);
  }, vai({ Comissão: "viagem" }));
});

test("12. a cópia de segurança vai e volta com o mesmo livre e o mesmo separado", async () => {
  await pessoa(async ({ diz, livre, ler, muda }) => {
    await diz("recebi 500 de comissão");
    await diz("gastei 120 na viagem");
    await diz("libera 80 da viagem");
    const { docToBackup, docFromBackup, validarBackup } = await import("../src/lib/backup");
    const antes = await ler(), l = await livre(), t = await diz("dá pra gastar?");
    const volta = docFromBackup(validarBackup(JSON.parse(JSON.stringify(docToBackup(antes)))), antes);
    await muda((d) => { d.incomes = []; d.bills = []; });
    await muda((d) => { Object.assign(d, volta); });
    assert.equal(await livre(), l);
    assert.equal(l, 560);
    assert.match(t, /Separado: viagem R\$ 300,00/);
    assert.equal(await diz("dá pra gastar?"), t);
  }, vai({ Comissão: "viagem" }));
});

test("13. o que já estava anotado antes não muda de número, mesmo com o destino contado", async () => {
  await pessoa(async ({ diz, livre }) => {
    assert.equal(await livre(), 830);
    await diz("a comissão é para a viagem");
    assert.equal(await livre(), 830);
    assert.doesNotMatch(await diz("dá pra gastar?"), /Separado:/);
    // a gasto com a viagem também segue como era
    assert.doesNotMatch(await diz("gastei 100 na viagem"), /separado/);
    assert.equal(await livre(), 730);
  }, (d) => d.incomes.push({ id: 2, month: MES, descricao: "Comissão", tipo: "Outro", valorSistema: null, ganhoManual: 500, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 2, dia: 8 }));
});

test("14. a compra no cartão sai do separado no mês em que a fatura vence", async () => {
  await pessoa(async ({ diz, livre, calc }) => {
    await diz("recebi 500 de comissão");
    const jan = (await calc()).months.find((m: any) => m.key === "2027-01")?.restantePrevisto;
    assert.match(await diz("gastei 300 na viagem no cartão"), /Saiu do separado da viagem: restam R\$ 200,00/);
    assert.equal(await livre(), 480);
    assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 200,00/);
    assert.equal((await calc()).months.find((m: any) => m.key === "2027-01")?.restantePrevisto, jan);
  }, (d) => { vai({ Comissão: "viagem" })(d); d.settings.cartao = { nome: "Nubank", fechamento: 10, vencimento: 17 }; });
});

test("15. dois destinos juntos: nas contas do mês, é o caso do aluguel; senão, um valor só com o nome dos dois", async () => {
  await pessoa(async ({ diz, livre }) => {
    assert.match(await diz("recebi 500 de comissão"), /Separei para mercado e gasolina, como você me disse: não entra no livre\. .*mande libera o do mercado e gasolina\./);
    assert.equal(await livre(), 480);
    assert.match(await diz("gastei 80 no mercado"), /Saiu do separado do mercado e gasolina: restam R\$ 420,00\. O livre não muda\./);
    assert.match(await diz("gastei 100 de gasolina"), /restam R\$ 320,00/);
    assert.doesNotMatch(await diz("gastei 30 na farmácia"), /separado/);
    assert.equal(await livre(), 450);
    assert.match(await diz("dá pra gastar?"), /Separado: mercado e gasolina R\$ 320,00/);
    assert.match(await diz("libera o do mercado e gasolina"), /R\$ 320,00 voltaram para o livre/);
  }, vai({ Comissão: "mercado e gasolina" }));
  await pessoa(async ({ diz, livre }) => {
    assert.match(await diz("recebi 500 de comissão"), /Foi para aluguel e luz\. Faltam R\$ 980,00 deles\. Eles já tinham saído do livre, por isso o livre sobe\./);
    assert.equal(await livre(), 830);
    assert.doesNotMatch(await diz("dá pra gastar?"), /Separado:/);
  }, vai({ Comissão: "o aluguel e a luz" }));
});
test("15. \"para mim\" é o próprio livre: segue como era", async () => {
  await pessoa(async ({ diz, livre }) => {
    assert.match(await diz("recebi 100 do freela"), /Você me disse que esse vai para: mim\./);
    assert.equal(await livre(), 550);
  }, vai({ Freela: "mim" }));
});

test("16. o cérebro vê o separado no quadro, e a frase \"libera o da viagem\" só vai para quem tem", async () => {
  const { quadroDaPessoa } = await import("../src/lib/quadro");
  const { datasetOf } = await import("../src/lib/repo");
  await pessoa(async ({ diz, ler, calc }) => {
    const q = async () => { const d = await ler(); return quadroDaPessoa(d, datasetOf(d), await calc(), HOJE).replace(/\u00a0/g, " "); };
    assert.doesNotMatch(await q(), /Separado por ela/);
    await diz("recebi 500 de comissão");
    assert.match(await q(), /Separado por ela, já fora do livre: viagem R\$ 500,00\..*libera o da viagem/);
    assert.match(await diz("aquele dinheiro da viagem, quero usar no mês mesmo", { comando: "libera o da viagem" }), /R\$ 500,00 voltaram para o livre/);
  }, vai({ Comissão: "viagem" }));
});

test("17. a compra maior que o separado usa o que está separado e pede só o resto do livre", async () => {
  for (const comCerebro of [false, true]) await pessoa(async ({ diz, livre, ultima }) => {
    await diz("recebi 500 de comissão");
    const r = await diz("posso gastar 700 na viagem?", comCerebro ? acao({ tipo: "posso_gastar", descricao: "Viagem", valor: 700 }) : null);
    assert.match(r, /Contei os R\$ 500,00 que você separou \(viagem\): faltam R\$ 200,00 dos R\$ 700,00\./);
    // o veredito é o mesmo de uma compra de 200
    const veredito = (t: string) => t.split("\n")[0];
    assert.equal(veredito(r), veredito(await diz("posso gastar 200 num tênis?")));
    // sem dizer com o quê, o separado não entra na conta
    const semNome = await diz("posso gastar 700?", comCerebro ? acao({ tipo: "posso_gastar", descricao: "", valor: 700 }) : null);
    assert.doesNotMatch(semNome, /separou|Contei os/);
    assert.doesNotMatch(await diz("posso gastar 400?"), /separou/);
    assert.equal(await livre(), 480);
    assert.ok(ultima());
  }, vai({ Comissão: "viagem" }));
});

const EXTRATO = ["02/12 SUPERMERCADO BOM -60,00", "08/12 COMISSAO +500,00", "09/12 HOTEL BEIRA MAR -300,00", "10/12 PADARIA CENTRAL -12,00"].join("\n");
test("18. pelo extrato, a mesma comissão dá o mesmo livre da conversa, e o aviso diz o que foi separado", async () => {
  const receber = (d: any) => { vai({ Comissão: "viagem" })(d); d.settings.recebe = "variavel"; };
  let naConversa = 0;
  await pessoa(async ({ diz, livre }) => {
    for (const t of ["recebi 500 de comissão", "gastei 60 no supermercado", "gastei 300 no hotel", "gastei 12 na padaria"]) await diz(t);
    naConversa = await livre();
    assert.equal(naConversa, 408);
  }, receber);
  await pessoa(async ({ diz, livre, ler }) => {
    const r = await diz(EXTRATO);
    assert.equal(await livre(), naConversa, r);
    assert.match(r, /Do que você já me disse para onde vai:\n• Comissao: separei R\$ 500,00 para a viagem, fora do livre\./i);
    assert.match(r, /• Hotel Beira Mar \(R\$ 300,00\): saiu do separado da viagem: restam R\$ 200,00\. O livre não muda\./i);
    assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 200,00/);
    // o mesmo extrato outra vez não separa de novo
    await diz(EXTRATO);
    assert.equal(await livre(), naConversa);
    assert.equal((await ler()).incomes.filter((i: any) => i.dono).length, 1);
  }, receber);
});

test("19. pela tela, a mesma comissão dá o mesmo livre da conversa; a que já estava anotada não muda", async () => {
  const { todayISO, monthKeyOf, monthFirst } = await import("../src/lib/dates");
  const hoje = todayISO(), mes = monthKeyOf(hoje);
  const a = await import("../src/app/actions");
  const toca = async (f: (x: FormData) => Promise<unknown>, campos: Record<string, string>) => {
    const x = new FormData();
    for (const [k, v] of Object.entries(campos)) x.set(k, v);
    // fora do Next não há tela para atualizar: a gravação já foi feita
    await f(x).catch((e) => { if (!/revalidatePath|static generation|incrementalCache/i.test(String(e))) throw e; });
  };
  const deHoje = (d: any) => {
    vai({ Comissão: "viagem", Freela: "reserva" })(d);
    d.months = [{ key: mes, guardado: null }];
    d.incomes[0].month = mes;
    for (const r of d.recurring) r.inicio = monthFirst(mes);
  };
  const ganho = { month: mes, descricao: "Comissão", tipo: "Outro", ganhoManual: "500", status: "Recebido" };
  await pessoa(async ({ livre, ler, calc, diz }) => {
    const l = await livre(hoje);
    await toca(a.saveIncomeAction, ganho);
    assert.equal(await livre(hoje), l);
    await toca(a.addBillAction, { month: mes, conta: "Hotel", valor: "300", pago: "on", data: hoje });
    assert.equal(await livre(hoje), l);
    const { separados } = await import("../src/lib/dinheiroComDono");
    assert.deepEqual(separados(await calc(hoje)), [{ para: "viagem", valor: 200 }]);
    // o gasto diz de onde saiu, para a tela mostrar
    assert.deepEqual((await calc(hoje)).overview.atual.avulsas.find((b: any) => b.conta === "Hotel").doDono, { para: "viagem", valor: 300 });
    // corrigir o gasto pela tela refaz a conta
    const hotel = (await ler()).bills.find((b: any) => b.conta === "Hotel");
    await toca(a.saveBillAction, { id: String(hotel.id), conta: "Hotel", valor: "450", pago: "on", dia: String(hotel.dia) });
    assert.equal(await livre(hoje), l);
    // a pendente entra fora do livre, e o botão "recebi" guarda na reserva
    await toca(a.saveIncomeAction, { ...ganho, descricao: "Freela", ganhoManual: "200", status: "Pendente" });
    assert.equal(await livre(hoje), l);
    await toca(a.receiveIncomeAction, { id: String((await ler()).incomes.find((i: any) => i.descricao === "Freela").id) });
    assert.deepEqual([await livre(hoje), (await calc(hoje)).overview.totalGuardado], [l, 200]);
    await diz("desfazer", null, hoje);
    assert.deepEqual([await livre(hoje), (await calc(hoje)).overview.totalGuardado], [l, 0]);
  }, deHoje);
  // anotada antes da mudança: corrigir o texto ou o valor dela não a tira do livre
  await pessoa(async ({ livre, ler }) => {
    const l = await livre(hoje);
    await toca(a.saveIncomeAction, { ...ganho, id: "2", ganhoManual: "600" });
    assert.equal(await livre(hoje), l + 70);
    assert.equal((await ler()).incomes.find((i: any) => i.id === 2).dono, undefined);
  }, (d) => { deHoje(d); d.incomes.push({ id: 2, month: mes, descricao: "Comissão", tipo: "Outro", valorSistema: null, ganhoManual: 500, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 2, dia: null }); });
});

test("20. a cópia de segurança leva a reserva e a meta, e o extrato de um ano não separa os meses que passaram", async () => {
  await pessoa(async ({ diz, livre, ler, muda, calc }) => {
    await diz("recebi 500 de comissão");
    await diz("tirei 100 da reserva");
    const { docToBackup, docFromBackup, validarBackup } = await import("../src/lib/backup");
    const antes = await ler(), l = await livre();
    const volta = docFromBackup(validarBackup(JSON.parse(JSON.stringify(docToBackup(antes)))), antes);
    await muda((d) => { d.incomes = []; Object.assign(d, volta); });
    assert.deepEqual([await livre(), l, (await calc()).overview.totalGuardado], [580, 580, 400]);
  }, vai({ Comissão: "reserva" }));
  await pessoa(async ({ muda, ler }) => {
    const { mesmaRegra } = await import("../src/lib/donoConversa");
    const { ops } = await import("../src/lib/repo");
    const nov = { descricao: "Comissão", tipo: "Outro", valorSistema: null, ganhoManual: 500, status: "Recebido", valorRecebido: null, obs: null };
    await muda((d) => { assert.equal(mesmaRegra(d, HOJE, ops.addIncome(d, { month: "2026-11", ...nov } as never)), ""); });
    assert.equal((await ler()).incomes.at(-1).dono, undefined);
  }, vai({ Comissão: "viagem" }));
});
