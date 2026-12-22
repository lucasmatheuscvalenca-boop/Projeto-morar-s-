// O coordenador do mês: as contas de cinco perguntas, com o plano da pessoa e sem o Claude.
// - "quero juntar 5 mil até julho": quanto por mês, e o mês que aperta;
// - "como saio das dívidas?": a ordem (dos juros mais altos para os mais baixos) e quando a primeira acaba;
// - "vou receber o décimo terceiro: quito a fatura ou guardo?": onde o dinheiro extra rende mais;
// - "quanto tenho de reserva?": quantos meses de contas ela cobre e quando chega na meta;
// - "posso comprar uma geladeira de 3.500?": se cabe agora, em quantas vezes, ou em que mês dá à vista.
// Nunca indica produto, banco nem investimento: mostra a conta e diz que a decisão é da pessoa.
// Função pura (sem servidor), testada em tests/coordenador.test.ts. Os dados da pessoa chegam prontos.
import type { BotaoConversa, CartaoCoordenador } from "./cartaoConversa";
import { melhorParcelamento, rendimentoMes, testarParcelas, type Contexto } from "./consultor";
import { addMonths, monthDiff, monthName } from "./dates";
import { botaoDe, comVerTudo } from "./descobrir";
import { money, r2 } from "./money";
import { marcaDe } from "./marcas";
import { fold } from "./text";

/** Um dos próximos meses do plano (o livre já sem o que guardar). */
export interface MesCoord {
  key: string;
  /** "jan", "fev"… */
  rotulo: string;
  renda: number;
  /** o que o plano separa para guardar no mês (os 30%, ou a meta da pessoa) */
  guardar: number;
  /** o livre previsto do mês: entra − contas − guardar */
  sobra: number;
  /** quanto já sai em parcelas no mês */
  parcelas: number;
  /** a conta grande que aperta o mês ("IPVA") */
  motivo?: string;
}

/** Uma dívida com juros que a pessoa contou ("empréstimo 4.000 a 3% ao mês"). */
export interface Divida {
  id: string;
  nome: string;
  /** quanto falta pagar */
  saldo: number;
  /** os juros ao mês (0,03 = 3%) */
  juros: number;
  /** a parcela de hoje, se a pessoa disse */
  parcela?: number;
  em: string;
  /** quanto era quando a pessoa contou pela primeira vez (para mostrar o quanto já andou) */
  comeco?: number;
  /** a parcela já está nas contas fixas do mês? (false: ela ainda precisa sair do que sobra) */
  nasContas?: boolean;
}

/** Uma dívida que acabou: fica o quanto era, para o andamento do plano. */
export interface DividaPaga {
  nome: string;
  comeco: number;
  em: string;
}

export interface ContextoCoord {
  /** o mês de hoje (AAAA-MM) */
  atual: string;
  /** os próximos meses, a começar pelo que vem */
  meses: MesCoord[];
  /** o livre do mês de hoje */
  livreHoje: number;
  rendaAtual: number;
  /** dias até o fim do mês, contando hoje */
  diasAteFim: number;
  /** até o próximo dinheiro cair, quando a conta aperta mais que o livre do mês: o que está nela sem destino, e quando cai */
  caixa?: { disponivel: number; porDia: number; dias: number; quando: string } | null;
  /** tudo o que está guardado */
  guardado: number;
  /** quanto custa um mês (a média das contas) */
  custoMes: number;
  /** a meta de reserva da pessoa, em meses de contas */
  mesesReserva: number;
  metas: { nome: string; alvo: number; atual: number; prazo: string }[];
  dividas: Divida[];
  /** compras parceladas sem juros que ainda correm */
  parceladas: { nome: string; parcela: number; restantes: number }[];
  cdiAno: number;
  /** pagou juros, multa ou rotativo do cartão nos últimos 3 meses */
  jurosRecentes: boolean;
  rendaIrregular: boolean;
}

/** A resposta: o card (sem o texto, que sai dele) e os botões. */
export interface RespostaCoord {
  cartao: Omit<CartaoCoordenador, "texto">;
  botoes: BotaoConversa[];
  /** a frase que vai com o card no WhatsApp */
  legenda: string;
}

const AVISO_PLANO = "Conta feita com o seu plano dos próximos meses. A decisão é sua.";
const LEGENDA = "Quando decidir, me conte.";

// ───────── ajudantes ─────────

const margem = (m: { renda: number }) => Math.max(100, 0.1 * m.renda);
const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const reais = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ","));
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const curto = (key: string) => MESES_CURTOS[Number(key.slice(5, 7)) - 1] ?? key;

/** "julho"; mais de um ano à frente, "julho de 2028". */
export function mesLongo(atual: string, key: string): string {
  const nome = monthName(key).toLowerCase();
  return monthDiff(atual, key) > 11 ? `${nome} de ${key.slice(0, 4)}` : nome;
}

/** "0,8 mês", "1 mês", "2,5 meses". */
export function emMeses(x: number): string {
  const v = Math.round(Math.max(0, x) * 10) / 10;
  return `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${v > 0 && v < 2 ? "mês" : "meses"}`;
}

/** O nome na etiqueta do card, numa linha só: corta nas palavras e não termina em "de", "com"... */
export function nomeCurto(nome: string, max = 22): string {
  const t = nome.trim();
  if (t.length <= max) return t;
  const palavras = t.split(/\s+/);
  const fica: string[] = [];
  for (const w of palavras) {
    if ([...fica, w].join(" ").length > max) break;
    fica.push(w);
  }
  while (fica.length > 1 && /^(a|o|as|os|e|de|da|do|das|dos|com|para|pra|em|na|no|nas|nos|um|uma|por|à|ao)$/i.test(fica[fica.length - 1])) fica.pop();
  return fica.length ? fica.join(" ") : t.slice(0, max);
}

/** "9%", "2,5%". */
export function pctMes(i: number): string {
  return `${(Math.round(i * 1000) / 10).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

/** "a fatura parcelada", "o empréstimo": o artigo pelo jeito da primeira palavra. */
export function feminino(nome: string): boolean {
  const original = nome.trim().split(/\s+/)[0] ?? "";
  // sigla é masculina: o IPVA, o IPTU, o FGTS
  if (/^[A-Z]{2,6}$/.test(original)) return false;
  const p = fold(nome).trim().split(/\s+/)[0] ?? "";
  return /(a|cao|sao|dade|gem)$/.test(p) && !/(ema|oma)$|^(dia|mapa|pijama|sofa|cha|guarda|para|panorama|delta)/.test(p);
}
const art = (nome: string) => (feminino(nome) ? "a" : "o");
const pelo = (nome: string) => (feminino(nome) ? "pela" : "pelo");
const no = (nome: string) => (feminino(nome) ? "na" : "no");
const comMaiuscula = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/**
 * O nome no meio da frase: só a primeira palavra vai para minúscula ("Cartão Nubank" → "cartão Nubank"), e nem ela
 * quando é sigla ("TV", "IPVA") ou marca ("Nubank", "Itaú").
 */
export const minusc = (nome: string) => {
  const [primeira, ...resto] = nome.split(" ");
  if (!primeira || /^[A-Z0-9]{2,6}$/.test(primeira) || marcaDe(primeira)) return nome;
  return [primeira.charAt(0).toLowerCase() + primeira.slice(1), ...resto].join(" ");
};

/** O k-ésimo mês à frente (1 = o que vem). Além do que o plano enxerga, repete o último (sem a conta grande). */
export function mesDo(ctx: ContextoCoord, k: number): MesCoord {
  const key = addMonths(ctx.atual, k);
  const i = Math.min(k - 1, ctx.meses.length - 1);
  const base = ctx.meses[i] ?? { key, rotulo: curto(key), renda: 0, guardar: 0, sobra: 0, parcelas: 0 };
  if (k - 1 < ctx.meses.length) return base;
  const { motivo: _m, ...resto } = base;
  return { ...resto, key, rotulo: curto(key) };
}

/** Quanto as outras metas pedem por mês num mês (as que ainda não acabaram). */
function outrasMetas(ctx: ContextoCoord, key: string, fora?: string): number {
  return r2(
    soma(
      ctx.metas
        .filter((m) => (fora == null || fold(m.nome) !== fold(fora)) && m.prazo >= key && m.alvo - m.atual > 0.004)
        .map((m) => Math.max(0, m.alvo - m.atual) / Math.max(1, monthDiff(ctx.atual, m.prazo))),
    ),
  );
}

/** O que dá para separar num mês sem apertar: o que já se guarda mais o livre, menos uma folga e as outras metas. */
function capacidade(ctx: ContextoCoord, m: MesCoord, fora?: string): number {
  return Math.max(0, r2(m.guardar + m.sobra - margem(m) - outrasMetas(ctx, m.key, fora)));
}

/**
 * Divide `falta` pelos meses sem passar do que cada um aguenta: os meses apertados guardam o que dá, os outros
 * dividem o resto por igual. null: nem somando tudo cabe.
 */
export function distribuir(falta: number, caps: number[]): number[] | null {
  if (falta <= 0.004) return caps.map(() => 0);
  if (soma(caps) < falta - 0.5) return null;
  let lo = 0;
  let hi = Math.max(...caps);
  for (let i = 0; i < 60; i++) {
    const meio = (lo + hi) / 2;
    if (soma(caps.map((c) => Math.min(c, meio))) >= falta) hi = meio;
    else lo = meio;
  }
  const nivel = Math.ceil(hi - 1e-9);
  const out = caps.map((c) => Math.min(Math.floor(c), nivel));
  // o arredondamento para baixo dos meses apertados pode deixar faltando uns reais: vão para o mês com mais folga
  let resto = Math.ceil(falta - soma(out) - 1e-9);
  for (let guarda = 0; resto > 0 && guarda < caps.length * 3; guarda++) {
    const i = out.reduce((b, v, j) => (caps[j] - v > caps[b] - out[b] ? j : b), 0);
    const cabe = Math.max(0, Math.floor(caps[i] - out[i]));
    if (!cabe) break;
    const d = Math.min(cabe, resto);
    out[i] += d;
    resto -= d;
  }
  return out;
}

/** Pagar uma dívida com `pagamento` por mês: em quantos meses acaba e quanto vai de juros. null: os juros comem o pagamento. */
export function quitar(saldo: number, juros: number, pagamento: number): { meses: number; juros: number } | null {
  if (saldo <= 0.004) return { meses: 0, juros: 0 };
  if (pagamento <= saldo * juros + 0.004) return null;
  let s = saldo;
  let j = 0;
  let k = 0;
  while (s > 0.004 && k < 600) {
    const jm = s * juros;
    j += jm;
    s = s + jm - pagamento;
    k++;
  }
  return k >= 600 ? null : { meses: k, juros: r2(j) };
}

const piso50 = (v: number) => Math.floor(Math.max(0, v) / 50) * 50;

// ───────── 1. meta com prazo ─────────

export interface PedidoMeta {
  nome: string;
  alvo: number;
  /** o mês final (AAAA-MM) */
  prazo: string;
  /** o que já tem guardado para ela */
  jaTem?: number;
}

/** O texto do botão que cria a meta (o mesmo jeito que o "à vista ou parcelado" já usa). */
export function pedidoCriarMeta(nome: string, alvo: number, prazo: string, atual: string): string {
  const n = monthDiff(atual, prazo);
  // nos próximos 12 meses, o nome do mês; depois disso, em meses (o nome sozinho seria lido como o do ano que vem)
  const quando = n <= 12 ? monthName(prazo).toLowerCase() : `${n} meses`;
  return `criar meta: ${nome}, R$ ${reais(alvo)} até ${quando}`;
}

/** "quero juntar 5 mil até julho": quanto por mês, os meses que apertam e o livre que sobra. */
export function planoDaMeta(p: PedidoMeta, ctx: ContextoCoord): RespostaCoord | { erro: string } {
  const n = monthDiff(ctx.atual, p.prazo);
  if (n < 1) return { erro: `Para juntar com calma, o prazo precisa ser depois de ${monthName(ctx.atual).toLowerCase()}. Por exemplo: *quero juntar ${reais(p.alvo)} até ${monthName(addMonths(ctx.atual, 6)).toLowerCase()}*.` };
  if (n > 60) return { erro: "Esse prazo é longo demais para eu fazer a conta direito. Escolha até 5 anos." };
  const falta = r2(Math.max(0, p.alvo - (p.jaTem ?? 0)));
  const ate = mesLongo(ctx.atual, p.prazo);
  const tag = `Meta com prazo${p.nome && fold(p.nome) !== "minha meta" ? ` · ${nomeCurto(p.nome)}` : ""}`;
  if (falta <= 0.004) {
    return {
      cartao: { tipo: "meta", tag, tom: "bom", veredito: "Essa meta já está pronta.", porque: [`Você já tem os ${money(p.alvo)}.`], aviso: AVISO_PLANO },
      botoes: comVerTudo([...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]),
      legenda: LEGENDA,
    };
  }
  const meses = Array.from({ length: n }, (_, k) => mesDo(ctx, k + 1));
  const caps = meses.map((m) => capacidade(ctx, m, p.nome));
  const igual = Math.ceil(falta / n - 1e-9);
  const plano = distribuir(falta, caps);

  // não cabe até o prazo: o primeiro prazo que cabe (até 3 anos) e quanto cabe até o prazo pedido
  if (!plano) {
    const cabeAte = piso50(soma(caps));
    let n2 = 0;
    for (let k = n + 1; k <= 36 && !n2; k++) {
      const caps2 = Array.from({ length: k }, (_, j) => capacidade(ctx, mesDo(ctx, j + 1), p.nome));
      if (soma(caps2) >= falta - 0.5) n2 = k;
    }
    if (!n2) {
      return {
        cartao: {
          tipo: "meta", tag, tom: "atencao", veredito: "Com o plano de hoje, essa meta não cabe.",
          lados: [{ rotulo: `Até ${ate}`, valor: igual, sub: "por mês, seria preciso" }],
          porque: [
            cabeAte >= 100 ? `Até ${ate}, cabem uns ${money(cabeAte)} sem apertar os meses.` : "Hoje sobra pouco depois das contas e do que já vai para guardar.",
            "Comece por uma meta menor; quando uma parcela acabar, a conta muda.",
          ],
          aviso: AVISO_PLANO,
        },
        botoes: comVerTudo(cabeAte >= 100 ? [{ titulo: `Criar com ${money(cabeAte).replace(/,00$/, "")}`.slice(0, 20), texto: pedidoCriarMeta(p.nome, cabeAte, p.prazo, ctx.atual) }] : []),
        legenda: LEGENDA,
      };
    }
    const prazo2 = addMonths(ctx.atual, n2);
    const igual2 = Math.ceil(falta / n2 - 1e-9);
    const ate2 = mesLongo(ctx.atual, prazo2);
    return {
      cartao: {
        tipo: "meta", tag, tom: "atencao", veredito: `Até ${ate} não cabe. Até ${ate2}, dá.`,
        lados: [
          { rotulo: `Até ${ate2}`, valor: igual2, sub: "por mês, em média", forte: true },
          { rotulo: `Até ${ate}`, valor: igual, sub: "por mês: aperta demais" },
        ],
        porque: [
          `Até ${ate}, cabem uns ${money(cabeAte)} sem apertar os meses.`,
          `Com mais ${n2 - n} ${n2 - n === 1 ? "mês" : "meses"}, os ${money(p.alvo)} ficam prontos.`,
        ],
        aviso: AVISO_PLANO,
      },
      botoes: comVerTudo([{ titulo: `Criar até ${monthName(prazo2).toLowerCase()}`, texto: pedidoCriarMeta(p.nome, p.alvo, prazo2, ctx.atual) }]),
      legenda: "Quer que eu crie a meta?",
    };
  }

  const nivel = Math.max(...plano);
  const apertados = meses.map((m, i) => ({ m, v: plano[i] })).filter((x) => x.v < nivel - 0.5);
  const livres = meses.map((m, i) => r2(m.sobra - Math.max(0, plano[i] + outrasMetas(ctx, m.key, p.nome) - m.guardar)));
  const livreMedio = r2(soma(livres) / livres.length);
  const doGuardar = meses.every((m, i) => plano[i] + outrasMetas(ctx, m.key, p.nome) <= m.guardar + 0.5);
  const guardarMedio = r2(soma(meses.map((m) => m.guardar)) / meses.length);
  const de = n === 1 ? `em ${mesLongo(ctx.atual, meses[0].key)}` : `de ${mesLongo(ctx.atual, meses[0].key)} a ${ate}`;
  const porque: string[] = [];
  if (apertados.length) {
    const a = apertados[0];
    const quais = apertados.length === 1 ? `Em ${mesLongo(ctx.atual, a.m.key)} aperta${a.m.motivo ? ` por causa ${feminino(a.m.motivo) ? "da" : "do"} ${a.m.motivo}` : ""}` : `Em ${apertados.slice(0, 2).map((x) => mesLongo(ctx.atual, x.m.key)).join(" e ")} aperta`;
    porque.push(apertados.length === 1 ? `${quais}: guarde ${money(a.v)} nesse mês e ${money(nivel)} nos outros.` : `${quais}: guarde menos neles e ${money(nivel)} nos outros.`);
  }
  porque.push(doGuardar && guardarMedio > 0 ? `Sai do que você já separa para guardar (uns ${money(guardarMedio)} por mês).` : "Além do que você já separa para guardar, sai um pouco do livre de cada mês.");
  porque.push(`Os ${money(p.alvo)} ficam prontos em ${ate}.`);
  // o outro prazo para comparar: com folga, um mês antes; apertado, um mês depois
  const outro = apertados.length ? addMonths(p.prazo, 1) : n >= 3 ? addMonths(p.prazo, -1) : null;
  const botoes: BotaoConversa[] = [{ titulo: "Criar a meta", texto: pedidoCriarMeta(p.nome, p.alvo, p.prazo, ctx.atual) }];
  if (outro) botoes.push({ titulo: `E até ${monthName(outro).toLowerCase()}?`, texto: `quero juntar R$ ${reais(p.alvo)}${fold(p.nome) !== "minha meta" ? ` para ${minusc(p.nome)}` : ""} até ${monthName(outro).toLowerCase()}${monthDiff(ctx.atual, outro) > 11 ? ` de ${outro.slice(0, 4)}` : ""}` });
  return {
    cartao: {
      tipo: "meta", tag, tom: "bom",
      veredito: apertados.length ? `Dá: ${money(nivel)} por mês, menos em ${mesLongo(ctx.atual, apertados[0].m.key)}.` : `Dá: ${money(igual)} por mês até ${ate}.`,
      lados: [
        { rotulo: "Guardar por mês", valor: apertados.length ? nivel : igual, sub: de, forte: true },
        { rotulo: "Livre depois", valor: livreMedio, sub: "por mês, em média" },
      ],
      ...(n >= 2 ? { meses: meses.slice(0, 12).map((m, i) => ({ rotulo: m.rotulo, livre: livres[i], apertado: livres[i] < margem(m) })), mesesRotulo: "Livre nos próximos meses, já guardando" } : {}),
      porque: porque.slice(0, 3),
      aviso: AVISO_PLANO,
    },
    botoes: comVerTudo(botoes),
    legenda: "Quer que eu crie a meta?",
  };
}

// ───────── 2. sair das dívidas ─────────

export interface PlanoSaida {
  /** da que tem os juros mais altos para a mais baixa, com o mês em que cada uma acaba */
  ordem: (Divida & { acaba: string | null })[];
  total: number;
  /** quanto pôr a mais por mês, sem apertar */
  extra: number;
  /** o mês em que a última acaba (null: do jeito de hoje não acaba) */
  fim: string | null;
  juros: number;
  /** o mesmo, só com as parcelas de hoje */
  semPlano: { fim: string | null; juros: number };
}

/** Mês a mês: juros, parcelas e o que entra a mais na primeira da ordem; a que acaba passa a parcela para a próxima. */
function simular(dividas: Divida[], extra: number, passa: boolean): { acaba: (number | null)[]; juros: number } {
  const s = dividas.map((d) => d.saldo);
  const acaba: (number | null)[] = s.map(() => null);
  let juros = 0;
  for (let k = 1; k <= 480 && acaba.some((a) => a == null); k++) {
    let solto = extra;
    dividas.forEach((d, i) => {
      if (acaba[i] == null) {
        const j = s[i] * d.juros;
        juros += j;
        s[i] += j;
      }
      const p = Math.min(d.parcela ?? 0, s[i]);
      s[i] -= p;
      if (passa) solto += (d.parcela ?? 0) - p;
    });
    dividas.forEach((_, i) => {
      const p = Math.min(solto, s[i]);
      s[i] -= p;
      solto -= p;
      if (acaba[i] == null && s[i] <= 0.004) {
        s[i] = 0;
        acaba[i] = k;
      }
    });
    if (s.some((x) => x > 1e12)) break;
  }
  return { acaba, juros: r2(juros) };
}

/** O plano para sair das dívidas: a ordem, quanto pôr a mais e o mês em que cada uma acaba. null: nenhuma anotada. */
export function planoDeSaida(ctx: ContextoCoord): PlanoSaida | null {
  const dividas = [...ctx.dividas].filter((d) => d.saldo > 0.004).sort((a, b) => b.juros - a.juros || b.saldo - a.saldo);
  if (!dividas.length) return null;
  // metade do que dá para separar no mês mais apertado dos próximos três; a parcela que ainda não está nas contas
  // sai daí primeiro
  const caps = [1, 2, 3].map((k) => capacidade(ctx, mesDo(ctx, k)));
  const foraDasContas = soma(dividas.map((d) => (d.nasContas === false ? (d.parcela ?? 0) : 0)));
  const extra = piso50((Math.min(...caps) - foraDasContas) / 2);
  const com = simular(dividas, extra, true);
  const sem = simular(dividas, 0, false);
  const mes = (k: number | null) => (k == null ? null : addMonths(ctx.atual, k));
  const ultimo = (xs: (number | null)[]) => (xs.some((x) => x == null) ? null : Math.max(...(xs as number[])));
  return {
    ordem: dividas.map((d, i) => ({ ...d, acaba: mes(com.acaba[i]) })),
    total: r2(soma(dividas.map((d) => d.saldo))),
    extra,
    fim: mes(ultimo(com.acaba)),
    juros: com.juros,
    semPlano: { fim: mes(ultimo(sem.acaba)), juros: sem.juros },
  };
}

/** Quanto do que se devia já saiu (0 a 1), contando as que acabaram. null: ainda não andou. */
export function andamentoDasDividas(dividas: Divida[], pagas: DividaPaga[] = []): { parte: number; quitadas: number } | null {
  const devia = soma(dividas.map((d) => Math.max(d.comeco ?? d.saldo, d.saldo))) + soma(pagas.map((p) => p.comeco));
  const deve = soma(dividas.map((d) => d.saldo));
  const parte = devia > 0.004 ? 1 - deve / devia : 0;
  return parte > 0.004 ? { parte, quitadas: pagas.length } : null;
}

/** As duas ou três frases do plano: onde pôr o dinheiro, o que muda e o que vem depois. */
export function frasesDoPlano(ctx: ContextoCoord, p: PlanoSaida): string[] {
  const d = p.ordem[0];
  const nome = `${no(d.nome)} ${minusc(d.nome)}`;
  const ele = feminino(d.nome) ? "ela" : "ele";
  const out: string[] = [];
  if (p.extra >= 50) {
    out.push(`Ponha ${money(p.extra)}${d.parcela ? " a mais" : ""} por mês ${nome}${p.ordem.length > 1 ? ", que tem os juros mais altos" : ""}.`);
    const menos = p.semPlano.juros - p.juros;
    const jurosHoje = r2(d.saldo * d.juros);
    if (p.extra + (d.parcela ?? 0) <= jurosHoje) out.push(`Os juros ${feminino(d.nome) ? "dela" : "dele"} hoje são ${money(jurosHoje)} por mês, mais do que esse valor. Um dinheiro extra agora adianta muito a data.`);
    else if (p.fim && p.semPlano.fim && p.semPlano.fim > p.fim) out.push(`Assim acaba em ${mesLongo(ctx.atual, p.fim)}, e não em ${mesLongo(ctx.atual, p.semPlano.fim)}.${menos >= 1 ? ` Você deixa de pagar uns ${money(r2(menos))} de juros.` : ""}`);
    else if (p.fim && !p.semPlano.fim && p.ordem.every((x) => x.parcela)) out.push("Só com as parcelas de hoje não acaba: os juros comem o pagamento.");
    else if (p.fim) out.push(`Os juros até lá: uns ${money(p.juros)}.`);
  } else {
    out.push("Hoje não sobra para adiantar: siga as parcelas em dia.");
    out.push(`Quando entrar um dinheiro extra, ele vai primeiro para ${feminino(d.nome) ? "a" : "o"} ${minusc(d.nome)} e adianta a data.`);
  }
  if (p.ordem.length > 1) out.push(`Quando ${ele} acabar, o que você pagava ${feminino(d.nome) ? "nela" : "nele"} vai para a próxima da lista.`);
  return out.slice(0, 3);
}

/** "como saio das dívidas?": a ordem, dos juros mais altos para os mais baixos, e quando cada uma acaba. */
export function ordemDasDividas(ctx: ContextoCoord, nota?: string): RespostaCoord {
  const tag = "Sair das dívidas";
  const rend = rendimentoMes(ctx.cdiAno);
  const dividas = [...ctx.dividas].filter((d) => d.saldo > 0.004).sort((a, b) => b.juros - a.juros || b.saldo - a.saldo);
  const parc = ctx.parceladas.filter((p) => p.restantes > 0);
  const linhaParceladas = parc.length
    ? [{ nome: parc.length === 1 ? parc[0].nome : "Compras parceladas", valor: r2(soma(parc.map((p) => p.parcela * p.restantes))), sub: parc.length === 1 ? `${parc[0].restantes} ${parc[0].restantes === 1 ? "parcela" : "parcelas"} sem juros: deixe correr` : `${parc.length} sem juros: deixe correr` }]
    : [];
  const anotar: BotaoConversa = { titulo: dividas.length ? "Mudar as dívidas" : "Anotar uma dívida", texto: "como anoto uma dívida?" };
  if (!dividas.length) {
    return {
      cartao: {
        tipo: "dividas", tag, tom: ctx.jurosRecentes ? "atencao" : "bom",
        veredito: parc.length ? "Sem dívida com juros anotada." : "Não vejo dívida anotada.",
        ...(linhaParceladas.length ? { lista: linhaParceladas } : {}),
        porque: [
          ...(ctx.jurosRecentes ? ["Você pagou juros do cartão nos últimos meses. Pague a fatura inteira: o rotativo é a dívida mais cara que existe."] : []),
          "Se tiver empréstimo, cheque especial ou fatura parcelada, me conte uma vez. Por exemplo: “empréstimo 4.000 a 3% ao mês”.",
        ],
        aviso: "A ordem é dos juros mais altos para os mais baixos. A decisão é sua.",
      },
      botoes: comVerTudo([anotar]),
      legenda: nota ?? "Me conte cada dívida uma vez.",
    };
  }
  const primeira = dividas[0];
  const plano = planoDeSaida(ctx)!;
  const acabaEm = new Map(plano.ordem.map((d) => [d.id, d.acaba]));
  // até 4 linhas: se tiver dívida demais, as de juros mais baixos viram uma linha só (nenhuma some)
  const cabem = 4 - linhaParceladas.length;
  const mostra = dividas.length > cabem ? dividas.slice(0, cabem - 1) : dividas;
  const outras = dividas.slice(mostra.length);
  const lista = [
    ...mostra.map((d, i) => ({
      nome: d.nome,
      valor: d.saldo,
      sub: plano.fim && acabaEm.get(d.id) ? `${pctMes(d.juros)} ao mês · acaba em ${mesLongo(ctx.atual, acabaEm.get(d.id)!)}` : `${pctMes(d.juros)} ao mês${i === 0 && dividas.length > 1 && d.juros > rend ? ": a mais cara" : d.juros <= rend ? ": juros baixos" : ""}`,
      destaque: i === 0 && d.juros > rend,
    })),
    ...(outras.length ? [{ nome: "Outras dívidas", valor: r2(soma(outras.map((d) => d.saldo))), sub: `${outras.length} com juros menores` }] : []),
    ...linhaParceladas,
  ];
  const porque: string[] = [];
  let veredito: string;
  if (primeira.juros <= rend) {
    veredito = "Seus juros estão baixos.";
    porque.push("Os juros ficam abaixo do que o dinheiro guardado rende: siga as parcelas em dia e mantenha a reserva.");
  } else if (plano.fim) {
    // o plano fecha: a data em que a última acaba é a resposta
    veredito = `Sem dívidas em ${mesLongo(ctx.atual, plano.fim)}.`;
    porque.push(...frasesDoPlano(ctx, plano));
  } else {
    veredito = `Comece ${pelo(primeira.nome)} ${minusc(primeira.nome)}.`;
    const extra = plano.extra;
    const nome = minusc(primeira.nome);
    const ele = feminino(primeira.nome) ? "ela" : "ele";
    if (primeira.parcela && primeira.parcela > 0) {
      const base = quitar(primeira.saldo, primeira.juros, primeira.parcela);
      const com = extra >= 50 ? quitar(primeira.saldo, primeira.juros, primeira.parcela + extra) : null;
      if (com && base) {
        porque.push(`Com ${money(extra)} a mais por mês ${no(primeira.nome)} ${nome}, ${ele} acaba em ${mesLongo(ctx.atual, addMonths(ctx.atual, com.meses))}, e não em ${mesLongo(ctx.atual, addMonths(ctx.atual, base.meses))}.`);
        if (base.juros - com.juros >= 1) porque.push(`Você deixa de pagar uns ${money(r2(base.juros - com.juros))} de juros.`);
      } else if (com) {
        porque.push(`Só com a parcela de hoje, os juros comem quase tudo. Com ${money(extra)} a mais por mês, acaba em ${mesLongo(ctx.atual, addMonths(ctx.atual, com.meses))}.`);
      } else if (base) {
        porque.push(`Na parcela de hoje, acaba em ${mesLongo(ctx.atual, addMonths(ctx.atual, base.meses))}. Quando entrar um dinheiro extra, ele vai primeiro para ${ele}.`);
      } else {
        porque.push(`A parcela de hoje não cobre os juros (${money(r2(primeira.saldo * primeira.juros))} por mês): a dívida só cresce. Vale conversar com o banco para trocar por uma mais barata.`);
      }
    } else if (extra >= 50) {
      const com = quitar(primeira.saldo, primeira.juros, extra);
      porque.push(
        com
          ? `Pondo ${money(extra)} por mês ${no(primeira.nome)} ${nome}, acaba em ${mesLongo(ctx.atual, addMonths(ctx.atual, com.meses))}. Os juros até lá: uns ${money(com.juros)}.`
          : `Os juros d${ele} passam de ${money(r2(primeira.saldo * primeira.juros))} por mês: pague mais que isso, senão a dívida cresce.`,
      );
    } else {
      porque.push(`Hoje não sobra para pagar mais, e só de juros ${ele} cresce ${money(r2(primeira.saldo * primeira.juros))} por mês. Vale negociar uma parcela que caiba no seu mês.`);
    }
    if (dividas.length > 1) porque.push(`Quando ${ele} acabar, o que você pagava ${feminino(primeira.nome) ? "nela" : "nele"} vai para a próxima da lista.`);
  }
  return {
    cartao: { tipo: "dividas", tag, tom: primeira.juros <= rend ? "bom" : plano.fim ? "acento" : "atencao", veredito, lista, porque: porque.slice(0, 3), aviso: "A ordem é dos juros mais altos para os mais baixos. Conta com os seus números; a decisão é sua." },
    botoes: comVerTudo([anotar, ...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]),
    legenda: nota ?? "Mudou alguma dívida? Me conte.",
  };
}

// ───────── 3. dinheiro extra ─────────

interface Destino {
  tipo: "divida" | "mes" | "reserva" | "meta" | "livre";
  rotulo: string;
  valor: number;
  sub: string;
  nome?: string;
}

/** "vou receber 2.400 de décimo terceiro: quito a fatura ou guardo?": onde o extra rende mais, com o mês da pessoa. */
export function ondeUsarExtra(p: { valor: number; origem: string }, ctx: ContextoCoord): RespostaCoord {
  const tag = `Dinheiro extra${p.origem && p.origem !== "dinheiro extra" ? ` · ${nomeCurto(p.origem)}` : ""}`;
  const rend = rendimentoMes(ctx.cdiAno);
  const destinos: Destino[] = [];
  let resto = r2(p.valor);
  const porque: string[] = [];
  // 1. a dívida mais cara (juros bem acima do que o dinheiro guardado rende)
  const cara = [...ctx.dividas].filter((d) => d.saldo > 0.004 && d.juros > 2 * rend).sort((a, b) => b.juros - a.juros)[0];
  if (cara && resto > 0.004) {
    const v = r2(Math.min(resto, cara.saldo));
    const tudo = v >= cara.saldo - 0.004;
    destinos.push({ tipo: "divida", rotulo: tudo ? `Quitar ${art(cara.nome)} ${minusc(cara.nome)}` : `${comMaiuscula(no(cara.nome))} ${minusc(cara.nome)}`, valor: v, sub: `${pctMes(cara.juros)} de juros ao mês`, nome: cara.nome });
    porque.push(`${comMaiuscula(art(cara.nome))} ${minusc(cara.nome)} custa ${pctMes(cara.juros)} ao mês. Guardado, o dinheiro rende perto de ${pctMes(rend)}.`);
    porque.push(`${tudo ? "Quitando" : `Pondo ${feminino(cara.nome) ? "nela" : "nele"}`}, são ${money(r2(v * cara.juros))} de juros a menos por mês${tudo && cara.parcela ? `, e ${money(cara.parcela)} livres a mais` : ""}.`);
    resto = r2(resto - v);
  }
  // 2. um dos próximos três meses no vermelho (mesmo sem guardar nada)
  for (let k = 1; k <= 3 && resto > 0.004; k++) {
    const m = mesDo(ctx, k);
    const falta = r2(-(m.sobra + m.guardar));
    if (falta > 0.004) {
      const v = r2(Math.min(resto, falta));
      const mes = mesLongo(ctx.atual, m.key);
      destinos.push({ tipo: "mes", rotulo: `Separar para ${mes}`, valor: v, sub: m.motivo ? `por causa ${feminino(m.motivo) ? "da" : "do"} ${m.motivo}` : "o mês fica no vermelho" });
      porque.push(`${comMaiuscula(mes)}${m.motivo ? ` tem ${m.motivo} e` : ""} ficaria ${money(falta)} no vermelho.`);
      resto = r2(resto - v);
      break;
    }
  }
  // 3. a reserva, até a meta da pessoa
  const metaReserva = r2(ctx.mesesReserva * ctx.custoMes);
  if (resto > 0.004 && ctx.custoMes > 0 && ctx.guardado < metaReserva - 0.004) {
    const v = r2(Math.min(resto, metaReserva - ctx.guardado));
    destinos.push({ tipo: "reserva", rotulo: "Guardar", valor: v, sub: `reserva vai a ${emMeses((ctx.guardado + v) / ctx.custoMes)}` });
    if (porque.length < 2) porque.push(ctx.guardado / ctx.custoMes < 0.05 ? "Reserva é o dinheiro do imprevisto, e hoje você ainda não tem uma." : `Reserva é o dinheiro do imprevisto: a sua cobre ${emMeses(ctx.guardado / ctx.custoMes)} de contas hoje.`);
    resto = r2(resto - v);
  }
  // 4. a meta de prazo mais perto
  const meta = [...ctx.metas].filter((m) => m.alvo - m.atual > 0.004).sort((a, b) => a.prazo.localeCompare(b.prazo))[0];
  if (resto > 0.004 && meta) {
    const v = r2(Math.min(resto, meta.alvo - meta.atual));
    destinos.push({ tipo: "meta", rotulo: `Meta ${meta.nome}`, valor: v, sub: `fica em ${Math.round(((meta.atual + v) / meta.alvo) * 100)}% dela`, nome: meta.nome });
    if (porque.length < 2) porque.push(`Com ele, a meta ${meta.nome} fica mais perto do prazo (${mesLongo(ctx.atual, meta.prazo)}).`);
    resto = r2(resto - v);
  }
  if (resto > 0.004) {
    destinos.push({ tipo: "livre", rotulo: destinos.length ? "Sobra para usar" : "Livre para usar", valor: resto, sub: destinos.length ? "sem apertar nada" : "reserva já completa" });
    if (!porque.length) porque.push("Sua reserva já está completa e não vejo dívida cara. Dá para adiantar uma meta ou usar com calma.");
  }
  const d1 = destinos[0];
  const veredito =
    d1.tipo === "divida" ? (d1.rotulo.startsWith("Quitar") ? `Quite ${art(d1.nome!)} ${minusc(d1.nome!)} primeiro.` : `Ponha tudo ${no(d1.nome!)} ${minusc(d1.nome!)}.`)
    : d1.tipo === "mes" ? `Separe ${money(d1.valor)} para ${d1.rotulo.replace("Separar para ", "")}.`
    : d1.tipo === "reserva" ? "Guarde na reserva."
    : d1.tipo === "meta" ? `Ponha na meta ${d1.nome}.`
    : "Sua reserva já está completa.";
  const outros = destinos.length > 2 ? [destinos[0], { ...destinos[1], rotulo: "O resto", valor: r2(soma(destinos.slice(1).map((d) => d.valor))), sub: destinos.slice(1).map((d) => d.tipo === "reserva" ? "reserva" : d.tipo === "meta" ? `meta ${d.nome}` : d.tipo === "mes" ? "mês apertado" : "livre").join(" e ") }] : destinos;
  const botoes: BotaoConversa[] =
    d1.tipo === "divida" ? [{ titulo: "Sair das dívidas", texto: "como saio das dívidas?" }, ...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]
    : d1.tipo === "reserva" ? [{ titulo: "Guardei o extra", texto: `guardei ${reais(d1.valor)}` }, ...(botaoDe("meta") ? [botaoDe("meta")!] : [])]
    : d1.tipo === "meta" ? [{ titulo: "Guardei na meta", texto: `guardei ${reais(d1.valor)} para ${minusc(d1.nome!)}` }, ...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]
    : d1.tipo === "mes" ? [{ titulo: "Contas que faltam", texto: "quais contas faltam pagar?" }, ...(botaoDe("reserva") ? [botaoDe("reserva")!] : [])]
    : [...(botaoDe("meta") ? [botaoDe("meta")!] : [])];
  return {
    cartao: {
      tipo: "extra", tag, tom: d1.tipo === "divida" || d1.tipo === "mes" ? "acento" : "bom", veredito,
      lados: outros.map((d, i) => ({ rotulo: d.rotulo, valor: d.valor, sub: d.sub, ...(i === 0 ? { forte: true } : {}) })),
      porque: porque.slice(0, 3),
      aviso: AVISO_PLANO,
    },
    botoes: comVerTudo(botoes),
    legenda: LEGENDA,
  };
}

// ───────── 4. reserva ─────────

/** "quanto tenho de reserva?": quantos meses de contas o guardado cobre e quando chega na meta. */
export function situacaoReserva(ctx: ContextoCoord): RespostaCoord {
  const tag = "Reserva";
  const aviso = "Reserva é dinheiro fácil de tirar, para imprevisto. A decisão é sua.";
  if (ctx.custoMes <= 0.004) {
    return {
      cartao: { tipo: "reserva", tag, tom: "bom", veredito: "Ainda não sei o custo do seu mês.", lados: [{ rotulo: "Guardado", valor: ctx.guardado, sub: "somando os meses" }], porque: ["Anote as contas fixas e os gastos deste mês: com eles eu calculo quantos meses a reserva cobre."], aviso },
      botoes: comVerTudo([...(botaoDe("repete") ? [botaoDe("repete")!] : [])]),
      legenda: "Quando anotar as contas, pergunte de novo.",
    };
  }
  const cobre = ctx.guardado / ctx.custoMes;
  const meta = Math.max(1, ctx.mesesReserva);
  const alvo = r2(meta * ctx.custoMes);
  const completa = ctx.guardado >= alvo - 0.004;
  // o ritmo de guardar: o que o plano separa por mês, menos o que as metas levam
  const ritmo = r2(soma([1, 2, 3].map((k) => { const m = mesDo(ctx, k); return Math.max(0, m.guardar - outrasMetas(ctx, m.key)); })) / 3);
  const porque: string[] = [];
  let quando: string | null = null;
  if (completa) porque.push(`Passou dos ${meta} meses que você quer ter. O que guardar a mais pode ir para uma meta.`);
  else if (ritmo >= 1) {
    const n = Math.ceil((alvo - ctx.guardado) / ritmo - 1e-9);
    quando = n <= 120 ? addMonths(ctx.atual, n) : null;
    porque.push(quando ? `Guardando ${money(Math.ceil(ritmo))} por mês, chega a ${meta} meses (${money(alvo)}) em ${monthName(quando).toLowerCase()} de ${quando.slice(0, 4)}.` : `No ritmo de hoje, os ${meta} meses demoram mais de dez anos. Qualquer valor por mês já ajuda.`);
  } else porque.push(`Hoje o plano não separa nada para guardar. Com ${money(piso50(ctx.custoMes / 10) || 50)} por mês, ela já começa a crescer.`);
  if (!completa && cobre < 1) porque.push("O primeiro passo é ter um mês de contas guardado.");
  const botoes: BotaoConversa[] = [];
  if (!completa && ritmo >= 50) botoes.push({ titulo: `Guardei ${money(Math.ceil(ritmo)).replace(/,00$/, "")}`.slice(0, 20), texto: `guardei ${Math.ceil(ritmo)}` });
  if (botaoDe("meta")) botoes.push(botaoDe("meta")!);
  return {
    cartao: {
      tipo: "reserva", tag, tom: completa || cobre >= 1 ? "bom" : "atencao",
      veredito: completa ? `Sua reserva está completa: ${emMeses(cobre)}.` : cobre < 0.05 ? "Você ainda não tem reserva." : `Sua reserva cobre ${emMeses(cobre)}.`,
      lados: [
        { rotulo: "Guardado", valor: ctx.guardado, sub: "somando os meses" },
        { rotulo: "Custo de um mês", valor: ctx.custoMes, sub: "média das contas" },
      ],
      barra: { de: Math.min(cobre, meta), ate: meta, rotulo: `De 0 a ${meta} ${meta === 1 ? "mês" : "meses"}, a sua meta de reserva` },
      porque: porque.slice(0, 2),
      aviso,
    },
    botoes: comVerTudo(botoes),
    legenda: completa ? LEGENDA : "Quando guardar, me conte.",
  };
}

// ───────── 5. posso comprar? ─────────

export interface PedidoCompra {
  preco: number;
  descricao: string;
  /** a pessoa disse em quantas vezes */
  vezes: number | null;
  /** é gasto do dia a dia (mercado, delivery, restaurante): não se planeja nem se parcela */
  consumo: boolean;
  /** o teto da categoria, se a pessoa tem um */
  teto?: { categoria: string; limite: number; ja: number } | null;
}

function contextoDoConsultor(ctx: ContextoCoord, consumo: boolean): Contexto {
  return {
    cdiAno: ctx.cdiAno,
    dataTaxa: null,
    meses: ctx.meses.map((m) => ({ key: m.key, rotulo: m.rotulo, folga: m.sobra, renda: m.renda, parcelas: m.parcelas, ...(m.motivo ? { motivo: m.motivo } : {}) })),
    disponivel: r2(ctx.guardado + Math.max(0, ctx.livreHoje)),
    reservaMinima: ctx.custoMes,
    comprasParceladas: ctx.parceladas.length,
    rendaIrregular: ctx.rendaIrregular,
    jurosRecentes: ctx.jurosRecentes,
    viaja: false,
    consumo,
  };
}

/** "posso comprar uma geladeira de 3.500?": cabe no mês, cabe com o guardado, em quantas vezes, ou em que mês dá à vista. */
export function possoComprar(p: PedidoCompra, ctx: ContextoCoord): RespostaCoord {
  const coisa = p.descricao || "Compra";
  const tag = `Posso comprar?${p.descricao ? ` · ${nomeCurto(p.descricao)}` : ""}`;
  const dias = Math.max(1, ctx.diasAteFim);
  const livre = r2(ctx.livreHoje);
  const depois = r2(livre - p.preco);
  const anotar: BotaoConversa = { titulo: "Anotar a compra", texto: `gastei ${reais(p.preco)} ${p.descricao ? minusc(p.descricao) : ""}`.trim() };
  const consultor: BotaoConversa = { titulo: "Parcelo ou à vista?", texto: `${p.descricao ? minusc(p.descricao) : "compra"} de ${reais(p.preco)}: parcelo ou à vista?` };
  const linhaTeto = p.teto && p.teto.ja + p.preco > p.teto.limite ? `Passaria do teto de ${p.teto.categoria} (${money(p.teto.limite)}): já foram ${money(p.teto.ja)}.` : null;

  // cabe no livre do mês (com folga; o do dia a dia, só não pode passar)
  const margemHoje = margem({ renda: ctx.rendaAtual });
  // cabe no mês, mas a conta não aguenta até o dinheiro cair (o app já mostrava um valor do dia bem menor que o daqui)
  const caixa = ctx.caixa ?? null;
  if (caixa && depois >= 0 && p.preco > caixa.disponivel + 0.004) {
    return {
      cartao: {
        tipo: "comprar", tag, tom: "atencao", veredito: "Cabe no mês, mas não na conta agora.",
        lados: [
          { rotulo: "Na conta, sem destino", valor: Math.max(0, r2(caixa.disponivel)), sub: caixa.quando },
          { rotulo: "Livre do mês", valor: livre, sub: "contando o que ainda vai cair" },
        ],
        porque: [linhaTeto ?? "Se der, espere o dinheiro cair: aí cabe sem apertar nenhuma conta."],
        aviso: "Conta feita com o seu mês de hoje. A decisão é sua.",
      },
      botoes: comVerTudo([{ titulo: "Quanto dá hoje?", texto: "quanto dá para gastar hoje?" }]),
      legenda: LEGENDA,
    };
  }
  const porDiaCom = (v: number, naConta: number) => r2(Math.min(v / dias, caixa ? Math.max(0, naConta) / Math.max(1, caixa.dias) : Infinity));
  if (depois >= (p.consumo ? 0 : Math.min(margemHoje, livre * 0.25)) && depois >= 0) {
    return {
      cartao: {
        tipo: "comprar", tag, tom: linhaTeto ? "atencao" : "bom", veredito: "Cabe no livre do mês.",
        lados: [
          { rotulo: "Livre agora", valor: livre, sub: `${money(porDiaCom(livre, caixa?.disponivel ?? 0))} por dia` },
          { rotulo: "Depois da compra", valor: depois, sub: `${money(porDiaCom(depois, (caixa?.disponivel ?? 0) - p.preco))} por dia`, forte: true },
        ],
        porque: [linhaTeto ?? `${caixa ? caixa.quando.charAt(0).toUpperCase() + caixa.quando.slice(1) : "Até o fim do mês"}, dá ${money(porDiaCom(depois, (caixa?.disponivel ?? 0) - p.preco))} por dia depois ${p.descricao ? `${feminino(coisa) ? "da" : "do"} ${minusc(coisa)}` : "dela"}.`],
        aviso: "Conta feita com o seu mês de hoje. A decisão é sua.",
      },
      botoes: comVerTudo([anotar, ...(!p.consumo && p.preco >= 300 ? [consultor] : [])]),
      legenda: LEGENDA,
    };
  }
  if (p.consumo) {
    return {
      cartao: {
        tipo: "comprar", tag, tom: "atencao", veredito: "Não cabe no livre do mês.",
        lados: [
          { rotulo: "Livre agora", valor: Math.max(0, livre), sub: "até o fim do mês" },
          { rotulo: "Passaria", valor: r2(-depois), sub: "do livre do mês" },
        ],
        porque: [linhaTeto ?? "Dá para esperar o mês que vem, ou tirar do guardado se for importante."],
        aviso: "Conta feita com o seu mês de hoje. A decisão é sua.",
      },
      botoes: comVerTudo([{ titulo: "Quanto dá hoje?", texto: "quanto dá para gastar hoje?" }]),
      legenda: LEGENDA,
    };
  }

  // não cabe no livre: com o guardado, ainda fica um mês de contas de reserva?
  const disp = r2(ctx.guardado + Math.max(0, livre));
  if (ctx.custoMes > 0 && disp - p.preco >= ctx.custoMes) {
    const fica = r2(disp - p.preco);
    return {
      cartao: {
        tipo: "comprar", tag, tom: "bom", veredito: "Dá à vista, com o guardado.",
        lados: [
          { rotulo: "À vista agora", valor: p.preco, sub: livre > 0.004 ? "com o livre e o guardado" : "sai do guardado", forte: true },
          { rotulo: "Reserva depois", valor: fica, sub: `${emMeses(fica / ctx.custoMes)} de contas` },
        ],
        porque: ["Sua reserva continua acima de um mês de contas.", "Se tiver desconto no Pix, melhor ainda: me pergunte antes de pagar."],
        aviso: AVISO_PLANO,
      },
      botoes: comVerTudo([consultor, anotar]),
      legenda: LEGENDA,
    };
  }

  // não cabe agora: em que mês dá à vista (guardando), e como ficariam os meses parcelando
  const precisa = r2(p.preco - Math.max(0, livre));
  let w = 0;
  let plano: number[] | null = null;
  for (let k = 1; k <= 12 && !plano; k++) {
    const caps = Array.from({ length: k }, (_, j) => capacidade(ctx, mesDo(ctx, j + 1)));
    const d = distribuir(precisa, caps);
    if (d) {
      plano = d;
      w = k;
    }
  }
  const vezes = Math.min(24, Math.max(2, p.vezes ?? 10));
  const cc = contextoDoConsultor(ctx, false);
  const { melhor } = melhorParcelamento(p.preco, vezes, cc);
  const opcao = melhor ?? testarParcelas(p.preco, vezes, cc);
  const mesW = w ? addMonths(ctx.atual, w) : null;
  const nomeW = mesW ? mesLongo(ctx.atual, mesW) : "";
  const pior = opcao.pior.key ? mesLongo(ctx.atual, opcao.pior.key) : "";
  const parcelaCabe = Boolean(melhor?.folgado && !melhor.pesado);
  const veredito =
    parcelaCabe && mesW ? `Cabe em ${opcao.n}x. À vista, em ${nomeW}.`
    : parcelaCabe ? `Cabe em ${opcao.n}x.`
    : mesW && pior ? `${comMaiuscula(pior)} aperta. Em ${nomeW}, cabe à vista.`
    : mesW ? `Em ${nomeW}, cabe à vista.`
    : "Nos próximos 12 meses, não cabe.";
  const porMes = plano ? Math.max(...plano) : 0;
  const mesesBarras = Array.from({ length: Math.min(opcao.n, 12) }, (_, k) => {
    const m = mesDo(ctx, k + 1);
    const l = r2(m.sobra - opcao.parcela);
    return { rotulo: m.rotulo, livre: l, apertado: l < margem(m) };
  });
  const vermelhos = mesesBarras.filter((m) => m.livre < 0).length;
  const subParcela = parcelaCabe ? "por mês: cabe com folga"
    : vermelhos > 1 ? (vermelhos === mesesBarras.length ? "todos os meses ficam no vermelho" : `${vermelhos} meses ficam no vermelho`)
    : opcao.pior.livre < 0 ? `${pior} fica no vermelho` : `${pior} fica apertado`;
  const lados = [
    ...(mesW ? [{ rotulo: `À vista em ${nomeW}`, valor: p.preco, sub: w === 1 ? `separando ${money(porMes)}` : `guardando ${plano && plano.some((v) => v < porMes - 0.5) ? "uns " : ""}${money(porMes)} por mês`, forte: !parcelaCabe }] : []),
    { rotulo: `Em ${opcao.n}x agora`, valor: opcao.parcela, sub: subParcela, ...(parcelaCabe ? { forte: true } : {}) },
  ];
  const porque: string[] = [];
  if (!parcelaCabe && vermelhos > 1) porque.push(`Com a parcela de ${money(opcao.parcela)}, ${vermelhos === mesesBarras.length ? "todos os meses ficam" : `${vermelhos} meses ficam`} no vermelho.`);
  else if (!parcelaCabe && opcao.pior.motivo) porque.push(`${comMaiuscula(pior)} já tem ${opcao.pior.motivo}.`);
  if (parcelaCabe) porque.push(`A parcela de ${money(opcao.parcela)} cabe em todos os meses, se for sem juros. Para comparar com o preço à vista, me pergunte.`);
  else if (mesW) porque.push(`Se der para esperar, ${nomeW} é o melhor mês: compra à vista e sem aperto.`);
  else porque.push("Nem guardando o que sobra dá para juntar esse valor em 12 meses. Vale esperar uma parcela acabar ou procurar um preço menor.");
  if (linhaTeto) porque.push(linhaTeto);
  const botoes: BotaoConversa[] = [];
  // já no mês que vem: o livre de hoje quase paga, não precisa de meta
  if (mesW && w > 1) {
    const t = `Guardar até ${monthName(mesW).toLowerCase()}`;
    botoes.push({ titulo: t.length <= 20 ? t : `Meta até ${monthName(mesW).toLowerCase()}`, texto: pedidoCriarMeta(coisa, p.preco, mesW, ctx.atual) });
  } else if (botaoDe("meta")) botoes.push(botaoDe("meta")!);
  botoes.push(consultor);
  return {
    cartao: {
      tipo: "comprar", tag, tom: parcelaCabe ? "bom" : "acento", veredito,
      lados,
      meses: mesesBarras,
      mesesRotulo: `Livre nos próximos meses, com a compra em ${opcao.n}x`,
      porque: porque.slice(0, 3),
      aviso: AVISO_PLANO,
    },
    botoes: comVerTudo(botoes),
    legenda: LEGENDA,
  };
}

/** O card em texto: vai na conversa do app (o app desenha o card) e no WhatsApp se a imagem falhar. */
export function textoDoCoordenador(k: Omit<CartaoCoordenador, "texto">): string {
  const lados = (k.lados ?? []).map((l) => `${l.rotulo}: *${money(l.valor)}* (${l.sub})`);
  const lista = (k.lista ?? []).map((l, i) => `${i + 1}. ${l.nome}: ${money(l.valor)} · ${l.sub}`);
  return [`*${k.veredito}*`, ...lados, ...lista, ...k.porque, `_${k.aviso}_`].filter(Boolean).join("\n");
}
