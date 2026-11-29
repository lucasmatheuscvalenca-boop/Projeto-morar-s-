import { cookies } from "next/headers";
import { OCULTAR_COOKIE } from "@/lib/ocultar";
import { OlhoBotao } from "./OlhoBotao";

export async function Olho() {
  const inicial = (await cookies()).get(OCULTAR_COOKIE)?.value === "1";
  return <OlhoBotao inicial={inicial} />;
}
