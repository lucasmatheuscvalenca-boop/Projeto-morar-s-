import { NextResponse, type NextRequest } from "next/server";
import { donoDoToken, valorDoAtalho } from "@/lib/atalho";
import { runText } from "@/lib/commands";
import { money } from "@/lib/money";
import { comUsuario, mutate } from "@/lib/store";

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
    // limite simples: 60 por dia, para um link vazado não lotar a conta
    const hoje = new Date().toISOString().slice(0, 10);
    const n = await mutate((d) => {
      const a = d.atalho;
      if (!a) return 0;
      a.usos = a.dia === hoje ? (a.usos ?? 0) + 1 : 1;
      a.dia = hoje;
      return a.usos;
    });
    if (n > 60) return null;
    const credito = /cr[eé]dito|credit/.test(cartao);
    const texto = `gastei ${String(valor).replace(".", ",")} no ${lugar}${credito ? " no cartão" : ""}`;
    return runText(texto, { source: "app", rotulo: `Pagamento por aproximação: ${lugar} ${money(valor)}` });
  });
  if (!r) return new NextResponse("Muitos pagamentos hoje por este link.", { status: 429 });
  const linha = r.reply.split("\n").filter(Boolean)[0]?.replace(/[*_]/g, "") ?? "Anotado.";
  return new NextResponse(`Anotado no Meu Banqueiro: ${linha}`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
