import { notFound, redirect } from "next/navigation";
import { MesView } from "@/components/MesView";
import { isMonthKey, monthKeyOf, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Mes({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ completo?: string }> }) {
  const { key } = await params;
  const { completo } = await searchParams;
  if (!isMonthKey(key)) notFound();
  if (key === monthKeyOf(todayISO()) && !completo) redirect("/");
  return (
    <main className="wrap">
      <MesView mes={key} completo={Boolean(completo)} />
    </main>
  );
}
