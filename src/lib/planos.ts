// Planos (antes "metas"): quanto quer ter e em quantos meses. O antigo Morar Só vira um plano editável.
import { addMonths, monthKeyOf, todayISO } from "./dates";
import { r2 } from "./money";
import { mutate, nextId, readDoc } from "./store";
import { fold } from "./text";

/** Uma vez só: se havia custos no Morar Só, cria o plano "Morar só" com o valor que ele calculava. */
export async function garantirPlanoMorar(): Promise<void> {
  const doc = await readDoc();
  if (doc.morarVirouPlano || !doc.morar.itens.length) return;
  await mutate((d) => {
    if (d.morarVirouPlano) return;
    d.morarVirouPlano = true;
    const mensal = d.morar.itens.filter((i) => i.tipo === "mensal").reduce((a, i) => a + i.valor, 0);
    const unico = d.morar.itens.filter((i) => i.tipo === "unico").reduce((a, i) => a + i.valor, 0);
    const alvo = r2(unico + Math.max(0, d.morar.mesesFolga) * mensal);
    if (alvo <= 0 || d.metas.some((m) => fold(m.nome).includes("morar"))) return;
    d.metas.push({ id: nextId(d, "meta"), nome: "Morar só", alvo, prazo: addMonths(monthKeyOf(todayISO()), 12), atual: 0 });
  });
}
