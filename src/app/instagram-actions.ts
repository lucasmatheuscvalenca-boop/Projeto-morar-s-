"use server";
// O que quem cuida do app faz em Gestão → Instagram. Nenhuma destas ações vale para outra pessoa.
import { revalidatePath } from "next/cache";
import { newVerifyToken } from "@/lib/config";
import { aprovarInsta, conectarInsta, configDe, desconectarInsta, ignorarInsta, olharInstagram, pensar } from "@/lib/instagram";
import { NOME_TIPO, type OndeInsta } from "@/lib/instaRegras";
import { ADMIN, exigirAdmin, mutateDe, type ModoInsta } from "@/lib/store";

type R = { erro?: string; msg?: string } | undefined;
const pronto = () => revalidatePath("/", "layout");
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function conectarInstaAction(_: R, f: FormData): Promise<R> {
  await exigirAdmin();
  const token = s(f, "token").replace(/\s+/g, "");
  const segredo = s(f, "segredo").replace(/\s+/g, "");
  if (!/^[\w-]{40,600}$/.test(token)) return { erro: "Essa chave de acesso não parece certa. Copie de novo na Meta, inteira." };
  if (!/^[0-9a-f]{32}$/i.test(segredo)) return { erro: "A chave secreta do aplicativo tem 32 letras e números. Copie de novo na Meta." };
  const r = await conectarInsta(token, segredo, newVerifyToken());
  if (!r.erro) pronto();
  return r;
}

export async function desconectarInstaAction(): Promise<void> {
  await exigirAdmin();
  await desconectarInsta();
  pronto();
}

const MODOS: ModoInsta[] = ["desligado", "teste", "ensaio", "sozinho"];
export async function modoInstaAction(_: R, f: FormData): Promise<R> {
  await exigirAdmin();
  const modo = s(f, "modo") as ModoInsta;
  if (!MODOS.includes(modo)) return { erro: "Escolha uma opção." };
  const soEste = s(f, "soEste").replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?].*$/, "").toLowerCase();
  if (modo === "teste" && !/^[a-z0-9._]{1,30}$/.test(soEste)) return { erro: "Escreva o @ do perfil que vai testar." };
  const r = await mutateDe(ADMIN, (d): R => {
    const antes = configDe(d);
    if (modo !== "desligado" && !d.secrets.igToken) return { erro: "Conecte o Instagram primeiro." };
    if (soEste && soEste === (antes.usuario ?? "").toLowerCase()) return { erro: "Teste com outro perfil: o app não responde a ele mesmo." };
    // sair do desligado ou do teste: só responde ao que chegar daqui para a frente
    const recomeca = modo !== "desligado" && (antes.modo === "desligado" || (antes.modo === "teste" && modo !== "teste"));
    d.instagram = { ...antes, modo, ...(soEste ? { soEste } : {}), ...(recomeca ? { ligadoEm: new Date().toISOString() } : {}) };
    return { msg: modo === "desligado" ? "Desligado. Ninguém recebe resposta." : modo === "teste" ? `Ligado só para @${soEste}.` : modo === "ensaio" ? "Ligado. Ele escreve e espera o seu ok." : "Ligado. Ele responde sozinho e deixa para você o que pede cuidado." };
  });
  pronto();
  return r;
}

export async function tetoInstaAction(_: R, f: FormData): Promise<R> {
  await exigirAdmin();
  const n = Number(s(f, "teto"));
  if (!Number.isInteger(n) || n < 0 || n > 500) return { erro: "Escolha um número de 0 a 500." };
  await mutateDe(ADMIN, (d) => { d.instagram = { ...configDe(d), teto: n }; });
  pronto();
  return { msg: "Salvo." };
}

export async function responderInstaAction(_: R, f: FormData): Promise<R> {
  await exigirAdmin();
  const r = await aprovarInsta(s(f, "id"), { publico: s(f, "publico"), privado: s(f, "privado") });
  if (!r.erro) pronto();
  return r;
}

export async function ignorarInstaAction(f: FormData): Promise<void> {
  await exigirAdmin();
  await ignorarInsta(s(f, "id"));
  pronto();
}

export async function olharInstaAction(): Promise<R> {
  await exigirAdmin();
  const r = await olharInstagram({ agora: true });
  pronto();
  if (r.erro) return { erro: r.erro };
  if (!r.olhou) return { msg: "Acabei de olhar. Tente daqui a pouco." };
  const n = (r.conta?.respondido ?? 0) + (r.conta?.esperando ?? 0) + (r.conta?.calado ?? 0);
  return { msg: n === 0 ? "Nada novo." : n === 1 ? "1 comentário novo." : `${n} comentários novos.` };
}

export type Simulado = { erro?: string; texto?: string; tipo?: string; publico?: string; privado?: string; destino?: string } | undefined;
/** Mostra o que ele responderia. Não manda nada e não gasta presente. */
export async function simularInstaAction(_: Simulado, f: FormData): Promise<Simulado> {
  await exigirAdmin();
  const texto = s(f, "texto").slice(0, 500);
  const onde: OndeInsta = s(f, "onde") === "direct" ? "direct" : "comentario";
  if (!texto) return { erro: "Escreva um comentário para testar." };
  const r = await pensar(texto, onde, { id: texto });
  const fala = Boolean(r.publico || r.privado);
  const trocar = (t: string | undefined) => t?.replaceAll("{dia}", "o dia em que vence").replaceAll("{link}", "[link só da pessoa]");
  return { texto, tipo: NOME_TIPO[r.tipo], publico: trocar(r.publico), privado: trocar(r.privado), destino: !fala && r.seguro ? "Fica quieto." : r.seguro ? "Pode responder sozinho." : fala ? "Espera o seu ok." : "Espera você escrever." };
}
