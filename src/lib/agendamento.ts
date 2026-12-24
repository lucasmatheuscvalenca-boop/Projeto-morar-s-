// Quem pode rodar os agendamentos: só quem manda a senha certa (a Vercel e o reserva do GitHub).
import { timingSafeEqual } from "node:crypto";

/** O cabeçalho traz a senha do agendamento? Compara em tempo constante; sem senha configurada, ninguém passa. */
export function ehOAgendamento(cabecalho: string | null): boolean {
  const senha = process.env.CRON_SECRET ?? "";
  const veio = Buffer.from(cabecalho ?? "");
  const certo = Buffer.from(`Bearer ${senha}`);
  return Boolean(senha) && veio.length === certo.length && timingSafeEqual(veio, certo);
}
