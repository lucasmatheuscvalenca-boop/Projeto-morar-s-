// Alarme se os lembretes pararem: cada rodada do agendador anota a hora; se ficar 3 horas ou mais sem rodar
// no horário dos avisos (6h à meia-noite), o administrador recebe um aviso quando voltar, e o app mostra enquanto estiver parado.
import { TEXTO_FALHA, tipoDaFalha, type FalhaClaude } from "./ai";
import { hourIn } from "./dates";
import { registrarErro } from "./erros";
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

/**
 * O Claude falhou: anota no Saúde e, depois de 3 falhas seguidas, avisa o administrador
 * (no máximo a cada 6 horas). Devolve o tipo da falha, para a resposta certa à pessoa.
 */
export async function anotarFalhaClaude(e: unknown, onde: string): Promise<FalhaClaude> {
  const tipo = tipoDaFalha(e);
  await registrarErro(onde, e);
  const agora = new Date();
  const r = await mutateDe(ADMIN, (d) => {
    const c = d.saude?.claude ?? { falhas: 0 };
    const falhas = c.falhas + 1;
    const avisar = falhas >= 3 && (!c.avisadoEm || agora.getTime() - Date.parse(c.avisadoEm) > 6 * 3600_000);
    d.saude = { ...(d.saude ?? {}), claude: { ...c, falhas, tipo, ultima: agora.toISOString(), ...(avisar ? { avisadoEm: agora.toISOString() } : {}) } };
    return { falhas, avisar };
  }).catch(() => ({ falhas: 0, avisar: false }));
  if (r.avisar) {
    await comUsuario(ADMIN, () =>
      pushAll({
        title: "O Claude não está respondendo",
        body: `${TEXTO_FALHA[tipo][0].toUpperCase()}${TEXTO_FALHA[tipo].slice(1)} (${r.falhas} falhas seguidas). As mensagens seguem pelo leitor próprio; fotos e extratos esperam. Veja Ajustes → Claude.`,
        url: "/ajustes#saude",
        tag: "saude",
      }),
    ).catch(() => 0);
  }
  return tipo;
}

/** O Claude respondeu: zera a contagem de falhas (só grava se havia falha). */
export async function claudeVoltou(): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    if (!d.saude?.claude?.falhas) return;
    d.saude = { ...d.saude, claude: { ...d.saude.claude, falhas: 0 } };
  }).catch(() => null);
}
