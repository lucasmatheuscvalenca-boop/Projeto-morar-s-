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

test("4. a reserva e a meta dela contam como guardado, uma vez só, e os 30% não são cobrados de novo", async () => {
  for (const para of ["guardar", "reserva de emergência", "poupança"]) await pessoa(async ({ diz, livre, ler, calc }) => {
    const r = await diz("recebi 500 de comissão");
    assert.equal((await ler()).months.find((m: any) => m.key === MES).guardado, 500, para);
    assert.match(r, /Contei como guardado, como você me disse\. Guardado: R\$ 500,00\./, para);
    assert.match(r, /já estava fora do livre, na sua meta de guardar: por isso o livre sobe/, para);
    // 30% de 3.300 são 990 no mês inteiro, com os 500 dentro: nunca 990 mais 500
    assert.equal((await calc()).overview.atual.guardadoPrevisto, 990);
    assert.equal(await livre(), 830);
    assert.match(await diz("guardei 500"), /já estão no guardado: contei quando a comissão caiu, e não somei de novo/, para);
    assert.equal((await ler()).months.find((m: any) => m.key === MES).guardado, 500, para);
    await diz("guardei 500");
    assert.equal((await ler()).months.find((m: any) => m.key === MES).guardado, 1000, para);
  }, vai({ Comissão: para }));
  await pessoa(async ({ diz, ler }) => {
    await diz("recebi 500 de comissão");
    const d = await ler();
    assert.equal(d.metas[0].atual, 700);
    await diz("desfazer");
    assert.equal((await ler()).metas[0].atual, 200);
    assert.equal((await ler()).incomes.length, 1);
  }, (d) => { vai({ Comissão: "viagem" })(d); d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, atual: 200 }]; });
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

test("15. vale-refeição, \"para mim\" e dois destinos juntos seguem como eram: não dá para separar", async () => {
  await pessoa(async ({ diz, livre }) => {
    assert.match(await diz("recebi 500 de comissão"), /Você me disse que esse vai para: mercado e gasolina\./);
    assert.equal(await livre(), 830);
    assert.match(await diz("recebi 100 do freela"), /Você me disse que esse vai para: mim\./);
    assert.equal(await livre(), 900);
  }, vai({ Comissão: "mercado e gasolina", Freela: "mim" }));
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
