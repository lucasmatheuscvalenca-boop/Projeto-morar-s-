import { MesView } from "@/components/MesView";
import { redirect } from "next/navigation";
import { ADMIN, BLOQUEADO, listarUsuarios, usuarioAtual } from "@/lib/store";
import { InstalarAviso } from "@/components/InstalarApp";
import { monthKeyOf, todayISO } from "@/lib/dates";
import { situacaoAtual } from "@/lib/acesso";

export const dynamic = "force-dynamic";

/** Início: o mês de hoje, com as contas (a conversa fica no botão Anotar e, no computador, ao lado). */
export default async function Inicio() {
  const uid = await usuarioAtual();
  // conta nova que ainda não disse como recebe: a pergunta vem antes do app
  // (a lista das pessoas fica guardada por alguns segundos; antes de mandar alguém de volta, confere a de agora)
  const falta = async (fresco: boolean) => Boolean((await listarUsuarios(fresco)).find((u) => u.id === uid)?.perguntarRenda);
  if (uid !== ADMIN && uid !== BLOQUEADO && (await falta(false)) && (await falta(true))) redirect("/bem-vindo");
  // sem acesso liberado: a tela do acesso (sem montar o mês, que tentaria gravar e daria erro)
  if (uid !== ADMIN && uid !== BLOQUEADO && (await situacaoAtual()) !== "liberado") redirect("/acesso");
  return (
    <main className="wrap largo">
      <InstalarAviso />
      <MesView mes={monthKeyOf(todayISO())} />
    </main>
  );
}
