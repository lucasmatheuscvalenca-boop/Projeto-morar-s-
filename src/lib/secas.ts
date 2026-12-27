// A anotação seca ("uber 25", "50 no mercado"): a única escrita solta que o app grava sem ninguém ler antes. A conta é
// fechada por dentro: fora o valor, só passa o que o app conhece pelo nome inteiro ou o que a pessoa já usou. Uma palavra a
// mais que ele não conhece ("pd compra um tenis de 300", "nada de mercado 50") pode mudar o sentido, e quem lê é o cérebro.
import { nomeConhecido, type RegraCat } from "./categorias";
import { fold } from "./text";

const NUMERO = /(?:r\$ ?)?\d{1,5}(?:[.,]\d{1,2})?(?: (?:reais|real)\b)?/;
/** a data simples e a forma de pagamento, que o leitor do app entende sozinho */
const HOJE_E_FORMA = /(?:^| )(?:(?:de )?hoje|em dinheiro|(?:no )?debito|a vista|avista)(?= |$)/g;
/** antes da primeira coisa ("no mercado", "um lanche") e entre duas ("lanche da escola", "uber pra casa") */
const ABRE = /^(?:n[ao]s?|em|de|d[ao]|o|a|uma?)$/, LIGA = /^(?:n[ao]s?|em|de|d[ao]s?|o|a|uma?|com|pr[ao])$/;
/** "vem" é o cartão do ônibus no Recife, e também "o mercado vem 50" */
const DUBIO = /^vem$/;

export interface NomesDela { bills: { conta: string }[]; regrasCategoria?: RegraCat[]; categoriasProprias?: string[] }

const limpo = (t: string) => fold(t).replace(/\s+/g, " ").trim();

/** Todas as palavras são coisa conhecida? `nomes`: outros nomes que valem (as contas de todo mês, no "paguei a luz"). */
export function soTemCoisaConhecida(texto: string, d: NomesDela, nomes: string[] = []): boolean {
  const resto = limpo(texto).replace(/[\s.!]+$/, "").replace(/^paguei (?:(?:a |o )?conta d[aeo] )?/, "").replace(NUMERO, " ").replace(/^gastei (?: *com )?/, "");
  const palavras = limpo(limpo(resto).replace(HOJE_E_FORMA, " ")).split(" ").filter(Boolean);
  if (!palavras.length || palavras.length > 9) return false;
  const dela = new Set([...d.bills.map((b) => b.conta), ...(d.regrasCategoria ?? []).filter((r) => !r.tudo).map((r) => r.termo), ...(d.categoriasProprias ?? []), ...nomes].map(limpo).filter((n) => n.length > 1));
  /** daqui (depois das palavras de ligação) até o fim, é uma coisa conhecida atrás da outra? */
  const fecha = (i: number, liga: RegExp): boolean => {
    for (let j = i; j < palavras.length; j++) {
      for (let k = j + 1; k <= palavras.length; k++) {
        const nome = palavras.slice(j, k).join(" ");
        if ((dela.has(nome) || (nomeConhecido(nome) && !DUBIO.test(nome))) && (k === palavras.length || fecha(k, LIGA))) return true;
      }
      if (!liga.test(palavras[j])) return false;
    }
    return false;
  };
  return fecha(0, ABRE);
}
