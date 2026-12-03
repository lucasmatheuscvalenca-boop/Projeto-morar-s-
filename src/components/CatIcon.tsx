import { marcaDe } from "@/lib/marcas";
import { visualDe } from "@/lib/categorias";

/** Os desenhos das categorias (também usados no cartão em imagem do WhatsApp). */
export const ICONES_CAT: Record<string, React.ReactNode> = {
  carrinho: <><path d="M4 5h2l2 10h10l2-7H7" /><circle cx="10" cy="19" r="1.3" /><circle cx="17" cy="19" r="1.3" /></>,
  talher: <path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 6 0 8v10" />,
  carro: <><path d="M5 16v-5l2-5h10l2 5v5M5 16h14M7 19v-3M17 19v-3" /><circle cx="8.5" cy="13" r=".9" /><circle cx="15.5" cy="13" r=".9" /></>,
  casa: <path d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5" />,
  raio: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  coracao: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  ingresso: <path d="M4 8a2 2 0 0 0 0 4v4h16v-4a2 2 0 0 1 0-4V4H4zM14 4v16" />,
  aviao: <path d="M3 13l18-7-7 18-2-8z" />,
  sacola: <path d="M6 8h12l-1 12H7zM9 8a3 3 0 0 1 6 0" />,
  livro: <path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9" />,
  tesoura: <><circle cx="6" cy="7" r="2.5" /><circle cx="6" cy="17" r="2.5" /><path d="M8 8.5l11 8M8 15.5l11-8" /></>,
  cartao: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18" /></>,
  pontos: <><circle cx="6" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="18" cy="12" r="1" /></>,
};

/** Bolinha colorida com o ícone da categoria. */
export function CatIcon({ cat, size = 30 }: { cat: string | null | undefined; size?: number }) {
  const v = visualDe(cat);
  if (v.letra)
    return (
      <span className="cat-ic marca-ic" style={{ width: size, height: size, background: `var(--cat-${v.cor})`, fontSize: size * 0.46 }} aria-hidden="true">
        {v.letra}
      </span>
    );
  return (
    <span className="cat-ic" style={{ width: size, height: size, background: `var(--cat-${v.cor})` }} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{ICONES_CAT[v.icone]}</svg>
    </span>
  );
}

// O arquivo dos desenhos fica guardado no aparelho. Ao incluir marcas, suba este número para todos pegarem o arquivo novo.
const LOGOS = "/marca/logos.svg?v=1";

/** A marca (Uber, iFood, Nubank…) com o desenho dela na cor dela; sem desenho, a cor e a letra; se não for uma marca conhecida, o ícone da categoria. */
export function MarcaIcon({ nome, cat, size = 30 }: { nome: string; cat: string | null | undefined; size?: number }) {
  const m = marcaDe(nome);
  if (!m) return <CatIcon cat={cat} size={size} />;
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
