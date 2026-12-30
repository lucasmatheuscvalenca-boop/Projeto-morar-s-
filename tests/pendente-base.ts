// A pessoa inventada dos testes "pendente-*": o que ela não marcou (conta ou recebimento) passa de um mês para o outro.
// Salário de 3.000 no dia 5, luz de 200 no dia 10, internet de 100 no dia 20 e o mercado, que fecha o mês. Em dezembro sobram 200
// na conta, e ela não disse de duas coisas: a internet (100, a pagar) e a comissão do dia 22 (800, a receber). Sem rede.
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { after } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pendente-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
const redeDeVerdade = globalThis.fetch;
after(() => { globalThis.fetch = redeDeVerdade; fs.rmSync(dir, { recursive: true, force: true }); });

const Real = Date;
let agora = +new Real("2026-12-12T15:00:00Z");
class Parado extends Real { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(agora); } static now() { return agora; } }
(globalThis as any).Date = Parado;
export const relogio = (dia: string, hora = 12) => { agora = +new Real(`${dia}T${String(hora + 3).padStart(2, "0")}:00:00Z`); };

const pedir = createRequire(__filename);
pedir.extensions[".css"] = () => {};
Object.defineProperty(pedir("next/headers"), "cookies", { value: async () => ({ get: () => undefined, getAll: () => [] }), configurable: true });
Object.defineProperty(pedir("next/cache"), "revalidatePath", { value: () => {}, configurable: true });
const { createElement: h, Fragment } = pedir("react");
require.cache[require.resolve("../src/components/Folha")] = { id: "folha", filename: "folha", loaded: true, exports: { Folha: ({ titulo, gatilho, className, children }: any) => h(Fragment, null, h("button", { className }, gatilho), h("dialog", { "aria-label": titulo }, children)) } } as any;
const { AppRouterContext } = pedir("next/dist/shared/lib/app-router-context.shared-runtime");
const pintar = (el: unknown): Promise<string> => new Promise((ok, ruim) => {
  let t = ""; const p = new PassThrough(); p.on("data", (b) => { t += b; }); p.on("end", () => ok(t.replace(/<!-- -->/g, "")));
  const { pipe } = pedir("react-dom/server").renderToPipeableStream(h(AppRouterContext.Provider, { value: { push() {}, refresh() {}, replace() {}, prefetch() {} } }, el), { onAllReady: () => pipe(p), onError: ruim });
});
export const limpo = (html: string) => html.replace(/<span class="v-off"[^>]*>[^<]*<\/span>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ").trim();
export const trecho = (html: string, de: string, ate: string) => { const i = html.indexOf(de); return i < 0 ? "" : html.slice(i, html.indexOf(ate, i + de.length)); };
/** O que o formulário daquela linha manda quando ela toca. */
export const toque = (html: string, rotulo: RegExp): FormData | null => {
  const f = html.split("<form").find((x) => rotulo.test(x.split("</form>")[0]));
  if (!f) return null;
  const campos = new FormData();
  for (const [, nome, valor] of f.split("</form>")[0].matchAll(/name="(\w+)" value="([^"]*)"/g)) campos.set(nome, valor);
  return campos;
};

// quem lê está fora do ar: o app lê sozinho. Com `saida`, devolve o que o teste pediu
type Saida = Record<string, unknown>;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
/** o que o app mandou para quem lê, na última vez */
export const mandou = { texto: "" };
const cerebro = (saida: Saida | null) => {
  const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
  globalThis.fetch = (async (_url: unknown, o?: { body?: unknown }) => (mandou.texto = String(o?.body ?? ""), saida)
    ? new Response(JSON.stringify({ id: "msg", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...saida }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { headers: cabeca })
    : new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: 400, headers: cabeca })) as typeof fetch;
};
cerebro(null);

export type Doc = import("../src/lib/store").Doc;
type Conta = Doc["recurring"][number];
type Ganho = Doc["incomes"][number];
type Gasto = Doc["bills"][number];
export const conta = (id: number, nome: string, valor: number, dia: number | null, mais: Partial<Conta> = {}): Conta => ({ id, conta: nome, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: id, ...mais }) as Conta;
export const ganho = (id: number, month: string, descricao: string, valor: number, dia: number | null, status: Ganho["status"], mais: Partial<Ganho> = {}): Ganho => ({ id, month, descricao, tipo: "Outro", valorSistema: null, ganhoManual: valor, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia, ...mais }) as Ganho;
export const gasto = (id: number, month: string, nome: string, valor: number, dia: number | null, mais: Partial<Gasto> = {}): Gasto => ({ id, month, conta: nome, tipo: "Variável", dia, valor, pago: true, noCartao: false, origem: "app", obs: null, createdAt: `${month}-${String(dia ?? 1).padStart(2, "0")}T12:00:00Z`, ...mais }) as unknown as Gasto;

export interface Opcoes {
  /** a internet e a comissão de dezembro marcadas: quem marca tudo */
  tudo?: boolean;
  /** nunca marca conta nenhuma em dezembro */
  nunca?: boolean;
  /** o mercado de dezembro: com 2.600, sobram 200 na conta */
  mercado?: number;
  /** não tem comissão: só o salário */
  semComissao?: boolean;
  mexe?: (d: Doc) => void;
}
export const base = (o: Opcoes = {}) => (d: Doc) => {
  const meses = ["2026-10", "2026-11", "2026-12"], dez = "2026-12";
  d.comecoFeito = "2026-10-01T12:00:00Z";
  d.settings.comecoEm = "2026-10-01T12:00:00Z";
  d.settings.metaGuardar = 0;
  d.months = meses.map((key) => ({ key, guardado: 0 }));
  d.dicas = { vistas: [], desligadas: true } as unknown as Doc["dicas"];
  d.incomes = meses.map((m, i) => ganho(i + 1, m, "Salário", 3000, 5, "Recebido", { tipo: "Fixo" }));
  if (!o.semComissao) d.incomes.push(ganho(9, dez, "Comissão", 800, 22, o.tudo ? "Recebido" : "Pendente"));
  d.recurring = [conta(11, "Luz", 200, 10), conta(12, "Internet", 100, 20)];
  d.bills = meses.map((m, i) => gasto(40 + i, m, "Mercado", m === dez ? o.mercado ?? 2600 : 2700, 10));
  d.recurringPaid = meses.flatMap((month) => d.recurring.filter((r) => month !== dez || (!o.nunca && (o.tudo || r.id === 11))).map((r) => ({ recurringId: r.id, month, pago: true, paidAt: `${month}-20T12:00:00Z` })));
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
  o.mexe?.(d);
};

export interface Foto { livre: number; contas: number; ganhos: number; porDia: number; limite: number; dias: number; saldo: number; previsao: { base: number; fim: number; menor: number } | null; icone: number }
export interface Pessoa {
  dia: (d: string, hora?: number) => Promise<void>;
  /** um mês inteiro bem vivido: o salário cai no dia 5, as duas contas são pagas e o mercado leva 2.600 (sobram 100) */
  vive: (mes: string) => Promise<void>;
  /** no WhatsApp; com "app", na conversa do app */
  diz: (t: string, saida?: Saida | null, canal?: "whatsapp" | "app") => Promise<string>;
  ler: () => Promise<Doc>;
  muda: (g: (d: Doc) => void) => Promise<unknown>;
  foto: () => Promise<Foto>;
  /** o livre de um mês, em qualquer dia */
  livre: (mes: string) => Promise<number>;
  /** a soma do livre de todos os meses, e a do que entrou e saiu */
  soma: () => Promise<{ livre: number; ganhos: number; contas: number }>;
  quadro: () => Promise<string>;
  mes: (key?: string) => Promise<string>;
  agenda: (mes?: string) => Promise<string>;
}
let n = 0;
export async function pessoa(ini: (d: Doc) => void, comeca: string, fn: (f: Pessoa) => Promise<void>) {
  relogio(comeca);
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { hojeDoMes, livreDoMes } = await import("../src/lib/diaADia");
  const { apertoDoMes, projecaoSaldo } = await import("../src/lib/projecao");
  const { saldoDeHoje, saldoPeloAnotado } = await import("../src/lib/saldo");
  const { quadroDaPessoa } = await import("../src/lib/quadro");
  const { contasDoBadge } = await import("../src/lib/badge");
  const u = await criarUsuario(`Pessoa ${++n}`, `pendente${process.pid}x${n}`, `senha-de-teste-${n}-123`);
  await comUsuario(u.usuario!.id, async () => {
    await mutate((d) => { ini(d); });
    let hoje = comeca, hora = 12;
    const r2 = (v: number) => Math.round(v * 100) / 100;
    await fn({
      dia: async (d, h = 12) => { hoje = d; hora = h; relogio(d, h); await getComputed(d); },
      vive: async (mes) => {
        await getComputed(hoje);
        await mutate((d) => {
          for (const i of d.incomes) if (i.month === mes && i.descricao === "Salário") i.status = "Recebido";
          for (const r of [11, 12]) d.recurringPaid.push({ recurringId: r, month: mes, pago: true, paidAt: `${mes}-20T12:00:00Z` });
          d.bills.push(gasto(100 + Number(mes.slice(5)), mes, "Mercado", 2600, 9));
        });
      },
      diz: async (t, saida = null, canal = "whatsapp") => {
        cerebro(saida);
        let r: Awaited<ReturnType<typeof runText>>;
        try { r = await runText(t, { source: canal, today: hoje, hora, agora: new Date() }); } finally { cerebro(null); }
        agora += 30_000;
        return r.reply.replace(/\u00a0/g, " ").replace(/\*/g, "");
      },
      ler: readDoc,
      muda: (g) => mutate((d) => { g(d); }),
      foto: async () => {
        const { c, ds, doc } = await getComputed(hoje), m = c.overview.atual!, ap = apertoDoMes(c, m, doc, hoje), x = hojeDoMes(m, hoje, undefined, ap), p = projecaoSaldo(c, m, doc, hoje);
        return { livre: r2(livreDoMes(m).livre), contas: m.contas, ganhos: m.ganhos, porDia: x.porDia, limite: x.limite, dias: x.dias, saldo: saldoDeHoje(doc, c, "2026-10") ?? saldoPeloAnotado(doc, c, "2026-10"), previsao: p && { base: p.base, fim: p.fim.saldo, menor: p.menor.saldo }, icone: contasDoBadge(c, hoje, ds) };
      },
      livre: async (mes) => { const { c } = await getComputed(hoje); return r2(livreDoMes(c.months.find((v) => v.key === mes)!).livre); },
      soma: async () => { const { c } = await getComputed(hoje); const t = (g: (m: (typeof c.months)[number]) => number) => r2(c.months.reduce((a, m) => a + g(m), 0)); return { livre: t((m) => livreDoMes(m).livre), ganhos: t((m) => m.ganhos), contas: t((m) => m.contas) }; },
      quadro: async () => { const { c, ds, doc } = await getComputed(hoje); return quadroDaPessoa(doc, ds, c, hoje).replace(/\u00a0/g, " "); },
      mes: async (key) => pintar(await (await import("../src/components/MesView")).MesView({ mes: key ?? hoje.slice(0, 7) })),
      agenda: async (mes) => { const { default: A } = await import("../src/app/agenda/page") as any; return pintar(await (A.default ?? A)({ searchParams: Promise.resolve(mes ? { mes } : {}) })); },
    });
  });
}
