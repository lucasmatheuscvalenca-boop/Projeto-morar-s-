// Limite por mês de cada categoria: avisa uma vez ao chegar em 80% e outra ao passar de 100%.
import { todayISO } from "./dates";
import { computeAll } from "./finance";
import { money, pct } from "./money";
import { pushAll } from "./push";
import { datasetOf } from "./repo";
import { mutate } from "./store";

export interface AvisoLimite {
  categoria: string;
  total: number;
  limite: number;
  passou: boolean;
  texto: string;
}

export async function avisarLimites(month: string, today: string = todayISO(), enviarPush = true): Promise<AvisoLimite[]> {
  const avisos = await mutate((d) => {
    const lim = d.limites ?? {};
    if (!Object.keys(lim).length) return [] as AvisoLimite[];
    const m = computeAll(datasetOf(d), today).months.find((v) => v.key === month);
    if (!m) return [] as AvisoLimite[];
    const out: AvisoLimite[] = [];
    for (const g of m.porCategoria) {
      const limite = lim[g.categoria];
      if (!limite || limite <= 0) continue;
      const r = g.total / limite;
      const nivel = r >= 1 ? 100 : r >= 0.8 ? 80 : 0;
      if (!nivel) continue;
      const key = `limite:${month}:${g.categoria}:${nivel}`;
      if (d.sent.includes(key)) continue;
      d.sent.push(key);
      const passou = nivel === 100;
      out.push({
        categoria: g.categoria,
        total: g.total,
        limite,
        passou,
        texto: passou
          ? `${g.categoria}: passou do limite. ${money(g.total)} de ${money(limite)} no mês.`
          : `${g.categoria}: ${pct(r)} do limite. ${money(g.total)} de ${money(limite)} no mês.`,
      });
    }
    return out;
  });
  if (enviarPush) {
    for (const a of avisos) {
      await pushAll({ title: a.passou ? `${a.categoria}: passou do limite` : `${a.categoria}: ${pct(a.total / a.limite)} do limite`, body: `${money(a.total)} de ${money(a.limite)} este mês.`, url: "/", tag: `limite-${a.categoria}` }).catch(() => 0);
    }
  }
  return avisos;
}
