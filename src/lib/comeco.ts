// Começo guiado de quem chega: sete passos, do "app na tela" ao "quer guardar todo mês?".
// Os dois primeiros são do aparelho e do WhatsApp (pôr o app na tela, ligar o WhatsApp); os cinco outros, dos dados
// (extratos, o que se repete, cartão, bancos, guardar), que a conversa vai puxando, uma pergunta de cada vez
// (comecoConversa.ts). Aparecem no topo do Início, como bolinhas.
import { esperaEscolha } from "./mesesAntigos";
import type { Doc, Usuario } from "./store";
import { addMonths, diaLocal, monthKeyOf, monthName, todayISO } from "./dates";
import { escolheGuardar, faltaEscolherGuardar } from "./finance";

export interface PassoComeco {
  n: number;
  chave: "tela" | "whatsapp" | "extratos" | "repetidos" | "cartao" | "saldo" | "guardar";
  /** o nome curto, na lista do Mês */
  texto: string;
  /** o que o banqueiro pede na conversa */
  pedido: string;
  /** texto que já vem escrito na conversa ao tocar no passo ("" abre vazia) */
  modelo: string;
  ok: boolean;
}

/** Os passos dos dados (os que a conversa puxa). */
const DIAS_DE_COMECO = 60;
/** Uma pergunta do começo sem resposta vale por 3 dias: depois disso, o passo segue sem ela. */
export const PRAZO_DA_PERGUNTA = 3 * 86_400_000;
const esperando = (p: { em: string } | undefined, agora: number) => Boolean(p) && agora - Date.parse(p!.em) < PRAZO_DA_PERGUNTA;

/** A partir deste dia, o extrato do mês de agora já diz alguma coisa: antes, valem os três meses que fecharam. */
export const DIA_DO_MES_DE_AGORA = 10;
const mesCorrendo = (hoje: string) => Number(hoje.slice(8, 10)) >= DIA_DO_MES_DE_AGORA;
/**
 * Os meses que o começo pede, três no mínimo e sem máximo (quanto mais, melhor o app conhece a pessoa): do dia 10 em
 * diante, o de hoje até agora e os dois anteriores; antes do dia 10, os três que já fecharam.
 */
export const mesesDoComeco = (hoje: string): string[] => (mesCorrendo(hoje) ? [0, -1, -2] : [-1, -2, -3]).map((n) => addMonths(monthKeyOf(hoje), n));
/** Os meses que ainda faltam para começar (vazio: já dá). Três outros meses também servem, desde que o de agora venha a partir do dia 10. */
export function mesesQueFaltam(lidos: string[], hoje: string): string[] {
  const agora = monthKeyOf(hoje);
  const faltam = mesesDoComeco(hoje).filter((m) => !lidos.includes(m));
  return lidos.length >= 3 ? faltam.filter((m) => m === agora) : faltam;
}
/** O recado do ano inteiro: mínimo, não máximo. */
export const QUANTO_MAIS = "São 3 meses no mínimo. Se quiser, mande até o ano inteiro: quanto mais meses, melhor eu conheço os seus gastos e o que entra.";
/** Nos primeiros dias, o mês de agora entra se a pessoa já gastou alguma coisa nele. */
export const seJaGastou = (hoje: string): string => (mesCorrendo(hoje) ? "" : ` Se já gastou alguma coisa em *${nomeDoMes(monthKeyOf(hoje))}*, mande o deste mês também.`);
const nomeDoMes = (k: string) => monthName(k).toLowerCase();
/** "*dezembro* (até hoje), *novembro* e *outubro*" */
export function mesesPorExtenso(meses: string[], hoje: string): string {
  const nomes = meses.map((k) => `*${nomeDoMes(k)}*${k === monthKeyOf(hoje) ? " (até hoje)" : ""}`);
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}` : nomes[0] ?? "";
}

type DadosDoComeco = Pick<Doc, "extrato" | "recurring" | "revisaoExtrato" | "settings" | "saldos" | "semCartao"> & Partial<Pick<Doc, "confirmaCartao" | "perguntaSobra" | "mesesDoExtrato" | "semMaisExtratos" | "saldosLidos" | "incomes" | "contasDepois" | "historico" | "mesesAntigos">>;

/** Começou sem extrato e ainda não contou nada do que entra e sai todo mês: a conversa pergunta (quem já usava o app não passa por isto). */
export const faltaContar = (d: DadosDoComeco): boolean =>
  escolheGuardar(d.settings) && Boolean(d.semMaisExtratos) && !d.mesesDoExtrato?.length && !d.contasDepois && !d.recurring.length && !(d.incomes ?? []).some((i) => !i.auto);

export function passosDoComeco(d: DadosDoComeco, agora: number = Date.now(), hoje: string = todayISO(new Date(agora))): PassoComeco[] {
  const revisando = Boolean(d.revisaoExtrato?.itens.length) && esperando(d.revisaoExtrato, agora);
  // três meses no mínimo, para saber o que se repete e montar o mês: pede o que falta (ou a pessoa diz que não tem).
  // Com os extratos lidos, a última pergunta deste passo: ver todos os meses ou só a média
  const lidos = d.mesesDoExtrato;
  const temExtratos = Boolean(d.semMaisExtratos) || (lidos ? !mesesQueFaltam(lidos, hoje).length : d.recurring.length > 0 || (d.extrato?.grupos.length ?? 0) > 0);
  const extratos = temExtratos && !(lidos && esperaEscolha(d, agora));
  const passos: Omit<PassoComeco, "n">[] = [
    {
      chave: "extratos",
      texto: "Mandar os extratos",
      pedido: `Me envie o extrato do banco de ${mesesPorExtenso(mesesDoComeco(hoje), hoje)}. ${seJaGastou(hoje)} Se tiver as faturas do cartão desses mesmos meses, envie também.\n\n${QUANTO_MAIS}\n\nPode ser PDF, CSV ou print, tudo de uma vez, sem escrever nada. Recebe de mais de um jeito? Me conta antes, do seu jeito, que eu leio melhor: *salário dia 5 e comissão dia 20, que varia*.\n\nNão tem agora? Mande *sem extrato* e eu sigo.`,
      modelo: "",
      ok: extratos,
    },
    {
      chave: "repetidos",
      texto: "Conferir o que se repete todo mês",
      pedido: "Confira a lista do que se repete todo mês: responda *sim* se estiver certo, ou *tira o 3* (o número) para tirar algum.",
      modelo: "",
      ok: extratos && !revisando && !faltaContar(d),
    },
    {
      chave: "cartao",
      texto: "Cartão de crédito",
      pedido: "Você usa cartão de crédito? Se usa, mande a fatura dele, em PDF ou print: com ela eu descubro qual é o cartão, as datas e as compras. Tem mais de um? Mande a de cada um.\n\nSe preferir escrever: *a fatura tá 650, fecha 28 e vence 4*. Se não usa, mande *não tenho cartão*.",
      modelo: "a fatura tá ",
      // o cartão que veio da fatura espera a pessoa dizer se é ele mesmo
      ok: (Boolean(d.settings.cartao) || Boolean(d.semCartao)) && !esperando(d.confirmaCartao, agora),
    },
    {
      chave: "saldo",
      texto: "Quanto tem hoje em cada banco",
      pedido: "Quanto você tem hoje em cada banco? Mande, por exemplo, *saldo Itaú 0, Nubank 250, Inter 120*. Eu confiro se fecha com o que anotei.",
      // quando o extrato já mostrou o saldo, a conversa pergunta se é esse, com botões
      modelo: d.saldosLidos?.some((x) => x.valor != null) ? "" : "saldo ",
      ok: d.saldos.length > 0 && !esperando(d.perguntaSobra, agora),
    },
    // quem já usava o app não passa por aqui: a meta de guardar dele fica como está
    ...(escolheGuardar(d.settings) ? [{
      chave: "guardar" as const,
      texto: "Guardar todo mês: sim ou não",
      pedido: "Quer guardar 30% do que entra todo mês? Se sim, eu separo esse valor e mostro o resto como livre. Se não, mostro tudo que está livre para gastar.",
      modelo: "",
      ok: !faltaEscolherGuardar(d.settings),
    }] : []),
  ];
  return passos.map((p, i) => ({ ...p, n: i + 1 }));
}

/** O começo guiado vale para quem chegou há pouco (ou ainda não tem nada) e não terminou. */
export function comecoAtivo(d: DadosDoComeco & Pick<Doc, "comecoFeito" | "incomes">, hoje: string): boolean {
  return naJanelaDoComeco(d, hoje) && passosDoComeco(d, undefined, hoje).some((p) => !p.ok);
}

/** Chegou há pouco (ou ainda não tem nada) e o começo não foi fechado, com passo faltando ou não. */
export function naJanelaDoComeco(d: Pick<Doc, "comecoFeito" | "incomes" | "recurring" | "settings">, hoje: string): boolean {
  if (d.comecoFeito) return false;
  const novo = d.recurring.length === 0 && !d.incomes.some((i) => i.tipo === "Fixo" && !i.auto);
  const recente = Boolean(d.settings.comecoEm) && Date.parse(hoje) - Date.parse(d.settings.comecoEm!) <= DIAS_DE_COMECO * 86400000;
  return novo || recente;
}

/** O próximo passo que falta (null: terminou). */
export function proximoPasso(d: Parameters<typeof passosDoComeco>[0], hoje?: string): PassoComeco | null {
  return passosDoComeco(d, undefined, hoje).find((p) => !p.ok) ?? null;
}

/** Conta sem nada anotado ainda: nenhum ganho (os automáticos não contam), nenhuma conta fixa e nenhum gasto. */
export function contaVazia(d: { incomes: { auto?: boolean }[]; recurring: unknown[]; bills: unknown[] }): boolean {
  return !d.incomes.some((i) => !i.auto) && d.recurring.length === 0 && d.bills.length === 0;
}

/** O que se sabe da pessoa (fora dos dados dela): se já abriu o app pela tela de início e se ligou o WhatsApp. */
export type Chegada = Pick<Usuario, "naTelaEm" | "whatsapp" | "criadoEm">;

/** Os passos de quem chega, na ordem: o app na tela primeiro (sem ele, nenhum aviso chega no iPhone). */
export function passosDaChegada(d: Parameters<typeof passosDoComeco>[0], eu: Chegada, agora: number = Date.now()): PassoComeco[] {
  const antes: Omit<PassoComeco, "n">[] = [
    {
      chave: "tela",
      texto: "Pôr o app na tela",
      pedido: "Ponha o Meu Banqueiro na tela de início do celular: ele abre com um toque, como um aplicativo, e os avisos das contas chegam.",
      modelo: "",
      ok: Boolean(eu.naTelaEm),
    },
    {
      chave: "whatsapp",
      texto: "Ligar o WhatsApp",
      pedido: "Ligue o seu WhatsApp: é só mandar o código que aparece na tela, e tudo que você mandar pelo seu número vai para os seus dados.",
      modelo: "",
      ok: Boolean(eu.whatsapp),
    },
  ];
  // a conta criada agora ainda não abriu o app (é lá que o começo ganha a data): vale o dia do cadastro
  const settings = d.settings.comecoEm ? d.settings : { ...d.settings, comecoEm: diaDaConta(eu.criadoEm) };
  return [...antes, ...passosDoComeco({ ...d, settings }, agora)].map((p, i) => ({ ...p, n: i + 1 }));
}

/**
 * As bolinhas do Início valem para quem chegou há pouco (até 60 dias da conta ou do começo) e ainda falta algum passo.
 * Quem tocou em "Já sei usar" (comecoFeito) não vê mais.
 */
export function chegadaAtiva(d: Parameters<typeof comecoAtivo>[0], eu: Chegada, hoje: string): boolean {
  if (d.comecoFeito) return false;
  const conta = Date.parse(hoje) - Date.parse(diaDaConta(eu.criadoEm)) <= DIAS_DE_COMECO * 86400000;
  if (!conta && !comecoAtivo(d, hoje)) return false;
  return passosDaChegada(d, eu).some((p) => !p.ok);
}

// ── Os avisos que cobram o passo que falta (a notificação do próprio app, sem custo) ──

/** Em que dias depois da conta criada o aviso sai, e em qual janela do dia (10h ou 18h). Depois do 7º dia, para. */
export const DIAS_DE_COBRAR: Record<number, 10 | 18> = { 1: 10, 2: 18, 4: 10, 7: 18 };

/** Quem criou a conta a partir deste dia já passa pelas boas-vindas que anotam o "Na tela". */
export const COBRA_TELA_DESDE = "2026-12-20";

/** O dia do cadastro no horário daqui (criadoEm é em UTC: quem se cadastra às 22h ainda está no mesmo dia). */
export const diaDaConta = diaLocal;

/** Quantos dias desde a conta criada (o dia do cadastro é o dia 0). */
export function diaDaChegada(criadoEm: string, hoje: string): number {
  return Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${diaDaConta(criadoEm)}T12:00:00Z`)) / 86_400_000);
}

/** O aviso de cada passo: curto, com o que ganha, e o toque abre direto no passo. */
export function avisoDoPasso(chave: PassoComeco["chave"]): { title: string; body: string; url: string } {
  switch (chave) {
    case "tela":
      return { title: "Falta 30 segundos", body: "Ponha o Meu Banqueiro na tela do celular: abre com um toque e os avisos das contas chegam.", url: "/bem-vindo" };
    case "whatsapp":
      return { title: "Falta 1 minuto", body: "Ligue o seu WhatsApp: toque e o código já aparece.", url: "/bem-vindo?passo=3" };
    case "extratos":
      return { title: "Seu mês em 1 minuto", body: "Mande os extratos dos 3 últimos meses e eu monto o seu mês sozinho.", url: "/?comecar=passo" };
    case "repetidos":
      return { title: "Confira o que se repete", body: "Separei o que entra e sai todo mês. Confira se está certo.", url: "/?comecar=passo" };
    case "cartao":
      return { title: "Ainda falta o cartão", body: "Quando a fatura fecha e quando vence: assim eu te aviso antes.", url: "/?comecar=passo" };
    case "saldo":
      return { title: "Quanto tem em cada banco?", body: "Confirme o saldo de hoje e eu confiro se fecha.", url: "/?comecar=passo" };
    case "guardar":
      return { title: "Quer guardar todo mês?", body: "Responda sim ou não e eu mostro quanto está livre para gastar.", url: "/?comecar=passo" };
  }
}

/**
 * O aviso do dia para quem está chegando, ou null: só nos dias 1, 2, 4 e 7, na janela certa, com algum passo faltando.
 * `janela`: a janela de 2 horas da rodada (10 = das 10h às 11h59).
 */
export function cobrancaDoDia(d: Parameters<typeof passosDoComeco>[0] & Pick<Doc, "comecoFeito">, eu: Chegada, hoje: string, janela: number | null): { dia: number; chave: PassoComeco["chave"]; aviso: ReturnType<typeof avisoDoPasso> } | null {
  if (d.comecoFeito) return null;
  const dia = diaDaChegada(eu.criadoEm, hoje);
  if (DIAS_DE_COBRAR[dia] == null || DIAS_DE_COBRAR[dia] !== janela) return null;
  // contas de antes da escada não tinham como marcar o "Na tela": o aviso pula para o passo seguinte, para não
  // pedir a quem já tem o app na tela que ponha de novo (o cartão do Início se acerta sozinho ao abrir pelo ícone)
  const antiga = diaDaConta(eu.criadoEm) < COBRA_TELA_DESDE;
  const falta = passosDaChegada(d, eu).find((p) => !p.ok && !(antiga && p.chave === "tela"));
  return falta ? { dia, chave: falta.chave, aviso: avisoDoPasso(falta.chave) } : null;
}
