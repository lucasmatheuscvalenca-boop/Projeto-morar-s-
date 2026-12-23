// O que o atendimento do Instagram responde. Aqui só há texto e regra (nada de rede): o simulador da Gestão, os
// testes e o atendimento de verdade usam o mesmo arquivo. O que nenhuma regra reconhece vai para o Claude (instaIa.ts).
import { fold } from "./text";

export type OndeInsta = "comentario" | "direct";
export type TipoInsta =
  | "quero" | "oi" | "preco" | "golpe" | "como" | "banco" | "aparelho" | "elogio" | "parar" | "midia"
  | "suporte" | "pessoa" | "aperto" | "vida" | "ofensa" | "nada" | "conversa";

export interface RespostaInsta {
  tipo: TipoInsta;
  /** resposta embaixo do comentário (todo mundo vê) */
  publico?: string;
  /** mensagem no direct; {link} e {dia} são trocados na hora de mandar */
  privado?: string;
  /** leva o presente de 30 dias */
  presente?: true;
  /** pode sair sem ninguém conferir (no modo sozinho e no teste) */
  seguro: boolean;
  /** quem cuida do app é avisado na hora */
  avisar?: true;
}

/** Como cada tipo aparece na Gestão. */
export const NOME_TIPO: Record<TipoInsta, string> = {
  quero: "Pediu o presente", oi: "Disse oi", preco: "Perguntou o preço", golpe: "Perguntou se é seguro", como: "Perguntou como funciona",
  banco: "Perguntou do banco", aparelho: "Perguntou do aparelho", elogio: "Elogio", parar: "Pediu para parar", midia: "Mandou foto ou áudio",
  suporte: "Problema com o app", pessoa: "Quer falar com alguém", aperto: "Está passando aperto", vida: "Precisa de cuidado", ofensa: "Ofensa ou propaganda",
  nada: "Não pede resposta", conversa: "Conversa",
};

const nb = "\u00a0";
const APRESENTA = "Oi! Sou o atendimento automático do Meu Banqueiro.";
export const TEXTO_PRESENTE = `Seu presente: 30 dias para usar tudo, sem cartão. Vale até {dia}.\n{link}\n\nE me conta: o que mais bagunça o seu mês?`;
export const TE_CHAMEI = ["Te chamei no direct.", "Mandei no direct. Se não aparecer, olha em solicitações.", "Tá no seu direct."];
export const CHAMA_VOCE = "Me manda um oi no direct que eu te entrego o presente.";
export const JA_MANDEI = "Já te mandei no direct. Se não aparecer, olha em solicitações.";
export const JA_USOU = { publico: "O seu presente já foi usado. Qualquer dúvida, me chama no direct.", privado: "O seu presente já foi usado, e ele vale uma vez por perfil. Para continuar, é só entrar em meubanqueiro.com." };
export const ACABOU = { publico: "Os presentes deste mês acabaram. No mês que vem tem mais. Até lá, dá para conhecer em meubanqueiro.com.", privado: "Os presentes deste mês acabaram. No mês que vem tem mais: é só me chamar de novo. Até lá, dá para conhecer em meubanqueiro.com." };
const CVV = "Sinto muito que esteja assim. Você não precisa passar por isso sem ajuda: o CVV atende de graça, a qualquer hora, no 188 ou em cvv.org.br. Já avisei uma pessoa aqui para falar com você.";

/** Escolhe sempre o mesmo texto para o mesmo comentário (e varia de um para outro, para não parecer cópia). */
export function varia(opcoes: string[], semente: string): string {
  let h = 7;
  for (const c of semente) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return opcoes[h % opcoes.length];
}

/** Junta a mensagem do presente (com a apresentação só na primeira vez que falamos no direct). */
export const mensagemDoPresente = (primeira: boolean) => (primeira ? `${APRESENTA}\n\n${TEXTO_PRESENTE}` : TEXTO_PRESENTE);

const RISO = /k{2,}|(ha){2,}|(rs){1,}\b|😂|🤣|😅/;
const PROPAGANDA = /https?:|www\.|\.com\b|renda extra|ganh(e|ei|ar) (muito )?dinheiro|lucro (garantido|diario)|dinheiro facil|segue de volta|sdv\b|troco likes|bitcoin|criptomoeda|day ?trade|emprestimo (facil|na hora)|chama no (zap|whats)/;
const XINGAMENTO = /\b(idiotas?|imbecil|imbecis|lixo|merda|bosta|otari[oa]s?|babacas?|trouxas?|vtnc|vsf|fdp|filh[oa]s? da puta|vai se (foder|ferrar)|vagabund[oa]s?|ladr(ao|oes)|desgraca(do|da)?)\b/;

/**
 * A resposta pronta, quando a mensagem é das que sempre chegam. Sem regra que sirva: null (o Claude lê).
 * `id` só serve para variar o texto.
 */
export function porRegra(bruto: string, onde: OndeInsta, id = "", primeira = true): RespostaInsta | null {
  const dm = onde === "direct";
  const t = fold(bruto).replace(/\s+/g, " ").trim();
  // só marcou alguém, só carinha ou só pontuação: não pede resposta
  const semMarcas = t.replace(/@[\w.]+/g, " ").trim();
  const letras = semMarcas.replace(/[^a-z0-9]/g, "");
  if (!letras) return { tipo: "nada", seguro: true };
  const n = semMarcas.split(" ").filter(Boolean).length;
  const pergunta = bruto.includes("?");
  const curto = (max: number) => n <= max;

  // ── o que pede cuidado vem antes de tudo ──
  if (/\b(me matar|me suicid|suicidio|tirar (a )?minha vida|(acabar|acabo) com (a )?minha vida|nao quero (mais )?viver|nao aguento mais viver|queria (morrer|sumir do mundo)|quero morrer)\b/.test(t))
    return { tipo: "vida", privado: CVV, seguro: !RISO.test(t), avisar: true };
  if (/\b(desesper(o|ad[oa])|nao aguento mais|afundad[oa]|atolad[oa]|endividad[oa]|nome sujo|negativad[oa]|serasa|despej(o|ad[oa])|perdi (o |meu )?emprego|desempregad[oa]|agiota|passando fome|perdi tudo|cai (em|num|no|n) golpe|devendo (muito|tudo|ate)|viciad[oa] em (aposta|jogo|bet)\w*|perdi .{0,25}\b(apostas?|tigrinho|bets?))\b/.test(t))
    return dm
      ? { tipo: "aperto", privado: "Sinto muito que esteja pesado. Vamos por partes: qual conta vence primeiro, e quanto entra neste mês? Se preferir, uma pessoa daqui continua com você.", seguro: false, avisar: true }
      : { tipo: "aperto", publico: "Sinto muito que esteja pesado. Se quiser, me conta no direct, sem pressa e sem venda.", seguro: false, avisar: true };
  if (/\bnao (consigo|consegui|da pra|deu pra) (entrar|abrir|acessar|usar|cadastrar|criar (a )?conta|pagar o app|assinar|instalar|logar)\b|\b(deu|da|ta dando|aparece|apareceu) (um )?erro\b|\b(bug|bugou|travou|travando)\b|\breembols|\bestorn|\b(cancelar|cancelo|cancelei) (a |o |minha |meu )?(assinatura|plano|conta)\b(?! d[aeo]s? (?!app|meu ?banqueiro|voces))|\bminha assinatura\b|\b(ja )?sou assinante\b|\bja assin(o|ei)\b|\bpaguei (e|mas|o app|a assinatura)\b|\b(me )?cobr(ou|aram) (de novo|errado|duas)|\b(link|cupom|presente|app|site) (nao|n) (abre|abriu|funciona|funcionou|carrega|entra|deu)|\besqueci (a |minha )?senha\b/.test(t))
    return dm
      ? { tipo: "suporte", privado: "Vou ver isso com você. Me conta o que aparece na tela? Não precisa mandar senha nem documento.", seguro: false, avisar: true }
      : { tipo: "suporte", publico: "Vou ver isso com você. Me chama no direct e conta o que apareceu na tela.", seguro: false, avisar: true };
  if (/\b(falar|conversar|atendimento|atendente)\b.{0,20}\b(pessoa|human[oa]|alguem|gente de verdade|atendente|voces|dono|responsavel)\b|\b(e|eh|es) (um )?(robo|bot|humano)\b|^(isso |voce |vc )?(e|eh) (uma )?ia\W*$|\btem alguem ai\b/.test(t))
    return { tipo: "pessoa", ...(dm ? { privado: "Por aqui a primeira resposta é automática. Já avisei uma pessoa, e ela continua a conversa com você." } : { publico: "A primeira resposta é automática. Me chama no direct que uma pessoa continua com você." }), seguro: true, avisar: true };
  if (XINGAMENTO.test(t) || PROPAGANDA.test(t.replace(/(https?:\/\/)?(www\.)?meubanqueiro\.com\S*/g, " "))) return { tipo: "ofensa", seguro: true };
  if (dm && /^(parar|para|pare|sair|stop|chega|nao quero( mais)?( receber)?( mensagens?)?)[.! ]*$/.test(t))
    return { tipo: "parar", privado: "Certo, não escrevo mais. Se precisar, é só mandar um oi.", seguro: true };

  // ── perguntas que sempre chegam ──
  if (/\bgolp(e|ista|istas)\b|\bfraude\b|\bconfiavel\b|\bpiramide\b|\bfurada\b|\benganacao\b|\bposso confiar\b|\broub(a|ar|am) (os |meus )?dados\b/.test(t) || (pergunta && curto(8) && /\b(e|eh) (seguro|verdade|serio|real)\b/.test(t)))
    return { tipo: "golpe", ...so(dm, varia([
      "Pergunta certa. O app não entra no seu banco, não pede senha do banco e não faz Pix. Você escreve o gasto e ele organiza. Tudo em meubanqueiro.com.",
      "Faz bem em perguntar. Ele não tem acesso ao seu banco nem ao seu dinheiro: só organiza o que você conta. Quem somos está em meubanqueiro.com.",
    ], id)), seguro: true };
  const BANCO = "(bancos?|nubank|itau|bradesco|santander|inter|caixa|c6)";
  if (/open ?finance|\b(conecta|conectar|integra|integrar|sincroniza|sincronizar|vincula|vincular)\b.{0,30}\b(conta|cartao)\b|\bsenha do banco\b/.test(t) || new RegExp(`\\b(conecta|conectar|integra|integrar|sincroniza|sincronizar|vincula|vincular|puxa|puxar)\\b.{0,30}\\b${BANCO}\\b`).test(t) || (pergunta && new RegExp(`\\b(liga|ligar|acessa|acesso|entra|le)\\b.{0,30}\\b${BANCO}\\b`).test(t)))
    return { tipo: "banco", ...so(dm, "Não conecta no banco, e é de propósito. Você conta o gasto por mensagem, foto ou extrato, e ele organiza. Sem senha do banco."), seguro: true };
  // "o valor da fatura" e "frete grátis" são conversa, não pergunta de preço
  const deOutraCoisa = /\b(preco|precos|valor|valores|planos?|mensalidade) d[aeo]s? (?!app|meu ?banqueiro|assinatura|plano|voces)|\bfrete\b|\bquanto (que )?(custa|sai|fica|pago|paga) (de |no |na |em |o |a |um |uma )(?!app|meu ?banqueiro|plano|assinatura|mes)/.test(t);
  if (!deOutraCoisa && (/\bquanto (que )?(custa|cobra|sai|fica|paga|pago|ta custando|e o app|e por mes)\b|\b(qual|quais|passa|manda|saber)\b.{0,14}\b(preco|precos|valor|valores|mensalidade|planos?)\b|^(o )?(preco|valor|valores|planos?|quanto( e)?)\W*$|\bmensalidade\b/.test(t)
    || (curto(8) && (/^(isso |ele |o app |esse app |mas )?(e|eh|tem que ser) (pag[oa]|de graca|gratis|gratuito)\W*$/.test(t) || (pergunta && /\b(de graca|gratis|gratuito|pag[oa]|tem que pagar|precisa pagar|preciso pagar)\b/.test(t))))))
    return dm
      ? { tipo: "preco", privado: "Os planos estão em meubanqueiro.com, com tudo o que vem junto. Dá para usar 30 dias antes de decidir, sem cartão: responda QUERO que eu mando o seu presente.", seguro: true }
      : { tipo: "preco", publico: varia([
          "Tá tudo em meubanqueiro.com. E dá para começar com 30 dias por minha conta: comenta QUERO.",
          "Os planos estão em meubanqueiro.com. Quer testar antes? Comenta QUERO e ganha 30 dias, sem cartão.",
        ], id), seguro: true };

  // ── quer o presente ──
  const negou = /\b(nao|n|nem) (o )?quero\b/.test(t);
  const soQuero = /\bquero+\b/.test(t) && semMarcas.replace(/[^a-z0-9 ]/g, " ").split(" ").filter(Boolean).every((p) => /^(quero+|eu|muito|muitoo+|sim|ja|tambem|tb|tbm|demais|agora|esse|este|isso|o|a|os|meu|presente|cupom|link|app|testar|experimentar|usar|pra|para|mim|por|favor|pfv|pf|pls|ganhar|30|dias|mes|gratis|la|aqui|sou|top|oi|ola|bom|boa|dia|tarde|noite|k+|(ha)+)$/.test(p));
  const pediu = curto(10) && /\b(manda|mande|cade|envia|me ve|ganhar|pegar|receber|aceito)\b.{0,16}\b(link|cupom|presente|convite)\b/.test(t);
  if (!negou && (soQuero || pediu || /^(eu tambem|cupom|presente|link|30 dias|me manda|manda)\W*$/.test(t)))
    return { tipo: "quero", ...(dm ? {} : { publico: varia(TE_CHAMEI, id) }), privado: mensagemDoPresente(primeira), presente: true, seguro: true };

  if (/\bcomo (e que |que )?(funciona|usa|uso|faz|faco|assina|comeca|comeco)\b|\bo que (e|eh|faz) (isso|esse|o meu|o app|ele)?|\b(pra|para) que serve\b|\bquero (saber|entender) (mais|melhor|como|o que)\b|\b(me )?explica\b|\bmais informac/.test(t) && curto(14))
    return dm
      ? { tipo: "como", privado: "Você escreve “mercado 50” e ele anota, separa e mostra quanto ainda dá para gastar no mês. Quer ver no seu? Responda QUERO e ganha 30 dias, sem cartão.", seguro: true }
      : { tipo: "como", publico: "Você escreve “mercado 50” e ele anota, separa e mostra quanto ainda dá para gastar no mês. Dá para ver em meubanqueiro.com.", seguro: true };
  if (/\b(iphone|android|ios|app ?store|play ?store|ipad|computador|notebook|baix(ar|o)|instal(ar|o)|samsung)\b/.test(t) && curto(12) && (pergunta || /\b(tem|funciona|como|onde|serve|da pra|baix|instal)/.test(t)))
    return { tipo: "aparelho", ...so(dm, "Funciona no iPhone, no Android e no computador. Você abre meubanqueiro.com e coloca o app na tela em um minuto."), seguro: true };

  // ── conversa curta ──
  if (dm && /^(oi+|ola|opa|e ai|eai|bom dia|boa tarde|boa noite|hey|alo)\b/.test(t) && curto(5))
    return { tipo: "oi", privado: `${primeira ? `${APRESENTA}\n\n` : "Oi! "}Quer usar o app por 30 dias, sem cartão? Responda QUERO que eu mando o seu presente. Se for dúvida, pode${nb}escrever.`, seguro: true };
  if (/^(obrigad[oa]|obg|valeu|vlw|ok|okay|blz|beleza|certo|entendi|ta bom|show|top|sim|nao|k+|(ha)+|(rs)+)\W*$/.test(t) && dm) return { tipo: "nada", seguro: true };
  if (/\b(amei|adorei|parabens|incrivel|genial|muito bom|gostei|sensacional|perfeito|maravilhos[oa]|show de bola|top demais)\b/.test(t) && curto(8) && !pergunta && !/\b(nao|mas|so que)\b/.test(t))
    return { tipo: "elogio", ...so(dm, varia(["Que bom que gostou.", "Valeu! Volta sempre.", "Obrigado! O seu mês agradece também."], id)), seguro: true };
  return null;
}

/** A mesma frase no lugar certo: embaixo do comentário ou no direct. */
function so(dm: boolean, texto: string): { publico?: string; privado?: string } {
  return dm ? { privado: texto } : { publico: texto };
}

export const MAX_PUBLICO = 220;
export const MAX_PRIVADO = 900;

/**
 * Confere uma frase escrita pelo Claude antes de sair sozinha. Devolve a frase limpa, ou null quando ela fala de preço,
 * manda para outro site, pede dado pessoal, promete dinheiro, finge ser gente ou ficou comprida demais.
 */
export function fraseLimpa(bruta: string, onde: OndeInsta): string | null {
  const s = bruta.replace(/[*_`#]/g, "").replace(/\s*[—–]\s*/g, ", ").replace(/^["“”']+|["“”']+$/g, "").replace(/[ \t]+/g, " ").trim();
  if (s.length < 2 || s.length > (onde === "comentario" ? MAX_PUBLICO : 420)) return null;
  const t = fold(s);
  if (/r\$|\b29[.,]90\b|\b249\b|\breais por (mes|ano)\b|\bpor mes\b.{0,12}\d|\d+ ?% (de desconto|off)|\bdesconto\b/.test(t)) return null;
  if (/https?:|www\.|\b[\w-]+\.(com|br|net|app|io|link|me)\b/.test(t.replace(/\bmeubanqueiro\.com(?!\.\w)(\/\w*)?/g, ""))) return null;
  if (/\b(manda|mande|passa|passe|envia|envie|informe|diz|qual e?)\b.{0,28}\b(senha|cpf|rg|documento|numero do cartao|telefone|celular|whats\w*|endereco|e-?mail)\b/.test(t)) return null;
  if (/\bgarant|\brend(e|er|imento)\b|\binvist|\bemprest|\bacoes\b|\bcripto|\blucr/.test(t)) return null;
  if (/\bsou (uma )?(pessoa|human[oa]|gente)\b|\bnao sou (um )?(robo|bot)\b/.test(t)) return null;
  if (/\b(pre[cç]o|valor)\b.{0,30}\bdirect\b|\bdirect\b.{0,30}\b(preco|valor)\b/.test(t)) return null;
  return s;
}
