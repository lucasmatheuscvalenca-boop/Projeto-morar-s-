import { addBillAction } from "@/app/actions";
import { TopBar } from "@/components/TopBar";
import { QuickInput } from "@/components/QuickInput";
import { Section } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { ehCLT, exemploDeReceber } from "@/lib/perfil";
import { readDoc } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function Novo() {
  const hoje = todayISO();
  const s = (await readDoc()).settings;
  const clt = await ehCLT(s);
  return (
    <main className="wrap">
      <TopBar titulo="Lançar" voltar="/" />
      <div className="card stack">
        <div className="small muted">Escreva do seu jeito, como numa conversa: “gastei 45,90 no mercado”, “paguei o telefone”, “{exemploDeReceber(s, clt)}”, “guardei 1000”.</div>
        <QuickInput />
      </div>

      <Section title="Ou preencha">
        <form action={addBillAction} className="card stack">
          <input type="hidden" name="volta" value="/" />
          <div className="fields">
            <label className="field full"><span>O que foi</span><input className="input" name="conta" placeholder="Mercado" required /></label>
            <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" placeholder="0,00" required /></label>
            <label className="field"><span>Data</span><input className="input" type="date" name="data" defaultValue={hoje} min={`${Number(hoje.slice(0, 4)) - 9}-01-01`} max={`${Number(hoje.slice(0, 4)) + 9}-12-31`} /></label>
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
