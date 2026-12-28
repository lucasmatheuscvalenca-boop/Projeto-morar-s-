// WhatsApp Cloud API (Meta).
import crypto from "node:crypto";
import { PERGUNTA_CANCELA, PERGUNTA_DE_HOJE, PERGUNTA_SE_APAGA } from "./cancelarApp";
import type { WaEffective } from "./config";
import { monthKeyOf, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { MARCA, MARCA_NO_TITULO } from "./modoTeste";
import { pushAll } from "./push";
import { ADMIN, comEnviado, comUsuario, mutateDe, noModoTeste } from "./store";
import { prendeReal } from "./text";

const GRAPH = "https://graph.facebook.com";

/** Confere a assinatura X-Hub-Signature-256 que a Meta manda em cada webhook. */
export function verifySignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const got = header.slice(7);
  if (got.length !== expected.length || !/^[0-9a-f]+$/i.test(got)) return false;
  return crypto.timingSafeEqual(Buffer.from(got, "hex"), Buffer.from(expected, "hex"));
}

const digits = (s: string) => s.replace(/\D/g, "");

/**
 * Compara números aceitando o "9" extra dos celulares brasileiros
 * (a Meta às vezes manda 55 81 9xxxx-xxxx e às vezes 55 81 xxxx-xxxx).
 */
export function sameNumber(a: string, b: string): boolean {
  const x = digits(a);
  const y = digits(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const br = (n: string) => (n.startsWith("55") && (n.length === 12 || n.length === 13) ? { ddd: n.slice(2, 4), tail: n.slice(-8) } : null);
  const bx = br(x);
  const by = br(y);
  return Boolean(bx && by && bx.ddd === by.ddd && bx.tail === by.tail);
}

export function normalizeBR(n: string): string {
  // "081 99999-0000" (com o zero da operadora) e "0055…" são o mesmo número
  let d = digits(n).replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d;
}

export interface IncomingMessage {
  id: string;
  /** Número de quem mandou; pode vir vazio quando a Meta manda só o ID (BSUID). */
  from: string;
  userId?: string;
  type: string;
  text: string;
  /** Foi um toque num botão ou numa lista: o texto já é o pedido exato. */
  botao?: true;
  /** O botão (ou a lista) saiu numa mensagem do modo teste: nunca vale na conta de verdade (modoTeste.ts). */
  deTeste?: true;
  /** Foto, documento ou áudio: o id para baixar na Meta. */
  media?: { id: string; mime: string; /** o nome do arquivo (documento) */ nome?: string };
  /** Quando a pessoa mandou (a Meta pode entregar atrasado). */
  enviadaEm?: Date;
}

/** O começo do id dos botões que saem no modo teste. */
const DE_TESTE = "t:";

export function extractMessages(payload: any): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      // o ID do WhatsApp (BSUID) vem em messages[].from_user_id e em contacts[].user_id; com nome de usuário e o número
      // escondido, `from` e `wa_id` podem não vir
      const contatos: any[] = change?.value?.contacts ?? [];
      const idDoContato = (m: any): unknown => (m.from ? contatos.find((c) => c?.wa_id === m.from) : contatos.length === 1 ? contatos[0] : undefined)?.user_id;
      for (const m of change?.value?.messages ?? []) {
        const bsuid = m.from_user_id ?? m.user_id ?? idDoContato(m);
        let text = "", deTeste = false;
        if (m.type === "text") text = m.text?.body ?? "";
        else if (m.type === "button") text = m.button?.text ?? "";
        else if (m.type === "interactive") {
          // botões e listas do app mandam um id "cmd:…" com a mensagem que o toque representa ("cmd:sim" → "sim")
          const r = m.interactive?.button_reply ?? m.interactive?.list_reply;
          const veio = String(r?.id ?? "");
          deTeste = veio.startsWith(`${DE_TESTE}cmd:`);
          const id = deTeste ? veio.slice(DE_TESTE.length) : veio;
          text = id.startsWith("cmd:") ? id.slice(4) : String(r?.title ?? "");
        }
        else if (m.type === "image" || m.type === "document" || m.type === "video") text = m[m.type]?.caption ?? "";
        const md = m.type === "image" || m.type === "document" || m.type === "audio" ? m[m.type] : null;
        const media = md?.id ? { id: String(md.id), mime: String(md.mime_type ?? ""), ...(md.filename ? { nome: String(md.filename).slice(0, 120) } : {}) } : undefined;
        // a hora em que foi mandada (segundos); só vale se for plausível (até 7 dias atrás, que é até quando a Meta tenta entregar, e não no futuro)
        const ts = Number(m.timestamp) * 1000;
        const enviadaEm = Number.isFinite(ts) && ts > Date.now() - 7 * 86400000 && ts <= Date.now() + 60_000 ? new Date(ts) : undefined;
        out.push({ id: String(m.id), from: m.from ? String(m.from) : "", userId: bsuid ? String(bsuid) : undefined, type: String(m.type), text, ...(m.type === "button" || m.type === "interactive" ? { botao: true as const } : {}), ...(deTeste ? { deTeste: true as const } : {}), ...(media ? { media } : {}), ...(enviadaEm ? { enviadaEm } : {}) });
      }
    }
  }
  return out;
}

/** Situação das mensagens que o app mandou (entregue, lida, falhou), para o registro do servidor. */
export function extractStatuses(payload: any): { status: string; erro: string | null; categoria?: string }[] {
  const out: { status: string; erro: string | null; categoria?: string }[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      for (const s of change?.value?.statuses ?? []) {
        const e = s?.errors?.[0];
        out.push({ status: String(s?.status ?? "?"), erro: e ? `(#${e.code}) ${e.title ?? ""} ${e.error_data?.details ?? e.message ?? ""}`.trim() : null, ...(s?.pricing?.category ? { categoria: String(s.pricing.category) } : {}) });
      }
    }
  }
  return out;
}

async function graph(cfg: WaEffective, pathPart: string, init: { method?: string; body?: unknown; query?: Record<string, string>; token?: string } = {}) {
  const url = new URL(`${GRAPH}/${cfg.apiVersion}/${pathPart}`);
  for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.set(k, v);
  const token = init.token ?? cfg.token;
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    // a Meta travada não pode comer o tempo da mensagem inteira (a função tem 60 s para tudo)
    signal: AbortSignal.timeout(15_000),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.error_user_msg || json?.error?.message || `erro ${res.status}`;
    throw Object.assign(new Error(msg), { status: res.status, codigo: json?.error?.code });
  }
  return json;
}

/** Número brasileiro com e sem o 9 depois do DDD (a Meta às vezes usa um, às vezes o outro). */
export function variantesBR(n: string): string[] {
  const d = digits(n);
  if (d.startsWith("55") && d.length === 12) return [d, `${d.slice(0, 4)}9${d.slice(4)}`];
  if (d.startsWith("55") && d.length === 13 && d[4] === "9") return [d, `${d.slice(0, 4)}${d.slice(5)}`];
  return [d];
}

/**
 * Troca a foto do perfil do número do banqueiro no WhatsApp (o que as pessoas veem na conversa).
 * A Meta pede três passos: abrir um envio no app, mandar a imagem e entregar o "recibo" ao perfil do número.
 * Devolve null quando deu certo ou a frase do erro.
 */
export async function trocarFotoPerfil(cfg: WaEffective, foto: Buffer, mime = "image/jpeg"): Promise<string | null> {
  if (!cfg.token || !cfg.phoneNumberId) return "O WhatsApp não está conectado.";
  try {
    let appId = cfg.appId;
    if (!appId) {
      const dbg = await graph(cfg, "debug_token", { query: { input_token: cfg.token, access_token: cfg.token }, token: "" });
      appId = dbg?.data?.app_id ? String(dbg.data.app_id) : null;
    }
    if (!appId) return "Não achei o app da Meta pelo token. Preencha o App ID em “Campos avançados”.";
    const envio = await graph(cfg, `${appId}/uploads`, { method: "POST", query: { file_name: "meu-banqueiro.jpg", file_length: String(foto.length), file_type: mime } });
    const idEnvio = String(envio?.id ?? "");
    if (!idEnvio.startsWith("upload:")) return "A Meta não abriu o envio da foto.";
    const res = await fetch(`${GRAPH}/${cfg.apiVersion}/${idEnvio}`, {
      method: "POST",
      headers: { Authorization: `OAuth ${cfg.token}`, file_offset: "0", "Content-Type": mime },
      body: new Uint8Array(foto),
      signal: AbortSignal.timeout(20_000),
    });
    const recibo: any = await res.json().catch(() => ({}));
    if (!res.ok || !recibo?.h) return recibo?.error?.error_user_msg || recibo?.error?.message || "A Meta não recebeu a foto.";
    await graph(cfg, `${cfg.phoneNumberId}/whatsapp_business_profile`, { method: "POST", body: { messaging_product: "whatsapp", profile_picture_handle: String(recibo.h) } });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** Manda uma mensagem (texto, botões, lista ou imagem). Devolve true se a Meta aceitou. */
async function enviar(cfg: WaEffective, to: string, corpo: Record<string, unknown>, oque: string): Promise<boolean> {
  if (!cfg.token || !cfg.phoneNumberId) {
    console.log(`[whatsapp] não configurado — ${oque} não enviado`);
    return false;
  }
  // Tenta o número como veio; se a Meta disser que não está na lista de permitidos
  // (#131030, comum no Brasil por causa do 9), tenta o outro formato e o número cadastrado,
  // este só quando é o mesmo telefone (mesmos 8 últimos dígitos): nunca manda a resposta de uma pessoa para outra.
  const mesmoTelefone = (a: string, b: string) => digits(a).slice(-8) === digits(b).slice(-8) && digits(a).length >= 8;
  const cadastrado = cfg.allowedNumber && mesmoTelefone(cfg.allowedNumber, to) ? variantesBR(cfg.allowedNumber) : [];
  const candidatos = [...new Set([...variantesBR(to), ...cadastrado])];
  const mandar = (numero: string) => graph(cfg, `${cfg.phoneNumberId}/messages`, { method: "POST", body: { messaging_product: "whatsapp", recipient_type: "individual", to: numero, ...corpo } });
  for (const [i, numero] of candidatos.entries()) {
    try {
      // a Meta tropeçou (erro 5xx: não entregou): tenta mais uma vez. Se só demorou, não: pode ter entregado, e iria em dobro
      await mandar(numero).catch(async (e) => {
        if (!((e as { status?: number })?.status! >= 500)) throw e;
        await new Promise((r) => setTimeout(r, 1000));
        return mandar(numero);
      });
      await contarEnvio(to, corpo);
      console.log(i > 0 ? `[whatsapp] ${oque} enviado no formato alternativo (tentativa ${i + 1})` : `[whatsapp] ${oque} enviado`);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes("131030") || i === candidatos.length - 1) {
        await registrarErro(`whatsapp: enviar ${oque}`, msg);
        await seFaltaPagamento((e as { codigo?: unknown })?.codigo);
        return false;
      }
    }
  }
  return false;
}

// No modo teste, tudo que sai começa dizendo que é teste, e é aqui que isso entra (todo envio passa por uma destas quatro):
// no texto e na legenda, a primeira linha; nos botões e na lista, o título da mensagem.
const comMarca = (t: string): string => (noModoTeste() ? `${MARCA}\n\n${t}`.trimEnd() : t);
const idDoBotao = (id: string): string => (noModoTeste() ? `${DE_TESTE}${id}` : id);
/** O texto embaixo de uma imagem ou de um vídeo. Se a marca não couber junto, vai antes, sozinha: cortar levaria a pergunta do fim. */
async function legendaMarcada(cfg: WaEffective, to: string, t: string): Promise<string> {
  const junto = comMarca(t);
  if (junto === t || junto.length <= 1024) return junto;
  await sendText(cfg, to, "");
  return t;
}

export async function sendText(cfg: WaEffective, to: string, text: string): Promise<boolean> {
  return enviar(cfg, to, { type: "text", text: { preview_url: false, body: cabeNoZap(prendeReal(comMarca(text))) } }, "texto");
}

/** O WhatsApp aceita até 4.096 letras: a resposta mais longa para no fim de uma linha e diz onde está o resto. */
export function cabeNoZap(t: string): string {
  if (t.length <= 4000) return t;
  const corte = t.lastIndexOf("\n", 3880);
  return `${t.slice(0, corte > 2000 ? corte : 3880).trimEnd()}\n\n_A lista continua no app: meubanqueiro.com_`;
}

/** A Meta dá 1.000 mensagens de atendimento grátis por mês no número. */
export const COTA_GRATIS = 1000;
/** Daqui para cima, nada sai sozinho pelo WhatsApp (as respostas seguem). */
export const LIMITE_AVISOS_MES = 900;

/**
 * Conta as mensagens que o app mandou no mês (no documento do administrador: o número do Banqueiro é um só).
 * Ao chegar em 900 e em 1.000, avisa o administrador no celular.
 */
async function contarEnvio(to: string, corpo: Record<string, unknown>): Promise<void> {
  const mes = monthKeyOf(todayISO());
  const texto = JSON.stringify(corpo), perguntou = PERGUNTA_CANCELA.test(texto) || PERGUNTA_DE_HOJE.test(texto) || texto.includes(PERGUNTA_SE_APAGA);
  const n = await mutateDe(ADMIN, (d) => {
    d.zapMes = d.zapMes?.mes === mes ? { mes, n: d.zapMes.n + 1 } : { mes, n: 1 };
    // na mesma gravação: o app falou com ela, e o "sim" que vier agora é desta mensagem (suporte.ts)
    const u = d.usuarios?.find((x) => x.whatsapp && sameNumber(x.whatsapp, to));
    if (u && perguntou) delete u.disseEm;
    else if (u) u.disseEm = new Date().toISOString();
    return d.zapMes.n;
  }).catch((e) => (console.error("[whatsapp] não contei o envio:", e instanceof Error ? e.message : e), 0));
  const aviso =
    n === LIMITE_AVISOS_MES
      ? { title: `WhatsApp: ${LIMITE_AVISOS_MES} mensagens no mês`, body: "Os resumos pararam até o mês virar. As respostas seguem; a partir de 1.000 a Meta cobra cada mensagem." }
      : n === COTA_GRATIS
        ? { title: "WhatsApp passou da cota grátis", body: "1.000 mensagens neste mês: até o mês virar, a Meta cobra cada resposta. Veja em Gestão → O app → WhatsApp." }
        : null;
  if (aviso) await comUsuario(ADMIN, () => pushAll({ ...aviso, url: "/gestao#whatsapp", tag: "whatsapp-cota" })).catch(() => 0);
}

/**
 * Sem forma de pagamento na conta da Meta, o que passa das 1.000 grátis do mês não chega em ninguém (erro 131042): a pessoa
 * escreve e fica sem resposta. Quem cuida do app fica sabendo na hora (uma vez por dia) e vê em "Precisa de você".
 */
export async function seFaltaPagamento(codigo: unknown): Promise<void> {
  if (!/\b131042\b/.test(String(codigo))) return;
  const agora = new Date().toISOString();
  const avisar = await mutateDe(ADMIN, (d) => {
    const antes = d.saude?.zapSemPagamento;
    d.saude = { ...(d.saude ?? {}), zapSemPagamento: agora };
    return !antes || todayISO(new Date(antes)) !== todayISO();
  }).catch(() => false);
  if (avisar) await comUsuario(ADMIN, () => pushAll({ title: "O WhatsApp parou de responder", body: "As mensagens grátis do mês acabaram e falta a forma de pagamento na Meta. Cadastre um cartão no Gerenciador do WhatsApp.", url: "/gestao#whatsapp", tag: "whatsapp-pagamento" })).catch(() => 0);
}

/**
 * A Meta cobra (e pode barrar) quem usa o WhatsApp para um robô de assunto geral. O banqueiro só fala do dinheiro da
 * pessoa, então não é o caso; se um dia ela classificar assim, quem cuida do app fica sabendo na hora (uma vez por dia).
 */
export async function seViramRoboGeral(categoria: string | undefined): Promise<void> {
  if (!/general_purpose_ai/i.test(categoria ?? "")) return;
  const chave = `robo-geral:${todayISO()}`;
  const avisar = await mutateDe(ADMIN, (d) => {
    if (d.sent.includes(chave)) return false;
    d.sent = comEnviado(d.sent, chave);
    return true;
  }).catch(() => false);
  if (!avisar) return;
  await registrarErro("whatsapp: a Meta classificou o app como assistente de uso geral", categoria);
  await comUsuario(ADMIN, () => pushAll({ title: "WhatsApp: a Meta mudou a cobrança", body: "Ela classificou o banqueiro como robô de assunto geral, que paga por mensagem. Vale contestar no Gerenciador do WhatsApp.", url: "/gestao#whatsapp", tag: "whatsapp-robo" })).catch(() => 0);
}

/** Um botão de resposta: o id volta para o app quando a pessoa toca ("cmd:sim" vira a mensagem "sim"). */
export interface Botao {
  id: string;
  /** até 20 letras */
  titulo: string;
}

export type Cabecalho = { tipo: "video" | "image"; link: string } | { tipo: "image"; id: string } | { tipo: "text"; texto: string };

/** Mensagem com até 3 botões embaixo (e, se quiser, um vídeo ou imagem em cima). */
export async function sendButtons(cfg: WaEffective, to: string, texto: string, botoes: Botao[], extra: { cabecalho?: Cabecalho; rodape?: string } = {}): Promise<boolean> {
  const h: Cabecalho | undefined = extra.cabecalho ?? (noModoTeste() ? { tipo: "text", texto: MARCA_NO_TITULO } : undefined);
  const corpo = prendeReal(texto);
  const header = !h ? undefined : h.tipo === "text" ? { type: "text", text: h.texto.slice(0, 60) } : { type: h.tipo, [h.tipo]: "id" in h ? { id: h.id } : { link: h.link } };
  return enviar(cfg, to, {
    type: "interactive",
    interactive: {
      type: "button",
      ...(header ? { header } : {}),
      body: { text: (extra.cabecalho ? await legendaMarcada(cfg, to, corpo) : corpo).slice(0, 1024) },
      ...(extra.rodape ? { footer: { text: extra.rodape.slice(0, 60) } } : {}),
      action: { buttons: botoes.slice(0, 3).map((b) => ({ type: "reply", reply: { id: idDoBotao(b.id).slice(0, 256), title: b.titulo.slice(0, 20) } })) },
    },
  }, "botões");
}

export interface LinhaLista {
  id: string;
  /** até 24 letras */
  titulo: string;
  /** até 72 letras */
  descricao?: string;
}

/** Mensagem com um botão que abre uma lista de opções (até 10). */
export async function sendList(cfg: WaEffective, to: string, texto: string, botao: string, secoes: { titulo: string; linhas: LinhaLista[] }[], rodape?: string): Promise<boolean> {
  return enviar(cfg, to, {
    type: "interactive",
    interactive: {
      type: "list",
      ...(noModoTeste() ? { header: { type: "text", text: MARCA_NO_TITULO } } : {}),
      body: { text: prendeReal(texto).slice(0, 1024) },
      ...(rodape ? { footer: { text: rodape.slice(0, 60) } } : {}),
      action: {
        button: botao.slice(0, 20),
        sections: secoes.map((s) => ({
          title: s.titulo.slice(0, 24),
          rows: s.linhas.map((l) => ({ id: idDoBotao(l.id).slice(0, 200), title: l.titulo.slice(0, 24), ...(l.descricao ? { description: l.descricao.slice(0, 72) } : {}) })),
        })),
      },
    },
  }, "lista");
}

/** Sobe uma imagem para a Meta e devolve o id dela (vale por 30 dias). */
export async function uploadMedia(cfg: WaEffective, data: Buffer, mime: string, nome: string): Promise<string> {
  const fd = new FormData();
  fd.set("messaging_product", "whatsapp");
  fd.set("type", mime);
  fd.set("file", new Blob([new Uint8Array(data)], { type: mime }), nome);
  const res = await fetch(`${GRAPH}/${cfg.apiVersion}/${cfg.phoneNumberId}/media`, { method: "POST", headers: { Authorization: `Bearer ${cfg.token}` }, body: fd, signal: AbortSignal.timeout(20_000) });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json?.id) throw new Error(json?.error?.message || `erro ${res.status} ao subir a imagem`);
  return String(json.id);
}

/** Manda uma imagem já subida, com a legenda embaixo. */
export async function sendImage(cfg: WaEffective, to: string, mediaId: string, legenda: string): Promise<boolean> {
  const texto = await legendaMarcada(cfg, to, prendeReal(legenda));
  return enviar(cfg, to, { type: "image", image: { id: mediaId, ...(texto ? { caption: texto.slice(0, 1024) } : {}) } }, "imagem");
}

/**
 * "digitando…" enquanto o banqueiro pensa (marca como lida junto). A Meta mostra por até 25 segundos ou até a resposta
 * chegar: numa leitura longa, renova. Devolve quem para. Não é uma mensagem: não conta nas 1.000 do mês.
 */
export async function digitando(cfg: WaEffective, messageId: string): Promise<() => void> {
  if (!cfg.token || !cfg.phoneNumberId) return () => {};
  const mandar = () => graph(cfg, `${cfg.phoneNumberId}/messages`, { method: "POST", body: { messaging_product: "whatsapp", status: "read", message_id: messageId, typing_indicator: { type: "text" } } });
  let vezes = 0;
  // espera a Meta receber: se chegasse depois da resposta, o "digitando" ficava na tela à toa. E, se falhar, a mensagem
  // não fica sem os dois risquinhos azuis
  await mandar().catch(() => markRead(cfg, messageId));
  const t = setInterval(() => { if (++vezes > 6) clearInterval(t); else void mandar().catch(() => clearInterval(t)); }, 22_000);
  t.unref?.();
  return () => clearInterval(t);
}

export async function markRead(cfg: WaEffective, messageId: string): Promise<void> {
  if (!cfg.token || !cfg.phoneNumberId) return;
  await graph(cfg, `${cfg.phoneNumberId}/messages`, { method: "POST", body: { messaging_product: "whatsapp", status: "read", message_id: messageId } }).catch(() => {});
}

// ───────── conexão automática ─────────

export interface SetupResult {
  ok: boolean;
  passos: string[];
  appId?: string;
  wabaId?: string;
  phoneNumberId?: string;
  displayNumber?: string;
  webhookOk?: boolean;
}

/**
 * Com o token e a chave secreta do app, descobre o resto sozinho
 * (app, conta do WhatsApp Business e número) e registra o webhook.
 */
export async function autoSetup(cfg: WaEffective, callbackUrl: string): Promise<SetupResult> {
  const passos: string[] = [];
  const r: SetupResult = { ok: false, passos };
  if (!cfg.token || !cfg.appSecret) {
    passos.push("Falta o token de acesso ou a chave secreta do app.");
    return r;
  }
  let appId = cfg.appId ?? undefined;
  let wabaIds: string[] = cfg.wabaId ? [cfg.wabaId] : [];
  try {
    const dbg = await graph(cfg, "debug_token", { query: { input_token: cfg.token, access_token: cfg.token }, token: "" });
    const data = dbg?.data ?? {};
    if (data.is_valid === false) throw new Error("token inválido ou expirado");
    appId = appId || (data.app_id ? String(data.app_id) : undefined);
    const scopes: any[] = data.granular_scopes ?? [];
    for (const sc of ["whatsapp_business_management", "whatsapp_business_messaging"])
      for (const id of scopes.find((s) => s.scope === sc)?.target_ids ?? []) if (!wabaIds.includes(String(id))) wabaIds.push(String(id));
    passos.push(`Token válido${data.expires_at === 0 ? " (permanente)" : data.expires_at ? ` (expira em ${new Date(data.expires_at * 1000).toLocaleDateString("pt-BR")})` : ""}.`);
  } catch (e) {
    passos.push(`Não consegui ler o token: ${e instanceof Error ? e.message : e}.`);
  }
  if (!appId || !wabaIds.length) {
    passos.push("Não achei o app ou a conta do WhatsApp Business pelo token. Preencha o App ID e o WABA ID em “Campos avançados”.");
    return { ...r, appId, wabaId: wabaIds[0] };
  }
  r.appId = appId;

  // Procura o número em todas as contas que o token alcança e prefere
  // um número do Brasil (+55): a Meta barra respostas de número estrangeiro para o Brasil.
  type Num = { id: string; display_phone_number: string; verified_name?: string; platform_type?: string; waba: string };
  const todos: Num[] = [];
  for (const w of wabaIds) {
    try {
      const nums = await graph(cfg, `${w}/phone_numbers`, { query: { fields: "id,display_phone_number,verified_name,platform_type" } });
      for (const x of nums?.data ?? []) todos.push({ ...x, id: String(x.id), waba: w });
    } catch (e) {
      passos.push(`Não consegui listar os números da conta ${w}: ${e instanceof Error ? e.message : e}.`);
    }
  }
  const br = (x: Num) => /^\+?55/.test(x.display_phone_number.replace(/\s/g, ""));
  const n = todos.find(br) || (cfg.phoneNumberId && todos.find((x) => x.id === cfg.phoneNumberId)) || todos[0];
  r.wabaId = n?.waba ?? wabaIds[0];
  const wabaId = r.wabaId;
  if (n) {
    r.phoneNumberId = n.id;
    r.displayNumber = n.display_phone_number;
    passos.push(`Número do app: ${n.display_phone_number}${n.verified_name ? ` (${n.verified_name})` : ""}.`);
    if (todos.length > 1) passos.push(`Números encontrados: ${todos.map((x) => x.display_phone_number).join(", ")}.`);
    // Número próprio recém-adicionado: precisa ser registrado na API de nuvem antes de mandar mensagens.
    if (n.platform_type && n.platform_type !== "CLOUD_API" && cfg.pin) {
      try {
        await graph(cfg, `${n.id}/register`, { method: "POST", body: { messaging_product: "whatsapp", pin: cfg.pin } });
        passos.push("Número registrado na API do WhatsApp.");
      } catch (e) {
        passos.push(`Não consegui registrar o número: ${e instanceof Error ? e.message : e}.`);
      }
    }
  } else passos.push("Nenhuma conta do WhatsApp Business tem número.");

  try {
    await graph(cfg, `${appId}/subscriptions`, {
      method: "POST",
      token: "",
      query: {
        object: "whatsapp_business_account",
        callback_url: callbackUrl,
        verify_token: cfg.verifyToken ?? "",
        fields: "messages",
        include_values: "true",
        access_token: `${appId}|${cfg.appSecret}`,
      },
    });
    passos.push("Webhook registrado na Meta.");
    r.webhookOk = true;
  } catch (e) {
    passos.push(`A Meta recusou o webhook: ${e instanceof Error ? e.message : e}.`);
    r.webhookOk = false;
  }

  try {
    await graph(cfg, `${wabaId}/subscribed_apps`, { method: "POST" });
    passos.push("App inscrito para receber as mensagens.");
  } catch (e) {
    passos.push(`Não consegui inscrever o app na conta: ${e instanceof Error ? e.message : e}.`);
    r.webhookOk = false;
  }
  r.ok = Boolean(r.phoneNumberId && r.webhookOk);
  return r;
}

/** Manda o modelo "hello_world" (funciona mesmo fora da janela de 24h) para abrir a conversa. */
export async function sendHello(cfg: WaEffective, to: string): Promise<string | null> {
  try {
    await graph(cfg, `${cfg.phoneNumberId}/messages`, {
      method: "POST",
      body: { messaging_product: "whatsapp", to: digits(to), type: "template", template: { name: "hello_world", language: { code: "en_US" } } },
    });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}


export class ArquivoGrande extends Error {}

/** Baixa uma foto, documento ou áudio que você mandou (a Meta guarda por pouco tempo). */
export async function baixarMidia(cfg: WaEffective, mediaId: string): Promise<{ data: Buffer; mime: string }> {
  const info = await graph(cfg, mediaId);
  if (!info?.url) throw new Error("a Meta não devolveu o endereço do arquivo");
  if (info.file_size && Number(info.file_size) > 15 * 1024 * 1024) throw new ArquivoGrande("arquivo grande demais");
  const res = await fetch(String(info.url), { headers: { Authorization: `Bearer ${cfg.token}` }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`não consegui baixar o arquivo (${res.status})`);
  return { data: Buffer.from(await res.arrayBuffer()), mime: String(info.mime_type ?? res.headers.get("content-type") ?? "") };
}

// Mensagem que o app manda sozinho (o fechamento da semana e a confirmação da aproximação) só vai com a janela de 24
// horas aberta e abaixo da trava do mês (zapAvisos.ts): aí é atendimento, grátis. Avisos e lembretes vão só pelas
// notificações do celular.

/** O número do app que vem junto de cada aviso da Meta (metadata.display_phone_number). */
export function numeroDoApp(payload: unknown): string | null {
  const entry = (payload as { entry?: { changes?: { value?: { metadata?: { display_phone_number?: unknown } } }[] }[] } | null)?.entry;
  for (const e of Array.isArray(entry) ? entry : []) {
    for (const c of Array.isArray(e?.changes) ? e.changes : []) {
      const n = c?.value?.metadata?.display_phone_number;
      if (typeof n === "string" && /^\+?[\d\s()-]{8,20}$/.test(n)) return n;
    }
  }
  return null;
}
