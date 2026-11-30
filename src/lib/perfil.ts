// Como cada pessoa recebe. O administrador vende e recebe comissão; quem é CLT tem só o salário e os custos,
// então o app esconde contrato, comissão, "dias úteis" e "quanto preciso ganhar".
import type { Settings } from "./finance";
import { souAdmin } from "./store";

export type Perfil = "clt" | "comissao";

export const perfilDe = (s: Pick<Settings, "perfil">, admin: boolean): Perfil => s.perfil ?? (admin ? "comissao" : "clt");

/** A pessoa que está usando agora é CLT? */
export async function ehCLT(s: Pick<Settings, "perfil">): Promise<boolean> {
  return perfilDe(s, await souAdmin()) === "clt";
}
