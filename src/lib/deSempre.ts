// "De sempre": os gastos que a pessoa mais repete (Uber 18, Café 8), para anotar com um toque na conversa.
import { addDays, diaLocal } from "./dates";
import type { Bill } from "./finance";
import { capitalize, fold } from "./text";

export interface DeSempre {
  /** o que aparece no botão: "Uber 18" */
  rotulo: string;
  /** o que vai para a conversa: "uber 18" */
  texto: string;
  /** o valor quase sempre é o mesmo: um toque já anota; senão, o toque deixa mudar o valor antes */
  fixo: boolean;
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ","));

export function deSempre(bills: Bill[], hoje: string, max = 6): DeSempre[] {
  const desde = addDays(hoje, -60);
  const grupos = new Map<string, { nome: string; valores: number[]; cartao: number }>();
  for (const b of bills) {
    if (b.origem === "planilha" || !b.createdAt || diaLocal(b.createdAt) < desde) continue;
    if (b.valor <= 0 || b.valor > 200) continue; // o dia a dia; compra grande não é "de sempre"
    const k = fold(b.conta).trim();
    if (!k) continue;
    const bruto = b.conta.trim();
    const g = grupos.get(k) ?? { nome: /[A-Z]/.test(bruto.slice(1)) ? bruto : capitalize(bruto), valores: [], cartao: 0 };
    g.valores.push(b.valor);
    if (b.noCartao) g.cartao++;
    grupos.set(k, g);
  }
  return [...grupos.values()]
    .filter((g) => g.valores.length >= 2)
    .sort((a, b) => b.valores.length - a.valores.length)
    .slice(0, max)
    .map((g) => {
      const conta = new Map<number, number>();
      for (const v of g.valores) conta.set(v, (conta.get(v) ?? 0) + 1);
      const [moda, vezes] = [...conta.entries()].sort((a, b) => b[1] - a[1])[0];
      const fixo = vezes / g.valores.length >= 0.5;
      const ord = [...g.valores].sort((a, b) => a - b);
      const valor = fixo ? moda : Math.round(ord[Math.floor((ord.length - 1) / 2)]);
      const noCartao = g.cartao > g.valores.length / 2;
      return { rotulo: `${g.nome} ${fmt(valor)}`, texto: `${g.nome.toLowerCase()} ${fmt(valor)}${noCartao ? " no cartão" : ""}`, fixo };
    });
}
