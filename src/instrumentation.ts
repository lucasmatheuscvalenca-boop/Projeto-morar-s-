// Erros que escapam de uma tela ou rota ficam anotados em Gestão → O app → Saúde (a Vercel gratuita apaga os registros em 1 hora).
import type { Instrumentation } from "next";

export function register() {}

export const onRequestError: Instrumentation.onRequestError = async (err, req, ctx) => {
  // só no servidor Node (no middleware não há onde gravar); este formato deixa o resto fora do pacote do middleware
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // o caminho sem o que vem depois do "?" (pode ter valores)
    const caminho = String(req.path ?? "").split("?")[0].slice(0, 60);
    const tipo = ctx.routeType === "action" ? "ação" : ctx.routeType === "route" ? "rota" : "tela";
    const { registrarErro } = await import("./lib/erros");
    await registrarErro(`${tipo} ${caminho}`, err);
  }
};
