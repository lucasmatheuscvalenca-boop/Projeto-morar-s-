// O acesso de quem chega pelo site: pede a conta, ganha o período grátis, depois paga a mensalidade.
// Quem foi criado à mão (sem `acesso`) entra sem prazo, como sempre foi.
import { randomBytes, randomInt } from "node:crypto";
import { addDays, diaComAno, diaLocal, todayISO } from "./dates";
import { ADMIN, BLOQUEADO, listarUsuarios, mutateDe, readDocDe, usuarioAtual, type Acesso, type Cupom, type Doc, type Usuario, type Venda } from "./store";

type DocDosCupons = Pick<Doc, "venda" | "usuarios" | "metaCasal" | "migracoes">;

export const PRECO_PADRAO = 29.9;
export const DIAS_GRATIS = 30;
/** Pagamento atrasado: o app ainda abre por estes dias antes de fechar. */
export const TOLERANCIA_DIAS = 3;
/** Teto de cadastros esperando liberação (contra cadastros em massa). */
export const MAX_NA_FILA = 40;
/** Teto de contas criadas sem cupom que ainda não pagaram. */
export const MAX_SEM_PAGAR = 200;
export const CONVITE_DIAS = 14;
/** O código do WhatsApp vale por este tempo depois de aparecer na tela. */
/** O código fica à mostra no Início: vale o dia todo. Só funciona vindo do número do cadastro. */
export const CODIGO_MINUTOS = 24 * 60;
/** Com menos que isto pela frente, a tela já mostra um código novo. */
const CODIGO_FOLGA = 60 * 60_000;
/** Desconto do plano anual quando o valor não foi escolhido à mão. */
export const DESCONTO_ANUAL = 0.3;
/** O anual: o valor escolhido, ou 12 mensalidades com 30% de desconto, arredondado para terminar em 9 (29,90 → 249). */
export function precoAnualDe(v: Pick<Venda, "preco" | "precoAnual">): number {
  if (v.precoAnual) return v.precoAnual;
  const cheio = v.preco * 12 * (1 - DESCONTO_ANUAL);
  return cheio >= 20 ? Math.floor(cheio / 10) * 10 - 1 : Math.round(cheio * 100) / 100;
}
/** O desconto do anual em relação a 12 mensalidades, para baixo (30,6 é 30): o site e a tela de pagar mostram o mesmo. */
export function descontoAnualDe(v: Pick<Venda, "preco" | "precoAnual">): number {
  return v.preco > 0 ? Math.max(0, Math.floor((1 - precoAnualDe(v) / (v.preco * 12)) * 100 + 1e-9)) : 0;
}
/** O presente do cupom: um mês grátis. */
export const CUPOM_DIAS = 30;
/** Cada pessoa pode dar o presente a este tanto de gente. */
export const CUPOM_MAX_USOS = 3;
/** O cupom de quem cuida do app vale para mais gente (com teto, para um link que vazou não abrir a porta para todo mundo). */
export const CUPOM_MAX_USOS_ADMIN = 30;
/** O limite de sempre (o presente sem custo e o do Instagram são sempre de uma pessoa só). */
export const limiteNormal = (c: Pick<Cupom, "de" | "semCusto" | "insta" | "bio">) => (c.bio ? BIO_POR_MES : c.semCusto || c.insta ? 1 : c.de === ADMIN ? CUPOM_MAX_USOS_ADMIN : CUPOM_MAX_USOS);
/** Quantas pessoas este cupom aceita agora: `Infinity` quando quem cuida do app deixou sem limite. */
export const limiteDoCupom = (c: Pick<Cupom, "de" | "semCusto" | "insta" | "semLimite" | "bio">) => (c.semLimite && !c.semCusto && !c.insta && !c.bio ? Infinity : limiteNormal(c));
/** "2 de 3 usados", "14 usados · sem limite". Voltou ao limite com mais gente do que cabe: "14 usados · encerrado". */
export function usoDoCupom(c: Pick<Cupom, "de" | "usos" | "semCusto" | "insta" | "semLimite" | "bio">, hoje = todayISO()): string {
  if (c.bio) return c.bio.pausado ? "em pausa" : `${usosDoMes(c, hoje)} de ${BIO_POR_MES} neste mês`;
  const n = c.usos.length;
  const usados = `${n} ${n === 1 ? "usado" : "usados"}`;
  const max = limiteDoCupom(c);
  return max === Infinity ? `${usados} · sem limite` : n > max ? `${usados} · encerrado` : `${n} de ${max} usados`;
}
/** Quem dá o presente do Instagram: não é uma pessoa, é o perfil do Meu Banqueiro. */
export const DO_INSTAGRAM = "instagram";
/** O nome que aparece no presente do Instagram. */
export const NOME_DO_APP = "Meu Banqueiro";
/** O presente do Instagram espera a pessoa abrir por estes dias. */
export const INSTA_DIAS = 7;
/** Quantos presentes do Instagram saem por mês, quando quem cuida do app não escolheu outro número. */
export const INSTA_TETO = 50;
/** O link fixo da bio do Instagram: meubanqueiro.com/insta abre /presente/instagram. */
export const CODIGO_DA_BIO = "instagram";
/** Quantas pessoas entram por mês pelo link da bio (ele é público: sem teto, um dia de muita gente gastaria o mês inteiro do Claude). */
export const BIO_POR_MES = 20;
/** Quem entrou por este cupom neste mês. */
const usosDoMes = (c: Pick<Cupom, "usos">, hoje: string) => c.usos.filter((u) => diaLocal(u.em).slice(0, 7) === hoje.slice(0, 7)).length;
/** Presentes sem custo ainda não usados, no máximo (cada um abre uma conta que nunca paga). */
export const MAX_SEM_CUSTO_ABERTOS = 10;
/** Quantos presentes ainda dá para dar com este cupom. */
export const vagasDoCupom = (c: Pick<Cupom, "de" | "usos" | "semCusto" | "insta" | "semLimite" | "bio">, hoje = todayISO()) => (c.bio?.pausado ? 0 : Math.max(0, limiteDoCupom(c) - (c.bio ? usosDoMes(c, hoje) : c.usos.length)));

export type Situacao = "liberado" | "aguardando" | "vencido";

/** A venda com os valores padrão (documento antigo, sem nada configurado). */
export function vendaDe(d: { venda?: Venda }): Venda {
  const v = d.venda;
  return {
    modo: v?.modo === "automatico" || v?.modo === "fechado" ? v.modo : "fila",
    preco: typeof v?.preco === "number" && v.preco >= 0 && v.preco < 10_000 ? v.preco : PRECO_PADRAO,
    diasGratis: typeof v?.diasGratis === "number" && v.diasGratis >= 0 && v.diasGratis <= 365 ? Math.floor(v.diasGratis) : DIAS_GRATIS,
    convites: v?.convites ?? [],
    cupons: v?.cupons ?? [],
    contato: v?.contato || undefined,
    precoAnual: typeof v?.precoAnual === "number" && v.precoAnual > 0 && v.precoAnual < 100_000 ? v.precoAnual : undefined,
    asaas: v?.asaas,
    cobrancas: v?.cobrancas ?? [],
  };
}

/** Pode usar o app e o WhatsApp hoje? */
export function situacao(u: Pick<Usuario, "acesso">, hoje: string): Situacao {
  const a = u.acesso;
  if (!a || a.status === "cortesia") return "liberado";
  if (a.status === "aguardando") return "aguardando";
  // criou a conta sem cupom: só abre depois do primeiro pagamento
  if (a.status === "pagar") return "vencido";
  if (!a.ate) return "liberado";
  const limite = a.status === "ativa" ? addDays(a.ate, TOLERANCIA_DIAS) : a.ate;
  return hoje <= limite ? "liberado" : "vencido";
}

/** Quantos dias ainda tem (0 = acaba hoje). Sem prazo: null. */
export function diasRestantes(u: Pick<Usuario, "acesso">, hoje: string): number | null {
  const ate = u.acesso?.ate;
  if (!ate || u.acesso?.status === "cortesia" || u.acesso?.status === "aguardando") return null;
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86_400_000);
}

/**
 * O aviso de que o acesso está acabando (notificação no celular, sem custo): 3 dias antes, no último dia e,
 * para quem paga, no último dia da tolerância. Cada um sai uma vez só (a chave guarda a data do vencimento).
 */
export function avisoDeVencimento(u: Pick<Usuario, "acesso">, hoje: string): { chave: string; titulo: string; corpo: string; /** a linha de baixo do cartão do Início */ sub: string } | null {
  const a = u.acesso;
  if (!a?.ate || (a.status !== "teste" && a.status !== "ativa") || situacao(u, hoje) !== "liberado") return null;
  const dias = diasRestantes(u, hoje);
  if (dias == null) return null;
  // renova sozinho no cartão: só avisa se a cobrança não veio (último dia da tolerância)
  if (a.assinatura && dias !== -TOLERANCIA_DIAS) return null;
  // ela mesma cancelou: não ouve "renove", só até que dia vale, e uma vez
  if (a.cancelou && !a.assinatura && a.status === "ativa") return dias >= 0 && dias <= 3 ? { chave: `acesso:${a.ate}:3`, titulo: `O seu plano acaba ${dias === 0 ? "hoje" : dias === 1 ? "amanhã" : `em ${dias} dias`}`, corpo: `Você cancelou a assinatura, e nada mais é cobrado. O seu acesso vai até ${diaComAno(a.ate, hoje)}.`, sub: `assinatura cancelada: o acesso vai até ${diaComAno(a.ate, hoje)}` } : null;
  const oque = a.status === "teste" ? "Seus dias grátis" : "O seu plano";
  const sub = a.status === "teste" ? "escolha o plano para seguir anotando" : a.assinatura ? (a.assinatura.pix ? "o Pix deste mês não foi pago" : "a cobrança deste mês não passou") : "renove para seguir anotando";
  // de 3 a 1 dia antes é o mesmo aviso (uma vez só): se a rotina de um dia falhar, ele sai no seguinte
  const chave = `acesso:${a.ate}:${dias > 0 ? 3 : dias}`;
  if (dias >= 1 && dias <= 3) return { chave, titulo: `${oque} ${a.status === "teste" ? "acabam" : "acaba"} ${dias === 1 ? "amanhã" : `em ${dias} dias`}`, corpo: a.status === "teste" ? "Para continuar anotando, escolha o plano: mensal ou anual com desconto." : "Renove para continuar anotando sem parar. Nada é cobrado sozinho.", sub };
  if (dias === 0) return { chave, titulo: `${oque} ${a.status === "teste" ? "acabam" : "acaba"} hoje`, corpo: a.status === "teste" ? "A partir de amanhã o app e o WhatsApp param de anotar. Escolha o plano para continuar." : "Renove hoje para não ficar sem anotar.", sub };
  if (a.status === "ativa" && dias === -TOLERANCIA_DIAS) return { chave, titulo: "Último dia antes de o acesso fechar", corpo: `${a.assinatura ? sub[0].toUpperCase() + sub.slice(1) : "O plano venceu"} e o app fecha amanhã. Seus dados ficam guardados; ${a.assinatura ? `toque para pagar${a.assinatura.pix ? "" : " de outro jeito"}` : "é só renovar"}.`, sub };
  return null;
}

/** Conta criada sem cupom que nunca pagou fica guardada por este tempo; depois sai (nunca teve acesso, então não tem dados). */
export const DIAS_SEM_PAGAR = 30;
export function contasAbandonadas<T extends Pick<Usuario, "id" | "acesso" | "whatsapp">>(pessoas: T[], hoje: string): T[] {
  const corte = addDays(hoje, -DIAS_SEM_PAGAR);
  return pessoas.filter((u) => u.acesso?.status === "pagar" && !u.whatsapp && !u.acesso.pagoEm && !u.acesso.pagou && !u.acesso.assinatura && u.acesso.desde.slice(0, 10) < corte);
}

/** Uma linha sobre o acesso, para a lista de pessoas. */
export function resumoDoAcesso(u: Pick<Usuario, "acesso">, hoje: string): string {
  const a = u.acesso;
  if (!a) return "sem prazo";
  const dia = (iso: string) => diaComAno(iso, hoje);
  if (a.status === "aguardando") return a.origem === "cupom" ? "veio por cupom, esperando liberação" : "esperando liberação";
  if (a.status === "pagar") return a.pagou ? "pagou, falta você conferir e liberar" : "criou a conta, falta pagar";
  if (a.status === "cortesia") return "cortesia, sem prazo";
  const venceu = situacao(u, hoje) === "vencido";
  if (a.status === "teste") return venceu ? `grátis acabou em ${dia(a.ate!)}` : `grátis até ${dia(a.ate!)}`;
  if (a.status === "cancelada") return venceu ? `cancelou, acabou em ${dia(a.ate!)}` : `cancelou, usa até ${dia(a.ate!)}`;
  if (a.assinatura && a.status === "ativa") return a.assinatura.pix
    ? venceu ? `Pix do mês não pago, atrasado desde ${dia(a.ate!)}` : a.ate && a.ate < hoje ? "esperando o Pix do mês" : `renova por Pix (pago até ${dia(a.ate!)})`
    : venceu ? `cartão não renovou, atrasado desde ${dia(a.ate!)}` : a.ate && a.ate < hoje ? "esperando a renovação no cartão" : `renova sozinho no cartão (pago até ${dia(a.ate!)})`;
  return venceu ? `pagamento atrasado desde ${dia(a.ate!)}` : a.ate ? `pago até ${dia(a.ate)}` : "pagando";
}

/** O mesmo, em poucas palavras, para a linha de Ajustes no celular (a frase inteira fica dentro dela). */
export function acessoCurto(u: Pick<Usuario, "acesso">, hoje: string): string {
  const a = u.acesso;
  if (!a || a.status === "cortesia") return "sem prazo";
  if (a.status === "aguardando") return "em espera";
  if (a.status === "pagar") return a.pagou ? "conferindo" : "falta pagar";
  const dia = a.ate ? diaComAno(a.ate, hoje).replace(/\/20(\d\d)$/, "/$1") : "";
  const venceu = situacao(u, hoje) === "vencido";
  if (a.status === "teste") return venceu ? `acabou em ${dia}` : `grátis até ${dia}`;
  if (a.status === "cancelada") return venceu ? `acabou em ${dia}` : `usa até ${dia}`;
  if (venceu) return `venceu em ${dia}`;
  return a.ate ? (a.ate < hoje ? "renovando" : `pago até ${dia}`) : "em dia";
}

/** A situação de quem está usando agora (o administrador e quem está sem sessão não passam por isto). */
export async function situacaoAtual(hoje = todayISO()): Promise<Situacao> {
  const uid = await usuarioAtual();
  if (uid === ADMIN || uid === BLOQUEADO) return "liberado";
  return situacaoDe(uid, hoje);
}

export async function situacaoDe(uid: string, hoje = todayISO()): Promise<Situacao> {
  if (uid === ADMIN) return "liberado";
  const u = (await listarUsuarios()).find((x) => x.id === uid);
  const s = u ? situacao(u, hoje) : "liberado";
  if (s === "liberado") return s;
  // a lista das pessoas fica guardada por alguns segundos: antes de barrar alguém (que pode ter acabado
  // de pagar ou de ser liberado), confere a de agora
  const agora = (await listarUsuarios(true)).find((x) => x.id === uid);
  return agora ? situacao(agora, hoje) : "liberado";
}

// ───────── o que o administrador faz ─────────

/** Libera quem está esperando (ou recomeça o período grátis). */
export async function liberarComTeste(id: string, hoje = todayISO()): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (!u) return;
    // quem veio por cupom ganha o mês de presente, contado a partir da liberação
    const dias = u.acesso?.origem === "cupom" ? Math.max(CUPOM_DIAS, vendaDe(d).diasGratis) : vendaDe(d).diasGratis;
    // já tem até um dia mais longe (grátis ou pago): o presente nunca encurta
    if (u.acesso?.ate && u.acesso.ate >= addDays(hoje, dias) && (u.acesso.status === "teste" || u.acesso.status === "ativa")) return;
    u.acesso = { status: "teste", ate: addDays(hoje, dias), desde: u.acesso?.desde ?? new Date().toISOString(), origem: u.acesso?.origem ?? "site", liberadoEm: hoje };
  });
}

/** Soma o período pago na conta: mais um mês (ou um ano, com 12) a partir do fim do período (ou de hoje, se já venceu). */
export function somarPeriodo(u: Usuario, meses: number, hoje: string): void {
  const base = u.acesso?.ate && u.acesso.ate > hoje ? u.acesso.ate : hoje;
  // 12 meses valem um ano inteiro; o que passar disso (pagou o anual e mais um mês antes da conferência) soma 30 dias por mês
  const dias = Math.floor(meses / 12) * 365 + 30 * (meses >= 12 ? meses % 12 : Math.max(1, meses));
  u.acesso = { status: "ativa", ate: addDays(base, dias), desde: u.acesso?.desde ?? new Date().toISOString(), origem: u.acesso?.origem ?? "site", pagoEm: hoje, ...(u.acesso?.assinatura ? { assinatura: u.acesso.assinatura } : {}) };
  // pagou de outro jeito: a recusa do cartão ficou para trás
  delete u.acesso.assinatura?.recusou;
}

/** Anota um pagamento feito por fora (quem cuida do app tocou no botão). */
export async function anotarPagamento(id: string, meses = 1, hoje = todayISO()): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (u) somarPeriodo(u, meses, hoje);
  });
}

/** O acesso desta pessoa está aberto agora? (os atalhos do iPhone chegam sem passar pelas telas) */
export async function acessoAberto(id: string): Promise<boolean> {
  if (id === ADMIN) return true;
  const u = (await listarUsuarios(true)).find((x) => x.id === id);
  return Boolean(u?.ativo) && situacao(u!, todayISO()) === "liberado";
}

/** O primeiro pagamento foi conferido: abre o acesso pelo período pago, contado a partir de hoje. Devolve se liberou. */
export async function liberarPagamentoConferido(id: string, hoje = todayISO()): Promise<boolean> {
  // numa gravação só: dois toques em "Liberar" ao mesmo tempo somavam o período duas vezes
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (u?.acesso?.status !== "pagar" || !u.acesso.pagou) return false;
    somarPeriodo(u, u.acesso.pagou.meses, hoje);
    u.acesso = { ...u.acesso, liberadoEm: hoje };
    return true;
  });
}

/** Deixa a pessoa sem prazo (presente, família). */
export async function darCortesia(id: string): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (!u) return;
    u.acesso = { status: "cortesia", desde: u.acesso?.desde ?? new Date().toISOString(), origem: u.acesso?.origem ?? "site" };
  });
}

/** Cria um convite (vale para uma pessoa, por alguns dias). Devolve o código. */
export async function criarConvite(nota = "", hoje = todayISO()): Promise<string> {
  const codigo = randomBytes(9).toString("base64url");
  await mutateDe(ADMIN, (d) => {
    const v = vendaDe(d);
    // os vencidos e os já usados há mais de 60 dias saem
    const vivos = (v.convites ?? []).filter((c) => (c.usadoPor ? diaLocal(c.criadoEm) >= addDays(hoje, -60) : c.ate >= hoje)).slice(-30);
    d.venda = { ...v, convites: [...vivos, { codigo, criadoEm: new Date().toISOString(), ate: addDays(hoje, CONVITE_DIAS), ...(nota.trim() ? { nota: nota.trim().slice(0, 40) } : {}) }] };
  });
  return codigo;
}

export async function apagarConvite(codigo: string): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    if (!d.venda?.convites) return;
    d.venda.convites = d.venda.convites.filter((c) => c.codigo !== codigo);
  });
}

/** O convite vale hoje? (existe, não foi usado e não venceu) */
export function conviteVale(v: Venda, codigo: string | undefined | null, hoje: string): boolean {
  if (!codigo) return false;
  return (v.convites ?? []).some((c) => c.codigo === codigo && !c.usadoPor && c.ate >= hoje);
}

// ───────── cupons de presente ─────────

/** Limpa o que foi digitado ou veio no link ("K7M4QD" → "k7m4qd"; nos links antigos, "Maria Clara" → "mariaclara"). */
export function codigoDoCupom(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24);
}

/** As letras do código novo: sem as que se confundem (0 e o, 1, l e i). 31 letras em 6 casas: mais de 800 milhões de códigos. */
export const LETRAS_DO_CODIGO = "abcdefghjkmnpqrstuvwxyz23456789";
export const TAMANHO_DO_CODIGO = 6;

/** Todos os códigos que já abrem algum presente (os de agora e os antigos). */
const codigosEmUso = (cupons: Cupom[]) => new Set(cupons.flatMap((c) => [c.codigo, ...(c.antigos ?? [])]));

/** Um código novo, sem nome de ninguém, que ainda não abre nenhum presente. */
export function codigoNovo(emUso: Set<string>, sortear: (n: number) => number = (n) => randomInt(n)): string {
  for (;;) {
    let c = "";
    for (let i = 0; i < TAMANHO_DO_CODIGO; i++) c += LETRAS_DO_CODIGO[sortear(LETRAS_DO_CODIGO.length)];
    if (!emUso.has(c)) return c;
  }
}

/** O cupom deste código (o de agora ou um antigo, de antes de o link perder o nome), mesmo sem vaga. */
export function acharCupom(cupons: Cupom[] | undefined, codigo: string | undefined | null): Cupom | undefined {
  const c = codigoDoCupom(codigo ?? "");
  if (!c) return undefined;
  return (cupons ?? []).find((x) => x.codigo === c || x.antigos?.includes(c));
}

/** Quem trouxe a pessoa: o que ficou gravado na conta dela ou, para quem entrou antes disso, o cupom pelo qual entrou. */
export function deQuemVeio(u: Pick<Usuario, "id" | "cupom" | "veioDe">, cupons: Cupom[] | undefined): string | undefined {
  if (u.veioDe) return u.veioDe;
  return (u.cupom ? acharCupom(cupons, u.cupom) : undefined)?.de ?? (cupons ?? []).find((c) => c.usos.some((x) => x.id === u.id))?.de;
}

/** Ainda tem link com nome, ou pessoa trazida por cupom sem o "quem trouxe" gravado? */
export function precisaTirarNomes(d: DocDosCupons): boolean {
  const cupons = d.venda?.cupons ?? [];
  return cupons.some((c) => !c.neutro && !c.semCusto && !c.insta) || (d.usuarios ?? []).some((u) => !u.veioDe && Boolean(deQuemVeio(u, cupons)));
}

/**
 * A troca, uma vez só: cada cupom de mês grátis ganha um código sem nome e o antigo vira apelido (os links já enviados
 * continuam abrindo). Os presentes sem custo antigos ficam como estão: cada um foi para uma pessoa só. E quem entrou
 * por cupom fica com o "quem trouxe" gravado na própria conta. Devolve se mudou alguma coisa.
 */
export function tirarNomesDosLinks(d: DocDosCupons): boolean {
  const cupons = d.venda?.cupons ?? [];
  const emUso = codigosEmUso(cupons);
  let mudou = false;
  for (const c of cupons) {
    if (c.neutro || c.semCusto || c.insta) continue;
    const novo = codigoNovo(emUso);
    emUso.add(novo);
    c.antigos = [...(c.antigos ?? []), c.codigo];
    c.codigo = novo;
    c.neutro = true;
    mudou = true;
  }
  for (const u of d.usuarios ?? []) {
    if (u.veioDe) continue;
    const de = deQuemVeio(u, cupons);
    if (de) {
      u.veioDe = de;
      mudou = true;
    }
  }
  return mudou;
}

const CUPOM_DO_PAR = "2026-12-cupom-sem-limite";

/** O cupom de mês grátis de quem faz par com quem cuida do app (as duas pessoas da meta do casal). */
export function cupomDoPar(d: DocDosCupons): Cupom | undefined {
  const outras = (d.metaCasal?.pessoas ?? []).filter((p) => p.uid !== ADMIN);
  return outras.length === 1 ? d.venda?.cupons?.find((c) => c.de === outras[0].uid && !c.semCusto && !c.insta) : undefined;
}

const faltaSoltarOPar = (d: DocDosCupons): boolean => !d.migracoes?.includes(CUPOM_DO_PAR) && Boolean(cupomDoPar(d));

/**
 * Pedido em 23/12/2026: o cupom desse par foi espalhado em grupos e, por enquanto, vale para quantas pessoas quiserem.
 * Uma vez só: depois, quem manda é o botão da Gestão. Devolve se mudou alguma coisa.
 */
export function soltarCupomDoPar(d: DocDosCupons): boolean {
  if (!faltaSoltarOPar(d)) return false;
  cupomDoPar(d)!.semLimite = true;
  (d.migracoes ??= []).push(CUPOM_DO_PAR);
  return true;
}

/** Quem cuida do app deixa o cupom de mês grátis sem limite, ou volta ao limite de sempre. */
export async function cupomSemLimite(codigo: string, sem: boolean): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    const c = acharCupom(d.venda?.cupons, codigo);
    if (!c || c.semCusto || c.insta || c.bio) return;
    if (sem) c.semLimite = true;
    else delete c.semLimite;
  });
}

/** Antes de mostrar um link de presente: faz as trocas de uma vez só que ainda faltam e devolve o documento já trocado. */
export async function garantirLinksSemNome<T extends DocDosCupons>(doc: T): Promise<T> {
  if (!precisaTirarNomes(doc) && !faltaSoltarOPar(doc)) return doc;
  const novo = await mutateDe(ADMIN, (d) => {
    tirarNomesDosLinks(d);
    soltarCupomDoPar(d);
    return { venda: d.venda, usuarios: d.usuarios, migracoes: d.migracoes };
  });
  return { ...doc, ...novo };
}

/** Teto de aberturas contadas por dia em cada link (um robô que abre mil vezes não enche o banco). */
export const ABERTURAS_POR_DIA = 60;
/** O link sem limite vai para grupos: conta mais gente antes de parar. */
export const ABERTURAS_SEM_LIMITE = 300;
const tetoDeAberturas = (c: Pick<Cupom, "semLimite" | "bio">) => (c.semLimite || c.bio ? ABERTURAS_SEM_LIMITE : ABERTURAS_POR_DIA);

/** Conta uma abertura do link (sem saber quem abriu). */
export async function contarAbertura(codigo: string, agora = new Date().toISOString(), hoje = todayISO()): Promise<void> {
  // lê antes: código que não existe, ou dia que já bateu o teto, não grava nada
  const antes = acharCupom(vendaDe(await readDocDe(ADMIN)).cupons, codigo);
  if (!antes || (antes.abertos?.dia === hoje && antes.abertos.noDia >= tetoDeAberturas(antes))) return;
  await mutateDe(ADMIN, (d) => {
    const c = acharCupom(d.venda?.cupons, codigo);
    if (!c) return;
    const a = c.abertos ?? { n: 0, desde: agora, dia: hoje, noDia: 0 };
    if (a.dia !== hoje) {
      a.dia = hoje;
      a.noDia = 0;
    }
    if (a.noDia >= tetoDeAberturas(c)) return;
    a.n += 1;
    a.noDia += 1;
    c.abertos = a;
  });
}

/**
 * O nome que aparece no presente. O cupom de uma pessoa leva o nome dela: se ele foi criado com o nome de outra
 * (o de quem cuida do app, por engano), vale o nome do cadastro da dona do cupom, inclusive nos links já enviados.
 */
export function nomeDoPresente(c: Cupom, pessoas: { id: string; nome: string }[] | undefined): string {
  if (c.de === ADMIN || c.insta || c.bio) return c.nome;
  const dona = (pessoas ?? []).find((u) => u.id === c.de);
  const partes = (dona?.nome ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!partes.length) return c.nome;
  const escrito = codigoDoCupom(c.nome);
  // o que foi escrito já é o nome dela (inteiro, só o primeiro ou um apelido que começa igual): fica como está
  if (escrito.startsWith(codigoDoCupom(partes[0])) || codigoDoCupom(partes.join("")).startsWith(escrito)) return c.nome;
  return partes.slice(0, 2).join(" ").slice(0, 40);
}

/** "de Ana", "do Meu Banqueiro" (o presente do Instagram não é de uma pessoa). */
export const deQuemE = (nome: string) => (nome === NOME_DO_APP ? `do ${nome}` : `de ${nome}`);

/** O presente do Instagram que ninguém abriu a tempo. */
export const cupomPassou = (c: Pick<Cupom, "insta">, hoje: string) => Boolean(c.insta && c.insta.ate < hoje);

/**
 * O presente sem custo é de uma pessoa só, mas o link dele pode ir parar num grupo: depois de usado, quem abre leva o mês
 * grátis de quem deu, se ele estiver sem limite (ninguém entra de graça para sempre, e ninguém dá com a porta fechada).
 */
const mesNoLugar = (cupons: Cupom[] | undefined, c: Cupom | undefined): Cupom | undefined =>
  c?.semCusto && c.usos.length ? (cupons ?? []).find((x) => x.de === c.de && x.semLimite && !x.semCusto && !x.insta) : undefined;

/** O cupom, se existe, ainda tem vaga e não passou do dia. Com a lista das pessoas, já vem com o nome certo de quem dá. */
export function cupomVale(v: Venda, codigo: string | undefined | null, pessoas?: { id: string; nome: string }[], hoje = todayISO()): Cupom | null {
  const pedido = acharCupom(v.cupons, codigo);
  const achado = mesNoLugar(v.cupons, pedido) ?? pedido;
  if (!achado || vagasDoCupom(achado, hoje) <= 0 || cupomPassou(achado, hoje)) return null;
  return pessoas ? { ...achado, nome: nomeDoPresente(achado, pessoas) } : achado;
}

/**
 * Cria o cupom de uma pessoa (ou do administrador). Cada um tem no máximo um de mês grátis. O nome aparece só dentro
 * do presente: o link leva um código sem nome ("k7m4qd"). O presente sem custo é à parte: vale para uma pessoa só (`para`).
 */
export async function criarCupom(de: string, nome: string, extra: { semCusto?: boolean; para?: string } = {}): Promise<{ erro?: string; codigo?: string }> {
  const limpo = nome.replace(/\s+/g, " ").trim().slice(0, 40);
  const para = (extra.para ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
  if (codigoDoCupom(limpo).length < 2) return { erro: "Escreva o nome que vai aparecer no presente." };
  if (extra.semCusto && codigoDoCupom(para).length < 2) return { erro: "Escreva para quem é o presente." };
  return mutateDe(ADMIN, (d) => {
    const v = vendaDe(d);
    if (de !== ADMIN && !d.usuarios?.some((u) => u.id === de)) return { erro: "Pessoa não encontrada." };
    const cupons = v.cupons ?? [];
    if (!extra.semCusto && cupons.some((c) => c.de === de && !c.semCusto)) return { erro: "Essa pessoa já tem um cupom." };
    if (extra.semCusto && cupons.filter((c) => c.semCusto && c.usos.length === 0).length >= MAX_SEM_CUSTO_ABERTOS) return { erro: "Já tem muitos presentes sem custo esperando. Apague um que não vai ser usado." };
    const codigo = codigoNovo(codigosEmUso(cupons));
    const novo: Cupom = { codigo, neutro: true, de, nome: limpo, criadoEm: new Date().toISOString(), usos: [], ...(extra.semCusto ? { semCusto: true, para } : {}) };
    d.venda = { ...v, cupons: [...cupons, novo] };
    return { codigo };
  });
}

/** Os presentes do Instagram criados neste mês (é o que conta para o teto). */
export const presentesDoMes = (cupons: Cupom[] | undefined, hoje: string) => (cupons ?? []).filter((c) => c.insta && diaLocal(c.criadoEm).slice(0, 7) === hoje.slice(0, 7));

/** Quantos presentes do Instagram saíram neste mês, pelo direct e pelo link da bio. */
export const dadosNoInstagram = (cupons: Cupom[] | undefined, hoje: string) => presentesDoMes(cupons, hoje).length + (cupons ?? []).filter((c) => c.bio).reduce((s, c) => s + usosDoMes(c, hoje), 0);

/** O que veio no link ou foi digitado é o link da bio? */
export const ehDaBio = (codigo: string | undefined | null) => [CODIGO_DA_BIO, "insta"].includes(codigoDoCupom(codigo ?? ""));

/** O cupom da bio nasce sozinho na primeira vez que alguém abre o link. Devolve se criou. */
export function criarDaBio(d: DocDosCupons): boolean {
  const v = vendaDe(d);
  if (v.cupons?.some((c) => c.bio)) return false;
  d.venda = { ...v, cupons: [...(v.cupons ?? []), { codigo: CODIGO_DA_BIO, antigos: ["insta"], neutro: true, de: DO_INSTAGRAM, nome: NOME_DO_APP, criadoEm: new Date().toISOString(), usos: [], bio: {} }] };
  return true;
}

/** O documento com o cupom da bio dentro (grava uma vez só). */
export async function garantirDaBio<T extends DocDosCupons>(doc: T): Promise<T> {
  if (doc.venda?.cupons?.some((c) => c.bio)) return doc;
  return { ...doc, venda: await mutateDe(ADMIN, (d) => (criarDaBio(d), d.venda)) };
}

/** Quem cuida do app pausa o link da bio, ou volta a dar o presente. */
export async function pausarDaBio(pausar: boolean): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    const c = d.venda?.cupons?.find((x) => x.bio);
    if (c) c.bio = pausar ? { pausado: true } : {};
  });
}

export type PresenteInsta = { codigo: string; ate: string; novo: boolean } | { nao: "usado" | "teto" };

/**
 * O presente de quem comentou ou chamou no Instagram: 30 dias, um por perfil, para abrir em 7 dias. Quem volta depois
 * do prazo recebe o mesmo link com mais 7 dias; quem já usou não ganha outro. Os velhos saem da lista: os que ninguém
 * abriu, um mês depois do prazo; os usados, depois de 60 dias (de onde a pessoa veio fica na conta dela).
 */
export async function presenteDoInstagram(p: { quem: string; arroba?: string }, teto = INSTA_TETO, hoje = todayISO()): Promise<PresenteInsta> {
  const ate = addDays(hoje, INSTA_DIAS);
  const arroba = (p.arroba ?? "").replace(/^@/, "").slice(0, 40);
  return mutateDe(ADMIN, (d): PresenteInsta => {
    const v = vendaDe(d);
    const cupons = (v.cupons ?? []).filter((c) => !c.insta || (c.usos.length ? diaLocal(c.usos[0].em) >= addDays(hoje, -60) : c.insta.ate >= addDays(hoje, -30)));
    const dela = cupons.find((c) => c.insta?.quem === p.quem);
    if (dela?.usos.length) return { nao: "usado" };
    if (dela) {
      dela.insta = { ...dela.insta!, ate, ...(arroba ? { arroba } : {}) };
      d.venda = { ...v, cupons };
      return { codigo: dela.codigo, ate, novo: false };
    }
    if (presentesDoMes(cupons, hoje).length >= teto) return { nao: "teto" };
    const codigo = codigoNovo(codigosEmUso(cupons));
    const novo: Cupom = { codigo, neutro: true, de: DO_INSTAGRAM, nome: NOME_DO_APP, criadoEm: new Date().toISOString(), usos: [], insta: { quem: p.quem, ate, ...(arroba ? { arroba } : {}) } };
    d.venda = { ...v, cupons: [...cupons, novo] };
    return { codigo, ate, novo: true };
  });
}

export async function apagarCupom(codigo: string): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    if (!d.venda?.cupons) return;
    d.venda.cupons = d.venda.cupons.filter((c) => c.codigo !== codigo);
  });
}

// ───────── o painel de quem cuida do app ─────────

/** Ordem do painel: quem precisa de atenção primeiro (esperando, atrasado, perto de vencer), sem prazo por último. */
export function ordemDoPainel<T extends Pick<Usuario, "acesso">>(pessoas: T[], hoje: string): T[] {
  const peso = (u: T) => {
    const a = u.acesso;
    if (a?.status === "aguardando") return -100_000;
    if (a?.status === "pagar") return -50_000;
    const dias = diasRestantes(u, hoje);
    return dias == null ? 100_000 : dias;
  };
  return pessoas.map((u, i) => ({ u, i })).sort((x, y) => peso(x.u) - peso(y.u) || x.i - y.i).map((x) => x.u);
}

/** A cor da linha: vermelho venceu, amarelo falta pouco (até 7 dias) ou espera liberação, verde em dia. */
export function corDoAcesso(u: Pick<Usuario, "acesso">, hoje: string): "vermelho" | "amarelo" | "verde" | "neutro" {
  const a = u.acesso;
  if (!a || a.status === "cortesia") return "neutro";
  if (a.status === "aguardando" || a.status === "pagar") return "amarelo";
  const dias = diasRestantes(u, hoje);
  if (dias == null) return "neutro";
  return dias < 0 ? "vermelho" : dias <= 7 ? "amarelo" : "verde";
}

/** Os números do topo do painel. */
export function numerosDoPainel(pessoas: Pick<Usuario, "acesso" | "ativo">[], hoje: string, preco: number) {
  const vivos = pessoas.filter((u) => u.ativo);
  const pagando = vivos.filter((u) => u.acesso?.status === "ativa" && situacao(u, hoje) === "liberado").length;
  return {
    ativas: vivos.filter((u) => situacao(u, hoje) === "liberado").length,
    noGratis: vivos.filter((u) => u.acesso?.status === "teste" && situacao(u, hoje) === "liberado").length,
    esperando: vivos.filter((u) => u.acesso?.status === "aguardando").length,
    pagando,
    porMes: Math.round(pagando * preco * 100) / 100,
  };
}

// ───────── o WhatsApp de quem se cadastrou ─────────

/**
 * O código para ligar o WhatsApp: a pessoa vê na tela (já dentro da conta) e manda pelo próprio WhatsApp.
 * Reaproveita o código que ainda vale por mais de uma hora, para a tela não trocar o número a cada visita.
 */
export async function codigoDoZap(uid: string, agora = Date.now()): Promise<string | null> {
  if (uid === ADMIN || uid === BLOQUEADO) return null;
  const atual = (await listarUsuarios(true)).find((x) => x.id === uid)?.zapCodigo;
  if (atual && atual.ate - agora > CODIGO_FOLGA) return atual.codigo;
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === uid);
    if (!u) return null;
    if (u.zapCodigo && u.zapCodigo.ate - agora > CODIGO_FOLGA) return u.zapCodigo.codigo;
    const emUso = new Set((d.usuarios ?? []).map((x) => x.zapCodigo?.codigo));
    let codigo = "";
    do codigo = String(randomInt(100_000, 1_000_000));
    while (emUso.has(codigo));
    u.zapCodigo = { codigo, ate: agora + CODIGO_MINUTOS * 60_000 };
    return codigo;
  });
}

/** O que a tela precisa para ligar o WhatsApp num toque: o código, a conversa já com ele escrito e o número certo. */
export interface LigacaoDoZap {
  codigo: string;
  link: string;
  /** o número do cadastro, já escrito bonito (null: ainda não disse qual é) */
  numero: string | null;
}

const bonito = (n: string) => {
  const d = n.replace(/^55/, "");
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
};

/** null: o WhatsApp do app ainda não tem número, ou a pessoa já ligou o dela. */
export async function ligacaoDoZap(eu: Pick<Usuario, "id" | "whatsapp" | "zapPedido">): Promise<LigacaoDoZap | null> {
  if (eu.whatsapp) return null;
  const bot = ((await readDocDe(ADMIN)).whatsapp.displayNumber ?? "").replace(/\D/g, "");
  const codigo = bot ? await codigoDoZap(eu.id) : null;
  if (!codigo) return null;
  return { codigo, link: `https://wa.me/${bot}?text=${encodeURIComponent(`Oi! Meu código é ${codigo}`)}`, numero: eu.zapPedido ? bonito(eu.zapPedido) : null };
}

/** O código dentro de uma mensagem ("Meu código é 123456"). */
export function codigoNaMensagem(texto: string): string | null {
  return texto.match(/(?<!\d)(\d{6})(?!\d)/)?.[1] ?? null;
}

/**
 * Mensagem de um número que ainda não é de ninguém: se traz o código de uma pessoa liberada E vem do número
 * que ela digitou no cadastro, o WhatsApp fica ligado à conta dela. Devolve a pessoa, ou null (aí a mensagem é ignorada).
 */
export async function ligarZapPorCodigo(de: string, texto: string, numeroDoAdmin: string | null, agora = Date.now(), hoje = todayISO(new Date(agora))): Promise<Usuario | null> {
  const codigo = codigoNaMensagem(texto);
  if (!codigo || !de) return null;
  const { sameNumber } = await import("./whatsapp");
  if (numeroDoAdmin && sameNumber(de, numeroDoAdmin)) return null;
  // sem ninguém esperando esse código, nem grava
  const candidato = (await listarUsuarios(true)).find((u) => u.ativo && u.zapCodigo?.codigo === codigo);
  if (!candidato) return null;
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === candidato.id);
    if (!u || !u.ativo || !u.zapCodigo || u.zapCodigo.codigo !== codigo || u.zapCodigo.ate < agora) return null;
    if (situacao(u, hoje) !== "liberado") return null;
    if (!u.zapPedido || !sameNumber(de, u.zapPedido)) return null;
    if ((d.usuarios ?? []).some((x) => x.id !== u.id && x.whatsapp && sameNumber(x.whatsapp, de))) return null;
    u.whatsapp = de.replace(/\D/g, "");
    // corrigiu o número do cadastro: passa a entrar com o número certo, que acabou de ser provado pelo código
    trocarLogin(d.usuarios ?? [], u, u.whatsapp, sameNumber);
    u.zapEm = hoje;
    delete u.zapCodigo;
    return { ...u };
  });
}

/** Quem entra com o número do WhatsApp e corrigiu esse número passa a entrar com o novo (se ninguém mais entra com ele). */
function trocarLogin(todos: Usuario[], u: Usuario, novo: string, mesmo: (a: string, b: string) => boolean): void {
  const porNumero = (l: string) => /^55\d{10,11}$/.test(l);
  if (!porNumero(u.login) || !porNumero(novo) || mesmo(u.login, novo)) return;
  if (todos.some((x) => x.id !== u.id && (x.login === novo || (porNumero(x.login) && mesmo(x.login, novo))))) return;
  u.login = novo;
}

/** Troca o número que a pessoa digitou no cadastro (antes de ligar o WhatsApp). */
export async function trocarZapPedido(uid: string, numero: string): Promise<string | null> {
  const { sameNumber, normalizeBR } = await import("./whatsapp");
  const n = normalizeBR(numero);
  if (n.length < 12 || n.length > 13 || !n.startsWith("55")) return "Número inválido. Use o DDD e o número, por exemplo 81 99999-0000.";
  const { waConfig } = await import("./config");
  const doAdmin = waConfig(await readDocDe(ADMIN)).allowedNumber;
  if (doAdmin && sameNumber(n, doAdmin)) return "Esse número já está em outra conta.";
  let erro: string | null = null;
  await mutateDe(ADMIN, (d) => {
    if ((d.usuarios ?? []).some((x) => x.id !== uid && ((x.whatsapp && sameNumber(x.whatsapp, n)) || (x.zapPedido && sameNumber(x.zapPedido, n)) || (/^55\d{10,11}$/.test(x.login) && sameNumber(x.login, n))))) {
      erro = "Esse número já está em outra conta.";
      return;
    }
    const u = d.usuarios?.find((x) => x.id === uid);
    if (!u) return;
    // o número errado do cadastro também era o usuário de entrada: sem trocar, a pessoa não entraria com o número certo
    // e o dono de verdade do número errado ouviria "esse número já tem conta"
    if (u.zapPedido && sameNumber(u.login, u.zapPedido)) trocarLogin(d.usuarios ?? [], u, n, sameNumber);
    u.zapPedido = n;
    delete u.zapCodigo;
  });
  return erro;
}

export type { Acesso };
