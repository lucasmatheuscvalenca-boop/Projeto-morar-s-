// Os últimos erros do app ficam guardados no documento do administrador (Gestão → O app → Saúde),
// porque o plano gratuito da Vercel apaga os registros em 1 hora. Só o lugar e a mensagem do erro, sem valores.
import { ADMIN, mutateDe } from "./store";

const MAX = 50;

/** Anota um erro (sem nunca falhar por causa disso). */
export async function registrarErro(onde: string, e: unknown): Promise<void> {
  console.error(`[${onde}]`, e);
  const msg = (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
  // pedido de quem não está dentro (ou não pode): não é defeito do app e não merece uma gravação por pedido
  if (/^(Entre de novo\.|Sessão encerrada\. Entre de novo\.|Só o administrador pode fazer isto\.|Seu acesso não está liberado\.)$/.test(msg)) return;
  // tela aberta desde antes de uma atualização: o app recarrega sozinho, não é defeito
  if (/^Failed to find Server Action/.test(msg)) return;
  try {
    await mutateDe(ADMIN, (d) => {
      const erros = d.saude?.erros ?? [];
      const agora = new Date().toISOString();
      const ultimo = erros[erros.length - 1];
      // o mesmo erro de novo na mesma hora: só conta mais um
      if (ultimo && ultimo.onde === onde.slice(0, 80) && ultimo.msg === msg && Date.parse(agora) - Date.parse(ultimo.em) < 3600_000) {
        ultimo.n = (ultimo.n ?? 1) + 1;
        ultimo.em = agora;
      } else erros.push({ em: agora, onde: onde.slice(0, 80), msg });
      d.saude = { ...(d.saude ?? {}), erros: erros.slice(-MAX) };
    });
  } catch {
    // se nem isso der para gravar, fica só o registro da Vercel
  }
}
