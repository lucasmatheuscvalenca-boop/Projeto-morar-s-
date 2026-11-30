import Link from "next/link";
import { addBillAction } from "@/app/actions";
import { TopBar } from "@/components/TopBar";
import { IconChevL } from "@/components/icons";
import { QuickInput } from "@/components/QuickInput";
import { Section } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { ehCLT } from "@/lib/perfil";
import { readDoc } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function Novo() {
  const hoje = todayISO();
  const clt = await ehCLT((await readDoc()).settings);
  return (
    <main className="wrap">
      <TopBar><Link href="/" className="mes-nav"><IconChevL /><span>Mês</span></Link></TopBar>
      <header className="a-head"><div><h1>Lançar</h1><div className="sub">Formulário completo. No dia a dia, o botão + é mais rápido.</div></div></header>
      <div className="card stack">
        <div className="small muted">Escreva do seu jeito, como numa conversa: “gastei 45,90 no mercado”, “paguei o telefone”, {clt ? "“recebi o salário”" : "“recebi 900 do Dr. Silva”"}, “guardei 1000”.</div>
        <QuickInput />
      </div>

      <Section title="Ou preencha">
        <form action={addBillAction} className="card stack">
          <input type="hidden" name="volta" value="/" />
          <div className="fields">
            <label className="field full"><span>O que foi</span><input className="input" name="conta" placeholder="Mercado" required /></label>
            <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" placeholder="0,00" required /></label>
            <label className="field"><span>Data</span><input className="input" type="date" name="data" defaultValue={hoje} /></label>
            <label className="field"><span>Tipo</span><select className="input" name="tipo"><option>Variável</option><option>Fixa</option></select></label>
            <label className="check"><input type="checkbox" name="pago" defaultChecked /> Já pago</label>
            <label className="check full"><input type="checkbox" name="noCartao" /> Foi no cartão de crédito (vai para a fatura)</label>
          </div>
          <button className="btn primary">Lançar</button>
        </form>
      </Section>
    </main>
  );
}
