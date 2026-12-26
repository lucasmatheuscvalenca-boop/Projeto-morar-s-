// Avisos para quem cuida do app (conta nova, pagamento): a notificação do celular de sempre e, junto, uma mensagem
// no WhatsApp. A do WhatsApp só sai quando não custa nada: a janela de 24 horas aberta e o mês abaixo da trava.
import { registrarErro } from "./erros";
import { pushAll, type PushPayload } from "./push";
import { ADMIN, comUsuario } from "./store";
import { avisoNoZap } from "./zapAvisos";
import { avisoPng } from "./cartaoZap";

export async function avisarDono(p: PushPayload): Promise<void> {
  await comUsuario(ADMIN, async () => {
    await pushAll(p);
    // fora da conversa do app: é um aviso de gestão, não uma anotação
    await avisoNoZap(p.title, [], { naConversa: false, imagem: () => avisoPng({ tag: "GESTÃO", titulo: p.title, corpo: p.body }), semImagem: `*${p.title}*\n${p.body}` });
  });
}

/** Um pedido chegou no Suporte (pela tela ou pela conversa): a notificação abre o pedido na Gestão. */
export async function avisarSuporte(titulo: string, corpo: string, id: string): Promise<void> {
  await comUsuario(ADMIN, async () => {
    await pushAll({ title: titulo, body: corpo, url: `/gestao/suporte/${id}`, tag: `suporte-${id}` });
    const texto = `*${titulo}*\n${corpo}\nAbra a Gestão no app para responder.`;
    await avisoNoZap(titulo, [], { naConversa: false, imagem: () => avisoPng({ tag: "SUPORTE", titulo, corpo: `${corpo} Abra a Gestão no app para responder.` }), semImagem: texto });
  }).catch((e) => registrarErro("suporte: avisar", e));
}
