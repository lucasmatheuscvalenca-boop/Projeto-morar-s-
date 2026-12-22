// "paguei a fatura do Inter", "paguei a fatura da Claro", "paguei a fatura de novembro": de qual fatura a pessoa fala.
import { cartoesDaPista } from "./cartoesVisual";
import { addMonths, monthDiff, monthName } from "./dates";
import { cartaoDaPrevisao, type CartaoCfg } from "./finance";
import { fold } from "./text";

const NUMERO_DO_MES: Record<string, number> = Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => [fold(monthName(`2026-${String(i + 1).padStart(2, "0")}`)), i + 1]),
);

/** Palavras que não dizem de quem é a fatura ("o resto da fatura do cartão que vence hoje"). */
const ENCHE = new Set(
  ("a o as os um uma e de do da dos das desse dessa deste desta esse essa este esta aquele aquela no na nos nas em com por pelo pela pro pra para que " +
    "meu minha meus minhas nosso nossa eu ja so la ai app aqui " +
    "fatura faturas cartao cartoes credito boleto conta contas pagamento valor " +
    "atual passado passada proximo proxima anterior mes ano dia hoje ontem agora vem venceu vence vencida atrasada atrasado " +
    "tudo toda todo inteira inteiro total completa completo resto restante parte pedaco metade minimo minima aberta aberto fechada fechado antecipado adiantado adiantada " +
    "paguei pagamos pagar pago paga adiantei adiantamos antecipei antecipamos quitei quitamos pix debito dinheiro reais real rs r").split(" "),
);

export interface FaturaPedida {
  /** De um cartão daqui (ou de dois do mesmo banco). Vazio: a pessoa não disse qual. */
  cartoes?: string[];
  /** Não é de um cartão daqui: "da Claro", "do Itaú" que não está cadastrado. */
  outra?: string;
  /** O mês que a pessoa disse (1 a 12). */
  mes?: number;
}

export function faturaPedida(descricao: string, cartoes: CartaoCfg[]): FaturaPedida {
  const palavras = fold(descricao).split(/[^a-z0-9]+/).filter(Boolean);
  const mes = palavras.map((p) => NUMERO_DO_MES[p]).find(Boolean);
  const comMes = mes ? { mes } : {};
  const sobra = palavras.filter((p) => !ENCHE.has(p) && !NUMERO_DO_MES[p] && !/^\d+$/.test(p)).join(" ");
  if (!sobra || !cartoes.length) return comMes;
  // o nome do cartão, o banco dele ou o modelo; e, com um cartão só e sem nome, um banco conhecido é o dele
  const id = cartaoDaPrevisao(`fatura ${sobra}`, cartoes);
  if (id && id !== "*") return { cartoes: [id], ...comMes };
  const achados = cartoesDaPista(sobra, cartoes);
  if (achados.length) return { cartoes: achados.map((x) => x.id), ...comMes };
  return { outra: sobra, ...comMes };
}

/** O mês (1 a 12) dito, no ano mais perto de `perto` ("novembro" em janeiro de 2027 é o de 2026). */
export function mesMaisPerto(mes: number, perto: string): string {
  let melhor = perto;
  let menor = Infinity;
  for (let k = -6; k <= 5; k++) {
    const key = addMonths(perto, k);
    if (Number(key.slice(5, 7)) !== mes) continue;
    const dist = Math.abs(monthDiff(perto, key));
    if (dist < menor) { menor = dist; melhor = key; }
  }
  return melhor;
}
