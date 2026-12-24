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

describe("o cupom espalhado em grupos fica sem limite, por enquanto", () => {
  const casal = (uid: string) => ({ nome: "Meta", alvo: 1000, prazo: "2027-08", inicio: "2026-12", criadaEm: "2026-12-01T12:00:00.000Z", pessoas: [{ uid: "admin", nome: null, inicial: null, ritmo: null }, { uid, nome: null, inicial: null, ritmo: null }] });

  test("só o mês grátis de quem faz par com quem cuida do app; o grátis para sempre continua de uma pessoa", async () => {
    const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
    const { cupomSemLimite, cupomVale, garantirLinksSemNome, usoDoCupom, vagasDoCupom, vendaDe } = await import("../src/lib/acesso");
    const { cadastrar } = await import("../src/lib/usuarios");
    const usos = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, em: "2026-12-20T12:00:00.000Z" }));
    await mutateDe(ADMIN, (d) => {
      d.usuarios = [pessoa("u1", "Carla Dias"), pessoa("u22", "Bruno Alves")];
      d.migracoes = [];
      d.metaCasal = casal("u1");
      // o dela já estava todo usado: o link que está nos grupos dizia "não vale mais"
      d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, cupons: [cupom("semcus", "u1", { neutro: true, semCusto: true, usos: usos(1) }), cupom("dogrup", "u1", { neutro: true, usos: usos(3) }), cupom("dooutr", "u22", { neutro: true, usos: usos(3) })] };
    });
    // quem chega pelo link com o cupom ainda no limite antigo já entra
    let n = 0;
    const chega = (codigo: string, quantas: number) => Promise.all(Array.from({ length: quantas }, () => cadastrar({ nome: "Gente Nova", whatsapp: `819${String(70000000 + ++n)}`, senha: "senha-teste-123", cupom: codigo }, HOJE)));
    const grupo = await chega("dogrup", 40);
    assert.equal(grupo.filter((r) => r.usuario).length, 40, "todo mundo do grupo entra, mesmo junto");
    assert.ok(grupo.every((r) => r.usuario!.acesso?.status === "teste" && r.usuario!.acesso.ate === "2027-01-18" && r.usuario!.veioDe === "u1"), "cada um com 30 dias, ninguém de graça para sempre");
    // o link do presente sem custo, já usado, dá o mês grátis (e só ele)
    assert.deepEqual((await chega("semcus", 3)).map((r) => [r.usuario?.acesso?.status, r.usuario?.cupom]), Array(3).fill(["teste", "dogrup"]));
    assert.equal((await chega("dooutr", 3)).filter((r) => r.usuario).length, 0);
    const [sem, dela, outro] = vendaDe(await readDocDe(ADMIN)).cupons!;
    assert.deepEqual([sem, dela, outro].map((c) => c.semLimite), [undefined, true, undefined]);
    assert.equal(usoDoCupom(dela), "46 usados · sem limite");
    assert.equal(usoDoCupom(outro), "3 de 3 usados");
    // o botão da Gestão volta ao limite, e a troca única não liga de novo sozinha
    await cupomSemLimite("dogrup", false);
    const depois = await garantirLinksSemNome(await readDocDe(ADMIN));
    assert.equal(cupomVale(vendaDe(depois), "dogrup"), null);
    assert.equal(usoDoCupom(vendaDe(depois).cupons![1]), "46 usados · encerrado");
    // liga de novo; o grátis para sempre nunca fica sem limite
    await cupomSemLimite("dogrup", true);
    await cupomSemLimite("semcus", true);
    const fim = vendaDe(await readDocDe(ADMIN));
    assert.equal(vagasDoCupom(fim.cupons![1]), Infinity);
    assert.equal(fim.cupons![0].semLimite, undefined);
    assert.equal(cupomVale(fim, "semcus")?.codigo, "dogrup");
    assert.equal(JSON.parse(JSON.stringify(fim.cupons![1])).semLimite, true);
  });

  test("a página do presente e a Gestão já mostram o cupom aberto, sem mexer em mais nada; sem par, nada muda", async () => {
    const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
    const { cupomVale, garantirLinksSemNome, vendaDe } = await import("../src/lib/acesso");
    const monta = (par: boolean) => mutateDe(ADMIN, (d) => {
      d.usuarios = [pessoa("u1", "Carla Dias")];
      d.migracoes = ["outra"];
      if (par) d.metaCasal = casal("u1");
      else delete d.metaCasal;
      d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, cupons: [cupom("dogrup", "u1", { neutro: true, usos: [1, 2, 3].map((i) => ({ id: `x${i}`, em: "2026-12-20T12:00:00.000Z" })) })] };
    });
    await monta(false);
    assert.equal(cupomVale(vendaDe(await garantirLinksSemNome(await readDocDe(ADMIN))), "dogrup"), null);
    await monta(true);
    const doc = await garantirLinksSemNome(await readDocDe(ADMIN));
    assert.ok(cupomVale(vendaDe(doc), "dogrup"));
    assert.deepEqual((await readDocDe(ADMIN)).migracoes, ["outra", "2026-12-cupom-sem-limite"]);
    assert.equal(doc.usuarios?.length, 1);
  });
});

describe("nada para quem cuida do app conferir à mão", () => {
  test("o presente sem custo já usado, espalhado num grupo, vira o mês grátis de quem deu; sem o cupom aberto, segue fechado", async () => {
    const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
    const { cupomSemLimite, cupomVale, vendaDe } = await import("../src/lib/acesso");
    const { cadastrar } = await import("../src/lib/usuarios");
    const { linhaDaConferencia } = await import("../src/lib/conferencia");
    const uso = [{ id: "x1", em: "2026-12-20T12:00:00.000Z" }];
    await mutateDe(ADMIN, (d) => {
      d.usuarios = [pessoa("u1", "Carla Dias"), pessoa("u22", "Bruno Alves")];
      d.migracoes = [];
      d.metaCasal = { nome: "Meta", alvo: 1000, prazo: "2027-08", inicio: "2026-12", criadaEm: "2026-12-01T12:00:00.000Z", pessoas: [{ uid: "admin", nome: null, inicial: null, ritmo: null }, { uid: "u1", nome: null, inicial: null, ritmo: null }] };
      d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, cupons: [cupom("semcus", "u1", { neutro: true, semCusto: true, usos: uso }), cupom("novo22", "u1", { neutro: true, semCusto: true }), cupom("dogrup", "u1", { neutro: true }), cupom("semdoo", "u22", { neutro: true, semCusto: true, usos: uso }), cupom("dooutr", "u22", { neutro: true })] };
      d.zapMes = { mes: "2026-12", n: 212 };
    });
    let n = 0;
    const chega = (codigo: string) => cadastrar({ nome: "Gente Nova", whatsapp: `818${String(70000000 + ++n)}`, senha: "senha-teste-123", cupom: codigo }, HOJE);
    const rs = await Promise.all(Array.from({ length: 12 }, () => chega("semcus")));
    assert.ok(rs.every((r) => r.usuario?.acesso?.status === "teste" && r.usuario.acesso.ate === "2027-01-18" && r.usuario.cupom === "dogrup"), "todos com 30 dias, ninguém de graça para sempre");
    const v = vendaDe(await readDocDe(ADMIN));
    assert.deepEqual(v.cupons!.map((c) => c.usos.length), [1, 0, 12, 1, 0]);
    assert.equal(cupomVale(v, "novo22")?.semCusto, true, "o que ainda não foi usado continua sendo o presente sem custo");
    assert.equal(cupomVale(v, "semdoo"), null, "o de quem não está sem limite segue fechado");
    const linha = linhaDaConferencia(await readDocDe(ADMIN), HOJE);
    assert.match(linha, /whatsapp 2026-12: 212 de 1000 \| claude: US\$ 0\.00 de US\$ 20\.00 \(total\)/);
    assert.match(linha, /cupom dos grupos: 12 usados · sem limite \| presentes sem custo: 3, 1 sem usar \| leituras: nenhuma ainda$/);
    assert.doesNotMatch(linha, /Carla|Bruno|Gente|dogrup|semcus|818/, "nenhum nome, telefone ou código no registro");
    await cupomSemLimite("dogrup", false);
    assert.equal(cupomVale(vendaDe(await readDocDe(ADMIN)), "semcus"), null, "voltou ao limite: o link usado fecha de novo");
  });

  test("o limite do Claude avisa uma vez em 80% e outra quando acaba; limite novo, avisos novos", async () => {
    const { avisoDoLimite } = await import("../src/lib/ai");
    const d = { ai: { model: "m", limitUsd: 20, periodo: "total" as "total" | "mensal" }, aiUsage: { totalUsd: 15.9, byMonth: { "2026-12": 9 } as Record<string, number>, calls: 1, avisos: [] as string[] } };
    assert.equal(avisoDoLimite(d, HOJE), null);
    d.aiUsage.totalUsd = 16;
    assert.match(avisoDoLimite(d, HOJE)!.body, /US\$ 16,00 de US\$ 20,00/);
    assert.equal(avisoDoLimite(d, HOJE), null);
    d.aiUsage.totalUsd = 20.4;
    assert.equal(avisoDoLimite(d, HOJE)!.title, "O limite do Claude acabou");
    assert.equal(avisoDoLimite(d, HOJE), null);
    d.ai.limitUsd = 50;
    assert.equal(avisoDoLimite(d, HOJE), null);
    d.aiUsage.totalUsd = 41;
    assert.match(avisoDoLimite(d, HOJE)!.title, /80%/);
    d.ai = { model: "m", limitUsd: 10, periodo: "mensal" };
    assert.match(avisoDoLimite(d, HOJE)!.title, /80%/);
    assert.equal(avisoDoLimite(d, "2027-01-05"), null, "mês novo, conta nova");
  });
});
