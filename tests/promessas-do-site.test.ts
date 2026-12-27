// O que o site e os Termos prometem, o app faz (reunião de 26/12). Uma pessoa inventada, com os números do site: entraram
// 4.200, contas de 1.218, 30% para guardar, dia 12/12. Um teste para cada promessa. Tudo fictício.
import { after, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "promessas-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));
createRequire(import.meta.url).extensions[".css"] = () => {};

const HOJE = "2026-12-12";
const AGORA = new Date("2026-12-12T15:00:00Z");
// o relógio fica parado em 12/12: sem isto, o acesso das pessoas inventadas venceria com o passar dos dias
mock.timers.enable({ apis: ["Date"], now: AGORA });
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
/** Quem lê, de mentira: o teste diz o que voltou da leitura. */
async function comClaude<R>(saida: Record<string, unknown>, fn: () => Promise<R>): Promise<R> {
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  globalThis.fetch = (async () => new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify(saida) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
  try { return await fn(); } finally { globalThis.fetch = semRede; delete process.env.ANTHROPIC_API_KEY; }
}

let n = 0;
type Manda = (t: string, o?: Record<string, unknown>) => Promise<any>;
/** A pessoa do site: 86,10 por dia. `acesso` põe a situação do plano dela no cadastro. */
async function comPessoa<R>(fn: (f: { manda: Manda; ler: () => Promise<any>; uid: string }) => Promise<R>, extra?: (d: any) => void, acesso?: Record<string, unknown>, cobranca?: Record<string, unknown>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ADMIN, comUsuario, mutate, mutateDe, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = (await criarUsuario(`Pessoa ${++n}`, `promessa${n}`, `senha-promessa-${n}-123`)).usuario!;
  if (acesso) await mutateDe(ADMIN, (d: any) => {
    d.usuarios.find((x: any) => x.id === u.id).acesso = { desde: "2026-11-01T12:00:00Z", origem: "site", ...acesso };
    if (cobranca) d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, ...d.venda, cobrancas: [...(d.venda?.cobrancas ?? []), { id: `chk_${u.id}`, uid: u.id, plano: "mensal", valor: 29.9, criadoEm: "2026-11-01T12:00:00Z", ...cobranca }] };
  });
  return comUsuario(u.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3; d.settings.guardarEscolha = "2026-10-01";
      d.dicas = { vistas: [], desligadas: true };
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4200, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 1 }];
      d.bills = [{ id: 2, month: "2026-12", conta: "Contas do mês", tipo: "Variável", dia: 5, valor: 1218, pago: true, noCartao: false, origem: "app", createdAt: "2026-12-05T12:00:00Z" }];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      extra?.(d);
    });
    let k = 0;
    return fn({ manda: (t, o) => runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(AGORA.getTime() + ++k * 60_000), ...o }), ler: readDoc, uid: u.id });
  });
}
const limpo = (t: unknown) => String(t).replace(/\u00a0/g, " ");
const linhas = (t: unknown) => (limpo(t).match(/Hoje (?:ainda dá|passou)[^\n]*|Com isso, acabou o valor de hoje\./g) ?? []);

// ───────── 1. anotar um gasto diz quanto ainda dá hoje ─────────

test("o dia do site: mercado 42, uber 18 no áudio e a foto de 19,80 dizem quanto ainda dá hoje", async () => {
  await comPessoa(async ({ manda }) => {
    const texto = await manda("gastei 42 no mercado");
    assert.deepEqual(linhas(texto.reply), ["Hoje ainda dá R$ 44,10."]);
    assert.deepEqual(linhas(texto.whatsapp), ["Hoje ainda dá R$ 44,10."]);
    assert.match(limpo(texto.reply), /^Anotado: [^\n]+\n\nHoje ainda dá R\$ 44,10\.\n\nErrou\?/, "o que anotou e o que ainda dá hoje, sem o resto do mês");
    // a mesma conta do "quanto dá hoje?"
    assert.equal((await manda("quanto dá para gastar hoje?")).gastar.cartao.porDia, 44.1);
    const audio = await manda("uber dezoito reais", { rotulo: "Áudio: “uber dezoito reais”", prefixo: "Ouvi: “uber dezoito reais”" });
    assert.deepEqual(linhas(audio.reply), ["Hoje ainda dá R$ 26,10."]);
    const foto = await comClaude({ acoes: [acao({ valor: 19.8, descricao: "Farmácia", data: HOJE, categoria: "Saúde" })], extrato: [], fatura: [] }, () => manda("", { anexo: { base64: Buffer.from("foto").toString("base64"), mime: "image/jpeg" }, rotulo: "Foto do comprovante" }));
    assert.deepEqual(linhas(foto.reply), ["Hoje ainda dá R$ 6,30."]);
  });
});

test("no app também, e vários gastos juntos dizem uma vez só", async () => {
  await comPessoa(async ({ manda, ler }) => {
    const r = await manda("mercado 42\nuber 18", { source: "app" });
    assert.deepEqual(linhas(r.reply), ["Hoje ainda dá R$ 26,10."]);
    const { partesDaResposta } = await import("../src/lib/cartaoConversa");
    const p = partesDaResposta((await ler()).conversa.at(-1));
    assert.deepEqual([p.recibos?.length, limpo(p.livre?.valor), limpo(p.resto)], [2, "R$ 1.662,00", "Hoje ainda dá R$ 26,10."], "o cartão do app não muda");
  });
});

test("o cartão em imagem do WhatsApp não muda: a linha vai na legenda", async () => {
  const { partesDoCartao } = await import("../src/lib/reciboTexto");
  await comPessoa(async ({ manda }) => {
    const r = await manda("gastei 42 no mercado");
    const p = partesDoCartao(r.recibos, r.reply, r.faixa);
    assert.deepEqual([p.faixa?.rotulo, limpo(p.faixa?.valor), limpo(p.resto), p.errou], ["Livre no mês", "R$ 1.680,00", "Hoje ainda dá R$ 44,10.", "Errou? Mande *desfazer*."]);
  });
});

test("passou do dia: diz quanto e como fica amanhã, sem repetir o aviso de ritmo", async () => {
  await comPessoa(async ({ manda }) => {
    const passou = await manda("gastei 90 no mercado");
    // na vez em que o aviso de ritmo sai, ele já conta: a linha não repete
    assert.ok(passou.ritmo);
    assert.deepEqual(linhas(passou.reply), []);
    const depois = await manda("gastei 8,10 na padaria");
    // 1.722 - 98,10 = 1.623,90, em 19 dias
    assert.deepEqual(linhas(depois.reply), ["Hoje passou R$ 12,00; amanhã dá R$ 85,47 por dia."]);
  });
});

test("sem ganho anotado, mês no vermelho, gasto de ontem ou conta paga: nada novo é dito", async () => {
  await comPessoa(async ({ manda }) => assert.deepEqual(linhas((await manda("gastei 42 no mercado")).reply), []), (d) => { d.incomes = []; });
  await comPessoa(async ({ manda }) => assert.deepEqual(linhas((await manda("gastei 42 no mercado")).reply), []), (d) => { d.bills[0].valor = 4000; });
  await comPessoa(async ({ manda }) => {
    assert.deepEqual(linhas((await manda("gastei 42 no mercado ontem")).reply), []);
    assert.deepEqual(linhas((await manda("recebi 100 da venda da cadeira")).reply), []);
  });
});

// ───────── 2. cancelar e ter o dinheiro de volta, pela conversa ─────────

const NAO_RENOVA = /^O seu plano não renova sozinho, então não há o que cancelar: nada mais é cobrado\.\nVocê continua usando até \*20\/12\*, o fim do período pago\.$/;
const pedidos = async (uid: string) => (await import("../src/lib/suporte")).pedidosDe(uid);

test("quem pede para cancelar ou quer o dinheiro de volta é entendido; conta, compra e desfazer não se confundem", async () => {
  const { lerPedidoDoApp } = await import("../src/lib/cancelarApp");
  const tipo = (t: string) => lerPedidoDoApp(t)?.tipo ?? null;
  for (const t of ["quero cancelar", "cancela minha assinatura", "Quero cancelar meu plano.", "oi, quero cancelar o app porque tá caro", "não quero mais o Meu Banqueiro", "quero encerrar minha conta", "quero cancelar a renovação automática"]) assert.equal(tipo(t), "cancelar", t);
  for (const t of ["quero meu dinheiro de volta", "não gostei, quero meu dinheiro de volta", "quero reembolso da assinatura", "me devolve meu dinheiro", "quero cancelar e quero meu dinheiro de volta", "quero os R$ 29,90 da assinatura de volta"]) assert.equal(tipo(t), "devolver", t);
  for (const t of ["cancela", "cancelar", "cancela isso", "cancela a netflix", "cancela minha assinatura da netflix", "cancelei a academia", "cancelei minha assinatura", "quero cancelar o plano de saúde", "não quero cancelar minha assinatura", "quero cancelar minha conta do nubank", "não quero mais receber avisos", "quero sair das dívidas",
    "quero reembolso da farmácia", "quero meu dinheiro de volta da loja", "quero meu dinheiro de volta, o tênis veio com defeito", "recebi 50 de reembolso", "o bruno me devolveu 50", "vou devolver o dinheiro", "mercado 42"]) assert.equal(tipo(t), null, t);
});

test("cancelar pela conversa: o app pergunta, e nada é cancelado sem o sim dela (o resto em cancelar-por-mensagem.test.ts)", async () => {
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  await comPessoa(async ({ manda, ler, uid }) => {
    const r = await manda("cancela minha assinatura");
    assert.equal(limpo(r.reply), "Cancelo a sua assinatura do Meu Banqueiro? Não tem multa, e nada mais é cobrado.\nVocê continua usando até *09/01/2027*, o fim do período pago.");
    assert.deepEqual(r.botoes.map((b: any) => b.titulo), ["Sim, cancelar", "Manter como está"]);
    assert.equal((await pedidos(uid)).length, 0);
    const eu = (await readDocDe(ADMIN)).usuarios!.find((u) => u.id === uid)!;
    assert.deepEqual([eu.acesso!.status, eu.acesso!.assinatura?.id], ["ativa", "sub_1"], "só o sim dela cancela");
    // a conversa guarda o que foi dito, e nada virou lançamento
    assert.deepEqual((await ler()).conversa.map((m: any) => m.de), ["voce", "banqueiro"]);
    assert.equal((await ler()).bills.length, 1);
  }, undefined, { status: "ativa", ate: "2027-01-09", pagoEm: "2026-12-10", assinatura: { id: "sub_1", desde: "2026-12-10" } }, { pagoEm: "2026-12-10" });
});

test("dinheiro de volta pela conversa: nos 7 dias volta; depois, o pedido vai e o prazo é dito", async () => {
  await comPessoa(async ({ manda, uid }) => {
    const r = limpo((await manda("quero meu dinheiro de volta")).reply);
    assert.match(r, /^Recebi o seu pedido para ter de volta os \*R\$ 29,90\* pagos em 10\/12\.\nQuem paga pela internet pode desistir em até 7 dias, e o seu prazo vai até 17\/12: o dinheiro volta, sem multa/);
    assert.doesNotMatch(r, /renova|administrador/i);
    const [p] = await pedidos(uid);
    assert.deepEqual([p.motivo, p.pagamento?.valor, p.devolvido], ["devolver", 29.9, undefined], "devolver, só quem cuida do app");
  }, undefined, { status: "ativa", ate: "2027-01-09", pagoEm: "2026-12-10" }, { pagoEm: "2026-12-10" });
  await comPessoa(async ({ manda, uid }) => {
    const r = limpo((await manda("quero reembolso da assinatura")).reply);
    assert.match(r, /Os 7 dias em que o dinheiro volta acabaram em 27\/11, então quem cuida do app vai olhar o seu caso\. Para só cancelar, não tem multa: você continua usando até \*20\/12\*/);
    assert.equal((await pedidos(uid)).length, 1);
  }, undefined, { status: "ativa", ate: "2026-12-20", pagoEm: "2026-11-20" }, { pagoEm: "2026-11-20" });
  // quem não paga nada não abre pedido à toa
  await comPessoa(async ({ manda, uid }) => {
    assert.match(limpo((await manda("quero cancelar")).reply), /^Você não paga nada pelo Meu Banqueiro/);
    assert.match(limpo((await manda("quero meu dinheiro de volta")).reply), /^Você não paga nada pelo Meu Banqueiro/);
    assert.equal((await pedidos(uid)).length, 0);
  });
});

test("quem cuida do app é avisado do pedido, pelo caminho do Suporte", async () => {
  const { ADMIN, comUsuario, mutate } = await import("../src/lib/store");
  const enviados: string[] = [];
  process.env.WHATSAPP_TOKEN = "token-de-teste";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  try {
    await comUsuario(ADMIN, () => mutate((d) => { d.whatsapp.waId = "5581900000001"; d.whatsapp.ultimaEntrada = new Date().toISOString(); }));
    await comPessoa(async ({ manda }) => {
      globalThis.fetch = (async (_u: unknown, init: { body: string }) => { enviados.push(limpo(JSON.parse(init.body).text?.body)); return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 }); }) as unknown as typeof fetch;
      await manda("quero o dinheiro da assinatura de volta");
    }, undefined, { status: "ativa", ate: "2026-12-20", pagoEm: "2026-11-20" }, { pagoEm: "2026-11-20" });
    assert.deepEqual(enviados, ["*Pedido de suporte*\nQuer o dinheiro de volta\nAbra a Gestão no app para responder."]);
  } finally {
    globalThis.fetch = semRede;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  }
});

test("com quem lê ligado: ele escolhe o pedido, e com todas as letras o pedido vai mesmo que ele só converse", async () => {
  const plano = [undefined, { status: "ativa", ate: "2026-12-20", pagoEm: "2026-11-20" }, { pagoEm: "2026-11-20" }] as const;
  await comPessoa(async ({ manda, uid }) => {
    const r = await comClaude({ ...nada, comando: "quero cancelar minha assinatura", resposta: "Pena! Já cancelei para você." }, () => manda("cansei desse troço, não quero mais pagar isso aqui não"));
    assert.match(limpo(r.reply), NAO_RENOVA, "sem a frase que diz que já cancelou");
    assert.equal((await pedidos(uid)).length, 0);
  }, ...plano);
  await comPessoa(async ({ manda, uid }) => {
    const r = await comClaude({ ...nada, resposta: "Que pena. Você pode ver isso no app." }, () => manda("quero cancelar minha assinatura"));
    assert.match(limpo(r.reply), NAO_RENOVA);
    assert.equal((await pedidos(uid)).length, 0);
    // a frase que a resposta manda escrever também não depende de quem lê
    const volta = await comClaude({ ...nada, resposta: "Entendi." }, () => manda("quero o dinheiro da assinatura de volta"));
    assert.match(limpo(volta.reply), /^Recebi o seu pedido para ter de volta/);
    assert.deepEqual((await pedidos(uid)).map((p) => p.motivo), ["devolver"]);
  }, ...plano);
  // a Netflix dela nunca vira o pedido de sair do app
  await comPessoa(async ({ manda, uid }) => {
    await comClaude({ ...nada, comando: "quero cancelar minha assinatura" }, () => manda("cancela minha assinatura da netflix"));
    assert.equal((await pedidos(uid)).length, 0);
  }, ...plano);
});

test("\"quero cancelar\" logo depois de anotar, e \"como eu cancelo?\": pergunta antes, com os botões", async () => {
  await comPessoa(async ({ manda, uid }) => {
    await manda("uber 18");
    const r = await manda("quero cancelar");
    assert.match(limpo(r.reply), /Você cancela o Meu Banqueiro por aqui mesmo, sem multa[\s\S]*mande \*desfazer\*/);
    assert.deepEqual(r.botoes.map((b: any) => b.texto), ["quero cancelar minha assinatura", "quero o dinheiro da assinatura de volta"]);
    assert.equal((await pedidos(uid)).length, 0);
    assert.match(limpo((await manda("como eu cancelo?")).reply), /Você cancela o Meu Banqueiro por aqui mesmo/);
    assert.match(limpo((await manda(r.botoes[0].texto, { botao: true })).reply), NAO_RENOVA);
    assert.equal((await pedidos(uid)).length, 0);
  }, undefined, { status: "ativa", ate: "2026-12-20", pagoEm: "2026-11-20" }, { pagoEm: "2026-11-20" });
});

// ───────── 3 e 4. o que o site e os Termos dizem do plano ─────────

/** O site guarda os preços por 5 minutos: a cada página, o relógio anda 6, para ler de novo o que está guardado. */
async function textoDe(pagina: "conheca" | "termos", venda: Record<string, unknown>): Promise<string> {
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  await mutateDe(ADMIN, (d: any) => { d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, ...venda }; });
  mock.timers.tick(6 * 60_000);
  const m = (pagina === "conheca" ? await import("../src/app/conheca/page") : await import("../src/app/termos/page")) as unknown as { default: any };
  return limpo(renderToStaticMarkup(await (m.default.default ?? m.default)()).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")).replace(/\s+/g, " ");
}

test("com a renovação ligada, o site e os Termos não dizem que nada renova sozinho; desligada, dizem", async () => {
  const asaas = { chave: "chave-ficticia", token: "segredo" };
  for (const liga of [{ pixAuto: true }, { recorrente: true }]) {
    const site = await textoDe("conheca", { asaas: { ...asaas, ...liga } }), termos = await textoDe("termos", { asaas: { ...asaas, ...liga } });
    for (const t of [site, termos]) assert.doesNotMatch(t, /Nada é (?:renovado|cobrado) sozinho/);
    assert.match(site, /O anual não renova sozinho[^.]*\. No mensal, você escolhe: ele renova sozinho, e você cancela quando quiser, ou você paga um mês só\./);
    assert.match(termos, /O plano anual e o pagamento de um mês só não renovam sozinhos[^.]*\. O mensal só renova sozinho para quem escolhe assim, e pode ser cancelado quando quiser\./);
  }
  assert.match(await textoDe("conheca", { asaas }), /Nada é renovado sozinho/);
  assert.match(await textoDe("termos", { asaas }), /Nada é cobrado sozinho/);
});

test("o desconto do anual é o mesmo no site e na tela de pagar, arredondado para baixo", async () => {
  const { descontoAnualDe } = await import("../src/lib/acesso");
  assert.equal(descontoAnualDe({ preco: 29.9 }), 30); // 249 no lugar de 358,80: 30,6%
  assert.deepEqual([descontoAnualDe({ preco: 30, precoAnual: 252 }), descontoAnualDe({ preco: 10, precoAnual: 200 }), descontoAnualDe({ preco: 0 })], [30, 0, 0]);
  assert.match(await textoDe("conheca", {}), /Anual 30% de desconto/);
  assert.match(fs.readFileSync(path.join(import.meta.dirname, "../src/app/assinar/page.tsx"), "utf8"), /const desconto = descontoAnualDe\(venda\);/);
});

// ───────── 5. as conversas desenhadas no site são as que o app responde ─────────

const semTag = (h: string) => limpo(h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")).replace(/\s+/g, " ").replace(/ ([:.])/g, "$1").trim();
async function htmlDoSite(): Promise<string> {
  const m = (await import("../src/app/conheca/page")) as unknown as { default: any };
  return renderToStaticMarkup(await (m.default.default ?? m.default)());
}

test("a abertura: a página pergunta da pizza, e o app responde com as mesmas palavras, com 42 já gastos dos 86,10", async () => {
  const html = await htmlDoSite();
  const pergunta = semTag(html.match(/<p class="pergunta">(.*?)<\/p>/)![1]), resposta = semTag(html.match(/<p class="resposta"><span>(.*?)<small>/)![1]);
  assert.deepEqual([pergunta, resposta], ["pizza de 40?", "Dá. Ainda sobram R$ 4,10 para hoje."]);
  for (const source of ["whatsapp", "app"]) await comPessoa(async ({ manda }) => {
    await manda("mercado 42", { source });
    assert.equal(limpo((await manda(pergunta, { source })).reply).split("\n")[0].replace(/\*/g, ""), resposta, source);
  });
});

test("o número que desce: a foto do mercado, o áudio da pizza e o amanhã dão os números da página", async () => {
  const dia = (await htmlDoSite()).split('id="como"')[1].split("</section>")[0];
  const [, mercado, pizza] = [...dia.matchAll(/<strong[^>]*>([\d,]+)<\/strong>/g)].map((m) => m[1]);
  const falado = semTag(dia.match(/“([^”]+)”/)![1]);
  await comPessoa(async ({ manda }) => {
    const foto = await comClaude({ acoes: [acao({ valor: 42, descricao: "Mercado", data: HOJE, categoria: "Mercado" })], extrato: [], fatura: [] }, () => manda("", { anexo: { base64: Buffer.from("foto").toString("base64"), mime: "image/jpeg" }, rotulo: "Foto do comprovante" }));
    assert.deepEqual(linhas(foto.reply), [`Hoje ainda dá R$ ${mercado}.`]);
    const audio = await manda(falado, { rotulo: `Áudio: “${falado}”`, prefixo: `Ouvi: “${falado}”` });
    assert.deepEqual(linhas(audio.reply), [`Hoje ainda dá R$ ${pizza}.`]);
    const amanha = semTag(dia.match(/o que sobrou e dá (.*?)<\/b>/)![1]);
    assert.ok(limpo((await manda("e amanhã?")).reply).replace(/\*/g, "").startsWith(`Amanhã dá ${amanha}`), amanha);
  });
});

test("a TV do site: em 7x, porque em 6x pesa em janeiro (IPVA) e em 8x chega em agosto (seguro do carro)", async () => {
  const html = await htmlDoSite(), t = semTag(html);
  const pergunta = semTag(html.match(/<p class="fala">(TV de [^<]*)</)![1]);
  await comPessoa(async ({ manda }) => {
    for (const x of ["salário 4200 todo dia 5", "contas da casa 1218 todo dia 5", "paguei contas da casa", "ipva 600 dia 15/01/2027", "seguro do carro 1200 dia 10/08/2027", "mercado 300"]) await manda(x);
    assert.match(limpo((await manda(pergunta)).reply), /^\*Parcele em 7x[\s\S]*R\$ 428,57[\s\S]*Em 6x, R\$ 500,00 pesariam em janeiro; em 8x, agosto já ficaria apertado \(Seguro do carro\)/);
    assert.match(t, /Parcele em 7x\. 6x de R\$ 500,00 pesa em janeiro, com o IPVA aperta 7x de R\$ 428,57 cabe em todos os meses melhor 8x de R\$ 375,00 chega no seguro do carro aperta/);
  }, (d) => { d.bills = []; });
});

test("a agenda do site: a frase escrita na página marca o lembrete", async () => {
  const frase = semTag((await htmlDoSite()).match(/“(Me lembra de [^”]+)”/)![1]);
  await comPessoa(async ({ manda }) => assert.match(limpo((await manda(frase)).reply), /^Combinado: te lembro de \*Renovar a CNH\* dom, 20\/12/));
});

test("o que o site não diz: quem conversa por trás, que só a gente faz, nem a senha do banco nos outros", async () => {
  const t = semTag(await htmlDoSite());
  assert.doesNotMatch(t, /\bIA\b|intelig[êe]ncia artificial|Claude|só a gente|só n[óo]s|os outros (?:pedem|apps)/i);
  assert.match(t, /Não ligo no seu banco, de propósito\. Você conta o gasto e já vê quanto sobra hoje\. Esqueceu\? Manda o extrato\./);
});
