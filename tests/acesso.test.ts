// Cadastro pelo site: a conta nova espera a liberação (ou entra na hora com convite), ganha os dias grátis,
// o WhatsApp só liga com o código mandado pelo número do cadastro, e quem não está liberado não anota nada.
// Tudo com dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "acesso-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const HOJE = "2026-12-15";
let seq = 0;
/** Números inventados (DDD 11, prefixo 90000). */
const numero = () => `1190000${String(1000 + ++seq)}`;

async function libs() {
  const [u, a, s] = await Promise.all([import("../src/lib/usuarios"), import("../src/lib/acesso"), import("../src/lib/store")]);
  return { ...u, ...a, ...s };
}

describe("cadastro pelo site", () => {
  test("sem cupom nem convite: a conta nasce fechada até pagar, e o número ainda não fala com o bot", async () => {
    const L = await libs();
    const n = numero();
    const r = await L.cadastrar({ nome: "Ana Teste", whatsapp: `(11) 9${n.slice(3, 7)}-${n.slice(7)}`, senha: "senha-da-ana-123" }, HOJE);
    assert.ok(r.usuario, r.erro);
    assert.equal(r.usuario!.acesso?.status, "pagar");
    assert.equal(r.usuario!.login, `55${n}`);
    assert.equal(r.usuario!.whatsapp, undefined);
    assert.equal(L.situacao(r.usuario!, HOJE), "vencido");
  });

  test("o mesmo número não cria duas contas (com ou sem o 9, com ou sem o 55)", async () => {
    const L = await libs();
    const n = numero();
    assert.ok((await L.cadastrar({ nome: "Bia", whatsapp: n, senha: "senha-da-bia-123" }, HOJE)).usuario);
    for (const outro of [n, `55${n}`, `+55 ${n}`, n.slice(0, 2) + n.slice(3)]) {
      const r = await L.cadastrar({ nome: "Outra", whatsapp: outro, senha: "senha-outra-12345" }, HOJE);
      assert.match(r.erro ?? "", /já tem conta/);
    }
  });

  test("recusa nome vazio, número curto e senha curta", async () => {
    const L = await libs();
    assert.ok((await L.cadastrar({ nome: " ", whatsapp: numero(), senha: "senha-boa-12345" }, HOJE)).erro);
    assert.ok((await L.cadastrar({ nome: "Caio", whatsapp: "99999", senha: "senha-boa-12345" }, HOJE)).erro);
    assert.ok((await L.cadastrar({ nome: "Caio", whatsapp: numero(), senha: "curta" }, HOJE)).erro);
  });

  test("entra com o número do WhatsApp e a senha, digitando do jeito que quiser", async () => {
    const L = await libs();
    const n = numero();
    await L.cadastrar({ nome: "Duda", whatsapp: n, senha: "senha-da-duda-123" }, HOJE);
    for (const jeito of [n, `55${n}`, `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`, n.slice(0, 2) + n.slice(3)]) {
      assert.equal((await L.entrarComSenha(jeito, "senha-da-duda-123"))?.nome, "Duda", jeito);
    }
    assert.equal(await L.entrarComSenha(n, "senha-errada-123"), null);
  });

  test("com convite: entra na hora com os dias grátis, e o convite vale uma vez só", async () => {
    const L = await libs();
    const codigo = await L.criarConvite("Eva", HOJE);
    const r = await L.cadastrar({ nome: "Eva", whatsapp: numero(), senha: "senha-da-eva-1234", convite: codigo }, HOJE);
    assert.equal(r.usuario!.acesso?.status, "teste");
    assert.equal(r.usuario!.acesso?.ate, "2027-01-14");
    // entrou sozinha: não vai para a lista de "liberada, falta avisar" de quem cuida do app
    assert.equal(r.usuario!.acesso?.liberadoEm, undefined);
    assert.equal(r.usuario!.acesso?.origem, "convite");
    const de_novo = await L.cadastrar({ nome: "Fred", whatsapp: numero(), senha: "senha-do-fred-123", convite: codigo }, HOJE);
    assert.equal(de_novo.usuario!.acesso?.status, "pagar");
  });

  test("convite vencido ou inventado não libera", async () => {
    const L = await libs();
    const codigo = await L.criarConvite("", "2026-11-01");
    assert.equal((await L.cadastrar({ nome: "Gil", whatsapp: numero(), senha: "senha-do-gil-1234", convite: codigo }, HOJE)).usuario!.acesso?.status, "pagar");
    assert.equal((await L.cadastrar({ nome: "Hugo", whatsapp: numero(), senha: "senha-do-hugo-123", convite: "inventado" }, HOJE)).usuario!.acesso?.status, "pagar");
  });

  test("modo fechado: sem convite não cria conta; modo automático: cria a conta, mas só usa depois de pagar (grátis é só com cupom)", async () => {
    const L = await libs();
    await L.mutateDe(L.ADMIN, (d: any) => { d.venda = { ...L.vendaDe(d), modo: "fechado" }; });
    assert.match((await L.cadastrar({ nome: "Iara", whatsapp: numero(), senha: "senha-da-iara-123" }, HOJE)).erro ?? "", /convite/);
    await L.mutateDe(L.ADMIN, (d: any) => { d.venda = { ...L.vendaDe(d), modo: "automatico", diasGratis: 7 }; });
    const r = await L.cadastrar({ nome: "Iara", whatsapp: numero(), senha: "senha-da-iara-123" }, HOJE);
    assert.equal(r.usuario!.acesso?.status, "pagar");
    assert.equal(r.usuario!.acesso?.ate, undefined);
    assert.equal(L.situacao(r.usuario!, HOJE), "vencido");
    assert.equal(L.resumoDoAcesso(r.usuario!, HOJE), "criou a conta, falta pagar");
    // o primeiro pagamento abre o acesso por 30 dias a partir de hoje
    await L.anotarPagamento(r.usuario!.id, 1, HOJE);
    const pago = (await L.listarUsuarios(true)).find((u: any) => u.id === r.usuario!.id)!;
    assert.equal(pago.acesso?.status, "ativa");
    assert.equal(pago.acesso?.ate, "2027-01-14");
    await L.mutateDe(L.ADMIN, (d: any) => { d.venda = { ...L.vendaDe(d), modo: "fila", diasGratis: 30 }; });
  });

  test("a fila tem teto: depois de 40 esperando, o cadastro pede para voltar depois", async () => {
    const L = await libs();
    const antes = (await L.listarUsuarios(true)).filter((u: any) => u.acesso?.status === "aguardando").length;
    await L.mutateDe(L.ADMIN, (d: any) => {
      for (let i = antes; i < L.MAX_NA_FILA; i++) d.usuarios.push({ id: `ufila${i}`, nome: "Fila", login: `5511800${String(10000 + i)}`, senha: { salt: "", hash: "" }, criadoEm: "", ativo: true, versao: 1, acesso: { status: "aguardando", desde: "", origem: "site" } });
    });
    // ninguém mais entra na fila: com cupom a pessoa entra na hora; sem cupom vai direto para o pagamento
    const fila = (await L.criarCupom(L.ADMIN, "Fila Teste")).codigo!;
    try {
      assert.equal((await L.cadastrar({ nome: "Juca", whatsapp: numero(), senha: "senha-do-juca-123", cupom: fila }, HOJE)).usuario!.acesso?.status, "teste");
      assert.equal((await L.cadastrar({ nome: "Juca", whatsapp: numero(), senha: "senha-do-juca-123" }, HOJE)).usuario!.acesso?.status, "pagar");
    } finally {
      await L.apagarCupom(fila);
      await L.mutateDe(L.ADMIN, (d: any) => { d.usuarios = d.usuarios.filter((u: any) => !u.id.startsWith("ufila")); });
    }
  });
});

describe("dias grátis, pagamento e prazo", () => {
  test("quem foi criado à mão continua sem prazo", async () => {
    const L = await libs();
    const r = await L.criarUsuario("Maria Teste", "mariateste", "senha-maria-12345");
    assert.equal(L.situacao(r.usuario!, "2030-01-01"), "liberado");
    assert.equal(await L.situacaoDe(L.ADMIN, "2030-01-01"), "liberado");
  });

  test("liberar dá os dias grátis; no último dia ainda vale, no seguinte vence", async () => {
    const L = await libs();
    const r = await L.cadastrar({ nome: "Kiko", whatsapp: numero(), senha: "senha-do-kiko-123" }, HOJE);
    await L.liberarComTeste(r.usuario!.id, HOJE);
    const u = (await L.listarUsuarios(true)).find((x: any) => x.id === r.usuario!.id)!;
    assert.equal(u.acesso!.ate, "2027-01-14");
    assert.equal(L.situacao(u, "2027-01-14"), "liberado");
    assert.equal(L.situacao(u, "2027-01-15"), "vencido");
    assert.equal(L.diasRestantes(u, "2027-01-11"), 3);
  });

  test("pagamento soma 30 dias no fim do período; atrasado, conta de hoje; tem 3 dias de tolerância", async () => {
    const L = await libs();
    const r = await L.cadastrar({ nome: "Lia", whatsapp: numero(), senha: "senha-da-lia-1234" }, HOJE);
    await L.liberarComTeste(r.usuario!.id, HOJE);
    await L.anotarPagamento(r.usuario!.id, 1, "2027-01-10");
    let u = (await L.listarUsuarios(true)).find((x: any) => x.id === r.usuario!.id)!;
    assert.equal(u.acesso!.status, "ativa");
    assert.equal(u.acesso!.ate, "2027-02-13");
    assert.equal(L.situacao(u, "2027-02-16"), "liberado");
    assert.equal(L.situacao(u, "2027-02-17"), "vencido");
    await L.anotarPagamento(r.usuario!.id, 1, "2027-03-01");
    u = (await L.listarUsuarios(true)).find((x: any) => x.id === r.usuario!.id)!;
    assert.equal(u.acesso!.ate, "2027-03-31");
  });

  test("virada de ano e fevereiro: 30 dias grátis a partir de 31/01 acabam em 02/03", async () => {
    const L = await libs();
    const r = await L.cadastrar({ nome: "Mel", whatsapp: numero(), senha: "senha-da-mel-1234" }, "2027-01-31");
    await L.liberarComTeste(r.usuario!.id, "2027-01-31");
    assert.equal((await L.listarUsuarios(true)).find((x: any) => x.id === r.usuario!.id)!.acesso!.ate, "2027-03-02");
  });

  test("quem não está liberado não anota nada pela conversa", async () => {
    const L = await libs();
    const { runText } = await import("../src/lib/commands");
    const r = await L.cadastrar({ nome: "Nina", whatsapp: numero(), senha: "senha-da-nina-123" }, HOJE);
    const resp = await L.comUsuario(r.usuario!.id, () => runText("gastei 50 no mercado", { source: "app", today: HOJE }));
    assert.equal(resp.changed, false);
    assert.match(resp.reply, /não está liberado/);
    assert.equal((await L.readDocDe(r.usuario!.id)).bills.length, 0);
    await L.darCortesia(r.usuario!.id);
    await L.listarUsuarios(true);
    const depois = await L.comUsuario(r.usuario!.id, () => runText("gastei 50 no mercado", { source: "app", today: HOJE }));
    assert.equal(depois.changed, true);
  });
});

describe("ligar o WhatsApp com o código", () => {
  async function liberada(nome: string) {
    const L = await libs();
    const n = numero();
    const r = await L.cadastrar({ nome, whatsapp: n, senha: "senha-de-teste-123" }, HOJE);
    await L.liberarComTeste(r.usuario!.id, HOJE);
    return { L, id: r.usuario!.id, zap: `55${n}` };
  }
  const AGORA = Date.parse("2026-12-15T15:00:00Z");

  test("código certo, do número do cadastro: liga (mesmo quando a Meta manda o número sem o 9)", async () => {
    const { L, id, zap } = await liberada("Olga");
    const codigo = (await L.codigoDoZap(id, AGORA))!;
    assert.match(codigo, /^\d{6}$/);
    assert.equal(await L.codigoDoZap(id, AGORA + 60_000), codigo);
    const sem9 = zap.slice(0, 4) + zap.slice(5);
    const u = await L.ligarZapPorCodigo(sem9, `Oi! Meu código é ${codigo}`, null, AGORA + 120_000, HOJE);
    assert.equal(u?.id, id);
    assert.equal(u?.whatsapp, sem9);
    assert.equal((await L.listarUsuarios(true)).find((x: any) => x.id === id)!.zapCodigo, undefined);
  });

  test("código certo vindo de outro número: não liga", async () => {
    const { L, id } = await liberada("Paulo");
    const codigo = (await L.codigoDoZap(id, AGORA))!;
    assert.equal(await L.ligarZapPorCodigo("5521900001234", `Meu código é ${codigo}`, null, AGORA, HOJE), null);
  });

  test("código errado, vencido ou sem código: não liga", async () => {
    const { L, id, zap } = await liberada("Quel");
    const codigo = (await L.codigoDoZap(id, AGORA))!;
    const errado = codigo === "123456" ? "654321" : "123456";
    assert.equal(await L.ligarZapPorCodigo(zap, `Meu código é ${errado}`, null, AGORA, HOJE), null);
    assert.equal(await L.ligarZapPorCodigo(zap, "oi, quero usar", null, AGORA, HOJE), null);
    assert.equal(await L.ligarZapPorCodigo(zap, `Meu código é ${codigo}`, null, AGORA + 25 * 3_600_000, HOJE), null);
  });

  test("o código à mostra no Início: vale o dia todo e o toque já abre a conversa com ele escrito", async () => {
    const { L, id, zap } = await liberada("Rita");
    const eu = async () => (await L.listarUsuarios(true)).find((x: any) => x.id === id)!;
    // sem o número do app cadastrado não há para onde mandar
    await L.mutateDe(L.ADMIN, (d: any) => { delete d.whatsapp.displayNumber; });
    assert.equal(await L.ligacaoDoZap(await eu()), null);
    await L.mutateDe(L.ADMIN, (d: any) => { d.whatsapp.displayNumber = "+55 11 0000-0000"; });
    const z = (await L.ligacaoDoZap(await eu()))!;
    assert.equal(z.link, `https://wa.me/551100000000?text=${encodeURIComponent(`Oi! Meu código é ${z.codigo}`)}`);
    assert.match(z.numero!, /^\(\d{2}\) \d{5}-\d{4}$/);
    assert.equal((await L.ligacaoDoZap(await eu()))!.codigo, z.codigo, "não troca a cada visita");
    // horas depois, a mensagem que o link escreve ainda liga
    const texto = decodeURIComponent(z.link.split("text=")[1]);
    assert.equal((await L.ligarZapPorCodigo(zap, texto, null, Date.now() + 22 * 3_600_000, HOJE))?.id, id);
    assert.equal(await L.ligacaoDoZap(await eu()), null, "já ligou: o cartão passa para os extratos");
  });

  test("quem ainda espera a liberação não liga o WhatsApp, mesmo com o código", async () => {
    const L = await libs();
    const n = numero();
    const r = await L.cadastrar({ nome: "Rui", whatsapp: n, senha: "senha-do-rui-1234" }, HOJE);
    const codigo = (await L.codigoDoZap(r.usuario!.id, AGORA))!;
    assert.equal(await L.ligarZapPorCodigo(`55${n}`, `Meu código é ${codigo}`, null, AGORA, HOJE), null);
  });

  test("trocar o número do cadastro: vale o novo, e não aceita o número de outra conta", async () => {
    const { L, id } = await liberada("Sara");
    const outra = await liberada("Tina");
    assert.match((await L.trocarZapPedido(id, outra.zap)) ?? "", /outra conta/);
    const novo = numero();
    assert.equal(await L.trocarZapPedido(id, novo), null);
    const codigo = (await L.codigoDoZap(id, AGORA))!;
    assert.equal((await L.ligarZapPorCodigo(`55${novo}`, codigo, null, AGORA, HOJE))?.id, id);
  });

  test("as mensagens da pessoa nova vão só para os dados dela", async () => {
    const { L, id, zap } = await liberada("Ugo");
    const codigo = (await L.codigoDoZap(id, AGORA))!;
    await L.ligarZapPorCodigo(zap, codigo, null, AGORA, HOJE);
    const { runText } = await import("../src/lib/commands");
    await L.listarUsuarios(true);
    await L.comUsuario(id, () => runText("gastei 37 no mercado", { source: "whatsapp", today: HOJE }));
    assert.equal((await L.readDocDe(id)).bills.length, 1);
    assert.equal((await L.readDocDe(L.ADMIN)).bills.length, 0);
  });
});

/** O código novo do link: seis letras e números, sem nome de ninguém. */
const CODIGO_SEM_NOME = /^[a-hjkmnp-z2-9]{6}$/;

describe("cupom de presente", () => {
  let lia = "";
  test("o link leva um código sem nome, e cada pessoa tem no máximo um cupom", async () => {
    const L = await libs();
    assert.equal(L.codigoDoCupom("Maria Clára "), "mariaclara");
    const r = await L.criarCupom(L.ADMIN, "Lia Presente");
    lia = r.codigo!;
    assert.match(lia, CODIGO_SEM_NOME);
    assert.ok(!lia.includes("lia"), "o nome de quem deu não vai no link");
    assert.ok((await L.criarCupom(L.ADMIN, "Outro Nome")).erro);
    assert.ok((await L.criarCupom("u-nao-existe", "Fulano")).erro);
    assert.ok((await L.criarCupom(L.ADMIN, " ")).erro);
  });

  test("quem entra pelo cupom entra na hora, com um mês grátis a partir de hoje, e o uso fica anotado", async () => {
    const L = await libs();
    const n = numero();
    // digitado em maiúsculas também vale
    const r = await L.cadastrar({ nome: "Bia Teste", whatsapp: n, senha: "senha-da-bia-123", cupom: lia.toUpperCase() }, HOJE);
    assert.ok(r.usuario, r.erro);
    assert.equal(r.usuario!.acesso?.status, "teste");
    assert.equal(r.usuario!.acesso?.origem, "cupom");
    assert.equal(r.usuario!.acesso?.ate, "2027-01-14");
    // entrou sozinha: não vai para a lista de "liberada, falta avisar" de quem cuida do app
    assert.equal(r.usuario!.acesso?.liberadoEm, undefined);
    assert.equal(L.situacao(r.usuario!, HOJE), "liberado");
    assert.equal(r.usuario!.cupom, lia);
    // quem trouxe fica gravado na conta dela
    assert.equal(r.usuario!.veioDe, L.ADMIN);
    // liberar de novo recomeça o mês a partir desse dia, mesmo com os dias grátis da casa menores
    await L.mutateDe(L.ADMIN, (d: any) => { d.venda = { ...L.vendaDe(d), diasGratis: 7 }; });
    await L.liberarComTeste(r.usuario!.id, "2026-12-18");
    await L.mutateDe(L.ADMIN, (d: any) => { d.venda = { ...L.vendaDe(d), diasGratis: 30 }; });
    const livre = (await L.listarUsuarios(true)).find((u: any) => u.id === r.usuario!.id)!;
    assert.equal(livre.acesso?.status, "teste");
    assert.equal(livre.acesso?.origem, "cupom");
    assert.equal(livre.acesso?.ate, "2027-01-17");
    const v = L.vendaDe(await L.readDocDe(L.ADMIN));
    assert.deepEqual(v.cupons!.find((c) => c.codigo === lia)!.usos.map((u) => u.id), [r.usuario!.id]);
  });

  test("cupom que não existe não libera e avisa, para a pessoa conferir", async () => {
    const L = await libs();
    const r = await L.cadastrar({ nome: "Caio Teste", whatsapp: numero(), senha: "senha-do-caio-123", cupom: "inventado" }, HOJE);
    assert.equal(r.usuario, undefined);
    assert.match(r.erro!, /cupom/);
  });

  test("cupom apagado para de valer, e o cupom cheio também", async () => {
    const L = await libs();
    await L.mutateDe(L.ADMIN, (d) => {
      const c = d.venda!.cupons!.find((x) => x.codigo === lia)!;
      c.usos = Array.from({ length: L.limiteDoCupom(c) }, (_, i) => ({ id: `x${i}`, em: "2026-12-15T12:00:00.000Z" }));
    });
    assert.equal(L.cupomVale(L.vendaDe(await L.readDocDe(L.ADMIN)), lia), null);
    await L.apagarCupom(lia);
    assert.equal((L.vendaDe(await L.readDocDe(L.ADMIN)).cupons ?? []).length, 0);
  });
});

describe("cupom de cada pessoa", () => {
  test("vale para 3 presentes: a quarta pessoa já não entra por ele", async () => {
    const L = await libs();
    const dona = (await L.cadastrar({ nome: "Duda Teste", whatsapp: numero(), senha: "senha-da-duda-123" }, HOJE)).usuario!;
    const duda = (await L.criarCupom(dona.id, "Duda Teste")).codigo!;
    assert.match(duda, CODIGO_SEM_NOME);
    for (let i = 0; i < 3; i++) {
      const r = await L.cadastrar({ nome: `Amiga ${i}`, whatsapp: numero(), senha: "senha-da-amiga-123", cupom: duda }, HOJE);
      assert.equal(r.usuario!.acesso?.status, "teste");
      assert.equal(r.usuario!.veioDe, dona.id);
    }
    const c = L.vendaDe(await L.readDocDe(L.ADMIN)).cupons!.find((x) => x.codigo === duda)!;
    assert.equal(L.vagasDoCupom(c), 0);
    const quarta = await L.cadastrar({ nome: "Quarta Teste", whatsapp: numero(), senha: "senha-da-quarta-123", cupom: duda }, HOJE);
    assert.equal(quarta.usuario, undefined);
    assert.match(quarta.erro!, /cupom/);
  });
});

describe("presente sem custo", () => {
  test("mesmo com o cupom do mês, a pessoa dá um presente sem custo; vale para uma pessoa e a conta nunca paga", async () => {
    const L = await libs();
    const dona = (await L.cadastrar({ nome: "Gabi Teste Souza", whatsapp: numero(), senha: "senha-da-gabi-123" }, HOJE)).usuario!;
    assert.match((await L.criarCupom(dona.id, "Gabi Teste")).codigo!, CODIGO_SEM_NOME);
    // sem "para quem" não cria
    assert.ok((await L.criarCupom(dona.id, "Gabi Teste", { semCusto: true, para: " " })).erro);
    const r = await L.criarCupom(dona.id, "Gabi Teste", { semCusto: true, para: "Pai" });
    assert.equal(r.erro, undefined);
    const pres = r.codigo!;
    assert.match(pres, CODIGO_SEM_NOME, "o presente sem custo novo também vai sem nome no link");
    // o cupom do mês continua sendo o dela nos Ajustes (o sem custo não conta como "já tem cupom")
    const v = L.vendaDe(await L.readDocDe(L.ADMIN));
    const presente = v.cupons!.find((c) => c.codigo === pres)!;
    assert.equal(presente.semCusto, true);
    assert.equal(presente.para, "Pai");
    assert.equal(L.limiteDoCupom(presente), 1);
    // aparece com o nome de quem deu
    assert.equal(L.cupomVale(v, pres, [{ id: dona.id, nome: dona.nome }])!.nome, "Gabi Teste");
    // quem entra por ele já entra liberado, sem prazo e sem pagar
    const pai = await L.cadastrar({ nome: "Pai Teste", whatsapp: numero(), senha: "senha-do-pai-123", cupom: pres }, HOJE);
    assert.ok(pai.usuario, pai.erro);
    assert.equal(pai.usuario!.acesso?.status, "cortesia");
    assert.equal(pai.usuario!.acesso?.ate, undefined);
    assert.equal(pai.usuario!.acesso?.origem, "cupom");
    assert.equal(pai.usuario!.cupom, pres);
    assert.equal(pai.usuario!.veioDe, dona.id);
    assert.equal(L.situacao(pai.usuario!, "2030-01-01"), "liberado");
    assert.equal(L.diasRestantes(pai.usuario!, HOJE), null);
    // a segunda pessoa já não entra por ele
    const outra = await L.cadastrar({ nome: "Outra Teste", whatsapp: numero(), senha: "senha-da-outra-123", cupom: pres }, HOJE);
    assert.equal(outra.usuario, undefined);
    assert.match(outra.erro!, /cupom/);
    // um segundo presente sem custo da mesma pessoa ganha outro link
    const outro = (await L.criarCupom(dona.id, "Gabi Teste", { semCusto: true, para: "Pai" })).codigo!;
    assert.match(outro, CODIGO_SEM_NOME);
    assert.notEqual(outro, pres);
  });
});

describe("primeiro pagamento espera a conferência", () => {
  test("quem criou a conta sem cupom paga, continua fechado, e só abre quando o pagamento é conferido", async () => {
    const L = await libs();
    const A = await import("../src/lib/asaas");
    const u = (await L.cadastrar({ nome: "Nova Teste", whatsapp: numero(), senha: "senha-da-nova-123" }, HOJE)).usuario!;
    await L.mutateDe(L.ADMIN, (d: any) => { d.venda = { ...L.vendaDe(d), cobrancas: [...(L.vendaDe(d).cobrancas ?? []), { id: "chk_conf_1", uid: u.id, plano: "mensal", valor: 29.9, criadoEm: new Date().toISOString() }, { id: "chk_conf_2", uid: u.id, plano: "mensal", valor: 29.9, criadoEm: new Date().toISOString() }] }; });
    const pago = await A.confirmarPagamento("chk_conf_1", HOJE);
    assert.deepEqual(pago, { nome: "Nova Teste", plano: "mensal", valor: 29.9, conferir: true });
    const ler = async () => (await L.listarUsuarios(true)).find((x: any) => x.id === u.id)!;
    let agora = await ler();
    assert.equal(agora.acesso?.status, "pagar");
    assert.deepEqual(agora.acesso?.pagou, { em: HOJE, meses: 1 });
    assert.equal(L.situacao(agora, HOJE), "vencido");
    assert.equal(L.resumoDoAcesso(agora, HOJE), "pagou, falta você conferir e liberar");
    // o mesmo aviso de novo não conta duas vezes
    assert.equal(await A.confirmarPagamento("chk_conf_1", HOJE), null);
    assert.equal(await A.cobrancaConhecida("chk_conf_1"), true);
    assert.equal(await A.cobrancaConhecida("chk_de_outro_lugar"), false);
    // devolvido antes da conferência: volta a faltar pagar, e não há o que liberar
    assert.equal(await A.desfazerPagamento("chk_conf_1", HOJE), true);
    agora = await ler();
    assert.equal(agora.acesso?.pagou, undefined);
    assert.equal(await L.liberarPagamentoConferido(u.id, HOJE), false);
    // paga de novo; conferido dois dias depois, os 30 dias contam da liberação
    await A.confirmarPagamento("chk_conf_2", HOJE);
    assert.equal(await L.liberarPagamentoConferido(u.id, "2026-12-17"), true);
    agora = await ler();
    assert.equal(agora.acesso?.status, "ativa");
    assert.equal(agora.acesso?.ate, "2027-01-16");
    assert.equal(agora.acesso?.pagou, undefined);
    assert.equal(L.situacao(agora, "2026-12-17"), "liberado");
    // liberar de novo não soma outro mês
    assert.equal(await L.liberarPagamentoConferido(u.id, "2026-12-17"), false);
  });
});

describe("painel de pessoas", () => {
  test("quem espera e quem vence primeiro ficam em cima; sem prazo fica por último", async () => {
    const L = await libs();
    const p = (nome: string, acesso?: unknown) => ({ nome, ativo: true, acesso }) as never as { nome: string; ativo: boolean; acesso?: import("../src/lib/store").Acesso };
    const lista = [
      p("semprazo"),
      p("emdia", { status: "ativa", ate: "2027-01-10", desde: "" }),
      p("perto", { status: "teste", ate: "2026-12-17", desde: "" }),
      p("atrasado", { status: "ativa", ate: "2026-12-13", desde: "" }),
      p("fila", { status: "aguardando", desde: "" }),
    ];
    assert.deepEqual(L.ordemDoPainel(lista, HOJE).map((x) => x.nome), ["fila", "atrasado", "perto", "emdia", "semprazo"]);
    assert.deepEqual(lista.map((x) => L.corDoAcesso(x, HOJE)), ["neutro", "verde", "amarelo", "vermelho", "amarelo"]);
    const n = L.numerosDoPainel(lista, HOJE, 29.9);
    // o atrasado ainda abre o app (3 dias de tolerância) e ainda conta como pagando
    assert.deepEqual(n, { ativas: 4, noGratis: 1, esperando: 1, pagando: 2, porMes: 59.8 });
  });
});

describe("pagamento pelo Asaas", () => {
  test("o anual sai com 30% de desconto e termina em 9; dá para escolher outro valor", async () => {
    const L = await libs();
    assert.equal(L.precoAnualDe({ preco: 29.9 }), 249);
    assert.equal(L.precoAnualDe({ preco: 29.9, precoAnual: 199 }), 199);
  });

  test("sem chave não abre pagamento; com chave abre, guarda a cobrança e o aviso libera uma vez só", async () => {
    const L = await libs();
    const A = await import("../src/lib/asaas");
    const u = (await L.cadastrar({ nome: "Paga Teste", whatsapp: numero(), senha: "senha-da-paga-123", cupom: null }, HOJE)).usuario!;
    await L.liberarComTeste(u.id, HOJE);
    assert.ok((await A.abrirPagamento(u.id, "anual", "https://exemplo.test")).erro);

    const token = await A.guardarChaveAsaas("chave-inventada-para-o-teste-0001");
    assert.equal(await A.avisoEhDoAsaas(token), true);
    assert.equal(await A.avisoEhDoAsaas("outro-segredo"), false);
    assert.equal(await A.avisoEhDoAsaas(null), false);

    const pedidos: { url: string; corpo: Record<string, unknown>; chave: string | null }[] = [];
    const antes = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      const corpo = JSON.parse(String(init.body));
      pedidos.push({ url, corpo, chave: new Headers(init.headers).get("access_token") });
      // a conta do teste não aceita parcelado: a segunda tentativa (à vista) passa
      if ((corpo.chargeTypes as string[]).includes("INSTALLMENT")) return new Response(JSON.stringify({ errors: [{ description: "parcelamento indisponível" }] }), { status: 400 });
      return new Response(JSON.stringify({ id: "chk_teste_1" }), { status: 200 });
    }) as never;
    try {
      const r = await A.abrirPagamento(u.id, "anual", "https://exemplo.test");
      assert.equal(r.link, "https://asaas.com/checkoutSession/show?id=chk_teste_1");
    } finally {
      globalThis.fetch = antes;
    }
    assert.equal(pedidos.length, 2);
    assert.equal(pedidos[1].url, "https://api.asaas.com/v3/checkouts");
    assert.equal(pedidos[1].chave, "chave-inventada-para-o-teste-0001");
    assert.equal((pedidos[1].corpo.items as { value: number }[])[0].value, 249);
    // nada da pessoa vai para o Asaas: nem nome, nem número
    assert.ok(!JSON.stringify(pedidos[1].corpo).includes("Paga") && !JSON.stringify(pedidos[1].corpo).includes(u.login));

    assert.equal(await A.confirmarPagamento("chk_de_outro_lugar", HOJE), null);
    const pago = await A.confirmarPagamento("chk_teste_1", HOJE);
    assert.deepEqual(pago, { nome: "Paga Teste", plano: "anual", valor: 249, conferir: false });
    const depois = (await L.listarUsuarios(true)).find((x) => x.id === u.id)!;
    assert.equal(depois.acesso?.status, "ativa");
    // o ano pago começa depois dos 30 dias grátis: 14/01/2027 + 365
    assert.equal(depois.acesso?.ate, "2028-01-14");
    // o Asaas pode avisar duas vezes: a segunda não soma outro ano
    assert.equal(await A.confirmarPagamento("chk_teste_1", HOJE), null);
    assert.equal((await L.listarUsuarios(true)).find((x) => x.id === u.id)!.acesso?.ate, "2028-01-14");
  });
});

describe("quem não está liberado não grava nem gasta", () => {
  test("conta que ainda não pagou não grava nos próprios dados; depois de pagar, grava", async () => {
    const L = await libs();
    await L.mutateDe(L.ADMIN, (d: any) => { d.venda = { ...L.vendaDe(d), modo: "automatico" }; });
    const u = (await L.cadastrar({ nome: "Trava Teste", whatsapp: numero(), senha: "senha-da-trava-123" }, HOJE)).usuario!;
    await L.mutateDe(L.ADMIN, (d: any) => { d.venda = { ...L.vendaDe(d), modo: "fila" }; });
    assert.equal(u.acesso?.status, "pagar");
    await assert.rejects(() => L.comUsuario(u.id, () => L.mutate((d: any) => { d.apelido = "x"; })), /não está liberado/);
    await L.anotarPagamento(u.id, 1);
    await L.comUsuario(u.id, () => L.mutate((d: any) => { d.apelido = "Trava"; }));
    assert.equal((await L.readDocDe(u.id)).apelido, "Trava");
  });

  test("cobrança aberta há pouco não some, mesmo com centenas de outras depois", async () => {
    const L = await libs();
    const A = await import("../src/lib/asaas");
    await A.guardarChaveAsaas("chave-inventada-para-o-teste-0002");
    const u = (await L.cadastrar({ nome: "Fila Longa", whatsapp: numero(), senha: "senha-da-fila-123", cupom: null }, HOJE)).usuario!;
    await L.liberarComTeste(u.id, HOJE);
    const antes = globalThis.fetch;
    let n = 0;
    globalThis.fetch = (async () => new Response(JSON.stringify({ id: `chk_muitas_${n++}` }), { status: 200 })) as never;
    try {
      await A.abrirPagamento(u.id, "mensal", "https://exemplo.test");
      await L.mutateDe(L.ADMIN, (d: any) => {
        const agora = new Date().toISOString();
        for (let i = 0; i < 400; i++) d.venda.cobrancas.push({ id: `outra_${i}`, uid: "x", plano: "mensal", valor: 29.9, criadoEm: agora });
        // uma aberta de 5 dias atrás e esquecida: essa pode sair
        d.venda.cobrancas.unshift({ id: "velha", uid: "x", plano: "mensal", valor: 29.9, criadoEm: new Date(Date.now() - 5 * 86_400_000).toISOString() });
      });
      await A.abrirPagamento(u.id, "mensal", "https://exemplo.test");
    } finally {
      globalThis.fetch = antes;
    }
    const cob = L.vendaDe(await L.readDocDe(L.ADMIN)).cobrancas!;
    assert.ok(cob.some((c) => c.id === "chk_muitas_0"));
    assert.ok(!cob.some((c) => c.id === "velha"));
    assert.ok(await A.confirmarPagamento("chk_muitas_0"));
  });
});

describe("avisos de vencimento e limpeza", () => {
  test("avisa 3 dias antes, no dia e no fim da tolerância de quem paga", async () => {
    const L = await libs();
    const teste = (ate: string) => ({ acesso: { status: "teste" as const, ate, desde: "2026-11-01T00:00:00Z", origem: "site" as const } });
    const paga = (ate: string) => ({ acesso: { status: "ativa" as const, ate, desde: "2026-11-01T00:00:00Z", origem: "site" as const } });
    assert.match(L.avisoDeVencimento(teste("2026-12-18"), HOJE)!.titulo, /dias grátis acabam em 3 dias/);
    assert.match(L.avisoDeVencimento(paga(HOJE), HOJE)!.titulo, /plano acaba hoje/);
    assert.equal(L.avisoDeVencimento(paga("2026-12-20"), HOJE), null);
    assert.match(L.avisoDeVencimento(paga("2026-12-12"), HOJE)!.titulo, /Último dia/);
    // grátis não tem tolerância: venceu, não avisa mais
    assert.equal(L.avisoDeVencimento(teste("2026-12-12"), HOJE), null);
    assert.equal(L.avisoDeVencimento({}, HOJE), null);
  });

  test("conta sem pagamento sai só depois de 30 dias, e só se nunca pagou nem ligou o WhatsApp", async () => {
    const L = await libs();
    const p = (id: string, desde: string, extra: object = {}) => ({ id, acesso: { status: "pagar" as const, desde, origem: "site" as const }, ...extra });
    const lista = [p("velha", "2026-11-01T10:00:00Z"), p("nova", "2026-12-01T10:00:00Z"), p("ligada", "2026-10-01T10:00:00Z", { whatsapp: "5511900000000" }),
      { id: "paga", acesso: { status: "ativa" as const, ate: "2027-01-01", desde: "2026-10-01T10:00:00Z", origem: "site" as const } }];
    assert.deepEqual(L.contasAbandonadas(lista, HOJE).map((u) => u.id), ["velha"]);
  });

  test("o zero da operadora na frente do DDD não atrapalha o cadastro", async () => {
    const { normalizeBR } = await import("../src/lib/whatsapp");
    assert.equal(normalizeBR("081 99999-0000"), "5581999990000");
    assert.equal(normalizeBR("+55 (81) 99999-0000"), "5581999990000");
  });
});

describe("auditoria de 16/12", () => {
  test("a limpeza de 30 dias não apaga quem já pagou e espera a conferência", async () => {
    const L = await libs();
    const base = { whatsapp: undefined };
    const lista = [
      { id: "pagou", ...base, acesso: { status: "pagar" as const, desde: "2026-10-01T10:00:00.000Z", origem: "site" as const, pagou: { em: HOJE, meses: 12 } } },
      { id: "nunca", ...base, acesso: { status: "pagar" as const, desde: "2026-10-01T10:00:00.000Z", origem: "site" as const } },
    ];
    assert.deepEqual(L.contasAbandonadas(lista, HOJE).map((u) => u.id), ["nunca"]);
  });
});

test("o presente leva o nome da dona do cupom, mesmo se foi criado com o nome de outra pessoa", async () => {
  const { nomeDoPresente, cupomVale } = await import("../src/lib/acesso");
  const pessoas = [{ id: "u1", nome: "Maria Clara Souza" }, { id: "u2", nome: "Bruno Lima" }];
  const c = (de: string, nome: string, codigo = "x") => ({ codigo, de, nome, criadoEm: "2026-12-01T12:00:00.000Z", usos: [] });
  assert.equal(nomeDoPresente(c("u1", "Lucas"), pessoas), "Maria Clara", "criado por engano com o nome de quem cuida do app");
  assert.equal(nomeDoPresente(c("u1", "Maria Clara"), pessoas), "Maria Clara");
  assert.equal(nomeDoPresente(c("u1", "Maria"), pessoas), "Maria", "só o primeiro nome: fica como foi escrito");
  assert.equal(nomeDoPresente(c("u1", "Mari"), pessoas), "Mari", "apelido que começa igual: fica");
  assert.equal(nomeDoPresente(c("u2", "Bruninho"), pessoas), "Bruno Lima");
  assert.equal(nomeDoPresente(c("admin", "Lucas"), pessoas), "Lucas", "o de quem cuida do app não muda");
  assert.equal(nomeDoPresente(c("u9", "Lucas"), pessoas), "Lucas", "dona não encontrada: fica o que está escrito");
  const v = { cupons: [c("u1", "Lucas", "lucas2")] } as never;
  assert.equal(cupomVale(v, "lucas2", pessoas)?.nome, "Maria Clara", "o link já enviado passa a mostrar o nome dela");
  assert.equal(cupomVale(v, "lucas2")?.nome, "Lucas", "sem a lista das pessoas nada muda no que está guardado");
});

test("conta criada pelo site nasce com a pergunta de como a pessoa recebe pendente", async () => {
  const { cadastrar } = await import("../src/lib/usuarios");
  const { mutateDe, ADMIN } = await import("../src/lib/store");
  await mutateDe(ADMIN, (d) => {
    d.venda = { ...(d.venda ?? {}), cupons: [...(d.venda?.cupons ?? []), { codigo: "perguntateste", de: ADMIN, nome: "Teste", criadoEm: "2026-12-01T12:00:00.000Z", usos: [] }] } as never;
  });
  const r = await cadastrar({ nome: "Heitor Pergunta", whatsapp: "81 98888-1234", senha: "senha-forte-123", cupom: "perguntateste" } as never);
  assert.ok(r.usuario, r.erro);
  assert.equal(r.usuario!.perguntarRenda, true);
});

test("quem acabou de ser liberado não fica barrado pela lista guardada", async () => {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { mutateDe, ADMIN, listarUsuarios } = await import("../src/lib/store");
  const { situacaoDe } = await import("../src/lib/acesso");
  const r = await criarUsuario("Rui", "ruiteste", "senha-do-rui");
  assert.ok(r.usuario, r.erro);
  const id = r.usuario!.id;
  await mutateDe(ADMIN, (d) => { d.usuarios!.find((u) => u.id === id)!.acesso = { desde: "2026-12-01T12:00:00.000Z", origem: "site", status: "pagar" }; });
  await listarUsuarios(true); // a lista guardada diz "falta pagar"
  assert.equal(await situacaoDe(id, "2026-12-17"), "vencido");
  await mutateDe(ADMIN, (d) => { d.usuarios!.find((u) => u.id === id)!.acesso = { desde: "2026-12-01T12:00:00.000Z", origem: "site", status: "cortesia" }; });
  assert.equal(await situacaoDe(id, "2026-12-17"), "liberado", "vale a lista de agora");
});
