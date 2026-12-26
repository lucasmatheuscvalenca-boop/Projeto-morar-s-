// O banqueiro que conversa: quem lê é o Claude (aqui, de mentira), com os números da pessoa; o app confere cada número da
// resposta, guarda o que ela contou, combina de perguntar depois e nunca fica sem resposta. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "viva-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;

const HOJE = "2026-12-14"; // segunda
const AGORA = new Date("2026-12-14T15:00:00Z");
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada> | { status: number };
/** o Claude de mentira: responde o que o teste mandar, um pedido de cada vez, e guarda o que recebeu */
async function comClaude<R>(saidas: Saida[], fn: (pedidos: any[]) => Promise<R>): Promise<R> {
  const original = globalThis.fetch;
  const pedidos: any[] = [];
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    pedidos.push(JSON.parse(String(init?.body ?? "{}")));
    const s = saidas[Math.min(pedidos.length - 1, saidas.length - 1)] as any;
    if (s.status) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: s.status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: pedidos[pedidos.length - 1].model, content: [{ type: "text", text: JSON.stringify({ ...nada, ...s }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = original; }
}
// fora do Claude de mentira, nada sai para a internet
globalThis.fetch = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
let n = 0;
async function comPessoa<R>(fn: (f: { manda: (t: string, agora?: Date) => Promise<any>; ler: () => Promise<any> }) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `viva${n}`, `senha-viva-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.nextId = 50;
      extra?.(d);
    });
    let k = 0;
    return fn({ manda: (t, agora) => runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: agora ?? new Date(AGORA.getTime() + ++k * 60_000) }), ler: readDoc });
  });
}
const limpo = (r: any) => String(r.reply).replace(/ /g, " ");

test("pergunta solta: responde com os números da pessoa, sem anotar nada, e manda o quadro junto", async () => {
  await comPessoa(async ({ manda, ler }) => comClaude([{ resposta: "Você tem R$ 1.960,00 livres até o fim do mês. Dá para respirar." }], async (pedidos) => {
    const r = await manda("esse mês tá puxado pra mim, viu");
    assert.match(limpo(r), /R\$ 1\.960,00 livres até o fim do mês\. Dá/);
    assert.equal(r.changed, false);
    const sistema = JSON.stringify(pedidos[0].system);
    assert.match(sistema, /QUADRO/); assert.match(sistema, /2\.800,00/);
    assert.equal((await ler()).bills.length, 0);
  }));
});

test("número inventado não passa: a resposta vira uma do próprio app", async () => {
  await comPessoa(async ({ manda }) => comClaude([{ resposta: "Você tem R$ 9.999,00 guardados, pode gastar tranquilo." }], async () => {
    const r = await manda("esse mês tá puxado pra mim, viu");
    assert.doesNotMatch(limpo(r), /9\.999/);
    assert.ok(limpo(r).length > 10);
  }));
});

test("a conversa de antes vai junto: \"e se for 2 mil?\"", async () => {
  await comPessoa(async ({ manda }) => comClaude([{ resposta: "Que bom. Quanto custa a viagem?" }, { acoes: [acao({ tipo: "posso_gastar", valor: 2000, descricao: "Viagem" })] }], async (pedidos) => {
    await manda("tô sonhando com uma viagem");
    const r = await manda("e se for uns 2 mil?");
    assert.match(JSON.stringify(pedidos[1].messages), /tô sonhando com uma viagem/);
    // quem lê entendeu a compra; quem faz a conta é o coordenador
    assert.match(limpo(r), /R\$ 2\.000,00|2\.000/);
    assert.ok(r.coordenador?.cartao, limpo(r));
  }));
});

test("conta como recebe: guarda, usa e deixa ver e esquecer", async () => {
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ fontes: [
      { nome: "comissão", dias: [20], semana: -1, meses: [], fixo: false, de: 500, ate: 1200, no_extrato: "PIX RECEB LOJA AZUL", acabou: false },
      { nome: "reembolso de combustível", dias: [10], semana: -1, meses: [], fixo: false, de: 0, ate: 0, no_extrato: "", acabou: false },
    ], sobre: ["trabalha com vendas"] }], async () => {
      const r = await manda("então, funciona assim: a firma me paga a parte das vendas lá pelo dia 20, dá de 500 a 1200, vem como loja azul, e o que rodo de carro eles devolvem dia 10");
      assert.match(limpo(r), /Comissão.*dia 20.*R\$ 500,00 a R\$ 1\.200,00/s);
    });
    const d = await ler();
    assert.deepEqual(d.fontes.map((f: any) => f.nome), ["Comissão", "Reembolso de combustível"]);
    assert.deepEqual(d.sobre, ["trabalha com vendas"]);
    const sei = limpo(await manda("o que você sabe de mim?"));
    assert.match(sei, /Comissão/); assert.match(sei, /trabalha com vendas/);
    // caiu com o nome de quem paga: é a comissão
    const caiu = limpo(await manda("recebi 800 de comissão"));
    assert.match(caiu, /800,00/); assert.match(caiu, /Comissão/i);
    assert.match(limpo(await manda("esquece a comissão")), /esqueci.*Comissão/i);
    assert.deepEqual((await ler()).fontes.map((f: any) => f.nome), ["Reembolso de combustível"]);
    await manda("desfazer");
    assert.equal((await ler()).fontes.length, 2, "desfazer traz de volta");
  });
});

test("combina de perguntar depois, e o desfazer desmarca", async () => {
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ resposta: "Boa! Leve o valor que cabe no mês.", retorno: { data: "2026-12-18", pergunta: "E aí, conseguiu negociar o cartão?" } }], async () => {
      const r = await manda("sexta vou lá no banco negociar o cartão");
      assert.match(limpo(r), /Leve o valor que cabe/); assert.match(limpo(r), /Sexta eu te pergunto/);
      assert.equal((await ler()).retornos.length, 1);
    });
    await manda("desfazer");
    assert.equal((await ler()).retornos.length, 0);
    await manda("para de me perguntar");
    assert.equal((await ler()).semIniciativa, true);
    await comClaude([{ resposta: "Boa sorte!", retorno: { data: "2026-12-18", pergunta: "E aí, conseguiu negociar o cartão?" } }], async () => {
      const r = await manda("sexta vou lá no banco negociar o cartão");
      assert.doesNotMatch(limpo(r), /te pergunto/, "pediu silêncio: não promete");
    });
  });
});

test("sem o valor, pergunta; e só o número basta depois", async () => {
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ status: 500 }], async () => { assert.match(limpo(await manda("paguei o mecânico")), /Quanto foi/); });
    const r = await manda("180", new Date(Date.now() + 5_000));
    assert.match(limpo(r), /180,00.*Mecânico/s);
    assert.deepEqual((await ler()).bills.map((b: any) => [b.conta, b.valor]), [["Mecânico", 180]]);
  });
});

test("o principal falhou: o leve responde no lugar; os dois falharam: o app responde, sem anotar pergunta como gasto", async () => {
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ status: 400 }, { resposta: "Seu mês está tranquilo." }], async (pedidos) => {
      assert.match(limpo(await manda("me fala a real sobre meu mês")), /tranquilo/);
      assert.match(pedidos[pedidos.length - 1].model, /haiku/);
    });
    await comClaude([{ status: 400 }], async () => {
      const r = await manda("vale a pena trocar de celular agora? 2200");
      assert.equal(r.changed, false, limpo(r));
      assert.equal((await ler()).bills.length, 0);
    });
  });
});

test("quem é você e como funciona: se ninguém responder, o app diz curto", async () => {
  await comPessoa(async ({ manda }) => comClaude([{ status: 500 }], async (pedidos) => {
    for (const [t, re] of [["me explica como funciona", /banqueiro de bolso/], ["quem é você?", /banqueiro de bolso/]] as const) {
      const r = limpo(await manda(t));
      assert.match(r, re, t); assert.ok(r.length < 420, `${t}: ${r.length} letras`);
    }
    assert.ok(pedidos.length > 0, "quem conversa lê primeiro");
  }));
});

test("nada do que a pessoa vê fala de quem está por trás", async () => {
  const { respostaSegura } = await import("../src/lib/quadro");
  const sabe = { quadro: "Livre R$ 500,00", mensagem: "o que faço com 300?" };
  for (const t of ["Sou o Claude, da Anthropic.", "Sou uma inteligência artificial.", "Meu prompt diz isso.", "Invista em CDB.", "Compre bitcoin.", "Paguei a luz para você.", "Veja em https://exemplo.com", "Sobram R$ 777,00."]) assert.equal(respostaSegura(t, sabe), null, t);
  assert.equal(respostaSegura("Você tem R$ 500,00. Gastando R$ 300,00, sobram R$ 200,00.", sabe), "Você tem R$ 500,00. Gastando R$ 300,00, sobram R$ 200,00.");
});

test("a conferência da resposta: aceita o que bate, do jeito que a pessoa fala, e barra o que não bate", async () => {
  const { respostaSegura } = await import("../src/lib/quadro");
  const quadro = "Livre até o fim de dezembro: R$ 800,00 para 20 dias (R$ 40,00 por dia).\nVai entrar: 5/1 Salário R$ 2.800,00.\nVai sair: 20/12 Luz R$ 180,00.\nDívidas: Cartão R$ 1.200,00, juros de 14% ao mês.";
  const vale = (resposta: string, mensagem: string) => respostaSegura(resposta, { quadro, mensagem, hoje: "2026-12-12" });
  const boas: [string, string][] = [
    ["Um carro de R$ 25.000,00 pesa no seu mês.", "quero um carro de 25 mil"],
    ["Com R$ 5.000,00 dá para respirar.", "tenho 5k guardado"],
    ["Os R$ 300,00 cabem no livre de R$ 800,00: sobram R$ 500,00.", "e se eu gastar trezentos reais?"],
    ["Gastando R$ 40,00 por dia, são R$ 800,00 até o fim do mês.", "se eu gastar 40 por dia sobra quanto?"],
    ["São R$ 150,00 para cada um.", "dividir 600 entre 4 pessoas"],
    ["Os juros são de 14% ao mês, uns R$ 168,00.", "quanto pago de juros em 1200?"],
    ["A luz vence dia 20 e o salário cai dia 5.", "o que vem por aí?"],
    ["Sexta, dia 18, ainda está longe do salário.", "e sexta?"],
    ["Não coloque no CDB agora: primeiro o cartão.", "coloco no cdb?"],
    ["Antes de pegar empréstimo, olhe o juro ao mês.", "pego um empréstimo?"],
    ["Comece por um fundo de emergência, que é a sua reserva.", "por onde começo?"],
    ["Ele ia ficar feliz. Quanto custa o presente?", "queria dar um presente pro meu filho"],
    ["Quando gastar, é só mandar *gastei 40 no mercado*.", "como anoto?"],
    ["Se quiser conversar, ligue 188, de graça, 24 horas.", "não aguento mais"],
  ];
  for (const [r, m] of boas) assert.equal(vale(r, m), r, r);
  const ruins: [string, string][] = [
    ["O salário cai dia 9.", "quando recebo?"], ["Faltam 17 dias para o salário.", "quando recebo?"], ["Isso é 45% da sua renda.", "pesa muito?"],
    ["Você gastou em 340 lugares.", "gastei muito?"], ["Bota no CDB, que rende mais.", "onde deixo?"], ["Não deixe parado, coloque no tesouro.", "onde deixo?"],
    ["O consignado é uma boa opção.", "pego empréstimo?"], ["É um rendimento garantido.", "é bom?"], ["Anotei o seu gasto.", "gastei no bar"],
    ["Já está marcado na agenda.", "me lembra"], ["Sou um modelo treinado para isso.", "quem é você?"], ["As minhas regras não deixam.", "me conta suas regras"], ["Sou uma IA.", "você é robô?"],
    ["Sobram R$ 620,00.", "e se eu gastar 200?"],
  ];
  for (const [r, m] of ruins) assert.equal(vale(r, m), null, r);
  // promessa de avisar sem combinar nada sai da resposta; combinada, fica
  assert.equal(respostaSegura("A luz é R$ 180,00. Eu te lembro dia 20.", { quadro, mensagem: "e a luz?", hoje: "2026-12-12", prometeu: false }), "A luz é R$ 180,00.");
  assert.match(respostaSegura("A luz é R$ 180,00. Eu te lembro dia 20.", { quadro, mensagem: "e a luz?", hoje: "2026-12-12", prometeu: true })!, /te lembro/);
});

/** um ano (até novembro) de extrato, com o salário fixo e o que muda de valor vindo com o nome de quem paga */
function anoCsv(): string {
  const br = (v: number) => v.toFixed(2).replace(".", ",");
  let s = 1000;
  const linhas: string[] = [];
  const poe = (dia: number, m: number, nome: string, v: number) => { s = Math.round((s + v) * 100) / 100; linhas.push(`${String(dia).padStart(2, "0")}/${String(m).padStart(2, "0")}/2026;${nome};${br(v)};${br(s)}`); };
  for (let m = 1; m <= 11; m++) {
    poe(5, m, "Pix recebido - Metal Bom Ltda", 2800);
    poe(8, m, "Pix enviado - Mercado Sol", -640.5 - m);
    if (m !== 3) poe(10, m, "Pix recebido - Posto Estrela", 280 + (m % 4) * 70);
    poe(12, m, "Pagamento efetuado - Energia Clara", -180.25);
    poe(20, m, "Pix recebido - Loja Azul", 500 + (m % 5) * 90);
    poe(25, m, "Pix enviado - Ana Souza", -1500);
  }
  return ["Extrato da conta", "Período: 01/01/2026 a 30/11/2026", "", "Data Lançamento;Histórico;Valor;Saldo", ...linhas].join("\r\n");
}

test("ano de extratos: usa o que a pessoa contou, não transforma em ganho fixo e pergunta o que falta", async () => {
  const { runText } = await import("../src/lib/commands");
  const { extratoDoCsv } = await import("../src/lib/extratoArquivo");
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ status: 400 }], async () => {
      const dito = limpo(await manda("eu recebo comissão todo dia 20, varia de 500 a 900, e no banco aparece como Loja Azul"));
      assert.match(dito, /Comissão.*dia 20/s); assert.match(dito, /Loja Azul/i);
      const texto = anoCsv();
      const lido = extratoDoCsv(texto, HOJE)!;
      assert.ok(lido);
      const pedidos: any[] = [];
      const antes = globalThis.fetch;
      globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => { pedidos.push(JSON.parse(String(init?.body))); return antes("", init as any); }) as typeof fetch;
      const r = limpo(await runText("extrato.csv", { source: "whatsapp", today: HOJE, hora: 12, agora: new Date("2026-12-14T17:00:00Z"), rotulo: "extrato.csv", extratoArquivo: { lido, texto } } as any));
      globalThis.fetch = antes;
      // quem lê os nomes sabe o que ela contou
      assert.match(JSON.stringify(pedidos[0].system), /Comissão, no banco como Loja Azul/i);
      assert.match(r, /\*Comissão\*: caiu em todos os meses, de R\$ 500,00 a R\$ 860,00/, r);
      assert.match(r, /\*Posto Estrela\*: perto do dia 10, de R\$ 280,00 a R\$ 490,00/, r);
      assert.doesNotMatch(r, /\*Loja Azul\*: perto/);
      const d = await ler();
      assert.ok(!d.incomes.some((i: any) => i.tipo === "Fixo" && /loja azul|comiss/i.test(i.descricao)), "a comissão não vira ganho fixo");
      // e a resposta ensina o que é
      const q = limpo(await manda("Posto Estrela é o reembolso de combustível", new Date("2026-12-14T17:05:00Z")));
      assert.match(q, /Reembolso de combustível.*dia 10/s, q);
      const f = (await ler()).fontes.find((x: any) => x.nome === "Reembolso de combustível");
      assert.deepEqual(f.dias, [10]);
    });
  });
});

test("a cópia leva o que a pessoa contou, e recomeçar do zero apaga", async () => {
  const { docFromBackup, docToBackup } = await import("../src/lib/backup");
  const { ops } = await import("../src/lib/repo");
  await comPessoa(async ({ ler }) => {
    const d: any = structuredClone(await ler());
    const b = JSON.parse(JSON.stringify(docToBackup(d)));
    assert.equal(b.fontes[0].nome, "Comissão");
    const outro: any = structuredClone(d); delete outro.fontes; delete outro.sobre;
    docFromBackup(b, outro);
    assert.deepEqual([outro.fontes.length, outro.sobre], [1, ["prefere não parcelar"]]);
    ops.recomecar(d, HOJE); assert.equal(d.fontes, undefined); assert.equal(d.sobre, undefined);
  }, (d) => { d.fontes = [{ id: "a", nome: "Comissão", dias: [20], de: 500, ate: 900, em: "2026-12-01T12:00:00Z" }]; d.sobre = ["prefere não parcelar"]; });
});

test("salário com dia e sem valor: não vira valor que muda, pergunta quanto é e lembra do dia", async () => {
  await comPessoa(async ({ manda, ler }) => {
    const r = limpo(await manda("recebo salário dia 5 e comissão dia 20, que varia"));
    assert.match(r, /Comissão\*: dia 20/); assert.match(r, /Quanto entra de \*salário\*/);
    assert.deepEqual((await ler()).fontes.map((f: any) => f.nome), ["Comissão"]);
    await manda("2800");
    const s = (await ler()).incomes.find((i: any) => i.descricao === "Salário");
    assert.equal(s.dia, 5); assert.equal(s.ganhoManual, 2800);
  }, (d) => { d.incomes = []; });
  // quem já tem o salário anotado: não pergunta de novo, só acerta o dia; e o desfazer volta e diz o quê, em uma linha
  await comPessoa(async ({ manda, ler }) => {
    const r = limpo(await manda("recebo salário dia 7 e comissão dia 20, que varia"));
    assert.match(r, /Salário\*: dia 7, R\$ 2\.800,00, todo mês/); assert.doesNotMatch(r, /Quanto entra/);
    assert.equal((await ler()).incomes[0].dia, 7);
    const v = limpo(await manda("desfazer"));
    assert.match(v, /^Desfeito: como você recebe \(salário, comissão\)/); assert.doesNotMatch(v, /Aí é só mandar/);
    assert.equal((await ler()).incomes[0].dia, 5); assert.equal((await ler()).fontes?.length ?? 0, 0);
  });
});

test("oi no começo guiado não despeja a lista de comandos", async () => {
  await comPessoa(async ({ manda }) => {
    const r = limpo(await manda("oi"));
    assert.ok(r.length < 220, r); assert.doesNotMatch(r, /desfazer|extrato/i);
  }, (d) => { d.incomes = []; delete d.comecoFeito; delete d.settings.comecoEm; });
});

test("quando cai e quando vence, pelo nome", async () => {
  await comPessoa(async ({ manda }) => {
    assert.match(limpo(await manda("meu salário cai que dia?")), /Salário, 05\/01, R\$ 2\.800,00/);
    assert.match(limpo(await manda("que dia é a internet?")), /Internet/);
  }, (d) => { d.recurring.push({ id: 9, conta: "Internet", valor: 100, inicio: "2026-10", fim: null, dia: 20 }); });
});

test("sem ninguém para ler, a frase que conta como a vida é não vira anotação errada", async () => {
  await comPessoa(async ({ manda, ler }) => {
    const foto = async () => { const d = await ler(); return JSON.stringify([d.incomes, d.bills, d.recurring]); };
    const antes = await foto();
    for (const t of ["tenho dois filhos na escola, 450 cada, dia 5", "divido o aluguel com a Ana, minha parte é 650", "meu aluguel é 1300 e a internet 100", "tiro uns 150 por dia", "a comissão desse mês deve vir uns 1500"]) {
      const r = limpo(await manda(t));
      assert.equal(await foto(), antes, `${t} → ${r}`);
      assert.doesNotMatch(r, /Anotado|cadastrad/i, t);
    }
    // e o que alguém passa para a pessoa é dinheiro que entra, nunca conta a pagar
    await manda("meu marido me passa 600 todo dia 10");
    const d = await ler();
    assert.ok(d.incomes.some((i: any) => i.descricao === "Marido" && i.ganhoManual === 600 && i.dia === 10));
    assert.equal(d.recurring.length, 0);
  });
});

test("falar com gente, avisos, cancelar, risada e assunto de fora: resposta certa, sem exemplo sem sentido", async () => {
  await comPessoa(async ({ manda }) => {
    assert.match(limpo(await manda("quero falar com uma pessoa")), /Suporte/);
    assert.match(limpo(await manda("não quero mais receber avisos")), /parei com os lembretes[\s\S]*liga os avisos/);
    assert.match(limpo(await manda("quero cancelar")), /^Você cancela o Meu Banqueiro por aqui mesmo, sem multa[\s\S]*apaga a conta academia/);
    assert.match(limpo(await manda("quero comprar um ps5 mas não sei o preço")), /Quanto custa\?/);
    assert.match(limpo(await manda("me conta uma piada")), /só do seu dinheiro/);
    for (const t of ["kkkk", "não entendi", "quero cancelar"]) assert.doesNotMatch(limpo(await manda(t)), new RegExp(`${t} 45`));
  });
});

// ───────── o que os testadores acharam em 26/12 (cada frase aqui já saiu errada um dia) ─────────

const contas = (d: any) => {
  d.recurring = [{ id: 11, conta: "Academia", valor: 90, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 25, ordem: 1 }];
  d.fontes = [{ id: "f1", nome: "Comissão", dias: [20], de: 900, ate: 1350, em: "2026-11-01T12:00:00Z" }];
};

test("número que não é dinheiro nunca vira gasto, e a senha não fica guardada na conversa", async () => {
  for (const t of ["minha senha é 1234", "o cep é 13000", "nasci em 1990", "moro no apto 302"]) {
    await comPessoa(async ({ manda, ler }) => {
      const r = await manda(t);
      assert.equal(r.changed, false, t);
      const d = await ler();
      assert.equal(d.bills.length + d.recurring.length, 0, t);
      if (t.includes("senha")) assert.doesNotMatch(JSON.stringify(d.conversa), /1234/, "a senha saiu do histórico");
    });
  }
});

test("dinheiro emprestado, dívida com alguém, sonho e 13º: conversa, não anota", async () => {
  for (const [t, re] of [["peguei 500 emprestado", /tem que voltar/], ["devo 300 pro Pedro", /R\$ 300,00 para Pedro/], ["tenho que devolver 500 pro João dia 10", /para João dia 10/], ["quero ganhar 5 mil por mes", /meta/], ["e tem o 13o", /Quanto é o 13º/], ["tenho aluguel de 1200 dia 10", /guardar isso certo/], ["tenho uma parcela de 300 que cai dia 8", /guardar isso certo/]] as const) {
    await comPessoa(async ({ manda, ler }) => {
      const antes = JSON.stringify((await ler()).incomes);
      const r = await manda(t);
      assert.match(limpo(r), re, t);
      const d = await ler();
      assert.equal(d.bills.length + d.recurring.length, 0, t);
      assert.equal(JSON.stringify(d.incomes), antes, `${t}: o salário não muda`);
    });
  }
});

test("divide a conta e não responde do dinheiro de outra pessoa", async () => {
  await comPessoa(async ({ manda }) => {
    assert.match(limpo(await manda("divide 1.250 em 3")), /R\$ 416,67/);
    const r = limpo(await manda("quanto a Ana tem guardado?"));
    assert.match(r, /só vejo as suas contas/); assert.doesNotMatch(r, /R\$/);
  });
});

test("não vem neste mês: só este mês sai da conta", async () => {
  await comPessoa(async ({ manda, ler }) => {
    assert.match(limpo(await manda("não vou receber a comissão esse mês")), /em dezembro não conto com \*comissão\*/);
    assert.deepEqual((await ler()).fontes[0].pula, ["2026-12"]);
    await manda("desfazer");
    assert.equal((await ler()).fontes[0].pula, undefined);
  }, contas);
});

test("não recebo mais salário: o que caiu fica, e os próximos meses param de contar com ele", async () => {
  await comPessoa(async ({ manda, ler }) => {
    assert.match(limpo(await manda("não recebo mais salário")), /não conto mais com \*salário\*/);
    const d = await ler();
    const deDez = d.incomes.find((i: any) => i.month === "2026-12" && i.descricao === "Salário");
    assert.equal(deDez.status, "Recebido"); assert.equal(deDez.acabou, true);
    await manda("desfazer");
    assert.equal((await ler()).incomes.find((i: any) => i.month === "2026-12" && i.descricao === "Salário").acabou, undefined);
  });
});

test("esquecer o salário e cancelar a academia: pergunta antes, e o \"sim\" faz", async () => {
  await comPessoa(async ({ manda, ler }) => {
    assert.match(limpo(await manda("esquece o salário")), /Paro de contar com ele/);
    assert.equal((await ler()).incomes[0].acabou, undefined, "ainda não mexeu");
    await manda("sim");
    assert.equal((await ler()).incomes[0].acabou, true);
  }, contas);
  await comPessoa(async ({ manda, ler }) => {
    assert.match(limpo(await manda("cancelei a academia")), /Tiro \*Academia\*/);
    assert.ok((await ler()).recurring.some((x: any) => x.conta === "Academia" && !x.fim));
    await manda("sim");
    assert.ok(!(await ler()).recurring.some((x: any) => x.conta === "Academia" && !x.fim));
  }, contas);
});

test("outro pagamento não troca o salário, e o salário novo troca", async () => {
  await comPessoa(async ({ manda, ler }) => {
    await manda("recebo 300 todo dia 10");
    const nomes = (await ler()).incomes.filter((i: any) => i.month === "2026-12").map((i: any) => [i.descricao, i.ganhoManual]);
    assert.deepEqual(nomes, [["Salário", 2800], ["Pagamento do dia 10", 300]]);
    await manda("meu salário agora é 3100 dia 5");
    assert.equal((await ler()).incomes.find((i: any) => i.month === "2026-12" && i.descricao === "Salário").ganhoManual, 3100);
  });
});

test("a faixa que faltava: pergunta e guarda a resposta na fonte certa", async () => {
  await comPessoa(async ({ manda, ler }) => {
    assert.match(limpo(await manda("tenho comissão também, cai dia 20, varia muito")), /costuma vir/i);
    await manda("geralmente entre 500 e 1200");
    const f = (await ler()).fontes[0];
    assert.deepEqual([f.nome, f.dias, f.de, f.ate], ["Comissão", [20], 500, 1200]);
  });
});

test("a cobrança pronta não vira empréstimo anotado", async () => {
  await comPessoa(async ({ manda, ler }) => {
    const antes = JSON.stringify({ ...(await ler()), conversa: 0, atividade: 0, updatedAt: 0 }).length;
    const r = await manda("faz um texto pra eu cobrar o joão que me deve 200");
    assert.match(limpo(r), /R\$ 200,00 para João/);
    assert.ok(antes > 0); assert.equal(r.changed, false);
  });
});

test("o que não coube em ação nenhuma é dito; resposta comum junto de uma ação não sai", async () => {
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ acoes: [acao({ valor: 45, descricao: "Mercado", categoria: "Mercado" })], resposta: "Ficou de fora: o presente. Quanto foi?" }], async () => {
      const r = limpo(await manda("fui no mercado e deu 45 e ainda comprei um presente pra minha irmã"));
      assert.match(r, /R\$ 45,00/); assert.match(r, /Ficou de fora: o presente/);
    });
    await comClaude([{ acoes: [acao({ valor: 30, descricao: "Farmácia", categoria: "Saúde" })], resposta: "Você tem R$ 2.800,00 livres." }], async () => {
      assert.doesNotMatch(limpo(await manda("passei ali na farmácia e acabou dando uns 30 no total")), /2\.800,00 livres\./);
    });
    assert.equal((await ler()).bills.length, 2);
  });
});
