// Conversa com o app como se fosse um cliente inventado, sem servidor, sem internet e sem gastar nada: mostra a resposta e o
// que mudou nos dados. Ver scripts/teste-conversa/LEIAME.md.
//   npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/conversar.ts "gastei 32 no almoço" "e ontem?" --seguida
//   … --frases scripts/teste-conversa/frases.txt --perfil comissao --cerebro /tmp/cerebro --saida /tmp/saida.txt
import { createHash } from "node:crypto";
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

// o Claude de mentira: guarda cada pedido em --cerebro (<n>-pedido.txt e <n>-formato.json; se a mesma frase fizer outro
// pedido, <n>b, <n>c…) e devolve a resposta que estiver lá (<n>-resposta.json). Sem ela, falha, e aparece o que o app
// responde sozinho
const num = (n: number) => String(n).padStart(3, "0");
const naPasta = (nome: string) => path.join(CEREBRO!, nome);
interface Chamada { nome: string; texto: string; status: "respondeu" | "sem resposta" | "recusada"; motivo?: string; escrita?: string }
let vez = 0;
let chamadas: Chamada[] = [];
/** na conversa seguida, um pedido sem resposta muda todos os que vêm depois: só ele fica gravado */
let esperando = "";
/** as respostas que estavam na pasta e eram de outra frase, guardadas com outro nome */
const trocadas = new Set<string>();

/** O que está fora do formato pedido (o pedaço de JSON Schema que a API usa), ou null se está certo. */
function foraDoFormato(v: any, f: any, onde = ""): string | null {
  const em = onde ? ` em "${onde}"` : "";
  if (!f || typeof f !== "object") return null;
  if (f.anyOf) return f.anyOf.some((x: any) => !foraDoFormato(v, x, onde)) ? null : `valor que não serve${em}: ${JSON.stringify(v)}`;
  if (f.enum) return f.enum.includes(v) ? null : `valor que não serve${em}: ${JSON.stringify(v)}`;
  if ("const" in f) return f.const === v ? null : `valor que não serve${em}: ${JSON.stringify(v)}`;
  const tipo = v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
  const tipos: string[] = [f.type ?? []].flat();
  if (tipos.length && !tipos.includes(tipo) && !(tipos.includes("integer") && Number.isInteger(v))) return `tipo errado${em}: veio ${tipo}, era ${tipos.join(" ou ")}`;
  if (tipo === "array") { for (const [i, x] of v.entries()) { const e = foraDoFormato(x, f.items, `${onde}[${i}]`); if (e) return e; } return null; }
  if (tipo !== "object") return null;
  for (const k of f.required ?? []) if (!(k in v)) return `falta o campo "${k}"${em}`;
  for (const [k, x] of Object.entries(v)) {
    if (!f.properties?.[k]) { if (f.additionalProperties === false) return `campo que não existe${em}: "${k}"`; continue; }
    const e = foraDoFormato(x, f.properties[k], onde ? `${onde}.${k}` : k);
    if (e) return e;
  }
  return null;
}

if (CEREBRO) {
  fs.mkdirSync(CEREBRO, { recursive: true });
  const daVolta = fs.readdirSync(CEREBRO);
  // os pedidos da rodada passada saem: fica só o que esta rodada pediu
  for (const a of daVolta) if (/^\d{3}[b-z]?-(pedido\.txt|formato\.json)$/.test(a)) fs.rmSync(naPasta(a));
  // de qual frase é cada resposta; na conversa seguida, também o que foi dito e respondido antes dela
  const registro = naPasta("frases.json");
  const antes: Record<string, string> = fs.existsSync(registro) ? JSON.parse(fs.readFileSync(registro, "utf8")) : {};
  let conversa = "";
  for (const [i, frase] of frases.entries()) {
    const n = num(i + 1);
    const chave = `${frase} | ${createHash("sha256").update(JSON.stringify([frase, PERFIL, HOJE, SEGUIDA, conversa])).digest("hex").slice(0, 16)}`;
    const dela = daVolta.filter((a) => new RegExp(`^${n}[b-z]?-resposta\\.json$`).test(a)).sort();
    if (antes[n] && antes[n] !== chave) for (const a of dela.splice(0)) { fs.renameSync(naPasta(a), naPasta(a.replace(".json", ".velha.json"))); trocadas.add(n); }
    antes[n] = chave;
    if (SEGUIDA) conversa += JSON.stringify([frase, ...dela.map((a) => fs.readFileSync(naPasta(a), "utf8"))]);
  }
  fs.writeFileSync(registro, JSON.stringify(antes, null, 1));
}

function atender(b: any): Chamada {
  const sistema = Array.isArray(b.system) ? b.system.map((x: { text: string }) => x.text).join("\n\n") : String(b.system);
  const msg = b.messages.map((m: { content: unknown }) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
  const texto = `${sistema}\n\n=== MENSAGEM ===\n${msg}\n`;
  // o mesmo pedido de novo (o outro modelo tentando) recebe a mesma resposta; depois de uma falha, o resto é só a reserva
  const igual = chamadas.find((c) => c.texto === texto) ?? chamadas.find((c) => c.status !== "respondeu");
  if (igual) return igual;
  const nome = num(vez) + (chamadas.length ? String.fromCharCode(97 + chamadas.length) : "");
  const c: Chamada = { nome, texto, status: "sem resposta" };
  chamadas.push(c);
  if (!CEREBRO) return c;
  if (esperando) { c.motivo = `falta responder ${esperando} antes`; return c; }
  const formato = b.output_config?.format ?? null;
  fs.writeFileSync(naPasta(`${nome}-pedido.txt`), texto);
  for (const a of [`${nome}-formato.json`, "formato.json"]) fs.writeFileSync(naPasta(a), JSON.stringify(formato, null, 1));
  const arq = naPasta(`${nome}-resposta.json`);
  if (fs.existsSync(arq)) {
    c.escrita = fs.readFileSync(arq, "utf8");
    try { c.motivo = foraDoFormato(JSON.parse(c.escrita), formato?.schema) ?? undefined; } catch { c.motivo = "não é um JSON"; }
    c.status = c.motivo ? "recusada" : "respondeu";
  } else if (trocadas.has(num(vez))) c.motivo = "a que estava na pasta era de outra frase ou de outra conversa, e virou .velha.json";
  if (SEGUIDA && c.status !== "respondeu") esperando = nome;
  return c;
}

globalThis.fetch = (async (u: unknown, init?: { body?: unknown }) => {
  const url = typeof u === "string" ? u : String((u as { url?: string }).url ?? u);
  if (!url.includes("api.anthropic.com")) throw new Error("sem internet neste teste");
  const b = JSON.parse(String(init?.body ?? "{}"));
  const c = atender(b);
  if (c.status === "respondeu") return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: c.escrita }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { headers: { "content-type": "application/json" } });
  return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "sem cérebro neste teste" } }), { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } });
}) as typeof fetch;

const soLetras = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** O que aconteceu com cada pedido da frase, e se o texto que o cérebro escreveu chegou à pessoa. */
function comoFoi(recebeu?: string): string {
  if (!chamadas.length) return "o app leu sozinho";
  return chamadas.map((c, i) => {
    let extra = c.motivo ? `, ${c.motivo}` : "";
    // se ele teve que refazer, o que vale é o último texto
    if (c.status === "respondeu" && recebeu !== undefined && i === chamadas.length - 1) {
      const dita = JSON.parse(c.escrita!)?.resposta;
      if (typeof dita === "string" && soLetras(dita) && !soLetras(recebeu).includes(soLetras(dita))) extra = ", mas o texto dele não saiu igual: o app trocou";
    }
    return `${chamadas.length > 1 ? `${c.nome} ` : ""}${c.status}${extra}`;
  }).join("; ");
}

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
  const placar: string[] = [];
  let id = "";
  for (const f of frases) {
    vez++;
    chamadas = [];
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
      // só o andamento, sem o que o app respondeu: quem faz o papel do cérebro lê isto e não a saída
      placar.push(`${num(vez)} ${comoFoi()}`);
      out.push(`#${String(vez).padStart(3, "0")} (${chamadas.length ? `foi ao cérebro${CEREBRO ? `: ${comoFoi(resp)}` : ""}` : "o app leu sozinho"}) ${tipo}\n👤 ${f}\n🏦 ${resp.replace(/\u00a0/g, " ")}${botoes ? `\n   ${botoes}` : ""}\n   mudou: ${mudou(antes, await readDoc())}\n`);
    });
  }
  console.error = erro; console.warn = aviso;
  if (SAIDA) { fs.writeFileSync(SAIDA, out.join("\n")); console.log(`${out.length} frases em ${SAIDA}`); if (CEREBRO) console.log(placar.join("\n")); } else console.log(out.join("\n"));
  fs.rmSync(dir, { recursive: true, force: true });
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
