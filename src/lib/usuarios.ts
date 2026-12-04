// Outras pessoas no app: cada uma com usuário, senha e dados próprios.
// O administrador cria, desativa, redefine a senha ou apaga, mas não vê os dados de ninguém.
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { ADMIN, apagarDadosDe, listarUsuarios, mutateDe, readDocDe, type Usuario } from "./store";

const scrypt = promisify(scryptCb) as (senha: string, salt: Buffer, tamanho: number) => Promise<Buffer>;

export const LOGIN_OK = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const SENHA_MIN = 8;

export async function hashSenha(senha: string): Promise<{ salt: string; hash: string }> {
  const salt = randomBytes(16);
  const hash = await scrypt(senha, salt, 32);
  return { salt: salt.toString("base64"), hash: hash.toString("base64") };
}

export async function confereSenha(senha: string, reg: { salt: string; hash: string }): Promise<boolean> {
  const esperado = Buffer.from(reg.hash, "base64");
  const calc = await scrypt(senha, Buffer.from(reg.salt, "base64"), esperado.length);
  return calc.length === esperado.length && timingSafeEqual(calc, esperado);
}

export const normalizaLogin = (s: string) => s.trim().toLowerCase();

/** Acha a pessoa ativa pelo usuário e confere a senha. */
export async function entrarComSenha(login: string, senha: string): Promise<Usuario | null> {
  const l = normalizaLogin(login);
  const u = ((await readDocDe(ADMIN)).usuarios ?? []).find((x) => x.login === l && x.ativo);
  // confere mesmo sem achar, para não revelar pelo tempo de resposta se o usuário existe
  const ok = await confereSenha(senha, u?.senha ?? { salt: "AAAAAAAAAAAAAAAAAAAAAA==", hash: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" });
  return u && ok ? u : null;
}

export async function criarUsuario(nome: string, login: string, senha: string): Promise<{ erro?: string; usuario?: Usuario }> {
  const l = normalizaLogin(login);
  if (!nome.trim()) return { erro: "Digite o nome." };
  if (!LOGIN_OK.test(l) || l === ADMIN) return { erro: "Usuário: de 3 a 30 letras minúsculas ou números, sem espaço." };
  if (senha.length < SENHA_MIN) return { erro: `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.` };
  const senhaHash = await hashSenha(senha);
  return mutateDe(ADMIN, (d) => {
    d.usuarios ??= [];
    if (d.usuarios.some((u) => u.login === l)) return { erro: "Já existe alguém com esse usuário." };
    const usuario: Usuario = { id: `u${randomBytes(8).toString("hex")}`, nome: nome.trim().slice(0, 60), login: l, senha: senhaHash, criadoEm: new Date().toISOString(), ativo: true, versao: 1 };
    d.usuarios.push(usuario);
    return { usuario };
  });
}

/** Troca a senha e derruba as sessões antigas (a versão sobe). Devolve a versão nova. */
export async function definirSenha(id: string, senha: string): Promise<number | null> {
  if (senha.length < SENHA_MIN) return null;
  const senhaHash = await hashSenha(senha);
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (!u) return null;
    u.senha = senhaHash;
    u.versao += 1;
    return u.versao;
  });
}

export async function definirAtivo(id: string, ativo: boolean): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (!u || u.ativo === ativo) return;
    u.ativo = ativo;
    u.versao += 1;
  });
}

/** Apaga a pessoa e os dados dela, para sempre. */
export async function apagarUsuario(id: string): Promise<void> {
  const u = ((await readDocDe(ADMIN)).usuarios ?? []).find((x) => x.id === id);
  if (!u) return;
  await mutateDe(ADMIN, (d) => {
    d.usuarios = (d.usuarios ?? []).filter((x) => x.id !== id);
  });
  await apagarDadosDe(id);
}

export async function marcarPasskey(id: string, tem: boolean): Promise<void> {
  if (id === ADMIN) return;
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (u && Boolean(u.temPasskey) !== tem) u.temPasskey = tem;
  });
}

/** O WhatsApp de uma pessoa (vazio tira). Recusa um número que já é de outra pessoa (ou do administrador). */
export async function definirWhatsapp(id: string, numero: string, numeroDoAdmin: string | null): Promise<string | null> {
  const { sameNumber } = await import("./whatsapp");
  let n = numero.replace(/\D/g, "");
  if (n && n.length <= 11) n = `55${n}`;
  if (n && (n.length < 12 || n.length > 13)) return "Número inválido. Use o DDD e o número, por exemplo 81 99999-0000.";
  if (n && numeroDoAdmin && sameNumber(n, numeroDoAdmin)) return "Esse número já está com outra pessoa.";
  let erro: string | null = null;
  await mutateDe(ADMIN, (d) => {
    if (n && (d.usuarios ?? []).some((x) => x.id !== id && x.whatsapp && sameNumber(x.whatsapp, n))) {
      erro = "Esse número já está com outra pessoa.";
      return;
    }
    const u = d.usuarios?.find((x) => x.id === id);
    if (!u) return;
    if (n) u.whatsapp = n;
    else delete u.whatsapp;
  });
  return erro;
}

/** A pessoa conversa com o banqueiro também pelo WhatsApp? (o administrador, ou quem cadastrou o próprio número) */
export async function usaWhatsapp(uid: string): Promise<boolean> {
  if (uid === ADMIN) return true;
  return Boolean((await listarUsuarios()).find((u) => u.id === uid)?.whatsapp);
}
