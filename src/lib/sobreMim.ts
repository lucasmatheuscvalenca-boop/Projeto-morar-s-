// O que a pessoa contou sobre como vive e como recebe: guardar, mostrar ("o que você sabe de mim?") e esquecer
// ("esquece a comissão"). São frases curtas, dela, que ajudam a ler o extrato e a aconselhar. Só ela vê.
// Função pura (sem servidor), testada em tests/fontes.test.ts.
import { aindaVale, linhaDaFonte, NOMES_DE_FONTE, quandoCai, quantoVemCadaVez, type DadosDaRenda, type FonteDita, type FonteRenda } from "./fontes";
import { money } from "./money";
import { cortar, fold, semInternetes } from "./text";

export const MAX_SOBRE = 20;

/**
 * O que não se guarda sobre ninguém, mesmo que quem leu a mensagem tenha posto: saúde, religião, política, vida íntima,
 * documento, senha e o nome completo de outra pessoa. (Gravidez e filho chegando são família: mudam as contas.)
 */
const NAO_GUARDA = /\b(?:doenc\w*|doente|cancer|depress\w*|ansiedade|diabet\w*|hiv|aids|remedio\w*|terapia|psic\w*|cirurg\w*|deficien\w*|autis\w*|alcool\w*|drogas?|internad[oa]|tratamento|laudo|igreja|evangelic\w*|catolic\w*|espirita|umbanda|candomble|judeu|judia|muculman\w*|ateu|ateia|pastor|padre|dizimo|partido|votou?|eleitor\w*|bolsonar\w*|lula|petista|esquerda|direita|sindicat\w*|gay|lesbica|bissexual|trans|homossex\w*|amante|traicao|traiu|cpf|rg|cnh|cep|senha|pin|telefone|celular (?:e|:)|endereco|mora na rua)\b/;
const NOME_COMPLETO = /\b(?:filh[oa]|marido|espos[oa]|mulher|namorad[oa]|noiv[oa]|m[ãa]e|pai|irm[ãa]o?|amig[oa]|chefe|patr[ãa]o|patroa|s[óo]ci[oa]|cliente|vizinh[oa]|chama(?:-se)?|com [oa]?)\s+(?:se chama\s+|[ée]\s+)?\p{Lu}\p{Ll}+\s+(?:(?:da|de|do|dos|das)\s+)?\p{Lu}\p{Ll}+/u;

/** Uma frase para guardar: curta, sem formatação, sem telefone, documento nem e-mail. Vazia: não é coisa de guardar. */
export function limparSobre(t: string): string {
  if (NAO_GUARDA.test(fold(t ?? "")) || NOME_COMPLETO.test(t ?? "")) return "";
  return cortar(
    (t ?? "")
      .replace(/[*_~`<>{}\[\]\n\r]+/g, " ")
      .replace(/\S+@\S+/g, " ")
      .replace(/(?:\+?\d[\s().-]*){8,}/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
    140,
  );
}

const palavras = (t: string) => new Set(fold(t).split(/[^a-z0-9]+/).filter((p) => p.length > 3));
/** Diz a mesma coisa que a outra (as palavras de uma estão quase todas na outra). */
function parecida(a: string, b: string): boolean {
  const x = palavras(a), y = palavras(b);
  if (!x.size || !y.size) return fold(a) === fold(b);
  // "trabalho com vendas" e "trabalha com vendas": a mesma palavra, em outra pessoa
  const igual = (p: string, q: string) => p === q || (p.length >= 6 && q.length >= 6 && p.slice(0, Math.max(5, Math.min(p.length, q.length) - 2)) === q.slice(0, Math.max(5, Math.min(p.length, q.length) - 2)));
  const comuns = [...x].filter((p) => [...y].some((q) => igual(p, q))).length;
  return comuns / Math.min(x.size, y.size) >= 0.75;
}

/** O nome de uma linha e o que ela pediu para esquecer falam da mesma coisa. */
export const mesmoAssunto = parecida;
/** Junta as frases novas: a que fala da mesma coisa troca a antiga. */
export function juntarSobre(atuais: string[] | undefined, novas: string[] | undefined): string[] {
  let l = [...(atuais ?? [])];
  for (const n of (novas ?? []).map(limparSobre).filter((x) => x.length >= 6)) l = [...l.filter((x) => !parecida(x, n)), n];
  return l.slice(-MAX_SOBRE);
}

/** Cada parte da resposta de "o que você sabe de mim?" em que um nome pode aparecer. */
export type LugarSobre = "recebe" | "contou" | "perguntar" | "destino" | "grupo" | "jeito";
export type PedidoSobre = { tipo: "ver" } | { tipo: "esquecer"; o: string | null; /** falou do que contou ("o que você sabe sobre…"): se não houver nada, é só dizer */ certo?: true; /** o botão de "qual dos dois?": só deste lugar, ou de todos */ so?: LugarSobre | "tudo" };
/** O nome curto de cada lugar (o botão) e a frase que tira só dali. */
export const LUGARES: Record<LugarSobre, { titulo: string; frase: (nome: string) => string }> = {
  recebe: { titulo: "Como você recebe", frase: (n) => `esquece como eu recebo: ${n}` },
  contou: { titulo: "O que você contou", frase: (n) => `esquece o que eu contei: ${n}` },
  perguntar: { titulo: "O que vou perguntar", frase: (n) => `esquece a pergunta: ${n}` },
  destino: { titulo: "Para onde vai", frase: (n) => `esquece para onde vai: ${n}` },
  grupo: { titulo: "O grupo", frase: (n) => `esquece o grupo: ${n}` },
  jeito: { titulo: "O app do seu jeito", frase: (n) => `esquece no app: ${n}` },
};

/** "o que você sabe de mim?", "como eu recebo?" (ver) e "esquece a comissão", "esquece tudo que sabe de mim" (esquecer). */
export function lerSobreMim(texto: string): PedidoSobre | null {
  const f = fold(semInternetes(texto)).replace(/[?!.]+$/, "").replace(/\s+/g, " ").trim();
  if (f.length > 120) return null;
  if (/^(?:me (?:fala|diz|conta|mostra) )?(?:o que|oq|oque|q) (?:que )?(?:voce|vc|o meu banqueiro) (?:ja )?(?:sabe|lembra|guardou|anotou) (?:de|sobre) (?:mim|minha vida)$/.test(f)) return { tipo: "ver" };
  if (/^(?:quais (?:sao )?(?:as )?minhas (?:fontes de renda|fontes|rendas)|(?:minhas )?fontes de renda|minhas fontes|como (?:e que )?(?:eu )?recebo|de onde vem (?:o )?meu dinheiro|quando (?:e que )?(?:eu )?recebo|que dias? (?:eu )?recebo|quanto (?:de )?(?:dinheiro |grana )?(?:me )?(?:entra|cai|vem)(?: (?:pra|para) mim)? (?:por|no|todo|ao|cada) mes(?: (?:pra|para) mim)?)$/.test(f)) return { tipo: "ver" };
  if (/^(?:esquec[ea]|apaga|pode esquecer|esquece[r]?) (?:tudo )?(?:o )?que (?:voce|vc) (?:sabe|lembra|guardou|anotou) (?:de|sobre) mim$/.test(f)) return { tipo: "esquecer", o: null };
  // o botão de "aparece em mais de um lugar", e "esquece para onde vai a comissão", "esquece tudo da comissão"
  const deUm = f.match(/^esquec(?:e|a|er) (como eu recebo|o que eu contei|a pergunta|para onde vai|o grupo|no app|tudo)(?:: | (?:d?[aeo]s? )?)(.{2,60})$/);
  const so = deUm && ({ "como eu recebo": "recebe", "o que eu contei": "contou", "a pergunta": "perguntar", "para onde vai": "destino", "o grupo": "grupo", "no app": "jeito", tudo: "tudo" } as const)[deUm[1]];
  if (so && !(so === "tudo" && /^(?:isso|hoje|ontem|que|gastos?|lancamentos?)\b/.test(deUm![2]))) return { tipo: "esquecer", o: deUm![2], so };
  // "apaga o que você sabe sobre a participação"
  const oQue = f.match(/^(?:pode )?(?:esquec(?:e|a|er)|apaga(?:r)?|tira) (?:tudo )?(?:o )?que (?:voce|vc|eu te) (?:sabe|lembra|guardou|anotou|contei|falei|disse) (?:de|sobre|d[aeo]s?) (?:(?:minhas?|meus?|as?|os?) )?(.{3,60})$/);
  if (oQue) return { tipo: "esquecer", o: oQue[1], certo: true };
  const m = f.match(/^(?:pode )?esquec(?:e|a|er) (?:(?:esse|essa|aquele|aquela) (?:negocio|historia|coisa|papo) (?:d[aeo]s? )?|que (?:eu )?|a |o |as |os |de |da |do )?(.{3,80})$/);
  if (m && !/^(?:isso|esse|essa|tudo|ultim[oa]|gastos?|lancamentos?|contas?)\b/.test(m[1])) return { tipo: "esquecer", o: m[1], ...(!/\d/.test(f) && /\besquec\w+ (?:que |(?:esse|essa|aquele|aquela) (?:negocio|historia|coisa|papo) )/.test(f) ? { certo: true as const } : {}) };
  return null;
}

/** As linhas de "o que você sabe de mim?" que falam do que ela pediu para esquecer, cada uma com o lugar dela. */
export function ondeAparece(d: DocSobre & { separa?: { grupos: string[]; ganhos?: { nome: string; para: string }[] } }, o: string, doApp: string[], hoje: string): { lugar: LugarSobre; nome: string; linha: string }[] {
  const alvo = NOMES_DE_FONTE.find(([re]) => re.test(fold(o)))?.[1], dito = (nome: string) => (alvo ? fold(nome) === fold(alvo) : false) || parecida(nome, o);
  return [
    ...(d.fontes ?? []).filter((x) => dito(x.nome)).map((x) => ({ lugar: "recebe" as const, nome: x.nome, linha: linhaDaFonte(x, d, hoje) })),
    ...(d.sobre ?? []).filter((x) => parecida(x, o)).map((x) => ({ lugar: "contou" as const, nome: x, linha: x })),
    ...(d.retornos ?? []).filter((x) => parecida(x.pergunta, o)).map((x) => ({ lugar: "perguntar" as const, nome: x.pergunta, linha: x.pergunta })),
    // "esquece a comissão" e "esquece a comissão para o aluguel"; só "o aluguel" é a conta, e não o destino
    ...(d.separa?.ganhos ?? []).filter((x) => dito(x.nome)).map((x) => ({ lugar: "destino" as const, nome: `${x.nome} → ${x.para}`, linha: `${x.nome} → ${x.para}` })),
    ...(d.separa?.grupos ?? []).filter((x) => parecida(x, o)).map((x) => ({ lugar: "grupo" as const, nome: x, linha: `o grupo ${x}` })),
    ...doApp.filter((x) => parecida(x, o)).map((x) => ({ lugar: "jeito" as const, nome: x, linha: x.replace(/\*/g, "") })),
  ];
}

/** Tira o que combina com o pedido. Null: não havia nada disso (a mensagem é outra coisa). */
export function esquecer(d: { fontes?: FonteRenda[]; sobre?: string[]; retornos?: { pergunta: string }[] }, o: string | null): { fontes: FonteRenda[]; sobre: string[]; saiu: string[]; tudo?: boolean } | null {
  const fontes = d.fontes ?? [], sobre = d.sobre ?? [];
  // "esquece tudo": também o que ele ia perguntar depois
  if (o == null) return fontes.length || sobre.length || d.retornos?.length ? { fontes: [], sobre: [], saiu: [...fontes.map((x) => x.nome), ...sobre, ...(d.retornos?.length ? ["o que eu ia te perguntar"] : [])], tudo: true } : null;
  const alvo = NOMES_DE_FONTE.find(([re]) => re.test(o))?.[1];
  const saiF = fontes.filter((x) => (alvo ? x.nome === alvo : false) || parecida(x.nome, o));
  const saiS = saiF.length ? [] : sobre.filter((x) => parecida(x, o));
  if (!saiF.length && !saiS.length) return null;
  return { fontes: fontes.filter((x) => !saiF.includes(x)), sobre: sobre.filter((x) => !saiS.includes(x)), saiu: [...saiF.map((x) => x.nome), ...saiS] };
}

/** Quanto a pessoa contou que já tem guardado ("tenho 800 guardado"), que não passou pelos meses do app. */
export function guardadoContado(d: { sobre?: string[] }): number {
  const m = (d.sobre ?? []).map((x) => /^tem R\$\s*([\d.]+(?:,\d{1,2})?) guardad/i.exec(x.replace(/\u00a0/g, " "))).find(Boolean);
  return m ? Number(m[1].replace(/\./g, "").replace(",", ".")) || 0 : 0;
}
/** O que a pessoa tem guardado ao todo: o que ela contou, mais (ou menos) o que o app viu mudar depois disso. */
export function guardadoDaPessoa(d: { sobre?: string[]; settings: { guardadoBase?: number } }, noApp: number): number {
  const contado = guardadoContado(d);
  if (!contado) return Math.max(0, noApp);
  return Math.max(0, noApp, Math.round((contado + noApp - (d.settings.guardadoBase ?? noApp)) * 100) / 100);
}
const EH_GUARDADO = /^tem R\$.*guardad/i;
/** Troca (ou tira, com zero) o que a pessoa contou que tem guardado. */
export const semGuardadoContado = (sobre: string[] | undefined): string[] => (sobre ?? []).filter((x) => !EH_GUARDADO.test(x));
type DocSobre = DadosDaRenda & { fontes?: FonteRenda[]; sobre?: string[]; retornos?: { data: string; pergunta: string }[]; settings: { diaFixo?: number | null } };

export const COMO_CONTAR = "Me conte do seu jeito, por exemplo: *recebo 2.800 dia 5, comissão dia 20 que varia de 500 a 1.200 e reembolso de combustível dia 10*.";

/** A resposta de "o que você sabe de mim?". */
export function textoSobreMim(d: DocSobre, fixos: { descricao: string; ganho: number; dia: number | null }[], hoje: string): string {
  const linhas = [
    ...fixos.map((i) => `• *${i.descricao}*: ${i.dia ? `dia ${i.dia}, ` : ""}${money(i.ganho)}`),
    ...(d.fontes ?? []).filter((f) => aindaVale(f, hoje)).map((f) => `• ${linhaDaFonte(f, d, hoje)}`),
  ];
  const partes = [
    linhas.length ? `*Como você recebe*\n${linhas.join("\n")}` : `Você ainda não me contou como recebe.\n${COMO_CONTAR}`,
    d.sobre?.length ? `*O que você me contou*\n${d.sobre.map((x) => `• ${x}`).join("\n")}` : "",
    d.retornos?.length ? `*O que eu vou te perguntar*\n${[...d.retornos].sort((a, b) => a.data.localeCompare(b.data)).slice(0, 5).map((x) => `• ${Number(x.data.slice(8, 10))}/${Number(x.data.slice(5, 7))}: ${x.pergunta}`).join("\n")}` : "",
    linhas.length || d.sobre?.length || d.retornos?.length ? "Mudou alguma coisa? É só me dizer. Para tirar, mande *esquece* e o nome." : "",
  ];
  return partes.filter(Boolean).join("\n\n");
}

/** A resposta de quando a pessoa conta como recebe: o que entendi, uma linha para cada coisa, e o que muda com isso. */
export function respostaDasFontes(p: {
  /** `ja`: já estava assim; `dito`: ela disse um valor aproximado diferente do que está anotado */
  fixas: { nome: string; valor: number; dia: number | null; ja?: boolean; dito?: number }[];
  /** o pedaço que fala de outro dinheiro e não deu para entender */
  faltou?: string;
  variam: { fonte: FonteRenda; previsao: Parameters<typeof quantoVemCadaVez>[1] }[];
  acabaram: string[];
  /** "não recebo mais X", e nada com esse nome estava guardado */
  naoAchei?: string[];
  /** o salário deste mês já caiu do jeito antigo: o novo vale a partir daqui ("janeiro") */
  comecaEm?: string;
  semValor: FonteDita[];
  sobre: string[];
  jaFixa: { nome: string; valor: number }[];
  /** ganhos de todo mês que pararam, e quanto isso tirou deste mês (0: o deste mês já caiu) */
  parou?: { nome: string; tirou: number }[];
  /** a fonte que varia e ninguém sabe quanto vem */
  semFaixa?: string | null;
  mes?: string;
  /** o que ela acabou de dizer: a confirmação repete o valor dela, não a média do que já caiu */
  ditas?: Pick<FonteDita, "nome" | "de" | "ate" | "semana" | "dias">[];
}): string {
  const ditoAgora = (nome: string): string | null => {
    const x = p.ditas?.find((y) => y.nome === nome && y.de != null);
    if (!x) return null;
    const vezes = x.semana != null ? " por semana" : x.dias.length > 1 ? " cada vez" : "";
    return `${x.ate != null && x.ate !== x.de ? `de ${money(x.de!)} a ${money(x.ate)}` : `uns ${money(x.de!)}`}${vezes}`;
  };
  const linhas = [
    ...p.fixas.map((f) => `• *${f.nome}*: ${f.dia ? `dia ${f.dia}, ` : ""}${money(f.valor)}, todo mês`),
    ...p.variam.map(({ fonte, previsao }) => `• *${fonte.nome}*: ${quandoCai(fonte)}, ${ditoAgora(fonte.nome) ?? quantoVemCadaVez(fonte, previsao)}${fonte.tambem?.length ? `. No banco aparece como ${fonte.tambem.join(" ou ")}` : ""}`),
  ];
  const out: string[] = [];
  const jaEra = p.fixas.length > 0 && !p.variam.length && p.fixas.every((f) => f.ja);
  if (linhas.length) out.push(`${jaEra ? "É assim que já está anotado:" : "Entendi. Você recebe assim:"}\n${linhas.join("\n")}`);
  const outroValor = p.fixas.find((f) => f.dito && Math.abs(f.dito - f.valor) > 1);
  if (outroValor) out.push(`Se mudou para ${money(outroValor.dito!)}, mande *${outroValor.nome.toLowerCase()} agora é ${outroValor.dito!.toLocaleString("pt-BR")}*.`);
  if (p.faltou) {
    const f = fold(p.faltou), coisa = f.match(/\b(?:faco|vendo|dou|conserto|com)\s+(?:uns |umas |um |uma )?([a-z]{4,})/)?.[1] ?? f.match(/\b(?:bicos?|extras|trocados)\b/)?.[0] ?? "bico";
    out.push(`Faltou entender uma parte: “${p.faltou.trim()}”. Quanto costuma vir daí? Pode mandar, por exemplo, *recebo uns 400 por mês de ${coisa}*.`);
  }
  if (p.comecaEm) out.push(`O salário deste mês já caiu, então fica como está. O jeito novo começa em *${p.comecaEm}*.`);
  if (p.naoAchei?.length) out.push(`Não achei ${p.naoAchei.map((x) => `*${x.toLowerCase()}*`).join(" nem ")} no que você me contou, então não mudei nada. Para ver o que eu tenho, mande *como eu recebo?*`);
  if (p.acabaram.length) out.push(`Combinado: não conto mais com ${p.acabaram.map((x) => `*${x.toLowerCase()}*`).join(" nem com ")}.`);
  for (const x of p.parou ?? []) out.push(x.tirou > 0.004 ? `Tirei ${money(x.tirou)} de ${p.mes ?? "deste mês"} e dos próximos meses. Se foi engano, mande *desfazer*.` : `O que já caiu continua anotado; daqui para a frente ele não entra mais. Se foi engano, mande *desfazer*.`);
  if (p.variam.length && !p.semFaixa) {
    const ex = p.variam[0];
    const cada = ex.previsao ? ex.previsao.provavel / (ex.fonte.semana != null ? 4 : 1) : 500;
    const v = Math.round(cada / 10) * 10 || Math.round(cada);
    out.push(`O que muda de valor só entra no seu livre quando cair. Aí é só mandar *recebi ${v.toLocaleString("pt-BR")} de ${ex.fonte.nome.toLowerCase()}*. Até lá, uso para te aconselhar e para ler seus extratos.`);
  }
  if (p.semFaixa) out.push(`Quanto costuma vir de *${p.semFaixa.toLowerCase()}*? Pode responder só *500\u00a0a\u00a01.200*.`);
  for (const f of p.semValor) out.push(`Quanto entra de *${f.nome.toLowerCase()}* por mês? Mande, por exemplo: *${f.nome.toLowerCase()} 2.800${f.dias[0] ? ` dia ${f.dias[0]}` : ""}*.`);
  for (const f of p.jaFixa) out.push(`*${f.nome}* está nos seus ganhos como ${money(f.valor)} todo mês. Se preferir contar só quando cair, mande *apaga o ganho ${f.nome.toLowerCase()}*.`);
  if (p.sobre.length) out.push(linhas.length || p.acabaram.length ? "O resto que você contou também guardei." : `Guardei: ${p.sobre.join("; ")}. Vou levar isso em conta.`);
  return out.join("\n\n");
}
