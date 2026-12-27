// O banco novo (Redis da Upstash): ler e gravar sem atropelo, a mudança dos dados do Blob, o medidor do uso do mês
// e as cópias de segurança.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ligarRedisFalso } from "./redisFalso";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "redis-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.DADOS_INICIAIS;
delete process.env.VERCEL;

const falso = ligarRedisFalso();

class NaoAchou extends Error {}
/** Um Blob de mentira: os arquivos num mapa, com a data de envio. */
function blobFalso(arquivos: Record<string, string>) {
  const quando = new Date("2026-12-02T05:00:00Z");
  const postos: string[] = [];
  return {
    arquivos,
    postos,
    BlobNotFoundError: NaoAchou,
    head: async (p: string) => {
      if (!(p in arquivos)) throw new NaoAchou();
      return { etag: `e-${p}`, uploadedAt: quando };
    },
    get: async (p: string) => (p in arquivos ? { statusCode: 200, stream: new Response(arquivos[p]).body, blob: { uploadedAt: quando } } : null),
    put: async (p: string, corpo: string) => {
      arquivos[p] = corpo;
      postos.push(p);
    },
  };
}

const limpar = async () => {
  const { esquecerRedis } = await import("../src/lib/store");
  falso.dados.clear();
  falso.idas.length = 0;
  falso.perderResposta = 0;
  esquecerRedis();
};
/** Marca a mudança como feita (instalação nova), para os testes que não são sobre ela. */
const semMudanca = () => falso.dados.set("mb:mudanca", JSON.stringify({ em: "2026-12-02T05:00:00.000Z", de: "nada", revs: {} }));
const nomes = () => falso.idas.map((ida) => ida.map((c) => String(c[0])).join("+"));

test("com o Redis configurado, os dados vão para ele, compactados, e voltam iguais", async () => {
  await limpar();
  semMudanca();
  const { abrir, mutateDe, readDocDe, storageName, ADMIN } = await import("../src/lib/store");
  const { medidor } = await import("../src/lib/redis");
  medidor.sorteio = () => 0.99;
  assert.equal(storageName(), "redis");
  await mutateDe(ADMIN, (d) => {
    d.months.push({ key: "2026-12", guardado: 150 });
  });
  const guardado = falso.hash("mb:doc:admin");
  assert.ok(guardado?.get("t")?.startsWith("gz:"), "o texto fica compactado");
  assert.equal(JSON.parse(abrir(guardado!.get("t")!)).months[0].guardado, 150);
  assert.equal((await readDocDe(ADMIN)).months[0].key, "2026-12");
  // o arquivo local não foi tocado
  assert.equal(fs.existsSync(process.env.DATA_FILE!), false);
});

test("ler de novo sem mudança pede só a versão; se outro gravou, baixa o texto novo", async () => {
  await limpar();
  semMudanca();
  const { compactar, mutateDe, readDocDe, SCRIPT_GRAVAR, ADMIN } = await import("../src/lib/store");
  const { redis } = await import("../src/lib/redis");
  await mutateDe(ADMIN, (d) => {
    d.months.push({ key: "2026-12", guardado: 1 });
  });
  falso.idas.length = 0;
  await readDocDe(ADMIN);
  assert.deepEqual(nomes(), ["HGET"], "uma ida só, pedindo a versão");
  // outra instância grava
  const v = falso.hash("mb:doc:admin")!.get("v")!;
  const doc = await readDocDe(ADMIN);
  doc.months[0].guardado = 99;
  doc.rev = (doc.rev ?? 0) + 1;
  assert.deepEqual(await redis([["EVAL", SCRIPT_GRAVAR, 1, "mb:doc:admin", v, "de-outra-instancia", compactar(JSON.stringify(doc))]], 3), [1]);
  falso.idas.length = 0;
  assert.equal((await readDocDe(ADMIN)).months[0].guardado, 99);
  assert.deepEqual(nomes(), ["HGET", "HMGET"]);
});

test("duas gravações ao mesmo tempo: a segunda relê e as duas mudanças ficam", async () => {
  await limpar();
  semMudanca();
  const { abrir, compactar, mutateDe, readDocDe, SCRIPT_GRAVAR, ADMIN } = await import("../src/lib/store");
  const { redis } = await import("../src/lib/redis");
  await mutateDe(ADMIN, (d) => {
    d.months.push({ key: "2026-12", guardado: 0 });
  });
  let vezes = 0;
  await mutateDe(ADMIN, async (d) => {
    vezes += 1;
    if (vezes === 1) {
      // no meio desta gravação, outra instância grava um feriado
      const h = falso.hash("mb:doc:admin")!;
      const outro = JSON.parse(abrir(h.get("t")!));
      outro.holidays.push({ date: "2026-12-25", nome: "Natal" });
      outro.rev += 1;
      await redis([["EVAL", SCRIPT_GRAVAR, 1, "mb:doc:admin", h.get("v")!, "outra", compactar(JSON.stringify(outro))]], 3);
    }
    d.months[0].guardado = 500;
  });
  assert.equal(vezes, 2, "a gravação que perdeu a vez foi refeita em cima do dado novo");
  const fim = await readDocDe(ADMIN);
  assert.equal(fim.months[0].guardado, 500);
  assert.equal(fim.holidays[0]?.nome, "Natal");
});

test("a resposta se perde depois de gravar: a nova tentativa não grava duas vezes", async () => {
  await limpar();
  semMudanca();
  const { mutateDe, readDocDe, ADMIN } = await import("../src/lib/store");
  await mutateDe(ADMIN, (d) => {
    d.months.push({ key: "2026-12", guardado: 0 });
  });
  const revAntes = (await readDocDe(ADMIN)).rev!;
  let vezes = 0;
  falso.idas.length = 0;
  await mutateDe(ADMIN, (d) => {
    vezes += 1;
    // a ida da leitura passa; a da gravação executa e perde a resposta
    falso.perderResposta = 1;
    d.bills.push({ id: 1, month: "2026-12", conta: "Mercado", valor: 80, pago: true, noCartao: false, origem: "app", createdAt: "2026-12-02T10:00:00Z" } as never);
  });
  assert.equal(vezes, 1, "a mudança foi aplicada uma vez só");
  const fim = await readDocDe(ADMIN);
  assert.equal(fim.bills.length, 1);
  assert.equal(fim.rev, revAntes + 1);
  assert.equal(nomes().filter((n) => n === "EVAL").length, 2, "o mesmo pedido foi mandado de novo");
});

test("o medidor: uma ida a cada dez soma dez; o uso vira fração do limite e aviso", async () => {
  await limpar();
  semMudanca();
  const { calcularUso, chaveDoUso, medidor, nivelDoAviso, redis, usoDoBanco } = await import("../src/lib/redis");
  const { avisoDoBanco } = await import("../src/lib/saude");
  medidor.sorteio = () => 0;
  assert.deepEqual(await redis([["GET", "nada"]]), [null], "o comando do medidor não aparece no resultado");
  assert.equal(falso.dados.get(chaveDoUso()), "11");
  await redis([["GET", "nada"]], 3);
  assert.equal(falso.dados.get(chaveDoUso()), "42");
  medidor.sorteio = () => 0.99;
  await redis([["GET", "nada"]]);
  assert.equal((await usoDoBanco()).usados, 42);
  // dia 16 de um mês de 31 dias: metade do mês
  const meio = new Date("2026-12-16T12:00:00Z");
  const pouco = calcularUso(20_000, meio);
  assert.equal(pouco.limite, 500_000);
  assert.ok(Math.abs(pouco.fracao - 0.04) < 1e-9);
  assert.equal(nivelDoAviso(pouco), null);
  assert.equal(avisoDoBanco(pouco, undefined, meio), null);
  // 260 mil na metade do mês: passou da metade (e o ritmo também estoura; vale o aviso mais forte)
  const metade = calcularUso(260_000, meio);
  assert.equal(nivelDoAviso(metade), "50");
  assert.equal(avisoDoBanco(metade, undefined, meio)?.marca, "2026-12:50");
  assert.equal(avisoDoBanco(metade, "2026-12:50", meio), null, "um aviso por nível por mês");
  assert.match(avisoDoBanco(metade, "2026-11:80", meio)!.body, /52%/);
  // 60 mil no dia 3: só 12%, mas neste ritmo acaba antes do fim do mês
  const dia3 = new Date("2026-12-03T12:00:00Z");
  const rapido = calcularUso(60_000, dia3);
  assert.equal(nivelDoAviso(rapido), "ritmo");
  assert.equal(avisoDoBanco(rapido, undefined, dia3)?.marca, "2026-12:ritmo");
  assert.equal(avisoDoBanco(rapido, "2026-12:50", dia3), null, "não volta de um aviso mais forte para o do ritmo");
  assert.equal(nivelDoAviso(calcularUso(410_000, meio)), "80");
  assert.equal(avisoDoBanco(calcularUso(260_000, meio), "2026-12:80", meio), null);
});

test("a rodada dos lembretes guarda o uso do banco e avisa o administrador uma vez", async () => {
  await limpar();
  semMudanca();
  const { readDocDe, ADMIN } = await import("../src/lib/store");
  const { calcularUso } = await import("../src/lib/redis");
  const { registrarRodada } = await import("../src/lib/saude");
  const agora = new Date("2026-12-16T15:00:00Z");
  await registrarRodada(agora, async (d) => calcularUso(260_000, d));
  let s = (await readDocDe(ADMIN)).saude!;
  assert.equal(s.banco?.usados, 260_000);
  assert.equal(s.bancoAvisado, "2026-12:50");
  assert.equal(s.lembretesEm, agora.toISOString());
  await registrarRodada(new Date("2026-12-16T16:00:00Z"), async (d) => calcularUso(262_000, d));
  s = (await readDocDe(ADMIN)).saude!;
  assert.equal(s.banco?.usados, 262_000);
  assert.equal(s.bancoAvisado, "2026-12:50");
});

test("a mudança: traz todo mundo do Blob uma vez, marca os dois lados e não repete", async () => {
  await limpar();
  const { conferirMudanca, mudarParaORedis, mutateDe, readDocDe, ADMIN } = await import("../src/lib/store");
  const maria = "u1234567890abcdef";
  const semDados = "uffffffff00000000";
  const admin = { v: 1, rev: 41, months: [{ key: "2026-12", guardado: 300 }], usuarios: [{ id: maria, nome: "Maria", ativo: true }, { id: semDados, nome: "Nova", ativo: true }, { id: "../fora", nome: "x", ativo: true }] };
  const blob = blobFalso({
    "controle/dados.json": JSON.stringify(admin),
    [`controle/usuarios/${maria}.json`]: JSON.stringify({ v: 1, rev: 7, months: [{ key: "2026-12", guardado: 80 }] }),
  });
  assert.equal(await mudarParaORedis(blob), true);
  assert.equal((await readDocDe(ADMIN)).months[0].guardado, 300);
  assert.equal((await readDocDe(maria)).months[0].guardado, 80);
  assert.equal((await readDocDe(ADMIN)).rev, 41, "a cópia é igual ao original, com a mesma revisão");
  const marca = JSON.parse(String(falso.dados.get("mb:mudanca")));
  assert.equal(marca.de, "blob");
  assert.deepEqual(marca.revs, { admin: 41, [maria]: 7 });
  assert.deepEqual(blob.postos, ["controle/mudou-para-o-redis.json"]);
  assert.deepEqual(await conferirMudanca(blob), { quando: marca.em, pessoas: 2, certas: 2, trazidas: 0, conflitos: 0 });
  // depois da mudança o app grava no Redis; rodar a mudança de novo não traz o dado velho de volta
  await mutateDe(maria, (d) => {
    d.months[0].guardado = 95;
  });
  assert.equal(await mudarParaORedis(blob), false);
  assert.equal((await readDocDe(maria)).months[0].guardado, 95);
  // quem não tinha dados no Blob continua sem nada, e isso não dispara a mudança de novo
  falso.idas.length = 0;
  assert.equal((await readDocDe(semDados)).months.length, 0);
  assert.equal(nomes().includes("EVAL"), false);
});

test("a conferência: gravação atrasada no Blob é trazida se o Redis não mudou; se os dois mudaram, é conflito", async () => {
  await limpar();
  const { conferirMudanca, mudarParaORedis, mutateDe, readDocDe, ADMIN } = await import("../src/lib/store");
  const maria = "u1234567890abcdef";
  const arquivos: Record<string, string> = {
    "controle/dados.json": JSON.stringify({ v: 1, rev: 10, months: [], usuarios: [{ id: maria, nome: "Maria", ativo: true }] }),
    [`controle/usuarios/${maria}.json`]: JSON.stringify({ v: 1, rev: 5, months: [{ key: "2026-12", guardado: 10 }] }),
  };
  const blob = blobFalso(arquivos);
  await mudarParaORedis(blob);
  // uma gravação da versão antiga do app ainda caiu no Blob depois da cópia (Maria), e o Redis dela não mudou
  arquivos[`controle/usuarios/${maria}.json`] = JSON.stringify({ v: 1, rev: 6, months: [{ key: "2026-12", guardado: 25 }] });
  let c = await conferirMudanca(blob);
  assert.deepEqual([c?.certas, c?.trazidas, c?.conflitos], [1, 1, 0]);
  assert.equal((await readDocDe(maria)).months[0].guardado, 25);
  assert.equal(JSON.parse(String(falso.dados.get("mb:mudanca"))).revs[maria], 6);
  // agora os dois lados mudam (o administrador): não escolhe sozinho
  await mutateDe(ADMIN, (d) => {
    d.holidays.push({ date: "2026-12-25", nome: "Natal" });
  });
  arquivos["controle/dados.json"] = JSON.stringify({ v: 1, rev: 11, months: [{ key: "2027-01", guardado: 1 }], usuarios: [{ id: maria, nome: "Maria", ativo: true }] });
  c = await conferirMudanca(blob);
  assert.deepEqual([c?.certas, c?.trazidas, c?.conflitos], [1, 0, 1]);
  assert.equal((await readDocDe(ADMIN)).holidays[0].nome, "Natal", "o que está no banco novo fica");
});

test("a mudança se protege: banco vazio depois de já ter mudado não traz dado velho; teste publicado não muda nada", async () => {
  await limpar();
  const { mudarParaORedis, readDocDe, ADMIN } = await import("../src/lib/store");
  const blob = blobFalso({ "controle/dados.json": JSON.stringify({ v: 1, rev: 3, months: [] }), "controle/mudou-para-o-redis.json": '{"em":"2026-12-02T05:00:00Z"}' });
  await assert.rejects(mudarParaORedis(blob), /já tinham sido mudados/);
  assert.equal(falso.dados.has("mb:doc:admin"), false);
  // num teste publicado na Vercel (não é a produção), a leitura não dispara a mudança
  process.env.VERCEL = "1";
  process.env.VERCEL_ENV = "preview";
  process.env.BLOB_STORE_ID = "store_teste";
  try {
    await assert.rejects(readDocDe(ADMIN), /roda na produção/);
  } finally {
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    delete process.env.BLOB_STORE_ID;
  }
  assert.equal(falso.dados.size, 0);
});

test("instalação nova (sem Blob): começa vazia e marca que não há o que trazer", async () => {
  await limpar();
  const { readDocDe, ADMIN } = await import("../src/lib/store");
  assert.equal((await readDocDe(ADMIN)).months.length, 0);
  assert.equal(JSON.parse(String(falso.dados.get("mb:mudanca"))).de, "nada");
  falso.idas.length = 0;
  await readDocDe(ADMIN);
  assert.deepEqual(nomes(), ["HMGET"], "depois de marcar, uma leitura vazia custa uma ida só");
});

test("cópias de segurança e apagar uma pessoa", async () => {
  await limpar();
  semMudanca();
  const { abrir, apagarDadosDe, backupDoc, comUsuario, mutateDe, readDocDe, ADMIN } = await import("../src/lib/store");
  const maria = "u1234567890abcdef";
  await mutateDe(ADMIN, (d) => {
    d.months.push({ key: "2026-12", guardado: 300 });
  });
  await mutateDe(maria, (d) => {
    d.months.push({ key: "2026-12", guardado: 80 });
  });
  falso.idas.length = 0;
  assert.equal(await backupDoc("2026-12-02", true), "sem-lugar", "sem o armazenamento antigo, não há segunda cópia");
  await comUsuario(maria, () => backupDoc("2026-12-02"));
  assert.equal(JSON.parse(abrir(String(falso.dados.get("mb:copia:admin:2026-12-02")))).months[0].guardado, 300);
  assert.equal(JSON.parse(abrir(String(falso.dados.get(`mb:copia:${maria}:2026-12-02`)))).months[0].guardado, 80);
  const set = falso.idas.flat().find((c) => c[0] === "SET")!;
  assert.deepEqual(set.slice(3), ["EX", String(120 * 86400)], "a cópia some sozinha depois de 120 dias");
  await apagarDadosDe(maria);
  assert.equal(falso.dados.has(`mb:doc:${maria}`), false);
  assert.equal((await readDocDe(maria)).months.length, 0);
  assert.equal((await readDocDe(ADMIN)).months[0].guardado, 300);
});

test("apagar uma pessoa apaga também o arquivo dela no armazenamento antigo, e só o dela; se ele falhar, a conta sai do mesmo jeito", async () => {
  await limpar();
  semMudanca();
  const { apagarDadosDe, mutateDe, readDocDe, ADMIN } = await import("../src/lib/store");
  // o código da Rita começa igual ao da Maria: nada por prefixo
  const maria = "u1234567890abcdef", rita = `${maria}9`, arquivo = (u: string) => `controle/usuarios/${u}.json`;
  const pedidos: unknown[] = [];
  const blob = (falha?: Error) => ({
    BlobNotFoundError: NaoAchou,
    arquivos: { "controle/dados.json": "{}", [arquivo(maria)]: "{}", [arquivo(rita)]: "{}" } as Record<string, string>,
    async del(p: string, o: { abortSignal: AbortSignal }) {
      pedidos.push(p);
      assert.ok(o.abortSignal, "não fica esperando para sempre");
      if (falha) throw falha;
      if (!(p in this.arquivos)) throw new NaoAchou();
      delete this.arquivos[p];
    },
  });
  const cria = async () => { for (const u of [maria, rita]) await mutateDe(u, (d) => { if (!d.months.length) d.months.push({ key: "2026-12", guardado: 80 }); }); };
  const erros = async () => (await readDocDe(ADMIN)).saude?.erros ?? [];
  await cria();
  // sem a chave do Blob, ninguém o procura
  const semChave = blob();
  await apagarDadosDe(maria, semChave);
  assert.deepEqual(pedidos, []);
  process.env.BLOB_STORE_ID = "store_teste";
  try {
    await cria();
    const b = blob();
    await apagarDadosDe(maria, b);
    assert.deepEqual(pedidos, [arquivo(maria)], "um pedido só, pelo caminho exato");
    assert.deepEqual(Object.keys(b.arquivos), ["controle/dados.json", arquivo(rita)]);
    assert.equal(falso.dados.has(`mb:doc:${maria}`), false);
    assert.equal((await readDocDe(rita)).months[0].guardado, 80);
    // quem chegou depois da mudança não tem arquivo lá: não é erro
    await apagarDadosDe(maria, b);
    assert.deepEqual(await erros(), []);
    // o armazenamento fora do ar: a conta sai do banco, e a falha fica anotada sem dizer de quem é
    await cria();
    await apagarDadosDe(maria, blob(new TypeError(`falhou em ${arquivo(maria)}`)));
    assert.equal(falso.dados.has(`mb:doc:${maria}`), false);
    const [e, ...mais] = await erros();
    assert.equal(mais.length, 0);
    assert.match(`${e.onde} ${e.msg}`, /apagar do armazenamento antigo .*continua no Blob \(TypeError\)/);
    assert.ok(!JSON.stringify(e).includes(maria));
    await assert.rejects(apagarDadosDe(ADMIN, b), /não apaga/);
    await assert.rejects(apagarDadosDe("../dados", b), /pessoa inválida/);
    assert.ok("controle/dados.json" in b.arquivos);
  } finally {
    delete process.env.BLOB_STORE_ID;
  }
});

test("erro do banco aparece com o texto dele; chave errada não fica tentando", async () => {
  await limpar();
  const { redis } = await import("../src/lib/redis");
  await assert.rejects(redis([["LPUSH", "x", "y"]]), /Redis: ERR comando não imitado/);
  const certo = process.env.KV_REST_API_TOKEN;
  process.env.KV_REST_API_TOKEN = "errado";
  try {
    await assert.rejects(redis([["GET", "x"]]), /Redis: Unauthorized/);
  } finally {
    process.env.KV_REST_API_TOKEN = certo;
  }
});

test("o script de gravar, num Redis de verdade (quando há um instalado)", async (t) => {
  const { SCRIPT_GRAVAR, SCRIPT_VEZ } = await import("../src/lib/store");
  let temRedis = true;
  try {
    execFileSync("redis-server", ["--version"], { stdio: "ignore" });
    execFileSync("redis-cli", ["--version"], { stdio: "ignore" });
  } catch {
    temRedis = false;
  }
  if (!temRedis) return t.skip("sem redis-server nesta máquina");
  const porta = 6500 + Math.floor(Math.random() * 400);
  const servidor = spawn("redis-server", ["--port", String(porta), "--save", "", "--appendonly", "no", "--bind", "127.0.0.1"], { stdio: "ignore" });
  const cli = (...a: string[]) => execFileSync("redis-cli", ["-p", String(porta), ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try {
    for (let i = 0; i < 50; i++) {
      try {
        if (cli("PING") === "PONG") break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    const gravar = (esperada: string, nova: string, texto: string) => cli("EVAL", SCRIPT_GRAVAR, "1", "mb:doc:teste", esperada, nova, texto);
    assert.equal(gravar("", "v1", "um"), "1", "grava quando não há nada e não se esperava nada");
    assert.equal(cli("HGET", "mb:doc:teste", "t"), "um");
    assert.equal(gravar("", "v2", "dois"), "0", "não grava por cima sem a versão certa");
    assert.equal(gravar("v0", "v2", "dois"), "0");
    assert.equal(cli("HGET", "mb:doc:teste", "t"), "um");
    assert.equal(gravar("v1", "v2", "dois"), "1", "grava com a versão certa");
    assert.equal(gravar("v1", "v2", "dois"), "1", "a mesma gravação repetida dá certo sem mudar nada");
    assert.equal(cli("HGET", "mb:doc:teste", "v"), "v2");
    assert.equal(cli("HGET", "mb:doc:teste", "t"), "dois");
    assert.equal(gravar("v1", "v3", "três"), "0", "quem leu a versão velha perde a vez");
    // a fila de mensagens de uma pessoa: na ordem de chegada, mesmo que o segundo pergunte antes do primeiro
    const vez = (id: string, chegou: number, agora: number, ms = 90_000) => cli("EVAL", SCRIPT_VEZ, "3", "mb:vez:u", "mb:fila:u", "mb:fila-vistos:u", id, String(chegou), String(agora), String(ms));
    assert.equal(vez("a", 1000, 1000), "1", "a primeira passa na hora");
    assert.equal(vez("a", 1000, 1100), "1", "perguntar de novo não perde a vez");
    assert.equal(vez("b", 1100, 1100), "0");
    assert.equal(vez("c", 1200, 1200), "0");
    cli("DEL", "mb:vez:u");
    assert.equal(vez("c", 1200, 1700), "0", "a terceira espera a segunda, mesmo perguntando antes dela");
    assert.equal(vez("b", 1100, 1800), "1");
    cli("DEL", "mb:vez:u");
    assert.equal(vez("d", 1900, 7000), "1", "quem parou de perguntar há mais de 5 segundos não segura os outros");
    assert.ok(Number(cli("PTTL", "mb:vez:u")) > 80_000, "a vez vence sozinha");
  } finally {
    servidor.kill();
  }
});

test("a integração criada com prefixo também é achada", async () => {
  const { redisConfig } = await import("../src/lib/redis");
  const [url, token] = [process.env.KV_REST_API_URL, process.env.KV_REST_API_TOKEN];
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  try {
    assert.equal(redisConfig(), null);
    process.env.BANCO_KV_REST_API_URL = "https://outro.falso/";
    process.env.BANCO_KV_REST_API_TOKEN = "t";
    assert.deepEqual(redisConfig(), { url: "https://outro.falso", token: "t" });
  } finally {
    delete process.env.BANCO_KV_REST_API_URL;
    delete process.env.BANCO_KV_REST_API_TOKEN;
    process.env.KV_REST_API_URL = url;
    process.env.KV_REST_API_TOKEN = token;
  }
});

test.after(() => falso.desligar());
