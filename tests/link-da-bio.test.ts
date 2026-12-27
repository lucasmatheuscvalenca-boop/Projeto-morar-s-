// O link fixo da bio do Instagram (meubanqueiro.com/insta): 30 dias para cada pessoa, com teto por mês. Tudo inventado.
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bio-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

let n = 0;
const entrar = async (cupom: string | null, hoje: string) => {
  const { cadastrar } = await import("../src/lib/usuarios");
  n += 1;
  return cadastrar({ nome: `Pessoa ${n}`, whatsapp: `1190000${String(1000 + n)}`, senha: "abacaxi-roxo-77", cupom }, hoje);
};
const doc = async () => {
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  return readDocDe(ADMIN);
};

describe("o link da bio do Instagram", () => {
  beforeEach(async () => {
    const { ADMIN, mutateDe } = await import("../src/lib/store");
    await mutateDe(ADMIN, (d) => {
      d.usuarios = [];
      d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, cupons: [{ codigo: "k7m4qd", neutro: true, de: "admin", nome: "Eu", criadoEm: "2026-12-01T12:00:00.000Z", usos: [] }] };
    });
  });

  test("nasce na primeira abertura, uma vez só, e não mexe nos outros cupons", async () => {
    const { garantirDaBio } = await import("../src/lib/acesso");
    await garantirDaBio(await doc());
    await garantirDaBio(await doc());
    const cupons = (await doc()).venda!.cupons!;
    assert.deepEqual(cupons.map((c) => c.codigo), ["k7m4qd", "instagram"]);
  });

  test("quem entra ganha 30 dias, e a conta guarda que veio do Instagram", async () => {
    const { DO_INSTAGRAM, situacao } = await import("../src/lib/acesso");
    // escrito de qualquer jeito, mesmo antes de alguém abrir o link
    for (const jeito of ["instagram", "INSTA", " Instagram "]) {
      const r = await entrar(jeito, "2026-12-27");
      assert.equal(r.erro, undefined);
      assert.equal(r.usuario!.acesso!.status, "teste");
      assert.equal(r.usuario!.acesso!.ate, "2027-01-26");
      assert.equal(r.usuario!.veioDe, DO_INSTAGRAM);
      assert.equal(situacao(r.usuario!, "2027-01-26"), "liberado");
      assert.equal(situacao(r.usuario!, "2027-01-27"), "vencido");
    }
    const cupons = (await doc()).venda!.cupons!;
    assert.equal(cupons.filter((c) => c.bio).length, 1);
    assert.equal(cupons.find((c) => c.bio)!.usos.length, 3);
  });

  test("a mesma pessoa não ganha duas vezes", async () => {
    const { cadastrar } = await import("../src/lib/usuarios");
    const dados = { nome: "Rui Teste", whatsapp: "11900009999", senha: "abacaxi-roxo-77", cupom: "instagram" };
    assert.ok((await cadastrar(dados, "2026-12-27")).usuario);
    assert.match((await cadastrar(dados, "2026-12-27")).erro ?? "", /já tem conta/);
  });

  test("o teto é por mês: encheu, explica; no dia 1º abre de novo", async () => {
    const { BIO_POR_MES, cupomVale, usoDoCupom, vendaDe } = await import("../src/lib/acesso");
    const { ADMIN, mutateDe } = await import("../src/lib/store");
    assert.ok((await entrar("instagram", "2026-12-27")).usuario);
    // enche dezembro (o último entrou às 23h de Recife do dia 31, que no relógio de Londres já é janeiro)
    await mutateDe(ADMIN, (d) => {
      d.venda!.cupons!.find((c) => c.bio)!.usos = Array.from({ length: BIO_POR_MES }, (_, i) => ({ id: `x${i}`, em: i ? "2026-12-20T12:00:00.000Z" : "2027-01-01T02:00:00.000Z" }));
    });
    const cheio = await entrar("instagram", "2026-12-31");
    assert.equal(cheio.usuario, undefined);
    assert.match(cheio.erro!, /deste mês já acabaram/);
    assert.equal(cheio.cupom, true);
    const v = vendaDe(await doc());
    const c = v.cupons!.find((x) => x.bio)!;
    assert.equal(usoDoCupom(c, "2026-12-31"), `${BIO_POR_MES} de ${BIO_POR_MES} neste mês`);
    assert.equal(cupomVale(v, "instagram", undefined, "2026-12-31"), null);
    assert.equal(cupomVale(v, "instagram", undefined, "2027-01-01")?.codigo, "instagram");
    assert.equal(usoDoCupom(c, "2027-01-01"), `0 de ${BIO_POR_MES} neste mês`);
    // sem o cupom, a conta continua podendo ser criada
    assert.equal((await entrar(null, "2026-12-31")).usuario!.acesso!.status, "pagar");
  });

  test("em pausa ninguém ganha; voltou, volta a valer; e o botão de sem limite não pega nele", async () => {
    const { cupomSemLimite, garantirDaBio, limiteDoCupom, BIO_POR_MES, pausarDaBio } = await import("../src/lib/acesso");
    await garantirDaBio(await doc());
    await pausarDaBio(true);
    assert.match((await entrar("instagram", "2026-12-27")).erro!, /em pausa/);
    await pausarDaBio(false);
    assert.ok((await entrar("instagram", "2026-12-27")).usuario);
    await cupomSemLimite("instagram", true);
    const c = (await doc()).venda!.cupons!.find((x) => x.bio)!;
    assert.equal(c.semLimite, undefined);
    assert.equal(limiteDoCupom(c), BIO_POR_MES);
  });

  test("os presentes do direct continuam com a conta deles, e a tela de quem trouxe soma os dois", async () => {
    const { dadosNoInstagram, presenteDoInstagram, presentesDoMes } = await import("../src/lib/acesso");
    const hoje = (await import("../src/lib/dates")).todayISO();
    await entrar("instagram", hoje);
    await presenteDoInstagram({ quem: "perfil-1" }, 50, hoje);
    const cupons = (await doc()).venda!.cupons;
    assert.equal(presentesDoMes(cupons, hoje).length, 1);
    assert.equal(dadosNoInstagram(cupons, hoje), 2);
  });

  test("o endereço curto leva para o presente, sem sair do app", async () => {
    const { GET } = await import("../src/app/insta/route");
    const r = GET();
    assert.equal(r.status, 307);
    assert.equal(r.headers.get("location"), "/presente/instagram");
  });
});
