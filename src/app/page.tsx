import { MesView } from "@/components/MesView";
import { monthKeyOf, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default function Inicio() {
  return (
    <main className="wrap largo">
      <MesView mes={monthKeyOf(todayISO())} />
    </main>
  );
}
