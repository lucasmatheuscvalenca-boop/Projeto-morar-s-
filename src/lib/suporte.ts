// Suporte: a pessoa escolhe o motivo, escreve, e o pedido chega na gestão com o último pagamento dela junto.
// Tudo fica no documento do administrador; cada pessoa só enxerga os pedidos dela.
import { randomBytes } from "node:crypto";
import { estornar } from "./asaas";
import { avisarSuporte } from "./avisarDono";
import { FRASE_DEVOLVER, type PedidoDoApp } from "./cancelarApp";
import { urlDoApp } from "./config";
import { addDays, diaComAno, diaLocal, todayISO } from "./dates";
import { money } from "./money";
import { semSegredos } from "./segredos";
import { ADMIN, mutateDe, readDocDe, type Doc, type Pedido } from "./store";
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
  return c ? { id: c.id, plano: c.plano, valor: c.valor, pagoEm: c.pagoEm! } : undefined;
}

/** O último pagamento da pessoa (para mostrar na tela do suporte). */
export async function pagamentoDe(uid: string): Promise<Pedido["pagamento"]> {
  return ultimoPagamento(await readDocDe(ADMIN), uid);
}

const limpo = (t: string) => t.replace(/\s+\n/g, "\n").trim().slice(0, MAX_TEXTO);
const hojeDe = (p: Pedido, uid: string, dia: string) => p.uid === uid ? p.msgs.filter((m) => m.de === "pessoa" && diaLocal(m.at) === dia).length : 0;

/** A pessoa abre um pedido (ou continua o que já está aberto pelo mesmo motivo). */
export async function abrirPedido(uid: string, motivo: Motivo, texto: string): Promise<{ id?: string; erro?: string; novo?: boolean }> {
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
    const aberto = todos.find((p) => p.uid === uid && p.motivo === motivo && p.estado !== "fechado");
    if (aberto) {
      aberto.msgs.push({ de: "pessoa", texto: t, at: agora });
      aberto.estado = "aberto";
      return { id: aberto.id, novo: false };
    }
    const id = randomBytes(8).toString("hex");
    todos.push({ id, uid, nome: u.nome, motivo, criadoEm: agora, estado: "aberto", pagamento: ultimoPagamento(d, uid), msgs: [{ de: "pessoa", texto: t, at: agora }] });
    // guarda os mais novos; os fechados mais antigos saem primeiro
    if (todos.length > MAX_PEDIDOS) d.suporte = [...todos.filter((p) => p.estado !== "fechado"), ...todos.filter((p) => p.estado === "fechado")].slice(0, MAX_PEDIDOS).sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : 1));
    return { id, novo: true };
  });
}

/**
 * "Quero cancelar minha assinatura" ou "quero meu dinheiro de volta", dito na conversa: o mesmo pedido da tela de
 * Suporte, com o mesmo aviso para quem cuida do app. Nada é cancelado nem devolvido sozinho. Devolve o que ela ouve.
 */
export async function pedirPelaConversa(uid: string, tipo: PedidoDoApp["tipo"], escreveu: string, hoje = todayISO()): Promise<string> {
  const admin = await readDocDe(ADMIN);
  const a = uid === ADMIN ? undefined : admin.usuarios?.find((u) => u.id === uid)?.acesso;
  const suporte = uid === ADMIN ? "" : "\nPara parar de usar ou apagar os seus dados, escreva no app em *⋯ → Suporte*.";
  if (!a || a.status === "cortesia")
    return `Você não paga nada pelo Meu Banqueiro: não há ${tipo === "cancelar" ? "assinatura para cancelar" : "pagamento para devolver"}.${suporte}\nSe era outra coisa, me diga o nome: *apaga a conta academia*, por exemplo.`;
  const pg = ultimoPagamento(admin, uid), pagoEm = pg?.pagoEm ?? a.pagoEm;
  const dia = (iso: string) => diaComAno(iso, hoje);
  if (tipo === "devolver" && !pagoEm)
    return "Não achei nenhum pagamento seu pelo Meu Banqueiro, então não há o que devolver.\nSe você pagou e não apareceu, escreva no app em *⋯ → Suporte*. Se o dinheiro é de uma compra, peça na loja e, quando ele voltar, mande *recebi 50 de estorno*.";
  const r = await abrirPedido(uid, tipo === "devolver" ? "devolver" : "outro", `${tipo === "devolver" ? "Quero meu dinheiro de volta" : "Quero cancelar a assinatura"}. Escrevi na conversa: ${semSegredos(escreveu)}`);
  if (r.erro || !r.id) return `${r.erro ?? "Não consegui mandar o seu pedido agora."} Você também pode escrever no app, em *⋯ → Suporte*.`;
  await avisarSuporte("Pedido de suporte", tipo === "devolver" ? ROTULO_MOTIVO.devolver : "Quer cancelar a assinatura", r.id);
  const usaAte = a.ate && a.ate >= hoje ? `Você continua usando até *${dia(a.ate)}*, o fim do período ${a.status === "teste" ? "grátis" : "pago"}.` : "";
  const naHora = a.assinatura ? `O seu plano renova sozinho. Para parar a renovação na hora, toque em *Cancelar a renovação automática* em ${urlDoApp()}/assinar` : "";
  const resposta = "A resposta chega no app, em *⋯ → Suporte*, em até 1 dia útil.";
  if (tipo === "cancelar")
    return [
      "Recebi o seu pedido para cancelar a assinatura. Não tem multa.",
      [usaAte, a.status === "teste" ? "Nada é cobrado." : a.assinatura ? "" : "O seu plano não renova sozinho."].filter(Boolean).join(" "),
      pagoEm && dentroDoPrazo(pagoEm, hoje) ? `Você está nos ${DIAS_PARA_DESISTIR} primeiros dias: se quiser o dinheiro de volta, mande *${FRASE_DEVOLVER}* até ${dia(addDays(pagoEm, DIAS_PARA_DESISTIR))}.` : "",
      naHora, resposta,
    ].filter(Boolean).join("\n");
  const qual = `${pg ? `os *${money(pg.valor)}* pagos` : "o que você pagou"} em ${dia(pagoEm!)}`;
  return [
    `Recebi o seu pedido para ter de volta ${qual}.`,
    dentroDoPrazo(pagoEm!, hoje)
      ? `Você está nos ${DIAS_PARA_DESISTIR} primeiros dias: o dinheiro volta, sem multa, pela mesma forma de pagamento. O app fica aberto até a devolução ser feita.`
      : `Os ${DIAS_PARA_DESISTIR} dias em que o dinheiro volta acabaram em ${dia(addDays(pagoEm!, DIAS_PARA_DESISTIR))}, então quem cuida do app vai olhar o seu caso. ${usaAte.replace("Você continua", "Para só cancelar, não tem multa: você continua")}`.trim(),
    naHora, resposta,
  ].filter(Boolean).join("\n");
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
