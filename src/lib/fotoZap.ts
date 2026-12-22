// A foto do perfil do banqueiro no WhatsApp acompanha a marca: quando o logo muda, o app põe o novo sozinho
// (na próxima rodada dos lembretes), sem ninguém precisar apertar o botão da Gestão.
import { urlDoApp, waConfig } from "./config";
import { todayISO } from "./dates";
import { ADMIN, mutateDe, readDocDe } from "./store";
import { trocarFotoPerfil } from "./whatsapp";

/** Muda junto com o desenho do arquivo: é o que diz ao app que há uma foto nova para pôr. */
export const FOTO_DA_MARCA = "virgula-1";
export const ARQUIVO_DA_FOTO = "/marca/whatsapp-perfil.jpg?v=3";

/** Põe o logo atual na foto do WhatsApp. Devolve null quando deu certo ou a frase do erro. */
export async function porLogoNoWhatsapp(base = urlDoApp()): Promise<string | null> {
  const cfg = waConfig(await readDocDe(ADMIN));
  if (!cfg.token || !cfg.phoneNumberId) return "Conecte o WhatsApp primeiro.";
  const r = await fetch(`${base}${ARQUIVO_DA_FOTO}`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const foto = r?.ok ? Buffer.from(await r.arrayBuffer()) : null;
  // só segue com um JPEG de verdade (uma página de erro nunca vira foto)
  if (!foto || foto[0] !== 0xff || foto[1] !== 0xd8) return "Não consegui abrir a imagem do logo. Tente de novo.";
  const erro = await trocarFotoPerfil(cfg, foto, "image/jpeg");
  if (erro) return `A Meta não aceitou: ${erro}`;
  await mutateDe(ADMIN, (d) => { d.saude = { ...(d.saude ?? {}), fotoZap: FOTO_DA_MARCA }; });
  return null;
}

/** Na rodada dos lembretes: troca a foto uma vez por marca. Se falhar, tenta de novo só no dia seguinte. */
export async function fotoDaMarcaEmDia(hoje = todayISO()): Promise<"em dia" | "sem whatsapp" | "amanhã" | "trocada" | { erro: string }> {
  const d = await readDocDe(ADMIN);
  if (d.saude?.fotoZap === FOTO_DA_MARCA) return "em dia";
  const cfg = waConfig(d);
  if (!cfg.token || !cfg.phoneNumberId) return "sem whatsapp";
  if (d.saude?.fotoZapTentou === hoje) return "amanhã";
  // marca antes de tentar: duas rodadas juntas (Vercel e GitHub) não trocam duas vezes
  await mutateDe(ADMIN, (x) => { x.saude = { ...(x.saude ?? {}), fotoZapTentou: hoje }; });
  const erro = await porLogoNoWhatsapp();
  return erro ? { erro } : "trocada";
}
