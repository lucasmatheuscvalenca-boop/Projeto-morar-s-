// Como cada pessoa recebe. O administrador vende e recebe comissão; quem é CLT tem só o salário e os custos,
// então o app esconde contrato, comissão, "dias úteis" e "quanto preciso ganhar".
import type { Settings } from "./finance";
import { souAdmin } from "./store";

export type Perfil = "clt" | "comissao";

export const perfilDe = (s: Pick<Settings, "perfil">, admin: boolean): Perfil => s.perfil ?? (admin ? "comissao" : "clt");

/** O exemplo de "caiu dinheiro" que combina com o jeito que a pessoa recebe (aparece nas dicas e nos avisos). */
export function exemploDeReceber(s: Pick<Settings, "recebe">, clt: boolean): string {
  if (s.recebe === "variavel") return "recebi 300 de um serviço";
  if (clt) return "recebi o salário";
  return s.recebe === "comissao" ? "recebi 900 do João" : "recebi 900 do Dr. Silva";
}

/** A pessoa que está usando agora é CLT? */
export async function ehCLT(s: Pick<Settings, "perfil">): Promise<boolean> {
  return perfilDe(s, await souAdmin()) === "clt";
}
