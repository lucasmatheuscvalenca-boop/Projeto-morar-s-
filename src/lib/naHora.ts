// Avisos da agenda na hora certa. A rodada dos avisos passa de hora em hora, e o "me lembra às 16h40" só chegava depois
// das 17h. Aqui o app pede à fila da Vercel (grátis no nosso uso) para ser chamado no minuto do aviso: ela chama
// /api/fila/agenda, que roda os avisos daquela pessoa. Na fila vai só o código interno da pessoa, nunca o texto do
// lembrete. Se a fila falhar, a rodada de hora em hora manda (cada aviso sai uma vez só: a marca fica em "sent").
import { situacao } from "./acesso";
import { rodarAvisosAgenda } from "./avisosAgenda";
import { minutoDoDia, minutosDosAvisos } from "./compromissos";
import { todayISO } from "./dates";
import { ADMIN, BLOQUEADO, comUsuario, juntarLeituras, listarUsuarios, noModoTeste, readDoc, usuarioAtual } from "./store";

export const FILA_AGENDA = "agenda";
/** Até quanto tempo à frente cada rodada já deixa marcado (a rodada é de hora em hora; assim uma que falhe não faz falta). */
const JANELA_MIN = 150;

export interface PedidoDaFila {
  uid?: string;
  /** só para saber se a fila está no ar (uma vez por publicação) */
  teste?: boolean;
}
type Enviar = (pedido: PedidoDaFila, espera: number, chave: string) => Promise<unknown>;

const pelaVercel: Enviar = async (pedido, espera, chave) => {
  const { send } = await import("@vercel/queue");
  return send(FILA_AGENDA, pedido, { delaySeconds: espera, retentionSeconds: espera + 3600, idempotencyKey: chave });
};
const naVercel = () => Boolean(process.env.VERCEL && process.env.VERCEL_ENV === "production");

/** Deixa marcado na fila o que precisa sair nas próximas horas, da pessoa de agora. Nunca atrapalha quem chamou. */
export async function marcarNaHora(opts: { enviar?: Enviar; agora?: Date } = {}): Promise<number> {
  const enviar = opts.enviar ?? (naVercel() ? pelaVercel : null);
  // o lembrete do modo teste do WhatsApp não chega em ninguém
  if (!enviar || noModoTeste()) return 0;
  try {
    const uid = await usuarioAtual();
    if (uid === BLOQUEADO) return 0;
    const doc = await readDoc();
    if (!doc.compromissos?.length) return 0;
    const agora = opts.agora ?? new Date();
    const hoje = todayISO(agora);
    const min = minutoDoDia(agora);
    const horas = minutosDosAvisos(doc.compromissos, hoje, min, JANELA_MIN);
    const segundos = agora.getUTCSeconds();
    // a chave é a pessoa e o minuto: pedir de novo na rodada seguinte não repete a chamada
    await Promise.all(horas.map((h) => enviar({ uid }, (h - min) * 60 - segundos + 2, `${uid}-${hoje}-${h}`)));
    return horas.length;
  } catch (e) {
    // o pedido repetido também cai aqui em algumas versões da fila; o aviso segue na rodada de hora em hora
    if (!/duplicate/i.test(e instanceof Error ? `${e.name} ${e.message}` : "")) console.error("[agenda] a fila não aceitou o pedido:", e instanceof Error ? `${e.name}: ${e.message}` : "erro");
    return 0;
  }
}

/** A fila chamou: roda os avisos daquela pessoa (só de quem está com o acesso em dia). */
export async function avisarNaHora(p: PedidoDaFila): Promise<string> {
  if (p?.teste) return "no ar";
  const uid = typeof p?.uid === "string" ? p.uid : "";
  const hoje = todayISO();
  const vale = uid === ADMIN || (await listarUsuarios(true)).some((u) => u.id === uid && u.ativo && situacao(u, hoje) === "liberado");
  if (!vale) return "sem acesso";
  const n = await comUsuario(uid, () => juntarLeituras(() => rodarAvisosAgenda()));
  return `${n.length} avisos`;
}

/** Uma vez por publicação, a rodada pergunta à fila se ela está no ar (aparece no registro da Vercel). */
export async function testarFila(): Promise<void> {
  if (!naVercel()) return;
  await pelaVercel({ teste: true }, 5, `teste-${process.env.VERCEL_DEPLOYMENT_ID ?? "app"}`).catch((e) => {
    if (!/duplicate/i.test(e instanceof Error ? `${e.name} ${e.message}` : "")) console.error("[agenda] a fila não respondeu:", e instanceof Error ? `${e.name}: ${e.message}` : "erro");
  });
}
