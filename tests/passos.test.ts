// Os passos de cada pessoa na Gestão e quem entra em "Precisa de você" (parou num passo). Tudo com nomes e números inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { addDays } from "../src/lib/dates";
import { fraseDosPassos, paradaNoPasso, passosDaPessoa, telaPeloAviso } from "../src/lib/passos";
import type { Doc, Usuario } from "../src/lib/store";

const HOJE = "2026-12-19";
const pessoa = (extra: Partial<Usuario> = {}): Usuario => ({
  id: "u1", nome: "Nina Nova", login: "nina", senha: { salt: "s", hash: "h" }, criadoEm: "2026-12-17T15:00:00.000Z", ativo: true, versao: 1, ...extra,
});
const teste = (ate = "2027-01-16"): Usuario["acesso"] => ({ status: "teste", ate, desde: "2026-12-17T15:00:00.000Z", origem: "cupom" });
const ativ = (dias: Record<string, number>): Doc["atividade"] => ({ dias, ultima: "2026-12-19T12:00:00.000Z" });
const estados = (u: Usuario, a?: Doc["atividade"]) => passosDaPessoa(u, a, HOJE).lista.map((p) => (p.feito ? "✓" : "·")).join("");

describe("passos da pessoa", () => {
  test("acabou de criar e falta contar como recebe", () => {
    const u = pessoa({ perguntarRenda: true, zapPedido: "5511900000001", acesso: teste() });
    const p = passosDaPessoa(u, undefined, HOJE);
    assert.equal(estados(u), "✓·····");
    assert.equal(p.falta, "renda");
    assert.equal(p.diasDeConta, 2);
    assert.deepEqual(fraseDosPassos(p, u), { texto: "Falta contar como recebe · há 2 dias", tom: "falta" });
  });

  test("contou a renda e falta pôr o app na tela", () => {
    // conta de hoje: o app já anota o "Na tela" desde que ela existe, então a falta vale
    const u = pessoa({ criadoEm: "2026-12-19T13:00:00.000Z", rendaEm: "2026-12-19", zapPedido: "5511900000001", acesso: teste() });
    const p = passosDaPessoa(u, { dias: {} }, HOJE);
    assert.equal(estados(u), "✓✓····");
    assert.equal(p.falta, "tela");
    assert.equal(p.lista[2].nome, "Na tela");
    // o "Na tela" só passou a ser anotado em 19/12: a conta dos dias começa ali
    assert.equal(fraseDosPassos(p, u).texto, "Falta pôr o app na tela · desde hoje");
    const depois = passosDaPessoa(u, { dias: {} }, "2026-12-22");
    assert.equal(fraseDosPassos(depois, u).texto, "Falta pôr o app na tela · há 3 dias");
  });

  test("pôs na tela e falta ligar o WhatsApp", () => {
    const u = pessoa({ rendaEm: "2026-12-17", naTelaEm: "2026-12-18", zapPedido: "5511900000001", acesso: teste() });
    const p = passosDaPessoa(u, { dias: {} }, HOJE);
    assert.equal(estados(u), "✓✓✓···");
    assert.equal(p.lista[2].em, "2026-12-18");
    assert.equal(p.lista[1].em, "2026-12-17");
    assert.equal(fraseDosPassos(p, u).texto, "Falta ligar o WhatsApp · há 2 dias");
  });

  test("ligou e ainda não anotou nada; no dia em que criou diz 'desde hoje'", () => {
    const u = pessoa({ criadoEm: "2026-12-19T13:00:00.000Z", naTelaEm: "2026-12-19", whatsapp: "5511900000001", acesso: teste() });
    const p = passosDaPessoa(u, { dias: {} }, HOJE);
    assert.equal(p.falta, "anotou");
    assert.equal(fraseDosPassos(p, u).texto, "Ainda não anotou nada · desde hoje");
  });

  test("no grátis e usando: conta as anotações dos últimos 7 dias e não chama pagar de atraso", () => {
    const u = pessoa({ whatsapp: "5511900000001", naTelaEm: "2026-12-17", acesso: teste() });
    const a = ativ({ "2026-12-11": 9, "2026-12-13": 2, "2026-12-18": 3, "2026-12-19": 1 });
    const p = passosDaPessoa(u, a, HOJE);
    assert.equal(estados(u, a), "✓✓✓✓✓·");
    assert.equal(p.semana, 6);
    assert.equal(p.lista[4].em, "2026-12-11");
    assert.deepEqual(fraseDosPassos(p, u), { texto: "Usando: anotou 6 vezes nesta semana · grátis até 16/01", tom: "bom" });
  });

  test("no grátis sem anotar nesta semana fica calmo", () => {
    const u = pessoa({ whatsapp: "5511900000001", naTelaEm: "2026-12-17", acesso: teste() });
    const p = passosDaPessoa(u, ativ({ "2026-12-01": 2 }), HOJE);
    assert.deepEqual(fraseDosPassos(p, u), { texto: "grátis até 16/01", tom: "calmo" });
  });

  test("tudo feito: pagando ou sem custo", () => {
    const paga = pessoa({ whatsapp: "5511900000001", naTelaEm: "2026-11-02", acesso: { status: "ativa", ate: "2027-01-10", desde: "2026-11-01T12:00:00.000Z", origem: "site", pagoEm: "2026-12-10" } });
    const p = passosDaPessoa(paga, ativ({ "2026-12-19": 1 }), HOJE);
    assert.equal(p.falta, undefined);
    assert.equal(p.lista[5].nome, "Pagou");
    assert.equal(p.lista[5].em, "2026-12-10");
    assert.deepEqual(fraseDosPassos(p, paga), { texto: "Usando: anotou 1 vez nesta semana", tom: "bom" });
    const casa = pessoa({ whatsapp: "5511900000001", naTelaEm: "2026-11-01" });
    const q = passosDaPessoa(casa, ativ({ "2026-11-01": 3 }), HOJE);
    assert.equal(q.lista[5].nome, "Sem custo");
    assert.equal(fraseDosPassos(q, casa).texto, "Tudo feito · nada anotado nesta semana");
  });

  test("com 60 dias guardados não dá para saber o primeiro dia em que anotou", () => {
    const dias: Record<string, number> = {};
    for (let i = 0; i < 60; i++) dias[addDays(HOJE, -i)] = 1;
    const p = passosDaPessoa(pessoa(), { dias }, HOJE);
    assert.equal(p.lista[4].feito, true);
    assert.equal(p.lista[4].em, undefined);
  });

  test("com o acesso fechado, o que espera é pagar ou liberar (não os outros passos)", () => {
    const semPagar = pessoa({ perguntarRenda: true, acesso: { status: "pagar", desde: "2026-12-17T15:00:00.000Z", origem: "site" } });
    const p = passosDaPessoa(semPagar, undefined, HOJE);
    assert.equal(p.bloqueado, true);
    assert.equal(p.falta, "pagou");
    assert.equal(fraseDosPassos(p, semPagar).texto, "Falta pagar · há 2 dias");
    const pagouSite = pessoa({ acesso: { status: "pagar", desde: "2026-12-17T15:00:00.000Z", origem: "site", pagou: { em: "2026-12-18T10:00:00.000Z", meses: 1 } } });
    const q = passosDaPessoa(pagouSite, undefined, HOJE);
    assert.equal(q.falta, undefined);
    assert.equal(q.lista[5].em, "2026-12-18");
    assert.equal(fraseDosPassos(q, pagouSite).texto, "Pagou, falta você conferir");
    const espera = pessoa({ acesso: { status: "aguardando", desde: "2026-12-17T15:00:00.000Z", origem: "site" } });
    assert.equal(fraseDosPassos(passosDaPessoa(espera, undefined, HOJE), espera).texto, "Esperando você liberar");
    const acabou = pessoa({ whatsapp: "5511900000001", acesso: teste("2026-12-15") });
    assert.equal(fraseDosPassos(passosDaPessoa(acabou, undefined, HOJE), acabou).texto, "O grátis acabou em 15/12");
  });
});

describe("o app na tela só segura quem chegou há pouco", () => {
  test("conta com mais de 30 dias que usa pelo navegador: não está parada na tela", () => {
    const u = pessoa({ criadoEm: "2026-10-01T12:00:00.000Z", whatsapp: "5511900000001" });
    const p = passosDaPessoa(u, ativ({ "2026-12-19": 2 }), HOJE);
    assert.equal(p.lista[2].feito, false);
    assert.equal(p.falta, undefined);
    assert.equal(fraseDosPassos(p, u).texto, "Usando: anotou 2 vezes nesta semana");
  });
});

describe("parou num passo (Precisa de você)", () => {
  const base = { zapPedido: "5511900000001", naTelaEm: "2026-12-17", acesso: teste() };
  test("entrou há mais de 1 dia, liberada e sem WhatsApp: parou no WhatsApp", () => {
    assert.deepEqual(paradaNoPasso(pessoa(base), { dias: {} }, HOJE), { chave: "whatsapp", dias: 2 });
  });
  test("parou na tela: conta os dias desde o último passo feito", () => {
    const nova = pessoa({ criadoEm: "2026-12-21T15:00:00.000Z", zapPedido: "5511900000001", rendaEm: "2026-12-22", acesso: { status: "teste", desde: "2026-12-21T15:00:00.000Z", ate: "2027-01-21", origem: "site" } });
    assert.equal(paradaNoPasso(nova, { dias: {} }, "2026-12-23"), null, "fez a renda ontem: ainda está andando");
    assert.deepEqual(paradaNoPasso(nova, { dias: {} }, "2026-12-24"), { chave: "tela", dias: 2 });
  });
  test("conta de antes de o app anotar o 'Na tela': nunca para na tela, conta o passo seguinte", () => {
    const antiga = pessoa({ zapPedido: "5511900000001", rendaEm: "2026-12-17", acesso: teste() });
    // sem marca não quer dizer sem o app: o que falta de verdade é o WhatsApp
    assert.deepEqual(paradaNoPasso(antiga, { dias: {} }, HOJE), { chave: "whatsapp", dias: 2 });
    assert.deepEqual(paradaNoPasso(antiga, { dias: {} }, "2026-12-25"), { chave: "whatsapp", dias: 8 });
  });
  test("conta nova sem a marca, depois de 19/12: para na tela", () => {
    const nova = pessoa({ criadoEm: "2026-12-20T15:00:00.000Z", zapPedido: "5511900000001", rendaEm: "2026-12-20", acesso: { status: "teste", desde: "2026-12-20T15:00:00.000Z", ate: "2027-01-20", origem: "site" } });
    assert.deepEqual(paradaNoPasso(nova, { dias: {} }, "2026-12-22"), { chave: "tela", dias: 2 });
    // um aviso ligado no iPhone prova que o app está lá
    assert.equal(paradaNoPasso(nova, { dias: {} }, "2026-12-22", "2026-12-20")?.chave, "whatsapp");
  });
  test("quem fez um passo ontem ainda está andando: não é parada", () => {
    assert.equal(paradaNoPasso(pessoa({ ...base, naTelaEm: "2026-12-18" }), { dias: {} }, HOJE), null);
  });
  test("parou na renda e no primeiro gasto também entram; com tudo feito, não", () => {
    assert.equal(paradaNoPasso(pessoa({ ...base, perguntarRenda: true }), undefined, HOJE)?.chave, "renda");
    assert.equal(paradaNoPasso(pessoa({ ...base, whatsapp: "5511900000001" }), { dias: {} }, HOJE)?.chave, "anotou");
    assert.equal(paradaNoPasso(pessoa({ ...base, whatsapp: "5511900000001" }), ativ({ "2026-12-18": 1 }), HOJE), null);
  });
  test("entrou ontem ou hoje: ainda não", () => {
    assert.equal(paradaNoPasso(pessoa({ ...base, criadoEm: "2026-12-18T23:30:00.000Z" }), undefined, HOJE), null);
    assert.equal(paradaNoPasso(pessoa({ ...base, criadoEm: "2026-12-19T10:00:00.000Z" }), undefined, HOJE), null);
  });
  test("o dia de entrada é o do fuso do app (madrugada em UTC ainda é o dia anterior)", () => {
    // 18/12 às 01h em UTC = 17/12 às 22h no fuso do app: já faz 2 dias
    assert.equal(paradaNoPasso(pessoa({ ...base, criadoEm: "2026-12-18T01:00:00.000Z" }), undefined, HOJE)?.chave, "whatsapp");
  });
  test("desativada, sem número ou sem acesso: não entra", () => {
    assert.equal(paradaNoPasso(pessoa({ ...base, ativo: false }), undefined, HOJE), null);
    assert.equal(paradaNoPasso(pessoa({ acesso: teste() }), undefined, HOJE), null);
    assert.equal(paradaNoPasso(pessoa({ ...base, acesso: { status: "pagar", desde: "2026-12-17T15:00:00.000Z", origem: "site" } }), undefined, HOJE), null);
  });
  test("depois do Lembrar some por 3 dias e volta no 4º", () => {
    assert.equal(paradaNoPasso(pessoa({ ...base, lembradoZapEm: "2026-12-19" }), undefined, HOJE), null);
    assert.equal(paradaNoPasso(pessoa({ ...base, lembradoZapEm: "2026-12-17" }), undefined, HOJE), null);
    assert.equal(paradaNoPasso(pessoa({ ...base, lembradoZapEm: "2026-12-16" }), undefined, HOJE)?.chave, "whatsapp");
  });
});

describe("o 'Na tela' de quem já tinha o app antes de 19/12", () => {
  // como a Maria Clara: conta de 29/11, sem prazo, WhatsApp ligado, anotando; o app só passou a anotar o "Na tela" em 19/12
  const antiga = pessoa({ criadoEm: "2026-11-29T15:00:00.000Z", whatsapp: "5511900000001" });
  const usando = ativ({ "2026-12-18": 3, "2026-12-19": 2 });
  test("sem marca e sem aviso no iPhone: nem feito nem faltando, não vai para Precisa de você", () => {
    const p = passosDaPessoa(antiga, usando, HOJE);
    assert.equal(p.lista[2].feito, false);
    assert.equal(p.lista[2].incerto, true);
    assert.equal(p.telaIncerta, true);
    assert.equal(p.falta, undefined);
    assert.equal(fraseDosPassos(p, antiga).texto, "Usando: anotou 5 vezes nesta semana");
    assert.equal(paradaNoPasso(antiga, usando, HOJE), null);
    assert.equal(paradaNoPasso(antiga, usando, "2026-12-26"), null);
  });
  test("abriu pelo ícone: fica feito, com o dia", () => {
    const p = passosDaPessoa({ ...antiga, naTelaEm: "2026-12-19" }, usando, HOJE);
    assert.equal(p.lista[2].feito, true);
    assert.equal(p.lista[2].em, "2026-12-19");
    assert.equal(p.telaIncerta, false);
  });
  test("aviso ligado no iPhone: fica feito desde o dia do aviso", () => {
    const p = passosDaPessoa(antiga, usando, HOJE, "2026-12-01");
    assert.equal(p.lista[2].feito, true);
    assert.equal(p.lista[2].em, "2026-12-01");
    assert.equal(p.telaIncerta, false);
  });
  test("conta nova sem a marca continua faltando (o app anota desde que ela existe)", () => {
    const nova = pessoa({ criadoEm: "2026-12-20T15:00:00.000Z", whatsapp: "5511900000001", acesso: teste() });
    const p = passosDaPessoa(nova, undefined, "2026-12-21");
    assert.equal(p.lista[2].incerto, undefined);
    assert.equal(p.falta, "tela");
  });
});

describe("aviso que prova o app na tela", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  const ipad = "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
  const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
  const apple = "https://web.push.apple.com/QExemplo";
  const sub = (endpoint: string, userAgent: string | null, createdAt: string) => ({ endpoint, userAgent, createdAt });
  test("iPhone ou iPad com aviso da Apple: prova, com o dia no fuso do app", () => {
    assert.equal(telaPeloAviso([sub(apple, iphone, "2026-12-05T15:00:00.000Z")]), "2026-12-05");
    assert.equal(telaPeloAviso([sub(apple, ipad, "2026-12-06T01:30:00.000Z")]), "2026-12-05", "1h30 em Londres ainda é dia 5 aqui");
  });
  test("o primeiro aparelho é o que vale", () => {
    assert.equal(telaPeloAviso([sub(apple, iphone, "2026-12-09T15:00:00.000Z"), sub(apple, ipad, "2026-12-02T15:00:00.000Z")]), "2026-12-02");
  });
  test("Android, computador e Mac não provam (lá o aviso liga no navegador)", () => {
    assert.equal(telaPeloAviso([sub("https://fcm.googleapis.com/fcm/send/abc", android, "2026-12-05T15:00:00.000Z")]), undefined);
    assert.equal(telaPeloAviso([sub(apple, mac, "2026-12-05T15:00:00.000Z")]), undefined);
    assert.equal(telaPeloAviso([sub("https://exemplo.com/push.apple.com", iphone, "2026-12-05T15:00:00.000Z")]), undefined, "o endereço tem de ser da Apple");
    assert.equal(telaPeloAviso([sub("não é endereço", iphone, "2026-12-05T15:00:00.000Z")]), undefined);
    assert.equal(telaPeloAviso([sub(apple, null, "2026-12-05T15:00:00.000Z")]), undefined);
    assert.equal(telaPeloAviso(undefined), undefined);
    assert.equal(telaPeloAviso([]), undefined);
  });
});
