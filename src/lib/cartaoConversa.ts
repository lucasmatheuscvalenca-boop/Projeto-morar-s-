// Os cartões da conversa do app: "quanto posso gastar", os gastos anotados (com o livre e o Desfazer) e o aviso de
// quando passou do valor do dia. O servidor guarda os números junto da mensagem; o texto continua inteiro (é o que
// vai para o WhatsApp, o que fica no histórico e o que o app antigo mostra). O app novo desenha os cartões e tira do
// texto só o pedaço que cada cartão já mostra. Sem nada de servidor: roda no app e no servidor.
import { monthKeyOf, monthName, todayISO } from "./dates";
import { FALTA_GANHO, hojeDoMes, livreDoMes, semGanhoNoMes } from "./diaADia";
import type { MonthView } from "./finance";
import { money } from "./money";
import { diaDeCair, type Aperto } from "./projecao";
import { dadosResumo, porDiaDoResumo, sobrouOuFaltou, textoResumo } from "./resumoMes";
import { ehLinhaDoRecibo } from "./reciboTexto";
import type { MensagemConversa, Recibo } from "./store";
import type { Explica } from "./descobrir";

/** "Quanto posso gastar": o valor por dia em destaque e três números de apoio. */
export interface CartaoGastar {
  /** quanto dá por dia (null: sem folga, ou fora do mês de hoje) */
  porDia: number | null;
  /** com aperto: o dia em que o dinheiro cai, com o mês se for outro (até lá, conta só o que está na conta) */
  entra: string | number | null;
  semFolga: boolean;
  livre: { rotulo: string; valor: number; falta?: true };
  aPagar: number;
  aReceber: number;
  /** o texto da resposta que o cartão substitui (o resumo do mês) */
  texto: string;
  /** "quanto dá para gastar hoje?": o que já saiu hoje e quanto passou do valor do dia (o valor grande é o que sobra hoje) */
  hoje?: { gasto: number; passou: number };
}

/** O livre do mês depois do que mudou (o "rodapé" das respostas). */
export interface RodapeConversa {
  rotulo: string;
  valor: number;
  aPagar: number;
  aReceber: number;
  /** como está no texto da resposta */
  texto: string;
}

/** Passou do valor do dia: o aviso curto, com a faixa vermelha. */
export interface RitmoConversa {
  gasto: number;
  /** o valor do dia (0: não havia folga para hoje) */
  limite: number;
  /** quanto ainda dá por dia, a partir de amanhã (null: não sobra, ou o dinheiro cai amanhã, ou o mês fecha hoje) */
  porDia: number | null;
  /** até quando: "o fim do mês" ou "o dinheiro cair (dia 15)" */
  ate: string;
  /** true: segurando, ainda dá; false: mesmo nesse ritmo, chega lá */
  segurando: boolean;
  /** a frase de depois, quando não tem valor por dia ("Amanhã o dinheiro cai e a conta recomeça.") */
  segue: string;
  /** a linha da resposta que o cartão substitui ("Atenção: Hoje já saíram…") */
  texto: string;
}

export interface BotaoConversa {
  titulo: string;
  /** no WhatsApp só cabem 20 letras: o nome menor de lá */
  curto?: string;
  texto: string;
}

/** "À vista ou parcelado?": a decisão, a comparação e como ficam os meses com a parcela. */
export interface CartaoConsultor {
  descricao: string;
  decisao: "vista" | "parcelar" | "esperar" | "nao_parcelar" | "quite_antes";
  empate: boolean;
  /** "Parcele em 7x.", "Vá de Pix." */
  veredito: string;
  preco: number;
  vista: number | null;
  /** a opção de parcelas da conta (a escolhida, ou a comparada) */
  escolha: { n: number; parcela: number; valorHoje: number } | null;
  diferenca: number | null;
  juros: number | null;
  meses: { rotulo: string; livre: number; apertado: boolean }[];
  guardar: { porMes: number; rotulo: string } | null;
  /** o porquê, em até três frases (sem o veredito) */
  porque: string[];
  aviso: string;
  /** o texto da resposta que o cartão substitui */
  texto: string;
}

/**
 * O coordenador do mês (meta com prazo, sair das dívidas, dinheiro extra, reserva e "posso comprar?"): o mesmo
 * desenho do "à vista ou parcelado". Cada card usa só as partes que precisa.
 */
export interface CartaoCoordenador {
  tipo: "meta" | "dividas" | "extra" | "reserva" | "comprar";
  /** a etiqueta: "Meta com prazo · Viagem", "Sair das dívidas" (na imagem, em maiúsculas) */
  tag: string;
  /** bom: verde · acento: verde-água · atencao: amarelo */
  tom: "bom" | "acento" | "atencao";
  veredito: string;
  /** os dois lados da conta (o primeiro forte é o que a conta escolheu) */
  lados?: { rotulo: string; valor: number; sub: string; forte?: boolean }[];
  /** a ordem das dívidas */
  lista?: { nome: string; valor: number; sub: string; destaque?: boolean }[];
  /** o livre dos próximos meses */
  meses?: { rotulo: string; livre: number; apertado: boolean }[];
  mesesRotulo?: string;
  /** o dinheiro com data: o que entra e o que sai até o dia da compra */
  agenda?: { titulo: string; linhas: { quando: string; nome: string; valor: number | null; entra: boolean }[] };
  /** a barra da reserva: de 0 até a meta, em meses */
  barra?: { de: number; ate: number; rotulo: string };
  /** o porquê, em até três frases */
  porque: string[];
  aviso: string;
  /** o texto da resposta que o cartão substitui */
  texto: string;
}

/** A dica do dia, na faixa colorida embaixo do cartão (no texto, é a linha "_Dica: …_"). */
export interface DicaConversa {
  /** o texto da faixa, sem marcação */
  texto: string;
  /** a primeira dica de todas: a faixa diz como parar */
  primeira: boolean;
  /** a linha da resposta que a faixa substitui */
  linha: string;
}

/** O card que explica uma coisa (o toque num botão de descobrir ou numa linha do "Ver tudo que eu faço"). */
export interface ExplicaConversa extends Explica {
  /** o texto da resposta que o card substitui */
  texto: string;
}

/** A cobrança pronta: o botão abre o WhatsApp da pessoa com a mensagem; o código Pix vai junto quando tem a chave. */
export interface CartaoCobranca {
  para: string;
  valor: number;
  /** a mensagem inteira (com o código, se tiver) */
  texto: string;
  link: string;
  codigo: string | null;
}

export interface CartoesConversa {
  /** botões de resposta rápida: o rótulo e o texto que o toque manda na conversa */
  botoes?: BotaoConversa[];
  consultor?: CartaoConsultor;
  coordenador?: CartaoCoordenador;
  cobranca?: CartaoCobranca;
  gastar?: CartaoGastar;
  rodape?: RodapeConversa;
  ritmo?: RitmoConversa;
  dica?: DicaConversa;
  explica?: ExplicaConversa;
  /** o registro do que foi anotado: o Desfazer do cartão desfaz este, se ele ainda for o último */
  acao?: number;
}

/** O livre do mês do jeito das respostas: "Livre no mês", "Previsto para janeiro", "Sobrou em novembro" ou "Faltou em novembro" (`falta`: o valor vai sem o menos). */
export function livreConversa(m: MonthView, hoje = todayISO()): { rotulo: string; valor: number; falta?: true } {
  // mês de hoje sem nenhum ganho (quem acabou de chegar e ainda não contou quanto ganha): o "livre" seria só o gasto
  // com sinal de menos, e parecia que a pessoa já começou devendo; mostra o que saiu
  if (semGanhoNoMes(m, hoje)) return { rotulo: "Contas e gastos", valor: m.contas };
  const nome = monthName(m.key).toLowerCase();
  if (m.key < monthKeyOf(hoje)) return sobrouOuFaltou(nome, m.gasteComoQuiser);
  return { rotulo: m.key === monthKeyOf(hoje) ? "Livre no mês" : `Previsto para ${nome}`, valor: livreDoMes(m).livre };
}

// a regra mora em diaADia.ts (o resumo e o fechamento da semana também usam)
export { semGanhoNoMes } from "./diaADia";

/**
 * O rodapé das respostas que mudam o mês: os números vão para o cartão, e o texto leva só o que importa para aquela
 * anotação. `semLivre`: a linha do dia ("Hoje ainda dá…") já entrou no lugar do livre; `contas`: mexeu no que falta pagar
 * ou receber. O texto pode ficar vazio: o cartão mostra o livre do mesmo jeito.
 */
export function rodapeConversa(m: MonthView, hoje = todayISO(), { semLivre = false, contas = true } = {}): RodapeConversa {
  const l = livreConversa(m, hoje), numeros = { ...l, aPagar: m.aPagar, aReceber: m.aReceber };
  if (semGanhoNoMes(m, hoje)) return { ...numeros, texto: `${l.rotulo}: *${money(l.valor)}*\n${FALTA_GANHO}` };
  const falta = contas ? [m.aPagar > 0.004 ? `A pagar ${money(m.aPagar)}` : "", m.aReceber > 0.004 ? `A receber ${money(m.aReceber)}` : ""].filter(Boolean).join(" · ") : "";
  return { ...numeros, texto: [semLivre ? "" : `${l.rotulo}: *${money(l.valor)}*`, falta].filter(Boolean).join("\n") };
}

/** O cartão do "quanto posso gastar": os mesmos números do resumo em texto (que vai junto, para o WhatsApp). */
export function cartaoGastar(m: MonthView, metaGuardar: number, hoje: string, aperto: Aperto | null): CartaoGastar {
  const dados = dadosResumo(m, metaGuardar, hoje, aperto);
  const pd = porDiaDoResumo(m, hoje, aperto);
  const dia = pd && pd !== "sem folga" ? pd : null;
  return {
    porDia: dia ? dia.valor : null,
    entra: dia ? dia.entra : null,
    semFolga: pd === "sem folga",
    livre: { rotulo: dados.rotulo, valor: dados.valor, ...(dados.falta ? { falta: true as const } : {}) },
    aPagar: m.aPagar,
    aReceber: m.aReceber,
    texto: textoResumo(dados),
  };
}

/**
 * "Quanto dá para gastar hoje?": o que ainda dá hoje (o valor do dia menos o que já saiu hoje), no mesmo desenho do
 * cartão do "quanto posso gastar". Os números são os mesmos do "Hoje" do texto.
 */
export function cartaoHoje(m: MonthView, hoje: string, aperto: Aperto | null): CartaoGastar {
  const h = hojeDoMes(m, hoje, undefined, aperto);
  // sem nenhum ganho anotado não há valor do dia: o cartão mostra o que saiu, e não "sem folga" em vermelho
  const semGanho = semGanhoNoMes(m, hoje);
  const semFolga = !semGanho && h.limite <= 0.004;
  const sobra = Math.round((h.limite - h.gasto) * 100) / 100;
  return {
    porDia: semFolga || semGanho ? null : Math.max(0, sobra),
    entra: diaDeCair(aperto, hoje),
    semFolga,
    livre: livreConversa(m, hoje),
    aPagar: m.aPagar,
    aReceber: m.aReceber,
    texto: "",
    hoje: { gasto: Math.round(h.gasto * 100) / 100, passou: !semGanho && sobra < -0.004 ? -sobra : 0 },
  };
}

// ───────── no app: o que vira cartão e o que continua texto ─────────

/** O rodapé de uma mensagem antiga (de antes dos cartões), para o livre ir para o cartão dos gastos. */
const RE_RODAPE = /(Livre no mês|Previsto para [^:\n]+|(?:Sobrou|Faltou) em [^:\n]+): \*(-?R\$ [^*\n]+)\*\nA pagar -?R\$ [^\n]+ · A receber -?R\$ [^\n]+/;

const limpar = (t: string) => t.replace(/[*_]/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

export interface PartesDaResposta {
  /** o texto que vem antes dos cartões (o que foi ouvido no áudio, por exemplo) */
  antes: string;
  /** o texto que sobra depois dos cartões (avisos, dicas, notas) */
  resto: string;
  gastar?: CartaoGastar;
  /** os lançamentos do cartão (um cartão só para todos) */
  recibos?: Recibo[];
  ritmo?: RitmoConversa;
  /** o livre do mês: dentro do cartão dos gastos; sem o cartão, numa linha curta no fim do texto */
  livre?: { rotulo: string; valor: string };
  acao?: number;
  consultor?: CartaoConsultor;
  coordenador?: CartaoCoordenador;
  botoes?: BotaoConversa[];
  cobranca?: CartaoCobranca;
  dica?: DicaConversa;
  explica?: ExplicaConversa;
}

/**
 * Separa a resposta do banqueiro no que o app desenha em cartões e no texto que sobra. O texto guardado continua o
 * mesmo: aqui só sai o pedaço que cada cartão já mostra. Mensagem antiga, só texto: continua igual (só tira os *).
 */
export function partesDaResposta(m: Pick<MensagemConversa, "texto" | "recibos" | "cartoes">): PartesDaResposta {
  const c = m.cartoes ?? {};
  const recibos = m.recibos?.length ? m.recibos : undefined;
  let t = m.texto;
  const out: PartesDaResposta = { antes: "", resto: "" };
  if (c.gastar && t.includes(c.gastar.texto)) {
    const i = t.indexOf(c.gastar.texto);
    out.antes = limpar(t.slice(0, i));
    t = t.slice(i + c.gastar.texto.length);
    out.gastar = c.gastar;
  }
  if (c.consultor && t.includes(c.consultor.texto)) {
    t = t.replace(c.consultor.texto, "");
    out.consultor = c.consultor;
  }
  if (c.coordenador && t.includes(c.coordenador.texto)) {
    const i = t.indexOf(c.coordenador.texto);
    out.antes = limpar(t.slice(0, i));
    t = t.slice(i + c.coordenador.texto.length);
    out.coordenador = c.coordenador;
  }
  if (c.botoes?.length) out.botoes = c.botoes;
  if (c.cobranca) out.cobranca = c.cobranca;
  if (c.dica && t.includes(c.dica.linha)) {
    t = t.replace(c.dica.linha, "");
    out.dica = c.dica;
  }
  if (c.explica && t.includes(c.explica.texto)) {
    t = t.replace(c.explica.texto, "");
    out.explica = c.explica;
  }
  if (c.ritmo && t.includes(c.ritmo.texto)) {
    t = t.replace(c.ritmo.texto, "");
    out.ritmo = c.ritmo;
  }
  if (c.rodape && t.includes(c.rodape.texto)) {
    t = t.replace(c.rodape.texto, "");
    out.livre = { rotulo: c.rodape.rotulo, valor: money(c.rodape.valor) };
  } else if (recibos && !c.rodape) {
    // de antes dos cartões: o livre sai do fim do texto e vai para o cartão
    const x = RE_RODAPE.exec(t);
    if (x) {
      t = t.replace(x[0], "");
      out.livre = { rotulo: x[1], valor: x[2] };
    }
  }
  if (recibos) {
    out.recibos = recibos;
    // o que vem antes da primeira linha que o cartão mostra ("Ouvi: …") fica em cima do cartão
    const linhas = t.split("\n");
    const primeira = linhas.findIndex((l) => ehLinhaDoRecibo(l));
    if (primeira > 0 && !out.antes) {
      out.antes = limpar(linhas.slice(0, primeira).join("\n"));
      t = linhas.slice(primeira).join("\n");
    }
    t = t
      .split("\n")
      .filter((l) => !ehLinhaDoRecibo(l))
      .join("\n");
  }
  if (c.acao) out.acao = c.acao;
  out.resto = limpar(t);
  return out;
}

/** Os gastos do cartão somados (só quando são todos do mesmo tipo e mais de um: gastos, ou contas pagas). */
export function totalDosRecibos(recibos: Recibo[]): number | null {
  if (recibos.length < 2) return null;
  const tipos = new Set(recibos.map((r) => r.tipo ?? "gasto"));
  if (tipos.size !== 1 || !(tipos.has("gasto") || tipos.has("paga"))) return null;
  return Math.round(recibos.reduce((s, r) => s + r.valor, 0) * 100) / 100;
}

/** A segunda linha de cada lançamento no cartão do app: a categoria, como pagou, parcelas e "hoje", "ontem" ou o dia. */
export function detalheNoApp(r: Recibo, hoje: string, ontem: string): string {
  const tipo = r.tipo ?? "gasto";
  const dia = r.data === hoje ? "hoje" : r.data === ontem ? "ontem" : `${r.data.slice(8, 10)}/${r.data.slice(5, 7)}`;
  return [tipo === "gasto" || tipo === "paga" ? r.cat : "", r.como ?? "", r.parcelas ? `${r.parcelas}x` : "", dia].filter(Boolean).join(" · ");
}
