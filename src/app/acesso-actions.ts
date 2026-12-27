"use server";
import { randomBytes } from "node:crypto";
import { abrir, baseDoPedido, COOKIE_NOVO, googleLigado } from "@/lib/google";
import { avisarDono } from "@/lib/avisarDono";
// Cadastro pelo site, liberação e pagamento (por enquanto anotado à mão por quem cuida do app).
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { acharCupom, anotarPagamento, DO_INSTAGRAM, liberarPagamentoConferido, apagarConvite, apagarCupom, criarConvite, criarCupom, cupomSemLimite, darCortesia, nomeDoPresente, liberarComTeste, pausarDaBio, trocarZapPedido, vendaDe } from "@/lib/acesso";
import { abrirPagamento, abrirPixAutomatico, assinantesVivos, cancelarRenovacao, guardarChaveAsaas, ligarRenovacao } from "@/lib/asaas";
import { COOKIE, makeSession } from "@/lib/auth";
import { registrarErro } from "@/lib/erros";
import { chaveDoIp, checarBloqueio, contarTentativa, opcoesDaSessao } from "@/lib/login";
import { parseValorCampo } from "@/lib/money";
import { pushAll } from "@/lib/push";
import { ADMIN, BLOQUEADO, comUsuario, exigirAdmin, mutateDe, readDocDe, usuarioAtual } from "@/lib/store";
import { cadastrar } from "@/lib/usuarios";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const done = () => revalidatePath("/", "layout");

/** Cadastro aberto no site. No máximo 20 por hora por rede (operadora de celular divide o mesmo endereço entre muita gente); campo-isca contra robôs. */
export async function cadastrarAction(_: { erro?: string; cupom?: true } | undefined, f: FormData): Promise<{ erro?: string; /** o erro é do cupom digitado */ cupom?: true }> {
  // campo escondido que gente não preenche
  if (str(f, "site")) return { erro: "Não deu certo. Tente de novo." };
  if (f.get("aceito") !== "on") return { erro: "Marque que você leu os termos e a privacidade." };
  const chave = `cad:${chaveDoIp(await headers())}`;
  if ((await checarBloqueio(chave)).erro) return { erro: "Muitos cadastros seguidos daqui. Tente de novo mais tarde." };
  if ((await contarTentativa(chave, Date.now(), 21, 60 * 60_000)) > 20) return { erro: "Muitos cadastros seguidos daqui. Tente de novo mais tarde." };
  // veio do "Continuar com Google": a identidade está no bilhete guardado no aparelho, e a senha nasce sorteada
  // (a pessoa entra pelo Google; se um dia quiser senha, cria pelo "Esqueci minha senha")
  const jar = await cookies();
  const doGoogle = googleLigado() ? abrir(jar.get(COOKIE_NOVO)?.value) : null;
  // a tela estava no modo Google, mas o bilhete venceu (20 minutos parado)
  if (str(f, "google") && !doGoogle?.sub) return { erro: "Demorou um pouco e o Google desligou. Volte e toque em Continuar com Google de novo." };
  const r = await cadastrar({ nome: str(f, "nome").slice(0, 80), whatsapp: str(f, "whatsapp").slice(0, 30), senha: doGoogle?.sub ? randomBytes(24).toString("hex") : String(f.get("senha") ?? ""), google: doGoogle?.sub ?? null, convite: str(f, "convite").slice(0, 40) || null, cupom: str(f, "cupom").slice(0, 40) || null });
  if (!r.usuario) return { erro: doGoogle?.sub && /número já tem conta/.test(r.erro ?? "") ? "Esse número já tem conta. Entre com a sua senha e ligue o Google em Ajustes." : (r.erro ?? "Não deu certo. Tente de novo."), ...(r.cupom ? { cupom: true as const } : {}) };
  const u = r.usuario;
  jar.delete(COOKIE_NOVO);
  jar.set(COOKIE, await makeSession(u.id, u.versao), opcoesDaSessao());
  const esperando = u.acesso?.status === "aguardando";
  const pagar = u.acesso?.status === "pagar";
  const temPagamento = pagar && Boolean(vendaDe(await readDocDe(ADMIN).catch(() => ({}))).asaas?.chave);
  const docDono = u.cupom ? await readDocDe(ADMIN).catch(() => ({} as { venda?: undefined; usuarios?: { id: string; nome: string }[] })) : null;
  // o cupom pode ter acabado de ser todo usado (o presente sem custo vale para uma pessoa): procura sem olhar as vagas
  const usado = docDono ? acharCupom(vendaDe(docDono).cupons, u.cupom) : undefined;
  const presente = usado && docDono ? nomeDoPresente(usado, docDono.usuarios ?? []) : undefined;
  const semCusto = Boolean(usado?.semCusto);
  // quem cuida do app fica sabendo na hora (só o primeiro nome vai na notificação)
  await avisarDono(
    { title: esperando ? "Alguém pediu acesso" : "Pessoa nova no Meu Banqueiro", body: esperando ? (presente ? `${u.nome.split(" ")[0]} se cadastrou com o cupom de ${presente} e espera a sua liberação.` : `${u.nome.split(" ")[0]} se cadastrou e espera a sua liberação.`) : pagar ? `${u.nome.split(" ")[0]} criou a conta e foi escolher o plano.` : usado?.de === DO_INSTAGRAM ? `${u.nome.split(" ")[0]} veio do Instagram com o presente e já está usando: 1 mês grátis a partir de hoje.` : presente ? (semCusto ? `${u.nome.split(" ")[0]} entrou com o presente de ${presente} e já está usando, sem custo.` : `${u.nome.split(" ")[0]} entrou com o cupom de ${presente} e já está usando: 1 mês grátis a partir de hoje.`) : `${u.nome.split(" ")[0]} entrou com o seu convite.`, url: "/gestao", tag: "cadastro" },
  ).catch((e) => registrarErro("cadastro: avisar", e));
  redirect(esperando ? "/acesso" : pagar ? (temPagamento ? "/assinar" : "/acesso") : "/bem-vindo");
}

/** A própria pessoa corrige o número antes de ligar o WhatsApp. */
export async function trocarMeuZapAction(_: { erro?: string; ok?: boolean } | undefined, f: FormData): Promise<{ erro?: string; ok?: boolean }> {
  const uid = await usuarioAtual();
  if (uid === ADMIN || uid === BLOQUEADO) return { erro: "Entre de novo." };
  const erro = await trocarZapPedido(uid, str(f, "whatsapp").slice(0, 30));
  if (erro) return { erro };
  revalidatePath("/bem-vindo");
  return { ok: true };
}

/** A pessoa escolheu o plano: abre a página de pagamento dela no Asaas. No máximo 6 por hora por pessoa. */
export async function pagarAction(_: { erro?: string } | undefined, f: FormData): Promise<{ erro?: string }> {
  const uid = await usuarioAtual();
  if (uid === ADMIN || uid === BLOQUEADO) return { erro: "Entre de novo." };
  const eu = (await readDocDe(ADMIN)).usuarios?.find((u) => u.id === uid);
  if (!eu?.acesso || eu.acesso.status === "aguardando" || eu.acesso.status === "cortesia" || !eu.ativo) return { erro: "O pagamento ainda não está aberto para a sua conta." };
  if (eu.acesso.status === "pagar" && eu.acesso.pagou) return { erro: "Seu pagamento já chegou. Estamos conferindo para liberar o seu acesso." };
  if (eu.acesso.assinatura) return { erro: "Seu plano já renova sozinho. Para trocar, cancele a renovação primeiro." };
  const chave = `pagar:${uid}`;
  if ((await checarBloqueio(chave)).erro || (await contarTentativa(chave, Date.now(), 7, 60 * 60_000)) > 6) return { erro: "Muitas tentativas seguidas. Tente de novo mais tarde." };
  const h = await headers();
  // a volta do pagamento é sempre para o endereço do app, nunca para o que veio escrito no pedido
  const base = baseDoPedido(h.get("host"));
  let link: string | undefined;
  try {
    const mensal = str(f, "plano") === "mensal";
    const r = mensal && str(f, "modo") === "pix" ? await abrirPixAutomatico(uid, str(f, "cpf")) : await abrirPagamento(uid, mensal ? "mensal" : "anual", base, str(f, "modo") === "sozinho");
    if (r.erro) return { erro: r.erro };
    link = r.link;
  } catch (e) {
    await registrarErro("asaas: abrir pagamento", e);
    return { erro: "Não deu para abrir o pagamento agora. Tente de novo em instantes." };
  }
  redirect(link!);
}

/** A pessoa cancela a renovação automática: não é mais cobrada e usa até o fim do que já pagou. */
export async function cancelarRenovacaoAction(_: { erro?: string; msg?: string } | undefined): Promise<{ erro?: string; msg?: string }> {
  const uid = await usuarioAtual();
  if (uid === ADMIN || uid === BLOQUEADO) return { erro: "Entre de novo." };
  const r = await cancelarRenovacao(uid);
  if ("erro" in r) return { erro: r.erro };
  await comUsuario(ADMIN, () => pushAll({ title: "Renovação cancelada", body: `${r.nome.split(" ")[0]} cancelou a renovação automática. O acesso segue até o fim do que já foi pago.`, url: "/gestao", tag: "assinatura" })).catch(() => {});
  revalidatePath("/assinar");
  return { msg: "Renovação cancelada. Você não será mais cobrado e o seu acesso segue até o fim do período pago." };
}

// ───────── quem cuida do app ─────────

/**
 * Dar dias grátis ou cortesia a quem renova sozinho no cartão: primeiro para a cobrança no Asaas
 * (senão a pessoa ganharia o presente e seguiria sendo cobrada). Devolve se pode continuar.
 */
async function pararCobranca(id: string): Promise<boolean> {
  const u = (await readDocDe(ADMIN)).usuarios?.find((x) => x.id === id);
  if (!u?.acesso?.assinatura) return true;
  const r = await cancelarRenovacao(id).catch(() => ({ erro: "sem resposta" }));
  if ("ok" in r) return true;
  await registrarErro("asaas: presente sem cancelar a assinatura", new Error(`não deu para cancelar a renovação no cartão de ${u.nome.split(" ")[0]}; o presente não foi dado. Tente de novo ou cancele a assinatura no Asaas`));
  await comUsuario(ADMIN, () => pushAll({ title: "Não deu para dar o presente", body: `${u.nome.split(" ")[0]} renova no cartão e o Asaas não respondeu ao cancelamento. Nada mudou; tente de novo em instantes.`, url: "/gestao", tag: "assinatura" })).catch(() => {});
  return false;
}

export async function liberarPessoaAction(f: FormData) {
  await exigirAdmin();
  if (!(await pararCobranca(str(f, "id")))) return done();
  await liberarComTeste(str(f, "id"));
  done();
}

/** O primeiro pagamento foi conferido: abre o acesso pelo período que a pessoa pagou. */
export async function conferiPagamentoAction(f: FormData) {
  await exigirAdmin();
  await liberarPagamentoConferido(str(f, "id"));
  done();
}

export async function pagamentoPessoaAction(f: FormData) {
  await exigirAdmin();
  // quem já pagou e espera a conferência recebe o período que pagou, não só 30 dias
  if (!(await liberarPagamentoConferido(str(f, "id")))) await anotarPagamento(str(f, "id"), 1);
  done();
}

export async function cortesiaPessoaAction(f: FormData) {
  await exigirAdmin();
  if (!(await pararCobranca(str(f, "id")))) return done();
  await darCortesia(str(f, "id"));
  done();
}

/** Quem cuida do app tocou em "Lembrar" do passo que falta: a pessoa sai de "Precisa de você" por 3 dias. */
export async function lembreiZapAction(id: string) {
  await exigirAdmin();
  const { todayISO } = await import("@/lib/dates");
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (u) u.lembradoZapEm = todayISO();
  });
  done();
}

/** Muda a conta de quem está usando (no documento de quem cuida do app). Quem cuida do app não tem esses passos. */
async function naMinhaConta(fn: (u: import("@/lib/store").Usuario, hoje: string) => void): Promise<void> {
  const uid = await usuarioAtual();
  if (uid === ADMIN || uid === BLOQUEADO) return;
  const { todayISO } = await import("@/lib/dates");
  const hoje = todayISO();
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === uid);
    if (u) fn(u, hoje);
  });
}

/** O app abriu pela tela de início (ou foi instalado): o passo "na tela" está feito. Só grava a primeira vez. */
export async function naTelaAction(): Promise<void> {
  const uid = await usuarioAtual();
  if (uid === ADMIN || uid === BLOQUEADO) return;
  const { listarUsuarios } = await import("@/lib/store");
  if ((await listarUsuarios()).find((u) => u.id === uid)?.naTelaEm) return;
  await naMinhaConta((u, hoje) => {
    u.naTelaEm ??= hoje;
  });
}

/** Boas-vindas: "Fazer depois" no passo `passo` (1 a 3). Depois do 3º, as boas-vindas acabam. */
export async function pularPassoAction(passo: number): Promise<void> {
  if (![1, 2, 3].includes(passo)) return;
  await naMinhaConta((u) => {
    if (passo >= 3) delete u.trilho;
    else u.trilho = Math.max(u.trilho ?? 1, passo + 1);
  });
}

/** Boas-vindas: "Abrir o app" no fim. */
export async function terminarBoasVindasAction(): Promise<void> {
  await naMinhaConta((u) => {
    delete u.trilho;
  });
}

export async function criarConviteAction(f: FormData) {
  await exigirAdmin();
  await criarConvite(str(f, "nota"));
  done();
}

export async function apagarConviteAction(f: FormData) {
  await exigirAdmin();
  await apagarConvite(str(f, "codigo"));
  done();
}

export async function criarCupomAction(_: { erro?: string; msg?: string } | undefined, f: FormData): Promise<{ erro?: string; msg?: string }> {
  await exigirAdmin();
  const de = str(f, "de") || ADMIN;
  const semCusto = str(f, "semCusto") === "1";
  const r = await criarCupom(de, str(f, "nome"), semCusto ? { semCusto, para: str(f, "para") } : {});
  if (r.erro) return { erro: r.erro };
  done();
  return { msg: semCusto ? "Presente criado. Ele já está na lista." : "Cupom criado. Ele já está na lista." };
}

/** Pausa o link da bio do Instagram, ou volta a dar o presente. */
export async function pausarDaBioAction(f: FormData) {
  await exigirAdmin();
  await pausarDaBio(str(f, "pausar") === "1");
  done();
}

export async function apagarCupomAction(f: FormData) {
  await exigirAdmin();
  await apagarCupom(str(f, "codigo"));
  done();
}

/** Mês grátis para quantas pessoas abrirem, ou de volta ao limite de sempre. */
export async function cupomSemLimiteAction(f: FormData) {
  await exigirAdmin();
  await cupomSemLimite(str(f, "codigo"), str(f, "sem") === "1");
  done();
}

export async function salvarVendaAction(_: { erro?: string; msg?: string } | undefined, f: FormData): Promise<{ erro?: string; msg?: string }> {
  await exigirAdmin();
  const preco = parseValorCampo(str(f, "preco"));
  if (preco == null || preco < 0 || preco > 9999) return { erro: "Confira o preço." };
  const dias = parseInt(str(f, "diasGratis"), 10);
  if (!Number.isFinite(dias) || dias < 0 || dias > 365) return { erro: "Dias grátis: de 0 a 365." };
  const anualTxt = str(f, "precoAnual");
  const precoAnual = anualTxt ? parseValorCampo(anualTxt) : null;
  if (anualTxt && (precoAnual == null || precoAnual < 5 || precoAnual > 99_999)) return { erro: "Confira o preço do anual." };
  const contato = str(f, "contato").replace(/\s+/g, " ").slice(0, 80);
  if (/[<>]/.test(contato)) return { erro: "Confira o contato." };
  const modo = f.get("aberto") === "1" ? "automatico" as const : "fechado" as const;
  await mutateDe(ADMIN, (d) => {
    d.venda = { ...vendaDe(d), modo, preco, diasGratis: dias, contato: contato || undefined, precoAnual: precoAnual ?? undefined };
  });
  done();
  return { msg: "Salvo." };
}

/** Guarda a chave do Asaas (o pagamento pelo site passa a funcionar). Vazio com "apagar" desliga. */
export async function salvarAsaasAction(_: { erro?: string; msg?: string } | undefined, f: FormData): Promise<{ erro?: string; msg?: string }> {
  await exigirAdmin();
  const chave = String(f.get("chave") ?? "").trim();
  if (f.get("apagar") === "1") {
    // com gente renovando no cartão, apagar a chave deixaria essas pessoas sendo cobradas sem conseguir cancelar
    const vivos = await assinantesVivos();
    if (vivos > 0) return { erro: `${vivos === 1 ? "Uma pessoa renova" : `${vivos} pessoas renovam`} sozinho no cartão. Antes de desligar o pagamento, cancele essas renovações (no Asaas ou pedindo para cada uma cancelar no app).` };
    await guardarChaveAsaas("");
    done();
    return { msg: "Pagamento pelo site desligado." };
  }
  if (chave.length < 20 || chave.length > 400 || /\s/.test(chave)) return { erro: "Cole a chave inteira, do jeito que o Asaas mostrou." };
  await guardarChaveAsaas(chave);
  done();
  return { msg: "Chave guardada. Se for a primeira vez, falta cadastrar o aviso no Asaas (em Avançado, logo abaixo)." };
}

/** Liga ou desliga o mensal por Pix que renova sozinho (Pix Automático). Ao ligar, o app marca no Asaas os avisos que faltam. */
export async function pixAutoAction(_: { erro?: string; msg?: string } | undefined, f: FormData): Promise<{ erro?: string; msg?: string }> {
  await exigirAdmin();
  const liga = f.get("liga") === "1";
  const h = await headers();
  const r = await ligarRenovacao(liga, baseDoPedido(h.get("host")), "pixAuto");
  if ("erro" in r) return { erro: r.erro };
  done();
  return { msg: liga ? "Ligado. Quem escolher o mensal já pode pagar por Pix com renovação automática." : "Desligado. Quem já assinou continua renovando; os novos não veem mais essa opção." };
}

/** Liga ou desliga o mensal que renova sozinho no cartão. Ao ligar, o app marca no Asaas os avisos que faltam. */
export async function renovacaoAction(_: { erro?: string; msg?: string } | undefined, f: FormData): Promise<{ erro?: string; msg?: string }> {
  await exigirAdmin();
  const liga = f.get("liga") === "1";
  const h = await headers();
  const r = await ligarRenovacao(liga, baseDoPedido(h.get("host")));
  if ("erro" in r) return { erro: r.erro };
  done();
  return { msg: liga ? "Ligado. Quem escolher o mensal já pode pagar no cartão com renovação automática." : "Desligado. Quem já assinou continua renovando; os novos pagam mês a mês." };
}

/** A pessoa desliga a conta do Google (a senha continua valendo). */
export async function desligarGoogleAction(): Promise<void> {
  const uid = await usuarioAtual();
  if (uid === ADMIN || uid === BLOQUEADO) return;
  const { desligarGoogle } = await import("@/lib/usuarios");
  await desligarGoogle(uid);
  revalidatePath("/ajustes");
}
