import { NextResponse, type NextRequest } from "next/server";
import { rodarLembretes, type ResultadoLembrete } from "@/lib/lembretes";
import { ADMIN, comUsuario, juntarLeituras, listarUsuarios } from "@/lib/store";
import { registrarRodada } from "@/lib/saude";
import { registrarErro } from "@/lib/erros";
import { rodarAvisosAgenda } from "@/lib/avisosAgenda";
import { rodarResumoZap, type ResultadoResumo } from "@/lib/resumoZap";

export const dynamic = "force-dynamic";

/**
 * Chamado pelo cron da Vercel e, de reserva, pelo GitHub Actions, sempre com a senha do agendamento (CRON_SECRET).
 * Manda no máximo um lembrete por janela de 2 horas, então chamar de novo não repete nada.
 * Com a janela de 24 horas do WhatsApp aberta, manda também o resumo das 9h, 15h e 21h (na sexta, o da semana).
 * Aceita ?simular=1, ?hoje= e ?hora= para testar.
 */
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const autorizado = Boolean(secret) && req.headers.get("authorization") === `Bearer ${secret}`;
  // só o agendamento (Vercel e GitHub, com a senha do agendamento) roda os lembretes; sem a senha configurada, só fora da produção
  if (!autorizado && (secret || process.env.NODE_ENV === "production")) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const hoje = autorizado && /^\d{4}-\d{2}-\d{2}$/.test(q.get("hoje") ?? "") ? (q.get("hoje") as string) : undefined;
  const hora = autorizado && q.get("hora") != null ? Number(q.get("hora")) : undefined;
  const simular = autorizado && q.get("simular") === "1";
  // um lembrete por pessoa (cada uma com o próprio dia e os próprios aparelhos)
  const pessoas = [ADMIN, ...(await listarUsuarios(true)).filter((u) => u.ativo).map((u) => u.id)];
  // alarme se o agendador ficou parado (avisa quando volta)
  if (!simular) await registrarRodada().catch((e) => registrarErro("lembretes: anotar a rodada", e));
  const rs = [];
  const agenda: string[] = [];
  const resumos: ResultadoResumo[] = [];
  const horaOk = Number.isFinite(hora) ? hora : undefined;
  for (const uid of pessoas) {
    // o resumo no WhatsApp (só com a janela aberta); se foi agora, o lembrete desta rodada vai só no celular
    const resumo = await comUsuario(uid, () => juntarLeituras(() => rodarResumoZap({ hoje, hora: horaOk, simular }))).catch((e) => {
      void registrarErro("resumo no WhatsApp", e);
      return { hora: null, enviado: false, motivo: "erro (anotado nos erros do app)" } as ResultadoResumo;
    });
    resumos.push(resumo);
    // o erro de uma pessoa não pode parar os lembretes das outras
    rs.push(
      await comUsuario(uid, () => juntarLeituras(() => rodarLembretes({ hoje, hora: horaOk, simular, semZap: resumo.enviado }))).catch((e) => {
        void registrarErro("lembretes: rodar", e);
        const erro: ResultadoLembrete = { hoje: hoje ?? "", hora: Number.isFinite(hora) ? (hora as number) : -1, janela: null, janelasHoje: [], atualizacoes: 0, enviado: null, aparelhos: 0, motivo: "erro (anotado nos erros do app)" };
        return erro;
      }),
    );
    // compromissos e lembretes pedidos na conversa (independem das janelas de 2 horas)
    const a = await comUsuario(uid, () => juntarLeituras(() => rodarAvisosAgenda({ hoje, agoraMin: Number.isFinite(hora) ? (hora as number) * 60 + 5 : undefined, simular }))).catch((e) => {
      void registrarErro("agenda: avisos", e);
      return [] as string[];
    });
    agenda.push(...a);
  }
  const r = rs[0];
  // Sem a chave, não devolve o texto do lembrete
  return NextResponse.json(autorizado ? { ...r, outras: rs.slice(1), agenda: agenda.length, resumos: resumos.map(({ texto: _t, ...x }) => x) } : { ok: true, janela: r.janela, enviado: rs.some((x) => Boolean(x.enviado)), motivo: r.motivo });
}

export const GET = handle;
export const POST = handle;
