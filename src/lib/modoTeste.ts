// O modo teste do WhatsApp: quem cuida do app manda "modo teste" e passa a falar com o banqueiro numa conta de mentira, pelo
// mesmo caminho de sempre. Só muda a pessoa (TESTE, em store.ts), que não está na lista de ninguém. "Sair do teste" volta.
// Aqui ficam a decisão (de que conta é cada mensagem), os textos e a pessoa de mentira; quem lê e manda é a rota do WhatsApp.
import type { BotaoConversa } from "./cartaoConversa";
import { contaDoTeto } from "./config";
import { addDays, addMonths, monthKeyOf, monthLast, todayISO } from "./dates";
import type { Bill, Income } from "./finance";
import { emptyDoc, mutateDe, TESTE, type Doc } from "./store";
import { fold } from "./text";
import type { IncomingMessage } from "./whatsapp";

/** O começo de tudo que sai no teste, e o mesmo no título das mensagens com botão (que não aceita negrito). */
export const MARCA = "*Teste* · não entra na sua conta";
export const MARCA_NO_TITULO = MARCA.replace(/\*/g, "");

/** Uma mensagem esperando ele dizer de que conta é. */
type Guardada = Omit<IncomingMessage, "enviadaEm"> & { enviadaEm?: string };
/** Qual conta de mentira está valendo: cada "começar do zero" faz outra. */
export interface Comeco {
  n: number;
  pessoa: "andando" | "nova";
}
/** Fica em `whatsapp.teste`, no documento de quem cuida do app. As horas são as de quando ele mandou, em milissegundos. */
export interface TesteDoZap extends Comeco {
  entrou: number;
  ultima: number;
  /** já fechou: só serve para a mensagem do teste que a Meta entregar atrasada não cair na conta dele */
  saiu?: number;
  /** ele já escolheu como começar */
  escolheu?: true;
  /** a pergunta que o app acabou de fazer: aqui a resposta também vale escrita */
  pergunta?: "comeco" | "continuar";
  espera?: Guardada[];
  /** o mês (AAAA-MM) em que ele já ficou sabendo que o teste chegou ao limite do Claude */
  limite?: string;
}
/** Foi dito na conta dele antes de o modo teste abrir (ou, já fechado, antes de ele sair)? Depois do teste, ninguém está respondendo àquilo. */
export const antesDoTeste = (d: Pick<Doc, "whatsapp">, em: string): boolean => Date.parse(em) < (d.whatsapp?.teste?.saiu ?? d.whatsapp?.teste?.entrou ?? 0);

/** Um passo: ler a mensagem (na conta de mentira, quando tem `teste`) ou só dizer uma coisa. */
export type Passo = { ler: IncomingMessage; teste?: Comeco } | { dizer: string; botoes?: BotaoConversa[]; teste: boolean };

/** Sem mensagem no teste por este tempo, o app pergunta de que conta é a próxima. */
export const ESQUECEU_MS = 3 * 3600_000;
const MAX_ESPERA = 20;

// ───────── o que ele escreve ─────────

const QUERO = "(?:(?:eu|quero|queria|vou|vamos|pode|podemos|bora|da para|tem como|me) )*";
// "módulo teste", "mudo teste": é como a transcrição do áudio às vezes ouve
const MODO = "(?:modo|modulo|mudo) (?:d[eo] )?test(?:es?|ar)?", CONTA = "conta (?:de|do|para|pra) testes?";
const ABRE = "(?:entrar?|entre|abre|abra|abrir|liga|ligar|ligue|ativar?|ative|comecar?|iniciar?|usar?|ir|colocar?|botar?|poe|passar?|mudar?|voltar?)(?: (?:n?[oa]|em|pr?[oa]|para [oa]|uma?))?";
const FECHA = "(?:sair?|saia|saindo|fechar?|feche|encerrar?|desligar?|desativar?)(?: d?[oa])?";
const ENTRAR = new RegExp(`^${QUERO}(?:${ABRE} )?(?:${MODO}|${CONTA})$`);
const SAIR = new RegExp(`^${QUERO}(?:(?:${FECHA}|(?:terminar?|terminei|acabar?|acabei|parar?|fim)(?: (?:d?[oa]|com [oa]|de))?) (?:${MODO}|${CONTA}|testes?)|voltar? (?:para|pra) (?:a )?minha conta)$`);
/** Curtos demais para valer com o teste fechado. */
const SAIR_ABERTO = new RegExp(`^${QUERO}(?:sair?|saia|chega (?:de|do|com o) (?:${MODO}|testes?)|(?:o )?(?:${MODO}|teste) acabou|acabou o (?:${MODO}|teste))$`);
/** O pedido junto de outra coisa: "modo teste gastei 50", "gastei 50, abre o modo teste". */
const ENTRAR_COM = new RegExp(`\\b${MODO}\\b|^${QUERO}(?:${ABRE} )?${CONTA}\\b|\\b${ABRE} ${CONTA}$`);
/** "Anota 50 na conta de teste", com o teste fechado: sem isto, entrava na conta de verdade. Aberto, é só um gasto do teste. */
const NA_CONTA = new RegExp(`\\bna ${CONTA}\\b(?! (?:de|da|do|gratis)\\b)`);
const SAIR_COM = new RegExp(`\\b${FECHA} (?:${MODO}|${CONTA}|testes?)\\b(?! (?:de|da|do|gratis)\\b)`);
/** "O que é o modo teste?", "não quero sair do teste": fala dele, e não pede. */
const SOBRE = /^(?:o que|oque|que|qual|como|quando|onde|por ?que|p(?:a)?ra que|nao|nunca|sera|cade|existe|tem)\b/;
type Pedido = "entrar" | "sair" | "sobre" | "andando" | "nova" | "continuar" | "zero" | "e-teste" | "e-conta";
/** O texto de cada botão: diz tudo, e nunca é igual ao de outra coisa do app. */
const BOTOES: Record<Exclude<Pedido, "entrar" | "sair" | "sobre">, BotaoConversa & { escrito: RegExp }> = {
  andando: { titulo: "Mês já andando", texto: "modo teste: mês já andando", escrito: /^(?:o )?mes ja andando$/ },
  nova: { titulo: "Quem chega agora", texto: "modo teste: quem chega agora", escrito: /^(?:como )?quem chega agora$/ },
  continuar: { titulo: "Continuar", texto: "modo teste: continuar", escrito: /^continu(?:a|ar)$/ },
  zero: { titulo: "Começar do zero", texto: "modo teste: começar do zero", escrito: /^(?:comecar? )?do zero$/ },
  "e-teste": { titulo: "É teste", texto: "modo teste: é teste", escrito: /^(?:(?:e|sao) )?(?:do )?teste$/ },
  "e-conta": { titulo: "É da minha conta", texto: "modo teste: é da minha conta", escrito: /^(?:(?:e|sao) )?(?:d?a )?minha conta$/ },
};
const botoes = (...quais: (keyof typeof BOTOES)[]): BotaoConversa[] => quais.map((q) => ({ titulo: BOTOES[q].titulo, texto: BOTOES[q].texto }));
const SAIR_DO_TESTE: BotaoConversa = { titulo: "Sair do teste", texto: "sair do teste" };

/** Sem acento, pontos, aspas, emojis e o que vem em volta por educação. */
const limpo = (t: string) => fold(t).replace(/[^a-z0-9]+/g, " ").trim()
  .replace(/^(?:(?:por favor|pfv|pf|oi|ola|opa|ei|banqueiro|ok|entao|agora|bom dia|boa tarde|boa noite) )+/, "")
  .replace(/(?: (?:por favor|pfv|pf|ai|agora|ja|ta|ok|obrigad[oa]|valeu|(?:para|pra) mim|banqueiro))+$/, "");
/** O que a mensagem pede sobre o próprio modo teste, e se veio mais alguma coisa junto (que não é lida em conta nenhuma). */
function lerPedido(texto: string, aberto: TesteDoZap | null): { pedido: Pedido; resto?: true } | null {
  const f = limpo(texto);
  if (ENTRAR.test(f)) return { pedido: "entrar" };
  if (SAIR.test(f) || (aberto && SAIR_ABERTO.test(f))) return { pedido: "sair" };
  const pergunta = aberto?.espera?.length ? ["e-teste", "e-conta"] : aberto?.pergunta === "comeco" ? ["andando", "nova"] : aberto?.pergunta === "continuar" ? ["continuar", "zero"] : [];
  for (const [p, b] of Object.entries(BOTOES) as [keyof typeof BOTOES, (typeof BOTOES)[keyof typeof BOTOES]][]) if (f === limpo(b.texto) || (pergunta.includes(p) && b.escrito.test(f))) return { pedido: p };
  const sair = SAIR_COM.test(f);
  if (!sair && !ENTRAR_COM.test(f) && (aberto || !NA_CONTA.test(f))) return null;
  return SOBRE.test(f) ? { pedido: "sobre" } : { pedido: sair ? "sair" : "entrar", resto: true };
}
/** A mensagem é sobre o próprio modo teste? Vale também para o áudio, depois de ouvido. */
export const falaDoTeste = (texto: string, aberto?: TesteDoZap): Pedido | null => lerPedido(texto, aberto ?? null)?.pedido ?? null;

// ───────── o que ele ouve ─────────

const COMO = "Como você quer começar?\n• *Mês já andando*: salário, contas, cartão e gastos de exemplo\n• *Quem chega agora*: conta vazia, desde o primeiro oi";
const COMO_SAIR = "Para voltar, mande *sair do teste*.";
export const FALAS = {
  abriu: `Abri o modo teste. É uma conta de mentira: nada daqui mexe na sua.\n\n${COMO}\n\nOs lembretes do teste não chegam, e o app na tela continua com a sua conta. ${COMO_SAIR}`,
  zero: `Comecei outra conta de mentira.\n\n${COMO}\n\n${COMO_SAIR}`,
  andando: "Pronto. No exemplo você ganha R$ 4.000 todo dia 5, paga aluguel, academia, luz e internet, usa um cartão e junta para uma viagem.\n\nMande do seu jeito: *gastei 50 no mercado*, um áudio ou a foto de um comprovante.",
  jaAberto: "O modo teste já está aberto. Quer continuar de onde parou ou começar do zero?",
  continua: "Certo, o teste continua de onde parou. Pode mandar.",
  saiu: "Saí do teste. Agora tudo vale na sua conta, até o *desfazer*.",
  naoEstava: "O modo teste não está aberto. O que você manda aqui já vale na sua conta.",
  deQuem: "Você deixou o modo teste aberto. Esta mensagem é do teste ou da sua conta?",
  deQuemSao: (n: number) => `Você deixou o modo teste aberto. As ${n} mensagens que você mandou são do teste ou da sua conta?`,
  cheio: `Já guardei ${MAX_ESPERA} mensagens, e esta última não. Antes de continuar, me diga: elas são do teste ou da sua conta?`,
  jaNoTeste: "O modo teste está aberto. Pode mandar.",
  jaFoi: `Essa mensagem já ficou no teste. ${COMO_SAIR}`,
  botaoFechado: "Esse botão é do modo teste, que já está fechado. Não mudei nada na sua conta.",
  botaoDaConta: "Esse botão é de uma mensagem da sua conta, e o modo teste está aberto. Não mudei nada.\n\nPara usar, mande *sair do teste* e toque de novo.",
  chegouAntes: "Atenção: outra mensagem sua chegou antes desta e foi para a sua conta de verdade. Se era teste, mande *sair do teste* e depois *desfazer*, uma vez para cada mensagem.",
  restoAoAbrir: "Não anotei o resto. Escolha como começar e mande de novo.",
  resto: "Não anotei o resto. Mande de novo.",
  sobre: "O modo teste é uma conta de mentira, para você experimentar sem mexer na sua. Para abrir, mande só *modo teste*. Para sair, mande só *sair do teste*.\n\nNão anotei nada desta mensagem.",
  limite: "O teste chegou ao limite deste mês. Daqui em diante as respostas são mais simples.",
  naoLi: "O arquivo que veio junto eu não li. Mande de novo, sem escrever nada.",
  ficouFora: (n: number) => (n > 1 ? `As ${n} mensagens que esperavam a sua resposta não foram anotadas. Se eram da sua conta, mande de novo.` : "A mensagem que esperava a sua resposta não foi anotada. Se era da sua conta, mande de novo."),
};

// ───────── de que conta é cada mensagem ─────────

/** A Meta diz a hora só até o segundo. */
const seg = (ms: number) => Math.floor(ms / 1000);
const guardar = ({ enviadaEm, ...m }: IncomingMessage): Guardada => ({ ...m, ...(enviadaEm ? { enviadaEm: enviadaEm.toISOString() } : {}) });
const soltar = ({ enviadaEm, ...m }: Guardada): IncomingMessage => ({ ...m, ...(enviadaEm ? { enviadaEm: new Date(enviadaEm) } : {}) });

/**
 * O que fazer com uma mensagem do número de quem cuida do app. Muda `whatsapp.teste` no documento dele, e só isso: quem
 * chama faz na mesma gravação que marca a mensagem como vista (se o banco falhar, nada é lido em conta nenhuma, e a
 * mensagem repetida pela Meta não chega aqui). `anterior`: a hora da última mensagem que já tinha chegado.
 */
export function decidir(d: Pick<Doc, "whatsapp" | "esperando" | "apagaHoje" | "cancelaRenovacao">, m: IncomingMessage, anterior?: string, agora = Date.now()): Passo[] {
  const t = d.whatsapp.teste, aberto = t && t.saiu == null ? t : null, quando = m.enviadaEm?.getTime() ?? agora;
  const { pedido, resto } = lerPedido(m.text, aberto) ?? {};
  // o que veio junto do pedido não é lido em conta nenhuma, e ele fica sabendo
  const junto = !pedido ? "" : m.media && m.type !== "audio" ? FALAS.naoLi : !resto ? "" : pedido === "entrar" && !aberto ? FALAS.restoAoAbrir : FALAS.resto;
  const dizer = (fala: string, teste: boolean, b?: BotaoConversa[]): Passo[] => [{ dizer: junto ? `${fala}\n\n${junto}` : fala, teste, ...(b ? { botoes: b } : {}) }];
  const noTeste = (x: TesteDoZap, ler: IncomingMessage): Passo[] => [{ ler, teste: { n: x.n, pessoa: x.pessoa } }];

  if (pedido === "sobre") return dizer(FALAS.sobre, Boolean(aberto));
  if (pedido === "sair") {
    if (!aberto) return dizer(FALAS.naoEstava, false);
    const n = aberto.espera?.length ?? 0;
    fechar(aberto, quando);
    return dizer(n ? `${FALAS.saiu}\n\n${FALAS.ficouFora(n)}` : FALAS.saiu, false);
  }
  if (!aberto) {
    if (pedido === "entrar") {
      // mandou "modo teste" e um gasto em seguida, e o gasto chegou primeiro: já foi para a conta dele, e ele fica sabendo
      const antes = m.enviadaEm && anterior ? Date.parse(anterior) : NaN;
      const passou = antes >= quando && !(t?.saiu != null && antes <= t.saiu);
      d.whatsapp.teste = { n: Math.max(agora, (t?.n ?? 0) + 1), pessoa: "andando", entrou: quando, ultima: quando, pergunta: "comeco", ...(t?.limite ? { limite: t.limite } : {}) };
      // "Apago?", perguntado antes do teste na conta dele: um "sim" depois do teste não responde mais a isso
      delete d.esperando;
      delete d.apagaHoje;
      delete d.cancelaRenovacao;
      return dizer(passou ? `${FALAS.chegouAntes}\n\n${FALAS.abriu}` : FALAS.abriu, true, botoes("andando", "nova"));
    }
    if (pedido || m.deTeste) return dizer(FALAS.botaoFechado, false);
    // mandada no teste e entregue depois do "sair do teste"
    if (t?.saiu != null && seg(quando) < seg(t.saiu) && seg(quando) >= seg(t.entrou)) return noTeste(t, m);
    return [{ ler: m }];
  }

  const espera = aberto.espera ?? [];
  if (espera.length) {
    // "modo teste", com a pergunta no ar, é a resposta dela
    if (pedido === "e-teste" || pedido === "entrar") {
      delete aberto.espera;
      aberto.ultima = Math.max(aberto.ultima, quando);
      return [...espera.flatMap((x) => decidir(d, soltar(x), undefined, agora)), ...(junto ? [{ dizer: junto, teste: true }] : [])];
    }
    if (pedido === "e-conta") {
      fechar(aberto, quando);
      return [...dizer(FALAS.saiu, false), ...espera.flatMap((x): Passo[] => (x.deTeste ? dizer(FALAS.botaoFechado, false) : [{ ler: soltar(x) }]))];
    }
    if (espera.length >= MAX_ESPERA) return dizer(FALAS.cheio, false, botoes("e-teste", "e-conta"));
    aberto.espera = [...espera, guardar(m)];
    return dizer(FALAS.deQuemSao(aberto.espera.length), false, botoes("e-teste", "e-conta"));
  }
  if (pedido !== "entrar" && quando - aberto.ultima > ESQUECEU_MS) {
    aberto.espera = [guardar(m)];
    return dizer(FALAS.deQuem, false, botoes("e-teste", "e-conta"));
  }
  aberto.ultima = Math.max(aberto.ultima, quando);
  delete aberto.pergunta;
  const outra = (pessoa: Comeco["pessoa"]) => Object.assign(aberto, { n: Math.max(agora, aberto.n + 1), pessoa });
  switch (pedido) {
    case "entrar":
      aberto.pergunta = "continuar";
      return dizer(FALAS.jaAberto, true, botoes("continuar", "zero"));
    case "continuar":
      return dizer(FALAS.continua, true);
    case "zero":
      outra("andando");
      delete aberto.escolheu;
      aberto.pergunta = "comeco";
      return dizer(FALAS.zero, true, botoes("andando", "nova"));
    case "andando":
      // antes de escolher já era esta: o que ele anotou nesse meio-tempo fica
      if (aberto.escolheu || aberto.pessoa !== "andando") outra("andando");
      aberto.escolheu = true;
      return dizer(FALAS.andando, true, [{ titulo: "Quanto posso gastar?", texto: "quanto posso gastar hoje?" }, { titulo: "Meu resumo", texto: "resumo" }, SAIR_DO_TESTE]);
    case "nova":
      // a conta vazia começa como a de todo mundo: pelo primeiro oi
      outra("nova");
      aberto.escolheu = true;
      return noTeste(aberto, { id: m.id, from: m.from, type: "text", text: "oi", ...(m.enviadaEm ? { enviadaEm: m.enviadaEm } : {}) });
    case "e-teste":
      return dizer(FALAS.jaNoTeste, true);
    case "e-conta":
      return dizer(FALAS.jaFoi, true);
  }
  if (m.botao && !m.deTeste) return dizer(FALAS.botaoDaConta, true);
  return noTeste(aberto, m);
}

function fechar(t: TesteDoZap, quando: number): void {
  t.saiu = quando;
  delete t.espera;
  delete t.pergunta;
  delete t.escolheu;
}

/** Perto do limite do mês quem responde é o modelo leve, sem dizer nada: no teste ele fica sabendo, uma vez por mês. */
export function comLimite(d: Doc, passos: Passo[], hoje = todayISO()): Passo[] {
  const t = d.whatsapp.teste, mes = monthKeyOf(hoje);
  if (!t || t.limite === mes || !passos.some((p) => "ler" in p && p.teste)) return passos;
  // o modelo principal só é chamado se a mensagem inteira couber no que falta: ele para um pouco antes do limite
  const { teto, usado } = contaDoTeto(d, hoje, { id: TESTE });
  if (!(teto > 0) || usado < teto * 0.95) return passos;
  t.limite = mes;
  return [{ dizer: FALAS.limite, teste: true }, ...passos];
}

/** Até quanto a próxima mensagem dele espera um áudio ser ouvido: ele pode dizer "modo teste". */
export const ESCUTA_MS = 15_000;
/** Um aviso que não terminou segura os outros por este tempo, no máximo. */
export const VEZ_MS = 20_000;
let fila: Promise<unknown> = Promise.resolve();
export interface Vez { antes: Promise<unknown>; solta: () => void; /** quem solta é quem vai decidir, depois da resposta à Meta */ fica?: true }
/**
 * A vez de cada aviso da Meta, pega na chegada: "modo teste" e "gastei 50" no mesmo segundo vêm em dois avisos, e o
 * segundo não pode passar na frente porque o banco respondeu mais depressa para ele.
 */
export function pegarVez(): Vez {
  const antes = fila;
  let solta = () => {};
  const minha = new Promise<void>((ok) => {
    const limite = setTimeout(ok, VEZ_MS);
    solta = () => { clearTimeout(limite); ok(); };
  });
  fila = Promise.all([antes, minha]);
  return { antes, solta };
}

// ───────── a pessoa de mentira ─────────

/** Monta a conta de mentira, uma vez para cada começo: duas mensagens juntas não montam duas. */
export async function prepararTeste(c: Comeco, agora = new Date()): Promise<void> {
  await mutateDe(TESTE, (d) => {
    if ((d.testeN ?? 0) >= c.n) return;
    const nova = c.pessoa === "andando" ? pessoaDoExemplo(agora) : emptyDoc();
    for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k];
    // as perguntas que o app faz por conta própria não saem para esta conta: ele também não as promete
    Object.assign(d, nova, { testeN: c.n, semIniciativa: true });
  });
}

/** O mês já andando: as datas acompanham o dia de hoje, então há sempre conta paga, a luz por vencer (nunca vencida) e gasto de ontem. */
export function pessoaDoExemplo(agora = new Date()): Doc {
  const hoje = todayISO(agora), mes = monthKeyOf(hoje), passado = addMonths(mes, -1), dia = Number(hoje.slice(8));
  const d = emptyDoc();
  /** o dia do mês de daqui a `n` dias; até 28, que todo mês tem */
  const perto = (n: number) => Math.min(28, Number(addDays(hoje, n).slice(8)));
  const inicio = `${passado}-01`, as = (data: string) => new Date(Math.min(Date.parse(`${data}T12:00:00.000Z`), agora.getTime())).toISOString();
  d.months = [{ key: passado, guardado: 500, createdAt: as(inicio) }, { key: mes, guardado: null, createdAt: as(`${mes}-01`) }];
  d.settings = {
    ...d.settings, perfil: "clt", recebe: "fixo", comecoEm: inicio, diaFixo: 5, metaGuardar: 0.1, guardarEscolha: inicio,
    cartao: { nome: "Nubank", banco: "nubank", fechamento: perto(10), vencimento: perto(17), limite: 3000, desde: addDays(hoje, -20) },
  };
  const salario = (id: number, month: string, caiu: boolean): Income => ({ id, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: caiu ? "Recebido" : "Pendente", valorRecebido: null, obs: null, auto: false, ordem: id, dia: 5 });
  d.incomes = [salario(1, passado, true), salario(2, mes, dia >= 5)];
  const luz = Math.min(dia + 2, Number(monthLast(mes).slice(8)));
  d.recurring = ([["Aluguel", 1500, perto(-8)], ["Academia", 100, perto(-3)], ["Luz", 200, luz], ["Internet", 100, perto(6)]] as const).map(([conta, valor, vence], i) => ({ id: i + 1, conta, valor, inicio, parcelas: null, tipo: "Fixa" as const, dia: vence, ordem: i + 1 }));
  d.recurringPaid = d.recurring.flatMap((r) => [{ recurringId: r.id, month: passado, pago: true }, ...(r.dia! < dia ? [{ recurringId: r.id, month: mes, pago: true }] : [])]);
  const gasto = (data: string, conta: string, valor: number, extra: Partial<Bill> = {}): Omit<Bill, "id"> => ({ month: monthKeyOf(data), conta, tipo: "Variável", dia: Number(data.slice(8)), valor, pago: true, noCartao: false, origem: "whatsapp", createdAt: as(data), forma: "pix", ...extra });
  const cartao = { noCartao: true, pago: false, forma: "credito" as const };
  d.bills = [
    gasto(`${passado}-08`, "Mercado", 700), gasto(`${passado}-12`, "Gasolina", 250), gasto(`${passado}-16`, "Restaurante", 200),
    gasto(addDays(hoje, -6), "Mercado", 550), gasto(addDays(hoje, -5), "Farmácia", 60, cartao), gasto(addDays(hoje, -4), "Uber", 30),
    gasto(addDays(hoje, -3), "Restaurante", 80, cartao), gasto(addDays(hoje, -2), "Tênis", 300, { ...cartao, parcelas: 3 }), gasto(addDays(hoje, -1), "Padaria", 20),
  ].map((b, i) => ({ id: i + 1, ...b }));
  d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, prazo: addMonths(mes, 6), atual: 500 }];
  d.seq = { ...d.seq, income: d.incomes.length, recurring: d.recurring.length, bill: d.bills.length, meta: d.metas.length };
  d.atividade = { dias: Object.fromEntries([-6, -5, -4, -3, -2, -1].map((n) => [addDays(hoje, n), 1])), ultima: as(addDays(hoje, -1)) };
  // já passou do começo guiado e das boas-vindas
  d.lembretes = { modo: "3x" };
  d.comecoFeito = d.passeioEm = d.zapBoasVindas = d.zapVideo = as(inicio);
  return d;
}
