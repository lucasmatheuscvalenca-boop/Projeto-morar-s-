// Varredura de 22/12 (operação): avisos uma vez só e para todo mundo, cópia travada, conta apagada por inteiro,
// marcas de avisos, devolução antes do "pago", WhatsApp fora do ar e textos enormes. Dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import * as webpush from "web-push";
import { ligarRedisFalso } from "./redisFalso";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "op2212-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME", "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID"]) delete process.env[k];
const chaves = webpush.generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = chaves.publicKey;
process.env.VAPID_PRIVATE_KEY = chaves.privateKey;
const falso = ligarRedisFalso();
// o servidor de avisos: conta quantos saíram e pode falhar
const push = { status: 201, n: 0 };
(https as unknown as { request: unknown }).request = (_o: unknown, cb: (r: unknown) => void) => {
  const r = new EventEmitter() as EventEmitter & Record<string, unknown>;
  r.write = r.setTimeout = r.destroy = () => {};
  r.end = () =>
    setTimeout(() => {
      push.n++;
      const res = new EventEmitter() as EventEmitter & Record<string, unknown>;
      res.statusCode = push.status;
      res.headers = {};
      cb(res);
      setImmediate(() => res.emit("end"));
    }, 5);
  return r;
};
const ec = crypto.createECDH("prime256v1");
ec.generateKeys();
const aparelho = (n: string) => ({ endpoint: `https://push.falso/${n}`, p256dh: ec.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url"), userAgent: "Android", createdAt: "2026-12-01T12:00:00.000Z" });
const HOJE = "2026-12-12";
let n = 0;
async function pessoa(prep?: (d: any) => void) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { mutateDe } = await import("../src/lib/store");
  n++;
  const r = await criarUsuario(`Operação ${n}`, `op${n}x`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  await mutateDe(r.usuario!.id, (d: any) => {
    d.comecoFeito = "2026-10-01";
    d.settings.comecoEm = "2026-10-01";
    prep?.(d);
  });
  return r.usuario!.id;
}
const luz = { id: 1, conta: "Luz", valor: 180, inicio: "2026-01-01", parcelas: null, tipo: "Fixa", dia: 12, ordem: 1 };

describe("avisos", () => {
  test("a rotina do dia rodando duas vezes ao mesmo tempo manda cada aviso uma vez; sem aparelho que receba, tenta de novo", async () => {
    const { comUsuario, readDocDe } = await import("../src/lib/store");
    const { runDaily } = await import("../src/lib/notify");
    const id = await pessoa((d) => { d.recurring = [luz]; d.push = [aparelho("a")]; });
    push.status = 500;
    assert.deepEqual((await comUsuario(id, () => runDaily(HOJE))).enviados, []);
    assert.ok(!(await readDocDe(id)).sent.some((k: string) => /r1/.test(k)), "não chegou: a marca não fica");
    push.status = 201;
    const [a, b] = await Promise.all([comUsuario(id, () => runDaily(HOJE)), comUsuario(id, () => runDaily(HOJE))]);
    assert.equal([...a.enviados, ...b.enviados].filter((t) => /Luz/.test(t)).length, 1);
  });

  test("conta esquecida não toma o lugar da de hoje, e o aviso dela vai rareando até parar", async () => {
    const { contaDaVez } = await import("../src/lib/lembretes");
    const c = (nome: string, data: string) => ({ nome, data });
    const velha = c("Condomínio", "2026-12-05"), hoje = c("Luz", HOJE), amanha = c("Internet", "2026-12-13");
    assert.equal(contaDaVez([velha, hoje], HOJE, 0)?.nome, "Luz");
    assert.equal(contaDaVez([velha, hoje, amanha], HOJE, 1)?.nome, "Internet", "a segunda vez fala da outra");
    const dias = (ate: number) => Array.from({ length: ate }, (_, i) => new Date(Date.parse("2026-12-05T12:00:00Z") + (i + 1) * 86_400_000).toISOString().slice(0, 10)).filter((h) => contaDaVez([velha], h, 0)).length;
    assert.equal(dias(5), 5, "todo dia nos 5 primeiros");
    assert.equal(dias(60), 8, "depois de 3 em 3 dias, e para em duas semanas");
    assert.equal(contaDaVez([velha], "2026-12-06", 1), undefined, "uma vez por dia");
  });

  test("as marcas de todo dia saem da lista antes das que valem por meses", async () => {
    const { comEnviado } = await import("../src/lib/store");
    const dia = (k: number) => new Date(Date.now() - k * 86_400_000).toISOString().slice(0, 10);
    let l = ["ano:ipva:2027:60", "retro:push:2026"];
    for (let k = 300; k >= 0; k--) l = comEnviado(l, `lembrete:${dia(k)}:9`, `lembtipo:${dia(k)}:conta:9`, `ritmo:acima:${dia(k)}`);
    assert.ok(l.includes("ano:ipva:2027:60") && l.includes("retro:push:2026"));
    assert.ok(l.includes(`lembrete:${dia(1)}:9`));
    assert.ok(l.length <= 510, String(l.length));
  });

  test("o fim do acesso avisa mesmo se a rotina de um dia falhar, e uma vez só", async () => {
    const { avisoDeVencimento } = await import("../src/lib/acesso");
    const u = (dias: number) => avisoDeVencimento({ id: "x", nome: "X", ativo: true, acesso: { status: "teste", ate: `2026-12-${12 + dias}` } } as never, HOJE);
    assert.match(u(3)!.titulo, /acabam em 3 dias/);
    assert.match(u(2)!.titulo, /acabam em 2 dias/);
    assert.match(u(1)!.titulo, /acabam amanhã/);
    const no = (h: string) => avisoDeVencimento({ id: "x", nome: "X", ativo: true, acesso: { status: "teste", ate: "2026-12-15" } } as never, h)!.chave;
    assert.equal(no("2026-12-12"), no("2026-12-13"), "é o mesmo aviso");
    assert.notEqual(no("2026-12-12"), no("2026-12-15"));
  });
});

describe("dados de cada pessoa", () => {
  test("apagar a conta leva junto as cópias diárias e a conversa do suporte", async () => {
    const { comUsuario, backupDoc, readDocDe, ADMIN } = await import("../src/lib/store");
    const { abrirPedido } = await import("../src/lib/suporte");
    const { apagarUsuario } = await import("../src/lib/usuarios");
    const { todayISO } = await import("../src/lib/dates");
    const id = await pessoa(), outra = await pessoa();
    await abrirPedido(id, "duvida", "uma dúvida minha");
    await abrirPedido(outra, "duvida", "outra dúvida");
    for (const u of [id, outra]) await comUsuario(u, () => backupDoc(todayISO()));
    await apagarUsuario(id);
    assert.deepEqual([...falso.dados.keys()].filter((k) => k.includes(id)), []);
    assert.ok([...falso.dados.keys()].some((k) => k.includes(`copia:${outra}`)), "a da outra pessoa fica");
    assert.deepEqual((await readDocDe(ADMIN)).suporte?.map((p) => p.uid), [outra]);
  });

  test("quando nada muda, não grava o documento de novo", async () => {
    const { mutateDe, readDocDe } = await import("../src/lib/store");
    const id = await pessoa();
    const antes = (await readDocDe(id)).rev;
    assert.equal(await mutateDe(id, (d) => d.sent.includes("não existe")), false);
    assert.equal((await readDocDe(id)).rev, antes);
    await mutateDe(id, (d) => { d.sent.push("existe"); });
    assert.equal((await readDocDe(id)).rev, (antes ?? 0) + 1);
  });

  test("aparelhos: só endereços de aviso de verdade, e no máximo 10 por pessoa", async () => {
    const { enderecoDeAviso, saveSubscription } = await import("../src/lib/push");
    const { comUsuario, readDocDe } = await import("../src/lib/store");
    assert.ok(enderecoDeAviso("https://fcm.googleapis.com/fcm/send/abc"));
    assert.ok(enderecoDeAviso("https://web.push.apple.com/abc"));
    for (const e of ["http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://localhost/x", "https://banco.internal/x", "https://exemplo.com:8080/x", `https://a.com/${"x".repeat(1200)}`, "", null]) assert.ok(!enderecoDeAviso(e), String(e).slice(0, 40));
    const id = await pessoa();
    await comUsuario(id, async () => {
      for (let i = 0; i < 13; i++) { const a = aparelho(`dez-${i}`); await saveSubscription({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } } as never, "Android"); }
    });
    const lista = (await readDocDe(id)).push.map((x) => x.endpoint);
    assert.equal(lista.length, 10);
    assert.ok(lista.includes("https://push.falso/dez-12") && !lista.includes("https://push.falso/dez-0"), "ficam os mais novos");
  });
});

describe("dinheiro de quem assina", () => {
  const cobranca = async (id: string, chk: string, extra: object = {}) => {
    const { mutateDe, ADMIN } = await import("../src/lib/store");
    await mutateDe(ADMIN, (d: any) => {
      d.venda ??= {};
      (d.venda.cobrancas ??= []).push({ id: chk, uid: id, plano: "mensal", valor: 29.9, criadoEm: new Date().toISOString(), ...extra });
      const u = d.usuarios.find((x: any) => x.id === id);
      u.acesso = { status: "teste", ate: "2026-12-10", origem: "cupom", desde: "2026-11-10" };
    });
  };
  const eu = async (id: string) => { const { listarUsuarios } = await import("../src/lib/store"); return (await listarUsuarios(true)).find((u) => u.id === id)!; };

  test("a devolução que chega antes do aviso de pago não deixa o acesso abrir depois", async () => {
    const { confirmarPagamento, desfazerPagamento } = await import("../src/lib/asaas");
    const id = await pessoa();
    await cobranca(id, "chk_op_1");
    assert.equal(await desfazerPagamento("chk_op_1", HOJE), false);
    const r = await confirmarPagamento("chk_op_1", HOJE);
    assert.equal(r?.devolvido, true);
    assert.equal((await eu(id)).acesso?.status, "teste");
  });

  test("conta desativada que paga é avisada como desativada (e não como \"acesso aberto\")", async () => {
    const { confirmarPagamento } = await import("../src/lib/asaas");
    const { mutateDe, ADMIN } = await import("../src/lib/store");
    const id = await pessoa();
    await cobranca(id, "chk_op_2");
    await mutateDe(ADMIN, (d: any) => { d.usuarios.find((x: any) => x.id === id).ativo = false; });
    assert.equal((await confirmarPagamento("chk_op_2", HOJE))?.desativada, true);
  });

  test("dois toques em Liberar ao mesmo tempo somam o período uma vez", async () => {
    const { liberarPagamentoConferido } = await import("../src/lib/acesso");
    const { mutateDe, ADMIN } = await import("../src/lib/store");
    const id = await pessoa();
    await mutateDe(ADMIN, (d: any) => { d.usuarios.find((x: any) => x.id === id).acesso = { status: "pagar", pagou: { meses: 1, em: HOJE }, desde: HOJE, origem: "site" }; });
    const r = await Promise.all([liberarPagamentoConferido(id, HOJE), liberarPagamentoConferido(id, HOJE)]);
    assert.deepEqual(r.sort(), [false, true]);
    assert.equal((await eu(id)).acesso?.ate, "2027-01-11");
  });
});

describe("WhatsApp", () => {
  test("a Meta tropeça uma vez (5xx): tenta de novo; se recusou (4xx) ou demorou, não repete", async () => {
    const { sendText } = await import("../src/lib/whatsapp");
    const cfg = { token: "t", phoneNumberId: "1", apiVersion: "v23.0", allowedNumber: null } as never;
    const antes = globalThis.fetch;
    const corre = async (respostas: (Response | Error)[]) => {
      let i = 0;
      globalThis.fetch = (async (u: string, init: RequestInit) => {
        if (!String(u).includes("graph.facebook")) return antes(u, init);
        const r = respostas[Math.min(i++, respostas.length - 1)];
        if (r instanceof Error) throw r;
        return r.clone();
      }) as typeof fetch;
      const ok = await sendText(cfg, "551140000000", "oi");
      return [ok, i] as const;
    };
    const erro = (s: number) => new Response(JSON.stringify({ error: { message: "x" } }), { status: s });
    const bom = new Response(JSON.stringify({ messages: [{ id: "m" }] }), { status: 200 });
    try {
      assert.deepEqual(await corre([erro(503), bom]), [true, 2]);
      assert.deepEqual(await corre([erro(400), bom]), [false, 1]);
      assert.deepEqual(await corre([new Error("timeout"), bom]), [false, 1]);
    } finally {
      globalThis.fetch = antes;
    }
  });

  test("resposta longa para no fim de uma linha e diz onde está o resto; legenda do vídeo é lida", async () => {
    const { cabeNoZap, extractMessages } = await import("../src/lib/whatsapp");
    const longa = Array.from({ length: 300 }, (_, i) => `${i + 1}. Mercado do bairro · R$ 10,00`).join("\n");
    const t = cabeNoZap(longa);
    assert.ok(t.length <= 4000 && /R\$ 10,00\n\n_A lista continua no app: meubanqueiro\.com_$/.test(t), t.slice(-90));
    assert.equal(cabeNoZap("curta"), "curta");
    const m = extractMessages({ entry: [{ changes: [{ value: { messages: [{ id: "1", from: "551140000000", type: "video", video: { id: "v", caption: "mercado 50" }, timestamp: "1" }] } }] }] });
    assert.equal(m[0].text, "mercado 50");
  });

  test("milhares de espaços ou sinais seguidos não travam a conversa", async () => {
    const { comUsuario } = await import("../src/lib/store");
    const { runText } = await import("../src/lib/commands");
    const id = await pessoa();
    for (const t of [`gastei ${" ".repeat(60_000)}10`, "2.".repeat(32_000), "-".repeat(60_000)]) {
      const ini = Date.now();
      await comUsuario(id, () => runText(t, { source: "app", today: HOJE, hora: 12 } as never));
      assert.ok(Date.now() - ini < 3000, `${t.slice(0, 8)}: ${Date.now() - ini} ms`);
    }
  });
});

describe("casa dividida", () => {
  test("lista cheia: o que sai vira 'Saldo de antes' e quem deve quanto não muda", async () => {
    const { enxugarCasa, saldoCasa } = await import("../src/lib/casa");
    const item = (i: number, pagou: string, v: number) => ({ id: `i${i}`, descricao: "Mercado", valor: v, pagou, data: `2026-0${1 + (i % 9)}-10`, doOutro: v / 2, por: pagou });
    const casa = { itens: Array.from({ length: 30 }, (_, i) => item(i, i % 3 ? "a" : "b", 100 + i)), acertos: [{ id: "x", de: "b", para: "a", valor: 80, data: "2026-02-01", por: "a" }] };
    const antes = saldoCasa(casa, "a", "b");
    enxugarCasa(casa, "a", "b", 20);
    assert.equal(casa.itens.length, 20);
    assert.equal(casa.itens[0].descricao, "Saldo de antes");
    assert.equal(saldoCasa(casa, "a", "b"), antes);
    // de novo, com mais itens: continua uma linha só e o mesmo saldo
    casa.itens.push(item(40, "b", 60), item(41, "a", 90));
    const agora = saldoCasa(casa, "a", "b");
    enxugarCasa(casa, "a", "b", 20);
    assert.equal(casa.itens.filter((i) => i.id === "antes").length, 1);
    assert.equal(casa.itens.length, 20);
    assert.equal(saldoCasa(casa, "a", "b"), agora);
  });
});
