// Avisos para quem cuida do app (conta nova, pagamento): a notificação do celular de sempre e, junto, uma mensagem
// no WhatsApp. A do WhatsApp só sai quando não custa nada: a janela de 24 horas aberta e o mês abaixo da trava.
import { pushAll, type PushPayload } from "./push";
import { ADMIN, comUsuario } from "./store";
import { avisoNoZap } from "./zapAvisos";

export async function avisarDono(p: PushPayload): Promise<void> {
  await comUsuario(ADMIN, async () => {
    await pushAll(p);
    // fora da conversa do app: é um aviso de gestão, não uma anotação
    await avisoNoZap(`*${p.title}*\n${p.body}`, [], { naConversa: false });
  });
}
