// Descobrir o que o banqueiro faz: a dica na faixa do card (uma por dia, cada uma uma vez, nunca do que a pessoa já
// usa), os 3 botões misturados embaixo das respostas e a lista "Ver tudo que eu faço". Sem poluir: botões só nas
// respostas de pergunta e junto da dica; o card que explica não leva botão.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { botoesDaResposta, botoesComDica, explicacaoPedida, listaDoQueFaco, pedeTudo, PEDE_TUDO, legendaExplica } from "../src/lib/descobrir";
import { comDiaDeUso, comUsos, DIAS_COM_DICA, dicaDaVez, textoDaFaixa, usosDaMensagem } from "../src/lib/dicas";
import type { Intent } from "../src/lib/parser";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "descobrir-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];

const HOJE = "2026-12-12";
const gasto = (extra: object = {}) => ({ kind: "gasto", valor: 30, descricao: "uber", data: HOJE, noCartao: false, ...extra }) as Intent;
const m = (intents: Intent[], extra: object = {}) => ({ intents, texto: "uber 30", anexo: false, audio: false, source: "whatsapp" as const, hoje: HOJE, ...extra });
const titulos = (b: { titulo: string }[]) => b.map((x) => x.titulo);

describe("os 3 botões das respostas", () => {
  test("uma coisa nova, o próximo passo e 'Ver tudo que eu faço' sempre no fim", () => {
    assert.deepEqual(titulos(botoesDaResposta("gastar")), ["Parcelo ou à vista?", "Contas que faltam", "Ver tudo que eu faço"]);
    assert.deepEqual(titulos(botoesDaResposta("resumo")), ["Parcelo ou à vista?", "Quanto dá hoje?", "Ver tudo que eu faço"]);
    assert.equal(botoesDaResposta("gastar").at(-1)!.texto, PEDE_TUDO);
  });

  test("o que a pessoa já usou dá lugar a outra coisa; quem usou tudo vê dois próximos passos", () => {
    assert.equal(botoesDaResposta("gastar", ["consultor"])[0].titulo, "Mandar um boleto");
    assert.equal(botoesDaResposta("gastar", ["consultor", "boleto"])[0].titulo, "Meta com prazo");
    assert.equal(botoesDaResposta("gastar", ["consultor", "boleto", "meta", "contas-ano"])[0].titulo, "Cobrar alguém");
    // quem já usou as seis de antes ainda vê o coordenador (sair das dívidas)
    assert.equal(botoesDaResposta("gastar", ["consultor", "boleto", "meta", "contas-ano", "cobrar", "agenda", "assinaturas"])[0].titulo, "Sair das dívidas");
    const tudo = ["consultor", "boleto", "meta", "contas-ano", "cobrar", "agenda", "assinaturas", "dividas"];
    assert.deepEqual(titulos(botoesDaResposta("gastar", tudo)), ["Contas que faltam", "Meu resumo", "Ver tudo que eu faço"]);
    assert.deepEqual(titulos(botoesDaResposta("resumo", tudo)), ["Quanto dá hoje?", "Contas que faltam", "Ver tudo que eu faço"]);
  });

  test("todo botão cabe no WhatsApp (até 20 letras) e nenhum se repete", () => {
    const usos = [[], ["consultor"], ["consultor", "boleto"], ["consultor", "boleto", "contas-ano", "cobrar"], ["consultor", "boleto", "contas-ano", "cobrar", "agenda"], ["consultor", "boleto", "contas-ano", "cobrar", "agenda", "assinaturas"]];
    for (const u of usos) for (const ctx of ["gastar", "resumo"] as const) {
      const b = botoesDaResposta(ctx, u);
      assert.equal(b.length, 3);
      assert.equal(new Set(b.map((x) => x.texto)).size, 3, `${ctx} ${u}`);
      for (const x of b) assert.ok(x.titulo.length <= 20, x.titulo);
    }
  });

  test("com a dica: no máximo os dois dela e o 'Ver tudo'; sem botão dela, nenhum", () => {
    assert.deepEqual(botoesComDica([]), []);
    assert.deepEqual(titulos(botoesComDica([{ titulo: "A", texto: "a" }, { titulo: "B", texto: "b" }, { titulo: "C", texto: "c" }])), ["A", "B", "Ver tudo que eu faço"]);
  });
});

describe("o card que explica e a lista", () => {
  test("o toque no botão, na lista ou o texto escrito abrem o mesmo card", () => {
    for (const t of ["como mando um boleto?", "Mandar um boleto", "Boleto vira conta", "como mando um boleto"]) assert.equal(explicacaoPedida(t)?.id, "boleto", t);
    assert.equal(explicacaoPedida("ajuda gastos")?.id, "anotar", "o jeito antigo do menu continua");
    assert.equal(explicacaoPedida("ajuda agenda")?.id, "agenda");
    assert.equal(explicacaoPedida("Cobrar alguém")?.id, "cobrar");
  });

  test("pergunta de verdade não vira card: a resposta é a conta", () => {
    for (const t of ["parcelo ou à vista?", "quanto dá para gastar hoje?", "uber 23", "boleto 300 dia 10", "como mando um boleto de 300 para a Carla amanhã cedo, pode ser?"]) assert.equal(explicacaoPedida(t), null, t);
  });

  test("'Ver tudo que eu faço' em qualquer jeito", () => {
    for (const t of [PEDE_TUDO, "Ver tudo que eu faço", "ver tudo", "Ver tudo que vc faz?"]) assert.ok(pedeTudo(t), t);
    assert.equal(pedeTudo("ver tudo do mercado"), false);
  });

  test("a lista cabe no WhatsApp: até 10 linhas, títulos até 24 e descrições até 72", () => {
    const l = listaDoQueFaco();
    const linhas = l.secoes.flatMap((s) => s.linhas);
    assert.ok(linhas.length >= 8 && linhas.length <= 10);
    assert.equal(new Set(linhas.map((x) => x.id)).size, linhas.length);
    for (const x of linhas) {
      assert.ok(x.titulo.length <= 24, x.titulo);
      assert.ok(x.descricao.length <= 72, x.descricao);
      assert.ok(x.id.length <= 200 && x.id.startsWith("cmd:"));
    }
    assert.ok(l.botao.length <= 20);
  });

  test("a legenda leva o primeiro exemplo; sem exemplo, nada", () => {
    assert.equal(legendaExplica(explicacaoPedida("anotar do seu jeito")!.explica), "Por exemplo: *uber 23*");
    assert.equal(legendaExplica(explicacaoPedida("como mando um boleto?")!.explica), "");
  });
});

describe("a dica na faixa", () => {
  test("o texto da faixa: maiúscula no começo, o negrito vira aspas e a última palavra nunca fica sozinha", () => {
    assert.equal(textoDaFaixa("mande *uber 23 ontem* e pronto."), "Mande “uber 23 ontem” e\u00a0pronto.");
    assert.equal(textoDaFaixa("passou R$ 30,00 do dia"), "Passou R$\u00a030,00 do\u00a0dia");
  });

  test("quem já usa uma coisa não recebe a dica dela", () => {
    const parcelado = m([gasto({ noCartao: true, descricao: "tênis", parcelas: 6 })]);
    assert.equal(dicaDaVez(undefined, parcelado, HOJE)!.id, "consultor");
    assert.notEqual(dicaDaVez({ vistas: [], usadas: ["consultor"] }, parcelado, HOJE)?.id, "consultor");
  });

  test("depois de 10 dias de uso, sem dicas: o card fica só com o que foi anotado", () => {
    const parcelado = m([gasto({ noCartao: true, descricao: "tênis", parcelas: 6 })]);
    const dia = (n: number) => `2026-11-${String(n).padStart(2, "0")}`;
    // conta um dia por dia em que anotou (o mesmo dia não conta duas vezes)
    let e = comDiaDeUso(undefined, dia(1));
    assert.deepEqual(e?.diasDeUso, [dia(1)]);
    assert.equal(comDiaDeUso(e, dia(1)), e);
    for (let n = 2; n <= DIAS_COM_DICA; n++) e = comDiaDeUso(e, dia(n));
    assert.equal(e?.diasDeUso?.length, 10);
    // no 10º dia ainda vem dica
    assert.ok(dicaDaVez(e, parcelado, dia(10)));
    // no 11º, não vem mais, nem nos seguintes
    e = comDiaDeUso(e, dia(11));
    assert.equal(e?.diasDeUso?.length, 11);
    assert.equal(dicaDaVez(e, parcelado, dia(11)), null);
    assert.equal(comDiaDeUso(e, dia(12)), e, "passou de 10, não precisa contar mais");
    assert.equal(dicaDaVez(e, parcelado, "2026-12-20"), null);
    // quem já usava antes: os dias vêm da conversa guardada (as mensagens da pessoa)
    const conversa = Array.from({ length: 12 }, (_, i) => ({ de: "voce", at: `${dia(i + 1)}T15:00:00.000Z` }));
    const antigo = comDiaDeUso({ vistas: ["agenda"] }, "2026-12-01", [...conversa, { de: "banqueiro", at: "2026-11-30T10:00:00.000Z" }]);
    assert.equal(antigo?.diasDeUso?.length, 11);
    assert.deepEqual(antigo?.vistas, ["agenda"]);
    assert.equal(dicaDaVez(antigo, parcelado, "2026-12-01"), null);
    // quem começou há pouco continua recebendo
    const novo = comDiaDeUso(undefined, "2026-12-01", conversa.slice(0, 3));
    assert.equal(novo?.diasDeUso?.length, 4);
    assert.ok(dicaDaVez(novo, parcelado, "2026-12-01"));
  });

  test("os botões da dica: o que ela ensina, o próximo passo e o 'Ver tudo'; o já usado sai", () => {
    const pagar = m([{ kind: "pagar", descricao: "luz", valor: null, data: HOJE } as Intent]);
    const d = dicaDaVez(undefined, pagar, HOJE)!;
    assert.equal(d.id, "boleto");
    assert.deepEqual(titulos(d.botoes), ["Mandar um boleto", "Contas que faltam", "Ver tudo que eu faço"]);
    const cobra = dicaDaVez(undefined, m([{ kind: "emprestimo", pessoa: "Carla", valor: 200, data: HOJE } as unknown as Intent]), HOJE)!;
    assert.equal(cobra.id, "cobrar");
    assert.deepEqual(cobra.botoes.map((b) => [b.titulo, b.texto]), [["Cobrar Carla", "cobra Carla"], ["Quem me deve", "quem me deve?"], ["Ver tudo que eu faço", PEDE_TUDO]]);
    // dica sem botão (a de gasto em outro dia, por exemplo): só a faixa, sem botão nenhum
    const semBotao = dicaDaVez({ vistas: ["consultor", "assinaturas", "agenda", "parcelado", "repete"] }, m([gasto()]), HOJE)!;
    assert.equal(semBotao.id, "previsto");
    assert.deepEqual(semBotao.botoes, []);
  });

  test("todos os botões de dica cabem no WhatsApp", () => {
    const casos: Intent[][] = [
      [{ kind: "pagar", descricao: "luz", valor: null, data: HOJE } as Intent],
      [gasto({ noCartao: true, descricao: "tênis", parcelas: 6 })],
      [gasto({ descricao: "IPVA", valor: 1340 })],
      [{ kind: "emprestimo", pessoa: "Maria Eduarda Albuquerque", valor: 200, data: HOJE } as unknown as Intent],
      [gasto({ noCartao: true, descricao: "Netflix" })],
      [gasto({ descricao: "dentista" })],
    ];
    for (const c of casos) {
      const d = dicaDaVez(undefined, m(c), HOJE)!;
      assert.ok(d, JSON.stringify(c));
      assert.ok(d.botoes.length <= 3);
      for (const b of d.botoes) assert.ok(b.titulo.length <= 20, b.titulo);
    }
  });

  test("o que conta como usado", () => {
    assert.deepEqual(usosDaMensagem(m([gasto({ data: "2026-12-10" })], { audio: true })).sort(), ["audio", "ontem"]);
    assert.deepEqual(usosDaMensagem(m([{ kind: "contaFixa", conta: "IPVA", valor: 1340, anual: true } as unknown as Intent])), ["contas-ano"]);
    assert.deepEqual(usosDaMensagem(m([gasto()])), []);
    assert.equal(comUsos({ vistas: [], usadas: ["audio"] }, ["audio"]), null, "nada novo, nada para gravar");
    assert.deepEqual(comUsos(undefined, ["agenda"])?.usadas, ["agenda"]);
  });
});

/** Uma pessoa de mentira com dezembro aberto. */
async function comPessoa(nome: string, fn: () => Promise<void>) {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const r = await criarUsuario(nome, nome.toLowerCase().replace(/\W/g, ""), "senha-de-teste-123");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: 3000, obs: null, dia: 5 } as never);
    });
    await fn();
  });
}

test("na conversa: uma dica por dia, botões só junto da dica e nas perguntas, e o botão usado dá lugar a outro", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa("Lia Dica", async () => {
    const z = { source: "whatsapp" as const, today: HOJE, hora: 12 };
    // a primeira conta paga do dia: a dica do boleto, com os botões dela
    const a = await runText("paguei a luz 160", z);
    assert.equal(a.dica?.texto.startsWith("Da próxima, mande a foto ou o PDF do boleto"), true, a.reply);
    assert.equal(a.dica?.primeira, true);
    assert.deepEqual(a.botoes?.map((b) => b.titulo), ["Mandar um boleto", "Contas que faltam", "Ver tudo que eu faço"]);
    // o segundo gasto do dia: nem dica nem botão (o card de anotado fica limpo)
    const b = await runText("uber 23", z);
    assert.equal(b.dica, undefined);
    assert.equal(b.botoes, undefined);
    // a pergunta sempre tem os 3 botões
    const c = await runText("resumo", z);
    assert.deepEqual(c.botoes?.map((x) => x.titulo), ["Parcelo ou à vista?", "Quanto dá hoje?", "Ver tudo que eu faço"]);
    // o toque num botão que explica: o card, sem botão
    const e = await runText("Agenda e lembretes", z);
    assert.equal(e.explica?.tag, "AGENDA E LEMBRETES");
    assert.equal(e.botoes, undefined);
    assert.equal(e.changed, false);
    // depois de usar o consultor, o primeiro botão passa a ser outra coisa
    await runText("parcelo ou à vista?", z);
    const d = await runText("resumo", z);
    assert.equal(d.botoes?.[0].titulo, "Mandar um boleto");
    assert.ok((await readDoc()).dicas?.usadas?.includes("consultor"));
    // no dia seguinte, outra dica (nunca a mesma)
    const f = await runText("uber 30", { ...z, today: "2026-12-13" });
    assert.ok(f.dica);
    assert.equal(f.dica?.primeira, false);
    assert.doesNotMatch(f.reply, /sem dicas/);
    // "sem dicas" desliga as frases; os botões das perguntas continuam
    await runText("sem dicas", z);
    assert.equal((await runText("mercado 80", { ...z, today: "2026-12-14" })).dica, undefined);
    assert.equal((await runText("resumo", { ...z, today: "2026-12-14" })).botoes?.length, 3);
  });
});
