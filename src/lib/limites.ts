// Limite por mês de cada categoria: avisa uma vez ao chegar em 80% e outra ao passar de 100%.
import { todayISO } from "./dates";
import { computeAll } from "./finance";
import { money, pct } from "./money";
import { pushAll } from "./push";
import { datasetOf } from "./repo";
import { quatroPorDia } from "./quatroAvisos";
import { mutate, readDoc, type Doc } from "./store";

export interface AvisoLimite {
  categoria: string;
  total: number;
  limite: number;
  passou: boolean;
  texto: string;
}

/** Os limites que chegaram em 80% ou passaram de 100% e ainda não foram avisados (com a chave de cada aviso). */
export function limitesParaAvisar(d: Pick<Doc, "limites" | "sent"> & Parameters<typeof datasetOf>[0], month: string, today: string): (AvisoLimite & { key: string })[] {
  const lim = d.limites ?? {};
  if (!Object.keys(lim).length) return [];
  const m = computeAll(datasetOf(d), today).months.find((v) => v.key === month);
  if (!m) return [];
  const out: (AvisoLimite & { key: string })[] = [];
  for (const g of m.porCategoria) {
    const limite = lim[g.categoria];
    if (!limite || limite <= 0) continue;
    const r = g.total / limite;
    const nivel = r >= 1 ? 100 : r >= 0.8 ? 80 : 0;
    if (!nivel) continue;
    const key = `limite:${month}:${g.categoria}:${nivel}`;
    if (d.sent.includes(key)) continue;
    const passou = nivel === 100;
    out.push({
      key,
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
}

export async function avisarLimites(month: string, today: string = todayISO(), enviarPush = true): Promise<AvisoLimite[]> {
  // na maioria das vezes não há aviso novo: só olha, sem gravar nada
  if (!limitesParaAvisar(await readDoc(), month, today).length) return [];
  const avisos: AvisoLimite[] = await mutate((d) => {
    const novos = limitesParaAvisar(d, month, today);
    for (const a of novos) d.sent.push(a.key);
    return novos.map(({ key: _key, ...a }) => a);
  });
  // nos 4 por dia não há notificação à parte: quem anotou pela conversa já leu na resposta
  if (enviarPush && avisos.length && !quatroPorDia(await readDoc())) {
    for (const a of avisos) {
      await pushAll({ title: a.passou ? `${a.categoria}: passou do limite` : `${a.categoria}: ${pct(a.total / a.limite)} do limite`, body: `${money(a.total)} de ${money(a.limite)} este mês.`, url: "/", tag: `limite-${a.categoria}` }).catch(() => 0);
    }
  }
  return avisos;
}

/** Anotou por uma tela, onde não há resposta que conte: nos 4 por dia, o limite entra no próximo dos quatro. */
export async function avisarLimitesDaTela(month: string): Promise<void> {
  if (!quatroPorDia(await readDoc())) await avisarLimites(month);
}
