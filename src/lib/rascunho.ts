// O que a pessoa digitou e mandou, guardado só na aba dela até a resposta chegar. Se a tela recarregar no meio (saiu uma
// versão nova do app, a internet caiu, o celular fechou a aba), o texto volta para a caixa em vez de sumir.
// Nunca guardar senha aqui.
const PREFIXO = "mb:rascunho:";
/** Depois disso o texto não volta mais: já não é "agora há pouco". */
export const VALE_RASCUNHO = 15 * 60_000;

const aba = (): Storage | null => {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null; // navegador que bloqueia o armazenamento
  }
};

export function guardarRascunho(chave: string, dados: unknown, agora = Date.now()): void {
  try {
    aba()?.setItem(PREFIXO + chave, JSON.stringify({ em: agora, dados }));
  } catch {}
}

export function lerRascunho<T>(chave: string, agora = Date.now()): { em: number; dados: T } | null {
  try {
    const r = JSON.parse(aba()?.getItem(PREFIXO + chave) ?? "null") as { em?: unknown; dados?: T } | null;
    if (!r || typeof r.em !== "number" || r.dados == null || agora - r.em > VALE_RASCUNHO || agora < r.em - 60_000) return null;
    return { em: r.em, dados: r.dados };
  } catch {
    return null;
  }
}

export function apagarRascunho(chave: string): void {
  try {
    aba()?.removeItem(PREFIXO + chave);
  } catch {}
}

/** Ao sair da conta: nada do que foi digitado fica neste aparelho. */
export function apagarRascunhos(): void {
  const a = aba();
  try {
    for (const k of a ? Object.keys(a) : []) if (k.startsWith(PREFIXO)) a!.removeItem(k);
  } catch {}
}

/** A mensagem já chegou na conversa? (a tela caiu depois de anotar: devolver o texto faria a pessoa anotar duas vezes) */
export function jaChegou(texto: string, em: number, mensagens: { de: string; texto: string; at: string }[]): boolean {
  const t = texto.trim().slice(0, 2000).trim(); // a conversa guarda até 2.000 letras
  // folga de 2 min: o relógio do aparelho e o do servidor não batem certinho
  return mensagens.some((m) => m.de === "voce" && m.texto.trim() === t && Date.parse(m.at) >= em - 120_000);
}
