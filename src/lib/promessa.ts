// O que o banqueiro DIZ que fez, para conferir com o que foi gravado (escuta.ts). "Passei a comissão para janeiro", "conto em
// janeiro", "ficou marcado": se nada mudou, a pessoa lê a verdade no lugar. Os verbos são conjugados aqui, e não frases: o que
// decide é o verbo de mexer, dito por ele, sobre uma coisa dela. Funções puras, testadas em tests/promessa.test.ts.
import { ehPergunta } from "./conversaLivre";
import { conferirResposta } from "./quadro";
import { semSegredos } from "./segredos";
import { fold, tokens } from "./text";

/** O app já faz isto (anotar, apagar, marcar): se não saiu, foi desta vez. O resto, ele ainda não muda. */
const JA_FAZ = "anotar registrar lançar cadastrar adicionar acrescentar apagar deletar cancelar marcar desmarcar agendar salvar gravar guardar criar tirar retirar".split(" ");
const MUDA = "mudar trocar passar jogar adiar empurrar puxar levar botar colocar deixar virar alterar atualizar ajustar acertar arrumar editar renomear separar juntar descontar abater aumentar baixar remarcar reagendar contar considerar antecipar atrasar prorrogar postergar parcelar encerrar finalizar pausar desativar ativar configurar fixar reservar liberar voltar reorganizar organizar transformar vincular classificar zerar limpar quitar fatiar ratear espalhar segurar largar descartar cortar pular desconsiderar ignorar".split(" ");
/** Os que não seguem a regra do -ar: [verbo, "eu fiz", "eu faço", "faz!", "feito"]. */
const OUTROS: [string, string, string, string, string][] = [
  ["mover", "movi", "movo", "mova|move", "movid"], ["remover", "removi", "removo", "remova|remove", "removid"], ["corrigir", "corrigi", "corrijo", "corrija|corrige", "corrigid"],
  ["dividir", "dividi", "divido", "divide", "dividid"], ["repartir", "reparti", "reparto", "reparta|reparte", "repartid"], ["excluir", "exclui", "excluo", "exclua|exclui", "excluid"],
  ["incluir", "inclui", "incluo", "inclua|inclui", "incluid"], ["substituir", "substitui", "substituo", "substitua|substitui", "substituid"], ["diminuir", "diminui", "diminuo", "diminua|diminui", "diminuid"],
  ["reduzir", "reduzi", "reduzo", "reduza|reduz", "reduzid"], ["transferir", "transferi", "transfiro", "transfira|transfere", "transferid"], ["definir", "defini", "defino", "defina|define", "definid"],
  ["estender", "estendi", "estendo", "estenda|estende", "estendid"], ["pôr", "pus", "ponho", "ponha|poe", "post"], ["subir", "subi", "subo", "suba|sobe", "subid"], ["trazer", "trouxe", "trago", "traga|traz", "trazid"],
  ["converter", "converti", "converto", "converta|converte", "convertid"], ["distribuir", "distribui", "distribuo", "distribua|distribui", "distribuid"], ["inserir", "inseri", "insiro", "insira|insere", "inserid"],
  ["repetir", "repeti", "repito", "repita|repete", "repetid"], ["mexer", "mexi", "mexo", "mexa|mexe", "mexid"], ["resolver", "resolvi", "resolvo", "resolva|resolve", ""], ["esquecer", "", "", "esqueca|esquece", ""], ["somar", "", "", "some|soma", ""],
  ["desfazer", "desfiz", "desfaco", "desfaca|desfaz", "desfeit"], ["refazer", "refiz", "refaco", "refaca|refaz", "refeit"], ["fazer", "fiz", "", "", ""],
];
const FIZ = new Map<string, string>(), FACO = new Map<string, string>(), FACA = new Map<string, string>(), FEITO = new Map<string, string>(), VERBO = new Map<string, string>(), MUDOU = new Set(["subiu", "diminuiu", "reduziu", "dividiu", "desistiu", "sumiu", "acabou", "parou", "faltou"]);
for (const inf of [...JA_FAZ, ...MUDA]) {
  const raiz = inf.slice(0, -2), f = fold(raiz), antesDoE = /ç$/.test(raiz) ? f : f.replace(/c$/, "qu").replace(/g$/, "gu");
  MUDOU.add(`${f}ou`); FIZ.set(`${antesDoE}ei`, inf); FACO.set(`${f}o`, inf); FACA.set(`${f}a`, inf); FACA.set(`${antesDoE}e`, inf); FEITO.set(`${f}ad`, inf); VERBO.set(fold(inf), inf);
  // renomear, ratear: "renomeia", "renomeio"
  if (/ear$/.test(inf)) { FACA.set(`${f}ia`, inf); FACA.set(`${f}ie`, inf); FACO.set(`${f}io`, inf); }
}
for (const [inf, fiz, faco, faca, feito] of OUTROS) {
  if (fiz) FIZ.set(fiz, inf);
  VERBO.set(fold(inf), inf);
  if (faco) FACO.set(faco, inf);
  for (const x of faca.split("|")) if (x) FACA.set(x, inf);
  if (feito) FEITO.set(feito, inf);
}
/** Falam de muita coisa além de mexer ("deixei pra lá", "passei o olho"): só contam com a coisa ou o mês dela na frase. */
const LARGOS = new Set("deixar passar levar voltar virar contar considerar puxar trazer subir botar juntar separar segurar largar organizar limpar fazer reservar baixar tirar colocar".split(" "));
/** "Eu …ei" que é pensar, olhar ou fazer conta, e não mexer. */
const SO_PENSOU = /^(?:ach|pens|gost|ador|am|fiqu|chegu|olh|som|calcul|not|repar|lembr|expliqu|fal|pergunt|compar|procur|encontr|imagin|esper|err|entr|tent|comec|continu|acompanh|analis|verifiqu|chequ|pegu|ganh|gast|pagu|compr|par|cans|torc|us|avis|mand|envi|mostr|list|escut|consult|estud|avali|simul|estim|estranh|confi|prepar|calh|sobr|acord|cobr|cuid|s|l|r|h|d|t)ei$/;
/** O mesmo, nos que acabam em -i ("vi", "entendi"), e as palavras que não são verbo. */
const SO_VIU = /^(?:v|l|ouv|entend|perceb|consegu|sent|sorr|esquec|receb|decid|prefer|descobr|viv|corr|dorm|perd|aprend|conhec|pared|respond|suger|escolh|dal|al|aqu|daqu|tax|ped|torc|agradec|ofend|compreend|refer|segu|sa|ca|a|da|fo|do|mu|se|oi|abacax|bikin|sac|juri|kiw)i$/;
const SABE_O_TEMPO = /\b(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|(?:proxim[ao]|outr[ao]) (?:mes|semana|ano)|(?:mes|semana|ano) que vem|dia \d{1,2}|dias \d{1,2}|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|(?:nest|dest|ess|ness|dess|est)e mes)\b/;
const NEGA = /\b(?:nao|nem|nunca|nada|sem|jamais)\b/;
const DEPENDE = /\b(?:se (?:voce|vc|quiser|preferir|for|ela|ele)|quando (?:voce|vc|ela|ele|cair|chegar|vier|quiser)|assim que|caso|(?:pra|para|ate|ai|que) eu|basta|so (?:me )?(?:diz|dizer|falar|mandar|confirmar)|me (?:diz|diga|manda|mande|fala|fale|conta|conte|avisa|avise|confirma|confirme|passa|passe)|posso|poderia|quer que)\b/;

/** O estado novo, sem dizer "eu fiz": "a luz passa a ser 210", "ela conta como certa", "sai de dezembro", "a comissão entra em janeiro". */
const ESTADO = /\b(?:pass|vai|vao|mud|sai|saem|entr|volt|cont|vir|val|fic|segu)(?:a|am|e|em)?(?: (?:so|agora|ja|tudo))? (?:a (?:ser|valer|contar|vir|cair)|como|de|d[oa]s?|em|n[oa]s?|para|pra|pro|por|r\$|\d)/;
/** Ficou como era: nada foi prometido. */
const COMO_ERA = /\b(?:como|do jeito que|onde|igual) (?:ja )?(?:esta|estao|estava|era|e|ta|tava)\b/;
const palavra = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));
/** Os nomes dela que aparecem na frase ("comissões" e "Comissão" são o mesmo). */
export function nomesNaFrase(frase: string, nomes: readonly string[]): string[] {
  const ditas = tokens(frase);
  return nomes.filter((n) => tokens(n).some((x) => x.length >= 3 && !/^\d+$/.test(x) && ditas.some((y) => palavra(x, y))));
}

// ───────── o que ela pediu ─────────

const ENFEITE = /^(?:(?:oi|ola|opa|ei|banqueiro|por favor|pfv|pf|entao|e|ai|agora|mas|ah|olha|aproveita|tambem|so|eu|na verdade|ok|certo|nao(?=,)|voce|vc|ce|tu|pode|podia|poderia|consegue|conseguiria|da (?:pra|para)|tem como|sera que|quero|queria|preciso|gostaria de|que|vamos|bora|vai|faz favor de)[ ,]+)*/;
const COISA_DELA = /\b(?:iss[oa]|tud[oa]|tod[oa]s?|ess[ea]s?|aquel[ea]s?|el[ea]s?|o que (?:falta|sobr|tem)\w*|o resto)\b/;
/** O pedido vem no começo: a mensagem enorme não é lida inteira aqui. */
const LETRAS = 1_500;
export interface Pedido { /** "passar", o verbo que ela usou */ verbo?: string; /** "a comissão pra janeiro", com as palavras dela */ resto?: string }
/**
 * Ela pediu para mexer em alguma coisa? "Joga a comissão pra janeiro", "dá pra tirar a luz?", "a luz agora é dia 20". Null: é
 * pergunta, conversa ou outra coisa.
 */
export function pediuMudanca(mensagem: string, nomes: readonly string[]): Pedido | null {
  const t = mensagem.slice(0, LETRAS).replace(/\s+/g, " ").trim(), f = fold(t);
  if (f.length !== t.length) return null;
  const comecos = [0, ...[...f.matchAll(/[,;:!?]\s+|\.\s+|\s(?:e|ai|entao|mas|aproveita)\s/g)].map((m) => m.index! + m[0].length)];
  for (const c of comecos) {
    const dali = c + (f.slice(c).match(ENFEITE)?.[0].length ?? 0), m = f.slice(dali).match(/^([a-z]+)(?:\b|$)/);
    const verbo = m && (FACA.get(m[1]) ?? VERBO.get(m[1]));
    // "por onde eu começo?" não é pôr, e "conta de luz" e "reserva da viagem" são coisas
    if (!verbo || m[1] === "por" || (/^ d[aeo]s? /.test(f.slice(dali + m[1].length)) && !/^(?:re)?tirar$|^(?:mudar|passar|descontar|remover)$/.test(verbo))) continue;
    const resto = t.slice(dali + m[1].length).split(/[.!?;\n](?:\s|$)/)[0].trim(), r = fold(resto);
    // "tira uma dúvida da comissão", "me passa uma dica da luz": quer conversar. "Cria uma meta" é pedido
    if (/^(?:me|eu|uma?|uns|umas)\b/.test(r) && !/^(?:anotar|registrar|lançar|cadastrar|adicionar|acrescentar|criar|marcar|agendar|salvar)$/.test(verbo)) continue;
    if (nomesNaFrase(resto, nomes).length || COISA_DELA.test(r) || SABE_O_TEMPO.test(r) || (JA_FAZ.includes(verbo) && /\d/.test(r))) return { verbo, resto };
  }
  // "a luz agora é dia 20", "tudo que falta só vem em janeiro", "o freela vai ser dividido", "a luz aumentou"
  if (perguntou(mensagem) || !(nomesNaFrase(t, nomes).length || /\b(?:tudo|tod[oa]s)\b/.test(f))) return null;
  const mexeu = f.split(/[^a-z]+/).some((w, i, ws) => MUDOU.has(w) || (/^(?:vai|vao|ser|foi)$/.test(ws[i - 1] ?? "") && (VERBO.has(w) || FEITO.has(w.replace(/[oa]s?$/, "")))));
  return SABE_O_TEMPO.test(f) || mexeu ? {} : null;
}
/** "Esquece a luz, me fala da viagem", "volta na comissão": falam da conversa. */
const DA_CONVERSA = new Set(["esquecer", "ignorar", "voltar", "largar"]);
/**
 * O pedido é claro: o verbo de mexer cai direto numa coisa dela ("renomeia a comissão pra bônus", "tira a Ana da lista"). "Me
 * passa uma dica da luz" e "deixa eu ver a comissão" não são. Com ele no ar e nada gravado, não importa como ele respondeu.
 */
export function pedidoFirme(mensagem: string, nomes: readonly string[]): boolean {
  const p = perguntou(mensagem) ? null : pediuMudanca(mensagem, nomes);
  if (!p?.verbo || !p.resto || DA_CONVERSA.has(p.verbo)) return false;
  const palavras = fold(p.resto.split(",")[0]).split(/\s+/).filter(Boolean);
  if (/^(?:me|mim|eu|um|uma|uns|umas|pra|para|como|que|se)$/.test(palavras[0] ?? "")) return false;
  const onde = palavras.slice(0, 3).findIndex((x) => /^tud[oa]$/.test(x) || nomesNaFrase(x, nomes).length > 0);
  // "deixa a luz" sozinho é largar o assunto; "deixa a luz pro dia 20" é pedir
  const doNome = new Set(nomesNaFrase(palavras.join(" "), nomes).flatMap((n) => fold(n).split(/\s+/)));
  return onde >= 0 && (!LARGOS.has(p.verbo) || palavras.slice(onde + 1).some((x) => !doNome.has(x)));
}
/** Só quer saber: "quanto falta?", "você passou a comissão pra janeiro?" (ele pode ter passado mesmo, ontem). */
const perguntou = (mensagem: string): boolean => ehPergunta(mensagem.slice(0, LETRAS)) || /^(?:(?:e|ai|mas|entao) )*(?:voce|vc|ce) (?:ja )?[a-z]+(?:ou|eu|iu)\b/.test(fold(mensagem.slice(0, LETRAS)).trim());

// ───────── o que ele disse ─────────

export interface Promessa { /** a frase inteira dele */ frase: string; verbo?: string; /** o que vem depois do verbo */ resto?: string }
const frases = (t: string): string[] => t.replace(/\*/g, "").match(/[^\n]+?(?:[.!?;]+(?=\s|$)|(?=\n)|$)/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
const COMECO = /^(?:pront[oa]|prontinho|certo|combinado|ok|okay|beleza|fechado|entao|ja|eu|agora|e|feito|perfeito|claro|sim|ta|bom|bem|boa|isso|tudo|aqui|otimo)$/;
const ASSENTIU = /^\W*(?:certo|combinado|ok|okay|beleza|fechado|pode deixar|deixa comigo|ta bom|tudo certo|perfeito|entendido|claro|sim|show|otimo)\b/;
const TERMINOU = /^\W*(?:(?:ta|esta|ja|tudo|agora|entao|certo|ok|combinado|beleza)[ ,!.]+)*(?:pront(?:o|a|inho|inha)|feit[oa]|resolvid[oa])\b(?! (?:isso|para|pra)\b)/;

/**
 * As frases em que ele diz que mexeu (ou que vai mexer) em alguma coisa dela. Pergunta, condição ("se quiser, eu passo") e "não
 * mudei nada" não contam; nem a conversa de quem só perguntou.
 */
export function promessasDe(dito: string, sabe: { mensagem: string; nomes: readonly string[] }): Promessa[] {
  const pedido = pediuMudanca(sabe.mensagem, sabe.nomes);
  if (!pedido && perguntou(sabe.mensagem)) return [];
  const todas = frases(dito), semPergunta = !/\?/.test(dito), semNao = !NEGA.test(fold(dito)), achadas: Promessa[] = [];
  for (const [n, frase] of todas.entries()) {
    const f = fold(frase);
    if (/\?\W*$/.test(f) || f.length !== frase.length || COMO_ERA.test(f)) continue;
    const ps = [...f.matchAll(/[a-z]+/g)].map((m) => ({ w: m[0], i: m.index!, fim: m.index! + m[0].length }));
    /** diz de uma coisa dela, ou de um mês */
    const dela = (x: string) => nomesNaFrase(x, sabe.nomes).length > 0 || SABE_O_TEMPO.test(fold(x));
    const vale = (verbo: string | undefined, resto: string) => {
      if (verbo && LARGOS.has(verbo)) return (pedido ? dela(resto) : nomesNaFrase(resto, sabe.nomes).length > 0 && !/:\s*$/.test(frase)) || Boolean(pedido) && /^\W*(?:$|(?:sim|tudo|iss[oa]|ess[ea]s?|el[ea]s?|pra voce|para voce|agora)\b)/.test(fold(resto));
      return Boolean(pedido) || (!/:\s*$/.test(frase) && (dela(resto) || Boolean(verbo && JA_FAZ.includes(verbo))));
    };
    let achou = false;
    for (const [k, p] of ps.entries()) {
      const antes = f.slice(0, p.i), perto = ps.slice(Math.max(0, k - 3), k).map((x) => x.w).join(" "), resto = frase.slice(p.fim), sozinho = k === 0 || COMECO.test(ps[k - 1].w) || /[,:]\s*$/.test(antes);
      if (NEGA.test(perto)) continue;
      // o verbo que não está na lista também vale, com um pedido no ar: "rateei", "embuti"
      // e, sem pedido nenhum, quando cai direto numa coisa dela: "desconsiderei o freela da Ana"
      const naCoisa = nomesNaFrase(resto.split(/\s+/).slice(0, 4).join(" "), sabe.nomes).length > 0;
      const outro = sozinho && (pedido || (naCoisa && /ei$/.test(p.w))) && ((/ei$/.test(p.w) && !SO_PENSOU.test(p.w) && !/[ae]rei$/.test(p.w)) || (/[^aeiou]i$/.test(p.w) && p.w.length > 3 && !SO_VIU.test(p.w)));
      const fez = FIZ.get(p.w) ?? (outro ? "" : undefined);
      if (fez !== undefined) {
        // "se eu passei", "o que eu mudei"
        if (/\b(?:se|que|quando|como)(?: eu)?(?: ja)? $/.test(antes) || !vale(fez || undefined, resto)) continue;
        achadas.push({ frase, resto, ...(fez ? { verbo: fez } : /ei$/.test(p.w) ? { verbo: `${p.w.slice(0, -2).replace(/qu$/, "c").replace(/gu$/, "g")}ar` } : {}) });
        achou = true;
        continue;
      }
      if (DEPENDE.test(f)) continue;
      const faz = sozinho ? FACO.get(p.w) : undefined, vou = VERBO.get(p.w), vai = vou && /\b(?:vou|irei)(?: (?:ja|te|agora|so|sim|aqui))* $/.test(antes);
      if ((faz && (pedido || dela(resto))) || vai) {
        const verbo = (vai ? vou : faz)!;
        if (vale(verbo, resto)) { achadas.push({ frase, resto, verbo }); achou = true; }
        continue;
      }
      // "Meta da viagem encerrada", "Comissão remarcada para janeiro": a coisa dela e o feito, sem verbo no meio
      const seco = k > 0 && k <= 6 && ps.length <= 12 && !/\b(?:e|esta|ta|foi|era|ser|estar|tem|quando|com)\b/.test(antes) && nomesNaFrase(antes, sabe.nomes).length > 0 && /^\W*(?:$|(?:para|pra|pro|em|ate|por) )/.test(fold(resto));
      const raiz = p.w.match(/^(.+(?:ad|id|post|feit))[oa]s?$/)?.[1], feito = raiz && FEITO.get(raiz);
      if (feito && ((/\b(?:foi|foram|ficou|ficaram)(?: (?:ja|agora|tudo))* $/.test(antes) && (pedido || dela(frase))) || (/\b(?:esta|estao|ta|tao|fica|ficam)(?: (?:ja|agora|tudo))* $/.test(antes) && pedido) || seco || (k === 0 && !/^\W*[a-z]+ isso\b/.test(f)))) {
        achadas.push({ frase, verbo: feito });
        achou = true;
      }
    }
    if (achou || !pedido) continue;
    // "Pronto!", "Certo, janeiro então", "A comissão fica para janeiro": com um pedido no ar, isso é dizer que fez
    if (TERMINOU.test(f) || (semPergunta && semNao && ((n === 0 && ASSENTIU.test(f) && !DEPENDE.test(fold(dito))) || (/\bfic(?:a|ou|am|aram)\b/.test(f) && SABE_O_TEMPO.test(f)) || (ESTADO.test(f) && !DEPENDE.test(f) && (nomesNaFrase(frase, sabe.nomes).length > 0 || /\b(?:el[ea]s?|iss[oa]|ess[ea]s?|tud[oa]|agora)\b/.test(f)))))) achadas.push({ frase });
  }
  return achadas;
}
