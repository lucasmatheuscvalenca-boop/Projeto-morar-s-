import { MesView } from "@/components/MesView";
import { InstalarAviso } from "@/components/InstalarApp";
import { monthKeyOf, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** Início: o mês de hoje, com as contas (a conversa fica no botão Anotar e, no computador, ao lado). */
export default function Inicio() {
  return (
    <main className="wrap largo">
      <InstalarAviso />
      <MesView mes={monthKeyOf(todayISO())} />
    </main>
  );
}
