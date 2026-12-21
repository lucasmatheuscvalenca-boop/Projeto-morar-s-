// O desenho de um lançamento pelo que o nome diz: "Telefone" ganha um celular, "Parcela casa" uma casa, "Academia"
// um haltere. Vale antes do desenho da categoria (a categoria "Contas e assinaturas" é larga demais: telefone, internet,
// streaming…; e a pessoa pode ter posto "Parcela casa" em Viagem). A cor continua a da categoria.
import { fold } from "./text";

// A ordem importa: o mais específico antes ("conta de luz da casa" é luz; "seguro da casa" é seguro). Casa por último.
const PELO_NOME: [RegExp, string][] = [
  [/\b(telefone|celular|smartphone|iphone|galaxy|recarga|chip)\b/, "telefone"],
  [/\b(internet|wi ?fi|fibra|banda larga)\b/, "wifi"],
  [/\b(luz|energia|eletricidade|celpe|neoenergia|enel|cemig|copel|coelba|cosern|equatorial)\b/, "raio"],
  [/\b(agua|compesa|sabesp|cedae|copasa|embasa|caern|cagece|saneamento)\b(?! de coco)/, "gota"],
  [/\b(gas|botijao|comgas)\b/, "chama"],
  [/\b(academia|crossfit|pilates|musculacao|natacao|treino|gympass|wellhub|totalpass|selfit|bluefit|bodytech|bio ritmo)\b/, "haltere"],
  [/\b(farmacia|drogaria|remedios?)\b/, "pilula"],
  [/\b(pet ?shop|pet|racao|veterinari[oa]|banho e tosa)\b/, "pata"],
  [/\b(cafe|cafezinho|cafeteria|espresso|capuccino|cappuccino)\b/, "cafe"],
  [/\b(gasolina|combustivel|etanol|diesel|posto|abasteci|abastecer)\b/, "bomba"],
  [/\b(passage(?:m|ns)|voos?|aereo|aeroporto|latam)\b/, "aviao"],
  [/\b(hotel|pousada|hospedagem|hostel)\b/, "cama"],
  [/\b(seguro)\b/, "escudo"],
  [/\b(presentes?|aniversario)\b/, "presente"],
  [/\b(oculos|otica|lentes?)\b/, "oculos"],
  [/\b(computador|notebook|laptop|macbook|pc)\b/, "computador"],
  [/\b(onibus|metro|brt|bilhete unico)\b/, "onibus"],
  [/\b(aluguel|condominio|casa|apartamento|ape|apto|iptu|moradia|imovel)\b/, "casa"],
];

/** O desenho que o nome pede ("Telefone" → telefone), ou null para ficar o da categoria. */
export function iconeDoNome(nome: string | null | undefined): string | null {
  if (!nome) return null;
  const f = ` ${fold(nome).replace(/[^a-z0-9]+/g, " ").trim()} `;
  for (const [re, icone] of PELO_NOME) if (re.test(f)) return icone;
  return null;
}

/** Operação do próprio banco (débito automático, tarifa, anuidade, fatura): o desenho é o do banco, se ele é conhecido. */
export function operacaoDoBanco(nome: string | null | undefined): boolean {
  const f = fold(nome ?? "");
  return /\b(debito automatico|tarifas?|anuidade|iof|juros|cesta de servicos|pagamento da fatura|fatura|cartao de credito|cartao)\b/.test(f);
}
