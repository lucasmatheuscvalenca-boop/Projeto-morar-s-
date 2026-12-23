// As chamadas para o Instagram (API oficial, com login do próprio Instagram). Só as que o atendimento usa.
const BASE = "https://graph.instagram.com";
const VERSAO = () => process.env.INSTAGRAM_API_VERSION || "v26.0";

export class ErroInsta extends Error {
  /** a chave venceu ou foi trocada: é preciso conectar de novo */
  chave: boolean;
  /** a Meta não deixou (falta permissão ou aprovação) */
  permissao: boolean;
  constructor(msg: string, public codigo?: number) {
    super(msg);
    this.chave = codigo === 190 || codigo === 102;
    this.permissao = codigo === 10 || codigo === 3 || (codigo != null && codigo >= 200 && codigo < 300);
  }
}

async function chamar<T>(token: string, caminho: string, o: { corpo?: unknown; params?: Record<string, string>; semVersao?: boolean } = {}): Promise<T> {
  const u = new URL(`${BASE}/${o.semVersao ? "" : `${VERSAO()}/`}${caminho}`);
  for (const [k, v] of Object.entries(o.params ?? {})) u.searchParams.set(k, v);
  let r: Response;
  try {
    r = await fetch(u, {
      method: o.corpo === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${token}`, ...(o.corpo === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(o.corpo === undefined ? {} : { body: JSON.stringify(o.corpo) }),
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
  } catch {
    // sem o erro original: ele pode trazer o endereço inteiro
    throw new ErroInsta("O Instagram não respondeu a tempo.");
  }
  const j = (await r.json().catch(() => null)) as { error?: { message?: string; code?: number } } | null;
  if (!r.ok || !j || j.error) throw new ErroInsta(`Instagram: ${(j?.error?.message ?? `resposta ${r.status}`).replaceAll(token, "…").slice(0, 200)}`, j?.error?.code ?? (r.status === 401 ? 190 : undefined));
  return j as T;
}

export const quemSou = (token: string) => chamar<{ user_id?: string; id?: string; username?: string; account_type?: string }>(token, "me", { params: { fields: "user_id,username,account_type" } });
/** Pede para a Meta avisar o app de cada comentário e mensagem. */
export const ligarAvisos = (token: string) => chamar<{ success?: boolean }>(token, "me/subscribed_apps", { corpo: {}, params: { subscribed_fields: "comments,messages" } });
/** A chave dura 60 dias; renovar dá mais 60. */
export const renovarChave = (token: string) => chamar<{ access_token?: string; expires_in?: number }>(token, "refresh_access_token", { semVersao: true, params: { grant_type: "ig_refresh_token", access_token: token } });

export interface Publicacao { id: string; comments_count?: number; permalink?: string }
export const publicacoes = async (token: string) => (await chamar<{ data?: Publicacao[] }>(token, "me/media", { params: { fields: "id,comments_count,permalink,timestamp", limit: "15" } })).data ?? [];
export interface Comentario { id: string; text?: string; timestamp?: string; username?: string; from?: { id?: string; username?: string }; replies?: { data?: { username?: string; from?: { username?: string } }[] } }
export const comentarios = async (token: string, midia: string) =>
  (await chamar<{ data?: Comentario[] }>(token, `${encodeURIComponent(midia)}/comments`, { params: { fields: "id,text,timestamp,username,from,replies{id,username,from}", limit: "50" } })).data ?? [];

export const responderComentario = (token: string, id: string, texto: string) => chamar<{ id?: string }>(token, `${encodeURIComponent(id)}/replies`, { corpo: { message: texto } });
/** Uma mensagem no direct de quem comentou (a Meta aceita uma por comentário, em até 7 dias). */
export const privadoDoComentario = (token: string, comentario: string, texto: string) => chamar<{ message_id?: string }>(token, "me/messages", { corpo: { recipient: { comment_id: comentario }, message: { text: texto } } });
/** Resposta no direct (só até 24 horas depois da última mensagem da pessoa). */
export const responderDireto = (token: string, quem: string, texto: string) => chamar<{ message_id?: string }>(token, "me/messages", { corpo: { recipient: { id: quem }, message: { text: texto } } });
export const perfilDe = (token: string, quem: string) => chamar<{ username?: string }>(token, encodeURIComponent(quem), { params: { fields: "username" } });
