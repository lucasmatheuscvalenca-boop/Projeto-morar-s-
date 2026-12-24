// Vários arquivos mandados de uma vez pelo app (os extratos do ano): cada um vem num pedido próprio, e o app manda alguns
// ao mesmo tempo. As ações do Next entram numa fila (uma por vez), e doze extratos iam demorar doze leituras.
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { situacaoAtual } from "@/lib/acesso";
import { lerArquivo } from "@/lib/arquivoConversa";
import { registrarErro } from "@/lib/erros";
import { BLOQUEADO, usuarioAtual } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  if ((await usuarioAtual()) === BLOQUEADO) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  // ler arquivo gasta serviço pago: só para quem está liberado
  if ((await situacaoAtual()) !== "liberado") return NextResponse.json({ erro: "acesso" }, { status: 403 });
  const arq = (await req.formData().catch(() => null))?.get("foto");
  if (!(arq instanceof File) || arq.size === 0) return NextResponse.json({ erro: "sem arquivo" }, { status: 400 });
  try {
    // a pergunta do começo espera o último: quem fecha o envio é fimDosArquivosAction
    await lerArquivo({ dados: Buffer.from(await arq.arrayBuffer()), mime: arq.type, nome: arq.name }, { source: "app", esperar: true });
  } catch (e) {
    await registrarErro("app: ler um arquivo", e);
    return NextResponse.json({ erro: "falhou" }, { status: 500 });
  }
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
