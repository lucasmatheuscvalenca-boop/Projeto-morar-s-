// O app percebe sozinho quando não entendeu (pedido do Lucas em 30/12: "outras pessoas não vão nem me avisar que deu problema").
// Depois de cada mensagem, confere o que foi DITO com o que foi GRAVADO e conta, por dia e por tipo, no documento de quem
// administra: só o número, sem texto, nome, valor nem telefone. O total de 7 dias sai na linha "[conferência]" do /api/saude.
// Só conta, não mexe na resposta: trocar "passei para janeiro" por "não mexi em nada" pelas palavras dele trocava também conselho bom
// (revisor, 30/12: 48 de 155 conversas). A verdade no lugar da promessa vem de quem lê dizer, num campo, o que não deu para fazer.
import { AsyncLocalStorage } from "node:async_hooks";
import type { RunOpts, RunResult } from "./commands";
import { addDays, addMonths, monthName, todayISO } from "./dates";
import { jaAvisou } from "./naoFaz";
import { nomesNaFrase, pediuMudanca, pedidoFirme, promessasDe, type Promessa } from "./promessa";
import { ADMIN, mutateDe, noModoTeste, readDoc, usuarioAtual, type Doc } from "./store";
import { fold, tokens } from "./text";

export const SINAIS = ["nao_entendeu", "prometeu", "desfez", "repetiu", "recusou", "sem_cerebro", "reclamou", "sem_audio", "deu_erro"] as const;
export type Sinal = (typeof SINAIS)[number];
const EM_PALAVRAS: Record<Sinal, string> = { nao_entendeu: "não entendeu", prometeu: "disse que fez e não fez", desfez: "desfeito em 10 min", repetiu: "pedido repetido", recusou: "disse que não faz", sem_cerebro: "sem o cérebro", reclamou: "ela reclamou ou corrigiu", sem_audio: "áudio não entendido", deu_erro: "deu erro" };
/** Quantos sinais saíram da conta de quem administra (que testa o app), e em quantas pessoas os outros caíram, uma vez por dia cada. */
export type DiaDaEscuta = Partial<Record<Sinal | "seus" | "pessoas", number>>;
const DIAS_GUARDADOS = 30, DESFEZ_MS = 10 * 60_000, REPETIU_MS = 5 * 60_000;

/** O que só quem está lendo a mensagem sabe, e o fim dela precisa. */
interface Ouvido { /** o que o cérebro escreveu, antes de qualquer conferência */ cru?: string; /** ele falhou, ou o teto acabou: respondeu o modelo leve ou a leitura do app */ semCerebro?: true }
const agora = new AsyncLocalStorage<Ouvido>();
export const ouvir = (o: Ouvido): void => { const x = agora.getStore(); if (x) Object.assign(x, o); };
/** Desligado de propósito (sem chave) não é falha: só o teto conta. */
export const ouvirTeto = (motivo: string | null): void => { if (motivo === "limite atingido" || motivo === "teto da pessoa") ouvir({ semCerebro: true }); };

/** Soma no documento de quem administra. Nunca atrapalha a resposta: se o banco falhar, só não conta. */
export async function contarSinais(quais: Iterable<Sinal>, hoje = todayISO()): Promise<void> {
  const lista = [...new Set(quais)];
  // a conta de mentira do modo teste não é gente usando
  if (!lista.length || noModoTeste()) return;
  const id = await usuarioAtual();
  await mutateDe(ADMIN, (d) => {
    const dias = (d.escuta ??= {}), dia = (dias[hoje] ??= {}), pessoa = id === ADMIN ? undefined : d.usuarios?.find((u) => u.id === id);
    if (id === ADMIN) dia.seus = (dia.seus ?? 0) + lista.length;
    else for (const s of lista) dia[s] = (dia[s] ?? 0) + 1;
    if (pessoa && pessoa.escutaEm !== hoje) { pessoa.escutaEm = hoje; dia.pessoas = (dia.pessoas ?? 0) + 1; }
    for (const k of Object.keys(dias)) if (k <= addDays(hoje, -DIAS_GUARDADOS)) delete dias[k];
  }).catch((e) => console.error("[escuta]", (e as Error)?.message));
}
/** "não atendidos em 7 dias: não entendeu 3, disse que fez e não fez 0, …", somando todo mundo. */
export function linhaDaEscuta(d: Pick<Doc, "escuta">, hoje = todayISO()): string {
  const desde = addDays(hoje, -6), dias = Object.entries(d.escuta ?? {}).filter(([k]) => k >= desde && k <= hoje), soma = (s: keyof DiaDaEscuta) => dias.reduce((n, [, x]) => n + (x[s] ?? 0), 0);
  return `não atendidos em 7 dias: ${SINAIS.map((s) => `${EM_PALAVRAS[s]} ${soma(s)}`).join(", ")}; pessoas por dia, somadas: ${soma("pessoas")}; na conta de quem administra: ${soma("seus")}`;
}

// ───────── o que mudou nos dados dela ─────────

/** Não é dado dela: a conversa, as contas do app, o que é só de quem administra e a pergunta que ficou no ar. O que não está aqui conta como mudança. */
const FORA = new Set("v rev seq push waSeen sent secrets whatsapp ai aiUsage conversa atividade actions loginFalhas stt sttUso passkeys migracoes usuarios venda suporte instagram insta saude escuta adminVersao adminSenha processados zapMes taxas perguntasLivres videos zapBoasVindas zapVideo zapVideoFalhas testeN esperando listaPendente consultaPendente ultimaCompra pixDaCompra perguntaCartao confirmaCartao faturaPendente lendoArquivos lendoDesde cancelaRenovacao apagaHoje perguntouSepara perguntouMeses comecoPerguntou duvidasExtrato cartaoPendente perguntaSobra comecoFeito passeioEm".split(" "));
/** Guardou uma coisa que ela contou: mudou, mas não é o que ele disse que fez. */
const DE_LADO = new Set(["sobre", "retornos"]);
export interface Mudou { nada: boolean; /** só guardou o que ela contou */ soDeLado: boolean; /** o que mudou, em texto, para achar o nome da coisa */ texto: string }

const partesDe = (x: unknown): string[] => (Array.isArray(x) ? x.map((i) => JSON.stringify(i)) : x && typeof x === "object" ? Object.entries(x).map((e) => JSON.stringify(e)) : x === undefined ? [] : [JSON.stringify(x)]);
export function oQueMudou(antes: Doc, depois: Doc): Mudou {
  const texto: string[] = [];
  let nada = true, soDeLado = true;
  for (const k of new Set([...Object.keys(antes), ...Object.keys(depois)]) as Set<keyof Doc>) {
    if (FORA.has(k) || JSON.stringify(antes[k]) === JSON.stringify(depois[k])) continue;
    // a dica que o app mostrou não é mudança; ligar e desligar as dicas é
    if (k === "dicas" && antes.dicas?.desligadas === depois.dicas?.desligadas) continue;
    const a = new Set(partesDe(antes[k])), b = new Set(partesDe(depois[k])), so = [...[...a].filter((x) => !b.has(x)), ...[...b].filter((x) => !a.has(x))];
    nada = false;
    if (!DE_LADO.has(k)) soDeLado = false;
    texto.push(...so);
    // marcar como paga muda só o número da conta: o nome vem do cadastro
    if (k === "recurringPaid") for (const x of so) { const id = (JSON.parse(x) as { recurringId?: number }).recurringId; texto.push(depois.recurring.find((r) => r.id === id)?.conta ?? ""); }
  }
  const ja = new Set(antes.actions.map((x) => x.id));
  texto.push(...depois.actions.filter((x) => !ja.has(x.id)).map((x) => x.summary));
  return { nada, soDeLado, texto: texto.join(" ") };
}
const DE_TODOS = ["salário", "comissão", "aluguel", "fatura", "cartão", "conta", "ganho", "recebimento", "lembrete", "meta", "dívida", "gasto"];
/** As coisas dela, pelo nome: ganhos, contas, gastos, metas, quem deve, o que deve, agenda, cartões e grupos. */
export function nomesDela(d: Doc): string[] {
  return [...new Set([
    ...d.incomes.filter((x) => !x.auto).map((x) => x.descricao), ...d.recurring.map((x) => x.conta), ...d.bills.slice(-200).map((x) => x.conta), ...d.metas.map((x) => x.nome), ...(d.dividas ?? []).map((x) => x.nome),
    ...(d.emprestimos ?? []).map((x) => x.pessoa), ...(d.compromissos ?? []).map((x) => x.titulo), ...(d.fontes ?? []).map((x) => x.nome), ...(d.categoriasProprias ?? []),
    ...DE_TODOS,
  ].filter(Boolean))];
}
/** O que ele disse que fez aparece no que mudou? Sem nome na frase e com alguma coisa gravada, vale a palavra dele. */
function foiFeito(p: Promessa, mudou: Mudou, nomes: readonly string[]): boolean {
  if (mudou.nada) return false;
  const citados = nomesNaFrase(p.resto ? p.resto.split(/[.!?;\n]/)[0] : p.frase, nomes);
  return citados.length ? nomesNaFrase(mudou.texto, citados).length > 0 : !mudou.soDeLado;
}

const UM_DIA_MS = 24 * 3600_000;
const ANOTA = /^(?:anotar|registrar|lançar|cadastrar|adicionar|acrescentar|salvar|gravar|guardar|criar)$/, APAGA = /^(?:apagar|deletar|cancelar|tirar|retirar|excluir|remover|desmarcar|encerrar)$/, MARCA = /^(?:marcar|agendar|quitar)$/;
const MUDA_DE_LUGAR = new Set("passar jogar adiar empurrar puxar levar botar colocar deixar mudar trocar mover transferir pôr remarcar reagendar postergar prorrogar antecipar atrasar contar considerar virar alterar atualizar ajustar".split(" "));
/** O registro (em texto simples) é desse tipo de mudança? "Dividi" não se esconde atrás de um "passou para janeiro". */
function doMesmoTipo(verbo: string | undefined, registro: string): boolean {
  if (!verbo || MUDA_DE_LUGAR.has(verbo)) return !/^(?:anotad|apag)/.test(registro);
  if (ANOTA.test(verbo)) return /^(?:anotad|cadastr|guard|ganho|cri)/.test(registro);
  if (APAGA.test(verbo)) return /\b(?:apag|cancel|tir|encerr|desmarc)/.test(registro);
  if (MARCA.test(verbo)) return /\b(?:marc|pag|receb|agend|lembr|quit)/.test(registro);
  return registro.includes(fold(verbo).slice(0, 5));
}
/** Os meses e os números de uma frase: "dia 20 do mês que vem" e "20 de janeiro" dão no mesmo. */
function detalhes(t: string, hoje: string): string[] {
  const mes = hoje.slice(0, 7), f = fold(t).replace(/\b(?:(?:proximo|outro) mes|mes que vem)\b/g, fold(monthName(addMonths(mes, 1)))).replace(/\b(?:nest|dest|ess|ness|dess|est)e mes\b/g, fold(monthName(mes)));
  return f.replace(/(\d)\.(?=\d{3})/g, "$1").replace(/,00\b/g, "").match(/\b(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|\d+(?:,\d+)?)\b/g) ?? [];
}
const LISTAS = { setFontes: "fontes", setEmprestimos: "emprestimos", setCompromissos: "compromissos", setDividas: "dividas" } as const;
/** As coisas em que um registro mexeu: o resumo dele às vezes não diz o nome ("o que falta receber, para janeiro"), mas o que ele guardou para desfazer diz. */
function mexeuEm(a: Doc["actions"][number], d: Doc): string {
  const nomes = (a.undo ?? []).flatMap((u): (string | undefined)[] => {
    if ("row" in u) return ["conta" in u.row ? u.row.conta : u.row.descricao];
    if (u.op === "deleteBill") return [d.bills.find((x) => x.id === u.id)?.conta];
    if (u.op === "deleteIncome") return [d.incomes.find((x) => x.id === u.id)?.descricao];
    if (u.op === "deleteRecurring" || u.op === "setRecurringPaid") { const id = "id" in u ? u.id : u.recurringId; return [d.recurring.find((x) => x.id === id)?.conta]; }
    if (u.op === "setMetaAtual") return [d.metas.find((x) => x.id === u.id)?.nome];
    if (u.op in LISTAS && "value" in u) { const era = new Set(partesDe(u.value)); return partesDe(d[LISTAS[u.op as keyof typeof LISTAS]]).filter((x) => !era.has(x)); }
    return [];
  });
  return [a.summary, ...nomes.filter(Boolean)].join(" ");
}
/** Ele fala do que já fez hoje ("obrigada por passar a comissão", "já passei para janeiro"): a mesma coisa, o mesmo mês ou número, o mesmo tipo de mudança. */
function jaTinhaFeito(p: Promessa, texto: string, antes: Doc, nomes: readonly string[], hoje: string, quando = Date.now()): boolean {
  const naFala = nomesNaFrase(p.frase, nomes), citados = naFala.length ? naFala : nomesNaFrase(texto, nomes), pedido = pediuMudanca(texto, nomes);
  const daFala = detalhes(p.frase, hoje), ditos = daFala.length ? daFala : detalhes(texto, hoje);
  if (!citados.length || (pedido && !ditos.length)) return false;
  return antes.actions.some((a) => {
    if (a.undone || quando - Date.parse(a.createdAt) > UM_DIA_MS || !nomesNaFrase(mexeuEm(a, antes), citados).length) return false;
    const la = detalhes(a.summary, hoje), registro = fold(a.summary).replace(/^\W+/, "");
    return ditos.every((x) => la.includes(x)) && doMesmoTipo(p.verbo, registro) && doMesmoTipo(pedido?.verbo, registro);
  });
}

/** O que ele descreve já é assim nos dados dela ("a comissão entra em janeiro", e ela está lá): é verdade, não é promessa. O ganho fixo existe em todo mês, então o mês dele não prova nada. */
function jaEAssim(p: Promessa, texto: string, antes: Doc, nomes: readonly string[], hoje: string): boolean {
  const naFala = nomesNaFrase(p.frase, nomes), citados = naFala.length ? naFala : nomesNaFrase(texto, nomes), pedido = pediuMudanca(texto, nomes), daFala = detalhes(p.frase, hoje);
  // "Sim!" sozinho confirma o que ela disse
  const ditos = daFala.length || p.verbo ? daFala : detalhes(texto, hoje);
  if (!citados.length || !ditos.length || [p.verbo, pedido?.verbo].some((v) => v && !MUDA_DE_LUGAR.has(v))) return false;
  const mes = (k: string | null | undefined) => (k ? [fold(monthName(k))] : []), n = (v: number | null | undefined) => (v == null ? [] : [Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ",")]);
  const itens: [string, string[]][] = [
    ...antes.incomes.filter((x) => !x.auto).map((x): [string, string[]] => [x.descricao, [...(x.tipo === "Fixo" ? [] : mes(x.month)), ...n(x.dia), ...n(x.ganhoManual ?? x.valorSistema)]]),
    ...antes.recurring.map((x): [string, string[]] => [x.conta, [...n(x.dia), ...n(x.valor)]]),
    ...antes.metas.map((x): [string, string[]] => [x.nome, [...mes(x.prazo), ...n(x.alvo)]]),
  ];
  return itens.some(([nome, tem]) => nomesNaFrase(nome, citados).length > 0 && ditos.every((x) => tem.includes(x)));
}

// ───────── cada sinal ─────────

/** As falas do app para quando não entende (as únicas que ele escreve), e as de quem lê: "não entendi direito". */
const NAO_PEGOU = /\bnao (?:peguei|entendi|captei|compreendi)\b|\bentendi errado\b|\bcom outras palavras\b|\bme (?:diz|pergunta|manda|fala|explica) de (?:outro|um outro) jeito\b|\bainda nao sei responder\b|\bnao (?:consegui|deu para) (?:ler|entender)\b|\bfazer\? |\beu nao fiz\b/;
/** As duas respostas do app que não dizem nada do pedido: a verdade entra no lugar. */
const SEM_RESPOSTA = /^(?:essa eu nao peguei|nao peguei essa|essa eu ainda nao sei responder|ainda nao mexi em nada\. me diz com outras palavras)/;
/** Já contou a verdade, com as palavras dele. */
const DISSE_QUE_NAO = /\bnao (?:mexi|mudei|alterei|anotei|gravei|troquei|fiz|foi|deu|da|consegui|encontrei|achei|tem|existe|vejo)\b|\bsem mexer\b/;
const NAO_FAZ = /\b(?:nao (?:consigo|faco|tenho como|sei fazer|cuido|mexo)|(?:isso|essa|esse) (?:eu )?(?:ainda )?nao (?:da|faco|consigo)|(?:o )?(?:app|aplicativo) (?:ainda )?nao)\b/;

/** O app procurou, não achou e contou que não mexeu: "Não achei esse dinheiro… não mudei nada". */
const NAO_ACHOU = /\bnao (?:achei|encontrei)\b[\s\S]*\bnao (?:mudei|mexi|alterei)\b/;
/** "Não foi isso que eu falei", "você não entendeu nada", "tá errado isso aí", "quero falar com uma pessoa". */
const RECLAMA = /\bnao (?:foi|era|e) (?:nada )?(?:isso|disso)\b|\b(?:voce|vc|ce) (?:nao (?:me )?(?:entendeu|entende|(?:ta|esta) entendendo)|entendeu (?:tudo )?errado|errou)\b|\b(?:ta|esta|ficou|anotou)(?: tudo)? errad[oa]\b|\b(?:isso|voce|vc|app|aqui) nao (?:funciona|funcionou|serve)\b|\bfalar com (?:uma? |alguma )?(?:pessoa|humano|atendente|alguem|gente)\b/;
const CORRIGE = /^\W*(?:nao|errado|opa|ei)[ ,.!]+(?:(?:foi|foram|era|eram|sao)\b|eu (?:falei|disse)\b|quis dizer\b)/;
/** Logo depois de uma resposta do banqueiro. "Não, foi no débito" para uma pergunta dele é resposta, e não correção. */
export function reclamou(antes: Pick<Doc, "conversa">, texto: string, quando = Date.now()): boolean {
  const ultima = antes.conversa.at(-1), f = fold(texto);
  if (ultima?.de !== "banqueiro" || quando - Date.parse(ultima.at) > DESFEZ_MS) return false;
  return RECLAMA.test(f) || (CORRIGE.test(f) && !/\?[\s*_.]*$/.test(ultima.texto));
}

/** O que o app gravou há até 10 minutos saiu: pelo desfazer ou apagado. */
export function desfezHaPouco(antes: Doc, depois: Doc, quando = Date.now()): boolean {
  const novas = antes.actions.filter((a) => !a.undone && a.undo?.length && quando - Date.parse(a.createdAt) <= DESFEZ_MS);
  return novas.some((a) => depois.actions.find((x) => x.id === a.id)?.undone || a.undo!.some((u) =>
    (u.op === "deleteBill" && antes.bills.some((x) => x.id === u.id) && !depois.bills.some((x) => x.id === u.id))
    || (u.op === "deleteIncome" && antes.incomes.some((x) => x.id === u.id) && !depois.incomes.some((x) => x.id === u.id))
    || (u.op === "deleteRecurring" && antes.recurring.some((x) => x.id === u.id) && !depois.recurring.some((x) => x.id === u.id))));
}
/** O botão Desfazer e a lixeira, na tela do app. Contar nunca derruba o que ela já fez. */
export async function contarDesfeito(antes: Doc): Promise<void> {
  try { if (desfezHaPouco(antes, await readDoc())) await contarSinais(["desfez"]); } catch (e) { console.error("[escuta]", (e as Error)?.message); }
}

/** "Quero cortar meus gastos", "preciso diminuir a luz" pedem conselho tanto quanto pedem mudança: na dúvida, não conta. */
const SO_QUER = /^\W*(?:(?:oi|ola|bom dia|boa tarde|boa noite|eu|entao|mas|e)[ ,!.]+)*(?:quer(?:o|ia|emos)|precis(?:o|ava|amos)|gostaria|tenho (?:que|de)|pretendo|vou|to (?:querendo|precisando|tentando))\b/;
const semAspas = (t: string) => t.replace(/^Áudio: “([\s\S]*)”$/, "$1");
/** Mandou o mesmo pedido, com outras palavras, até 5 minutos depois de um que não gravou nada. A resposta a uma pergunta do app não é repetir. */
export function repetiuOPedido(antes: Pick<Doc, "conversa" | "actions">, texto: string, nomes: readonly string[], quando = Date.now()): boolean {
  const i = antes.conversa.findLastIndex((m) => m.de === "voce"), dela = antes.conversa[i];
  if (!dela || quando - Date.parse(dela.at) > REPETIU_MS) return false;
  const resposta = fold(antes.conversa.slice(i + 1).map((m) => m.texto).join("\n")), desde = Math.max(Date.parse(dela.at) - 60_000, i > 0 ? Date.parse(antes.conversa[i - 1].at) + 1 : 0);
  if (antes.actions.some((a) => Date.parse(a.createdAt) >= desde)) return false;
  const naoPegou = NAO_PEGOU.test(resposta), primeira = semAspas(dela.texto);
  if (/\?[\s*_.]*$/.test(resposta) && !naoPegou) return false;
  if (!naoPegou && (!(pediuMudanca(primeira, nomes) && pediuMudanca(texto, nomes)) || [primeira, texto].every((x) => SO_QUER.test(fold(x))))) return false;
  const a = tokens(primeira), b = tokens(texto), iguais = b.filter((x) => a.some((y) => x === y || (x.length > 4 && y.length > 4 && x.slice(0, 5) === y.slice(0, 5))));
  if (Math.min(a.length, b.length) < 2) return false;
  const citadas = nomesNaFrase(primeira, nomes.filter((x) => !DE_TODOS.includes(x)));
  return iguais.length >= Math.min(a.length, b.length) / 2 || nomesNaFrase(texto, citadas).length > 0;
}

// ───────── depois de cada mensagem ─────────

async function conferir(texto: string, opts: RunOpts, antes: Doc, o: Ouvido, r: RunResult): Promise<void> {
  if (opts.aproximacao || opts.intents) return;
  texto = texto.slice(0, 1_500);
  const hoje = opts.today ?? todayISO(), depois = await readDoc(), sinais = new Set<Sinal>(o.semCerebro ? ["sem_cerebro"] : []), escrita = !opts.anexo && !opts.extratoArquivo && !opts.botao;
  if (desfezHaPouco(antes, depois)) sinais.add("desfez");
  const mudou = oQueMudou(antes, depois), nomes = nomesDela(antes), dito = fold(r.reply);
  if (escrita) {
    // só com o verbo de fazer ("passei", "dividi"): "Combinado" e "Claro" também respondem comentário, e "está anotado" conta como é
    const falsas = o.cru ? promessasDe(o.cru, { mensagem: texto, nomes }).filter((p) => p.verbo && !/\b(?:esta|estao|ta|tao)\b/.test(fold(p.frase)) && !foiFeito(p, mudou, nomes) && !jaTinhaFeito(p, texto, antes, nomes, hoje) && !jaEAssim(p, texto, antes, nomes, hoje)) : [];
    if (falsas.length) sinais.add("prometeu");
    if (repetiuOPedido(antes, texto, nomes)) sinais.add("repetiu");
    if (reclamou(antes, texto)) sinais.add("reclamou");
  }
  if (!opts.botao && !sinais.has("prometeu")) {
    if (jaAvisou(r.reply) || NAO_FAZ.test(dito)) sinais.add("recusou");
    // pediu para mexer, e só teve conversa: nada foi feito, nem perguntado
    else if (NAO_PEGOU.test(dito) || (mudou.nada && NAO_ACHOU.test(dito)) || (escrita && mudou.nada && r.claude && !/\?/.test(r.reply) && r.intents.length > 0 && r.intents.every((i) => i.kind === "conversa" || i.kind === "desconhecido") && !SO_QUER.test(fold(texto)) && pedidoFirme(texto, nomes))) sinais.add("nao_entendeu");
  }
  await contarSinais(sinais, hoje);
}

/** A mensagem inteira, do começo ao fim: o que entrou, o que foi gravado e o que ela leu. */
export async function comEscuta(texto: string, opts: RunOpts, fn: () => Promise<RunResult>): Promise<RunResult> {
  if (agora.getStore()) return fn();
  const o: Ouvido = {};
  return agora.run(o, async () => {
    const antes = await readDoc(), r = await fn();
    // conferir nunca derruba uma resposta que já está pronta
    await conferir(texto, opts, antes, o, r).catch((e) => console.error("[escuta]", (e as Error)?.message));
    return r;
  });
}
