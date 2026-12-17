// A cópia de segurança que mora fora da Vercel e do banco: um pacote com os dados de todo mundo, compactado e
// trancado com uma senha que só o dono guarda (COPIA_SENHA). Sem a senha, o arquivo não abre.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

const MARCA = Buffer.from("MBC1");
const chaveDe = (senha: string, sal: Buffer) => scryptSync(senha, sal, 32);

/** A senha da cópia serve? (12 caracteres ou mais) */
export const senhaDaCopia = (): string | null => {
  const s = process.env.COPIA_SENHA?.trim();
  return s && s.length >= 12 ? s : null;
};

export function trancar(conteudo: unknown, senha: string): Buffer {
  const sal = randomBytes(16);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chaveDe(senha, sal), iv);
  const corpo = Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(conteudo), "utf8"))), c.final()]);
  return Buffer.concat([MARCA, sal, iv, c.getAuthTag(), corpo]);
}

/** Abre o pacote. Senha errada ou arquivo mexido: erro. */
export function destrancar(pacote: Buffer, senha: string): unknown {
  if (pacote.length < 48 || !pacote.subarray(0, 4).equals(MARCA)) throw new Error("Este arquivo não é uma cópia do Meu Banqueiro.");
  const d = createDecipheriv("aes-256-gcm", chaveDe(senha, pacote.subarray(4, 20)), pacote.subarray(20, 32));
  d.setAuthTag(pacote.subarray(32, 48));
  try {
    return JSON.parse(gunzipSync(Buffer.concat([d.update(pacote.subarray(48)), d.final()])).toString("utf8"));
  } catch {
    throw new Error("Senha errada ou arquivo danificado.");
  }
}
