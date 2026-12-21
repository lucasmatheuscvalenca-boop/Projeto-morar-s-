// Marcas que a gente reconhece: Uber, iFood, Nubank, Smart Fit… aparecem com o desenho da marca
// na cor dela, no lugar do ícone da categoria. Quando não há desenho, ficam a cor e a letra.
//
// Os desenhos moram num arquivo só (public/marca/logos.svg), fora do código, e vêm de duas coleções
// públicas: Simple Icons (CC0) e Arcticons (CC BY-SA 4.0). As marcas são dos seus donos; aqui servem
// só para a pessoa reconhecer o lançamento.
import { fold } from "./text";

export interface Marca {
  nome: string;
  /** fundo da bolinha */
  cor: string;
  /** o que aparece quando não há desenho */
  letra: string;
  /** letra ou desenho escuro, para fundo claro */
  escura?: boolean;
  /** o desenho em /marca/logos.svg (sem o "m-" da frente) */
  logo?: string;
  /** cor do desenho, quando não é branco nem escuro */
  tinta?: string;
}

// A ordem importa: o nome mais específico vem antes ("uber eats" antes de "uber").
export const MARCAS: [RegExp, Marca][] = [
  // ── ir e vir ──
  [/\buber ?eats\b/, { nome: "Uber Eats", cor: "#06C167", letra: "UE", logo: "ubereats" }],
  [/\buber\b/, { nome: "Uber", cor: "#000000", letra: "U", logo: "uber" }],
  [/\b99( ?pop| ?taxi| ?app)?\b/, { nome: "99", cor: "#FFDD00", letra: "99", escura: true, logo: "99" }],
  [/\bcabify\b/, { nome: "Cabify", cor: "#7350FF", letra: "C", logo: "cabify" }],
  [/\bin ?driver?\b/, { nome: "inDrive", cor: "#C1F11D", letra: "in", escura: true, logo: "indrive" }],
  // ── comer ──
  [/\bifood\b/, { nome: "iFood", cor: "#EA1D2C", letra: "i", logo: "ifood" }],
  [/\brappi\b/, { nome: "Rappi", cor: "#FF441F", letra: "R", logo: "rappi" }],
  [/\bze delivery\b/, { nome: "Zé Delivery", cor: "#FFC800", letra: "Z", escura: true }],
  [/\b(mc ?donald'?s|mcdonalds|mequi)\b/, { nome: "McDonald's", cor: "#DA291C", letra: "M", logo: "mcdonalds", tinta: "#FFC72C" }],
  [/\b(burger king|bk)\b/, { nome: "Burger King", cor: "#D62300", letra: "BK", logo: "burgerking" }],
  [/\bstarbucks\b/, { nome: "Starbucks", cor: "#00704A", letra: "S", logo: "starbucks" }],
  [/\bkfc\b/, { nome: "KFC", cor: "#F40027", letra: "K", logo: "kfc" }],
  [/\bsubway\b/, { nome: "Subway", cor: "#008C15", letra: "S", logo: "subway" }],
  [/\bdomino'?s\b/, { nome: "Domino's", cor: "#006491", letra: "D", logo: "dominos" }],
  [/\bpizza hut\b/, { nome: "Pizza Hut", cor: "#EE3A43", letra: "P", logo: "pizzahut" }],
  // ── assinaturas ──
  [/\bspotify\b/, { nome: "Spotify", cor: "#1ED760", letra: "S", escura: true, logo: "spotify" }],
  [/\bnetflix\b/, { nome: "Netflix", cor: "#000000", letra: "N", logo: "netflix", tinta: "#E50914" }],
  [/\b(disney|disney\+|disney plus)\b/, { nome: "Disney+", cor: "#0E2A7B", letra: "D", logo: "disney" }],
  [/\b(max|hbo)\b/, { nome: "Max", cor: "#002BE7", letra: "M", logo: "max" }],
  [/\b(prime video|amazon prime)\b/, { nome: "Prime Video", cor: "#1A98FF", letra: "P", logo: "primevideo" }],
  [/\bglobo ?play\b/, { nome: "Globoplay", cor: "#F5333F", letra: "G", logo: "globoplay" }],
  [/\bparamount\b/, { nome: "Paramount+", cor: "#0064FF", letra: "P", logo: "paramountplus" }],
  [/\bcrunchyroll\b/, { nome: "Crunchyroll", cor: "#FF5E00", letra: "C", logo: "crunchyroll" }],
  [/\bdeezer\b/, { nome: "Deezer", cor: "#A238FF", letra: "D", logo: "deezer" }],
  [/\btwitch\b/, { nome: "Twitch", cor: "#9146FF", letra: "T", logo: "twitch" }],
  [/\byoutube\b/, { nome: "YouTube", cor: "#FF0000", letra: "Y", logo: "youtube" }],
  [/\b(google one|google)\b/, { nome: "Google", cor: "#4285F4", letra: "G", logo: "google" }],
  [/\b(apple|icloud|app store)\b/, { nome: "Apple", cor: "#1D1D1F", letra: "A", logo: "apple" }],
  [/\b(chatgpt|chat gpt|openai)\b/, { nome: "ChatGPT", cor: "#0D0D0D", letra: "G", logo: "chatgpt" }],
  [/\b(claude|anthropic)\b/, { nome: "Claude", cor: "#D97757", letra: "C", logo: "claude" }],
  [/\bcanva\b/, { nome: "Canva", cor: "#00C4CC", letra: "C", logo: "canva" }],
  [/\bnotion\b/, { nome: "Notion", cor: "#111111", letra: "N", logo: "notion" }],
  [/\bduolingo\b/, { nome: "Duolingo", cor: "#58CC02", letra: "D", logo: "duolingo" }],
  [/\btinder\b/, { nome: "Tinder", cor: "#FF4458", letra: "T", logo: "tinder" }],
  [/\bbumble\b/, { nome: "Bumble", cor: "#FFC629", letra: "B", escura: true, logo: "bumble" }],
  [/\blinkedin\b/, { nome: "LinkedIn", cor: "#0A66C2", letra: "in", logo: "linkedin" }],
  [/\budemy\b/, { nome: "Udemy", cor: "#A435F0", letra: "U", logo: "udemy" }],
  // ── jogos ──
  [/\bsteam\b/, { nome: "Steam", cor: "#171A21", letra: "S", logo: "steam" }],
  [/\b(playstation|psn|ps plus)\b/, { nome: "PlayStation", cor: "#0070D1", letra: "PS", logo: "playstation" }],
  [/\bxbox\b/, { nome: "Xbox", cor: "#107C10", letra: "X", logo: "xbox" }],
  [/\bnintendo\b/, { nome: "Nintendo", cor: "#E60012", letra: "N", logo: "nintendo" }],
  // ── compras ──
  [/\bamazon\b/, { nome: "Amazon", cor: "#232F3E", letra: "a", logo: "amazon", tinta: "#FF9900" }],
  [/\b(mercado livre|mercadolivre|meli)\b/, { nome: "Mercado Livre", cor: "#FFE600", letra: "ML", escura: true, logo: "mercadolivre", tinta: "#2D3277" }],
  [/\bmercado pago\b/, { nome: "Mercado Pago", cor: "#00B1EA", letra: "MP", logo: "mercadopago" }],
  [/\bshopee\b/, { nome: "Shopee", cor: "#EE4D2D", letra: "S", logo: "shopee" }],
  [/\b(magalu|magazine luiza)\b/, { nome: "Magalu", cor: "#0086FF", letra: "M", logo: "magalu" }],
  [/\bshein\b/, { nome: "Shein", cor: "#111111", letra: "S", logo: "shein" }],
  [/\baliexpress\b/, { nome: "AliExpress", cor: "#FF4747", letra: "A", logo: "aliexpress" }],
  [/\btemu\b/, { nome: "Temu", cor: "#FB7701", letra: "T", logo: "temu" }],
  [/\bamericanas\b/, { nome: "Americanas", cor: "#E60014", letra: "A", logo: "americanas" }],
  [/\bcasas bahia\b/, { nome: "Casas Bahia", cor: "#0033A0", letra: "CB", logo: "casasbahia" }],
  [/\bkabum\b/, { nome: "KaBuM!", cor: "#FF6500", letra: "K", logo: "kabum" }],
  [/\bnetshoes\b/, { nome: "Netshoes", cor: "#5A2D82", letra: "N", logo: "netshoes" }],
  [/\bcentauro\b/, { nome: "Centauro", cor: "#E30613", letra: "C", logo: "centauro" }],
  [/\bnike\b/, { nome: "Nike", cor: "#111111", letra: "N", logo: "nike" }],
  [/\badidas\b/, { nome: "Adidas", cor: "#000000", letra: "a", logo: "adidas" }],
  [/\bzara\b/, { nome: "Zara", cor: "#000000", letra: "Z", logo: "zara" }],
  [/\bcarrefour\b/, { nome: "Carrefour", cor: "#004E9F", letra: "C", logo: "carrefour" }],
  [/\bolx\b/, { nome: "OLX", cor: "#6E0AD6", letra: "O", logo: "olx" }],
  [/\benjoei\b/, { nome: "Enjoei", cor: "#61005D", letra: "e", logo: "enjoei" }],
  [/\bsamsung\b/, { nome: "Samsung", cor: "#1428A0", letra: "S" }],
  [/\bxiaomi\b/, { nome: "Xiaomi", cor: "#FF6900", letra: "mi", logo: "xiaomi" }],
  // ── bancos e pagamentos ──
  // NuCel: o plano de celular do Nubank
  [/\bnubank|\bnu pagamentos\b|\bnu ?cel\b/, { nome: "Nubank", cor: "#820AD1", letra: "nu", logo: "nubank" }],
  [/\bitau\b/, { nome: "Itaú", cor: "#EC7000", letra: "it" }],
  [/\b(banco )?inter\b/, { nome: "Inter", cor: "#FF7A00", letra: "in", logo: "inter" }],
  [/\bbradesco\b/, { nome: "Bradesco", cor: "#CC092F", letra: "B" }],
  [/\bsantander\b/, { nome: "Santander", cor: "#EC0000", letra: "S", logo: "santander" }],
  [/\bcaixa\b/, { nome: "Caixa", cor: "#005CA9", letra: "C", logo: "caixa" }],
  [/\b(banco do brasil|bb)\b/, { nome: "Banco do Brasil", cor: "#FCEF14", letra: "BB", escura: true, tinta: "#0038A8" }],
  [/\bpicpay\b/, { nome: "PicPay", cor: "#21C25E", letra: "P", logo: "picpay" }],
  [/\b(c6|c6 bank)\b/, { nome: "C6", cor: "#242424", letra: "C6", logo: "c6" }],
  [/\bbanco pan\b/, { nome: "Banco Pan", cor: "#00A1E0", letra: "P", logo: "bancopan" }],
  [/\b(pagbank|pagseguro)\b/, { nome: "PagBank", cor: "#FFC801", letra: "P", escura: true, logo: "pagseguro" }],
  [/\bsicoob\b/, { nome: "Sicoob", cor: "#003641", letra: "S", logo: "sicoob" }],
  [/\bxp( investimentos)?\b/, { nome: "XP", cor: "#000000", letra: "XP", logo: "xp", tinta: "#FFC709" }],
  [/\bpaypal\b/, { nome: "PayPal", cor: "#003087", letra: "P", logo: "paypal" }],
  [/\bwise\b/, { nome: "Wise", cor: "#9FE870", letra: "W", escura: true, logo: "wise" }],
  [/\bbinance\b/, { nome: "Binance", cor: "#F0B90B", letra: "B", escura: true, logo: "binance" }],
  // ── telefone e internet ──
  [/\b(vivo)\b/, { nome: "Vivo", cor: "#660099", letra: "V", logo: "vivo" }],
  [/\b(claro)\b/, { nome: "Claro", cor: "#DA291C", letra: "C", logo: "claro" }],
  [/\b(tim)\b/, { nome: "TIM", cor: "#004691", letra: "T", logo: "tim" }],
  // ── posto, farmácia, academia, viagem e serviços ──
  [/\b(shell)\b/, { nome: "Shell", cor: "#FBCE07", letra: "S", escura: true, logo: "shell", tinta: "#DD1D21" }],
  [/\b(ipiranga)\b/, { nome: "Ipiranga", cor: "#00468E", letra: "I" }],
  [/\b(petrobras|posto br)\b/, { nome: "Petrobras", cor: "#008542", letra: "BR" }],
  [/\b(drogasil|raia|droga raia)\b/, { nome: "Raia Drogasil", cor: "#E4002B", letra: "R", logo: "drogasil" }],
  [/\b(pague menos)\b/, { nome: "Pague Menos", cor: "#004B93", letra: "P" }],
  [/\b(smart ?fit)\b/, { nome: "Smart Fit", cor: "#FFC600", letra: "SF", escura: true, logo: "smartfit" }],
  [/\bairbnb\b/, { nome: "Airbnb", cor: "#FF5A5F", letra: "A", logo: "airbnb" }],
  [/\bbooking\b/, { nome: "Booking", cor: "#003A9A", letra: "B", logo: "booking" }],
  [/\bcorreios\b/, { nome: "Correios", cor: "#FFD100", letra: "C", escura: true, logo: "correios", tinta: "#00416B" }],
  [/\bcinemark\b/, { nome: "Cinemark", cor: "#B11116", letra: "C", logo: "cinemark" }],
];

/** A marca de um lançamento, pelo nome (ou null). */
export function marcaDe(nome: string | null | undefined): Marca | null {
  if (!nome) return null;
  const f = fold(nome);
  for (const [re, m] of MARCAS) if (re.test(f)) return m;
  return null;
}
