// Conversa com o app como se fosse um cliente inventado, sem servidor, sem internet e sem gastar nada: mostra a resposta e o
// que mudou nos dados. Ver scripts/teste-conversa/LEIAME.md.
//   npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/conversar.ts "gastei 32 no almoço" "e ontem?" --seguida
//   … --frases scripts/teste-conversa/frases.txt --perfil comissao --cerebro /tmp/cerebro --saida /tmp/saida.txt
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const opcao = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const chave = (n: string) => { const i = args.indexOf(`--${n}`); if (i >= 0) args.splice(i, 1); return i >= 0; };
const PERFIL = opcao("perfil") ?? "simples";
const SEGUIDA = chave("seguida");
const CEREBRO = opcao("cerebro");
const SAIDA = opcao("saida");
const HOJE = opcao("hoje") ?? "2026-12-12";
const arquivo = opcao("frases");
const frases = [...(arquivo ? fs.readFileSync(arquivo, "utf8").split("\n") : []), ...args].map((x) => x.trim()).filter((x) => x && !x.startsWith("#"));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "conversar-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];

// o Claude de mentira: guarda o pedido em --cerebro e devolve a resposta que estiver lá (<n>-resposta.json); sem ela, falha,
// e aparece o que o app responde sozinho
let vez = 0;
let pediu = "";
if (CEREBRO) fs.mkdirSync(CEREBRO, { recursive: true });
globalThis.fetch = (async (u: unknown, init?: { body?: unknown }) => {
  const url = typeof u === "string" ? u : String((u as { url?: string }).url ?? u);
  if (!url.includes("api.anthropic.com")) throw new Error("sem internet neste teste");
  const n = String(vez).padStart(3, "0");
  const b = JSON.parse(String(init?.body ?? "{}"));
  if (!pediu) {
    pediu = b.model;
    if (CEREBRO) {
      const sistema = Array.isArray(b.system) ? b.system.map((x: { text: string }) => x.text).join("\n\n") : String(b.system);
      const msg = b.messages.map((m: { content: unknown }) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
      fs.writeFileSync(path.join(CEREBRO, `${n}-pedido.txt`), `${sistema}\n\n=== MENSAGEM ===\n${msg}\n`);
      fs.writeFileSync(path.join(CEREBRO, "formato.json"), JSON.stringify(b.output_config?.format ?? null, null, 1));
    }
  }
  const r = CEREBRO ? path.join(CEREBRO, `${n}-resposta.json`) : "";
  if (r && fs.existsSync(r)) return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: fs.readFileSync(r, "utf8") }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { headers: { "content-type": "application/json" } });
  return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "sem cérebro neste teste" } }), { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } });
}) as typeof fetch;

type D = Record<string, any>;
const ganho = (month: string, descricao: string, tipo: string, valor: number, dia: number, status = "Recebido") => ({ month, descricao, tipo, valorSistema: null, ganhoManual: valor, status, valorRecebido: null, obs: null, dia });
/** Clientes inventados: "novo" (nada anotado), "simples" (salário e contas), "comissao" (várias fontes) e "apertado" (no vermelho). */
function montar(d: D, ops: any) {
  d.dicas = { vistas: [], desligadas: true };
  d.zapVideo = "x";
  if (PERFIL === "novo") return;
  d.comecoFeito = "2026-10-01"; d.settings.comecoEm = "2026-10-01";
  for (const k of ["2026-10", "2026-11", "2026-12"]) {
    ops.ensureMonth(d, k);
    d.incomes = d.incomes.filter((i: D) => i.month !== k);
    ops.addIncome(d, ganho(k, "Salário", "Fixo", PERFIL === "apertado" ? 1900 : 2800, 5));
  }
  const conta = (id: number, nome: string, valor: number, dia: number) => d.recurring.push({ id, conta: nome, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
  conta(101, "Aluguel", 1300, 10); conta(102, "Internet", 100, 15); conta(103, "Luz", 180, 20); conta(104, "Academia", 90, 18); conta(105, "Netflix", 45, 22);
  for (const month of ["2026-10", "2026-11"]) for (const recurringId of [101, 102, 103, 104, 105]) d.recurringPaid.push({ recurringId, month, pago: true });
  d.settings.cartao = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
  if (PERFIL === "comissao" || PERFIL === "apertado") {
    let id = 900;
    for (const [dt, conta, valor] of [["2026-10-03", "Mercado", 210], ["2026-10-09", "iFood", 62], ["2026-10-14", "Uber", 38], ["2026-10-22", "Mercado", 190], ["2026-11-04", "Mercado", 230], ["2026-11-11", "Farmácia", 55], ["2026-11-19", "iFood", 71], ["2026-11-25", "Mercado", 180], ["2026-12-04", "Mercado", 160], ["2026-12-10", "Uber", 24]] as const)
      d.bills.push({ id: id++, month: dt.slice(0, 7), conta, tipo: "Variável", dia: Number(dt.slice(8)), valor, pago: true, noCartao: false, origem: "app", createdAt: `${dt}T12:00:00Z` });
  }
  if (PERFIL === "comissao") {
    ops.addIncome(d, ganho("2026-10", "Comissão", "Outro", 900, 20)); ops.addIncome(d, ganho("2026-11", "Comissão", "Outro", 1350, 20));
    d.fontes = [{ id: "f1", nome: "Comissão", dias: [20], em: "2026-12-01T00:00:00Z" }, { id: "f2", nome: "Reembolso de combustível", dias: [10], de: 300, ate: 450, em: "2026-12-01T00:00:00Z" }, { id: "f3", nome: "Participação", dias: [], meses: [4, 10], de: 600, ate: 900, em: "2026-12-01T00:00:00Z" }];
    d.sobre = ["trabalha com vendas externas"];
  }
}
/** o que mudou nos dados, em poucas palavras */
function mudou(a: D, b: D): string {
  const out: string[] = [];
  const lista = (k: string, nome: (x: D) => string) => {
    const [x, y] = [a[k] ?? [], b[k] ?? []].map((l: D[]) => new Map(l.map((i) => [typeof i === "string" ? i : i.id, typeof i === "string" ? i : nome(i)])));
    for (const [i, t] of y) if (!x.has(i)) out.push(`+${k}: ${t}`); else if (x.get(i) !== t) out.push(`~${k}: ${x.get(i)} → ${t}`);
    for (const [i, t] of x) if (!y.has(i)) out.push(`-${k}: ${t}`);
  };
  lista("bills", (i) => `${i.conta} ${i.valor} dia ${i.dia}/${i.month}${i.noCartao ? " cartão" : ""}${i.pago ? "" : " (a pagar)"}`);
  lista("incomes", (i) => `${i.descricao} ${i.valorRecebido ?? i.ganhoManual ?? i.valorSistema} dia ${i.dia}/${i.month} ${i.tipo} ${i.status}`);
  lista("recurring", (i) => `${i.conta} ${i.valor} dia ${i.dia}${i.fim ? ` até ${i.fim}` : ""}`);
  lista("fontes", (i) => JSON.stringify({ ...i, id: undefined, em: undefined }));
  lista("sobre", String);
  lista("compromissos", (i) => JSON.stringify({ ...i, id: undefined }).slice(0, 160));
  lista("metas", (i) => JSON.stringify({ ...i, id: undefined }).slice(0, 160));
  for (const k of ["retornos", "esperando", "recurringPaid", "saldos", "limites", "dividas", "semIniciativa"]) if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) out.push(`${k}: ${JSON.stringify(k === "recurringPaid" ? (b[k] ?? []).slice((a[k] ?? []).length) : b[k] ?? null).slice(0, 220)}`);
  return out.join("\n   ") || "nada";
}

async function main() {
  const erro = console.error, aviso = console.warn;
  console.error = console.warn = () => {};
  const { criarUsuario } = await import("../../src/lib/usuarios");
  const { ADMIN, comUsuario, mutate, mutateDe, readDoc } = await import("../../src/lib/store");
  const { ops } = await import("../../src/lib/repo");
  const { runText } = await import("../../src/lib/commands");
  await mutateDe(ADMIN, (d: D) => { d.ai.limitUsd = 999; d.ai.tetoPessoaUsd = 0; });
  const out: string[] = [];
  let id = "";
  for (const f of frases) {
    vez++;
    pediu = "";
    if (!id || !SEGUIDA) {
      const r = await criarUsuario(`Pessoa ${vez}`, `cliente${vez}x`, `senha-cliente-${vez}-123`);
      id = r.usuario!.id;
      await comUsuario(id, () => mutate((d: D) => montar(d, ops)));
    }
    await comUsuario(id, async () => {
      const antes = structuredClone(await readDoc());
      let resp = "";
      let tipo = "";
      let botoes = "";
      try {
        const r: any = await runText(f, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(Date.parse(`${HOJE}T15:00:00Z`) + vez * 60_000) } as never);
        // no começo, a próxima pergunta vai junto ou logo depois
        resp = r.reply + (r.pergunta ? `\n   ── outra mensagem ──\n${r.pergunta.texto ?? r.pergunta}` : "");
        tipo = r.intents.map((i: D) => i.kind).join("+") || (r.coordenador ? "coordenador" : r.consultor ? "consultor" : "resposta pronta");
        botoes = (r.botoes ?? []).map((b: D) => `[${b.titulo}]`).join(" ");
      } catch (e) { resp = `ERRO: ${(e as Error).stack}`; }
      out.push(`#${String(vez).padStart(3, "0")} ${pediu ? "(foi ao cérebro)" : "(o app leu sozinho)"} ${tipo}\n👤 ${f}\n🏦 ${resp.replace(/\u00a0/g, " ")}${botoes ? `\n   ${botoes}` : ""}\n   mudou: ${mudou(antes, await readDoc())}\n`);
    });
  }
  console.error = erro; console.warn = aviso;
  if (SAIDA) { fs.writeFileSync(SAIDA, out.join("\n")); console.log(`${out.length} frases em ${SAIDA}`); } else console.log(out.join("\n"));
  fs.rmSync(dir, { recursive: true, force: true });
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
