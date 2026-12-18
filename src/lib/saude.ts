// Alarme se os lembretes pararem: cada rodada do agendador anota a hora; se ficar 3 horas ou mais sem rodar
// no horário dos avisos (6h à meia-noite), o administrador recebe um aviso quando voltar, e o app mostra enquanto estiver parado.
import { TEXTO_FALHA, tipoDaFalha, type FalhaClaude } from "./ai";
import { hourIn } from "./dates";
import { registrarErro } from "./erros";
import { pushAll } from "./push";
import { nivelDoAviso, usoDoBanco, type UsoDoBanco } from "./redis";
import { ADMIN, comUsuario, mutateDe, readDocDe, storageName, type Doc } from "./store";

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
export async function registrarRodada(agora: Date = new Date(), medir: (d: Date) => Promise<UsoDoBanco> = usoDoBanco): Promise<number> {
  const antes = (await readDocDe(ADMIN)).saude ?? {};
  const parado = horasParado(antes.lembretesEm, agora);
  // o uso do banco no mês entra na mesma gravação (uma ida a mais por rodada, só para medir)
  const uso = storageName() === "redis" ? await medir(agora).catch((e) => (console.error("[banco] não medi o uso:", e instanceof Error ? e.message : e), null)) : null;
  const aviso = uso ? avisoDoBanco(uso, antes.bancoAvisado, agora) : null;
  await mutateDe(ADMIN, (d) => {
    d.saude = { ...(d.saude ?? {}), lembretesEm: agora.toISOString(), ...(uso ? { banco: { usados: uso.usados, em: agora.toISOString() } } : {}), ...(aviso ? { bancoAvisado: aviso.marca } : {}) };
  });
  if (parado >= HORAS_PARADO) {
    await comUsuario(ADMIN, () =>
      pushAll({ title: "Os lembretes ficaram parados", body: `O agendador ficou ${parado} horas sem rodar e já voltou. Se acontecer de novo, confira a Vercel e o GitHub.`, url: "/gestao#saude", tag: "saude" }),
    ).catch(() => 0);
  }
  if (aviso) await comUsuario(ADMIN, () => pushAll({ title: aviso.title, body: aviso.body, url: "/gestao#saude", tag: "saude" })).catch(() => 0);
  await conferirBackup(agora).catch(() => 0);
  return parado;
}

const TEXTO_DO_BANCO: Record<"50" | "80" | "ritmo", (pc: number) => { title: string; body: string }> = {
  "50": (pc) => ({ title: "O banco de dados passou da metade do mês", body: `Já usou ${pc}% do limite grátis deste mês. Nada parou; vale olhar o que está gastando em Gestão → O app → Saúde.` }),
  "80": (pc) => ({ title: "O banco de dados está perto do limite", body: `Já usou ${pc}% do limite grátis deste mês. Se chegar a 100%, o app para de abrir até o mês virar. Veja em Gestão → O app → Saúde.` }),
  ritmo: (pc) => ({ title: "O banco de dados está gastando rápido", body: `Usou ${pc}% do limite grátis até agora e, neste ritmo, ele acaba antes do fim do mês. Veja em Gestão → O app → Saúde.` }),
};

/**
 * O aviso do uso do banco que cabe agora, ou nenhum: passou da metade, passou de 80%, ou o ritmo estoura antes do
 * fim do mês. Um aviso por nível por mês; o do ritmo não repete se já houve algum aviso no mês.
 */
export function avisoDoBanco(u: UsoDoBanco, jaAvisado: string | undefined, agora: Date = new Date()): { marca: string; title: string; body: string } | null {
  const nivel = nivelDoAviso(u);
  if (!nivel) return null;
  const mes = agora.toISOString().slice(0, 7);
  const marca = `${mes}:${nivel}`;
  if (jaAvisado === marca) return null;
  const jaNoMes = jaAvisado?.startsWith(`${mes}:`) ? jaAvisado.slice(mes.length + 1) : null;
  // não volta de um aviso mais forte para um mais fraco
  if (nivel === "ritmo" && jaNoMes) return null;
  if (nivel === "50" && jaNoMes === "80") return null;
  return { marca, ...TEXTO_DO_BANCO[nivel](Math.round(u.fracao * 100)) };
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
      pushAll({ title: "O backup não está rodando", body: s.backupFalhou ? `O último backup ${s.backupFalhou}. Veja em Gestão → O app → Cópias de segurança.` : `Faz ${h} horas sem backup automático. Veja em Gestão → O app → Cópias de segurança.`, url: "/gestao#backup", tag: "saude" }),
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
      pushAll({ title: "Guarde a cópia do mês", body: "Um toque em Gestão → O app → Cópias de segurança → Baixar backup guarda os dados também fora da Vercel.", url: "/gestao#backup", tag: "backup" }),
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
        body: `${TEXTO_FALHA[tipo][0].toUpperCase()}${TEXTO_FALHA[tipo].slice(1)} (${r.falhas} falhas seguidas). As mensagens seguem pelo leitor próprio; fotos e extratos esperam. Veja Gestão → O app → Claude.`,
        url: "/gestao#claude",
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
