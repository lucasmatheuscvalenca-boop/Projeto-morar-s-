// Aparência do app (visual Nativo): segue o claro/escuro do aparelho, ou fica fixa.
// O dono escolhe em Ajustes → Aparência.
export interface Theme {
  id: "auto" | "claro" | "escuro";
  nome: string;
  descricao: string;
}

export const THEMES: Theme[] = [
  { id: "auto", nome: "Automático", descricao: "Claro de dia e escuro à noite, igual ao celular." },
  { id: "claro", nome: "Claro", descricao: "Sempre claro." },
  { id: "escuro", nome: "Escuro", descricao: "Sempre escuro." },
];

export const DEFAULT_THEME = "auto";
export const THEME_COOKIE = "cf_tema";
/** Qual pedido de aparência feito na conversa este aparelho já aplicou (a hora do pedido). */
export const THEME_PEDIDO_COOKIE = "cf_tema_em";

/** Cor da barra do navegador e da barra de status em cada modo. */
export const COR_CLARO = "#F4F4F6";
export const COR_ESCURO = "#0B0C0E";
/** A noite da marca: a barra do navegador na entrada, no cadastro e até as boas-vindas. */
export const COR_NOITE = "#04211E";

/** O site, a entrada e o cadastro (até as boas-vindas) não seguem o claro e o escuro do aparelho. */
export const sempreEscura = (caminho: string) => /^\/(login|comecar|assinar|acesso|bem-vindo|conheca)(\/|$)/.test(caminho);

// Nomes antigos (visuais da planilha) continuam valendo.
const ANTIGOS: Record<string, Theme["id"]> = { planilha: "auto", noite: "escuro" };

export function themeById(id: string | undefined | null): Theme {
  const k = id ? (ANTIGOS[id] ?? id) : DEFAULT_THEME;
  return THEMES.find((t) => t.id === k) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!;
}
