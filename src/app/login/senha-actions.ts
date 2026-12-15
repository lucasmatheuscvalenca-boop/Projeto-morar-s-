"use server";
// A senha nova, criada pelo link que chegou no WhatsApp da pessoa.
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, makeSession } from "@/lib/auth";
import { chaveDoIp, checarBloqueio, contarTentativa, opcoesDaSessao } from "@/lib/login";
import { trocarSenhaPeloLink } from "@/lib/trocaSenha";

export async function novaSenhaAction(_: { erro?: string } | undefined, f: FormData): Promise<{ erro?: string }> {
  // no máximo 10 tentativas por hora por rede (o link já é impossível de adivinhar; isto só segura insistência)
  const chave = `senha:${chaveDoIp(await headers())}`;
  if ((await checarBloqueio(chave)).erro || (await contarTentativa(chave, Date.now(), 11, 60 * 60_000)) > 10) return { erro: "Muitas tentativas seguidas. Tente de novo mais tarde." };
  const senha = String(f.get("senha") ?? "");
  if (senha !== String(f.get("de-novo") ?? "")) return { erro: "As duas senhas estão diferentes. Digite de novo." };
  const r = await trocarSenhaPeloLink(String(f.get("t") ?? ""), senha);
  if (!r.usuario) return { erro: r.erro ?? "Não deu certo. Tente de novo." };
  (await cookies()).set(COOKIE, await makeSession(r.usuario.id, r.usuario.versao), opcoesDaSessao());
  redirect("/");
}
