// A versão do app que está aberta no aparelho e a que está no servidor. Quando sai uma versão nova, o app aberto
// (que fica na memória do aparelho) continuaria com a velha até ser fechado e aberto de novo; comparando as duas,
// ele mesmo abre a nova (AtualizaSozinho).

/** A versão deste build (posta pelo next.config na hora do build: a mesma no app e no servidor daquele build). */
export const VERSAO_APP = process.env.NEXT_PUBLIC_VERSAO_APP || "dev";

/** Fora do app por pelo menos isto: voltar de uma olhada rápida (copiar um código, um aviso) não recarrega a tela. */
export const FORA_MINIMO = 15_000;

/** O servidor está com outra versão (a resposta precisa ser um texto; qualquer outra coisa é ignorada). */
export function temVersaoNova(minha: string, doServidor: unknown): doServidor is string {
  return typeof doServidor === "string" && doServidor.length > 0 && doServidor.length <= 100 && doServidor !== minha && minha !== "dev";
}

export interface RecargaFeita {
  versao: string;
  em: number;
}

/**
 * Pode abrir a versão `alvo` sozinho: cada versão nova abre sozinha uma vez só por aba. Se depois de abrir o servidor
 * ainda disser que há outra (a cópia da tela veio velha, ou as duas partes do app discordam), não tenta de novo:
 * recarregar em repetição seria pior que esperar a pessoa fechar e abrir.
 */
export function podeRecarregar(alvo: string, ultima: RecargaFeita | null): boolean {
  return !ultima || ultima.versao !== alvo;
}

/** Lê o registro da última recarga (guardado na aba; qualquer coisa estranha vale como nenhum). */
export function lerRecarga(bruto: string | null): RecargaFeita | null {
  if (!bruto) return null;
  try {
    const r = JSON.parse(bruto) as Partial<RecargaFeita>;
    return typeof r?.versao === "string" && typeof r?.em === "number" && Number.isFinite(r.em) ? { versao: r.versao, em: r.em } : null;
  } catch {
    return null;
  }
}

/** Um link que pode abrir a versão nova numa troca de tela: do próprio app, outra tela, sem baixar arquivo nem abrir aba. */
export function linkDeTela(href: string, atual: string, origem: string): string | null {
  let u: URL;
  let agora: URL;
  try {
    u = new URL(href, atual);
    agora = new URL(atual);
  } catch {
    return null;
  }
  if (u.origin !== origem || u.pathname.startsWith("/api/") || u.pathname.startsWith("/_next/")) return null;
  // a mesma tela (um # que abre algo nela): não é troca de tela
  if (u.pathname === agora.pathname && u.search === agora.search) return null;
  return u.href;
}
