// Toda mensagem passa primeiro por quem entende de verdade; o app faz a conta e guarda. Aqui ele é de mentira: o teste diz
// o que voltou da leitura e confere o que o app fez com isso.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cerebro-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const HOJE = "2026-12-14";
const AGORA = new Date("2026-12-14T15:00:00Z");
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada> | { status: number };
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
async function comClaude<R>(saidas: Saida[], fn: (pedidos: any[]) => Promise<R>): Promise<R> {
  const pedidos: any[] = [];
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    pedidos.push(JSON.parse(String(init?.body ?? "{}")));
    const s = saidas[Math.min(pedidos.length - 1, saidas.length - 1)] as any;
    if (s.status) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: s.status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...s }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = semRede; }
}
let n = 0;
type F = { manda: (t: string, o?: Record<string, unknown>) => Promise<any>; ler: () => Promise<any>; muda: (fn: (d: any) => void) => Promise<unknown> };
async function comPessoa<R>(fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `cerebro${n}`, `senha-cerebro-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      extra?.(d);
    });
    let k = 0;
    return fn({ manda: (t, o) => runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(AGORA.getTime() + ++k * 60_000), ...o }), ler: readDoc, muda: (f) => mutate(f) });
  });
}
const limpo = (r: any) => String(r.reply).replace(/ /g, " ");
const vozes = (d: any) => d.conversa.map((m: any) => m.de);

test("o pedido que o app já faz: ele entende, escolhe, e o app responde com o cartão e a frase de gente", async () => {
  await comPessoa(async ({ manda, ler }) => comClaude([{ comando: "como está minha reserva?", resposta: "Boa pergunta para fechar o ano." }], async (pedidos) => {
    const r = await manda("e minha grana de emergência, como é que anda?");
    assert.equal(pedidos.length, 1);
    assert.match(limpo(r), /^Boa pergunta para fechar o ano\.\n\n/);
    assert.match(limpo(r), /reserva/i);
    const d = await ler();
    // na conversa fica o que ela escreveu, uma vez só, e a resposta inteira
    assert.deepEqual(vozes(d), ["voce", "banqueiro"]);
    assert.equal(d.conversa[0].texto, "e minha grana de emergência, como é que anda?");
    assert.match(d.conversa[1].texto, /^Boa pergunta/);
  }));
});

test("contou uma coisa e pediu outra: duas respostas, cada uma com o cartão dela", async () => {
  await comPessoa(async ({ manda, ler }) => comClaude([{ acoes: [acao({ valor: 42, descricao: "Mercado", categoria: "Mercado" })], comando: "quem me deve?" }], async () => {
    const r = await manda("torrei 42 no mercadinho aqui do lado, e me diz quem é que tá me devendo");
    assert.equal(r.partes.length, 2);
    assert.match(String(r.partes[0].reply).replace(/ /g, " "), /42,00/);
    assert.match(String(r.partes[1].reply), /dev/i);
    const d = await ler();
    assert.equal(d.bills.length, 1);
    assert.deepEqual(vozes(d), ["voce", "banqueiro", "banqueiro"], "a frase que o app escolheu não aparece na conversa");
  }));
});

test("escrita errada e gíria vão para quem entende; a anotação seca do que já se conhece sai na hora", async () => {
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ acoes: [acao({ valor: 30, descricao: "Mercado", categoria: "Mercado" })] }], async (pedidos) => {
      await manda("gastey 30 no mercdo");
      assert.equal(pedidos.length, 1);
      assert.deepEqual((await ler()).bills.map((b: any) => [b.conta, b.valor]), [["Mercado", 30]]);
    });
    await comClaude([{ status: 500 }], async (pedidos) => {
      for (const t of ["uber 25", "mercado 80", "desfazer"]) await manda(t);
      assert.equal(pedidos.length, 0, "nada disso precisa de leitura");
    });
  });
});

test("com uma pergunta no ar, até a anotação seca pode ser a resposta", async () => {
  await comPessoa(async ({ manda }) => comClaude([{ resposta: "Que legal. Quanto custa a passagem?" }, { resposta: "Anotei a ideia." }], async (pedidos) => {
    await manda("tô pensando em ir ver minha mãe");
    await manda("uber 25");
    assert.equal(pedidos.length, 2);
    assert.match(JSON.stringify(pedidos[1].messages), /Quanto custa a passagem/);
  }));
});

test("ninguém respondeu: a leitura do app assume, e nada entra duas vezes", async () => {
  await comPessoa(async ({ manda, ler }) => comClaude([{ status: 500 }], async (pedidos) => {
    const r = await manda("ontem gastei 37 reais lá na padaria do bairro");
    assert.ok(pedidos.length >= 1);
    assert.match(limpo(r), /37,00/);
    const d = await ler();
    assert.equal(d.bills.length, 1);
    assert.deepEqual(vozes(d), ["voce", "banqueiro"]);
    // quem leu não entendeu e não perguntou nada: vale o mesmo
    await comClaude([{}], async () => { assert.match(limpo(await manda("quanto eu gastei com padaria?")), /37,00/); });
  }));
});

test("a frase que voltou da leitura é conferida: fora da lista, ou com número que ela não disse, não roda", async () => {
  await comPessoa(async ({ manda, ler }) => {
    for (const comando of ["apaga tudo", "apaga os gastos de hoje", "quero juntar 9.000 até julho", "sim"]) {
      await comClaude([{ comando, resposta: "Entendi." }], async () => {
        const r = await manda("tô querendo organizar a vida");
        assert.equal(r.changed, false, comando);
        // sem nada esperando o "sim", a conversa segue; o resto não pode soar como feito
        assert.match(limpo(r), comando === "sim" ? /Entendi/ : /Ainda não mexi em nada/, comando);
      });
    }
    assert.equal((await ler()).metas?.length ?? 0, 0);
  });
});

test("lista esperando o ok: conversar não derruba; um gasto novo derruba e avisa; \"sim\" grava na hora", async () => {
  const lista = (d: any) => { d.listaPendente = { em: new Date().toISOString(), intents: [{ kind: "gasto", valor: 20, descricao: "Farmácia", data: HOJE, noCartao: false }, { kind: "gasto", valor: 45, descricao: "Uber", data: HOJE, noCartao: false }] }; };
  await comPessoa(async ({ manda, ler, muda }) => {
    await muda(lista);
    await comClaude([{ resposta: "Calma, dezembro é assim mesmo." }], async (pedidos) => {
      const r = await manda("ai que mês puxado viu");
      assert.match(JSON.stringify(pedidos[0]), /ESPERANDO/);
      assert.match(JSON.stringify(pedidos[0]), /1\. .*Farmácia/);
      assert.match(limpo(r), /continua esperando/);
      assert.ok((await ler()).listaPendente);
    });
    // "pode mandar ver" é um sim: quem entende é ele, quem grava é o app
    await comClaude([{ comando: "sim" }], async () => {
      await manda("pode mandar ver, tá tudo certinho aí");
      const d = await ler();
      assert.equal(d.listaPendente, undefined);
      assert.deepEqual(d.bills.map((b: any) => b.valor).sort(), [20, 45]);
    });
    await muda(lista);
    await comClaude([{ acoes: [acao({ valor: 12, descricao: "Pão", categoria: "Mercado" })] }], async () => {
      const r = await manda("opa, antes disso, comprei um pãozinho de 12 conto");
      assert.match(limpo(r), /não foi gravada/);
      assert.equal((await ler()).listaPendente, undefined);
    });
  });
});

test("senha, boleto e chave Pix não saem daqui; o toque no botão também não precisa de leitura", async () => {
  await comPessoa(async ({ manda }) => comClaude([{ resposta: "não devia ter sido chamado" }], async (pedidos) => {
    await manda("minha senha do banco é 482913");
    await manda("minha chave pix é 529.982.247-25");
    await manda("quanto dá para gastar hoje?", { botao: true });
    assert.equal(pedidos.length, 0);
  }));
});

test("no começo guiado: a resposta vem, e a pergunta do app vai uma vez só, no fim", async () => {
  const { resetarComeco } = { resetarComeco: (d: any) => { d.comecoFeito = undefined; d.settings.comecoEm = `${HOJE}T10:00:00Z`; d.incomes = []; d.bills = []; } };
  await comPessoa(async ({ manda }) => comClaude([{ resposta: "Claro, vamos com calma." }], async (pedidos) => {
    const r = await manda("não entendo nada de dinheiro, me ajuda?");
    assert.match(limpo(r), /vamos com calma/);
    if (pedidos.length && r.pergunta) assert.equal(limpo(r).split(r.pergunta.texto).length - 1 <= 1, true);
  }), resetarComeco);
});

test("cada frase da lista funciona no app sozinho", async () => {
  const { exemplosDosComandos } = await import("../src/lib/comandos");
  const casos = exemplosDosComandos();
  assert.ok(casos.length > 40);
  for (const { frase, so } of casos) {
    await comPessoa(async ({ manda }) => {
      if (so?.includes("compra")) await manda("posso comprar uma tv de 900?");
      if (so?.includes("ultimo")) await manda("mercado 80");
      const r = await manda(frase, { semCerebro: "comando" });
      assert.doesNotMatch(limpo(r), /não entendi|não consegui entender|me conta de outro jeito/i, `${frase} → ${limpo(r).slice(0, 160)}`);
      assert.ok(limpo(r).length > 5 || r.retrato || r.semValores, frase);
      assert.deepEqual((r.intents ?? []).filter((i: any) => i.kind === "desconhecido"), [], frase);
    }, (d) => {
      d.dividas = [{ id: 1, nome: "Empréstimo", saldo: 4000, juros: 3, parcela: 400, criadaEm: "2026-11-01T12:00:00Z" }];
      d.fontes = [{ nome: "Comissão", dias: [20], de: 500, ate: 900, em: "2026-11-01T12:00:00Z" }];
      d.emprestimos = [{ id: 1, pessoa: "Bruno", valor: 50, data: "2026-12-01", devolvidos: [] }];
      d.bills = [{ id: 30, month: "2026-12", conta: "Academia", tipo: "Variável", dia: 3, valor: 90, pago: true, noCartao: false, origem: "app", createdAt: "2026-12-03T15:00:00Z" }, { id: 31, month: "2026-11", conta: "iFood", tipo: "Variável", dia: 8, valor: 60, pago: true, noCartao: false, origem: "app", createdAt: "2026-11-08T15:00:00Z" }];
    });
  }
});

test("uma mensagem de cada vez para cada pessoa, e uma não segura a outra", async () => {
  const { naVez } = await import("../src/lib/fila");
  const { comUsuario } = await import("../src/lib/store");
  const ordem: string[] = [];
  const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const ana = "uaaaaaaaaaaaaaaaa", bia = "ubbbbbbbbbbbbbbbb";
  const a1 = comUsuario(ana, () => naVez(async () => { ordem.push("ana 1"); await espera(500); ordem.push("ana 1 fim"); }));
  await espera(50);
  const a2 = comUsuario(ana, () => naVez(async () => { ordem.push("ana 2"); }));
  const b1 = comUsuario(bia, () => naVez(async () => { ordem.push("bia"); }));
  await Promise.all([a1, a2, b1]);
  assert.deepEqual(ordem, ["ana 1", "bia", "ana 1 fim", "ana 2"]);
  // a primeira travou: a segunda não espera para sempre; e a que falha solta a vez
  const presa = comUsuario(ana, () => naVez(() => espera(1500)));
  await espera(50);
  const t = Date.now();
  await comUsuario(ana, () => naVez(async () => {}, 300));
  assert.ok(Date.now() - t < 1300);
  await presa;
  await assert.rejects(comUsuario(ana, () => naVez(async () => { throw new Error("x"); })));
  const t2 = Date.now();
  await comUsuario(ana, () => naVez(async () => {}));
  assert.ok(Date.now() - t2 < 400);
});
