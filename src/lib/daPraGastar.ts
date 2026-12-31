// "Dá pra gastar?" dito de qualquer jeito, sem o valor: "posso gastar?", "tô liso?", "quanto me resta?", "posso pedir um
// ifood?". É a pergunta da marca. Até 22/12 só a forma "quanto posso gastar" era entendida sem a ajuda do Claude.

/** O que vem antes e não muda a pergunta: "e aí, banqueiro, será que hoje eu…" */
const ANTES = "(?:(?:oi|e ai|ai|ei|entao|e|mas|meu banqueiro|banqueiro|me (?:diz|fala|conta|responde)|sera que|sera|hoje|eu|a gente|nos|ainda|agora|ja)\\s+)*";
/** O que vem depois e não muda a pergunta. */
const DEPOIS = "(?:\\s+(?:hoje|agora|ainda|mais|algo|alguma coisa|qualquer coisa|um pouco|um pouquinho|(?:n?esse|n?este|no) mes|ate o fim do mes|no dia|por dia|quanto|dinheiro|grana|eu|a gente|ou nao|nao|ne|de boa|tranquil[oa]|sem (?:medo|susto|culpa)|(?:n?esse|n?este|no) fim de semana|amanha))*";
const PODE = "(?:da|daria|posso|podemos|pode|consigo|(?:to|tou|estou|ta|tamo|tamos|estamos) podendo|tem como|tenho como|rola|bora|devo)";

const GASTAR = new RegExp(`^${ANTES}${PODE}\\s+(?:pra |para )?(?:eu |a gente |nos )?gastar${DEPOIS}$`);
const DA_QUANTO = new RegExp(`^${ANTES}(?:(?:da|sobra|tem|tenho|posso) quanto|quanto (?:da|sobra|posso|tenho|eu tenho|eu posso))${DEPOIS}$`);
const LIMITE_DO_DIA = new RegExp(`^${ANTES}(?:qual|quanto)\\s+(?:que )?(?:e |eh |ta |esta )?(?:o |a )?(?:meu |minha )?(?:limite|valor|teto|cota)\\s+(?:de |do |da |pra |para |por )?(?:o )?(?:hoje|dia)$`);
const QUANTO_HOJE = /\bquanto\b/;
const NAO_E_DO_DIA = /\b(gastei|gastou|gastamos|gasto|gastos|paguei|recebi|ganhei|entrou|caiu|guardei|saiu|devo|deve|cartao|fatura|contas?|boletos?|banco|saldo|vence|falta|receber|meta|guardado|guardar|reserva|custa|custou|foi)\b/;
const TEM_HOJE = /\b(?:tenho|sobra|sobrou|resta|posso|da|tem|ainda)\b/;

/** "tô liso?", "estou no vermelho", "fiquei sem grana": quer saber como está o mês. */
const APERTO = new RegExp(`^${ANTES}(?:to|tou|estou|fiquei|tamo|tamos|estamos|vou ficar)\\s+(?:muito |meio |meia |bem |quase |tao )?(?:lis[oa]|dur[oa]|quebrad[oa]|pobre|ric[oa]|zerad[oa]|apertad[oa]|falid[oa]|enrolad[oa]|no vermelho|no azul|na pindaiba|sem (?:dinheiro|grana|um real|nenhum)|(?:bem|mal|ruim) de (?:grana|dinheiro))(?:\\s+(?:de (?:grana|dinheiro)|(?:n?esse|n?este) mes|hoje|mesmo|ja|ne|me ajuda|e agora|socorro))*$`);
const SOBRA_DO_MES = new RegExp(`^${ANTES}(?:quanto (?:que )?(?:eu |me |ainda |ta |esta |vai )*(?:resta|restou|sobra|sobrando|sobrar|ficou|tenho|vou ter|fico)|(?:sobrou|restou|ficou) quanto)(?:\\s+(?:ainda|agora|pra mim|para mim|de dinheiro|de grana|de livre|(?:n?esse|n?este|no|ate o fim do|no fim do|no final do|ate o final do) mes|no fim|no final))*$`);
const COMO_ESTOU = new RegExp(`^${ANTES}como (?:e )?(?:que )?(?:eu |a gente |nos )?(?:to|tou|estou|ta|tamo|tamos|estamos)(?:\\s+(?:eu|de grana|de dinheiro|hoje|agora|(?:n?esse|n?este) mes))*$`);

/** "posso pedir um ifood?", "dá pra jantar fora?": quer comprar, mas não disse o preço. */
const QUER = new RegExp(`^${ANTES}(?:da|daria|posso|podemos|consigo|tem como|tenho como|rola|devo)\\s+(?:pra |para )?(?:eu |a gente |nos )?(comprar|pedir|sair|jantar|almocar|lanchar|viajar|ir)\\b(.*)$`);
const QUERO_POSSO = new RegExp(`^${ANTES}(?:(?:(?:quero|queria|gostei|trabalhei)(?: (?:isso|muito|tanto|esse|essa))?\\s+)+(?:posso|mereco|eu mereco)|eu mereco)$`);
/** "trabalhei, mereço?", "eu mereço um mimo?": quer ouvir até quanto, com carinho. */
const MERECO = new RegExp(`^${ANTES}(?:(?:quero|queria|gostei|trabalhei|ralei|me esforcei|dei duro|cansei)(?: (?!posso)[a-z]+){0,5}\\s+)?(?:(?:sera que|entao|hoje)\\s+)*(?:(?:eu|a gente)\\s+)?(?:mereco|merece)(?:\\s+(?:um|uma|uns|umas|algum|alguma|o meu|meu|minha))?(?:\\s+(?:mimos?|miminho|presentes?|presentinhos?|agrados?|agradinhos?|docinhos?|doces?|premio|recompensa|descanso|folga|coisa boa|coisinha|sorvete|chocolate|cafe|cafezinho|lanche|lanchinho|cerveja|cervejinha|jantar|jantinha))?${DEPOIS}$`);
const NAO_E_COMPRA = /\b(ajuda|relatorio|extrato|pix|senha|desconto|app|aplicativo|aqui|voce|vc|contas?|suporte|lembrete|agenda|reembolso|dinheiro de volta|emprestimo|emprestado|demissao|do vermelho|das? dividas?|do grupo)\b/;

/** Pergunta do que vem: amanhã, amanhã sem gastar mais nada hoje, o fim de semana que vem, o outro ("que vem", dito no sábado) e um dia da semana (0 é domingo). */
export type Vem = "amanha" | "semGastar" | "fimDeSemana" | "outroFimDeSemana" | 0 | 1 | 2 | 3 | 4 | 5 | 6;

const SEM_GASTAR = /^(?:(?:e|mas|entao|ai) )*(?:se|caso) (?:(?:eu|a gente|nos) )?(?:(?:hoje )?nao (?:gastar|gastarmos|comprar|sair) (?:mais )?(?:nada|um real|nenhum real)|(?:parar|paro) de gastar)(?: (?:hoje|por hoje|agora))*(?: (?:(?:e )?(?:quanto|como) (?:(?:eu|que|vai|vou) )*(?:da|dar|fica|ficar|sobra|ter|tenho|posso)(?: (?:gastar|pra|para|o de))*(?: amanha)?|amanha (?:da|fica|vai dar)(?: (?:quanto|como))?|(?:quanto|como) (?:e|fica) amanha))?$/;
const FIM_DE_SEMANA = /\b(?:(?:fim|final|fins|finais) de semana|fds|sabado e (?:n?o )?domingo)\b/;
const DIA = /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[ -]feira)?\b/;
const DIAS = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
/** O que pode vir em volta de "amanhã" sem mudar a pergunta. Qualquer outra palavra ("eu recebo", "vence") é outro assunto. */
const EM_VOLTA = /^(?:e|ai|ei|oi|entao|mas|banqueiro|meu|me|diz|fala|sera|que|quanto|quanta|como|qual|quantos?|e|eh|o|a|os|no|na|n?ess[ea]|n?est[ea]|do|de|da|dar|daria|pra|pro|para|por|dia|dias|valor|limite|dinheiro|grana|livre|gastar|posso|pode|podemos|consigo|poder|vou|vai|ter|tenho|terei|sobra|sobrar|fica|ficar|ta|eu|gente|ainda|vem|proxim[oa]|todo)$/;

function lerVem(t: string, f: string): Vem | null {
  if (SEM_GASTAR.test(t) && /\b(?:hoje|amanha)\b/.test(t)) return "semGastar";
  const fds = FIM_DE_SEMANA.test(t), dia = fds ? undefined : t.match(DIA)?.[1];
  if ([fds, dia != null, /\bamanha\b/.test(t)].filter(Boolean).length !== 1) return null;
  const resto = t.replace(fds ? FIM_DE_SEMANA : dia ? DIA : /\bamanha\b/, " ").split(" ").filter(Boolean);
  if (resto.some((p) => !EM_VOLTA.test(p))) return null;
  const r = resto.join(" ");
  // "e amanhã?" sozinho só é pergunta com o "e" ou com a interrogação; "amanhã" pode ser a resposta de outra coisa
  const pergunta = /\bquanto\b|\bcomo (?:que )?(?:eu )?(?:fica|ficar|ta|vai)\b|\b(?:valor|limite)\b|\b(?:posso|consigo|podemos|da|vou poder)\b.*\bgastar\b/.test(r);
  if (!pergunta && !(/^(?:e|ai|entao|mas)\b/.test(t) || /\?\s*$/.test(f))) return null;
  if (!pergunta && /\b(?:gastar|posso|consigo|tenho|vou|vai|ter|poder)\b/.test(r)) return null;
  if (dia) return DIAS.indexOf(dia) as Vem;
  return !fds ? "amanha" : /\b(?:que vem|proximo)\b/.test(t) ? "outroFimDeSemana" : "fimDeSemana";
}

export interface PediuGastar {
  tipo: "hoje" | "resumo";
  /** quer comprar alguma coisa e não disse o preço */
  semPreco?: true;
  /** "mereço um mimo?": até quanto dá hoje */
  mereco?: true;
  /** "e amanhã?", "e no fim de semana?" (amanha.ts) */
  vem?: Vem;
}

/** `f`: a mensagem sem acento e em minúsculas. Só vale sem número na frase (com valor, é "posso gastar 200?"). */
export function lerDaPraGastar(f: string): PediuGastar | null {
  if (/\d|\n/.test(f)) return null;
  const t = f.replace(/[?!.,;:…]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 90) return null;
  const vem = lerVem(t, f);
  if (vem != null) return { tipo: "hoje", vem };
  if (GASTAR.test(t)) return { tipo: /\bmes\b/.test(t) ? "resumo" : "hoje" };
  if (LIMITE_DO_DIA.test(t)) return { tipo: "hoje" };
  if (APERTO.test(t) || COMO_ESTOU.test(t)) return { tipo: "resumo" };
  if (QUANTO_HOJE.test(t) && /\bhoje\b/.test(t) && TEM_HOJE.test(t) && !NAO_E_DO_DIA.test(t)) return { tipo: "hoje" };
  if (SOBRA_DO_MES.test(t)) return { tipo: "resumo" };
  if (DA_QUANTO.test(t)) return { tipo: /\bmes\b/.test(t) ? "resumo" : "hoje" };
  // "quero, posso?", "trabalhei, mereço?": o jeito da marca de perguntar, sem dizer o quê
  if (MERECO.test(t)) return { tipo: "hoje", mereco: true };
  if (QUERO_POSSO.test(t)) return { tipo: "hoje", semPreco: true };
  const q = t.match(QUER);
  // "posso comprar?" sozinho já tem a explicação de como perguntar; "dá pra ir?" sem dizer aonde não é compra
  if (q && !NAO_E_COMPRA.test(q[2]) && (q[2].trim() || /^(sair|jantar|almocar|lanchar|viajar)$/.test(q[1]))) return { tipo: "hoje", semPreco: true };
  return null;
}

/**
 * Jeitos de escrever que atrapalhavam a leitura: abreviação ("qnto", "hj"), verbo com o dedo errado ("gasti 30") e o
 * crédito do celular ("coloquei 30 de crédito no celular" é recarga, não compra no cartão).
 */
export function jeitoDeEscrever(t: string): string {
  return t
    // "sim, uber 20": o "sim" é da conversa, e não do nome
    .replace(/^\s*(?:sim|aham|uhum|ok)[\s,.!]+(?!card\b)(?=\p{L}[^\n]*\d)/iu, "")
    // "e o aluguel é 900 dia 5", "ah, uber 25": o começo da fala virava parte do nome ("Ah e uber"). Pergunta continua inteira
    .replace(/^[^\S\n]*(?:(?:e|a[ií]|da[ií]|ah|ent[aã]o|tamb[eé]m)(?:[^\S\n]|[,.!]){1,5}){1,4}(?=\p{L}[^\n]*\d)(?![^\n]*\?)/gimu, "")
    // "tem o aluguel, 900 dia 5": é quanto ele é
    .replace(/^tem\s+([oa]\s+\p{L}[\p{L} ]{1,38}?),?\s+(?=(?:r\$ ?)?\d[\d.,]*(?: reais)?,? dia \d{1,2}[.! ]*$)/iu, "$1 é ")
    .replace(/(^|[^\p{L}\p{N}])(?:qnt|qnto|qto|qts|qnts)(?![\p{L}\p{N}])/giu, "$1quanto")
    .replace(/(^|[^\p{L}\p{N}])hj(?![\p{L}\p{N}])/giu, "$1hoje")
    .replace(/(^|[^\p{L}\p{N}])(?:amnh|amn)(?![\p{L}\p{N}])/giu, "$1amanhã")
    .replace(/^(\s*(?:eu |ja |já )?)(?:gasti|gastie|gastey|gatei|gstei|gastri|gsatei)(?=\s)/i, "$1gastei")
    .replace(/^(\s*(?:eu |ja |já )?)(?:pagei|paguie|pagui|pguei|pageui)(?=\s)/i, "$1paguei")
    .replace(/^(\s*(?:eu |ja |já )?)(?:recbi|recibi|recebir|resebi|recebie)(?=\s)/i, "$1recebi")
    .replace(/^(\s*(?:eu |ja |já )?)(?:compri|comprie|conprei|comprrei)(?=\s)/i, "$1comprei")
    .replace(/(\d[\d.,]*(?:\s*reais)?)\s+(?:de |em )?cr[eé]ditos?\s+((?:no|pro|pra o|para o|do|em|na|pra|para)\s+(?:meu |minha |o |a )?(?:celular|telefone|chip|linha|bilhete [uú]nico|vem|vale[- ]transporte)\b)/giu, "$1 de recarga $2");
}
