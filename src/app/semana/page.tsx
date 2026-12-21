// Minha semana: o cartão do fechamento (o mesmo da sexta) e a versão sem valores, para compartilhar.
import { redirect } from "next/navigation";
import { AbrirConversa } from "@/components/Gestos";
import { SemanaCompartilhar } from "@/components/SemanaCompartilhar";
import { TopBar } from "@/components/TopBar";
import { todayISO } from "@/lib/dates";
import { semanaDeHoje } from "@/lib/resumoZap";
import { fimDaSemana, periodoSemana } from "@/lib/semana";
import { BLOQUEADO, usuarioAtual } from "@/lib/store";
import "../quadros.css";
import "./semana.css";

export const metadata = { title: "Minha semana · Meu Banqueiro" };
export const dynamic = "force-dynamic";

export default async function Semana() {
  if ((await usuarioAtual()) === BLOQUEADO) redirect("/login");
  const s = await semanaDeHoje(fimDaSemana(todayISO())).catch(() => null);
  return (
    <main className="wrap">
      <TopBar titulo="Minha semana" voltar="/resumo" />
      {s?.n ? (
        <SemanaCompartilhar periodo={periodoSemana(s)} />
      ) : (
        <section className="qd-cartao solto sem-vazio">
          <h2 className="qd-h2">Nenhum gasto nesta semana</h2>
          <p className="qd-nota">Quando você anotar o primeiro, o cartão da sua semana aparece aqui, pronto para compartilhar.</p>
          <AbrirConversa className="btn primary" texto="gastei ">Anotar um gasto</AbrirConversa>
        </section>
      )}
    </main>
  );
}
