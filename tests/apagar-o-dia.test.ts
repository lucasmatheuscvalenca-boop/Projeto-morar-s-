// Três acertos de 27/12: "apaga tudo que anotei hoje" (o app diz o que é, pergunta e só o sim apaga), o erro do Asaas que
// repete o CPF, e o que fica quando a conta é apagada. Dados inventados; nada sai para a internet.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "apagar-o-dia-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];

/** O Asaas e o Claude de mentira. Sem `cerebro`, o Claude está fora do ar. */
let asaas: { status: number; description: string } | null = null, cerebro: Record<string, unknown> | null = null;
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
globalThis.fetch = (async (alvo: RequestInfo | URL) => {
  const url = String(alvo instanceof Request ? alvo.url : alvo);
  if (url.includes("asaas") && asaas) return json({ errors: [{ code: "invalid", description: asaas.description }] }, asaas.status);
  if (url.includes("anthropic") && cerebro) return json({ id: "msg_1", type: "message", role: "assistant", model: "claude-sonnet-5", content: [{ type: "text", text: JSON.stringify({ acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", ...cerebro }) }], stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 10 } });
  return json({}, 400);
}) as typeof fetch;

const HOJE = "2026-12-12", AMANHA = "2026-12-13", SIM = "sim, apaga o que anotei hoje", NAO = "não, deixa o que anotei hoje";
let n = 0;
type Fala = string | { t: string; today?: string; depois?: number; hora?: number };
async function pessoa() {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = await criarUsuario(`Gente ${++n}`, `apagadia${n}`, `senha-do-dia-${n}-123`);
  assert.ok(u.usuario, u.erro);
  const id = u.usuario!.id, dentro = <T,>(f: () => Promise<T>) => comUsuario(id, f);
  await dentro(() => mutate((d: any) => {
    d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
    d.months = ["2026-11", "2026-12", "2027-01"].map((key) => ({ key, guardado: null }));
    d.incomes = [{ id: 1001, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 12 }];
    d.recurring = [{ id: 11, conta: "Luz", valor: 180, dia: 12, ativo: true, inicio: "2026-10", fim: null, parcelas: null, categoria: "Casa", obs: null }];
    d.recurringPaid = [{ recurringId: 11, month: "2026-12", pago: true }];
    const b = (x: object) => ({ month: "2026-12", tipo: "Variável", noCartao: false, origem: "app", createdAt: new Date().toISOString(), pago: true, ...x });
    d.bills = [b({ id: 901, conta: "Cinema", dia: 11, valor: 44 }), b({ id: 902, conta: "Conserto", dia: 12, valor: 90, pago: false }), b({ id: 903, conta: "Condomínio", tipo: "Fixa", dia: 12, valor: 300 })];
    d.settings.cartao = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
  }));
  const diz = async (...falas: Fala[]) => {
    let r: any;
    for (const f of falas) {
      const o = typeof f === "string" ? { t: f } : f;
      r = await dentro(() => runText(o.t, { source: "whatsapp", today: o.today ?? HOJE, hora: o.hora ?? 12, agora: new Date(Date.now() + (o.depois ?? 0) * 60_000) }));
    }
    return { ...r, reply: String(r.reply).replace(/\u00a0/g, " ") } as { reply: string; changed: boolean; botoes?: { texto: string; titulo: string }[] };
  };
  const doc = () => dentro(async () => (await readDoc()) as any);
  /** o que está anotado, menos o que já estava lá antes de ela escrever */
  const novos = async () => { const d = await doc(); assert.deepEqual(d.bills.filter((b: any) => b.id > 900 && b.id < 904).length, 3, "o que não é de hoje, a conta a pagar e a conta fixa ficam"); assert.ok(d.incomes.some((i: any) => i.id === 1001) && d.recurring.length === 1 && d.recurringPaid.some((p: any) => p.pago), "o salário e a conta do mês ficam"); return [...d.bills.filter((b: any) => b.id < 900 || b.id > 903).map((b: any) => b.conta), ...d.incomes.filter((i: any) => i.id !== 1001 && !i.auto).map((i: any) => i.descricao)]; };
  return { id, diz, doc, novos, dentro };
}
const QUATRO = ["mercado 42", "uber 18", "padaria 9", "farmácia 30 no cartão"];

test("quatro coisas: diz quais são e pergunta; o sim apaga só elas, e um desfazer volta tudo", async () => {
  for (const [frase, sim] of [["apaga tudo que anotei hoje", "sim"], ["apaga tudo de hoje", SIM], ["apaga os gastos de hoje", "pode apagar"], ["Pode apagar tudo o que eu anotei hoje, por favor!", "sim, apaga todas"], ["exclui os lançamentos de hoje", "apaga"]]) {
    const p = await pessoa();
    await p.diz(...QUATRO);
    const antes = await p.doc(), r = await p.diz(frase);
    assert.equal(r.reply, "Você anotou 4 coisas hoje: mercado, uber, padaria e farmácia. Apago todas?", frase);
    assert.deepEqual(r.botoes?.map((b) => [b.titulo, b.texto]), [["Sim", SIM], ["Não", NAO]]);
    assert.equal((await p.novos()).length, 4, "a pergunta não apaga nada");
    const s = await p.diz(sim);
    assert.equal(s.reply, "Pronto, apaguei as 4 coisas de hoje: mercado, uber, padaria e farmácia.\nSe foi engano, mande *desfazer*, que volta tudo.", sim);
    assert.equal(s.changed, true, "a tela aberta precisa se atualizar");
    assert.deepEqual(await p.novos(), []);
    await p.diz("desfazer");
    assert.deepEqual((await p.doc()).bills, antes.bills, "volta igual, na mesma ordem");
  }
});

test("uma só, nenhuma e o não", async () => {
  const p = await pessoa();
  assert.equal((await p.diz("apaga tudo que anotei hoje")).reply, "Hoje não tem nada anotado.");
  assert.equal((await p.diz("mercado 42", "apaga tudo que anotei hoje")).reply, "Você anotou uma coisa hoje: mercado. Apago?");
  for (const nao of ["não", NAO, "deixa", "melhor não"]) {
    assert.equal((await p.diz("apaga tudo de hoje", nao)).reply, "Tudo bem, não apaguei nada.", nao);
    assert.deepEqual(await p.novos(), ["Mercado"]);
  }
  assert.equal((await p.diz("apaga tudo de hoje", "sim")).reply, "Pronto, apaguei mercado.\nSe foi engano, mande *desfazer*.");
  assert.deepEqual(await p.novos(), []);
  // o toque dobrado no botão não apaga nem desfaz mais nada
  assert.equal((await p.diz(SIM)).reply, "Hoje não tem nada anotado.");
});

test("o ganho de hoje entra no \"tudo\" e não entra em \"os gastos\"; o repetido aparece uma vez", async () => {
  const p = await pessoa();
  await p.diz("recebi 200 de um bico", "uber 18", "uber 22");
  assert.equal((await p.diz("apaga os gastos de hoje")).reply, "Você anotou 2 coisas hoje: uber (2). Apago todas?");
  const r = await p.diz("apaga tudo que anotei hoje");
  assert.match(r.reply, /^Você anotou 3 coisas hoje: uber \(2\) e .*bico.*\. Apago todas\?$/);
  await p.diz("sim");
  assert.deepEqual(await p.novos(), []);
  await p.diz("desfazer");
  assert.equal((await p.novos()).length, 3);
});

test("o sim só vale para a pergunta: outro dia, outra conversa, tarde demais e o que entrou depois", async () => {
  const p = await pessoa();
  await p.diz("mercado 42", "apaga tudo de hoje");
  // o botão de ontem não apaga o de hoje nem o de ontem
  const velho = await p.diz({ t: "padaria 9", today: AMANHA }, { t: SIM, today: AMANHA });
  assert.equal(velho.reply, "Você anotou uma coisa hoje: padaria. Apago?\nFica de fora: mercado (de ontem). Para tirar, mande *apaga mercado 42*.");
  assert.deepEqual(await p.novos(), ["Mercado", "Padaria"]);
  // depois de outra conversa, "sim" não é a resposta
  await p.diz("apaga tudo de hoje", "uber 18", "sim");
  assert.deepEqual((await p.novos()).sort(), ["Mercado", "Padaria", "Uber"]);
  // o que ela anotou depois da pergunta não estava na lista: fica
  assert.match((await p.diz("apaga tudo de hoje", "farmácia 30", SIM)).reply, /apaguei as 2 coisas de hoje: mercado e uber/);
  assert.deepEqual((await p.novos()).sort(), ["Farmácia", "Padaria"]);
  // vinte minutos depois, pergunta de novo
  assert.equal((await p.diz("apaga tudo de hoje", { t: "sim", depois: 20 })).reply, "Você anotou uma coisa hoje: farmácia. Apago?\nFica de fora: padaria (dia 13). Para tirar, mande *apaga padaria 9*.");
  assert.deepEqual((await p.novos()).sort(), ["Farmácia", "Padaria"]);
});

test("o que ela fez hoje e não sai junto: a resposta diz o que é, e cada frase que ela ensina tira aquilo", async () => {
  const conta = async (p: Awaited<ReturnType<typeof pessoa>>, inicio = "2026-12") => p.dentro(async () => { await (await import("../src/lib/store")).mutate((d: any) => { d.recurring.push({ id: 12, conta: "Netflix", valor: 44.9, dia: 20, ativo: true, inicio, fim: null, parcelas: null, categoria: "Lazer", obs: null }); }); });
  const NADA = "Você não anotou nenhum gasto nem ganho de hoje. Só tem ";
  for (const [fez, disse, frase, tirou] of [
    ["ontem gastei 30 na padaria", "padaria (de ontem). Para tirar, mande *apaga padaria 30*.", "apaga padaria 30", /^Apaguei o gasto \*Padaria\* \(R\$ 30,00/],
    ["paguei a netflix", "netflix (conta paga). Para tirar, mande *não paguei netflix*.", "não paguei netflix", /^Voltei \*Netflix\* de dezembro para \*em aberto\*/],
    ["guardei 1250,50", "R$ 1.250,50 que você guardou. Para tirar, mande *tira 1250,50 do guardado*.", "tira 1250,50 do guardado", /^Tirei do guardado: \*R\$ 1\.250,50\*/],
    ["recebi 200 de bico dia 5", "bico (dia 5). Para tirar, mande *apaga bico 200*.", "apaga bico 200", /^Apaguei o ganho \*bico\*/i],
  ] as [string, string, string, RegExp][]) {
    const p = await pessoa();
    await conta(p);
    await p.diz(fez);
    const r = await p.diz("apaga tudo que anotei hoje");
    assert.equal(r.reply, NADA + disse, fez);
    assert.ok(!r.botoes?.length, "não há o que confirmar");
    assert.match((await p.diz(frase)).reply, tirou, frase);
    assert.equal((await p.diz("apaga tudo que anotei hoje")).reply, "Hoje não tem nada anotado.", `depois de ${frase}`);
  }
  // a de novembro, que estava em aberto: a frase diz o mês
  const velha = await pessoa();
  await conta(velha, "2026-11");
  await velha.diz("paguei a netflix");
  assert.equal((await velha.diz("apaga tudo que anotei hoje")).reply, `${NADA}netflix (conta paga). Para tirar, mande *não paguei netflix de novembro*.`);
  assert.match((await velha.diz("não paguei netflix de novembro")).reply, /^Voltei \*Netflix\* de novembro para \*em aberto\*/);
  // com o que apagar: a pergunta continua valendo, e o sim só tira o de hoje
  const p = await pessoa();
  await conta(p);
  await p.diz("uber 18", "ontem gastei 30 na padaria", "paguei a netflix", "guardei 50");
  assert.equal((await p.diz("apaga tudo que anotei hoje")).reply, "Você anotou uma coisa hoje: uber. Apago?\nFica de fora: padaria (de ontem), netflix (conta paga) e R$ 50,00 que você guardou. Para tirar, mande *apaga padaria 30*, *não paguei netflix* ou *tira 50 do guardado*.");
  assert.match((await p.diz("sim")).reply, /^Pronto, apaguei uber\./);
  const d = await p.doc();
  assert.deepEqual(d.bills.map((b: any) => b.conta).sort(), ["Cinema", "Condomínio", "Conserto", "Padaria"]);
  assert.equal(d.months.find((m: any) => m.key === "2026-12").guardado, 50);
  assert.ok(d.recurringPaid.some((x: any) => x.recurringId === 12 && x.pago));
});

test("o que veio do extrato fica de fora dos dois lados, o gasto e o ganho", async () => {
  const p = await pessoa(), EXTRATO = "Extrato Nubank\n10/12/2026 Compra no débito Posto Azul -77,00\n11/12/2026 Compra no débito Pão da Vila -18,50\n12/12/2026 Compra no débito Farmácia Nova -33,20\n12/12/2026 Pix recebido Caio 150,00\n12/12/2026 Compra no débito Mercado Bom -61,00\n12/12/2026 Pix enviado Lia -25,00";
  await p.diz("uber 18", EXTRATO);
  const antes = await p.novos();
  assert.ok(antes.length >= 6, String(antes));
  const r = await p.diz("apaga tudo que anotei hoje");
  assert.match(r.reply, /^Você anotou uma coisa hoje: uber\. Apago\?\nFica de fora: o que veio do extrato\. Para tirar, mande assim: \*(apaga [^*]+)\*\.$/);
  await p.diz("sim");
  assert.deepEqual((await p.novos()).sort(), antes.filter((x) => x !== "Uber").sort());
  assert.match((await p.diz("apaga os gastos de hoje")).reply, /^Você não anotou nenhum gasto de hoje\. Só tem o que veio do extrato\. /);
  assert.match((await p.diz(r.reply.match(/\*(apaga [^*]+)\*/)![1])).reply, /^Apaguei o gasto/);
});

test("um aviso no meio do caminho: o \"sim\" depois dele é do aviso, e o app pergunta de novo", async () => {
  const p = await pessoa();
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  await p.diz("mercado 42", "apaga tudo de hoje");
  await new Promise((ok) => setTimeout(ok, 5));
  await mutateDe(ADMIN, (d) => { d.usuarios!.find((u) => u.id === p.id)!.disseEm = new Date().toISOString(); });
  assert.match((await p.diz("sim")).reply, /Você anotou uma coisa hoje: mercado\. Apago\?/);
  assert.deepEqual(await p.novos(), ["Mercado"]);
});

test("com o cérebro: ele escolhe a frase, o app pergunta, e nenhum \"sim\" dele apaga", async () => {
  const p = await pessoa();
  await p.diz("mercado 42", "recebi 200 de um bico");
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  try {
    cerebro = { comando: "apaga os gastos de hoje" };
    assert.match((await p.diz("some com tudo que eu pus aí hoje")).reply, /^Você anotou 2 coisas hoje: mercado e .*bico.*\. Apago todas\?$/);
    cerebro = { comando: SIM, resposta: "Apaguei." };
    await p.diz("hmm, e o que mais eu tenho?");
    assert.equal((await p.novos()).length, 2, "quem lê não responde por ela");
    cerebro = { comando: "apaga os gastos de hoje" };
    assert.match((await p.diz("limpa meus gastos de hoje", "sim")).reply, /^Pronto, apaguei mercado\./);
  } finally { cerebro = null; delete process.env.ANTHROPIC_API_KEY; }
});

test("o que não é isto segue como era: ontem, um gasto só, a conta e o que ele sabe dela", async () => {
  const { pedeApagarHoje } = await import("../src/lib/apagarDia");
  for (const f of ["apaga os gastos de ontem", "apaga o uber de hoje", "apaga tudo", "apaga tudo que você sabe de mim", "quanto gastei hoje", "tira o mercado de hoje", "não apaga os gastos de hoje", "apaga os gastos de hoje?  quanto deu", "apaga a conta de luz de hoje"]) assert.equal(pedeApagarHoje(f), null, f);
  for (const f of ["apaga tudo que botei hoje", "tira tudo que eu lancei hoje", "risca tudo que eu botei hoje", "zera o dia de hoje", "apaga tudo o que foi anotado hoje", "apagar tudo de hoje"]) assert.equal(pedeApagarHoje(f), "tudo", f);
  const p = await pessoa();
  assert.match((await p.diz("apaga os gastos de ontem")).reply, /^O gasto de ontem:\n• Cinema: R\$ 44,00\nQual eu apago\?/);
});

test("de madrugada, a noite de ontem ainda é hoje", async () => {
  const p = await pessoa();
  await p.diz({ t: "lanche 25", today: AMANHA, hora: 1 });
  assert.match((await p.diz({ t: "apaga tudo que anotei hoje", today: AMANHA, hora: 1 })).reply, /^Você anotou uma coisa hoje: lanche\. Apago\?$/);
});

test("erro do Asaas com o CPF no texto: nada da pessoa fica na lista de erros, e o resto se lê", async () => {
  const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
  const { registrarErro } = await import("../src/lib/erros");
  const { abrirPixAutomatico } = await import("../src/lib/asaas");
  const p = await pessoa(), log: unknown[] = [], era = console.error;
  await mutateDe(ADMIN, (d: any) => { d.venda = { aberto: true, preco: 29.9, vagas: 0, cupons: [], convites: [], cobrancas: [], asaas: { chave: "chave-de-mentira", pixAuto: true } }; });
  console.error = (...a: unknown[]) => { log.push(...a.map((x) => (x instanceof Error ? x.stack : x))); };
  try {
    asaas = { status: 409, description: "O CPF 529.982.247-25 (52998224725) já existe para ana.ficticia@exemplo.com" };
    await assert.rejects(p.dentro(() => abrirPixAutomatico(p.id, "529.982.247-25").catch(async (e) => { await registrarErro("asaas:pix", e); throw e; })));
    for (const x of ["111.222.333-44", "11122233344", "111 222 333 44", "12.345.678/0001-90", "12345678000190", "(81) 90000-0000", "81900000000", "+55 81 90000-0000", "5581900000000", "ana.ficticia@exemplo.com", "7d9f0b1a-2c3d-4e5f-8a9b-0c1d2e3f4a5b", "7d9f0b1a2c3d4e5f8a9b0c1d2e3f4a5b"])
      await registrarErro("asaas", new Error(`asaas cliente 400: o valor "${x}" é inválido, cpfCnpj=${x}. Cobrança pay_080225913252 de R$ 29,90 em 2026-12-27`));
  } finally { asaas = null; console.error = era; }
  const erros = (await readDocDe(ADMIN)).saude!.erros!.filter((e) => e.onde.startsWith("asaas"));
  assert.match(erros[0].msg, /^asaas cliente 409: O CPF \(.*escondido\) \(.*escondido\)+ já existe para \(e-mail escondido\)$/);
  for (const t of [...erros.map((e) => e.msg), ...log.map(String)]) assert.doesNotMatch(t.replace(/pay_\d+/g, ""), /529|982|111|222|345\.?678|0000-?0000|900000|ficticia@|7d9f0b1a/, t);
  for (const e of erros.slice(1)) assert.match(e.msg, /^asaas cliente 400: o valor "\(.*escondid[oa]\)" é inválido, .*Cobrança pay_080225913252 de R\$ 29,90 em 2026-12-27$/);
});

test("conta apagada: do pagamento ficam plano, valor e datas; o link da fatura sai, e o das outras pessoas fica", async () => {
  const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
  const { apagarUsuario } = await import("../src/lib/usuarios");
  const p = await pessoa(), outra = await pessoa();
  const pix = (uid: string) => ({ id: `pix_${uid}`, uid, plano: "mensal" as const, valor: 29.9, criadoEm: "2026-12-01T12:00:00Z", pagoEm: "2026-12-01T12:05:00Z", pix: true as const, fatura: "https://www.asaas.com/i/ficticio" });
  await mutateDe(ADMIN, (d) => {
    d.venda = { ...d.venda!, cobrancas: [pix(p.id), pix(outra.id)] };
    d.saude = { erros: [{ em: "2026-12-02T12:00:00Z", onde: "asaas", msg: "asaas cliente 409: o CPF 52998224725 já existe" }] };
  });
  await apagarUsuario(p.id);
  const d = await readDocDe(ADMIN), { fatura: _, ...fica } = pix(p.id);
  assert.deepEqual(d.venda!.cobrancas, [fica, pix(outra.id)]);
  assert.equal(d.saude!.erros![0].msg, "asaas cliente 409: o CPF (CPF escondido) já existe");
  const pagina = fs.readFileSync(path.join(process.cwd(), "src/app/privacidade/page.tsx"), "utf8");
  assert.ok(pagina.includes("Quando a conta é apagada, fica só o registro dos pagamentos (plano, valor e datas), sem o seu nome. O Asaas guarda os dados do pagamento pelas regras dele."));
});
