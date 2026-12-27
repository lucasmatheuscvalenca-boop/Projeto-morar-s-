// Categorias de gasto: escolhidas sozinhas pelo nome do gasto (app, WhatsApp e Claude).
import { fold } from "./text";

export const CATEGORIAS = [
  "Mercado",
  "Alimentação",
  "Transporte",
  "Casa",
  "Contas e assinaturas",
  "Saúde",
  "Lazer",
  "Viagem",
  "Compras",
  "Educação",
  "Cuidados pessoais",
  "Fatura do cartão",
  "Outros",
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

// A ordem importa: o primeiro que bater vence (ex.: "mercado livre" é Compras, não Mercado).
const REGRAS: [Categoria, RegExp][] = [
  ["Fatura do cartão", /\b(cartao de credito|fatura|cartao)\b/],
  // supermercado com "pão" ou "açúcar" no nome antes de Alimentação
  ["Mercado", /\b(pao de acucar|companhia brasileira de distribuicao|cbd|extra hiper|atacadao|assai|carrefour|bompreco|nordestao|hiper|supermercados?)\b/],
  ["Saúde", /\b(plano de saude|farmacias?|farmasia|famacia|drogaria|remedios?|medic[oa]s?|consultas?|exames?|dentista|hospital|clinica|academia|otica|oculos|psicolog[oa]|terapia|fisioterapia)\b/],
  ["Compras", /\b(mercado livre|shopee|amazon|magalu|shein|aliexpress)\b/],
  ["Alimentação", /\b(almoco|almosso|almoso|ifod|ifud|aifood|lanxe|restorante|restaurantes|piza|pizzas|pizzaria|janta|jantar|lanches?|cafe|cafezinho|restaurante|ifood|delivery|pizza|hamburguer|burguer|comida|marmita|sorvete|acai|padaria|pao|salgado|quentinha|japa|japones|sushi|temaki|churrasco|churrascaria|espetinho|pastel|coxinha|tapioca|cuscuz|bolo|doces?|chocolate|refri|refrigerante|suco|agua de coco|mc ?donalds|mequi|bk|burger king|subway|habibs|outback|bobs|giraffas|cachorro quente|hot ?dog|pipoca|petisco|tira ?gosto|boteco|almocei|jantei|lanchei|cafe da manha|rappi|lanchonete|pizzaria|hamburgueria|cafeteria|confeitaria|bistro|food|delivery)\b/],
  ["Mercado", /\b(leite|ovos|arroz|feijao|frango|queijo|frutas?|verduras?|legumes?|macarrao|papel higienico|detergente|produtos? de limpeza|mercado|mercados|mercadu|mercdo|mecado|supermecado|mercadinho|mercearia|supermercado|feira|hortifruti|sacolao|acougue|atacadao|assai|carrefour|atacarejo|compras do mes)\b/],
  ["Compras", /\b(roupas?|tenis|sapatos?|camisas?|calca|loja|shopping|presentes?|eletronicos?|computador|notebook|fone|perfume|maquiagem)\b/],
  ["Transporte", /\b(uber|99|99 ?pop|taxi|corrida|onibus|metro|brt|vem|gasolina|gazolina|gasosa|combustivel|etanol|alcool|posto|abasteci|abastecer|flanelinha|borracharia|borracheiro|bilhete unico|(?:conserto|revisao|troca de oleo|pneus?) d[oa] (?:carro|moto)|estacionamento|pedagio|oficina|mecanico|ipva|seguro do carro|moto|lavagem|lava ?jato)\b/],
  ["Cuidados pessoais", /\b(corte de cabelo|cabelo|cabeleireir[oa]|barbearia|barbeiro|barba|salao|manicure|unhas?|estetica|depilacao|sobrancelha|skin ?care|cosmeticos?)\b/],
  ["Viagem", /\b(passage(?:m|ns)|hotel|hospedagem|airbnb|viagem|aeroporto|pousada)\b/],
  ["Casa", /\b(aluguel|imobiliaria|condominio|luz|energia|celpe|agua|compesa|gas|iptu|casa|moveis|movel|reforma|faxina|diarista|lavanderia|geladeira|fogao|microondas|maquina de lavar|eletrodomesticos?|colchao|cama|sofa)\b/],
  ["Contas e assinaturas", /\b(telefone|celular|internet|netflix|spotify|assinatura|streaming|icloud|google one|prime video|disney|hbo|max|youtube premium|deezer|plano)\b/],
  ["Educação", /\b(curso|faculdade|mensalidade|livros?|escola|apostila|aula)\b/],
  ["Lazer", /\b(cinema|show|ingressos?|festa|bar|cerveja|chopp|balada|jogos?|teatro|praia|passeio|parque)\b/],
];

export function categorizar(texto: string): Categoria {
  const f = fold(texto ?? "");
  for (const [cat, re] of REGRAS) if (re.test(f)) return cat;
  return "Outros";
}

/** O nome inteiro é uma palavra (ou expressão) destas regras: "uber" e "agua de coco", mas não "pd um tenis". */
const INTEIRAS = REGRAS.map(([, re]) => new RegExp(`^${re.source}$`));
export const nomeConhecido = (nome: string): boolean => INTEIRAS.some((re) => re.test(fold(nome).trim())) || MARCAS.test(fold(nome).trim());

export function isCategoria(s: string): s is Categoria {
  return (CATEGORIAS as readonly string[]).includes(s);
}

/** Regra da pessoa: o gasto que tiver este termo no nome vai sempre para esta categoria. */
export interface RegraCat {
  termo: string;
  categoria: string;
  /** o app supôs, ao criar o grupo dela ("Carro" traz gasolina, oficina e IPVA): perde para o que ela disser */
  auto?: true;
  /** o termo é uma categoria inteira: "lazer é besteira" */
  tudo?: true;
  /** o próprio nome do grupo, dito no gasto: "gasolina 80 do trabalho" */
  nome?: true;
}

const palavras = (t: string) => ` ${fold(t ?? "").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** As categorias que valem: as do app e as criadas pela pessoa (Outros sempre no fim). */
export function todasCategorias(proprias: readonly string[] = []): string[] {
  const base: string[] = CATEGORIAS.filter((c) => c !== "Outros");
  const extras: string[] = [];
  for (const p of proprias) {
    const nome = p.trim();
    if (nome && fold(nome) !== "outros" && ![...base, ...extras].some((b) => fold(b) === fold(nome))) extras.push(nome);
  }
  return [...base, ...extras, "Outros"];
}

/** O nome certo de uma categoria (do app ou da pessoa), ou null se não existe. */
export function categoriaValida(c: string | null | undefined, proprias: readonly string[] = []): string | null {
  const f = fold(c ?? "").trim();
  if (!f) return null;
  return todasCategorias(proprias).find((x) => fold(x) === f) ?? null;
}

/**
 * A regra que vale para um nome: o grupo dito no próprio gasto ("almoço do trabalho"), o que ela explicou e, por fim, o
 * que o app supôs. Entre iguais, o termo mais comprido vence ("uber eats" antes de "uber").
 */
export function regraDe(texto: string, regras: readonly RegraCat[] | null | undefined): RegraCat | null {
  if (!regras?.length) return null;
  const f = palavras(texto);
  const peso = (r: RegraCat) => (r.nome ? 2 : r.auto ? 0 : 1);
  const ordem = regras.filter((r) => !r.tudo).sort((a, b) => peso(b) - peso(a) || b.termo.length - a.termo.length);
  return ordem.find((r) => {
    const t = palavras(r.termo).trim();
    if (!t) return false;
    if (!r.nome) return f.includes(` ${t} `);
    // "remédio da criança", com o grupo Crianças: singular e plural são o mesmo grupo
    const um = t.split(" ").map((w) => (/ns$/.test(w) && w.length > 4 ? `${w.slice(0, -2)}(?:m|ns)` : w.length > 4 && w.endsWith("s") ? `${w}?` : w.length > 3 && !w.endsWith("s") ? `${w}s?` : w)).join(" ");
    return new RegExp(`^ ${um} $| (?:d[aeo]s?|n[ao]s?|pr[ao]|para|com|em) (?:[ao]s? |meus? |minhas? )?${um} `).test(f);
  }) ?? null;
}

/** As categorias e as regras de uma pessoa (para os formulários). */
export interface CatsDaPessoa {
  proprias: string[];
  regras: RegraCat[];
}
export const catsDe = (d: { categoriasProprias?: string[]; regrasCategoria?: RegraCat[] }): CatsDaPessoa => ({
  proprias: d.categoriasProprias ?? [],
  regras: d.regrasCategoria ?? [],
});

/** A categoria automática: primeiro as regras da pessoa, depois as do app. */
export function categorizarCom(texto: string, regras?: readonly RegraCat[] | null): string {
  return regraDe(texto, regras)?.categoria ?? grupoDaCategoria(categorizar(texto), regras);
}
/** A categoria que ela mandou inteira para um grupo dela ("lazer é besteira"); senão, ela mesma. */
export function grupoDaCategoria(cat: string, regras?: readonly RegraCat[] | null): string {
  return regras?.find((r) => r.tudo && r.termo === cat)?.categoria ?? cat;
}
/** A categoria de um gasto ou conta: a que está gravada nele, ou a do nome, já no jeito dela separar. */
export function categoriaDe(b: { conta: string; categoria?: string | null }, regras?: readonly RegraCat[] | null): string {
  return b.categoria ? grupoDaCategoria(b.categoria, regras) : categorizarCom(b.conta, regras);
}

/** Cor (token do CSS) e ícone de cada categoria, iguais no app inteiro. */
export const CAT_VISUAL: Record<Categoria, { cor: string; icone: string }> = {
  Mercado: { cor: "verde", icone: "carrinho" },
  "Alimentação": { cor: "laranja", icone: "talher" },
  Transporte: { cor: "azul", icone: "carro" },
  Casa: { cor: "anil", icone: "casa" },
  "Contas e assinaturas": { cor: "ciano", icone: "recibo" },
  "Saúde": { cor: "vermelho", icone: "coracao" },
  Lazer: { cor: "roxo", icone: "ingresso" },
  Viagem: { cor: "turquesa", icone: "aviao" },
  Compras: { cor: "rosa", icone: "sacola" },
  "Educação": { cor: "amarelo", icone: "livro" },
  "Cuidados pessoais": { cor: "lilas", icone: "tesoura" },
  "Fatura do cartão": { cor: "grafite", icone: "cartao" },
  Outros: { cor: "cinza", icone: "pontos" },
};

const CORES_PROPRIAS = ["verde", "laranja", "azul", "anil", "ciano", "vermelho", "roxo", "turquesa", "rosa", "amarelo", "lilas"];

/** O visual de uma categoria; as criadas pela pessoa ganham a primeira letra e uma cor que é sempre a mesma para o nome. */
export function visualDe(cat: string | null | undefined): { cor: string; icone: string; letra?: string } {
  if (cat && isCategoria(cat)) return CAT_VISUAL[cat];
  const nome = (cat ?? "").trim();
  if (!nome || fold(nome) === "outros") return CAT_VISUAL.Outros;
  let h = 0;
  for (const ch of fold(nome)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { cor: CORES_PROPRIAS[h % CORES_PROPRIAS.length], icone: "", letra: nome.charAt(0).toUpperCase() };
}

const MARCAS = /^(?:o |a )?(ifood|rappi|ze delivery|uber|uber eats|99|99 ?pop|99 ?food|indrive|netflix|spotify|disney|hbo|max|globoplay|prime video|deezer|icloud|shopee|amazon|shein|magalu|mercado livre|aliexpress|temu|mc ?donalds|bk|burger king|subway|habibs|outback|bobs|giraffas|atacadao|assai|carrefour|airbnb)$/;

/** "delivery", "entregas": só o que veio de entrega (contava a Alimentação inteira, com a padaria junto). */
const PERGUNTA_ENTREGA = /^(?:o |os |a |as )?(?:meus? |minhas? )?(?:deliver(?:y|ys|ies)|(?:tele ?)?entregas?)$/;
const E_ENTREGA = /\b(?:i ?food|ifod|ifud|aifood|rappi|ze delivery|99 ?food|uber ?eats|deliver(?:y|ys|ies)|(?:tele ?)?entregas?)\b/;
export const falaDeEntrega = (filtro: string): boolean => PERGUNTA_ENTREGA.test(fold(filtro).trim());

/** O nome tem o que ela perguntou? Palavra de até 3 letras tem de estar inteira: "gás" não é gasolina. */
export const temNoNome = (nome: string, f: string): boolean => (falaDeEntrega(f) ? E_ENTREGA.test(fold(nome)) : f.length <= 3 ? palavras(nome).includes(` ${f} `) : fold(nome).includes(f));
/** Contas que têm nome próprio: sem nenhuma anotada, "quanto gastei de gás?" não é o total da casa (respondia com o aluguel). */
const CONTA_COM_NOME = /^(?:(?:a |o )?conta d[aeo] )?(?:gas|luz|energia|agua|internet|aluguel|condominio|iptu|ipva|telefone|celular|academia|escola|faculdade|creche|dentista)$/;

/**
 * De que a pessoa fala em "quanto gastei com X": a categoria com esse nome; senão, os gastos com X no nome
 * (null: "mercado livre", "casamento", "uber" não viram Mercado, Casa e Transporte); senão, a categoria que
 * começa com X ("transp") ou em que X cai ("comida" → Alimentação).
 */
export function categoriaDaPergunta(
  filtro: string,
  nomesDosGastos: readonly string[],
  d?: { categoriasProprias?: readonly string[]; regrasCategoria?: readonly RegraCat[] | null },
): string | null {
  const f = fold(filtro).trim();
  if (!f) return null;
  const todas = todasCategorias(d?.categoriasProprias ?? []);
  const exata = todas.find((c) => fold(c) === f);
  if (exata) return exata;
  if (falaDeEntrega(f) || nomesDosGastos.some((n) => temNoNome(n, f))) return null;
  // "quanto gastei com ifood?" sem nenhum iFood anotado: não é a categoria inteira (respondia com a padaria)
  if (MARCAS.test(f) || CONTA_COM_NOME.test(f)) return null;
  const comeco = f.length >= 4 ? todas.find((c) => fold(c).startsWith(f)) : undefined;
  if (comeco) return comeco;
  const auto = categorizarCom(filtro, d?.regrasCategoria);
  return auto !== "Outros" ? auto : null;
}
