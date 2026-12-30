// Antes de anotar: quando a mensagem pode cair no mês errado, o banqueiro pergunta em vez de adivinhar.
// A pergunta termina com as duas respostas prontas; no WhatsApp elas viram botões (zapUi.ts) e, tocando,
// a pessoa manda a frase certa. Sem estado guardado: a resposta é uma mensagem como outra qualquer.
import { daysInMonth, addMonths, monthKeyOf } from "./dates";
import { fold } from "./text";
import { FATURA_MUDOU } from "./totalDaFatura";

const MES = /\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b/;
/** já diz de quando é (ou é um pagamento): não precisa perguntar */
const JA_DIZ = /\b(mes|proxim[ao]|que vem|paguei|pago|pagar|pagamento|hoje|ontem|passad[ao]|adiantei|parcela)\b/;
/** "X valor dia N" que é cadastro, lembrete ou outra coisa que tem o caminho dela */
const NAO_E_GASTO = /\b(todo|toda|todos|cai|vence|vencimento|fecha|vou|vai|paguei|pagar|recebi|receber|salario|lembra|lembrar|marca|marcar|fatura|parcela|parcelas|guardar|guardei|mensal|fixa|fixo|emprestei|devolve|desde|ate|comissao|comissoes|reembolso|decimo|13o|bonus|premio|premiacao|participacao|plr|aposentadoria|pensao|adiantamento|rendimentos?|gorjetas?|freelas?|vend[aei]\w*|deve\w*|ping\w+|entr[ao]\w*|cair\w*|caiu|ganh\w+|bico|extra|cliente)\b|\d\s?x\b/;

const frase = (a: string, ta: string, b: string, tb: string) => `Para confirmar, responda *${a}* (${ta}) ou *${b}* (${tb}).`;

/** A pergunta a fazer antes de anotar, ou null quando a mensagem não deixa dúvida. */
export function perguntaAntes(text: string, today: string): string | null {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t || t.length > 80 || /\n/.test(text)) return null;
  const f = fold(t);

  // "fatura 1800", "a fatura do nubank deu 1.500": é a que ainda vai pagar ou uma que já pagou?
  const fat = f.match(/^(?:a |minha |o valor da )?fatura(?: d[oae] ([a-z0-9 ]{2,24}?))?(?: (?:deu|veio|vai ser|foi|ficou|fechou em|fechou|esta em|e|de))? ?(?:r\$ ?)?(\d[\d.,]*\d|\d)(?: reais)?[.!]?$/);
  // "a fatura do nubank é 900 e a luz é 180": são duas coisas
  // "a fatura do cartão subiu 80", "foi pra 1.360": ela conta que a fatura mudou, e "cartão subiu" não é nome de cartão
  if (fat && !/ (?:e|eh) .*\d/.test(fat[1] ?? "") && !FATURA_MUDOU.test(fat[1] ?? "") && !MES.test(f) && !JA_DIZ.test(f)) {
    const nome = fat[1] && !/^(cartao|cartao de credito|credito)$/.test(fat[1].trim()) ? ` do ${fat[1].trim()}` : "";
    const valor = fat[2];
    return `Essa fatura${nome} de *${valor}* é uma que você *ainda vai pagar* ou uma que *já pagou*? Pergunto para pôr no mês certo.\n\n${frase(`próxima fatura${nome} ${valor}`, "Ainda vou pagar", `paguei a fatura${nome} ${valor}`, "Já paguei")}`;
  }

  // "mercado 180 dia 20", mandado antes do dia 20: foi no mês passado ou ainda vai ser?
  const dia = t.match(/^(.{2,40}?) (?:r\$ ?)?(\d[\d.,]*\d|\d)(?: reais)? (?:no )?dia (\d{1,2})[.!]?$/i);
  // "minha internet é 99 dia 20", "a luz vem 200 dia 20": está contando a conta, e não um gasto
  if (dia && !NAO_E_GASTO.test(f) && !MES.test(f) && !/^(?:o |a )?(?:meu|minha) .*\b(?:e|eh|custa|fica|sai)$|\b(?:vem|vira)$/.test(fold(dia[1]))) {
    const n = Number(dia[3]);
    const hoje = Number(today.slice(8, 10));
    if (n >= 1 && n <= 31 && n > hoje) {
      const mm = (k: string) => k.slice(5, 7);
      // novembro não tem dia 31: o botão falava em "31/11"
      const ant = addMonths(monthKeyOf(today), -1);
      const passado = `${Math.min(n, daysInMonth(Number(ant.slice(0, 4)), Number(ant.slice(5, 7))))}/${mm(ant)}`;
      const vem = `${n}/${mm(monthKeyOf(today))}`;
      const nomeGasto = dia[1].trim();
      return `O dia ${n} deste mês ainda não chegou. Esse gasto *já aconteceu* (em ${passado}) ou *ainda vai acontecer* (em ${vem})?\n\n${frase(`${nomeGasto} ${dia[2]} dia ${passado}`, `Foi dia ${passado}`, `dia ${vem} vou gastar ${dia[2]} em ${nomeGasto}`, `Vai ser dia ${vem}`)}`;
    }
  }
  return null;
}
