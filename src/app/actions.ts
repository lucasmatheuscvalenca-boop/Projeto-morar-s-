"use server";

import { ehCLT, exemploDeReceber } from "@/lib/perfil";
import { validarBackup } from "@/lib/backup";
import { umaVezSo } from "@/lib/fila";
import { chegadaAtiva, comecoAtivo, mesesDoComeco, mesesPorExtenso, passosDaChegada, passosDoComeco } from "@/lib/comeco";
import { confirmarVr, separarVr } from "@/lib/vr";
import { deSempre } from "@/lib/deSempre";
import { desfazerDoCartao, estadoDosCartoes } from "@/lib/desfazerCartao";
import { contarDesfeito } from "@/lib/escuta";
import { novoToken } from "@/lib/atalho";
import { acertarCasa, anotarNaCasa, apagarDaCasa, mostrarPixNaCasa } from "@/lib/casa";
import { lerChavePix } from "@/lib/cobrar";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { recordUsage, testKey } from "@/lib/ai";
import { COOKIE, makeSession } from "@/lib/auth";
import { runText } from "@/lib/commands";
import { MODELOS, newVerifyToken, waConfig } from "@/lib/config";
import type { Repeticao } from "@/lib/repeticao";
import { addMonths, isMonthKey, mesNoAlcance, monthKeyOf, monthName, parseISO, todayISO } from "@/lib/dates";
import { cortar, fold } from "@/lib/text";
import { guardarDivida, tirarDivida } from "@/lib/coordenadorConversa";
import { escolheGuardar, FORMAS, STATUS_GANHO, TIPOS_GANHO, type Forma, type StatusGanho, type TipoGanho } from "@/lib/finance";
import { categoriaValida } from "@/lib/categorias";
import { avisarLimitesDaTela } from "@/lib/limites";
import { CHAVE_GERAL_ADMIN, chaveDoIp, checarBloqueio, contarTentativa, esperaDoErro, JANELA_GERAL, JANELA_LOGIN, limparFalhas, MAX_ERROS, MAX_ERROS_CONTA, MAX_GERAL, MSG_BLOQUEADO, opcoesDaSessao, sessaoValida, voltaSegura } from "@/lib/login";
import { MSG_SENHA_FRACA, senhaFraca } from "@/lib/senhaFraca";
import { money, parseSaldoCampo, parseValorCampo, passaDoLimite } from "@/lib/money";
import {
  act, addHoliday, deleteHoliday, deleteRecurring, ensureMonth, importBackup, loadSettings, mesDoComeco, ops, saveRecurring,
  saveSettings, undoLast,
} from "@/lib/repo";
import { encrypt } from "@/lib/secrets";
import { ADMIN, BLOQUEADO, backupDoc, comUsuario, exigirAdmin, juntarLeituras, listarUsuarios, mutate, mutateDe, nextId, readDoc, readDocDe, souAdmin, usuarioAtual, versaoDoAdmin, type Doc, type UndoOp } from "@/lib/store";
import { apagarUsuario, confereSenha, criarUsuario, definirAtivo, definirSenha, definirSenhaDoAdmin, chaveDaConta, entrarComSenha, marcarPasskey, SENHA_MIN, SENHA_MIN_ADMIN, senhaDoAdminConfere } from "@/lib/usuarios";
import { aplicarJeito, estadoDoJeito, temJeito } from "@/lib/meuJeito";
import { mesmaRegra, refazSeparado } from "@/lib/donoConversa";
import { apagaPagamentosDoMes } from "@/lib/parcelaPaga";
import { aplicarSeparacao } from "@/lib/separar";
import { THEME_COOKIE, THEMES } from "@/lib/themes";
import { autoSetup, normalizeBR, sendHello } from "@/lib/whatsapp";
import { rodarResumoZap } from "@/lib/resumoZap";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => {
  const s = str(f, k);
  if (!s) return null;
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
};
const done = () => revalidatePath("/", "layout");
/** Categoria escolhida no formulário; vazio = automática. */
const cat = (f: FormData, proprias?: string[]) => categoriaValida(str(f, "categoria"), proprias);

// ───────── login ─────────

export async function loginAction(_: { erro?: string } | undefined, f: FormData) {
  const chave = chaveDoIp(await headers());
  const { erro } = await checarBloqueio(chave);
  if (erro) return { erro };
  // em branco: administrador (senha do app); com usuário: a pessoa com a senha dela
  const usuario = str(f, "usuario");
  if (!usuario) {
    // limite geral da senha do administrador, somando todos os aparelhos
    const geral = await checarBloqueio(CHAVE_GERAL_ADMIN);
    if (geral.erro) return { erro: geral.erro };
  }
  // o limite de cada conta, somando todos os aparelhos: o do aparelho zera quando alguém entra certo daqui,
  // e quem tentava a senha de outra pessoa alternava com um login certo na própria conta, sem nunca travar (19/12)
  const chaveConta = usuario ? await chaveDaConta(usuario) : null;
  if (chaveConta) {
    const daConta = await checarBloqueio(chaveConta);
    if (daConta.erro) return { erro: daConta.erro };
  }
  // conta a tentativa antes de conferir: várias ao mesmo tempo não passam do limite
  const falhas = await contarTentativa(chave);
  if (falhas > MAX_ERROS) return { erro: MSG_BLOQUEADO };
  // e na conta também: 30 chutes no mesmo instante, cada um de um aparelho, liam "0 erros" e passavam todos (24/12)
  const chaveDaSenha = chaveConta ?? CHAVE_GERAL_ADMIN;
  const maxDaSenha = chaveConta ? MAX_ERROS_CONTA : MAX_GERAL;
  if ((await contarTentativa(chaveDaSenha, Date.now(), maxDaSenha, chaveConta ? JANELA_LOGIN : JANELA_GERAL)) > maxDaSenha) return { erro: MSG_BLOQUEADO };
  const pessoa = usuario ? await entrarComSenha(usuario, str(f, "senha")) : null;
  const ok = usuario ? Boolean(pessoa) : await senhaDoAdminConfere(str(f, "senha"));
  if (!ok) {
    await esperaDoErro();
    if (falhas >= MAX_ERROS) return { erro: MSG_BLOQUEADO };
    return { erro: `${usuario ? "Usuário ou senha incorretos" : "Senha incorreta"}. ${MAX_ERROS - falhas} ${MAX_ERROS - falhas === 1 ? "tentativa" : "tentativas"} antes de bloquear por 15 min.` };
  }
  await limparFalhas(chave);
  await limparFalhas(chaveDaSenha);
  (await cookies()).set(COOKIE, pessoa ? await makeSession(pessoa.id, pessoa.versao) : await makeSession(ADMIN, await versaoDoAdmin(true)), opcoesDaSessao());
  redirect(voltaSegura(str(f, "volta")));
}

/** Sair de todos os outros aparelhos: as sessões antigas caem; este aparelho continua dentro. */
/** Os outros aparelhos pedem a senha de novo; este continua entrando. */
export async function sairDosOutrosAction(_?: unknown): Promise<{ msg?: string; erro?: string }> {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return { erro: "Entre de novo." };
  let v: number;
  if (uid === ADMIN) {
    v = await mutateDe(ADMIN, (d) => (d.adminVersao = (d.adminVersao ?? 0) + 1));
  } else {
    v = await mutateDe(ADMIN, (d) => {
      const u = d.usuarios?.find((x) => x.id === uid);
      if (!u) return 0;
      u.versao = (u.versao ?? 1) + 1;
      return u.versao;
    });
  }
  (await cookies()).set(COOKIE, await makeSession(uid, v), opcoesDaSessao());
  done();
  return { msg: "Pronto: os outros aparelhos vão pedir a senha de novo. Este continua entrando." };
}

/** Gestão → O app → Saúde: limpa a lista de erros já vistos. */
export async function limparErrosAction() {
  await exigirAdmin();
  await mutateDe(ADMIN, (d) => {
    d.saude = { ...(d.saude ?? {}), erros: [] };
  });
  done();
}

// ───────── Face ID e digital ─────────

export async function removerPasskeyAction(f: FormData) {
  if (!(await sessaoValida())) return;
  const id = str(f, "id");
  if (!id) return;
  const restam = await mutate((d) => {
    d.passkeys = d.passkeys.filter((p) => p.id !== id);
    return d.passkeys.length;
  });
  await marcarPasskey(await usuarioAtual(), restam > 0);
  done();
}

// ───────── pessoas (só o administrador) ─────────

type Resp = { erro?: string; msg?: string } | undefined;

export async function criarPessoaAction(_: Resp, f: FormData): Promise<Resp> {
  await exigirAdmin();
  const r = await criarUsuario(str(f, "nome"), str(f, "login"), str(f, "senha"));
  if (r.erro) return { erro: r.erro };
  done();
  return { msg: `Pronto. ${r.usuario!.nome} entra com o usuário “${r.usuario!.login}” e a senha que você criou.` };
}

export async function redefinirSenhaPessoaAction(_: Resp, f: FormData): Promise<Resp> {
  await exigirAdmin();
  if (str(f, "senha").length < SENHA_MIN) return { erro: `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.` };
  if (senhaFraca(str(f, "senha"))) return { erro: MSG_SENHA_FRACA };
  const v = await definirSenha(str(f, "id"), str(f, "senha"));
  if (v == null) return { erro: "Essa pessoa não existe mais. Atualize a tela." };
  done();
  return { msg: "Senha nova salva. Os aparelhos onde a pessoa estava saem e ela entra de novo com a senha nova." };
}

export async function ativarPessoaAction(f: FormData) {
  await exigirAdmin();
  await definirAtivo(str(f, "id"), str(f, "ativo") === "1");
  done();
}

export async function apagarPessoaAction(f: FormData) {
  await exigirAdmin();
  // o teclado do celular e do iPad escreve "Apagar": vale com qualquer maiúscula e com espaço sobrando
  if (str(f, "confirma").trim().toUpperCase() !== "APAGAR") return;
  await apagarUsuario(str(f, "id"));
  done();
}

/** Começar do zero (só a outra pessoa, nos próprios dados): para cadastrar tudo de novo. */
export async function recomecarAction(f: FormData) {
  if (await souAdmin()) return;
  if (str(f, "certeza") !== "1") return;
  await mutate((d) => ops.recomecar(d));
  done();
  redirect("/?conversa=1");
}

/** Cada um troca a própria senha, sabendo a atual. A de quem administra vale no lugar da que está na Vercel. */
export async function trocarMinhaSenhaAction(_: Resp, f: FormData): Promise<Resp> {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return { erro: "Entre de novo." };
  const eu = uid === ADMIN ? null : (await listarUsuarios(true)).find((u) => u.id === uid);
  if (uid !== ADMIN && !eu) return { erro: "Entre de novo." };
  // quem acha o aparelho aberto não pode ficar chutando a senha atual
  const chave = `troca:${uid}`;
  if ((await checarBloqueio(chave)).erro || (await contarTentativa(chave)) > MAX_ERROS) return { erro: MSG_BLOQUEADO };
  if (!(eu ? await confereSenha(str(f, "atual"), eu.senha) : await senhaDoAdminConfere(str(f, "atual")))) return { erro: "A senha atual não confere." };
  await limparFalhas(chave);
  if (senhaFraca(str(f, "nova"), eu?.nome, eu ? (eu.whatsapp ?? eu.login) : undefined)) return { erro: MSG_SENHA_FRACA };
  const v = eu ? await definirSenha(uid, str(f, "nova")) : await definirSenhaDoAdmin(str(f, "nova"));
  if (v == null) return { erro: `A senha nova precisa ter pelo menos ${eu ? SENHA_MIN : SENHA_MIN_ADMIN} caracteres.` };
  // continua neste aparelho com a sessão nova; os outros saem
  (await cookies()).set(COOKIE, await makeSession(uid, v), opcoesDaSessao());
  done();
  return { msg: "Senha trocada. Os outros aparelhos vão pedir a senha nova." };
}

// ───────── lançamento rápido (igual ao WhatsApp) ─────────

export async function runQuickAction(prev: { reply: string | null; n: number }, f: FormData) {
  if ((await usuarioAtual()) === BLOQUEADO) throw new Error("Entre de novo.");
  const texto = str(f, "texto");
  if (!texto) return prev;
  const r = await runText(texto, { source: "app" });
  done();
  return { reply: r.reply, n: prev.n + 1 };
}

// ───────── contas da casa divididas ─────────

export async function anotarCasaAction(f: FormData) {
  const valor = parseValorCampo(f.get("valor"));
  const descricao = str(f, "descricao");
  if (!valor || valor <= 0 || !descricao) return;
  const hoje = todayISO();
  const pagouEu = str(f, "pagou") !== "outro";
  const item = await anotarNaCasa({ descricao, valor, pagouEu, meioAMeio: str(f, "divisao") !== "tudo", data: hoje });
  // quem pagou pode anotar também nos próprios gastos (só nos seus: nada mexe nos dados do outro)
  if (item && pagouEu && f.get("meus") === "1") {
    await act("app", `Casa: ${descricao}`, (d) => ops.addBill(d, { month: monthKeyOf(hoje), conta: descricao, dia: parseISO(hoje).d, valor, pago: true, origem: "casa" }));
  }
  done();
}

export async function acertarCasaAction(f: FormData) {
  const hoje = todayISO();
  const a = await acertarCasa(hoje);
  const eu = await usuarioAtual();
  if (a && f.get("meus") === "1") {
    await act("app", "Acerto da casa", (d) =>
      a.de === eu
        ? ops.addBill(d, { month: monthKeyOf(hoje), conta: "Acerto da casa", dia: parseISO(hoje).d, valor: a.valor, pago: true, origem: "casa" })
        : ops.addIncome(d, { month: monthKeyOf(hoje), descricao: "Acerto da casa", tipo: "Outro", valorSistema: null, ganhoManual: a.valor, status: "Recebido", valorRecebido: null, obs: null }),
    );
  }
  done();
}

/** A chave Pix para cobrar: fica nos dados da pessoa e, se ela quiser, aparece para quem divide a casa com ela. */
export async function salvarPixAction(f: FormData): Promise<{ ok: boolean; erro?: string }> {
  const tipoBruto = str(f, "tipo");
  const tipo = (["cpf", "cnpj", "telefone", "email", "aleatoria"] as const).find((t) => t === tipoBruto);
  const doc = await readDoc();
  const eu = await usuarioAtual();
  const nomeCadastro = eu === ADMIN ? "" : (await listarUsuarios()).find((u) => u.id === eu)?.nome ?? "";
  const p = lerChavePix(str(f, "chave"), str(f, "nome") || doc.apelido || nomeCadastro, tipo);
  if (!p) return { ok: false, erro: "Essa chave não parece uma chave Pix. Confira o CPF, o celular com DDD, o e-mail ou a chave aleatória." };
  await mutate((d) => {
    d.pix = p;
  });
  // fora da casa não faz nada; na casa, só aparece para a outra pessoa se ela deixou marcado
  await mostrarPixNaCasa(f.get("perguntouCasa") === "1" && f.get("casa") !== "1" ? null : p);
  done();
  return { ok: true };
}

/** Para o formulário que mostra o erro na hora (useActionState). */
export async function salvarPixEstado(_antes: { ok: boolean; erro?: string } | null, f: FormData): Promise<{ ok: boolean; erro?: string }> {
  return salvarPixAction(f);
}

export async function apagarPixAction(): Promise<void> {
  await mutate((d) => {
    delete d.pix;
  });
  await mostrarPixNaCasa(null);
  done();
}

export async function apagarCasaAction(f: FormData) {
  const id = str(f, "id");
  if (id) await apagarDaCasa(id);
  done();
}

/** Pagamento por aproximação: gera (ou troca) o link pessoal da automação do iPhone. */
export async function gerarAtalhoAction() {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return;
  await mutate((d) => {
    d.atalho = { token: novoToken(uid), criadoEm: new Date().toISOString() };
  });
  done();
}

/**
 * O código pessoal que o atalho "Mandar comprovante" do iPhone usa (o mesmo do pagamento por aproximação).
 * Cria na primeira vez; depois devolve o mesmo, para não quebrar o atalho que já está no celular.
 */
export async function prepararAtalhoAction(): Promise<string | null> {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return null;
  try {
    return await mutate((d) => {
      if (!d.atalho?.token) d.atalho = { token: novoToken(uid), criadoEm: new Date().toISOString() };
      return d.atalho.token;
    });
  } catch {
    return null;
  }
}

/** Gestão: guarda o link do iCloud do atalho "Mandar comprovante" (o Lucas monta o atalho uma vez e compartilha). */
export async function salvarAtalhoComprovanteAction(f: FormData) {
  await exigirAdmin();
  const link = str(f, "link").trim();
  if (link && !/^https:\/\/www\.icloud\.com\/shortcuts\/[A-Za-z0-9]{16,64}\/?$/.test(link)) return;
  await mutateDe(ADMIN, (d) => {
    if (link) d.atalhoComprovante = { link, em: new Date().toISOString() };
    else delete d.atalhoComprovante;
  });
  done();
}

/** Desliga o pagamento por aproximação (o link deixa de funcionar). */
export async function desligarAtalhoAction() {
  await mutate((d) => {
    delete d.atalho;
  });
  done();
}

/**
 * Uma anotação feita sem internet. O número dela fica guardado: se o celular mandar de novo
 * (a resposta se perdeu no caminho), não anota duas vezes.
 */
export async function enviarFilaAction(item: { id: string; texto: string }) {
  if ((await usuarioAtual()) === BLOQUEADO) throw new Error("Entre de novo.");
  const id = String(item?.id ?? "").slice(0, 80);
  const texto = String(item?.texto ?? "").trim().slice(0, 60000);
  if (id && texto) await umaVezSo(id, () => runText(texto, { source: "app" }));
  done();
  return conversaAction();
}

// ───────── gastos e contas avulsas ─────────

/** O que entra pela tela segue a mesma regra da conversa: a comissão que é para a viagem sai do livre, e o hotel sai dela. */
const comARegra = (d: Doc, undo: UndoOp[]): UndoOp[] => { mesmaRegra(d, todayISO(), undo); return undo; };

export async function addBillAction(f: FormData) {
  const valor = parseValorCampo(f.get("valor"));
  const conta = str(f, "conta");
  if (!valor || !conta) return;
  const data = str(f, "data");
  const month = isMonthKey(str(f, "month")) ? str(f, "month") : /^\d{4}-\d{2}-\d{2}$/.test(data) ? monthKeyOf(data) : monthKeyOf(todayISO());
  // o ano digitado errado ("0026", "9999"): o campo avisa, e nenhum mês é aberto (repo.ts)
  if (![month, ...(data ? [data.slice(0, 7)] : [])].every((m) => mesNoAlcance(m))) return;
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(data) ? parseISO(data).d : int(f, "dia");
  await act("app", `Lançado: ${conta}`, (d) => comARegra(d,
    ops.addBill(d, { month, conta, valor, dia, tipo: str(f, "tipo") === "Fixa" ? "Fixa" : "Variável", pago: f.get("pago") === "on", noCartao: f.get("noCartao") === "on", origem: "app", categoria: cat(f, d.categoriasProprias), parcelas: int(f, "parcelas"),
      // com mais de um cartão: o escolhido (o principal fica sem id)
      ...(f.get("noCartao") === "on" && str(f, "cartaoId") && str(f, "cartaoId") !== "principal" && (d.settings.cartoes ?? []).some((c) => c.id === str(f, "cartaoId")) ? { cartaoId: str(f, "cartaoId") } : {}) })),
  );
  await avisarLimitesDaTela(month).catch(() => {});
  done();
  if (str(f, "volta")) redirect(str(f, "volta"));
}

export async function saveBillAction(f: FormData) {
  const id = int(f, "id");
  const valor = parseValorCampo(f.get("valor"));
  if (!id || valor == null) return;
  const { mudarCompra } = await import("@/lib/compraNaFatura"), { desmarcar } = await import("@/lib/contasConversa");
  // compra dentro de uma fatura que a pessoa informou: o total dela fica (a diferença vai para "Outras compras no cartão")
  const mudar = (d: Doc) => {
    const { undo } = mudarCompra(d, id, { conta: str(f, "conta") || "Conta", valor, dia: int(f, "dia"), tipo: str(f, "tipo") === "Fixa" ? "Fixa" : "Variável", pago: f.get("pago") === "on", noCartao: f.get("noCartao") === "on", categoria: cat(f, d.categoriasProprias), parcelas: f.get("noCartao") === "on" && (int(f, "parcelas") ?? 1) > 1 ? Math.min(48, int(f, "parcelas") as number) : null, ...(f.get("repasse") === "on" ? { repasse: true } : {}), ...formaDoForm(f) });
    refazSeparado(d, todayISO(), id, undo);
    return undo;
  };
  await act("app", `Conta editada: ${str(f, "conta")}`, (d) => {
    const era = d.bills.find((b) => b.id === id);
    return era?.pago && !era.noCartao && f.get("pago") !== "on" ? desmarcar(d, `bill:${id}`, era.month, todayISO(), () => mudar(d)) : mudar(d);
  });
  const mes = (await readDoc()).bills.find((b) => b.id === id)?.month;
  if (mes) await avisarLimitesDaTela(mes).catch(() => {});
  done();
}

export async function toggleBillAction(f: FormData) {
  const id = int(f, "id");
  if (!id) return;
  const { marcarPaga } = await import("@/lib/compraNaFatura");
  const pago = str(f, "pago") === "1", { marcarComOSaldo, tocarPaga } = await import("@/lib/jaNoSaldo"), { desmarcar } = await import("@/lib/contasConversa");
  await act("app", pago ? "Conta marcada como paga" : "Conta desmarcada", (d) => (pago ? marcarComOSaldo(d, todayISO(), `bill:${id}`, null, () => tocarPaga(d, `bill:${id}`, true, () => marcarPaga(d, id, true))).undo : desmarcar(d, `bill:${id}`, d.bills.find((b) => b.id === id)?.month ?? "", todayISO(), () => tocarPaga(d, `bill:${id}`, false, () => marcarPaga(d, id, false)))));
  done();
}

export async function deleteBillAction(f: FormData) {
  const id = int(f, "id");
  if (!id) return;
  const { mudarCompra } = await import("@/lib/compraNaFatura"), antes = await readDoc();
  await act("app", "Conta apagada", (d) => mudarCompra(d, id, null).undo);
  await contarDesfeito(antes);
  done();
}

// ───────── parcelas e contas fixas ─────────

export async function toggleRecurringAction(f: FormData) {
  const id = int(f, "id");
  const month = str(f, "month");
  if (!id || !isMonthKey(month)) return;
  // a previsão da fatura marcada como paga vira a fatura de verdade paga (veja ops.pagarFixa)
  const pago = str(f, "pago") === "1", { marcarComOSaldo, tocarPaga } = await import("@/lib/jaNoSaldo"), { desmarcar } = await import("@/lib/contasConversa");
  await act("app", pago ? "Parcela marcada como paga" : "Parcela desmarcada", (d) => (pago ? marcarComOSaldo(d, todayISO(), `rec:${id}:${month}`, null, () => tocarPaga(d, `rec:${id}:${month}`, true, () => ops.pagarFixa(d, id, month, true))).undo : desmarcar(d, `rec:${id}:${month}`, month, todayISO(), () => tocarPaga(d, `rec:${id}:${month}`, false, () => ops.pagarFixa(d, id, month, false)))));
  done();
}

export async function saveRecurringAction(f: FormData) {
  const valor = parseValorCampo(f.get("valor"));
  const conta = str(f, "conta");
  if (!conta || valor == null) return;
  // uma vez por ano: o mês do ano (1 a 12) vira a próxima vez que ela cai (este mês conta)
  if (f.get("anual") === "1") {
    const mes = int(f, "mes");
    if (!mes || mes < 1 || mes > 12) return;
    const hoje = monthKeyOf(todayISO());
    const ano = Number(hoje.slice(0, 4)) + (mes < Number(hoje.slice(5, 7)) ? 1 : 0);
    const mm = String(mes).padStart(2, "0");
    const dia = int(f, "dia");
    const id = int(f, "id") ?? undefined;
    const doc = await readDoc();
    // mesmo mês do ano: fica o começo de antes (os anos que passaram continuam no histórico)
    const antes = id ? doc.recurring.find((r) => r.id === id && r.anual) : undefined;
    await saveRecurring({
      id,
      conta,
      valor,
      inicio: antes && antes.inicio.slice(5, 7) === mm ? antes.inicio : `${ano}-${mm}-01`,
      parcelas: null,
      tipo: "Fixa",
      dia: dia && dia >= 1 && dia <= 31 ? dia : null,
      semana: null,
      anual: true,
      categoria: cat(f, doc.categoriasProprias),
    });
    done();
    return;
  }
  const inicio = str(f, "inicio");
  if (!/^\d{4}-\d{2}/.test(inicio)) return;
  const parcelas = int(f, "parcelas");
  // toda semana: o dia da semana (0 a 6); vazio = todo mês
  const sem = str(f, "semana");
  const semana = /^[0-6]$/.test(sem) ? Number(sem) : null;
  await saveRecurring({
    id: int(f, "id") ?? undefined,
    conta,
    valor,
    inicio: inicio.length === 7 ? `${inicio}-01` : inicio,
    parcelas: semana == null && parcelas && parcelas > 0 ? parcelas : null,
    tipo: semana == null && parcelas && parcelas > 0 ? "Parcela" : "Fixa",
    dia: semana == null ? int(f, "dia") : null,
    semana,
    categoria: cat(f, (await readDoc()).categoriasProprias),
  });
  done();
}

export async function deleteRecurringAction(f: FormData) {
  const id = int(f, "id");
  const antes = await readDoc();
  if (id) await deleteRecurring(id);
  await contarDesfeito(antes);
  done();
}

/** Como pagou, banco e cartão vindos do formulário do gasto (só o que veio no formulário). */
function formaDoForm(f: FormData): { forma?: Forma | null; banco?: string | null; cartaoId?: string | null } {
  const out: { forma?: Forma | null; banco?: string | null; cartaoId?: string | null } = {};
  if (f.has("forma")) {
    const v = str(f, "forma");
    out.forma = (FORMAS as readonly string[]).includes(v) ? (v as Forma) : f.get("noCartao") === "on" ? "credito" : null;
  }
  if (f.has("banco")) out.banco = str(f, "banco").replace(/[<>*_~`]/g, "").trim().slice(0, 30) || null;
  if (f.has("cartaoId")) {
    const c = str(f, "cartaoId");
    out.cartaoId = c && c !== "principal" ? c.slice(0, 40) : null;
  }
  return out;
}

// ───────── ganhos ─────────

function incomeFields(f: FormData) {
  const tipo = (TIPOS_GANHO as readonly string[]).includes(str(f, "tipo")) ? (str(f, "tipo") as TipoGanho) : "Outro";
  const status = (STATUS_GANHO as readonly string[]).includes(str(f, "status")) ? (str(f, "status") as StatusGanho) : "Pendente";
  return {
    descricao: str(f, "descricao") || "Ganho",
    tipo,
    valorSistema: parseValorCampo(f.get("valorSistema")),
    ganhoManual: parseValorCampo(f.get("ganhoManual")),
    status,
    valorRecebido: status === "Parcial" ? parseValorCampo(f.get("valorRecebido")) : null,
    obs: str(f, "obs") || null,
    // dinheiro de passagem: marcado aqui, só volta a contar pelo botão "Voltar a contar"
    ...(f.get("repasse") === "on" ? { repasse: true } : {}),
    // dia em que cai (só no formulário de quem recebe salário; vazio = o dia do fixo em Ajustes)
    ...(f.has("dia") ? { dia: ((n) => (n && n >= 1 && n <= 31 ? n : null))(int(f, "dia")) } : {}),
  };
}

export async function saveIncomeAction(f: FormData) {
  if (passaDoLimite(f, "ganhoManual", "valorSistema", "valorRecebido")) return;
  const id = int(f, "id");
  const month = str(f, "month");
  const fields = incomeFields(f);
  if (id) {
    const patch: Parameters<typeof ops.updateIncome>[2] = { ...fields };
    if (f.get("auto") === "1") {
      delete patch.descricao;
      delete patch.tipo;
      delete patch.valorSistema;
      delete patch.ganhoManual;
    }
    // "Cai em": o mês em que o dinheiro entra na conta
    const caiEm = str(f, "caiEm"), hoje = todayISO(), { jaNoSaldoDela, voltouAFaltar } = await import("@/lib/receberDeAntes");
    await act("app", `Ganho editado: ${fields.descricao}`, (d) => {
      const antes = d.incomes.find((x) => x.id === id);
      const copia = antes ? { ...antes } : null;
      const undo = ops.updateIncome(d, id, patch);
      const depois = d.incomes.find((x) => x.id === id);
      if (copia && copia.status !== "Recebido" && depois?.status === "Recebido" && !depois.auto) jaNoSaldoDela(d, id, copia.status === "Parcial" ? copia.valorRecebido ?? 0 : 0, hoje);
      // o fixo que muda aqui muda também nos próximos meses que já estavam montados
      if (copia && depois) undo.push(...ops.fixoAdiante(d, copia, depois));
      if (isMonthKey(caiEm)) undo.push(...ops.moverGanho(d, id, caiEm));
      if (copia) undo.push(...voltouAFaltar(d, copia, hoje));
      return comARegra(d, undo);
    });
  } else if (isMonthKey(month)) {
    await act("app", `Ganho: ${fields.descricao}`, (d) => {
      const undo = ops.addIncome(d, { month, ...fields });
      return comARegra(d, [...undo, ...ops.fixoAdiante(d, null, d.incomes[d.incomes.length - 1])]);
    });
  }
  done();
}

/** Dinheiro de passagem que volta a contar (era da pessoa, afinal). */
export async function voltarAContarAction(f: FormData) {
  const id = int(f, "id");
  if (!id) return;
  const tipo = str(f, "tipo");
  await act("app", "Voltou a contar", (d) => (tipo === "ganho" ? ops.updateIncome(d, id, { repasse: false }) : ops.updateBill(d, id, { repasse: false })));
  done();
}

/** Meta do casal: cada um muda só os próprios números; o alvo e o prazo, qualquer um dos dois. */
export async function salvarCasalAction(f: FormData) {
  if (passaDoLimite(f, "inicial", "ritmo")) return;
  const eu = await usuarioAtual();
  if (eu === BLOQUEADO) return;
  await mutateDe(ADMIN, (d) => {
    const m = d.metaCasal;
    const p = m?.pessoas.find((x) => x.uid === eu);
    if (!m || !p) return;
    if (f.has("inicial")) p.inicial = parseValorCampo(f.get("inicial"));
    if (f.has("ritmo")) p.ritmo = parseValorCampo(f.get("ritmo"));
    if (f.has("nome")) p.nome = str(f, "nome").slice(0, 30) || null;
    if (f.has("alvo")) {
      const v = parseValorCampo(f.get("alvo"));
      if (v && v > 0) m.alvo = v;
    }
    if (f.has("prazo") && isMonthKey(str(f, "prazo"))) m.prazo = str(f, "prazo");
  });
  done();
}

/** Confirma o VR em dinheiro (valor e dia deste mês em diante). */
export async function confirmarVrAction(f: FormData) {
  const valor = parseValorCampo(f.get("valor"));
  if (!valor || valor <= 0) return;
  const dia = int(f, "dia");
  await act("app", `VR confirmado: ${money(valor)}`, (d) => confirmarVr(d, valor, dia && dia >= 1 && dia <= 31 ? dia : null, todayISO()));
  done();
}

/** O VR fica separado do dinheiro do mês (sai dos ganhos). */
export async function vrSeparadoAction() {
  await act("app", "VR separado do dinheiro do mês", (d) => separarVr(d, todayISO()));
  done();
}

/** Passa um ganho para o mês em que o dinheiro cai de verdade (ex.: o pagamento de novembro que entra dia 1º de dezembro). */
export async function moverGanhoAction(f: FormData) {
  const id = int(f, "id");
  const para = str(f, "para");
  if (!id || !isMonthKey(para)) return;
  await act("app", `Ganho passado para ${monthName(para).toLowerCase()}`, (d) => ops.moverGanho(d, id, para));
  done();
}

export async function receiveIncomeAction(f: FormData) {
  const id = int(f, "id");
  if (!id) return;
  // (negativo: a Agenda mostrou um mês que ainda não abriu)
  const { marcarRecebido } = await import("@/lib/receberDeAntes");
  await act("app", "Ganho recebido", (d) => comARegra(d, id < 0 ? ops.receberAdiante(d, str(f, "mes"), str(f, "nome"), todayISO(), int(f, "dia"), Number(str(f, "valor"))) : marcarRecebido(d, id, todayISO())));
  done();
}

export async function deleteIncomeAction(f: FormData) {
  const id = int(f, "id");
  if (!id) return;
  const doc = await readDoc();
  await act("app", "Ganho apagado", (d) => {
    const antes = d.incomes.find((x) => x.id === id) ?? null;
    return [...ops.deleteIncome(d, id), ...ops.fixoAdiante(d, antes, null)];
  });
  await contarDesfeito(doc);
  done();
}

// ───────── guardado, meses ─────────

export async function saveGuardadoAction(f: FormData) {
  const month = str(f, "month");
  if (!isMonthKey(month) || passaDoLimite(f, "guardado")) return;
  const v = parseValorCampo(f.get("guardado"));
  await act("app", "Guardado atualizado", (d) => ops.setGuardado(d, month, v));
  done();
}

// ───────── ajustes ─────────

export async function saveSettingsAction(f: FormData) {
  const s = await loadSettings();
  const pctField = (k: string, atual: number) => {
    const v = parseValorCampo(f.get(k));
    return v == null ? atual : v / 100;
  };
  const perfil = str(f, "perfil");
  const meta = Math.min(0.95, pctField("metaGuardar", s.metaGuardar));
  // mudou quanto quer guardar por aqui: a conversa não pergunta de novo, e vale já
  const escolheu = Math.abs(meta - s.metaGuardar) > 0.0005;
  await saveSettings({
    ...(escolheu ? { guardarEscolha: todayISO(), guardarDesde: undefined } : {}),
    ...(perfil === "clt" || perfil === "comissao" ? { perfil } : {}),
    taxaComissao: pctField("taxaComissao", s.taxaComissao),
    metaGuardar: meta,
    mesesReserva: int(f, "mesesReserva") ?? s.mesesReserva,
    diaSaldoAnterior: Math.min(28, Math.max(1, int(f, "diaSaldoAnterior") ?? s.diaSaldoAnterior)),
    diaFixo: Math.min(31, Math.max(1, int(f, "diaFixo") ?? s.diaFixo ?? 1)),
    diaComissao: Math.min(31, Math.max(1, int(f, "diaComissao") ?? s.diaComissao ?? 15)),
  });
  done();
}

/** A pergunta do começo: como a pessoa recebe. Deixa a conta pronta (salário, comissão com a porcentagem dela, ou sem valor fixo). */
export async function salvarComoRecebeAction(_: { erro?: string } | undefined, f: FormData): Promise<{ erro?: string }> {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return { erro: "Entre de novo." };
  const recebe = str(f, "recebe");
  if (recebe !== "fixo" && recebe !== "comissao" && recebe !== "variavel") return { erro: "Escolha uma das opções." };
  const muda = f.get("muda") === "on";
  const pct = parseValorCampo(f.get("taxa"));
  if (recebe === "comissao" && !muda && (pct == null || pct <= 0 || pct > 100)) return { erro: "Escreva a sua porcentagem (por exemplo 5) ou marque que ela muda a cada venda." };
  await saveSettings({
    recebe,
    perfil: recebe === "comissao" ? "comissao" : "clt",
    // porcentagem que muda a cada venda: fica zero, e a pessoa diz quanto recebeu em cada uma
    ...(recebe === "comissao" ? { taxaComissao: muda ? 0 : (pct as number) / 100 } : {}),
  });
  if (uid !== ADMIN)
    await mutateDe(ADMIN, (d) => {
      const u = (d.usuarios ?? []).find((x) => x.id === uid);
      if (u && u.perguntarRenda) {
        delete u.perguntarRenda;
        u.rendaEm = todayISO();
      }
    });
  done();
  redirect("/bem-vindo");
}

/** Ajustes, "Do seu jeito": o mesmo que se pede na conversa (meuJeito.ts), em três escolhas e os quadros à mostra. */
/** Tira um grupo de como a pessoa separa o dinheiro; sem dizer qual, tudo volta ao jeito do app. */
export async function tirarSeparacaoAction(f: FormData) {
  const grupo = str(f, "grupo") || null;
  await mutate((d) => {
    const agora = new Date().toISOString();
    const undo: UndoOp[] = [];
    if (d.separa) {
      const r = aplicarSeparacao(d, { tipo: "tirar", grupo }, monthKeyOf(todayISO()), agora);
      if (!r.nada) undo.push({ op: "setSepara", antes: r.antes });
    }
    if (!grupo && temJeito(d.jeito)) {
      const antes = estadoDoJeito(d), e = aplicarJeito(antes, { tipo: "voltar" }, agora).novo;
      undo.push({ op: "setJeito", value: antes.jeito ?? null, modo: antes.modo, theme: antes.tema });
      if (e.jeito) d.jeito = e.jeito;
      else delete d.jeito;
      d.lembretes.modo = e.modo;
      d.theme = e.tema;
    }
    if (undo.length) ops.log(d, "app", grupo ? `Tirou o grupo ${grupo}` : "Voltou a separar do jeito do app", undo);
  });
  done();
}

export async function setThemeAction(f: FormData) {
  const t = str(f, "tema");
  if (!THEMES.some((x) => x.id === t)) return;
  await mutate((d) => {
    d.theme = t;
    // a escolha feita aqui vale mais do que a pedida antes na conversa
    if (d.jeito) { const { tema: _t, ...resto } = d.jeito; d.jeito = resto; if (resto.antes) d.jeito.antes = { ...resto.antes, tema: undefined }; }
  });
  (await cookies()).set(THEME_COOKIE, t, { httpOnly: false, sameSite: "lax", maxAge: 60 * 60 * 24 * 800, path: "/" });
  done();
}

export async function addHolidayAction(f: FormData) {
  const date = str(f, "date");
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) await addHoliday(date, str(f, "nome") || "Feriado");
  done();
}

export async function deleteHolidayAction(f: FormData) {
  const date = str(f, "date");
  if (date) await deleteHoliday(date);
  done();
}

export async function importAction(_: { msg?: string; erro?: string } | undefined, f: FormData) {
  if ((await usuarioAtual()) === BLOQUEADO) return { erro: "Entre de novo." };
  try {
    const file = f.get("arquivo");
    let text = str(f, "json");
    if (file && typeof file === "object" && "text" in file && (file as File).size > 0) text = await (file as File).text();
    if (!text) return { erro: "Escolha o arquivo de backup (.json)." };
    let dados: unknown;
    try {
      dados = JSON.parse(text);
    } catch {
      return { erro: "Este arquivo não é um backup do app (não abriu como .json). Nada foi alterado." };
    }
    const backup = validarBackup(dados);
    // cópia de segurança do que existe antes de substituir
    await backupDoc(`antes-de-importar-${new Date().toISOString().replace(/[:.]/g, "-")}`);
    await importBackup(backup);
    done();
    return { msg: "Dados importados." };
  } catch (e) {
    unstable_rethrow(e); // acesso vencido: segue para a tela do acesso
    return { erro: e instanceof Error ? e.message : "Não consegui importar." };
  }
}

// ───────── Claude ─────────

export async function saveAiAction(_: { msg?: string; erro?: string } | undefined, f: FormData) {
  await exigirAdmin();
  const key = str(f, "chave");
  const model = MODELOS.some((m) => m.id === str(f, "modelo")) ? str(f, "modelo") : undefined;
  const limit = parseValorCampo(f.get("limite"));
  const periodo = str(f, "periodo") === "mensal" ? "mensal" : "total";
  const teto = parseValorCampo(f.get("teto"));
  const doc = await readDoc();
  const modelo = model ?? doc.ai.model;
  if (key) {
    if (!key.startsWith("sk-ant-")) return { erro: "Isso não parece uma chave da API do Claude (começa com sk-ant-)." };
    const t = await testKey(key, modelo);
    if (!t.ok) return { erro: t.erro };
    if (t.costUsd) await recordUsage(t.costUsd, todayISO());
  }
  await mutate((d) => {
    if (key) d.secrets.anthropic = encrypt(key);
    d.ai = { model: modelo, limitUsd: limit != null && limit > 0 ? limit : d.ai.limitUsd, periodo, ...(teto != null && teto >= 0 ? { tetoPessoaUsd: teto } : d.ai.tetoPessoaUsd != null ? { tetoPessoaUsd: d.ai.tetoPessoaUsd } : {}) };
  });
  done();
  return { msg: key ? "Chave testada e salva. O Claude já está lendo suas mensagens." : "Configuração salva." };
}

export async function removeAiKeyAction() {
  await exigirAdmin();
  await mutate((d) => {
    delete d.secrets.anthropic;
  });
  done();
}

// ───────── WhatsApp ─────────

async function baseUrl(): Promise<string> {
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

export async function connectWhatsappAction(_: { passos?: string[]; ok?: boolean; erro?: string } | undefined, f: FormData) {
  await exigirAdmin();
  const token = str(f, "token");
  const appSecret = str(f, "appSecret");
  const numero = normalizeBR(str(f, "numero"));
  if (numero.length < 12) return { erro: "Informe o seu número de celular com DDD." };
  await mutate((d) => {
    if (token) d.secrets.waToken = encrypt(token);
    if (appSecret) d.secrets.waAppSecret = encrypt(appSecret);
    d.whatsapp.allowedNumber = numero;
    d.whatsapp.verifyToken = d.whatsapp.verifyToken || newVerifyToken();
    d.whatsapp.pin = d.whatsapp.pin || String(randomInt(0, 1_000_000)).padStart(6, "0");
    if (str(f, "appId")) d.whatsapp.appId = str(f, "appId");
    if (str(f, "wabaId")) d.whatsapp.wabaId = str(f, "wabaId");
    if (str(f, "phoneNumberId")) d.whatsapp.phoneNumberId = str(f, "phoneNumberId");
  });
  const cfg = waConfig(await readDoc());
  const r = await autoSetup(cfg, `${await baseUrl()}/api/whatsapp`);
  await mutate((d) => {
    if (r.appId) d.whatsapp.appId = r.appId;
    if (r.wabaId) d.whatsapp.wabaId = r.wabaId;
    if (r.phoneNumberId) d.whatsapp.phoneNumberId = r.phoneNumberId;
    if (r.displayNumber) d.whatsapp.displayNumber = r.displayNumber;
    d.whatsapp.webhookOk = Boolean(r.webhookOk);
    d.whatsapp.checkedAt = new Date().toISOString();
  });
  if (r.ok) {
    const docAtual = await readDoc();
    const erro = await sendHello(waConfig(docAtual), docAtual.whatsapp.waId || numero);
    r.passos.push(erro ? `Não consegui mandar a mensagem de teste: ${erro}` : "Mandei uma mensagem de teste para o seu WhatsApp. Responda “oi” para começar.");
  }
  done();
  return { passos: r.passos, ok: r.ok };
}

/** Gestão → O app → WhatsApp: manda agora o fechamento da semana para cada pessoa com a janela de 24 horas aberta (grátis). */
export async function mandarResumoSemanaAction(_prev: { texto: string } | undefined): Promise<{ texto: string }> {
  await exigirAdmin();
  const outras = (await listarUsuarios(true)).filter((u) => u.ativo);
  const pessoas = [{ id: ADMIN, nome: "Você" }, ...outras.map((u) => ({ id: u.id, nome: u.nome }))];
  const linhas: string[] = [];
  for (const p of pessoas) {
    const r = await comUsuario(p.id, () => juntarLeituras(() => rodarResumoZap({ forcar: true }))).catch(() => ({ enviado: false, motivo: "deu erro (anotado nos erros do app)" }));
    linhas.push(`${p.nome}: ${r.enviado ? "enviado ✅" : r.motivo}`);
  }
  return { texto: linhas.join(" · ") };
}

/** Gestão → O app → WhatsApp: põe o logo atual na foto do perfil do número do banqueiro. */
export async function trocarFotoWhatsappAction(_prev: { ok: boolean; texto: string } | undefined): Promise<{ ok: boolean; texto: string }> {
  await exigirAdmin();
  const erro = await (await import("@/lib/fotoZap")).porLogoNoWhatsapp(await baseUrl());
  if (erro) {
    await (await import("@/lib/erros")).registrarErro("foto do WhatsApp", erro);
    return { ok: false, texto: erro };
  }
  return { ok: true, texto: "Pronto: a foto do WhatsApp agora é o logo novo. Pode levar alguns minutos para aparecer nos celulares." };
}

export async function disconnectWhatsappAction() {
  await exigirAdmin();
  await mutate((d) => {
    delete d.secrets.waToken;
    delete d.secrets.waAppSecret;
    d.whatsapp = { allowedNumber: d.whatsapp.allowedNumber, verifyToken: d.whatsapp.verifyToken };
  });
  done();
}

// ───────── plano: metas ─────────

export async function saveMetaAction(f: FormData) {
  if (passaDoLimite(f, "alvo", "atual")) return;
  const nome = str(f, "nome");
  const alvo = parseValorCampo(f.get("alvo"));
  // "em quantos meses" (planos) ou "até quando" (mês)
  const meses = int(f, "meses");
  const prazo = meses != null && meses > 0 ? addMonths(monthKeyOf(todayISO()), Math.min(120, meses)) : str(f, "prazo");
  const atual = parseValorCampo(f.get("atual")) ?? 0;
  if (!nome || !alvo || !isMonthKey(prazo)) return;
  const id = int(f, "id");
  await mutate((d) => {
    const m = id ? d.metas.find((x) => x.id === id) : undefined;
    if (m) Object.assign(m, { nome, alvo, prazo, atual });
    else d.metas.push({ id: nextId(d, "meta"), nome, alvo, prazo, atual });
  });
  done();
}

export async function deleteMetaAction(f: FormData) {
  const id = int(f, "id");
  await mutate((d) => {
    d.metas = d.metas.filter((x) => x.id !== id);
  });
  done();
}

// ───────── sair do vermelho: as dívidas da aba Plano ─────────

export async function salvarDividaAction(f: FormData) {
  if (passaDoLimite(f, "juros", "parcela")) return;
  const id = str(f, "id");
  const nome = str(f, "nome").replace(/\s+/g, " ").slice(0, 40).trim();
  const saldo = parseValorCampo(f.get("saldo"));
  const juros = parseValorCampo(f.get("juros"));
  const parcela = parseValorCampo(f.get("parcela"));
  if (!saldo || saldo <= 0 || (!id && !nome)) return;
  await mutate((d) => {
    const ja = id ? d.dividas?.find((x) => x.id === id) ?? null : null;
    if (id && !ja) return;
    // mais de 60% ao mês é engano de digitação (o juro ao ano no lugar do juro ao mês, por exemplo)
    guardarDivida(d, ja, { nome, saldo, juros: Math.min(0.6, Math.max(0, juros ?? 0) / 100), ...(parcela && parcela > 0 ? { parcela } : {}) });
  });
  done();
}

export async function quitarDividaAction(f: FormData) {
  const id = str(f, "id");
  await mutate((d) => tirarDivida(d, id, true));
  done();
}

export async function apagarDividaAction(f: FormData) {
  const id = str(f, "id");
  await mutate((d) => tirarDivida(d, id, false));
  done();
}

// ───────── mês ainda não criado ─────────

export async function startMonthAction(f: FormData) {
  const key = str(f, "month");
  if (!isMonthKey(key)) return;
  // mês de antes de a pessoa começar no app: não cria (não contaria em nada)
  const desde = mesDoComeco(await readDoc());
  if (desde && key < desde) return;
  await ensureMonth(key);
  done();
}

// ───────── meses de antes do app (dos extratos) ─────────

/** Ver todos os meses ou só a média. */
export async function mesesAntigosAction(f: FormData) {
  const como = str(f, "como");
  if (como !== "todos" && como !== "media") return;
  await mutate((d) => { d.mesesAntigos = como; });
  done();
}

/** "Isto não é ganho": vale para a mesma pessoa ou lugar em todos os meses antigos. Sem tipo, volta como o extrato mostrou. */
export async function mesAntigoTipoAction(f: FormData) {
  const tipo = str(f, "tipo");
  if (tipo !== "proprio" && tipo !== "ganho" && tipo !== "") return;
  let chaves: unknown;
  try { chaves = JSON.parse(str(f, "chaves")); } catch { return; }
  if (!Array.isArray(chaves)) return;
  const { corrigirNoHistorico } = await import("@/lib/historico");
  await mutate((d) => {
    if (d.historico) d.historico = corrigirNoHistorico(d.historico, (chaves as unknown[]).filter((x): x is string => typeof x === "string"), tipo || null);
  });
  done();
}

// ───────── botão +: últimos lançamentos ─────────

// ───────── categorias: limite por mês ─────────

export async function saveLimiteAction(f: FormData) {
  if (passaDoLimite(f, "limite")) return;
  const v = parseValorCampo(f.get("limite"));
  let ok = false;
  await mutate((d) => {
    const c = categoriaValida(str(f, "categoria"), d.categoriasProprias);
    if (!c) return;
    ok = true;
    if (v && v > 0) d.limites[c] = v;
    else delete d.limites[c];
  });
  if (!ok) return;
  await avisarLimitesDaTela(monthKeyOf(todayISO())).catch(() => {});
  done();
}

// ───────── lembretes ─────────

export async function saveLembretesAction(f: FormData) {
  const modo = str(f, "modo");
  if (modo !== "2h" && modo !== "3x" && modo !== "off") return;
  // o resumo da manhã: "HH:MM" entre 5h e 11h, ou "off" para pausar
  const ab = str(f, "abertura");
  const hm = /^(\d{1,2}):(\d{2})$/.exec(ab);
  const apelido = cortar(str(f, "apelido").replace(/[*_~`<>]/g, "").trim(), 30).trim();
  await mutate((d) => {
    d.lembretes.modo = modo;
    // o que ela escolhe aqui passa a ser o "como era" dos avisos
    if (d.jeito?.antes) d.jeito.antes = { ...d.jeito.antes, modo: undefined };
    // avisos só pelo celular; pelo WhatsApp vai só o fechamento da semana (sexta, 22h30), com a janela de 24 horas aberta (grátis)
    d.lembretes.whatsapp = false;
    if (ab === "off") d.lembretes.semResumo = true;
    else if (hm && Number(hm[1]) >= 5 && Number(hm[1]) <= 11) {
      d.lembretes.semResumo = false;
      d.lembretes.abertura = { h: Number(hm[1]), m: Math.min(59, Number(hm[2])) };
    }
    if (f.has("apelido")) d.apelido = apelido || undefined;
  });
  done();
}

/** O nome do perfil: como o banqueiro chama a pessoa (o mesmo apelido do "me chama de..."). */
export async function salvarApelidoAction(f: FormData) {
  const apelido = cortar(str(f, "apelido").replace(/[*_~`<>]/g, "").trim(), 30).trim();
  await mutate((d) => {
    d.apelido = apelido || undefined;
  });
  done();
}

/** Foto do perfil (já reduzida no aparelho). Vazia: tira a foto. */
export async function salvarFotoAction(dados: string): Promise<{ erro?: string }> {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return { erro: "Entre de novo para trocar a foto." };
  const { fotoValida } = await import("@/lib/foto");
  if (dados && !fotoValida(dados)) return { erro: "Não deu para usar essa imagem. Tente outra foto (JPG ou PNG)." };
  await mutate((d) => {
    d.foto = dados ? { dados, em: new Date().toISOString() } : undefined;
  });
  done();
  return {};
}

/** Calendário assinado (iPhone, Mac, Google Agenda): cria ou troca o link pessoal. */
export async function gerarCalendarioAction() {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return;
  const { novoTokenCalendario } = await import("@/lib/calendario");
  await mutate((d) => {
    d.calendario = { token: novoTokenCalendario(uid), criadoEm: new Date().toISOString() };
  });
  done();
}

/** Desliga o calendário (o link deixa de funcionar e os eventos somem dos calendários na próxima atualização). */
export async function desligarCalendarioAction() {
  await mutate((d) => {
    delete d.calendario;
  });
  done();
}

// ───────── botão +: conversa com o banqueiro ─────────

export async function conversaAction() {
  let d = await readDoc();
  // abriu a conversa no meio do começo (o cartão foi cadastrado pela tela, por exemplo): a pergunta de agora aparece com
  // os botões. O primeiro pedido, o dos extratos, já está no cartão "Vamos começar?".
  if (escolheGuardar(d.settings)) {
    const { comPergunta, perguntaDoComeco } = await import("@/lib/comecoConversa");
    const q = perguntaDoComeco(d, todayISO());
    if (q && q.marca !== "extratos:0" && q.marca !== d.comecoPerguntou) {
      await comPergunta({ reply: "", changed: false, headline: "", intents: [], claude: false }, { source: "app", hoje: todayISO() }).catch(() => null);
      d = await readDoc();
    }
  }
  const ultimo = [...d.actions].reverse().find((a) => !a.undone && a.undo && a.undo.length);
  const mensagens = d.conversa.slice(-40);
  return {
    mensagens,
    desfazer: ultimo ? ultimo.summary : null,
    /** o Desfazer dos cartões: desfazerAcao é o registro que o "desfazer" desfaria agora (o cartão dele mostra o
     *  botão); desfeitas, os dos cartões que já foram desfeitos ("Desfeito") */
    ...estadoDosCartoes(d, mensagens),
    /** ainda sem nada cadastrado: a conversa sugere colar a lista */
    novo: d.recurring.length === 0 && !d.incomes.some((i) => i.tipo === "Fixo" && !i.auto),
    /** recebe salário: os exemplos não falam de cliente nem comissão */
    clt: await ehCLT(d.settings),
    /** o exemplo de "caiu dinheiro" do jeito que a pessoa recebe */
    exemplo: exemploDeReceber(d.settings, await ehCLT(d.settings)),
    /** os gastos que a pessoa mais repete, para anotar com um toque */
    deSempre: deSempre(d.bills, todayISO()),
    /** começo guiado: em que passo está (null quando não vale ou já terminou) */
    guia: await guiaDoComeco(d),
    /** os meses que o primeiro pedido cita: "dezembro (até hoje), novembro e outubro" */
    mesesExtrato: mesesPorExtenso(mesesDoComeco(todayISO()), todayISO()).replace(/\*/g, ""),
  };
}

/**
 * O começo na conversa: quantos passos já foram (todos os de quem chega; só os dos dados para quem cuida do app)
 * e o próximo que a conversa resolve (os dados: o app na tela e o WhatsApp ficam no cartão do Início).
 */
async function guiaDoComeco(d: Awaited<ReturnType<typeof readDoc>>): Promise<{ feitos: number; total: number; texto: string; modelo: string } | null> {
  const hoje = todayISO();
  const uid = await usuarioAtual();
  const eu = uid !== ADMIN && uid !== BLOQUEADO ? (await listarUsuarios()).find((u) => u.id === uid) : undefined;
  const ps = eu && chegadaAtiva(d, eu, hoje) ? passosDaChegada(d, eu) : comecoAtivo(d, hoje) ? passosDoComeco(d) : [];
  const p = ps.find((x) => !x.ok && x.chave !== "tela" && x.chave !== "whatsapp");
  return p ? { feitos: ps.filter((x) => x.ok).length, total: ps.length, texto: p.texto, modelo: p.modelo } : null;
}

/**
 * Fechar o mês que acabou (pergunta no Mês nos primeiros dias): "gasto" lança o que sobrou como gasto não anotado,
 * "sobra" passa para o mês seguinte como ganho, "certo" só para de perguntar.
 */
export async function fecharMesAction(f: FormData) {
  const mes = str(f, "mes");
  if (!isMonthKey(mes) || mes >= monthKeyOf(todayISO())) return;
  const modo = str(f, "modo");
  const { fecharMes, marcarFechado } = await import("@/lib/fechar");
  if (modo === "certo") {
    await mutate((d) => marcarFechado(d, mes));
  } else {
    const nome = monthName(mes).toLowerCase();
    await act("app", modo === "sobra" ? `Sobra de ${nome} passou para o mês seguinte` : `${nome[0].toUpperCase()}${nome.slice(1)} fechado: o que sobrou foi gasto sem anotar`, (d) => fecharMes(d, mes, todayISO(), modo === "sobra" ? "sobra" : "gasto").undo);
  }
  done();
}

/** Começo guiado: a pessoa já sabe usar e quer tirar os passos do Mês. */
export async function pularComecoAction() {
  await mutate((d) => {
    d.comecoFeito = todayISO();
  });
  done();
}

/** Começo guiado: "não uso cartão de crédito" pelo botão do Mês. */
export async function semCartaoAction() {
  await mutate((d) => {
    d.semCartao = true;
  });
  done();
}

/** Desfaz o último registro. Pelo cartão (com `acao`): só se o que ele anotou ainda for o último (senão não mexe em nada). */
export async function desfazerConversaAction(acao?: number) {
  const antes = await readDoc();
  const s = acao == null ? await undoLast() : typeof acao === "number" ? await mutate((d) => desfazerDoCartao(d, acao)) : null;
  if (s) {
    const agora = new Date().toISOString();
    await mutate((d) => {
      d.conversa = [...d.conversa, { de: "voce" as const, texto: "desfazer", at: agora, via: "app" as const }, { de: "banqueiro" as const, texto: `Desfeito: ${s}`, at: agora, via: "app" as const }].slice(-120);
    });
    await contarDesfeito(antes);
  }
  done();
  return conversaAction();
}

// ───────── cartão de crédito ─────────

/** Um cartão: o principal (id "principal" ou vazio) ou outro (id dele, ou "novo" para criar). */
export async function saveCartaoAction(f: FormData) {
  await salvarCartaoAction(f);
}

/**
 * Salva um cartão (o cadastro novo, com banco, modelo, bandeira e final, e o de Ajustes) e diz qual ficou.
 * O primeiro cartão de quem não tem nenhum vira o principal.
 */
export async function salvarCartaoAction(f: FormData): Promise<{ id: string } | { erro: string } | { tirado: true }> {
  const { camposDoCartao, salvarCartaoNoDoc } = await import("@/lib/cadastroCartao");
  const campos = camposDoCartao((k) => (f.has(k) ? String(f.get(k) ?? "") : null));
  if ("erro" in campos) return campos;
  const r = await mutate((d) => {
    const x = salvarCartaoNoDoc(d, campos, todayISO());
    ops.atividade(d);
    return x;
  });
  done();
  return r;
}

export async function toggleFaturaAction(f: FormData) {
  const month = str(f, "month");
  if (!isMonthKey(month)) return;
  const pago = str(f, "pago") === "1";
  const { chaveFaturaPaga } = await import("@/lib/finance");
  const chave = chaveFaturaPaga(month, str(f, "cartao") || "principal"), { marcarComOSaldo, tocarPaga } = await import("@/lib/jaNoSaldo"), { desmarcar } = await import("@/lib/contasConversa");
  await mutate((d) => {
    const ja = Boolean(d.faturasPagas[chave] || d.faturasParciais?.[chave]);
    if (pago) marcarComOSaldo(d, todayISO(), `fatura:${chave}`, null, () => tocarPaga(d, `fatura:${chave}`, true, () => { d.faturasPagas[chave] = true; return []; }));
    else desmarcar(d, `fatura:${chave}`, month, todayISO(), () => tocarPaga(d, `fatura:${chave}`, false, () => { delete d.faturasPagas[chave]; return []; }));
    ops.faturaDepois(d, chave, ja);
    ops.atividade(d);
  });
  done();
}

// ───────── conferir com o saldo do banco ─────────

export async function conferirSaldoAction(
  _: { resultado?: import("@/lib/saldo").ResultadoSaldo; erro?: string; feito?: string } | undefined,
  f: FormData,
) {
  const lido = parseSaldoCampo(f.get("saldo"));
  if (lido == null) return { erro: "Digite o saldo que aparece no app do banco." };
  // "Está negativo" marcado: o saldo vai com sinal de menos (no teclado do celular nem sempre tem o "-")
  const saldo = f.get("negativo") ? -Math.abs(lido) : lido;
  const { conferirSaldo, guardarSaldo } = await import("@/lib/saldo");
  const { getComputed, mesDoComeco } = await import("@/lib/repo");
  const { doc, c } = await getComputed();
  // o mesmo cálculo da conversa (com o mês em que a pessoa começou)
  const { resultado, registro } = conferirSaldo(doc, c, saldo, mesDoComeco(doc));
  await mutate((d) => {
    guardarSaldo(d, c, todayISO(), registro);
    ops.atividade(d);
  });
  done();
  return { resultado };
}

/** Lança a diferença da conferência como gasto (faltou anotar) ou ganho (entrou sem anotar). */
export async function lancarDiferencaAction(
  prev: { resultado?: import("@/lib/saldo").ResultadoSaldo; erro?: string; feito?: string } | undefined,
  f: FormData,
) {
  const pedida = parseFloat(str(f, "diferenca"));
  if (!Number.isFinite(pedida) || Math.abs(pedida) < 0.01) return prev;
  const hoje = todayISO();
  const month = monthKeyOf(hoje);
  // a diferença é a da última conferência, e vai uma vez só (aqui ou pela conversa)
  const { doc, c } = await (await import("@/lib/repo")).getComputed(), ultima = doc.saldos.at(-1);
  if (!ultima || ultima.lancada || ultima.diferenca == null || Math.abs(ultima.diferenca - pedida) >= 0.01) return { feito: "Essa diferença já foi lançada." };
  const { ENTRADA_LANCADA, diferencaQueFalta, GASTO_LANCADO, jaExplicada } = await import("@/lib/saldo"), { diferencaLancada } = await import("@/lib/jaNoSaldo"), { mesDoComeco } = await import("@/lib/repo"), ja = jaExplicada(c, ultima, doc, mesDoComeco(doc));
  if (ja) return { feito: ja.replace(/\*/g, "") };
  const dif = diferencaQueFalta(doc, c, ultima, mesDoComeco(doc));
  const valor = Math.round(Math.abs(dif) * 100) / 100;
  await act("app", dif < 0 ? "Diferença do saldo lançada como gasto" : "Diferença do saldo lançada como ganho", (d) => {
    const ult0 = d.saldos[d.saldos.length - 1];
    if (!ult0 || ult0.lancada) return [];
    const undo = dif < 0
      ? ops.addBill(d, { month, conta: GASTO_LANCADO, valor, dia: parseISO(hoje).d, pago: true, origem: "app", categoria: "Outros" })
      : ops.addIncome(d, { month, descricao: ENTRADA_LANCADA, tipo: "Outro", valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: null, obs: null });
    return [diferencaLancada(d, dif), ...undo];
  });
  done();
  return { feito: dif < 0 ? "Lancei como gasto em Outros." : "Lancei como ganho." };
}

/** Recomeça a conferência: as conferências antigas saem (nada mais muda); a próxima compara com o que está anotado. */
export async function recomecarConferenciaAction() {
  await act("app", "Conferência do saldo recomeçada", (d) => {
    if (!d.saldos.length) return [];
    const antes = d.saldos;
    d.saldos = [];
    ops.atividade(d);
    return [{ op: "setSaldos", value: antes }];
  });
  done();
}

// ───────── avisos inteligentes ─────────

export async function virarFixaAction(f: FormData) {
  const conta = str(f, "conta");
  const valor = parseValorCampo(f.get("valor"));
  if (!conta || !valor) return;
  const hoje = todayISO();
  await mutate((d) => {
    const c = str(f, "categoria");
    d.recurring.push({
      id: nextId(d, "recurring"), conta, valor, inicio: `${addMonths(monthKeyOf(hoje), 1)}-01`, parcelas: null, tipo: "Fixa",
      dia: int(f, "dia"), ordem: d.recurring.length + 1, ...(categoriaValida(c, d.categoriasProprias) ? { categoria: categoriaValida(c, d.categoriasProprias)! } : {}),
    });
    d.sugestoesIgnoradas = [...d.sugestoesIgnoradas, str(f, "chave")].slice(-200);
  });
  done();
}

/** Assinatura no cartão: "ainda uso" (não pergunta por 6 meses) ou "cancelei" (some até aparecer de novo). */
export async function responderAssinaturaAction(f: FormData) {
  const chave = str(f, "chave");
  const status = str(f, "status");
  // "a:" a assinatura; "subiu:a:...:valor" e "rep:a:...:mês" os avisos de preço que subiu e de cobrança repetida
  if (!/^(a:|subiu:a:|rep:a:)/.test(chave) || chave.length > 120 || (status !== "uso" && status !== "cancelei")) return;
  // o valor de quando cancelou: o Resumo soma o que deixou de sair (a economia achada do ano)
  const valor = status === "cancelei" && chave.startsWith("a:") ? parseValorCampo(f.get("valor")) : null;
  await mutate((d) => {
    const resposta = { status, em: new Date().toISOString(), ...(valor && valor > 0 && valor < 100000 ? { valor } : {}) };
    const todas = { ...(d.assinaturas ?? {}), [chave]: resposta } as Record<string, { status: "uso" | "cancelei"; em: string; valor?: number }>;
    // guarda as 300 respostas mais novas
    d.assinaturas = Object.fromEntries(Object.entries(todas).sort((a, b) => b[1].em.localeCompare(a[1].em)).slice(0, 300));
  });
  done();
}

export async function ignorarSugestaoAction(f: FormData) {
  const chave = str(f, "chave");
  if (!chave) return;
  await mutate((d) => {
    d.sugestoesIgnoradas = [...d.sugestoesIgnoradas, chave].slice(-200);
  });
  done();
}

// ───────── bloco Hoje ─────────

export async function nadaHojeAction() {
  const hoje = todayISO();
  await mutate((d) => {
    ops.atividade(d);
    d.atividade.nadaEm = hoje;
  });
  done();
}

// ───────── conversa: foto do comprovante e áudio ─────────

/** Sem sessão (uma ação chamada pela tela de login, que é aberta): para antes de gastar com o Claude ou a transcrição. */
async function exigirSessao() {
  if ((await usuarioAtual()) === BLOQUEADO) throw new Error("Entre de novo.");
  // áudio, foto e arquivo gastam serviços pagos: só para quem está liberado
  const { situacaoAtual } = await import("@/lib/acesso");
  if ((await situacaoAtual()) !== "liberado") redirect("/acesso");
}

export async function fotoConversaAction(f: FormData) {
  await exigirSessao();
  const arq = f.get("foto");
  if (!(arq instanceof File) || arq.size === 0) return conversaAction();
  const { lerArquivo } = await import("@/lib/arquivoConversa");
  await lerArquivo({ dados: Buffer.from(await arq.arrayBuffer()), mime: arq.type, nome: arq.name, legenda: str(f, "legenda") }, { source: "app" });
  done();
  return conversaAction();
}

/** Vários arquivos de uma vez (/api/arquivo): acabou o último, a pergunta que esperava por eles sai agora. */
export async function fimDosArquivosAction() {
  await exigirSessao();
  const { comPergunta } = await import("@/lib/comecoConversa");
  await comPergunta({ reply: "", changed: false, headline: "", intents: [], claude: false }, { source: "app", hoje: todayISO(), arquivo: "fim" });
  done();
  return conversaAction();
}

export async function audioConversaAction(f: FormData) {
  await exigirSessao();
  const arq = f.get("audio");
  if (!(arq instanceof File) || arq.size === 0) return { ...(await conversaAction()), erro: null as string | null };
  const doc = await readDocDe(ADMIN);
  const { decrypt } = await import("@/lib/secrets");
  const chave = decrypt(doc.secrets.sttKey);
  if (!chave) return { ...(await conversaAction()), erro: (await souAdmin()) ? "Para usar áudio, coloque a chave de transcrição em Gestão → O app → Áudio." : "O áudio ainda não está ligado por aqui. Escreva a mensagem, por exemplo: gastei 87,40 no mercado." };
  const { ouvir, ErroAudio } = await import("@/lib/stt");
  let texto = "";
  try {
    texto = await ouvir(Buffer.from(await arq.arrayBuffer()), arq.type || "audio/webm", doc.stt.provedor, chave, todayISO());
  } catch (e) {
    if (e instanceof ErroAudio) return { ...(await conversaAction()), erro: e.message };
    const { registrarErro } = await import("@/lib/erros");
    await registrarErro("áudio: transcrever", e);
    return { ...(await conversaAction()), erro: `Não consegui transcrever: ${e instanceof Error ? e.message : e}. Tente de novo ou escreva.` };
  }
  if (!texto) return { ...(await conversaAction()), erro: "Não entendi o áudio. Tente de novo." };
  await runText(texto, { source: "app", rotulo: `Áudio: “${texto}”`, prefixo: `Ouvi: “${texto}”` });
  done();
  return { ...(await conversaAction()), erro: null };
}

export async function saveSttAction(_: { msg?: string; erro?: string } | undefined, f: FormData): Promise<{ msg?: string; erro?: string }> {
  await exigirAdmin();
  const provedor = str(f, "provedor") === "openai" ? "openai" : "groq";
  const chave = str(f, "chave");
  // a chave é testada antes de salvar (sem gastar nada), como a do Claude
  const { testarChaveStt, NOME_PROVEDOR } = await import("@/lib/stt");
  const teste = chave ? await testarChaveStt(provedor, chave) : null;
  if (teste === "recusada") return { erro: `O ${NOME_PROVEDOR(provedor)} não aceitou essa chave. Confira se copiou inteira e se ela é do ${NOME_PROVEDOR(provedor)}.` };
  await mutate((d) => {
    d.stt.provedor = provedor;
    if (chave) d.secrets.sttKey = encrypt(chave);
  });
  done();
  return {
    msg: teste === "ok" ? "Chave testada e salva. O áudio já funciona na conversa, para todos que usam o app."
      : chave ? "Chave salva, mas não consegui testar agora. Mande um áudio na conversa para conferir."
      : "Salvo.",
  };
}

export async function removeSttAction() {
  await exigirAdmin();
  await mutate((d) => {
    delete d.secrets.sttKey;
  });
  done();
}

// ───────── ajuste dos meses (o dinheiro conta no mês em que cai na conta) ─────────

export async function aplicarAjusteMesesAction() {
  const { aplicarAjusteMeses, copiaAntes } = await import("@/lib/ajusteMeses");
  const { backupDoc } = await import("@/lib/store");
  // cópia completa antes de mexer, além da cópia interna para o "desfazer"
  await backupDoc(`antes-ajuste-meses-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}`).catch((e) => console.error("[ajuste] backup", e));
  await mutate((d) => {
    if (d.ajusteMeses?.aplicadoEm) return;
    const antes = copiaAntes(d);
    aplicarAjusteMeses(d);
    d.ajusteMeses = { aplicadoEm: new Date().toISOString(), antes };
    d.actions.push({ id: nextId(d, "action"), source: "app", summary: "Ajuste dos meses: ganhos e contas passaram para o mês em que caem na conta", undo: null, undone: false, createdAt: new Date().toISOString() });
  });
  done();
  redirect("/ajuste?ok=1");
}

export async function desfazerAjusteMesesAction() {
  const { desfazerAjusteMeses } = await import("@/lib/ajusteMeses");
  await mutate((d) => {
    if (desfazerAjusteMeses(d))
      d.actions.push({ id: nextId(d, "action"), source: "app", summary: "Ajuste dos meses desfeito", undo: null, undone: false, createdAt: new Date().toISOString() });
  });
  done();
  redirect("/ajuste");
}

// ───────── planos: guardar dinheiro num plano ─────────

export async function guardarNoPlanoAction(f: FormData) {
  const id = int(f, "id");
  const valor = parseValorCampo(f.get("valor"));
  if (!id || !valor || valor <= 0) return;
  const contar = f.get("contar") === "on";
  const mes = monthKeyOf(todayISO());
  await mutate((d) => {
    const m = d.metas.find((x) => x.id === id);
    if (!m) return;
    const undo: UndoOp[] = [{ op: "setMetaAtual", id: m.id, value: m.atual }];
    m.atual = Math.round((m.atual + valor) * 100) / 100;
    if (contar) {
      ops.ensureMonth(d, mes);
      const row = d.months.find((x) => x.key === mes);
      undo.push({ op: "setGuardado", month: mes, value: row?.guardado ?? null });
      if (row) row.guardado = Math.round(((row.guardado ?? 0) + valor) * 100) / 100;
    }
    ops.log(d, "app", `Guardado no plano ${m.nome}: ${money(valor)}`, undo);
  });
  done();
}

// ───────── categorias próprias e regras ─────────

const NOME_CAT_MAX = 24;

export async function addCategoriaAction(f: FormData) {
  const nome = str(f, "nome").replace(/\s+/g, " ").slice(0, NOME_CAT_MAX).trim();
  if (!nome) return;
  await mutate((d) => {
    if (categoriaValida(nome, d.categoriasProprias)) return;
    d.categoriasProprias = [...(d.categoriasProprias ?? []), nome.charAt(0).toUpperCase() + nome.slice(1)].slice(0, 30);
  });
  done();
}

/** Apaga uma categoria criada pela pessoa: o que estava nela volta para a automática. */
export async function apagarCategoriaAction(f: FormData) {
  const nome = str(f, "nome");
  await mutate((d) => {
    const proprias = d.categoriasProprias ?? [];
    if (!proprias.includes(nome)) return;
    d.categoriasProprias = proprias.filter((c) => c !== nome);
    d.regrasCategoria = (d.regrasCategoria ?? []).filter((r) => r.categoria !== nome);
    if (d.separa) d.separa.grupos = d.separa.grupos.filter((g) => g !== nome);
    for (const b of d.bills) if (b.categoria === nome) b.categoria = null;
    for (const r of d.recurring) if (r.categoria === nome) delete r.categoria;
    delete d.limites[nome];
  });
  done();
}

export async function addRegraAction(f: FormData) {
  const termo = str(f, "termo").replace(/\s+/g, " ").slice(0, 40).trim();
  if (!termo) return;
  await mutate((d) => {
    const categoria = categoriaValida(str(f, "categoria"), d.categoriasProprias);
    if (!categoria) return;
    const outras = (d.regrasCategoria ?? []).filter((r) => r.termo.toLowerCase() !== termo.toLowerCase());
    d.regrasCategoria = [...outras, { termo, categoria }].slice(-100);
  });
  done();
}

export async function apagarRegraAction(f: FormData) {
  const termo = str(f, "termo");
  await mutate((d) => {
    d.regrasCategoria = (d.regrasCategoria ?? []).filter((r) => r.termo !== termo);
  });
  done();
}

// ───────── quem me deve ─────────

export async function addEmprestimoAction(f: FormData) {
  const pessoa = str(f, "pessoa").replace(/\s+/g, " ").slice(0, 40).trim();
  const valor = parseValorCampo(f.get("valor"));
  const vence = /^\d{4}-\d{2}-\d{2}$/.test(str(f, "vence")) ? str(f, "vence") : null;
  if (!pessoa || !valor || valor <= 0) return;
  const { emprestar } = await import("@/lib/emprestimos");
  await mutate((d) => {
    emprestar(d, pessoa, valor, todayISO(), vence);
  });
  done();
}

/** Baixa: a pessoa devolveu tudo (valor vazio) ou uma parte. */
export async function devolverEmprestimoAction(f: FormData) {
  const id = int(f, "id");
  const valor = parseValorCampo(f.get("valor"));
  const { devolver } = await import("@/lib/emprestimos");
  await mutate((d) => {
    const e = (d.emprestimos ?? []).find((x) => x.id === id);
    if (e) devolver(e, valor && valor > 0 ? valor : null, todayISO());
  });
  done();
}

export async function apagarEmprestimoAction(f: FormData) {
  const id = int(f, "id");
  await mutate((d) => {
    d.emprestimos = (d.emprestimos ?? []).filter((x) => x.id !== id);
  });
  done();
}

// ───────── apagar um mês de teste ─────────

/** Apaga os gastos, contas avulsas, ganhos e marcas de pago de um mês (as contas fixas ficam). Dá para desfazer. */
export async function apagarMesAction(f: FormData) {
  const mes = str(f, "mes");
  if (!isMonthKey(mes) || fold(str(f, "confirma")).trim() !== "apagar") return;
  const { faturaDoSaldo } = await import("@/lib/saldo");
  await mutate((d) => {
    const lancamentos = d.bills.filter((x) => x.month === mes).map((b) => ({ op: "restoreBill" as const, row: { ...b } }));
    // o que foi pago volta para as dívidas, e a conta paga em partes volta a ser a inteira
    const undo: UndoOp[] = [...apagaPagamentosDoMes(d, mes), ...lancamentos];
    for (const i of d.incomes.filter((x) => x.month === mes)) undo.push({ op: "restoreIncome", row: { ...i } });
    for (const p of d.recurringPaid.filter((x) => x.month === mes)) undo.push({ op: "setRecurringPaid", recurringId: p.recurringId, month: mes, pago: p.pago, em: p.paidAt, ...(p.soubeEm ? { soubeEm: p.soubeEm } : {}), ...(p.valor != null ? { valor: p.valor } : {}), ...(p.cheia != null ? { cheia: p.cheia } : {}), ...(p.noCartao != null ? { noCartao: p.noCartao } : {}) });
    const m = d.months.find((x) => x.key === mes);
    if (m && m.guardado != null) undo.push({ op: "setGuardado", month: mes, value: m.guardado });
    d.bills = d.bills.filter((x) => x.month !== mes);
    d.incomes = d.incomes.filter((x) => x.month !== mes);
    d.recurringPaid = d.recurringPaid.filter((x) => x.month !== mes);
    if (m) m.guardado = null;
    // as marcas da fatura do mês também voltam no Desfazer (antes a fatura paga voltava como "a pagar")
    for (const k of Object.keys(d.faturasPagas)) if (k.startsWith(mes)) { const noSaldo = faturaDoSaldo(d, k, false); undo.push({ op: "setFaturaPaga", chave: k, pago: d.faturasPagas[k], depois: Boolean(d.faturasDepois?.[k]), ...(noSaldo ? { noSaldo } : {}) }); delete d.faturasPagas[k]; }
    for (const k of Object.keys(d.faturasParciais ?? {})) if (k.startsWith(mes)) { undo.push({ op: "setFaturaParcial", chave: k, valor: d.faturasParciais![k], depois: Boolean(d.faturasDepois?.[k]) }); delete d.faturasParciais![k]; }
    for (const k of Object.keys(d.faturasInformadas ?? {})) if (k.startsWith(mes)) { undo.push({ op: "setFaturaInformada", chave: k, valor: d.faturasInformadas![k] }); delete d.faturasInformadas![k]; }
    d.mesesFechados = (d.mesesFechados ?? []).filter((x) => x !== mes);
    ops.log(d, "app", `Mês apagado: ${mes}`, undo);
  });
  done();
}

// ───────── agenda: compromissos e lembretes ─────────

export async function addCompromissoAction(f: FormData) {
  const titulo = str(f, "titulo").replace(/\s+/g, " ").slice(0, 80).trim();
  const data = str(f, "data");
  const hora = /^\d{2}:\d{2}$/.test(str(f, "hora")) ? str(f, "hora") : null;
  if (!titulo || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return;
  const { adicionarCompromisso } = await import("@/lib/compromissos");
  const { primeiroDia } = await import("@/lib/repeticao");
  const { y, m, d: dia } = parseISO(data);
  const semana = new Date(Date.UTC(y, m - 1, dia)).getUTCDay();
  const regras: Record<string, Repeticao> = {
    dia: { a: "dia", n: 1 }, util: { a: "semana", dias: [1, 2, 3, 4, 5] }, semana: { a: "semana", dias: [semana] }, mes: { a: "mes", dia }, ano: { a: "ano", mes: m, dia },
  };
  const repete = regras[str(f, "repete")];
  await mutate((d) => {
    adicionarCompromisso(d, { titulo, data: repete ? primeiroDia(repete, data) : data, hora, tipo: str(f, "tipo") === "lembrete" ? "lembrete" : "compromisso", ...(repete ? { repete } : {}) });
  });
  await (await import("@/lib/naHora")).marcarNaHora();
  done();
}

export async function concluirCompromissoAction(f: FormData) {
  const id = int(f, "id");
  await mutate((d) => {
    const c = (d.compromissos ?? []).find((x) => x.id === id);
    if (!c) return;
    const feito = f.get("feito") !== "0";
    if (!c.repete) c.feito = feito;
    else {
      // o que repete: só aquele dia fica feito
      const dia = str(f, "data");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return;
      c.feitos = [...(c.feitos ?? []).filter((x) => x !== dia), ...(feito ? [dia] : [])].slice(-60);
    }
  });
  done();
}

export async function apagarCompromissoAction(f: FormData) {
  const id = int(f, "id");
  await mutate((d) => {
    d.compromissos = (d.compromissos ?? []).filter((x) => x.id !== id);
  });
  done();
}

// ───────── WhatsApp de cada pessoa ─────────

/** A pessoa cadastra o próprio WhatsApp (o administrador pode cadastrar o de outra pessoa). */
export async function salvarWhatsappPessoaAction(_: Resp, f: FormData): Promise<Resp> {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return { erro: "Entre de novo." };
  const alvo = uid === ADMIN ? str(f, "id") : uid;
  if (!alvo || alvo === ADMIN) return { erro: "O WhatsApp do administrador fica no bloco WhatsApp." };
  // quem se cadastrou pelo site só liga o número mandando o código pelo próprio WhatsApp (prova que o número é dela); tirar, pode
  if (uid !== ADMIN && str(f, "numero") && (await listarUsuarios(true)).find((u) => u.id === uid)?.acesso) return { erro: "Ligue o seu WhatsApp pelo passo a passo, em Primeiros passos." };
  if (!(await listarUsuarios(true)).some((u) => u.id === alvo)) return { erro: "Essa pessoa não existe mais. Atualize a tela." };
  const { definirWhatsapp } = await import("@/lib/usuarios");
  const erro = await definirWhatsapp(alvo, str(f, "numero"), waConfig(await readDocDe(ADMIN)).allowedNumber);
  if (erro) return { erro };
  done();
  return { msg: str(f, "numero").trim() ? "Pronto: as mensagens desse número vão para os seus dados." : "WhatsApp tirado." };
}
