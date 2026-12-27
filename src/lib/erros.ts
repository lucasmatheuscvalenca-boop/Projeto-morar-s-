// Os últimos erros do app ficam guardados no documento do administrador (Gestão → O app → Saúde),
// porque o plano gratuito da Vercel apaga os registros em 1 hora. Só o lugar e a mensagem do erro, sem valores.
import { semSegredos } from "./segredos";
import { ADMIN, mutateDe } from "./store";

const MAX = 50;

/** CNPJ, CPF ou telefone com DDD, com ou sem pontos. Na conversa, um número solto pode ser valor; num erro, não. Os códigos do Asaas (pay_123…) ficam. */
const DOCUMENTO = /(?<!r\$ ?)(?<![\w,.-])(?:\d{2}\.?\d{3}\.?\d{3}[/ ]?\d{4}[- ]?\d{2}|\d{3}[. ]?\d{3}[. ]?\d{3}[- ]?\d{2}|\+?(?:55[ .-]?)?\(?\d{2}\)?[ .-]?(?:9[ .-]?)?\d{4}[ .-]?\d{4})(?![\w-]|[.,]\d)/gi;
/** O telefone sem o DDD: o celular tem nove números e começa com 9; o fixo, só com o traço ou com a palavra na frente. "2026-2027" e "2026-1227" são datas. */
const SEM_DDD = /(?<!r\$ ?)(?<![\w,.-])(?:9[ .-]?\d{4}[ -]?\d{4}|(?!(?:19|20)\d\d-(?:(?:19|20)\d\d|(?:0[1-9]|1[0-2])\d\d))[2-5]\d{3}-\d{4}|(?<=(?:fone|celular|phone|whats\w*|(?<![a-z])tel\.?)\W{0,4}(?:(?:número|informado|é)\W{1,3})?)\d{4}[ -]?\d{4})(?![\w-]|[.,]\d)/gi;
/** O Asaas repete no erro o que a pessoa digitou para pagar: CPF, CNPJ, telefone, e-mail e chave Pix saem daqui. */
export const semDadosPessoais = (t: string): string => semSegredos(t, false).replace(DOCUMENTO, "(número escondido)").replace(SEM_DDD, "(número escondido)");

/** Anota um erro (sem nunca falhar por causa disso). */
export async function registrarErro(onde: string, e: unknown): Promise<void> {
  const cru = e instanceof Error ? (e.stack ?? e.message) : String(e), limpo = semDadosPessoais(cru);
  console.error(`[${onde}]`, limpo === cru ? e : limpo);
  const msg = semDadosPessoais((e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ")).slice(0, 300);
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
