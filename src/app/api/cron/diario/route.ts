import { NextResponse, type NextRequest } from "next/server";
import { avisoDeVencimento, contasAbandonadas, situacao, vendaDe } from "@/lib/acesso";
import { jaVoltou } from "@/lib/voltou";
import { pushAll } from "@/lib/push";
import { apagarUsuario } from "@/lib/usuarios";
import { todayISO } from "@/lib/dates";
import { previewDaily, runDaily } from "@/lib/notify";
import { ADMIN, backupDoc, comUsuario, listarUsuarios, mutateDe, readDocDe, trimTail } from "@/lib/store";
import { registrarErro } from "@/lib/erros";
import { atualizarTaxas } from "@/lib/taxas";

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
  // o CDI do dia para a conta do "à vista ou parcelado?" (sem o Banco Central, fica o último)
  await atualizarTaxas(today).catch((e) => registrarErro("taxas: CDI do Banco Central", e));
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
  // quem está com o acesso acabando recebe um aviso no celular (uma vez por marco: 3 dias antes, no dia, e no fim da tolerância)
  const preco = vendaDe(await readDocDe(ADMIN)).preco;
  for (const u of (await listarUsuarios()).filter((x) => x.ativo)) {
    const aviso = avisoDeVencimento(u, hojeDasPessoas);
    if (!aviso) continue;
    try {
      const novo = await mutateDe(u.id, (d) => {
        if (d.sent.includes(aviso.chave)) return false;
        d.sent = trimTail([...d.sent, aviso.chave], 500);
        return true;
      });
      if (novo) await comUsuario(u.id, async () => pushAll({ title: aviso.titulo, body: `${await jaVoltou(hojeDasPessoas, preco)}${aviso.corpo}`, url: "/assinar", tag: "acesso" }));
    } catch (e) {
      await registrarErro("acesso: avisar vencimento", e);
    }
  }
  // conta criada sem cupom que nunca pagou sai depois de 30 dias (o número fica livre para a pessoa se cadastrar de novo)
  // quem abriu uma página de pagamento nos últimos 2 dias pode estar pagando agora: fica
  const pagando = new Set(((await readDocDe(ADMIN)).venda?.cobrancas ?? []).filter((c) => Date.now() - Date.parse(c.criadoEm) < 2 * 86_400_000).map((c) => c.uid));
  // páginas de Pix que ninguém pagou: cancela a assinatura delas no Asaas
  await (await import("@/lib/asaas")).limparPixAbandonado().catch((e) => registrarErro("asaas: limpar pix abandonado", e));
  for (const u of contasAbandonadas(await listarUsuarios(true), hojeDasPessoas).filter((x) => !pagando.has(x.id))) await apagarUsuario(u.id).catch((e) => registrarErro("acesso: limpar conta sem pagamento", e));

  // a data do último backup completo (o alarme avisa se passar de 36 horas)
  await mutateDe(ADMIN, (d) => {
    const agora = new Date().toISOString();
    d.saude = { ...(d.saude ?? {}), ...(falhas.length ? { backupFalhou: `falhou para ${falhas.join(", ")}` } : { backupEm: agora, backupFalhou: null }) };
    if (fora.has("falhou")) d.saude.copiaForaFalhou = true;
    else if (fora.has("feita")) d.saude = { ...d.saude, copiaForaEm: agora, copiaForaFalhou: false };
  }).catch((e) => registrarErro("backup: anotar a data", e));
  return NextResponse.json({ hoje: today, pessoas: resultado, backup: falhas.length ? { falhou: falhas } : "ok" }, { status: falhas.length ? 500 : 200 });
}
