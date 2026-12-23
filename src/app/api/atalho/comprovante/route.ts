import { NextResponse, type NextRequest } from "next/server";
import { contarUsoDoAtalho, donoDoToken, tipoDoComprovante } from "@/lib/atalho";
import { runText } from "@/lib/commands";
import { acessoAberto } from "@/lib/acesso";
import { comUsuario, mutate } from "@/lib/store";
import { todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const texto = (t: string, status = 200) => new NextResponse(t, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/**
 * O atalho "Mandar comprovante" do iPhone chama aqui quando a pessoa toca em Compartilhar num comprovante:
 * POST com "Authorization: Bearer <código pessoal>" e o arquivo (formulário com "arquivo", ou o arquivo puro no corpo).
 * Responde um texto curto, que o atalho mostra como notificação. O que foi anotado aparece na conversa, com o Desfazer.
 */
export async function POST(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const uid = token ? await donoDoToken(token) : null;
  if (!uid) return texto("Código inválido. No app, abra Ajustes → Mandar comprovante e toque em Ligar tudo.", 401);
  if (!(await acessoAberto(uid))) return texto("Seu acesso venceu, então não anotei. Abra o Meu Banqueiro para renovar.", 403);
  const tamanho = Number(req.headers.get("content-length") ?? 0);
  if (tamanho > 10 * 1024 * 1024) return texto("Arquivo grande demais. Mande uma foto ou um PDF de até 9 MB.", 413);

  let arquivo: Blob | null = null;
  let nome = "";
  let nota = "";
  const tipoCorpo = req.headers.get("content-type") ?? "";
  try {
    if (/multipart\/form-data|x-www-form-urlencoded/i.test(tipoCorpo)) {
      const f = await req.formData();
      const a = f.get("arquivo") ?? f.get("foto") ?? f.get("file");
      if (a instanceof Blob) {
        arquivo = a;
        nome = a instanceof File ? a.name : "";
      }
      nota = String(f.get("nota") ?? f.get("texto") ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    } else {
      const b = await req.arrayBuffer();
      if (b.byteLength) arquivo = new Blob([b], { type: tipoCorpo });
      nome = req.nextUrl.searchParams.get("nome") ?? "";
    }
  } catch {
    arquivo = null;
  }
  if (!arquivo || arquivo.size === 0) return texto("Não chegou o arquivo. Compartilhe a foto ou o PDF do comprovante de novo.", 400);
  if (arquivo.size > 9 * 1024 * 1024) return texto("Arquivo grande demais. Mande uma foto ou um PDF de até 9 MB.", 413);
  const mime = tipoDoComprovante(arquivo.type, nome);
  if (mime === "heic") return texto("Essa foto está em HEIC. No atalho, deixe a ação Converter Imagem em JPEG antes de mandar.", 415);
  if (!mime) return texto("Só dá para mandar foto ou PDF do comprovante.", 415);

  const r = await comUsuario(uid, async () => {
    if ((await mutate((d) => contarUsoDoAtalho(d, todayISO()))) > 60) return null;
    const base64 = Buffer.from(await arquivo.arrayBuffer()).toString("base64");
    return runText(nota, { source: "app", anexo: { base64, mime }, rotulo: nota ? `Comprovante pelo Compartilhar: ${nota}` : "Comprovante pelo Compartilhar" });
  });
  if (!r) return texto("Muitos envios hoje por este código. Amanhã volta.", 429);
  const linha = r.reply.split("\n").filter(Boolean)[0]?.replace(/[*_]/g, "").trim() || "Recebido.";
  return texto(`${linha}${r.changed ? " Errado? Desfaça na conversa do app." : ""}`);
}
