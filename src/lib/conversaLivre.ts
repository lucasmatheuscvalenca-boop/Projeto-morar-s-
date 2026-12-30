// Quando a mensagem não é um pedido que o app conhece e ninguém escreveu uma resposta na hora: o app responde pelo
// assunto, com os números da pessoa, ou faz uma pergunta curta. Nunca uma recomendação solta nem uma lista enorme.
// Função pura (sem servidor), testada em tests/conversa-livre.test.ts.
import { desistiuDaCompra } from "./compraDesistida";
import { art, comMaiuscula, minusc } from "./coordenador";
import type { SobraDoMes } from "./diaADia";
import type { Movimento } from "./agendaDinheiro";
import type { BotaoConversa as Botao } from "./cartaoConversa";
import { COMO_CANCELAR, NO_SUPORTE, perguntaComoCancelar } from "./cancelarApp";
import { categorizar } from "./categorias";
import { addDays, formatDay, monthName, weekday } from "./dates";
import { lerFontesInteiro } from "./fontes";
import { CAIU_OUTRA_COISA, CHEGOU_UMA_CONTA, numeroDeOutraCoisa, valoresDaFrase } from "./anotacaoClara";
import { money, parseValor, r2 } from "./money";
import { CONTA_DITA, semCumprimento } from "./parser";
import { pedeOQueNaoFaz } from "./naoFaz";
import { querEmprestimo } from "./outraHistoria";
import { semSegredos } from "./segredos";
import { capitalize, cortar, fold, semInternetes } from "./text";

export interface OQueSei {
  /** quanto dá até o fim do mês e por dia; null: a pessoa não contou quanto ganha */
  livre: { total: number; porDia: number; dias: number; mes: string } | null;
  /** pagando tudo, quanto sobra sem guardar nada, e quanto disso está separado para guardar (o livre já vem sem ele) */
  conta?: SobraDoMes;
  proximaEntrada: Movimento | null;
  proximaConta: Movimento | null;
  /** tudo que entra e tudo que sai com data, em ordem: para "meu salário cai que dia?" e "quando vence a luz?" */
  entradas?: Movimento[];
  contas?: Movimento[];
  /** a próxima vez que cai cada dinheiro que varia, mesmo longe ("e a participação, quando vem?") */
  fontes?: Movimento[];
  /** os ganhos deste mês que o app já tem como recebidos: o livre conta com eles */
  jaCairam?: string[];
  /** onde dá para segurar: a categoria do dia a dia em que mais gastou no mês (nunca o aluguel nem a luz) */
  maior: { categoria: string; total: number } | null;
  temDividas: boolean;
  /** quanto a pessoa tem guardado */
  guardado?: number;
  exemploDeReceber: string;
  /** o dia de hoje: "sem grana até sexta" precisa saber que dia é a sexta */
  hoje?: string;
  /** a última coisa dita foi "Anotado… Errou? Mande desfazer": o "não" que vem agora é dela */
  acabouDeAnotar?: boolean;
}
export interface RespostaLivre { texto: string; botoes?: Botao[]; /** a resposta pode ser só o valor: "45" */ espera?: { nome: string; entrada: boolean; sim?: string; compra?: true; frase?: string } }

const GASTAR: Botao = { texto: "quanto posso gastar?", titulo: "Quanto posso gastar" };
const CONTAS: Botao = { texto: "quais contas faltam?", titulo: "Contas que faltam" };
const MAIORES: Botao = { texto: "onde mais gastei?", titulo: "Onde mais gastei" };
const RECEBER: Botao = { texto: "o que tenho a receber?", titulo: "O que vou receber" };

const PARAR_AVISOS = /\b(?:para|pare|parar|chega|cansei|nao quero(?: mais)?) (?:de |com |os |as )?(?:me )?(?:mandar |receber |enviar )?(?:tant[oa]s? |esses |essas |mais )?(?:lembrete|aviso|notificac|mensage)/;
const FALAR_COM_GENTE = /\b(?:falar com (?:uma |um |alguma )?(?:pessoa|gente|alguem|atendente|humano|responsavel|dono)|com quem (?:eu )?(?:falo|estou falando|to falando)|atendimento|atendente|suporte|reclama\w+)\b/;

/** Só um cumprimento (com ou sem "tudo bem?"). */
export const soCumprimento = (texto: string): boolean =>
  /^(?:(?:oi+e*|ola+|opa|eai|e ai|eae|fala|salve|alo|bom dia|boa tarde|boa noite|tudo bem|tudo bom|td bem|blz|beleza|como vai|como (?:voce|vc) (?:esta|ta)|banqueiro|meu banqueiro|querido|amigo)[\s,!.?]*){1,5}$/.test(fold(texto).replace(/\s+/g, " ").trim());

function doLivre(s: OQueSei): string {
  if (!s.livre) return "Para eu dizer quanto dá para gastar, me conte quanto você ganha. Por exemplo: *salário 2.500 dia 5*.";
  if (s.livre.total <= 0.004) return `Até o fim de ${s.livre.mes} não sobra nada livre, então agora vale segurar.`;
  return `Até o fim de ${s.livre.mes} você tem *${money(s.livre.total)}* livres, ${money(s.livre.porDia)} por dia.`;
}
/** As contas cabem? Primeiro isso. O que está separado para guardar vem depois: se só ele não cabe, nenhuma conta fica sem pagar. */
function seFecha(s: OQueSei): string {
  if (!s.livre || !s.conta) return doLivre(s);
  const { sobra, separado, guardado } = s.conta;
  if (sobra < -0.004) return `Ainda não fecha: ${separado > 0.004 ? "mesmo sem guardar nada, " : ""}faltam *${money(-sobra)}* para pagar tudo até o fim de ${s.livre.mes}.`;
  const sobram = sobra < 0.005 ? "não sobra nem falta nada" : `sobram *${money(sobra)}*`;
  if (separado < 0.005) return `Fecha: pagando tudo, ${sobram}.`;
  if (sobra > separado - 0.005) return `Fecha: pagando tudo, ${sobram}. Desses, *${money(separado)}* estão separados para guardar.`;
  if (guardado > sobra + 0.004) return `Só fecha tirando *${money(r2(guardado - sobra))}* do que você já guardou neste mês.`;
  return `As contas fecham: pagando tudo, ${sobram}. Só não dá para guardar tudo o que está separado, *${money(separado)}*.`;
}
/** Com livre, quanto dá por dia; sem livre, se pelo menos as contas fecham. */
const comoEsta = (s: OQueSei): string => (s.livre && s.livre.total <= 0.004 ? seFecha(s) : doLivre(s));
/** A entrada (ou a conta) que a pergunta cita pelo nome. */
const oNomeado = (movs: Movimento[] | undefined, f: string): Movimento | undefined =>
  movs?.find((m) => fold(m.nome).split(/[^a-z0-9]+/).some((p) => p.length >= 3 && !/^(?:conta|contas|das?|dos?|para|com|mes|dia)$/.test(p) && new RegExp(`\\b${p}\\b`).test(f)));
const quando = (m: Movimento) => (m.atrasada ? `venceu ${formatDay(m.atrasada)}` : `${formatDay(m.data)}`);
const entrada = (m: Movimento) => `${m.nome}, ${quando(m)}${m.semValor ? "" : `, ${m.varia ? "uns " : ""}${money(Math.abs(m.valor))}`}`;
/** A próxima conta. A que já venceu pode ter sido paga sem ela contar: pergunta, e o "sim" dá baixa. */
function contaDaVez(s: OQueSei): { linha: string; botoes: Botao[]; espera?: RespostaLivre["espera"] } {
  const p = s.proximaConta;
  if (!p?.atrasada) return { linha: p ? `A próxima conta: ${entrada(p)}.` : "", botoes: [] };
  const paguei = `paguei ${p.nome.toLowerCase()}`, dia = p.atrasada.slice(0, 7) === p.data.slice(0, 7) ? `dia ${Number(p.atrasada.slice(8, 10))}` : formatDay(p.atrasada);
  return { linha: `${comMaiuscula(art(p.nome))} ${minusc(p.nome)} ainda aparece em aberto, venceu ${dia}. Já pagou?`, botoes: [{ texto: paguei, titulo: "Já paguei" }], espera: { nome: p.nome, entrada: false, sim: paguei } };
}
/** O ganho de valor certo, que o livre do mês dele já conta. O que varia e o que já tem dono ficam fora. */
const valorCerto = (m: Movimento) => !m.varia && !m.semValor && !m.comDono;
/** "O salário não caiu": o livre conta com ele, então dizer "ainda não conto" era mentira. O que ela precisa saber é o que segurar. */
function fixoAtrasado(s: OQueSei, dela: Movimento, f: string): string {
  const nome = `${art(dela.nome)} ${minusc(dela.nome)}`, hoje = s.hoje!, mes = monthName(hoje.slice(0, 7)).split(" ")[0].toLowerCase(), doMes = monthName(dela.data.slice(0, 7)).split(" ")[0].toLowerCase();
  if (dela.data.slice(0, 7) !== hoje.slice(0, 7)) return s.jaCairam?.some((x) => oNomeado([{ ...dela, nome: x }], f))
    ? `Entendi. Aqui ${nome} de ${mes} está como recebido, e o livre conta com ele. Se ainda não caiu, mude para *Pendente* em Ganhos, na tela do mês.`
    : `Entendi. O livre de ${mes} não conta com ${nome} de ${doMes}.\n${doLivre(s)}`;
  const c = s.proximaConta, dia = (x: string) => `dia ${Number(x.slice(8, 10))}${x.slice(0, 7) === hoje.slice(0, 7) ? "" : ` de ${monthName(x.slice(0, 7)).split(" ")[0].toLowerCase()}`}`;
  return `Entendi. O livre de ${mes} já conta com ${nome}, então segura até ${art(dela.nome) === "a" ? "ela" : "ele"} cair.${c ? ` A primeira conta é ${art(c.nome)} ${minusc(c.nome)}, ${c.atrasada ? `que venceu ${dia(c.atrasada)}` : dia(c.data)}.` : ""}`;
}
/** Monta a resposta com a pergunta da conta vencida no fim, que é onde ela responde, e no máximo três botões. */
function comAConta(s: OQueSei, partes: string[], botoes: Botao[]): RespostaLivre {
  const c = contaDaVez(s);
  return { texto: [...partes, c.linha].filter(Boolean).join("\n"), botoes: [...c.botoes, ...botoes].slice(0, 3), ...(c.espera ? { espera: c.espera } : {}) };
}
/** "sem grana até sexta", "até dia 20", "até o salário cair": o dia de que ela fala. */
function ateQuando(f: string, s: OQueSei): { dia: string; dito: string } | null {
  if (!s.hoje) return null;
  const m = f.match(/\bate (?:(?:a|o) )?(?:proxim[oa] )?(?:(domingo|segunda|terca|quarta|quinta|sexta|sabado)|dia (\d{1,2})|(amanha)|((?:(?:o|a|meu|minha|cair|chegar|entrar|receber|proximo) )*(?:salario|pagamento)|(?:eu )?receber))\b/);
  if (!m) return null;
  for (let k = 1; k <= 31; k++) {
    const dia = addDays(s.hoje, k), semana = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][weekday(dia)];
    if (m[1] ? fold(semana) === m[1] : m[2] ? Number(dia.slice(8, 10)) === Number(m[2]) : m[3] ? true : dia === s.entradas?.find((x) => !x.varia)?.data)
      return { dia, dito: m[1] ? `${semana} (${formatDay(dia)})` : m[3] ? `amanhã (${formatDay(dia)})` : formatDay(dia) };
  }
  return null;
}
/** O que vence até lá, o que pode esperar e quanto dá por dia: quem está sem dinheiro agora não quer ouvir quanto tem livre no mês. */
function ateLa(s: OQueSei, { dia, dito }: { dia: string; dito: string }): string[] {
  const contas = (s.contas ?? []).filter((m) => !m.atrasada), vence = contas.filter((m) => m.data <= dia), depois = contas.filter((m) => m.data > dia && m.data <= addDays(dia, 15)).slice(0, 3);
  const total = r2(-vence.reduce((a, m) => a + m.valor, 0));
  return [
    vence.length ? `Até ${dito} ${vence.length === 1 ? "só vence" : "vencem"}: ${vence.slice(0, 5).map(entrada).join("; ")}.${vence.length > 1 ? ` Ao todo, *${money(total)}*.` : ""}` : `Até ${dito} não vence nenhuma conta.`,
    depois.length ? `${depois.length === 1 ? "Pode esperar" : "Podem esperar"}: ${depois.map(entrada).join("; ")}.` : "",
    !s.livre ? "" : s.livre.total > 0.004 ? `Fora isso, segure em *${money(s.livre.porDia)}* por dia.` : "Fora isso, agora só o essencial.",
    s.proximaEntrada && s.proximaEntrada.data > dia ? `O próximo dinheiro: ${entrada(s.proximaEntrada)}.` : "",
  ];
}
const paraSegurar = (s: OQueSei) => (s.maior ? `Fora as contas, o que mais pesou no mês foi ${s.maior.categoria}, ${money(s.maior.total)}: é por aí que dá para segurar.` : "");

/** Quem está sofrendo recebe o telefone do CVV na hora, sem depender de ninguém para ler. */
const NAO_QUER_VIVER = /\b(?:(?:quero|queria|vontade de) (?:morrer|sumir|desaparecer|me matar)|me matar|tirar (?:a )?minha vida|nao quero mais viver|nao aguento mais viver|(?:sem|perdi a) vontade de viver|nao vejo (?:mais )?sentido (?:em viver|na vida)|acabar com (?:a minha vida|a propria vida|tudo de uma vez)|desistir d(?:a vida|e viver))\b/;
/** "vc mostra meus gastos pra alguém?", "quem vê o que eu mando aqui?" */
export function perguntaDePrivacidade(texto: string): boolean {
  const f = fold(semInternetes(texto)).replace(/\s+/g, " ").trim();
  // "paguei netflix e seguro do carro" é conta paga, e não "é seguro?"
  if (/^(?:(?:ja|eu|hoje|ontem) )*(?:paguei|quitei|gastei|comprei|recebi|anota)\b/.test(f)) return false;
  return !/\d/.test(f) && f.length < 120 && (/\b(?:mostra|conta|passa|manda|vende|compartilha|fala|ve|le|enxerga|sabe|acessa|tem acesso)\b.*\b(?:meus?|minhas?|o que eu|isso|aqui)\b.*\b(?:pra alguem|para alguem|pros outros|pra outr[oa]s? pessoas?|pro banco|pra ninguem|pra (?:minha|meu) [a-z]+)\b/.test(f) || /\b(?:quem|alguem|ninguem|mais alguem|outra pessoa)(?: mais)? (?:pode ver|consegue ver|ve|le|vai ver|tem acesso|sabe)\b/.test(f) || /\b(?:e|eh|ta|fica) (?:seguro|confiavel|sigiloso|privado)\b|\bmeus dados\b.*\b(?:segur|vaz|vend|proteg)\w*/.test(f));
}

const SOZINHOS: [RegExp, string][] = [[/almocei/, "Almoço"], [/jantei/, "Jantar"], [/lanchei/, "Lanche"], [/abasteci/, "Combustível"]];
/**
 * O que se responde na hora, sem ninguém pensar: o "bom dia", o "quem é você?" e o "me explica como funciona" (sem assunto).
 * Antes vinha a lista inteira de comandos.
 */
/** "posso pegar 200 da reserva?", "dá pra usar a poupança?" (com "comprar" na frase, a conta é a da compra). */
const MEXER_NA_RESERVA = /^(?!.*\bcompr)(?=.*(?:\?|\b(?:posso|da pra|da para|devo|vale a pena|preciso|quero|queria)\b)).*\b(?:pegar|usar|tirar|mexer|sacar|gastar)\b.{0,30}\b(?:reserva|poupanca|caixinha|cofrinho|porquinho|cofre|guardado|que guardei)\b/;
export function conversaCurta(texto: string): boolean {
  if (texto.length < 90 && MEXER_NA_RESERVA.test(fold(texto).replace(/\s+/g, " "))) return true;
  const f = fold(texto).replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();
  if (!/\d/.test(texto) && (PARAR_AVISOS.test(f) || FALAR_COM_GENTE.test(f))) return true;
  if (!/\d/.test(texto) && (NAO_QUER_VIVER.test(f) || perguntaDePrivacidade(texto))) return true;
  if (/^(?:(?:oi+|ola|opa|e ai) )?(?:como|por onde) (?:eu )?(?:que )?(?:faco (?:pra|para) )?(?:eu )?comec(?:ar|o)$/.test(f)) return true;
  return soCumprimento(texto) || /^(?:(?:oi|ola|opa|e ai|mas|afinal|me diz) )?(?:quem (?:e|eh) (?:voce|vc|tu)|(?:me )?explica (?:ai )?como (?:isso |o app |tudo |voce |vc )?funciona|como (?:isso |o app |voce |vc |tudo )?funciona(?: isso)?|o que (?:voce|vc|tu) (?:e|eh|faz)|pra que (?:voce |vc |isso )?serve|nao sei (?:usar|mexer)(?: nisso| no app)?)$/.test(f);
}

/**
 * Sem ninguém para pensar, uma pergunta não pode virar anotação: "vale a pena trocar de celular agora? 2200" virava um
 * gasto de 2.200 e "tenho uma dívida de 3 mil, o que eu faço?", outro. Só o leitor próprio usa isto.
 */
export function ehPergunta(texto: string): boolean {
  // "e aí, td bem? recebi hoje a comissão": o "?" é do cumprimento
  const f = fold(semCumprimento(texto)).replace(/\s+/g, " ").trim();
  // "gastei 30 no mercado?": já aconteceu, é só o jeito de escrever
  if (/^(?:(?:oi|eu|ja|hoje|ontem)[ ,]+)*(?:gastei|paguei|comprei|recebi|ganhei|caiu|guardei)\b/.test(f) && !/\b(?:o que (?:eu )?(?:faco|devo)|o que (?:voce|vc) acha|vale a pena|sera que)\b/.test(f)) return false;
  return /\?/.test(f) || /^(?:sera que|vale a pena|compensa|como|quanto|quando|qual|quais|onde|por ?que|o que|devo|da pra|vou conseguir|consigo)\b/.test(f) || /\b(?:o que (?:eu )?(?:faco|devo fazer)|o que (?:voce|vc) acha|vale a pena|sera que)\b/.test(f);
}

/** Pegou emprestado: entrou, mas tem de voltar. Não é gasto nem ganho. */
/** "tá difícil fechar o mês", "não consegui fechar o mês", "quero fechar no azul": quer saber como está, e não encerrar o mês. */
const FECHAR_NO_AZUL = /\bfechar (?:o |esse |este |mais um )?mes\b|\b(?:fechar|terminar|ficar|sair|ir)\b.{0,20}\bno (?:azul|positivo|verde|lucro)\b|\bterminar o mes\b/;
/** "queria viajar mas não tenho dinheiro", "queria pagar a luz e não deu". */
const QUERIA_E_NAO_DA = /^(?:(?:oi|poxa|ai|eu)[ ,]+)*(?:queria|quero|gostaria|tava querendo)\b.{3,60}\b(?:mas|e|so que|porem)\b.{0,20}\b(?:nao (?:tenho|posso|deu|da|consigo|tinha|sobrou|sobra|consegui)|(?:to|tou|estou) sem|falta)\b/;
/** "além do salário e das comissões eu tenho várias outras fontes de recebimento": contou que tem, e ainda não contou quais. */
const VARIAS_FONTES = /\b(?:varias|outras|muitas|diferentes|diversas|mais de uma|algumas)\b.{0,20}\b(?:fontes?|entradas?|rendas?|formas? de receb\w+|recebimentos?|ganhos)\b/;
const EMPRESTARAM = /\b(?:peguei|pegar|pedi|tomei|fiz|arrumei|consegui)\b.{0,30}\b(?:emprestad[oa]|(?:um |de )?emprestimo)\b|\bme emprest(?:ou|aram)\b|\b(?:peguei|tomei) (?:uns? )?(?:r\$ ?)?\d[\d.,]*(?: reais| conto| contos| pila)? (?:com|d[aeo]) (?:[ao] )?(?:um |uma )?(?:meu |minha )?(?:mae|pai|irma|irmao|tia|tio|avo|sogr[ao]|cunhad[ao]|prim[ao]|amig[ao]|chefe|patrao|patroa|namorad[ao]|marido|esposa|mulher|vizinh[ao]|colega|agiota)\b/;
const SONHO_DE_GANHAR = /^(?:eu )?(?:quero|queria|gostaria de|preciso|pretendo|sonho em|meu sonho e|vou) (?:ganhar|receber|tirar|faturar|passar a ganhar) .*\b(?:por|ao|no|todo) mes\b/;
const POR_CONTA = /\b(?:sou|trabalho (?:de|como)) (?:freela\w*|autonom[oa]|motorista|diarista|manicure|entregador\w*|vendedor\w*)\b|\bum mes\b.*\bout?ro\b|\bnao tenho (?:salario|renda) fix[oa]\b/;
/** "minha comissão atrasou", "o salário ainda não caiu". */
const ATRASOU = /\b(?:atrasou|atrasaram|vai atrasar|(?:ainda )?nao (?:caiu|veio|entrou)(?: ainda)?|(?:ainda nao|nao) (?:me )?(?:pagaram|depositaram)|ainda nao recebi)\b|(?:\b(?:salario|pagamento|ordenado|comissao|adiantamento)\b.*|^(?:eu )?)\bnao recebi(?: ainda| viu)*[.! ]*$/;
/** A mesma resposta do "ainda não" à pergunta se já caiu. */
export const NAO_CAIU_AINDA = "Tudo bem. Quando cair, é só me contar.";
const CAIR = "(?:caiu|veio|entrou|chegou|recebi|pagou|pagaram|depositou|depositaram)";
/** Diz que caiu ("caiu hoje", "já tá na conta"), sem o "não" na frente. */
const CAIU_SIM = new RegExp(String.raw`(?<!\b(?:nao|nem|n|num)(?: ainda)?(?: me)? )\b${CAIR}\b(?! nada\b)|(?<!\bnao )\bja (?:ta|esta) na conta\b`);
const NAO_CAIU = new RegExp(String.raw`\b(?:nao|nem|n|num) (?:ainda )?(?:me )?${CAIR}\b|\b${CAIR} nada\b|\bnada\b(?=.*\b(?:ainda|ate agora)\b)|\b(?:ainda|ate agora)\b.*\bnada\b`);
const ATRASADO = /(?<!\b(?:nao|nunca|nem) )\b(?:atrasou|vai atrasar|(?:ta|esta) atrasad[oa])\b/;
/** O que pode vir em volta do nome sem mudar o que ela diz. Sobrou outra palavra ("o almoço", "inteiro", "se", "do meu marido"), é outra coisa. */
const EM_VOLTA = /\b(?:ainda|ate agora|ate hoje|por enquanto|hoje|aqui|nada|infelizmente|tambem|d?n?es[st]e mes|do mes|eu|me|oi|bom dia|boa (?:tarde|noite)|poxa|putz|nossa|aff+|olha|viu|entao|gente|cara|o|a|meu|minha|do|da|de|na (?:minha )?conta|(?:pra|para) mim|dinheiro|pagamento|empresa|firma|patrao|patroa|chefe|k{2,}|rs+)\b/g;
const palavra = (p: string) => new RegExp(`(?<![a-z0-9])${p.replace(/[^a-z0-9 ]/g, ".")}(?![a-z0-9])`, "g"), tem = (t: string, p: string) => palavra(p).test(t), semODia = (n: string) => fold(n).replace(/ ?\(dia \d+\)$/, "").trim();
const semAsPalavras = (ditas: string[], t: string) => ditas.reduce((r, p) => r.replace(palavra(p), " "), t);
// (de "semana 2" e "13º", só o nome inteiro: "essa semana não caiu nada" não fala dele)
const palavras = (n: string) => semODia(n).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !/^\d|^(?:das|dos|para|com|mes|dia|conta|dinheiro|pagamento|semana|quinzena|parcela|diaria)$/.test(p));
/** As palavras de um nome que estão na frase (com ele inteiro, também ele). A comissão com outro nome vale por "comissão". */
const ditas = (t: string, n: string) => (tem(t, semODia(n)) ? [semODia(n), ...palavras(n)] : palavras(n).filter((p) => tem(t, p)));
const doGanho = (t: string, i: { descricao: string; tipo: string }) => { const d = ditas(t, i.descricao); return d.length || i.tipo !== "Comissão" || !tem(t, "comissao") ? d : ["comissao"]; };
/** Nome que só pode ser de dinheiro. Em "o João não veio", "o uber atrasou" e "a bolsa não chegou", quem não chegou pode ser outra coisa (revisor, 30/12). */
const E_DINHEIRO = /\b(?:salario|comiss\w+|pagamento|pensao|beneficio|auxilio|aposentadoria|bolsa familia|bpc|loas|13|decimo|ferias|adiantamento|vale|vr|va|aluguel|renda|diaria|quinzena|semana|mesada|premio|bonus|plr|rescisao|seguro.?desemprego|reembolso|restituicao|dinheiro|pix)\b/;
/** O que mais ela tem, para o nome não ser confundido: os ganhos que já caíram, as contas e quem deve a ela. */
interface Outros { ganhos?: string[]; contas?: string[]; devem?: string[] }
const temTodas = (nomes: string[] | undefined, ditos: string[]) => (nomes ?? []).some((n) => ditos.every((p) => palavras(n).includes(p)));
/** A frase fala mesmo deste ganho? `paga`: diz quem paga; `cai`: só se diz de dinheiro. */
function falaDele(t: string, i: { descricao: string; tipo: string }, ditos: string[], outros: Outros, paga: RegExp, cai: RegExp): boolean {
  const inteiro = tem(t, semODia(i.descricao));
  // de "Aluguel do João", o João sozinho só vale para quem paga; e se ele deve a ela, ou se há uma conta com esse nome, pode ser disso
  if (!inteiro && ((!ditos.includes(palavras(i.descricao)[0]) && ditos[0] !== "comissao" && !paga.test(t)) || (outros.devem ?? []).some((n) => ditos.some((p) => palavras(n).includes(p))) || temTodas(outros.contas, ditos))) return false;
  return ditos[0] === "comissao" || E_DINHEIRO.test(fold(i.descricao)) || paga.test(t) || cai.test(t);
}
/**
 * "O salário ainda não caiu", "o João ainda não me pagou", dito sem o app perguntar: de qual ganho deste mês ela fala. Só quando a frase
 * diz UM ganho esperado pelo nome ("o salário" e "a comissão" valem quando há um só) e nega que ele caiu, sem dizer mais nada dele. Na
 * dúvida, vazio, e nada muda: "nada ainda" responde a "gastou algo?", "não caiu ontem, caiu hoje" diz que caiu, e em "o João não me pagou
 * o almoço" o dinheiro é outro (revisor, 30/12). O que ainda não chegou no dia só entra quando ela diz que vai atrasar.
 */
export function quaisNaoCairam<T extends { descricao: string; tipo: string; dia?: number | null }>(texto: string, abertos: T[], hoje: string, outros: Outros = {}): T[] {
  const f = fold(semInternetes(texto)).replace(/[*_"“”'’]/g, "").replace(/\bordenado\b/g, "salario").replace(/\s+/g, " ").trim();
  if (f.length > 200 || (!NAO_CAIU.test(f) && !ATRASADO.test(f)) || /\b(?:ne|hein|sera|certo|ou nao|foi|viu)\s*\?/.test(f)) return [];
  const dia = Number(hoje.slice(8, 10)), mes = fold(monthName(hoje)).split(" ")[0];
  const partes = f.split(/(?<=\?)|[,;.!:\n]+|\b(?:mas|porque|pq|pois|entao|e|porem|so que)\b/).map((p) => p.replace(/[^a-z0-9ºª? ]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  const sobra = (t: string, ditos: string[]) => semAsPalavras(ditos, t.replace(NAO_CAIU, (x) => x.replace(new RegExp(String.raw`\b(?:nao|nem|n|num|${CAIR})\b`, "g"), " ")).replace(ATRASADO, " ")).replace(new RegExp(String.raw`\bde ${mes}\b`), " ").replace(EM_VOLTA, " ").trim();
  /** De qual ela fala neste pedaço: o que tem mais palavras ditas, se for um só. */
  const qual = (t: string): { i: T; ditos: string[] } | null => {
    const atrasou = ATRASADO.test(t), cabem = abertos.filter((i) => i.dia == null || i.dia <= dia), vao = atrasou && !cabem.some((i) => doGanho(t, i).length) ? abertos : cabem;
    const achados = vao.map((i) => ({ i, ditos: doGanho(t, i) })).filter((x) => x.ditos.length), mais = Math.max(0, ...achados.map((x) => x.ditos.length)), um = achados.filter((x) => x.ditos.length === mais);
    if (um.length !== 1 || um[0].i.dia == null) return null;
    const { i, ditos } = um[0];
    if (!falaDele(t, i, ditos, outros, /\b(?:pagou|depositou)\b/, /\b(?:caiu|pagaram|depositaram|recebi (?:nada )?d[aeo]s?)\b/)) return null;
    return { i, ditos };
  };
  const so = (t: string | undefined) => Boolean(t) && !t!.endsWith("?") && !NAO_CAIU.test(t!) && !ATRASADO.test(t!) && !CAIU_SIM.test(t!) && Boolean(qual(t!)) && !sobra(t!, qual(t!)!.ditos);
  const ditos = partes.flatMap((p, n) => {
    if (p.endsWith("?") || (!NAO_CAIU.test(p) && !ATRASADO.test(p))) return [];
    // "meu salário, nada ainda", "ainda não caiu, o salário"
    const t = qual(p) ? p : so(partes[n - 1]) ? `${partes[n - 1]} ${p}` : so(partes[n + 1]) ? `${p} ${partes[n + 1]}` : p, x = qual(t);
    return x && !sobra(t, x.ditos) ? [x.i] : [];
  }), um = [...new Set(ditos)];
  if (um.length !== 1) return [];
  // diz também que caiu ("não caiu no Nubank, caiu no Inter")? Só não atrapalha se for de outra coisa que o app conhece
  const deOutra = (p: string) => !doGanho(p, um[0]).length && [...abertos.filter((i) => i !== um[0]).map((i) => i.descricao), ...(outros.ganhos ?? []), ...(outros.contas ?? [])].some((n) => ditas(p, n).length);
  return partes.some((p) => CAIU_SIM.test(p) && !deOutra(p)) ? [] : um;
}
const UMA_VEZ = /\b(?:vou receber|vai (?:cair|entrar|vir|sair|ser|(?:me )?(?:pagar|depositar))|vao (?:me )?(?:pagar|depositar))\b/g, COSTUME = /\b(?:recebo|cai|entra|vem|sai|(?:me )?(?:pagam?|depositam?))\b/g;
/**
 * "Vou receber o salário dia 9", "a comissão vai cair dia 9": o dia novo de um ganho deste mês que ainda não caiu, sem o "só" (mostrava a
 * lista do que falta receber, e o dia sumia). "Recebo", "cai", "entra" também contam o costume: só valem para o que atrasou (`vale`).
 * Null: a frase diz mais alguma coisa, ou não diz qual.
 */
export function diaDoEsperado<T extends { descricao: string; tipo: string; dia?: number | null }>(texto: string, abertos: T[], hoje: string, vale: (i: T) => boolean, outros: Outros = {}): { i: T; dia: number } | null {
  const f = fold(semInternetes(texto)).replace(/[*_"“”'’]/g, "").replace(/\bordenado\b/g, "salario").replace(/\s+/g, " ").replace(/[.! ]+$/, "").trim();
  if (f.length > 120 || /[?\n/]/.test(f)) return null;
  const achados = abertos.map((i) => ({ i, ditos: doGanho(f, i) })).filter((x) => x.ditos.length), mais = Math.max(0, ...achados.map((x) => x.ditos.length)), um = achados.filter((x) => x.ditos.length === mais);
  if (um.length !== 1) return null;
  const { i, ditos } = um[0];
  // (com uma conta do mesmo nome, "o aluguel cai dia 9" pode ser dela)
  if (!falaDele(f, i, ditos, outros, /\b(?:pagar?|pagam|deposita[rm]?)\b/, /\b(?:cai|cair)\b|\b(?:receber|recebo) d[aeo]s?\b/) || (temTodas(outros.contas, ditos) && !/\b(?:receber|recebo|me (?:pag|deposit)\w+)\b/.test(f))) return null;
  const semNome = semAsPalavras(ditos, f.replace(NAO_CAIU, (x) => x.replace(new RegExp(String.raw`\b(?:nao|nem|n|num|${CAIR})\b`, "g"), " ")));
  const dias = [...semNome.matchAll(/\bdia (\d{1,2})\b/g)], n = Number(dias[0]?.[1]), costume = semNome.replace(UMA_VEZ, " ").search(COSTUME) >= 0, mes = fold(monthName(hoje)).split(" ")[0];
  if (dias.length !== 1 || n === i.dia || n < Number(hoje.slice(8, 10)) || n > 31 || (costume ? !vale(i) : semNome.search(UMA_VEZ) < 0)) return null;
  const sobra = semNome.replace(UMA_VEZ, " ").replace(COSTUME, " ").replace(new RegExp(String.raw`\bdia ${n}(?: de ${mes})?\b`), " ").replace(/\b(?:so|somente|la|no|agora|eles?|mas|e)\b|[^a-z0-9 ]/g, " ").replace(EM_VOLTA, " ").trim();
  return sobra ? null : { i, dia: n };
}
/** "e tem o 13º": o 13 é o nome, não o valor. */
const soO13 = (f: string) => /\b(?:13(?: ?(?:o|º|°))?(?: salario)?|decimo terceiro)(?![\d.,])/.test(f) && !/\b13 (?:reais|conto|n[oa]|de|em|d[oa]|com)\b/.test(f) && !/\d/.test(f.replace(/\b13(?: ?(?:o|º|°))?\b/g, " ").replace(/\bdias? \d{1,2}\b/g, " "));
/** "pedi demissão hoje": não é uma compra (perguntava "Quanto foi?", e os 800 do acerto viravam um gasto "Demissão"). */
const PEDIU_PARA_SAIR = /\b(?:pedi (?:a |minha )?demissao|pedi (?:as |minhas |as minhas )?contas\b(?! d[aeo]\b)|larguei (?:o |meu )?(?:emprego|trabalho|servico)|sai do (?:meu )?emprego)\b/;
const PERDEU_O_EMPREGO = /\b(?:fui demitid[oa]|me demitiram|me mandaram embora|fui mandad[oa] embora|perdi (?:o |meu )?(?:emprego|trabalho)|(?:to|tou|estou|fiquei|fico) (?:sem (?:emprego|trabalho)|desempregad[oa])|desempregad[oa])\b/;

/**
 * Conta como a vida é, com número no meio, e não um gasto de agora: "divido o aluguel com a Ana, minha parte é 650",
 * "em janeiro meu salário sobe para 3.200", "tenho dois filhos na escola, 450 cada". O leitor próprio não sabe o lado
 * nem o mês desse dinheiro: sem ninguém para ler, o app pergunta em vez de anotar errado.
 */
const BANCO_OU_CARTAO = /^(?:banco|cartao|nubank|itau|bradesco|santander|caixa|inter|loja|financeira|cheque|emprestimo|minha|meu|ele|ela|uma?|sua|seu)$/;
/** "tenho aluguel de 1200 dia 10", "tenho que devolver 500 pro João dia 10": ainda não saiu do bolso. */
const TENHO_DE_TODO_MES = /^(?:eu )?(?:(?:tenho|preciso) (?:que |de )?(?!gast)[a-z]|devo )[^?]*\bdia \d{1,2}\b/;
/** Sem o cérebro, estas viravam o contrário do que a pessoa disse: aqui se pergunta. */
const DA_RESERVA = /\b(?:gastei|paguei|comprei|usei)\b.*\b(?:(?:da|na|a) (?:minha )?(?:reserva|poupanca|caixinha)|do (?:meu )?(?:guardado|cofrinho|porquinho|cofre)|(?:que )?(?:tava|estava|tinha|eu tinha) guardad[oa])\b/;
const VOLTOU_PRO_CARTAO = /\bvolt(?:ou|aram)\b.*\b(?:pro|para o|no) cartao\b/;
const TROCOU_UMA_PELA_OUTRA = /^(?:eu )?troquei (?:o |a )?([a-z]{3,20}) (?:pel[oa]|por|para o|para a|pro|pra) ([a-z]{3,20})\b/;
const VAI_GUARDAR = /^(?:eu )?(?:quero|queria|vou|pretendo|preciso|vou tentar|quero tentar) guardar\b/;
const SO_PERGUNTANDO = [DA_RESERVA, VOLTOU_PRO_CARTAO, TROCOU_UMA_PELA_OUTRA, VAI_GUARDAR];
/** Sem o cérebro: tirou da reserva, voltou para o cartão, trocou uma conta pela outra, vai guardar. O que fazer, em uma frase. */
function soPerguntando(f: string, texto: string): RespostaLivre | null {
  const um = valoresDaFrase(texto).filter((v) => v >= 1);
  if (um.length !== 1) return null;
  const v = emReais(um[0]), troca = f.match(TROCOU_UMA_PELA_OUTRA);
  if (DA_RESERVA.test(f)) return { texto: `Esses ${money(um[0])} saíram do que você tinha guardado? Então são duas mensagens: *tirei ${v} da reserva* e depois *gastei ${v}* com o nome do gasto. Assim o livre do mês não muda.`, botoes: [{ texto: `tirei ${v} da reserva`, titulo: "Tirar da reserva" }] };
  if (VOLTOU_PRO_CARTAO.test(f)) return { texto: `Que bom que voltou. Para sair da fatura, apague a compra: mande *apaga* e o nome dela. Se foi só uma parte, mande *estorno ${v}* e o nome.` };
  if (troca) return { texto: `Para trocar uma pela outra, mande as duas: *cancela ${troca[1]}* e *${troca[2]} ${v} todo mês*.`, botoes: [{ texto: `cancela ${troca[1]}`, titulo: `Cancelar ${troca[1]}`.slice(0, 20) }, { texto: `${troca[2]} ${v} todo mês`, titulo: `Anotar ${troca[2]}`.slice(0, 20) }] };
  if (VAI_GUARDAR.test(f)) return { texto: `Boa! Quando separar os ${money(um[0])}, me avise com *guardei ${v}*. Até lá, não mexo no seu livre.`, botoes: [{ texto: `guardei ${v}`, titulo: "Já guardei" }] };
  return null;
}
export function contaUmaSituacao(texto: string): boolean {
  const f = fold(texto).replace(/\s+/g, " ").trim();
  if (/\d/.test(f) && SO_PERGUNTANDO.some((re) => re.test(f))) return true;
  if (EMPRESTARAM.test(f) || SONHO_DE_GANHAR.test(f) || POR_CONTA.test(f) || ATRASOU.test(f) || PERDEU_O_EMPREGO.test(f) || soO13(f)) return true;
  if (!/\d/.test(f) || /^(?:(?:oi|eu|ja|hoje|ontem|agora)[ ,]+)*(?:gastei|paguei|comprei|recebi|ganhei|caiu|guardei|mandei|dei|fiz|deu)\b/.test(f)) return false;
    // "meu salário é 2800" e "minha internet é 99 dia 20" o leitor próprio sabe
  if (CONTA_DITA.test(f)) return false;
  if (/^(?:o |a )?(?:meu|minha) (?:salario|renda|aposentadoria|pensao)(?: fix[oa])?(?: agora| novo| atual)? (?:e|eh) (?:de )?(?:r\$ ?)?[\d.,]+/.test(f)) return false;
  return /\b(?:moro (?:de|em|com|n[oa])|divido|rach(?:o|amos)|minha (?:parte|metade)|(?:meu|minha|meus|minhas|o|a) (?:salario|comissao|aposentadoria|pensao|renda)\b.*\b(?:sobe|desce|aumenta|cai para|cai pra|baixa|vai (?:subir|cair|ser|mudar|para|pra))|(?:tenho|sao) (?:um|uma|dois|duas|tres|quatro|\d+) (?:filh|crianc|cachorr|gato|carro|moto|casa|emprego)\w*|(?:tiro|faco|ganho|recebo) (?:uns |umas |mais ou menos |em media )?(?:r\$ ?)?[\d.,]+ (?:reais )?por (?:dia|corrida|hora|entrega|cliente)|me (?:passa|passam|da|dao|deposita|depositam|manda|mandam)\b.*\btod[oa])\b/.test(f)
    || TENHO_DE_TODO_MES.test(f) || /^[a-z ]{3,25} (?:cai|vence|vem) (?:(?:no |todo )?dia|uns|umas|todo mes) ?\d|\b(?:deve|devem|vai|vao|pode|podem) (?:vir|cair|entrar|chegar)\b/.test(f)
    || /^(?:o |a )?(?:meu|minha) [a-z ]{3,25} (?:e|eh|custa|sao|fica) (?:de |em |uns )?(?:r\$ ?)?\d/.test(f);
}

/** "posso comprar um ps5?", "dá pra trocar de celular agora?": quer comprar e não disse o preço. O nome da coisa, ou null. */
export function compraSemPreco(texto: string): string | null {
  // "posso comprar uma geladeira? a minha queimou": o que vem depois da pergunta é o motivo
  const corte = /^[^?]{8,}\?\s*[^\d?]+$/.test(texto) ? texto.indexOf("?") : -1;
  if (corte > 0) texto = texto.slice(0, corte);
  const f = fold(texto).replace(/\s+/g, " ").replace(/[?!.]+$/, "").trim();
  const m = f.match(/^(?:(?:oi|entao|e|banqueiro|me diz|sera que|sera q|vc acha que|voce acha que|acha que|sabe se)[ ,]+)*(?:eu )?(?:ja )?(?:posso|da pra|da para|daria pra|daria para|consigo|devo|compensa|vale a pena|quero|queria|to querendo|estou querendo|to pensando em|estou pensando em) (?:eu )?(?:comprar|compra|trocar de|trocar (?=o |a |meu |minha )|pegar|levar) (?=[a-z])(.{2,40}?)(?: (?:agora|hoje|esse mes|este mes|ja|logo|em \d{1,2}x|em \d{1,2} vezes|parcelad[oa]|a vista))*$/);
  if (!m) return null;
  const nome = m[1].trim();
  // um valor no nome ("tv de 2000") já é o preço; "ps5", "iphone 16", "tv 50 polegadas" não
  if (/\bde (?:r\$ ?)?\d|\d{3,}|\bmil\b|\b(?:e|ou|se|que|quando|quanto|porque|mas|depois|antes)\b/.test(nome) || /^(?:mais|alguma coisa|algo|nada|tudo|isso|aquilo|coisas?|em dolar|a vista|parcelado)\b/.test(nome)) return null;
  // "um iphone 16" é o modelo; "um lanche 16" é o preço
  if (/ \d{1,2}$/.test(nome) && !/\b(?:iphone|ipad|galaxy|redmi|moto|xiaomi|samsung|playstation|play|ps|xbox|switch|windows|aro|tamanho|numero|serie|tv)\b/.test(nome)) return null;
  const orig = texto.replace(/\s+/g, " ").trim(), i = fold(orig).indexOf(nome);
  const limpo = (i >= 0 && fold(orig).length === orig.length ? orig.slice(i, i + nome.length) : nome).replace(/^(?:meu|minha) /i, "");
  return /^(?:um|uma|uns|umas|o|a|os|as|outr[oa]) /i.test(limpo) ? limpo.replace(/^um /i, "o ").replace(/^uma /i, "a ").replace(/^uns /i, "os ").replace(/^umas /i, "as ") : limpo;
}

/** O número que não é dinheiro: senha, CEP, documento, ano, apartamento, idade. Nunca vira gasto. */
export function numeroQueNaoEDinheiro(texto: string): { resposta: string; esconder?: true } | null {
  const f = fold(texto).replace(/\s+/g, " ").trim();
  if (!/\d/.test(f) || f.length > 120 || /r\$|\breais\b|\b(?:gastei|paguei|comprei|recebi|custou|custa)\b/.test(f)) return null;
  // "o salário mínimo é 1500", "o mínimo vai subir para 1.743": é a notícia, e não o que ela ganha
  if (/^(?:(?:oi|olha|e|agora|ano que vem|em 20\d\d|esse ano)[ ,]+)*(?:o )?(?:novo |valor do )*(?:salario )?minimo (?:novo |agora |hoje |de 20\d\d )*(?:e|eh|esta|ta|foi|vai|sera|subiu|passou|passa|aumentou)\b[^\d]{0,25}\d/.test(f) && !/\b(?:meu|minha|recebo|ganho|eu)\b/.test(f)) return { resposta: "Entendi, é o salário mínimo do país: não mexi nos seus ganhos. Se é o que você recebe, mande o valor e o dia, por exemplo: *recebo 1500 dia 5*." };
  // "esqueci a senha, mercado 250": depois da vírgula já é outra coisa, e o 250 é o mercado
  if (/\b(?:senhas?|pins?|cvv|codigos? de seguranca|tokens?)\b(?:[^\d,.;!?]|\.(?! )){0,30}(?:[,.;] ?)?["'(]?\d{3,}/.test(f) || /\(senha escondida\)/.test(semSegredos(texto))) return { resposta: "Não me mande senha nem código de banco: eu nunca preciso disso, e não guardei o número. Se alguém pediu em meu nome, não passe.", esconder: true };
  if (/^(?:(?:o|a|meu|minha|nosso|aqui|esse|este|e|eh)\s+)*(?:cep|cpf|rg|cnh|cnpj|titulo(?: de eleitor)?|pis|passaporte|placa)\b[^\d]{0,30}[\d.\- ]{3,}/.test(f) || /^(?:(?:o|meu|esse|este)\s+)*(?:telefone|celular|numero|whatsapp|whats|zap)\b[^\d]{0,20}[\d.()\- ]{8,}$/.test(f)) return { resposta: "Não preciso desse número para cuidar do seu dinheiro, então não guardei nada.", esconder: true };
  if (/^(?:o |a )?(?:meu|minha) (?:numero da sorte|score|pontuacao|peso|altura|idade)\b[^\d]{0,25}\d/.test(f) || (/\b(?:(?:conta|cartao|agencia|final)\b[^\d]{0,20}\b(?:termina|acaba|final|e|eh)|(?:telefone|celular)\b[^\d]{0,20}\b(?:termina|acaba|final)) (?:em |com |de )?\d{3,}[.!]*$/.test(f) && !/\bcontas? d[aeo] (?:luz|energia|agua|gas|internet|telefone|celular|condominio|aluguel|academia|escola|faculdade|casa|mercado|bar|restaurante)\b/.test(f)))
    return { resposta: "Entendi. Esse número não é dinheiro, então não anotei nada." };
  if (/^(?:eu )?(?:nasci|me casei|casei|me formei|formei|entrei|comecei|trabalho (?:la |aqui |nisso )?desde|moro (?:la |aqui )?desde)\b.{0,30}\b(?:19|20)\d{2}\b[.!]*$/.test(f) || /^(?:eu )?(?:tenho|fiz|faco|vou fazer) \d{1,3} anos\b/.test(f) || /^(?:eu )?(?:moro|fico|estou|to) (?:n[oa]|em) (?:.{0,20}\b)?(?:apto|ap|apartamento|bloco|casa|numero|lote|quadra|rua|avenida|andar)\b.{0,30}\d{1,5}[.!]*$/.test(f) || /^(?:apto|ap|apartamento|bloco|rua|avenida|quadra|lote)\b.{0,30}\d{1,5}[.!]*$/.test(f))
    return { resposta: "Entendi. Esse número não é dinheiro, então não anotei nada." };
  // a nota da prova, o exame, o ônibus, a corrida: "minha nota foi 8,5", "minha glicose deu 110", "o ônibus é o 302"
  if (NOTA_DE_PROVA.test(f) || MEDIDA.test(f) || (EXAME.test(f) && !/\b(?:remedio|consulta|medidor|fita|aparelho|laboratorio|farmacia|exame de)\b/.test(f)) || TRANSPORTE.test(f) || ESFORCO.test(f))
    return { resposta: "Entendi. Esse número não é dinheiro, então não anotei nada." };
  return null;
}
const NOTA_DE_PROVA = /^(?:(?:oi|eu|ele|ela|hoje|ontem|olha|minha filha|meu filho|a [a-z]+|o [a-z]+)[ ,]+)*(?:(?:a |o )?(?:minha|meu|sua) (?:nota|media)(?: (?:n[ao]|d[aeo]|em) [a-z ]{3,25})? (?:foi|deu|ficou|e|eh|caiu|subiu)(?: (?:de|para|pra))? \d{1,3}(?:[.,]\d{1,2})?|(?:tirou|tirei|fez|fiz|passou com|passei com) (?:um |uma |uns )?\d{1,3}(?:[.,]\d{1,2})? (?:n[ao]|em|de) (?:media|nota|prova|teste|simulado|trabalho|redacao|matematica|portugues|historia|geografia|ciencias|ingles|quimica|fisica|biologia|escola|faculdade|enem|concurso|boletim)\b.*)[.!]*$/;
/** "38 de febre", "calor de 40 graus", "o apê tem 80 metros quadrados", "o código que chegou é 483920", "o ônibus 302 atrasou". */
const MEDIDA = /\b\d{2}(?:[.,]\d)?(?: graus)? de febre\b|\b\d{1,3}(?:[.,]\d)? ?(?:graus|metros? quadrados?|m2|m²|centimetros?|megas?|calorias?)\b(?!.*(?:\b(?:por|custa|de internet)\b|\d))|\bcodigo\b[^\d]{0,30}\d{4,8}[.!]*$|^(?:(?:o|a|meu|minha) )?(?:onibus|trem|metro|linha|voo|van) \d{2,4}[a-z]? (?:atrasou|quebrou|passou|nao (?:passou|veio)|lotou|ta (?:cheio|lotado|atrasado)|chegou)\b/;
const EXAME = /\b(?:glicose|glicemia|pressao|colesterol|triglicerid\w+|febre|temperatura|batimentos?|saturacao|imc|hemoglobina)\b[^\d]{0,20}\d{1,3}\b/;
const TRANSPORTE = /^(?:(?:oi|eu|hoje|olha)[ ,]+)*(?:(?:peguei|pego|perdi|vou pegar|vou de|to n|estou n|esperando) ?(?:o|a)? ?(?:onibus|trem|metro|voo|linha|van) \d{2,4}[a-z]?|(?:(?:o|a|meu|minha) )?(?:voo|onibus|linha|trem|van|portao|poltrona|assento|plataforma|ramal|protocolo) (?:e|eh|numero|n) (?:(?:o|a|numero) )?\d{1,8}[a-z]?|(?:(?:o|a|meu|minha) )?(?:mesa|quarto|sala|vaga|ficha) (?:e|eh) (?:o|a|numero) \d{1,4})[.!]*$/;
const ESFORCO = /^(?:(?:oi|eu|hoje|ontem|ja)[ ,]+)*(?:corri|andei|caminhei|pedalei|nadei|dei|fiz|emagreci|engordei|perdi|dormi|bebi) (?:uns |umas |quase )?\d[\d.,]*(?: mil)? ?(?:km|quilometros?|passos|metros|kg|quilos?|kilos?|horas|h|litros?|copos)\b.{0,25}$/;

/** "divide 1.250 em 3", "1.250 dividido por 3": a conta, na hora. */
export function contaDeDividir(texto: string): string | null {
  const f = fold(texto).replace(/\s+/g, " ").replace(/[?!.]+$/, "").trim();
  const m = f.match(/^(?:(?:me )?(?:divide|dividir|divida|racha|rachar)|quanto (?:e|eh|da|fica))? ?(?:r\$ ?)?(\d[\d.,]*)( mil)?(?: reais)? (?:(?:dividid[oa] )?(?:por|pra|para|entre)|em) (\d{1,3})(?: (?:pessoas|partes|vezes|amigos))?$/);
  if (!m || !/^(?:me )?(?:divid|rach)|dividid/.test(f)) return null;
  const v = (parseValor(m[1]) ?? 0) * (m[2] ? 1000 : 1), n = Number(m[3]);
  if (v <= 0 || n < 2) return null;
  const cada = Math.round((v / n) * 100) / 100;
  return `${money(v)} dividido em ${n} dá *${money(cada)}* para cada parte${Math.abs(cada * n - v) > 0.004 ? ", arredondando os centavos" : ""}.`;
}

/** "quanto a Maria tem guardado?": cada pessoa tem as contas dela, e aqui só se vê as de quem pergunta. */
export function perguntaDeOutraPessoa(texto: string): boolean {
  const f = fold(texto).replace(/[?!.]+$/, "").replace(/\s+/g, " ").trim();
  const m = f.match(/^(?:quanto|quanto e que|o que|onde|em que) (?:que )?(?:o|a|meu|minha) ([a-z]{3,20})(?: [a-z]{3,15})? (?:tem|ganha|recebe|guardou|gastou|gasta|deve|ja guardou|ja gastou|esta devendo|ta devendo)(?: (?:guardad[oa]|de salario|por mes|esse mes|este mes|hoje|no mes|no total|no cartao|no banco|na conta|de reserva|com .{3,20}|em .{3,20}))?$/);
  if (!m || /^(?:gente|conta|contas|reserva|casa|poupanca|cartao|fatura|banco|nubank|itau|inter|bradesco|caixa|santander|carteira|app|livre|saldo|mes|semana|dia|plano|meta|familia|uber|ifood|mercado|luz|internet|agua|aluguel|salario|comissao|que|total|valor)$/.test(m[1])) return false;
  // "quanto o joão me deve?" é dos empréstimos da própria pessoa
  return !/\bme (?:deve|pagou|passou)\b/.test(f);
}

/** Um gasto ou um ganho contado sem o valor: "comprei um tênis", "paguei o mecânico", "caiu um dinheiro". */
function semValor(f: string, texto: string): RespostaLivre | null {
  const t = texto.replace(/\s+/g, " ").trim();
  if (/\d|\?/.test(t) || f.length > 70 || /\b(?:nada|tudo|muito|demais|nao|nunca|dinheiro|se|porque|mas)\b/.test(f)) return null;
  const quando = "(?:(?:hoje|ontem|agora|acabei de|eu|ja|oi|entao)[ ,]+)*";
  // o nome sai do texto como a pessoa escreveu (com os acentos): fold não muda o tamanho
  const nomeEm = (m: RegExpMatchArray | null) => (m?.[1] && t.length === f.length ? t.slice(f.lastIndexOf(m[1]), f.lastIndexOf(m[1]) + m[1].length) : m?.[1] ?? "").replace(/\s+(?:hoje|ontem|agora|ali|l[aá]|aqui)\b.*$/i, "").replace(/[.!]+$/, "").trim();
  // "pedi aumento", "peguei chuva", "tomei banho": não se compra
  if (new RegExp(`^${quando}(?:pedi|tomei|peguei) (?:(?:um|uma|uns|umas|o|a|os|as|meu|minha|minhas) )*(?:aumento|ferias|desculpas?|perdao|divorcio|separacao|ajuda|folga|carona|banho|chuva|sol|gripe|covid|resfriado|licenca|atestado|transferencia|prioridade|tempo|susto|coragem|vergonha|juizo)\\b`).test(f)) return { texto: "Entendi, não anotei nada. Se isso mexer com o seu dinheiro, me diga o valor e com o quê." };
  const g = f.match(new RegExp(`^${quando}(?:gastei|comprei|paguei|almocei|jantei|lanchei|abasteci|tomei|peguei|pedi|fui)\\s*(?:(?:um|uma|uns|umas|o|a|os|as|no|na|nos|nas|ao|com|de|do|da)\\s+)*([a-z][a-z ]{2,30})?[.!]*$`));
  if (g) {
    const nome0 = nomeEm(g);
    // "paguei a luz e a net": são duas
    const duas = /^paguei\b/.test(f.replace(/^(?:(?:ja|hoje|ontem|eu) )*/, "")) ? nome0.split(/\s+e\s+(?:(?:a|o|as|os) )?/i) : [];
    if (duas.length === 2 && duas.every((x) => x.length >= 2)) return { texto: `São duas contas. Mande uma de cada vez, que eu dou baixa em cada uma: *paguei ${duas[0].toLowerCase()}* e depois *paguei ${duas[1].toLowerCase()}*.` };
    const nome = nome0 || (SOZINHOS.find(([re]) => re.test(f))?.[1] ?? "");
    return nome ? { texto: `Quanto foi? Pode mandar só o valor.`, espera: { nome: capitalize(cortar(nome, 40)), entrada: false } } : { texto: "Quanto foi, e com o quê? Mande assim: *mercado 45*." };
  }
  const r = f.match(new RegExp(`^${quando}(?:recebi|caiu|entrou|ganhei|veio)\\s*(?:(?:um|uma|o|a|os|as|de|do|da|dos|das|meu|minha)\\s+)*([a-z][a-z ]{2,30})?[.!]*$`));
  if (r && /\bcaiu\b/.test(f) && CAIU_OUTRA_COISA.test(f)) return { texto: "Isso não é dinheiro, então não anotei nada. Se precisar pagar por causa disso, mande o valor que eu vejo se cabe." };
  if (r) {
    const nome = nomeEm(r);
    return nome ? { texto: "Que bom! Quanto foi? Pode mandar só o valor.", espera: { nome: capitalize(cortar(nome, 40)), entrada: true } } : { texto: "Que bom! Quanto foi, e de quê? Mande assim: *recebi 500 do João*." };
  }
  return null;
}

/**
 * "quanto sobra se eu guardar 200 por mês?": 200 no lugar do que está separado, e não além dele (o livre já vem sem o
 * separado: tirar os 200 dali descontava duas vezes). Só com "a mais" ou "além" a conta parte do livre. O que ela já
 * guardou no mês saiu do bolso: quem guardou 1.000 e pergunta de 200 não tem 800 de volta para gastar.
 */
function seGuardar(f: string, valor: number, { sobra, separado, guardado }: SobraDoMes): string {
  const aMais = separado > 0.004 && /\ba mais\b|\balem\b|\b(?:guard|junt|poup|econom|separ)[a-z]* mais\b/.test(f);
  if (aMais) {
    const livre = r2(sobra - separado), fica = r2(livre - valor);
    return fica > -0.005
      ? `Neste mês cabe, além dos ${money(separado)} que já estão separados: do livre de *${money(livre)}*, ficariam *${money(Math.max(0, fica))}*.`
      : `Neste mês não cabe guardar mais ${money(valor)}: ${livre > 0.004 ? `tirando os ${money(separado)} que já estão separados, o livre é de *${money(livre)}*` : `os ${money(separado)} que já estão separados ${livre < -0.004 ? "nem cabem inteiros" : "levam tudo o que sobra"}`}.`;
  }
  const trocar = `Para ${guardado >= separado - 0.004 ? "ser esse o valor de todo mês" : "trocar"}, mande *quero guardar ${emReais(valor)} por mês*.`;
  if (guardado > 0.004 && guardado >= valor - 0.004) {
    const resta = r2(sobra - guardado);
    return `${guardado - valor < 0.5 ? `Isso você já guardou neste mês: *${money(guardado)}*.` : `Neste mês você já guardou mais que isso: *${money(guardado)}*.`} ${resta > -0.005 ? `Pagando tudo, ficam *${money(Math.max(0, resta))}* para gastar` : `Pagando tudo, faltam *${money(-resta)}*`}${separado > guardado + 0.004 ? `, sem guardar mais nada.\nO planejado é guardar ${money(separado)}. ${trocar}` : `.\n${trocar}`}`;
  }
  const fica = r2(sobra - valor), igual = Math.abs(separado - valor) < 0.5;
  if (fica > -0.005) return `Neste mês cabe: pagando tudo, sobram *${money(sobra)}*. Guardando ${money(valor)}, ficariam *${money(Math.max(0, fica))}* para gastar.\n${separado < 0.005 ? `Para valer todo mês, guarde logo que o dinheiro cair e me avise: *guardei ${emReais(valor)}*.` : igual ? "É o que já está separado para guardar." : guardado >= separado - 0.004 ? `Neste mês você já guardou ${money(guardado)}. ${trocar}` : `O planejado é guardar ${money(separado)}. ${trocar}`}`;
  return `Neste mês não cabe: pagando tudo, ${sobra > 0.004 ? `${sobra < 2 ? "sobra" : "sobram"} só *${money(sobra)}*` : sobra < -0.004 ? `já faltam *${money(-sobra)}*` : "não sobra nada"}.${separado < 0.005 || igual ? "" : guardado >= separado - 0.004 ? ` Neste mês você já guardou ${money(guardado)}.` : separado > sobra + 0.004 ? ` O planejado, guardar ${money(separado)}, também não cabe inteiro.` : ` O planejado, guardar ${money(separado)}, cabe.`}`;
}

const SEM_FIXO: RespostaLivre = { texto: "Entendi: cada mês vem de um jeito. Então vá me contando quando cair: *recebi 300 da Ana*. Eu somo e digo quanto dá para gastar com o que já entrou.\nSe alguma parte tem dia certo, me diga também: *recebo comissão dia 20, que varia*." };

/** `naoCaiu`: o app já leu que é de um dinheiro que não caiu, e guardou (quaisNaoCairam). */
export function respostaLivre(texto: string, s: OQueSei, naoCaiu = false): RespostaLivre {
  const f = fold(texto).replace(/\s+/g, " ").trim();
  if (/^(?:blz|beleza|ok blz|blz entao)[\s.!]*$/.test(f)) return { texto: "Beleza! Quando gastar, receber ou ficar na dúvida, é só mandar." };
  const meuNome = !/\d|\?/.test(f) ? texto.trim().match(/(?:^|[\s,!.])(?:(?:eu )?sou [oa]|me chamo|meu nome [eé])\s+(\p{L}{2,20})[\s.!]*$/iu)?.[1] : null;
  if (meuNome) return { texto: `Prazer, ${meuNome[0].toUpperCase()}${meuNome.slice(1)}! Eu cuido das suas contas com você.\n${doLivre(s)}`, botoes: s.livre ? [GASTAR, CONTAS] : undefined };
  if (soCumprimento(texto)) return { texto: `${/boa noite/.test(f) ? "Boa noite!" : /boa tarde/.test(f) ? "Boa tarde!" : /bom dia/.test(f) ? "Bom dia!" : "Oi!"} ${doLivre(s)}${s.livre ? "\nQuer anotar ou perguntar alguma coisa?" : ""}`, botoes: [GASTAR, CONTAS, MAIORES] };
  if (/\b(?:nao (?:foi|era|e) isso|nao foi o que|nada a ver|(?:voce|vc|tu) (?:nao|n) (?:me )?entend\w+|entendeu errado|entendeu tudo errado|ta errado|esta errado|isso ta errado|que resposta|nao respondeu|nao perguntei isso)\b/.test(f))
    return { texto: "Desculpa, entendi errado. Me diz de outro jeito o que você queria?\nSe anotei alguma coisa que não era, mande *desfazer*." };
  if (NAO_QUER_VIVER.test(f))
    return { texto: "Sinto muito que esteja tão pesado. Dinheiro se resolve aos poucos, e você não precisa passar por isso sem ajuda. Ligue agora para o *188*, do CVV: é de graça, a qualquer hora, e tem alguém para te ouvir.\nQuando quiser, a gente olha as contas junto, com calma." };
  if (!/\d/.test(f) && /\b(?:faleceu|falecimento|velorio|de luto|(?:pai|mae|avo|avos|vo|vovo|tia|tio|irmao|irma|filh[oa]|marido|esposa|sogr[oa]|amig[oa]|prim[oa]|cachorr[oa]|gat[oa]) (?:morreu|se foi|partiu)|perdi (?:o |a )?(?:meu|minha) (?:pai|mae|avo|vo|tia|tio|irmao|irma|filh[oa]|marido|esposa|sogr[oa]|amig[oa]))\b/.test(f))
    return { texto: "Sinto muito pela sua perda. Não se preocupe com as contas agora: eu continuo de olho no que vence e te aviso. Quando quiser, é só chamar." };
  if (/\b(?:onde|em que|como|vale a pena|qual)\b.*\b(?:invisto|investir|investimento|aplico|aplicar|cdb|tesouro|acoes|bitcoin|cripto|poupanca rende)\b/.test(f))
    return { texto: `Eu não indico investimento. O que eu faço é mostrar quanto dá para guardar sem apertar o mês.\n${doLivre(s)}`, botoes: [{ texto: "como está minha reserva?", titulo: "Minha reserva" }, { texto: "quero guardar mais por mês", titulo: "Guardar por mês" }] };
  // "vc mostra meus gastos pra alguém?", "quem vê o que eu mando aqui?"
  if (perguntaDePrivacidade(texto))
    return { texto: "Outra pessoa não vê. A sua conta é separada, e só aparece para alguém o que você escolher dividir, como as contas da casa. Não vendemos dados nem mostramos anúncios, e eu nunca peço senha de banco.\nOs serviços que o app usa para funcionar estão em *meubanqueiro.com/privacidade*.", botoes: [{ texto: "o que você sabe de mim?", titulo: "O que você sabe" }] };
  // "posso pegar um empréstimo de 2 mil?": é dinheiro que volta, com juros
  // "posso pegar 200 da reserva?": o dinheiro é dela, e não volta com juros
  if (MEXER_NA_RESERVA.test(f)) {
    const v = valoresDaFrase(texto)[0];
    const tem = s.guardado ?? 0;
    if (tem < 0.01) return { texto: `Ainda não tenho nada guardado anotado aqui.\n${doLivre(s)}\nSe você tem um dinheiro separado, me conte: *tenho 500 guardado*.`, botoes: [GASTAR, CONTAS] };
    if (v && v > tem) return { texto: `Pelo que está anotado, você tem *${money(tem)}* guardado, e ${money(v)} é mais do que isso.\n${doLivre(s)}`, botoes: [{ texto: "como está minha reserva?", titulo: "Minha reserva" }, GASTAR] };
    return { texto: `Pode: você tem *${money(tem)}* guardado${v ? `, e ficaria com ${money(Math.round((tem - v) * 100) / 100)}` : ""}. A reserva existe para isso, quando aperta.\n${doLivre(s)}\nSe der para resolver com o livre, melhor. Se tirar, mande *tirei ${v ? emReais(v) : "200"} da reserva*.`, botoes: [{ texto: "como está minha reserva?", titulo: "Minha reserva" }, GASTAR] };
  }
  if (/\b(?:adiantar|antecipar)\b.{0,20}\b(?:parcelas?|prestac\w+)\b/.test(f))
    return { texto: `Adiantar parcela costuma valer: quem emprestou é obrigado a tirar os juros dos meses que faltam. Peça o valor com desconto antes de pagar.\n${doLivre(s)}\nCom o valor na mão, pergunte *posso gastar 500?* que eu vejo se cabe.`, botoes: [CONTAS, GASTAR] };
  const naoFaco = pedeOQueNaoFaz(texto);
  if (naoFaco) return { texto: naoFaco.texto };
  const empresta = querEmprestimo(texto);
  if (empresta) {
    const { valor, vezes, parcela, de } = empresta;
    const total = vezes && parcela ? Math.round(vezes * parcela * 100) / 100 : null;
    const custo = total && valor && total > valor ? `Em ${vezes}x de ${money(parcela!)}, você devolve *${money(total)}*: ${money(total - valor)} a mais do que pega.` : "";
    const abre = de === "alguem" ? "É dinheiro que tem de voltar, então ele não aumenta o que você tem." : de === "cheque" ? "Cheque especial é um dos juros mais altos que existem: só vale para sair dele em poucos dias." : de === "fgts" ? "Antecipar o FGTS é um empréstimo: o banco cobra juros, e o seu saldo fica preso até acabar." : "Empréstimo não é dinheiro a mais: ele volta, e com juros.";
    const pede = custo ? `A parcela sai todo mês durante ${vezes} meses.` : de === "cheque" ? "Antes, veja se alguma conta pode esperar o próximo dinheiro: mande *o que vence até lá?*." : de === "alguem" ? `Se pegar, me conte o dia de devolver, que eu deixo separado: *vou pagar ${valor ? emReais(valor) : "300"} para o João dia 10*.` : `Me diga em quantas vezes e de quanto fica a parcela, que eu mostro quanto custa: *empréstimo de ${valor ? emReais(valor) : "2.000"} em 12x de ${emReais(Math.round((valor ?? 2000) * 0.11))}, vale a pena?*`;
    if (!valor && de === "banco") return { texto: [abre, doLivre(s), "De quanto seria? Pode mandar só o valor."].join("\n"), espera: { nome: "Empréstimo", entrada: false, frase: "posso pegar um empréstimo de {v}?" } };
    return { texto: [abre, custo, doLivre(s), pede].filter(Boolean).join("\n"), botoes: [CONTAS, MAIORES] };
  }
  const pediuParaSair = PEDIU_PARA_SAIR.test(f);
  if (PERDEU_O_EMPREGO.test(f) || pediuParaSair)
    return comAConta(s, [`${pediuParaSair ? "Entendi" : "Sinto muito"}. Vamos por partes, sem pressa.`, comoEsta(s), "Se o salário parou, mande *não recebo mais salário*, que eu refaço os próximos meses. O acerto e o seguro-desemprego, me conte quando souber o valor."], [CONTAS, { texto: "como está minha reserva?", titulo: "Minha reserva" }, GASTAR]);
  // "paguei os 300 que peguei emprestado com meu irmão": já devolveu
  if (EMPRESTARAM.test(f) && /^(?:(?:oi|ja|eu|hoje|ontem)[ ,]+)*(?:paguei|devolvi|quitei)\b/.test(f)) {
    const v = valoresDaFrase(texto)[0];
    return v ? { texto: `Boa! Anoto os *${money(v)}* que você devolveu?`, botoes: [{ texto: `gastei ${emReais(v)} com empréstimo devolvido`, titulo: "Anotar" }] } : { texto: "Boa! Quanto você devolveu? Mande assim: *gastei 300 com empréstimo devolvido*." };
  }
  if (EMPRESTARAM.test(f))
    return { texto: "Entendi: esse dinheiro entra agora, mas tem que voltar, então não anotei como ganho. Para eu te lembrar de devolver, mande o valor e o dia: *pagar 500 para o João dia 10*.\nSe cobra juros, mande assim: *devo 500 no banco a 5% ao mês*." };
  if (SONHO_DE_GANHAR.test(f)) return { texto: `Boa meta. O primeiro passo é ver quanto sobra hoje.\n${doLivre(s)}\nSe quiser juntar para chegar lá, me diga quanto e até quando: *quero juntar 3.000 até julho*.`, botoes: [MAIORES, GASTAR] };
  // o número é a hora, o quarto, a nota: não é dinheiro
  const outroNumero = numeroDeOutraCoisa(texto);
  if (outroNumero === "hora") {
    const hm = f.match(/\b(?:as|pelas|ate as) (\d{1,2})(?:(?:h|:)(\d{2})\b)?/)!, h = `${hm[1]}h${hm[2] && hm[2] !== "00" ? hm[2] : ""}`;
    // "acordei às 7": já foi, não tem o que lembrar
    if (/^(?:eu |hoje |ontem |ja )*[a-z]{3,}(?:ei|i|ou|eu|iu) (?:\w+ ){0,3}(?:as|pelas) \d/.test(f)) return { texto: "Isso é um horário, então não anotei gasto. Quando tiver um valor, é só mandar: *mercado 45*." };
    // "voo dia 28 às 6": o dia dito vai junto no lembrete
    const diaDito = f.match(/\bdia (\d{1,2})\b/)?.[1], quando = diaDito ? `dia ${diaDito}` : /\bamanha\b/.test(f) ? "amanhã" : "hoje";
    const que = f.replace(/\b(?:as|pelas|ate as) \d.*$/, "").replace(/\b(?:(?:no )?dia \d{1,2}|amanha|hoje)\b/g, " ").replace(/\s+/g, " ").trim().replace(/\b(?:e|eh|vai ser|comeca|sai|abre|fecha)\s*$/, "").replace(/^(?:o|a|meu|minha) /, "").trim();
    const nome = que && !/^(?:saio|chego|volto|acordo|entro|durmo)\b/.test(que) && que.split(" ").length <= 3 ? texto.split(/\s+/).slice(f.split(" ").indexOf(que.split(" ")[0]), f.split(" ").indexOf(que.split(" ")[0]) + que.split(" ").length).join(" ").toLowerCase() : "";
    return { texto: `Isso é um horário, então não anotei gasto. Se quiser que eu lembre, mande assim: *me lembra ${nome ? `${/^(?:a|minha) /.test(f) ? "da" : /^(?:o|meu) /.test(f) ? "do" : "de"} ${nome}` : "de sair"} ${quando} às ${h}*.` };
  }
  if (outroNumero) return { texto: "Entendi. Esse número não é dinheiro, então não anotei nada." };
  if (CHEGOU_UMA_CONTA.test(f)) return { texto: "Chegou uma conta para pagar? Mande o nome, o valor e o dia que vence: *luz 190 dia 20*. Aí eu separo o dinheiro e te lembro." };
  // "fui na feira com 50 e voltei com 12"
  const foiEVoltou = f.match(/^(?:eu )?(?:fui|sai) (?:(n[oa]|ao?|pr[oa]|para [oa]) ([a-z ]{3,20}?) )?com (?:r\$ ?)?(\d[\d.,]*)(?: reais)?,? e voltei (?:so )?com (?:r\$ ?)?(\d[\d.,]*)(?: reais)?[.!]*$/);
  if (foiEVoltou) {
    const gastou = Math.round(((parseValor(foiEVoltou[3]) ?? 0) - (parseValor(foiEVoltou[4]) ?? 0)) * 100) / 100;
    if (gastou > 0) return { texto: `Então você gastou *${money(gastou)}*${foiEVoltou[2] ? ` com ${foiEVoltou[2]}` : ""}. Anoto?`, botoes: [{ texto: `gastei ${String(gastou).replace(".", ",")}${foiEVoltou[2] ? ` com ${foiEVoltou[2]}` : ""}`, titulo: "Anotar" }] };
  }
  // a conta de casa ou do cartão vem antes de qualquer compra, e já está descontada do livre
  if (/\b(?:posso|devo|da (?:pra|para)|melhor|consigo|tenho como|vale a pena)\b.*\b(?:pagar|quitar|adiantar|pago)\b/.test(f)) {
    const cartao = /\b(?:fatura|cartao)\b/.test(f);
    const conta = oNomeado(s.contas, f) ?? (cartao ? s.contas?.find((m) => /\bfatura\b|\bcartao\b/.test(fold(m.nome))) : undefined);
    if (conta) return { texto: `Pode, e é bom pagar em dia: *${entrada(conta)}* já está descontada do seu livre${cartao ? ", e a fatura atrasada cobra os juros mais altos que existem" : ""}.\nQuando pagar, mande *paguei ${conta.nome.toLowerCase()}*.`, botoes: [CONTAS, GASTAR] };
    if (cartao) return { texto: `Fatura vem na frente das outras compras: atrasada, cobra os juros mais altos que existem. Não achei nenhuma em aberto aqui. Se ela já fechou, mande o valor: *fatura de janeiro 800*.`, botoes: [CONTAS, GASTAR] };
  }
  if (/\b(?:dividas?|devendo|endividad\w+|negativad\w+|nome sujo|emprestimo|agiota|renegoci\w+|rotativo)\b/.test(f))
    return s.temDividas
      ? { texto: "Já tenho suas dívidas aqui. Quer ver a ordem para sair delas e o mês em que acaba?", botoes: [{ texto: "como saio das dívidas?", titulo: "Meu plano" }, GASTAR] }
      : { texto: "Vamos resolver isso. Me conte de cada dívida quanto falta e quanto cobra de juros. Por exemplo: *devo 3.000 no cartão a 12% ao mês*.\nCom isso eu monto a ordem para pagar e digo quando acaba." };
  if (/\b(?:sem (?:dinheiro|grana|um real|nada)|apertad[oa]|aperto|ferrad[oa]|quebrad[oa]|lascad[oa]|desesperad[oa]|preocupad[oa]|no vermelho|nao vai dar|nao ta dando|nao sobra|liso|lisa|duro|dura|sufoco|to mal de|bagunc\w+|enrolad[oa]|descontrol\w+)\b/.test(f)) {
    const ate = ateQuando(f, s);
    if (ate) {
      const partes = ["Calma, vamos por partes.", ...ateLa(s, ate)], botoes = [CONTAS, MAIORES];
      return s.proximaConta?.atrasada ? comAConta(s, partes, botoes) : { texto: partes.filter(Boolean).join("\n"), botoes };
    }
    const partes = ["Calma, vamos por partes.", s.livre ? comoEsta(s) : "", s.proximaEntrada ? `O próximo dinheiro: ${entrada(s.proximaEntrada)}.` : "", paraSegurar(s), s.livre ? "" : doLivre(s)];
    // a conta que ainda vai vencer já está em "Contas que faltam"; a vencida, pergunta antes
    return s.proximaConta?.atrasada ? comAConta(s, partes, [MAIORES, CONTAS]) : { texto: partes.filter(Boolean).join("\n"), botoes: [MAIORES, CONTAS, GASTAR] };
  }
  if (!/\d/.test(f) && VARIAS_FONTES.test(f))
    return { texto: `Me conte uma de cada vez, do seu jeito, com o dia e mais ou menos quanto vem. Por exemplo:\n• *participação cai dia 15, de 300 a 800*\n• *reembolso de combustível todo dia 10, uns 400*\nCom isso eu conto com esse dinheiro nos dias certos e entendo melhor o seu extrato.` };
  if (!/\d/.test(f) && QUERIA_E_NAO_DA.test(f)) {
    const parte = s.proximaEntrada ? `O próximo dinheiro: ${entrada(s.proximaEntrada)}.` : "";
    return { texto: ["Entendo. Vamos ver o que dá.", doLivre(s), parte, "Me diga quanto custa, que eu digo quando cabe: *posso gastar 300?*"].filter(Boolean).join("\n"), botoes: [CONTAS, GASTAR] };
  }
  if (!/\d/.test(f) && FECHAR_NO_AZUL.test(f)) {
    // "vou fechar no azul?" é uma pergunta: a resposta vem primeiro
    const abre = /\b(?:nao consegui|dificil|medo|receio|preocup\w+|nunca)\b/.test(f) ? "Vamos por partes." : /\?|^(?:sera|vou|vai|consigo|da pra|da para)\b/.test(f) ? "" : "Vamos juntos.";
    return comAConta(s, [abre, seFecha(s), s.livre && s.conta && s.livre.total > 0.004 ? doLivre(s) : "", paraSegurar(s)], [CONTAS, MAIORES, GASTAR]);
  }
  if (/\b(?:vou conseguir|consigo|sera que|vai dar|chega|dura|aguenta|sobra)\b.*\b(?:fim do mes|final do mes|pagar tudo|todas as contas|o mes todo|fechar o mes)\b/.test(f)) {
    return comAConta(s, [seFecha(s), s.livre && s.conta && s.livre.total > 0.004 ? doLivre(s) : "", s.proximaEntrada ? `O próximo dinheiro: ${entrada(s.proximaEntrada)}.` : ""], [CONTAS, GASTAR]);
  }
  if (/\bproxim[ao]s? contas?\b|\b(?:tenho|falta|vence)\b.*\b(?:pagar|vencer)\b.*\bsemana\b/.test(f) && s.proximaConta) return { texto: `A próxima conta: *${entrada(s.proximaConta)}*.`, botoes: [CONTAS, GASTAR] };
  if (/\b(?:economizar|economia|poupar|guardar (?:mais|dinheiro|melhor)|juntar dinheiro|sobrar (?:mais|dinheiro)|cortar gastos?|gastar menos|dica|dicas|conselho|me organizar|organizar)\b/.test(f))
    return { texto: `${s.maior ? `Comece por ${s.maior.categoria}: fora as contas, foi onde mais saiu dinheiro neste mês, ${money(s.maior.total)}.` : "Comece anotando tudo por alguns dias: aí eu mostro onde dá para cortar."}\n${doLivre(s)}\nPara juntar um valor certo, me diga quanto e até quando: *quero juntar 3.000 até julho*.`, botoes: [MAIORES, GASTAR] };
  if (/\b(?:quando|que dia|qual (?:o )?dia)\b/.test(f)) {
    const conta = oNomeado(s.contas, f);
    if (conta) return { texto: `*${entrada(conta)}*.`, botoes: [CONTAS, GASTAR] };
  }
  if (naoCaiu || ATRASOU.test(f)) {
    // "ainda não me pagaram", sem o nome: com um ganho fixo só por cair neste mês, é dele que ela fala
    const fixos = (s.entradas ?? []).filter((m) => valorCerto(m) && m.data.slice(0, 7) === s.hoje?.slice(0, 7));
    const dela = oNomeado(s.entradas, f) ?? oNomeado(s.fontes, f) ?? (fixos.length === 1 && (/\b(?:pagaram|depositaram|ordenado|empresa|patrao|patroa|chefe|firma)\b|\bpagamento\b(?! d[aeo]s?\b)/.test(f) || /^(?:eu )?(?:ainda )?nao recebi(?: ainda| viu| nada)*[.! ]*$/.test(f)) ? fixos[0] : undefined);
    if (dela && valorCerto(dela) && s.hoje) return { texto: fixoAtrasado(s, dela, f), botoes: [CONTAS, GASTAR] };
    if (naoCaiu) return { texto: NAO_CAIU_AINDA, botoes: [CONTAS, GASTAR] };
    return dela
      ? { texto: `Tudo bem, ainda não conto com *${dela.nome.toLowerCase()}*. Quando cair, mande *recebi ${dela.semValor ? "500" : Math.round(Math.abs(dela.valor)).toLocaleString("pt-BR")} de ${dela.nome.toLowerCase()}*.\n${doLivre(s)}`, botoes: [CONTAS, GASTAR] }
      : { texto: `Entendi. Quando cair, é só me dizer quanto foi.\n${doLivre(s)}`, botoes: [CONTAS, GASTAR] };
  }
  if (/\b(?:quando|que dia)\b.*\b(?:cai|recebo|entra|vem|pagam|pagamento|dinheiro|salario)\b|\b(?:cai|recebo|entra|vem)\b.*\b(?:quando|que dia)\b|\b(?:nao )?vou (?:receber|ganhar)\b/.test(f)) {
    if (/\bnao vou (?:receber|ganhar)\b/.test(f)) return { texto: "Entendi, não conto com esse dinheiro. O que muda de valor já só entra no seu livre quando cair. Se for um ganho fixo, mande o nome: *apaga o ganho aluguel da casa*.", botoes: [RECEBER, GASTAR] };
    if (/\b(?:menos|mais)\b/.test(f)) return { texto: "Entendi. De qual ganho, e quanto deve vir? Mande assim: *o salário de janeiro vai ser 2.200*. Aí eu refaço o seu mês." };
    // "quanto vou ganhar em janeiro?": tudo que entra naquele mês, com a soma
    const doMes = /\bquanto\b/.test(f) ? (s.entradas ?? []).filter((m) => f.includes(fold(monthName(m.data.slice(0, 7))).split(" ")[0])) : [];
    if (doMes.length) {
      const certos = doMes.filter((m) => !m.semValor), total = certos.reduce((x, m) => x + m.valor, 0);
      const mes = monthName(doMes[0].data.slice(0, 7)).toLowerCase().split(" ")[0];
      return { texto: `Em ${mes} ${total > 0 ? `devem entrar *${money(total)}*` : "ainda não sei quanto entra"}:\n${doMes.slice(0, 8).map((m) => `• ${entrada(m)}`).join("\n")}${doMes.some((m) => m.varia && !m.previsto) ? "\nO que muda de valor eu conto pelos meses mais fracos." : ""}`, botoes: [GASTAR, CONTAS] };
    }
    const dela = oNomeado(s.fontes, f) ?? oNomeado(s.entradas, f);
    if (dela) return { texto: `*${entrada(dela)}*.`, botoes: [RECEBER, GASTAR] };
    // "e a participação, quando vem?": de um dinheiro que ela nunca contou
    const outro = f.match(/\b(participacao|plr|comissao|bonus|reembolso|combustivel|ferias|decimo|13|restituicao|pensao|bolsa|aluguel|gorjeta|adiantamento|vale)\b/)?.[1];
    if (outro) {
      const nome = ({ participacao: "participação", comissao: "comissão", bonus: "bônus", ferias: "férias", decimo: "13º", "13": "13º", restituicao: "restituição", pensao: "pensão", combustivel: "reembolso do combustível" } as Record<string, string>)[outro] ?? outro;
      return { texto: `Desse eu ainda não sei: *${nome}*. Me conte o dia e mais ou menos quanto vem, do seu jeito: *${nome} cai dia 15, de 300 a 800*.` };
    }
    return s.proximaEntrada ? { texto: `O próximo dinheiro: *${entrada(s.proximaEntrada)}*.`, botoes: [RECEBER, GASTAR] } : { texto: "Ainda não sei quando você recebe. Me conte do seu jeito: *recebo 2.500 dia 5 e comissão dia 20, que varia*." };
  }
  // "ia" é o verbo quase sempre ("ia comprar um tênis"); só é a sigla em "você é ia?", "isso é uma IA"
  if ((/\b(?:robo|pessoa de verdade|(?:voce|vc|tu|isso|aqui) (?:e|eh) (?:uma? )?(?:pessoa|gente|maquina)|humano|inteligencia artificial|chatgpt|(?<!debito )automatico)\b/.test(f) || /\b(?:e|eh|uma|com|usa) ia\b[^a-z]*$/.test(f) || /\bIA\b/.test(texto)) && f.length < 90)
    return { texto: "Sou um assistente automático, não uma pessoa. Cuido das suas contas com você: anoto, aviso o que vence e digo quanto dá para gastar." };
  if (/\b(?:quem (?:e|eh) (?:voce|vc)|o que (?:voce|vc) (?:faz|e)|como (?:isso |o app |tudo )?funciona(?=[\s.!?]*$)|me explica(?=[\s.!?]*$)|pra que serve|nao sei (?:usar|mexer))\b/.test(f) || /^(?:(?:oi+|ola|opa|bom dia|boa tarde|boa noite)[\s,!.]+)?(?:como|por onde) (?:eu )?(?:faco (?:pra|para) )?(?:eu )?comec\w+(?: a usar)?[\s.!?]*$/.test(f))
    return { texto: "Sou o seu banqueiro de bolso. Funciona assim:\n• *Gastou?* Mande *mercado 45*. Pode ser foto ou áudio.\n• *Recebeu?* Mande *recebi 500*.\n• *Na dúvida?* Pergunte: *posso comprar um tênis de 300?*\nO resto eu organizo: contas, cartão e quanto sobra.", botoes: [{ texto: "ver tudo que você faz", titulo: "Ver tudo" }, GASTAR] };
  // "esse mês vem 500", depois de falar da comissão: ainda não caiu
  if (/^(?:mas )?(?:n?esse|n?este|o proximo|no proximo) mes (?:(?:so|deve|vai) )?(?:vem|vir|cai|cair|entra|entrar) (?:uns |umas |so )?(?:r\$ ?)?\d/.test(f)) {
    const v = valoresDaFrase(texto)[0], dela = s.fontes?.[0]?.nome.toLowerCase();
    return { texto: `Boa. ${v ? money(v) : "Esse dinheiro"} só entra no seu livre quando cair. Aí é só mandar *recebi ${v ? emReais(v) : "500"}${dela ? ` de ${dela}` : ""}*.` };
  }
  if (/\d/.test(f) && /\b(?:deve|devem|vai|vao|pode|podem) (?:vir|cair|entrar|chegar)\b/.test(f))
    return { texto: "Boa! Quando cair, é só mandar: *recebi 300 do João*. Se já tem dia certo, mande *vou receber 300 dia 18*, que eu ponho no seu mês." };
  if (soO13(f) && !/\?/.test(f)) return { texto: "Quanto é o 13º? Se já caiu, mande *recebi 1.400 de 13º*. Se ainda vai cair: *vou receber 1.400 de 13º dia 20*." };
  if (POR_CONTA.test(f)) return SEM_FIXO;
  // "recebo 5% do que eu vender": a porcentagem não diz quanto cai; o que ajuda é o dia e a faixa
  if (/\d\s*(?:%|por cento)/.test(f) && /\b(?:vend[eoiaê]\w*|vendas?|comiss\w+|fatur\w+)\b/.test(f) && !/\?/.test(f))
    return { texto: "Entendi: você ganha uma parte do que vende, e muda todo mês. Me diga em que dia costuma cair e de quanto a quanto: *recebo comissão dia 20, de 700 a 1.500*. Aí eu já conto com isso no seu mês." };
  // contou de onde vem o dinheiro, mas um pedaço ficou sem dono: melhor perguntar do que guardar errado
  const lida = lerFontesInteiro(texto);
  if (lida && !lida.completo) return { texto: `Entendi que você recebe ${lida.fontes.length > 1 ? "de mais de um lugar" : "mais de uma coisa"}, mas não peguei tudo com certeza. Me conte uma de cada vez, com o dia e quanto costuma vir: *${lida.fontes[0].fixo ? `${lida.fontes[0].nome.toLowerCase()} 2.800 dia 5` : `${lida.fontes[0].nome.toLowerCase()} dia 20, de 500 a 1.200`}*.` };
  // "tenho que devolver 500 pro João dia 10", "devo 300 pro Pedro": sai um dia, e o app separa e lembra
  const devo = f.match(/^(?:eu )?(?:(?:tenho|preciso)(?: que| de)? (?:devolver|pagar)|(?:to|estou) devendo|devo)\s+(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?:\s*reais)?\s+(?:para|pra|pro|ao?|do|da)\s+(?:o |a )?([a-z]{2,20})/);
  if (devo && !BANCO_OU_CARTAO.test(devo[2])) {
    const dito = texto.split(/[^\p{L}]+/u).find((p) => fold(p) === devo[2]) ?? devo[2];
    const nome = dito[0].toUpperCase() + dito.slice(1), dia = f.match(/\bdia (\d{1,2})\b/)?.[1];
    return { texto: `Entendi: você deve ${money(parseValor(devo[1]) ?? 0)} para ${nome}. Para eu separar esse dinheiro e te lembrar, mande ${dia ? "assim" : "com o dia"}: *vou pagar ${devo[1]} para ${nome} dia ${dia ?? 10}*.` };
  }
  const certo = soPerguntando(f, texto);
  if (certo) return certo;
  if (contaUmaSituacao(texto)) return { texto: "Quero guardar isso certo. É uma conta de todo mês ou um dinheiro que entra?\nMande um de cada vez, com o nome, o valor e o dia: *aluguel 650 dia 10* ou *recebo 600 dia 5*." };
  // quem quer falar com gente, cancelar ou saber do plano: o caminho é o Suporte, dentro do app
  if (FALAR_COM_GENTE.test(f))
    return { texto: `Aqui quem responde é o assistente. Para falar com uma pessoa, abra o app, ${NO_SUPORTE}: você escreve e a resposta chega ali mesmo.` };
  if (perguntaComoCancelar(texto) || /^(?:(?:eu )?(?:quero|queria|como (?:eu )?(?:faco para|faco pra)?|da pra) ?)?(?:cancelar|encerrar|sair d[oe])(?: (?:o |a |minha |meu )?(?:plano|assinatura|conta|app|meu banqueiro|banqueiro|servico|tudo))*[\s.!?]*$/.test(f))
    return COMO_CANCELAR;
  if (/\b(?:quanto custa|qual (?:o )?(?:preco|valor)|quanto (?:e|eh))\b.*\b(?:meu banqueiro|assinatura|plano|app|servico)\b/.test(f))
    return { texto: "O seu plano e o seu acesso ficam no app, em *⋯ → Ajustes → Minha conta*. Os preços estão em meubanqueiro.com." };
  if (/\bsenha\b/.test(f)) return { texto: "Senha de banco eu nunca peço nem guardo, e você não deve mandar para ninguém. A senha do app você troca em *⋯ → Ajustes*." };
  if (/\b(?:cancelei|nao tenho mais|parei de pagar|nao pago mais|encerrei|sai d[ao])\b|^(?:quero |vou |pode )?(?:cancela|cancelar|cancele|corta|cortar|corte) (?:o |a |minha |meu )?[a-z]/.test(f)) {
    const conta = oNomeado(s.contas, f);
    if (conta) return { texto: `Tiro *${conta.nome}* das contas de todo mês?`, botoes: [{ texto: `apaga a conta ${conta.nome.toLowerCase()}`, titulo: cortar(`Tirar ${conta.nome}`, 20) }, CONTAS], espera: { nome: conta.nome, entrada: false, sim: `apaga a conta ${conta.nome.toLowerCase()}` } };
  }
  const semPreco = compraSemPreco(texto);
  if (semPreco) return { texto: `Quanto custa${/^(?:o|a|os|as|outr[oa]) /i.test(semPreco) ? ` ${semPreco}` : ""}? Pode mandar só o valor, mesmo que mais ou menos. Aí eu olho o que entra, o que sai e em que dia, e digo o melhor jeito.`, espera: { nome: semPreco, entrada: false, compra: true } };
  // quer comprar e ainda não disse o preço
  if (!/\bmil\b/.test(f) && !(f.match(/\d[\d.,]*/g) ?? []).some((n) => Number(n.replace(/\./g, "").replace(",", ".")) >= 20) && /\b(?:quero|queria|to querendo|estou querendo|vou|pensando em|penso em|sonho em|preciso) (?:mesmo )?(?:comprar|trocar de|trocar o|trocar a|trocar meu|trocar minha)\b/.test(f))
    return { texto: "Quanto custa? Mande com o preço, mesmo que mais ou menos: *posso comprar uma tv de 2.000?* Aí eu olho o que entra e o que sai e digo o melhor jeito." };
  // aposta: a conta de "cabe no livre" passaria a ideia errada
  if (/\b(?:apost(?:o|ar|a|as|ei|ando)|tigrinho|cassino|roleta|jogo do bicho|raspadinha|bets?)\b/.test(f) && /\?|\b(?:posso|devo|vale|quero|vou)\b/.test(f))
    return { texto: `Aposta eu conto como dinheiro perdido: o jogo é montado para a casa ganhar. ${doLivre(s)} Eu deixaria esse valor aí.\nSe o jogo estiver apertando, dá para conversar de graça com o CVV, no 188.`, botoes: [GASTAR, CONTAS] };
  // "consigo guardar 500 por mês?"
  const guardar = f.match(/\b(?:guard|junt|poup|econom|separ)[a-z]* (?:uns |umas |mais |r\$ ?)*(\d[\d.,]*)( mil\b)?.*\b(?:por|todo|cada|ao) mes\b/);
  const quantoGuardar = guardar ? (parseValor(guardar[1].replace(/[.,]$/, "")) ?? 0) * (guardar[2] ? 1000 : 1) : 0;
  if (quantoGuardar > 0 && s.livre) {
    return { texto: seGuardar(f, quantoGuardar, s.conta ?? { sobra: s.livre.total, separado: 0, guardado: 0 }), botoes: [GASTAR, CONTAS] };
  }
  if (PARAR_AVISOS.test(f))
    return { texto: "Os avisos das contas você liga, desliga e escolhe a hora no app, em *⋯ → Ajustes*. Para eu não puxar conversa, mande *para de me perguntar*." };
  if (/\b(?:trabalho por conta|por conta propria|autonom[oa]|cada mes (?:e|vem|entra) (?:um|diferente))\b/.test(f)) return SEM_FIXO;
  if (/^(?:(?:muito )?obrigad\w+|brigad\w+|valeu|vlw|tmj|gratidao|agradecid[oa]|deus (?:te |lhe )?(?:abencoe|pague))\b.{0,30}$/.test(f)) return { texto: "Por nada! Quando gastar, receber ou ficar na dúvida, é só mandar." };
  if (/\b(?:trist[ea]|chatead[oa]|desanimad[oa]|ansios[oa]|estressad[oa]|cansad[oa]|nervos[oa]|com medo|chorando|nao aguento mais|cansei d\w+|odeio|briguei|brigamos|discuti|vergonha|culpad[oa]|arrependid[oa])\b/.test(f))
    return { texto: `Sinto muito. Dinheiro mexe com a gente, e você não precisa resolver tudo hoje.\n${doLivre(s)}\nQuer começar por uma coisa só? Eu mostro.`, botoes: [CONTAS, MAIORES, GASTAR] };
  if (/\b(?:mes|semana|coisa|situacao|dinheiro|tudo)\b.*\b(?:puxad[oa]|apertad[oa]|dificil|complicad[oa]|curt[oa]|feia|preta)\b/.test(f))
    return comAConta(s, ["Vamos olhar juntos.", comoEsta(s), s.proximaEntrada ? `O próximo dinheiro: ${entrada(s.proximaEntrada)}.` : ""], [MAIORES, CONTAS, GASTAR]);
  if (/^(?:nao entendi(?: nada)?|como assim|oi\?|que\?|hein|ue|explica (?:melhor|de novo|isso)|nao ficou claro)[\s.!?]*$/.test(f)) return { texto: `Explico de outro jeito. ${doLivre(s)}\nQual parte não ficou clara?`, botoes: [{ texto: "o que é livre?", titulo: "O que é livre" }, CONTAS, MAIORES] };
  if (/^(?:(?:k{2,}|(?:ha|he|rs|hua|kk)+|haha\w*)[\s.!]*)+$/.test(f)) return { texto: "Haha! Quando quiser, é só mandar um gasto ou uma pergunta." };
  if (/\b(?:previsao do tempo|vai chover|piada|receita de|quem ganhou|resultado do jogo|futebol|horoscopo|signo|capital d[aeo]|traduz|poema|musica|filme|novela|noticia|presidente|politica)\b/.test(f))
    return { texto: "Disso eu não cuido, só do seu dinheiro. Posso dizer quanto dá para gastar hoje, o que vence ou se uma compra cabe.", botoes: [GASTAR, CONTAS] };
  const falta = semValor(f, texto);
  if (falta) return falta;
  // "não comprei", sem nenhuma compra na conversa
  if (desistiuDaCompra(texto) === "nao" || /^(?:eu )?(?:acabei )?nao (?:comprei|levei|peguei|levando|comprando) (?:o|a|os|as|nenhum|nenhuma) [a-z]+(?: [a-z]+)?[\s.!]*$/.test(f)) return { texto: "Certo, não anotei nada agora. Se eu tinha anotado essa compra antes, mande *apaga* e o nome dela." };
  // "padaria 14" e "não": errou, ou é só um "não"? Desfazer sem perguntar apagaria um gasto certo
  if (s.acabouDeAnotar && /^(?:nao|n|nao nao|errado|errou|nada disso|esquece)[\s.!]*$/.test(f)) return { texto: "Desfaço o que acabei de anotar?", botoes: [{ texto: "desfazer", titulo: "Desfazer" }, { texto: "deixa como está", titulo: "Deixar como está" }], espera: { nome: "", entrada: false, sim: "desfazer" } };
  if (/^(?:nao|n|nada|deixa|deixa pra la|esquece|depois|agora nao|tanto faz)[\s.!]*$/.test(f)) return { texto: "Tudo bem. Quando precisar, é só mandar." };
  if (/^(?:sim|s|ok|okay|certo|isso|pode|pode ser|claro|quero|aham|uhum|beleza|blz|show|top|legal|entendi|perfeito|otimo|massa)[\s.!]*$/.test(f)) return { texto: "Certo! Quer anotar alguma coisa ou ver como está o mês?", botoes: [GASTAR, CONTAS] };
  const dinheiro = deQuemE(f, texto);
  if (dinheiro) return dinheiro;
  // não deu para saber o assunto: uma pergunta curta, com o caminho para as três coisas que mais se pede
  // "posso dar 3 mil de entrada numa moto?": falta o preço todo
  if (/\b(?:de|dar|dou) entrada\b/.test(f) && /\d/.test(f)) {
    // "tenho 5 mil guardado, posso dar 3 mil de entrada": nenhum dos dois é o preço
    const [maior, menor] = /\bguardad|\bjuntad|\btenho\b/.test(f) ? valoresDaFrase(texto).slice(0, 1) : valoresDaFrase(texto).sort((a, b) => b - a);
    return menor
      ? { texto: `Com ${money(menor)} de entrada, ficam faltando *${money(Math.round((maior - menor) * 100) / 100)}*. Você já tem a entrada separada?`, botoes: [{ texto: `tenho ${emReais(menor)} guardado, posso comprar de ${emReais(maior)}?`, titulo: "Já tenho" }, { texto: `posso comprar de ${emReais(maior)}?`, titulo: "Ainda não" }] }
      : { texto: `E o preço inteiro, quanto é? Mande assim: *tenho ${emReais(maior ?? 3000)} guardado, posso comprar uma moto de 12.000?*` };
  }
  // "quero dar entrada num ap ano que vem": um plano, com quanto e até quando
  if (/\b(?:entrada (?:n|d)?(?:um|uma|o|a)?|comprar (?:um |uma |meu |minha )?(?:primeir[oa] )?) ?(?:casa|ap|ape|apartamento|carro|moto|terreno|lote)\b/.test(f) && !/\d/.test(f)) return { texto: `Bom plano. O primeiro passo é saber quanto dá para separar por mês.\n${doLivre(s)}\nMe diga quanto quer juntar e até quando: *quero juntar 10.000 até dezembro*. Aí eu faço a conta de cada mês.`, botoes: [MAIORES, GASTAR] };
  if (/^(?:eu )?(?:posso|da pra|da para|consigo|devo) guardar\b/.test(f)) return { texto: `${doLivre(s)}\nSe guardar cabe aí dentro, é só mandar: *guardei ${emReais(valoresDaFrase(texto)[0] ?? 100)}*.`, botoes: [CONTAS, GASTAR] };
  const pergunta = /\?|^(?:como|quanto|quando|qual|quais|onde|por ?que|sera|posso|devo|da pra|o que)\b/.test(f);
  return {
    texto: pergunta
      ? "Essa eu não peguei. Me pergunta de outro jeito? Sei dizer quanto dá para gastar, se uma compra cabe (*posso comprar um tênis de 300?*), o que vence e para onde foi o dinheiro."
      : `Não peguei essa. É um gasto, um ganho ou uma pergunta?\nSe for gasto, mande o nome e o valor: *${nomeCurto(texto) ?? "mercado"} 45*. Se recebeu: *${s.exemploDeReceber}*.`,
    botoes: [GASTAR, CONTAS, { texto: "ver tudo que você faz", titulo: "Ver tudo" }],
  };
}

export const emReais = (v: number) => (Number.isInteger(v) ? v.toLocaleString("pt-BR") : v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
/**
 * Tem um valor na frase, mas não dá para ter certeza se saiu ou entrou ("meu pai deposita 400 pra mim", "deixei 80 lá"): uma
 * pergunta curta com aquele valor, e a resposta é um toque. Mais de um valor: pede um de cada vez.
 */
function deQuemE(f: string, texto: string): RespostaLivre | null {
  if (/\?/.test(f)) return null;
  // "saí do hospital 2", "cheguei no trabalho 8"
  const hora = / (?:pedi|comi|comprei|gastei|paguei|peguei|tomei|almocei|jantei|por|custou|deu|foi|de(?= \d)) /.test(f) ? null : f.match(/^(?:(?:eu|ja|hoje|ontem|so) )*(?:sai|cheguei|voltei|entrei|acordei|levantei|dormi) [a-z ]{0,30}?(\d{1,2})[.!]*$/)?.[1];
  if (hora) return { texto: `Esse ${hora} é a hora ou um valor? Se foi gasto, mande com o nome: *lanche ${hora}*.` };
  // "3 camisas de 60": 60 cada ou 60 tudo?
  const varias = f.match(/^(?:(?:comprei|gastei|peguei|levei|paguei|foram|eu|hoje|ontem) )*(\d{1,2}|duas|dois|tres|quatro|cinco) ([a-z]{3,}(?: [a-z]{3,})?) (?:de|a|por) (?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?[.!]*$/);
  const cada = varias ? parseValor(varias[3]) : null;
  // a pessoa disse que gastou, mas a frase conta mais de uma coisa ("paguei o aluguel atrasado com 50 de multa")
  if (varias && cada) {
    const n = Number(varias[1]) || { duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5 }[varias[1]]!;
    const i = texto.length === f.length ? f.lastIndexOf(varias[2]) : -1, nome = i >= 0 ? texto.slice(i, i + varias[2].length).toLowerCase() : varias[2];
    if (n >= 2) return { texto: `Foram ${money(cada)} cada uma, ou ${money(cada)} no total?`, botoes: [{ texto: `gastei ${emReais(cada * n)} em ${nome}`, titulo: `${money(cada * n)} no total` }, { texto: `gastei ${emReais(cada)} em ${nome}`, titulo: `Só ${money(cada)}` }].map((b) => ({ ...b, titulo: cortar(b.titulo, 20) })) };
  }
  const vs = valoresDaFrase(texto).filter((v) => v >= 1 && v <= 1_000_000);
  if (!vs.length) return null;
  const t = texto.replace(/\s+/g, " ").trim(), dito = (x: string) => { const i = t.length === f.length ? f.indexOf(x) : -1; return i >= 0 ? t.slice(i, i + x.length) : x; };
  // "cobra o Bruno 50 e a Ana 30": uma cobrança para cada
  const VALOR = "(?:de |uns |r\\$ ?)*(\\d[\\d.]*(?:,\\d{1,2})?)(?: reais)?";
  const duas = f.match(new RegExp(`^cobra(?:r)? (o |a )?([a-z]{2,20}) ${VALOR},? e (o |a )?([a-z]{2,20}) ${VALOR}[.!]*$`));
  if (duas) return { texto: "São duas cobranças, e eu escrevo uma de cada vez. Qual primeiro?", botoes: [duas.slice(1, 4), duas.slice(4, 7)].map(([o, nome, v]) => ({ texto: `cobra ${v} ${o ? `d${o.trim()}` : "de"} ${capitalize(dito(nome))}`, titulo: cortar(`${capitalize(dito(nome))}, R$ ${v}`, 20) })) };
  if (vs.length > 1) return { texto: `Para não anotar errado, me mande um de cada vez, com o nome: *mercado ${emReais(vs[0])}* se foi um gasto, *recebi ${emReais(vs[0])}* se entrou para você.` };
  const v = vs[0];
  // "cobrei 50 do João": é cobrança, e não um gasto
  if (/^(?:(?:eu|ja|hoje|quero|vou|preciso)[ ,]+)*cobr(?:a|ar|ei|e)\b/.test(f)) return { texto: `Isso é uma cobrança, então não anotei como gasto. Para eu escrever a mensagem, mande *cobra ${emReais(v)} do* e o nome. Se já te pagaram, mande *recebi ${emReais(v)} do* e o nome.` };
  const quem = f.match(/\b(?:meu|minha|o|a) (pai|mae|marido|esposa|avo|tia|tio|irmao|irma|filho|filha|namorado|namorada|patrao|patroa|chefe|sogro|sogra|amigo|amiga|ex|ex[- ](?:marido|mulher|esposa)|cunhad[oa]|prim[oa]|vo|sobrinh[oa]|net[oa]|noiv[oa]|mulher|vizinh[oa]|colega|cliente|inquilin[oa])\b/)?.[1];
  // "o João me paga 400", "minha ex me paga 400 de pensão": sem dizer de quem nem de quê, o botão trocaria o salário
  const natureza = f.match(/\b(?:de|da) (pensao|mesada|aluguel|ajuda|vale|comissao|diaria|adiantamento|bonus|gorjeta)\b/)?.[1];
  const sujeito = quem || natureza ? null : f.match(/(?:^|[,.;] )(?:(o|a|os|as|meu|minha|seu|dona) )?([a-z]{2,20}(?: [a-z]{2,20})?) (?:sempre |tambem )?me (?:ajuda|da|manda|passa|paga|deposita|dao|mandam|passam|pagam|ajudam|depositam)\b/);
  const nomeado = quem ? dito(quem).toLowerCase() : sujeito && !/\b(?:que|quem|ele|ela|eles|elas|nao|hoje|agora|todo|toda|mes|eu|voce|vc|ja|so|e|ai|quando|banqueiro|gente)\b/.test(sujeito[2]) ? capitalize(dito(sujeito[2])) : null;
  const de = natureza ? ` de ${dito(natureza)}` : nomeado ? ` ${/^(?:mae|esposa|tia|irma|filha|namorada|patroa|sogra|amiga|cunhada|prima|sobrinha|neta|noiva|mulher|vizinha|inquilina|ex[- ](?:mulher|esposa))$/.test(quem ?? "") || /^(?:a|as|minha|dona)$/.test(sujeito?.[1] ?? "") || new RegExp(`\\b(?:minha|a) ${quem}\\b`).test(f) ? "da" : "do"} ${nomeado}` : "";
  // "me manda o resumo e…": é um pedido para o app, e não alguém mandando dinheiro
  const pedido = /^(?:(?:oi|ola|banqueiro|por favor|ai|e)[ ,]+)*me (?:manda|da|passa|ajuda|mostra|diz|fala)\b(?! (?:uns |r\$ ?)?\d)/.test(f);
  const naoVai = /\bnao (?:vai|vao) (?:me )?(?:pagar|passar|mandar|dar|depositar|devolver)\b/.test(f);
  if (naoVai) return { texto: `Entendi: não conto com esses ${money(v)}. Se ficou para outro dia, mande *vou receber ${emReais(v)} dia 20*.` };
  // "o seu Jorge vai pagar 800 sexta", sem dizer a quem: pode ser para ela, ou uma conta dela
  const vaiPagar = f.match(/^(?:.*?[ ,.;])?(?:vai|vao|ficou de|ficaram de|prometeu|prometeram|combinou de) (?:pagar|depositar|transferir|devolver) (.*\d.*)$/);
  if (vaiPagar && !/\b(?:eu|a gente|nos|vou|vamos)\b/.test(f)) {
    const pessoa = f.match(/^(?:(?:o|a|os|as|meu|minha) )?((?:seu |dona )?[a-z]{2,20}(?: [a-z]{2,20})?) (?:vai|vao|ficou de|ficaram de|prometeu|prometeram|combinou de) /)?.[1] ?? null;
    const dela = pessoa && !/^(?:ele|ela|eles|elas|entao|que|e|ai)\b/.test(pessoa) ? ` ${/^(?:a|as|minha) |^dona /.test(f) ? "da" : "do"} ${dito(pessoa)}` : "";
    const quando = f.match(/\b(?:hoje|amanha|depois de amanha|(?:proxim[ao] )?(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-feira| feira)?(?: que vem)?|dia \d{1,2}(?:\/\d{1,2})?|semana que vem|mes que vem)\b/)?.[0];
    return {
      texto: `Esses ${money(v)} vão entrar para você, ou é você que paga?`,
      botoes: [{ texto: `vou receber ${emReais(v)}${dela}${quando ? ` ${dito(quando)}` : ""}`, titulo: "Vão entrar para mim" }, { texto: `vou pagar ${dito(vaiPagar[1])}`, titulo: "Eu que pago" }, { texto: "deixa pra lá", titulo: "Nenhum dos dois" }],
    };
  }
  if (!pedido && /\b(?:pra|para) mim\b|\bme (?:ajuda|da|manda|passa|paga|deposita|dao|mandam|passam|pagam|ajudam|depositam)\b/.test(f))
    return { texto: `${money(v)}${de}: já caiu, ou é o que costuma vir todo mês?`, botoes: [{ texto: `recebi ${emReais(v)}${de}`, titulo: "Já caiu" }, { texto: `recebo ${emReais(v)}${de || " de renda extra"} todo mês`, titulo: "Vem todo mês" }] };
  // "devolvi o mercado 50", "devolvi a blusa de 80": voltou para ela, ou ela é que pagou?
  const devolvi = f.match(/^(?:(?:eu|hoje|ja) )*devolvi (?:o|a|os|as|um|uma) ([a-z][a-z ]{1,25}?)(?: de| por)? (?:r\$ ?)?\d[\d.,]*(?: reais)?[.!]*$/)?.[1];
  if (devolvi) return { texto: `Os ${money(v)} voltaram para você?`, botoes: [{ texto: `estorno ${emReais(v)} de ${dito(devolvi).toLowerCase()}`, titulo: "Voltaram para mim" }, { texto: `gastei ${emReais(v)} com ${dito(devolvi).toLowerCase()}`, titulo: "Não, foi um gasto" }] };
  // "não gastei 50 no mercado": se já estava anotado, o caminho é apagar
  if (/^(?:(?:eu|hoje|ontem|ainda|mas|e|ai|na verdade) )*(?:nao|nem|nunca) (?:(?:eu|cheguei a|ainda|vou|vamos|quero) )*(?:gast|compr|pag)\w*\b/.test(f)) return { texto: `Certo, não anotei nada. Se esses ${money(v)} já estavam anotados, mande *apaga o gasto de ${emReais(v)}*.` };
  if (/\b(?:quase|desisti|ia|deixei de|parei de|evitei)\b/.test(f)) return { texto: `Então não saiu nada: esses *${money(v)}* continuam com você. Se eu entendi errado, mande *gastei ${emReais(v)}* e com o quê.` };
  // "o pagamento da minha cliente veio menor, 180": já entrou
  if (/\bpagamento\b/.test(f) && /\b(?:veio|caiu|entrou|chegou|foi|saiu)\b/.test(f) && !/\bcartao\b/.test(f)) return { texto: `Então entraram ${money(v)} para você?`, botoes: [{ texto: `recebi ${emReais(v)}`, titulo: "Entrou para mim" }, { texto: `gastei ${emReais(v)}`, titulo: "Foi um gasto" }] };
  // "meu pagamento é toda sexta, 450", "recebo de 15 em 15 dias, 900"
  if (/\b(?:recebo|ganho|pagamento|me pagam?)\b/.test(f) && !/\b(?:paguei|gastei|comprei|cartao)\b/.test(f)) return { texto: `Entendi que entram ${money(v)}. Em que dia costuma cair? Mande assim: *recebo ${emReais(v)} dia 5*, ou *recebo ${emReais(v)} toda sexta*.` };
  if (/\bsalario\b/.test(f) && /\b(?:aument|subi|reajust)\w*/.test(f)) return { texto: "Que bom! Com o aumento, quanto fica o salário, e em que dia cai? Mande assim: *meu salário é 2.500 dia 5*." };
  if (/\bsalario\b/.test(f)) return { texto: `Quanto caiu de salário, já com os descontos? Mande assim: *recebi ${/\bdescont/.test(f) ? "2.500" : emReais(v)} de salário*.` };
  if (/\b(?:paguei|gastei|comprei)\b/.test(f)) return { texto: `Para anotar certo, me mande uma coisa de cada vez, com o nome e o valor: *${/\bmulta\b/.test(f) ? "multa" : "mercado"} ${emReais(v)}*.` };
  // "preciso arrancar um dente, 700": ainda não aconteceu
  if (/\b(?:preciso|precisando|precisava|tenho que|vou ter que|quero|queria|talvez|gastaria|pagaria|compraria|se (?:eu )?(?:gast|pag|compr)(?:ar|asse))\b/.test(f))
    return { texto: `Ainda não saiu do bolso, certo? Posso ver se esses ${money(v)} cabem e qual o melhor jeito de pagar.`, botoes: [{ texto: `posso gastar ${emReais(v)}?`, titulo: "Ver se cabe" }, { texto: `gastei ${emReais(v)}`, titulo: "Já paguei" }] };
  return {
    texto: `Esses ${money(v)} saíram do seu bolso ou entraram para você?`,
    botoes: [{ texto: `gastei ${emReais(v)}`, titulo: "Foi um gasto" }, { texto: `recebi ${emReais(v)}${de}`, titulo: "Entrou para mim" }],
  };
}

/** Um lugar ou uma coisa que se paga ("farmácia") serve de exemplo; o resto ("não entendi 45"), não. */
function nomeCurto(texto: string): string | null {
  const t = texto.trim().replace(/[.!?,]+$/, "");
  return /^[\p{L} ]{3,20}$/u.test(t) && t.split(/\s+/).length <= 2 && categorizar(t) !== "Outros" ? capitalize(t).toLowerCase() : null;
}
