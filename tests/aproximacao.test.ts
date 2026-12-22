// Pagamento por aproximação: depois que o atalho do iPhone anota, o app pergunta se está certo. No WhatsApp,
// com botões, só quando a janela de 24 horas da Meta está aberta (sem custo); a correção vem por mensagem.
// Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aprox-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]) delete process.env[k];

let n = 0;
async function comPessoa<R>(fn: (uid: string) => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { monthKeyOf, todayISO } = await import("../src/lib/dates");
  const mes = monthKeyOf(todayISO());
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `aprox${n}`, `senha-aprox-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = `${mes}-01`;
      d.months = [{ key: mes, guardado: null }];
      d.incomes = [{ id: 1, month: mes, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1 }] as never;
    });
    return fn(r.usuario!.id);
  });
}

/** O que o atalho faz: anota e confirma. */
async function pagar(uid: string, valor: number, lugar: string) {
  const { runText } = await import("../src/lib/commands");
  const { depoisDaAproximacao } = await import("../src/lib/aproximacao");
  const res = await runText(`gastei ${String(valor).replace(".", ",")} no ${lugar}`, { source: "app", rotulo: `Pagamento por aproximação: ${lugar}`, aproximacao: true });
  return { res, conf: await depoisDaAproximacao(uid, valor, lugar) };
}

test("lê o valor e/ou o lugar certo", async () => {
  const { lerCorrecao } = await import("../src/lib/aproximacao");
  assert.deepEqual(lerCorrecao("32,50"), { valor: 32.5, lugar: null });
  assert.deepEqual(lerCorrecao("foi 32,50"), { valor: 32.5, lugar: null });
  assert.deepEqual(lerCorrecao("o valor é R$ 1.032,50"), { valor: 1032.5, lugar: null });
  assert.deepEqual(lerCorrecao("Farmácia São João"), { valor: null, lugar: "Farmácia São João" });
  assert.deepEqual(lerCorrecao("foi na farmácia"), { valor: null, lugar: "Farmácia" });
  assert.deepEqual(lerCorrecao("32,50 na Farmácia São João"), { valor: 32.5, lugar: "Farmácia São João" });
  assert.deepEqual(lerCorrecao("Padaria Bom Pão 18"), { valor: 18, lugar: "Padaria Bom Pão" });
  // outra coisa: não é correção
  assert.equal(lerCorrecao("quanto gastei hoje?"), null);
  assert.equal(lerCorrecao("gastei 20 no uber"), null);
  assert.equal(lerCorrecao(""), null);
});

test("janela de 24 horas da Meta", async () => {
  const { janelaAberta } = await import("../src/lib/aproximacao");
  const agora = Date.parse("2026-12-04T15:00:00Z");
  assert.equal(janelaAberta({ whatsapp: { ultimaEntrada: "2026-12-04T09:00:00Z" } } as never, agora), true);
  assert.equal(janelaAberta({ whatsapp: { ultimaEntrada: "2026-12-03T14:00:00Z" } } as never, agora), false);
  assert.equal(janelaAberta({ whatsapp: {} } as never, agora), false);
});

test("anota, avisa na conversa e corrige pelo botão (valor e lugar), com desfazer", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(async (uid) => {
    const { conf } = await pagar(uid, 23.9, "Padaria Pão Doce");
    assert.ok(conf.billId != null);
    assert.equal(conf.whatsapp, false); // sem WhatsApp configurado: não manda
    let d = await readDoc();
    assert.match(d.conversa.at(-1)!.texto, /mande \*corrigir\*/);
    assert.equal(d.aprox?.billId, conf.billId);

    const pede = await runText(`aprox corrigir ${conf.billId}`, { source: "whatsapp" });
    assert.match(pede.reply, /Qual é o certo\?/);
    const r = await runText("32,50 na Farmácia São João", { source: "whatsapp" });
    assert.match(r.reply, /Corrigi: R\$ 23,90 em Padaria Pão Doce → \*R\$ 32,50 em Farmácia São João\*/, r.reply);
    d = await readDoc();
    const b = d.bills.find((x) => x.id === conf.billId)!;
    assert.equal(b.valor, 32.5);
    assert.equal(b.conta, "Farmácia São João");
    assert.equal(d.aprox, undefined);
    // o toque aparece como o nome do botão na conversa
    assert.ok(d.conversa.some((m) => m.de === "voce" && m.texto === "✏️ Corrigir"));
    await runText("desfazer", { source: "whatsapp" });
    const volta = (await readDoc()).bills.find((x) => x.id === conf.billId)!;
    assert.equal(volta.valor, 23.9);
    assert.equal(volta.conta, "Padaria Pão Doce");
  });
});

test("\"errado\" digitado logo depois também corrige; outra mensagem deixa a correção de lado", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(async (uid) => {
    const { conf } = await pagar(uid, 18, "Mercado Sol");
    const pede = await runText("errado", { source: "app" });
    assert.match(pede.reply, /R\$ 18,00 em Mercado Sol\. Qual é o certo\?/, pede.reply);
    await runText("foi 81", { source: "app" });
    assert.equal((await readDoc()).bills.find((x) => x.id === conf.billId)!.valor, 81);

    // pediu para corrigir, mas mandou outra coisa: segue o caminho normal
    const outro = await pagar(uid, 9.5, "Café Lua");
    await runText(`aprox corrigir ${outro.conf.billId}`, { source: "whatsapp" });
    const q = await runText("quanto gastei hoje?", { source: "whatsapp" });
    assert.doesNotMatch(q.reply, /Corrigi/);
    assert.equal((await readDoc()).bills.find((x) => x.id === outro.conf.billId)!.valor, 9.5);
    assert.equal((await readDoc()).aprox?.corrigindo, undefined);
  });
});

test("Certo fecha; Apagar apaga (com desfazer); dois pagamentos iguais seguidos são dois", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(async (uid) => {
    const a = await pagar(uid, 7.5, "Café Lua");
    const b = await pagar(uid, 7.5, "Café Lua");
    assert.notEqual(a.conf.billId, b.conf.billId);
    assert.equal((await readDoc()).bills.filter((x) => x.conta === "Café Lua").length, 2);

    const ok = await runText(`aprox ok ${a.conf.billId}`, { source: "whatsapp" });
    assert.match(ok.reply, /Fechado/);
    const ap = await runText(`aprox apagar ${b.conf.billId}`, { source: "whatsapp" });
    assert.match(ap.reply, /Apaguei \*Café Lua\*/);
    assert.equal((await readDoc()).bills.filter((x) => x.conta === "Café Lua").length, 1);
    await runText("desfazer", { source: "whatsapp" });
    assert.equal((await readDoc()).bills.filter((x) => x.conta === "Café Lua").length, 2);
    // botão de um pagamento que não existe mais
    assert.match((await runText("aprox ok 99999", { source: "whatsapp" })).reply, /não está mais anotado/);
  });
});

test("no WhatsApp, os botões só vão com a janela de 24 horas aberta (sem custo)", async () => {
  const { ADMIN, comUsuario, mutate } = await import("../src/lib/store");
  const enviados: { to: string; ids: string[]; texto: string }[] = [];
  const fetchAntes = globalThis.fetch;
  process.env.WHATSAPP_TOKEN = "token-de-teste";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    const b = JSON.parse(init.body);
    enviados.push({ to: String(b.to), ids: (b.interactive?.action?.buttons ?? []).map((x: { reply: { id: string } }) => x.reply.id), texto: String(b.interactive?.body?.text ?? "").replace(/\u00a0/g, " ") });
    return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    await comUsuario(ADMIN, async () => {
      await mutate((d) => {
        d.whatsapp.waId = "5581900000001";
        d.whatsapp.ultimaEntrada = new Date(Date.now() - 2 * 3600_000).toISOString();
      });
      const { conf } = await pagar(ADMIN, 42, "Posto Azul");
      assert.equal(conf.whatsapp, true);
      assert.equal(enviados.length, 1);
      assert.equal(enviados[0].to, "5581900000001");
      assert.deepEqual(enviados[0].ids, [`cmd:aprox ok ${conf.billId}`, `cmd:aprox corrigir ${conf.billId}`, `cmd:aprox apagar ${conf.billId}`]);
      assert.match(enviados[0].texto, /Anotei \*R\$ 42,00\* em \*Posto Azul\*/);

      // janela fechada (última mensagem há 25 horas): não manda (a Meta cobraria)
      await mutate((d) => {
        d.whatsapp.ultimaEntrada = new Date(Date.now() - 25 * 3600_000).toISOString();
      });
      const fechada = await pagar(ADMIN, 15, "Banca Verde");
      assert.equal(fechada.conf.whatsapp, false);
      assert.equal(enviados.length, 1);
    });
  } finally {
    globalThis.fetch = fetchAntes;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  }
});

test("depois de 3 \"Certo\" seguidos no mesmo lugar, para de perguntar ali; corrigir volta a perguntar", async () => {
  const { ADMIN, comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  let enviados = 0;
  const fetchAntes = globalThis.fetch;
  process.env.WHATSAPP_TOKEN = "token-de-teste";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  // a confirmação vai em card: primeiro sobe a imagem, depois manda uma mensagem só, com a imagem no topo e os botões
  let comImagem = 0;
  globalThis.fetch = (async (url: unknown, init: { body: unknown }) => {
    if (String(url).endsWith("/media")) return new Response(JSON.stringify({ id: "midia-1" }), { status: 200 });
    enviados++;
    const corpo = JSON.parse(String(init.body));
    if (corpo.interactive?.header?.image?.id === "midia-1" && corpo.interactive.action.buttons.length === 3) comImagem++;
    return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    await comUsuario(ADMIN, async () => {
      await mutate((d) => {
        d.whatsapp.waId = "5581900000001";
        d.whatsapp.ultimaEntrada = new Date(Date.now() - 3600_000).toISOString();
        delete d.aproxCertos;
      });
      for (let i = 1; i <= 3; i++) {
        const { conf } = await pagar(ADMIN, 9 + i, "Padaria Sol");
        assert.equal(conf.whatsapp, true, `na ${i}ª vez ainda pergunta`);
        const ok = await runText(`aprox ok ${conf.billId}`, { source: "whatsapp" });
        if (i === 3) assert.match(ok.reply, /não pergunto mais aí/);
        else assert.doesNotMatch(ok.reply, /não pergunto mais/);
      }
      assert.equal(enviados, 3);
      assert.equal(comImagem, 3, "as três confirmações foram em card com os botões");
      // 4ª vez no mesmo lugar: anota e não pergunta; em outro lugar, pergunta
      const quarta = await pagar(ADMIN, 20, "padaria  sol");
      assert.ok(quarta.conf.billId);
      assert.equal(quarta.conf.whatsapp, false);
      assert.equal(enviados, 3);
      assert.equal((await pagar(ADMIN, 30, "Mercado Mar")).conf.whatsapp, true);
      // veio errado nesse lugar: "corrigir" zera a confiança e a próxima volta a perguntar
      const errada = await pagar(ADMIN, 55, "Padaria Sol");
      assert.equal(errada.conf.whatsapp, false);
      await runText(`aprox corrigir ${errada.conf.billId}`, { source: "whatsapp" });
      await runText("5,50", { source: "whatsapp" });
      assert.equal((await readDoc()).bills.find((x) => x.id === errada.conf.billId)!.valor, 5.5);
      assert.equal((await pagar(ADMIN, 12, "Padaria Sol")).conf.whatsapp, true);
    });
  } finally {
    globalThis.fetch = fetchAntes;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  }
});
