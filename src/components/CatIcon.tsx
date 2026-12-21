import { marcaDe } from "@/lib/marcas";
import { visualDe } from "@/lib/categorias";
import { iconeDoNome, operacaoDoBanco } from "@/lib/icones";

/** Os desenhos das categorias e dos lançamentos (também usados no cartão em imagem do WhatsApp). */
export const ICONES_CAT: Record<string, React.ReactNode> = {
  carrinho: <><path d="M4 5h2l2 10h10l2-7H7" /><circle cx="10" cy="19" r="1.3" /><circle cx="17" cy="19" r="1.3" /></>,
  talher: <path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 6 0 8v10" />,
  carro: <><path d="M5 16v-5l2-5h10l2 5v5M5 16h14M7 19v-3M17 19v-3" /><circle cx="8.5" cy="13" r=".9" /><circle cx="15.5" cy="13" r=".9" /></>,
  casa: <path d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5" />,
  raio: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  coracao: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  ingresso: <path d="M4 8a2 2 0 0 0 0 4v4h16v-4a2 2 0 0 1 0-4V4H4zM14 4v16" />,
  aviao: <path d="M10.2 21l1.8-7 5.6-.1c1.3 0 2.9-.9 2.9-1.9s-1.6-1.9-2.9-1.9L12 10 10.2 3H8.5l1.1 7H5.4L4 8H2.7l.8 4-.8 4H4l1.4-2h4.2l-1.1 7z" />,
  sacola: <path d="M6 8h12l-1 12H7zM9 8a3 3 0 0 1 6 0" />,
  livro: <path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9" />,
  tesoura: <><circle cx="6" cy="7" r="2.5" /><circle cx="6" cy="17" r="2.5" /><path d="M8 8.5l11 8M8 15.5l11-8" /></>,
  cartao: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18" /></>,
  pontos: <><circle cx="6" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="18" cy="12" r="1" /></>,
  // pelo nome do lançamento ("Telefone", "Academia", "Conta de água"…)
  recibo: <path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21zM9 8h6M9 12h6M9 16h3.5" />,
  telefone: <><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  wifi: <><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0" /><circle cx="12" cy="19.3" r=".9" /></>,
  gota: <path d="M12 3.5s6 6.3 6 10.8a6 6 0 0 1-12 0C6 9.8 12 3.5 12 3.5z" />,
  chama: <path d="M12 3c.5 3 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2.3 1.2-4 2.5-5 .2 2 1 3 2.2 3.3C11 9 10.5 6 12 3z" />,
  haltere: <path d="M7 12h10M7 7v10M17 7v10M4 9.5v5M20 9.5v5" />,
  pilula: <path d="M10.5 20.5l10-10a4.95 4.95 0 0 0-7-7l-10 10a4.95 4.95 0 0 0 7 7zM8.5 8.5l7 7" />,
  pata: <><circle cx="6.5" cy="10.5" r="1.7" /><circle cx="10" cy="6.5" r="1.7" /><circle cx="14" cy="6.5" r="1.7" /><circle cx="17.5" cy="10.5" r="1.7" /><path d="M12 12.5c-2.6 0-4.5 3-4.5 4.9 0 1.6 1.5 2.4 2.8 1.9.6-.2 1.1-.4 1.7-.4s1.1.2 1.7.4c1.3.5 2.8-.3 2.8-1.9 0-1.9-1.9-4.9-4.5-4.9z" /></>,
  cafe: <path d="M5 9h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5v2.5M12.5 3.5v2.5M5 21h11" />,
  bomba: <path d="M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M3.5 21h12M5 10h9M14 8.5l3.5 3V17a1.5 1.5 0 0 0 3 0V8.5L17.5 5" />,
  cama: <><path d="M3 19V6M3 15.5h18V19M21 15.5v-3.5a3 3 0 0 0-3-3h-7v6.5" /><circle cx="7" cy="11.7" r="1.7" /></>,
  escudo: <path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6zM9 12l2 2 4-4" />,
  presente: <><rect x="4" y="9" width="16" height="11.5" rx="1.5" /><path d="M3 9h18M12 9v11.5M12 9c-1-3-3-4.5-4.5-4s-1 3 4.5 4zM12 9c1-3 3-4.5 4.5-4s1 3-4.5 4z" /></>,
  oculos: <><circle cx="6.5" cy="14.5" r="3.5" /><circle cx="17.5" cy="14.5" r="3.5" /><path d="M10 14.5c1.2-1 2.8-1 4 0M3 14.5L4.5 7M21 14.5L19.5 7" /></>,
  computador: <><rect x="4" y="5" width="16" height="11" rx="1.5" /><path d="M2 19.5h20" /></>,
  onibus: <><rect x="5" y="3" width="14" height="15" rx="2.5" /><path d="M5 11h14M8 18v3M16 18v3" /><circle cx="8.5" cy="14.5" r=".9" /><circle cx="15.5" cy="14.5" r=".9" /></>,
};

/** Bolinha colorida com o ícone da categoria (ou o que o nome do lançamento pede, na cor da categoria). */
export function CatIcon({ cat, size = 30, icone }: { cat: string | null | undefined; size?: number; icone?: string | null }) {
  const v = visualDe(cat);
  const desenho = icone && ICONES_CAT[icone] ? icone : v.icone;
  if (!ICONES_CAT[desenho] && v.letra)
    return (
      <span className="cat-ic marca-ic" style={{ width: size, height: size, background: `var(--cat-${v.cor})`, fontSize: size * 0.46 }} aria-hidden="true">
        {v.letra}
      </span>
    );
  return (
    <span className="cat-ic" style={{ width: size, height: size, background: `var(--cat-${v.cor})` }} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{ICONES_CAT[desenho]}</svg>
    </span>
  );
}

// O arquivo dos desenhos fica guardado no aparelho. Ao incluir marcas, suba este número para todos pegarem o arquivo novo.
const LOGOS = "/marca/logos.svg?v=1";

/**
 * O desenho de um lançamento:
 * 1. a marca (Uber, iFood, NuCel…) com o desenho dela na cor dela; sem desenho, a cor e a letra;
 * 2. a fatura, o débito automático, a tarifa: o banco de onde vieram (o do cartão, o do extrato), se é conhecido;
 * 3. o que o nome diz ("Telefone" → celular, "Parcela casa" → casa), na cor da categoria;
 * 4. o ícone da categoria.
 */
export function MarcaIcon({ nome, cat, size = 30, banco }: { nome: string; cat: string | null | undefined; size?: number; banco?: string | null }) {
  const m = marcaDe(nome) ?? (banco && (operacaoDoBanco(nome) || cat === "Fatura do cartão") ? marcaDe(banco) : null);
  if (!m) return <CatIcon cat={cat} size={size} icone={iconeDoNome(nome)} />;
  const tinta = m.tinta ?? (m.escura ? "#111" : "#fff");
  if (m.logo)
    return (
      <span className="cat-ic marca-ic com-logo" style={{ width: size, height: size, background: m.cor, color: tinta }} aria-hidden="true">
        <svg viewBox="0 0 24 24"><use href={`${LOGOS}#m-${m.logo}`} /></svg>
      </span>
    );
  return (
    <span className="cat-ic marca-ic" style={{ width: size, height: size, background: m.cor, color: tinta, fontSize: m.letra.length > 1 ? size * 0.36 : size * 0.46 }} aria-hidden="true">
      {m.letra}
    </span>
  );
}
