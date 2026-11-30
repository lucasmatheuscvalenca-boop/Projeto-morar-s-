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
  return parado;
}

/** Para a tela: os lembretes estão parados agora? (só no horário dos avisos) */
export function lembretesParados(d: Pick<Doc, "saude">, agora: Date = new Date()): number {
  if (hourIn(agora) < 6) return 0;
  const h = horasParado(d.saude?.lembretesEm, agora);
  return h >= HORAS_PARADO ? h : 0;
}
