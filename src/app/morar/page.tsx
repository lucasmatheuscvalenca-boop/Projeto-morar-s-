import { redirect } from "next/navigation";

/** O Morar Só virou um plano editável: tudo fica em Planos. */
export default function Morar() {
  redirect("/planos");
}
