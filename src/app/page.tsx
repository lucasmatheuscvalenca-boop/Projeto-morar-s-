import { MesView } from "@/components/MesView";
import { redirect } from "next/navigation";
import { ADMIN, BLOQUEADO, listarUsuarios, readDoc, usuarioAtual } from "@/lib/store";
import { InstalarAviso } from "@/components/InstalarApp";
import { ComecoCartao } from "@/components/ComecoCartao";
import { monthKeyOf, todayISO } from "@/lib/dates";
import { avisoDeVencimento, ligacaoDoZap, situacaoAtual } from "@/lib/acesso";
import { chegadaAtiva, passosDaChegada } from "@/lib/comeco";

export const dynamic = "force-dynamic";

/** Início: o mês de hoje, com as contas (a conversa fica no botão Anotar e, no computador, ao lado). */
export default async function Inicio() {
  const uid = await usuarioAtual();
  const pessoa = uid !== ADMIN && uid !== BLOQUEADO;
  // (a lista das pessoas fica guardada por alguns segundos; antes de mandar alguém de volta, confere a de agora)
  const eu = async (fresco: boolean) => (await listarUsuarios(fresco)).find((u) => u.id === uid);
  // conta nova que ainda não disse como recebe: a pergunta vem antes do app
  if (pessoa && (await eu(false))?.perguntarRenda && (await eu(true))?.perguntarRenda) redirect("/bem-vindo");
  // sem acesso liberado: a tela do acesso (sem montar o mês, que tentaria gravar e daria erro)
  if (pessoa && (await situacaoAtual()) !== "liberado") redirect("/acesso");
  // boas-vindas pela metade (o app na tela ou o WhatsApp faltando, sem ter tocado em "Abrir o app"): continua de lá.
  // É o que leva quem acabou de pôr o app na tela, e abriu pelo ícone, de volta ao passo seguinte.
  const noMeio = (u: Awaited<ReturnType<typeof eu>>) => Boolean(u?.trilho) && !(u?.naTelaEm && u?.whatsapp);
  if (pessoa && noMeio(await eu(false)) && noMeio(await eu(true))) redirect("/bem-vindo");
  const hoje = todayISO();
  let u = pessoa ? await eu(false) : undefined;
  // falta ligar o WhatsApp: confere agora (quem acabou de mandar o código volta para cá e já vê o passo seguinte)
  if (u && !u.whatsapp) u = await eu(true);
  const doc = u ? await readDoc() : null;
  const chegando = u && doc && chegadaAtiva(doc, u, hoje) ? passosDaChegada(doc, u).map((p) => ({ chave: p.chave, ok: p.ok, modelo: p.modelo })) : null;
  // o código à mostra no cartão: um toque abre o WhatsApp com ele já escrito
  const zap = chegando && u ? await ligacaoDoZap(u) : null;
  // os dias de acesso estão acabando: aparece no Início também (nem todo mundo liga as notificações)
  const acaba = u ? avisoDeVencimento(u, hoje) : null;
  const prazo = acaba ? { titulo: acaba.titulo.replace(/(\d+) dias$/, "$1\u00a0dias"), sub: u!.acesso!.status === "teste" ? "escolha o plano para seguir\u00a0anotando" : "renove para seguir\u00a0anotando" } : null;
  return (
    <main className="wrap largo">
      {!chegando && <InstalarAviso />}
      <MesView mes={monthKeyOf(hoje)} prazo={prazo} comeco={chegando ? <ComecoCartao passos={chegando} zap={zap} /> : undefined} />
    </main>
  );
}
