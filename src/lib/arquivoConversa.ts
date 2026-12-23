// Um arquivo mandado na conversa (app ou WhatsApp): PDF, foto, planilha do Excel, CSV ou OFX do banco. O mesmo caminho
// nos dois lugares: antes, o WhatsApp só aceitava foto e PDF.
import { runText, type RunResult } from "./commands";
import { todayISO } from "./dates";
import { csvParaTexto, ofxParaTexto } from "./extrato";
import { pareceFaturaCsv } from "./faturaArquivo";
import { receberFaturaCsv } from "./faturaLida";
import { mutate } from "./store";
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

export async function lerArquivo(a: ArquivoMandado, opts: { source: "app" | "whatsapp"; agora?: Date }): Promise<RunResult> {
  const { source, agora } = opts;
  const hoje = todayISO(agora);
  const deFatura = async (csv: string, rotulo: string): Promise<RunResult> => ({ ...(await receberFaturaCsv(csv, { source, hoje, rotulo, nome: a.nome })), intents: [], claude: false });
  if (ehPlanilha(a)) {
    const rotulo = `Planilha${a.nome ? ` (${a.nome})` : ""}`;
    let csv = "";
    try {
      csv = xlsxParaCsv(a.dados);
    } catch {
      return runText("", { source, agora, rotulo, prefixo: "Não consegui abrir essa planilha. Salve como .xlsx ou CSV e mande de novo." });
    }
    if (pareceFaturaCsv(csv)) return deFatura(csv, "Fatura do cartão em planilha");
    return runText(csvParaTexto(csv), { source, agora, rotulo });
  }
  if (ehTexto(a)) {
    const bruto = comoTexto(a.dados);
    const ofx = /<OFX>|<STMTTRN>/i.test(bruto);
    // a fatura do cartão (date,title,amount): cada linha é compra no cartão, não gasto da conta
    if (!ofx && pareceFaturaCsv(bruto)) return deFatura(bruto, "Fatura do cartão em arquivo (CSV)");
    return runText(ofx ? ofxParaTexto(bruto) : csvParaTexto(bruto), { source, agora, rotulo: `Extrato em arquivo (${ofx ? "OFX" : "CSV"})` });
  }
  const pdf = ehPdf(a);
  const legenda = a.legenda?.trim() ?? "";
  const rotulo = pdf ? "Arquivo em PDF" : "Foto do comprovante";
  return runText(legenda, { source, agora, anexo: { base64: a.dados.toString("base64"), mime: pdf ? "application/pdf" : a.mime || "image/jpeg" }, rotulo: legenda ? `${rotulo}: ${legenda}` : rotulo });
}

/** Avisa "recebi" só uma vez quando chegam vários arquivos seguidos. */
export const avisarQueEstouLendo = () => mutate((d) => {
  if (d.lendoDesde && Date.now() - Date.parse(d.lendoDesde) < 3 * 60_000) return false;
  d.lendoDesde = new Date().toISOString();
  return true;
});
