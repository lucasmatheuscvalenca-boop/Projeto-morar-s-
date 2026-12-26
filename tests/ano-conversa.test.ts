// Quem chega e manda o ano inteiro de extratos: um arquivo por mês no WhatsApp, a planilha do banco no app, a pergunta
// "todos os meses ou só a média?" e o que cada escolha muda. O Claude e a Meta são de mentira. Dados inventados.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { anoInventado, certo, csvComSaldo, HOJE_ANO, leituraDe, MESES_DO_ANO, ofxDe, saldoEm, type Conta } from "./apoio-ano";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ano-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ESPERA_CLAUDE_MS = "5,5"; // a espera antes de pedir de novo não precisa ser a de verdade
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
process.env.WHATSAPP_VIDEO_BOAS_VINDAS = "nenhum";
process.env.ESPERA_DOS_ARQUIVOS = "1500";
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-23T18:00:00Z") });

const { azul, verde } = anoInventado(7);
const contas: Record<string, Conta> = { AZUL: azul, VERDE: verde };
const enviados: { texto: string; botoes: string[] }[] = [];
const resposta = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
let semClaude = false;
globalThis.fetch = (async (url: string, init: RequestInit) => {
  if (String(url).includes("graph.facebook.com")) {
    const c = JSON.parse(String(init.body ?? "{}"));
    if (c.type === "image" || /\/media$/.test(String(url))) return resposta({ error: { message: "sem imagem no teste" } }, 400);
    enviados.push({ texto: c.text?.body ?? c.interactive?.body?.text ?? "", botoes: (c.interactive?.action?.buttons ?? []).map((b: { reply: { title: string } }) => b.reply.title) });
    return resposta({ messages: [{ id: "wamid.1" }] });
  }
  if (!String(url).includes("api.anthropic.com")) throw new Error("rede bloqueada no teste");
  const corpo = JSON.parse(String(init.body));
  const devolve = (o: object) => resposta({ id: "msg_1", type: "message", role: "assistant", model: corpo.model, stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: JSON.stringify(o) }], usage: { input_tokens: 10, output_tokens: 10 } });
  const b64 = JSON.stringify(corpo.messages).match(/"data":"([^"]+)"/)?.[1] ?? "";
  // ARQ:AZUL:3:5 = março a maio do banco azul
  const [, banco, a, z] = Buffer.from(b64, "base64").toString("utf8").match(/ARQ:(\w+):(\d+):(\d+)/) ?? [];
  if (banco) return devolve({ acoes: [], extrato: [leituraDe(contas[banco], MESES_DO_ANO.slice(Number(a) - 1, Number(z)))], fatura: [] });
  // os nomes do arquivo do banco: o Claude de mentira conhece cada um
  const texto = String(corpo.messages[0].content?.[0]?.text ?? "");
  if (!semClaude && /^\d+\|(ENTROU|SAIU)\|/.test(texto)) {
    const movs = [...azul.movs, ...verde.movs];
    return devolve({ cartao: false, linhas: texto.split("\n").map((l) => { const [n, , , , t] = l.split("|"); const m = movs.find((x) => x.bruto === t)!; return `${n}|${m.tipo}|${m.categoria ?? ""}|${m.nome}`; }) });
  }
  return resposta({ type: "error", error: { type: "overloaded_error", message: "sem Claude no teste" } }, 400);
}) as never;

const CFG = { token: "t", phoneNumberId: "1", appSecret: "s", verifyToken: "v", enabled: true } as never;
type Doc = import("../src/lib/store").Doc;
type Msgs = { texto: string; botoes: string[] }[];
interface Ajudas { dizer: (t: string) => Promise<Msgs>; mandar: (...xs: string[]) => Promise<Msgs>; arquivo: (nome: string, conteudo: string, esperar?: boolean) => Promise<import("../src/lib/commands").RunResult>; doc: () => Promise<Doc> }
let n = 0;
async function pessoa(fn: (h: Ajudas) => Promise<void>, prepara?: (d: Doc) => void, comecoEm = HOJE_ANO): Promise<void> {
  const { comUsuario, mutateDe, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { lerArquivo, lerArquivoDoZap } = await import("../src/lib/arquivoConversa");
  const { runText } = await import("../src/lib/commands");
  const { mandarPergunta, mandarResposta, responderConversa } = await import("../src/lib/zapResposta");
  const id = (await criarUsuario(`Pessoa ${++n}`, `ano${n}`, "senha-teste-123")).usuario!.id;
  await mutateDe(id, (d) => { d.settings.comecoEm = comecoEm; prepara?.(d); });
  const colher = () => {
    const xs = enviados.splice(0);
    if (process.env.VER) for (const m of xs) console.log(`\n→ ${m.texto}${m.botoes.length ? `\n   [ ${m.botoes.join(" | ")} ]` : ""}`);
    for (const m of xs) for (const b of m.botoes) assert.ok(b.length <= 20, `botão grande demais: ${b}`);
    return xs;
  };
  await comUsuario(id, () => fn({
    dizer: async (t) => {
      if (process.env.VER) console.log(`\n### ${t}`);
      if (!(await responderConversa(CFG, "55", t))) await mandarResposta(CFG, "55", await runText(t, { source: "whatsapp", today: HOJE_ANO }));
      return colher();
    },
    mandar: async (...xs) => {
      await Promise.all(xs.map(async (x, i) => {
        await new Promise((r) => setTimeout(r, i * 15));
        const q = await lerArquivoDoZap(async () => ({ dados: Buffer.from(`%PDF ARQ:${x}`), nome: "extrato.pdf", mime: "application/pdf" }), {
          agora: new Date(), responder: (r) => mandarResposta(CFG, "55", r), falhou: async () => { enviados.push({ texto: "(erro)", botoes: [] }); },
        });
        if (q) await mandarPergunta(CFG, "55", q);
      }));
      return colher();
    },
    arquivo: (nome, conteudo, esperar) => lerArquivo({ dados: Buffer.from(conteudo), nome, mime: "text/csv" }, { source: "app", agora: new Date(), esperar }),
    doc: readDoc,
  }));
}
const ultima = (xs: Msgs) => xs[xs.length - 1];
const tudo = (xs: Msgs) => xs.map((m) => m.texto).join("\n---\n");
async function bate(d: Doc, meses = MESES_DO_ANO.slice(0, 11)) {
  const { anoPassado } = await import("../src/lib/historico");
  const a = anoPassado(d.historico)!;
  assert.deepEqual(a.meses.map((m) => m.mes), meses);
  for (const m of a.meses) assert.deepEqual([m.entrou, m.saiu, m.estado], [certo([azul, verde], m.mes).entrou, certo([azul, verde], m.mes).saiu, "bate"], m.mes);
}

test("doze arquivos do banco azul e um do verde pelo WhatsApp: monta os meses, pergunta como ver, e segue o começo", async () => {
  await pessoa(async (h) => {
    await h.dizer("oi");
    const lidos = await h.mandar(...MESES_DO_ANO.map((_, i) => `AZUL:${i + 1}:${i + 1}`), "VERDE:1:12");
    assert.equal(lidos.filter((m) => /Passo \d de \d/.test(m.texto)).length, 1, "treze arquivos, uma pergunta só");
    assert.ok(!/erro/.test(tudo(lidos)));
    assert.match(tudo(lidos), /Li o extrato de \*março\* do \*Banco Azul\*\.\nEm \*março\*: entraram \*R\$\s[\d.,]+\* e saíram \*R\$\s[\d.,]+\*\. Conferi com o saldo do banco: bate certinho\./);
    assert.match(tudo(lidos), /De \*janeiro\* a \*novembro\*: entraram .*todos batem certinho/);
    assert.match(ultima(lidos).texto, /Passo 1 de 5[\s\S]*Li \*12 meses\* dos seus extratos: \*janeiro\* a \*dezembro\*[\s\S]*Todos os meses[\s\S]*Só a média/);
    assert.deepEqual(ultima(lidos).botoes, ["Ver todos os meses", "Só a média"]);
    await bate(await h.doc());

    assert.match(ultima(await h.dizer("sim")).texto, /Qual dos dois\?/);
    const todos = await h.dizer("ver todos os meses");
    assert.match(tudo(todos), /os meses de \*janeiro\* a \*novembro\* já estão no app[\s\S]*não mexem no que está livre agora/);
    assert.match(ultima(todos).texto, /Passo 2 de 5[\s\S]*Entra todo mês[\s\S]*Salário[\s\S]*Sai todo mês[\s\S]*Imobiliaria Modelo · R\$\s980,00/);
    const d = await h.doc();
    assert.equal(d.mesesAntigos, "todos");
    // nenhum gasto nem ganho dos meses passados entrou nas contas do app: só dezembro
    assert.ok(d.bills.every((b) => b.month >= "2026-12"), "gastos só do mês de agora");
    assert.ok(d.incomes.filter((i) => !i.auto).every((i) => i.month >= "2026-12"));
    assert.ok(!d.incomes.some((i) => i.tipo === "Fixo" && /Lopes|Oficina|Teixeira|Farias/.test(i.descricao)), "cliente não é ganho fixo");
    // os clientes de dezembro entraram como ganhos do mês, pelo que caiu (e o estorno volta inteiro para o livre)
    const dez = [...azul.movs, ...verde.movs].filter((m) => m.data.startsWith("2026-12") && (m.tipo === "ganho" || m.tipo === "estorno"));
    const outros = d.incomes.filter((i) => i.month === "2026-12" && i.tipo === "Outro" && !i.auto);
    assert.equal(Math.round(outros.reduce((s, i) => s + (i.ganhoManual ?? 0), 0) * 100), Math.round(dez.reduce((s, m) => s + m.valor, 0) * 100));
    // o saldo dos dois bancos, lido dos extratos
    await h.dizer("sim");
    const saldo = await h.dizer("não tenho cartão");
    assert.match(ultima(saldo).texto, new RegExp(`No total, \\*R\\$\\s${(saldoEm(azul, HOJE_ANO) + saldoEm(verde, HOJE_ANO)).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "\\.")}`));
  });
});

test("a lista do que se repete é a mesma em qualquer ordem que os arquivos cheguem", async () => {
  const listas: string[] = [];
  const doze = Array.from({ length: 12 }, (_, i) => i + 1);
  for (const ordem of [doze, [...doze].reverse(), [12, 11, 10, 3, 2, 1, 9, 8, 7, 4, 5, 6]])
    await pessoa(async (h) => {
      // um de cada vez, em envios separados: cada arquivo refaz a conta com tudo que já chegou
      for (const n of ordem.slice(0, 4)) await h.mandar(`AZUL:${n}:${n}`);
      await h.mandar(...ordem.slice(4).map((n) => `AZUL:${n}:${n}`), "VERDE:1:12");
      const lista = ultima(await h.dizer("só a média")).texto;
      listas.push([...lista.matchAll(/^\d+\. (.+)$/gm)].map((x) => x[1]).sort().join("\n"));
      const d = await h.doc();
      assert.equal(d.recurring.length, 5);
      assert.equal(d.incomes.filter((i) => i.month === "2026-12" && i.tipo === "Fixo" && !i.auto).length, 1);
      assert.equal(d.recurringPaid.filter((p) => p.month === "2026-12" && p.pago).length, 5, "as cinco pagas em dezembro");
      const dez = [...azul.movs, ...verde.movs].filter((m) => m.data.startsWith("2026-12") && ["compra", "ganho", "estorno"].includes(m.tipo));
      const cent = (n: number) => Math.round(n * 100);
      assert.equal(d.bills.filter((b) => b.month === "2026-12").reduce((s, b) => s + cent(b.valor), 0), dez.filter((m) => m.tipo === "compra").reduce((s, m) => s - cent(m.valor), 0), "os gastos de dezembro, uma vez cada");
      assert.equal(d.incomes.filter((i) => i.month === "2026-12" && i.tipo === "Outro" && !i.auto).reduce((s, i) => s + cent(i.ganhoManual ?? 0), 0), dez.filter((m) => m.valor > 0).reduce((s, m) => s + cent(m.valor), 0));
    });
  assert.equal(new Set(listas).size, 1, listas.join("\n===\n"));
});

test("só a média, e depois muda de ideia; e os mesmos arquivos de novo não dobram nada", async () => {
  await pessoa(async (h) => {
    await h.mandar("AZUL:1:6", "AZUL:7:12", "VERDE:1:12");
    const m = await h.dizer("só a média");
    assert.match(tudo(m), /o app começa em \*dezembro\*[\s\S]*Na média de 11 meses[\s\S]*ver todos os meses/);
    assert.equal((await h.doc()).mesesAntigos, "media");
    await h.mandar("AZUL:1:12", "VERDE:4:9");
    await bate(await h.doc());
    assert.equal((await h.doc()).mesesAntigos, "media", "quem já escolheu não é perguntado de novo");
    assert.match(tudo(await h.dizer("quero ver todos os meses")), /já estão no app/);
    assert.equal((await h.doc()).mesesAntigos, "todos");
  });
});

test("três meses: pergunta também; faltando o de agora, pede ele antes", async () => {
  await pessoa(async (h) => {
    const dois = await h.mandar("AZUL:10:11");
    assert.match(ultima(dois).texto, /Já li outubro e novembro\. Falta o extrato de \*dezembro\* \(até hoje\)/);
    const tres = await h.mandar("AZUL:12:12");
    assert.match(ultima(tres).texto, /Li \*3 meses\* dos seus extratos: \*outubro\*, \*novembro\* e \*dezembro\*/);
  });
});

test("o arquivo do banco (OFX e CSV) no app: valores exatos com o Claude nos nomes, e também sem ele", async () => {
  for (const sem of [false, true]) {
    semClaude = sem;
    await pessoa(async (h) => {
      const r1 = await h.arquivo("azul.ofx", ofxDe(azul, MESES_DO_ANO).replace("Banco Azul", "Banco Azul"), true);
      assert.match(r1.reply, /Li o extrato de \*janeiro\* a \*dezembro\*/, r1.reply);
      const r2 = await h.arquivo("banco-verde.csv", csvComSaldo(verde, MESES_DO_ANO));
      assert.match(r2.pergunta?.texto ?? "", /Li \*12 meses\*/, r2.reply);
      const { anoPassado } = await import("../src/lib/historico");
      for (const m of anoPassado((await h.doc()).historico)!.meses) assert.deepEqual([m.entrou, m.saiu], [certo([azul, verde], m.mes).entrou, certo([azul, verde], m.mes).saiu], `${m.mes} sem Claude: ${sem}`);
    });
  }
  semClaude = false;
});

test("quem já usava o app e manda meses antigos: guarda à parte, pergunta uma vez e não mexe no mês de agora", async () => {
  await pessoa(async (h) => {
    const antes = await h.doc();
    const r = await h.arquivo("azul.csv", csvComSaldo(azul, MESES_DO_ANO.slice(0, 9)));
    assert.match(r.reply, /De \*janeiro\* a \*setembro\*: entraram/, r.reply);
    const d = await h.doc();
    assert.equal(d.bills.length, antes.bills.length);
    const { mesesDoHistorico } = await import("../src/lib/historico");
    assert.equal(mesesDoHistorico(d.historico).length, 9);
    // a lista do que se repete espera resposta primeiro, se houver; depois dela, a escolha dos meses
    if (!d.revisaoExtrato) assert.match(r.pergunta?.texto ?? "", /Como você quer ver no app/);
  }, (d) => {
    d.comecoFeito = "2026-10-20"; d.months = [{ key: "2026-10", guardado: null, createdAt: "" }, { key: "2026-11", guardado: null, createdAt: "" }, { key: "2026-12", guardado: null, createdAt: "" }] as never;
  }, "2026-10-01");
});
