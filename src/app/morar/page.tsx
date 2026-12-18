import { redirect } from "next/navigation";

/** O Morar Só virou uma meta editável: fica na aba Plano. */
export default function Morar() {
  redirect("/plano");
}
