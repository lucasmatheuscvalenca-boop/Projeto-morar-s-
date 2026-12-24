// "Esqueci minha senha": a pessoa pede pelo próprio WhatsApp (o número da conta é a prova de que é ela),
// confirma os dados que o banqueiro mostra e recebe um link, de uso único e vida curta, para criar a senha nova.
// O link nunca fica guardado: só a impressão dele (hash).
import { createHash, randomBytes } from "node:crypto";
import { diaLocal, todayISO } from "./dates";
import { MSG_SENHA_FRACA, senhaFraca } from "./senhaFraca";
import { ADMIN, listarUsuarios, mutateDe, type Usuario } from "./store";
import { fold } from "./text";
import { hashSenha, SENHA_MIN } from "./usuarios";
import { sameNumber } from "./whatsapp";

/** Tempo para responder "sou eu" depois de pedir. */
export const TROCA_CONFIRMA_MIN = 15;
/** Tempo de vida do link. */
export const TROCA_LINK_MIN = 20;
/** Pedidos por dia, por conta. */
export const TROCA_MAX_DIA = 3;

const impressao = (token: string) => createHash("sha256").update(token).digest("base64url");

/** A mensagem pede para trocar a senha? ("esqueci minha senha", "trocar a senha", "perdi a senha"…) */
export function pedeSenha(texto: string): boolean {
  const t = fold(texto).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  // curta e sem número: "gastei 30 para trocar a senha do cofre" é um gasto, não um pedido
  if (t.length > 60 || /\d/.test(t)) return false;
  return /\b(esqueci|perdi|nao (lembro|sei)|trocar|mudar|redefinir|recuperar|criar|nova)\b.*\bsenha\b/.test(t) || /^senha nova$/.test(t);
}

/** A resposta ao "é você?": sim, não, ou outra coisa (aí a mensagem segue o caminho normal). */
export function respostaDaTroca(texto: string): "sim" | "nao" | null {
  const t = fold(texto).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (/^(senha sou eu|sim|s|sou eu|sim sou eu|isso|confirmo|fui eu)$/.test(t)) return "sim";
  if (/^(senha nao fui eu|nao|n|nao fui eu|nao sou eu|cancelar)$/.test(t)) return "nao";
  return null;
}

/**
 * De quem é a conta deste número: o WhatsApp já ligado à conta (conferido por código) ou, para quem ainda não ligou,
 * o número com que a conta foi criada. Um número só digitado no cadastro e depois trocado não vale.
 */
export function donoDoNumero(usuarios: Usuario[], de: string): Usuario | null {
  if (!de) return null;
  const vivos = usuarios.filter((u) => u.ativo);
  return (
    vivos.find((u) => u.whatsapp && sameNumber(u.whatsapp, de)) ??
    vivos.find((u) => !u.whatsapp && /^\d{12,13}$/.test(u.login) && sameNumber(u.login, de) && (!u.zapPedido || sameNumber(u.zapPedido, u.login))) ??
    null
  );
}

/** Tem um "é você?" esperando resposta deste número? */
export function trocaEsperando(usuarios: Usuario[], de: string, agora = Date.now()): boolean {
  const t = donoDoNumero(usuarios, de)?.troca;
  return Boolean(t && t.estado === "confirmar" && t.ate > agora);
}

export type Pedido =
  | { tipo: "confirmar"; nome: string; final: string; desde: string }
  | { tipo: "limite" }
  | { tipo: "semconta" }
  | { tipo: "repetida" };

/** Primeiro passo: a pessoa pediu. Anota o pedido e devolve os dados que o banqueiro vai mostrar para ela confirmar. */
export async function pedirTroca(de: string, msgId: string, agora = Date.now()): Promise<Pedido> {
  const achado = donoDoNumero(await listarUsuarios(true), de);
  if (!achado) return { tipo: "semconta" };
  const dia = todayISO(new Date(agora));
  return mutateDe(ADMIN, (d): Pedido => {
    const u = d.usuarios?.find((x) => x.id === achado.id);
    if (!u || !u.ativo) return { tipo: "semconta" };
    // a Meta pode entregar a mesma mensagem duas vezes
    if (u.troca?.msg === msgId) return { tipo: "repetida" };
    const vezes = u.troca?.dia === dia ? u.troca.vezes : 0;
    if (vezes >= TROCA_MAX_DIA) return { tipo: "limite" };
    u.troca = { estado: "confirmar", ate: agora + TROCA_CONFIRMA_MIN * 60_000, dia, vezes: vezes + 1, msg: msgId };
    const n = (u.whatsapp ?? u.login).replace(/\D/g, "");
    return { tipo: "confirmar", nome: u.nome, final: n.slice(-4), desde: diaLocal(u.criadoEm) };
  });
}

/** Segundo passo: a pessoa confirmou. Devolve o segredo do link (só aqui ele existe em claro), ou null se não havia pedido valendo. */
export async function confirmarTroca(de: string, agora = Date.now()): Promise<string | null> {
  const achado = donoDoNumero(await listarUsuarios(true), de);
  if (!achado?.troca || achado.troca.estado !== "confirmar") return null;
  const token = randomBytes(32).toString("base64url");
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === achado.id);
    if (!u?.troca || u.troca.estado !== "confirmar" || u.troca.ate < agora) return null;
    u.troca = { ...u.troca, estado: "link", hash: impressao(token), ate: agora + TROCA_LINK_MIN * 60_000 };
    return token;
  });
}

/** "Não fui eu": o pedido some (a conta do dia continua, para não virar brincadeira). */
export async function negarTroca(de: string): Promise<boolean> {
  const achado = donoDoNumero(await listarUsuarios(true), de);
  if (!achado?.troca || achado.troca.estado === "nada") return false;
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === achado.id);
    if (!u?.troca) return false;
    u.troca = { estado: "nada", ate: 0, dia: u.troca.dia, vezes: u.troca.vezes };
    return true;
  });
}

const valeOLink = (u: Usuario, hash: string, agora: number) => u.ativo && u.troca?.estado === "link" && u.troca.hash === hash && u.troca.ate >= agora;

/** O link ainda vale? Devolve o primeiro nome da pessoa (para a tela), ou null. */
export async function linkDaTroca(token: string, agora = Date.now()): Promise<{ nome: string } | null> {
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return null;
  const hash = impressao(token);
  const u = (await listarUsuarios(true)).find((x) => valeOLink(x, hash, agora));
  return u ? { nome: u.nome.split(" ")[0] } : null;
}

/** Último passo: grava a senha nova, derruba as sessões antigas e gasta o link. */
export async function trocarSenhaPeloLink(token: string, senha: string, agora = Date.now()): Promise<{ erro?: string; usuario?: Usuario }> {
  if (senha.length < SENHA_MIN) return { erro: `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.` };
  if (senha.length > 200) return { erro: "Senha longa demais." };
  if (!(await linkDaTroca(token, agora))) return { erro: "Este link já foi usado ou venceu. Peça outro pelo WhatsApp." };
  const hash = impressao(token);
  const dona = (await listarUsuarios(true)).find((x) => valeOLink(x, hash, agora));
  if (senhaFraca(senha, dona?.nome, dona?.whatsapp ?? dona?.login)) return { erro: MSG_SENHA_FRACA };
  const nova = await hashSenha(senha);
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => valeOLink(x, hash, agora));
    if (!u) return { erro: "Este link já foi usado ou venceu. Peça outro pelo WhatsApp." };
    u.senha = nova;
    u.versao += 1;
    u.troca = { estado: "nada", ate: 0, dia: u.troca!.dia, vezes: u.troca!.vezes };
    return { usuario: { ...u } };
  });
}
