import { redirect } from "next/navigation";
import { monthKeyOf, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default function MesAtual() {
  redirect(`/mes/${monthKeyOf(todayISO())}`);
}
