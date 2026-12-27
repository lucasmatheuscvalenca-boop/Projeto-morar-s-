// A retrospectiva do ano: um cartão em imagem, nos primeiros dias de janeiro, com o ano que passou.
// Só com o que a pessoa anotou e em tom gentil: mostra o que entrou, o que saiu, o que ficou guardado e para onde
// mais foi. Não compara com ninguém e não julga gasto nenhum.
// No WhatsApp vai só com a janela de 24 horas aberta (uma vez); no celular chega uma notificação (uma vez).
import { retroPng } from "./cartaoZap";
import { hourIn, monthName, todayISO } from "./dates";
import { computeResumo, type Computed, type MonthView, type Settings } from "./finance";
import { contaNova, janelaDaHora, temVez } from "./lembretes";
import { money } from "./money";
import { pushAll } from "./push";
import { quatroPorDia } from "./quatroAvisos";
import { getComputed } from "./repo";
import { mutate, readDoc, comEnviado } from "./store";
import { avisoNoZap, janelaAberta } from "./zapAvisos";

export interface RetroDados {
  ano: number;
  /** os meses do ano com alguma coisa anotada */
  meses: number;
  entrou: number;
  saiu: number;
  guardado: number;
  /** para onde mais foi (até 3) */
  cats: { cat: string; valor: number }[];
  /** o mês em que mais guardou (null se não guardou em nenhum) */
  melhorMes: string | null;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** O que caiu de verdade: sem o que ficou a receber e sem a sobra que só passou de um mês para o outro. */
export const entrouNoMes = (m: Pick<MonthView, "incomes">): number => r2(m.incomes.filter((i) => !i.jaNaConta).reduce((a, i) => a + i.recebido, 0));
function entrouNoAno(ms: MonthView[]): number {
  const caiu = r2(ms.reduce((a, m) => a + entrouNoMes(m), 0));
  // quem nunca marca o que recebeu: vale o que foi anotado como ganho
  return caiu > 0.004 ? caiu : r2(ms.reduce((a, m) => a + m.incomes.filter((i) => !i.auto && !i.jaNaConta).reduce((t, i) => t + i.ganho, 0), 0));
}

/** O ano de quem está usando. Null com menos de 2 meses anotados: ainda não tem ano para contar. */
export function dadosRetro(c: Computed, s: Settings, ano: number): RetroDados | null {
  const doAno = c.months.filter((m) => m.key.startsWith(`${ano}-`));
  const linhas = computeResumo(doAno, s).linhas.filter((l) => l.status !== "futuro" && (l.ganhos > 0.004 || l.contas > 0.004));
  if (linhas.length < 2) return null;
  const cats = new Map<string, number>();
  for (const m of doAno) if (linhas.some((l) => l.key === m.key)) for (const g of m.porCategoria) cats.set(g.categoria, (cats.get(g.categoria) ?? 0) + g.total);
  const melhor = [...linhas].sort((a, b) => b.guardado - a.guardado)[0];
  return {
    ano,
    meses: linhas.length,
    entrou: entrouNoAno(doAno.filter((m) => linhas.some((l) => l.key === m.key))),
    saiu: r2(linhas.reduce((a, l) => a + l.contas, 0)),
    guardado: r2(linhas.reduce((a, l) => a + l.guardado, 0)),
    cats: [...cats.entries()].filter(([, v]) => v > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cat, valor]) => ({ cat, valor: r2(valor) })),
    melhorMes: melhor && melhor.guardado > 0.004 ? monthName(melhor.key) : null,
  };
}

/** A frase principal: o que ficou guardado ou, sem nada guardado, o tempo acompanhando. */
export function tituloRetro(r: RetroDados): string {
  return r.guardado > 0.004 ? `Você guardou ${money(r.guardado)} em ${r.ano}` : `Você acompanhou o seu dinheiro por ${r.meses} meses em ${r.ano}`;
}

export function textoRetro(r: RetroDados): string {
  const linhas = [`*Seu ${r.ano}*`, tituloRetro(r) + ".", `Entrou ${money(r.entrou)} e saiu ${money(r.saiu)}.`];
  if (r.cats.length) linhas.push(`Para onde mais foi: ${r.cats.map((x) => `${x.cat} (${money(x.valor)})`).join(", ")}.`);
  if (r.melhorMes) linhas.push(`O mês em que você mais guardou: ${r.melhorMes.toLowerCase()}.`);
  linhas.push(`Em ${r.ano + 1} eu sigo com você.`);
  return linhas.join("\n");
}

/** Quando vai: de 1 a 15 de janeiro, das 9h às 21h, sobre o ano que acabou. */
export function anoDaRetro(hoje: string, hora: number): number | null {
  const [a, m, d] = hoje.split("-").map(Number);
  return m === 1 && d <= 15 && hora >= 9 && hora < 21 ? a - 1 : null;
}

export async function retroDeHoje(ano: number, hoje: string = todayISO()): Promise<RetroDados | null> {
  const { c, ds } = await getComputed(hoje);
  return dadosRetro(c, ds.settings, ano);
}

/** Roda junto com os lembretes, para cada pessoa. Cada caminho (WhatsApp e notificação) vai uma vez só. */
export async function rodarRetro(opts: { hoje?: string; hora?: number; simular?: boolean } = {}): Promise<string> {
  const hoje = opts.hoje ?? todayISO();
  const ano = anoDaRetro(hoje, opts.hora ?? hourIn());
  if (ano == null) return "fora da época";
  const doc = await readDoc();
  const kZap = `retro:zap:${ano}`;
  const kPush = `retro:push:${ano}`;
  if (doc.sent.includes(kZap) && doc.sent.includes(kPush)) return "já mandado";
  if (contaNova(doc)) return "conta nova";
  // nada a mandar agora (já foi na notificação e a janela do WhatsApp está fechada): não refaz a conta do ano a cada rodada
  // (nos 4 por dia, a notificação espera a vez do meio-dia ou das 18h e fica no lugar do lembrete)
  const janela = janelaDaHora(opts.hora ?? hourIn());
  const daPush = !doc.sent.includes(kPush) && Boolean(doc.push?.length) && temVez(doc, hoje, janela);
  const doZap = !doc.sent.includes(kZap) && Boolean(doc.whatsapp?.waId) && janelaAberta(doc);
  if (!opts.simular && !daPush && !doZap) return "não foi agora";
  const r = await retroDeHoje(ano, hoje);
  if (!r) return "menos de 2 meses anotados";
  if (opts.simular) return "simulação (nada enviado)";
  // marca antes de mandar (duas rodadas ao mesmo tempo não mandam duas vezes) e solta a marca se não foi
  // (nos 4 por dia, a vez do lembrete é tomada junto: a outra rodada não pode mandar o do meio-dia enquanto esta manda o ano)
  const vez = quatroPorDia(doc) ? [`lembrete:${hoje}:${janela}`] : [];
  const pegar = (k: string, ...junto: string[]) =>
    mutate((d) => {
      if ([k, ...junto].some((x) => d.sent.includes(x))) return false;
      d.sent = comEnviado(d.sent, k, ...junto);
      return true;
    });
  const soltar = (...ks: string[]) =>
    mutate((d) => {
      d.sent = d.sent.filter((x) => !ks.includes(x));
    });
  const foi: string[] = [];
  if (daPush && (await pegar(kPush, ...vez))) {
    if ((await pushAll({ title: `Seu ${ano} no Meu Banqueiro`, body: `${tituloRetro(r)}. Toque para ver o seu ano.`, url: "/retro", tag: "retro" }).catch(() => 0)) > 0) foi.push("notificação");
    else await soltar(kPush, ...vez);
  }
  if (!doc.sent.includes(kZap) && Boolean(doc.whatsapp?.waId) && janelaAberta(doc) && (await pegar(kZap))) {
    if (await avisoNoZap(`Seu ${ano}`, [], { imagem: () => retroPng(r), semImagem: textoRetro(r) })) foi.push("WhatsApp");
    else await soltar(kZap);
  }
  return foi.length ? `enviado (${foi.join(" e ")})` : "não foi agora";
}
