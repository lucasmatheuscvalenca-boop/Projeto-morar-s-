import { MesView } from "@/components/MesView";
import { monthKeyOf, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** O mês de hoje, inteiro (no caminho "Conversa" o início é a conversa). */
export default function MesAtual() {
  return (
    <main className="wrap largo">
      <MesView mes={monthKeyOf(todayISO())} />
    </main>
  );
}
