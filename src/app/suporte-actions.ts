"use server";
// Suporte (a pessoa pede, quem cuida do app responde ou devolve o dinheiro) e o passo a passo da primeira entrada.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { registrarErro } from "@/lib/erros";
import { pushAll } from "@/lib/push";
import { ADMIN, BLOQUEADO, comUsuario, exigirAdmin, mutate, usuarioAtual } from "@/lib/store";
import { abrirPedido, devolverPedido, escreverNoPedido, fecharPedido, responderPedido, ROTULO_MOTIVO, type Motivo } from "@/lib/suporte";
import { todayISO } from "@/lib/dates";
import { avisoNoZap } from "@/lib/zapAvisos";
import { avisoPng } from "@/lib/cartaoZap";

/** Avisa quem cuida do app: notificação nos aparelhos e, só quando não custa nada (conversa aberta nas últimas 24 horas), também no WhatsApp. */
async function avisarEquipe(titulo: string, corpo: string, id: string) {
  await comUsuario(ADMIN, async () => {
    await pushAll({ title: titulo, body: corpo, url: `/gestao/suporte/${id}`, tag: `suporte-${id}` });
    const texto = `*${titulo}*\n${corpo}\nAbra a Gestão no app para responder.`;
    await avisoNoZap(titulo, [], { naConversa: false, imagem: () => avisoPng({ tag: "SUPORTE", titulo, corpo: `${corpo} Abra a Gestão no app para responder.` }), semImagem: texto });
  }).catch((e) => registrarErro("suporte: avisar", e));
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const done = () => revalidatePath("/", "layout");
type Estado = { erro?: string; msg?: string } | undefined;

async function pessoa(): Promise<string> {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO || uid === ADMIN) redirect("/");
  return uid;
}

/** A pessoa manda o pedido: escolhe o motivo e escreve. Quem cuida do app recebe um aviso no celular. */
export async function abrirPedidoAction(_: Estado, f: FormData): Promise<Estado> {
  const uid = await pessoa();
  const motivo = str(f, "motivo") as Motivo;
  const r = await abrirPedido(uid, motivo, str(f, "texto"));
  if (r.erro || !r.id) return { erro: r.erro ?? "Não consegui enviar. Tente de novo." };
  await avisarEquipe("Pedido de suporte", ROTULO_MOTIVO[motivo] ?? "Mensagem nova no suporte.", r.id);
  done();
  return { msg: "Recebemos. A resposta chega aqui e você recebe um aviso." };
}

export async function escreverPedidoAction(_: Estado, f: FormData): Promise<Estado> {
  const uid = await pessoa();
  const id = str(f, "id");
  const r = await escreverNoPedido(uid, id, str(f, "texto"));
  if (r.erro) return { erro: r.erro };
  await avisarEquipe("Mensagem nova no suporte", "Alguém respondeu a um pedido aberto.", id);
  done();
  return {};
}

// ───────── quem cuida do app ─────────

export async function responderPedidoAction(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdmin();
  const r = await responderPedido(str(f, "id"), str(f, "texto"));
  if (r.erro || !r.uid) return { erro: r.erro };
  await comUsuario(r.uid, () => pushAll({ title: "O suporte respondeu", body: "Toque para ler a resposta.", url: "/suporte", tag: "suporte" })).catch((e) => registrarErro("suporte: avisar a pessoa", e));
  done();
  return { msg: "Resposta enviada." };
}

export async function devolverPedidoAction(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdmin();
  if (str(f, "confirma").toUpperCase() !== "DEVOLVER") return { erro: "Para devolver, digite DEVOLVER." };
  const r = await devolverPedido(str(f, "id"));
  if (r.erro || !r.uid) return { erro: r.erro };
  await comUsuario(r.uid, () => pushAll({ title: "Dinheiro devolvido", body: "Fizemos a devolução do seu pagamento. Toque para ver.", url: "/suporte", tag: "suporte" })).catch((e) => registrarErro("suporte: avisar a pessoa", e));
  done();
  if (r.aviso) {
    await registrarErro("asaas: devolução sem cancelar a assinatura", new Error(r.aviso));
    return { erro: r.aviso };
  }
  return { msg: "Devolução feita no Asaas. A pessoa foi avisada e o acesso dela foi ajustado." };
}

export async function fecharPedidoAction(f: FormData) {
  await exigirAdmin();
  await fecharPedido(str(f, "id"));
  done();
  redirect("/gestao");
}

/** A pessoa viu (ou pulou) o passo a passo: não aparece sozinho de novo. */
export async function passeioVistoAction() {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return;
  await mutate((d) => { d.passeioEm ??= todayISO(); });
}
