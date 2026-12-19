// Pagamento por aproximação: depois que o atalho do iPhone anota o gasto, o app pergunta se está certo.
// No WhatsApp, com botões (Certo, Corrigir, Apagar), só quando a janela de 24 horas da Meta está aberta
// (a pessoa mandou mensagem para o Banqueiro nas últimas 24 horas) e abaixo da trava do mês: aí entra na cota grátis.
// Fora da janela a Meta só aceita modelo aprovado, que é cobrado: aí quem avisa é a notificação do atalho
// e a conversa do app ("Errado? Mande corrigir").
import { valorDoAtalho } from "./atalho";
import { categorizarCom } from "./categorias";
import { money } from "./money";
import { ops } from "./repo";
import { mudarCompra } from "./compraNaFatura";
import type { Bill } from "./finance";
import { mutate, readDoc, type Doc } from "./store";
import { fold } from "./text";
import { usaWhatsapp } from "./usuarios";
import type { Botao } from "./whatsapp";
import { avisoNoZap } from "./zapAvisos";
import { avisoPng } from "./cartaoZap";

export { janelaAberta } from "./zapAvisos";

/** Os botões voltam como mensagem ("cmd:aprox ok 12" vira "aprox ok 12"). */
export const botoesAproximacao = (id: number): Botao[] => [
  { id: `cmd:aprox ok ${id}`, titulo: "✅ Certo" },
  { id: `cmd:aprox corrigir ${id}`, titulo: "✏️ Corrigir" },
  { id: `cmd:aprox apagar ${id}`, titulo: "🗑️ Apagar" },
];

export const textoAproximacao = (valor: number, lugar: string) => `💳 *Pagamento por aproximação*\nAnotei *${money(valor)}* em *${lugar}*. Está certo?`;

/** Como o toque no botão aparece na conversa ("aprox ok 12" → "✅ Certo"). */
export function rotuloDoBotao(text: string): string | null {
  const m = BOTAO.exec(fold(text).replace(/\s+/g, " ").trim());
  return m ? (m[1] === "ok" ? "✅ Certo" : m[1] === "corrigir" ? "✏️ Corrigir" : "🗑️ Apagar") : null;
}

const PEDE_CERTO = "Qual é o certo? Mande o valor, o lugar ou os dois. Por exemplo: *32,50*, *Farmácia São João* ou *32,50 na Farmácia São João*.";
const SUMIU = "Esse pagamento não está mais anotado.";
const BOTAO = /^aprox (ok|corrigir|apagar) (\d+)$/;
const ERRADO = /^((ta|esta|ficou) )?(errado|errada|corrigir|corrige|corrija)( (isso|o valor|o lugar|o local|ai))?[.!]*$/;

/**
 * Depois que o atalho anotou: guarda qual gasto foi (para "corrigir" achar) e, se não custa nada, pergunta no
 * WhatsApp. Roda nos dados de quem pagou.
 */
export async function depoisDaAproximacao(uid: string, valor: number, lugar: string): Promise<{ billId: number | null; whatsapp: boolean }> {
  const billId = await mutate((d) => {
    const ult = [...d.actions].reverse().find((a) => !a.undone && Date.now() - Date.parse(a.createdAt) < 120_000 && a.undo?.some((u) => u.op === "deleteBill"));
    const op = ult?.undo?.find((u): u is { op: "deleteBill"; id: number } => u.op === "deleteBill");
    if (!op) return null;
    d.aprox = { billId: op.id, valor, lugar, em: new Date().toISOString() };
    // na conversa do app, logo depois do "Anotado": como corrigir
    const resp = [...d.conversa].reverse().find((m) => m.de === "banqueiro");
    if (resp && !/mande \*corrigir\*/.test(resp.texto)) resp.texto = `${resp.texto}\n\nPagamento por aproximação: se o valor ou o lugar estiver errado, mande *corrigir*.`.slice(0, 3000);
    return op.id;
  });
  if (billId == null) return { billId, whatsapp: false };
  // a pessoa já confirmou este lugar 3 vezes seguidas: não pergunta mais (corrigir continua valendo)
  if (((await readDoc()).aproxCertos?.[chaveDoLugar(lugar)] ?? 0) >= CERTOS_PARA_CONFIAR) return { billId, whatsapp: false };
  // só com a janela aberta e abaixo da trava do mês (o avisoNoZap confere tudo)
  if (!(await usaWhatsapp(uid))) return { billId, whatsapp: false };
  return { billId, whatsapp: await avisoNoZap("Está certo?", botoesAproximacao(billId), {
      naConversa: false,
      imagem: () => avisoPng({ tag: "APROXIMAÇÃO", titulo: `${money(valor)} em ${lugar}`, corpo: "Anotei este pagamento por aproximação." }),
      semImagem: textoAproximacao(valor, lugar),
    }),
  };
}

/** "32,50", "foi na Farmácia", "32,50 na Farmácia São João", "o valor é 32,50": o valor e/ou o lugar certo. */
export function lerCorrecao(raw: string): { valor: number | null; lugar: string | null } | null {
  const t = raw.replace(/\s+/g, " ").trim();
  if (!t || t.length > 70 || /\n/.test(raw.trim())) return null;
  const f = fold(t);
  // outra coisa (um gasto novo, uma pergunta, um comando): não é a correção
  if (/\?|\b(gastei|paguei|recebi|guardei|quanto|saldo|apaga|desfaz\w*|ajuda|cancela)\b/.test(f)) return null;
  const m = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*reais)?/i.exec(t);
  const valor = m ? valorDoAtalho(m[1]) : null;
  const resto = (m ? `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}` : t)
    .replace(/^\s*(?:(?:o\s+)?(?:certo|valor|lugar|local)\s*(?:é|e|era|foi|:)\s*|foi\s+|era\s+|é\s+)/i, "")
    .replace(/^\s*(?:no|na|em|de|do|da)\s+/i, "")
    .replace(/\s+(?:no|na|em|de)\s*$/i, "")
    .replace(/[.!,;:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  const lugar = /[a-zà-ú]{2}/i.test(resto) ? `${resto[0].toUpperCase()}${resto.slice(1)}`.slice(0, 60) : null;
  if (valor == null && !lugar) return null;
  return { valor, lugar };
}

type Resposta = { reply: string; changed: boolean; headline: string };

/** Depois de 3 "Certo" seguidos no mesmo lugar, o app confia e para de perguntar ali. Corrigir ou apagar zera a conta. */
export const CERTOS_PARA_CONFIAR = 3;
const chaveDoLugar = (lugar: string) => fold(lugar).replace(/\s+/g, " ").trim().slice(0, 60);
function contarCerto(d: Doc, lugar: string): number {
  const k = chaveDoLugar(lugar);
  if (!k) return 0;
  const todos = { ...(d.aproxCertos ?? {}) };
  delete todos[k];
  const n = Math.min((d.aproxCertos?.[k] ?? 0) + 1, CERTOS_PARA_CONFIAR);
  // guarda os 150 lugares mais recentes
  d.aproxCertos = Object.fromEntries([...Object.entries(todos).slice(-149), [k, n]]);
  return n;
}
function zerarCertos(d: Doc, lugar: string): void {
  const k = chaveDoLugar(lugar);
  if (d.aproxCertos && k in d.aproxCertos) delete d.aproxCertos[k];
}

function corrigir(d: Doc, id: number, c: { valor: number | null; lugar: string | null }, source: string): Resposta {
  delete d.aprox;
  const b = d.bills.find((x) => x.id === id);
  if (!b) return { reply: SUMIU, changed: false, headline: "" };
  zerarCertos(d, b.conta);
  const patch: Partial<Omit<Bill, "id" | "createdAt">> = {};
  if (c.valor != null && Math.abs(c.valor - b.valor) > 0.005) patch.valor = c.valor;
  if (c.lugar && fold(c.lugar).trim() !== fold(b.conta).trim()) {
    patch.conta = c.lugar;
    patch.categoria = categorizarCom(c.lugar, d.regrasCategoria);
  }
  if (!Object.keys(patch).length) return { reply: `Já está assim: *${money(b.valor)}* em *${b.conta}*.`, changed: false, headline: "" };
  const antes = `${money(b.valor)} em ${b.conta}`;
  const { undo } = mudarCompra(d, id, patch);
  ops.log(d, source, `Corrigiu o pagamento por aproximação: ${antes}`, undo);
  const nb = d.bills.find((x) => x.id === id)!;
  return { reply: `Corrigi: ${antes} → *${money(nb.valor)} em ${nb.conta}*. Se foi engano, mande *desfazer*.`, changed: true, headline: `Corrigiu ${nb.conta}` };
}

/**
 * Os botões da confirmação e a correção que vem depois. Devolve null quando a mensagem não é sobre o
 * pagamento por aproximação (aí ela segue o caminho normal).
 */
export async function responderAproximacao(text: string, source: string): Promise<Resposta | null> {
  const f = fold(text).replace(/\s+/g, " ").trim();
  const botao = BOTAO.exec(f);
  if (!botao) {
    const doc = await readDoc();
    const ap = doc.aprox;
    if (!ap) return null;
    const agora = Date.now();
    // depois de "Corrigir" (até 30 minutos): o valor e/ou o lugar certo
    if (ap.corrigindo && agora - Date.parse(ap.corrigindo) < 30 * 60_000) {
      const c = lerCorrecao(text);
      if (c) return mutate((d) => corrigir(d, ap.billId, c, source));
      // outra mensagem: a correção fica de lado
      await mutate((d) => {
        if (d.aprox) delete d.aprox.corrigindo;
      });
      return null;
    }
    // "errado" ou "corrigir" digitado até 3 horas depois, sem nada anotado no meio: o mesmo que tocar em Corrigir
    const ultima = [...doc.actions].reverse().find((a) => !a.undone);
    const ehOUltimo = ultima?.undo?.some((u) => u.op === "deleteBill" && u.id === ap.billId);
    if (ERRADO.test(f) && ehOUltimo && agora - Date.parse(ap.em) < 3 * 3600_000) {
      await mutate((d) => {
        if (d.aprox) d.aprox.corrigindo = new Date().toISOString();
      });
      return { reply: `${money(ap.valor)} em ${ap.lugar}. ${PEDE_CERTO}`, changed: false, headline: "" };
    }
    return null;
  }
  const acao = botao[1];
  const id = Number(botao[2]);
  return mutate((d): Resposta => {
    const b = d.bills.find((x) => x.id === id);
    if (!b) {
      if (d.aprox?.billId === id) delete d.aprox;
      return { reply: SUMIU, changed: false, headline: "" };
    }
    if (acao === "ok") {
      if (d.aprox?.billId === id) delete d.aprox;
      const confia = contarCerto(d, b.conta) >= CERTOS_PARA_CONFIAR;
      return { reply: `Fechado ✅ Ficou anotado: *${money(b.valor)}* em *${b.conta}*.${confia ? `\n\nJá acertei ${CERTOS_PARA_CONFIAR} vezes em *${b.conta}*: não pergunto mais aí. Se um dia vier errado, mande *corrigir*.` : ""}`, changed: false, headline: "" };
    }
    if (acao === "apagar") {
      if (d.aprox?.billId === id) delete d.aprox;
      zerarCertos(d, b.conta);
      const { undo } = mudarCompra(d, id, null);
      ops.log(d, source, `Apagou o pagamento por aproximação: ${b.conta} ${money(b.valor)}`, undo);
      return { reply: `Apaguei *${b.conta}* (${money(b.valor)}). Se foi engano, mande *desfazer*.`, changed: true, headline: `Apagou ${b.conta}` };
    }
    d.aprox = { billId: id, valor: b.valor, lugar: b.conta, em: d.aprox?.billId === id ? d.aprox.em : new Date().toISOString(), corrigindo: new Date().toISOString() };
    return { reply: PEDE_CERTO, changed: false, headline: "" };
  });
}
