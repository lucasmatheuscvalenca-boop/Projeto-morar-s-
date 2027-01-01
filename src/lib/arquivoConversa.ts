// Um arquivo mandado na conversa (app ou WhatsApp): PDF, foto, planilha do Excel, CSV ou OFX do banco. O mesmo caminho
// nos dois lugares: antes, o WhatsApp só aceitava foto e PDF.
import { runText, type RunResult } from "./commands";
import { comecouArquivo, comPergunta, noComeco } from "./comecoConversa";
import { todayISO } from "./dates";
import { csvParaTexto, ofxParaTexto } from "./extrato";
import { extratoDoCsv, extratoDoOfx } from "./extratoArquivo";
import { pareceFaturaCsv } from "./faturaArquivo";
import { receberFaturaCsv } from "./faturaLida";
import { mutate } from "./store";
import { randomUUID } from "node:crypto";
import { xlsxParaCsv } from "./xlsx";

export interface ArquivoMandado { dados: Buffer; nome?: string; mime: string; legenda?: string }

const ehPlanilha = (a: { nome?: string; mime: string }) => /\.xlsx$/i.test(a.nome ?? "") || /spreadsheetml/.test(a.mime);
const ehTexto = (a: { nome?: string; mime: string }) => /\.(csv|ofx|txt)$/i.test(a.nome ?? "") || /^text\//.test(a.mime) || /ofx|csv/i.test(a.mime);
const ehPdf = (a: { nome?: string; mime: string }) => /pdf/.test(a.mime) || /\.pdf$/i.test(a.nome ?? "");

/** O app sabe ler este arquivo? (o WhatsApp às vezes manda PDF e planilha sem dizer o tipo: vale o nome) */
export const seiLer = (a: { nome?: string; mime: string }) => ehPlanilha(a) || ehTexto(a) || ehPdf(a) || /^image\//.test(a.mime);
/** Extrato e fatura demoram para ler: o WhatsApp avisa que recebeu. */
export const demoraParaLer = (a: { nome?: string; mime: string }) => ehPdf(a) || ehPlanilha(a) || ehTexto(a);

/** O CSV do banco vem em UTF-8 ou no formato antigo do Windows ("Descri��o"). */
function comoTexto(b: Buffer): string {
  const t = b.toString("utf8");
  return t.includes("\uFFFD") ? b.toString("latin1") : t;
}

/** Um arquivo que não deu para ler: a pergunta do começo que esperava por ele vai junto do erro. */
export type ErroComPergunta = Error & { pergunta?: RunResult["pergunta"] };

/**
 * Lê um arquivo mandado na conversa. No começo guiado, a próxima pergunta sai só depois do último: os arquivos em
 * leitura ficam marcados (no WhatsApp chegam juntos), e o app diz se ainda faltam outros (`esperar`).
 */
export async function lerArquivo(a: ArquivoMandado, opts: { source: "app" | "whatsapp"; agora?: Date; esperar?: boolean }): Promise<RunResult> {
  const arquivo = randomUUID();
  const fim = { source: opts.source, hoje: todayISO(opts.agora), arquivo, esperar: opts.esperar };
  await comecouArquivo(arquivo);
  let r: RunResult;
  try {
    r = await lerUm(a, opts);
  } catch (e) {
    const q = await comPergunta(semTexto(), fim).catch(() => null);
    if (q?.pergunta && e instanceof Error) (e as ErroComPergunta).pergunta = q.pergunta;
    throw e;
  }
  return comPergunta(r, fim);
}

const semTexto = (): RunResult => ({ reply: "", changed: false, headline: "", intents: [], claude: false });

/** Quanto esperar por outro arquivo antes de perguntar: no WhatsApp eles chegam um a um, com segundos entre eles. */
const ESPERA_OUTRO = () => Number(process.env.ESPERA_DOS_ARQUIVOS ?? 8000);

/**
 * O mesmo no WhatsApp: a resposta de cada arquivo sai na hora (`responder`, ou `falhou`), e a pergunta do começo só
 * depois de um tempo sem chegar outro. Devolve a pergunta de quem foi o último, para mandar por fim.
 */
export async function lerArquivoDoZap(a: () => Promise<ArquivoMandado>, o: { agora?: Date; responder: (r: RunResult) => Promise<void>; falhou: (e: unknown) => Promise<void> }): Promise<RunResult["pergunta"]> {
  const arquivo = randomUUID();
  const hoje = todayISO(o.agora);
  await comecouArquivo(arquivo);
  try {
    await o.responder(await lerUm(await a(), { source: "whatsapp", agora: o.agora }));
  } catch (e) {
    await o.falhou(e).catch(() => {});
  }
  if (await noComeco(hoje).catch(() => false)) await new Promise((r) => setTimeout(r, ESPERA_OUTRO()));
  return (await comPergunta(semTexto(), { source: "whatsapp", hoje, arquivo })).pergunta;
}

async function lerUm(a: ArquivoMandado, opts: { source: "app" | "whatsapp"; agora?: Date }): Promise<RunResult> {
  const { source, agora } = opts;
  const semPergunta = true;
  const hoje = todayISO(agora);
  const deFatura = async (csv: string, rotulo: string): Promise<RunResult> => ({ ...(await receberFaturaCsv(csv, { source, hoje, rotulo, nome: a.nome })), intents: [], claude: false });
  // o extrato em arquivo do banco traz data, valor e saldo exatos; o que não tem cara de extrato segue como texto
  const doBanco = (lido: ReturnType<typeof extratoDoOfx>, texto: string, rotulo: string) =>
    lido ? runText("", { source, agora, semPergunta, rotulo, extratoArquivo: { lido, texto } }) : runText(texto, { source, agora, semPergunta, rotulo, doArquivo: true });
  if (ehPlanilha(a)) {
    const rotulo = `Planilha${a.nome ? ` (${a.nome})` : ""}`;
    let csv = "";
    try {
      csv = xlsxParaCsv(a.dados);
    } catch {
      return runText("", { source, agora, semPergunta, rotulo, prefixo: "Não consegui abrir essa planilha. Salve como .xlsx ou CSV e mande de novo." });
    }
    if (pareceFaturaCsv(csv)) return deFatura(csv, "Fatura do cartão em planilha");
    return doBanco(extratoDoCsv(csv, hoje, a.nome), csvParaTexto(csv), rotulo);
  }
  if (ehTexto(a)) {
    const bruto = comoTexto(a.dados);
    const ofx = /<OFX>|<STMTTRN>/i.test(bruto);
    // a fatura do cartão (date,title,amount): cada linha é compra no cartão, não gasto da conta
    if (!ofx && pareceFaturaCsv(bruto)) return deFatura(bruto, "Fatura do cartão em arquivo (CSV)");
    return doBanco(ofx ? extratoDoOfx(bruto) : extratoDoCsv(bruto, hoje, a.nome), ofx ? ofxParaTexto(bruto) : csvParaTexto(bruto), `Extrato em arquivo (${ofx ? "OFX" : "CSV"})`);
  }
  const pdf = ehPdf(a);
  const legenda = a.legenda?.trim() ?? "";
  const rotulo = pdf ? "Arquivo em PDF" : "Foto do comprovante";
  return runText(legenda, { source, agora, semPergunta, anexo: { base64: a.dados.toString("base64"), mime: pdf ? "application/pdf" : a.mime || "image/jpeg" }, rotulo: legenda ? `${rotulo}: ${legenda}` : rotulo });
}

/** Avisa "recebi" só uma vez quando chegam vários arquivos seguidos. */
export const avisarQueEstouLendo = () => mutate((d) => {
  if (d.lendoDesde && Date.now() - Date.parse(d.lendoDesde) < 3 * 60_000) return false;
  d.lendoDesde = new Date().toISOString();
  return true;
});
