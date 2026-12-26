// "Não comprei", "desisti", "achei caro", "ainda vou pensar": a resposta ao "quando decidir, me conte". Nada é anotado.
import type { BotaoConversa } from "./cartaoConversa";
import { art, minusc } from "./coordenador";
import type { CompraPerguntada } from "./coordenadorPedido";
import { money } from "./money";
import type { Doc } from "./store";
import { cortar, fold, semInternetes, tokens } from "./text";

export type Desistencia = "nao" | "caro" | "pensando";

const COMECO = String.raw`(?:(?:nao|ah|oi|opa|entao|ok|blz|beleza|ta|bom|olha|mas|e|eu|pois|no fim|no final|na verdade|por enquanto|hoje|acho que|resolvi que|pensei melhor|mudei de ideia|deixa pra la|ainda)[ ,.]+)*?`;
const FEITO = String.raw`(?:comprei|levei|peguei|parcelei|fechei)`;
const FAZER = String.raw`(?:comprar|levar|pegar|parcelar|fechar)`;
const NAO: RegExp[] = [
  new RegExp(String.raw`^${COMECO}(?:nao|nem) (?:o |a |os |as )?${FEITO}(?<resto>.*)$`),
  // "não gastei isso não": é o que o app acabou de anotar
  new RegExp(String.raw`^${COMECO}nao gastei (?:isso|esse(?: dinheiro| valor)?|essa|nada disso)(?: nao)?(?<resto>)$`),
  new RegExp(String.raw`^${COMECO}nao (?:vou|quis|quero|pude|consegui|deu pra|deu para|da pra|da para|preciso)(?: mais)? ${FAZER}(?<resto>.*)$`),
  new RegExp(String.raw`^${COMECO}(?:acabei|resolvi|decidi|preferi)(?: por)? nao (?:comprando|levando|pegando|${FAZER})(?<resto>.*)$`),
  new RegExp(String.raw`^${COMECO}(?:fui embora|sai(?: da loja)?|voltei(?: pra casa| para casa)?|vim embora) sem (?:comprar|levar|pegar)(?<resto>.*)$`),
  new RegExp(String.raw`^${COMECO}(?:acabei )?(?:desisti|desistindo)(?: d[aeo])?(?: (?:compra|ideia|comprar|levar))?(?<resto>.*)$`),
];
/** Só valem se o assunto da conversa ainda é a compra: sozinhas, podem ser de outra coisa. */
const CARO: RegExp[] = [new RegExp(String.raw`^${COMECO}(?:nao ${FEITO}[ ,]+)?(?:porque )?(?:achei|ta|esta|tava|estava|ficou|e|era|saiu)(?: muito| bem| meio)? car[oa](?: demais)?(?:[ ,]+(?:e )?(?:por isso |ai |entao )?(?:eu )?nao ${FEITO})?(?<resto>.*)$`)];
/** "vou deixar pra lá", "deixa pra lá": com a compra no assunto, é dela que a pessoa desistiu. */
const DEIXOU: RegExp[] = [new RegExp(String.raw`^${COMECO}(?:(?:vou|melhor|prefiro) )?(?:(?:deixar?|largar?)(?: (?:isso|essa|esse|ele|ela))? (?:(?:pra|para) la|de lado|quieto)|esquecer?(?: (?:isso|disso|essa|esse|ele|ela))?)(?<resto>.*)$`)];
const PENSANDO: RegExp[] = [
  new RegExp(String.raw`^${COMECO}(?:nao ${FEITO} ainda|ainda nao ${FEITO}|ainda nao (?:decidi|sei)|nao (?:decidi|sei) ainda|nao decidi)(?<resto>.*)$`),
  new RegExp(String.raw`^${COMECO}(?:vou|quero|preciso|estou|to|tou) (?:pensar|pensando|esperar|esperando|ver|segurar|deixar)(?: (?:mais )?(?:um pouco|melhor|mais|com calma|ainda|direito))?(?<resto>.*)$`),
  new RegExp(String.raw`^${COMECO}(?:to|tou|estou|fiquei) (?:na|em) duvida(?<resto>.*)$`),
  new RegExp(String.raw`^${COMECO}(?:fica|deixa|deixei) (?:pra|para) (?:a proxima|depois|outro dia|outra hora|outra vez|mais tarde|o mes que vem|mes que vem)(?<resto>.*)$`),
  new RegExp(String.raw`^${COMECO}(?:mudei de ideia|melhor nao)(?<resto>.*)$`),
];
const SOBRA = /^(?:mais|ainda|nao|nada|hoje|agora|por|enquanto|entao|ele|ela|eles|elas|isso|esse|essa|este|esta|aquele|aquela|o|a|os|as|de|do|da|compra|ideia|loja|la|melhor|porque|pq|achei|ta|tava|estava|muito|caro|cara|pensei|vou|pensar|esperar|um|pouco|obrigad[oa]|valeu|viu|ta|bom)$/;

/**
 * O que a pessoa decidiu sobre a compra que perguntou. `nome`: a coisa ("casaco"), que pode vir na frase ("não comprei o
 * casaco"); outra coisa na frase ("não comprei o arroz") é outro assunto. `noAssunto`: a última conversa foi o conselho.
 */
export function desistiuDaCompra(texto: string, nome = "", noAssunto = false): Desistencia | null {
  // "n comprei", "acho q vou esperar": o jeito de escrever no WhatsApp
  let f = fold(semInternetes(texto ?? "")).replace(/\s+/g, " ").trim().replace(/[\s.!?]+$/, "").replace(/^num (?=comprei|levei|peguei)/, "nao ");
  if (!f || f.length > 90 || /\d/.test(f)) return null;
  // "não comprei, não tinha meu número": o motivo não muda a resposta (a não ser que ela conte outra compra)
  if (/^nao comprei ?[,.;]/.test(f) && !/\b(?:comprei|gastei|paguei|levei|peguei)\b/.test(f.slice(11)) && !/\bcar[oa]\b/.test(f)) f = "nao comprei";
  // "não comprei a mesa, desisti", "na verdade não comprei, me arrependi"
  f = f.replace(/^((?:na verdade |no fim |no final )?(?:nao|nem) comprei(?: [a-z ]{1,30}?)?) ?[,;.] ?(?:e )?(?:(?:eu )?(?:desisti|me arrependi|deixei|resolvi|mudei de ideia|vou|to sem|nao (?:tinha|deu|gostei|quis|achei|serviu)|fica|era)\b.*)$/, "$1");
  const doNome = new Set(fold(nome).split(/[^a-z0-9]+/).filter(Boolean));
  const casa = (res: RegExp[]) => res.some((re) => {
    const m = f.match(re);
    return Boolean(m) && (m!.groups?.resto ?? "").split(/[^a-z0-9]+/).filter(Boolean).every((p) => SOBRA.test(p) || doNome.has(p));
  });
  if (/\bainda\b/.test(f) || !casa(NAO)) {
    if (noAssunto && casa(CARO)) return "caro";
    if (noAssunto && casa(DEIXOU)) return "nao";
    // "ainda não comprei" vale sozinho; "vou esperar" só com o assunto aberto
    if (casa(PENSANDO.slice(0, 1)) && (noAssunto || new RegExp(FEITO).test(f))) return "pensando";
    return noAssunto && casa(PENSANDO) ? "pensando" : casa(NAO) ? "nao" : null;
  }
  return /\bcar[oa]\b/.test(f) ? "caro" : "nao";
}

/** O nome do gasto que ela anotou por último, há menos de duas horas ("Jaqueta"). Vazio: o último não foi um gasto. */
export function nomeDoUltimo(doc: Pick<Doc, "actions"> & Partial<Pick<Doc, "bills">>): string {
  const ult = [...doc.actions].reverse().find((a) => a.undo?.length && !a.undone);
  if (!ult || Date.now() - Date.parse(ult.createdAt) >= 2 * 3600_000) return "";
  let b = (doc.bills ?? []).filter((x) => Math.abs(Date.parse(x.createdAt) - Date.parse(ult.createdAt)) < 5_000);
  // dois gastos no mesmo instante: vale o que está escrito na anotação
  if (b.length > 1) b = b.filter((x) => fold(ult.summary).includes(fold(x.conta))).sort((x, y) => y.conta.length - x.conta.length).slice(0, 1);
  return b.length === 1 && (b[0].pago || b[0].noCartao) ? b[0].conta : "";
}
/** Os gastos das últimas duas horas: "não comprei a bicicleta" pode falar de um que veio antes do último. */
export const nomesRecentes = (doc: Partial<Pick<Doc, "bills">>) => (doc.bills ?? []).filter((b) => (b.pago || b.noCartao) && Date.now() - Date.parse(b.createdAt) < 2 * 3600_000).map((b) => b.conta).join(" ");
/** Quantas palavras do nome a frase diz. */
const citaONome = (texto: string, nome: string) => { const t = new Set(fold(texto).split(/[^a-z0-9]+/)); return fold(nome).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && t.has(p)).length; };

/** "levei a TV por 850", depois de perguntar da TV de 900: o gasto anotado é a compra de que falavam. */
export function eACompraFalada(gasto: { descricao: string; valor: number }, u: CompraPerguntada): boolean {
  const coisa = tokens(u.descricao ?? "")[0], dita = tokens(gasto.descricao);
  if (!coisa) return Math.abs(gasto.valor - u.preco) < 0.01 || (u.vista != null && Math.abs(gasto.valor - u.vista) < 0.01);
  // "capa do celular 40" não é o celular de 1.500
  return dita.includes(coisa) && gasto.valor > u.preco * (dita[0] === coisa ? 0.4 : 0.6);
}

const emReais = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ","));

/** A resposta curta: diz que nada foi anotado e deixa a porta aberta, sem insistir. null: não há compra de que falar. */
export function respostaDeQuemDesistiu(d: Desistencia, u: (CompraPerguntada & { em?: string }) | null, doc: Pick<Doc, "actions" | "conversa"> & Partial<Pick<Doc, "bills">>, texto = ""): { texto: string; botoes?: BotaoConversa[]; /** o que o "sim" manda, para tirar a anotação */ apagar?: string } | null {
  // acabou de anotar uma compra: "não comprei" quer dizer que a anotação está errada. Se o que ela anotou por último foi o
  // mercado ou um dinheiro que entrou, a conversa é da compra perguntada, e nada se apaga
  const ult = [...doc.actions].reverse().find((a) => a.undo?.length && !a.undone);
  const banq = [...doc.conversa].reverse().find((m) => m.de === "banqueiro");
  const dela = [...doc.conversa].reverse().find((m) => m.de === "voce" && fold(m.texto).trim() !== fold(texto).trim());
  // e a pergunta de compra veio depois do que foi anotado: "não comprei" é dela
  const acabou = ult && banq && !(u?.em && Date.parse(u.em) > Date.parse(ult.createdAt)) && Date.now() - Date.parse(ult.createdAt) < 2 * 3600_000 && Math.abs(Date.parse(banq.at) - Date.parse(ult.createdAt)) < 30_000;
  const nome = u?.descricao ? fold(u.descricao) : "";
  // "não comprei a cafeteira": ela disse o nome do que está anotado, mesmo que já tenham falado de outra coisa
  // e "não comprei o tênis de corrida", com um tênis anotado antes, é da compra que ela perguntou: quem tem mais do nome, ou veio por último
  const doUlt = citaONome(texto, nomeDoUltimo(doc)), daPergunta = u?.descricao ? citaONome(texto, u.descricao) : 0;
  // "não comprei a bicicleta", com um capacete de bicicleta anotado depois: a coisa é a primeira palavra do nome
  const daCoisa = (nome: string) => citaONome(texto, fold(nome).split(/[^a-z0-9]+/).find((p) => p.length > 2) ?? "") > 0;
  const naPergunta = daCoisa(u?.descricao ?? ""), noUlt = daCoisa(nomeDoUltimo(doc));
  const outra = daPergunta > doUlt || (daPergunta > 0 && daPergunta === doUlt && (naPergunta !== noUlt ? naPergunta : Boolean(ult && u?.em && Date.parse(u.em) > Date.parse(ult.createdAt))));
  const dito = doUlt > 0 && !outra;
  const eCompra = !outra && (dito || (acabou && (/\b(?:comprei|parcelei|levei|peguei)\b/.test(fold(dela?.texto ?? "")) || (!u && Boolean(nomeDoUltimo(doc))) || (nome.length > 2 && fold(`${ult.summary} ${dela?.texto ?? ""}`).includes(nome)))));
  // "não comprei a bicicleta", com a bicicleta e depois o capacete da bicicleta anotados: a que ela disse é a bicicleta
  const dela2h = !noUlt && d === "nao" ? [...(doc.bills ?? [])].reverse().find((b) => (b.pago || b.noCartao) && Date.now() - Date.parse(b.createdAt) < 2 * 3600_000 && !(outra && u?.em && Date.parse(b.createdAt) < Date.parse(u.em)) && daCoisa(b.conta)) : undefined;
  if (dela2h) {
    const frase = `apaga ${dela2h.conta.toLowerCase()} de ${emReais(dela2h.valor)}`;
    return { texto: `Entendi. Apago o que anotei (*${dela2h.conta} · ${money(dela2h.valor)}*)?`, botoes: [{ titulo: "Apagar", texto: frase }, { titulo: "Deixar como está", texto: "deixa pra lá" }], apagar: frase };
  }
  if (eCompra && ult && d === "nao") {
    const oQue = cortar(ult.summary.replace(/[*_]/g, "").replace(/^(?:anotado|anotei|gasto)\s*:?\s*/i, "").replace(/\s+/g, " ").split(" · ").slice(0, 2).join(" · ").trim(), 60);
    return { texto: `Entendi. Apago o que anotei agora${oQue ? ` (*${oQue}*)` : ""}?`, botoes: [{ titulo: "Apagar", texto: "desfazer" }, { titulo: "Deixar como está", texto: "deixa pra lá" }], apagar: "desfazer" };
  }
  if (!u) return null;
  const coisa = u.descricao && !/^\d/.test(u.descricao) ? `${art(u.descricao)} *${minusc(u.descricao)}*` : "essa compra";
  const juntar: BotaoConversa[] = u.mensal ? [] : [{ titulo: "Juntar para comprar", texto: `quero juntar ${emReais(u.preco)}${u.descricao ? ` para ${art(u.descricao)} ${minusc(u.descricao)}` : ""}` }];
  if (d === "pensando") return { texto: `Sem pressa. Quando decidir sobre ${coisa}, é só mandar *comprei* ou *não comprei*.`, ...(juntar.length ? { botoes: juntar } : {}) };
  const ficou = u.mensal ? `São *${money(u.preco)}* por mês que continuam livres.` : `São *${money(u.vista ?? u.preco)}* que continuam com você.`;
  return { texto: `Tudo bem, não anotei nada. ${ficou}${d === "caro" ? `\nSe achar mais barato, me diga o preço novo que eu refaço a conta.` : ""}` };
}
