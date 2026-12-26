// "minha internet custa 120" e "troquei de academia, agora é 110": ela contou quanto é uma conta dela. Não é compra para
// aconselhar nem gasto de hoje: a conta que já está anotada muda de valor (com o ok dela), e a que não está ganha um dia.
// Funções puras, testadas em tests/conta-contada.test.ts.
import { money, parseValor, r2 } from "./money";
import { fold } from "./text";

/** O que é conta de todo mês pelo nome. "Celular" fica de fora: "meu celular custa 1.200" é o aparelho. */
const CONTA = String.raw`(?:conta (?:de |da |do ))?(?:aluguel|luz|energia|agua|gas|internet|condominio|escola|creche|faculdade|academia|telefone|netflix|spotify|streaming|terapia|pilates|van escolar|seguro(?: d[oa] (?:carro|moto|casa))?|plano (?:de saude|odontologico|d[eo] dentista|d[eo] celular|de internet))`;
const VAL = String.raw`(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: ?(?:reais|conto|contos))?`;
const DE_TODO_MES = String.raw`(?: (?:por mes|ao mes|todo mes|mensal|mensais))?`;
const OI = String.raw`^(?:(?:oi|ola|opa|olha|entao|e|ah)[ ,!.]+)*`;

export interface ContaDita { nome: string; valor: number; jeito: "contou" | "trocou" | "pensando" }

/** Null: fala de outra coisa, ou já disse o dia (aí quem lê é o cadastro). */
export function contaContada(texto: string): ContaDita | null {
  const f = fold(texto ?? "").replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  if (f.length > 110 || /\n/.test(texto)) return null;
  const de = (m: RegExpMatchArray | null, jeito: ContaDita["jeito"]): ContaDita | null => {
    const valor = m ? parseValor(m[2]) : null;
    return m && valor ? { nome: m[1].replace(/^conta (?:de|da|do) /, ""), valor, jeito } : null;
  };
  return de(f.match(new RegExp(`${OI}(?:o |a )?(?:meu |minha )(${CONTA}) (?:agora )?(?:e|eh|custa|esta custando|ta custando|sai por|ta em|esta em|fica em|fica por) (?:de |uns |umas )?${VAL}${DE_TODO_MES}(?: agora)?$`)), "contou")
    ?? de(f.match(new RegExp(`${OI}(?:eu )?(?:troquei|mudei) (?:de|a|o|da|do|minha|meu) (${CONTA})(?:,| e| mas)? ?(?:(?:agora|a nova|o novo|la|ela|ele) )*(?:e|eh|custa|pago|to pagando|ficou|fica|ficou em|fica em|sai por|saiu por|ficou por) ${VAL}${DE_TODO_MES}$`)), "trocou")
    ?? de(f.match(new RegExp(`${OI}(?:eu )?(?:quero|queria|to pensando em|tou pensando em|estou pensando em|pensei em|penso em|pretendo|posso|devo|vale a pena|compensa) (?:trocar|mudar) (?:de|a|o|minha|meu) (${CONTA})(?:[,.:]| e| pra uma?| para uma?)? ?(?:(?:a nova|o novo|a outra|o outro|la|que|tem uma?) )*(?:e|eh|custa|sai por|fica em|fica por|fica|de|por) ${VAL}${DE_TODO_MES}(?:[ ,.;:]+(?:sera que )?(?:compensa|vale a pena|vale|devo(?: trocar| mudar)?|posso|da(?: pra mim)?|o que (?:voce )?acha|que acha|faz sentido))?\\??$`)), "pensando");
}

const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);
/** 120 → "120"; 1350.5 → "1350,50": como o valor entra numa frase que o app vai reler. */
const paraReler = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ","));

export interface RespostaDaContaDita {
  /** manda de novo, como se ela tivesse escrito isto */
  leia?: string;
  responda?: string;
  botoes?: { texto: string; titulo: string }[];
  /** o que o "sim" faz */
  sim?: string;
  /** a frase que o dia completa */
  frase?: string;
}

/** `tem`: a conta de todo mês com esse nome que já está anotada (null: não está). */
export function respostaDaContaDita(x: ContaDita, tem: { nome: string; valor: number } | null): RespostaDaContaDita {
  const nome = tem?.nome ?? maiuscula(x.nome), muda = `${x.nome} mudou para ${paraReler(x.valor)}`;
  const igual = tem && Math.abs(tem.valor - x.valor) < 0.005;
  if (x.jeito === "pensando") {
    if (!tem) return { responda: `Não tenho aqui quanto você paga hoje de *${x.nome}*, então ainda não dá para comparar.\nMe conte assim: *${x.nome} 100 todo dia 10*, com o seu valor e o seu dia.` };
    if (igual) return { responda: `Hoje você já paga ${money(tem.valor)} em *${nome}*: no bolso, dá na mesma. Só vale se a outra for melhor para você.` };
    const dif = r2(Math.abs(tem.valor - x.valor)), menos = x.valor < tem.valor;
    return { responda: `Hoje você paga ${money(tem.valor)} em *${nome}*. A outra sai por ${money(x.valor)}: são *${money(dif)} a ${menos ? "menos" : "mais"} por mês*, ${money(r2(dif * 12))} em um ano.\n${menos ? "Compensa, se não tiver multa para sair nem matrícula para entrar." : "Só vale se fizer diferença para você."}\nNão mudei nada. Se trocar, é só tocar aqui embaixo.`, botoes: [{ texto: muda, titulo: "Já troquei" }] };
  }
  if (!tem) return { responda: `Entendi: *${nome}*, ${money(x.valor)} por mês. Em que dia vence? Pode mandar só o dia, que eu deixo como conta de todo mês.`, frase: `${x.nome} ${paraReler(x.valor)} todo dia {dia}` };
  if (igual) return { responda: `Certo, já está anotado assim: *${nome}*, ${money(tem.valor)} por mês.` };
  if (x.jeito === "trocou") return { leia: muda };
  return { responda: `Aqui, *${nome}* está com ${money(tem.valor)} por mês. Mudou para *${money(x.valor)}*?`, sim: muda, botoes: [{ texto: muda, titulo: "Sim, mudou" }] };
}
