// Outras pessoas no app: cada uma com usuário, senha e dados próprios.
// O administrador cria, desativa, redefine a senha ou apaga, mas não vê os dados de ninguém.
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { marcaDaSenhaDaVercel, passwordOk } from "./auth";
import { semDadosPessoais } from "./erros";
import { MSG_SENHA_FRACA, senhaFraca } from "./senhaFraca";
import { ADMIN, apagarDadosDe, listarUsuarios, mutateDe, readDocDe, type Usuario } from "./store";

const scrypt = promisify(scryptCb) as (senha: string, salt: Buffer, tamanho: number) => Promise<Buffer>;

export const LOGIN_OK = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const SENHA_MIN = 8;

export async function hashSenha(senha: string): Promise<{ salt: string; hash: string }> {
  const salt = randomBytes(16);
  const hash = await scrypt(senha, salt, 32);
  return { salt: salt.toString("base64"), hash: hash.toString("base64") };
}

export async function confereSenha(senha: string, reg: { salt: string; hash: string }): Promise<boolean> {
  const esperado = Buffer.from(reg.hash, "base64");
  const calc = await scrypt(senha, Buffer.from(reg.salt, "base64"), esperado.length);
  return calc.length === esperado.length && timingSafeEqual(calc, esperado);
}

/** Quem administra vê os dados de todo mundo: a senha dele é maior que a das outras pessoas. */
export const SENHA_MIN_ADMIN = 12;

/** A senha escolhida em Ajustes, se ainda vale (trocar a da Vercel cancela ela). */
async function senhaEscolhidaPeloAdmin() {
  const s = (await readDocDe(ADMIN)).adminSenha;
  return s && s.marca === (await marcaDaSenhaDaVercel()) ? s : null;
}

/** Quem administra acertou a senha? */
export async function senhaDoAdminConfere(senha: string): Promise<boolean> {
  // sem a senha da Vercel não existe entrada (é o que o resto do app já exige)
  if (!process.env.APP_PASSWORD) return false;
  const escolhida = await senhaEscolhidaPeloAdmin();
  return escolhida ? confereSenha(senha, escolhida) : passwordOk(senha);
}

/** A senha de quem administra ainda é a curta que veio da Vercel? */
export async function senhaDoAdminCurta(): Promise<boolean> {
  return (process.env.APP_PASSWORD ?? "").length < SENHA_MIN_ADMIN && !(await senhaEscolhidaPeloAdmin());
}

/** Troca a senha de quem administra; os outros aparelhos dele saem. Devolve a versão nova das sessões. */
export async function definirSenhaDoAdmin(senha: string): Promise<number | null> {
  if (senha.length < SENHA_MIN_ADMIN) return null;
  const nova = { ...(await hashSenha(senha)), marca: await marcaDaSenhaDaVercel() };
  return mutateDe(ADMIN, (d) => {
    d.adminSenha = nova;
    return (d.adminVersao = (d.adminVersao ?? 0) + 1);
  });
}

export const normalizaLogin = (s: string) => s.slice(0, 80).trim().toLowerCase();

/** A pessoa que esse login (usuário ou WhatsApp, em qualquer formato) abre. */
async function acharPeloLogin(login: string): Promise<Usuario | undefined> {
  const l = normalizaLogin(login);
  // quem se cadastrou pelo site entra com o número do WhatsApp (com ou sem DDI, com ou sem o 9)
  const tel = /^[\d\s()+.-]{10,20}$/.test(l) ? l.replace(/\D/g, "") : "";
  const { sameNumber, normalizeBR } = await import("./whatsapp");
  return ((await readDocDe(ADMIN)).usuarios ?? []).find((x) => x.ativo && (x.login === l || (tel !== "" && /^\d{12,13}$/.test(x.login) && sameNumber(x.login, normalizeBR(tel)))));
}

/** A chave do limite de erros de senha de cada conta (o mesmo número escrito de outro jeito cai na mesma chave). */
export async function chaveDaConta(login: string): Promise<string> {
  const u = await acharPeloLogin(login);
  return `conta:${u ? u.id : normalizaLogin(login).replace(/\D/g, "") || normalizaLogin(login)}`;
}

/** Acha a pessoa ativa pelo usuário e confere a senha. */
export async function entrarComSenha(login: string, senha: string): Promise<Usuario | null> {
  const u = await acharPeloLogin(login);
  // confere mesmo sem achar, para não revelar pelo tempo de resposta se o usuário existe
  const ok = await confereSenha(senha, u?.senha ?? { salt: "AAAAAAAAAAAAAAAAAAAAAA==", hash: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" });
  return u && ok ? u : null;
}

export async function criarUsuario(nome: string, login: string, senha: string): Promise<{ erro?: string; usuario?: Usuario }> {
  const l = normalizaLogin(login);
  if (!nome.trim()) return { erro: "Digite o nome." };
  if (!LOGIN_OK.test(l) || l === ADMIN) return { erro: "Usuário: de 3 a 30 letras minúsculas ou números, sem espaço." };
  if (senha.length < SENHA_MIN) return { erro: `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.` };
  if (senhaFraca(senha, nome)) return { erro: MSG_SENHA_FRACA };
  const senhaHash = await hashSenha(senha);
  return mutateDe(ADMIN, (d) => {
    d.usuarios ??= [];
    if (d.usuarios.some((u) => u.login === l)) return { erro: "Já existe alguém com esse usuário." };
    const usuario: Usuario = { id: `u${randomBytes(8).toString("hex")}`, nome: nome.trim().slice(0, 60), login: l, senha: senhaHash, criadoEm: new Date().toISOString(), ativo: true, versao: 1 };
    d.usuarios.push(usuario);
    return { usuario };
  });
}

/** Troca a senha e derruba as sessões antigas (a versão sobe). Devolve a versão nova. */
export async function definirSenha(id: string, senha: string): Promise<number | null> {
  if (senha.length < SENHA_MIN) return null;
  const senhaHash = await hashSenha(senha);
  return mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (!u) return null;
    u.senha = senhaHash;
    u.versao += 1;
    return u.versao;
  });
}

export async function definirAtivo(id: string, ativo: boolean): Promise<void> {
  // quem renova sozinho para de ser cobrado: sem acesso não pode continuar pagando (se o Asaas não responder, fica anotado)
  if (!ativo) await pararRenovacao(id, "desativada");
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (!u || u.ativo === ativo) return;
    u.ativo = ativo;
    u.versao += 1;
  });
}

/** Cancela a renovação automática no Asaas antes de a conta sair do ar. */
async function pararRenovacao(id: string, como: "apagada" | "desativada"): Promise<void> {
  const u = ((await readDocDe(ADMIN)).usuarios ?? []).find((x) => x.id === id);
  if (!u?.acesso?.assinatura) return;
  const { cancelarRenovacao } = await import("./asaas");
  const r = await cancelarRenovacao(id).catch(() => ({ erro: "sem resposta" }));
  if (!("erro" in r)) return;
  await (await import("./erros")).registrarErro(`asaas: cancelar assinatura de conta ${como}`, new Error(`a conta foi ${como}, mas a renovação automática não foi cancelada; cancele a assinatura no Asaas`));
}

/**
 * Apaga a pessoa e os dados dela, para sempre. Primeiro os dados, e só depois ela sai da lista: se o banco cair no meio, ela
 * continua lá, parada, e apagar de novo termina. Ao contrário, os dados ficariam guardados sem ninguém para apagar.
 */
export async function apagarUsuario(id: string): Promise<void> {
  try {
    await apagarTudoDe(id);
  } catch (e) {
    // sem o nome, o telefone nem o código de ninguém: a lista da Gestão mostra quem ficou
    await (await import("./erros")).registrarErro("conta: apagar", new Error("uma conta não terminou de ser apagada, porque o banco falhou no meio; ela está desativada na Gestão: apague de novo para terminar"));
    throw e;
  }
}

async function apagarTudoDe(id: string): Promise<void> {
  const u = ((await readDocDe(ADMIN)).usuarios ?? []).find((x) => x.id === id);
  if (!u) return;
  // renova sozinho: para de cobrar antes de a conta sumir (se o Asaas não responder, fica anotado para cancelar à mão)
  await pararRenovacao(id, "apagada");
  // ninguém entra nem anota enquanto os dados saem
  await mutateDe(ADMIN, (d) => {
    const x = d.usuarios?.find((y) => y.id === id);
    if (x?.ativo) { x.ativo = false; x.versao += 1; }
  });
  await apagarDadosDe(id);
  await mutateDe(ADMIN, (d) => {
    d.usuarios = (d.usuarios ?? []).filter((x) => x.id !== id);
    if (d.venda?.cupons) {
      // o presente que ela dava leva o nome dela, e o link abria para qualquer um; no que ela ganhou, sai para quem era
      for (const c of d.venda.cupons) if (c.para && c.usos.some((x) => x.id === id)) delete c.para;
      d.venda.cupons = d.venda.cupons.filter((c) => c.de !== id);
    }
    // o convite por onde ela entrou dizia para quem era
    for (const c of d.venda?.convites ?? []) if (c.usadoPor === id) delete c.nota;
    // na meta do casal e na casa, sai o que era dela: o nome, os valores e a chave Pix. O da outra pessoa fica como está
    for (const p of d.metaCasal?.pessoas ?? []) if (p.uid === id) Object.assign(p, { nome: null, inicial: null, ritmo: null });
    if (d.casa?.pix) delete d.casa.pix[id];
    // a vaga do cupom volta para quem deu
    for (const c of d.venda?.cupons ?? []) c.usos = c.usos.filter((x) => x.id !== id);
    // a conversa do suporte também é dado da pessoa
    if (d.suporte) d.suporte = d.suporte.filter((x) => x.uid !== id);
    // dos pagamentos ficam o plano, o valor e as datas: a página do Pix mostra quem pagou
    for (const c of d.venda?.cobrancas ?? []) if (c.uid === id) delete c.fatura;
    // e o primeiro nome, que os erros do Asaas anotavam (e o CPF, nos de antes de ele ser escondido)
    const nome = u.nome.trim().split(/\s+/)[0];
    for (const e of d.saude?.erros ?? []) if (nome && e.onde.startsWith("asaas")) e.msg = semDadosPessoais(e.msg).split(" ").map((p) => (p.replace(/[.,;:]+$/, "") === nome ? `uma pessoa${p.slice(nome.length)}` : p)).join(" ");
  });
}

export async function marcarPasskey(id: string, tem: boolean): Promise<void> {
  if (id === ADMIN) return;
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === id);
    if (u && Boolean(u.temPasskey) !== tem) u.temPasskey = tem;
  });
}

/** O WhatsApp de uma pessoa (vazio tira). Recusa um número que já é de outra pessoa (ou do administrador). */
export async function definirWhatsapp(id: string, numero: string, numeroDoAdmin: string | null): Promise<string | null> {
  const { sameNumber } = await import("./whatsapp");
  let n = numero.replace(/\D/g, "");
  if (n && n.length <= 11) n = `55${n}`;
  if (n && (n.length < 12 || n.length > 13)) return "Número inválido. Use o DDD e o número, por exemplo 81 99999-0000.";
  if (n && numeroDoAdmin && sameNumber(n, numeroDoAdmin)) return "Esse número já está com outra pessoa.";
  const { todayISO } = await import("./dates");
  let erro: string | null = null;
  await mutateDe(ADMIN, (d) => {
    if (n && (d.usuarios ?? []).some((x) => x.id !== id && x.whatsapp && sameNumber(x.whatsapp, n))) {
      erro = "Esse número já está com outra pessoa.";
      return;
    }
    const u = d.usuarios?.find((x) => x.id === id);
    if (!u) return;
    if (n) {
      if (!u.whatsapp) u.zapEm = todayISO();
      u.whatsapp = n;
    } else delete u.whatsapp;
  });
  return erro;
}

/** A pessoa conversa com o banqueiro também pelo WhatsApp? (o administrador, ou quem cadastrou o próprio número) */
export async function usaWhatsapp(uid: string): Promise<boolean> {
  if (uid === ADMIN) return true;
  return Boolean((await listarUsuarios()).find((u) => u.id === uid)?.whatsapp);
}

/**
 * Cadastro pelo site: a conta nasce com o número do WhatsApp como usuário.
 * Com convite ou cupom válido já entra na hora com o período grátis. Sem eles: espera a liberação (fila) ou, na entrada
 * automática, cria a conta e só usa depois de pagar. Dias grátis são só de quem tem cupom ou convite.
 */
export async function cadastrar(dados: { nome: string; whatsapp: string; senha: string; convite?: string | null; cupom?: string | null; google?: string | null }, hoje?: string): Promise<{ erro?: string; /** o erro é do cupom */ cupom?: true; usuario?: Usuario }> {
  const { sameNumber, normalizeBR } = await import("./whatsapp");
  const { acharCupom, conviteVale, criarDaBio, cupomPassou, cupomVale, CUPOM_DIAS, ehDaBio, MAX_NA_FILA, MAX_SEM_PAGAR, soltarCupomDoPar, vendaDe } = await import("./acesso");
  const { addDays, todayISO } = await import("./dates");
  const dia = hoje ?? todayISO();
  const nome = dados.nome.replace(/\s+/g, " ").trim();
  if (nome.length < 2 || nome.length > 60) return { erro: "Digite seu nome." };
  const n = normalizeBR(dados.whatsapp);
  if (!/^55\d{10,11}$/.test(n)) return { erro: "Confira o número: DDD e número, por exemplo 81 99999-0000." };
  if (dados.senha.length < SENHA_MIN) return { erro: `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.` };
  if (dados.senha.length > 200) return { erro: "Senha longa demais." };
  if (!dados.google && senhaFraca(dados.senha, nome, n)) return { erro: MSG_SENHA_FRACA };
  const senhaHash = await hashSenha(dados.senha);
  const { waConfig } = await import("./config");
  // o número de quem cuida do app pode estar nos Ajustes ou na configuração do servidor
  const numeroDoAdmin = (d: Parameters<typeof waConfig>[0]) => waConfig(d).allowedNumber;
  return mutateDe(ADMIN, (d) => {
    d.usuarios ??= [];
    soltarCupomDoPar(d);
    if (ehDaBio(dados.cupom)) criarDaBio(d);
    const v = vendaDe(d);
    const comConvite = conviteVale(v, dados.convite, dia);
    const cupom = comConvite ? null : cupomVale(v, dados.cupom, undefined, dia);
    // cupom digitado que não vale: avisa, para a pessoa não perder o presente sem saber
    const digitado = !comConvite && dados.cupom?.trim() && !cupom ? acharCupom(v.cupons, dados.cupom) : undefined;
    if (digitado?.bio) return { erro: `${digitado.bio.pausado ? "Esse presente está em pausa." : "Os presentes deste mês já acabaram. No dia 1º tem mais."} Para continuar agora sem ele, apague o cupom.`, cupom: true as const };
    if (digitado && digitado.usos.length === 0 && cupomPassou(digitado, dia)) return { erro: "O prazo desse presente acabou. Chame a gente no direct do Instagram que mandamos outro, ou apague o cupom para continuar sem ele.", cupom: true as const };
    if (!comConvite && dados.cupom?.trim() && !cupom) return { erro: "Esse cupom não existe ou já foi todo usado. Confira o código ou apague o cupom para continuar sem ele.", cupom: true as const };
    if (v.modo === "fechado" && !comConvite && !cupom) return { erro: "No momento a entrada é só por convite." };
    const doAdmin = numeroDoAdmin(d);
    const jaTem = (doAdmin && sameNumber(doAdmin, n)) || d.usuarios.some((u) => sameNumber(u.login, n) || (u.whatsapp && sameNumber(u.whatsapp, n)) || (u.zapPedido && sameNumber(u.zapPedido, n)));
    if (jaTem) return { erro: "Esse número já tem conta. É só entrar com ele." };
    if (dados.google && d.usuarios.some((u) => u.google === dados.google)) return { erro: "Essa conta do Google já tem cadastro. É só entrar com ela." };
    // convite e cupom: entra na hora, com o período grátis contando de hoje (o cupom tem teto de usos; quem cuida do app é avisado)
    // Sem nenhum dos dois: cria a conta e paga antes de usar.
    const direto = comConvite || Boolean(cupom);
    const pagar = !comConvite && !cupom;
    if (!direto && !pagar && d.usuarios.filter((u) => u.acesso?.status === "aguardando").length >= MAX_NA_FILA) return { erro: "Muita gente pediu acesso agora. Tente de novo amanhã." };
    // contas criadas e nunca pagas também têm teto (cada uma prende um número por 30 dias)
    if (pagar && d.usuarios.filter((u) => u.acesso?.status === "pagar" && !u.acesso.pagou).length >= MAX_SEM_PAGAR) return { erro: "Muita gente criou conta agora. Tente de novo amanhã." };
    const agora = new Date().toISOString();
    const usuario: Usuario = {
      id: `u${randomBytes(8).toString("hex")}`, nome, login: n, senha: senhaHash, criadoEm: agora, ativo: true, versao: 1, zapPedido: n, aceitouEm: agora, perguntarRenda: true, trilho: 1,
      acesso: cupom?.semCusto ? { status: "cortesia", desde: agora, origem: "cupom" } : cupom ? { status: "teste", ate: addDays(dia, Math.max(CUPOM_DIAS, v.diasGratis)), desde: agora, origem: "cupom" } : direto ? { status: "teste", ate: addDays(dia, v.diasGratis), desde: agora, origem: "convite" } : { status: pagar ? "pagar" : "aguardando", desde: agora, origem: cupom ? "cupom" : "site" },
      // quem trouxe fica gravado na conta (não depende do cupom continuar existindo)
      ...(cupom ? { cupom: cupom.codigo, veioDe: cupom.de } : {}),
      ...(dados.google ? { google: dados.google } : {}),
    };
    d.usuarios.push(usuario);
    // o uso fica anotado no cupom de verdade (o `cupom` acima pode ser uma cópia)
    if (cupom) d.venda?.cupons?.find((x) => x.codigo === cupom.codigo)?.usos.push({ id: usuario.id, em: agora });
    if (comConvite) {
      const c = d.venda?.convites?.find((x) => x.codigo === dados.convite);
      if (c) c.usadoPor = usuario.id;
    }
    return { usuario };
  });
}

/** Esta conta do Google já é de alguém (mesmo de uma conta desativada)? */
export async function googleEmUso(sub: string): Promise<boolean> {
  return Boolean(sub) && (await listarUsuarios(true)).some((u) => u.google === sub);
}

/** Quem entra com esta conta do Google (só pessoas ativas). */
export async function acharPorGoogle(sub: string): Promise<Usuario | null> {
  if (!sub) return null;
  return (await listarUsuarios(true)).find((u) => u.ativo && u.google === sub) ?? null;
}

/** Liga a conta do Google à pessoa. Devolve o motivo quando não dá (essa conta do Google já é de outra pessoa). */
export async function ligarGoogle(id: string, sub: string): Promise<string | null> {
  return mutateDe(ADMIN, (d) => {
    const u = (d.usuarios ?? []).find((x) => x.id === id);
    if (!u) return "Entre de novo.";
    if ((d.usuarios ?? []).some((x) => x.id !== id && x.google === sub)) return "Essa conta do Google já está ligada a outra conta.";
    u.google = sub;
    return null;
  });
}

export async function desligarGoogle(id: string): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    const u = (d.usuarios ?? []).find((x) => x.id === id);
    if (u) delete u.google;
  });
}
