import { handleCallback } from "@vercel/queue";
import { avisarNaHora, type PedidoDaFila } from "@/lib/naHora";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Quem chama é só a fila da Vercel (o vercel.json deixa esta rota fechada para fora). E, se alguém chegasse aqui, o máximo
 * que conseguiria é fazer sair na hora um aviso que já estava na hora: a pessoa e o texto vêm do banco, não do pedido.
 */
const daFila = handleCallback<PedidoDaFila>(
  async (pedido) => {
    console.log("[agenda] fila:", await avisarNaHora(pedido));
  },
  // três tentativas; depois disso, a rodada de hora em hora manda
  { visibilityTimeoutSeconds: 90, retry: (_e, m) => (m.deliveryCount >= 3 ? { acknowledge: true } : { afterSeconds: 60 }) },
);

export async function POST(req: Request) {
  return daFila(req);
}
