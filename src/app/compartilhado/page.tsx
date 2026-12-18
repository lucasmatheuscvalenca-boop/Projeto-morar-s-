// Android: o comprovante chega pelo Compartilhar (o app instalado aparece na lista). O service worker guarda o
// arquivo no aparelho e manda para cá; esta tela anota sozinha em 3 segundos, com a nota opcional e o Desfazer.
import { TopBar } from "@/components/TopBar";
import { Compartilhado } from "./Compartilhado";

export const dynamic = "force-dynamic";

export default function CompartilhadoPage() {
  return (
    <main className="wrap sub-largo">
      <TopBar titulo="Comprovante" voltar="/" />
      <Compartilhado />
    </main>
  );
}
