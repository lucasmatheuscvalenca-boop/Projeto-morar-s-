import { NextResponse, type NextRequest } from "next/server";
import { ehOAgendamento } from "@/lib/agendamento";
import { todayISO } from "@/lib/dates";
import { avisoDeVencimento, situacao } from "@/lib/acesso";
import { rodarCobrancaDoComeco, rodarLembretes, type ResultadoLembrete } from "@/lib/lembretes";
import { ADMIN, comUsuario, emLotes, juntarLeituras, listarUsuarios } from "@/lib/store";
import { registrarRodada } from "@/lib/saude";
import { registrarErro } from "@/lib/erros";
import { pushAll } from "@/lib/push";
import { rodarAvisosAgenda } from "@/lib/avisosAgenda";
import { marcarNaHora, testarFila } from "@/lib/naHora";
import { rodarIniciativa } from "@/lib/rodarIniciativa";
import { rodarResumoZap, type ResultadoResumo } from "@/lib/resumoZap";
import { rodarRetro } from "@/lib/retro";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Chamado pelo cron da Vercel e, de reserva, pelo GitHub Actions, sempre com a senha do agendamento (CRON_SECRET).
 * Manda no máximo um lembrete por janela de 2 horas, então chamar de novo não repete nada.
 * Na sexta às 22h30 manda o fechamento da semana: no WhatsApp (cartão em imagem) com a janela de 24 horas aberta,
 * senão na notificação do celular.
 * Aceita ?simular=1, ?hoje= e ?hora= para testar, e ?resumo=semana para mandar o fechamento agora (só pelo WhatsApp).
 */
async function handle(req: NextRequest) {
  const comecou = Date.now();
  const autorizado = ehOAgendamento(req.headers.get("authorization"));
  // só o agendamento (Vercel e GitHub, com a senha do agendamento) roda os lembretes; sem a senha configurada, só fora da produção
  if (!autorizado && (process.env.CRON_SECRET || process.env.NODE_ENV === "production")) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const hoje = autorizado && /^\d{4}-\d{2}-\d{2}$/.test(q.get("hoje") ?? "") ? (q.get("hoje") as string) : undefined;
  const hora = autorizado && q.get("hora") != null ? Number(q.get("hora")) : undefined;
  const simular = autorizado && q.get("simular") === "1";
  // só o resumo, agora (fora do horário), sem lembretes nem agenda
  const forcar = autorizado && q.get("resumo") === "semana";
  // um lembrete por pessoa (cada uma com o próprio dia e os próprios aparelhos)
  // quem espera liberação, não pagou ou venceu não recebe aviso nem gasta leitura do banco
  const hojeDasPessoas = todayISO();
  const liberadas = (await listarUsuarios(true)).filter((u) => u.ativo && situacao(u, hojeDasPessoas) === "liberado");
  const pessoas = [ADMIN, ...liberadas.map((u) => u.id)];
  // alarme se o agendador ficou parado (avisa quando volta)
  if (!simular && !forcar) await registrarRodada().catch((e) => registrarErro("lembretes: anotar a rodada", e));
  // o Pix que renova sozinho, ligado a pedido (uma vez só; ver ligarPixPedido)
  if (!simular && !forcar && autorizado) {
    try {
      const pix = await (await import("@/lib/asaas")).ligarPixPedido();
      if (pix === "ligado") {
        console.log("pix que renova sozinho: ligado");
        await comUsuario(ADMIN, () => pushAll({ title: "Pix que renova sozinho: ligado", body: "Quem escolher o mensal já pode pagar por Pix e autorizar no banco.", url: "/gestao/ajustes", tag: "pix-auto" }));
      } else if (typeof pix === "object") console.log("pix que renova sozinho: ainda não ligou:", pix.erro);
    } catch (e) {
      void registrarErro("pix que renova sozinho: ligar", e);
    }
  }
  // a foto do WhatsApp acompanha a marca: logo novo, foto nova (uma vez só; ver fotoZap.ts)
  if (!simular && !forcar && autorizado) {
    try {
      const foto = await (await import("@/lib/fotoZap")).fotoDaMarcaEmDia();
      if (foto === "trocada") {
        console.log("foto do WhatsApp: trocada pelo logo novo");
        await comUsuario(ADMIN, () => pushAll({ title: "Foto do WhatsApp trocada", body: "O banqueiro já aparece com o logo novo. Pode levar alguns minutos para mudar em todos os celulares.", url: "/gestao", tag: "foto-zap" }));
      } else if (typeof foto === "object") {
        console.log("foto do WhatsApp: não trocou:", foto.erro);
        void registrarErro("foto do WhatsApp", foto.erro);
      }
    } catch (e) {
      void registrarErro("foto do WhatsApp", e);
    }
  }
  if (!simular && !forcar && autorizado) await testarFila();
  const agenda: string[] = [];
  const comecos: string[] = [];
  const horaOk = Number.isFinite(hora) ? hora : undefined;
  // 5 pessoas de cada vez (uma por uma não caberia nos 60 segundos da rodada com muita gente)
  const feitas = await emLotes(pessoas, 5, async (uid): Promise<{ resumo: ResultadoResumo; r?: ResultadoLembrete }> => {
    // o fechamento da semana (na sexta); o erro de uma pessoa não pode parar o das outras
    const resumo = await comUsuario(uid, () => juntarLeituras(() => rodarResumoZap({ hoje, hora: horaOk, simular, forcar }))).catch((e) => {
      void registrarErro("fechamento da semana", e);
      return { enviado: false, motivo: "erro (anotado nos erros do app)" } as ResultadoResumo;
    });
    if (forcar) return { resumo };
    // em janeiro, a retrospectiva do ano que acabou (uma vez)
    await comUsuario(uid, () => juntarLeituras(() => rodarRetro({ hoje, hora: horaOk, simular }))).catch((e) => void registrarErro("retrospectiva do ano", e));
    // quem chega: o aviso do passo que falta (dias 1, 2, 4 e 7), antes do lembrete comum (que fica sem a janela)
    const eu = liberadas.find((u) => u.id === uid);
    if (eu) {
      const cb = await comUsuario(uid, () => juntarLeituras(() => rodarCobrancaDoComeco(eu, { hoje, hora: horaOk, simular }))).catch((e) => {
        void registrarErro("começo: aviso do passo", e);
        return null;
      });
      if (cb?.enviado) comecos.push(cb.enviado);
    }
    // a pergunta por conta própria (o retorno combinado, o dinheiro que costuma cair hoje): uma por dia, no lugar do lembrete comum
    await comUsuario(uid, () => juntarLeituras(() => rodarIniciativa({ hoje, hora: horaOk, simular }))).catch((e) => void registrarErro("iniciativa: rodar", e));
    // os lembretes e avisos vão só no celular
    const r = await comUsuario(uid, () => juntarLeituras(() => rodarLembretes({ hoje, hora: horaOk, simular, acesso: eu ? avisoDeVencimento(eu, hojeDasPessoas) : null }))).catch((e) => {
      void registrarErro("lembretes: rodar", e);
      const erro: ResultadoLembrete = { hoje: hoje ?? "", hora: Number.isFinite(hora) ? (hora as number) : -1, janela: null, janelasHoje: [], atualizacoes: 0, enviado: null, aparelhos: 0, motivo: "erro (anotado nos erros do app)" };
      return erro;
    });
    // compromissos e lembretes pedidos na conversa (independem das janelas de 2 horas)
    const a = await comUsuario(uid, () => juntarLeituras(() => rodarAvisosAgenda({ hoje, agoraMin: Number.isFinite(hora) ? (hora as number) * 60 + 5 : undefined, simular }))).catch((e) => {
      void registrarErro("agenda: avisos", e);
      return [] as string[];
    });
    agenda.push(...a);
    // o que tem hora certa nas próximas horas já fica marcado na fila (sai no minuto, sem esperar a rodada seguinte)
    if (!simular && !hoje && horaOk === undefined) await comUsuario(uid, () => juntarLeituras(() => marcarNaHora()));
    return { resumo, r };
  });
  // o atendimento do Instagram, quando está ligado: olha os comentários novos. Por último e com hora para acabar: uma Meta
  // lenta não pode atrasar o lembrete de ninguém (o que faltar fica para a próxima olhada)
  const sobra = 50_000 - (Date.now() - comecou);
  if (!simular && !forcar && autorizado && sobra > 8000)
    await Promise.race([(await import("@/lib/instagram")).olharInstagram(), new Promise((ok) => setTimeout(ok, sobra).unref?.())]).catch((e) => registrarErro("instagram: olhar", e));
  const resumos = feitas.map((f) => f.resumo);
  const rs = feitas.flatMap((f) => (f.r ? [f.r] : []));
  // (só se sabe quantos resumos foram, nunca o texto: a resposta aparece no registro do GitHub)
  const res = resumos.map((x) => ({ enviado: x.enviado, via: x.via ?? null, motivo: x.motivo }));
  if (forcar) return NextResponse.json({ resumos: res });
  const r = rs[0];
  // Sem a chave, não devolve o texto do lembrete
  return NextResponse.json(autorizado ? { ...r, outras: rs.slice(1), agenda: agenda.length, resumos: res, comecos: comecos.length } : { ok: true, janela: r.janela, enviado: rs.some((x) => Boolean(x.enviado)), motivo: r.motivo });
}

export const GET = handle;
export const POST = handle;
