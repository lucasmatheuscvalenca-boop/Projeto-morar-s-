// Cupons sem nome no link e o registro de quem trouxe quem. Tudo com nomes e números inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cupons-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const CODIGO_SEM_NOME = /^[a-hjkmnp-z2-9]{6}$/;
const HOJE = "2026-12-19";

type U = import("../src/lib/store").Usuario;
type C = import("../src/lib/store").Cupom;
const pessoa = (id: string, nome: string, extra: Partial<U> = {}): U => ({
  id, nome, login: `5511900000${id.length}`, senha: { salt: "s", hash: "h" }, criadoEm: "2026-12-10T12:00:00.000Z", ativo: true, versao: 1, ...extra,
});
const cupom = (codigo: string, de: string, extra: Partial<C> = {}): C => ({ codigo, de, nome: "X", criadoEm: "2026-12-01T12:00:00.000Z", usos: [], ...extra });

describe("o link do presente sem o nome de ninguém", () => {
  test("o código novo usa só letras que não se confundem e nunca repete um que já abre presente", async () => {
    const { codigoNovo, LETRAS_DO_CODIGO } = await import("../src/lib/acesso");
    for (const l of "0o1li") assert.ok(!LETRAS_DO_CODIGO.includes(l), `sem a letra ${l}`);
    assert.ok(LETRAS_DO_CODIGO.length ** 6 > 700_000_000);
    // um sorteio que repete: o primeiro código já está em uso, então tenta de novo
    let vez = 0;
    const sorteio = () => (vez++ < 6 ? 0 : 1);
    assert.equal(codigoNovo(new Set(["aaaaaa"]), sorteio), "bbbbbb");
    for (let i = 0; i < 50; i++) assert.match(codigoNovo(new Set()), CODIGO_SEM_NOME);
  });

  test("a troca: o cupom ganha código sem nome, o link antigo continua abrindo e o presente sem custo antigo fica como está", async () => {
    const { tirarNomesDosLinks, precisaTirarNomes, cupomVale, acharCupom, deQuemVeio } = await import("../src/lib/acesso");
    const d = {
      venda: {
        modo: "fila" as const, preco: 29.9, diasGratis: 30,
        cupons: [
          cupom("carladias", "u1", { usos: [{ id: "u2", em: "2026-12-05T12:00:00.000Z" }] }),
          cupom("carladiaspai", "u1", { semCusto: true, para: "Pai", usos: [{ id: "u3", em: "2026-12-06T12:00:00.000Z" }] }),
          cupom("voce", "admin"),
        ],
      },
      usuarios: [pessoa("u1", "Carla Dias"), pessoa("u2", "Bruno Alves", { cupom: "carladias" }), pessoa("u3", "Pai Teste", { cupom: "carladiaspai" }), pessoa("u4", "Elisa Prado")],
    };
    assert.equal(precisaTirarNomes(d), true);
    assert.equal(tirarNomesDosLinks(d), true);
    const [carla, pai, admin] = d.venda.cupons;
    assert.match(carla.codigo, CODIGO_SEM_NOME);
    assert.deepEqual(carla.antigos, ["carladias"]);
    assert.match(admin.codigo, CODIGO_SEM_NOME);
    assert.equal(pai.codigo, "carladiaspai", "o presente sem custo que já foi enviado não muda");
    assert.equal(pai.antigos, undefined);
    // o link antigo abre o mesmo presente, e o cadastro segue com o código novo
    assert.equal(cupomVale(d.venda, "carladias")?.codigo, carla.codigo);
    assert.equal(cupomVale(d.venda, "CarlaDias")?.codigo, carla.codigo);
    assert.equal(acharCupom(d.venda.cupons, carla.codigo), carla);
    // quem trouxe ficou gravado em quem já tinha entrado
    assert.equal(d.usuarios[1].veioDe, "u1");
    assert.equal(d.usuarios[2].veioDe, "u1");
    assert.equal(d.usuarios[3].veioDe, undefined, "quem veio sem cupom fica sem");
    // uma vez só: rodar de novo não muda nada
    const antes = carla.codigo;
    assert.equal(precisaTirarNomes(d), false);
    assert.equal(tirarNomesDosLinks(d), false);
    assert.equal(carla.codigo, antes);
    // o registro não depende do cupom: apagado, a pessoa continua marcada
    d.venda.cupons = [];
    assert.equal(deQuemVeio(d.usuarios[1], d.venda.cupons), "u1");
  });

  test("a troca grava no banco uma vez, e o presente criado depois já nasce sem nome", async () => {
    const { garantirLinksSemNome, criarCupom, vendaDe } = await import("../src/lib/acesso");
    const { mutateDe, readDocDe, ADMIN } = await import("../src/lib/store");
    await mutateDe(ADMIN, (d) => {
      d.usuarios = [pessoa("u10", "Nina Nova")];
      d.venda = { modo: "fila", preco: 29.9, diasGratis: 30, cupons: [cupom("ninanova", "u10")] };
    });
    const doc = await garantirLinksSemNome(await readDocDe(ADMIN));
    const c = vendaDe(doc).cupons![0];
    assert.match(c.codigo, CODIGO_SEM_NOME);
    assert.equal(vendaDe(await readDocDe(ADMIN)).cupons![0].codigo, c.codigo, "ficou gravado");
    const de2 = await garantirLinksSemNome(await readDocDe(ADMIN));
    assert.equal(vendaDe(de2).cupons![0].codigo, c.codigo, "a segunda vez não troca de novo");
    const r = await criarCupom("u10", "Nina Nova", { semCusto: true, para: "Mãe" });
    assert.match(r.codigo!, CODIGO_SEM_NOME);
  });

  test("abrir o link conta, com teto por dia, e código que não existe não grava nada", async () => {
    const { contarAbertura, vendaDe, ABERTURAS_POR_DIA } = await import("../src/lib/acesso");
    const { readDocDe, ADMIN } = await import("../src/lib/store");
    const codigo = vendaDe(await readDocDe(ADMIN)).cupons![0].codigo;
    await contarAbertura(codigo, "2026-12-19T12:00:00.000Z", HOJE);
    await contarAbertura("ninanova", "2026-12-19T12:01:00.000Z", HOJE);
    let a = vendaDe(await readDocDe(ADMIN)).cupons![0].abertos!;
    assert.equal(a.n, 2, "o link antigo também conta para o mesmo presente");
    assert.equal(a.desde, "2026-12-19T12:00:00.000Z");
    const rev = (await readDocDe(ADMIN)).rev;
    await contarAbertura("naoexiste", "2026-12-19T12:02:00.000Z", HOJE);
    assert.equal((await readDocDe(ADMIN)).rev, rev, "nada gravado");
    for (let i = 0; i < ABERTURAS_POR_DIA + 5; i++) await contarAbertura(codigo, "2026-12-19T13:00:00.000Z", HOJE);
    a = vendaDe(await readDocDe(ADMIN)).cupons![0].abertos!;
    assert.equal(a.n, ABERTURAS_POR_DIA);
    await contarAbertura(codigo, "2026-12-20T09:00:00.000Z", "2026-12-20");
    a = vendaDe(await readDocDe(ADMIN)).cupons![0].abertos!;
    assert.equal(a.n, ABERTURAS_POR_DIA + 1, "no dia seguinte volta a contar");
    assert.equal(a.noDia, 1);
  });
});

describe("quem trouxe quem", () => {
  test("cada pessoa com quantas trouxe, como estão hoje, a corrente e quem veio sem presente", async () => {
    const { quemTrouxeQuem, fraseDoCaminho: frase, fraseSemCupom, quantosTrouxe, rotuloDoEstado } = await import("../src/lib/quemTrouxe");
    const fraseDoCaminho = (c: Parameters<typeof frase>[0]) => frase(c).replace(/\u00a0/g, " ");
    const teste = (ate: string) => ({ status: "teste" as const, ate, desde: "2026-12-01T12:00:00.000Z", origem: "cupom" as const });
    const cupons = [
      cupom("k7m4qd", "u1", { neutro: true, usos: [{ id: "b", em: "" }, { id: "e", em: "" }, { id: "f", em: "" }], abertos: { n: 9, desde: "2026-12-19T00:00:00.000Z", dia: HOJE, noDia: 1 } }),
      cupom("p3x9wt", "b", { neutro: true, usos: [{ id: "n", em: "" }] }),
      cupom("vz8r2m", "admin", { neutro: true, usos: [{ id: "d", em: "" }] }),
    ];
    const usuarios = [
      pessoa("u1", "Carla Dias"),
      pessoa("b", "Bruno Alves", { veioDe: "u1", acesso: teste("2027-01-10") }),
      pessoa("e", "Elisa Prado", { veioDe: "u1", acesso: { status: "ativa", ate: "2027-01-20", desde: "2026-11-01T12:00:00.000Z", origem: "cupom" } }),
      pessoa("f", "Fábio Nunes", { cupom: "k7m4qd", acesso: teste("2027-01-10") }),
      pessoa("n", "Nina Nova", { veioDe: "b", criadoEm: "2026-12-18T12:00:00.000Z", acesso: teste("2027-01-17") }),
      pessoa("d", "Diego Reis", { veioDe: "admin", acesso: teste("2026-12-15") }),
      pessoa("s1", "Site Um", { acesso: { status: "ativa", ate: "2027-01-01", desde: "2026-11-01T12:00:00.000Z", origem: "site" } }),
      pessoa("s2", "Convite Um", { acesso: { status: "teste", ate: "2027-01-01", desde: "2026-11-01T12:00:00.000Z", origem: "convite" } }),
    ];
    // Bruno e Fábio anotaram nesta semana; Elisa paga e também anota; Diego está com o acesso vencido
    const ultimas = { b: "2026-12-18T20:00:00.000Z", f: "2026-12-17T10:00:00.000Z", e: "2026-12-19T09:00:00.000Z", d: "2026-12-01T10:00:00.000Z" };
    const p = quemTrouxeQuem(usuarios, cupons, ultimas, HOJE);
    assert.equal(p.porCupom, 5);
    assert.deepEqual(p.quem.map((q) => [q.nome, q.trazidas.length]), [["Carla Dias", 3], ["Bruno Alves", 1], ["Você", 1]]);
    const carla = p.quem[0];
    assert.deepEqual(carla.contas.map((c) => rotuloDoEstado(c.estado, c.n)), ["1 pagando", "2 usando"]);
    assert.deepEqual(carla.caminho, { abriram: 9, criaram: 3, usando: 3, pagando: 1, contadoDesde: "2026-12-19" });
    assert.equal(fraseDoCaminho(carla.caminho), "De 9 pessoas que abriram o link, 3 criaram a conta. 3 seguem usando, e 1 já paga.");
    // a corrente: Bruno veio pela Carla e trouxe a Nina
    const bruno = p.quem[1];
    assert.equal(bruno.veioDe, "u1");
    assert.equal(carla.trazidas.find((t) => t.u.id === "b")!.trouxe, 1);
    assert.equal(bruno.trazidas[0].estado, "nova", "entrou ontem e ainda não anotou");
    assert.equal(p.quem[2].trazidas[0].estado, "venceu");
    // quem abriu é pelo menos quem entrou (antes de o app contar as aberturas)
    assert.equal(bruno.caminho.abriram, 1);
    assert.equal(p.semCupom.total, 3);
    assert.equal(fraseSemCupom(p.semCupom), "1 pelo site · 1 por convite seu · 1 criada à mão");
    // o que a própria pessoa vê: só o número
    assert.equal(quantosTrouxe("u1", usuarios, cupons), 3);
    assert.equal(quantosTrouxe("admin", usuarios, cupons), 1);
    assert.equal(fraseDoCaminho({ abriram: 0, criaram: 0, usando: 0, pagando: 0 }), "Ninguém abriu o link ainda.");
    assert.equal(fraseDoCaminho({ abriram: 4, criaram: 0, usando: 0, pagando: 0 }), "De 4 pessoas que abriram o link, ninguém criou a conta ainda.");
    assert.equal(fraseDoCaminho({ abriram: 1, criaram: 1, usando: 0, pagando: 0 }), "De 1 pessoa que abriu o link, 1 criou a conta. Ninguém anotou nada nesta semana, e ninguém paga ainda.");
  });
});

describe("o link do presente espalhado em grupos: muita gente abrindo ao mesmo tempo", () => {
  test("cada presente vale só para quantas pessoas ele foi feito; o resto não ganha nada e segue podendo criar a conta", async () => {
    const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
    const { cadastrar } = await import("../src/lib/usuarios");
    const { CUPOM_MAX_USOS, CUPOM_MAX_USOS_ADMIN } = await import("../src/lib/acesso");
    await mutateDe(ADMIN, (d) => {
      d.usuarios = [pessoa("u1", "Carla Dias")];
      d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, cupons: [cupom("semcus", "u1", { semCusto: true, usos: [{ id: "u9", em: "2026-12-10T12:00:00.000Z" }] }), cupom("pessoa", "u1"), cupom("dodono", ADMIN)] };
    });
    let n = 0;
    const chega = (codigo: string | null, quantas: number) => Promise.all(Array.from({ length: quantas }, () => cadastrar({ nome: "Gente Nova", whatsapp: `819${String(80000000 + ++n)}`, senha: "senha-teste-123", cupom: codigo }, HOJE)));
    // o presente sem custo já aberto por quem ganhou: ninguém mais entra de graça por ele
    const sem = await chega("semcus", 6);
    assert.equal(sem.filter((r) => r.usuario).length, 0);
    assert.ok(sem.every((r) => /já foi todo usado/.test(r.erro ?? "") && r.cupom));
    // o cupom de uma pessoa: 3 entram, mesmo com todo mundo junto
    const comum = await chega("pessoa", 8);
    assert.equal(comum.filter((r) => r.usuario).length, CUPOM_MAX_USOS);
    assert.ok(comum.filter((r) => r.usuario).every((r) => r.usuario!.acesso?.status === "teste" && r.usuario!.veioDe === "u1"));
    // o de quem cuida do app: 30
    assert.equal((await chega("dodono", 34)).filter((r) => r.usuario).length, CUPOM_MAX_USOS_ADMIN);
    // sem o presente, a pessoa cria a conta e só usa depois de pagar
    const [normal] = await chega(null, 1);
    assert.equal(normal.usuario?.acesso?.status, "pagar");
    const d = await readDocDe(ADMIN);
    assert.deepEqual(d.venda?.cupons?.map((c) => c.usos.length), [1, CUPOM_MAX_USOS, CUPOM_MAX_USOS_ADMIN]);
    assert.equal(d.usuarios?.length, 1 + CUPOM_MAX_USOS + CUPOM_MAX_USOS_ADMIN + 1);
  });
});
