import { redirect } from "next/navigation";

/** As metas agora moram na aba Plano (tocar numa abre a folha para guardar, mudar ou apagar). */
export default function Planos() {
  redirect("/plano");
}
