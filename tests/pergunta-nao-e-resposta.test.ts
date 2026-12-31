// Depois de "paguei 500 do aluguel" (com a pergunta no ar) ou de "paguei a internet 89,90" (com o botão "Foi só uma parte"), perguntar "o que
// falta pagar?" ou falar das outras contas não é a resposta: o app abria ou fechava a conta sem ela pedir (o Juiz, 31/12). Dados inventados.
import assert from "node:assert/strict";
import { test } from "node:test";
import { base, conta, pessoa, type Doc } from "./pendente-base";

const casa = base({ tudo: true, semComissao: true, mercado: 500, mexe: (d) => {
  d.recurring.push(conta(21, "Aluguel", 1200, 5), conta(24, "Faxina", 100, 1, { semana: 5 }));
  for (const month of ["2026-10", "2026-11", "2026-12"]) for (const recurringId of [21, 24]) d.recurringPaid.push({ recurringId, month, pago: true, paidAt: `${month}-20T12:00:00Z` });
} });
const foto = (d: Doc) => JSON.stringify([d.bills, d.recurring, d.recurringPaid.filter((p) => p.pago), d.aindaDevo ?? {}]);
const COM = { resposta: "Combinado." };
for (const abre of ["paguei a internet 89,90", "paguei 500 do aluguel", "paguei 80 da faxina"]) {
  test(`${abre}: a pergunta seguinte não muda nada`, () => pessoa(casa, "2026-12-08", async (f) => {
    await f.dia("2027-01-08", 11);
    const inicio = await f.ler();
    for (const t of ["o que falta pagar?", "o que falta pagar", "o que falta?", "contas que faltam", "falta pagar o que?", "me mostra o que falta pagar", "o que eu ainda devo?", "não devo mais nada?", "as outras eu pago dia 10", "o resto das contas só dia 10", "ainda devo as outras contas", "amanhã pago as outras"]) for (const claude of [null, COM]) {
      await f.muda((d) => { for (const k of Object.keys(d) as (keyof Doc)[]) if (!(k in inicio)) delete d[k]; Object.assign(d, structuredClone(inicio)); });
      await f.diz(abre, null, "whatsapp");
      const era = foto(await f.ler()), r = await f.diz(t, claude, "whatsapp");
      assert.equal(foto(await f.ler()), era, `${abre} / ${t} → ${r}`);
    }
  }));
}
test("a resposta de verdade continua valendo", () => pessoa(casa, "2026-12-08", async (f) => {
  await f.dia("2027-01-08", 11);
  const inicio = await f.ler();
  for (const t of ["o que falta eu pago dia 20", "o resto dia 25", "falta o resto", "faltam 700", "foi só uma parte, ok?", "uma parte, o resto dia 25"]) {
    await f.muda((d) => { for (const k of Object.keys(d) as (keyof Doc)[]) if (!(k in inicio)) delete d[k]; Object.assign(d, structuredClone(inicio)); });
    await f.diz("paguei 500 do aluguel", null, "whatsapp");
    assert.match(await f.diz(t, null, "whatsapp"), /^Pago: R\$ 500,00 de Aluguel\. Faltam R\$ 700,00/, t);
  }
}));
// O cérebro respondeu outro assunto e fez a pergunta dele: "2" é a resposta dessa pergunta, e não o segundo botão do aluguel (o CEO, 31/12)
test("depois de outro assunto, a pergunta do aluguel já não vale", () => pessoa(casa, "2026-12-08", async (f) => {
  await f.dia("2027-01-08", 11);
  const inicio = await f.ler();
  for (const [outro, resposta] of [["posso comprar um tênis?", "Dá, sim. Vai ser à vista ou parcelado?"], ["que parte?", "A parte do aluguel que você já pagou. Quer que eu mude o valor da internet também?"]]) for (const t of ["2", "teve desconto", "mudou", "ficou em 700"]) {
    await f.muda((d) => { for (const k of Object.keys(d) as (keyof Doc)[]) if (!(k in inicio)) delete d[k]; Object.assign(d, structuredClone(inicio)); });
    await f.diz("paguei 500 do aluguel", null, "whatsapp");
    await f.diz(outro, { resposta }, "whatsapp");
    const era = foto(await f.ler()), r = await f.diz(t, COM, "whatsapp");
    assert.equal(foto(await f.ler()), era, `${outro} / ${t} → ${r}`);
  }
}));
