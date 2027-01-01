// Quem lê (o cérebro) pode se enganar: "ainda não paguei a luz" vira "paga", "não tira a academia" vira "tirar". Antes de gravar, o app
// confere a frase dela no pedaço que fala daquela coisa: se ela diz o contrário do plano, ou fala do que ainda vai fazer, ele pergunta.
// Pago, recebido e tirar só passam com um sinal disso no que ela escreveu ("paguei", "caiu", "não vou mais"). Funções puras, testadas em
// tests/contradiz.test.ts.
import { numerosFalados } from "./falado";
import { fold, tokens } from "./text";

/** O que o plano faz com a coisa: pago ou recebido (ou uma parte), de volta ao que falta, fora da lista, ou de outro jeito (o valor, o dia, o nome).
 * "porOutro": a conta que outra pessoa pagou, ou vai pagar, sai deste mês; só o "não" contraria. */
export type Rumo = "feito" | "porOutro" | "parte" | "desfeito" | "tirar" | "mudar";
export interface DeQuem { nome: string; /** é o que ela paga */ conta: boolean }

/** O verbo com uma letra errada ("receibi 240 da Renata", "não receibi", "canselei a academia"): lido como o certo. As palavras que existem ficam. */
const VERBOS = ["paguei", "pagou", "recebi", "recebeu", "recebemos", "quitei", "acertei", "entrou", "depositou", "cancelei", "cancela", "cancelar", "apaguei"], EXISTE = /^(?:recebe[rm]?|recebo|receba|pague[ms]?|pagos|pagoes|entrar|entram|entro|acerte[sm]?|quites?|deposito|cancele[ms]?|cancelas|apague[ms]?)$/;
const semErro = (f: string) => f.replace(/\b[a-z]{5,}\b/g, (q) => (EXISTE.test(q) ? q : VERBOS.find((c) => umaLetra(q, c)) ?? q));
/** Uma letra a mais, a menos, trocada, ou duas trocadas de lugar. */
function umaLetra(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let k = 0; while (k < a.length && a[k] === b[k]) k++;
  return a.slice(k + 1) === b.slice(k + 1) || a.slice(k) === b.slice(k + 1) || a.slice(k + 1) === b.slice(k) || (a[k] === b[k + 1] && a[k + 1] === b[k] && a.slice(k + 2) === b.slice(k + 2));
}
/** "Vê se não troca uma pela outra", "cuidado para não errar": é recado para o app, e não o que ela quer. */
const semRecado = (f: string) => f.replace(/\b(?:ve|veja|cuida|cuidado|olha|atencao|toma cuidado)(?: ai| bem)?(?: se| pra| para)? nao [^.;!?,\n]*|\bnao (?:confund|mistur|err[ae]\b|troca (?:uma?|as|os) )[^.;!?,\n]*/g, " ");
/** "Não pera 20 não 22": é "20 não, 22", sem a vírgula. */
const semVirgula = (f: string) => f.replace(/(\b(?:nao|pera\w*|ops|opa|errei)[ ,]+(?:dia |r\$ ?)?\d[\d.,]*) nao (?=(?:dia |r\$ ?)?\d)/g, "$1 nao, ");
/** "N paguei", "num paguei", "naum": o não, como se escreve no WhatsApp. */
const comNao = (t: string) => semErro(semRecado(semVirgula(fold(numerosFalados(t.replace(/(?<!\p{L})é(?!\p{L})/giu, "eh"))).replace(/\bnao e (?=[a-z\d])/g, "nao eh ").replace(/\b(?:naum|nan|nn|n)\b(?=\s)/g, "nao").replace(/\bnum (?=(?:e |foi |era |vou |quero |precisa |mexe |muda |tir\w+ |apag\w+ |pag\w+ |quit\w+ |receb\w+ |ca(?:iu|iram)\b|entrou\b))/g, "nao ").replace(/\s+/g, " ").trim()))).replace(SO_NAO_AVISOU, " ; ");
/** "Esqueci de falar", "esqueci de anotar", no fim do que ela contou: esqueceu de avisar, e não de pagar. */
const SO_NAO_AVISOU = /\b(?:(?:e|so|mas|que|eu|quase|tinha|tava|ia) )*esquec(?:i|eu|emos|ido|endo) (?:de |d[ae] )?(?:te |lhe |me )?(?:fala|avisa|conta|dize|anota|marca|registra|comenta|informa|lanca)r?(?: (?:aqui|antes|isso|ontem|hoje|(?:pra|para|pro|a) (?:voce|vc|ti|tu)))*(?=\s*(?:$|[.,;!?]| (?:que|mas|so que) ))/g;
/** "Paguei a luz a água não", sem vírgula: o não colado no nome de uma coisa dela é só dessa. ("Nem a luz nem a água", "a luz com a água" não se partem.) */
function soltar(f: string, x: DeQuem, outras: DeQuem[]): string {
  return f.replace(/(?<=[a-z\d] )(?<!\b(?:e|ou|nem|com|sem|de|da|do|em|no|na|por|pra|para|pro|mais|menos|so|nao|que|ainda|eh) )(?=(?:[oa]s?|d[oa]s?|minh[oa]s?|meus?) ((?:[a-z]+ ){1,4}?)(?:(?:eu|ainda|ja|el[ea]|tambem|tbm) )*(?:nao|sim)\b)/g, (_, nome: string) => (!TEM_VERBO.test(nome) && [x, ...outras].some((o) => cita(nome, o.nome)) ? "; " : ""));
}
/** Cada pedaço da frase com um verbo só dele. ("Tenho que pagar" não se parte; "não esquece que eu paguei", sim.) */
const partir = (f: string) => f.replace(/(?<=[a-z]) nao (?=(?:[oa]s?|d[oa]s?|minh[oa]s?|meus?) [a-z]+(?: [a-z]+){0,2}$)/, " ; nao ").replace(/(?<!\bde |\bpra |\bpara |\bpor )\b(?:menos|exceto|tirando|fora|so nao) (?=(?:[oa]s?|d[oa]s?|minh[oa]s?|meus?) [a-z])/g, "; nao ").replace(/\b((?:esquec|lembr|avis|anot|marc|fal|cont|registr)\w*)(?: ai| ja| de)? que\b/g, "$1 ;").split(/[.,:](?!\d)|[;!?\n]+|\s-+\s|\b(?:mas|so que|porem|entao|dai|e|pois|porque|pq|por isso)\b(?! que\b)/).map((x) => x.trim()).filter(Boolean);

const FEITO_CONTA = String.raw`(?:pag(?:uei|ou|aram|amos|o|a|as|os)|quit(?:ei|ou|amos|ad[oa]s?)|acert(?:ei|ou|ad[oa])|liquid(?:ei|ou|ad[oa])|debit(?:ou|aram|ad[oa])|ca(?:iu|iram)|saiu|passei|resolvi|resolvid[oa]|adiant(?:ei|amos)|antecip(?:ei|amos))`;
const FEITO_GANHO = String.raw`(?:pag(?:ou|aram|o|a|os|as)|ca(?:iu|iram)|receb(?:i|emos|ido|ida)|entr(?:ou|aram)|ve?io|vieram|ping(?:ou|aram)|deposit(?:ou|aram)|transferi(?:u|ram)|mand(?:ou|aram)|devolve(?:u|ram)|volt(?:ou|aram)|cheg(?:ou|aram)|quit(?:ou|aram)|acert(?:ou|aram)|deu|deram)`;
const FAZER = String.raw`(?:pag(?:ar|arem|arei|aria)|quitar|acertar|liquidar|debitar|cair|receber|entrar|vir|depositar|devolver|voltar|transferir|chegar)`;
const TIRAR = String.raw`(?:tir(?:a|ar|e|em|ei|o|ou|ando)|apag(?:a|ar|uei|o)|apague|remov(?:a|e|er|i)|exclu(?:a|i|ir)|risc(?:a|ar|ue|uei)|cancel(?:a|ar|e|ei|o|ou|amos|ando)|cort(?:a|ar|e|ei|o)|elimin(?:a|ar|e)|delet(?:a|ar|e|ei)|encerr(?:a|ar|ei|ou)|esquec(?:e|er|a))`;
const MUDAR = String.raw`(?:mud(?:a|ar|e|ei|o|ou|ando)|mex(?:e|er|a|i)|troc(?:a|ar|ue|uei|o)|troque|pass(?:a|ar|e|ei|o|ou)|aument(?:a|ar|e|ei|ou)|sob(?:e|em)|sub(?:ir|iu)|baix(?:a|ar|e|ou)|bot(?:a|ar|e|ei)|coloc(?:a|ar|uei)|coloque|poe|por|adi(?:a|ar|e|ei|ou)|jog(?:a|ar|ue)|diminu(?:i|ir|iu)|reajust(?:a|ar|ou)|alter(?:a|ar|e|ei)|empurr(?:a|ar|e)|antecip(?:a|ar|e)|divid(?:e|ir|a|i)|parcel(?:a|ar)|separ(?:a|ar))`;
/** Um verbo no meio do nome: não é nome. */
const TEM_VERBO = new RegExp(String.raw`\b(?:${FEITO_CONTA}|${FEITO_GANHO}|${FAZER}|${TIRAR}|${MUDAR})\b`);
/** O que pode vir entre o "não" e o verbo sem que o verbo deixe de ser negado: "não é para tirar", "não quero que você mude". */
const LIGA = String.raw`(?:(?:e|era|foi|eh|precis\w+|quero|queria|vou|vai|vamos|pode|posso|podia|consigo|consegui|to|estou|tava|me|se|te|eu|ela|ele|voce|vc|a gente|o|a|os|as|isso|essa|esse|ess[ae]s|minha|meu|minhas|meus|pra|para|que|de|do|da|mais|ainda|nem|nunca|tenho|tem|deu|da|devo|devia|deve|deveria|ia|pretendo|penso|pensando|em|querendo|mandei|pedi|falei|disse|mandou|sei|lembro|lembra|tive|como|nada|tinha|tinham|foram|nenhum|nenhuma|conseguiu|conseguiram|chegou|terminei|acabei|ter|sido|ja|pens[ea]|invent[ea]|adianta|dizendo)\s+)`;
const NAO = String.raw`\b(?:nao|nunca|nem|sem|ninguem|nenhum[a]?)\s+`;
/** Ainda não aconteceu, ou ela só pensou nisso. */
const HIPOTESE = /\b(?:pens(?:ando|o|ei|amos|ava) em|quase|sera(?: que)?|talvez|quem sabe|tomara|imagina|(?:to|estou|tava) (?:querendo|pensando|afim|a fim)|pretendo|planej\w+|nao sei|sei la|e se|cogit\w+|vou ver|estud(?:o|ando)|em duvida|na duvida|(?:vendo|ver|pensando|sei|decidindo|avaliando) se|se (?:eu|a gente|nos|for|der|(?!nao )(?:[a-z]+ ){1,3}(?:[a-z]{2,}(?:ar|er|ir)|puder|quiser|vier|tiver))|(?:nao )?decidi se)\b/;
/** "Não dá pra mudar o celular pro dia 20?" é um pedido. */
const PEDE_COM_NAO = /\bnao (?:da(?:ria)?|tem como|teria como|pode(?:ria)?|consegue|conseguiria|quer|rola)\b[^?]*\?/;
const re = (x: string) => new RegExp(x);
const parecem = (a: string, b: string) => a === b || (a.length > 4 && b.length > 4 && a.slice(0, 5) === b.slice(0, 5)) || (Math.min(a.length, b.length) > 2 && a.replace(/s$/, "") === b.replace(/s$/, ""));
const cita = (p: string, nome: string) => { const ditas = tokens(p); return tokens(nome).filter((t) => ditas.some((q) => parecem(q, t) || (q.length > 3 && t.startsWith(q)))).length; };

/** O que pode sobrar num pedaço que ainda é da mesma coisa ("ainda não paguei a conta deste mês", "vou pagar no banco amanhã"). */
const DA_MESMA = /^(?:mas|porem|ted|transferencia|hoje|ontem|anteontem|amanha|agora|ainda|ja|nao|nunca|nem|dias?|semana|mes|ano|que|vem|depois|antes|so|tudo|tod[oa]s?|inteir[oa]|parte|metade|resto|restante|mesmo|nada|mais|menos|contas?|boleto|fatura|valor|dinheiro|pix|banco|app|aplicativo|lista|reais|real|conto|atrasad[oa]|vencid[oa]|vez|vezes|el[ae]s?|isso|ess[ae]|del[ae]s?|eu|voce|gente|segunda|terca|quarta|quinta|sexta|sabado|domingo|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|proxim[oa]|ultim[oa]|cedo|tarde|noite|manha|logo|acho|viu|ta|to|tava|tou|estou|esta|estava|tenho|tem|tinha|vou|vai|vao|vamos|ia|foi|foram|era|ser|sido|ter|precis\w+|quero|queria|devia|devo|consegui|consigo|pode|posso|deu|dar|conseguir|falt\w+|aberto|devendo|engano|errad[oa]|errei|desculpa|sem|quando|ate|aqui|la|por|pra|para|pro|juros|multa|us[aeo]\w*|rolou|certo|completou|passou|errado|ruim|erro|\d[\d.,]*)$/;
/** Um pedaço sem o nome dela que fala de outro assunto: "vou quitar a dívida do banco", "não paguei o rapaz". */
const deOutraCoisa = (p: string, x: DeQuem) => tokens(p).some((q) => !DA_MESMA.test(q) && !/^(?:pag|pagu|quit|receb|ca[iu]|entr|deposit|devolv|volt|estorn|tir|apag|cancel|desmarc|marqu|marc|anot|mex|mud|deix|esquec|lembr)/.test(q) && !cita(q, x.nome));
/** "vai": ainda vai ser ("vou pagar amanhã"). Contraria o plano, mas não o que ela já disse que fez ("recebi a comissão, vou quitar a dívida"). */
type Diz = "sim" | "nao" | "vai" | null;
/** O que vale de vários pedaços: o que ela disse por último, sem que o "vou" desfaça o que ela já fez. */
const vale = (l: Diz[]): Diz => l.filter((d) => d === "sim" || d === "nao").pop() ?? l.filter((d) => d !== null).pop() ?? null;
const NAO_NO_FIM = /\bnao(?: ainda| ne| viu| hein| senhor[a]?)?$/, AINDA_NAO = /\bainda nao\b/, /** só valem se nada mais na frase diz que pagou ("paguei 100, falta 80") */ EM_ABERTO = /\b(?:em aberto|pendente|(?:to|estou|fiquei) devendo|falt(?:a|am|ou|ava|ando)|atras\w+|vencid[oa]|(?:fic(?:a|ou|am)|deix(?:a|ei|o)) (?:so )?(?:pra|para|pro) (?:o )?(?:depois|amanha|mes|semana|proxim[oa]|ano|dia|semana))\b/, ACABOU = /\b(?:acab(?:ei|ou|aram|amos) de|termin(?:ei|ou) de|consegui(?:u|ram)?|foi|voltei de|precisei|tive (?:que|de)|deu (?:pra|para)|depois de|antes de|(?:pra|para|sem) nao)\b/;
const LOGO = String.raw`(?:so |ja )?(?:amanha|depois|dia|semana|mes que|no (?:fim|final|comeco|dia|mes|proximo)|na (?:semana|segunda|terca|quarta|quinta|sexta|proxima)|segunda|terca|quarta|quinta|sexta|sabado|domingo|mais tarde|quando|assim que|logo|daqui)\b`;
/** Este pedaço diz que foi pago (ou que caiu), que não, ou nada disso. */
/** "Caiu e voltou", "entrou, mas estornaram": o dinheiro não ficou. */
const FOI_E_VOLTOU = /\b(?:caiu|cairam|entrou|entraram|veio|chegou|pagou|pagaram|depositou|recebi|paguei|passou)\b.*\b(?:voltou|voltaram|estorn\w+)\b|^(?:(?:mas|e|so que|ai|depois|porem) )*(?:(?:[oa] )?(?:pix|dinheiro|banco|ted|transferencia|el[ea]s?) )?(?:ja )?(?:voltou(?! tudo)|voltaram|estorn\w+)\b/;
export const foiEVoltou = (texto: string) => comNao(texto).split(/[.;!?\n]/).some((p) => /\b(?:caiu|entrou|pagou|recebi|paguei|depositou)\b/.test(p) && FOI_E_VOLTOU.test(p) && !/\bdevolv/.test(p));
/** "Paguei nada", "que paguei o quê", "o pix do condomínio voltou": não foi. */
const NADA = /\b(?:paguei|pagou|pagaram|quitei|recebi|caiu|entrou) (?:foi )?nada\b|^que (?:paguei|pagou|quitei|recebi|caiu)\b.*\bo que\b/, O_PIX_VOLTOU = /\b(?:pix|ted|transferencia|pagamento|debito) (?:d[oa]s? (?:[a-z]+ ){1,3})?(?:voltou|voltaram|estorn\w+)\b/, VER_SE = /\b(?:ver|verei|vendo) se (?:eu |ja )?(?:[a-z]+ )?(?:pag|quit|acert|cai|receb|entr|deposit)/;
const QUITE = /\bnao (?:me |lhe |te )?(?:(?:to|tou|estou|esta|ta|estao|tao|fiquei|ficou) (?:me )?devendo|dev(?:o|e|em|emos)) (?:mais(?: nada)?|nada(?: mais)?)\b(?! (?:[a-z]+ )?[a-z]+[aei]r\b)/;
function dizFeito(p: string, conta: boolean): Diz {
  if (NADA.test(p) || (conta && O_PIX_VOLTOU.test(p)) || /\brecus(?:ou|ad[oa]|aram)\b|\bdeu (?:o |um )?(?:cano|calote)\b/.test(p)) return "nao";
  if (VER_SE.test(p)) return "vai";
  if (/\b(?:app|aplicativo|sistema|site|sinal|conexao|pix) (?:[a-z]+ ){0,3}?(?:caiu|saiu|travou)\b/.test(p)) return null;
  if (FOI_E_VOLTOU.test(p) && !/\bdevolv/.test(p)) return "nao";
  const verbo = conta ? FEITO_CONTA : FEITO_GANHO, tem = re(String.raw`\b${verbo}\b`).test(p);
  // "não devo mais nada do dentista", "o Rui não me deve mais nada": foi. ("Não devo mais nada, só o dentista" é o contrário)
  if (QUITE.test(p) && !/\b(?:so|somente|apenas|menos|exceto|tirando|fora|alem|a nao ser|sem ser|falt\w+|ainda|resto|acho|quando|se|ate|depois)\b/.test(p)) return "sim";
  // "a água sim", depois de "a luz eu não paguei"
  if (/^(?:[a-z]+ ){1,5}sim$/.test(p) && !/\b(?:acho|talvez|parece|nao)\b/.test(p)) return "sim";
  if (/\bnao so\b/.test(p)) return tem ? "sim" : null;
  if (/\b(?:nao (?:rolou|deu certo|foi|passou|completou|caiu)|deu (?:errado|ruim|erro)|esquec(?:i|eu|emos) (?:d[aeo]s?|minh[ao]|meu)|nada (?:ainda|ate agora)|ainda nada|cade)\b/.test(p)) return "nao";
  // "paguei para não pagar juros", "não vou pagar mais nada": o não é de outra coisa
  const antes = p.split(/\b(?:pra|para|por|sem|senao|que) nao\b/)[0];
  if (antes !== p && re(String.raw`\b${verbo}\b`).test(antes)) return dizFeito(antes.trim(), conta);
  if (/\b(?:mais nada|nada (?:mais|alem)|o resto|o restante|mais nenhum[a]?)\b/.test(p)) return null;
  if (re(String.raw`${NAO}${LIGA}{0,4}(?:(?:[a-z]+ ){0,2}?)(?:${conta ? FEITO_CONTA : FEITO_GANHO}|${FAZER})\b`).test(p)) return "nao";
  if (/\bter (?:sido )?(?:pago|paga|quitado|caido|recebido|entrado|vindo|depositado|devolvido|acertado)\b/.test(p)) return "nao";
  if (AINDA_NAO.test(p) && !/\bainda nao (?!(?:o|a|os|as|me|foi|se|deu|consegui|tive|ta|esta|recebi|pag|quit|ca[ii]|entr|ve?i|deposit|devolv|transfer|cheg|ping|acert|debit)\b|pag\w|quit\w|receb\w|entr\w|deposit\w|devolv\w)[a-z]/.test(p)) return "nao";
  // ("300 não, 200": é o número que não é)
  if (NAO_NO_FIM.test(p) && !/\bpor que nao$|\d(?: reais| conto)? nao$/.test(p)) return "nao";
  if (/\b(?:quase|sera que|esqueci|esqueceu|deix(?:ei|ou)(?! (?:[a-z]+ ){0,3}?(?:pag|quitad|acertad)[oa]s?\b)) (?:de |eu |ja |nao )?(?:[a-z]+ ){0,2}(?:pag|quit|acert|receb|ca[i]|entr)/.test(p) || /\b(?:(?:queria|devia|deveria|podia|poderia|gostaria de|era (?:pra|para|p)|ia|iria) (?:ja |eu )?(?:ter |ter sido |ter side )?(?:pag|quit|acert|cai|receb|entr|vir|vind|deposit|devolv)\w*)/.test(p)) return "nao";
  // "pago dia 20", "ele paga na sexta", "cai amanhã": o que ainda vai ser
  const jaE = /\b(?:foi|foram|ja|ta|tao|esta|estao|tava|era|ficou|deixei|tudo)\b/.test(p);
  if (conta && /\b(?:eu|so) pago\b/.test(p)) return "vai";
  if (!tem && /\b(?:sai|cai|vence|debita|entra|vem|recebo) (?:so )?(?:no |em |la |pro )?dia \d/.test(p)) return "vai";
  // ("diz que pagou, mas não vi nada": é ele que diz)
  if (!conta && /\b(?:diz|disse|falou|fala|jura|jurou) que (?:ja |me )*(?:pag|deposit|mand|transfer)/.test(p)) return "nao";
  if (!jaE && re(String.raw`\b${LOGO}(?: [a-z]+){0,4} (?:${conta ? "pago|quito|acerto|debita|cai" : "recebo|paga|pagam|cai|caem|vem|entra|entram|chega|deposita|devolve"})\b`).test(p)) return "vai";
  if (!jaE && re(String.raw`\b(?:${conta ? "pago|quito|acerto|debita|cai" : "recebo|paga|pagam|cai|caem|vem|entra|entram|chega|deposita|devolve"}) (?:[a-z]+ ){0,3}?${LOGO}`).test(p)) return "vai";
  if (tem) return "sim";
  if (re(String.raw`\b${FAZER}\b`).test(p)) return ACABOU.test(p) ? "sim" : "vai";
  // a conta que chegou não é a conta paga
  return conta && /\b(?:cheg(?:ou|aram)|ve?io|vieram|recebi)\b/.test(p) && /\b(?:conta|boleto|fatura|cobranca)\b/.test(p) ? "nao" : null;
}
/** Este pedaço manda tirar, manda não tirar, ou nada disso ("não vou mais na academia" é o motivo). */
function dizTirar(p: string): Diz {
  // ("o davi não vai sair da escola", "não dispensei a diarista"; "não vou mais" é o contrário)
  if (!/\bmais\b/.test(p) && /\bnao (?:[a-z]+ ){0,3}?(?:sair|saiu|sai|saio|par(?:ar|ou|ei)|larg\w+|acabou|encerr\w+|desist\w+|dispens\w+|vend\w+|fech\w+|termin\w+|perd\w+|troquei)\b/.test(p)) return "nao";
  // ("não esquece da Carla" é para lembrar dela; "não esquece de tirar a internet" é para tirar)
  const lembra = /^(?:[a-z]+ )?nao (?:me |se )?esquec\w+ ?/;
  if (lembra.test(p)) { const resto = p.replace(lembra, "").trim(); return resto ? dizTirar(resto) ?? "nao" : null; }
  const tira = re(String.raw`\b${TIRAR}\b`).exec(p);
  if (tira) {
    const nega = re(String.raw`${NAO}(${LIGA}|\S+\s+(?=\S+\s+(?:e|nao)\b)){0,6}${TIRAR}\b`).exec(p);
    // "não uso mais tira", tudo junto: o "mais" fecha o motivo, e o verbo é a ordem
    if (nega && !/\bmais (?:tira|apaga|cancela|exclui|risca|corta|deleta)$/.test(nega[0]) && !/^nao esquec/.test(nega[0].replace(/(?:me|de|se) /g, ""))) return "nao";
    if (re(String.raw`\b${TIRAR}\b(?: [a-z]+){0,3} nao(?: viu| hein| ta)?$`).test(p)) return "nao";
    if (HIPOTESE.test(p) || re(String.raw`\b(?:vou|vamos|vai|ia|iria|iamos|devia|deveria|podia|ainda vou|vou ter (?:que|de)|se eu) (?:[a-z]+ ){0,2}?${TIRAR}\b`).test(p)) return "nao";
    return "sim";
  }
  if (HIPOTESE.test(p) && SAI.test(p)) return "nao";
  if (/^(?:eu )?nao (?:vou|quero)(?: nao| ainda)?$/.test(p)) return "nao";
  if (/^(?!.*\b(?:mais|nao [a-z]+ )\b)(?:[a-z]+ ){1,4}nao$/.test(p) || /\bcontinua\b/.test(p)) return "nao";
  if (/^(?:deixa(?! (?:de|pra la|para la|fora|quieto de lado))|mantem|mantenha|manter)\b/.test(p) || /\b(?:continu(?:o|a|ar|amos)|(?:vou|quero) (?:manter|continuar|ficar)|mantem|segue|sigo|fico) (?:com|na|no|usando|pagando|indo|fazendo|igual|valendo)\b/.test(p) || /\bainda (?:to|estou|uso|usamos|pago|pagamos|vou|tenho|faco|quero|preciso|fico)\b/.test(p)) return "nao";
  return null;
}
/** O número novo está neste pedaço, dito com um "não" na frente ("não é 200"), ou como era antes ("era 200")? */
const PARA_AI = String.raw`(?:so|mas|agora|ainda|depois|amanha|pago|deixa|joga|empurra|vem|cai|passa|muda|bota|poe|fica|vence|pro|pra|para|ate|eh?|chama|virou)`;
function dizMudar(p: string, novos: string[]): Diz {
  if (/\bnao (?:foi |esta |ta |e |eh )?(?:confirm\w+|decidi\w*|certo)\b/.test(p)) return "nao";
  const doNovo = novos.filter((v) => re(String.raw`(?<![\d.,])${v.replace(/[.,]/g, "\\$&")}(?![\d]|[.,]\d)`).test(p));
  const verboNegado = re(String.raw`${NAO}${LIGA}{0,5}${MUDAR}\b`).test(p) && !/^nao (?:me )?(?:esquec|deix)/.test(p);
  if (verboNegado || (re(String.raw`\b${MUDAR}\b`).test(p) && NAO_NO_FIM.test(p))) return "nao";
  // ("a diarista queria 150 mas fechamos 130": o que pediram não é o que ficou)
  if (doNovo.length && /\b(?:queria|quis|queriam|pedi(?:a|u|am|ram)) (?!mud|pass|troc|bot|coloc)/.test(p) && !/\b(?:deixei|aceitei|topei|concordei|fiz|dei)\b/.test(p)) return "nao";
  if (HIPOTESE.test(p) || re(String.raw`\b(?:ainda vou|quase|ia|iria) ${MUDAR}\b`).test(p)) return doNovo.length || re(String.raw`\b${MUDAR}\b`).test(p) ? "nao" : null;
  if (!doNovo.length) return null;
  return doNovo.every((v) => { const n = v.replace(/[.,]/g, "\\$&");
    return re(String.raw`\bnao (?!esquec|deix|so\b|mas\b|agora\b)(?:[a-z$]+ )?(?:(?!${PARA_AI}\b)[a-z$]+ ){0,5}?(?:r\$ ?)?${n}(?![\d]|[.,]\d)`).test(p) || re(String.raw`\bnao (?:vai|foi|passa|passou|sobe|subiu|muda|mudou|pode|quero) (?:pra|para|a|pro|passar) (?:[a-z$]+ ){0,2}?(?:r\$ ?)?${n}(?![\d]|[.,]\d)`).test(p) || re(String.raw`\bd[eo] (?:r\$ ?|dia )?${n} (?:reais )?(?:pra|para|por|a|pro)\b`).test(p) || re(String.raw`\bera(?! (?:pra|para))(?: [a-z$]+){0,2} (?:r\$ ?)?${n}(?![\d]|[.,]\d)(?! mais\b)`).test(p) || re(String.raw`\b(?:em vez d[eoa]|ao inves d[eoa]|no lugar d[eoa]|antes era|era antes)(?: (?:os|as|o|a|dia|r\$))* ?${n}(?![\d]|[.,]\d)`).test(p) || re(String.raw`\b(?:devia|deveria|podia|poderia|era (?:pra|para)|queria que)(?: [a-z$]+){0,3} (?:r\$ ?)?${n}(?![\d]|[.,]\d)`).test(p);
  }) ? "nao" : "sim";
}
const ENGANO = /\b(?:engan\w*|err(?:ei|o|ad[oa]s?)|confundi|desmarc\w*|mentira|estorn\w*|volt(?:ou|aram|a)|desfaz\w*|devolv\w*|falso|equivo\w*)\b/;

/** Os pedaços que falam dela: os que dizem o nome, e os que vêm logo depois sem dizer o de outra ("a luz, ainda não paguei"). */
function dela(partes: string[], x: DeQuem, outras: DeQuem[]): string[][] {
  const mais = partes.map((p) => Math.max(0, ...[x, ...outras].map((o) => cita(p, o.nome)))), minha = partes.map((p, k) => cita(p, x.nome) > 0 && cita(p, x.nome) === mais[k]), solta = mais.map((n) => !n);
  if (!minha.some(Boolean)) return [partes.filter((_, k) => solta[k])];
  return partes.flatMap((_, k) => {
    if (!minha[k]) return [];
    let fim = k + 1; while (fim < partes.length && solta[fim]) fim++;
    let ini = k; while (ini > 0 && solta[ini - 1]) ini--;
    return [[...partes.slice(k, fim), "<", ...partes.slice(ini, k)]];
  });
}
/**
 * A frase diz o contrário do plano, nesta coisa? O que ela disse por último sobre ela é o que vale ("não paguei ontem, paguei hoje").
 * `soDito`: só o que está escrito com todas as letras, sem pedir um sinal de que foi (o que já está assim não muda). `conversa`: o que ela disse antes, para a resposta de uma palavra só ("a luz"). `novos`: os números do plano, como ela escreveria ("220", "180,50").
 */
/** Outros jeitos de dizer que foi ("luz ok", "o condomínio já foi", "pode marcar a luz") e de mandar tirar ("parei a natação", "não uso mais"). */
const FOI = /\b(?:ok|okay|foi|foram|ja era|feit[oa]|pront[oa]|cert[oa]|certinh[oa]|conclui\w*|mandei|transferi\w*|compens\w+|confirm\w+|baixa|na mao|no bolso|marc(?:a|ar|ad[oa]|o)|marqu(?:e|ei)|anot(?:a|ar|e|ei|ad[oa])|na conta|em dia|resolv\w+|renov(?:ou|ei)|livr(?:ei|ou)|cobr(?:ou|aram)|descont(?:ou|aram)|zer(?:ei|ou|ad[oa])|sim|depois de pagar|gastei|dei|tirei|debito|pagei|pagui\w*|pgu?ei|pg|resebi|receby|cai[ol])\b/, FOI_SINAL = /[\u2705\u2714\u2611\u{1F44D}\u{1F44C}\u{1F64C}]/u;
const SAI = /\b(?:acab\w+|par(?:ei|ou|ar|amos|a)|sa(?:i|iu|ir|io|imos)|encerr\w+|desist\w+|dispens\w+|demit\w+|mand(?:ei|amos|ou) embora|perdo\w+|abri mao|mais [^;]*\bnao\b|vend(?:i|eu|emos)|larg\w+|troquei|fech\w+|termin\w+|fur(?:ou|aram)|perd\w+|engan\w*|errad\w*|errei|repetid\w*|duplicad\w*|duas vezes|fora|some|sumi\w*|desmarc\w+|ja era|morreu|pra la|para la|zer\w+|limp\w+|quit\w+|sem|(?:nao|ninguem|nunca) (?:[a-z]+ ){0,5}mais|nao (?:me )?(?:deve|vai|vem|existe|era|e|eh|rolou|deu|quis|quer|tem|tenho|paga|pago|uso|vou|preciso))\b/;
const SO_NAO = /^nao (?!(?:eh? |era )?mais\b)(?:[oa]s? |d[oa]s? |minh[oa]s? |meus? )?((?:[a-z]+ ?){1,4}|(?:r\$ ?|dia )?\d[\d.,]*)$/;
/** "Paguei a luz, só que não": é ironia, e nada foi. */
const IRONIA = /\bso que n(?:ao|aum)?(?: ne| viu| hein| mesmo)?(?: (?:k+|rs+|(?:ha|he|hue)+h?))*\s*(?:$|[.,;!?\n])/;
export function contradiz(texto: string, x: DeQuem, outras: DeQuem[], rumo: Rumo, novos: string[] = [], conversa: string[] = [], soDito = false): boolean {
  if (rumo !== "desfeito" && IRONIA.test(fold(texto))) return true;
  if (rumo === "tirar" && /\bqueria\b[^.;!?]*\bmas\b/.test(fold(texto))) return true;
  // "cancelei o oculista, o dentista continua"
  if (rumo === "tirar" && comNao(texto).split(/[^a-z0-9]+/).some((q, k, l) => cita(q, x.nome) > 0 && /^(?:continua|fica|segue|permanece)$/.test(l[k + 1] ?? "") && !/^(?:so|ate|sem|fora)$/.test(l[k + 2] ?? ""))) return true;
  const partes = partir(soltar(comNao(texto), x, outras)), soNao = (p: string) => { const oque = p.match(SO_NAO)?.[1].trim(); return Boolean(oque && (rumo === "mudar" && novos.includes(oque.replace(/^(?:r\$ ?|dia )/, "")) || tokens(oque).every((q) => cita(q, x.nome) > 0) && tokens(oque).length)); }, le = (p: string): Diz => (soNao(p) ? "nao" : /* ("não devo mais nada, falta o dentista") */ QUITE.test(p) && !cita(p, x.nome) && partes.some((q) => cita(q, x.nome)) ? null : rumo === "tirar" ? dizTirar(p) : rumo === "mudar" ? dizMudar(p, novos) : rumo === "parte" && /\bnao\b.*\b(?:tudo|tod[ao]|inteir[ao]|complet[ao]|so|total)\b/.test(p) ? null : dizFeito(p, x.conta));
  // "alguém pagou a água?": ela pergunta, e não conta ("paguei a água, tá?" conta)
  if (rumo === "feito" && partir(comNao(texto).replace(/\?/g, " qqq ?")).some((p) => / qqq$/.test(p) && cita(p, x.nome) > 0 && !/ (?:ta|viu|ok|okay|ne|hein|beleza|blz|certo|entendeu|sabia|viste) qqq$|\b(?:marc|anot|registr|bot|coloc)\w*|\bbaixa\b/.test(p))) return true;
  // ("não, da luz foi 200 só": o não é para o que o app disse)
  if (partes.length > 1 && partes[0] === "nao") partes.shift();
  if (!partes.length) return false;
  // "não paguei a de novembro, só a de dezembro": pagou uma delas, e de qual mês é outra conferência
  if (["feito", "parte"].includes(rumo) && partes.some((p) => /^(?:foi )?so (?:a|o) d(?:e|o|a|est?e|est?a) (?:mes|[a-z]{4,9})(?: passado)?$/.test(p))) return false;
  /** o que os pedaços em volta de um que diz o nome dizem; sem verbo no dela, vale o vizinho ("a luz e a internet eu não paguei") */
  const lido = dela(partes, x, outras).map((grupo) => {
    const meio = grupo.indexOf("<"), daqui = meio < 0 ? grupo : grupo.slice(0, meio), antes = meio < 0 ? [] : grupo.slice(meio + 1), comNome = Number(meio >= 0), soltas = (l: string[]) => (rumo === "mudar" ? l : l.filter((p) => !deOutraCoisa(p, x)));
    // ("não paguei todas, só 150 da luz": o que vem depois do "só" é o contrário do que veio antes)
    return vale([...daqui.slice(0, comNome), ...soltas(daqui.slice(comNome))].map(le)) ?? (/^(?:foi )?(?:so|apenas|somente)\b/.test(daqui[0] ?? "") ? null : vale(soltas(antes).map(le)));
  });
  const diz = vale(lido) ?? (rumo === "feito" && dela(partes, x, outras).flat().some((p) => EM_ABERTO.test(p) && !/\brest\w+/.test(p)) ? "nao" : vizinho(partes, x, le));
  if (rumo === "mudar" && diz === "nao" && PEDE_COM_NAO.test(fold(texto))) return false;
  if (diz === null && !soDito && (rumo === "feito" || rumo === "tirar")) {
    // nenhum sinal, nem na frase nem no que ela vinha dizendo: quem leu supôs, e o app confirma
    const f = [texto, ...conversa].map(comNao).join(" ; ");
    return !(rumo === "tirar" ? SAI.test(f) || re(String.raw`\b${TIRAR}\b`).test(f) : FOI.test(f) || FOI_SINAL.test(texto) || re(String.raw`\b(?:${FEITO_CONTA}|${FEITO_GANHO})\b`).test(f));
  }
  if (rumo === "desfeito") return diz === "sim" && !ENGANO.test(comNao(texto)) && !partes.some((p) => cita(p, x.nome) > 0 && /\b(?:nao|nunca|nem|ainda|so)\b/.test(p));
  return diz === "nao" || (diz === "vai" && rumo !== "porOutro");
}
/** O nome sozinho no pedaço ("paguei a luz e a internet"): vale o de antes; se ele e o de depois dizem coisas diferentes, não dá para saber. */
function vizinho(partes: string[], x: DeQuem, le: (p: string) => Diz): Diz {
  const k = partes.findIndex((p) => cita(p, x.nome) > 0);
  if (k < 0 || /^(?:foi )?(?:so|apenas|somente)\b/.test(partes[k])) return null;
  const antes = partes.slice(0, k).map(le).filter((d) => d !== null).pop() ?? null, depois = partes.slice(k + 1).map(le).find((d) => d !== null) ?? null;
  return antes && depois && antes !== depois ? null : antes ?? depois;
}

const SUBIU = /\b(?:sub(?:iu|iram|ir|indo)|aument\w*|cresceu|reajust\w*|mais car[oa]s?|maior(?:es)?|a mais|mais (?:r\$ ?)?\d)/, DESCEU = /\b(?:desc(?:eu|eram|er)|(?:a)?baix(?:ou|aram|ar)|diminu\w+|reduz\w+|mais barat[oa]s?|menor(?:es)?|a menos|menos (?:r\$ ?)?\d)/, SEM_CERTEZA = /\b(?:nao|achei|pensei|achava|ia|iria|em vez|antes)\b/;
/**
 * O número é da frase, mas não é o valor desta coisa: é quanto subiu ("a escola subiu 50"), a multa, uma parte que já foi ("o Rui me pagou
 * 50"), ou é de outra ("45 no mercado, e a luz é dia 20"; "a luz 214 e a água 82", trocados). `pagou`: o plano também marca como pago.
 */
export function numeroTrocado(texto: string, x: DeQuem & { total: number }, outras: DeQuem[], para: string, novo: number, novos: string[], pagou: boolean): boolean {
  if (!novos.length) return false;
  const f = comNao(texto), partes = partir(f), minhas = dela(partes, x, outras).flat().filter((p) => p !== "<"), n = String.raw`(?:r\$ ?)?(?<![\d.,])(?:${novos.map((v) => v.replace(/[.,$]/g, "\\$&")).join("|")})(?![\d]|[.,]\d)`, sinal = /^\s*[+-]/.test(para), fica = sinal ? x.total + (para.trim()[0] === "-" ? -novo : novo) : novo;
  const minha = minhas.join(" ; "), sobe = SUBIU.test(minha), desce = DESCEU.test(minha);
  // o que subiu não fica menor do que era, nem o que desceu fica maior
  if (sobe !== desce && !SEM_CERTEZA.test(minha) && (sobe ? fica < x.total - 0.004 : fica > x.total + 0.004)) return true;
  if (!sinal) {
    if (re(String.raw`\b(?:multa|juros|desconto|aumento|reajuste|acrescimo|taxa) de (?:uns |umas )?${n}|${n} (?:reais |conto )?(?:a (?:mais|menos)|de (?:multa|juros|desconto|aumento|acrescimo|reajuste|diferenca))\b`).test(minha)) return true;
    if (novo < x.total / 2 && re(String.raw`\b(?:desceu|(?:a)?baixou|diminuiu${x.conta ? "|caiu" : ""}) (?:so |uns |umas |mais |quase )*${n}`).test(minha)) return true;
    if (!pagou && novo < x.total - 0.004 && re(String.raw`\b(?:paguei|pagou|pagaram|dei|devolveu|mandou|depositou|adiantei|adiantou|gastei${x.conta ? "" : "|deu"}) (?:(?:me|te|so|apenas|uns|ja|pra|para|mim) )*${n}`).test(minha)) return true;
  }
  // com mais de um número na frase, metade ou o dobro do que era, sem ela dizer com todas as letras ("foi 200", "agora é 200"): confirma
  if (!sinal && !pagou && x.total > 0 && (f.match(/\d[\d.,]*/g) ?? []).length > 1 && (novo < x.total / 2 || novo > x.total * 2) && !re(String.raw`\b(?:pra|para|por|eh?|era|veio|vem|foi|fica|ficou|fechou|vale|sao|ser|ta|esta|agora|sempre|valor|valendo|custa${x.conta ? "|deu" : ""}) (?:(?:so|de|uns|umas|quase|em|pra|para|agora) )*${n}`).test(f)) return true;
  return numeroDeOutra(texto, x, outras, novos);
}
/** "A luz 214 e a água 82", com os números trocados; "45 no mercado, e a luz é dia 20", com o 45 na luz. De cada número, o dono é o nome dito por último antes dele, a menos que o nome venha logo depois ("82 da água"). */
export function numeroDeOutra(texto: string, x: DeQuem, outras: DeQuem[], novos: string[], dia = false): boolean {
  const ditas = comNao(texto).split(/[^a-z0-9.,]+/).map((p) => p.replace(/[.,]+$/, "")).filter(Boolean), meu = (p?: string) => Boolean(p && cita(p, x.nome)), deOutra = (p?: string) => Boolean(p && !meu(p) && outras.some((o) => cita(p, o.nome)));
  const dono = (k: number) => { for (let i = k - 1; i >= 0; i--) if (meu(ditas[i])) return "x"; else if (deOutra(ditas[i])) return "outra"; return null; };
  const LIGA_NO = /^(?:reais|conto|pila|n[oa]s?|d[eoa]s?|pr[oa]|para|com|[oa]s?|minh[oa]|meu)$/, depois = (k: number) => { let i = k + 1; while (i < ditas.length && LIGA_NO.test(ditas[i])) i++; return i > k + 1 ? ditas[i] : undefined; };
  const onde = ditas.flatMap((p, k) => (novos.includes(p) ? [k] : []));
  if (!onde.length || onde.some((k) => dono(k) === "x" || (!deOutra(ditas[k - 1]) && (meu(ditas[k + 1]) || meu(depois(k)))))) return false;
  // ela disse outro número para esta
  if (ditas.some((p, k) => /^\d/.test(p) && dono(k) === "x" && (dia || ditas[k - 1] !== "dia"))) return true;
  // ("230 na verdade", sem dizer de quem, é da coisa de que a conversa falava)
  return !dia && ditas.some(meu) && onde.every((k) => Boolean(depois(k)) && /^[a-z]{3,}$/.test(depois(k)!) && !DA_MESMA.test(depois(k)!));
}
/** "Paguei 100 do dentista, falta 150", "paguei metade do aluguel": foi uma parte, e não tudo. */
export function foiUmaParte(texto: string, x: DeQuem & { total: number }, outras: DeQuem[]): boolean {
  const minhas = dela(partir(comNao(texto)), x, outras).flat(), quanto = (p: string) => [...p.matchAll(/(?<![\d.,]|dia )(\d[\d.]*(?:,\d{1,2})?)(?! ?(?:dias?|vezes|x|h|horas?|contas?|mes|meses|parcelas?|boletos?|semanas?)\b)(?![\d.,])/g)].map((m) => Number(m[1].replace(/\./g, "").replace(",", ".")));
  return minhas.some((p) => (/\bmetade\b|\b(?:um pedaco|uma parte|um pouco)\b/.test(p) && !/\b(?:outra|segunda|ultima|d?essa) (?:metade|parte)\b|\b(?:metade|parte|pedaco|pouco) (?:que|restante)\b/.test(p))
    || (/\bfalt(?:a|am|ou|aram|ando) (?:so |ainda |uns |mais )*(?:r\$ ?)?\d/.test(p) && quanto(p).length > 0)
    // "paguei 200 do aluguel", que é de 1.200; "entrou só 300 da comissão"
    || (!deOutraCoisa(p, x) && /\b(?:paguei|pagou|dei|deu|entrou|caiu|recebi|mandou|depositou|devolveu|adiantei)\b/.test(p) && quanto(p).some((v) => v > 0 && v < x.total - 0.004)));
}
