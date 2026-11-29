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
  ["Saúde", /\b(plano de saude|farmacia|drogaria|remedios?|medic[oa]s?|consultas?|exames?|dentista|hospital|clinica|academia|otica|oculos|psicolog[oa]|terapia|fisioterapia)\b/],
  ["Compras", /\b(mercado livre|shopee|amazon|magalu|shein|aliexpress)\b/],
  ["Alimentação", /\b(almoco|janta|jantar|lanches?|cafe|cafezinho|restaurante|ifood|delivery|pizza|hamburguer|burguer|comida|marmita|sorvete|acai|padaria|pao|salgado|quentinha|japa|japones|sushi|temaki|churrasco|churrascaria|espetinho|pastel|coxinha|tapioca|cuscuz|bolo|doces?|chocolate|refri|refrigerante|suco|agua de coco|mc ?donalds|mequi|bk|burger king|subway|habibs|outback|bobs|giraffas|cachorro quente|hot ?dog|pipoca|petisco|tira ?gosto|boteco|almocei|jantei|lanchei|cafe da manha)\b/],
  ["Mercado", /\b(mercado|supermercado|feira|hortifruti|sacolao|acougue|atacadao|assai|carrefour|atacarejo|compras do mes)\b/],
  ["Compras", /\b(roupas?|tenis|sapatos?|camisas?|calca|loja|shopping|presentes?|eletronicos?|computador|notebook|fone|perfume|maquiagem)\b/],
  ["Transporte", /\b(uber|99|99 ?pop|taxi|corrida|onibus|metro|brt|vem|gasolina|combustivel|etanol|alcool|posto|abasteci|abastecer|estacionamento|pedagio|oficina|mecanico|ipva|seguro do carro|moto|lavagem|lava ?jato)\b/],
  ["Cuidados pessoais", /\b(cabelo|barbearia|barbeiro|barba|salao|manicure|unhas?|estetica|depilacao|sobrancelha|skin ?care|cosmeticos?)\b/],
  ["Viagem", /\b(passage(?:m|ns)|hotel|hospedagem|airbnb|viagem|aeroporto|pousada)\b/],
  ["Casa", /\b(aluguel|condominio|luz|energia|celpe|agua|compesa|gas|iptu|casa|moveis|movel|reforma|faxina|diarista|lavanderia)\b/],
  ["Contas e assinaturas", /\b(telefone|celular|internet|netflix|spotify|assinatura|streaming|icloud|google one|prime video|disney|hbo|max|youtube premium|deezer|plano)\b/],
  ["Educação", /\b(curso|faculdade|mensalidade|livros?|escola|apostila|aula)\b/],
  ["Lazer", /\b(cinema|show|ingressos?|festa|bar|cerveja|chopp|balada|jogos?|teatro|praia|passeio|parque)\b/],
];

export function categorizar(texto: string): Categoria {
  const f = fold(texto ?? "");
  for (const [cat, re] of REGRAS) if (re.test(f)) return cat;
  return "Outros";
}

export function isCategoria(s: string): s is Categoria {
  return (CATEGORIAS as readonly string[]).includes(s);
}
