// Apoio da revisão: monta uma pessoa de mentira, conversa e mostra como ficou. Vale nas duas versões.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
export const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rev-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin"; process.env.AUTH_SECRET = "teste"; process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
export const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
export type Saida = Partial<typeof nada> | null;
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
export const cerebro = (saida: Saida) => {
  globalThis.fetch = (async () => saida
    ? new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...saida }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: cabeca })
    : new Response("{}", { status: 400, headers: cabeca })) as typeof fetch;
};
cerebro(null);
export const acao = (tipo: string, descricao: string | null, valor: number | null, mais = {}) => ({ tipo, valor, descricao, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
export const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-09-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
export const ganho = (id: number, month: string, descricao: string, valor: number, dia: number | null, status = "Recebido", mais = {}) => ({ id, month, descricao, tipo: descricao === "Salário" ? "Fixo" : "Outro", valorSistema: null, ganhoManual: valor, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia, ...mais });
export const base = (d: any) => {
  d.incomes = [ganho(1, "2026-12", "Salário", 2800, 5), ganho(2, "2026-12", "Comissão", 800, 20, "Pendente"), ganho(3, "2026-12", "Freela do Bruno", 500, 28, "Pendente"), ganho(4, "2026-12", "Aula particular", 300, 30, "Pendente")];
  d.recurring = [conta(10, "Aluguel", 1300, 30), conta(11, "Internet", 100, 15)];
  d.recurringPaid = [{ recurringId: 11, month: "2026-12", pago: true }];
};
export const com = (mais: (d: any) => void) => (d: any) => { base(d); mais(d); };
export interface Fala { diz: (t: string, s?: Saida, hoje?: string) => Promise<string>; ler: () => Promise<any>; livre: (mes?: string, hoje?: string) => Promise<number>; estado: () => Promise<string>; dia: (h: string) => Promise<void> }
let n = 0;
export async function pessoa(hoje0: string, ini: (d: any) => void, fn: (f: Fala) => Promise<void>): Promise<void> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const { mesCalculado } = await import("../src/lib/perguntas");
  const id = (await criarUsuario(`Pessoa ${++n}`, `rev${n}`, `senha-rev-${n}-123`)).usuario!.id, mes = hoje0.slice(0, 7);
  let hoje = hoje0;
  await comUsuario(id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-09-01T12:00:00Z"; d.settings.comecoEm = "2026-09-01T12:00:00Z"; d.settings.metaGuardar = 0; d.settings.semDicas = true;
      d.months = ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"].filter((k) => k <= mes).map((key) => ({ key, guardado: null }));
      d.incomes = []; d.recurring = []; d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      ini(d);
    });
    const livre = async (k = hoje.slice(0, 7), h = hoje) => { const r = await getComputed(h); const m = mesCalculado(r.c, r.ds, k, h); return m ? Math.round(livreDoMes(m).livre * 100) / 100 : NaN; };
    await fn({
      dia: async (h) => { hoje = h; },
      diz: async (t, s = null, h) => { if (h) hoje = h; cerebro(s); const e = console.error, w = console.warn; console.warn = () => {}; console.error = (...x: unknown[]) => { if (s) console.log("   !! ERRO:", x.map(String).join(" ").slice(0, 300)); }; try { const r = await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() }); return String(r.reply).replace(/\u00a0/g, " ").replace(/\*/g, "") + ((r as any).botoes?.length ? `  [${(r as any).botoes.map((b: any) => b.titulo + "=" + b.texto).join(" | ")}]` : ""); } finally { console.error = e; console.warn = w; cerebro(null); } },
      ler: readDoc, livre,
      estado: async () => {
        const d: any = await readDoc(), meses = [...new Set([...d.incomes.filter((i: any) => !i.auto).map((i: any) => i.month)])].sort() as string[];
        const out = meses.map((m) => `   ${m}: ${d.incomes.filter((i: any) => i.month === m && !i.auto).map((i: any) => `${i.descricao} ${i.ganhoManual}${i.valorRecebido != null ? `(rec ${i.valorRecebido})` : ""} d${i.dia ?? "?"} ${i.status}${i.movidoDe ? ` mov:${i.movidoDe.slice(5)}` : ""}`).sort().join("; ")}`);
        if (d.bills.length) out.push(`   gastos: ${d.bills.map((b: any) => `${b.conta} ${b.valor} ${b.month}-${b.dia ?? "?"}${b.pago ? "" : " aberto"}`).join("; ")}`);
        out.push(`   fixas: ${d.recurring.map((r: any) => `${r.conta} ${r.valor} d${r.dia}`).join("; ")}`);
        if (d.fontes?.length) out.push(`   fontes: ${JSON.stringify(d.fontes.map((f: any) => ({ nome: f.nome, dias: f.dias, pula: f.pula, previsto: f.previsto })))}`);
        const ks = [hoje.slice(0, 7), hoje.slice(0, 7) === "2026-12" ? "2027-01" : "2027-02"];
        out.push(`   livre: ${ks[0]}=${await livre(ks[0])} ${ks[1]}=${await livre(ks[1])}`);
        return out.join("\n");
      },
    });
  });
}
export async function sonda(nome: string, hoje: string, ini: (d: any) => void, falas: (string | [string, Saida?, string?])[], soMudou = true): Promise<void> {
  await pessoa(hoje, ini, async (f) => {
    let antes = await f.estado();
    console.log(`\n### ${nome} (${hoje})`);
    for (const x of falas) {
      const [t, s, h] = typeof x === "string" ? [x] : x;
      const r = await f.diz(t, s ?? null, h);
      const dep = await f.estado();
      console.log(`> ${h ? `[${h}] ` : ""}${t}${s ? "   {cérebro}" : ""}\n< ${r.replace(/\n+/g, " / ").slice(0, 700)}`);
      console.log(dep === antes ? "   (nada mudou)" : dep);
      antes = dep;
    }
  });
}
