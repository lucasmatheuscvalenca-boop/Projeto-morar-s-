import { NextResponse, type NextRequest } from "next/server";
import { situacao } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { previewDaily, runDaily } from "@/lib/notify";
import { ADMIN, backupDoc, comUsuario, listarUsuarios, mutateDe } from "@/lib/store";
import { registrarErro } from "@/lib/erros";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  const hoje = req.nextUrl.searchParams.get("hoje");
  const today = hoje && /^\d{4}-\d{2}-\d{2}$/.test(hoje) ? hoje : todayISO();
  if (req.nextUrl.searchParams.get("simular") === "1") return NextResponse.json({ hoje: today, alertas: await previewDaily(today) });
  // para cada pessoa: os avisos do dia e a cópia de segurança diária (fica 120 dias)
  // quem espera liberação, não pagou ou venceu não recebe aviso nem gasta leitura do banco
  const hojeDasPessoas = todayISO();
  const pessoas = [ADMIN, ...(await listarUsuarios(true)).filter((u) => u.ativo && situacao(u, hojeDasPessoas) === "liberado").map((u) => u.id)];
  const resultado: Record<string, unknown> = {};
  const falhas: string[] = [];
  // a segunda cópia, fora do banco: vale quando deu certo para todo mundo
  const fora = new Set<string>();
  for (const uid of pessoas) {
    resultado[uid === ADMIN ? "administrador" : uid] = await comUsuario(uid, async () => {
      const r = await runDaily(today).catch((e) => ({ erro: String(e) }));
      await backupDoc(today, true).then(
        (c) => fora.add(c),
        async (e) => {
          falhas.push(uid === ADMIN ? "administrador" : uid);
          await registrarErro(`backup ${uid === ADMIN ? "administrador" : uid}`, e);
        },
      );
      return r;
    });
  }
  // a data do último backup completo (o alarme avisa se passar de 36 horas)
  await mutateDe(ADMIN, (d) => {
    const agora = new Date().toISOString();
    d.saude = { ...(d.saude ?? {}), ...(falhas.length ? { backupFalhou: `falhou para ${falhas.join(", ")}` } : { backupEm: agora, backupFalhou: null }) };
    if (fora.has("falhou")) d.saude.copiaForaFalhou = true;
    else if (fora.has("feita")) d.saude = { ...d.saude, copiaForaEm: agora, copiaForaFalhou: false };
  }).catch((e) => registrarErro("backup: anotar a data", e));
  return NextResponse.json({ hoje: today, pessoas: resultado, backup: falhas.length ? { falhou: falhas } : "ok" }, { status: falhas.length ? 500 : 200 });
}
