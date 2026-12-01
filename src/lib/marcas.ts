// Marcas que a gente reconhece: Uber, iFood, Nubank… aparecem com a cor e a letra da marca
// no lugar do ícone da categoria. Só cor e letra (nada de logotipo).
import { fold } from "./text";

export interface Marca {
  nome: string;
  cor: string;
  letra: string;
  /** letra escura em fundo claro */
  escura?: boolean;
}

const LISTA: [RegExp, Marca][] = [
  [/\buber\b/, { nome: "Uber", cor: "#000000", letra: "U" }],
  [/\b99( ?pop| ?taxi| ?app)?\b/, { nome: "99", cor: "#FFDD00", letra: "99", escura: true }],
  [/\bifood\b/, { nome: "iFood", cor: "#EA1D2C", letra: "i" }],
  [/\brappi\b/, { nome: "Rappi", cor: "#FF441F", letra: "R" }],
  [/\bze delivery\b/, { nome: "Zé Delivery", cor: "#FFC800", letra: "Z", escura: true }],
  [/\bspotify\b/, { nome: "Spotify", cor: "#1DB954", letra: "S" }],
  [/\bnetflix\b/, { nome: "Netflix", cor: "#E50914", letra: "N" }],
  [/\b(disney|disney\+|disney plus)\b/, { nome: "Disney+", cor: "#0E2A7B", letra: "D" }],
  [/\b(max|hbo)\b/, { nome: "Max", cor: "#002BE7", letra: "M" }],
  [/\b(prime video|amazon prime)\b/, { nome: "Prime Video", cor: "#1A98FF", letra: "P" }],
  [/\b(youtube|google one|google)\b/, { nome: "Google", cor: "#EA4335", letra: "G" }],
  [/\b(apple|icloud|app store)\b/, { nome: "Apple", cor: "#1D1D1F", letra: "A" }],
  [/\bamazon\b/, { nome: "Amazon", cor: "#FF9900", letra: "a", escura: true }],
  [/\b(mercado livre|mercadolivre|meli)\b/, { nome: "Mercado Livre", cor: "#FFE600", letra: "ML", escura: true }],
  [/\bmercado pago\b/, { nome: "Mercado Pago", cor: "#00B1EA", letra: "MP" }],
  [/\bshopee\b/, { nome: "Shopee", cor: "#EE4D2D", letra: "S" }],
  [/\b(magalu|magazine luiza)\b/, { nome: "Magalu", cor: "#0086FF", letra: "M" }],
  [/\bshein\b/, { nome: "Shein", cor: "#111111", letra: "S" }],
  [/\bnubank|\bnu pagamentos\b/, { nome: "Nubank", cor: "#820AD1", letra: "nu" }],
  [/\bitau\b/, { nome: "Itaú", cor: "#EC7000", letra: "it" }],
  [/\b(banco )?inter\b/, { nome: "Inter", cor: "#FF7A00", letra: "in" }],
  [/\bbradesco\b/, { nome: "Bradesco", cor: "#CC092F", letra: "B" }],
  [/\bsantander\b/, { nome: "Santander", cor: "#EC0000", letra: "S" }],
  [/\bcaixa\b/, { nome: "Caixa", cor: "#005CA9", letra: "C" }],
  [/\b(banco do brasil|bb)\b/, { nome: "Banco do Brasil", cor: "#FCEF14", letra: "BB", escura: true }],
  [/\bpicpay\b/, { nome: "PicPay", cor: "#21C25E", letra: "P" }],
  [/\b(c6|c6 bank)\b/, { nome: "C6", cor: "#242424", letra: "C6" }],
  [/\b(vivo)\b/, { nome: "Vivo", cor: "#660099", letra: "V" }],
  [/\b(claro)\b/, { nome: "Claro", cor: "#DA291C", letra: "C" }],
  [/\b(tim)\b/, { nome: "TIM", cor: "#004691", letra: "T" }],
  [/\b(starbucks)\b/, { nome: "Starbucks", cor: "#00704A", letra: "S" }],
  [/\b(mc ?donald'?s|mcdonalds|mequi)\b/, { nome: "McDonald's", cor: "#DA291C", letra: "M" }],
  [/\b(burger king|bk)\b/, { nome: "Burger King", cor: "#D62300", letra: "BK" }],
  [/\b(shell)\b/, { nome: "Shell", cor: "#FBCE07", letra: "S", escura: true }],
  [/\b(ipiranga)\b/, { nome: "Ipiranga", cor: "#00468E", letra: "I" }],
  [/\b(petrobras|posto br)\b/, { nome: "Petrobras", cor: "#008542", letra: "BR" }],
  [/\b(drogasil|raia|droga raia)\b/, { nome: "Raia Drogasil", cor: "#E4002B", letra: "R" }],
  [/\b(pague menos)\b/, { nome: "Pague Menos", cor: "#004B93", letra: "P" }],
  [/\b(smart ?fit)\b/, { nome: "Smart Fit", cor: "#FFC600", letra: "SF", escura: true }],
];

/** A marca de um lançamento, pelo nome (ou null). */
export function marcaDe(nome: string | null | undefined): Marca | null {
  if (!nome) return null;
  const f = fold(nome);
  for (const [re, m] of LISTA) if (re.test(f)) return m;
  return null;
}
