// Alarme se os lembretes pararem: cada rodada do agendador anota a hora; se ficar 3 horas ou mais sem rodar
// no horário dos avisos (6h à meia-noite), o administrador recebe um aviso quando voltar, e o app mostra enquanto estiver parado.
import { hourIn } from "./dates";
import { pushAll } from "./push";
import { ADMIN, comUsuario, mutateDe, readDocDe, type Doc } from "./store";

export const HORAS_PARADO = 3;

/** Horas sem rodar dentro do horário dos avisos (madrugada não conta). */
export function horasParado(ultima: string | undefined, agora: Date = new Date()): number {
  if (!ultima) return 0;
  const ms = agora.getTime() - Date.parse(ultima);
  if (!(ms > 0)) return 0;
  // desconta a madrugada (meia-noite às 6h, sem avisos) que caiu no intervalo
  let horas = 0;
  for (let t = Date.parse(ultima) + 3600_000; t <= agora.getTime(); t += 3600_000) if (hourIn(new Date(t)) >= 6) horas++;
  return horas;
}

/** Chamado a cada rodada dos lembretes. Devolve as horas que ficou parado (0 se estava tudo bem). */
export async function registrarRodada(agora: Date = new Date()): Promise<number> {
  const antes = (await readDocDe(ADMIN)).saude?.lembretesEm;
  const parado = horasParado(antes, agora);
  await mutateDe(ADMIN, (d) => {
    d.saude = { ...(d.saude ?? {}), lembretesEm: agora.toISOString() };
  });
  if (parado >= HORAS_PARADO) {
    await comUsuario(ADMIN, () =>
      pushAll({ title: "Os lembretes ficaram parados", body: `O agendador ficou ${parado} horas sem rodar e já voltou. Se acontecer de novo, confira a Vercel e o GitHub.`, url: "/ajustes", tag: "saude" }),
    ).catch(() => 0);
  }
  await conferirBackup(agora).catch(() => 0);
  return parado;
}

export const HORAS_BACKUP = 36;

/** Horas desde o último backup automático completo (null se nunca rodou). */
export function horasSemBackup(d: Pick<Doc, "saude">, agora: Date = new Date()): number | null {
  const em = d.saude?.backupEm;
  if (!em) return null;
  return Math.floor((agora.getTime() - Date.parse(em)) / 3600_000);
}

/** Avisa o administrador se o backup parou (no máximo uma vez por dia) e, uma vez por mês, lembra de baixar a cópia. */
async function conferirBackup(agora: Date): Promise<void> {
  const d = await readDocDe(ADMIN);
  const s = d.saude ?? {};
  const hora = hourIn(agora);
  if (hora < 9 || hora > 21) return;
  const h = horasSemBackup(d, agora);
  const parado = (h != null && h >= HORAS_BACKUP) || Boolean(s.backupFalhou);
  const avisadoHa = s.backupAvisadoEm ? agora.getTime() - Date.parse(s.backupAvisadoEm) : Infinity;
  if (parado && avisadoHa > 24 * 3600_000) {
    await mutateDe(ADMIN, (x) => {
      x.saude = { ...(x.saude ?? {}), backupAvisadoEm: agora.toISOString() };
    });
    await comUsuario(ADMIN, () =>
      pushAll({ title: "O backup não está rodando", body: s.backupFalhou ? `O último backup ${s.backupFalhou}. Veja em Ajustes → Saúde.` : `Faz ${h} horas sem backup automático. Veja em Ajustes → Saúde.`, url: "/ajustes#saude", tag: "saude" }),
    ).catch(() => 0);
    return;
  }
  // uma vez por mês: baixar a cópia, para ter os dados também fora da Vercel
  const mes = agora.toISOString().slice(0, 7);
  const baixadoHa = s.baixadoEm ? agora.getTime() - Date.parse(s.baixadoEm) : Infinity;
  if (s.lembreteBaixarMes !== mes && baixadoHa > 28 * 24 * 3600_000) {
    await mutateDe(ADMIN, (x) => {
      x.saude = { ...(x.saude ?? {}), lembreteBaixarMes: mes };
    });
    await comUsuario(ADMIN, () =>
      pushAll({ title: "Guarde a cópia do mês", body: "Um toque em Ajustes → Backup → Baixar backup guarda os dados também fora da Vercel.", url: "/ajustes#backup", tag: "backup" }),
    ).catch(() => 0);
  }
}

/** Para a tela: os lembretes estão parados agora? (só no horário dos avisos) */
export function lembretesParados(d: Pick<Doc, "saude">, agora: Date = new Date()): number {
  if (hourIn(agora) < 6) return 0;
  const h = horasParado(d.saude?.lembretesEm, agora);
  return h >= HORAS_PARADO ? h : 0;
}
