// O que NÃO é "o que falta receber muda de data": cada frase deixa o documento igual ao da versão que estava no ar antes do
// recebimento adiado, com o cérebro e sem ele. Na tabela, o que essa versão já mudava ("" = nada). Pessoa e valores inventados.
// Com RAIZ=<outra cópia> roda contra ela; com SAIDA=<arquivo>, guarda os documentos inteiros para comparar as duas.
import { after, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const L = `${process.env.RAIZ ?? path.join(__dirname, "..")}/src/lib`, dir = fs.mkdtempSync(path.join(os.tmpdir(), "nao-adia-"));
process.env.DATA_FILE = path.join(dir, "dados.json"); process.env.APP_PASSWORD = "senha-do-admin"; process.env.AUTH_SECRET = "teste"; process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-29T15:00:00.000Z") });
after(() => { mock.timers.reset(); fs.rmSync(dir, { recursive: true, force: true }); });

const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada>;
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
const cerebro = (saida: Saida | null) => {
  globalThis.fetch = (async () => saida
    ? new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...saida }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: cabeca })
    : new Response("{}", { status: 400, headers: cabeca })) as typeof fetch;
};
const acao = (tipo: string, descricao: string | null, valor: number | null, mais = {}) => ({ tipo, valor, descricao, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
const ganho = (id: number, month: string, descricao: string, valor: number, dia: number, status = "Recebido") => ({ id, month, descricao, tipo: descricao === "Salário" ? "Fixo" : "Outro", valorSistema: null, ganhoManual: valor, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia });
const HOJE = "2026-12-29";

/** o que mudou no documento, em uma linha: "+ganho Comissão 800 2027-01 dia 10 Pendente" */
const linhas = (d: any): string[] => [
  ...d.incomes.filter((i: any) => !i.auto).map((i: any) => `ganho ${i.descricao} ${i.ganhoManual} ${i.month} dia ${i.dia ?? "?"} ${i.status}`), ...d.bills.map((b: any) => `gasto ${b.conta} ${b.valor} ${b.month}`), ...d.recurring.map((r: any) => `conta ${r.conta} ${r.valor} dia ${r.dia}`),
  ...Object.keys(d).filter((k) => !["incomes", "bills", "recurring", "conversa", "actions", "seq", "months", "rev", "atividade", "dicas", "fontes", "esperando"].includes(k) && d[k] !== undefined).map((k) => `${k} ${JSON.stringify(d[k])}`),
  ...(d.fontes ?? []).map((f: any) => `fonte ${f.nome} dia ${f.dias} mês ${f.meses ?? "todos"}`), ...(d.esperando ? [`esperando ${d.esperando.nome}`] : []),
];
let n = 0;
async function diz(t: string, s: Saida | null): Promise<{ mudou: string; reply: string; doc: any }> {
  const { criarUsuario } = await import(`${L}/usuarios`), { comUsuario, mutate, readDoc } = await import(`${L}/store`), { runText } = await import(`${L}/commands`);
  const id = (await criarUsuario(`Pessoa ${++n}`, `naoadia${n}`, `senha-nao-${n}-123`)).usuario!.id;
  return comUsuario(id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-09-01T12:00:00Z"; d.settings.comecoEm = "2026-09-01T12:00:00Z"; d.settings.metaGuardar = 0; d.settings.semDicas = true;
      d.months = ["2026-09", "2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null })); d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      d.incomes = [ganho(1, "2026-12", "Salário", 2800, 5), ganho(2, "2026-12", "Comissão", 800, 20, "Pendente"), ganho(3, "2026-12", "Freela do Bruno", 500, 28, "Pendente"), ganho(4, "2026-12", "Aula particular", 300, 30, "Pendente")];
      d.recurring = [{ id: 10, conta: "Aluguel", valor: 1300, inicio: "2026-09-01", parcelas: null, tipo: "Fixa", dia: 30, ordem: 1 }, { id: 11, conta: "Internet", valor: 100, inicio: "2026-09-01", parcelas: null, tipo: "Fixa", dia: 15, ordem: 2 }];
      d.recurringPaid = [{ recurringId: 11, month: "2026-12", pago: true }];
    });
    const antes = linhas(await readDoc()), [w, e] = [console.warn, console.error], erros: string[] = [];
    cerebro(s); console.warn = () => {}; console.error = (...x: unknown[]) => { if (s) erros.push(x.map(String).join(" ").slice(0, 200)); };
    try {
      const r = await runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date() }), doc: any = await readDoc(), depois = linhas(doc);
      assert.deepEqual(erros, [], t);
      return { reply: String(r.reply).replace(/\u00a0/g, " "), doc, mudou: [...antes.filter((x) => !depois.includes(x)).map((x) => `-${x}`), ...depois.filter((x) => !antes.includes(x)).map((x) => `+${x}`)].join("; ") };
    } finally { console.warn = w; console.error = e; cerebro(null); }
  });
}
const fala = (resposta: string): Saida => ({ resposta });
const novo = (descricao: string, valor: number, mais = {}): Saida => ({ acoes: [acao("ganho_fixo", descricao, valor, { dia: 10, parcelas: 1, data: "2027-01-01", ...mais })] });

/** frase, o que o cérebro devolve, e o que muda na versão de antes: sem o cérebro e com ele */
const CASOS: [string, Saida, string, string][] = [
  // negativa
  ["a comissão não ficou pra janeiro", fala("Certo, a comissão continua em dezembro."), "", ""],
  ["não joga a comissão pra janeiro", fala("Certo, fica em dezembro."), "", ""],
  ["não é em janeiro que eu vou receber tudo", fala("Certo."), "", ""],
  ["a comissão não vai cair só em janeiro", fala("Certo, em dezembro também."), "", ""],
  ["nada passou para janeiro", fala("Certo."), "", ""],
  ["deixa tudo em dezembro, nada vai pra janeiro", fala("Combinado."), "", ""],
  ["não vou receber mais nada em dezembro, só dia 10 de janeiro", fala("Entendi."), "+ganho Salário 2800 2027-01 dia 10 Pendente; +ganho Salário 2800 2027-02 dia 5 Pendente", "+ganho Salário 2800 2027-01 dia 10 Pendente; +ganho Salário 2800 2027-02 dia 5 Pendente"],
  // "tudo", sem dizer receber
  ["deixa tudo para janeiro", fala("Tudo bem, a gente vê isso em janeiro."), "", ""],
  ["passa tudo pra janeiro", fala("As contas ou o que tem a receber?"), "", ""],
  ["o que eu tenho fica pra janeiro", fala("Boa ideia."), "", ""],
  ["tudo só vem dia 10 de janeiro", fala("O quê?"), "", ""],
  // um sai e outro fica
  ["a comissão ficou para janeiro, o freela cai esse mês mesmo", fala("Certo: a comissão em janeiro e o freela em dezembro."), "", ""],
  ["só a comissão que cai em dezembro, o resto só em janeiro", fala("Certo."), "+fonte Comissão dia  mês 12; +esperando Comissão", ""],
  ["tudo que falta receber só vem em janeiro, menos a comissão", fala("Certo, a comissão fica."), "", ""],
  ["tudo menos o freela do Bruno só cai dia 10 de janeiro", fala("Certo."), "+fonte Freela dia 10 mês 1; +esperando Freela", ""],
  ["a comissão e o freela do Bruno só caem dia 10 de janeiro", fala("Certo."), "+fonte Freela dia 10 mês 1; +esperando Freela", ""],
  ["a comissão só cai dia 10 de janeiro e o aluguel dia 12", fala("Certo."), "", ""],
  // ganho novo
  ["fechei uma aula de 300 em janeiro, só recebo dia 10", novo("Aula particular", 300), "", "+ganho Salário 2800 2027-01 dia 5 Pendente; +ganho Aula particular 300 2027-01 dia 10 Pendente"],
  ["a comissão de janeiro vai cair só dia 10, 800 reais", novo("Comissão", 800), "", "+ganho Salário 2800 2027-01 dia 5 Pendente; +ganho Comissão 800 2027-01 dia 10 Pendente"],
  ["a comissão de janeiro só cai dia 10", novo("Comissão", 800), "+fonte Comissão dia 10 mês 1; +esperando Comissão", "+ganho Salário 2800 2027-01 dia 5 Pendente; +ganho Comissão 800 2027-01 dia 10 Pendente"],
  ["coloca mais 800 de comissão pra dia 10 de janeiro", novo("Comissão", 800), "+ganho Salário 2800 2027-01 dia 5 Pendente; +gasto Coloca mais de comissão 800 2027-01", "+ganho Salário 2800 2027-01 dia 5 Pendente; +ganho Comissão 800 2027-01 dia 10 Pendente"],
  // pergunta e hipótese
  ["e se tudo que falta receber só cair em janeiro?", fala("Aí dezembro fica com menos."), "", ""],
  ["a comissão só cai dia 10 de janeiro?", fala("Está para o dia 20."), "", ""],
  ["o que falta receber em janeiro?", fala("Em janeiro, o salário."), "", ""],
  ["acho que a comissão só cai dia 10 de janeiro", fala("Quer que eu mude?"), "+fonte Comissão dia 10 mês 1; +esperando Comissão", ""],
  // de outra pessoa, de outra coisa, ou do que ela paga
  ["minha mãe só recebe dia 10 de janeiro", fala("Certo."), "", ""],
  ["o Bruno só vem em janeiro", fala("Que bom!"), "", ""],
  ["a consulta passa para 10 de janeiro", fala("Certo."), "", ""],
  ["a aula mudou pro dia 10", fala("A aula ou o pagamento dela?"), "", ""],
  ["só vou pagar tudo em janeiro", fala("Certo."), "", ""],
  ["as contas que faltam só vencem dia 10 de janeiro", fala("Quais?"), "", ""],
  ["o salário só cai dia 8", fala("O de janeiro?"), "-ganho Salário 2800 2026-12 dia 5 Recebido; +ganho Salário 2800 2026-12 dia 8 Recebido", "+ganho Salário 2800 2027-01 dia 8 Pendente; +ganho Salário 2800 2027-02 dia 5 Pendente"],
  ["recebi a comissão dia 28", { acoes: [acao("recebimento", "Comissão", null, { data: "2026-12-28" })] }, "-ganho Comissão 800 2026-12 dia 20 Pendente; +ganho Comissão 800 2026-12 dia 20 Recebido", "-ganho Comissão 800 2026-12 dia 20 Pendente; +ganho Comissão 800 2026-12 dia 20 Recebido"],
];
test("o que não é adiar não muda nada além do que já mudava", async () => {
  const saida: unknown[] = [], erradas: string[] = [];
  for (const [t, s, sem, comEle] of CASOS) for (const [c, esperado] of [[null, sem], [s, comEle]] as [Saida | null, string][]) {
    const r = await diz(t, c);
    saida.push({ t, cerebro: Boolean(c), mudou: r.mudou, reply: r.reply, doc: { ...r.doc, conversa: undefined } });
    if (r.mudou !== esperado) erradas.push(`${c ? "[com o cérebro] " : "[sem o cérebro] "}"${t}": ${r.mudou || "nada"} · ${r.reply.replace(/\n+/g, " / ").slice(0, 120)}`);
  }
  // o cérebro só conversou, sem perguntar nem fazer nada: também não muda nada a mais
  for (const [t, s, , comEle] of CASOS) for (const f of ["Certo.", "Combinado, fica para janeiro."]) {
    const r = await diz(t, fala(f)), esperado = s.acoes ? "" : comEle;
    saida.push({ t, cerebro: f, mudou: r.mudou, reply: r.reply, doc: { ...r.doc, conversa: undefined } });
    if (r.mudou !== esperado) erradas.push(`["${f}"] "${t}": ${r.mudou || "nada"} · ${r.reply.replace(/\n+/g, " / ").slice(0, 120)}`);
  }
  if (process.env.SAIDA) fs.writeFileSync(process.env.SAIDA, JSON.stringify(saida, null, 1));
  assert.deepEqual(erradas, []);
});
