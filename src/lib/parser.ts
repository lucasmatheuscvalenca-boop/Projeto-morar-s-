// Entende mensagens em português sem precisar de IA:
// "gastei 45,90 no mercado", "uber 23 ontem", "paguei o telefone", "recebi 900 do Dr. Silva",
// "guardei 1000", "fechei contrato de 15 mil com Dr. Fulano", "resumo", "desfazer".

import { addDays, daysInMonth, isoDate, monthKeyOf, parseISO } from "./dates";
import { parseValor } from "./money";
import { capitalize, fold } from "./text";

export type Consulta = "resumo" | "contas" | "receber" | "gastos" | "categorias" | "hoje" | "guardado";

export type Intent =
  | { kind: "gasto"; valor: number; descricao: string; data: string; noCartao: boolean; parcelas?: number }
  | { kind: "pagar"; descricao: string; valor: number | null; data: string }
  | { kind: "recebimento"; de: string; valor: number | null }
  | { kind: "guardar"; valor: number; /** plano onde guardou ("no morar só") */ destino?: string }
  | { kind: "contrato"; cliente: string; valor: number }
  | { kind: "consulta"; tipo: Consulta; filtro?: string }
  | { kind: "saldo"; valor: number }
  | { kind: "lancarDiferenca" }
  | { kind: "desfazer" }
  | { kind: "nada" }
  | { kind: "ajuda" }
  | { kind: "desconhecido"; texto: string };

const AMOUNT = /(r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*(?:mil|k)\b)?(\s*(?:reais|real|contos?|pilas?)\b)?/g;

interface Amount {
  start: number;
  end: number;
  valor: number;
  marked: boolean;
  decimals: boolean;
}

function findAmounts(t: string): Amount[] {
  const out: Amount[] = [];
  for (const m of t.matchAll(AMOUNT)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    const before = t.slice(Math.max(0, start - 6), start);
    const after = t.slice(end, end + 2);
    if (/\bdia\s*$/.test(before)) continue; // "dia 12"
    if (/[\/:]$/.test(before) || /^[\/:x%h]/.test(after) || /^\s*(x|vezes|h|horas?|%|º|ª)\b/.test(t.slice(end, end + 7))) continue;
    if (/[a-z]$/.test(t.slice(Math.max(0, start - 1), start))) continue; // parte de palavra
    const valor = parseValor(m[0]);
    if (valor == null || valor === 0) continue;
    out.push({ start, end, valor, marked: Boolean(m[1] || m[3] || m[4]), decimals: /[.,]\d{1,2}$/.test(m[2]) && !/\.\d{3}/.test(m[2]) });
  }
  return out;
}

function pickAmount(list: Amount[], f = ""): Amount | null {
  // "corrida 99 23" / "99 pop 18": o 99 é o aplicativo, não o valor
  if (list.length > 1) list = list.filter((a) => !(a.valor === 99 && !a.marked && !a.decimals && /^99$/.test(f.slice(a.start, a.end).trim())));
  if (!list.length) return null;
  return (
    list.find((a) => a.marked) ??
    list.find((a) => a.decimals) ??
    [...list].sort((a, b) => b.valor - a.valor)[0]
  );
}

const RE = {
  nada: /^\s*(nada( hoje| por hoje| hj)?|hoje (eu )?nao gastei( nada)?|nao gastei( nada)?( hoje| hj)?|sem gastos?( hoje| hj)?|nenhum gasto( hoje| hj)?|zero (gasto|hoje)|dia sem gastos?)\s*[.!]*\s*$/,
  desfazer: /^\s*(desfaz|desfazer|desfaca|cancela|cancelar|undo|apaga(r)? (o )?ultimo|errei|volta)\b/,
  ajuda: /^\s*(oi+|ola|ajuda|menu|help|comandos|como funciona|\?|bom dia|boa tarde|boa noite|e ?ai|opa|start)\b/,
  guardar: /\b(guardei|guardar|guardo|guardado|poupei|economizei|investi|reservei|separei|apliquei|coloquei na reserva)\b|\b(botei|coloquei|mandei|joguei|transferi|passei)\b.*\b(na|pra|para a|pra a|no) (poupanca|reserva|investimento|cofrinho|caixinha)\b/,
  contrato: /\b(fechei|fechamos|fechou|contratos?|vendi)\b/,
  receber: /\b(recebi|recebido|recebemos|caiu|cairam|entrou|entraram|ganhei|me pagou|me pagaram|depositou|depositaram|me transferiu|me mandou)\b/,
  pagar: /\b(paguei|pagar|pago|quitei|quitar|paga)\b/,
  gastoVerb: /\b(acabei de |acabo de |eu |ja )?(gastei|gastar|gasto|gastou|comprei|compra|comprar|saiu|sairam|foi|foram|torrei|desembolsei|paguei|pagar|pago|quitei|paga|tomei|comi|bebi|botei|coloquei|deu|custou|ficou em|ficou)\b/g,
  receberVerb: /\b(recebi|recebido|recebemos|caiu|cairam|entrou|entraram|ganhei|me pagou|me pagaram|pagou|pagaram|depositou|depositaram|me transferiu|me mandou)\b/g,
  guardarVerb: /\b(guardei|guardar|guardo|guardado|poupei|economizei|investi|reservei|separei|apliquei|coloquei na reserva|na reserva|na poupanca)\b/g,
  contratoVerb: /\b(fechei|fechamos|fechou|um|novo|contratos?|vendi|no valor|valor)\b/g,
  credito: /\b(no |de |com |pelo |via )?(cartao de credito|credito|no cartao|cartao)\b/g,
  meio: /\b(no |via |pelo |de |em |com )?(pix|debito|dinheiro|especie)\b/g,
  datas: /\b(hoje|ontem|anteontem|agora(?: pouco)?|dia \d{1,2}(?:\/\d{1,2})?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/g,
  moeda: /r\$|\b(reais|real|contos?|pilas?)\b/g,
  parcelas: /\b(em\s*)?\d{1,2}\s*(x|vezes)\b|\bparcelad[oa]\b/g,
  saldo: /^\s*(o\s+)?(meu\s+)?saldo(\s+(no|do|da|na)\s+(banco|conta))?(\s+(atual|hoje|agora))?(\s+(e|esta|ta|de))?\s*:?\s*(r\$\s*)?-?[\d.]+(,\d{1,2})?\s*$|^\s*tenho\s+(r\$\s*)?[\d.]+(,\d{1,2})?\s+(reais\s+)?(na conta|no banco)\s*$/,
  lancarDif: /^\s*(lancar|lanca|lance)\s+(a\s+)?diferenca\s*$/,
};

const EDGE_WORDS = /^(no|na|nos|nas|com|de|do|da|dos|das|em|pra|pro|para|um|uma|o|a|os|as|e|por|mais|so|ai|la|que|isso|ja|agora|com o|com a)$/;

function clean(original: string, folded: string, remove: RegExp[], extra: [number, number][] = []): string {
  const mask = new Array(original.length).fill(false);
  for (const [s, e] of extra) for (let i = s; i < e; i++) mask[i] = true;
  for (const re of remove) {
    const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    for (const m of folded.matchAll(r)) for (let i = m.index ?? 0; i < (m.index ?? 0) + m[0].length; i++) mask[i] = true;
  }
  let s = Array.from({ length: original.length }, (_, i) => (mask[i] ? " " : original[i])).join("");
  s = s.replace(/[!?;]+/g, " ").replace(/\s+/g, " ").trim();
  // tira preposições soltas nas pontas
  let words = s.split(" ").filter(Boolean);
  while (words.length && EDGE_WORDS.test(fold(words[0]).replace(/[.,:]/g, ""))) words.shift();
  while (words.length && EDGE_WORDS.test(fold(words[words.length - 1]).replace(/[.,:]/g, ""))) words.pop();
  return words.join(" ").replace(/^[,.:\-–—\s]+|[,.:\-–—\s]+$/g, "");
}

function resolveDate(folded: string, today: string): string {
  if (/\banteontem\b/.test(folded)) return addDays(today, -2);
  if (/\bontem\b/.test(folded)) return addDays(today, -1);
  const t = parseISO(today);
  const dm = folded.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (dm) {
    const d = Number(dm[1]);
    const m = Number(dm[2]);
    let y = dm[3] ? Number(dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : t.y;
    if (m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)) {
      let iso = isoDate(y, m, d);
      if (!dm[3] && iso > today) iso = isoDate(y - 1, m, d);
      return iso;
    }
  }
  const dd = folded.match(/\bdia (\d{1,2})\b/);
  if (dd) {
    const d = Number(dd[1]);
    if (d >= 1 && d <= 31) {
      if (d <= t.d) return isoDate(t.y, t.m, d);
      const prev = monthKeyOf(addDays(isoDate(t.y, t.m, 1), -1));
      const p = parseISO(prev);
      return isoDate(p.y, p.m, Math.min(d, daysInMonth(p.y, p.m)));
    }
  }
  return today;
}

/** "quanto gastei com mercado" → "mercado"; "quanto gastei esse mês" → "". */
function filtroGasto(f: string): string {
  const m = f.match(/\b(?:gastei|gastos?|gastando|foi|saiu)\b\s+(?:(?:ate agora|esse mes|este mes|no mes|nesse mes|neste mes|em|ate hoje)\s+)*(?:com|de|em|no|na|nos|nas)\s+(.+)$/);
  if (!m) return "";
  return m[1]
    .replace(/[?!.]+/g, " ")
    .replace(/\b(esse|este|nesse|neste|no|do) mes\b|\bate agora\b|\bate hoje\b|\bem (novembro|dezembro|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro)\b/g, " ")
    .replace(/^(o|a|os|as)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function consultaComFiltro(f: string): { tipo: Consulta; filtro?: string } | null {
  if (/\b(meta|metas|guardei|guardado|guardar|poupanca|reserva|economizei)\b/.test(f) && /\b(quanto|qual|quais|como|minha|minhas|e a|e as|ja|falta|status|esta|ta)\b/.test(f)) return { tipo: "guardado" };
  if (/\b(gastei|gastos?)\b.*\bhoje\b|\bhoje\b.*\b(gastei|gastos?)\b/.test(f)) return { tipo: "hoje" };
  if (/\b(quanto|qual|quais|como|onde|mostra|me (manda|mostra|diz))\b.*\b(gastei|gastos?|gastando)\b|\b(gastos?|gastei) (com|de|em|por) |\bcategorias?\b|\bonde (mais )?gastei\b/.test(f)) {
    const filtro = filtroGasto(f);
    return filtro ? { tipo: "categorias", filtro } : { tipo: "categorias" };
  }
  const c = consulta(f);
  return c ? { tipo: c } : null;
}

function consulta(f: string): Consulta | null {
  if (/\b(a receber|receber|quem (me )?deve|falta receber|pendentes?)\b/.test(f)) return "receber";
  if (/\b(contas|a pagar|boletos?|vencimentos?|vence|falta pagar|o que falta)\b/.test(f)) return "contas";
  if (/\b(gastos|lancamentos|extrato|ultimos|historico|o que gastei)\b/.test(f)) return "gastos";
  if (/\b(resumo|saldo|como (estou|to|esta|ta|tou)|quanto (posso|ainda|sobrou|tenho|resta|falta|da pra)|situacao|balanco|status|posso gastar)\b/.test(f)) return "resumo";
  return null;
}

type Kind = "gasto" | "pagar" | "recebimento" | "guardar" | "contrato";

function segmentKind(f: string): Kind | null {
  if (RE.guardar.test(f)) return "guardar";
  if (RE.contrato.test(f)) return "contrato";
  if (RE.receber.test(f) && !/\bpaguei\b/.test(f)) return "recebimento";
  if (/\b(fulano|ele|ela|cliente)\b.*\bpagou\b/.test(f) || /\bpagaram\b/.test(f)) return "recebimento";
  if (RE.pagar.test(f)) return "pagar";
  if (/\b(gastei|gastar|gasto|comprei|compra|saiu|torrei|almocei|jantei|lanchei|abasteci|tomei|comi|bebi)\b/.test(f)) return "gasto";
  return null;
}

// Verbos que já dizem o que foi: "almocei 32 no japa" vira "Almoço no japa".
const VERBO_NOME: [RegExp, string][] = [
  [/\balmocei\b/i, "almoço"],
  [/\bjantei\b/i, "jantar"],
  [/\blanchei\b/i, "lanche"],
  [/\b(abasteci|enchi o tanque)\b/i, "combustível"],
  [/\bfiz (a )?feira\b/i, "feira"],
  [/\bfiz (o )?mercado\b|\bfiz (as )?compras do m[eê]s\b/i, "mercado"],
  [/\bcortei o cabelo\b/i, "cabelo"],
];

function normalizar(texto: string): string {
  let t = texto;
  for (const [re, nome] of VERBO_NOME) t = t.replace(re, nome);
  return t;
}

function parseSegment(texto: string, today: string, inherited: Kind | null): Intent | null {
  const original = normalizar(texto);
  const f = fold(original);
  const amounts = findAmounts(f);
  const amt = pickAmount(amounts, f);
  const kind = segmentKind(f) ?? inherited;
  const amtSpan: [number, number][] = amt ? [[amt.start, amt.end]] : [];

  if (!amt) {
    if (kind === "pagar") {
      const descricao = clean(original, f, [RE.gastoVerb, RE.datas, RE.meio]);
      return descricao ? { kind: "pagar", descricao, valor: null, data: resolveDate(f, today) } : null;
    }
    if (kind === "recebimento") {
      const de = clean(original, f, [RE.receberVerb, RE.datas, RE.meio]);
      return de ? { kind: "recebimento", de, valor: null } : null;
    }
    return null;
  }

  switch (kind) {
    case "guardar": {
      const destino = clean(original, f, [RE.guardarVerb, RE.moeda, RE.datas, /\b(botei|coloquei|mandei|joguei|transferi|passei|hoje|ontem|mais|reais|real)\b/g], amtSpan);
      return destino ? { kind: "guardar", valor: amt.valor, destino } : { kind: "guardar", valor: amt.valor };
    }
    case "contrato": {
      const cliente = clean(original, f, [RE.contratoVerb, RE.moeda, RE.datas], amtSpan);
      return { kind: "contrato", cliente: cliente || "Novo contrato", valor: amt.valor };
    }
    case "recebimento": {
      const de = clean(original, f, [RE.receberVerb, RE.moeda, RE.datas, RE.meio], amtSpan);
      return { kind: "recebimento", de, valor: amt.valor };
    }
    case "pagar": {
      const descricao = clean(original, f, [RE.gastoVerb, RE.moeda, RE.datas, RE.meio], amtSpan);
      return { kind: "pagar", descricao: capitalize(descricao) || "Pagamento", valor: amt.valor, data: resolveDate(f, today) };
    }
    default: {
      const noCartao = /\b(cartao de credito|credito|no cartao)\b/.test(f) && !/\bdebito\b/.test(f);
      const descricao = clean(original, f, [RE.gastoVerb, RE.moeda, RE.datas, RE.meio, RE.credito, RE.parcelas], amtSpan);
      const px = f.match(/\b(\d{1,2})\s*(?:x|vezes)\b/);
      const parcelas = noCartao && px ? Math.min(48, parseInt(px[1], 10)) : 0;
      return { kind: "gasto", valor: amt.valor, descricao: capitalize(descricao) || "Gasto", data: resolveDate(f, today), noCartao, ...(parcelas > 1 ? { parcelas } : {}) };
    }
  }
}

/** Separa "gastei 50 no mercado e 20 na farmácia" em dois lançamentos. */
function segments(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\n+/)) {
    const parts = line.split(/,\s+|;\s*|\s+e\s+|\s+tambem\s+/i);
    let buf = "";
    for (const p of parts) {
      if (!buf) buf = p;
      else if (/\d/.test(p) && /\d/.test(buf)) {
        out.push(buf);
        buf = p;
      } else buf = `${buf} e ${p}`;
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out;
}

export function parseMessage(text: string, today: string): Intent[] {
  const raw = (text ?? "").trim();
  if (!raw) return [{ kind: "ajuda" }];
  const f = fold(raw);
  const hasAmount = findAmounts(f).length > 0;

  if (RE.desfazer.test(f)) return [{ kind: "desfazer" }];
  if (RE.lancarDif.test(f)) return [{ kind: "lancarDiferenca" }];
  if (RE.saldo.test(f)) {
    const a = pickAmount(findAmounts(f), f);
    if (a) return [{ kind: "saldo", valor: a.valor }];
  }
  if (RE.nada.test(f)) return [{ kind: "nada" }];
  if (!hasAmount) {
    if (RE.ajuda.test(f) && f.length < 25) return [{ kind: "ajuda" }];
    const acao = /^\s*(eu |ja |acabei de )?(paguei|quitei|recebi|caiu|entrou|me pagou|me pagaram|ganhei)\b/.test(f);
    const cf = consultaComFiltro(f);
    if (cf && !acao) return [{ kind: "consulta", ...cf }];
    const c = consulta(f);
    const k = segmentKind(f);
    if (k === "pagar" || k === "recebimento") {
      const it = parseSegment(raw, today, null);
      if (it) return [it];
    }
    if (c) return [{ kind: "consulta", tipo: c }];
    return [{ kind: "desconhecido", texto: raw }];
  }

  const intents: Intent[] = [];
  let inherited: Kind | null = null;
  for (const seg of segments(raw)) {
    const it = parseSegment(seg, today, inherited);
    if (it) {
      intents.push(it);
      if (it.kind === "gasto" || it.kind === "pagar" || it.kind === "recebimento" || it.kind === "guardar" || it.kind === "contrato") inherited = it.kind;
    }
  }
  return intents.length ? intents : [{ kind: "desconhecido", texto: raw }];
}
