// Os Termos dizem "você cancela quando quiser, sem multa, por mensagem no WhatsApp". Aqui, cancelar pela conversa cancela
// de verdade, e só com o "sim" à pergunta do app. Pessoas inventadas, com um Asaas de mentira: nada sai para a rede.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cancelar-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]) delete process.env[k];

/** O aviso do aparelho, de mentira (só um dos testes liga as chaves). */
const pedir = createRequire(__filename);
let chegaram = 0;
pedir("web-push/src/web-push-lib.js").WebPushLib.prototype.sendNotification = async () => { chegaram++; };

/** O Asaas de mentira: guarda o que foi pedido. `cerebro`: o que a leitura de mentira devolve. */
let pediu: string[] = [], asaas: () => Response = () => new Response('{"deleted":true}', { status: 200 }), cerebro: Record<string, unknown> | null = null;
globalThis.fetch = (async (u: unknown, i?: { method?: string }) => {
  const url = String((u as { url?: string })?.url ?? u);
  if (url.includes("asaas.com")) { pediu.push(`${i?.method ?? "GET"} ${new URL(url).pathname.replace(`sub_${n}`, "sub_teste")}`); return asaas(); }
  if (cerebro) return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify(cerebro) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { status: 200, headers: { "content-type": "application/json" } });
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };

const { addDays, diaComAno, todayISO } = require("../src/lib/dates") as typeof import("../src/lib/dates");
const HOJE = todayISO(), dia = (n: number) => addDays(HOJE, n), dito = (n: number) => diaComAno(dia(n), HOJE);
const limpo = (t: unknown) => String(t).replace(/\u00a0/g, " ");
const CANCELOU = ["DELETE /v3/subscriptions/sub_teste"];
const RENOVA = { status: "ativa", ate: dia(20), pagoEm: dia(-10), assinatura: { id: "sub_teste", desde: dia(-70) } };

let n = 0;
type Eu = { uid: string; diz: (t: string, o?: Record<string, unknown>) => Promise<any>; acesso: () => Promise<any>; pedidos: () => Promise<any[]>; ler: () => Promise<any> };
/** Uma pessoa com o plano dado. `diz` manda a mensagem como o WhatsApp manda; `botao`, como o toque. */
async function pessoa(acesso: Record<string, unknown> | null, fn: (eu: Eu) => Promise<void>, cobranca?: Record<string, unknown>) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ADMIN, comUsuario, mutate, mutateDe, readDoc, readDocDe } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { pedidosDe } = await import("../src/lib/suporte");
  const u = (await criarUsuario(`Pessoa ${++n}`, `cancela${n}`, `senha-cancela-${n}-123`)).usuario!;
  await mutateDe(ADMIN, (d: any) => {
    if (acesso) d.usuarios.find((x: any) => x.id === u.id).acesso = { desde: `${dia(-70)}T12:00:00Z`, origem: "site", ...acesso, ...(acesso.assinatura ? { assinatura: { id: `sub_${n}`, desde: dia(-70) } } : {}) };
    d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, asaas: { chave: "chave-ficticia", token: "x" }, cobrancas: [...(d.venda?.cobrancas ?? []), ...(cobranca ? [{ id: `chk_${n}`, uid: u.id, plano: "mensal", valor: 29.9, criadoEm: `${dia(-70)}T12:00:00Z`, ...cobranca, ...(cobranca.assinatura ? { assinatura: `sub_${n}` } : {}) }] : [])] };
  });
  pediu = []; cerebro = null; asaas = () => new Response('{"deleted":true}', { status: 200 });
  await comUsuario(u.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true };
      d.months = [{ key: HOJE.slice(0, 7), guardado: null }];
      d.incomes = [{ id: 1, month: HOJE.slice(0, 7), descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4200, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 1 }];
      d.recurring = [{ id: 5, conta: "Academia", valor: 90, inicio: dia(-70), parcelas: null, tipo: "Fixa", dia: 28, ordem: 1 }];
    });
    await fn({
      uid: u.id, ler: readDoc, pedidos: () => pedidosDe(u.id),
      diz: async (t, o) => { const r = await runText(t, { source: "whatsapp", ...o }); return { ...r, reply: limpo(r.reply) }; },
      acesso: async () => {
        const a = structuredClone((await readDocDe(ADMIN)).usuarios!.find((x) => x.id === u.id)!.acesso);
        if (a?.assinatura) a.assinatura.id = a.assinatura.id.replace(`sub_${n}`, "sub_teste");
        return a;
      },
    });
  });
}
const PERGUNTA = /^Cancelo a sua assinatura do Meu Banqueiro\? Não tem multa, e nada mais é cobrado\.\nVocê continua usando até \*\d\d\/\d\d(?:\/\d{4})?\*, o fim do período pago\.$/;

describe("quem renova sozinho", () => {
  test("pede para cancelar: ouve a pergunta, com os botões, e nada é cancelado nem vira pedido", async () => {
    for (const t of ["cancela minha assinatura", "quero cancelar", "Quero cancelar a renovação automática", "não quero mais o Meu Banqueiro"]) await pessoa(RENOVA, async (eu) => {
      const r = await eu.diz(t);
      assert.match(r.reply, PERGUNTA, t);
      assert.ok(r.reply.includes(`*${dito(20)}*`));
      assert.deepEqual(r.botoes.map((b: any) => b.titulo), ["Sim, cancelar", "Manter como está"]);
      assert.ok(r.botoes.every((b: any) => b.titulo.length <= 20), "o WhatsApp corta o botão em 20 letras");
      assert.deepEqual([pediu, (await eu.pedidos()).length, (await eu.acesso()).assinatura.id], [[], 0, "sub_teste"]);
    });
  });

  test("o “sim” dela, escrito, falado ou no botão, cancela: uma vez, sem mexer no que já foi pago", async () => {
    for (const [t, o] of [["sim", {}], ["Sim!", {}], ["pode cancelar", {}], ["sim, pode", {}], ["sim", { rotulo: "Áudio: “sim”", prefixo: "Ouvi: “sim”" }], ["sim, cancela a minha assinatura", { botao: true }]] as const) await pessoa(RENOVA, async (eu) => {
      await eu.diz("cancela minha assinatura");
      const r = await eu.diz(t, o);
      assert.equal(r.reply, `Pronto, cancelei a sua assinatura. Nada mais é cobrado.\nVocê continua usando até *${dito(20)}*, o fim do período pago.`, t);
      assert.deepEqual(pediu, CANCELOU, t);
      const a = await eu.acesso();
      assert.deepEqual([a.assinatura, a.status, a.ate], [undefined, "ativa", dia(20)]);
      assert.equal((await eu.pedidos()).length, 0);
      // de novo: não há mais o que cancelar
      assert.match((await eu.diz("sim, cancela a minha assinatura", { botao: true })).reply, /^A sua assinatura já está cancelada: nada mais é cobrado\./);
      assert.deepEqual(pediu, CANCELOU);
    });
  });

  test("dois toques no mesmo instante: um cancelamento só", async () => {
    await pessoa(RENOVA, async (eu) => {
      await eu.diz("cancela minha assinatura");
      const r = await Promise.all([1, 2].map(() => eu.diz("sim, cancela a minha assinatura", { botao: true })));
      assert.deepEqual(pediu, CANCELOU);
      assert.ok(r.some((x) => /^Pronto, cancelei/.test(x.reply)));
      assert.ok(r.every((x) => !/Não consegui/.test(x.reply)), r.map((x) => x.reply).join("\n---\n"));
    });
  });

  test("“não” deixa como está, e a pergunta morre: um “sim” depois não cancela", async () => {
    for (const t of ["não", "não, mantém a minha assinatura", "melhor não", "deixa como está"]) await pessoa(RENOVA, async (eu) => {
      await eu.diz("cancela minha assinatura");
      assert.equal((await eu.diz(t)).reply, "Tudo bem, não mudei nada: a sua assinatura continua.", t);
      await eu.diz("sim");
      assert.deepEqual([pediu, (await eu.acesso()).assinatura.id], [[], "sub_teste"], t);
    });
  });

  test("“cancela”, “ok” e o pedido repetido não são o “sim”: pergunta de novo, e aí o “sim” vale", async () => {
    for (const t of ["cancela", "ok", "quero cancelar", "cancela minha assinatura"]) await pessoa(RENOVA, async (eu) => {
      await eu.diz("cancela minha assinatura");
      const r = await eu.diz(t);
      assert.match(r.reply, /ancelo a sua assinatura do Meu Banqueiro\?/, t);
      assert.equal(r.botoes.length, 2);
      assert.deepEqual(pediu, [], t);
      await eu.diz("sim");
      assert.deepEqual(pediu, CANCELOU, t);
    });
  });

  test("o Asaas fora do ar: diz que não conseguiu, manda o link e passa o pedido para uma pessoa", async () => {
    for (const falha of [() => new Response("{}", { status: 500 }), () => { throw new Error("sem resposta"); }]) await pessoa(RENOVA, async (eu) => {
      asaas = falha as () => Response;
      await eu.diz("cancela minha assinatura");
      const r = await eu.diz("sim");
      assert.match(r.reply, /^Não consegui confirmar o cancelamento agora\. Abra https:\/\/\S+\/assinar: se a assinatura ainda aparecer, toque em \*Cancelar a renovação automática\*\.\nTambém passei o seu pedido para uma pessoa conferir\. A resposta chega no app em até 1 dia útil: toque nos três pontinhos, no alto da tela, e em \*Suporte\*\./);
      assert.doesNotMatch(r.reply, /cancelei|nada mais é cobrado|continua (?:ligada|renovando)|⋯/i);
      assert.equal((await eu.acesso()).assinatura.id, "sub_teste");
      const [p] = await eu.pedidos();
      assert.deepEqual([p.motivo, p.estado], ["outro", "aberto"]);
      // voltou: pedir de novo cancela
      asaas = () => new Response("{}", { status: 404 });
      await eu.diz("cancela minha assinatura");
      assert.match((await eu.diz("sim")).reply, /^Pronto, cancelei/);
    });
  });

  test("o dinheiro de volta continua indo para uma pessoa: nada é cancelado nem devolvido sozinho", async () => {
    await pessoa(RENOVA, async (eu) => {
      const r = await eu.diz("quero o dinheiro da assinatura de volta");
      assert.match(r.reply, /^Recebi o seu pedido para ter de volta/);
      assert.deepEqual(r.botoes?.map((b: any) => b.titulo), ["Cancelar assinatura"]);
      await eu.diz("sim");
      assert.deepEqual([pediu, (await eu.pedidos()).map((p) => p.motivo), (await eu.acesso()).assinatura.id], [[], ["devolver"], "sub_teste"]);
    }, { pagoEm: dia(-10), recorrente: true, assinatura: "sub_teste" });
  });
});

describe("só o “sim” a essa pergunta cancela", () => {
  const sobrou = async (eu: Eu, porque: string) => assert.deepEqual([pediu, (await eu.acesso()).assinatura?.id], [[], "sub_teste"], porque);

  test("sem a pergunta, depois de outra conversa, ou um dia depois, “sim” não cancela", async () => {
    await pessoa(RENOVA, async (eu) => {
      for (const t of ["sim", "pode cancelar", "sim, cancela a minha assinatura"]) { await eu.diz(t); await sobrou(eu, `sem pergunta: ${t}`); }
    });
    await pessoa(RENOVA, async (eu) => {
      await eu.diz("cancela minha assinatura");
      await eu.diz("quanto dá para gastar hoje?");
      await eu.diz("sim");
      await sobrou(eu, "o sim é de outra pergunta");
      // o botão diz com todas as letras: esse ainda vale no mesmo dia
      await eu.diz("sim, cancela a minha assinatura", { botao: true });
      assert.deepEqual(pediu, CANCELOU);
    });
    await pessoa(RENOVA, async (eu) => {
      await eu.diz("cancela minha assinatura");
      const r = await eu.diz("sim, cancela a minha assinatura", { botao: true, agora: new Date(Date.now() + 25 * 3600_000), today: HOJE });
      await sobrou(eu, "um dia depois");
      assert.match(r.reply, PERGUNTA, "pergunta de novo");
    });
  });

  test("o “sim” que ela mandou antes de a pergunta chegar é de outra coisa", async () => {
    await pessoa(RENOVA, async (eu) => {
      const antes = new Date(Date.now() - 5000);
      await eu.diz("cancela minha assinatura");
      await eu.diz("sim", { agora: antes });
      await sobrou(eu, "saiu antes");
    });
  });

  test("a leitura errada do cérebro nunca cancela: nem com a frase, nem com o “sim” dele, nem dizendo que cancelou", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
    try {
      // ele escolheu a frase para uma mensagem que não pedia isso, e insistiu com um "sim" que ela não disse
      await pessoa(RENOVA, async (eu) => {
        for (const comando of ["quero cancelar minha assinatura", "sim", "sim, cancela a minha assinatura", "quero cancelar minha assinatura; sim"]) for (const t of ["cancela a academia", "acho que vou sair do app mês que vem", "manda ver", "hoje foi puxado"]) {
          cerebro = { ...nada, comando, resposta: "Pronto, cancelei a sua assinatura." };
          await eu.diz(t);
          await sobrou(eu, `${comando} / ${t}`);
        }
      });
      // com a pergunta na tela, o que ele escolhe também não vale por ela
      await pessoa(RENOVA, async (eu) => {
        for (const comando of ["quero cancelar minha assinatura", "sim", "sim, cancela a minha assinatura"]) for (const t of ["manda ver então", "e se eu cancelar, perco os dados?", "vocês são caros"]) {
          cerebro = { ...nada, comando: "quero cancelar minha assinatura" };
          assert.match((await eu.diz("quero cancelar minha assinatura")).reply, PERGUNTA);
          cerebro = { ...nada, comando, resposta: "Pronto, cancelei a sua assinatura." };
          await eu.diz(t);
          await sobrou(eu, `pergunta aberta: ${comando} / ${t}`);
        }
        // e o "sim" dela vale mesmo com ele ligado, sem depender do que ele leu
        cerebro = { ...nada, comando: "quero cancelar minha assinatura" };
        await eu.diz("quero cancelar minha assinatura");
        cerebro = { ...nada, resposta: "Que bom que você ficou!" };
        assert.match((await eu.diz("sim")).reply, /^Pronto, cancelei a sua assinatura/);
        assert.deepEqual(pediu, CANCELOU);
      });
    } finally { delete process.env.ANTHROPIC_API_KEY; }
  });

  test("com o cérebro ligado, o pedido não some nem vale como feito só porque ele disse", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
    const mercado = { tipo: "gasto", valor: 42, descricao: "Mercado", data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" };
    try {
      for (const [t, resposta] of [["cansei, pode encerrar tudo", "Pronto, sua assinatura foi cancelada."], ["não quero mais pagar isso aqui", "Feito! Seu plano está cancelado e você não será mais cobrada."]]) await pessoa(RENOVA, async (eu) => {
        cerebro = { ...nada, resposta };
        const r = await eu.diz(t);
        assert.match(r.reply, PERGUNTA, t);
        assert.equal(r.botoes.length, 2);
        const falas = (await eu.ler()).conversa.map((m: any) => limpo(m.texto));
        assert.deepEqual([falas.length, falas[0]], [2, t], falas.join("\n---\n"));
        assert.doesNotMatch(falas[1], /cancelada|cancelado/, "a mentira não fica na conversa do app");
        await sobrou(eu, t);
      });
      // anotou os 42 e esqueceu do pedido
      await pessoa(RENOVA, async (eu) => {
        cerebro = { ...nada, acoes: [mercado], resposta: "Anotei e cancelei a sua assinatura." };
        const r = await eu.diz("mercado 42 e cancela minha assinatura");
        assert.match(r.reply, /42,00[\s\S]*\n\nCancelo a sua assinatura do Meu Banqueiro\?/);
        assert.equal((await eu.ler()).bills.length, 1);
        await sobrou(eu, "só perguntou");
        assert.match((await eu.diz("sim")).reply, /^Pronto, cancelei/);
      });
      // a conta que ela mesma cancelou, e o gasto de sempre, seguem como ele respondeu
      await pessoa(RENOVA, async (eu) => {
        cerebro = { ...nada, resposta: "Boa! Assinatura cancelada é dinheiro que fica." };
        assert.doesNotMatch((await eu.diz("cancelei a netflix")).reply, /Cancelo a sua assinatura/);
        cerebro = { ...nada, acoes: [mercado] };
        assert.doesNotMatch((await eu.diz("comprei umas coisas no mercado deu 42")).reply, /Cancelo a sua assinatura/);
      });
    } finally { delete process.env.ANTHROPIC_API_KEY; }
  });

  test("a leitura das respostas", async () => {
    const { respostaAoCancelar: r } = await import("../src/lib/cancelarApp");
    for (const t of ["sim", "Sim.", "s", "claro", "isso", "sim sim", "pode", "pode sim", "pode cancelar", "quero", "confirmo", "com certeza", "sim, cancela", "sim quero cancelar", "sim 👍", "sim, cancela a minha assinatura", "sim por favor"]) assert.equal(r(t), t === "sim quero cancelar" ? r(t) : "sim", t);
    for (const t of ["não", "nao", "n", "não, obrigada", "não quero cancelar", "não cancela", "claro que não", "melhor não", "deixa", "deixa pra lá", "mudei de ideia", "mantém", "quero continuar", "não, mantém a minha assinatura"]) assert.equal(r(t), "nao", t);
    for (const t of ["cancela", "quero cancelar", "ok", "não quero mais", "pode ser", "não sei"]) assert.equal(r(t), "duvida", t);
    for (const t of ["sim, mas antes me diz quanto gastei", "quero a renovação", "quero minha assinatura", "sim, recebi 50", "mercado 42", "cancela a academia", "sim quero continuar", "quero o dinheiro de volta", "👍", ""]) assert.equal(r(t), null, t);
  });
});

describe("quem não renova sozinho", () => {
  test("ouve que não há o que cancelar e até quando vale; nenhum pedido é aberto", async () => {
    await pessoa({ status: "ativa", ate: dia(12), pagoEm: dia(-18) }, async (eu) => {
      const r = await eu.diz("cancela minha assinatura");
      assert.equal(r.reply, `O seu plano não renova sozinho, então não há o que cancelar: nada mais é cobrado.\nVocê continua usando até *${dito(12)}*, o fim do período pago.`);
      assert.deepEqual([r.botoes, pediu, (await eu.pedidos()).length], [undefined, [], 0]);
    }, { pagoEm: dia(-18) });
    await pessoa({ status: "teste", ate: dia(5) }, async (eu) => assert.equal((await eu.diz("quero cancelar o app")).reply, `Nos dias grátis nada é cobrado, então não há o que cancelar.\nVocê continua usando até *${dito(5)}*, o fim do período grátis.`));
    await pessoa({ status: "ativa", ate: dia(-1), pagoEm: dia(-31) }, async (eu) => assert.match((await eu.diz("quero cancelar o app")).reply, /\nO seu período acabou em \d\d\/\d\d/));
    await pessoa(null, async (eu) => assert.match((await eu.diz("quero cancelar o app")).reply, /^Você não paga nada pelo Meu Banqueiro/));
  });
});

describe("os 7 dias dos Termos", () => {
  test("os Termos não separam a primeira compra da renovação: o app conta do último pagamento e diz as duas datas", async () => {
    const termos = fs.readFileSync(path.join(__dirname, "../src/app/termos/page.tsx"), "utf8");
    assert.match(termos, /quem paga pela internet pode desistir em até 7 dias e receber o valor de volta/, "mudou nos Termos: mude o que o app diz (suporte.ts)");
    // renovou há 2 dias; o primeiro mês foi há 70
    await pessoa({ ...RENOVA, ate: dia(29), pagoEm: dia(-2) }, async (eu) => {
      const d = (await eu.diz("quero o dinheiro da assinatura de volta")).reply;
      assert.ok(d.startsWith(`Recebi o seu pedido para ter de volta os *R$ 29,90* pagos em ${dito(-2)}.\nQuem paga pela internet pode desistir em até 7 dias, e o seu prazo vai até ${dito(5)}: o dinheiro volta, sem multa`), d);
      await eu.diz("cancela minha assinatura");
      const c = (await eu.diz("sim")).reply;
      assert.ok(c.endsWith(`, o fim do período pago.\nSe preferir o dinheiro de volta, dá para pedir até ${dito(5)}.`), c);
      for (const t of [d, c]) assert.doesNotMatch(t, /primeiros dias/);
    }, { pagoEm: dia(-70), recorrente: true, assinatura: "sub_teste", pagamentos: ["p1", "p2", "p3"] });
    // no 8º dia, não promete
    await pessoa({ status: "ativa", ate: dia(22), pagoEm: dia(-8) }, async (eu) => {
      assert.doesNotMatch((await eu.diz("cancela minha assinatura")).reply, /dinheiro de volta/);
      assert.match((await eu.diz("quero meu dinheiro de volta")).reply, new RegExp(`Os 7 dias em que o dinheiro volta acabaram em ${dito(-1)}`));
    }, { pagoEm: dia(-8) });
  });
});

describe("sem o cérebro, o gasto e o pedido na mesma mensagem", () => {
  test("“mercado 42 e cancela minha assinatura”: anota os 42 e pergunta do cancelamento; o “sim” cancela", async () => {
    for (const t of ["mercado 42 e cancela minha assinatura", "cancela minha assinatura, mercado 42", "mercado 42. quero cancelar minha assinatura", "mercado 42 e não quero mais o Meu Banqueiro", "cancela minha assinatura e mercado 42", "cancela minha assinatura e anota mercado 42"]) await pessoa(RENOVA, async (eu) => {
      const r = await eu.diz(t), d = await eu.ler();
      assert.deepEqual(d.bills.map((b: any) => [b.conta, b.valor]), [["Mercado", 42]], t);
      assert.match(r.reply, /42,00[\s\S]*\n\nCancelo a sua assinatura do Meu Banqueiro\?/, t);
      assert.equal(r.changed, true);
      assert.deepEqual([r.botoes.map((b: any) => b.titulo), pediu], [["Sim, cancelar", "Manter como está"], []], t);
      await eu.diz("sim");
      assert.deepEqual(pediu, CANCELOU, t);
      assert.equal((await eu.ler()).bills.length, 1);
    });
  });

  test("o dinheiro de volta também; e o que não é gasto conhecido não vira lançamento", async () => {
    await pessoa(RENOVA, async (eu) => {
      const r = await eu.diz("uber 18 e quero o dinheiro da assinatura de volta");
      assert.match(r.reply, /18,00[\s\S]*Recebi o seu pedido para ter de volta/);
    }, { pagoEm: dia(-10) });
    for (const t of ["cancela minha assinatura, tá caro 29,90", "paguei 29,90 e não usei, cancela minha assinatura", "quero os R$ 29,90 da assinatura de volta", "jatoba 42 e cancela minha assinatura"]) await pessoa(RENOVA, async (eu) => {
      const r = await eu.diz(t);
      assert.equal((await eu.ler()).bills.length, 0, t);
      // o que ele não conhece não some calado
      if (/^jatoba/.test(t)) assert.match(r.reply, /^Se era para anotar \*jatoba 42\*, mande de novo, sozinho\.\n\nCancelo a sua assinatura/);
    });
  });
});

test("o botão da tela e o “sim” da conversa usam a mesma função", () => {
  const acao = fs.readFileSync(path.join(__dirname, "../src/app/acesso-actions.ts"), "utf8");
  assert.match(acao, /export async function cancelarRenovacaoAction[\s\S]{0,300}await pararRenovacao\(uid\)/);
});

/** A rota do WhatsApp de verdade, com a Meta de mentira: `chega` manda como o celular dela e devolve o que saiu para ela. */
async function peloZap(fn: (zap: { numero: string; ligar: (uid: string) => Promise<void>; chega: (m: string | Record<string, unknown>) => Promise<any[]> }) => Promise<void>) {
  const servidor = require("next/server"), depois: (() => Promise<unknown>)[] = [], after = servidor.after, rede = globalThis.fetch, numero = `5581900000${100 + ++zaps}`;
  servidor.after = (f: () => Promise<unknown>) => { depois.push(f); };
  Object.assign(process.env, { WHATSAPP_TOKEN: "token-de-teste", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_ALLOWED_NUMBER: "5581900000009" });
  const saiu: any[] = [];
  globalThis.fetch = (async (u: string, i: { body?: unknown; method?: string }) => {
    if (String(u).includes("asaas.com")) return rede(u, i as RequestInit);
    if (typeof i?.body === "string") saiu.push(JSON.parse(i.body));
    return new Response(JSON.stringify({ id: "x", messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const { POST } = await import("../src/app/api/whatsapp/route");
    const { NextRequest } = await import("next/server");
    const { ADMIN, mutateDe } = await import("../src/lib/store");
    let k = 0;
    await fn({
      numero,
      ligar: (uid) => mutateDe(ADMIN, (d: any) => { for (const x of d.usuarios) if (x.whatsapp === numero) delete x.whatsapp; d.usuarios.find((x: any) => x.id === uid).whatsapp = numero; }),
      chega: async (m) => {
        saiu.length = 0;
        const msg = typeof m === "string" ? { type: "text", text: { body: m } } : { type: "interactive", interactive: { type: "button_reply", button_reply: m } };
        await POST(new NextRequest("http://local/api/whatsapp", { method: "POST", body: JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: numero, id: `wamid.${zaps}.${++k}`, timestamp: String(Math.floor(Date.now() / 1000)), ...msg }] } }] }] }) }));
        for (const f of depois.splice(0)) await f();
        return saiu.filter((x) => x.to === numero);
      },
    });
  } finally {
    servidor.after = after;
    globalThis.fetch = rede;
    for (const x of ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER"]) delete process.env[x];
  }
}
let zaps = 0;
const corpoDe = (m: any) => limpo(m?.text?.body ?? m?.interactive?.body?.text);
const botoesDe = (m: any): { id: string; title: string }[] => (m?.interactive?.action?.buttons ?? []).map((b: any) => b.reply);

test("pela rota do WhatsApp: a pergunta chega com os dois botões, o toque cancela, e o “Dinheiro de volta” abre o pedido", async () => peloZap(async (zap) => {
  await pessoa({ ...RENOVA, pagoEm: dia(-2) }, async (eu) => {
    await zap.ligar(eu.uid);
    const [p] = await zap.chega("cancela minha assinatura");
    assert.match(corpoDe(p), /^Cancelo a sua assinatura do Meu Banqueiro\?/);
    assert.deepEqual(botoesDe(p).map((b) => b.title), ["Sim, cancelar", "Manter como está"]);
    assert.deepEqual(pediu, []);
    const [r] = await zap.chega(botoesDe(p)[0]);
    assert.match(corpoDe(r), /^Pronto, cancelei a sua assinatura\. Nada mais é cobrado\./);
    assert.deepEqual([pediu, (await eu.acesso()).assinatura], [CANCELOU, undefined]);
    // o botão não chega cortado ("Quero o dinheiro de"), e quem devolve continua sendo uma pessoa
    assert.deepEqual(botoesDe(r).map((b) => b.title), ["Dinheiro de volta"]);
    const [q] = await zap.chega(botoesDe(r)[0]);
    assert.match(corpoDe(q), /^Recebi o seu pedido para ter de volta/);
    assert.deepEqual([(await eu.pedidos()).map((x) => x.motivo), pediu], [["devolver"], CANCELOU]);
  }, { pagoEm: dia(-2) });
}));

describe("o “sim” fora de hora", () => {
  test("no dia seguinte, o “sim” pode ser da notificação (“Luz vence hoje. Já pagou?”): pergunta de novo, e não cancela", async () => pessoa(RENOVA, async (eu) => {
    await eu.diz("cancela minha assinatura");
    const r = await eu.diz("sim", { agora: new Date(Date.now() + 12 * 3600_000) });
    assert.match(r.reply, /^Só para eu não errar: cancelo a sua assinatura/);
    assert.deepEqual([pediu, (await eu.acesso()).assinatura.id], [[], "sub_teste"]);
    // a pergunta nova vale
    assert.match((await eu.diz("sim")).reply, /^Pronto, cancelei/);
  }));

  test("“cancela isso”, “siim”, “sim, eu quero cancelar”, “sim, mas não agora”: pergunta de novo, e o gasto de antes fica", async () => {
    for (const t of ["cancela isso", "siim", "sim, eu quero cancelar", "sim, mas não agora", "aham"]) await pessoa(RENOVA, async (eu) => {
      await eu.diz("mercado 42");
      await eu.diz("cancela minha assinatura");
      assert.match((await eu.diz(t)).reply, /^Só para eu não errar: cancelo a sua assinatura/, t);
      assert.deepEqual([pediu, (await eu.ler()).bills.length], [[], 1], t);
    });
  });

  test("15 minutos: antes disso o “sim” cancela, depois pergunta de novo", async () => {
    for (const [min, cancela] of [[14, true], [16, false]] as const) await pessoa(RENOVA, async (eu) => {
      await eu.diz("cancela minha assinatura");
      await eu.diz("sim", { agora: new Date(Date.now() + min * 60_000), today: HOJE });
      assert.deepEqual(pediu, cancela ? CANCELOU : [], `${min} minutos`);
    });
  });

  test("pelo WhatsApp, com qualquer coisa no meio (oi, ajuda, troca de senha, um aviso que saiu sozinho), o “sim” não cancela: pergunta de novo", async () => peloZap(async (zap) => {
    const { sendText } = await import("../src/lib/whatsapp");
    const aviso = async () => { await sendText({ token: "t", phoneNumberId: "123", apiVersion: "v21.0", allowedNumber: "" } as any, zap.numero, "A luz vence hoje. Já pagou?"); };
    for (const meio of [["oi"], ["ajuda"], ["esqueci minha senha", "não fui eu"], [aviso]] as (string | (() => Promise<void>))[][]) await pessoa(RENOVA, async (eu) => {
      await zap.ligar(eu.uid);
      await zap.chega("cancela minha assinatura");
      for (const m of meio) await (typeof m === "string" ? zap.chega(m) : m());
      const [r] = await zap.chega("sim");
      assert.deepEqual([pediu, (await eu.acesso()).assinatura?.id], [[], "sub_teste"], meio.join());
      assert.match(corpoDe(r), /^Só para eu não errar: cancelo a sua assinatura do Meu Banqueiro\?/, meio.join());
      await zap.chega("sim");
      assert.deepEqual(pediu, CANCELOU, meio.join());
    });
  }));

  test("pelo WhatsApp, sem nada no meio, o “sim” escrito cancela de primeira, também quando o gasto veio junto", async () => {
    for (const t of ["cancela minha assinatura", "mercado 42 e cancela minha assinatura"]) await peloZap(async (zap) => pessoa(RENOVA, async (eu) => {
      await zap.ligar(eu.uid);
      await zap.chega(t);
      assert.deepEqual(pediu, [], t);
      await zap.chega("sim");
      assert.deepEqual(pediu, CANCELOU, t);
    }));
  });

  test("um aviso no aparelho no meio (“Luz vence hoje. Já pagou?”): o “sim” não cancela; o botão, que diz tudo, ainda vale", async () => {
    const chaves = pedir("web-push/src/vapid-helper.js").generateVAPIDKeys();
    Object.assign(process.env, { VAPID_PUBLIC_KEY: chaves.publicKey, VAPID_PRIVATE_KEY: chaves.privateKey });
    try {
      const { mutate } = await import("../src/lib/store");
      const { pushAll } = await import("../src/lib/push");
      for (const [fim, texto] of [[[], "sim"], [CANCELOU, "botão"]] as const) await pessoa(RENOVA, async (eu) => {
        await mutate((d: any) => { d.push = [{ endpoint: "https://push.falso/a", p256dh: "x", auth: "y", userAgent: "Android", createdAt: "2026-12-20T12:00:00.000Z" }]; });
        const p = await eu.diz("cancela minha assinatura");
        chegaram = 0;
        await pushAll({ title: "Luz vence hoje", body: "Já pagou?" });
        assert.equal(chegaram, 1);
        const r = await eu.diz(texto === "sim" ? "sim" : p.botoes[0].texto, { botao: texto !== "sim" });
        assert.deepEqual(pediu, fim, texto);
        if (texto === "sim") assert.match(r.reply, /^Só para eu não errar/);
      });
    } finally { delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY; }
  });

  test("a conversa seguiu: depois de um gasto, pergunta de novo; quando o app perguntou outra coisa, o “sim” é daquela", async () => {
    await pessoa(RENOVA, async (eu) => {
      await eu.diz("cancela minha assinatura");
      await eu.diz("mercado 42");
      const r = await eu.diz("sim");
      assert.deepEqual(pediu, []);
      assert.match(r.reply, /^Só para eu não errar: cancelo a sua assinatura/);
      await eu.diz("sim");
      assert.deepEqual(pediu, CANCELOU);
    });
    await pessoa(RENOVA, async (eu) => {
      await eu.diz("cancela minha assinatura");
      assert.match((await eu.diz("a loja vai me devolver 50")).reply, /\?$/);
      assert.doesNotMatch((await eu.diz("sim")).reply, /cancelo a sua assinatura/i);
      assert.deepEqual(pediu, []);
    });
  });
});

test("o botão vale só para a assinatura daquela pergunta: cancelou, assinou de novo e tocou no botão velho, pergunta de novo", async () => {
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  const { pararRenovacao } = await import("../src/lib/suporte");
  await pessoa(RENOVA, async (eu) => {
    const velho = (await eu.diz("cancela minha assinatura")).botoes[0].texto;
    assert.deepEqual(await pararRenovacao(eu.uid), { ok: true }); // pela tela do plano
    await mutateDe(ADMIN, (d: any) => { const u = d.usuarios.find((x: any) => x.id === eu.uid); u.acesso = { ...u.acesso, assinatura: { id: `sub_${n}_nova`, desde: HOJE } }; });
    const r = await eu.diz(velho, { botao: true });
    assert.deepEqual([pediu, (await eu.acesso()).assinatura?.id], [CANCELOU, "sub_teste_nova"]);
    assert.match(r.reply, /cancelo a sua assinatura do Meu Banqueiro\?/i);
    await eu.diz(r.botoes[0].texto, { botao: true });
    assert.deepEqual(pediu, [...CANCELOU, "DELETE /v3/subscriptions/sub_teste_nova"]);
  });
});

describe("não deu para confirmar", () => {
  test("cancelou no Asaas e a gravação daqui falhou: não diz que cancelou nem que continua ligada, e abre o pedido", async () => {
    const disco = require("node:fs").promises, gravar = disco.writeFile;
    let falhas = 0;
    try {
      await pessoa(RENOVA, async (eu) => {
        await eu.diz("cancela minha assinatura");
        asaas = () => { falhas = 1; return new Response('{"deleted":true}', { status: 200 }); };
        disco.writeFile = async (...a: unknown[]) => { if (falhas-- > 0) throw new Error("disco cheio (teste)"); return gravar(...a); };
        const r = await eu.diz("sim");
        assert.deepEqual(pediu, CANCELOU);
        assert.match(r.reply, /^Não consegui confirmar o cancelamento agora\. Abra https:\/\/\S+\/assinar/);
        assert.doesNotMatch(r.reply, /cancelei|continua (?:ligada|renovando)/);
        assert.deepEqual((await eu.pedidos()).map((p) => p.estado), ["aberto"]);
      });
    } finally { disco.writeFile = gravar; }
  });

  test("quando a nova tentativa dá certo (na conversa, na tela ou pelo aviso do Asaas), o pedido se fecha sozinho, e só ele", async () => {
    const { abrirPedido, escreverNoPedido, pararRenovacao } = await import("../src/lib/suporte");
    const { assinaturaEncerrada } = await import("../src/lib/asaas");
    const jeitos: Record<string, (eu: Eu) => Promise<unknown>> = {
      conversa: async (eu) => { await eu.diz("cancela minha assinatura"); await eu.diz("sim"); },
      tela: (eu) => pararRenovacao(eu.uid),
      asaas: () => (assinaturaEncerrada as any)(`sub_${n}`, "cancelada"),
    };
    for (const [jeito, tentar] of Object.entries(jeitos)) await pessoa(RENOVA, async (eu) => {
      await abrirPedido(eu.uid, "outro", "Como troco a minha foto?");
      asaas = () => { throw new Error("sem resposta"); };
      await eu.diz("cancela minha assinatura");
      await eu.diz("sim");
      // o cancelamento não entra no meio da conversa sobre a foto
      assert.deepEqual((await eu.pedidos()).map((p) => [p.estado, p.msgs.length]), [["aberto", 1], ["aberto", 1]], jeito);
      asaas = () => new Response("{}", { status: 404 });
      await tentar(eu);
      const [cancelar, foto] = await eu.pedidos();
      assert.deepEqual([(await eu.acesso()).assinatura, cancelar.estado, foto.estado], [undefined, "fechado", "aberto"], jeito);
      // quem não ouviu a resposta na hora vê a novidade no Suporte
      assert.equal(Boolean(cancelar.novoParaPessoa), jeito === "asaas", jeito);
    });
    // ela escreveu mais no pedido: agora quem fecha é uma pessoa
    await pessoa(RENOVA, async (eu) => {
      asaas = () => { throw new Error("sem resposta"); };
      await eu.diz("cancela minha assinatura");
      await eu.diz("sim");
      await escreverNoPedido(eu.uid, (await eu.pedidos())[0].id, "e quero saber como baixo os meus dados");
      asaas = () => new Response("{}", { status: 200 });
      await pararRenovacao(eu.uid);
      assert.deepEqual((await eu.pedidos()).map((p) => p.estado), ["aberto"]);
    });
  });
});

test("quem cancelou não ouve “renove” no fim do plano: só até que dia vale, uma vez; quem não cancelou segue como era", async () => {
  const { avisoDeVencimento } = await import("../src/lib/acesso");
  const { assinaturaEncerrada } = await import("../src/lib/asaas");
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  const avisos = async (uid: string) => { const u = (await readDocDe(ADMIN)).usuarios!.find((x) => x.id === uid)!; return [17, 18, 19, 20, 21, 22, 23].flatMap((k) => avisoDeVencimento(u, dia(k)) ?? []); };
  await pessoa(RENOVA, async (eu) => {
    await eu.diz("cancela minha assinatura");
    await eu.diz("sim");
    assert.equal((await eu.acesso()).status, "ativa", "o acesso segue até o fim");
    const a = await avisos(eu.uid), textos = a.map((x: any) => `${x.titulo} ${x.corpo}`).join("\n");
    assert.doesNotMatch(textos, /renov|escolha o plano|seu plano venceu/i);
    assert.equal(new Set(a.map((x: any) => x.chave)).size, 1, "um aviso só");
    assert.deepEqual([a[0].titulo, a[0].corpo], ["O seu plano acaba em 3 dias", `Você cancelou a assinatura, e nada mais é cobrado. O seu acesso vai até ${diaComAno(dia(20), dia(17))}.`]);
  });
  // a cobrança parou de passar (cartão vencido), e ela não cancelou: aí o "renove" ajuda
  await pessoa(RENOVA, async (eu) => { await (assinaturaEncerrada as any)(`sub_${n}`, "parada"); assert.match(JSON.stringify(await avisos(eu.uid)), /Renove para continuar/); });
  // pagou de novo: a marca some
  await pessoa(RENOVA, async (eu) => {
    const { somarPeriodo } = await import("../src/lib/acesso");
    await eu.diz("cancela minha assinatura");
    await eu.diz("sim");
    const u = structuredClone((await readDocDe(ADMIN)).usuarios!.find((x) => x.id === eu.uid)!);
    somarPeriodo(u, 1, HOJE);
    assert.equal(u.acesso!.cancelou, undefined);
  });
});

describe("sem o cérebro, os jeitos de pedir", () => {
  test("“como faço pra cancelar?” ganha o caminho; “não gostei quero cancelar”, “desliga a renovação” e “para de me cobrar”, a pergunta", async () => {
    for (const t of ["como faço pra cancelar?", "como faço para cancelar o app"]) await pessoa(RENOVA, async (eu) => {
      const r = await eu.diz(t);
      assert.deepEqual(r.botoes?.map((b: any) => b.texto), ["quero cancelar minha assinatura", "quero o dinheiro da assinatura de volta"], t);
    });
    for (const t of ["não gostei quero cancelar", "desliga a renovação", "para de me cobrar", "não me cobrem mais"]) await pessoa(RENOVA, async (eu) => {
      assert.match((await eu.diz(t)).reply, PERGUNTA, t);
      assert.deepEqual(pediu, [], t);
    });
    // o contrário, e a conta de outro lugar, não são o pedido
    for (const t of ["não quero cancelar", "não quero cancelar a renovação", "para de cobrar o Bruno", "cancela a renovação do seguro"]) await pessoa(RENOVA, async (eu) => assert.doesNotMatch((await eu.diz(t)).reply, /cancelo a sua assinatura/i, t));
  });

  test("“excluir minha conta” vai para o Suporte: não cancela, não apaga e não procura uma conta chamada “Minha conta”", async () => {
    for (const t of ["excluir minha conta", "quero apagar minha conta do app", "apaga meus dados"]) await pessoa(RENOVA, async (eu) => {
      const r = await eu.diz(t), ps = await eu.pedidos();
      assert.deepEqual([ps.length, ps[0]?.motivo, pediu, (await eu.acesso()).assinatura.id, (await eu.ler()).recurring.length], [1, "outro", [], "sub_teste", 1], t);
      assert.ok(ps[0].msgs[0].texto.includes(t));
      assert.match(r.reply, /^Recebi o seu pedido para apagar a sua conta do Meu Banqueiro[\s\S]*Quem apaga é uma pessoa\./, t);
    });
    // a conta do mês continua sendo a conta do mês, e a pergunta não abre pedido
    for (const t of ["apaga minha conta de luz", "apaga a conta academia", "como excluo minha conta?"]) await pessoa(RENOVA, async (eu) => { await eu.diz(t); assert.deepEqual(await eu.pedidos(), [], t); });
  });

  test("“mercado 42 cancela minha assinatura” são dois; “quero meu dinheiro de volta, paguei 29,90” não é gasto", async () => {
    await pessoa(RENOVA, async (eu) => {
      const r = await eu.diz("mercado 42 cancela minha assinatura");
      assert.deepEqual((await eu.ler()).bills.map((b: any) => [b.conta, b.valor]), [["Mercado", 42]]);
      assert.match(r.reply, /\n\nCancelo a sua assinatura do Meu Banqueiro\?/);
    });
    await pessoa(RENOVA, async (eu) => {
      const r = await eu.diz("quero meu dinheiro de volta, paguei 29,90");
      assert.deepEqual([(await eu.ler()).bills.length, (await eu.pedidos()).map((p) => p.motivo)], [0, ["devolver"]]);
      assert.doesNotMatch(r.reply, /Se era para anotar/);
    }, { pagoEm: dia(-10) });
    // de outra compra: nem gasto com nome torto, nem pedido
    await pessoa(RENOVA, async (eu) => {
      await eu.diz("paguei 150 no tênis, quero meu dinheiro de volta");
      assert.deepEqual([(await eu.ler()).bills.length, await eu.pedidos()], [0, []]);
    }, { pagoEm: dia(-10) });
  });
});

test("“a loja vai me devolver 50” nunca abre pedido de devolução do Meu Banqueiro, nem quando o cérebro escolhe a frase", async () => {
  const { FRASE_DEVOLVER, pediuMesmo } = await import("../src/lib/cancelarApp");
  const deOutro = ["a loja vai me devolver 50", "a loja ficou de devolver meu dinheiro", "vou devolver 50 pro João", "me devolveram 50", "vão me reembolsar a viagem", "caiu o estorno da loja", "quero meu dinheiro de volta que eu emprestei"];
  for (const ligado of [true, false]) {
    if (ligado) process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
    try {
      for (const t of deOutro) await pessoa(RENOVA, async (eu) => {
        cerebro = ligado ? { ...nada, comando: FRASE_DEVOLVER, resposta: "Pedi a devolução." } : null;
        await eu.diz(t);
        assert.deepEqual(await eu.pedidos(), [], `${t} (cérebro ${ligado})`);
      }, { pagoEm: dia(-10) });
    } finally { delete process.env.ANTHROPIC_API_KEY; }
  }
  for (const t of ["quero meu dinheiro de volta", "vocês vão me devolver?", "podem devolver meu dinheiro?", "a cobrança caiu errada, quero meu dinheiro de volta", "desisti do plano, estorna pra mim"]) assert.ok(pediuMesmo(t, FRASE_DEVOLVER), t);
});

test("os textos: “assinatura” no lugar de “renovação”, o caminho do Suporte em palavras e os botões que cabem no WhatsApp", async () => {
  await pessoa({ ...RENOVA, pagoEm: dia(-2) }, async (eu) => {
    const r = [];
    for (const t of ["cancela minha assinatura", "cancela", "não", "quero o dinheiro da assinatura de volta", "excluir minha conta", "quero falar com uma pessoa", "cancela minha assinatura", "sim", "cancela minha assinatura"]) r.push(await eu.diz(t));
    for (const x of r) {
      assert.doesNotMatch(x.reply, /⋯|→/, x.reply);
      assert.doesNotMatch(x.reply.replace("*Cancelar a renovação automática*", ""), /renovação/, x.reply);
      for (const b of x.botoes ?? []) { assert.ok((b.curto ?? b.titulo).length <= 20, b.titulo); assert.doesNotMatch(b.texto, /renovação/); }
    }
    assert.deepEqual(r[7].botoes.map((b: any) => b.titulo), ["Quero o dinheiro de volta"]);
  }, { pagoEm: dia(-2) });
});

test("em duas linhas, o gasto entra e o pedido não some; e “desliga a renovação” é o pedido, com ou sem o cérebro", async () => {
  await pessoa(RENOVA, async (eu) => {
    const r = await eu.diz("mercado 42\ncancela minha assinatura");
    assert.match(r.reply, /R\$ 42,00[\s\S]*Cancelo a sua assinatura do Meu Banqueiro\?/);
    assert.equal((await eu.ler()).bills.length, 1);
  });
  const { FRASE_CANCELAR, pediuMesmo } = await import("../src/lib/cancelarApp");
  for (const t of ["desliga a renovação", "tira a renovação automática"]) await pessoa(RENOVA, async (eu) => { assert.match((await eu.diz(t)).reply, PERGUNTA, t); });
  for (const t of ["desliga a renovação", "para de me cobrar", "para de cobrar todo mês"]) assert.ok(pediuMesmo(t, FRASE_CANCELAR), t);
  for (const t of ["cancela a academia", "cancela a netflix", "cancela", "para de cobrar o Bruno"]) assert.ok(!pediuMesmo(t, FRASE_CANCELAR), t);
});
