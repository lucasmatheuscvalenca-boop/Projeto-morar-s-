// Suporte: a pessoa escolhe o motivo, escreve, e o pedido chega na gestão com o último pagamento dela junto.
// Tudo fica no documento do administrador; cada pessoa só enxerga os pedidos dela.
import { randomBytes } from "node:crypto";
import { cancelarRenovacao, estornar } from "./asaas";
import { avisarSuporte } from "./avisarDono";
import { COMO_CANCELAR, FRASE_DEVOLVER, lerPedidoDoApp, NAO_APAGA, NAO_CANCELA, NO_SUPORTE, PERGUNTA_CANCELA, PERGUNTA_SE_APAGA, perguntaDeApagar, respostaAoApagar, respostaAoCancelar, SIM_APAGA, SIM_CANCELA, VALE_O_SIM, type PedidoDoApp } from "./cancelarApp";
import type { BotaoConversa } from "./cartaoConversa";
import { urlDoApp } from "./config";
import { addDays, diaComAno, diaLocal, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { money } from "./money";
import { pushAll } from "./push";
import { semSegredos } from "./segredos";
import { ADMIN, comUsuario, mutate, mutateDe, readDocDe, TESTE, type Acesso, type Doc, type Pedido, type Usuario } from "./store";
import { situacao } from "./acesso";

export type Motivo = Pedido["motivo"];
/** O que a pessoa pode escolher (a contestação só nasce do aviso do Asaas). */
export const MOTIVOS: { id: Exclude<Motivo, "contestacao">; rotulo: string }[] = [
  { id: "devolver", rotulo: "Quero meu dinheiro de volta" },
  { id: "cobranca", rotulo: "Fui cobrado errado" },
  { id: "nao_reconheco", rotulo: "Não reconheço uma cobrança" },
  { id: "duvida", rotulo: "Dúvida sobre como usar" },
  { id: "outro", rotulo: "Outra coisa" },
];
export const ROTULO_MOTIVO: Record<Motivo, string> = {
  devolver: "Quer o dinheiro de volta",
  cobranca: "Diz que foi cobrado errado",
  nao_reconheco: "Não reconhece uma cobrança",
  duvida: "Dúvida sobre como usar",
  outro: "Outro assunto",
  contestacao: "Contestou a cobrança no banco",
};
/** Prazo para desistir com o dinheiro de volta. */
export const DIAS_PARA_DESISTIR = 7;
const MAX_TEXTO = 1000;
const MAX_MSGS_DIA = 15;
const MAX_PEDIDOS = 300;

export const dentroDoPrazo = (pagoEm: string, hoje = todayISO()) => hoje <= addDays(pagoEm, DIAS_PARA_DESISTIR);

function ultimoPagamento(d: Doc, uid: string): Pedido["pagamento"] {
  const c = (d.venda?.cobrancas ?? []).filter((x) => x.uid === uid && x.pagoEm && !x.devolvidoEm).sort((a, b) => (a.pagoEm! < b.pagoEm! ? 1 : -1))[0];
  if (!c) return undefined;
  // a página que renova sozinha guarda a data do primeiro mês: o último pagamento é o da renovação, que fica no acesso
  const renovou = c.recorrente ? d.usuarios?.find((x) => x.id === uid)?.acesso?.pagoEm : undefined;
  return { id: c.id, plano: c.plano, valor: c.valor, pagoEm: renovou && renovou > c.pagoEm! ? renovou : c.pagoEm! };
}

/** O último pagamento da pessoa (para mostrar na tela do suporte). */
export async function pagamentoDe(uid: string): Promise<Pedido["pagamento"]> {
  return ultimoPagamento(await readDocDe(ADMIN), uid);
}

const QUER_APAGAR = "Quer apagar a conta e os dados";
/** O que o aviso diz a quem cuida do app: "Outro assunto" não conta que é um pedido para apagar a conta. Sem motivo, ela escreveu num pedido aberto. */
export function assuntoDoPedido(texto: string, motivo?: Motivo): string {
  const rotulo = motivo ? ROTULO_MOTIVO[motivo] : "Alguém respondeu a um pedido aberto.";
  if (!texto.split(/[.!?\n]+/).some((p) => lerPedidoDoApp(p)?.tipo === "apagar")) return rotulo;
  return motivo && motivo !== "outro" ? `${rotulo}. ${QUER_APAGAR}` : QUER_APAGAR;
}

const limpo = (t: string) => t.replace(/\s+\n/g, "\n").trim().slice(0, MAX_TEXTO);
const hojeDe = (p: Pedido, uid: string, dia: string) => p.uid === uid ? p.msgs.filter((m) => m.de === "pessoa" && diaLocal(m.at) === dia).length : 0;

/**
 * A pessoa abre um pedido (ou continua o que já está aberto pelo mesmo motivo). `assinatura`: o cancelamento que não deu
 * para confirmar; ele se fecha sozinho, então não se mistura com outro assunto.
 */
export async function abrirPedido(uid: string, motivo: Motivo, texto: string, assinatura?: string): Promise<{ id?: string; erro?: string; novo?: boolean }> {
  const t = limpo(texto);
  if (uid === ADMIN) return { erro: "Entre de novo." };
  if (!MOTIVOS.some((m) => m.id === motivo)) return { erro: "Escolha um motivo." };
  if (t.length < 3) return { erro: "Conte em poucas palavras o que aconteceu." };
  const agora = new Date().toISOString();
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === uid);
    if (!u) return { erro: "Entre de novo." };
    const todos = (d.suporte ??= []);
    if (todos.reduce((n, p) => n + hojeDe(p, uid, diaLocal(agora)), 0) >= MAX_MSGS_DIA) return { erro: "Você já mandou muitas mensagens hoje. A gente responde as que chegaram." };
    const aberto = todos.find((p) => p.uid === uid && p.motivo === motivo && p.estado !== "fechado" && p.assinatura === assinatura);
    if (aberto) {
      aberto.msgs.push({ de: "pessoa", texto: t, at: agora });
      aberto.estado = "aberto";
      return { id: aberto.id, novo: false };
    }
    const id = randomBytes(8).toString("hex");
    todos.push({ id, uid, nome: u.nome, motivo, criadoEm: agora, estado: "aberto", pagamento: ultimoPagamento(d, uid), ...(assinatura ? { assinatura } : {}), msgs: [{ de: "pessoa", texto: t, at: agora }] });
    // guarda os mais novos; os fechados mais antigos saem primeiro
    if (todos.length > MAX_PEDIDOS) d.suporte = [...todos.filter((p) => p.estado !== "fechado"), ...todos.filter((p) => p.estado === "fechado")].slice(0, MAX_PEDIDOS).sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : 1));
    return { id, novo: true };
  });
}

const RESPOSTA = `A resposta chega no app em até 1 dia útil: ${NO_SUPORTE}.`;
/** Quem está com o acesso parado não abre o menu do app: a resposta vai com o endereço. */
const respostaPara = (u: Pick<Usuario, "acesso"> | undefined, hoje: string) => (u && situacao(u, hoje) !== "liberado" ? `A resposta chega em até 1 dia útil, em ${urlDoApp()}/suporte` : RESPOSTA);

/** "Você continua usando até…", ou o dia em que o período acabou (na tolerância). */
function ateQuando(a: Acesso, hoje: string): string {
  if (!a.ate) return "";
  return a.ate >= hoje ? `Você continua usando até *${diaComAno(a.ate, hoje)}*, o fim do período ${a.status === "teste" ? "grátis" : "pago"}.` : `O seu período acabou em ${diaComAno(a.ate, hoje)}.`;
}

/** `pergunta`: espera o "sim" dela, e diz de qual assinatura é (doCancelar, em commands.ts, guarda com a hora). */
export interface RespostaDoPedido { texto: string; botoes?: BotaoConversa[]; pergunta?: string }
const BOTOES_DO_CANCELAR: BotaoConversa[] = [{ texto: SIM_CANCELA, titulo: "Sim, cancelar" }, { texto: NAO_CANCELA, titulo: "Manter como está" }];
const perguntar = (texto: string, assinatura: string): RespostaDoPedido => ({ texto, botoes: BOTOES_DO_CANCELAR, pergunta: assinatura });

const NAO_SAI: RespostaDoPedido = { texto: "A sua conta é a que cuida do app, então ela não sai por aqui." };
/** No modo teste do WhatsApp, a conta de mentira não tem assinatura nem Suporte. */
const NAO_NO_TESTE: RespostaDoPedido = { texto: "Assinatura, devolução e apagar a conta não funcionam no teste. Na sua conta de verdade, nada mudou." };
/** "Você quer apagar a sua conta?": quem leu disse que apagou, e ela não tinha pedido com todas as letras. */
export const perguntarSeApaga = (uid: string): RespostaDoPedido => (uid === ADMIN ? NAO_SAI : uid === TESTE ? NAO_NO_TESTE : { texto: PERGUNTA_SE_APAGA, botoes: [{ texto: SIM_APAGA, titulo: "Sim" }, { texto: NAO_APAGA, titulo: "Não" }] });

/**
 * As linhas da resposta e, nos 7 dias, o botão do dinheiro de volta. Os Termos prometem: "quem paga pela internet pode
 * desistir em até 7 dias". Eles não separam a primeira compra da renovação, então conta do último pagamento, que é a
 * leitura melhor para a pessoa.
 */
function comDevolucao(linhas: string[], pagoEm: string | undefined, hoje: string): RespostaDoPedido {
  const pode = pagoEm && dentroDoPrazo(pagoEm, hoje) ? `Se preferir o dinheiro de volta, dá para pedir até ${diaComAno(addDays(pagoEm, DIAS_PARA_DESISTIR), hoje)}.` : "";
  return { texto: [...linhas, pode].filter(Boolean).join("\n"), ...(pode ? { botoes: [{ texto: FRASE_DEVOLVER, titulo: "Quero o dinheiro de volta", curto: "Dinheiro de volta" }] } : {}) };
}

/**
 * "Quero cancelar minha assinatura", "quero meu dinheiro de volta" ou "excluir minha conta", dito na conversa. Cancelar:
 * quem renova sozinho ouve a pergunta, e só o "sim" a ela cancela (confirmarCancelamento). Os outros dois viram um pedido
 * no Suporte, com o aviso para quem cuida do app: nada é devolvido nem apagado sozinho.
 */
export async function pedirPelaConversa(uid: string, tipo: PedidoDoApp["tipo"], escreveu: string, hoje = todayISO()): Promise<RespostaDoPedido> {
  if (uid === TESTE) return NAO_NO_TESTE;
  const admin = await readDocDe(ADMIN);
  const eu = uid === ADMIN ? undefined : admin.usuarios?.find((u) => u.id === uid), a = eu?.acesso, resposta = respostaPara(eu, hoje);
  const pedir = async (motivo: Motivo, texto: string, titulo: string) => {
    const r = await abrirPedido(uid, motivo, `${texto} Escrevi na conversa: ${semSegredos(escreveu)}`);
    if (r.erro || !r.id) return { texto: `${r.erro ?? "Não consegui mandar o seu pedido agora."} Você também pode escrever no app: ${NO_SUPORTE}.` };
    await avisarSuporte("Pedido de suporte", titulo, r.id);
    return null;
  };
  if (tipo === "apagar") {
    if (uid === ADMIN) return NAO_SAI;
    const naoFoi = await pedir("outro", "Quero apagar a minha conta e os meus dados.", QUER_APAGAR);
    return naoFoi ?? {
      texto: `Recebi o seu pedido para apagar a sua conta do Meu Banqueiro, com tudo o que está anotado nela. Quem apaga é uma pessoa.\n${resposta}\n${a?.assinatura ? "Se é só para parar de pagar, toque embaixo: a conta e os dados ficam." : "Se era uma conta do mês, me diga o nome: *apaga a conta academia*, por exemplo."}`,
      ...(a?.assinatura ? { botoes: [COMO_CANCELAR.botoes[0]] } : {}),
    };
  }
  const suporte = uid === ADMIN ? "" : "\nPara apagar a sua conta e os seus dados, mande *excluir minha conta*.";
  if (!a || a.status === "cortesia")
    return { texto: `Você não paga nada pelo Meu Banqueiro: não há ${tipo === "cancelar" ? "assinatura para cancelar" : "pagamento para devolver"}.${suporte}\nSe era outra coisa, me diga o nome: *apaga a conta academia*, por exemplo.` };
  const pg = ultimoPagamento(admin, uid), pagoEm = pg?.pagoEm ?? a.pagoEm;
  if (tipo === "cancelar") {
    if (a.assinatura) return perguntar(`Cancelo a sua assinatura do Meu Banqueiro? Não tem multa, e nada mais é cobrado.\n${ateQuando(a, hoje)}`.trim(), a.assinatura.id);
    return comDevolucao([a.status === "teste" ? "Nos dias grátis nada é cobrado, então não há o que cancelar." : a.cancelou ? "A sua assinatura já está cancelada: nada mais é cobrado." : "O seu plano não renova sozinho, então não há o que cancelar: nada mais é cobrado.", ateQuando(a, hoje)], pagoEm, hoje);
  }
  if (!pagoEm)
    return { texto: `Não achei nenhum pagamento seu pelo Meu Banqueiro, então não há o que devolver.\nSe você pagou e não apareceu, escreva no app: ${NO_SUPORTE}. Se o dinheiro é de uma compra, peça na loja e, quando ele voltar, mande *recebi 50 de estorno*.` };
  const naoFoi = await pedir("devolver", "Quero meu dinheiro de volta.", ROTULO_MOTIVO.devolver);
  if (naoFoi) return naoFoi;
  const qual = `${pg ? `os *${money(pg.valor)}* pagos` : "o que você pagou"} em ${diaComAno(pagoEm, hoje)}`, prazo = diaComAno(addDays(pagoEm, DIAS_PARA_DESISTIR), hoje);
  return { texto: [
    `Recebi o seu pedido para ter de volta ${qual}.`,
    dentroDoPrazo(pagoEm, hoje)
      ? `Quem paga pela internet pode desistir em até ${DIAS_PARA_DESISTIR} dias, e o seu prazo vai até ${prazo}: o dinheiro volta, sem multa, pela mesma forma de pagamento. O app fica aberto até a devolução ser feita.`
      : `Os ${DIAS_PARA_DESISTIR} dias em que o dinheiro volta acabaram em ${prazo}, então quem cuida do app vai olhar o seu caso. ${a.ate && a.ate >= hoje ? ateQuando(a, hoje).replace("Você continua", "Para só cancelar, não tem multa: você continua") : ""}`.trim(),
    a.assinatura ? "A sua assinatura ainda renova sozinha. Para cancelar agora, toque embaixo." : "", resposta,
  ].filter(Boolean).join("\n"), ...(a.assinatura ? { botoes: [COMO_CANCELAR.botoes[0]] } : {}) };
}

/** Para a renovação no Asaas e conta a quem cuida do app: o botão de /assinar e o "sim" na conversa usam esta. */
export async function pararRenovacao(uid: string): Promise<{ ok: true } | { erro: string }> {
  // cancelou lá e a gravação daqui falhou: ninguém sabe ao certo, e tentar de novo resolve (o Asaas responde que ela não existe mais)
  const r = await cancelarRenovacao(uid).catch((e) => { void registrarErro("asaas: cancelar a renovação", e); return { erro: "Não deu para cancelar agora. Tente de novo em instantes." }; });
  if ("erro" in r) return r;
  await comUsuario(ADMIN, () => pushAll({ title: "Renovação cancelada", body: `${r.nome.split(" ")[0]} cancelou a renovação automática. O acesso segue até o fim do que já foi pago.`, url: "/gestao", tag: "assinatura" })).catch(() => {});
  return { ok: true };
}

const VALE_O_BOTAO = 24 * 3600_000;
const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * A resposta dela a "Você quer apagar a sua conta?" (`respostaAoApagar` já disse que é uma). Como no cancelamento, o "sim"
 * escrito vale por 15 minutos e se o app não falou de outra coisa depois; fora disso, pergunta de novo.
 */
export async function confirmarApagar(uid: string, texto: string, doc: Pick<Doc, "conversa">, quando: Date, hoje = todayISO()): Promise<RespostaDoPedido> {
  if (respostaAoApagar(texto, doc.conversa) !== "sim") return { texto: "Tudo bem, não apaguei nada: a sua conta e os seus dados continuam.\nSe era só o que você acabou de anotar, mande *desfazer*." };
  const p = perguntaDeApagar(doc.conversa), disseEm = (await readDocDe(ADMIN)).usuarios?.find((x) => x.id === uid)?.disseEm ?? "";
  if (!igual(texto, SIM_APAGA) && !(p && quando.getTime() - Date.parse(p.at) <= VALE_O_SIM && !(disseEm > p.at))) return perguntarSeApaga(uid);
  // quem cuida do app lê o que ela pediu, e não só o "sim"
  const antes = p ? doc.conversa.filter((m) => m.de === "voce").at(-1)?.texto : undefined;
  return pedirPelaConversa(uid, "apagar", antes ? `${antes.slice(0, 600)} (o app perguntou se era para apagar a conta, e respondi que sim)` : texto, hoje);
}

/**
 * A resposta dela a "Cancelo a sua assinatura?". Só quem chama com o que ela mesma escreveu ou tocou pode usar isto (nunca
 * com a frase que o cérebro escolheu). O "sim" escrito cancela se a pergunta foi a última coisa que o app disse a ela, na
 * conversa, no WhatsApp (whatsapp.ts) ou no aviso do aparelho (push.ts), e há no máximo 15 minutos; o botão diz tudo, e vale
 * por um dia, para a assinatura daquela pergunta. Fora disso, pergunta de novo. Null: não é resposta a isto.
 */
export async function confirmarCancelamento(uid: string, texto: string, doc: Pick<Doc, "cancelaRenovacao" | "conversa" | "esperando" | "listaPendente">, quando: Date, hoje = todayISO()): Promise<RespostaDoPedido | null> {
  const p = doc.cancelaRenovacao, lido = respostaAoCancelar(texto), passou = quando.getTime() + 1000 - Date.parse(p?.em ?? "");
  // sem a pergunta em aberto (ou a mensagem saiu antes de ela chegar), nenhum "sim" cancela
  if (!p || !lido || !(passou >= 0 && passou < VALE_O_BOTAO)) return null;
  const ult = doc.conversa[doc.conversa.length - 1], fala = ult?.de === "banqueiro" ? ult.texto : "";
  const botao = igual(texto, SIM_CANCELA) || igual(texto, NAO_CANCELA), naTela = PERGUNTA_CANCELA.test(fala), cedo = passou <= VALE_O_SIM;
  // a conversa seguiu e o app perguntou outra coisa: a resposta é daquela
  if (!botao && !naTela && !(lido === "sim" && cedo && !doc.esperando && !doc.listaPendente && !ult?.cartoes?.botoes?.length && !/\?/.test(fala.replace("Errou?", "")))) return null;
  const admin = await readDocDe(ADMIN), u = admin.usuarios?.find((x) => x.id === uid), a = u?.acesso, sub = a?.assinatura?.id;
  const agora = botao || (naTela && cedo && !((u?.disseEm ?? "") > p.em));
  if (lido === "duvida" && !agora) return null;
  if (sub && (lido === "duvida" || (lido === "sim" && !(agora && sub === p.assinatura)))) return perguntar("Só para eu não errar: cancelo a sua assinatura do Meu Banqueiro? Toque em um dos botões ou responda *sim* ou *não*.", sub);
  // a pergunta vale uma resposta só (dois toques seguidos não pedem duas vezes)
  const minha = await mutate((d) => { const vale = d.cancelaRenovacao?.em === p.em; delete d.cancelaRenovacao; return vale; });
  if (!minha) return null;
  // já cancelou pela tela enquanto a pergunta esperava
  if (!a || !sub) return pedirPelaConversa(uid, "cancelar", texto, hoje);
  if (lido === "nao") return { texto: "Tudo bem, não mudei nada: a sua assinatura continua." };
  if ("ok" in (await pararRenovacao(uid))) return comDevolucao(["Pronto, cancelei a sua assinatura. Nada mais é cobrado.", ateQuando(a, hoje)], ultimoPagamento(admin, uid)?.pagoEm ?? a.pagoEm, hoje);
  // o Asaas demorou, recusou, ou cancelou e a gravação daqui falhou: não dá para saber, então não diz nem que sim nem que não
  const r = await abrirPedido(uid, "outro", "Quero cancelar a minha assinatura. Confirmei na conversa, e o app não conseguiu confirmar o cancelamento.", sub).catch(() => ({ id: undefined }));
  if (r.id) await avisarSuporte("Pedido de suporte", "Quer cancelar a assinatura, e o app não conseguiu confirmar. Confira no Asaas.", r.id);
  return { texto: `Não consegui confirmar o cancelamento agora. Abra ${urlDoApp()}/assinar: se a assinatura ainda aparecer, toque em *Cancelar a renovação automática*.\n${r.id ? `Também passei o seu pedido para uma pessoa conferir. ${RESPOSTA}` : `Se não der, escreva no app: ${NO_SUPORTE}.`}` };
}

/** A pessoa escreve mais num pedido dela. */
export async function escreverNoPedido(uid: string, id: string, texto: string): Promise<{ erro?: string }> {
  const t = limpo(texto);
  if (t.length < 1) return { erro: "Escreva a mensagem." };
  const agora = new Date().toISOString();
  return mutateDe(ADMIN, (d) => {
    const todos = d.suporte ?? [];
    const p = todos.find((x) => x.id === id && x.uid === uid);
    if (!p) return { erro: "Não achei esse pedido." };
    if (todos.reduce((n, x) => n + hojeDe(x, uid, diaLocal(agora)), 0) >= MAX_MSGS_DIA) return { erro: "Você já mandou muitas mensagens hoje. A gente responde as que chegaram." };
    p.msgs.push({ de: "pessoa", texto: t, at: agora });
    p.estado = "aberto";
    // ela contou mais alguma coisa: agora quem fecha é uma pessoa
    delete p.assinatura;
    return {};
  });
}

/** Os pedidos de uma pessoa (os mais novos primeiro). */
export async function pedidosDe(uid: string): Promise<Pedido[]> {
  return ((await readDocDe(ADMIN)).suporte ?? []).filter((p) => p.uid === uid && p.motivo !== "contestacao").reverse();
}

/** A pessoa abriu a tela: as respostas deixam de ser novidade. */
export async function marcarLido(uid: string): Promise<void> {
  const tem = ((await readDocDe(ADMIN)).suporte ?? []).some((p) => p.uid === uid && p.novoParaPessoa);
  if (tem) await mutateDe(ADMIN, (d) => { for (const p of d.suporte ?? []) if (p.uid === uid) delete p.novoParaPessoa; });
}

export const temRespostaNova = (d: Doc, uid: string) => (d.suporte ?? []).some((p) => p.uid === uid && p.novoParaPessoa && p.motivo !== "contestacao");
/** Os pedidos que esperam uma ação de quem cuida do app. */
export const pedidosAbertos = (d: Doc) => (d.suporte ?? []).filter((p) => p.estado === "aberto");

// ───────── o que quem cuida do app faz ─────────

export async function responderPedido(id: string, texto: string): Promise<{ uid?: string; erro?: string }> {
  const t = limpo(texto);
  if (!t) return { erro: "Escreva a resposta." };
  return mutateDe(ADMIN, (d) => {
    const p = d.suporte?.find((x) => x.id === id);
    if (!p) return { erro: "Não achei esse pedido." };
    p.msgs.push({ de: "equipe", texto: t, at: new Date().toISOString() });
    p.estado = "respondido";
    p.novoParaPessoa = true;
    return { uid: p.uid };
  });
}

export async function fecharPedido(id: string): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    const p = d.suporte?.find((x) => x.id === id);
    if (p) p.estado = "fechado";
  });
}

/** Devolve o dinheiro do pagamento que veio com o pedido e avisa a pessoa dentro do pedido. */
export async function devolverPedido(id: string, hoje = todayISO()): Promise<{ uid?: string; valor?: number; erro?: string; aviso?: string }> {
  const p = ((await readDocDe(ADMIN)).suporte ?? []).find((x) => x.id === id);
  if (!p?.pagamento) return { erro: "Esse pedido não tem pagamento para devolver." };
  if (p.devolvido) return { erro: "Esse pagamento já foi devolvido." };
  const r = await estornar(p.pagamento.id, `Devolução pedida no suporte (${ROTULO_MOTIVO[p.motivo]})`, hoje);
  if ("erro" in r) return { erro: r.erro };
  const valor = r.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  await mutateDe(ADMIN, (d) => {
    const x = d.suporte?.find((y) => y.id === id);
    if (!x) return;
    x.devolvido = { em: hoje, valor: r.valor };
    x.msgs.push({ de: "sistema", texto: `Devolvemos ${valor}. O dinheiro volta pela mesma forma de pagamento: no Pix costuma cair no mesmo dia; no cartão, aparece na fatura conforme o banco.`, at: new Date().toISOString() });
    x.estado = "respondido";
    x.novoParaPessoa = true;
  });
  return { uid: p.uid, valor: r.valor, ...(r.aviso ? { aviso: r.aviso } : {}) };
}

/** O Asaas avisou de uma contestação no banco: vira um pedido na gestão (um por cobrança). */
export async function anotarContestacao(checkoutId: string): Promise<{ nome: string; id: string } | null> {
  return mutateDe(ADMIN, (d) => {
    const c = d.venda?.cobrancas?.find((x) => x.id === checkoutId);
    const u = c && d.usuarios?.find((x) => x.id === c.uid);
    if (!c || !u) return null;
    const todos = (d.suporte ??= []);
    if (todos.some((p) => p.motivo === "contestacao" && p.pagamento?.id === checkoutId)) return null;
    const id = randomBytes(8).toString("hex");
    const agora = new Date().toISOString();
    todos.push({ id, uid: u.id, nome: u.nome, motivo: "contestacao", criadoEm: agora, estado: "aberto", pagamento: { id: c.id, plano: c.plano, valor: c.valor, pagoEm: c.pagoEm ?? agora.slice(0, 10) }, msgs: [{ de: "sistema", texto: "O Asaas avisou que esta cobrança foi contestada no banco ou no cartão. Veja os detalhes e o prazo no painel do Asaas.", at: agora }] });
    return { nome: u.nome, id };
  });
}

/** Tudo o que espera por quem cuida do app: pedidos de suporte, quem aguarda liberação, quem está atrasado e quem criou a conta e não pagou. */
export function precisaDeVoce(d: Doc, hoje: string = todayISO()): number {
  const vivas = (d.usuarios ?? []).filter((u) => u.ativo && u.acesso);
  const parados = vivas.filter((u) => u.acesso!.status === "pagar" || u.acesso!.status === "aguardando" || situacao(u, hoje) === "vencido");
  return pedidosAbertos(d).length + parados.length;
}
