// O link curto da bio do Instagram: meubanqueiro.com/insta abre o presente de 1 mês.
import { CODIGO_DA_BIO } from "@/lib/acesso";

export const dynamic = "force-dynamic";

// endereço relativo: vale em qualquer domínio do app, e ninguém consegue usar este link para mandar a pessoa a outro site
export function GET() {
  return new Response(null, { status: 307, headers: { Location: `/presente/${CODIGO_DA_BIO}`, "Cache-Control": "no-store" } });
}
