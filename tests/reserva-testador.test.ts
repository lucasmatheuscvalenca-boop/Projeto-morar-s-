// Quando ninguém mais lê a mensagem, a leitura do próprio app assume. Na dúvida ela pergunta: não grava dinheiro errado.
// Cada teste é uma frase que gravava errado (achadas pelo testador em 26/12).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reserva-testador-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;
globalThis.fetch = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;

// um sábado
const HOJE = "2026-12-12";
const limpo = (s: unknown) => String(s).replace(/ /g, " ").replace(/\*/g, "");
const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia, ordem: id });

type Fala = { reply: string; botoes: { titulo: string; texto: string }[] };
type F = {
  diz: (t: string) => Promise<Fala>;
  /** toca o botão da última resposta */
  toca: (titulo: string) => Promise<Fala>;
  gastos: () => Promise<[string, number, boolean][]>;
  ganhos: () => Promise<[string, number][]>;
};
let n = 0;
/** Pessoa inventada: salário de R$ 2.800,00 (já caiu), aluguel de R$ 1.300,00 e luz de R$ 180,00, as duas em aberto. */
async function comPessoa<R>(fn: (f: F) => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `testador${n}`, `senha-testador-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [conta(10, "Aluguel", 1300, 10), conta(11, "Luz", 180, 20)];
      d.nextId = 50;
    });
    let ultima: Fala = { reply: "", botoes: [] };
    const diz = async (t: string) => {
      const x: any = await runText(t, { source: "whatsapp", today: HOJE, hora: 12 });
      return (ultima = { reply: limpo(x.reply), botoes: x.botoes ?? [] });
    };
    return fn({
      diz,
      toca: async (titulo) => {
        const b = ultima.botoes.find((x) => x.titulo === titulo);
        assert.ok(b, `faltou o botão ${titulo} em: ${JSON.stringify(ultima)}`);
        return diz(b.texto);
      },
      gastos: async () => (await readDoc()).bills.map((b) => [b.conta, b.valor, b.pago] as [string, number, boolean]),
      ganhos: async () => (await readDoc()).incomes.filter((i) => !i.auto).map((i) => [i.descricao, i.ganhoManual ?? 0] as [string, number]),
    });
  });
}
const SALARIO: [string, number] = ["Salário", 2800];
const ler = async (t: string) => (await import("../src/lib/parser")).parseMessage(t, HOJE) as any[];
const kinds = async (t: string) => (await ler(t)).map((i) => i.kind);

test("4. a pensão que a ex paga todo mês é um ganho novo: o salário não muda", async () => {
  await comPessoa(async ({ diz, toca, ganhos }) => {
    await diz("minha ex me paga 400 de pensão");
    await toca("Vem todo mês");
    assert.deepEqual(await ganhos(), [SALARIO, ["Pensão", 400]]);
  });
  await comPessoa(async ({ diz, toca, ganhos }) => {
    await diz("o João me paga 400 todo mes");
    await toca("Vem todo mês");
    assert.deepEqual(await ganhos(), [SALARIO, ["João", 400]]);
  });
});

test("4. \"me manda o resumo e anota aí 12 de café\": anota o café e manda o resumo", async () => {
  await comPessoa(async ({ diz, gastos, ganhos }) => {
    const r = await diz("me manda o resumo e anota ai 12 reais de cafe");
    assert.deepEqual(await gastos(), [["Cafe", 12, true]]);
    assert.deepEqual(await ganhos(), [SALARIO]);
    assert.match(r.reply, /Entra: R\$ 2\.800,00/);
  });
});

test("5. quem vai pagar é outra pessoa: é dinheiro a receber, com o nome e o dia", async () => {
  for (const [frase, nome, valor, dia] of [
    ["fiz um serviço de pedreiro pro seu Jorge ele vai pagar oitocentos sexta que vem", "Seu Jorge", 800, 18],
    ["fiz um serviço de pedreiro pro seu Jorge, ele vai pagar 800 sexta que vem", "Seu Jorge", 800, 18],
    ["o João vai me pagar 300 sexta", "João", 300, 18],
    ["a Ana ficou de me passar 80 amanhã", "Ana", 80, 13],
    ["vendi a bicicleta pro Pedro e ele vai pagar 500 dia 20", "Pedro", 500, 20],
    ["vou receber 800 sexta que vem", "Ganho a receber", 800, 18],
    ["vou receber 800 do Pedro amanhã", "Pedro", 800, 13],
  ] as const) {
    const [i, ...mais] = await ler(frase);
    assert.deepEqual([i.kind, i.descricao.toLowerCase(), i.valor, i.dia, i.parcelas, mais.length], ["ganhoFixo", nome.toLowerCase(), valor, dia, 1, 0], frase);
  }
  // os dois são para receber (o segundo virava uma conta de todo mês); o aluguel do fim da lista continua conta
  assert.deepEqual((await ler("vou receber 300 da Ana e 200 do Bruno sexta")).map((i) => [i.kind, i.descricao, i.valor]), [["ganhoFixo", "Ana", 300], ["ganhoFixo", "Bruno", 200]]);
  assert.deepEqual(await kinds("vou receber 13o 2500 dia 20 e aluguel 900 dia 5"), ["ganhoFixo", "contaFixa"]);
  // o mês que vem é o mês que vem
  assert.deepEqual((({ dia, aPartirDe }) => ({ dia, aPartirDe }))((await ler("o Pedro vai me pagar 500 dia 5"))[0]), { dia: 5, aPartirDe: "2027-01" });
  await comPessoa(async ({ diz, gastos, ganhos }) => {
    const r = await diz("fiz um servico de pedreiro pro seu jorge ele vai pagar oitocentos sexta que vem");
    assert.match(r.reply, /Ganho a receber \(só uma vez\): Seu jorge · R\$ 800,00 · dia 18/);
    assert.deepEqual([await gastos(), await ganhos()], [[], [SALARIO, ["Seu jorge", 800]]]);
  });
});

test("5. sem dizer a quem, pergunta; e o que é a pessoa que paga continua previsto", async () => {
  await comPessoa(async ({ diz, toca, gastos, ganhos }) => {
    const r = await diz("seu Jorge vai pagar 800 sexta");
    assert.match(r.reply, /vão entrar para você, ou é você que paga\?/);
    assert.deepEqual([await gastos(), await ganhos()], [[], [SALARIO]]);
    await toca("Vão entrar para mim");
    assert.deepEqual([await gastos(), await ganhos()], [[], [SALARIO, ["Seu Jorge", 800]]]);
  });
  await comPessoa(async ({ diz, toca, gastos, ganhos }) => {
    await diz("meu marido vai pagar 500 da escola amanhã");
    await toca("Eu que pago");
    assert.deepEqual([await gastos(), await ganhos()], [[["Escola", 500, false]], [SALARIO]]);
  });
  for (const t of ["vou pagar 300 pro joao sexta", "quarta vou gastar 200 no mercado", "a gente vai pagar 300 sexta"]) assert.deepEqual(await kinds(t), ["gastoPrevisto"], t);
  assert.deepEqual(await kinds("emprestei 200 pra ana, ela vai me pagar dia 20"), ["emprestimo"]);
  assert.deepEqual(await kinds("a ana me deve 200, vai pagar dia 20"), ["emprestimo"]);
  assert.deepEqual(await kinds("o joao nao vai me pagar 300"), ["desconhecido"]);
});

test("6. cobrar alguém nunca é um gasto", async () => {
  for (const t of ["cobra a Ana aí uns 120 da pizza", "cobra a Ana 120 da pizza"]) await comPessoa(async ({ diz, gastos }) => {
    assert.match((await diz(t)).reply, /Cobrança pronta: R\$ 120,00 para Ana\./, t);
    assert.deepEqual(await gastos(), [], t);
  });
  await comPessoa(async ({ diz, toca, gastos }) => {
    const r = await diz("cobra o Bruno 50 e a Ana 30");
    assert.deepEqual(r.botoes.map((b) => b.titulo), ["Bruno, R$ 50", "Ana, R$ 30"]);
    assert.match((await toca("Ana, R$ 30")).reply, /Cobrança pronta: R\$ 30,00 para Ana\./);
    assert.deepEqual(await gastos(), []);
  });
  const { motivoDaCobranca, textoDaCobranca } = await import("../src/lib/cobrar");
  assert.equal(motivoDaCobranca("cobra a Ana aí uns 120 da pizza"), "da pizza");
  assert.equal(motivoDaCobranca("cobra uns 120 da Ana"), null);
  // a pizza não é um empréstimo: a mensagem para mandar diz do que é
  assert.match(limpo(textoDaCobranca({ para: "Ana", valor: 120, motivo: "emprestimo", codigo: null, de: "da pizza" })), /lembrar dos R\$ 120,00 da pizza\./);
  assert.deepEqual(await kinds("cobrei 50 do joao"), ["desconhecido"]);
});

test("7. o número que vem depois de \"minha comissão caiu\" é o que entrou", async () => {
  for (const [frase, nome] of [["minha comissao caiu", "Comissao"], ["recebi hoje a comissao", "Comissao"], ["recebi do pedro", "Pedro"], ["e ai td bem? minha comissao caiu", "Comissao"]] as const) await comPessoa(async ({ diz, gastos, ganhos }) => {
    assert.match((await diz(frase)).reply, /quanto foi\? Pode mandar só o valor/, frase);
    await diz("740");
    assert.deepEqual([await gastos(), await ganhos()], [[], [SALARIO, [nome, 740]]], frase);
  });
  // o "?" do cumprimento não faz da frase uma pergunta, e o "e veio" não é do nome
  await comPessoa(async ({ diz, ganhos }) => {
    await diz("e ai td bem? recebi hoje a comissao, veio 740");
    assert.deepEqual((await ganhos())[1].map((x) => String(x).toLowerCase()), ["comissao", "740"]);
  });
});

test("7. \"cobra o João\" e depois \"50\": é o valor da cobrança", async () => {
  await comPessoa(async ({ diz, gastos }) => {
    await diz("cobra o João");
    assert.match((await diz("50")).reply, /Cobrança pronta: R\$ 50,00 para João\./);
    assert.deepEqual(await gastos(), []);
  });
});

test("8. \"foi 38 e 90 e um pão 6\": os 90 são os centavos", async () => {
  const valores = async (t: string) => (await ler(t)).map((i) => [i.descricao, i.valor]);
  assert.deepEqual(await valores("comprei os remedio da pressao foi 38 e 90 e um pao 6 reais"), [["Remedio da pressao", 38.9], ["Pao", 6]]);
  assert.deepEqual(await valores("padaria 14 e 50, uber 20"), [["Padaria", 14.5], ["Uber", 20]]);
  assert.deepEqual(await valores("gastei 45 e 90 no mercado e 20 no uber"), [["Mercado", 45.9], ["Uber", 20]]);
  // lista de valores e gastos com nome continuam separados
  assert.deepEqual((await valores("foi 20 e 30 e 40")).map((x) => x[1]), [20, 30, 40]);
  assert.deepEqual(await valores("mercado 45, uber 20 e 30 no lanche"), [["Mercado", 45], ["Uber", 20], ["Lanche", 30]]);
  assert.deepEqual(await valores("almoço 32 e café 7 e uber 20"), [["Almoço", 32], ["Café", 7], ["Uber", 20]]);
});

test("9. \"errado era 41\" corrige o que acabou de ser anotado", async () => {
  for (const t of ["errado era 41", "errado, foi 41", "ta errado, era 41", "errado padaria 41", "nao foi 41"]) await comPessoa(async ({ diz, gastos }) => {
    await diz("padaria 14");
    await diz(t);
    assert.deepEqual(await gastos(), [["Padaria", 41, true]], t);
  });
});

test("10. o gasto que não aconteceu não é anotado", async () => {
  for (const t of ["nao gastei 50 no mercado", "não gastei 55", "não comprei o tênis de 200", "gastaria 50 no mercado", "ia gastar 50 no mercado", "deixei de gastar 50", "talvez mercado 50", "se eu gastar 50 no mercado", "não vou gastar 50 no mercado", "não paguei a luz 210", "devolvi o mercado 50"]) await comPessoa(async ({ diz, gastos, ganhos }) => {
    await diz(t);
    assert.deepEqual([await gastos(), await ganhos()], [[], [SALARIO]], t);
  });
  // o que voltou não é ganho nem gasto novo: a pessoa diz com um toque
  await comPessoa(async ({ diz, toca, ganhos }) => {
    assert.match((await diz("devolvi o mercado 50")).reply, /voltaram para você\?/);
    await toca("Voltaram para mim");
    assert.deepEqual(await ganhos(), [SALARIO, ["Estorno (Mercado)", 50]]);
  });
  // e o que aconteceu continua sendo anotado
  const um = async (t: string) => (({ kind, descricao, valor }) => [kind, descricao, valor])((await ler(t))[0]);
  assert.deepEqual(await um("não comprei o casaco, comprei uma bolsa de 200"), ["gasto", "Bolsa", 200]);
  assert.deepEqual(await um("ia gastar 100 mas gastei 60 no mercado"), ["gasto", "Mercado", 60]);
  assert.deepEqual((await ler("gastei 30 na padaria, não gastei 50 no mercado")).map((i) => [i.descricao, i.valor]), [["Padaria", 30]]);
  assert.deepEqual((await kinds("devolvi 50 pro joao")), ["gasto"]);
});

test("12. pedir demissão não é uma compra, e o acerto não vira gasto", async () => {
  await comPessoa(async ({ diz, gastos }) => {
    const r = await diz("pedi demissao hj");
    assert.doesNotMatch(r.reply, /Quanto foi/);
    assert.match(r.reply, /^Entendi\. Vamos por partes/);
    assert.match((await diz("800")).reply, /saíram do seu bolso ou entraram/);
    assert.deepEqual(await gastos(), []);
  });
  await comPessoa(async ({ diz }) => { assert.doesNotMatch((await diz("pedi aumento")).reply, /Quanto foi/); });
  // o que se compra continua perguntando o valor
  await comPessoa(async ({ diz, gastos }) => {
    assert.match((await diz("pedi uma pizza")).reply, /Quanto foi/);
    await diz("60");
    assert.deepEqual(await gastos(), [["Pizza", 60, true]]);
  });
});

test("12. \"não\" logo depois de anotar pergunta se é para desfazer", async () => {
  await comPessoa(async ({ diz, gastos }) => {
    await diz("padaria 14");
    assert.match((await diz("não")).reply, /Desfaço o que acabei de anotar\?/);
    assert.deepEqual(await gastos(), [["Padaria", 14, true]]);
    await diz("sim");
    assert.deepEqual(await gastos(), []);
  });
  await comPessoa(async ({ diz, toca, gastos }) => {
    await diz("padaria 14");
    await diz("não");
    await toca("Deixar como está");
    assert.deepEqual(await gastos(), [["Padaria", 14, true]]);
  });
  // sem nada anotado antes, é só um "não"
  await comPessoa(async ({ diz }) => { assert.match((await diz("não")).reply, /^Tudo bem/); });
});

test("12. depois do \"Quanto foi?\", o nome não se perde", async () => {
  await comPessoa(async ({ diz, gastos }) => {
    await diz("gastei no açougue");
    await diz("60 no pix");
    assert.deepEqual(await gastos(), [["Açougue", 60, true]]);
  });
  await comPessoa(async ({ diz, gastos }) => {
    await diz("gastei no açougue");
    assert.match((await diz("60 no cartao")).reply, /Açougue .*no cartão/);
    assert.deepEqual((await gastos()).map(([c, v]) => [c, v]), [["Açougue", 60]]);
  });
  await comPessoa(async ({ diz, gastos }) => {
    await diz("gastei no açougue");
    await diz("ah foi 32 e teve padaria 8");
    assert.deepEqual(await gastos(), [["Açougue", 32, true], ["Padaria", 8, true]]);
  });
});

test("13. sem gás anotado, a resposta não é o aluguel; e gás não é gasolina", async () => {
  await comPessoa(async ({ diz }) => {
    // com o aluguel pago, a pergunta respondia "Casa R$ 1.300,00"
    await diz("paguei o aluguel");
    for (const t of ["quanto que eu gastei de gas esse ano", "quanto gastei de gas esse mes"]) {
      const r = await diz(t);
      assert.match(r.reply, /Não achei/, t);
      assert.doesNotMatch(r.reply, /R\$/, t);
    }
    await diz("gasolina 100");
    assert.match((await diz("quanto que eu gastei de gas esse ano")).reply, /Não achei/);
    await diz("gas 110");
    assert.match((await diz("quanto que eu gastei de gas esse ano")).reply, /R\$ 110,00/);
  });
});

test("13. \"quanto já gastei\" conta o que saiu, e diz à parte o que está em aberto", async () => {
  await comPessoa(async ({ diz }) => {
    assert.match((await diz("quanto eu ja gastei esse mes?")).reply, /Você gastou R\$ 0,00 em dezembro\. Com as contas em aberto \(R\$ 1\.480,00\), o mês fica em R\$ 1\.480,00\./);
    await diz("mercado 80");
    await diz("paguei a luz");
    assert.match((await diz("quanto eu ja gastei esse mes?")).reply, /Você gastou R\$ 260,00 em dezembro\. Com as contas em aberto \(R\$ 1\.300,00\), o mês fica em R\$ 1\.560,00\./);
    await diz("paguei o aluguel");
    assert.match((await diz("quanto eu ja gastei esse mes?")).reply, /Você gastou R\$ 1\.560,00 em dezembro\.\n/);
  });
});

test("14. o nome de quem deve e o da conta saem limpos", async () => {
  const { pedidoDeCobranca } = await import("../src/lib/cobrar");
  assert.equal(pedidoDeCobranca("cobra o rafael q ele ta me enrolando"), "rafael");
  assert.equal(pedidoDeCobranca("cobra o joao que me deve"), "joao");
  assert.equal(pedidoDeCobranca("cobra a Maria Clara por favor"), "maria clara");
  assert.equal((await ler("a conta de agua veio 78 mas so vou pagar dia 20"))[0].descricao, "Conta de agua");
  const [i] = await ler("a luz veio 210 mas só vence dia 20");
  assert.deepEqual([i.kind, i.conta, i.data], ["contaAvulsa", "Luz", "2026-12-20"]);
});
