// O ícone de cada linha dos Ajustes, no celular e no iPad em pé (no computador não aparece).
// É um <i> de propósito: o índice do computador lê o nome da linha no primeiro <span> do resumo.
import type { ReactNode } from "react";

const traco = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24" };

const DESENHOS: Record<string, ReactNode> = {
  perfil: (<><circle cx="12" cy="9" r="3.6" /><path d="M5 20c1.3-3.1 3.9-4.7 7-4.7s5.7 1.6 7 4.7" /></>),
  aparencia: (<><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>),
  jeito: (<><path d="M4 6.5h16M4 12h10M4 17.5h6" /><path d="M17.5 14v6M14.5 17h6" /></>),
  pessoas: (<><circle cx="9" cy="9" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="10" r="2.5" /><path d="M16.5 14.6a4.5 4.5 0 0 1 4 4.4" /></>),
  conta: (<><circle cx="7.5" cy="12" r="4.3" /><path d="M11.8 12H21M17.5 12v3.8M21 12v3.2" /></>),
  cupom: (<><rect x="4" y="9" width="16" height="11" rx="1.5" /><path d="M3 9h18M12 9v11M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9zM12 9c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z" /></>),
  avisos: (<><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>),
  faceid: (<><path d="M4 8.5v-2A2.5 2.5 0 0 1 6.5 4h2M15.5 4h2A2.5 2.5 0 0 1 20 6.5v2M20 15.5v2a2.5 2.5 0 0 1-2.5 2.5h-2M8.5 20h-2A2.5 2.5 0 0 1 4 17.5v-2" /><path d="M9 9.5V11M15 9.5V11M12 9.5V13h-1M9 15.5c1.8 1.3 4.2 1.3 6 0" /></>),
  whatsapp: (<path d="M4.5 5.5h15v10.5h-9l-6 4.5z" />),
  claude: (<><path d="M11 4l1.8 4.9 4.9 1.8-4.9 1.8L11 17.4l-1.8-4.9-4.9-1.8 4.9-1.8z" /><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" /></>),
  audio: (<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>),
  calendario: (<><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
  comprovante: (<><path d="M12 3.5v11M8 7.2l4-3.7 4 3.7" /><path d="M8.5 10.5H6.5a1.5 1.5 0 0 0-1.5 1.5v7a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-2" /></>),
  aproximacao: (<><path d="M9 8.8a4.6 4.6 0 0 1 0 6.4" /><path d="M12.4 6.2a8.3 8.3 0 0 1 0 11.6" /><path d="M15.8 3.8a11.8 11.8 0 0 1 0 16.4" /><circle cx="5.3" cy="12" r="1.1" fill="currentColor" stroke="none" /></>),
  regras: (<><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>),
  categorias: (<><path d="M3.5 11.8V5A1.5 1.5 0 0 1 5 3.5h6.8a1.5 1.5 0 0 1 1.1.4l7.2 7.2a1.5 1.5 0 0 1 0 2.2l-6.8 6.8a1.5 1.5 0 0 1-2.2 0l-7.2-7.2a1.5 1.5 0 0 1-.4-1.1z" /><circle cx="8" cy="8" r="1.3" /></>),
  cartao: (<><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="M3 10h18M7 15h3" /></>),
  feriados: (<><path d="M5.5 21V4" /><path d="M5.5 4.5h12l-2.2 4 2.2 4h-12" /></>),
  "apagar-mes": (<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />),
  backup: (<><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" /><path d="M4.5 19.5h15" /></>),
  // o losango do Pix, simplificado
  pix: (<><path d="M12 3.5 20.5 12 12 20.5 3.5 12z" /><path d="M8.5 9.5 12 13l3.5-3.5M8.5 14.5 12 11l3.5 3.5" /></>),
  saude: (<path d="M3 12.5h4l2.2-5.5 4 11 2.3-5.5H21" />),
};

export function AjIc({ n }: { n: string }) {
  const d = DESENHOS[n];
  if (!d) return null;
  return (
    <i className="aj-ic" aria-hidden="true">
      <svg {...traco}>{d}</svg>
    </i>
  );
}
