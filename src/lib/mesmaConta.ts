// "O aluguel do carro" não é o Aluguel, e "a academia da minha filha" não é a Academia: a busca pelo nome acha a conta
// parecida, e aqui se vê se é a mesma antes de mexer nela. Na dúvida, o app pergunta. Funções puras, sem servidor:
// testadas em tests/conta-mudou.test.ts.
import { capitalize, fold, sobraDoNome } from "./text";
import { money } from "./money";

/** De quem, ou do que mais, pode ser uma conta com o mesmo nome. */
const DONOS = /^(?:carr[oa]s?|motos?|caminhao|loj(?:a|inha)|salao|empresa|firma|escritorio|trabalho|servico|comercio|restaurante|barraca|consultorio|clinica|estudio|atelie|oficina|sitio|chacara|fazenda|rancho|praia|terreno|mae|maezinha|pai|pais|filh(?:a|o|inha|inho)s?|irmaos?|irmas?|avo|vo|vovo|sogr[ao]s?|esposa|mulher|marido|namorad[ao]|noiv[ao]|ti[ao]s?|prim[ao]s?|net[ao]s?|entead[ao]|sobrinh[ao]s?|criancas?|bebe|cachorr[ao]|gat[ao]|pet|vizinh[ao]|amig[ao]|celular|garagem|vaga|deposito|galpao|sala|som|maquina|roupa|terno|vestido|quadra|campo)$/;
/** Não mudam de que conta se fala: onde mora, quem fornece, quando e como pagou. */
const TANTO_FAZ = new Set(("casa ape apto apartamento kitnet quitinete lar predio residencia moradia fixa fixo mensal novo nova atual todo toda tudo inteira inteiro resto restante metade parte valor preco " +
  "prestacao mensalidade parcela boleto carne financiamento conta contas plano assinatura debito automatico pix credito cartao dinheiro banco loterica app aplicativo site " +
  "claro vivo tim oi net sky enel light celpe neoenergia cemig copel cpfl equatorial energisa coelba cosern sabesp compesa copasa cedae sanepar caesb embasa caern smart fit bluefit fibra residencial nubank inter itau bradesco santander caixa picpay " +
  "janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro mes ano semana dia dias passado passada atrasada atrasado vencida vencido ontem hoje cedo agora ja").split(" "));

/** O seguro já é do carro, e a escola já é do filho: dizer isso não faz dela outra conta. */
const JA_E_DELE: [RegExp, RegExp][] = [
  [/\b(?:seguro|financiamento|prestacao|parcela|consorcio|garagem|estacionamento|rastreador|ipva|gasolina|combustivel|manutencao)\b/, /^(?:carros?|motos?|caminhao)$/],
  [/\b(?:escola|escolinha|colegio|creche|bercario|faculdade|curso|van|perua|mesada|baba|natacao|bale|ballet|judo|reforco|uniforme|pediatra|fralda|fraldas)\b/, /^(?:filh(?:a|o|inha|inho)s?|criancas?|bebe|net[ao]s?|entead[ao]|menin[ao]s?)$/],
  [/\b(?:racao|pet|veterinario|banho)\b/, /^(?:cachorr[ao]|gat[ao]|pet)s?$/],
];

/**
 * O que ela disse é outra conta, e não a `nome`? `so: "dono"` só estranha quando ela diz de quem ou do que é ("do carro",
 * "da minha filha"): serve para o pagamento, que ela fala de muitos jeitos.
 */
export function eOutraConta(dito: string | null | undefined, nome: string, so?: "dono"): boolean {
  const sobra = sobraDoNome(dito ?? "", nome).filter((p) => !/^\d+$/.test(p) && !TANTO_FAZ.has(p) && !JA_E_DELE.some(([c, dele]) => c.test(fold(nome)) && dele.test(p)));
  return so === "dono" ? sobra.some((p) => DONOS.test(p)) : sobra.length > 0;
}

/** O nome como ela disse, sem o artigo e sem o "minha": "aluguel do carro". */
export const nomeDito = (dito: string) => dito.trim().replace(/\s+/g, " ").replace(/^(?:(?:o|a|os|as|meu|minha|meus|minhas)\s+)+(?=\S)/i, "").replace(/\b(d[aeo])s? (?:meu|minha)\b/gi, "$1").replace(/^conta (?:d[aeo] )?(?=\S)/i, "").toLowerCase();

/** A pergunta, com as duas saídas em botão (zapUi.ts lê esta frase). */
export function perguntaQualConta(dito: string, conta: { nome: string; valor: number }, seEla: string, seOutra: { frase: string; titulo: string }): string {
  return `*${capitalize(nomeDito(dito))}* é a sua conta *${conta.nome}* (${money(conta.valor)}) ou é outra? Ainda não mudei nada.\n\nPara confirmar, responda *${seEla}* (É essa conta) ou *${seOutra.frase}* (${seOutra.titulo}).`;
}
