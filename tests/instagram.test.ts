// O atendimento do Instagram de ponta a ponta, com a Meta de mentira. Perfis e frases inventados.
import { after, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "insta-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.APP_URL = "https://exemplo.teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME", "VERCEL_PROJECT_PRODUCTION_URL"]) delete process.env[k];

type Chamada = { caminho: string; corpo: Record<string, unknown> | null };
let chamadas: Chamada[] = [];
let recusaDirect = false;
let comentariosNaMeta: unknown[] = [];
globalThis.fetch = (async (u: URL | string, init?: RequestInit) => {
  const url = new URL(String(u));
  if (url.host !== "graph.instagram.com") throw new Error("rede bloqueada no teste");
  assert.doesNotMatch(url.pathname, /undefined|null/);
  const corpo = init?.body ? JSON.parse(String(init.body)) : null;
  chamadas.push({ caminho: url.pathname.replace(/^\/v[\d.]+/, ""), corpo });
  const j = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
  const c = url.pathname;
  if (c.endsWith("/me/messages")) return recusaDirect ? j({ error: { message: "sem permissão", code: 10 } }, 400) : j({ message_id: `mid.${chamadas.length}` });
  if (c.endsWith("/replies")) return j({ id: "r1" });
  if (c.endsWith("/me/media")) return j({ data: [{ id: "m1", comments_count: comentariosNaMeta.length }] });
  if (c.endsWith("/m1/comments")) return j({ data: comentariosNaMeta });
  if (c.endsWith("/refresh_access_token")) return j({ access_token: "IGnova", expires_in: 5184000 });
  if (c.endsWith("/me/subscribed_apps")) return j({ success: true });
  if (c.endsWith("/me")) return j({ user_id: "100", username: "banqueiro.teste" });
  return j({ username: url.pathname.endsWith("/77") ? "dono.teste" : "outra.pessoa" });
}) as typeof fetch;

const L = () => import("../src/lib/instagram");
const S = () => import("../src/lib/store");
const agora = () => new Date().toISOString();
let n = 0;
const comentou = (texto: string, quem = "1", arroba = "ana.teste", extra = {}) => ({ id: `c${++n}`, onde: "comentario" as const, quem, arroba, texto, em: agora(), ...extra });
const escreveu = (texto: string, quem = "1", extra = {}) => ({ id: `d${++n}`, onde: "direct" as const, quem, arroba: "ana.teste", texto, em: agora(), ...extra });

async function ligar(modo: "desligado" | "teste" | "ensaio" | "sozinho", extra = {}) {
  const { mutateDe, ADMIN } = await S();
  const { encrypt } = await import("../src/lib/secrets");
  await mutateDe(ADMIN, (d) => {
    d.secrets.igToken = encrypt("IGteste");
    d.secrets.igAppSecret = encrypt("a".repeat(32));
    d.instagram = { modo, contaId: "100", usuario: "banqueiro.teste", ligadoEm: new Date(Date.now() - 60_000).toISOString(), ...extra };
    d.venda = undefined;
  });
  const { INSTA } = await L();
  await mutateDe(INSTA, (d) => { d.insta = undefined; });
}
const mensagens = () => chamadas.filter((c) => c.caminho === "/me/messages").map((c) => c.corpo as { recipient: { id?: string; comment_id?: string }; message: { text: string } });
const publicas = () => chamadas.filter((c) => c.caminho.endsWith("/replies")).map((c) => (c.corpo as { message: string }).message);

beforeEach(() => { chamadas = []; recusaDirect = false; comentariosNaMeta = []; });
after(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("Instagram: quando ele fala e quando fica quieto", () => {
  test("nasce desligado: nada sai, mesmo com tudo conectado", async () => {
    await ligar("desligado");
    const { tratar, olharInstagram } = await L();
    assert.equal(await tratar(comentou("QUERO")), "desligado");
    assert.deepEqual(await olharInstagram({ agora: true }), { olhou: false });
    assert.equal(chamadas.length, 0);
  });

  test("QUERO: primeiro a mensagem com o link só da pessoa, depois a resposta no comentário", async () => {
    await ligar("sozinho");
    const { tratar } = await L();
    const { readDocDe, ADMIN } = await S();
    const ev = comentou("QUERO 🙌");
    assert.equal(await tratar(ev), "respondido");
    assert.deepEqual(chamadas.map((c) => c.caminho), ["/me/messages", `/${ev.id}/replies`]);
    const [m] = mensagens();
    assert.equal(m.recipient.comment_id, ev.id);
    const cupom = (await readDocDe(ADMIN)).venda!.cupons![0];
    assert.match(m.message.text, new RegExp(`https://exemplo\\.teste/presente/${cupom.codigo}`));
    assert.match(m.message.text, /atendimento automático/);
    assert.doesNotMatch(m.message.text, /\{(link|dia)\}|R\$/);
    assert.equal(cupom.de, "instagram");
    assert.equal(cupom.insta?.quem, "1");
    // a Meta manda o mesmo aviso de novo: não responde duas vezes
    assert.equal(await tratar(ev), "repetido");
    assert.equal(chamadas.length, 2);
    // comentou QUERO em outro post no mesmo dia: não ganha outra mensagem nem outro presente
    assert.equal(await tratar(comentou("quero")), "respondido");
    assert.equal(mensagens().length, 1);
    assert.match(publicas()[1], /Já te mandei no direct/);
    assert.equal((await readDocDe(ADMIN)).venda!.cupons!.length, 1);
  });

  test("a Meta não deixou chamar no direct: não promete, pede um oi, e o presente é o mesmo quando a pessoa chama", async () => {
    await ligar("sozinho");
    const { tratar } = await L();
    const { readDocDe, ADMIN } = await S();
    recusaDirect = true;
    assert.equal(await tratar(comentou("quero")), "respondido");
    assert.match(publicas()[0], /Me manda um oi no direct/);
    assert.match((await readDocDe(ADMIN)).instagram!.problema!, /permissão/);
    recusaDirect = false;
    chamadas = [];
    assert.equal(await tratar(escreveu("quero")), "respondido");
    const cupons = (await readDocDe(ADMIN)).venda!.cupons!;
    assert.equal(cupons.length, 1);
    assert.match(mensagens()[0].message.text, new RegExp(cupons[0].codigo));
    assert.equal(mensagens()[0].recipient.id, "1");
  });

  test("teste: só o perfil escolhido recebe, e dos outros nada fica guardado", async () => {
    await ligar("teste", { soEste: "dono.teste" });
    const { tratar, lerEstado } = await L();
    assert.equal(await tratar(comentou("quero", "5", "outra.pessoa")), "fora");
    assert.equal(await tratar({ ...escreveu("oi", "6"), arroba: undefined }), "fora");
    const e = await lerEstado();
    assert.deepEqual([e.itens.length, Object.keys(e.pessoas).length, e.vistos.length], [0, 0, 0]);
    assert.equal(mensagens().length, 0);
    // o direct não traz o @: ele pergunta à Meta
    assert.equal(await tratar({ ...escreveu("oi", "77"), arroba: undefined }), "respondido");
    assert.equal(mensagens().length, 1);
  });

  test("ensaio: escreve, espera o ok e só então manda (com o texto que ficou)", async () => {
    await ligar("ensaio");
    const { tratar, aprovarInsta, ignorarInsta, lerEstado } = await L();
    const { readDocDe, ADMIN } = await S();
    const a = comentou("quanto custa?");
    const b = comentou("como funciona?", "2", "beto.teste");
    assert.equal(await tratar(a), "esperando");
    assert.equal(await tratar(b), "esperando");
    assert.equal(chamadas.length, 0);
    assert.equal((await readDocDe(ADMIN)).instagram!.esperam, 2);
    assert.deepEqual(await aprovarInsta(a.id, { publico: "Está tudo no site: meubanqueiro.com." }), { msg: "Respondido." });
    assert.deepEqual(publicas(), ["Está tudo no site: meubanqueiro.com."]);
    // dois toques no botão: a segunda vez não manda de novo
    assert.match((await aprovarInsta(a.id, { publico: "de novo" })).erro!, /já foi resolvida/);
    await ignorarInsta(b.id);
    assert.equal((await readDocDe(ADMIN)).instagram!.esperam, 0);
    assert.deepEqual((await lerEstado()).itens.map((i) => [i.estado, Boolean(i.ok)]), [["respondido", true], ["ignorado", false]]);
    assert.equal(publicas().length, 1);
  });

  test("sozinho: o que pede cuidado espera uma pessoa; ofensa e marcação ficam sem resposta", async () => {
    await ligar("sozinho");
    const { tratar } = await L();
    assert.equal(await tratar(escreveu("não consigo entrar no app")), "esperando");
    assert.equal(await tratar(comentou("perdi meu emprego", "2", "b.t")), "esperando");
    assert.equal(await tratar(comentou("que lixo", "3", "c.t")), "calado");
    assert.equal(await tratar(comentou("@amiga olha", "4", "d.t")), "esperando", "sem o Claude, o que a regra não conhece espera");
    assert.equal(chamadas.length, 0);
  });

  test("o app não responde a si mesmo, nem ao que é de antes de ligar", async () => {
    await ligar("sozinho");
    const { tratar } = await L();
    assert.equal(await tratar(comentou("quero", "100", "banqueiro.teste")), "nossa");
    assert.equal(await tratar(comentou("quero", "9", "Banqueiro.Teste")), "nossa");
    assert.equal(await tratar(comentou("quero", "2", "b.t", { em: new Date(Date.now() - 3600_000).toISOString() })), "velho");
    assert.equal(chamadas.length, 0);
  });

  test("uma pessoa respondeu pelo Instagram: o automático sai da conversa; o eco do próprio app não conta", async () => {
    await ligar("sozinho");
    const { tratar, lerEstado } = await L();
    await tratar(escreveu("oi"));
    const mid = (await lerEstado()).enviadas[0];
    await tratar({ id: mid, onde: "direct", quem: "1", texto: "eco", em: agora(), nossa: true });
    assert.equal(await tratar(escreveu("quero")), "respondido");
    await tratar({ id: "humano-1", onde: "direct", quem: "1", texto: "Oi, aqui é uma pessoa", em: agora(), nossa: true });
    chamadas = [];
    assert.equal(await tratar(escreveu("e quanto custa?")), "pessoa-no-comando");
    assert.equal(chamadas.length, 0);
  });

  test("pediu para parar: não recebe mais mensagem por comentário, só se voltar a escrever", async () => {
    await ligar("sozinho");
    const { tratar } = await L();
    await tratar(escreveu("parar"));
    chamadas = [];
    await tratar(comentou("quero"));
    assert.equal(mensagens().length, 0);
    assert.match(publicas()[0], /Me manda um oi/);
    await tratar(escreveu("quero"));
    assert.equal(mensagens().length, 1);
  });

  test("a mesma pessoa mandando demais no dia passa a esperar", async () => {
    await ligar("sozinho");
    const { tratar, LIMITES } = await L();
    const r = [];
    for (let i = 0; i < LIMITES.comentariosPorPessoa + 1; i++) r.push(await tratar(comentou("como funciona?")));
    assert.deepEqual(r, ["respondido", "respondido", "respondido", "esperando"]);
  });

  test("passou das 24 horas do direct: diz antes de tentar", async () => {
    await ligar("ensaio");
    const { tratar, aprovarInsta, INSTA } = await L();
    const { mutateDe } = await S();
    const ev = escreveu("quanto custa?");
    await tratar(ev);
    await mutateDe(INSTA, (d) => { d.insta!.pessoas["1"].falouEm = new Date(Date.now() - 25 * 3600_000).toISOString(); });
    assert.match((await aprovarInsta(ev.id, { privado: "oi" })).erro!, /24 horas/);
    assert.equal(chamadas.length, 0);
  });
});

describe("Instagram: olhar os comentários e receber da Meta", () => {
  test("sem os avisos da Meta, a olhada acha os novos e pula o que já tem resposta nossa", async () => {
    await ligar("sozinho");
    const { olharInstagram } = await L();
    comentariosNaMeta = [
      { id: "x1", text: "quero", timestamp: agora(), from: { id: "11", username: "um.teste" } },
      { id: "x2", text: "quero", timestamp: agora(), from: { id: "12", username: "dois.teste" }, replies: { data: [{ username: "banqueiro.teste" }] } },
      { id: "x3", text: "quero", timestamp: "2026-01-01T00:00:00+0000", from: { id: "13", username: "tres.teste" } },
    ];
    const r = await olharInstagram({ agora: true });
    assert.deepEqual(r.conta, { respondido: 1 });
    assert.equal(mensagens().length, 1);
    assert.equal(mensagens()[0].recipient.comment_id, "x1");
  });

  test("muitos comentários de antes de ligar não seguram a vez dos novos", async () => {
    await ligar("sozinho");
    const { olharInstagram } = await L();
    comentariosNaMeta = [
      ...Array.from({ length: 40 }, (_, i) => ({ id: `velho${i}`, text: "quero", timestamp: "2026-01-01T00:00:00+0000", from: { id: `v${i}`, username: `v${i}.teste` } })),
      { id: "nosso", text: "obrigado", timestamp: agora(), from: { id: "100", username: "banqueiro.teste" } },
      { id: "novo1", text: "quero", timestamp: agora(), from: { id: "31", username: "nova.teste" } },
    ];
    assert.deepEqual((await olharInstagram({ agora: true })).conta, { respondido: 1 });
    assert.equal(mensagens()[0].recipient.comment_id, "novo1");
  });

  test("os dois formatos da Meta viram o mesmo evento; reação, leitura e apagada não", async () => {
    const { eventosDe } = await L();
    const v = { id: "c1", text: "quero", from: { id: "1", username: "ana" }, media: { id: "m" } };
    const a = eventosDe({ object: "instagram", entry: [{ id: "100", time: 1798000000, changes: [{ field: "comments", value: v }] }] });
    const b = eventosDe({ object: "instagram", entry: [{ id: "100", time: 1798000000, field: "comments", value: v }] });
    assert.deepEqual(a, b);
    assert.equal(a[0].em, new Date(1798000000_000).toISOString());
    const m = eventosDe({ object: "instagram", entry: [{ messaging: [
      { sender: { id: "1" }, recipient: { id: "100" }, timestamp: 1798000000000, message: { mid: "m1", text: "oi" } },
      { sender: { id: "100" }, recipient: { id: "1" }, timestamp: 1798000000000, message: { mid: "m2", text: "olá", is_echo: true } },
      { sender: { id: "1" }, recipient: { id: "100" }, timestamp: 1798000000000, message: { mid: "m3", is_deleted: true } },
      { sender: { id: "1" }, recipient: { id: "100" }, timestamp: 1798000000000, reaction: { mid: "m1" } },
      { sender: { id: "1" }, recipient: { id: "100" }, timestamp: 1798000000000, read: { mid: "m1" } },
    ] }] });
    assert.deepEqual(m.map((x) => [x.id, x.quem, Boolean(x.nossa)]), [["m1", "1", false], ["m2", "1", true]]);
    assert.deepEqual(eventosDe({ object: "whatsapp_business_account", entry: [] }), []);
    assert.deepEqual(eventosDe(null), []);
  });

  test("a porta só aceita o que vem assinado com a chave do aplicativo", async () => {
    await ligar("ensaio", { verifyToken: "codigo-de-teste" });
    const { POST, GET } = await import("../src/app/api/instagram/route");
    const { NextRequest } = await import("next/server");
    const corpo = JSON.stringify({ object: "instagram", entry: [] });
    const assina = (k: string) => `sha256=${crypto.createHmac("sha256", k).update(corpo).digest("hex")}`;
    const pede = (h: Record<string, string>) => POST(new NextRequest("https://exemplo.teste/api/instagram", { method: "POST", body: corpo, headers: h }));
    assert.equal((await pede({})).status, 403);
    assert.equal((await pede({ "x-hub-signature-256": assina("outra") })).status, 403);
    assert.equal((await pede({ "x-hub-signature-256": assina("a".repeat(32)) })).status, 200);
    const abre = (t: string) => GET(new NextRequest(`https://exemplo.teste/api/instagram?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=123`));
    assert.equal((await abre("errado")).status, 403);
    assert.equal(await (await abre("codigo-de-teste")).text(), "123");
  });

  test("a chave é renovada antes de vencer, uma tentativa por dia", async () => {
    const { renovarInsta } = await L();
    const { readDocDe, ADMIN } = await S();
    await ligar("ensaio", { tokenAte: "2027-02-20" });
    assert.equal(await renovarInsta("2026-12-23"), "nada");
    assert.equal(await renovarInsta("2027-01-25"), "renovada");
    assert.equal((await readDocDe(ADMIN)).instagram!.tokenAte, "2027-03-25");
    assert.equal(chamadas.length, 1);
  });
});

describe("Presente do Instagram", () => {
  test("um por perfil, para uma pessoa, por 7 dias; renova o mesmo link; o teto do mês segura", async () => {
    await ligar("sozinho");
    const { presenteDoInstagram, cupomVale, vendaDe, nomeDoPresente, deQuemE } = await import("../src/lib/acesso");
    const { readDocDe, ADMIN, mutateDe } = await S();
    const a = await presenteDoInstagram({ quem: "1", arroba: "@ana.teste" }, 2, "2026-12-30");
    assert.ok("codigo" in a && a.novo && a.ate === "2027-01-06");
    const v = async () => vendaDe(await readDocDe(ADMIN));
    assert.ok(cupomVale(await v(), a.codigo, [], "2027-01-06"));
    assert.equal(cupomVale(await v(), a.codigo, [], "2027-01-07"), null, "passou do prazo");
    const c = (await v()).cupons![0];
    assert.equal(nomeDoPresente(c, []), "Meu Banqueiro");
    assert.equal(deQuemE(c.nome), "do Meu Banqueiro");
    const de_novo = await presenteDoInstagram({ quem: "1" }, 2, "2027-01-10");
    assert.ok("codigo" in de_novo && de_novo.codigo === a.codigo && !de_novo.novo && de_novo.ate === "2027-01-17");
    const hoje = (await import("../src/lib/dates")).todayISO();
    await presenteDoInstagram({ quem: "2" }, 2, hoje);
    assert.deepEqual(await presenteDoInstagram({ quem: "3" }, 2, hoje), { nao: "teto" });
    await mutateDe(ADMIN, (d) => { d.venda!.cupons![0].usos.push({ id: "u1", em: new Date().toISOString() }); });
    assert.equal(cupomVale(await v(), a.codigo, [], "2027-01-10"), null, "já usado");
    assert.deepEqual(await presenteDoInstagram({ quem: "1" }, 9, hoje), { nao: "usado" });
  });

  test("quem abre pelo presente entra na hora com 30 dias, e a conta guarda de onde veio", async () => {
    await ligar("sozinho");
    const { presenteDoInstagram } = await import("../src/lib/acesso");
    const { cadastrar } = await import("../src/lib/usuarios");
    const p = await presenteDoInstagram({ quem: "1" });
    assert.ok("codigo" in p);
    const vencido = await cadastrar({ nome: "Rita Teste", whatsapp: "81900000011", senha: "senha-de-teste-1", cupom: p.codigo } as never, "2027-12-01");
    assert.match(vencido.erro!, /prazo desse presente acabou/);
    assert.equal(vencido.cupom, true);
    const r = await cadastrar({ nome: "Rita Teste", whatsapp: "81900000011", senha: "senha-de-teste-1", cupom: p.codigo } as never);
    assert.equal(r.erro, undefined);
    assert.equal(r.usuario!.veioDe, "instagram");
    assert.equal(r.usuario!.acesso!.status, "teste");
    const { quemTrouxeQuem } = await import("../src/lib/quemTrouxe");
    const { readDocDe, ADMIN } = await S();
    const d = await readDocDe(ADMIN);
    const q = quemTrouxeQuem(d.usuarios!, d.venda!.cupons!, {}, (await import("../src/lib/dates")).todayISO());
    assert.equal(q.nomeDe("instagram"), "Instagram");
    assert.deepEqual(q.quem.map((x) => [x.nome, x.trazidas.length]), [["Instagram", 1]]);
  });
});
