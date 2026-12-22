import { NextResponse, type NextRequest } from "next/server";
import { depoisDaAproximacao } from "@/lib/aproximacao";
import { contarUsoDoAtalho, donoDoToken, valorDoAtalho } from "@/lib/atalho";
import { runText } from "@/lib/commands";
import { money } from "@/lib/money";
import { acessoAberto } from "@/lib/acesso";
import { comUsuario, mutate } from "@/lib/store";
import { todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

/**
 * A automação do iPhone (Carteira) chama aqui a cada pagamento por aproximação:
 * POST com "Authorization: Bearer <link pessoal>" e JSON { valor, lugar, cartao }.
 * Responde um texto curto, que a automação mostra como notificação.
 */
export async function POST(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "") || req.nextUrl.searchParams.get("t") || "";
  const uid = token ? await donoDoToken(token) : null;
  if (!uid) return new NextResponse("Link inválido. Gere um novo em Ajustes → Pagamento por aproximação.", { status: 401 });
  if (!(await acessoAberto(uid))) return new NextResponse("Seu acesso venceu, então não anotei. Abra o Meu Banqueiro para renovar.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  let corpo: Record<string, unknown> = {};
  try {
    const tipo = req.headers.get("content-type") ?? "";
    corpo = tipo.includes("json") ? await req.json() : Object.fromEntries((await req.formData()).entries());
  } catch {
    corpo = {};
  }
  const valor = valorDoAtalho(corpo.valor ?? corpo.quantia ?? corpo.amount);
  const lugar = String(corpo.lugar ?? corpo.comerciante ?? corpo.merchant ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || "Pagamento por aproximação";
  const cartao = String(corpo.cartao ?? corpo.card ?? "").toLowerCase();
  if (!valor) return new NextResponse("Não veio o valor. Confira a automação.", { status: 400 });
  const r = await comUsuario(uid, async () => {
    // limite simples: 60 por dia (o dia daqui, não o de Londres: antes virava às 21h), para um link vazado não lotar a conta
    const hoje = todayISO();
    const n = await mutate((d) => contarUsoDoAtalho(d, hoje));
    if (n > 60) return null;
    const credito = /cr[eé]dito|credit/.test(cartao);
    const texto = `gastei ${String(valor).replace(".", ",")} no ${lugar}${credito ? " no cartão" : ""}`;
    const res = await runText(texto, { source: "app", rotulo: `Pagamento por aproximação: ${lugar} ${money(valor)}`, aproximacao: true });
    // confirma: no WhatsApp com botões quando não custa nada (janela de 24 horas aberta); senão, pela notificação
    const nada = { billId: null, whatsapp: false };
    const conf = res.changed ? await depoisDaAproximacao(uid, valor, lugar).catch(() => nada) : nada;
    return { res, conf };
  });
  if (!r) return new NextResponse("Muitos pagamentos hoje por este link.", { status: 429 });
  const linha = r.res.reply.split("\n").filter(Boolean)[0]?.replace(/[*_]/g, "") ?? "Anotado.";
  const depois = r.conf.whatsapp ? " Confirme no WhatsApp." : r.conf.billId != null ? " Errado? Mande corrigir na conversa." : "";
  return new NextResponse(`Anotado no Meu Banqueiro: ${linha}${depois}`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
