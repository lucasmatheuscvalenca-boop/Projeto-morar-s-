import { cookies } from "next/headers";
import { THEME_COOKIE, themeById } from "@/lib/themes";
import { SempreEscuro } from "./SempreEscuro";

/** Põe a tela no escuro do app (ver SempreEscuro) e lembra a aparência da pessoa para devolver na saída. */
export async function TelaEscura() {
  return <SempreEscuro volta={themeById((await cookies()).get(THEME_COOKIE)?.value).id} />;
}
