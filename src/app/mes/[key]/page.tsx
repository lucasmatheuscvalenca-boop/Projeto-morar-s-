import { notFound, redirect } from "next/navigation";
import { MesView } from "@/components/MesView";
import { isMonthKey, monthKeyOf, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Mes({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isMonthKey(key)) notFound();
  // o mês de hoje mora no início
  if (key === monthKeyOf(todayISO())) redirect("/");
  return (
    <main className="wrap largo">
      <MesView mes={key} />
    </main>
  );
}
