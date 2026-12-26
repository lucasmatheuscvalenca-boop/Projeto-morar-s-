// Avisos de ritmo: o "puxão de orelha" quando os gastos de hoje passam do valor do dia (uma vez por dia, na hora em
// que passa) e o elogio no fechamento do dia quando ficou dentro. Vão na notificação e, com a janela de 24 horas
// aberta, no WhatsApp. A conta é a mesma do "por dia" do painel: até o próximo dinheiro cair, só o que está na conta.
import { addDays, daysInMonth, monthKeyOf, parseISO } from "./dates";
import { hojeDoMes, livreDoMes, semGanhoNoMes } from "./diaADia";
import { computeAll, type MonthView } from "./finance";
import { money, r2 } from "./money";
import { apertoDoMes, type Aperto } from "./projecao";
import { pushAll } from "./push";
import { quatroPorDia } from "./quatroAvisos";
import { datasetOf } from "./repo";
import { mutate, readDoc, comEnviado } from "./store";
import { avisoNoZap } from "./zapAvisos";
import { ritmoPng } from "./cartaoZap";

export interface Ritmo {
  tipo: "acima" | "dentro";
  titulo: string;
  /** a mensagem inteira (notificação do puxão, WhatsApp e conversa) */
  texto: string;
  /** só o elogio, para somar ao fechamento do dia */
  curto: string;
  /** os números do card em imagem do WhatsApp */
  cartao: RitmoCartao;
  /** passou do valor do dia: os números do cartão da conversa do app (os mesmos do texto) */
  numeros?: { gasto: number; limite: number; porDia: number | null; ate: string; segurando: boolean; segue: string };
}

/** Um dia da fileira do card: com dinheiro, sem, ou o dia em que o dinheiro cai (null = dias pulados, "…"). */
export type DiaDoRitmo = { dia: number; estado: "ok" | "sem" | "cai"; rotulo: string } | null;

export interface RitmoCartao {
  bom: boolean;
  /** "ATENÇÃO AO RITMO" ou "NO RITMO CERTO" */
  tag: string;
  /** "hoje, 08/12" */
  data: string;
  rotulo: string;
  valor: string;
  /** ao lado do valor: "de R$ 37,50 do dia" */
  sub: string;
  dias: DiaDoRitmo[];
  texto: string;
  faixa?: { rotulo: string; valor: string };
}

const MAX_DIAS = 9;
/** A fileira de hoje até o dia em que o dinheiro cai (ou o fim do mês); `dura` = quantos dias depois de hoje ainda têm dinheiro. */
function fileira(hoje: string, faltam: number, dura: number, cai: boolean): DiaDoRitmo[] {
  // os dias de gasto vão de hoje até a véspera (ou o fim do mês); quando o dinheiro cai, o dia dele vem depois
  const fim = faltam + (cai ? 1 : 0);
  if (fim <= 0) return [];
  const um = (i: number): DiaDoRitmo => {
    const estado = cai && i === fim ? "cai" : i <= dura ? "ok" : "sem";
    return { dia: parseISO(addDays(hoje, i)).d, estado, rotulo: i === 0 ? "hoje" : i === fim ? (cai ? "cai" : "fim") : estado === "sem" ? "sem" : "" };
  };
  let quais = Array.from({ length: fim + 1 }, (_, i) => i);
  if (quais.length > MAX_DIAS) {
    // muitos dias: hoje, a virada (onde o dinheiro acaba) e o último, com "…" no que foi pulado
    const meio = dura < faltam ? [dura - 1, dura, dura + 1, dura + 2] : [1, 2, 3, 4];
    quais = [...new Set([0, ...meio, fim])].filter((i) => i >= 0 && i <= fim).sort((x, y) => x - y);
  }
  const out: DiaDoRitmo[] = [];
  quais.forEach((i, k) => {
    if (k && i - quais[k - 1] > 1) out.push(null);
    out.push(um(i));
  });
  return out;
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

/** null quando não há o que dizer: nada gasto hoje e nada para comparar, ou mês sem ganho anotado. */
export function ritmoDoDia(m: MonthView, hoje: string, aperto: Aperto | null, anotouHoje = true): Ritmo | null {
  if (m.key !== monthKeyOf(hoje) || m.ganhos <= 0.004) return null;
  const h = hojeDoMes(m, hoje, undefined, aperto);
  const { livre } = livreDoMes(m);
  const { y, m: mo, d } = parseISO(hoje);
  const ultimo = daysInMonth(y, mo);
  // até quando o dinheiro tem de durar, e quanto sobra para os dias depois de hoje
  const usaAperto = aperto != null && h.entra != null;
  const resto = usaAperto ? aperto.disponivel : livre;
  const faltam = (usaAperto ? aperto.dias : ultimo - d + 1) - 1;
  // o ganho pendente sem dia marcado é contado no último dia do mês: o aviso fala do fim do mês, sem inventar o dia
  const comDia = usaAperto && !aperto.semData;
  const alvo = comDia ? `o próximo dinheiro cair (dia ${aperto.entra}${aperto.proximoMes ? " do mês que vem" : ""})` : "o fim do mês";

  if (h.gasto > h.limite + 0.004) {
    const passou = r2(h.gasto - h.limite);
    const abre = h.limite > 0.004 ? `Hoje já saíram ${money(h.gasto)}: ${money(passou)} acima do valor do dia (${money(h.limite)}).` : `Hoje saíram ${money(h.gasto)}, e não havia folga para hoje.`;
    let segue: string;
    if (faltam <= 0) segue = comDia ? "Amanhã o dinheiro cai e a conta recomeça." : "O mês fecha hoje.";
    else if (resto <= 0.004) segue = `Com isso não sobra nada para gastar até ${alvo}: são ${dias(faltam)}.`;
    else {
      const dura = Math.floor(resto / h.gasto);
      // o fim do mês é o último dia; o dinheiro cai no dia seguinte ao último contado
      const antes = comDia ? faltam - dura : faltam - dura - 1;
      const quandoAcaba = comDia ? `${dias(antes)} antes de ${alvo}` : antes <= 0 ? "o último do mês" : `${dias(antes)} antes do fim do mês`;
      segue =
        dura < faltam
          ? `Se continuar nesse ritmo, você fica sem ter o que gastar ${dura === 0 ? "já amanhã" : `a partir do dia ${ddmm(addDays(hoje, dura + 1))}`}, ${quandoAcaba}. Segurando, ainda dá ${money(resto / faltam)} por dia a partir de amanhã.`
          : `Ainda dá para chegar até ${alvo}: ficam ${money(resto / faltam)} por dia.`;
    }
    const dura = resto <= 0.004 ? 0 : Math.floor(resto / h.gasto);
    const cartao: RitmoCartao = {
      bom: false,
      tag: "ATENÇÃO AO RITMO",
      data: `hoje, ${ddmm(hoje)}`,
      rotulo: h.limite > 0.004 ? "Acima do valor do dia" : "Saíram hoje, sem folga",
      valor: money(passou),
      sub: "",
      dias: fileira(hoje, faltam, dura, comDia),
      texto: segue.replace(/ Segurando, ainda dá .* por dia a partir de amanhã\.$/, ""),
      ...(faltam > 0 && resto > 0.004 ? { faixa: { rotulo: "Segurando, por dia a partir de amanhã", valor: money(resto / faltam) } } : {}),
    };
    const ate = comDia ? `o dinheiro cair (dia ${aperto.entra}${aperto.proximoMes ? " do mês que vem" : ""})` : "o fim do mês";
    const numeros = { gasto: h.gasto, limite: h.limite, porDia: faltam > 0 && resto > 0.004 ? resto / faltam : null, ate, segurando: dura < faltam, segue };
    return { tipo: "acima", titulo: "Atenção ao ritmo de hoje", texto: `${abre} ${segue}`, curto: "", cartao, numeros };
  }

  if (!anotouHoje || h.limite <= 0.004) return null;
  if (h.gasto + h.noCartaoDepois > h.limite + 0.004) return null;
  // depois que o dinheiro cai, o valor do dia volta a ser o livre do mês repartido pelos dias que sobram
  const depois = comDia && !aperto.proximoMes && ultimo > aperto.ate ? r2(Math.max(0, livre - Math.max(0, aperto.disponivel)) / (ultimo - aperto.ate)) : 0;
  const sobe = depois > h.porDia + 0.5 ? `, e aí o seu valor por dia sobe para ${money(depois)}` : "";
  const quando =
    faltam <= 0
      ? comDia ? "Amanhã o próximo dinheiro cai" + sobe : "O mês fecha hoje"
      : comDia
        ? `Faltam ${dias(faltam + 1)} para ${alvo}${sobe}`
        : `${faltam === 1 ? "Falta" : "Faltam"} ${dias(faltam)} para o mês fechar e ainda dá ${money(h.porDia)} por dia`;
  const curto = `Você está dentro do esperado. ${quando}. Mantenha o ritmo.`;
  const noCartao = h.noCartaoDepois > 0.004 ? ` Mais ${money(h.noCartaoDepois)} no cartão, para a próxima fatura.` : "";
  const abre = (h.gasto > 0.004 ? `Hoje saíram ${money(h.gasto)} de ${money(h.limite)} do dia.` : noCartao ? `Hoje nada saiu da conta, dos ${money(h.limite)} do dia.` : `Hoje você não gastou nada dos ${money(h.limite)} do dia.`) + noCartao;
  const cartao: RitmoCartao = {
    bom: true,
    tag: "NO RITMO CERTO",
    data: `hoje, ${ddmm(hoje)}`,
    rotulo: "Saíram hoje",
    valor: money(h.gasto),
    sub: `de ${money(h.limite)} do dia`,
    dias: fileira(hoje, faltam, faltam, comDia),
    // o valor que sobe e o por dia até o fim do mês vão na faixa de baixo
    texto: `Você está dentro do esperado. ${faltam <= 0 ? (comDia ? "Amanhã o próximo dinheiro cai" : "O mês fecha hoje") : comDia ? `Faltam ${dias(faltam + 1)} para ${alvo}` : `${faltam === 1 ? "Falta" : "Faltam"} ${dias(faltam)} para o mês fechar`}. Mantenha o ritmo.`,
    ...(sobe
      ? { faixa: { rotulo: `Depois do dia ${aperto!.entra}, por dia`, valor: money(depois) } }
      : !comDia && faltam > 0
        ? { faixa: { rotulo: "Dá por dia até o fim do mês", valor: money(h.porDia) } }
        : {}),
  };
  return { tipo: "dentro", titulo: "Você está no ritmo certo", texto: `${abre} ${curto}`, curto, cartao };
}

/**
 * A linha que fecha a resposta de um gasto de hoje: "Hoje ainda dá R$ 44,10." É a mesma conta do "quanto dá hoje?"
 * (hojeDoMes) e, quando passou, o mesmo "a partir de amanhã" do aviso de ritmo. Vazia sem ganho anotado, com o mês no
 * vermelho ou sem folga para hoje: nada de novo a dizer ali.
 */
export function linhaDoDia(m: MonthView, hoje: string, aperto: Aperto | null): string {
  if (m.key !== monthKeyOf(hoje) || semGanhoNoMes(m, hoje) || livreDoMes(m).livre < -0.004) return "";
  const h = hojeDoMes(m, hoje, undefined, aperto);
  if (h.limite <= 0.004) return "";
  const sobra = r2(h.limite - h.gasto);
  if (sobra > 0.004) return `Hoje ainda dá ${money(sobra)}.`;
  if (sobra >= -0.004) return "Com isso, acabou o valor de hoje.";
  const amanha = ritmoDoDia(m, hoje, aperto)?.numeros?.porDia;
  return `Hoje passou ${money(-sobra)}${amanha ? `; amanhã dá ${money(amanha)} por dia` : ""}.`;
}

async function ritmoDeAgora(hoje: string, anotouHoje = true): Promise<Ritmo | null> {
  const d = await readDoc();
  const c = computeAll(datasetOf(d), hoje);
  const m = c.months.find((v) => v.key === monthKeyOf(hoje));
  return m ? ritmoDoDia(m, hoje, apertoDoMes(c, m, d, hoje), anotouHoje) : null;
}

/**
 * Depois de um lançamento: se os gastos de hoje passaram do valor do dia, avisa uma vez no dia. Devolve o texto para
 * entrar na resposta (quem anotou pelo WhatsApp ou pela conversa já lê ali); a notificação vai sempre e, anotando
 * por fora do WhatsApp, a mensagem vai por lá quando a janela está aberta.
 */
export async function avisarRitmo(hoje: string, origem: string): Promise<Ritmo | null> {
  const chave = `ritmo:acima:${hoje}`;
  if ((await readDoc()).sent.includes(chave)) return null;
  const r = await ritmoDeAgora(hoje);
  if (!r || r.tipo !== "acima") return null;
  const daVez = await mutate((d) => {
    if (d.sent.includes(chave)) return false;
    d.sent = comEnviado(d.sent, chave);
    return true;
  });
  if (!daVez) return null;
  // nos 4 por dia não há notificação à parte: a resposta da anotação já diz, e o fechamento das 22h também
  if (!quatroPorDia(await readDoc())) await pushAll({ title: r.titulo, body: r.texto, url: "/", tag: "ritmo" }).catch(() => 0);
  // quem anotou pelo WhatsApp recebe o card junto da resposta (logo depois do card do gasto)
  if (origem !== "whatsapp") await avisoNoZap(r.titulo, [], { naConversa: false, imagem: () => ritmoPng(r.cartao), semImagem: `⚠️ *${r.titulo}*\n${r.texto}` });
  return r;
}

/** De quantos em quantos dias o elogio vai também no WhatsApp (na notificação do fechamento, vai todo dia que couber). */
export const ELOGIO_ZAP_A_CADA = 3;

/**
 * No fechamento do dia: o elogio de quem ficou dentro do valor do dia. Devolve a frase para a notificação e manda
 * no WhatsApp (janela aberta) no máximo uma vez a cada 3 dias. Quem levou o puxão de orelha hoje não recebe.
 */
export async function elogioDoDia(hoje: string, anotouHoje: boolean, mandar = true): Promise<string | null> {
  const d = await readDoc();
  // quem levou o puxão e terminou o dia acima não chega aqui (o ritmo de agora é "acima"); quem desfez o engano, sim
  const r = await ritmoDeAgora(hoje, anotouHoje);
  if (!r || r.tipo !== "dentro") return null;
  const recente = Array.from({ length: ELOGIO_ZAP_A_CADA }, (_, i) => `ritmo:elogio:${addDays(hoje, -i)}`).some((k) => d.sent.includes(k));
  if (mandar && !recente) {
    const chave = `ritmo:elogio:${hoje}`;
    // marca antes de mandar: duas rodadas ao mesmo tempo (a da Vercel e a reserva) não mandam dois elogios
    const daVez = await mutate((x) => {
      if (x.sent.includes(chave)) return false;
      x.sent = comEnviado(x.sent, chave);
      return true;
    });
    if (daVez) {
      const foi = await avisoNoZap(r.titulo, [], { imagem: () => ritmoPng(r.cartao), semImagem: `👏 *${r.titulo}*\n${r.texto}` });
      // não foi (janela fechada): solta a marca, para não segurar o elogio dos próximos dias
      if (!foi) await mutate((x) => { x.sent = x.sent.filter((k) => k !== chave); });
    }
  }
  return r.curto;
}
