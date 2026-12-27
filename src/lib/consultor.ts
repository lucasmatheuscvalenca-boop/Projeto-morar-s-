// O consultor de "à vista ou parcelado?": a conta certa (o dinheiro que fica rendendo até cada parcela), o efeito
// em cada um dos próximos meses do plano da pessoa e, quando parcelar é melhor, em quantas vezes e por quê.
// Função pura (sem servidor), testada em tests/consultor.test.ts. Os dados da pessoa chegam prontos.
//
// Regras (estudo de 18/12/2026):
// - valor de hoje das parcelas: cada parcela descontada pelo rendimento do CDI até o mês dela, já sem o IR do prazo;
// - diferença menor que 1% do preço ou R$ 30 é empate, e quem decide é o plano;
// - um mês com a parcela não pode ficar negativo; com menos de max(R$ 100; 10% da renda) livre, é "apertado";
// - parcelas somadas acima de 30% da renda, ou 4 compras parceladas abertas, pedem cuidado (convenção, não lei);
// - milhas só para quem viaja, numa linha em reais e só quando mudam a resposta;
// - nunca rotativo, cheque especial, empréstimo, nem parcelar o gasto do dia a dia.
import { money, r2 } from "./money";

/** O CDI de referência quando o Banco Central não respondeu (18/12/2026: Selic 13,75%, CDI 13,65% ao ano). */
export const CDI_PADRAO = 0.1365;
/** Pontos por dólar, bônus de transferência e valor de mil milhas para quem viaja (valores conservadores). */
const PONTOS = { porDolar: 1.5, bonus: 0.5, milheiro: 20, dolar: 5.77 };
const LIMITE_PARCELAS = 0.3;
const MAX_COMPRAS_PARCELADAS = 4;

/** O IR da renda fixa pelo prazo (tabela regressiva). */
export function irDoPrazo(dias: number): number {
  return dias <= 180 ? 0.225 : dias <= 360 ? 0.2 : dias <= 720 ? 0.175 : 0.15;
}

/** Quanto vale hoje R$ 1 pago daqui a k meses, com o dinheiro rendendo o CDI (já sem o IR). */
export function fatorHoje(k: number, cdiAno: number): number {
  if (k <= 0) return 1;
  const cm = Math.pow(1 + cdiAno, 1 / 12) - 1;
  const ganho = (Math.pow(1 + cm, k) - 1) * (1 - irDoPrazo(30 * k));
  return 1 / (1 + ganho);
}

/** O valor de hoje de n parcelas iguais, a primeira na próxima fatura. */
export function valorHoje(parcela: number, n: number, cdiAno: number): number {
  let s = 0;
  for (let k = 1; k <= n; k++) s += parcela * fatorHoje(k, cdiAno);
  return r2(s);
}

/** O desconto mínimo (0,045 = 4,5%) para o à vista ganhar do parcelado sem juros em n vezes. */
export function descontoMinimo(n: number, cdiAno: number): number {
  return 1 - valorHoje(1000 / n, n, cdiAno) / 1000;
}

/** Os juros embutidos (ao mês) num parcelado: a taxa que iguala o preço à vista às parcelas. null se não há juros. */
export function taxaEmbutida(vista: number, parcela: number, n: number): number | null {
  if (!(vista > 0) || !(parcela > 0) || n < 2 || parcela * n <= vista * 1.001) return null;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 80; i++) {
    const m = (lo + hi) / 2;
    let s = 0;
    for (let k = 1; k <= n; k++) s += parcela / Math.pow(1 + m, k);
    if (s > vista) lo = m;
    else hi = m;
  }
  return lo;
}

/** O rendimento do dinheiro guardado, por mês, já sem o IR (média até 12 meses). */
export function rendimentoMes(cdiAno: number): number {
  return (Math.pow(1 + cdiAno, 1 / 12) - 1) * (1 - 0.21);
}

/** Quanto os pontos do cartão devolvem do preço, para quem usa as milhas (≈ 0,8%). */
export function retornoPontos(): number {
  return (PONTOS.porDolar / PONTOS.dolar) * (1 + PONTOS.bonus) * (PONTOS.milheiro / 1000);
}

// ───────── a pergunta e o que o app sabe da pessoa ─────────

export interface Pergunta {
  descricao: string;
  /** o preço cheio (no sem juros, a soma das parcelas) ou, se só veio um valor, ele */
  preco: number;
  /** até quantas vezes (sem juros), ou as vezes do parcelado com juros */
  vezes: number | null;
  /** a parcela, quando a pessoa disse ("12x de 299") */
  parcela: number | null;
  /** o preço à vista (com o desconto), quando a pessoa disse */
  vista: number | null;
  /** o desconto à vista em % (5 = 5%) */
  descontoPct: number | null;
  /** a pessoa disse que não tem desconto */
  semDesconto?: boolean;
  /** os juros do parcelado, ao mês (0,03 = 3%), quando a pessoa disse */
  jurosMes?: number;
  /** até que dia vale o desconto (AAAA-MM-DD), quando a pessoa disse */
  prazo?: string;
}

export interface MesDoPlano {
  key: string;
  /** "jan", "fev"… */
  rotulo: string;
  /** o livre previsto do mês (entra − contas − o que guardar), antes da compra */
  folga: number;
  renda: number;
  /** a conta grande do mês que aperta ("IPVA", "seguro do carro"), se tiver */
  motivo?: string;
  /** quanto já sai em parcelas neste mês */
  parcelas: number;
}

export interface Contexto {
  cdiAno: number;
  /** de quando é o CDI (AAAA-MM-DD), null = o padrão */
  dataTaxa: string | null;
  /** os próximos meses, o primeiro é o da primeira parcela */
  meses: MesDoPlano[];
  /** o que dá para usar sem mexer no que é do mês: o guardado e o livre do mês */
  disponivel: number;
  /** abaixo disso a reserva fica baixa (um mês de contas) */
  reservaMinima: number;
  /** compras parceladas que ainda estão correndo */
  comprasParceladas: number;
  rendaIrregular: boolean;
  /** pagou juros, multa ou rotativo do cartão nos últimos 3 meses */
  jurosRecentes: boolean;
  /** viaja e junta milhas (pelos gastos ou porque disse) */
  viaja: boolean;
  /** é gasto do dia a dia (mercado, delivery, restaurante) */
  consumo: boolean;
}

export type Decisao = "vista" | "parcelar" | "esperar" | "nao_parcelar" | "quite_antes";

export interface OpcaoParcelas {
  n: number;
  parcela: number;
  valorHoje: number;
  /** o mês mais apertado com a parcela e quanto sobra nele */
  pior: { key: string; rotulo: string; livre: number; motivo?: string };
  cabe: boolean;
  folgado: boolean;
  /** passa de 30% da renda em algum mês */
  pesado: boolean;
}

export interface MesCartao {
  rotulo: string;
  livre: number;
  apertado: boolean;
}

export interface Conselho {
  decisao: Decisao;
  empate: boolean;
  /** "Vá de Pix.", "Parcele em 7x.", "Melhor esperar." */
  veredito: string;
  /** a resposta em texto (até 5 linhas), igual para o app e o WhatsApp */
  linhas: string[];
  vista: number | null;
  /** a opção de parcelas que o consultor escolheu (ou a que a pessoa pediu, no com juros) */
  escolha: OpcaoParcelas | null;
  /** o que a diferença é, em reais (positivo: a decisão ganha por isso) */
  diferenca: number | null;
  /** como ficam os meses com a parcela escolhida (para o cartão) */
  meses: MesCartao[];
  /** juros ao mês, no parcelado com juros */
  juros: number | null;
  /** esperar: quanto guardar por mês e o mês em que compra */
  guardar: { porMes: number; mes: string; rotulo: string } | null;
  pontos: string | null;
  aviso: string;
}

export type Resposta = { falta: "preco" | "vezes" | "desconto" } | { conselho: Conselho };

const MES_LONGO: Record<string, string> = {
  jan: "janeiro", fev: "fevereiro", mar: "março", abr: "abril", mai: "maio", jun: "junho",
  jul: "julho", ago: "agosto", set: "setembro", out: "outubro", nov: "novembro", dez: "dezembro",
};
const longo = (rotulo: string) => MES_LONGO[rotulo] ?? rotulo;
const pctBR = (x: number, casas = 1) => `${(x * 100).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
const margem = (m: MesDoPlano) => Math.max(100, 0.1 * m.renda);
const comMotivo = (m: { motivo?: string }) => (m.motivo ? ` (${m.motivo})` : "");

/** Testa n parcelas contra os meses do plano. Meses além do que o plano enxerga repetem o último. */
export function testarParcelas(preco: number, n: number, ctx: Contexto, parcela = preco / n): OpcaoParcelas {
  const ms = ctx.meses;
  let pior: OpcaoParcelas["pior"] | null = null;
  let folgado = true;
  let cabe = true;
  let pesado = false;
  for (let k = 0; k < n; k++) {
    const m = ms[Math.min(k, ms.length - 1)];
    if (!m) break;
    const livre = r2(m.folga - parcela);
    if (livre < 0) cabe = false;
    if (livre < margem(m)) folgado = false;
    if (m.renda > 0 && (m.parcelas + parcela) / m.renda > LIMITE_PARCELAS) pesado = true;
    if (!pior || livre < pior.livre) pior = { key: m.key, rotulo: m.rotulo, livre, ...(m.motivo ? { motivo: m.motivo } : {}) };
  }
  return {
    n,
    parcela: r2(parcela),
    valorHoje: valorHoje(parcela, n, ctx.cdiAno),
    pior: pior ?? { key: "", rotulo: "", livre: 0 },
    cabe,
    folgado: folgado && cabe,
    pesado,
  };
}

/**
 * Em quantas vezes parcelar (sem juros, de 2 até `vezes`): a que rende mais entre as que cabem com folga em todos os
 * meses; sem nenhuma com folga, a que deixa o mês mais apertado menos apertado. Com muitas compras parceladas
 * abertas, a de menos vezes que cabe com folga (menos tempo comprometido).
 */
export function melhorParcelamento(preco: number, vezes: number, ctx: Contexto): { melhor: OpcaoParcelas | null; todas: OpcaoParcelas[] } {
  const todas: OpcaoParcelas[] = [];
  for (let n = 2; n <= Math.min(vezes, 24); n++) todas.push(testarParcelas(preco, n, ctx));
  const boas = todas.filter((o) => o.folgado && !o.pesado);
  if (boas.length) {
    const muitas = ctx.comprasParceladas + 1 >= MAX_COMPRAS_PARCELADAS;
    return { melhor: muitas ? boas[0] : boas[boas.length - 1], todas };
  }
  const cabem = todas.filter((o) => o.cabe);
  if (!cabem.length) return { melhor: null, todas };
  const melhor = cabem.reduce((a, b) => (b.pior.livre > a.pior.livre + 0.004 ? b : a));
  return { melhor, todas };
}

/** As vezes que o app testa: todas até 12, que é o que as lojas oferecem, e as mais comuns acima disso. */
const VEZES_DE_LOJA = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 18, 21, 24];
/** Até onde o app vai sozinho: mais que isso, sem juros, quase nenhuma loja faz. */
export const VEZES_SEM_PERGUNTAR = 12;
/** A parcela leve: até 40% do que sobra no mês mais apertado que ela pega. */
const PARCELA_LEVE = 0.4;
/** Quanto a parcela leva do que sobra no mês mais apertado (0,4 = 40%). */
const pesoNoMes = (o: OpcaoParcelas) => { const sobra = o.pior.livre + o.parcela; return sobra > 0 ? o.parcela / sobra : Infinity; };

/**
 * O melhor número de vezes para esta pessoa: o menor em que a parcela fica leve em todos os meses (acaba antes e não
 * prende a renda à toa). Se nenhum fica leve, o que pesa menos entre os que cabem com folga: aí pode passar de 10. Com
 * `evita`, deixa por último as vezes que só cabem contando com um dinheiro que pode não vir.
 */
export function vezesCertas(preco: number, ate: number, ctx: Contexto, evita: (o: OpcaoParcelas) => boolean = () => false): { melhor: OpcaoParcelas | null; todas: OpcaoParcelas[] } {
  const max = Math.min(24, Math.max(2, ate));
  const ns = VEZES_DE_LOJA.filter((n) => n <= max);
  if (!ns.includes(max)) ns.push(max);
  const todas = ns.map((n) => testarParcelas(preco, n, ctx));
  const boas = todas.filter((o) => o.folgado && !o.pesado);
  if (boas.length) {
    // todas dependem do dinheiro que varia: menos vezes são menos meses contando com ele
    const certas = boas.filter((o) => !evita(o)), quais = certas.length ? certas : boas;
    return { melhor: quais.find((o) => pesoNoMes(o) <= PARCELA_LEVE) ?? quais.at(-1)!, todas };
  }
  const cabem = todas.filter((o) => o.cabe);
  return { melhor: cabem.length ? cabem.reduce((a, b) => (b.pior.livre > a.pior.livre + 0.004 ? b : a)) : null, todas };
}

/**
 * Por que essas vezes, e não menos nem mais: uma frase com as duas parcelas. `fim` diz o mês em que n vezes acabam, e
 * `soCom`, o dinheiro que pode não vir sem o qual aquelas vezes não caberiam ("a comissão").
 */
export function porQueEssasVezes(o: OpcaoParcelas, todas: OpcaoParcelas[], fim: (n: number) => string, soCom: (o: OpcaoParcelas) => string | null = () => null): string {
  const boas = todas.filter((x) => x.folgado && !x.pesado);
  const longeDoComum = (n: number) => (n === 10 ? 0 : n === 12 ? 1 : 2 + Math.abs(n - 12));
  // acima de 10x, a comparação que ajuda é com o 10x, que quase toda loja faz
  const menos = (o.n > 10 ? todas.find((x) => x.n === 10) : undefined) ?? todas.filter((x) => x.n < o.n).at(-1);
  // e a de quem pergunta também: o 10x, depois o 12x, depois o mais perto disso
  const mais = boas.filter((x) => x.n > o.n).sort((a, b) => longeDoComum(a.n) - longeDoComum(b.n))[0];
  const falta = menos && boas.includes(menos) ? soCom(menos) : null;
  const pesa = !menos ? "" : falta ? `Em ${menos.n}x, ${money(menos.parcela)} só caberiam com ${falta}` : `Em ${menos.n}x, ${money(menos.parcela)} ${boas.includes(menos) ? "pesariam" : "apertariam"} em ${longo(menos.pior.rotulo)}`;
  // mais vezes chegariam num mês sem folga
  const longe = todas.find((x) => x.n > o.n && !(x.folgado && !x.pesado));
  // "em 7x seriam…", logo acima do 6x, diz pouco: se há um limite, ele explica melhor
  if (mais && (mais.n === 10 || mais.n === 12 || !longe)) return pesa ? `${pesa}; em ${mais.n}x seriam ${money(mais.parcela)}, mas só acaba em ${fim(mais.n)}.` : `Em ${mais.n}x seriam ${money(mais.parcela)} por mês, mas só acaba em ${fim(mais.n)}.`;
  if (longe) {
    const l = `m ${longe.n}x, ${longo(longe.pior.rotulo)} já ficaria apertado${comMotivo(longe.pior)}.`;
    return pesa ? `${pesa}; e${l}` : `E${l}`;
  }
  // foi até o máximo: a loja pode não fazer tanto
  if (menos && boas.includes(menos) && !falta) return `Se a loja só fizer até ${menos.n}x, também cabe: ${money(menos.parcela)} por mês.`;
  return pesa ? `${pesa}.` : "";
}

/** Por que n vezes, e não mais nem menos: uma frase com o mês que limita. */
function porQueN(o: OpcaoParcelas, todas: OpcaoParcelas[], muitas: boolean): string {
  const acima = todas.filter((x) => x.n > o.n);
  const abaixo = todas.filter((x) => x.n < o.n);
  const partes: string[] = [];
  const maisRuim = acima.find((x) => !x.folgado || x.pesado);
  if (muitas && acima.length) partes.push(`Como você já tem outras compras parceladas, menos vezes deixa você livre antes`);
  else if (maisRuim) {
    const m = maisRuim.pior;
    partes.push(`Em ${maisRuim.n}x ou mais, a parcela chegaria em ${longo(m.rotulo)}, que fica com ${m.livre < 0 ? `${money(-m.livre)} no vermelho` : `só ${money(m.livre)} livres`}${comMotivo(m)}`);
  }
  const menosRuim = [...abaixo].reverse().find((x) => !x.folgado || x.pesado);
  if (menosRuim && !muitas) {
    const m = menosRuim.pior;
    partes.push(`em ${menosRuim.n}x a parcela pesaria demais em ${longo(m.rotulo)}${comMotivo(m)}`);
  }
  if (!acima.length && !muitas && o.n >= 3) partes.unshift(`Quanto mais vezes, mais o dinheiro rende; ${o.n}x é o máximo sem juros`);
  if (!partes.length) return "";
  const t = partes.join("; ");
  return `${t.charAt(0).toUpperCase()}${t.slice(1)}.`;
}

function mesesDoCartao(o: OpcaoParcelas | null, ctx: Contexto): MesCartao[] {
  if (!o) return [];
  return Array.from({ length: Math.min(o.n, 12) }, (_, k) => {
    const m = ctx.meses[Math.min(k, ctx.meses.length - 1)];
    const livre = r2(m.folga - o.parcela);
    return { rotulo: m.rotulo, livre, apertado: livre < margem(m) };
  });
}

/** Quanto guardar por mês para comprar à vista, e em que mês dá. */
function planoDeGuardar(valor: number, ctx: Contexto): Conselho["guardar"] {
  const folgas = ctx.meses.slice(0, 6).map((m) => m.folga).filter((f) => f > 0).sort((a, b) => a - b);
  if (!folgas.length) return null;
  const mediana = folgas[Math.floor(folgas.length / 2)];
  const porMes = Math.max(50, Math.floor(Math.min(valor / 2, mediana * 0.6) / 50) * 50);
  const n = Math.ceil(valor / porMes);
  const m = ctx.meses[Math.min(n - 1, ctx.meses.length - 1)];
  if (!m || n > 24) return null;
  return { porMes, mes: n <= ctx.meses.length ? m.key : "", rotulo: n <= ctx.meses.length ? longo(m.rotulo) : `${n} meses` };
}

/** "Conta com o CDI de 18/12 (13,65% ao ano). Orientação geral, não recomendação de investimento." */
export function avisoDaConta(ctx: Pick<Contexto, "cdiAno" | "dataTaxa">): string {
  const quando = ctx.dataTaxa ? `de ${ctx.dataTaxa.slice(8, 10)}/${ctx.dataTaxa.slice(5, 7)}` : "de referência";
  return `Conta com o CDI ${quando} (${pctBR(ctx.cdiAno, 2)} ao ano). Orientação geral, não recomendação de investimento.`;
}

/** A resposta do consultor: o que falta perguntar, ou o conselho. */
export function aconselhar(p: Pergunta, ctx: Contexto): Resposta {
  if (!(p.preco > 0)) return { falta: "preco" };
  const aviso = avisoDaConta(ctx);
  const base = { empate: false, juros: null, guardar: null, pontos: null, aviso } as const;
  const disponivelDepois = (v: number) => r2(ctx.disponivel - v);

  // o gasto do dia a dia não se parcela
  if (ctx.consumo) {
    return {
      conselho: {
        ...base, decisao: "nao_parcelar", veredito: "Não parcele.", vista: p.vista ?? p.preco, escolha: null, diferenca: null, meses: [],
        linhas: ["*Não parcele.* Mercado, delivery e restaurante acabam antes da última parcela: pague à vista ou no débito."],
      },
    };
  }

  // parcelado com juros: a parcela vezes as vezes passa do preço à vista
  const totalParcelas = p.parcela && p.vezes ? r2(p.parcela * p.vezes) : null;
  const vistaDito = p.vista ?? (p.descontoPct != null ? r2(p.preco * (1 - p.descontoPct / 100)) : null);
  if (totalParcelas && p.vezes) {
    const vistaRef = vistaDito ?? (p.preco < totalParcelas - 0.5 ? p.preco : null);
    const i = vistaRef ? taxaEmbutida(vistaRef, p.parcela!, p.vezes) : null;
    if (vistaRef && i != null && i > 0.001) {
      const r = rendimentoMes(ctx.cdiAno);
      const extra = r2(totalParcelas - vistaRef);
      const ano = Math.pow(1 + i, 12) - 1;
      const linha1 = `${p.vezes}x de ${money(p.parcela)} = *${money(totalParcelas)}*. São ${pctBR(i)} de juros ao mês (${Math.round(ano * 100)}% ao ano); o seu dinheiro guardado rende uns ${pctBR(r)} ao mês.`;
      const opcao = testarParcelas(totalParcelas, p.vezes, ctx, p.parcela!);
      if (disponivelDepois(vistaRef) >= ctx.reservaMinima && i > r) {
        return {
          conselho: {
            ...base, decisao: "vista", veredito: "Pague à vista.", vista: vistaRef, escolha: opcao, diferenca: extra, meses: [], juros: i,
            linhas: [linha1, `*Pague à vista: ${money(vistaRef)}.* Economiza ${money(extra)}. Sua reserva continua em ${money(disponivelDepois(vistaRef))}.`],
          },
        };
      }
      const g = planoDeGuardar(vistaRef, ctx);
      return {
        conselho: {
          ...base, decisao: "esperar", veredito: "Melhor esperar.", vista: vistaRef, escolha: opcao, diferenca: extra, meses: [], juros: i, guardar: g,
          linhas: [
            linha1,
            g ? `*Melhor esperar e juntar:* guardando ${money(g.porMes)} por mês, você compra à vista em ${g.rotulo} e economiza ${money(extra)}.` : `*Melhor esperar e juntar:* à vista você economiza ${money(extra)}.`,
            "Se não der para esperar, escolha a oferta de menor custo total. Rotativo e cheque especial, nunca: custam mais de 100% ao ano.",
          ],
        },
      };
    }
  }

  // sem juros: falta saber em quantas vezes e se tem desconto à vista
  const vezes = p.vezes;
  if (!vezes || vezes < 2) {
    if (vezes === 1) {
      const v = vistaDito ?? p.preco;
      return { conselho: { ...base, decisao: "vista", veredito: "À vista.", vista: v, escolha: null, diferenca: null, meses: [], linhas: [`Só tem à vista: ${money(v)}.`] } };
    }
    return { falta: "vezes" };
  }
  const precoCheio = totalParcelas ?? p.preco;
  const vista = vistaDito ?? (p.semDesconto ? precoCheio : null);
  if (vista == null) return { falta: "desconto" };
  const desconto = precoCheio > 0 ? 1 - vista / precoCheio : 0;

  // pagou juros do cartão há pouco: nada novo no cartão
  if (ctx.jurosRecentes) {
    const tem = disponivelDepois(vista) >= ctx.reservaMinima;
    const g = tem ? null : planoDeGuardar(vista, ctx);
    return {
      conselho: {
        ...base, decisao: "quite_antes", veredito: tem ? "À vista, e nada novo no cartão." : "Melhor esperar.", vista, escolha: null, diferenca: null, meses: [], guardar: g,
        linhas: [
          "Você pagou juros do cartão nos últimos 3 meses. Antes de pôr mais coisa no cartão, pague a fatura inteira: o rotativo custa mais de 400% ao ano.",
          tem ? `*Se for comprar, à vista: ${money(vista)}.* Sua reserva continua em ${money(disponivelDepois(vista))}.` : g ? `*Melhor esperar:* guardando ${money(g.porMes)} por mês, você compra à vista em ${g.rotulo}.` : "*Melhor esperar* a fatura ficar em dia.",
        ],
      },
    };
  }

  const muitas = ctx.comprasParceladas + 1 >= MAX_COMPRAS_PARCELADAS;
  const { melhor: rendeMais, todas } = melhorParcelamento(precoCheio, vezes, ctx);
  // esticar só para o dinheiro render mais precisa valer: por pouco, melhor acabar antes. Sem o dinheiro na mão, nada rende
  const certa = totalParcelas ? null : vezesCertas(precoCheio, vezes, ctx);
  const pts = ctx.viaja ? r2(precoCheio * retornoPontos()) : 0;
  const aMais = certa?.melhor && rendeMais ? r2(certa.melhor.valorHoje - rendeMais.valorHoje) : 0;
  const empateLimite = Math.max(30, 0.01 * vista);
  // ganha do Pix, empata ou perde: o número menor só entra se não mudar a resposta
  const lado = (o: OpcaoParcelas) => { const g = r2(vista - o.valorHoje + pts); return g >= empateLimite ? 1 : g > -empateLimite ? 0 : -1; };
  const curta = certa?.melhor && rendeMais && certa.melhor.n < rendeMais.n && certa.melhor.folgado && !certa.melhor.pesado
    && (disponivelDepois(vista) < 0 || (aMais < Math.max(50, 0.02 * precoCheio) && (desconto <= 0.0005 || lado(certa.melhor) === lado(rendeMais)))) ? certa.melhor : null;
  const melhor = curta ?? rendeMais;
  const temDinheiro = disponivelDepois(vista) >= ctx.reservaMinima;
  // o ganho de parcelar (com o dinheiro rendendo) contra pagar o preço à vista hoje; com milhas, elas somam do lado do cartão
  const ganhoSemPontos = melhor ? r2(vista - melhor.valorHoje) : null;
  const ganho = ganhoSemPontos == null ? null : r2(ganhoSemPontos + pts);
  const empate = ganho != null && Math.abs(ganho) < empateLimite;
  const semFolga = melhor != null && !melhor.folgado;

  // a linha das milhas: só para quem viaja e só quando muda a resposta (sem elas, o à vista ganharia ou empataria)
  const pontosMudam = pts > 0 && ganhoSemPontos != null && ganho != null && ganho >= empateLimite && ganhoSemPontos < empateLimite;
  const linhaPontos = pontosMudam
    ? `No cartão você ainda junta umas ${Math.round((precoCheio / PONTOS.dolar) * PONTOS.porDolar * (1 + PONTOS.bonus) / 100) * 100} milhas (uns ${money(pts)} se usar antes de vencer): com elas, o cartão sai uns ${money(ganho!)} melhor. Se não for viajar este ano, vá de Pix.`
    : null;

  // "3x também cabe, mas aí o Pix ganha": por que o app não disse o número menor
  const esticou = (o: OpcaoParcelas): string => {
    const c = certa?.melhor;
    if (!c || curta || c.n >= o.n || !c.folgado || muitas) return "";
    const pixGanha = r2(c.valorHoje - vista);
    return pixGanha > 0.5 ? `Em ${c.n}x também cabe, mas aí o Pix sai ${money(pixGanha)} melhor.` : `Em ${c.n}x também cabe e acaba antes, se preferir.`;
  };

  const parcelar = (o: OpcaoParcelas, comEmpate: boolean, motivoEmpate?: string): Conselho => {
    const rende = disponivelDepois(vista) >= 0;
    const fim = (n: number) => longo(ctx.meses[Math.min(n, ctx.meses.length) - 1]?.rotulo ?? "");
    const porque = curta && certa ? (o.n >= vezes ? "" : porQueEssasVezes(o, certa.todas, fim)) : rende ? esticou(o) || porQueN(o, todas, muitas) : "";
    const contaLinha = !rende
      ? "Sem desconto à vista, dividir sem juros custa o mesmo e não aperta o mês."
      : desconto > 0.0005
      ? comEmpate
        ? `Na conta dá empate (${money(Math.abs(ganhoSemPontos ?? 0))} de diferença)${motivoEmpate ? `: ${motivoEmpate}` : "."}`
        : `No Pix sai ${money(vista)}; as ${o.n} parcelas, com o dinheiro rendendo, valem ${money(o.valorHoje)} hoje.`
      : `Sem desconto à vista, deixar o dinheiro rendendo dá uns ${money(r2(precoCheio - o.valorHoje))} a mais até a última parcela.`;
    const folgaLinha = o.folgado
      ? `A parcela cabe com folga em todos os meses; o mais apertado é ${longo(o.pior.rotulo)}, com ${money(o.pior.livre)} livres.`
      : `Cuidado: ${longo(o.pior.rotulo)} fica com só ${money(o.pior.livre)} livres${comMotivo(o.pior)}.`;
    return {
      ...base,
      decisao: "parcelar",
      empate: comEmpate,
      veredito: `Parcele em ${o.n}x.`,
      vista,
      escolha: o,
      diferenca: ganho,
      meses: mesesDoCartao(o, ctx),
      pontos: linhaPontos,
      linhas: [
        `*Parcele em ${o.n}x de ${money(o.parcela)}.* ${contaLinha}`,
        [folgaLinha, porque].filter(Boolean).join(" "),
        ...(linhaPontos ? [linhaPontos] : []),
        rende ? "Só vale se o dinheiro ficar guardado rendendo e a fatura for paga inteira." : "Só vale se for sem juros e a fatura for paga inteira todo mês.",
      ],
    };
  };

  const aVista = (motivo: string | null, comEmpate: boolean): Conselho => ({
    ...base,
    decisao: "vista",
    empate: comEmpate,
    veredito: desconto > 0.0005 ? "Vá de Pix." : "Pague à vista.",
    vista,
    escolha: melhor,
    diferenca: ganho == null ? null : r2(-ganho),
    meses: comEmpate ? mesesDoCartao(melhor, ctx) : [],
    linhas: [
      `*${desconto > 0.0005 ? "Vá de Pix" : "Pague à vista"}: ${money(vista)}.* ${
        melhor
          ? comEmpate
            ? `Na conta dá empate com as ${melhor.n} parcelas (${money(Math.abs(ganho ?? 0))} de diferença). ${motivo ?? ""}`.trim()
            : `As parcelas, mesmo com o dinheiro rendendo, valem ${money(melhor.valorHoje)} hoje: o Pix ganha por ${money(-(ganho ?? 0))}.`
          : motivo ?? ""
      }`.trim(),
      `Sua reserva continua em ${money(disponivelDepois(vista))}.`,
    ],
  });

  const esperar = (motivo: string): Conselho => {
    const g = planoDeGuardar(vista, ctx);
    return {
      ...base,
      decisao: "esperar",
      veredito: "Melhor esperar.",
      vista,
      escolha: melhor,
      diferenca: null,
      meses: mesesDoCartao(melhor ?? todas[todas.length - 1] ?? null, ctx),
      guardar: g,
      linhas: [
        `*Melhor esperar.* ${motivo}`,
        g ? `Guardando ${money(g.porMes)} por mês, você compra à vista em ${g.rotulo}${desconto > 0.0005 ? "" : " e ainda pode pedir desconto no Pix"}.` : "Junte um pouco por mês e compre à vista: costuma dar desconto.",
      ],
    };
  };

  // nenhuma quantidade de parcelas cabe nos meses
  if (!melhor) {
    if (temDinheiro) return { conselho: aVista("Parcelado não cabe nos seus próximos meses.", false) };
    const pior = todas[todas.length - 1]?.pior;
    return { conselho: esperar(pior ? `Mesmo em ${vezes}x, ${longo(pior.rotulo)} ficaria ${money(Math.abs(pior.livre))} no vermelho${comMotivo(pior)}, e à vista ainda falta sem mexer na reserva.` : "Ainda não cabe.") };
  }

  if (empate) {
    // empate: quem decide é o plano
    if (temDinheiro && (semFolga || muitas || ctx.rendaIrregular || melhor.pesado)) {
      const motivo = ctx.rendaIrregular
        ? "Como a sua renda varia de um mês para o outro, melhor não deixar parcela correndo."
        : muitas ? `Você já tem ${ctx.comprasParceladas} compras parceladas: melhor não juntar mais uma.`
        : `Quem desempata é o seu plano: com a parcela, ${longo(melhor.pior.rotulo)} ficaria com só ${money(melhor.pior.livre)} livres${comMotivo(melhor.pior)}.`;
      return { conselho: aVista(motivo, true) };
    }
    if (!temDinheiro || disponivelDepois(vista) < ctx.reservaMinima) {
      return { conselho: parcelar(melhor, true, `pagando à vista, sua reserva ficaria em ${money(disponivelDepois(vista))}, abaixo de um mês de contas.`) };
    }
    return { conselho: parcelar(melhor, true, "com o dinheiro rendendo, parcelar ainda deixa você com a reserva inteira.") };
  }
  if (ganho! > 0 && !muitas) return { conselho: parcelar(melhor, false) };
  if (ganho! > 0 && muitas && melhor.folgado) return { conselho: parcelar(melhor, false) };
  if (temDinheiro) return { conselho: aVista(null, false) };
  if (melhor.cabe) return { conselho: parcelar(melhor, false) };
  return { conselho: esperar("Ainda não cabe sem mexer na reserva.") };
}

/** A pergunta que falta, com os botões. */
export function perguntaQueFalta(falta: "preco" | "vezes" | "desconto", descricao: string): { texto: string; botoes: string[] } {
  const oQue = descricao ? ` (${descricao})` : "";
  if (falta === "preco") return { texto: `Faço a conta. Quanto custa${oQue}?`, botoes: [] };
  if (falta === "vezes") return { texto: `Faço a conta${oQue}. Em até quantas vezes a loja faz sem juros?`, botoes: ["6x", "10x", "12x"] };
  return { texto: `Faço a conta${oQue}. Só preciso saber uma coisa: tem desconto para pagar à vista?`, botoes: ["Não tem", "5%", "10%"] };
}
