// Visuais do app (baseados na planilha). O dono escolhe em Ajustes → Aparência.
export interface Theme {
  id: string;
  nome: string;
  descricao: string;
  modo: "claro" | "escuro";
  fontes: string; // parâmetro "family" do Google Fonts
  cor: string; // theme-color do navegador
}

export const THEMES: Theme[] = [
  {
    id: "planilha",
    nome: "Planilha",
    descricao: "Claro, igual à planilha: blocos cinza, bordas finas, verde e vermelho só para status.",
    modo: "claro",
    fontes: "family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400",
    cor: "#FFFFFF",
  },
  {
    id: "noite",
    nome: "Noite",
    descricao: "A mesma planilha no escuro, para usar à noite.",
    modo: "escuro",
    fontes: "family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400",
    cor: "#121417",
  },
];

export const DEFAULT_THEME = "planilha";
export const THEME_COOKIE = "cf_tema";

export function themeById(id: string | undefined | null): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!;
}
