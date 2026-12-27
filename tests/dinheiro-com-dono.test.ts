// O dinheiro que ela já disse para onde vai não aparece como livre (27/12): "a comissão é para a viagem", e a comissão cai.
// A conta que já está no mês não é descontada duas vezes; o resto fica separado até ela gastar com aquilo ou liberar. Pelos
// dois caminhos: com o cérebro (imitado) e só com o app. Pessoas e valores inventados.
import { after, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "com-dono-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
// as telas importam o próprio CSS: fora do Next, ele não importa aqui
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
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
const acao = (a: Record<string, unknown>) => ({ acoes: [{ tipo: "", descricao: "", valor: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...a }] });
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
    await diz("apaga a comissão");
    assert.deepEqual([await livre(), await atual(), (await ler()).incomes.length], [480, 200, 1]);
    await diz("desfazer");
    assert.match(await diz("libera 100 do da viagem"), /R\$ 100,00 saíram da meta Viagem e voltaram para o livre/);
    assert.deepEqual([await livre(), await atual()], [580, 600]);
    await diz("desfazer");
    // o valor corrigido também muda lá, e volta
    await diz("apaga a comissão");
    await diz("recebi 500 de comissão");
    assert.match(await diz("era 400"), /Corrigi o ganho/);
    assert.deepEqual([await livre(), await atual()], [480, 600]);
    await diz("desfazer");
    assert.deepEqual([await livre(), await atual()], [480, 700]);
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

const EXTRATO = ["Extrato da conta Banco Teste, de 1 a 10 de dezembro", "02/12/2026 Supermercado Bom -60,00", "08/12/2026 Comissao +500,00", "09/12/2026 Hotel Beira Mar -300,00", "10/12/2026 Padaria Central -12,00", "10/12/2026 Farmacia Central -10,00", "11/12/2026 Cafe da Esquina -6,00"].join("\n");
test("18. pelo extrato, a mesma comissão dá o mesmo livre da conversa, e o aviso diz o que foi separado", async () => {
  const receber = (d: any) => { vai({ Comissão: "viagem" })(d); d.settings.recebe = "variavel"; };
  let naConversa = 0;
  await pessoa(async ({ diz, livre }) => {
    for (const t of ["recebi 500 de comissão", "gastei 60 no supermercado", "gastei 300 no hotel", "gastei 12 na padaria", "gastei 10 na farmácia", "gastei 6 no café"]) await diz(t);
    naConversa = await livre();
    assert.equal(naConversa, 392);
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

const DONOS: [string, any][] = [["viagem", { para: "viagem", separa: true }], ["reserva", { para: "reserva", separa: true, guardado: 0 }]];
const comissao = (status: string, dono: any, valor = 500, month = MES) => ({ id: 9, month, descricao: "Comissão", tipo: "Outro", valorSistema: null, ganhoManual: valor, status, valorRecebido: null, obs: null, auto: false, ordem: 9, dia: status === "Recebido" ? 11 : 18, dono });
/** o "Hoje dá para gastar" da tela: com o aperto, até o próximo dinheiro cair */
const hojeDaTela = async (calc: (h?: string) => Promise<any>, doc: any) => {
  const { apertoDoMes } = await import("../src/lib/projecao"), { hojeDoMes } = await import("../src/lib/diaADia");
  const c = await calc(), m = c.overview.atual, a = apertoDoMes(c, m, doc, HOJE);
  return { hoje: hojeDoMes(m, HOJE, undefined, a).limite, disponivel: a?.disponivel ?? null, dias: a?.dias ?? null };
};
test("21. o dinheiro com dono não muda o \"Hoje dá para gastar\": nem a receber, nem quando cai", async () => {
  const metade = (d: any) => { d.incomes[0].ganhoManual = 1400; d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Vale", dia: 20, status: "Pendente" }); };
  // com o que sobrou de novembro na conta, não aperta: o livre pelos 20 dias que faltam
  const folga = (d: any) => { d.incomes.push({ ...d.incomes[0], id: 2, month: "2026-11" }); };
  for (const jeito of [() => {}, folga, metade]) {
    let sem: any;
    await pessoa(async ({ calc, ler }) => { sem = await hojeDaTela(calc, await ler()); }, jeito);
    // tudo recebido e o próximo salário só em 5/1: os 480 duram 24 dias
    if (jeito === folga) assert.deepEqual(sem, { hoje: 24, disponivel: null, dias: null });
    else if (jeito !== metade) assert.deepEqual(sem, { hoje: 20, disponivel: 480, dias: 24 });
    for (const [nome, dono] of DONOS) for (const status of ["Pendente", "Recebido"])
      await pessoa(async ({ calc, ler }) => assert.deepEqual(await hojeDaTela(calc, await ler()), sem, `${nome} ${status}`), (d) => { jeito(d); d.incomes.push(comissao(status, { ...dono })); });
  }
});

test("22. as outras contas que dividem pelo que entra também deixam o dinheiro com dono de fora", async () => {
  // quanto falta ganhar: o que ela separou não paga as contas
  const contas1480 = 1480 / 0.7;
  await pessoa(async ({ calc, diz }) => {
    const m = (await calc()).overview.atual;
    assert.equal(Math.round(m.precisoGanhar * 100), Math.round((contas1480 + 500) * 100));
    assert.equal(m.metaBatida, true);
    await diz("gastei 300 na viagem");
    assert.equal(Math.round((await calc()).overview.atual.precisoGanhar * 100), Math.round((contas1480 + 500) * 100));
  }, (d) => { vai({ Comissão: "viagem" })(d); d.incomes.push(comissao("Recebido", { ...DONOS[0][1] })); });
  await pessoa(async ({ calc }) => {
    const m = (await calc()).overview.atual;
    // 1.900 + 500 da viagem não pagam 1.480 e os 30%: faltam 214,29, mesmo com 2.400 entrando
    assert.equal(m.metaBatida, false);
    assert.equal(Math.round((m.precisoGanhar - m.ganhos) * 100), 21429);
  }, (d) => { d.incomes[0].ganhoManual = 1900; d.incomes.push(comissao("Recebido", { ...DONOS[0][1] })); });
  // a média do Plano (os meses que fecharam) é o que dá para contar nos próximos
  await pessoa(async ({ calc, ler }) => {
    const { computePlano } = await import("../src/lib/plano"), { datasetOf } = await import("../src/lib/repo");
    const p = computePlano(datasetOf(await ler()), await calc());
    assert.equal(p.meses[0].entraMedia, 3000);
  }, (d) => { d.incomes.push({ ...d.incomes[0], id: 2, month: "2026-10", tipo: "Outro", ganhoManual: 3000 }, { ...d.incomes[0], id: 3, month: "2026-11", tipo: "Outro", ganhoManual: 3000 }, comissao("Recebido", { ...DONOS[0][1] }, 1000, "2026-11")); });
  // "quero guardar 280 por mês" é 10% dos 2.800, não 9% dos 3.300
  await pessoa(async ({ diz, calc }) => {
    assert.match(await diz("quero guardar 280 por mês"), /10%/);
    assert.equal((await calc()).overview.atual.guardadoPrevisto, 280);
  }, (d) => { d.incomes.push(comissao("Recebido", { ...DONOS[0][1] })); });
  // o que já tem destino: 1.480 de contas e 500 da viagem, de 3.300
  await pessoa(async ({ diz }) => assert.match(await diz("quanto já está comprometido em dezembro?"), /\(60% do que entra já tem destino\)/), (d) => { d.incomes.push(comissao("Recebido", { ...DONOS[0][1] })); });
});

test("23. a folha do \"Hoje\" só diz que o livre conta com dinheiro que não entrou quando ele conta mesmo", async () => {
  const { MesView } = await import("../src/components/MesView");
  // o texto da tela inteira, também o das folhas que abrem no toque
  const textos = (x: any): string => (x == null || typeof x === "boolean" ? "" : typeof x === "string" || typeof x === "number" ? String(x) : Array.isArray(x) ? x.map(textos).join("") : x.props ? Object.values(x.props).map(textos).join("") : "");
  const casos: [string, boolean, (d: any) => void][] = [
    ["tudo recebido", false, () => {}],
    ["só falta o que já tem dono", false, (d) => { d.incomes.push(comissao("Pendente", { ...DONOS[0][1] })); }],
    ["falta metade do salário", true, (d) => { d.incomes[0].ganhoManual = 2000; d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Vale", ganhoManual: 800, dia: 20, status: "Pendente" }); }],
  ];
  mock.timers.enable({ apis: ["Date"], now: new Date(`${HOJE}T15:00:00Z`) });
  try {
    for (const [nome, diz, ini] of casos) await pessoa(async () => {
      const tela = textos(await MesView({ mes: MES }));
      assert.match(tela, /Até o dinheiro cair/, nome);
      assert.equal(/conta com dinheiro que ainda não entrou/.test(tela), diz, nome);
    }, ini);
  } finally { mock.timers.reset(); }
});

/** o cartão fecha dia 15 e vence dia 22: a compra de 10/12 pesa no livre de dezembro */
const comCartao = (para: string) => (d: any) => { vai({ Comissão: para })(d); d.settings.cartao = { nome: "Nubank", fechamento: 15, vencimento: 22, limite: null, desde: "2026-10-01" }; };
const naFatura = (hotel: string) => ["date,title,amount", `2026-12-10,Hotel Beira Mar,"${hotel}"`, '2026-12-11,Padaria Central,"12,00"'].join("\n");
test("24. a compra que chega pela fatura do cartão (arquivo ou PDF) sai do separado como na conversa", async () => {
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo"), { aplicarFaturas } = await import("../src/lib/faturaLida"), { ops } = await import("../src/lib/repo");
  const lida = { banco: "Nubank", cartao: "", final: "", bandeira: "", vencimento: "2026-12-22", fechamento: "2026-12-15", total: 312, limite: null, linhas: [["Hotel Beira Mar", 300, "2026-12-10"], ["Padaria Central", 12, "2026-12-11"]].map(([descricao, valor, data]) => ({ tipo: "compra", data, descricao, valor, parcela: null, parcelas: null })) };
  const chega: [string, (muda: any) => Promise<string>][] = [
    ["arquivo", async () => importarFaturaArquivo(naFatura("300,00"), { source: "app", rotulo: "Fatura" })],
    ["PDF", async (muda) => { let r = ""; await muda((d: any) => { r = aplicarFaturas(d, [lida as never], { source: "app", hoje: HOJE }).reply; }); return r; }],
  ];
  mock.timers.enable({ apis: ["Date"], now: new Date(`${HOJE}T15:00:00Z`) });
  try {
    let naConversa = 0;
    await pessoa(async ({ diz, livre }) => {
      for (const t of ["recebi 500 de comissão", "gastei 300 no hotel no cartão", "gastei 12 na padaria no cartão"]) await diz(t);
      naConversa = await livre();
      assert.equal(naConversa, 468);
    }, comCartao("viagem"));
    for (const [nome, manda] of chega) {
      await pessoa(async ({ diz, livre, muda }) => {
        await diz("recebi 500 de comissão");
        mock.timers.tick(5);
        const r = (await manda(muda)).replace(/\u00a0/g, " ").replace(/\*/g, "");
        assert.equal(await livre(), naConversa, `${nome}: ${r}`);
        assert.match(r, /Do que você já me disse para onde vai:\n• Hotel Beira Mar \(R\$ 300,00\): saiu do separado da viagem: restam R\$ 200,00\. O livre não muda\./, nome);
        // a mesma fatura outra vez não tira de novo, e o desfazer devolve
        mock.timers.tick(5);
        assert.doesNotMatch(await manda(muda), /Do que você já me disse/);
        assert.equal(await livre(), naConversa);
        await muda((d: any) => { while (d.bills.length) ops.undoLast(d); });
        assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 500,00/);
      }, comCartao("viagem"));
    }
    // sem nada separado, a resposta da fatura é a de sempre
    await pessoa(async ({ muda }) => assert.doesNotMatch(await chega[1][1](muda), /Do que você já me disse/), comCartao("viagem"));
  } finally { mock.timers.reset(); }
});
test("25. a compra que ela já tinha tirado do separado continua dele quando a fatura traz o valor certo", async () => {
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  mock.timers.enable({ apis: ["Date"], now: new Date(`${HOJE}T15:00:00Z`) });
  try {
    for (const meta of [false, true]) await pessoa(async ({ diz, livre, ler }) => {
      await diz("recebi 500 de comissão");
      await diz("gastei 300 no hotel no cartão");
      assert.equal(await livre(), 480);
      mock.timers.tick(5);
      const r = await importarFaturaArquivo(naFatura("310,00"), { source: "app", rotulo: "Fatura" });
      assert.match(r, /com o valor do banco/);
      assert.equal(await livre(), 468, r);
      const d = await ler();
      assert.deepEqual(d.bills.map((b: any) => [b.conta, b.valor, b.doDono?.valor ?? 0]), [["Hotel Beira Mar", 310, 310], ["Padaria Central", 12, 0]]);
      if (meta) assert.equal(d.metas[0].atual, 390); // 200 + 500 - 310
    }, (d) => { comCartao("viagem")(d); if (meta) d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, atual: 200, prazo: "2027-12" }]; });
  } finally { mock.timers.reset(); }
});
test("26. o ganho que entra pelo extrato no começo do app segue a mesma regra, com o gasto do mesmo extrato", async () => {
  const { lancarEntradasDoMes } = await import("../src/lib/comecoConversa"), { ops } = await import("../src/lib/repo");
  const entra = async ({ muda }: Pick<Fala, "muda">) => { let r = ""; await muda((d) => { r = lancarEntradasDoMes(d, HOJE, "app"); }); return r.replace(/\u00a0/g, " ").replace(/\*/g, ""); };
  const lidas = (d: any) => { d.entradasLidas = [{ data: "2026-12-08", descricao: "Comissão", valor: 500 }]; };
  await pessoa(async ({ muda, livre, diz }) => {
    await muda((d) => { ops.addBill(d, { month: MES, conta: "Hotel Beira Mar", valor: 300, dia: 9, pago: true, origem: "extrato" } as never); });
    const r = await entra({ muda });
    assert.equal(await livre(), 480, r);
    assert.match(r, /• Comissão: R\$ 500,00 \(08\/12\)\nDo que você já me disse para onde vai:\n• Comissão: separei R\$ 500,00 para a viagem, fora do livre\.\n• Hotel Beira Mar \(R\$ 300,00\): saiu do separado da viagem: restam R\$ 200,00\. O livre não muda\./);
    await diz("desfazer");
    assert.equal(await livre(), 180);
  }, (d) => { vai({ Comissão: "viagem" })(d); lidas(d); });
  // quem não disse para onde vai: como sempre foi
  await pessoa(async ({ muda, livre }) => { assert.doesNotMatch(await entra({ muda }), /Do que você já me disse/); assert.equal(await livre(), 830); }, lidas);
});

// ── a compra no cartão que o separado paga sai uma vez só (achado do contador, 27/12) ──
/** Salário de 2.800, 1.715 de contas (950 dia 15 e 765 dia 20), 30% para guardar: livre de 245. O cartão fecha e vence nos dias dados. */
const doContador = (fechamento: number, vencimento: number, mais?: (d: any) => void) => (d: any) => {
  vai({ Comissão: "viagem" })(d);
  d.recurring = [conta(10, "Aluguel", 950, 15), conta(11, "Mercado do mês", 765, 20)];
  d.settings.cartao = { nome: "Nubank", fechamento, vencimento, limite: null, desde: "2026-10-01" };
  mais?.(d);
};
const hojeEm = async ({ calc, ler }: Pick<Fala, "calc" | "ler">, hoje = HOJE): Promise<number> => {
  const { apertoDoMes } = await import("../src/lib/projecao"), { hojeDoMes } = await import("../src/lib/diaADia");
  const c = await calc(hoje), m = c.overview.atual;
  return hojeDoMes(m, hoje, undefined, apertoDoMes(c, m, await ler(), hoje)).limite;
};
const planoDe = async ({ calc, ler }: Pick<Fala, "calc" | "ler">, hoje = HOJE) => {
  const { computePlano } = await import("../src/lib/plano"), { datasetOf } = await import("../src/lib/repo");
  return computePlano(datasetOf(await ler()), await calc(hoje)).meses;
};
test("27. a viagem no cartão, com a fatura antes do salário: o valor de hoje é o mesmo do débito", async () => {
  for (const forma of ["no cartão", "no débito"]) await pessoa(async (p) => {
    await p.diz("recebi 500 de comissão");
    await p.diz(`gastei 500 na viagem ${forma}`);
    assert.equal(await p.livre(), 245, forma);
    // 245 até o salário de 5/1: 24, 8 e 5 dias
    assert.deepEqual([await hojeEm(p), await hojeEm(p, "2026-12-28"), await hojeEm(p, "2026-12-31")], [10.21, 30.63, 49], forma);
  }, doContador(26, 3));
});
test("28. o Plano soma de volta o que o separado paga da fatura, que continua inteira a pagar no Plano, na Agenda e no Mês", async () => {
  await pessoa(async (p) => {
    await p.diz("recebi 500 de comissão");
    await p.diz("gastei 500 na viagem no cartão");
    const [jan, fev] = await planoDe(p);
    assert.deepEqual([jan.contas, jan.guardarFixo, jan.sobraFixo, jan.doSeparado], [2215, 840, 245, 500]);
    assert.deepEqual([fev.contas, fev.sobraFixo, fev.doSeparado ?? 0], [1715, 245, 0]);
    // o que o Plano prevê em dezembro é o livre de quando janeiro chega
    const { ops } = await import("../src/lib/repo");
    await p.muda((d) => { ops.ensureMonth(d, "2027-01"); });
    assert.equal(await p.livre("2027-01-01"), 245);
    assert.equal((await planoDe(p))[0].sobraFixo, 245);
    const { proximosMovimentos } = await import("../src/lib/agendaDinheiro"), { datasetOf } = await import("../src/lib/repo"), d = await p.ler();
    assert.deepEqual(proximosMovimentos(d, datasetOf(d), await p.calc(), HOJE, 2).filter((m: any) => /fatura/i.test(m.nome)).map((m: any) => [m.data, m.valor]), [["2027-01-17", -500]]);
    const mes = (await p.calc("2027-01-01")).overview.atual;
    assert.deepEqual([mes.aPagar, mes.fatura.valor], [2215, 500]);
  }, doContador(10, 17));
});
test("29. \"posso comprar uma TV?\": a viagem no cartão, já paga pelo separado, não atrasa a compra em um mês", async () => {
  const resposta = async (viagem: string | null, comCerebro = false) => {
    let r = "";
    await pessoa(async ({ diz }) => {
      await diz("recebi 1000 de comissão");
      if (viagem) await diz(viagem);
      r = await diz("posso comprar uma TV de 1800 no cartão?", comCerebro ? acao({ tipo: "posso_gastar", descricao: "TV", valor: 1800, no_cartao: true }) : null);
    }, doContador(10, 17, (d) => { d.incomes[0].ganhoManual = 4000; }));
    return r;
  };
  const semViagem = await resposta(null), quando = (t: string) => /5 de (janeiro|fevereiro)/.exec(t)?.[1];
  assert.equal(quando(semViagem), "janeiro", semViagem);
  for (const [frase, cerebroLe] of [["gastei 1000 na viagem no débito", false], ["gastei 1000 na viagem no cartão", false], ["gastei 1000 na viagem no cartão", true]] as const) {
    const r = await resposta(frase, cerebroLe);
    assert.equal(quando(r), "janeiro", `${frase}: ${r}`);
    assert.match(r, /restam R\$ 850,00/, frase);
  }
  // a lista do conselho conta só o que sai do dia a dia: a fatura que é toda da viagem não aparece, e a maior aparece pela diferença
  for (const [valor, esperado] of [[500, []], [700, [-200]]] as const) await pessoa(async (p) => {
    await p.diz("recebi 500 de comissão");
    await p.diz(`gastei ${valor} na viagem no cartão`);
    const { contextoDoCoordenador } = await import("../src/lib/coordenadorConversa"), { datasetOf } = await import("../src/lib/repo");
    const d = await p.ler(), { agenda } = contextoDoCoordenador(d, datasetOf(d), await p.calc(), HOJE);
    assert.deepEqual(agenda!.movimentos.filter((m) => /fatura/i.test(m.nome)).map((m) => m.valor), esperado);
    // na conta hoje, sem o que é da viagem: 245 do dia a dia e as contas de dezembro ainda a pagar (1.715)
    assert.equal(agenda!.base, 1960);
  }, doContador(26, 3));
});
test("30. só a parte coberta volta: compra maior, parcelada, dois cartões, fatura paga, em parte ou informada, liberar e desfazer", async () => {
  const comprou = async (p: Fala, ...falas: string[]) => { await p.diz("recebi 500 de comissão"); for (const f of falas) await p.diz(f); };
  const { ops } = await import("../src/lib/repo");
  const caso = (nome: string, falas: string[], hoje: number, plano: number[], cartao: [number, number] = [26, 3], mais?: (d: any) => void, depois?: (p: Fala) => Promise<void>, antes?: (d: any) => void) =>
    pessoa(async (p) => {
      await comprou(p, ...falas);
      if (antes) await p.muda(antes);
      assert.equal(await hojeEm(p), hoje, `${nome}: hoje`);
      assert.deepEqual((await planoDe(p)).slice(0, plano.length).map((m: any) => m.sobraFixo), plano, `${nome}: plano`);
      await depois?.(p);
    }, doContador(...cartao, mais));
  // 700 com 500 separados: os 200 que faltam saem do livre de janeiro, e do que há na conta até lá: (245 - 200) / 24
  await caso("maior", ["gastei 700 na viagem no cartão"], 1.88, [45, 245]);
  // em 3x de 200: o separado paga 200, 200 e os 100 que restam; a última parcela completa sai do livre
  await caso("parcelada", ["gastei 600 na viagem em 3x no cartão"], 10.21, [245, 245, 145, 245]);
  // o que não é da viagem continua saindo inteiro
  await caso("com outra compra", ["gastei 500 na viagem no cartão", "gastei 120 na farmácia no cartão"], 5.21, [125, 245]);
  await caso("dois cartões", ["gastei 300 na viagem no cartão Nubank", "gastei 200 na viagem no cartão Inter", "gastei 48 na farmácia no cartão Inter"], 8.21, [197, 245], [26, 3], (d) => { d.settings.cartoes = [{ id: "inter", nome: "Inter", fechamento: 25, vencimento: 2, limite: null }]; });
  // a fatura já paga (ou uma parte dela): o dinheiro saiu da conta, e era o separado
  const jaPagou = (quanto: Record<string, unknown>) => (d: any) => { ops.ensureMonth(d, "2027-01"); Object.assign(d, quanto); };
  await caso("paga", ["gastei 500 na viagem no cartão"], 10.21, [245, 245], [26, 3], undefined, undefined, jaPagou({ faturasPagas: { "2027-01": true } }));
  await caso("paga, maior", ["gastei 700 na viagem no cartão"], 1.88, [45, 245], [26, 3], undefined, undefined, jaPagou({ faturasPagas: { "2027-01": true } }));
  for (const parte of [300, 600]) await caso(`paga em parte: ${parte}`, ["gastei 700 na viagem no cartão"], 1.88, [45, 245], [26, 3], undefined, undefined, jaPagou({ faturasParciais: { "2027-01": parte } }));
  // "a fatura deu 700": as outras compras (200) saem do livre
  await caso("informada", ["gastei 500 na viagem no cartão", "fatura de janeiro 700"], 1.88, [45, 245]);
  await caso("libera o que resta", ["gastei 300 na viagem no cartão", "libera o da viagem"], 18.54, [245, 245], [26, 3], undefined, async ({ livre }) => assert.equal(await livre(), 445));
  await caso("desfazer", ["gastei 500 na viagem no cartão", "desfazer"], 10.21, [245, 245], [26, 3], undefined, async ({ diz }) => assert.match(await diz("dá pra gastar?"), /Separado: viagem R\$ 500,00/));
  // sem separado nenhum, a fatura sai inteira, como sempre
  await pessoa(async (p) => { await p.diz("gastei 120 na farmácia no cartão"); assert.equal(await hojeEm(p), 5.21); assert.equal((await planoDe(p))[0].sobraFixo, 125); }, doContador(26, 3, (d) => { delete d.separa; }));
});
test("31. o mesmo vale para o gasto marcado para janeiro, para a comissão que ainda não caiu e para a meta", async () => {
  // "dia 2 de janeiro vou gastar 300 na viagem": sai do separado, não do dia a dia
  await pessoa(async (p) => {
    await p.diz("recebi 500 de comissão");
    await p.diz("dia 2 de janeiro vou gastar 300 na viagem");
    assert.equal((await p.ler()).bills[0]?.month, "2027-01");
    assert.equal(await hojeEm(p), 10.21);
    assert.equal((await planoDe(p))[0].sobraFixo, 245);
  }, doContador(26, 3));
  // a comissão voltou para "ainda não caiu": o que não está na conta não paga a fatura do dia 3 (245 - 500 não dá)
  await pessoa(async (p) => {
    await p.diz("recebi 500 de comissão");
    await p.diz("gastei 500 na viagem no cartão");
    await p.muda((d) => { Object.assign(d.incomes[1], { status: "Pendente", dia: 20 }); });
    assert.equal(await hojeEm(p), 0);
  }, doContador(26, 3));
  // a fatura deste mês vence depois do salário (dia 20): até lá, os 500 na conta são dela, e não do dia a dia
  await pessoa(async (p) => {
    await p.muda((d) => { Object.assign(d.incomes[0], { status: "Pendente", dia: 20 }); d.recurring.forEach((r: any) => { r.dia = 25; }); });
    await p.diz("recebi 500 de comissão");
    await p.diz("gastei 500 na viagem no cartão");
    assert.equal((await p.calc()).overview.atual.fatura.valor, 500);
    assert.equal(await hojeEm(p), 0);
  }, doContador(15, 22));
  // da meta: o dinheiro está guardado, e o livre não muda, com janeiro já montado ou não
  for (const montado of [false, true]) await pessoa(async (p) => {
    await p.diz("recebi 500 de comissão");
    await p.diz("gastei 500 na viagem no cartão");
    if (montado) { const { ops } = await import("../src/lib/repo"); await p.muda((d) => { ops.ensureMonth(d, "2027-01"); }); }
    assert.equal(await hojeEm(p), 10.21, `montado: ${montado}`);
    assert.equal((await planoDe(p))[0].sobraFixo, 245);
  }, doContador(26, 3, (d) => { d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, atual: 200, prazo: "2027-12" }]; }));
});
test("32. a viagem é uma meta e a compra foi no cartão: conferir o banco com a fatura em aberto dá o mesmo que no débito", async () => {
  const historia = async (forma: string, tem: number, paga = false) => {
    let r: unknown[] = [];
    await pessoa(async (p) => {
      const { ops } = await import("../src/lib/repo");
      await p.diz("recebi 500 de comissão");
      await p.diz(`gastei 400 na viagem ${forma}`);
      for (const f of ["paguei o aluguel", "paguei o mercado do mês", "guardei 1200"]) await p.diz(f);
      await p.muda((d) => { ops.ensureMonth(d, "2027-01"); });
      const disse = tem ? await p.diz(`tenho ${tem} no banco`, null, "2027-01-02") : "", hoje = await hojeEm(p, "2027-01-02");
      if (paga) await p.muda((d) => { d.faturasPagas = { ...d.faturasPagas, "2027-01": true }; });
      r = [hoje, await hojeEm(p, "2027-01-04"), disse];
    }, doContador(10, 17, (d) => { d.incomes[0].ganhoManual = 4000; d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, atual: 200, prazo: "2027-12" }]; }));
    return r;
  };
  // sem conferir há 1.085 na conta (4.000 - 1.715 - 1.200); com 100 no banco, 33,33 por dia até o salário do dia 5
  for (const [tem, hoje] of [[0, 36.17], [300, 36.17], [100, 33.33]] as const) {
    const debito = await historia("no débito", tem);
    assert.equal(debito[0], hoje);
    for (const paga of [false, true]) assert.deepEqual(await historia("no cartão", tem, paga), debito, `tem ${tem}, fatura paga: ${paga}`);
  }
});
