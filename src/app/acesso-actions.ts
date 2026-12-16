"use server";
// Cadastro pelo site, liberação e pagamento (por enquanto anotado à mão por quem cuida do app).
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { anotarPagamento, liberarPagamentoConferido, apagarConvite, apagarCupom, criarConvite, criarCupom, cupomVale, darCortesia, liberarComTeste, trocarZapPedido, vendaDe } from "@/lib/acesso";
import { abrirPagamento, guardarChaveAsaas } from "@/lib/asaas";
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
export async function cadastrarAction(_: { erro?: string } | undefined, f: FormData): Promise<{ erro?: string }> {
  // campo escondido que gente não preenche
  if (str(f, "site")) return { erro: "Não deu certo. Tente de novo." };
  if (f.get("aceito") !== "on") return { erro: "Marque que você leu os termos e a privacidade." };
  const chave = `cad:${chaveDoIp(await headers())}`;
  if ((await checarBloqueio(chave)).erro) return { erro: "Muitos cadastros seguidos daqui. Tente de novo mais tarde." };
  if ((await contarTentativa(chave, Date.now(), 21, 60 * 60_000)) > 20) return { erro: "Muitos cadastros seguidos daqui. Tente de novo mais tarde." };
  const r = await cadastrar({ nome: str(f, "nome").slice(0, 80), whatsapp: str(f, "whatsapp").slice(0, 30), senha: String(f.get("senha") ?? ""), convite: str(f, "convite").slice(0, 40) || null, cupom: str(f, "cupom").slice(0, 40) || null });
  if (!r.usuario) return { erro: r.erro ?? "Não deu certo. Tente de novo." };
  const u = r.usuario;
  (await cookies()).set(COOKIE, await makeSession(u.id, u.versao), opcoesDaSessao());
  const esperando = u.acesso?.status === "aguardando";
  const pagar = u.acesso?.status === "pagar";
  const temPagamento = pagar && Boolean(vendaDe(await readDocDe(ADMIN).catch(() => ({}))).asaas?.chave);
  const presente = u.cupom ? cupomVale(vendaDe(await readDocDe(ADMIN).catch(() => ({}))), u.cupom)?.nome : undefined;
  // quem cuida do app fica sabendo na hora (só o primeiro nome vai na notificação)
  await comUsuario(ADMIN, () =>
    pushAll({ title: esperando ? "Alguém pediu acesso" : "Pessoa nova no Meu Banqueiro", body: esperando ? (presente ? `${u.nome.split(" ")[0]} se cadastrou com o cupom de ${presente} e espera a sua liberação.` : `${u.nome.split(" ")[0]} se cadastrou e espera a sua liberação.`) : pagar ? `${u.nome.split(" ")[0]} criou a conta e foi escolher o plano.` : `${u.nome.split(" ")[0]} entrou com o seu convite.`, url: "/gestao", tag: "cadastro" }),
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
  const chave = `pagar:${uid}`;
  if ((await checarBloqueio(chave)).erro || (await contarTentativa(chave, Date.now(), 7, 60 * 60_000)) > 6) return { erro: "Muitas tentativas seguidas. Tente de novo mais tarde." };
  const h = await headers();
  const base = `https://${h.get("x-forwarded-host") ?? h.get("host") ?? "meubanqueiro.com"}`;
  let link: string | undefined;
  try {
    const r = await abrirPagamento(uid, str(f, "plano") === "mensal" ? "mensal" : "anual", base);
    if (r.erro) return { erro: r.erro };
    link = r.link;
  } catch (e) {
    await registrarErro("asaas: abrir pagamento", e);
    return { erro: "Não deu para abrir o pagamento agora. Tente de novo em instantes." };
  }
  redirect(link!);
}

// ───────── quem cuida do app ─────────

export async function liberarPessoaAction(f: FormData) {
  await exigirAdmin();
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
  await darCortesia(str(f, "id"));
  done();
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
  const r = await criarCupom(de, str(f, "nome"));
  if (r.erro) return { erro: r.erro };
  done();
  return { msg: "Cupom criado." };
}

export async function apagarCupomAction(f: FormData) {
  await exigirAdmin();
  await apagarCupom(str(f, "codigo"));
  done();
}

export async function salvarVendaAction(_: { erro?: string; msg?: string } | undefined, f: FormData): Promise<{ erro?: string; msg?: string }> {
  await exigirAdmin();
  const preco = parseValorCampo(str(f, "preco"));
  if (preco == null || preco < 0 || preco > 9999) return { erro: "Confira o preço." };
  const dias = parseInt(str(f, "diasGratis"), 10);
  if (!Number.isFinite(dias) || dias < 0 || dias > 365) return { erro: "Dias grátis: de 0 a 365." };
  const link = str(f, "linkPagamento").slice(0, 300);
  if (link && !/^https:\/\/[^\s]+$/.test(link)) return { erro: "O link de pagamento precisa começar com https://" };
  const anualTxt = str(f, "precoAnual");
  const precoAnual = anualTxt ? parseValorCampo(anualTxt) : null;
  if (anualTxt && (precoAnual == null || precoAnual < 5 || precoAnual > 99_999)) return { erro: "Confira o preço do anual." };
  const contato = str(f, "contato").replace(/\s+/g, " ").slice(0, 80);
  if (/[<>]/.test(contato)) return { erro: "Confira o contato." };
  const modo = str(f, "modo");
  await mutateDe(ADMIN, (d) => {
    d.venda = { ...vendaDe(d), modo: modo === "automatico" || modo === "fechado" ? modo : "fila", preco, diasGratis: dias, linkPagamento: link || undefined, contato: contato || undefined, precoAnual: precoAnual ?? undefined };
  });
  done();
  return { msg: "Salvo." };
}

/** Guarda a chave do Asaas (o pagamento pelo site passa a funcionar). Vazio com "apagar" desliga. */
export async function salvarAsaasAction(_: { erro?: string; msg?: string } | undefined, f: FormData): Promise<{ erro?: string; msg?: string }> {
  await exigirAdmin();
  const chave = String(f.get("chave") ?? "").trim();
  if (f.get("apagar") === "1") {
    await guardarChaveAsaas("");
    done();
    return { msg: "Pagamento pelo site desligado." };
  }
  if (chave.length < 20 || chave.length > 400 || /\s/.test(chave)) return { erro: "Cole a chave inteira, do jeito que o Asaas mostrou." };
  await guardarChaveAsaas(chave);
  done();
  return { msg: "Chave guardada. Falta só cadastrar o aviso no Asaas (passo abaixo)." };
}
